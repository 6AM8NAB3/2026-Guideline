// 로그인·회원가입 화면과 사용자 환경 설정 화면을 구성함
import "./preferences.css";

// 로그인과 회원가입 입력을 보여주고 선택한 인증 동작을 호출함
export function AuthPage({ onReturn, authMode, onAuthModeChange, name, onNameChange, email, onEmailChange, password, onPasswordChange, error, onClearError, onLogin, onRegister }) {
  const isLogin = authMode === "login";
  const changeMode = (mode) => {
    onAuthModeChange(mode);
    onClearError();
  };

  return (
    <main className="login-page">
      <form className="login-form" onSubmit={isLogin ? onLogin : onRegister}>
        <div className="auth-tabs" role="tablist" aria-label="계정 메뉴">
          <button type="button" className={isLogin ? "selected" : ""} onClick={() => changeMode("login")}>로그인</button>
          <button type="button" className={!isLogin ? "selected" : ""} onClick={() => changeMode("register")}>회원가입</button>
        </div>
        {!isLogin && <><label htmlFor="name">이름</label><input id="name" value={name} onChange={(event) => onNameChange(event.target.value)} required /></>}
        <label htmlFor="email">이메일</label>
        <input id="email" type="email" autoComplete="username" placeholder="you@example.com" value={email} onChange={(event) => onEmailChange(event.target.value)} required />
        <label htmlFor="password">비밀번호</label>
        <input id="password" type="password" autoComplete={isLogin ? "current-password" : "new-password"} placeholder="비밀번호 입력" value={password} onChange={(event) => onPasswordChange(event.target.value)} minLength={!isLogin ? 8 : undefined} maxLength="128" required />
        <button>{isLogin ? "로그인" : "회원가입"}</button>
        {error && <p className="error">{error}</p>}
        <p className="auth-switch">
          {isLogin ? <>계정이 없으신가요? <button type="button" onClick={() => changeMode("register")}>회원가입</button></> : <>이미 계정이 있으신가요? <button type="button" onClick={() => changeMode("login")}>로그인</button></>}
        </p>
        {onReturn && <div className="auth-switch"><button type="button" onClick={onReturn}>기존 계정으로 돌아가기</button></div>}
      </form>
    </main>
  );
}

// 요약 길이와 화면 설정을 수정하고 저장·가이드·로그아웃 동작을 제공함
export function SettingsPage({ settings, saved, onSettingsChange, isSaving, onSave, onReplayGuide, onLogout }) {
  const update = (changes) => onSettingsChange((current) => ({ ...current, ...changes }));

  return (
    <section className="settings-page">
      <span className="dashboard-eyebrow">환경 설정</span>
      <h1>설정</h1>
      <p className="page-subtitle">문서 분석과 화면 표시 방식을 내 계정에 맞게 설정하세요.</p>
      <form className="settings-guide-card settings-form preferences" onSubmit={onSave}>
        <fieldset disabled={isSaving}>
          <legend>문서 분석</legend>
          <label><span>기본 요약 길이<small>새 문서와 재분석에 사용할 줄 수입니다.</small></span>
            <select aria-label="기본 요약 길이" value={settings.summaryLength} onChange={e => update({ summaryLength:e.target.value })}>
              {Array.from({length:8}, (_,i) => <option key={i}>{i+3}줄</option>)}
            </select>
          </label>
          <label><span>AI 중요도 자동 분류<small>필수 여부와 마감일을 살펴 중요도를 추천합니다. 저장 전에 바꿀 수 있어요.</small></span>
            <input type="checkbox" role="switch" checked={settings.autoPriority} onChange={e => update({autoPriority:e.target.checked})} />
          </label>
        </fieldset>
        <fieldset disabled={isSaving}>
          <legend>화면 표시</legend>
          <label><span>D-Day 임박 강조<small>저장하면 대시보드와 공지 목록, 상세 화면에서 오늘부터 3일 이내에 마감하는 문서를 강조합니다. 끄더라도 건수는 표시됩니다.</small></span>
            <input type="checkbox" role="switch" checked={settings.notifyUrgent} onChange={e => update({notifyUrgent:e.target.checked})} />
          </label>
        </fieldset>
        <div className="pref-actions">
          <button type="button" disabled={isSaving} onClick={() => onSettingsChange(saved)}>변경 취소</button>
          <button className="primary-action" type="submit" disabled={isSaving || Object.keys(settings).every(k => settings[k] === saved[k])}>{isSaving ? "저장 중…" : "설정 저장"}</button>
        </div>
      </form>
      <article className="settings-guide-card">
        <div><h2>사용 가이드</h2><p>문서 등록부터 요약 확인, 할 일 관리까지 처음 사용 흐름을 살펴보세요.</p></div>
        <button className="primary-action" onClick={onReplayGuide}>가이드 다시 보기</button>
      </article>
      <article className="settings-guide-card settings-logout-card">
        <div><h2>계정</h2><p>현재 계정에서 로그아웃합니다.</p></div>
        <button className="settings-logout" type="button" onClick={onLogout}>로그아웃</button>
      </article>
    </section>
  );
}
