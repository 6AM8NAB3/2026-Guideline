import { useEffect, useRef, useState } from "react";
import "./feedback.css";

export default function DeleteDialog({ action, onDismiss }) {
  const dialog = useRef(null);
  const [pending, setPending] = useState(false);
  const { permanent, target, label, run } = action;

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  async function confirm() {
    if (pending) return;
    setPending(true);
    try { await run(); }
    finally { onDismiss(); }
  }

  return <dialog className="delete-dialog" ref={dialog} aria-labelledby="delete-title"
    aria-describedby="delete-target delete-note"
    onCancel={event => { event.preventDefault(); if (!pending) onDismiss(); }}
    onClick={event => {
      if (!pending && event.target === event.currentTarget) onDismiss();
    }}>
    <div>
      <h2 id="delete-title">{permanent ? "영구 삭제할까요?" : "휴지통으로 옮길까요?"}</h2>
      <p id="delete-target">{target}</p>
      <p id="delete-note">{permanent ? "영구 삭제한 문서는 복구할 수 없어요." : "휴지통에서 다시 복구할 수 있어요."}</p>
      <footer>
        <button type="button" disabled={pending} onClick={onDismiss}>취소</button>
        <button type="button" disabled={pending} className={permanent ? "danger" : "move"} onClick={confirm}>
          {pending ? "처리 중…" : label}
        </button>
      </footer>
    </div>
  </dialog>;
}
