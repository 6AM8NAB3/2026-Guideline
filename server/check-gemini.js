import { analyzeWithGemini } from "./ai/gemini.js";

const sample = "다음 주 금요일까지 수강 신청서를 제출하고, 등록 후 준비물을 확인하세요.";
try {
  const result = await analyzeWithGemini(sample, "3줄");
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(`${error.code ?? "AI_CHECK_FAILED"}: ${error.message}`);
  process.exitCode = 1;
}
