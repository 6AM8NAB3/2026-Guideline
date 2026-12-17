import { useState } from "react";
import { priorities } from "../notice";
// 문서 제목, 요약, 출처, D-Day를 목록 카드 형태로 보여줌
import DdayBadge from "./DdayBadge";

function DocumentCard({ document, notifyUrgent, onPriority, isSelected, onSelect, onTrash, compact = false }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function changePriority(event) {
    setSaving(true);
    setError("");
    try { await onPriority(document.id, Number(event.target.value)); }
    catch { setError("중요도를 저장하지 못했습니다. 다시 시도해 주세요."); }
    finally { setSaving(false); }
  }
  return (
    <article className={`document-card${isSelected ? " active" : ""}${compact ? " dashboard-document-card" : ""}`}>
      <div className="card-top">
        {onPriority ? <label className="notice-level">중요도
          <select aria-label={document.title + " 중요도"} disabled={saving} value={document.priority ?? 1} onChange={changePriority}>
            {priorities.map((name,i) => <option key={name} value={i}>{name}</option>)}
          </select>
        </label> : <span className="file-type">{document.type}</span>}
        <div className="card-top-actions">
          {onTrash && <button className="trash-icon-action" aria-label="휴지통으로 이동" title="휴지통으로 이동" onClick={() => onTrash(document.id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
          </button>}
          <DdayBadge highlight={notifyUrgent} dday={document.dday} />
        </div>
      </div>
      {error && <span role="alert">{error}</span>}
      <button className="document-card-open" onClick={() => onSelect(document.id)}>
        <strong title={document.title}>{document.title}</strong>
        <p>{document.summary}</p>
        <small>{onPriority ? `마감 ${document.deadline ?? "미정"} · 남은 할 일 ${document.tasks.filter(t => !t.isDone).length}개 · ${document.type}` : compact ? `${document.source || "문서"} · 할 일 ${document.tasks.length}개` : `${document.source} · ${document.createdAt}`}</small>
      </button>
    </article>
  );
}

export default DocumentCard;
