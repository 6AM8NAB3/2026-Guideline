import { useEffect, useRef, useState } from "react";

const modes = {
  dashboardEmpty: ["대시보드", "대시보드에서 무엇을 확인할 수 있을까요?", "첫 공지는 어떻게 등록해?", "마감 임박 기준은 뭐야?", "완료율은 어떻게 계산해?"],
  listEmpty: ["문서 목록", "문서를 정리하는 방법을 알려드릴게요.", "문서 목록에 공지를 추가하려면?", "중요도순으로 어떻게 정렬해?", "삭제한 문서를 복구하려면?"],
  tasksEmpty: ["전체 할 일", "할 일을 관리하는 방법을 알아볼까요?", "첫 할 일을 어떻게 등록해?", "오늘 할 일은 어떻게 지정해?", "완료한 일은 어떻게 확인해?"],
  createEmpty: ["새 문서 등록", "첫 문서 분석을 도와드릴게요.", "어떤 파일을 올릴 수 있어?", "요약 길이는 어떻게 바꿔?", "마감일이 없어도 저장할 수 있어?"],
  detailEmpty: ["문서 상세", "문서 상세 기능을 알아볼까요?", "문서를 다시 요약하려면?", "문서 제목은 어떻게 수정해?", "할 일을 직접 추가하려면?"],
  dashboard: ["전체 공지", "어떤 공지를 먼저 확인할까요?", "가장 중요한 공지 3개와 이유는?", "이번 주 마감 일정 정리해 줘", "오늘 가장 먼저 할 일은?"],
  tasks: ["전체 할 일", "남은 일을 언제 처리할지 정해 볼까요?", "미완료 작업을 기한순으로 정리해 줘", "기한이 지난 일은?", "오늘 할 일과 나중에 할 일을 나눠 줘"],
  list: ["모든 문서 비교", "어떤 문서를 찾고 있나요?", "비슷한 공지끼리 묶어 줘", "제출 서류가 있는 문서는?", "문서별 핵심 내용을 한 줄씩 알려 줘"],
  selectedList: ["선택한 문서", "선택한 공지에서 무엇을 찾을까요?", "이 공지는 누구를 위한 거야?", "신청 방법만 찾아 줘", "관련 링크와 문의처가 있어?"],
  detail: ["현재 문서", "이 문서에서 무엇을 찾아드릴까요?", "핵심만 3줄로 요약해 줘", "제출 조건과 기한은?", "빠진 할 일을 찾아 줘"],
  create: ["참고 문서", "저장된 참고 문서에서 무엇을 확인할까요?", "이 문서의 제목을 추천해 줘", "필수 준비물을 정리해 줘", "주의할 조건은?"],
};

function TypedAnswer({ text, active, log, children }) {
  const [count, setCount] = useState(() =>
    !active || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? text.length : 0
  );
  const finished = count >= text.length;
  useEffect(() => {
    if (finished) return;
    const parts = Array.from(new Intl.Segmenter("ko").segment(text), part => part.index + part.segment.length);
    let index = 0;
    const timer = setInterval(() => {
      setCount(parts[index++]);
      if (index === parts.length) clearInterval(timer);
    }, 24);
    return () => clearInterval(timer);
  }, [text, finished]);
  useEffect(() => {
    const box = log.current;
    if (active && box && box.scrollHeight - box.scrollTop - box.clientHeight < 65) box.scrollTo({top: box.scrollHeight});
  }, [count, active, log]);
  return <>
    <p aria-label={text}><span aria-hidden="true">{text.slice(0, count)}</span></p>
    {finished && children}
  </>;
}

function DocumentChat({ ask, save, tasks, active, mode }) {
  const [, greeting, ...prompts] = modes[mode];
  const [turns, setTurns] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const log = useRef(null);
  useEffect(() => {
    if (active) log.current.scrollTop = log.current.scrollHeight;
  }, [active, turns, busy]);

  async function run(action, work) {
    if (busy) return;
    setBusy(action);
    setError("");
    try { await work(); }
    catch (e) { setError(e.message); }
    finally { setBusy(""); }
  }

  function send(text) {
    const question = text.trim();
    if (!question || busy) return;
    if (/^(?:안녕(?:하세요|하십니까|하세용|해|하셔요)?|반가워요?|반갑습니다|하이|ㅎㅇ|hello|hi)[\s.!?~ㅋㅎ^👋😊]*$/iu.test(question)) {
      setTurns(old => [...old, { question, answer: "안녕하세요! 오늘은 어떤 게 궁금하세요?", suggestions: [] }]);
      setDraft("");
      setError("");
      return;
    }
    setDraft(question);
    run("ask", async () => {
      const history = turns.slice(-6).map(({ question, answer }) => ({ question, answer }));
      const reply = await ask(question, history);
      setTurns(old => [...old, { question, ...reply }]);
      setDraft("");
    });
  }

  const messages = busy === "ask" ? [...turns, { question: draft, pending: true }] : turns;
  return <section className="ai-panel doc-chat">
    <header>
      {turns.length > 0 && <button disabled={!!busy} onClick={() => { setTurns([]); setError(""); }}>대화 지우기</button>}
    </header>
    <div ref={log} className="chat-log" aria-live="polite">
      {!turns.length && !busy && <p>{greeting}</p>}
      {messages.map((turn, i) => <article key={i}>
        <b>{turn.question}</b>
        {turn.pending ? <p key="waiting" role="status">
          대답을 생각하고 있어요<span className="chat-dots" aria-hidden="true"><i /><i /><i /></span>
        </p> : <TypedAnswer active={active && i === messages.length - 1} log={log} text={turn.answer.includes("출처: Open-Meteo") ? turn.answer.split("\n출처: Open-Meteo")[0] : turn.answer.replace(/([가-힣][.!?])[ \t]+/g, "$1\n")}>
        {turn.answer.includes("출처: Open-Meteo") && <small>출처 · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>{turn.answer.split("출처: Open-Meteo")[1]}</small>}
        {turn.excerpts?.length > 0 && <details className="chat-evidence">
          <summary>원문 근거 {turn.excerpts.length}개</summary>
          <ol>{turn.excerpts.map(quote => <li key={quote}><blockquote>{quote}</blockquote></li>)}</ol>
        </details>}
        {turn.suggestions.map(title => {
          const added = tasks.some(t => t.title.trim() === title);
          return <button key={title} disabled={!!busy || added} onClick={() => run("save", () => save(title))}>
            {added ? "✓ 추가됨" : "+ 할 일 추가"} · {title}
          </button>;
        })}
        </TypedAnswer>}
      </article>)}
      {error && <p role="alert">{error}</p>}
    </div>
    <div className="chat-prompts">{prompts.map(q =>
      <button key={q} disabled={!!busy} onClick={() => send(q)}>{q}</button>)}</div>
    <form onSubmit={e => { e.preventDefault(); send(draft); }}>
      <textarea rows={1} onKeyDown={e => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send(draft);
          }
        }} aria-label={mode.endsWith("Empty") ? "AI에 질문하기" : "문서에 질문하기"} maxLength={1000} value={draft} disabled={!!busy}
        onChange={e => setDraft(e.target.value)} placeholder={greeting} />
      <button disabled={!!busy || !draft.trim()}>질문하기</button>
    </form>
  </section>;
}

import "./floating-chat.css";

export default function FloatingChat({ documents, currentId, ask, save, page, askAll }) {
  const [help, setHelp] = useState(false);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState({});
  const [visited, setVisited] = useState([]);
  const trigger = useRef(null);
  const panel = useRef(null);
  const chosen = documents.some(d => d.id === selected[page]) ? selected[page] : null;
  const id = currentId ?? (page === "list" ? chosen : page === "create" ? chosen ?? documents[0]?.id : null);
  const mode = !documents.length ? page + "Empty" : page === "list" && id ? "selectedList" : page;
  const session = page + "-" + (id ?? "all");

  function close() {
    setHelp(false);
    setOpen(false);
    trigger.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const el = panel.current;
    (el.querySelector(".chat-session:not([hidden]) textarea") ?? el.querySelector("button"))?.focus({preventScroll:true});
    function escape(e) { if (e.key === "Escape") close(); }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [open, session]);

  return <aside className="chat-dock" aria-label="문서 AI">
    <div ref={panel} id="chat-panel" role="dialog" aria-label="요약바다 AI" hidden={!open}>
      <div className="chat-heading"><strong>요약바다 AI · {modes[mode][0]}</strong>
        <button type="button" className="chat-help" aria-label="Gemini 전송 정보" aria-expanded={help}
          aria-controls="chat-info" onClick={() => setHelp(!help)} onBlur={() => setHelp(false)}
          onKeyDown={e => {
            if (help && e.key === "Escape") { e.stopPropagation(); setHelp(false); }
          }}>?</button>
        <div id="chat-info" hidden={!help}><small>질문할 때 {mode.endsWith("Empty") ? "현재 질문" : id != null ? "선택한 문서 원문과 할 일" : mode === "tasks" ? "전체 문서 제목과 마감일, 중요도, 할 일" : "전체 문서 제목과 요약, 중요도, 기한, 할 일"} 및 최근 대화 6건을 Gemini에 보냅니다. 현재 날씨 조회 시에는 도시 좌표만 Open-Meteo에 보냅니다.</small></div>
        <button aria-label="채팅 닫기" onClick={close}>×</button>
      </div>
      {!documents.length ? <div className="chat-session" key={mode}>
        <DocumentChat active={open} mode={mode} ask={(q,h) => askAll(q,h,"empty")} tasks={[]} />
      </div> : <>
        {["list","detail","create"].includes(page) && <select aria-label="질문할 문서" value={id ?? ""} disabled={page === "detail"}
          onChange={e => {
            setVisited(old => [...new Set([...old, id])]);
            const nextId = Number(e.target.value) || null;
            setSelected(old => ({ ...old, [page]: nextId }));
          }}>
          {page === "list" && <option value="">전체 문서 비교</option>}
          {documents.map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
        </select>}
        {["dashboard","tasks","list"].map(scope =>
          <div className="chat-session" key={scope} hidden={scope !== page || !!id}>
            <DocumentChat active={open && scope === page && !id} mode={scope} ask={(q,h) => askAll(q,h,scope)} tasks={[]} />
          </div>)}
        {documents.filter(d => d.id === id || visited.includes(d.id)).map(d =>
          <div className="chat-session" key={d.id} hidden={id !== d.id}>
            <DocumentChat active={open && id === d.id} mode={page === "list" ? "selectedList" : page === "create" ? "create" : "detail"} tasks={d.tasks}
              ask={(q,h) => ask(d.id,q,h)} save={title => save(d.id,title)} />
          </div>)}
      </>}
    </div>
    <button ref={trigger} className="chat-launch" aria-controls="chat-panel" aria-expanded={open}
      aria-label={open ? "문서 AI 닫기" : "문서 AI 열기"} title="요약바다 AI"
      onClick={() => {
        if (open) return close();
        if (id != null) setVisited(old => [...new Set([...old,id])]);
        setOpen(true);
      }}><svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" aria-hidden="true">
        <path d="M5 11C15 0 24 19 35 8" />
        <g strokeWidth="3.8">
          <path d="M12 18v1.8" />
          <path className="wave-eye" d="M28 17v1.8" />
        </g>
        <path className="wave-wink" d="M25.5 19q2-4 5-1" />
        <path d="M16.5 22.5q3.8 5.3 7.3-.6" strokeWidth="2.5" />
        <path d="M5 32C16 22 24 41 35 29" />
      </svg></button>
  </aside>;
}
