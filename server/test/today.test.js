import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { once } from "node:events";

test("오늘 할 일 선택과 해제는 다른 사용자의 작업, 완료 상태, 기한에 영향을 주지 않는다", async t => {
  process.env.DB_PATH = ":memory:";
  process.env.JWT_SECRET = "temporary-test-only-key-for-task-selection";
  process.env.BIND_HOST = "127.0.0.1";
  const {db,run,get} = await import("../db.js");
  const {startServer} = await import("../server.js");
  await run("CREATE TABLE users(id INTEGER PRIMARY KEY)");
  await run("CREATE TABLE documents(id INTEGER PRIMARY KEY,user_id INTEGER)");
  await run("CREATE TABLE tasks(id INTEGER PRIMARY KEY, document_id INTEGER, title TEXT, due_date TEXT, is_done INTEGER)");
  const server = await startServer(0);
  t.after(() => {server.close(); db.close();});
  if (!server.listening) await once(server,"listening");
  await run("INSERT INTO users VALUES(1),(2)");
  await run("INSERT INTO documents (id,user_id) VALUES (1,1)");
  await run("INSERT INTO tasks(id, document_id,title,due_date,is_done) VALUES(1,1,'신청하기','2027-01-08',0)");
  const patch = (body,id=1) => fetch('http://127.0.0.1:'+server.address().port+'/tasks/1',{
    method:'PATCH',headers:{'Content-Type':'application/json',Authorization:'Bearer '+jwt.sign({id},process.env.JWT_SECRET)}, body:JSON.stringify(body)
  });
  assert.equal((await patch({focusToday:true},2)).status,404);
  assert.equal((await patch({focusToday:"yes"})).status,400);
  const selected = await (await patch({focusToday:true})).json();
  assert.equal(selected.focusDate,new Date(Date.now()+32400000).toISOString().slice(0,10));
  assert.equal((await get("SELECT focus_date FROM tasks")).focus_date,selected.focusDate);
  assert.equal((await (await patch({isDone:true})).json()).focusDate,selected.focusDate);
  const removed = await (await patch({focusToday:false})).json();
  assert.equal(removed.focusDate,null);
  assert.equal(removed.isDone,true);
  assert.equal(removed.dueDate,"2027-01-08");
});
