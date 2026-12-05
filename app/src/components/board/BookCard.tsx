import { useState } from 'react';
import { Link } from 'react-router-dom';
import { monthlyRent } from '../../data/boards';
import { addDays, fmtDate, fmtDateDow } from '../../domain/dates';
import { formatMoney } from '../../domain/money';
import type { Board, ISODate } from '../../domain/types';
import { draftDays, type BookingDraft } from '../../domain/urlState';
import { Icon } from '../Icon';
import { AvailabilityCalendar } from './AvailabilityCalendar';

/** What the hold means, in one plain sentence. Used on the booking and review pages. */
export const HOLD_NOTE = 'Your slot is held, not charged. Rent reaches the owner in two halves, against proof.';

/** The chosen run in one line: how many days, and from when to when. Shown on the card beside the board and on the booking summary. */
export function RunLine({ start, days }: { start: ISODate; days: number }) {
  return (
    <p className="run-line" aria-live="polite">
      <Icon name="calendar" size={18} />
      <span>
        <b className="tabular">{days} days</b>
        <small className="tabular">
          {fmtDate(start)} to {fmtDate(addDays(start, days - 1))}
        </small>
      </span>
    </p>
  );
}

/** The card beside the board: the price, a calendar to pick the start date, the earliest go-live, and one button. */
export function BookCard({ board: b, draft, earliest, today, href, onRange, problem, chosen }: { board: Board; draft: BookingDraft; earliest: ISODate; today: ISODate; href: string; onRange: (start: ISODate, days: number) => void; problem?: string; /** The person has picked dates (the link carries a start). Until then no run is drawn. */ chosen: boolean }) {
  const [picking, setPicking] = useState(false); // a first day is chosen and the last is still to come
  const showRun = chosen && !picking; // the run sits beside the button once both days are chosen
  return (
    <aside className="book-cta-card" aria-label="Book this board">
      <p className="bc-price tabular">
        {formatMoney(monthlyRent(b))}
        <span> / 30 days</span>
      </p>
      <AvailabilityCalendar board={b} today={today} earliest={earliest} start={draft.start} days={draftDays(draft)} onPick={() => {}} onRange={onRange} onPicking={setPicking} months={1} showRun={false} bare={!chosen} hideSoonKey />
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <p className="bc-fast">
        <Icon name="clock" size={18} />
        <span>
          Earliest go-live
          <b className="tabular">{fmtDateDow(earliest)}</b>
        </span>
      </p>
      <div className="bc-action">
        <div className={`bc-run ${showRun ? 'is-on' : ''}`} aria-live="polite" aria-hidden={!showRun}>
          <b className="tabular">{draftDays(draft)} days</b>
          <span className="tabular">
            {fmtDate(draft.start)} to {fmtDate(addDays(draft.start, draftDays(draft) - 1))}
          </span>
        </div>
        <Link className="btn-primary book-cta" to={href}>
          Book this board
        </Link>
      </div>
    </aside>
  );
}
