import { useLayoutEffect, useRef, useState } from "react";
import "./welcome.css";

const steps = [
  ["문서 등록", "이 공지,|언제까지였더라?", "파일을 올리거나 공지를 붙여 넣어 보세요. 요약바다가 마감일과 챙길 일을 찾아드려요."],
  ["핵심 요약", "핵심은 그대로,|기본은 세 줄이에요.", "예시의 숫자를 눌러 요약이 어떻게 달라지는지 살펴보세요. 실제 공지는 3~10줄 중 선택할 수 있어요."],
  ["할 일 관리", "서명은 받았고,|이제 뭐가 남았죠?", "첫 번째 할 일을 체크해 보세요. 요약을 짧게 읽어도 원문에서 찾은 할 일은 그대로 남아요."],
  ["문서 AI", "헷갈리는 건|바로 물어보세요.", "문서를 열고 오른쪽 아래 웃는 얼굴을 누르면 문서 내용을 바탕으로 답해 드려요."],
];
const examples = {
  3: ["웹 개발에 관심 있는 학생을 위한 여름방학 소프트웨어 특강입니다.", "보호자 서명을 받은 신청서를 금요일 오후 5시까지 제출합니다.", "첫 수업에는 개인 노트북을 지참합니다."],
  4: ["여름방학에 소프트웨어 특강이 열립니다.", "웹 개발에 관심 있는 학생이 대상입니다.", "보호자 서명을 받은 신청서를 금요일 오후 5시까지 제출합니다.", "첫 수업에는 개인 노트북을 지참합니다."],
  5: ["여름방학에 소프트웨어 특강이 열립니다.", "웹 개발에 관심 있는 학생이 대상입니다.", "신청서에는 보호자 서명이 필요합니다.", "금요일 오후 5시까지 신청서를 제출합니다.", "첫 수업에는 개인 노트북을 지참합니다."],
};
const tasks = ["보호자 서명 받기", "특강 신청서 제출하기", "노트북 챙기기"];

function Sample({step}) {
  const [count,setCount] = useState(3);
  const [done,setDone] = useState([]);
  const [asked,setAsked] = useState(false);
  if (!step) return <article className="notice-example">
    <div className="paper-meta">가정통신문 <span>여름 특강 신청 안내.pdf</span></div>
    <h2>여름방학 소프트웨어 특강 신청 안내</h2>
    <p>여름방학 동안 웹 개발에 관심 있는 학생을 대상으로 소프트웨어 특강을 운영합니다.</p>
    <p>참가를 원하는 학생은 <mark>보호자 서명</mark>을 받은 신청서를 <mark>금요일 오후 5시까지</mark> 제출해 주세요.</p>
    <p>첫 수업에는 <mark>개인 노트북</mark>을 가져오시기 바랍니다.</p>
  </article>;
  return <div className="sea-sample">
    <div className="sea-meta">예시 문서 <span>여름 특강 신청 안내</span></div>
    {step === 1 && <>
      <h2>핵심 요약</h2>
      <div className="sea-options">{[3,4,5].map(n => <button key={n} aria-pressed={count===n} onClick={()=>setCount(n)}>{n}줄</button>)}</div>
      <div key={count} className="sea-enter">{examples[count].map(line=><p key={line}>{line}</p>)}</div>
    </>}
    {step === 2 && <>
      <h2>남은 할 일 <em aria-live="polite">{3-done.length}개</em></h2>
      <div className="sea-track"><i style={{width:done.length/3*100+"%"}}/></div>
      {tasks.map(t=><label key={t}><input type="checkbox" checked={done.includes(t)} onChange={()=>setDone(done.includes(t)?done.filter(v=>v!==t):[...done,t])}/><span>{t}</span></label>)}
    </>}
    {step === 3 && <>
      <h2>요약바다 AI</h2>
      <button className="sea-query" onClick={()=>setAsked(true)}>신청 전에 뭘 준비해야 해? ↗</button>
      <div aria-live="polite">{asked ? <p className="sea-enter">먼저 보호자 서명을 받으세요. 서명한 신청서는 금요일 오후 5시까지 제출하면 돼요.</p> : <p>위 질문을 눌러 답변을 확인해 보세요.</p>}</div>
    </>}
  </div>;
}

export default function TutorialGuide({ onClose }) {
  const viewport = useRef(null);
  useLayoutEffect(() => {
    const root = viewport.current;
    const clamp = n => Math.min(1, Math.max(0, n));
    const elements = root.querySelectorAll(".sea-part, .sea-stage, .sea-sample, footer");
    let frame;
    function update() {
      const height = root.clientHeight;
      const trigger = root.getBoundingClientRect().top + height * .86;
      const positions = Array.from(elements, el => el.getBoundingClientRect().top);
      elements.forEach((el, i) => {
        if (positions[i] <= trigger) el.classList.add("in-view");
        else if (positions[i] > trigger + height * .16) el.classList.remove("in-view");
      });
      root.style.setProperty("--ink", clamp(root.scrollTop / (height*.12))*100+"%");
      root.style.setProperty("--ink2", clamp((root.scrollTop/height-.04)/.12)*100+"%");
      root.style.setProperty("--read", clamp(root.scrollTop / Math.max(1,root.scrollHeight-height)));
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(root);
    root.querySelectorAll("section").forEach(section => observer.observe(section));
    root.addEventListener("scroll",schedule,{passive:true});
    update();
    return () => {
      root.removeEventListener("scroll",schedule);
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  },[]);

  return <main className="sea" ref={viewport} tabIndex={0} aria-label="요약바다 사용 가이드">
    <header>
      <div><strong><svg aria-hidden="true" width="32" height="23" viewBox="0 0 32 23"><path d="M2 8 Q8 1 16 7 T30 5 M2 17 Q8 10 16 16 T30 14" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/></svg>요약바다</strong></div>
    </header>
    <div className="sea-intro">
      <h1>긴 공지는 짧게, <span>할 일은 한눈에.</span></h1>
      <p>공지 한 장을 올리면 요약바다가 마감일과 준비물을 찾아 체크리스트로 정리해 드려요.</p>
    </div>
    {steps.map(([name,title,body],i)=>
      <section key={name} aria-label={name}>
        <div className="sea-part">
          <div className="sea-chapter">0{i+1} · {name}</div>
          <h2 className="chapter-title">{title.split("|")[0]}<br/>{title.split("|")[1]}</h2>
          <p>{body}</p>
        </div>
        <div className="sea-stage">
          {i===0 && <svg className="paperclip" aria-hidden="true" viewBox="0 0 34 72"><path d="M29 30V15C29-1 5-1 5 15v42c0 15 18 15 18 0V21c0-9-11-9-11 0v29" stroke="currentColor" fill="none" strokeWidth="4" strokeLinecap="round"/></svg>}
          <Sample step={i}/>
        </div>
        {i === steps.length - 1 && (
          <footer>
            <button onClick={() => onClose("login")}>로그인</button>
            <button onClick={() => onClose("register")}>회원가입 →</button>
          </footer>
        )}
      </section>)}
  </main>;
}
