import { useEffect, useId, useRef, type ReactNode } from 'react';

/**
 * A confirmation in a popup, built on the native dialog element: the page behind is inert, focus moves in and returns on close,
 * and Escape or a press outside cancels. The first button is the safe one and has focus.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="cd"
      aria-labelledby={`${id}-t`}
      aria-describedby={`${id}-d`}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onCancel(); // a press on the backdrop
      }}
    >
      {open && (
        <div className="cd-box">
          <h2 id={`${id}-t`} className="t-title3">
            {title}
          </h2>
          <div id={`${id}-d`} className="cd-text">
            {children}
          </div>
          <div className="cd-actions">
            <button type="button" className="btn-ghost" onClick={onCancel} autoFocus>
              {cancelLabel}
            </button>
            <button type="button" className="btn-primary" onClick={onConfirm}>
              {confirmLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
