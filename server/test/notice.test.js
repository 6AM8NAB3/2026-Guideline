import test from "node:test";
import assert from "node:assert/strict";
import { noticeOrder, matchesNotice } from "../../src/notice.js";
test("notice sorting and filters", () => {
  const docs = [-2,4,0,3,-1].map((dday,i) => ({dday, priority: i===1 ? 2 : 1, tasks:[]}));
  assert.deepEqual(docs.toSorted((a,b)=>noticeOrder("deadline",a,b)).map(d=>d.dday),[0,3,4,-1,-2]);
  assert.equal(docs.toSorted((a,b)=>noticeOrder("priority",a,b))[0].dday,4);
  assert.deepEqual(docs.filter(d=>matchesNotice("soon",d)).map(d=>d.dday),[0,3]);
  assert.equal(docs.filter(d=>matchesNotice("priority-2",d)).length,1);
  assert.equal(matchesNotice("done",docs[0]),false);
});

import { dashboardStats } from "../../src/notice.js";
test("대시보드 임박 문서와 할 일 완료율", () => {
  const docs = [-1,0,1,2,3,4].map(dday=>({dday,tasks:[]}));
  assert.deepEqual(dashboardStats(docs),{urgentCount:4,total:0,done:0,progress:null});
  docs[0].tasks.push({isDone:false});
  docs[1].tasks.push({isDone:false});
  for (const percent of [0,50,100]) {
    assert.equal(dashboardStats(docs).progress,percent);
    if(percent<100) docs[percent/50].tasks[0].isDone = true;
  }
});

test("마감 없는 문서는 임박 집계에서 제외하고 마지막에 표시", () => {
  const docs = [null, -1, 0, 1].map(dday => ({dday, tasks: []}));
  assert.equal(dashboardStats(docs).urgentCount, 2);
  assert.deepEqual(docs.sort((a,b) => noticeOrder("deadline",a,b)).map(d=>d.dday), [0,1,-1,null]);
});
