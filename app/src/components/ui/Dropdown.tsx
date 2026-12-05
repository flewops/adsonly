import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../Icon';

/** Closes on an outside press and on Escape (giving focus back to the trigger). */
function useDismiss(open: boolean, close: () => void, trigger: React.RefObject<HTMLElement | null>) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !root.current?.contains(e.target as Node) && close();
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      close();
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open, close, trigger]);
  return root;
}

interface DropdownProps {
  icon?: IconName;
  /** A short name for what the dropdown controls. */
  label: string;
  /** What is chosen now, in plain words. */
  value: string;
  /** Lit when something other than the default is chosen. */
  active?: boolean;
  align?: 'left' | 'right';
  /** A wider panel, for forms with several controls. */
  wide?: boolean;
  /** The panel: anything, from a list of options to a small form. */
  children: (close: () => void) => ReactNode;
}

/**
 * The product's one dropdown: a rounded-rectangle trigger with an icon, a quiet label and the chosen value,
 * and a floating panel on the same surface language as the cards. Used for search, filters, sort and the like.
 */
export function Dropdown({ icon, label, value, active, align = 'left', wide, children }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  const root = useDismiss(open, close, btn);
  return (
    <div className="dd" ref={root}>
      <button ref={btn} type="button" className={`dd-btn ${open ? 'is-open' : ''} ${active ? 'is-active' : ''}`} aria-expanded={open} aria-haspopup="dialog" aria-controls={id} onClick={() => setOpen((v) => !v)}>
        {icon && <Icon name={icon} size={18} />}
        <span className="dd-text">
          <small>{label}</small>
          <b>{value}</b>
        </span>
        <Icon name="chevron-down" size={16} className="dd-caret" />
      </button>
      {open && (
        <div id={id} className={`dd-pop is-${align} ${wide ? 'is-wide' : ''}`} role="dialog" aria-label={label}>
          {children(close)}
        </div>
      )}
    </div>
  );
}

/** A choice from a short list, on the same dropdown: arrow keys move, Enter or a press chooses, Escape closes. */
export function Select<T extends string>({ label, value, options, onChange, icon, align, searchable }: { label: string; value: T; options: { value: T; label: string; hint?: string }[]; onChange: (v: T) => void; icon?: IconName; align?: 'left' | 'right'; searchable?: boolean }) {
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <Dropdown icon={icon} label={label} value={current.label} align={align}>
      {(close) => (
        <SelectList label={label} value={value} options={options} onChange={onChange} close={close} searchable={searchable} />
      )}
    </Dropdown>
  );
}

function SelectList<T extends string>({ label, value, options, onChange, close, searchable }: { label: string; value: T; options: { value: T; label: string; hint?: string }[]; onChange: (v: T) => void; close: () => void; searchable?: boolean }) {
  const [q, setQ] = useState('');
  const shown = q.trim() ? options.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase())) : options;
  return (
    <>
      {searchable && (
        <label className="dd-search">
          <Icon name="search" size={16} />
          <input autoFocus type="search" name="filter" autoComplete="off" spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" aria-label={`Search ${label}`} />
        </label>
      )}
        <ul
          className="dd-list"
          role="listbox"
          aria-label={label}
          onKeyDown={(e) => {
            const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
            const i = items.indexOf(document.activeElement as HTMLButtonElement);
            if (e.key === 'ArrowDown') items[(i + 1) % items.length]?.focus();
            else if (e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length]?.focus();
            else return;
            e.preventDefault();
          }}
        >
          {shown.length === 0 && <li className="dd-empty">Nothing matches.</li>}
          {shown.map((o) => (
            <li key={o.value} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={o.value === value}
                autoFocus={!searchable && o.value === value}
                onClick={() => {
                  onChange(o.value);
                  close();
                }}
              >
                <span>
                  {o.label}
                  {o.hint && <small>{o.hint}</small>}
                </span>
                {o.value === value && <Icon name="check" size={16} />}
              </button>
            </li>
          ))}
        </ul>
    </>
  );
}
