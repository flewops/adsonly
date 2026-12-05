import { LADDER } from '../../config/product';
import { fmtDateTime, fmtDuration, HOUR } from '../../domain/dates';
import type { LadderRun, LadderStepKind } from '../../domain/types';
import { Icon } from '../Icon';

const PLAN: { kind: LadderStepKind; at: (L: LadderRun) => number; done: string; waiting: string }[] = [
  { kind: 'WHATSAPP_SENT', at: (L) => L.startedAt, done: 'Owner notified on WhatsApp', waiting: 'Owner notified on WhatsApp' },
  { kind: 'REMINDER', at: (L) => L.startedAt + LADDER.reminderAfterH * HOUR, done: 'Reminder sent', waiting: 'Reminder, if there is no reply' },
  { kind: 'CALL', at: (L) => L.startedAt + LADDER.callAfterH * HOUR, done: 'Calling the owner now', waiting: 'Automated call, if there is still no reply' },
  { kind: 'HUMAN_TASK', at: (L) => L.startedAt + LADDER.humanTaskAfterH * HOUR, done: 'Our team is following up', waiting: 'Our team follows up' },
  { kind: 'EXPIRED', at: (L) => L.deadlineAt, done: 'Request expired. Your hold was released.', waiting: 'Request expires and your hold is released' },
];

/** The owner confirmation ladder (D4): what has happened and what comes next, with times. */
export function Ladder({ run, now }: { run: LadderRun; now: number }) {
  const replied = run.ownerReply;
  return (
    <ol className="ladder" aria-label="Owner confirmation steps">
      {PLAN.map((s) => {
        const step = run.steps.find((x) => x.kind === s.kind);
        const done = !!step && step.state === 'DONE';
        const skipped = !!step && step.state === 'SKIPPED';
        const stopped = !step && (run.stopped || !!replied);
        const label = skipped ? 'Reminder not needed, the owner had read the message' : done ? s.done : s.waiting;
        const when = step ? fmtDateTime(step.at) : fmtDateTime(s.at(run));
        const cls = done ? 'is-done' : skipped ? 'is-skipped' : stopped ? 'is-stopped' : 'is-next';
        return (
          <li key={s.kind} className={cls}>
            <span className="ld-dot" aria-hidden="true">
              {done && <Icon name="check" size={12} strokeWidth={2.4} />}
            </span>
            <span className="ld-body">
              <span className="t-callout strong">{label}</span>
              <span className="t-foot muted tabular">
                {done || skipped ? when : stopped ? 'Not needed' : `${when} · in ${fmtDuration(Math.max(0, s.at(run) - now))}`}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
