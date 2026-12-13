export class AnalysisError extends Error {
  constructor(status, code, message, retryAfter) {
    super(message);
    this.name = "AnalysisError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export const invalidOutput = () => new AnalysisError(
  502,
  "INVALID_AI_RESPONSE",
  "AI 응답을 확인할 수 없습니다. 잠시 후 다시 분석해 주세요.",
);
