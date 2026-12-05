import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AroundBlock } from '../components/board/Demographics';
import { AudienceView } from '../components/board/AudienceView';
import { AvailabilityCalendar } from '../components/board/AvailabilityCalendar';
import { KeyFacts } from '../components/board/Reach';
import { BoardPhoto } from '../components/BoardPhoto';
import { Icon } from '../components/Icon';
import { litText, sizeText } from '../components/labels';
import { Notice } from '../components/ui/Notice';
import { BOARD_BY_ID, monthlyRent } from '../data/boards';
import { addDays, fmtDate, fmtDateDow, isoOf } from '../domain/dates';
import { nearestBoards } from '../domain/explore';
import { listingGaps, LIVE_BOARDS } from '../domain/listing';
import { formatMoney } from '../domain/money';
import { rentFor } from '../domain/pricing';
import { earliestGoLive } from '../domain/timeline';
import { draftProblem, parseDraft, writeDraft } from '../domain/urlState';
import { findHref } from '../pages/findMemory';
import { toggleShortlist, useShortlist } from '../sim/shortlist';
import { useNow } from '../sim/store';
import { Sheet } from './Sheet';
import { haptic } from './useMobile';

/** A board on a phone: the photograph fills the top and parallaxes away, the details slide over it, and the price and dates stay at the thumb. */
export function MBoard() {
  const { id } = useParams();
  const b = id ? BOARD_BY_ID[id] : undefined;
  if (!b) return <NotFound />;
  return <Detail key={b.id} id={b.id} />;
}

function NotFound() {
  return (
    <main className="mb-none" id="main">
      <Icon name="pin" size={32} strokeWidth={1.4} />
      <h1>That board is not listed.</h1>
      <p>The link may be old. Every board you can book is on the map.</p>
      <Link className="btn-primary" to={findHref()}>
        Back to the map
      </Link>
    </main>
  );
}

function Detail({ id }: { id: string }) {
  const b = BOARD_BY_ID[id];
  const now = useNow();
  const today = isoOf(now);
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const saved = useShortlist().includes(b.id);
  const root = useRef<HTMLDivElement>(null);
  const slides = useRef<HTMLUListElement>(null);
  const [shot, setShot] = useState(0);
  const [solid, setSolid] = useState(false);
  const [dates, setDates] = useState(false);
  // the sheet edits a copy of the run; the address only changes when you carry on to booking
  const [run, setRun] = useState({ start: '', days: 30, chosen: false });
  const [note, setNote] = useState<string>();

  const draft = parseDraft(params, b, today);
  const chosen = params.has('start');
  const days = draft.periodDays * draft.periods;
  const gaps = listingGaps(b);
  const bad = draftProblem(b, draft, today);
  const earliest = earliestGoLive(today, b.format);
  const bookHref = `/boards/${b.id}/book${params.toString() ? `?${params}` : ''}`;
  const near = nearestBoards(b, LIVE_BOARDS, 4);
  const shots = [0, 1, 2];

  useEffect(() => {
    document.title = `${b.name} · Adsonly`;
    return () => {
      document.title = 'Adsonly — Money follows proof';
    };
  }, [b.name]);

  // the photograph drifts at a third of the scroll speed; the bar turns solid once it has gone
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = Math.max(0, window.scrollY);
        root.current?.style.setProperty('--sy', String(Math.min(y, 600)));
        setSolid(y > (slides.current?.offsetHeight ?? 320) - 84);
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => {
      window.removeEventListener('scroll', on);
      cancelAnimationFrame(raf);
    };
  }, []);

  const back = () => {
    haptic(6);
    if (location.key !== 'default') navigate(-1);
    else navigate(findHref());
  };
  const share = async () => {
    haptic();
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: b.name, url });
      else {
        await navigator.clipboard.writeText(url);
        setNote('Link copied');
        window.setTimeout(() => setNote(undefined), 2000);
      }
    } catch {
      /* a closed share sheet is not an error */
    }
  };
  const onSlide = () => {
    const el = slides.current;
    if (el) setShot(Math.round(el.scrollLeft / el.clientWidth));
  };
  const openDates = () => {
    setRun({ start: draft.start, days, chosen });
    setDates(true);
  };
  const runBad = run.chosen ? draftProblem(b, { ...draft, start: run.start, periodDays: run.days, periods: 1 }, today) : undefined;
  const runHref = `/boards/${b.id}/book?${writeDraft(params, { ...draft, start: run.start, periodDays: run.days, periods: 1 }, b)}`;

  return (
    <div className="mb" ref={root}>
      <div className={`mb-bar ${solid ? 'is-solid' : ''}`}>
        <button type="button" className="m-icon-btn is-glass" onClick={back} aria-label="Back">
          <Icon name="chevron-left" size={22} />
        </button>
        <p className="mb-bar-title" aria-hidden={!solid}>
          {b.name}
        </p>
        <div className="mb-bar-end">
          <button type="button" className="m-icon-btn is-glass" onClick={share} aria-label="Share">
            <Icon name="upload" size={20} />
          </button>
          <button type="button" className={`m-icon-btn is-glass mb-save ${saved ? 'is-saved' : ''}`} aria-pressed={saved} aria-label={saved ? 'Remove from saved' : 'Save'} onClick={() => { haptic(saved ? 6 : 12); toggleShortlist(b.id); }}>
            <Icon name="heart" size={20} />
          </button>
        </div>
      </div>

      <main id="main">
        <div className="mb-hero">
          <ul ref={slides} className="mb-slides" onScroll={onSlide} aria-label="Photos" role="group">
            {shots.map((s) => (
              <li key={s}>
                <BoardPhoto board={b} slot={s} eager={s === 0} caption={false} />
              </li>
            ))}
          </ul>
          <div className="mb-dots" aria-hidden="true">
            {shots.map((s) => (
              <i key={s} className={s === shot ? 'is-on' : ''} />
            ))}
          </div>
          <span className="mb-count tabular" aria-live="polite">
            {shot + 1} / {shots.length}
          </span>
        </div>

        <div className="mb-body">
          <header className="mb-title">
            <h1>
              {b.name}
              {b.licence.state === 'CHECKED' && (
                <span className="mb-tick" role="img" aria-label={`Licence checked${b.licence.checkedOn ? ` ${fmtDate(b.licence.checkedOn)}` : ''}`}>
                  <Icon name="shield-check" size={22} strokeWidth={1.8} />
                </span>
              )}
            </h1>
            <p>
              {b.locality}, {b.city}
            </p>
            <ul className="mb-tags">
              <li>
                <Icon name="frame" size={14} />
                {sizeText(b)}
              </li>
              <li>
                <Icon name={b.format === 'DIGITAL' ? 'screen' : 'billboard'} size={14} />
                {b.format === 'DIGITAL' ? 'Digital screen' : `Static, ${litText(b).toLowerCase()}`}
              </li>
            </ul>
          </header>

          <section className="bx" id="s-overview" aria-labelledby="h-overview">
            <h2 id="h-overview" className="bx-title">
              Overview
            </h2>
            <KeyFacts b={b} />
          </section>

          <section className="bx" id="s-people" aria-labelledby="h-people">
            <h2 id="h-people" className="bx-title">
              Who sees this board
            </h2>
            <AudienceView b={b} />
          </section>

          <section className="bx" id="s-around" aria-labelledby="h-around">
            <h2 id="h-around" className="bx-title">
              Around the board
            </h2>
            <p className="bx-line">Schools, food, health, shops, transit and landmarks close by.</p>
            <AroundBlock b={b} />
          </section>

          <section className="bx" aria-labelledby="h-more">
            <h2 id="h-more" className="bx-title">
              More boards nearby
            </h2>
            <ul className="mb-rail">
              {near.map(({ board: o }) => (
                <li key={o.id}>
                  <Link to={`/boards/${o.id}${params.has('start') ? `?start=${params.get('start')}` : ''}`}>
                    <span className="mb-rail-photo">
                      <BoardPhoto board={o} caption={false} />
                    </span>
                    <b>{o.name}</b>
                    <small className="tabular">{formatMoney(monthlyRent(o))} / 30 days</small>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>

      <div className="mb-cta">
        {gaps.length ? (
          <p className="mb-gap">
            <b>Not open for booking yet</b>
            <small>Missing {gaps.join(', ')}.</small>
          </p>
        ) : (
          <>
            <button type="button" className="mb-cta-p tabular" onClick={openDates} aria-label="Change dates">
              <b>{formatMoney(chosen ? rentFor(b, days) : monthlyRent(b))}</b>
              <small>{chosen ? `${fmtDate(draft.start)} to ${fmtDate(addDays(draft.start, days - 1))}` : '/ 30 days'}</small>
            </button>
            {chosen && !bad ? (
              <Link className="btn-primary" to={bookHref} onClick={() => haptic(10)}>
                Book this board
              </Link>
            ) : (
              <button type="button" className="btn-primary" onClick={openDates}>
                {chosen ? 'Change dates' : 'Choose dates'}
              </button>
            )}
          </>
        )}
      </div>

      {note && (
        <div className="mb-toast" role="status">
          {note}
        </div>
      )}

      <Sheet
        open={dates}
        onClose={() => setDates(false)}
        title="Choose your dates"
        size="tall"
        footer={
          <Link
            className={`btn-primary ${run.chosen && !runBad ? '' : 'is-disabled'}`}
            to={runHref}
            replace
            aria-disabled={!run.chosen || !!runBad}
            onClick={(e) => {
              if (!run.chosen || runBad) e.preventDefault();
              else {
                haptic(10);
                setDates(false);
              }
            }}
          >
            {run.chosen && !runBad ? `Continue · ${formatMoney(rentFor(b, run.days))}` : 'Pick a first and a last day'}
          </Link>
        }
      >
        <AvailabilityCalendar board={b} today={today} earliest={earliest} start={run.start || draft.start} days={run.days} bare={!run.chosen} initialAnchor={run.chosen ? undefined : run.start || draft.start} months={1} showRun={false} onPick={() => {}} onRange={(start, n) => setRun({ start, days: n, chosen: true })} />
        {run.chosen && !runBad && (
          <p className="mx-lead tabular">
            {fmtDateDow(run.start)} to {fmtDateDow(addDays(run.start, run.days - 1))} · {run.days} days
          </p>
        )}
        {runBad?.kind === 'TOO_SOON' && (
          <Notice
            tone="warning"
            title="Too soon for those dates"
            actions={
              <button type="button" className="btn-ghost btn-sm" onClick={() => setRun({ start: runBad.earliest, days: run.days, chosen: true })}>
                Use {fmtDate(runBad.earliest)}
              </button>
            }
          >
            Artwork review, printing and installation need time. The earliest go-live is {fmtDateDow(runBad.earliest)}.
          </Notice>
        )}
        {runBad?.kind === 'CONFLICT' && (
          <Notice
            tone="warning"
            title="Not free for the whole run"
            actions={
              <button type="button" className="btn-ghost btn-sm" onClick={() => setRun({ start: runBad.next, days: run.days, chosen: true })}>
                Use {fmtDate(runBad.next)}
              </button>
            }
          >
            The next date that works is {fmtDateDow(runBad.next)}.
          </Notice>
        )}
      </Sheet>
    </div>
  );
}
