// 키보드와 바깥쪽 클릭을 지원하는 공통 선택 메뉴
import { useEffect, useRef, useState } from "react";

function DropdownSelect({ value, options, onChange, ariaLabel, className = "" }) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    function closeOnOutsideClick(event) {
      if (!rootRef.current?.contains(event.target)) setIsOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, []);

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      setIsOpen(false);
      triggerRef.current?.focus();
    }
    if (event.key === "ArrowDown" && isOpen) {
      event.preventDefault();
      rootRef.current?.querySelector("[role='menuitemradio']")?.focus();
    }
  }

  return (
    <div className={`dropdown-select ${className}`} ref={rootRef} onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        className="dropdown-select-trigger"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span>{selected?.label}</span><i aria-hidden="true" />
      </button>
      {isOpen && <div className="dropdown-select-menu" role="menu" aria-label={ariaLabel}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="menuitemradio"
            aria-checked={option.value === value}
            className={option.value === value ? "selected" : ""}
            onClick={() => { onChange(option.value); setIsOpen(false); triggerRef.current?.focus(); }}
          >
            <span className="dropdown-select-check" aria-hidden="true">{option.value === value ? "✓" : ""}</span>
            <span>{option.label}</span>
          </button>
        ))}
      </div>}
    </div>
  );
}

export default DropdownSelect;
