// 문서 제목, 요약, 출처, D-Day를 목록 카드 형태로 보여줌
import DdayBadge from "./DdayBadge";

function DocumentCard({ document, isSelected, onSelect, onTrash, compact = false }) {
  return (
    <article className={`document-card${isSelected ? " active" : ""}${compact ? " dashboard-document-card" : ""}`}>
      <div className="card-top">
        <span className="file-type">{document.type}</span>
        <div className="card-top-actions">
          {onTrash && <button className="trash-icon-action" aria-label="휴지통으로 이동" title="휴지통으로 이동" onClick={() => onTrash(document.id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
          </button>}
          <DdayBadge dday={document.dday} />
        </div>
      </div>
      <button className="document-card-open" onClick={() => onSelect(document.id)}>
        <strong title={document.title}>{document.title}</strong>
        <p>{document.summary}</p>
        <small>{compact ? `${document.source || "문서"} · 할 일 ${document.tasks.length}개` : `${document.source} · ${document.createdAt}`}</small>
      </button>
    </article>
  );
}

export default DocumentCard;
