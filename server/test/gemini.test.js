import test from "node:test";
import assert from "node:assert/strict";

process.env.GEMINI_API_KEY = "test-key-for-mocked-calls";
process.env.JWT_SECRET = "test-jwt-secret-for-mocked-calls";
const { analyzeWithGemini, validateAnalysis, validateContent } = await import("../ai/gemini.js");
const { AnalysisError } = await import("../ai/errors.js");
const { createPreviewStore } = await import("../ai/preview-store.js");

const sampleAnalysis = {
  summary: ["신청서를 제출하세요.", "제출 마감은 원문에서 확인하세요.", "제출 완료 여부를 확인하세요."],
  keywords: ["신청서", "마감"],
  tasks: [{ title: "신청서 제출", dueDate: "2026-10-23", sourceExcerpt: "원문" }],
};

function geminiResponse(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), { status, headers });
}

test("validates content and the structured analysis before storage", () => {
  assert.equal(validateContent("  원문 내용  "), "원문 내용");
  assert.throws(() => validateContent("  "), (error) => error.code === "EMPTY_CONTENT");
  const result = validateAnalysis({ ...sampleAnalysis, keywords: [" 신청서 ", "신청서"] }, 3);
  assert.equal(result.summary, "신청서를 제출하세요.\n제출 마감은 원문에서 확인하세요.\n제출 완료 여부를 확인하세요.");
  assert.deepEqual(result.keywords, ["신청서"]);
  assert.equal(result.tasks[0].isDone, false);
  assert.throws(() => validateAnalysis({ ...sampleAnalysis, tasks: [{ title: "날짜 오류", dueDate: "2026-02-30" }] }, 3), AnalysisError);
});

test("uses the Gemini structured-output endpoint and returns a verified result", async () => {
  let request;
  const result = await analyzeWithGemini("원문", "3줄", {
    fetchImpl: async (url, options) => {
      request = { url, options };
      return geminiResponse({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(sampleAnalysis) }] } }] });
    },
  });
  assert.match(request.url, /gemini-3\.5-flash-lite:generateContent$/);
  assert.equal(request.options.headers["x-goog-api-key"], "test-key-for-mocked-calls");
  assert.equal(JSON.parse(request.options.body).generationConfig.responseMimeType, "application/json");
  assert.equal(result.summary, "신청서를 제출하세요.\n제출 마감은 원문에서 확인하세요.\n제출 완료 여부를 확인하세요.");
  assert.equal(result.model, "gemini-3.5-flash-lite");
});

test("maps throttling and incomplete AI responses to actionable errors", async () => {
  await assert.rejects(
    analyzeWithGemini("원문", "3줄", { fetchImpl: async () => geminiResponse({}, 429, { "retry-after": "20" }) }),
    (error) => error.status === 429 && error.code === "AI_RATE_LIMIT" && error.retryAfter === 20,
  );
  await assert.rejects(
    analyzeWithGemini("원문", "3줄", { fetchImpl: async () => geminiResponse({ candidates: [{ finishReason: "MAX_TOKENS" }] }) }),
    (error) => error.status === 502 && error.code === "INVALID_AI_RESPONSE",
  );
});

test("preview ids are private to their owner and expire", () => {
  let time = 1000;
  const store = createPreviewStore({ ttlMs: 100, now: () => time });
  const preview = store.add(7, sampleAnalysis);
  const entry = store.acquire(preview.analysisId, 7);
  assert.equal(entry.result, sampleAnalysis);
  store.release(entry);
  assert.throws(() => store.acquire(preview.analysisId, 8), (error) => error.code === "ANALYSIS_EXPIRED");
  time += 101;
  assert.throws(() => store.acquire(preview.analysisId, 7), (error) => error.code === "ANALYSIS_EXPIRED");
});
