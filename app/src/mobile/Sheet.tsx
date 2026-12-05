import { useEffect, useId, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../components/Icon';
import { haptic } from './useMobile';

const MARK = '__sheet';

/**
 * Run something once the sheet's history entry is gone. A sheet that changes the address (a filter applied, a search chosen) must do
 * it after closing, or the pop that closes it would take the change back with it.
 */
export function afterSheet(fn: () => void): void {
  if (!(window.history.state as Record<string, unknown> | null)?.[MARK]) return fn();
  const h = () => {
    window.removeEventListener('popstate', h);
    window.setTimeout(fn, 0);
  };
  window.addEventListener('popstate', h);
}

/**
 * The phone's one bottom sheet. It rises from the edge on the iOS drawer curve, follows the finger when dragged by its handle or
 * title, and goes away on a fling, a long enough pull, a tap on the dimmed page, the close button or Escape. Content scrolls inside
 * it without moving the page behind. The footer stays above the home indicator.
 */
export function Sheet({ open, onClose, title, children, footer, size = 'auto', label }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; footer?: ReactNode; size?: 'auto' | 'tall'; label?: string }) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y0: number; t0: number; dy: number } | null>(null);
  const returnTo = useRef<Element | null>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // a sheet is a step in the history: the back button (or back gesture) closes it instead of leaving the page
  useEffect(() => {
    if (!open) return;
    window.history.pushState({ ...(window.history.state as object | null), [MARK]: true }, '');
    const onPop = () => closeRef.current();
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      // closed some other way (button, drag, Escape): take our entry off. If the page has moved on, it is not ours to remove.
      if ((window.history.state as Record<string, unknown> | null)?.[MARK]) window.history.back();
    };
  }, [open]);

  // keep the sheet in the page while it animates out
  useEffect(() => {
    if (open) {
      returnTo.current = document.activeElement;
      setMounted(true);
      let b = 0;
      const a = requestAnimationFrame(() => {
        b = requestAnimationFrame(() => setShown(true));
      });
      return () => {
        cancelAnimationFrame(a);
        cancelAnimationFrame(b);
      };
    }
    setShown(false);
    const t = window.setTimeout(() => {
      setMounted(false);
      (returnTo.current as HTMLElement | null)?.focus?.({ preventScroll: true });
    }, 380);
    return () => window.clearTimeout(t);
  }, [open]);

  // the page behind stays put while a sheet is up
  useEffect(() => {
    if (!mounted) return;
    document.documentElement.classList.add('m-locked');
    // everything behind the sheet stops taking focus and screen-reader attention while it is up
    const app = document.getElementById('root');
    app?.setAttribute('inert', '');
    return () => {
      document.documentElement.classList.remove('m-locked');
      app?.removeAttribute('inert');
    };
  }, [mounted]);

  useEffect(() => {
    if (!shown) return;
    // an input that asked for focus (the search field) keeps it; otherwise the sheet itself takes it
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [shown, onClose]);

  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.button || (e.target as HTMLElement).closest('button')) return;
    drag.current = { y0: e.clientY, t0: performance.now(), dy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (panel.current) panel.current.style.transition = 'none';
    if (back.current) back.current.style.transition = 'none';
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || !panel.current) return;
    d.dy = Math.max(0, e.clientY - d.y0);
    panel.current.style.transform = `translate3d(0, ${d.dy}px, 0)`;
    if (back.current) back.current.style.opacity = String(1 - Math.min(1, d.dy / panel.current.offsetHeight));
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || !panel.current) return;
    const h = panel.current.offsetHeight;
    const speed = d.dy / Math.max(1, performance.now() - d.t0);
    panel.current.style.transition = '';
    panel.current.style.transform = '';
    if (back.current) {
      back.current.style.transition = '';
      back.current.style.opacity = '';
    }
    if (d.dy > h * 0.3 || speed > 0.6) {
      haptic();
      onClose();
    }
  };

  if (!mounted) return null;
  return createPortal(
    <div className={`m-sheet ${shown ? 'is-shown' : ''}`}>
      <div ref={back} className="m-sheet-back" onClick={onClose} aria-hidden="true" />
      <div ref={panel} className={`m-sheet-panel is-${size}`} role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined} aria-label={title ? undefined : label} tabIndex={-1}>
        <div className="m-sheet-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span className="m-sheet-grab" aria-hidden="true" />
          <div className="m-sheet-bar">
            {title ? (
              <h2 id={titleId} className="m-sheet-title">
                {title}
              </h2>
            ) : (
              <span />
            )}
            <button type="button" className="m-icon-btn is-quiet" onClick={onClose} aria-label="Close">
              <Icon name="x" size={18} />
            </button>
          </div>
        </div>
        <div className="m-sheet-body">{children}</div>
        {footer && <div className="m-sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
