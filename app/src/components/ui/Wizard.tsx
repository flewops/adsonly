import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface WizardStep {
  id: string;
  title: string;
  /** What was chosen, in a few words; shown under the title once the step has been visited. */
  note?: string;
  /** Where a finished step can be reopened. */
  to?: string;
  onGo?: () => void;
  state: 'done' | 'now' | 'todo';
}

/**
 * The booking wizard frame: the steps down the left with their titles and what was chosen, the step being filled in the
 * middle, and the running summary on the right. The same frame holds every step, so nothing jumps between them.
 */
export function Wizard({ steps, children, aside }: { steps: WizardStep[]; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className={`wz-grid ${aside ? '' : 'has-no-aside'}`}>
      <p className="wz-now" aria-hidden="true">
        <b>Step {Math.max(1, steps.findIndex((s) => s.state === 'now') + 1)} of {steps.length}</b>
        {steps.find((s) => s.state === 'now')?.title}
      </p>
      <ol className="wz-rail" aria-label="Booking steps">
        {steps.map((s, i) => {
          const body = (
            <>
              <span className="wz-dot" aria-hidden="true">
                {i + 1}
              </span>
              <span className="wz-text">
                <b>{s.title}</b>
                {s.note ? <small>{s.note}</small> : s.state === 'now' && <small>{`Step ${i + 1} of ${steps.length}`}</small>}
              </span>
            </>
          );
          return (
            <li key={s.id} className={`is-${s.state}`} aria-current={s.state === 'now' ? 'step' : undefined}>
              {s.state !== 'now' && s.to ? (
                <Link to={s.to} className="wz-item">
                  {body}
                </Link>
              ) : s.state !== 'now' && s.onGo ? (
                <button type="button" className="wz-item" onClick={s.onGo}>
                  {body}
                </button>
              ) : (
                <span className="wz-item">{body}</span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="wz-main">{children}</div>
      {aside && <aside className="wz-side">{aside}</aside>}
    </div>
  );
}
