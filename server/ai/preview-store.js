import { randomUUID } from "node:crypto";
import { AnalysisError } from "./errors.js";

export function createPreviewStore({ ttlMs = 30 * 60 * 1000, now = Date.now } = {}) {
  const entries = new Map();
  function prune() {
    for (const [id, entry] of entries) {
      if (entry.expiresAt <= now()) entries.delete(id);
    }
  }
  return {
    add(userId, result) {
      prune();
      const analysisId = randomUUID();
      const expiresAt = now() + ttlMs;
      entries.set(analysisId, { userId, result, expiresAt, saving: false, documentId: null });
      return { ...result, analysisId, expiresAt: new Date(expiresAt).toISOString() };
    },
    acquire(analysisId, userId) {
      prune();
      const entry = entries.get(analysisId);
      if (!entry || entry.userId !== userId) {
        throw new AnalysisError(409, "ANALYSIS_EXPIRED", "분석 결과가 만료되었습니다. AI 분석을 다시 실행하세요.");
      }
      if (entry.saving) throw new AnalysisError(409, "ANALYSIS_SAVING", "분석 결과를 저장하고 있습니다.");
      entry.saving = true;
      return entry;
    },
    release(entry) { entry.saving = false; },
  };
}
