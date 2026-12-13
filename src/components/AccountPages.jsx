// 로그인·회원가입 화면과 사용자 환경 설정 화면을 구성함
import DropdownSelect from "./DropdownSelect";

// 로그인과 회원가입 입력을 보여주고 선택한 인증 동작을 호출함
export function AuthPage({ authMode, onAuthModeChange, name, onNameChange, email, onEmailChange, password, onPasswordChange, error, onClearError, onLogin, onRegister }) {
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
        <input id="email" type="email" placeholder="you@example.com" value={email} onChange={(event) => onEmailChange(event.target.value)} required />
        <label htmlFor="password">비밀번호</label>
        <input id="password" type="password" placeholder="비밀번호 입력" value={password} onChange={(event) => onPasswordChange(event.target.value)} minLength={!isLogin ? 8 : undefined} maxLength="128" required />
        <button>{isLogin ? "로그인" : "회원가입"}</button>
        {error && <p className="error">{error}</p>}
        <p className="auth-switch">
          {isLogin ? <>계정이 없으신가요? <button type="button" onClick={() => changeMode("register")}>회원가입</button></> : <>이미 계정이 있으신가요? <button type="button" onClick={() => changeMode("login")}>로그인</button></>}
        </p>
      </form>
    </main>
  );
}

// 요약 길이와 화면 설정을 수정하고 저장·가이드·로그아웃 동작을 제공함
export function SettingsPage({ settings, onSettingsChange, isSaving, onSave, onReplayGuide, onLogout }) {
  const update = (changes) => onSettingsChange((current) => ({ ...current, ...changes }));

  return (
    <section className="settings-page">
      <span className="dashboard-eyebrow">환경 설정</span>
      <h1>설정</h1>
      <p className="page-subtitle">요약바다 사용 방법을 다시 확인할 수 있습니다.</p>
      <form className="settings-guide-card settings-form" onSubmit={onSave}>
        <div className="settings-fields">
          <label>AI 요약 길이
            <DropdownSelect ariaLabel="AI 요약 길이" value={settings.summaryLength} options={["1줄", "3줄", "5줄", "7줄", "10줄"].map((value) => ({ value, label: value }))} onChange={(summaryLength) => update({ summaryLength })} />
          </label>
          <label>화면 보기
            <DropdownSelect ariaLabel="화면 보기" value={settings.theme} options={[{ value: "light", label: "기본" }, { value: "compact", label: "간단히" }]} onChange={(theme) => update({ theme })} />
          </label>
          <label className="settings-checkbox"><input type="checkbox" checked={settings.notifyUrgent} onChange={(event) => update({ notifyUrgent: event.target.checked })} /> D-Day 임박 강조</label>
          <button className="primary-action" type="submit" disabled={isSaving}>{isSaving ? "저장 중…" : "설정 저장"}</button>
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
