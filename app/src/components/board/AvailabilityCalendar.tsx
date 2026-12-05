import { useEffect, useMemo, useState } from 'react';
import { addDays, addMonths, daysInMonth, dayOfMonth, diffDays, dowOf, firstOfMonth, fmtDate, fmtDateDow, monthName } from '../../domain/dates';
import { dayStatus } from '../../domain/engine';
import { MAX_DAYS, MIN_DAYS } from '../../domain/pricing';
import type { Board, ISODate } from '../../domain/types';
import { Icon } from '../Icon';

type Cell = 'AVAILABLE' | 'HELD' | 'BOOKED' | 'PAST' | 'SOON';
/** After a first day, the next six days cannot end the run. Pressing one of them starts the run there instead. */
const LOCK = 6;
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const STATUS_WORD: Record<Cell, string> = { AVAILABLE: 'available', HELD: 'held', BOOKED: 'booked', PAST: 'past', SOON: 'too soon to go live' };

interface Props {
  /** The board whose booked and held days are shown. Without one (a campaign across many boards) only past and too-soon days are marked. */
  board?: Board;
  today: ISODate;
  earliest: ISODate;
  start: ISODate;
  days: number;
  onPick: (day: ISODate) => void;
  /** Pick a run on the calendar: the first press is the first day, the next later day is the last. Replaces onPick. */
  onRange?: (start: ISODate, days: number) => void;
  /** Tells the parent when a first day is chosen and the last is still to come, so it can hold back the run summary. */
  onPicking?: (picking: boolean) => void;
  /** One month in a narrow column, two by default. */
  months?: 1 | 2;
  /** Show what is free and what is taken, without picking or a selected run. */
  readOnly?: boolean;
  /** Show the legend entry for the chosen run. */
  showRun?: boolean;
  /** No chosen run drawn: the calendar only shows what is free and what is taken, and days can still be pressed. */
  bare?: boolean;
  /** A first day already chosen when the calendar opens; only the last day is left to pick. */
  initialAnchor?: ISODate;
  /** Leave "too soon to go live" out of the key (the card beside the board keeps it short). */
  hideSoonKey?: boolean;
}

/** Two months (or one), four day states. Each state has its own pattern, never colour alone. */
export function AvailabilityCalendar({ board, today, earliest, start, days, onPick, onRange, onPicking, months: count = 2, readOnly, showRun = true, bare, hideSoonKey, initialAnchor }: Props) {
  const [first, setFirst] = useState(() => firstOfMonth(start));
  const [anchor, setAnchor] = useState<ISODate | undefined>(initialAnchor); // the first day, while the last is still to be chosen
  // while choosing the last day, only the first day is shown as chosen
  const s0 = anchor ?? start;
  const drawRun = !bare || !!anchor; // nothing is drawn until the person has chosen a date
  const end = addDays(s0, anchor ? 1 : days); // exclusive
  useEffect(() => onPicking?.(!!anchor), [anchor]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setAnchor((a) => (a && a !== start ? undefined : a)), [start]);
  const status = (d: ISODate): Cell => {
    const s = board ? dayStatus(board, d, today) : d < today ? 'PAST' : 'AVAILABLE';
    return s === 'AVAILABLE' && d < earliest ? 'SOON' : s;
  };
  // while choosing the last day, nothing past the first taken day can be reached
  const reach = useMemo(() => {
    if (!anchor) return undefined;
    for (let i = 1; i <= MAX_DAYS; i++) if (status(addDays(anchor, i)) !== 'AVAILABLE') return addDays(anchor, i);
    return addDays(anchor, MAX_DAYS + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor, board, today, earliest]);
  const press = (d: ISODate) => {
    if (!onRange) return onPick(d);
    if (anchor && diffDays(d, anchor) > LOCK) {
      onRange(anchor, Math.min(MAX_DAYS, diffDays(d, anchor) + 1));
      setAnchor(undefined);
    } else {
      onRange(d, MIN_DAYS);
      setAnchor(d);
    }
  };
  const months = useMemo(() => (count === 1 ? [first] : [first, addMonths(first, 1)]), [first, count]);

  return (
    <div className="cal">
      <div className="cal-nav">
        <button className="icon-btn" onClick={() => setFirst((f) => addMonths(f, -1))} aria-label="Previous month" disabled={first <= firstOfMonth(today)}>
          <Icon name="chevron-left" size={18} />
        </button>
        <button className="icon-btn" onClick={() => setFirst((f) => addMonths(f, 1))} aria-label="Next month">
          <Icon name="chevron-right" size={18} />
        </button>
      </div>
      <div className="cal-months">
        {months.map((m) => {
          const lead = (dowOf(m) + 6) % 7; // Monday first
          const n = daysInMonth(m);
          return (
            <div key={m} className="cal-month">
              <h3 className="t-callout strong">{monthName(m)}</h3>
              <div className="cal-grid" role="group" aria-label={monthName(m)}>
                {WEEK.map((w) => (
                  <span key={w} className="cal-dow t-cap muted" aria-hidden="true">
                    {w}
                  </span>
                ))}
                {Array.from({ length: lead }, (_, i) => (
                  <span key={`e${i}`} aria-hidden="true" />
                ))}
                {Array.from({ length: n }, (_, i) => {
                  const d = addDays(m, i);
                  const st = status(d);
                  const inRun = !readOnly && drawRun && d >= s0 && d < end;
                  const off = anchor ? diffDays(d, anchor) : 0;
                  const locked = !!anchor && off >= 1 && off <= LOCK && st === 'AVAILABLE' && d < reach!;
                  const usable = st === 'AVAILABLE' && (!reach || off <= 0 || d < reach);
                  if (readOnly)
                    return (
                      <span key={d} className={`cal-day st-${st.toLowerCase()} is-static`} role="img" aria-label={`${fmtDateDow(d)}, ${STATUS_WORD[st]}`}>
                        <span className="tabular">{dayOfMonth(d)}</span>
                      </span>
                    );
                  return (
                    <button
                      key={d}
                      className={`cal-day st-${st.toLowerCase()} ${inRun ? 'in-run' : ''} ${locked ? 'is-min' : ''} ${drawRun && d === s0 ? 'is-start' : ''} ${drawRun && d === addDays(end, -1) ? 'is-end' : ''}`}
                      disabled={!usable}
                      aria-pressed={d === s0}
                      aria-label={`${fmtDateDow(d)}, ${STATUS_WORD[st]}${d === s0 ? ', go-live day' : ''}${locked ? ', too close to end the run; press to start here instead' : ''}`}
                      onClick={() => press(d)}
                    >
                      <span className="tabular">{dayOfMonth(d)}</span>
                    </button>
                  );
                })}
                {Array.from({ length: Math.max(0, 42 - lead - n) }, (_, i) => (
                  <span key={`t${i}`} aria-hidden="true" />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {onRange && !readOnly && (
        <p className="cal-hint t-foot" role="status">
          {anchor ? (reach! < addDays(anchor, LOCK + 1) ? 'Too few free days from this start. Press another day to start there.' : 'Now pick the last day. Press an earlier day to start again.') : 'Pick the first day, then the last day.'}
        </p>
      )}
      <ul className="cal-legend t-cap" aria-label="Calendar key">
        <li>
          <i className="sw sw-av" aria-hidden="true" /> Available
        </li>
        <li>
          <i className="sw sw-na" aria-hidden="true" /> Unavailable
        </li>
        {!hideSoonKey && (
          <li>
            <i className="sw sw-soon" aria-hidden="true" /> Too soon to go live
          </li>
        )}
        {!readOnly && showRun && (
          <li>
            <i className="sw sw-run" aria-hidden="true" /> Your run, {fmtDate(s0)} to {fmtDate(addDays(end, -1))}
          </li>
        )}
      </ul>
    </div>
  );
}
