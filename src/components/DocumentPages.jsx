// 문서 등록·AI 분석 결과 확인 화면과 저장된 문서 상세 화면을 구성함
import DdayBadge from "./DdayBadge";
import TaskItem from "./TaskItem";

// 새 문서를 입력·분석하고 저장 전에 결과를 검토하는 화면
export function DocumentCreatePage({
  documentForm,
  documentInputMode,
  isAnalyzingFile,
  isSavingDocument,
  error,
  successMessage,
  onBack,
  onSubmit,
  onInputModeChange,
  onFileChange,
  onFormChange,
  onAnalyzeText,
  onRetryAnalysis,
  onPreviewTaskChange,
  onAddPreviewTask,
  onRemovePreviewTask,
}) {
  return (
    <section className="document-create-panel">
      <button className="back-button" type="button" onClick={onBack}>← 목록으로</button>
      <h1>새 문서 등록</h1>
      <p className="page-subtitle">파일을 첨부하거나 원문을 입력해 요약을 준비하세요.</p>
      <form className="document-create-form" onSubmit={onSubmit}>
        <div className="input-mode-options">
          <button type="button" className={documentInputMode === "file" ? "active" : ""} onClick={() => onInputModeChange("file")}>파일 첨부</button>
          <button type="button" className={documentInputMode === "text" ? "active" : ""} onClick={() => onInputModeChange("text")}>원문 직접 입력</button>
        </div>
        {documentInputMode === "file" ? (
          <label className="wide file-upload">
            <span>요약할 문서 파일</span>
            <input type="file" accept=".pdf,.docx,.txt,.md,.csv,.json,.html,.htm" onChange={onFileChange} disabled={isAnalyzingFile} />
            <small>{isAnalyzingFile ? "문서를 읽고 요약하는 중입니다…" : documentForm.content ? `분석 완료 · ${documentForm.source}` : "PDF, DOCX, TXT, MD, CSV, JSON, HTML 파일 (최대 10MB)"}</small>
          </label>
        ) : (
          <>
            <label className="wide">요약할 원문 내용
              <textarea value={documentForm.content} onChange={(event) => onFormChange("content", event.target.value)} placeholder="요약할 내용을 붙여넣으세요." rows="9" />
            </label>
            <div className="form-actions">
              <button type="button" onClick={onAnalyzeText} disabled={isAnalyzingFile || isSavingDocument || !documentForm.content.trim()}>
                {isAnalyzingFile ? "AI 분석 중…" : documentForm.analysisId ? "AI 다시 분석" : "AI로 요약·할 일·키워드 추출"}
              </button>
            </div>
          </>
        )}
        <div className="optional-fields">
          <label>제목 선택 입력<input value={documentForm.title} onChange={(event) => onFormChange("title", event.target.value)} placeholder="비워두면 파일명 또는 본문으로 정합니다" /></label>
          <label>D-Day 선택 입력<input type="number" min="0" value={documentForm.dday} onChange={(event) => onFormChange("dday", event.target.value)} /></label>
        </div>
        {documentForm.analysisId && (
          <section className="analysis-preview" aria-label="AI 분석 결과 미리보기">
            <h2>AI 분석 결과 확인 및 수정</h2>
            <div className="summary-box">
              <h3>{documentForm.summaryLength} 핵심 요약</h3>
              <textarea aria-label="요약 수정" value={documentForm.summary} onChange={(event) => onFormChange("summary", event.target.value)} rows="4" />
            </div>
            <h3>키워드</h3>
            <label className="wide">쉼표로 구분해 편집
              <input value={documentForm.keywords.join(", ")} onChange={(event) => onFormChange("keywords", [...new Set(event.target.value.split(",").map((word) => word.trim()).filter(Boolean))])} />
            </label>
            <h3>추출된 할 일 ({documentForm.tasks.length}개)</h3>
            {documentForm.tasks.length ? (
              <ul className="preview-tasks">
                {documentForm.tasks.map((task, index) => (
                  <li key={index}>
                    <div className="preview-task-fields">
                      <label>할 일<input value={task.title} onChange={(event) => onPreviewTaskChange(index, "title", event.target.value)} /></label>
                      <label>마감일<input type="date" value={task.dueDate ?? ""} onChange={(event) => onPreviewTaskChange(index, "dueDate", event.target.value || null)} /></label>
                    </div>
                    <small className="task-evidence">근거: {task.sourceExcerpt || "원문에서 근거 문장을 확인하지 못했습니다. 저장 전에 원문을 확인해 주세요."}</small>
                    <button type="button" className="preview-remove-task" onClick={() => onRemovePreviewTask(index)}>삭제</button>
                  </li>
                ))}
              </ul>
            ) : <p>추출된 할 일이 없습니다.</p>}
            <button type="button" onClick={onAddPreviewTask}>＋ 할 일 추가</button>
          </section>
        )}
        {successMessage && <p className="success-message" role="status">{successMessage}</p>}
        {error && (
          <p className="error" role="alert">
            {error}
            {(error.includes("읽을 수 있는 글자") || error.includes("PDF에서 텍스트")) && <span> · 스캔 또는 암호화 PDF일 수 있습니다. 암호를 해제하거나 OCR 처리된 파일을 사용하고, 원문 직접 입력도 이용해 주세요.</span>}
            {(error.includes("10MB") || error.includes("파일 크기")) && <span> · 파일을 10MB 이하로 줄이거나 필요한 페이지만 나눠서 등록해 주세요.</span>}
            {error.includes("20만 자") && <span> · 핵심 내용만 남기거나 원문을 여러 문서로 나눠 등록해 주세요.</span>}
            {(error.includes("시간") || error.includes("한도") || error.includes("연결")) && <button type="button" onClick={onRetryAnalysis}>다시 분석</button>}
          </p>
        )}
        <p className="form-help">스캔 PDF나 암호화된 PDF는 글자를 읽지 못할 수 있습니다. 이 경우 OCR 처리된 PDF를 사용하거나 원문을 직접 입력해 주세요.</p>
        <p className="form-help">분석 결과를 확인한 뒤 저장하면 문서, 요약, 키워드와 할 일이 함께 등록됩니다.</p>
        <div className="form-actions">
          <button type="button" onClick={onBack}>취소</button>
          <button type="submit" disabled={!documentForm.analysisId || isAnalyzingFile || isSavingDocument}>{isSavingDocument ? "저장 중…" : "분석 결과 저장"}</button>
        </div>
      </form>
    </section>
  );
}

// 저장된 문서의 요약과 할 일 확인·수정 기능을 제공하는 화면
export function DocumentDetailPage({
  document,
  notifyUrgent,
  isEditing,
  documentEdit,
  onDocumentEditChange,
  onBack,
  onToggleEdit,
  onSaveEdits,
  isSavingDocument,
  onMoveToTrash,
  onToggleTask,
  onDeleteTask,
  newTaskTitle,
  onNewTaskTitleChange,
  onAddTask,
}) {
  return (
    <section className="detail-panel">
      <button className="back-button" onClick={onBack}>← 목록으로</button>
      <div className="detail-head">
        <div><p className="eyebrow">저장된 문서</p><h2>{document.title}</h2></div>
        <div className="detail-head-actions">
          <DdayBadge dday={document.dday} highlight={notifyUrgent} />
          <button type="button" className="edit-document-action" onClick={onToggleEdit}>문서 수정</button>
          <button className="trash-icon-action" aria-label="휴지통으로 이동" title="휴지통으로 이동" onClick={onMoveToTrash}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
          </button>
        </div>
      </div>
      {isEditing && (
        <form className="document-edit-form" onSubmit={onSaveEdits}>
          <label>문서 제목<input value={documentEdit.title} onChange={(event) => onDocumentEditChange("title", event.target.value)} required maxLength="200" /></label>
          <label>문서 D-Day 남은 일수<input type="number" min="-36500" max="36500" value={documentEdit.dday} onChange={(event) => onDocumentEditChange("dday", event.target.value)} required /></label>
          <div><button type="button" onClick={onToggleEdit}>취소</button><button type="submit" disabled={isSavingDocument}>{isSavingDocument ? "저장 중…" : "수정 저장"}</button></div>
        </form>
      )}
      <section className="summary-box" aria-labelledby="summary-heading">
        <span className="detail-section-kicker">문서 핵심</span>
        <h3 id="summary-heading">{document.summary.split("\n").length}줄 핵심 요약</h3>
        <p>{document.summary}</p>
      </section>
      <section className="detail-keywords" aria-labelledby="keywords-heading">
        <h3 id="keywords-heading">핵심 키워드</h3>
        <div className="keywords">{document.keywords.map((keyword) => <span key={keyword}>{keyword}</span>)}</div>
      </section>
      <section className="detail-tasks" aria-labelledby="tasks-heading">
        <div className="detail-section-heading">
          <div><h3 id="tasks-heading">추출된 할 일</h3><p>문서에서 챙겨야 할 항목을 관리하세요.</p></div>
          <span className="detail-task-count">{document.tasks.filter((task) => task.isDone).length} / {document.tasks.length} 완료</span>
        </div>
        <ul className="task-list">
          {document.tasks.map((task) => <TaskItem key={task.id} task={task} onToggle={onToggleTask} onDelete={onDeleteTask} />)}
        </ul>
        <form className="add-task" onSubmit={onAddTask}>
          <input value={newTaskTitle} onChange={(event) => onNewTaskTitleChange(event.target.value)} placeholder="새 할 일을 입력하세요" aria-label="새 할 일" />
          <button>할 일 추가</button>
        </form>
      </section>
    </section>
  );
}
