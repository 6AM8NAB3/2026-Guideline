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
  assert.equal(result.summary, "신청서를 제출해야 합니다.\n제출 마감은 원문에서 확인해야 합니다.\n제출 완료 여부를 확인해야 합니다.");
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

test("three sentences do not limit original document tasks", async () => {
  const content = "원서를 제출하세요. 사진을 첨부하세요. 잘못 입력한 경우 재출력하세요.";
  const result = await analyzeWithGemini(content, "3줄", {
    fetchImpl: async (_, options) => {
      const req = JSON.parse(options.body);
      const isTask = !!req.generationConfig.responseSchema.properties.tasks;
      assert.equal(req.contents[0].parts[0].text, content);
      if (isTask) assert.doesNotMatch(req.systemInstruction.parts[0].text, /정확히 1개/);
      const payload = isTask ? { tasks: content.split(". ").map(title => ({
        title, sourceExcerpt: title, dueDate: null,
      })) } : { summary: ["원서를 제출하세요.", "사진이 필요합니다.", "오기재 시 재출력이 필요합니다."], keywords: ["원서"] };
      return geminiResponse({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(payload) }] } }] });
    },
  });
  assert.equal(result.summary.split("\n").length, 3);
  assert.deepEqual(result.tasks.map(t => t.title), ["원서를 제출하기", "사진을 첨부하기"]);
});

test("document chat keeps only verified quotes and new suggestions", async () => {
  const { askDocument } = await import("../ai/gemini.js");
  const doc = { title: "발표", content: "금요일까지 제출", tasks: [{title:"제출하기"}] };
  const fake = async (_, options) => {
    assert.equal(JSON.parse(JSON.parse(options.body).contents[0].parts[0].text).content, doc.content);
    const text = JSON.stringify({answer:"금요일", excerpts:["토요일"], suggestions:["제출하기","준비하기","준비하기"]});
    return geminiResponse({candidates:[{finishReason:"STOP",content:{parts:[{text}]}}]});
  };
  assert.deepEqual(await askDocument(doc, "기한은?", [], fake), {answer:"금요일", excerpts:[], suggestions:["준비하기"]});
  await assert.rejects(askDocument(doc, " ", [], fake), AnalysisError);
});

test("recover explicit checklist actions without padding a short notice", async () => {
  const text = JSON.stringify({summary:["입학원서 제출하기"],keywords:["입학원서"],tasks:[]});
  const result = await analyzeWithGemini("입학원서 제출\n증명사진 첨부\n오류 시 재출력\n신청 완료", "10줄", {
    fetchImpl: async () => geminiResponse({candidates:[{finishReason:"STOP",content:{parts:[{text}]}}]}),
  });
  assert.equal(result.summary, "입학원서 제출해야 합니다.");
  assert.deepEqual(result.tasks.map(t => t.title), ["입학원서 제출하기","증명사진 첨부하기"]);
});

test("keep prose and cap generated tasks", async () => {
  const summary = "지원자는 금요일까지 원서를 제출해야 합니다.";
  const tasks = Array.from({length:8}, (_, i) => ({title:i+"번 신청하기", dueDate:null, sourceExcerpt:null}));
  const text = JSON.stringify({summary:[summary,"제출 대상은 지원자입니다.","마감은 금요일입니다."],keywords:["원서"],tasks});
  const result = await analyzeWithGemini(summary,"3줄",{
    fetchImpl:async () => geminiResponse({candidates:[{finishReason:"STOP",content:{parts:[{text}]}}]}),
  });
  assert.equal(result.summary.split("\n")[0],summary);
  assert.equal(result.tasks.length,5);
});

test("recover checklist questions when Gemini returns no actions", async () => {
  const text = JSON.stringify({summary:["원서를 제출합니다.","단면으로 출력합니다.","서명을 확인합니다."],keywords:["원서"],tasks:[]});
  const content = "제출 체크리스트\n입학원서 1부를 단면 출력했는가?\n서명을 확인했는가?\n오류 시 재출력했는가?\n2. 추가서류\n등본을 제출했는가?";
  const result = await analyzeWithGemini(content, "3줄", {
    fetchImpl: async () => geminiResponse({candidates:[{finishReason:"STOP",content:{parts:[{text}]}}]}),
  });
  assert.deepEqual(result.tasks.map(t => t.title), ["입학원서 1부를 단면 출력하기","서명을 확인하기"]);
  assert.ok(result.tasks.every(t => content.includes(t.sourceExcerpt)));
});

test("workspace chat compares documents without sending original files", async () => {
  const {askWorkspace} = await import("../ai/gemini.js");
  const docs = [1,2].map(priority=>({title:"공지"+priority,priority,content:"private",summary:"요약",tasks:[{title:"준비",isDone:false}]}));
  for (const scope of ["list","tasks","dashboard"]) {
    const reply = await askWorkspace(docs,scope,"어떤 공지가 중요해?",[], async (_,options)=>{
      const context = JSON.parse(JSON.parse(options.body).contents[0].parts[0].text);
      assert.equal(context.documents.length,2);
      assert.equal(context.documents[1].priority,"높음");
      assert.equal(context.documents[0].content,undefined);
      assert.equal(context.documents[0].summary,scope==="tasks"?undefined:"요약");
      return geminiResponse({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify({answer:"공지2",suggestions:["추가"]})}]}}]});
    });
    assert.deepEqual(reply.suggestions,[]);
  }
});

test("3~10줄 선택에 따라 요청과 출력의 문장 수가 일치한다", async () => {
  const facts = Array.from({length:10}, (_,i) => `수업 장소는 ${i+1}관입니다.`);
  for (const length of ["1줄","2줄"]) {
    await assert.rejects(analyzeWithGemini("원문", length), /요약 길이 설정/);
  }
  for (const length of [undefined, ...facts.slice(2).map((_,i) => (i+3)+"줄")]) {
    const count = parseInt(length ?? "3줄");
    const result = await analyzeWithGemini(facts.join(" "),length,{
      fetchImpl:async(_, options) => {
        const schema = JSON.parse(options.body).generationConfig.responseSchema.properties.summary;
        if (schema) assert.deepEqual([schema.minItems,schema.maxItems],[count,count]);
        const text = JSON.stringify({summary:facts,keywords:["수업"],tasks:[]});
        return geminiResponse({candidates:[{finishReason:"STOP",content:{parts:[{text}]}}]});
      }
    });
    assert.deepEqual(result.summary.split("\n"),facts.slice(0,count));
  }
});

test("7줄 분석 중 반복된 503에서 요약을 복구하고 할 일은 원문에서 찾는다", async () => {
  let calls = 0;
  const result = await analyzeWithGemini("신청서를 제출하세요.", "7줄", {
    fetchImpl: async (_, request) => {
      if (!JSON.parse(request.body).generationConfig.responseSchema.properties.summary || ++calls < 3)
        return geminiResponse({}, 503);
      return geminiResponse({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(sampleAnalysis) }] } }] });
    },
  });
  assert.equal(calls, 3);
  assert.match(result.summary, /신청서/);
  assert.match(result.tasks[0].title, /신청서/);
});

test("날씨 지역 후속 질문과 미완료 작업 추천", async () => {
  const {weatherReply} = await import("../ai/weather.js");
  const question = "날씨 어때?";
  const {answer} = await weatherReply(question, [], []);
  const result = await weatherReply("대구", [{question,answer}], [{tasks:[
    {title:"복습하기",isDone:true},{title:"신청서 작성하기",isDone:false}
  ]}], async url => {
    assert.ok(!url.includes("신청서"));
    return geminiResponse({current:{temperature_2m:6,weather_code:61,time:"2026-12-16T17:00"}});
  });
  assert.match(result.answer,/대구.*6°C.*비/);
  assert.match(result.answer,/신청서 작성하기/);
  assert.doesNotMatch(result.answer,/복습/);
  assert.equal(await weatherReply("날씨 관련 공지 요약해줘",[],[]),null);
});

test("마감일은 원문과 일치하는 유효한 날짜만 사용한다", async () => {
  const {sourceDeadline, remainingDays} = await import("../ai/deadline.js");
  for (const format of ["2027년 3월 1일","2027. 03. 01.", "2027-03-01"]) {
    assert.equal(sourceDeadline(format, "2027-03-01"), "2027-03-01");
  }
  assert.equal(sourceDeadline("3월 1일", "2027-03-01"), "");
  assert.equal(sourceDeadline("2027년 2월 29일", "2027-02-29"), "");
  assert.equal(sourceDeadline("기한 없음", null), "");
  assert.equal(remainingDays("2027-01-01", "2026-12-31"), 1);
  assert.ok(Number.isNaN(remainingDays("", "2026-12-31")));
});

test("원문 근거는 PDF 공백 차이를 허용하고 중복과 없는 문장을 제외한다", async () => {
  const {verifiedExcerpts} = await import("../ai/gemini.js");
  const long = "자료 제출 방법 ".repeat(36).trim();
  assert.deepEqual(verifiedExcerpts("기한\n금요일까지 제출. "+long,
    [long,"금요일까지","기한 금요일까지 제출.","없는 문장",long]), ["기한\n금요일까지 제출.",long]);
});

test("제출 외에 독립적인 PDF 준비를 보완하고, 선택·주최 측 업무와 중복은 제외한다",async()=>{
  const content="신청서와 보호자 동의서를 제출해야 합니다. 발표 자료는 PDF 형식으로 준비합니다. 학교에서 간식을 준비합니다. 개인 물병은 선택 지참입니다.";
  const tasks=[{title:"신청서와 보호자 동의서 제출하기",dueDate:null,sourceExcerpt:"신청서와 보호자 동의서를 제출해야 합니다."}];
  const fake=async()=>geminiResponse({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify({tasks,summary:["신청 안내입니다.","보호자 동의서가 필요합니다.","발표 자료는 PDF로 준비합니다."],keywords:["신청"]})}]}}]});
  for(const length of ["3줄","10줄"]){
    const result=await analyzeWithGemini(content,length,{fetchImpl:fake});
    assert.deepEqual(result.tasks.map(t=>t.title),[tasks[0].title,"발표 자료 PDF 형식으로 준비하기"]);
    assert.equal(result.tasks[1].dueDate,null);
    assert.equal(result.tasks[1].sourceExcerpt,"발표 자료는 PDF 형식으로 준비합니다.");
  }
  tasks.push({title:"PDF 발표자료 준비하기",dueDate:null,sourceExcerpt:null});
  assert.equal((await analyzeWithGemini(content,"3줄",{fetchImpl:fake})).tasks.length,2);
});

test("첫 문서 등록 전 채팅에는 저장된 문서를 전송하지 않는다", async () => {
  const { askWorkspace } = await import("../ai/gemini.js");
  for (const docs of [[], [{ title: "비공개", tasks: [] }]]) {
    const reply = await askWorkspace(docs, "empty", "첫 문서는 어떻게 등록해?", [], async (_, options) => {
      const context = JSON.parse(JSON.parse(options.body).contents[0].parts[0].text);
      assert.deepEqual(context.documents, []);
      return geminiResponse({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify({ answer: "새 문서 등록을 눌러 주세요." }) }] } }] });
    });
    assert.match(reply.answer, /새 문서 등록/);
  }
});

test("할 일 등록 안내는 처음 쓰는 사람과 이미 요약한 사람을 구분한다", async () => {
  const { askWorkspace, askDocument } = await import("../ai/gemini.js");
  const offline = () => assert.fail("등록 방법에는 외부 호출이 필요하지 않음");
  const first = await askWorkspace([], "empty", "내일 과제 제출을 할 일로 등록해 줘", [], offline);
  assert.match(first.answer, /먼저 문서를 요약/);
  assert.match(first.answer, /분석 결과 저장/);
  const saved = await askDocument({}, "할일 추가 어떻게 해?", [], offline);
  assert.match(saved.answer, /이미 요약해 둔 문서/);
  assert.deepEqual(saved.suggestions, []);
});

test("할 일 요청만 시간 초과되면 요약과 원문 할 일을 반환한다", async () => {
  const result = await analyzeWithGemini("신청서를 제출하세요.", "3줄", {
    fetchImpl: async (_, request) => {
      if (!JSON.parse(request.body).generationConfig.responseSchema.properties.summary)
        throw new DOMException("timeout", "TimeoutError");
      return geminiResponse({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(sampleAnalysis) }] } }] });
    },
  });
  assert.match(result.summary, /신청서/);
  assert.match(result.tasks[0].title, /신청서/);
});

test("요약이 실패하면 진행 중인 할 일 요청도 중단한다", async () => {
  let pending;
  await assert.rejects(analyzeWithGemini("신청서를 제출하세요.", "3줄", {
    fetchImpl: async (_, request) => {
      if (JSON.parse(request.body).generationConfig.responseSchema.properties.summary)
        return geminiResponse({}, 403);
      pending = request.signal;
      return new Promise((_, reject) => pending.addEventListener("abort", () => reject(pending.reason)));
    },
  }), { code: "AI_CONFIGURATION" });
  assert.equal(pending.aborted, true);
});

test("요약 시간 초과 시 원문 발췌와 완료된 할 일을 함께 제공한다", async () => {
  const content = "캠프 안내\n신청 마감 12월 23일\n신청서 제출\n준비물 노트북";
  const result = await analyzeWithGemini(content, "3줄", {
    fetchImpl: async (_, request) => {
      if (JSON.parse(request.body).generationConfig.responseSchema.properties.summary)
        throw new DOMException("timeout", "TimeoutError");
      return geminiResponse({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(sampleAnalysis) }] } }] });
    },
  });
  assert.equal(result.model, "extractive");
  assert.equal(result.summary, "신청 마감 12월 23일\n신청서 제출\n준비물 노트북");
  assert.match(result.tasks[0].title, /신청서/);
});

test("3줄은 날짜와 소수점을 보존하며 한 줄에 한 문장만 반환한다", async () => {
  const result = await analyzeWithGemini("캠프 공지", "3줄", {
    fetchImpl: async (_, options) => {
      const schema = JSON.parse(options.body).generationConfig.responseSchema.properties.summary;
      if (schema) assert.deepEqual([schema.minItems, schema.maxItems], [3,3]);
      const text = JSON.stringify({...sampleAnalysis, summary: [
        "마감은 2026.12.21입니다. 비용은 1.5만원입니다.", "학생증이 필요합니다.", "추가 문장입니다."
      ]});
      return geminiResponse({candidates:[{finishReason:"STOP",content:{parts:[{text}]}}]});
    },
  });
  assert.equal(result.summary,"마감은 2026.12.21입니다.\n비용은 1.5만원입니다.\n학생증이 필요합니다.");
});
