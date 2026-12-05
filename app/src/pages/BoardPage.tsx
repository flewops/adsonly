import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { BoardPhoto } from '../components/BoardPhoto';
import { AroundBlock } from '../components/board/Demographics';
import { AudienceView } from '../components/board/AudienceView';
import { KeyFacts } from '../components/board/Reach';
import { BookCard } from '../components/board/BookCard';
import { Section } from '../components/board/Sections';
import { BoardTile } from '../components/explore/BoardCard';
import { Icon } from '../components/Icon';
import { LIVE } from '../api/config';
import { useMessageOwner } from './Messages';
import type { Board } from '../domain/types';
import { BOARD_BY_ID, monthlyRent } from '../data/boards';
import { listingGaps, LIVE_BOARDS } from '../domain/listing';
import { fmtDate, fmtDateDow, isoOf } from '../domain/dates';
import { nearestBoards } from '../domain/explore';
import { formatMoney } from '../domain/money';
import { earliestGoLive } from '../domain/timeline';
import { draftProblem, parseDraft, writeDraft, type BookingDraft } from '../domain/urlState';
import { toggleShortlist, useShortlist } from '../sim/shortlist';
import { useNow } from '../sim/store';
import { findHref } from './findMemory';


const SECTIONS = [
  { id: 's-overview', label: 'Overview' },
  { id: 's-around', label: 'Around the board' },
  { id: 's-people', label: 'Who sees this board' },
];

export function BoardPage() {
  const { id } = useParams();
  const b = id ? BOARD_BY_ID[id] : undefined;
  if (!b) return <NotFound />;
  return <Board key={b.id} id={b.id} />;
}

function NotFound() {
  return (
    <div className="bp">
      <main className="bp-in empty" id="main">
        <Icon name="pin" size={28} strokeWidth={1.4} />
        <h1 className="t-title2">That board is not listed.</h1>
        <p className="muted">The link may be old. Every board you can book is on the map.</p>
        <Link className="btn-primary" to={findHref()}>
          Back to the map
        </Link>
      </main>
    </div>
  );
}

function Board({ id }: { id: string }) {
  const b = BOARD_BY_ID[id];
  const now = useNow();
  const today = isoOf(now);
  const [params, setParams] = useSearchParams();
  const saved = useShortlist().includes(b.id);
  const [copied, setCopied] = useState(false);
  const chat = useMessageOwner(b.id);
  const [shot, setShot] = useState(0);
  const [spy, setSpy] = useState(SECTIONS[0].id);

  // the link for the section you are reading lights up
  useEffect(() => {
    const els = SECTIONS.map((x) => document.getElementById(x.id)).filter((e): e is HTMLElement => !!e);
    const seen = new Set<string>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) (e.isIntersecting ? seen.add(e.target.id) : seen.delete(e.target.id));
        const first = SECTIONS.find((x) => seen.has(x.id));
        if (first) setSpy(first.id);
      },
      { rootMargin: '-140px 0px -55% 0px' },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);

  const draft = parseDraft(params, b, today);
  const change = (d: BookingDraft) => setParams(writeDraft(params, d, b), { replace: true });

  useEffect(() => {
    document.title = `${b.name} · Adsonly`;
    return () => {
      document.title = 'Adsonly — Money follows proof';
    };
  }, [b.name]);

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // the address bar is the fallback; nothing more to do
    }
  };

  const near = nearestBoards(b, LIVE_BOARDS, 3);
  const gaps = listingGaps(b);
  const bad = draftProblem(b, draft, today);
  const problemText = bad?.kind === 'TOO_SOON' ? `Too soon. The earliest go-live is ${fmtDateDow(bad.earliest)}.` : undefined;
  const bookHref = `/boards/${b.id}/book${params.toString() ? `?${params}` : ''}`;
  const earliest = earliestGoLive(today, b.format);

  const shots = [
    <BoardPhoto key="a" board={b} slot={0} eager caption={false} />,
    <BoardPhoto key="b" board={b} slot={1} caption={false} />,
    <BoardPhoto key="c" board={b} slot={2} caption={false} />,
  ];
  const at = Math.min(shot, shots.length - 1);
  const step = (d: 1 | -1) => setShot((s) => (s + d + shots.length) % shots.length);

  return (
    <div className="bp">
      <main className="bp-in" id="main">
        <nav className="bp-nav" aria-label="Breadcrumb">
          <Link className="back" to={findHref()} state={{ restore: true }}>
            <Icon name="chevron-left" size={18} />
            Back to results
          </Link>
        </nav>

        <header className="bp-title has-actions">
          <h1 className="t-large bp-h1">
            {b.name}
            {b.licence.state === 'CHECKED' && (
              <span className="bp-tick" role="img" aria-label={`Licence checked${b.licence.checkedOn ? ` ${fmtDate(b.licence.checkedOn)}` : ''}`} title={`Licence checked${b.licence.checkedOn ? ` ${fmtDate(b.licence.checkedOn)}` : ''}${b.licence.number ? ` · ${b.licence.number}${b.licence.validTo ? `, valid to ${fmtDate(b.licence.validTo)}` : ''}` : ''}`}>
                <Icon name="shield-check" size={26} strokeWidth={1.7} />
              </span>
            )}
          </h1>
          <div className="bp-actions">
            <button className="bp-chip" onClick={share}>
              <Icon name="upload" size={16} />
              {copied ? 'Link copied' : 'Share'}
            </button>
            <span className="sr-only" aria-live="polite">
              {copied ? 'Link copied' : ''}
            </span>
            {LIVE && b.ownerCompany && (
              <button className="bp-chip" onClick={() => void chat.go()}>
                <Icon name="message" size={16} />
                Message owner
              </button>
            )}
            <button className={`bp-chip ${saved ? 'is-saved' : ''}`} aria-pressed={saved} onClick={() => toggleShortlist(b.id)}>
              <Icon name="heart" size={16} />
              {saved ? 'Saved' : 'Save'}
            </button>
          </div>
        </header>
        {LIVE && b.ownerCompany && <p className="bx-line">Listed by {b.ownerCompany}</p>}
        {chat.error && <p className="muted" role="alert">{chat.error}</p>}
        <div className="bp-cols">
          <div className="bp-main">
            <div className="bp-hero" role="group" aria-roledescription="carousel" aria-label="Photos">
              {shots[at]}
              <button className="bp-arrow is-prev" onClick={() => step(-1)} aria-label="Previous photo">
                <Icon name="chevron-left" size={20} />
              </button>
              <button className="bp-arrow is-next" onClick={() => step(1)} aria-label="Next photo">
                <Icon name="chevron-right" size={20} />
              </button>
              <div className="bp-foot">
                <span className="bp-count tabular">
                  {at + 1} / {shots.length}
                </span>
                <ul className="bp-thumbs" aria-label="Choose a photo">
                  {shots.map((sh, i) => (
                    <li key={i}>
                      <button type="button" className={`bp-thumb ${i === at ? 'is-on' : ''}`} onClick={() => setShot(i)} aria-label={`Show photo ${i + 1}`} aria-current={i === at ? 'true' : undefined}>
                        {sh}
                      </button>
                    </li>
                  ))}
                </ul>
                <span aria-hidden="true" />
              </div>
            </div>

            <nav className="bx-nav" aria-label="On this page">
              {SECTIONS.map((x) => (
                <a key={x.id} href={`#${x.id}`} aria-current={spy === x.id ? 'true' : undefined}>
                  {x.label}
                </a>
              ))}
            </nav>

            <section className="bx" id="s-overview" aria-labelledby="h-overview">
              <h2 id="h-overview" className="bx-title">
                {b.format === 'DIGITAL' ? 'Digital screen' : 'Static billboard'} in {b.locality}, {b.city}
              </h2>
              <KeyFacts b={b} />
            </section>

            <section className="bx" id="s-around" aria-labelledby="h-around">
              <h2 id="h-around" className="bx-title">
                Around the board
              </h2>
              <p className="bx-line">Schools, food, health, shops, transit and landmarks close by.</p>
              <AroundBlock b={b} />
            </section>

            <section className="bx" id="s-people" aria-labelledby="h-people">
              <h2 id="h-people" className="bx-title">
                Who sees this board
              </h2>
              <AudienceView b={b} />
            </section>

            <Section id="s-more" title="More boards nearby">
              <ul className="more-grid">
                {near.map(({ board: o }) => (
                  <li key={o.id} className="bt">
                    <BoardTile board={o} href={`/boards/${o.id}`} />
                  </li>
                ))}
              </ul>
            </Section>
          </div>

          <div className="bp-side">
            {gaps.length ? (
              <aside className="book-cta-card" aria-label="Not open for booking">
                <p className="t-callout strong">Not open for booking yet</p>
                <p className="t-foot muted">This listing is incomplete: it is missing {gaps.join(', ')}. Boards go live only when every detail is stated.</p>
              </aside>
            ) : (
              <BookCard board={b} draft={draft} earliest={earliest} today={today} href={bookHref} onRange={(start, n) => change({ ...draft, start, periodDays: n, periods: 1 })} problem={problemText} chosen={params.has('start')} />
            )}
          </div>
        </div>
      </main>

      {!gaps.length && (
        <div className="bp-bar">
          <p className="tabular">
            <b>{formatMoney(monthlyRent(b))}</b> / 30 days
            <span>From {fmtDate(draft.start)}</span>
          </p>
          <Link className="btn-primary" to={bookHref}>
            Book this board
          </Link>
        </div>
      )}
    </div>
  );
}

