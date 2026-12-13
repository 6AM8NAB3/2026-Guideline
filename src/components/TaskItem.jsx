// 완료 상태, 마감일, 원문 근거를 포함한 할 일 한 항목을 표시함
function TaskItem({ task, onToggle, onDelete }) {
  return (
    <li className={task.isDone ? "task done" : "task"}>
      <label>
        <input
          type="checkbox"
          checked={task.isDone}
          onChange={() => onToggle(task)}
        />
        <span>{task.title}</span>
      </label>

      <div className="task-actions">
        <small>{task.dueDate || "기한 없음"}</small>
        <button onClick={() => onDelete(task.id)}>삭제</button>
      </div>
      {task.sourceExcerpt ? <details className="task-source-evidence">
        <summary>원문 근거 보기</summary>
        <blockquote>{task.sourceExcerpt}</blockquote>
      </details> : <small className="task-source-missing">원문 근거가 저장되지 않은 항목</small>}
    </li>
  );
}

export default TaskItem;
