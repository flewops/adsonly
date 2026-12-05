import { useId } from 'react';
import { Icon, type IconName } from '../Icon';

interface Option<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
  disabled?: boolean;
}

/**
 * The product's one segmented control. "track" is the raised-selection track used for views and appearance;
 * "chips" is the small outlined version used for choices under a field (length, format). Same behaviour in both:
 * a radio group, arrow keys move, the selected option is announced.
 */
export function Segmented<T extends string>({ label, value, options, onChange, variant = 'track', hideLabel = true, block }: { label: string; value: T; options: Option<T>[]; onChange: (v: T) => void; variant?: 'track' | 'chips'; hideLabel?: boolean; block?: boolean }) {
  const id = useId();
  return (
    <div className={`sg is-${variant} ${block ? 'is-block' : ''}`}>
      {!hideLabel && (
        <span className="sg-label" id={`${id}-l`}>
          {label}
        </span>
      )}
      <div
        className="sg-row"
        role="radiogroup"
        aria-label={hideLabel ? label : undefined}
        aria-labelledby={hideLabel ? undefined : `${id}-l`}
        onKeyDown={(e) => {
          const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
          const i = items.findIndex((b) => b.getAttribute('aria-checked') === 'true');
          const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : -1;
          if (next < 0) return;
          e.preventDefault();
          const to = items[(next + items.length) % items.length];
          to.focus();
          to.click();
        }}
      >
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1} disabled={o.disabled} onClick={() => onChange(o.value)}>
            {o.icon && <Icon name={o.icon} size={16} />}
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
