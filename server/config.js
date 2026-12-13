import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";

export const serverDir = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(serverDir, ".env");
if (fs.existsSync(envPath) && typeof loadEnvFile === "function") loadEnvFile(envPath);

const secretPath = path.join(serverDir, ".jwt-secret");
const configuredJwtSecret = process.env.JWT_SECRET?.trim();
if (!configuredJwtSecret && !fs.existsSync(secretPath)) {
  fs.writeFileSync(secretPath, randomBytes(48).toString("hex"), { mode: 0o600 });
}
const jwtSecret = configuredJwtSecret || fs.readFileSync(secretPath, "utf8").trim();

function positiveInteger(name, fallback) {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

export const config = {
  port: positiveInteger("PORT", 4000),
  jwtSecret,
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || "",
  geminiModel: process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
  timeoutMs: positiveInteger("GEMINI_TIMEOUT_MS", 60_000),
  maxInputChars: positiveInteger("AI_MAX_INPUT_CHARS", 30_000),
  uploadDir: process.env.UPLOAD_DIR || path.join(serverDir, "uploads"),
};
