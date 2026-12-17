import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { once } from "node:events";

test("계정별 설정과 AI 중요도 추천, 수동 변경 저장", async t => {
  process.env.DB_PATH = ":memory:";
  process.env.BIND_HOST = "127.0.0.1";
  process.env.JWT_SECRET = "temporary-local-settings-test-key";
  process.env.GEMINI_API_KEY = "test-key";
  const {db,run} = await import("../db.js");
  const {startServer} = await import("../server.js");
  await run("CREATE TABLE users(id INTEGER PRIMARY KEY)");
  await run("CREATE TABLE documents(id INTEGER PRIMARY KEY,user_id INTEGER,title TEXT,type TEXT,source TEXT,content TEXT,dday INTEGER)");
  await run("CREATE TABLE tasks(id INTEGER PRIMARY KEY, document_id INTEGER, title TEXT, due_date TEXT, is_done INTEGER)");
  await run("CREATE TABLE summaries(document_id INTEGER,summary_text TEXT,keywords TEXT)");
  await run("CREATE TABLE settings(user_id INTEGER PRIMARY KEY, summary_length TEXT, notify_urgent INTEGER DEFAULT 1,theme TEXT DEFAULT 'light')");
  const server = await startServer(0);
  t.after(() => {server.close();db.close();});
  if (!server.listening) await once(server,"listening");
  await run("INSERT INTO users VALUES (1),(2)");
  const http = globalThis.fetch;
  const request = async (path,body,id=1,status=200) => {
    const response = await http('http://127.0.0.1:'+server.address().port+path,{
      method:body ? (path==="/settings" || path==="/documents/1" ? "PATCH":"POST"):"GET",
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+jwt.sign({id},process.env.JWT_SECRET)},
      body:JSON.stringify(body)
    });
    const result = await response.json();
    assert.equal(response.status,status,result.message);
    return result;
  };
  const config = await request("/settings");
  assert.equal(config.autoPriority,true);
  assert.equal(config.summaryLength,"3줄");
  let withPriority;
  t.mock.method(globalThis,"fetch",async (_,options) => {
    const schema = JSON.parse(options.body).generationConfig.responseSchema;
    if (schema.properties.summary) withPriority = !!schema.properties.priority;
    const text = JSON.stringify({summary:["원서 제출은 필수입니다."],keywords:["원서"],tasks:[],priority:"높음",priorityReason:"필수 제출입니다."});
    return Response.json({candidates:[{finishReason:"STOP",content:{parts:[{text}]}}]});
  });
  const analyze = () => request("/documents/analyze-text",{content:"원서 제출은 필수입니다."});
  const preview = await analyze();
  assert.equal(withPriority,true);
  assert.equal(preview.priority,2);
  assert.equal((await request("/documents",{analysisId:preview.analysisId,deadline:"2027-01-08"},1,201)).priority,2);
  await request("/settings",{summaryLength:"7줄",autoPriority:false});
  assert.equal((await request("/settings")).summaryLength,"7줄");
  assert.deepEqual(await request("/settings",undefined,2),config);
  const manual = await analyze();
  assert.equal(withPriority,false);
  assert.equal(manual.priority,1);
  assert.equal(manual.summaryLength,"7줄");
  assert.equal((await request("/documents/1",{analysisId:manual.analysisId})).priority,2);
  assert.equal((await request("/documents/1",{priority:0})).priority,0);
  await request("/settings",{summaryLength:"2줄"},1,400);
  await request("/settings",{autoPriority:"no"},1,400);
});
