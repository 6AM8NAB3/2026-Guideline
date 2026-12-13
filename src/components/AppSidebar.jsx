// 화면 이동, 문서 바로가기, 모바일 접기 동작을 담은 공통 사이드바
import { useRef, useState } from "react";

function AppSidebar({
  page,
  user,
  documents,
  trashCount,
  isOpen,
  onClose,
  onOpenSidebar,
  onOpenPage,
  onBackToList,
  onOpenDetail,
  onCreateDocument,
  onOpenTrash,
  onOpenSettings,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const swipeStartY = useRef(null);
  const ignoreNextClick = useRef(false);

  function handleTouchStart(event) {
    // 시작 지점을 기억해 손가락을 뗄 때 스와이프와 탭을 구분함
    swipeStartY.current = event.touches[0]?.clientY ?? null;
  }

  function handleTouchEnd(event) {
    if (swipeStartY.current === null) return;
    const swipeDistance = event.changedTouches[0].clientY - swipeStartY.current;
    swipeStartY.current = null;
    // 짧은 움직임은 무시하고 위로 쓸면 열며 아래로 쓸면 닫음
    if (Math.abs(swipeDistance) < 30) return;

    setMobileMenuOpen(swipeDistance < 0);
    // 손잡이를 쓸 때 함께 발생하는 클릭이 메뉴 상태를 다시 바꾸지 않도록 막음
    ignoreNextClick.current = true;
    window.setTimeout(() => {
      ignoreNextClick.current = false;
    }, 350);
  }

  function toggleMobileMenu() {
    if (ignoreNextClick.current) return;
    setMobileMenuOpen((open) => !open);
  }

  function closeMobileMenu() {
    setMobileMenuOpen(false);
  }

  return (
    <>
      <button className="sidebar-edge-trigger" type="button" aria-label="사이드바 열기" aria-expanded={isOpen} onMouseEnter={onOpenSidebar} onClick={onOpenSidebar} />
      {isOpen && <button className="sidebar-backdrop" type="button" aria-label="사이드바 닫기" onClick={onClose} />}
      <aside
        className={`sidebar ${mobileMenuOpen ? "mobile-sidebar-expanded" : ""}`}
        onMouseLeave={onClose}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <button
          className="mobile-sidebar-handle"
          type="button"
          aria-label={mobileMenuOpen ? "사이드바 접기" : "위로 쓸어 메뉴 열기"}
          aria-expanded={mobileMenuOpen}
          onClick={toggleMobileMenu}
        >
          <span aria-hidden="true">{mobileMenuOpen ? "⌄" : "⌃"}</span>
        </button>
        <button className="sidebar-close" type="button" aria-label="사이드바 닫기" onClick={onClose}>×</button>
        <div className="logo">요약바다</div>
        <p className="user-name">{user?.name}님</p>
        <nav>
          <button className={page === "dashboard" ? "active" : ""} onClick={() => { onOpenPage("dashboard"); closeMobileMenu(); }}>대시보드</button>
          <button className={["list", "detail", "create"].includes(page) ? "active" : ""} onClick={() => { onBackToList(); closeMobileMenu(); }}>문서 목록</button>
          <button className={page === "tasks" ? "active" : ""} onClick={() => { onOpenPage("tasks"); closeMobileMenu(); }}>전체 할 일</button>
          <button className={page === "trash" ? "active" : ""} onClick={() => { onOpenTrash(); closeMobileMenu(); }}>휴지통{trashCount > 0 ? ` · ${trashCount}` : ""}</button>
          <button className={page === "settings" ? "active" : ""} onClick={() => { onOpenSettings(); closeMobileMenu(); }}>설정</button>
        </nav>
        <div className="sidebar-docs">
          <h3>내 문서 목록</h3>
          {documents.map((doc) => <button key={doc.id} onClick={() => onOpenDetail(doc.id)}>{doc.title}</button>)}
          <button className="new-doc" onClick={() => { onCreateDocument(); closeMobileMenu(); }}>＋ 새 문서 등록</button>
        </div>
      </aside>
    </>
  );
}

export default AppSidebar;
