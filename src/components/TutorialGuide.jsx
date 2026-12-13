// 서비스의 문서 등록부터 할 일 관리까지 단계별 사용 가이드를 보여줌
function TutorialGuide({ tutorialStep, onClose, onSelectStep }) {
  const steps = [
    { title: "문서 등록", text: "안내문이나 수업 자료를 추가해 핵심 내용을 정리할 준비를 합니다.", detail: "파일 또는 원문 추가", hint: "파일은 PDF, DOCX, TXT 형식을 지원합니다.", sampleTitle: "새 문서 등록", sampleDescription: "파일을 선택하거나 원문을 직접 입력하세요.", sampleLines: ["여름방학 특강 신청 안내.pdf", "PDF · 2.4 MB"], chip: "PDF · DOCX · TXT", action: "문서 선택" },
    { title: "요약 확인", text: "긴 자료를 핵심 요약과 키워드로 빠르게 훑어봅니다.", detail: "요약과 키워드 확인", hint: "핵심 내용은 문서 상세에서 다시 확인할 수 있습니다.", sampleTitle: "여름방학 특강 신청 안내", sampleDescription: "신청 기간과 준비물을 확인하세요.", sampleLines: ["특강 신청 기간을 확인하고 신청서를 제출합니다.", "준비물과 제출 방법을 미리 확인하세요."], chip: "신청 · 방학 · 준비물", action: "상세 내용 보기" },
    { title: "할 일 관리", text: "문서에서 챙겨야 할 항목을 할 일로 관리하고 완료 상태를 표시합니다.", detail: "할 일과 기한 관리", hint: "대시보드에서 남은 일을 한눈에 확인할 수 있습니다.", sampleTitle: "추출된 할 일", sampleDescription: "문서에서 챙겨야 할 항목", sampleLines: ["특강 신청서 제출", "준비물 확인"], chip: "마감일 2026.09.03", action: "할 일 확인" },
  ];
  const activeStep = steps[tutorialStep];

  return (
    <main className="tutorial-backdrop" aria-labelledby="tutorial-title">
      <section className="tutorial-page">
        <header className="tutorial-header"><strong>요약바다</strong></header>
        <section className="tutorial-hero" aria-label="요약바다 사용 가이드">
          <div className="tutorial-hero-copy">
            <span className="tutorial-eyebrow">YOYAKBADA · QUICK START</span>
            <h1 id="tutorial-title">문서 정리의 시작부터 완료까지</h1>
            <p>세 단계만 따라오면 자료를 요약하고 해야 할 일까지 한곳에서 관리할 수 있어요.</p>
          </div>
          <div className="tutorial-hero-progress">
            <strong>시작 가이드</strong><span>0{tutorialStep + 1} / 03 단계</span>
            <div className="tutorial-progress-track"><i style={{ width: `${((tutorialStep + 1) / steps.length) * 100}%` }} /></div>
          </div>
        </section>
        <section className="tutorial-walkthrough">
          <div className="tutorial-step-column">
            <div className="tutorial-step-nav" role="tablist" aria-label="가이드 단계">
              {steps.map((step, index) => (
                <button key={step.title} type="button" role="tab" aria-selected={index === tutorialStep} aria-current={index === tutorialStep ? "step" : undefined} className={index === tutorialStep ? "active" : ""} onClick={() => onSelectStep(index)}>
                  <span className="tutorial-step-number">0{index + 1}</span>
                  <span className="tutorial-step-copy"><strong>{step.title}</strong><small>{step.detail}</small></span>
                  <span className="tutorial-step-arrow">{index === tutorialStep ? "›" : ""}</span>
                </button>
              ))}
            </div>
            <article key={activeStep.title} className="tutorial-active-step" role="tabpanel">
              <strong>{activeStep.title} · 시작 팁</strong><p>{activeStep.hint}</p>
            </article>
          </div>
          <div className="tutorial-live-preview" aria-label={`${activeStep.title} 기능 미리보기`}>
            <div className="tutorial-preview-top"><strong>{activeStep.title} 미리보기</strong><span>STEP 0{tutorialStep + 1} / 03</span></div>
            <article key={activeStep.title} className="tutorial-preview-card">
              <span className="tutorial-preview-label">{activeStep.sampleTitle}</span>
              <p className="tutorial-preview-description">{activeStep.sampleDescription}</p>
              {tutorialStep === 0 ? (
                <><div className="tutorial-preview-drop"><strong>파일을 추가해 시작하기</strong><span>또는 원문 내용을 붙여 넣으세요</span></div><div className="tutorial-preview-file"><span>{activeStep.sampleLines[0]}</span><small>{activeStep.sampleLines[1]}</small></div></>
              ) : tutorialStep === 1 ? (
                activeStep.sampleLines.map((line, index) => <div className={`tutorial-preview-summary summary-${index + 1}`} key={line}>{line}</div>)
              ) : activeStep.sampleLines.map((line, index) => (
                <div className="tutorial-preview-task" key={line}><i /><span>{line}</span><small>{index === 0 ? "09.03" : "기한 없음"}</small></div>
              ))}
              <footer className="tutorial-preview-card-footer"><span>{activeStep.chip}</span><strong>{activeStep.action}</strong></footer>
            </article>
            <footer className="tutorial-preview-bottom"><span>{activeStep.text}</span></footer>
          </div>
        </section>
        <footer className="tutorial-footer"><span>모든 단계를 확인했다면 계정을 만들고 문서를 관리해 보세요.</span><button className="tutorial-next" onClick={onClose}>로그인 · 회원가입으로 계속 →</button></footer>
      </section>
    </main>
  );
}

export default TutorialGuide;
