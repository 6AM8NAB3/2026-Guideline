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
