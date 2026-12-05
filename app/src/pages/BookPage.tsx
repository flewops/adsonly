import { Notice } from '../components/ui/Notice';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AvailabilityCalendar } from '../components/board/AvailabilityCalendar';
import { HOLD_NOTE, RunLine } from '../components/board/BookCard';
import { ArtworkStep } from '../components/board/ArtworkStep';
import { BoardPhoto } from '../components/BoardPhoto';
import { useBoardImages } from '../data/imageLibrary';
import { artKey } from '../components/board/ArtworkStep';
import { Icon } from '../components/Icon';
import { litText, sizeText } from '../components/labels';
import { Wizard, type WizardStep } from '../components/ui/Wizard';
import { BOARD_BY_ID } from '../data/boards';
import { addDays, fmtDate, fmtDateDow, isoOf } from '../domain/dates';
import { useActions } from '../api/actions';
import { listingGaps } from '../domain/listing';
import { formatMoney } from '../domain/money';
import { priceBreakdown } from '../domain/pricing';
import { artworkDue, earliestGoLive } from '../domain/timeline';
import { draftDays, draftProblem, parseDraft, writeDraft, type BookingDraft } from '../domain/urlState';
import { useNow, useStore } from '../sim/store';

/** The booking, as a wizard: choose dates, add extras, then review and hold. */
export function BookPage() {
  const { id } = useParams();
  const b = id ? BOARD_BY_ID[id] : undefined;
  if (!b) return <Navigate to="/find" replace />;
  if (listingGaps(b).length) return <Navigate to={`/boards/${b.id}`} replace />;
  return <Book id={b.id} />;
}

type Step = 'dates' | 'extras' | 'artwork';
type Choices = { banner?: 'own' | 'print'; when?: 'now' | 'later'; crew?: 'ours' | 'own' };
const choiceKey = (id: string) => `adsonly.book.${id}`;
function readChoices(id: string): Choices {
  try {
    return JSON.parse(sessionStorage.getItem(choiceKey(id)) ?? '{}') as Choices;
  } catch {
    return {};
  }
}
function writeChoices(id: string, c: Choices) {
  try {
    sessionStorage.setItem(choiceKey(id), JSON.stringify(c));
  } catch {
    /* kept in memory only */
  }
}

function Book({ id }: { id: string }) {
  const b = BOARD_BY_ID[id];
  const now = useNow();
  const today = isoOf(now);
  const store = useStore();
  const actions = useActions();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const step: Step = params.get('step') === 'extras' ? 'extras' : params.get('step') === 'artwork' ? 'artwork' : 'dates';
  const images = useBoardImages(artKey(b.id));
  // what was chosen on each step is kept for this board, so leaving for the review screen and coming back to change something loses nothing
  const saved = useRef<{ banner?: 'own' | 'print'; when?: 'now' | 'later'; crew?: 'ours' | 'own' }>(readChoices(b.id));
  const [banner, setBanner] = useState<'own' | 'print' | undefined>(() => (params.get('print') === '1' ? 'print' : saved.current.banner));
  const [picking, setPicking] = useState(false); // a first day is chosen and the last is still to come
  const [when, setWhen] = useState<'now' | 'later' | undefined>(saved.current.when);
  const [crew, setCrew] = useState<'ours' | 'own' | undefined>(() => (params.get('mount') === '1' || params.get('remove') === '1' ? 'ours' : saved.current.crew));
  useEffect(() => writeChoices(b.id, { banner, when, crew }), [b.id, banner, when, crew]);
  const draft = parseDraft(params, b, today);
  const chosen = params.has('start'); // until dates are picked, nothing is selected and nothing is priced
  const write = (d: BookingDraft, nextStep: Step = step) => {
    const p = writeDraft(params, d, b);
    if (nextStep === 'dates') p.delete('step');
    else p.set('step', nextStep);
    setParams(p, { replace: true, preventScrollReset: true });
  };
  const set = (patch: Partial<BookingDraft>) => write({ ...draft, ...patch });
  const go = (s: Step) => write(draft, s);

  // "No banner" means the board's printing service: you send the design now or later, we print it
  // (a digital screen has no banner, so it only asks for the creative)
  const chooseBanner = (v: 'own' | 'print') => {
    setBanner(v);
    write({ ...draft, services: { ...draft.services, design: undefined, printing: v === 'print' } });
  };
  // Fitting is one choice for both ends of the run: our crew puts the banner up and takes it down, or the booker sends their own
  const chooseCrew = (v: 'ours' | 'own') => {
    setCrew(v);
    write({ ...draft, services: { ...draft.services, mounting: v === 'ours', removal: v === 'ours' } });
  };
  const problem = draftProblem(b, draft, today);
  const days = draftDays(draft);
  const earliest = earliestGoLive(today, b.format);
  const price = priceBreakdown([{ id: 'draft', boardId: b.id, periods: draft.periods, periodDays: draft.periodDays, services: draft.services }]);
  const enquiry = b.certainty === 'ENQUIRY_ONLY';
  const digital = b.format === 'DIGITAL';
  const sr = b.serviceRates;
  const area = b.sizeFt.w * b.sizeFt.h;
  const boardHref = `/boards/${b.id}${params.toString() ? `?${(() => { const p = new URLSearchParams(params); p.delete('step'); return p; })()}` : ''}`;
  const printPrice = sr.printingPerSqFt === undefined ? undefined : sr.printingPerSqFt * area;
  const crewPrice = sr.mountingPerSqFt === undefined || sr.removalPerSqFt === undefined ? undefined : (sr.mountingPerSqFt + sr.removalPerSqFt) * area;

  useEffect(() => {
    document.title = `Book ${b.name} · Adsonly`;
    return () => {
      document.title = 'Adsonly — Money follows proof';
    };
  }, [b.name]);

  const reserve = async () => {
    setBusy(true);
    setError(undefined);
    const made = await actions.createCampaign({
      name: `${b.locality} campaign`,
      drafts: [{ boardId: b.id, start: draft.start, periods: draft.periods, periodDays: draft.periodDays, services: draft.services }],
    });
    if (!made.ok) {
      setError(made.error);
      setBusy(false);
      return;
    }
    const cid = made.value;
    const pid = store.getSnapshot().world.campaigns[cid].placements[0].id;
    const next = enquiry ? await actions.enquiry(cid, pid) : b.certainty === 'BOOKABLE_NOW' ? await actions.reserve(cid, pid) : { ok: true as const };
    if (!next.ok) {
      setError(next.error);
      setBusy(false);
      return;
    }
    navigate(enquiry ? `/campaigns/${cid}` : `/checkout/${cid}`);
  };

  const hasExtras = crewPrice !== undefined;
  const order: Step[] = hasExtras ? ['dates', 'artwork', 'extras'] : ['dates', 'artwork'];
  const at = order.indexOf(step);
  // a step counts as filled in once its question is answered; filled-in steps (and the next one) can be opened from the wizard, forwards or back
  const complete: Record<string, boolean> = {
    dates: chosen && !problem && !picking,
    artwork: digital || (!!banner && (banner !== 'print' || !!when)),
    extras: !!crew,
  };
  const reachable = (i: number) => order.slice(0, i).every((id) => complete[id]);
  const stateOf = (i: number): WizardStep['state'] => (i === at ? 'now' : complete[order[i]] ? 'done' : 'todo');
  const noteOf: Record<string, string | undefined> = {
    dates: chosen ? `${fmtDate(draft.start)} to ${fmtDate(addDays(draft.start, days - 1))}` : undefined,
    artwork: !complete.artwork ? undefined : digital ? (images.length ? 'Added' : undefined) : banner === 'print' ? (when === 'later' ? 'Design later' : images.length ? 'Design added' : 'We print it') : images.length ? 'Added' : 'Own banner',
    extras: crew ? (crew === 'ours' ? 'Installed for you' : 'You install it') : undefined,
  };
  const titles: Record<string, string> = { dates: 'Dates', artwork: 'Your artwork', extras: 'Installation' };
  const steps: WizardStep[] = [
    ...order.map((id, i) => ({ id, title: titles[id], note: noteOf[id], state: stateOf(i), onGo: i !== at && reachable(i) ? () => go(id) : undefined })),
    { id: 'review', title: 'Review and hold', state: 'todo' as const, onGo: order.every((id) => complete[id]) && !busy ? reserve : undefined },
  ];

  // no dates chosen yet: the only place to be is the dates step
  if (!chosen && step !== 'dates') return <Navigate to={`/boards/${b.id}/book`} replace />;

  return (
    <div className="bp">
      <main className="bp-in wz" id="main">
        <nav className="bp-nav" aria-label="Breadcrumb">
          <Link className="back" to={boardHref}>
            <Icon name="chevron-left" size={18} />
            Back to the board
          </Link>
        </nav>
        <header className="wz-head">
          <h1 className="t-large">Book {b.name}</h1>
          <p>
            {b.locality}, {b.city} · {sizeText(b)} · {digital ? 'Digital screen' : `Static, ${litText(b).toLowerCase()}`}
          </p>
        </header>

        <Wizard
          steps={steps}
          aside={
            <div className="wz-card">
              <div className="wz-board">
                <div className="wz-thumb">
                  <BoardPhoto board={b} caption={false} />
                </div>
                <div>
                  <b>{b.name}</b>
                  <small>
                    {b.locality}, {b.city}
                  </small>
                </div>
              </div>
              {!chosen || picking ? (
                <p className="muted t-foot">{picking ? 'Now pick the last day to see the price.' : 'Pick your dates to see the price.'}</p>
              ) : (
                <>
              <RunLine start={draft.start} days={days} />
              <dl className="price-lines">
                {price.lines.map((l) => (
                  <div key={l.id}>
                    <dt>{l.label}</dt>
                    <dd className="tabular">{formatMoney(l.amount)}</dd>
                  </div>
                ))}
                <div className="total">
                  <dt>Total</dt>
                  <dd className="tabular">{formatMoney(price.total)}</dd>
                </div>
              </dl>
                </>
              )}
              <p className="hold t-foot">
                <Icon name="lock" size={14} />
                <span>{HOLD_NOTE}</span>
              </p>
            </div>
          }
        >
          {step === 'dates' && (
            <section className="wz-card wz-step" aria-labelledby="wz-t">
              <header>
                <h2 id="wz-t">Choose your dates</h2>
              </header>
              <AvailabilityCalendar board={b} today={today} earliest={earliest} start={draft.start} days={days} bare={!chosen} initialAnchor={chosen ? undefined : draft.start} onPick={() => {}} onRange={(start, n) => set({ start, periodDays: n, periods: 1 })} onPicking={setPicking} showRun={false} />
              {problem &&
                (problem.kind === 'TOO_SOON' ? (
                  <Notice
                    tone="warning"
                    title="Too soon for those dates"
                    actions={
                      <button type="button" className="btn-ghost btn-sm" onClick={() => set({ start: problem.earliest })}>
                        Use {fmtDate(problem.earliest)}
                      </button>
                    }
                  >
                    Artwork review, printing and installation need time. The earliest go-live is {fmtDateDow(problem.earliest)}.
                  </Notice>
                ) : (
                  <Notice
                    tone="warning"
                    title="Not free for the whole run"
                    actions={
                      <button type="button" className="btn-ghost btn-sm" onClick={() => set({ start: problem.next })}>
                        Use {fmtDate(problem.next)}
                      </button>
                    }
                  >
                    This board is taken on {fmtDateDow(problem.day)}. The next free start is {fmtDateDow(problem.next)}.
                  </Notice>
                ))}
              <footer className="wz-foot">
                <Link className="btn-ghost" to={boardHref}>
                  Back
                </Link>
                {!chosen && (
                  <p className="wz-hint" role="status">
                    Pick the first and the last day to continue.
                  </p>
                )}
                <button type="button" className="btn-primary" disabled={!!problem || !chosen || picking} onClick={() => go('artwork')}>
                  Continue
                </button>
              </footer>
            </section>
          )}
          {step === 'artwork' && (
            <section className="wz-card wz-step" aria-labelledby="wz-t">
              <header>
                <h2 id="wz-t">Do you already have a banner?</h2>
              </header>
              {digital ? (
                <ArtworkStep board={b} />
              ) : (
                <>
                  <fieldset className="opts">
                    <legend className="sr-only">Banner</legend>
                    <label className="opt is-radio">
                      <input type="radio" name="banner" checked={banner === 'own'} onChange={() => chooseBanner('own')} />
                      <span className="opt-ico">
                        <Icon name="billboard" size={20} />
                      </span>
                      <span className="opt-text">
                        <b>Yes</b>
                        <small>I have a printed banner. Upload a picture to see it on the board</small>
                      </span>
                      <span className="opt-price">Included</span>
                    </label>
                    <label className="opt is-radio">
                      <input type="radio" name="banner" checked={banner === 'print'} onChange={() => chooseBanner('print')} />
                      <span className="opt-ico">
                        <Icon name="upload" size={20} />
                      </span>
                      <span className="opt-text">
                        <b>No</b>
                        <small>We print your design on flex</small>
                      </span>
                      <span className="opt-price tabular">{printPrice !== undefined ? formatMoney(printPrice) : ''}</span>
                    </label>
                  </fieldset>
                  {banner === 'own' && <ArtworkStep board={b} />}
                  {banner === 'print' && (
                    <>
                      <fieldset className="opts">
                        <legend>When will you send the design?</legend>
                        <label className="opt is-radio">
                          <input type="radio" name="when" checked={when === 'now'} onChange={() => setWhen('now')} />
                          <span className="opt-ico">
                            <Icon name="image" size={20} />
                          </span>
                          <span className="opt-text">
                            <b>Upload it now</b>
                            <small>See it on the board before you hold the slot</small>
                          </span>
                        </label>
                        <label className="opt is-radio">
                          <input type="radio" name="when" checked={when === 'later'} onChange={() => setWhen('later')} />
                          <span className="opt-ico">
                            <Icon name="clock" size={20} />
                          </span>
                          <span className="opt-text">
                            <b>Upload it later</b>
                            <small>Send it from your dashboard after you book</small>
                          </span>
                        </label>
                      </fieldset>
                      {when === 'now' && <ArtworkStep board={b} />}
                      {when === 'later' && (
                        <Notice tone="info" title="Send your design in time">
                          Printing and fitting need time before go-live. We need the design by {fmtDateDow(artworkDue(draft.start, b.format))}, or the start date may have to move.
                        </Notice>
                      )}
                    </>
                  )}
                </>
              )}
              <footer className="wz-foot">
                <button type="button" className="btn-ghost" onClick={() => go('dates')}>
                  Back
                </button>
                {!digital && (!banner || (banner === 'print' && !when)) && (
                  <p className="wz-hint" role="status">
                    {!banner ? 'Choose yes or no to continue.' : 'Choose when you will send the design.'}
                  </p>
                )}
                <button type="button" className="btn-primary" disabled={!!problem || busy || (!digital && (!banner || (banner === 'print' && !when)))} onClick={() => (hasExtras ? go('extras') : reserve())}>
                  {busy ? 'Holding the slot…' : 'Continue'}
                </button>
              </footer>
            </section>
          )}
          {step === 'extras' && (
            <section className="wz-card wz-step" aria-labelledby="wz-t">
              <header>
                <h2 id="wz-t">Installation</h2>
              </header>
              <fieldset className="opts">
                <legend>Who puts the banner up and takes it down?</legend>
                <label className="opt is-radio">
                  <input type="radio" name="crew" checked={crew === 'ours'} onChange={() => chooseCrew('ours')} />
                  <span className="opt-ico">
                    <Icon name="walk" size={20} />
                  </span>
                  <span className="opt-text">
                    <b>Install it for me</b>
                    <small>Our crew puts it up and takes it down</small>
                  </span>
                  <span className="opt-price tabular">{crewPrice !== undefined ? formatMoney(crewPrice) : ''}</span>
                </label>
                <label className="opt is-radio">
                  <input type="radio" name="crew" checked={crew === 'own'} onChange={() => chooseCrew('own')} />
                  <span className="opt-ico">
                    <Icon name="user" size={20} />
                  </span>
                  <span className="opt-text">
                    <b>I'll install it myself</b>
                    <small>Your own people put it up and take it down</small>
                  </span>
                  <span className="opt-price">No charge</span>
                </label>
              </fieldset>
              {error && (
                <Notice tone="error" title="That did not go through">{error}</Notice>
              )}
              <footer className="wz-foot">
                <button type="button" className="btn-ghost" onClick={() => go('artwork')}>
                  Back
                </button>
                {!crew && (
                  <p className="wz-hint" role="status">
                    Choose who puts it up to continue.
                  </p>
                )}
                <button type="button" className="btn-primary" disabled={!!problem || busy || !crew} onClick={reserve}>
                  {busy ? 'Holding the slot…' : 'Continue'}
                </button>
              </footer>
            </section>
          )}
        </Wizard>
      </main>
    </div>
  );
}
