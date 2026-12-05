/*
 * The board owner's pages when the API is on: real boards, real requests, real proof photos, real earnings.
 * (The built-in simulation keeps its own pages, which do not touch the API.)
 */
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, del, post, put, upload, get } from '../api/client';
import { mediaUrl } from '../api/config';
import { useApi, useProtectedImage } from '../api/hooks';
import { StatusChip } from '../components/Chips';
import { Icon } from '../components/Icon';
import { VBars } from '../components/board/VBars';
import { Notice } from '../components/ui/Notice';
import { fmtDate, monthName } from '../domain/dates';
import { formatCompact, formatMoney } from '../domain/money';
import { listingGaps } from '../domain/listing';
import type { Board, EvidenceItem, Placement } from '../domain/types';

const err = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Try again.');

interface Item extends Placement {
  campaignName: string;
  boardName: string;
  rentToOwner: number;
  end: string;
  hoursLeft?: number;
}
interface Work {
  requests: Item[];
  artworkToReview: Item[];
  proofsDue: Item[];
  disputes: Item[];
  running: Item[];
}
interface OwnBoard {
  board: Board;
  status: 'PENDING' | 'LIVE' | 'PAUSED' | 'REJECTED';
  reviewNote?: string;
  listingGaps: string[];
}

const STATUS: Record<OwnBoard['status'], { label: string; tone: 'money' | 'info' | 'warn' | 'danger'; icon: 'check' | 'clock' | 'alert' }> = {
  LIVE: { label: 'Live', tone: 'money', icon: 'check' },
  PENDING: { label: 'In review', tone: 'info', icon: 'clock' },
  PAUSED: { label: 'Paused', tone: 'warn', icon: 'alert' },
  REJECTED: { label: 'Needs changes', tone: 'danger', icon: 'alert' },
};

const Section = ({ id, title, sub, children }: { id: string; title: string; sub?: string; children: ReactNode }) => (
  <section className="wz-card" aria-labelledby={id}>
    <header>
      <h2 id={id} className="ow-h">
        {title}
      </h2>
      {sub && <p className="ow-sub">{sub}</p>}
    </header>
    {children}
  </section>
);

const Loading = ({ error }: { error?: string }) => (
  <main className="ow-page" id="main">
    {error ? <Notice tone="error">{error}</Notice> : <p className="muted">Loading…</p>}
  </main>
);

// ---- Overview ------------------------------------------------------------------------------------
export function LiveOwnerOverview() {
  const work = useApi<Work>('/owner/work');
  const stats = useApi<Stats>('/owner/stats');
  const boards = useApi<{ boards: OwnBoard[] }>('/owner/boards', 60_000);
  if (!work.data || !stats.data) return <Loading error={work.error ?? stats.error} />;
  const w = work.data;
  const s = stats.data;
  const fixes = (boards.data?.boards ?? []).filter((b) => b.status === 'REJECTED' || b.listingGaps.length > 0);
  return (
    <main className="ow-page" id="main">
      <header className="ow-head">
        <div>
          <h1 className="t-large">Overview</h1>
          <p className="bx-line">Here is what needs you today.</p>
        </div>
      </header>
      <ul className="dm-size ow-kpis is-three" aria-label="This month">
        <li>
          <Link to="/owner/earnings" className="ow-kpi">
            <Icon name="rupee" size={20} />
            <b className="tabular">{formatMoney(s.earnedThisMonth)}</b>
            <span>Earned this month</span>
          </Link>
        </li>
        <li>
          <Link to="/owner/boards" className="ow-kpi">
            <Icon name="billboard" size={20} />
            <b className="tabular">
              {s.runningNow} of {s.boards}
            </b>
            <span>Boards running now</span>
          </Link>
        </li>
        <li>
          <Link to="/owner/earnings" className="ow-kpi">
            <Icon name="calendar" size={20} />
            <b className="tabular">{formatMoney(s.bookedAhead)}</b>
            <span>Booked ahead</span>
          </Link>
        </li>
      </ul>

      {w.proofsDue.length > 0 && (
        <Section id="ow-photo" title="Send a photo of the board" sub="A photo taken at the board lets the payment go out once it is checked.">
          <ul className="ow-reqs">
            {w.proofsDue.map((p) => (
              <li key={p.id}>
                <div>
                  <b>{p.boardName}</b>
                  <small className="tabular">
                    {p.state === 'AWAITING_START_PROOF' ? 'Start photo' : 'End photo'} · {p.periodDays * p.periods} days from {fmtDate(p.start)}
                  </small>
                </div>
                <Link className="btn-primary btn-sm" to="/owner/proofs">
                  <Icon name="camera" size={16} />
                  Send photo
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section id="ow-req" title="Waiting for your reply" sub="Reply within 24 hours, or the hold is released.">
        {w.requests.length === 0 ? <p className="cv-none">Nothing is waiting.</p> : <ul className="ow-reqs">{w.requests.map((p) => <RequestRow key={p.id} p={p} onDone={work.reload} />)}</ul>}
      </Section>

      {w.artworkToReview.length > 0 && (
        <Section id="ow-art" title="Artwork to review" sub="Each board has its own file. Approve it, or say what to change and the advertiser sends it again.">
          <ul className="ow-reqs ow-art">{w.artworkToReview.map((p) => <ArtworkRow key={p.id} p={p} onDone={work.reload} />)}</ul>
        </Section>
      )}

      {w.disputes.length > 0 && (
        <Section id="ow-dsp" title="Issues raised" sub="Only this board's final half of the rent is held until it is settled.">
          <ul className="ow-reqs">{w.disputes.map((p) => <DisputeRow key={p.id} p={p} onDone={work.reload} />)}</ul>
        </Section>
      )}

      {fixes.length > 0 && (
        <Section id="ow-fix" title="Needs your attention">
          <ul className="ow-reqs">
            {fixes.slice(0, 5).map((b) => (
              <li key={b.board.id}>
                <div>
                  <b>{b.board.name}</b>
                  <small className="ow-why">{b.status === 'REJECTED' ? (b.reviewNote ?? 'Needs changes') : `Still needs ${b.listingGaps.join(', ')}`}</small>
                </div>
                <Link className="link" to={`/owner/boards/${b.board.id}`}>
                  Open
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </main>
  );
}

function RequestRow({ p, onDone }: { p: Item; onDone: () => Promise<void> }) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const answer = async (reply: 'CONFIRM' | 'CANT_DO') => {
    setBusy(true);
    try {
      await post(`/owner/placements/${p.id}/reply`, { reply });
      await onDone();
    } catch (e) {
      setError(err(e));
    }
    setBusy(false);
  };
  return (
    <li>
      <div>
        <b>{p.boardName}</b>
        <small className="tabular">
          From {fmtDate(p.start)} · {p.periodDays * p.periods} days · {formatMoney(p.rentToOwner)} to you
        </small>
        <small>Part of the campaign “{p.campaignName}”</small>
        <small className="ow-left">{Math.max(0, Math.ceil(p.hoursLeft ?? 0))} hours left</small>
        {error && <small className="ow-left">{error}</small>}
      </div>
      <span className="ow-act">
        <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => void answer('CANT_DO')}>
          Decline
        </button>
        <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => void answer('CONFIRM')}>
          Confirm
        </button>
      </span>
    </li>
  );
}

function ArtworkRow({ p, onDone }: { p: Item; onDone: () => Promise<void> }) {
  const image = useProtectedImage(`/campaigns/${p.campaignId}/placements/${p.id}/artwork`);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const review = async (approve: boolean) => {
    try {
      await post(`/owner/placements/${p.id}/artwork-review`, { approve, note });
      setError(undefined);
      setAsking(false);
      await onDone();
    } catch (e) {
      setError(err(e));
    }
  };
  return (
    <li className="ow-artrow">
      <span className="ow-artimg">{image ? <img src={image} alt={`Artwork for ${p.boardName}`} /> : <Icon name="image" size={24} strokeWidth={1.4} />}</span>
      <div>
        <b>{p.boardName}</b>
        <small className="tabular">From {fmtDate(p.start)}</small>
        <small>
          “{p.campaignName}” · {p.artwork?.fileName ?? 'File sent'}
        </small>
        {asking && (
          <label className="pl-field ow-note">
            <span>What should change?</span>
            <input type="text" name="changes" autoComplete="off" autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
          </label>
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
      <span className="ow-act">
        {asking ? (
          <>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setAsking(false)}>
              Cancel
            </button>
            <button type="button" className="btn-primary btn-sm" onClick={() => void review(false)}>
              Send
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setAsking(true)}>
              Ask for changes
            </button>
            <button type="button" className="btn-primary btn-sm" onClick={() => void review(true)}>
              Approve
            </button>
          </>
        )}
      </span>
    </li>
  );
}

function DisputeRow({ p, onDone }: { p: Item; onDone: () => Promise<void> }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const d = p.dispute!;
  const respond = async () => {
    try {
      await post(`/owner/placements/${p.id}/dispute/respond`, { note });
      await onDone();
    } catch (e) {
      setError(err(e));
    }
  };
  return (
    <li>
      <div>
        <b>{p.boardName}</b>
        <small>{d.description}</small>
        {d.state === 'OPEN' ? (
          <label className="pl-field ow-note">
            <span>Your reply</span>
            <input type="text" autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </label>
        ) : (
          <small className="ow-why">You replied. We will decide and tell you both.</small>
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
      {d.state === 'OPEN' && (
        <button type="button" className="btn-primary btn-sm" onClick={() => void respond()}>
          Send reply
        </button>
      )}
    </li>
  );
}

// ---- My boards -------------------------------------------------------------------------------------
export function LiveOwnerBoards() {
  const { data, error } = useApi<{ boards: OwnBoard[] }>('/owner/boards', 60_000);
  if (!data) return <Loading error={error} />;
  return (
    <main className="ow-page" id="main">
      <header className="ow-head ow-row">
        <div>
          <h1 className="t-large">My boards</h1>
          <p className="bx-line">{data.boards.length === 0 ? 'You have not added a board yet.' : `${data.boards.length} boards`}</p>
        </div>
        <Link className="btn-primary" to="/owner/new">
          <Icon name="plus" size={18} />
          Add a board
        </Link>
      </header>
      {data.boards.length === 0 ? (
        <section className="wz-card ow-empty">
          <h2 className="ow-h">Add your first board</h2>
          <p className="ow-sub">Give its place, size, price and licence, then a photo. We check the licence before it goes live.</p>
          <Link className="btn-primary" to="/owner/new">
            <Icon name="plus" size={18} />
            Add a board
          </Link>
        </section>
      ) : (
        <section className="wz-card">
          <ul className="ow-boards">
            {data.boards.map(({ board: b, status, listingGaps: gaps }) => {
              const s = STATUS[status];
              const cover = b.photos.find((p) => p.url);
              return (
                <li key={b.id}>
                  <Link to={`/owner/boards/${b.id}`} className="ow-thumb" aria-label={`Manage ${b.name}`}>
                    {cover ? <img src={mediaUrl(cover.url!)} alt="" /> : <Icon name="image" size={22} strokeWidth={1.4} />}
                  </Link>
                  <div className="ow-binfo">
                    <b>{b.name}</b>
                    <small className="tabular">
                      {b.locality} · {b.sizeFt.w} × {b.sizeFt.h} ft · {formatMoney(b.rateCard.find((r) => r.periodDays === 30)?.rent ?? 0)} for 30 days
                    </small>
                    {gaps.length > 0 && <small className="ow-why">Needs {gaps.join(', ')}</small>}
                  </div>
                  <span className="ow-act">
                    <StatusChip label={s.label} tone={s.tone} icon={s.icon} />
                    <Link className="btn-ghost btn-sm" to={`/owner/boards/${b.id}`}>
                      Manage
                    </Link>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}

// ---- One board: edit, pause, blocked days, photos -------------------------------------------------------
export function LiveOwnerBoardDetail() {
  const { id = '' } = useParams();
  const own = useApi<{ boards: OwnBoard[] }>('/owner/boards', 0);
  const blocks = useApi<{ blocks: { id: number; start: string; end: string }[] }>(`/owner/boards/${id}/blocks`, 0);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string }>();
  const [blockFrom, setBlockFrom] = useState('');
  const [blockTo, setBlockTo] = useState('');
  const item = own.data?.boards.find((b) => b.board.id === id);
  if (!own.data) return <Loading error={own.error} />;
  if (!item) return <Loading error="That board is not in your account." />;
  const { board: b, status } = item;
  const gaps = listingGaps({ ...b, photos: b.photos });
  const rent = (b.rateCard.find((r) => r.periodDays === 30)?.rent ?? 0) / 100;

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      setMsg({ tone: 'success', text: ok });
      await Promise.all([own.reload(), blocks.reload()]);
    } catch (e) {
      setMsg({ tone: 'error', text: err(e) });
    }
  };
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(() => put(`/owner/boards/${id}`, { name: String(f.get('name')), rent30: Math.round(Number(f.get('rent')) * 100), licenceNumber: String(f.get('licence')), licenceValidTo: String(f.get('validTo')) }), 'Saved.');
  };
  const addPhoto = (file?: File) => {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    void run(() => upload(`/owner/boards/${id}/photos`, form), 'Photo added.');
  };

  return (
    <main className="ow-page" id="main">
      <header className="ow-head ow-row">
        <div>
          <h1 className="t-large">{b.name}</h1>
          <p className="bx-line">
            {b.locality} · {STATUS[status].label}
          </p>
        </div>
        {(status === 'LIVE' || status === 'PAUSED') && (
          <button type="button" className="btn-ghost" onClick={() => void run(() => put(`/owner/boards/${id}`, { paused: status === 'LIVE' }), status === 'LIVE' ? 'Paused. It is hidden from advertisers.' : 'Live again.')}>
            {status === 'LIVE' ? 'Pause listing' : 'Resume listing'}
          </button>
        )}
      </header>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {status !== 'LIVE' && status !== 'PAUSED' && (
        <Notice tone={status === 'REJECTED' ? 'error' : 'info'} title={status === 'REJECTED' ? 'This board needs changes' : 'In review'}>
          {status === 'REJECTED' ? (item.reviewNote ?? 'Check the details and photos.') : gaps.length ? `Before we can list it, it still needs ${gaps.join(', ')}.` : 'We are checking the licence. It goes live once it passes.'}
        </Notice>
      )}

      <Section id="bd-det" title="Details" sub="Changing the licence puts it back to unchecked until we look at it again.">
        <form onSubmit={save} className="ow-form">
          <label className="pl-field">
            <span>Name</span>
            <input type="text" name="name" defaultValue={b.name} maxLength={80} required />
          </label>
          <label className="pl-field">
            <span>Rent for 30 days (₹)</span>
            <input type="text" name="rent" inputMode="numeric" defaultValue={String(rent)} required />
          </label>
          <label className="pl-field">
            <span>Licence number</span>
            <input type="text" name="licence" defaultValue={b.licence.number ?? ''} maxLength={60} required />
          </label>
          <label className="pl-field">
            <span>Licence valid to</span>
            <input type="date" name="validTo" defaultValue={b.licence.validTo ?? ''} required />
          </label>
          <button type="submit" className="btn-primary">
            Save
          </button>
        </form>
      </Section>

      <Section id="bd-photos" title="Photos" sub="Up to 12. The first is the cover. Advertisers see the date each photo was taken.">
        {b.photos.some((p) => p.url) && (
          <ul className="ow-photos">
            {b.photos.filter((p) => p.url).map((p, i) => (
              <li key={p.url}>
                <span className="ow-artimg">
                  <img src={mediaUrl(p.url!)} alt={`${b.name}, photo ${i + 1}`} />
                </span>
                <div>
                  <b>{i === 0 ? 'Cover' : `Photo ${i + 1}`}</b>
                  <small>Taken {fmtDate(p.takenOn)}</small>
                </div>
              </li>
            ))}
          </ul>
        )}
        <label className="btn-ghost btn-sm">
          <Icon name="plus" size={16} /> Add a photo
          <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => addPhoto(e.target.files?.[0])} />
        </label>
      </Section>

      <Section id="bd-block" title="Days off the market" sub="For maintenance, your own use or a regular client. Advertisers see them as held.">
        <ul className="ow-reqs">
          {(blocks.data?.blocks ?? []).map((k) => (
            <li key={k.id}>
              <div>
                <b className="tabular">
                  {fmtDate(k.start)} to {fmtDate(k.end)}
                </b>
                <small>End day not included</small>
              </div>
              <button type="button" className="btn-ghost btn-sm" onClick={() => void run(() => del(`/owner/boards/${id}/blocks/${k.id}`), 'Put back on the market.')}>
                Put back
              </button>
            </li>
          ))}
        </ul>
        <form className="ow-form" onSubmit={(e) => { e.preventDefault(); void run(() => post(`/owner/boards/${id}/blocks`, { start: blockFrom, end: blockTo || undefined }), 'Days blocked.'); }}>
          <label className="pl-field">
            <span>From</span>
            <input type="date" value={blockFrom} onChange={(e) => setBlockFrom(e.target.value)} required />
          </label>
          <label className="pl-field">
            <span>Until (optional)</span>
            <input type="date" value={blockTo} onChange={(e) => setBlockTo(e.target.value)} />
          </label>
          <button type="submit" className="btn-ghost">
            Take off the market
          </button>
        </form>
      </Section>
    </main>
  );
}

// ---- Add a board ------------------------------------------------------------------------------------------
// ---- Proof photos -------------------------------------------------------------------------------------------
export function LiveOwnerProofs() {
  const { data, error, reload } = useApi<Work>('/owner/work');
  if (!data) return <Loading error={error} />;
  return (
    <main className="ow-page" id="main">
      <header className="ow-head">
        <div>
          <h1 className="t-large">Proof photos</h1>
          <p className="bx-line">Take the photo at the board, with location on. We check when and where it was taken; a person checks the rest.</p>
        </div>
      </header>
      {data.proofsDue.length === 0 ? (
        <section className="wz-card">
          <p className="cv-none">No photo is due.</p>
        </section>
      ) : (
        <section className="wz-card">
          <ul className="ow-reqs">{data.proofsDue.map((p) => <ProofRow key={p.id} p={p} onDone={reload} />)}</ul>
        </section>
      )}
    </main>
  );
}

function ProofRow({ p, onDone }: { p: Item; onDone: () => Promise<void> }) {
  const kind = p.state === 'AWAITING_START_PROOF' ? 'START' : 'END';
  const latest = [...p.evidence].reverse().find((e) => e.kind === kind);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<EvidenceItem>();
  const [error, setError] = useState<string>();
  const send = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setError(undefined);
    const form = new FormData();
    form.append('file', file);
    form.append('kind', kind);
    form.append('capturedAt', String(file.lastModified));
    await new Promise<void>((done) => {
      if (!navigator.geolocation) return done();
      navigator.geolocation.getCurrentPosition(
        (g) => {
          form.append('lat', String(g.coords.latitude));
          form.append('lng', String(g.coords.longitude));
          done();
        },
        () => done(),
        { timeout: 8000 },
      );
    });
    try {
      const r = await upload<{ evidence: EvidenceItem }>(`/owner/placements/${p.id}/evidence`, form);
      setResult(r.evidence);
      await onDone();
    } catch (e) {
      setError(err(e));
    }
    setBusy(false);
  };
  const shown = result ?? latest;
  return (
    <li>
      <div>
        <b>{p.boardName}</b>
        <small className="tabular">
          {kind === 'START' ? 'Start photo' : 'End photo'} · {p.periodDays * p.periods} days from {fmtDate(p.start)}
        </small>
        {shown?.state === 'REJECTED' && <small className="ow-left">{shown.rejectionReason ?? 'The photo was not accepted. Send another.'}</small>}
        {(shown?.state === 'SUBMITTED' || shown?.state === 'UNDER_REVIEW') && <small className="ow-why">Sent. Waiting for our team to check it.</small>}
        {shown?.state === 'MISSING' && <small className="ow-left">The time to send this has passed. Send it now; the payout waits for it.</small>}
        {error && <small className="ow-left">{error}</small>}
      </div>
      {!(shown?.state === 'SUBMITTED' || shown?.state === 'UNDER_REVIEW') && (
        <label className={`btn-primary btn-sm ${busy ? 'is-busy' : ''}`}>
          <Icon name="camera" size={16} /> {busy ? 'Sending…' : 'Send photo'}
          <input type="file" accept="image/jpeg" capture="environment" hidden disabled={busy} onChange={(e) => void send(e.target.files?.[0])} />
        </label>
      )}
    </li>
  );
}

// ---- Earnings ---------------------------------------------------------------------------------------------------
interface Stats {
  boards: number;
  runningNow: number;
  requestsWaiting: number;
  earnedThisMonth: number;
  series: { month: string; earned: number }[];
  paid: number;
  held: number;
  bookedAhead: number;
  perBoard: { boardId: string; name: string; occupancyNext30: number; freeDaysNext30: number }[];
  note: string;
}

export function LiveOwnerEarnings() {
  const stats = useApi<Stats>('/owner/stats');
  const payouts = useApi<{ payouts: { id: number; label: string; amount: number; status: string; releasedAt: string }[] }>('/owner/payouts', 60_000);
  if (!stats.data) return <Loading error={stats.error} />;
  const s = stats.data;
  const rows = s.series.map((m) => ({ label: monthName(m.month).split(' ')[0].slice(0, 3), value: m.earned, text: formatCompact(m.earned) }));
  return (
    <main className="ow-page" id="main">
      <header className="ow-head">
        <div>
          <h1 className="t-large">Earnings</h1>
          <p className="bx-line">{s.note}</p>
        </div>
      </header>
      <ul className="dm-size ow-kpis is-three">
        {[
          { icon: 'check' as const, label: 'Paid to you', value: s.paid },
          { icon: 'lock' as const, label: 'Held until the end proof', value: s.held },
          { icon: 'calendar' as const, label: 'Booked ahead', value: s.bookedAhead },
        ].map((k) => (
          <li key={k.label}>
            <div className="ow-kpi">
              <Icon name={k.icon} size={20} />
              <b className="tabular">{formatMoney(k.value)}</b>
              <span>{k.label}</span>
            </div>
          </li>
        ))}
      </ul>
      <Section id="er-m" title="Earned by month">
        <VBars label="Earnings by month" rows={rows} highlight={rows.length - 1} />
      </Section>
      <Section id="er-b" title="Your boards, next 30 days">
        <ul className="ow-reqs">
          {s.perBoard.map((b) => (
            <li key={b.boardId}>
              <div>
                <b>{b.name}</b>
                <small className="tabular">
                  {Math.round(b.occupancyNext30 * 100)}% on rent · {b.freeDaysNext30} free days
                </small>
              </div>
            </li>
          ))}
        </ul>
      </Section>
      <Section id="er-p" title="Payouts" sub="Queued when a half of the rent is released. A payout shows as paid only once our team has sent it.">
        {(payouts.data?.payouts ?? []).length === 0 ? (
          <p className="cv-none">Nothing released yet.</p>
        ) : (
          <ul className="ow-reqs">
            {payouts.data!.payouts.map((x) => (
              <li key={x.id}>
                <div>
                  <b className="tabular">{formatMoney(x.amount)}</b>
                  <small>
                    {x.label} · {x.status === 'PAID' ? 'Paid' : 'Queued'}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </main>
  );
}

void get;
