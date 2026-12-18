import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

test("화면별 추천 질문은 문서 등록 전후 모두 서로 다르다", async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom" });
  try {
    const { default: Chat } = await vite.ssrLoadModule("/src/components/DocumentChat.jsx");
    for (const documents of [[], [{id:1, title:"공지", tasks:[]}]]) {
      const seen = new Set();
      for (const page of ["dashboard","list","tasks","create","detail"]) {
        const html = renderToStaticMarkup(createElement(Chat, {
          documents, page, currentId: page === "detail" ? documents[0]?.id : null,
        }));
        const sessions = html.split('<div class="chat-session">');
        assert.equal(sessions.length, 2);
        const prompts = sessions[1].split('class="chat-prompts">')[1].split("</div>")[0];
        const questions = [...prompts.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map(m=>m[1]);
        assert.equal(questions.length,3);
        for (const question of questions) {
          assert.ok(!seen.has(question), page + " " + question);
          seen.add(question);
        }
      }
    }
  } finally { await vite.close(); }
});
