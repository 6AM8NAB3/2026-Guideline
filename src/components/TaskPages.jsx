import { dashboardStats } from "../notice";
import { useState, useEffect } from "react";
import "./today.css";
// 대시보드, 문서 목록, 전체 할 일, 휴지통 화면을 구성함
import DocumentCard from "./DocumentCard";
import DdayBadge from "./DdayBadge";
import DropdownSelect from "./DropdownSelect";

// 여러 문서에서 추출한 할 일을 한 목록에서 확인하고 완료 처리함
function koreaToday() {
  return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
}

function useToday() {
  const [today, setToday] = useState(koreaToday);
  useEffect(() => {
    const refresh = () => setToday(koreaToday());
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  return today;
}

export function AllTasksPage({ documents, onToggleTask, onFocusChange }) {
  const [todayOnly, setTodayOnly] = useState(false);
  const today = useToday();
  const [saving, setSaving] = useState(null);
  const tasks = documents.flatMap(doc => doc.tasks);
  const focused = tasks.filter(task => task.focusDate === today);
  const done = focused.filter(task => task.isDone).length;
  async function choose(task) {
    setSaving(task.id);
    try { await onFocusChange(task, task.focusDate !== today); }
    finally { setSaving(null); }
  }

  return (
    <section className="all-tasks">
      <h1>전체 할 일</h1>
      <p className="page-subtitle">오늘 처리할 항목에 ‘오늘’을 눌러 한곳에 모아 보세요.</p>
      <div className="today-bar">
        <div role="group" aria-label="할 일 보기">
          <button aria-pressed={!todayOnly} onClick={() => setTodayOnly(false)}>전체 {tasks.length}</button>
          <button aria-pressed={todayOnly} onClick={() => setTodayOnly(true)}>오늘 할 일 {focused.length}</button>
        </div>
        {focused.length > 0 && <span aria-live="polite">오늘 {done}/{focused.length} 완료</span>}
      </div>
      <div className="all-task-card">
        {documents.map(doc => {
          const rows = doc.tasks.filter(task => !todayOnly || task.focusDate === today);
          if (!rows.length) return null;
          return <div className="document-task-group" key={doc.id}>
            <h2>{doc.title.replace(/\.(pdf|docx|txt)$/i, "")}{doc.source && doc.source !== doc.title ? " · " + doc.source : ""}</h2>
            {rows.map(task => {
              const chosen = task.focusDate === today;
              return <div className="today-row" key={task.id}>
                <label className={`all-task-row ${task.isDone ? "done" : ""}`}>
                  <input type="checkbox" checked={task.isDone} onChange={() => onToggleTask(task)} />
                  <span>{task.title}<small>{task.isDone ? "완료됨" : task.dueDate ? `~${task.dueDate.replaceAll("-", ".")}` : "기한 없음"}</small></span>
                </label>
                <button aria-pressed={chosen} aria-label={task.title + " 오늘 할 일"} disabled={saving !== null}
                  onClick={() => choose(task)}>{chosen ? "✓ 오늘" : "+ 오늘"}</button>
              </div>;
            })}
          </div>;
        })}
        {!(todayOnly ? focused : tasks).length && <p className="empty">{todayOnly ? "전체 목록에서 ‘+ 오늘’을 눌러 추가해 보세요." : "등록된 할 일이 없습니다."}</p>}
      </div>
    </section>
  );
}

// 문서·할 일 현황과 마감이 가까운 항목을 요약해 보여줌
export function DashboardPage({ user, documents, notifyUrgent, onShowDocuments, pendingTasks, onOpenPage, onOpenDetail, onCreateDocument, onToggleTask }) {
  const today = useToday();
  const { total, done, urgentCount, progress } = dashboardStats(documents);
  const focused = documents.flatMap(doc => doc.tasks
    .filter(task => task.focusDate === today)
    .map(task => ({ ...task, documentTitle: doc.title })));
  const completed = focused.filter(task => task.isDone).length;
  return (
    <section className="dashboard-page">
      <header className="dashboard-heading">
        <div>
          <span className="dashboard-eyebrow">요약바다 대시보드</span>
          <h1>{user?.name ? `${user.name}님, 안녕하세요.` : "안녕하세요."}</h1>
          <p>중요한 문서와 남은 할 일을 한눈에 확인하세요.</p>
        </div>
        <button className="primary-action" onClick={onCreateDocument}>새 문서 등록</button>
      </header>
      <section className="stats">
        <div><button onClick={() => onShowDocuments("all")}><strong>{documents.length}</strong><span>전체 문서</span></button></div>
        <div><button onClick={() => onOpenPage("tasks")}><strong>{total}</strong><span>전체 할 일</span></button></div>
        <div className={notifyUrgent && urgentCount ? "soon-stat" : ""}><button onClick={() => onShowDocuments("soon")}><strong>{urgentCount}</strong><span>마감 임박 · 오늘부터 3일 이내</span></button></div>
        <div><button onClick={() => onOpenPage("tasks")}><strong>{progress === null ? "—" : progress + "%"}</strong><span>{total ? `할 일 완료 · ${done}/${total}개` : "등록된 할 일 없음"}</span></button></div>
      </section>
      <section className="dashboard-panel today-panel" aria-label="오늘 할 일">
        <header className="dashboard-panel-heading">
          <div>
            <h2>오늘 할 일</h2>
            <p aria-live="polite">{focused.length ? `${completed} / ${focused.length} 완료` : "전체 할 일에서 ‘+ 오늘’을 눌러 추가해 보세요."}</p>
          </div>
          <button type="button" onClick={() => onOpenPage("tasks")}>전체 할 일 보기</button>
        </header>
        {focused.map(task => (
          <label key={task.id} className={`all-task-row ${task.isDone ? "done" : ""}`}>
            <input type="checkbox" checked={task.isDone} onChange={() => onToggleTask(task)} />
            <span>{task.title}<small>{task.documentTitle}</small></span>
          </label>
        ))}
      </section>
      <div className="dashboard-grid">
        <section className="dashboard-panel dashboard-tasks-panel">
          <header className="dashboard-panel-heading">
            <div><h2>남은 할 일</h2><p>완료하지 않은 항목을 모았습니다.</p></div>
            <button onClick={() => onOpenPage("tasks")}>전체 보기</button>
          </header>
          {pendingTasks.length === 0 ? <div className="dashboard-empty-state"><p className="dashboard-empty">아직 남은 할 일이 없습니다.</p><span>{total ? "모든 할 일을 완료했습니다." : documents.length ? "저장된 문서에서 할 일을 찾지 못했습니다." : "문서를 등록하면 확인할 항목이 여기에 모입니다."}</span><button type="button" onClick={() => documents.length ? onOpenDetail(documents[0].id) : onCreateDocument()}>{documents.length ? "최근 문서 확인하기" : "첫 문서 등록하기"}</button></div> : (
            <div className="dashboard-task-list">
              {pendingTasks.slice(0, 5).map((task) => (
                <div className="dashboard-task-row" key={task.id}>
                  <button className="dashboard-task-main" onClick={() => onOpenDetail(task.documentId)}>
                    <strong>{task.title}</strong><small>{task.documentTitle}</small>
                  </button>
                  <span className="dashboard-task-date">{task.dueDate ? task.dueDate.replaceAll("-", ".") : "기한 미정"}</span>
                  <DdayBadge highlight={notifyUrgent} dday={task.dday} />
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="dashboard-panel recent-documents">
          <header className="dashboard-panel-heading">
            <div><h2>최근 문서</h2><p>최근 등록한 문서를 빠르게 여세요.</p></div>
            <button onClick={() => onOpenPage("list")}>문서 목록</button>
          </header>
          {documents.length === 0 ? <p className="dashboard-empty">아직 등록한 문서가 없습니다.</p> : (
            <div className="dashboard-recent-list">
              {documents.slice(0, 3).map((doc) => <DocumentCard notifyUrgent={notifyUrgent} key={doc.id} document={doc} isSelected={false} onSelect={onOpenDetail} compact />)}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

// 문서를 검색·정렬·필터링하고 상세 화면으로 이동할 수 있게 함
export function DocumentListPage({
  notifyUrgent, keyword, onKeywordChange, documentSort, onDocumentSortChange,
  documentFilter, onDocumentFilterChange,
  onPriority, filteredDocuments, selectedId, onSelectDocument, onTrashDocument,
  onCreateDocument,
}) {
  return (
    <section className="document-list-page">
      <header className="document-list-heading">
        <div><span className="dashboard-eyebrow">내 자료</span><h1>공지 목록</h1><p>공지별 요약과 할 일을 확인하고 중요도를 직접 설정하세요. 마감일은 문서의 D-Day 기준입니다.</p></div>
        <button className="primary-action" onClick={onCreateDocument}>새 문서 등록</button>
      </header>
      <header className="topbar">
        <input value={keyword} onChange={(event) => onKeywordChange(event.target.value)} placeholder="문서 제목, 요약, 기관 검색" aria-label="문서 검색" />
        <label>정렬<DropdownSelect ariaLabel="문서 정렬" value={documentSort} options={[{ value: "recent", label: "최신순" }, { value: "priority", label: "중요도 높은순" }, { value: "deadline", label: "마감 임박순" }, { value: "title", label: "제목순" }]} onChange={onDocumentSortChange} /></label>
        <label>필터<DropdownSelect ariaLabel="문서 필터" value={documentFilter} options={[{ value: "all", label: "전체 문서" }, { value: "soon", label: "3일 이내 마감" }, { value: "past", label: "마감 지남" },
          ...["높음", "보통", "낮음"].map((name,i) => ({ value: "priority-" + (2-i), label: "중요도 " + name })),
          { value: "done", label: "할 일 완료" }, { value: "pending", label: "미완료 할 일 있음" }, { value: "no-tasks", label: "할 일 없음" }]} onChange={onDocumentFilterChange} /></label>
      </header>
      <section className="document-list">
        {filteredDocuments.length === 0 ? (
          <div className="empty document-empty">
            <p>{keyword || documentFilter !== "all" ? "조건에 맞는 문서가 없습니다." : "아직 등록된 문서가 없습니다."}</p>
            {!keyword && documentFilter === "all" && <button className="primary-action" onClick={onCreateDocument}>첫 문서 등록하기</button>}
          </div>
        ) : filteredDocuments.map((doc) => (
          <DocumentCard notifyUrgent={notifyUrgent} onPriority={onPriority} key={doc.id} document={doc} isSelected={doc.id === selectedId} onSelect={onSelectDocument} onTrash={onTrashDocument} />
        ))}
      </section>
    </section>
  );
}

// 휴지통 문서의 복구와 영구 삭제 기능을 제공함
export function TrashPage({ documents, onEmptyTrash, onRestore, onDelete }) {
  return (
    <section className="trash-page">
      <header className="document-list-heading">
        <div><span className="dashboard-eyebrow">삭제한 자료</span><h1>휴지통</h1><p>휴지통의 문서는 복구하거나 영구 삭제할 수 있습니다.</p></div>
        <button className="trash-empty-action" onClick={onEmptyTrash} disabled={documents.length === 0}>휴지통 비우기</button>
      </header>
      <section className="trash-list">
        {documents.length === 0 ? <p className="empty">휴지통이 비어 있습니다.</p> : documents.map((doc) => (
          <article className="trash-entry" key={doc.id}>
            <div className="trash-entry-copy"><strong title={doc.title}>{doc.title}</strong><span>{doc.source || doc.type || "문서"}</span><small>삭제한 날짜 · {new Date(doc.deletedAt).toLocaleString("ko-KR")}</small></div>
            <div className="trash-entry-actions"><button className="trash-restore-action" onClick={() => onRestore(doc.id)}>복구</button><button className="trash-delete-action" onClick={() => onDelete(doc.id)}>영구 삭제</button></div>
          </article>
        ))}
      </section>
    </section>
  );
}
