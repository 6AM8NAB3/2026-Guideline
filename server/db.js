// SQLite 연결과 순차 쿼리 실행, 트랜잭션 처리를 제공함
import sqlite3 from "sqlite3";
import path from "node:path";
import { serverDir } from "./config.js";

const sqlite = sqlite3.verbose();
const databasePath = process.env.DB_PATH || path.join(serverDir, "yoyakbada.db");
export const db = new sqlite.Database(databasePath);
db.run("PRAGMA foreign_keys = ON");

function runDirect(sql, params = []) {
  return new Promise((resolve, reject) => db.run(sql, params, function (error) {
    if (error) reject(error);
    else resolve({ id: this.lastID, changes: this.changes });
  }));
}
function allDirect(sql, params = []) {
  return new Promise((resolve, reject) => db.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows)));
}
function getDirect(sql, params = []) {
  return new Promise((resolve, reject) => db.get(sql, params, (error, row) => error ? reject(error) : resolve(row)));
}
let queue = Promise.resolve();
function enqueue(work) {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}
// 읽기·쓰기 쿼리를 한 줄로 직렬화해 SQLite 동시 접근 충돌을 줄임
export const run = (sql, params = []) => enqueue(() => runDirect(sql, params));
export const all = (sql, params = []) => enqueue(() => allDirect(sql, params));
export const get = (sql, params = []) => enqueue(() => getDirect(sql, params));
// 여러 DB 작업을 하나로 묶고 중간 실패 시 변경을 모두 되돌림
export function transaction(operation) {
  return enqueue(async () => {
    await runDirect("BEGIN IMMEDIATE");
    try {
      const result = await operation({ run: runDirect, all: allDirect, get: getDirect });
      await runDirect("COMMIT");
      return result;
    } catch (error) {
      await runDirect("ROLLBACK");
      throw error;
    }
  });
}
