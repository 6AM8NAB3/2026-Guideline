import { remainingDays } from "./ai/deadline.js";
import express from "express";
import cors from "cors";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import multer from "multer";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import { all, get, run, transaction } from "./db.js";
import { authenticate, JWT_SECRET } from "./authMiddleware.js";
import { config, serverDir } from "./config.js";
import { SUMMARY_LENGTHS, askWorkspace, askDocument, analyzeWithGemini, validateContent } from "./ai/gemini.js";
import { AnalysisError } from "./ai/errors.js";
import { createPreviewStore } from "./ai/preview-store.js";

// 인증, 문서·할 일 관리와 파일 분석 API를 제공하는 Express 서버
export const app = express();
const PORT = config.port;
const uploadDir = config.uploadDir;
const previews = createPreviewStore();
const analyzingUsers = new Set();
await fs.mkdir(uploadDir, { recursive: true });
const asyncHandler = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const badRequest = (message) => Object.assign(new Error(message), { status: 400 });
const upload = multer({
  dest: uploadDir,
  // multipart로 전달되는 한글 파일명을 UTF-8 문자셋으로 해석함
  defParamCharset: "utf8",
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = [".pdf", ".docx", ".txt", ".md", ".csv", ".json", ".html", ".htm"];
    callback(allowed.includes(ext) ? null : badRequest("지원하지 않는 파일 형식입니다."), allowed.includes(ext));
  },
});

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.get("/health", (req, res) => res.json({ status: "ok" }));
app.use((req, res, next) => {
  if (!["POST", "PATCH"].includes(req.method) || req.path === "/documents/analyze-file") return next();
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) return next(badRequest("JSON 객체를 입력하세요."));
  for (const [key, max] of Object.entries({ title: 200, source: 255, type: 20, content: 200_000, email: 254, name: 80, password: 128 })) {
    if (key in body && (typeof body[key] !== "string" || body[key].length > max)) return next(badRequest(`${key}의 자료형 또는 길이를 확인하세요.`));
  }
  if ("priority" in body && ![0,1,2].includes(body.priority)) return next(badRequest("중요도를 확인하세요."));
  if ("dday" in body && body.dday !== null && (!Number.isInteger(body.dday) || Math.abs(body.dday) > 36_500)) return next(badRequest("마감일을 확인해 주세요. 오늘부터 100년 이내의 날짜를 선택하세요."));
  if ("isDone" in body && typeof body.isDone !== "boolean") return next(badRequest("완료 여부는 true 또는 false여야 합니다."));
  if ("dueDate" in body && body.dueDate !== null && (typeof body.dueDate !== "string" ||
      (body.dueDate !== "" && (!/^\d{4}-\d{2}-\d{2}$/.test(body.dueDate) || !Number.isFinite(Date.parse(body.dueDate)) || new Date(body.dueDate).toISOString().slice(0, 10) !== body.dueDate)))) {
    return next(badRequest("할 일 날짜는 YYYY-MM-DD 형식이어야 합니다."));
  }
  next();
});
app.param("id", (req, res, next, value) => {
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) return next(badRequest("올바른 ID가 필요합니다."));
  next();
});

// 입력 문자열의 공백을 정리해 저장·검색에 사용할 수 있게 함
function cleanText(text = "") {
  return typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
}

async function ensureSettingsTable() {
  await run(`CREATE TABLE IF NOT EXISTS settings (
    user_id INTEGER PRIMARY KEY,
    summary_length TEXT NOT NULL DEFAULT '3줄',
    notify_urgent INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
  const columns = await all("PRAGMA table_info(settings)");
  if (!columns.some(c => c.name === "auto_priority")) await run("ALTER TABLE settings ADD COLUMN auto_priority INTEGER NOT NULL DEFAULT 1");
  await run(`CREATE TABLE IF NOT EXISTS app_migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

}
function today() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
// 기존 DB에 D-Day 기준 날짜 컬럼이 없으면 추가하고 기존 문서를 채움
async function ensureDdayColumn() {
  const columns = await all("PRAGMA table_info(documents)");
  if (!columns.some(c => c.name === "priority")) await run("ALTER TABLE documents ADD COLUMN priority INTEGER NOT NULL DEFAULT 1");
  if (!columns.some((column) => column.name === "dday_set_at")) await run("ALTER TABLE documents ADD COLUMN dday_set_at TEXT");
  await run("UPDATE documents SET dday_set_at = ? WHERE dday_set_at IS NULL", [today()]);
}
async function ensureDeletedAtColumn() {
  const columns = await all("PRAGMA table_info(documents)");
  if (!columns.some((column) => column.name === "deleted_at")) await run("ALTER TABLE documents ADD COLUMN deleted_at TEXT");
}
async function ensureTaskColumns() {
  const columns = await all("PRAGMA table_info(tasks)");
  if (!columns.some(column => column.name === "focus_date")) await run("ALTER TABLE tasks ADD COLUMN focus_date TEXT");
  if (!columns.some((column) => column.name === "source_excerpt")) await run("ALTER TABLE tasks ADD COLUMN source_excerpt TEXT");
}
async function readSettings(userId) {
  await run("INSERT OR IGNORE INTO settings (user_id, summary_length) VALUES (?, '3줄')", [userId]);
  return get("SELECT * FROM settings WHERE user_id = ?", [userId]);
}
function formatSettings(row) {
  return { summaryLength: SUMMARY_LENGTHS.includes(row.summary_length) ? row.summary_length : "3줄", autoPriority: row.auto_priority === 1, notifyUrgent: row.notify_urgent === 1 };
}
function parseKeywords(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.filter((item) => typeof item === "string");
  } catch { /* Legacy comma-separated values */ }
  return value.split(",").map((keyword) => keyword.trim()).filter(Boolean);
}
function formatTask(row) {
  return { id: row.id, title: row.title, focusDate: row.focus_date ?? null, dueDate: row.due_date, sourceExcerpt: row.source_excerpt ?? "", isDone: row.is_done === 1 };
}
async function buildDocumentDetail(id, userId) {
  const document = await get("SELECT * FROM documents WHERE id = ? AND user_id = ? AND deleted_at IS NULL", [id, userId]);
  if (!document) return null;
  const summary = await get("SELECT * FROM summaries WHERE document_id = ?", [id]);
  const tasks = await all("SELECT * FROM tasks WHERE document_id = ? ORDER BY id ASC", [id]);
  return {
    id: document.id, title: document.title, type: document.type, source: document.source,
    content: document.content, createdAt: document.created_at,
    priority: document.priority,
    deadline: document.dday == null ? null : new Date(Date.parse(document.dday_set_at || today()) + document.dday * 86400000).toISOString().slice(0, 10),
    dday: document.dday == null ? null : document.dday - Math.round((Date.parse(today()) - Date.parse(document.dday_set_at || today())) / 86_400_000),
    summary: summary?.summary_text ?? "", keywords: parseKeywords(summary?.keywords), tasks: tasks.map(formatTask),
  };
}
async function extractTextFromUpload(file) {
  const extension = path.extname(file.originalname).toLowerCase();
  if (extension === ".pdf") {
    let parser;
    try {
      parser = new PDFParse({ data: await fs.readFile(file.path) });
      const parsed = await parser.getText();
      return parsed.pages.map((page) => page.text).join("\n");
    } catch {
      throw badRequest("PDF에서 텍스트를 읽지 못했습니다. 암호를 제거하거나 OCR 처리된 파일을 사용하고, 그래도 안 되면 원문을 직접 입력하세요.");
    } finally { if (parser) await parser.destroy().catch(() => {}); }
  }
  if (extension === ".docx") return (await mammoth.extractRawText({ path: file.path })).value;
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(await fs.readFile(file.path)); }
  catch { throw badRequest("텍스트 파일을 UTF-8로 저장한 뒤 첨부하세요."); }
  if (text.includes("\0")) throw badRequest("텍스트 파일 내용을 확인하세요.");
  if ([".html", ".htm"].includes(extension)) {
    text = text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");
  }
  return text;
}
// 분석 결과를 사용자 확인 전까지 임시 보관하고 미리보기로 반환함
async function analyzePreview(req, document) {
  const content = validateContent(document.content);
  const settings = formatSettings(await readSettings(req.user.id));
  const result = await analyzeWithGemini(content, req.body.summaryLength ?? settings.summaryLength, { autoPriority: settings.autoPriority });
  return previews.add(req.user.id, { ...document, content, ...result });
}
function guardAnalysis(req, res, next) {
  const id = req.user.id;
  if (analyzingUsers.has(id)) return next(new AnalysisError(429, "ANALYSIS_IN_PROGRESS", "분석이 진행 중입니다. 완료 후 다시 시도하세요."));
  analyzingUsers.add(id);
  res.once("finish", () => analyzingUsers.delete(id));
  res.once("close", () => analyzingUsers.delete(id));
  next();
}

// 계정 생성과 로그인 후 사용자별 JWT 발급을 처리함
app.post("/auth/register", asyncHandler(async (req, res) => {
  const email = req.body.email?.trim().toLowerCase();
  const name = req.body.name?.trim();
  const { password } = req.body;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name ||
      typeof password !== "string" || password.length < 8 || Buffer.byteLength(password) > 72) {
    throw badRequest("이메일, 이름, 8자 이상·72바이트 이하 비밀번호가 필요합니다.");
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const result = await run("INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)", [email, name, passwordHash]);
  res.status(201).json({ id: result.id, email, name });
}));
app.post("/auth/login", asyncHandler(async (req, res) => {
  const email = req.body.email?.trim().toLowerCase();
  const { password } = req.body;
  if (!email || typeof password !== "string" || !password) throw badRequest("이메일과 비밀번호를 입력하세요.");
  const user = await get("SELECT * FROM users WHERE email = ?", [email]);
  const isValid = user && await bcrypt.compare(password, user.password_hash);
  if (!isValid) return res.status(401).json({ message: "로그인 정보가 올바르지 않습니다." });
  res.json({ token: jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: "2h" }), user: { id: user.id, email: user.email, name: user.name } });
}));
app.get("/auth/me", authenticate, (req, res) => res.json({ user: req.user }));

// 업로드 파일이나 직접 입력한 원문을 분석해 저장 전 미리보기로 반환함
app.post("/documents/analyze-file", authenticate, guardAnalysis, upload.single("document"), asyncHandler(async (req, res) => {
  if (!req.file) throw badRequest("파일을 첨부하세요.");
  try {
    const content = (await extractTextFromUpload(req.file)).replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").trim();
    if (!content || !/[\p{L}\p{N}]/u.test(content)) throw badRequest("읽을 수 있는 글자가 없습니다. 스캔 문서는 원문을 직접 입력하세요.");
    if (content.length > 200_000) throw badRequest("원문은 20만 자 이하로 줄여 주세요.");
    const fileName = req.file.originalname.normalize("NFC");
    const type = path.extname(fileName).slice(1).toUpperCase();
    res.json(await analyzePreview(req, { title: path.parse(fileName).name, type, source: fileName, content }));
  } finally { await fs.unlink(req.file.path).catch(() => {}); }
}));
app.post("/documents/analyze-text", authenticate, guardAnalysis, asyncHandler(async (req, res) => {
  const content = validateContent(req.body.content);
  res.json(await analyzePreview(req, { title: content.replace(/\s+/g, " ").slice(0, 40), type: "TXT", source: "직접 입력", content }));
}));

// 설정 조회·변경과 사용자 문서·휴지통 조회를 처리함
app.get("/settings", authenticate, asyncHandler(async (req, res) => res.json(formatSettings(await readSettings(req.user.id)))));
app.patch("/settings", authenticate, asyncHandler(async (req, res) => {
  const current = await readSettings(req.user.id);
  const { notifyUrgent, summaryLength, autoPriority } = req.body;
  if (summaryLength !== undefined && !SUMMARY_LENGTHS.includes(summaryLength)) throw badRequest("요약 길이는 3~10줄 중 선택하세요.");
  if (autoPriority !== undefined && typeof autoPriority !== "boolean") throw badRequest("자동 분류 설정을 확인하세요.");
  if (notifyUrgent !== undefined && typeof notifyUrgent !== "boolean") throw badRequest("긴급 문서 강조는 true 또는 false여야 합니다.");
  await run("UPDATE settings SET summary_length = ?, auto_priority = ?, notify_urgent = ? WHERE user_id = ?", [summaryLength ?? current.summary_length, Number(autoPriority ?? current.auto_priority), notifyUrgent === undefined ? current.notify_urgent : Number(notifyUrgent), req.user.id]);
  res.json(formatSettings(await readSettings(req.user.id)));
}));
app.get("/documents", authenticate, asyncHandler(async (req, res) => {
  const q = req.query.q ?? "";
  if (typeof q !== "string" || q.length > 200) throw badRequest("검색어를 확인하세요.");
  const keyword = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await all(`SELECT * FROM documents WHERE user_id = ? AND deleted_at IS NULL AND (title LIKE ? ESCAPE '\\' OR source LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\' OR id IN (SELECT document_id FROM summaries WHERE summary_text LIKE ? ESCAPE '\\' OR keywords LIKE ? ESCAPE '\\')) ORDER BY id DESC`, [req.user.id, keyword, keyword, keyword, keyword, keyword]);
  const documents = [];
  for (const row of rows) documents.push(await buildDocumentDetail(row.id, req.user.id));
  res.json(documents);
}));
app.get("/trash", authenticate, asyncHandler(async (req, res) => {
  const rows = await all("SELECT id, title, type, source, created_at, deleted_at FROM documents WHERE user_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC, id DESC", [req.user.id]);
  res.json(rows.map((row) => ({ id: row.id, title: row.title, type: row.type, source: row.source, createdAt: row.created_at, deletedAt: row.deleted_at })));
}));
// 문서 저장과 편집, 휴지통 이동·복구·영구 삭제를 처리함
app.get("/documents/:id", authenticate, asyncHandler(async (req, res) => {
  const document = await buildDocumentDetail(Number(req.params.id), req.user.id);
  if (!document) return res.status(404).json({ message: "문서를 찾을 수 없습니다." });
  res.json(document);
}));
// 빈 날짜는 마감 없음, PATCH에서 필드 생략은 기존 값 유지.
function optionalDays(deadline, dday = null) {
  if (deadline === undefined) return dday;
  if (deadline === null || deadline === "") return null;
  return remainingDays(deadline, today());
}

app.post("/documents", authenticate, asyncHandler(async (req, res) => {
  const { analysisId, title, deadline, dday } = req.body;
  if (typeof analysisId !== "string" || !analysisId) throw badRequest("먼저 문서 분석을 완료하세요.");
  const parsedDday = optionalDays(deadline, dday);
  if (parsedDday !== null && (!Number.isInteger(parsedDday) || Math.abs(parsedDday) > 36_500)) throw badRequest("마감일을 확인해 주세요. 오늘부터 100년 이내의 날짜를 선택하세요.");
  const preview = previews.acquire(analysisId, req.user.id);
  try {
    if (preview.documentId) {
      const saved = await buildDocumentDetail(preview.documentId, req.user.id);
      if (!saved) throw new AnalysisError(409, "DOCUMENT_DELETED", "이미 삭제된 문서입니다. 다시 분석해 주세요.");
      previews.release(preview);
      return res.json(saved);
    }
    const result = preview.result;
    const id = await transaction(async ({ run: txRun }) => {
      const document = await txRun(`INSERT INTO documents (user_id, title, type, source, content, dday, dday_set_at, priority) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [req.user.id, cleanText(title ?? "") || result.title, result.type, result.source, result.content, parsedDday, today(), req.body.priority ?? result.priority ?? 1]);
      const summary = typeof req.body.summary === "string" ? req.body.summary.trim() : result.summary;
      const keywords = req.body.keywords ?? result.keywords;
      const tasks = req.body.tasks ?? result.tasks;
      if (!summary || summary.length > 10_000) throw badRequest("요약 내용을 확인하세요.");
      if (!Array.isArray(keywords) || keywords.length > 20 || keywords.some((word) => typeof word !== "string" || !word.trim() || word.length > 100)) throw badRequest("키워드 목록을 확인하세요.");
      if (!Array.isArray(tasks) || tasks.length > 20 || tasks.some((task) => {
        if (!task || typeof task.title !== "string" || !task.title.trim() || task.title.length > 300 || (task.sourceExcerpt !== undefined && typeof task.sourceExcerpt !== "string") || (task.sourceExcerpt && !result.content.includes(task.sourceExcerpt))) return true;
        const dueDate = task.dueDate ?? null;
        return dueDate !== null && (typeof dueDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !Number.isFinite(Date.parse(dueDate)) || new Date(dueDate).toISOString().slice(0, 10) !== dueDate);
      })) throw badRequest("할 일과 마감일을 확인하세요.");
      await txRun("INSERT INTO summaries (document_id, summary_text, keywords) VALUES (?, ?, ?)", [document.id, summary, JSON.stringify(keywords.map((word) => word.trim()))]);
      for (const task of tasks) await txRun("INSERT INTO tasks (document_id, title, due_date, source_excerpt, is_done) VALUES (?, ?, ?, ?, 0)", [document.id, task.title.trim(), task.dueDate || null, task.sourceExcerpt?.slice(0, 2000) ?? ""]);
      return document.id;
    });
    preview.documentId = id;
    const saved = await buildDocumentDetail(id, req.user.id);
    previews.release(preview);
    res.status(201).json(saved);
  } catch (error) {
    previews.release(preview);
    throw error;
  }
}));
app.patch("/documents/:id", authenticate, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const document = await buildDocumentDetail(id, req.user.id);
  if (!document) return res.status(404).json({ message: "문서를 찾을 수 없습니다." });
  if (req.body.analysisId !== undefined) {
    const entry = previews.acquire(req.body.analysisId, req.user.id);
    try {
      const result = entry.result;
      const days = optionalDays(req.body.deadline);
      if (days !== null && (!Number.isInteger(days) || Math.abs(days) > 36500)) throw badRequest("마감일을 확인해 주세요.");
      if (result.content !== document.content.trim()) throw badRequest("원문이 일치하지 않습니다.");
      await transaction(async ({ run, get }) => {
        if (!await get("SELECT id FROM documents WHERE id=? AND user_id=? AND deleted_at IS NULL", [id, req.user.id])) throw badRequest("문서를 확인하세요.");
        if (req.body.priority !== undefined) await run("UPDATE documents SET priority=? WHERE id=? AND user_id=?", [req.body.priority, id, req.user.id]);
        if (req.body.deadline !== undefined) await run("UPDATE documents SET dday=?, dday_set_at=? WHERE id=? AND user_id=?", [days, today(), id, req.user.id]);
        await run("UPDATE summaries SET summary_text=?, keywords=? WHERE document_id=?", [result.summary, JSON.stringify(result.keywords), id]);
        for (const task of result.tasks) {
          await run(`INSERT INTO tasks (document_id,title,due_date,source_excerpt,is_done)
            SELECT ?,?,?,?,0 WHERE NOT EXISTS (SELECT 1 FROM tasks WHERE document_id=? AND lower(trim(title))=lower(?))`,
            [id, task.title, task.dueDate, task.sourceExcerpt, id, task.title]);
        }
      });
      return res.json(await buildDocumentDetail(id, req.user.id));
    } finally { previews.release(entry); }
  }
  const { title, dday, priority } = req.body;
  if (priority !== undefined && ![0,1,2].includes(priority)) throw badRequest("중요도를 확인하세요.");
  if (title !== undefined && !title.trim()) throw badRequest("제목을 입력하세요.");
  const changeDate = req.body.deadline !== undefined || dday !== undefined ? 1 : 0;
  const ddayValue = optionalDays(req.body.deadline, dday);
  if (ddayValue !== null && (!Number.isInteger(ddayValue) || Math.abs(ddayValue) > 36_500)) throw badRequest("마감일을 확인해 주세요. 오늘부터 100년 이내의 날짜를 선택하세요.");
  await run("UPDATE documents SET priority = COALESCE(?, priority), title = COALESCE(?, title), dday = CASE WHEN ? THEN ? ELSE dday END, dday_set_at = CASE WHEN ? THEN ? ELSE dday_set_at END WHERE id = ? AND user_id = ?", [priority ?? null, title === undefined ? null : cleanText(title), changeDate, ddayValue, changeDate, today(), id, req.user.id]);
  res.json(await buildDocumentDetail(id, req.user.id));
}));
app.delete("/documents/:id", authenticate, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const document = await buildDocumentDetail(id, req.user.id);
  if (!document) return res.status(404).json({ message: "문서를 찾을 수 없습니다." });
  await run("UPDATE documents SET deleted_at = ? WHERE id = ? AND user_id = ? AND deleted_at IS NULL", [new Date().toISOString(), id, req.user.id]);
  res.status(204).send();
}));
app.post("/documents/:id/restore", authenticate, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const result = await run("UPDATE documents SET deleted_at = NULL WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL", [id, req.user.id]);
  if (!result.changes) return res.status(404).json({ message: "휴지통에서 문서를 찾을 수 없습니다." });
  res.status(204).send();
}));
app.delete("/documents/:id/permanent", authenticate, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const document = await get("SELECT id FROM documents WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL", [id, req.user.id]);
  if (!document) return res.status(404).json({ message: "휴지통에서 문서를 찾을 수 없습니다." });
  await transaction(async ({ run: txRun }) => {
    await txRun("DELETE FROM tasks WHERE document_id = ?", [id]);
    await txRun("DELETE FROM summaries WHERE document_id = ?", [id]);
    await txRun("DELETE FROM documents WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL", [id, req.user.id]);
  });
  res.status(204).send();
}));
app.delete("/trash", authenticate, asyncHandler(async (req, res) => {
  await transaction(async ({ run: txRun }) => {
    await txRun("DELETE FROM tasks WHERE document_id IN (SELECT id FROM documents WHERE user_id = ? AND deleted_at IS NOT NULL)", [req.user.id]);
    await txRun("DELETE FROM summaries WHERE document_id IN (SELECT id FROM documents WHERE user_id = ? AND deleted_at IS NOT NULL)", [req.user.id]);
    await txRun("DELETE FROM documents WHERE user_id = ? AND deleted_at IS NOT NULL", [req.user.id]);
  });
  res.status(204).send();
}));
// 문서별 할 일 추가와 완료 상태 변경·삭제를 처리함
app.post("/workspace/ask", authenticate, guardAnalysis, asyncHandler(async (req, res) => {
  const {scope, question, history} = req.body;
  const rows = await all("SELECT id FROM documents WHERE user_id = ? AND deleted_at IS NULL", [req.user.id]);
  const docs = [];
  for (const row of rows) {
    const doc = await buildDocumentDetail(row.id, req.user.id);
    if (doc) docs.push(doc);
  }
  res.json(await askWorkspace(docs, scope, question, history));
}));

app.post("/documents/:id/ask", authenticate, guardAnalysis, asyncHandler(async (req, res) => {
  const doc = await buildDocumentDetail(Number(req.params.id), req.user.id);
  if (!doc) return res.status(404).json({ message: "문서를 찾을 수 없습니다." });
  res.json(await askDocument(doc, req.body.question, req.body.history));
}));

app.post("/documents/:id/tasks", authenticate, asyncHandler(async (req, res) => {
  const documentId = Number(req.params.id);
  if (!await buildDocumentDetail(documentId, req.user.id)) return res.status(404).json({ message: "문서를 찾을 수 없습니다." });
  const title = req.body.title?.trim();
  if (!title) throw badRequest("할 일 제목을 입력하세요.");
  const result = await run("INSERT INTO tasks (document_id, title, due_date, is_done) VALUES (?, ?, ?, 0)", [documentId, title, req.body.dueDate ?? null]);
  res.status(201).json({ id: result.id, title, dueDate: req.body.dueDate ?? null, isDone: false });
}));
async function findOwnedTask(id, userId) {
  return get("SELECT tasks.* FROM tasks JOIN documents ON documents.id = tasks.document_id WHERE tasks.id = ? AND documents.user_id = ? AND documents.deleted_at IS NULL", [id, userId]);
}
app.patch("/tasks/:id", authenticate, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const task = await findOwnedTask(id, req.user.id);
  if (!task) return res.status(404).json({ message: "할 일을 찾을 수 없습니다." });
  const { title, dueDate, isDone, focusToday } = req.body;
  if (focusToday !== undefined && typeof focusToday !== "boolean") throw badRequest("오늘 할 일 선택값을 확인하세요.");
  if (title !== undefined && !title.trim()) throw badRequest("할 일 제목을 입력하세요.");
  const doneValue = typeof isDone === "boolean" ? Number(isDone) : null;
  await run("UPDATE tasks SET title = COALESCE(?, title), due_date = CASE WHEN ? THEN ? ELSE due_date END, is_done = COALESCE(?, is_done), focus_date = CASE WHEN ? THEN ? ELSE focus_date END WHERE id = ?", [title?.trim(), Number(dueDate !== undefined), dueDate || null, doneValue, Number(focusToday !== undefined), focusToday ? today() : null, id]);
  res.json(formatTask(await findOwnedTask(id, req.user.id)));
}));
app.delete("/tasks/:id", authenticate, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!await findOwnedTask(id, req.user.id)) return res.status(404).json({ message: "할 일을 찾을 수 없습니다." });
  await run("DELETE FROM tasks WHERE id = ?", [id]);
  res.status(204).send();
}));

// 예상 가능한 업로드·검증·DB 오류를 일관된 JSON 응답으로 변환함
if (process.env.SERVE_WEB === "true") {
  app.use(express.static(path.resolve(serverDir, "../dist")));
}

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof AnalysisError) {
    if (error.retryAfter) res.set("Retry-After", String(error.retryAfter));
    return res.status(error.status).json({ message: error.message, code: error.code, retryAfter: error.retryAfter });
  }
  if (error instanceof multer.MulterError) return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ message: "첨부 파일은 한 개, 10MB 이하로 선택하세요." });
  if (error.code === "SQLITE_CONSTRAINT" && error.message.includes("users.email")) return res.status(409).json({ message: "이미 가입된 이메일입니다." });
  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error(error);
  res.status(status).json({ message: status === 500 ? "서버 오류가 발생했습니다." : error.message });
});

export async function startServer(port = PORT) {
  await ensureDdayColumn();
  await ensureDeletedAtColumn();
  await ensureTaskColumns();
  await ensureSettingsTable();
  return app.listen(port, process.env.BIND_HOST, () => {
    console.log(`Gemini 요약 API 서버 실행: http://localhost:${port}`);
    if (!config.geminiApiKey) console.warn("server/.env에 GEMINI_API_KEY를 설정하세요.");
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await startServer();
