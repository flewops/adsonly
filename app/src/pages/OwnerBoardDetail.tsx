import { Notice } from '../components/ui/Notice';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { BoardPhoto } from '../components/BoardPhoto';
import { StatusChip } from '../components/Chips';
import { Icon, type IconName } from '../components/Icon';
import { sizeText } from '../components/labels';
import { Segmented } from '../components/ui/Segmented';
import { monthlyRent } from '../data/boards';
import { fmtDate } from '../domain/dates';
import { formatMoney } from '../domain/money';
import { daysUntil, earned, freeFrom, occupancy, potential, priceVsArea, stateOf, STATE_LABEL, vacantNext30, type BoardState } from '../domain/owner';
import type { Lit } from '../domain/types';
import { addImages, removeImage, useBoardImages } from '../data/imageLibrary';
import { saveEdit, setBlocked, useEdits } from '../sim/ownerEdits';
import { addDays } from '../domain/dates';
import { dayStatus } from '../domain/engine';
import { AvailabilityCalendar } from '../components/board/AvailabilityCalendar';
import { useOwner } from './ownerData';

const TONE: Record<BoardState, 'ink' | 'info' | 'neutral' | 'warn'> = { RUNNING: 'ink', BOOKED_NEXT: 'info', SITTING_STILL: 'neutral', NEEDS_ATTENTION: 'warn' };
const ICON = { RUNNING: 'play', BOOKED_NEXT: 'calendar', SITTING_STILL: 'clock', NEEDS_ATTENTION: 'alert' } as const;

/** One board, for its owner: how it is doing, everything stored about it, and a way to change any of that. */
export function OwnerBoardDetail() {
  const { id } = useParams();
  const { boards, all, today, month } = useOwner();
  const edits = useEdits();
  const [from, setFrom] = useState<string>();
  const blockedDays = edits[id ?? '']?.blocked ?? [];
  // runs of consecutive blocked days, shown as one chip each
  const ranges = blockedDays.reduce<{ from: string; to: string; days: string[] }[]>((acc, d) => {
    const last = acc[acc.length - 1];
    if (last && addDays(last.to, 1) === d) {
      last.to = d;
      last.days.push(d);
    } else acc.push({ from: d, to: d, days: [d] });
    return acc;
  }, []);
  const b = boards.find((x) => x.id === id);
  const [params, setParams] = useSearchParams();
  const MAX_OWNER_PHOTOS = 10;
  const pick = useRef<HTMLInputElement>(null);
  const mine = useBoardImages(`own:${id}`);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  const take = async (files: FileList) => {
    setBusy(true);
    const r = await addImages(`own:${id}`, [...files]);
    setNotes(r.problems);
    setBusy(false);
  };
  const total = b ? b.photos.length + mine.length : 0;
  const [edit, setEdit] = useState(params.get('edit') === '1');
  const [f, setF] = useState({ name: '', rent30: '', rent7: '', lit: 'FRONT' as Lit, licence: '', validTo: '' });
  // arriving from the table's Edit link opens the form with the board's values
  useEffect(() => {
    if (b && params.get('edit') === '1') {
      setF({ name: b.name, rent30: String(monthlyRent(b) / 100), rent7: b.rateCard.find((r) => r.periodDays === 7) ? String(b.rateCard.find((r) => r.periodDays === 7)!.rent / 100) : '', lit: b.lit, licence: b.licence.number ?? '', validTo: b.licence.validTo ?? '' });
      setParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b?.id]);
  if (!b) return <Navigate to="/owner/boards" replace />;

  const pickBlock = (d: string) => {
    if (!from) {
      setFrom(d);
      return;
    }
    const [lo, hi] = d < from ? [d, from] : [from, d];
    const days: string[] = [];
    for (let x = lo; x <= hi; x = addDays(x, 1)) if (dayStatus(b, x, today) === 'AVAILABLE') days.push(x);
    setBlocked(b.id, days, true);
    setFrom(undefined);
  };
  const st = stateOf(b, today);
  const occ = Math.round(occupancy(b, month) * 100);
  const pv = priceVsArea(b, all);
  const lic = b.licence.validTo ? daysUntil(b.licence.validTo, today) : undefined;
  const photoAge = daysUntil(today, b.photos[0].takenOn);
  const digital = b.format === 'DIGITAL';
  const r7 = b.rateCard.find((r) => r.periodDays === 7)?.rent;

  const start = () => {
    setF({ name: b.name, rent30: String(monthlyRent(b) / 100), rent7: r7 ? String(r7 / 100) : '', lit: b.lit, licence: b.licence.number ?? '', validTo: b.licence.validTo ?? '' });
    setEdit(true);
  };
  const save = () => {
    saveEdit(b.id, { name: f.name.trim() || b.name, rent30: Number(f.rent30) || undefined, rent7: Number(f.rent7) || undefined, lit: f.lit, licence: f.licence.trim() || undefined, validTo: f.validTo || undefined });
    setEdit(false);
  };

  const stats: { icon: IconName; label: string; value: string; note: string }[] = [
    { icon: 'rupee', label: 'Earned this month', value: formatMoney(earned(b, month)), note: `of ${formatMoney(potential(b, month))} possible` },
    { icon: 'layers', label: 'On rent', value: `${occ}%`, note: 'of this month' },
    { icon: 'calendar', label: 'Free, next 30 days', value: `${vacantNext30(b, today)} days`, note: freeFrom(b, today) === today ? 'Free now' : `Free from ${fmtDate(freeFrom(b, today))}` },
    { icon: 'search', label: 'Price in the area', value: pv.verdict === 'no data' ? '—' : pv.verdict === 'in line' ? 'In line' : pv.verdict === 'higher' ? 'Above' : 'Below', note: pv.verdict === 'no data' ? 'No audience figure' : 'Rent per 1,000 people passing' },
  ];


  return (
    <main className="ow-page" id="main">
      <nav aria-label="Breadcrumb">
        <Link className="back" to="/owner/boards">
          <Icon name="chevron-left" size={18} />
          My boards
        </Link>
      </nav>
      <div className="od-hero">
        <BoardPhoto board={b} caption={false} eager />
      </div>
      <header className="od-head">
        <div className="od-head-top">
          <h1 className="t-large">{b.name}</h1>
          <span className="ow-act">
            <Link className="btn-ghost" to={`/boards/${b.id}`}>
              View as buyers see it
            </Link>
            {!edit && (
              <button type="button" className="btn-primary" onClick={start}>
                Edit
              </button>
            )}
          </span>
        </div>
        <div className="od-meta">
          <StatusChip label={STATE_LABEL[st.state]} tone={TONE[st.state]} icon={ICON[st.state]} />
          <span>
            {b.locality} · {sizeText(b)}
          </span>
        </div>
      </header>

      <ul className="dm-size ow-kpis is-four" aria-label="How this board is doing">
        {stats.map((k) => (
          <li key={k.label} title={k.note}>
            <Icon name={k.icon} size={20} />
            <b className="tabular">{k.value}</b>
            <span>{k.label}</span>
          </li>
        ))}
      </ul>

      <section className="wz-card" aria-labelledby="od-d">
        <header className="ow-row">
          <h2 id="od-d" className="ow-h">
            {edit ? 'Change this board' : 'About this board'}
          </h2>
        </header>
        {edit ? (
          <form
            className="od-form"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <label className="of-field">
              <span>Name</span>
              <input name="name" value={f.name} autoComplete="off" onChange={(e) => setF({ ...f, name: e.target.value })} />
            </label>
            {!digital && <Segmented variant="chips" hideLabel={false} label="Lighting" value={f.lit} onChange={(v) => setF({ ...f, lit: v })} options={[{ value: 'FRONT', label: 'Front-lit' }, { value: 'BACK', label: 'Back-lit' }, { value: 'NON', label: 'Not lit' }]} />}
            <div className="of-row">
              <label className="of-field">
                <span>Rent for 30 days (₹)</span>
                <input name="rent30" inputMode="numeric" value={f.rent30} autoComplete="off" onChange={(e) => setF({ ...f, rent30: e.target.value.replace(/\D/g, '') })} />
              </label>
              {r7 !== undefined && (
                <label className="of-field">
                  <span>Rent for 7 days (₹)</span>
                  <input name="rent7" inputMode="numeric" value={f.rent7} autoComplete="off" onChange={(e) => setF({ ...f, rent7: e.target.value.replace(/\D/g, '') })} />
                </label>
              )}
            </div>
            <div className="of-row">
              <label className="of-field">
                <span>Licence number</span>
                <input name="licence" value={f.licence} autoComplete="off" spellCheck={false} onChange={(e) => setF({ ...f, licence: e.target.value })} />
              </label>
              <label className="of-field">
                <span>Valid to</span>
                <input type="date" name="validTo" value={f.validTo} autoComplete="off" onChange={(e) => setF({ ...f, validTo: e.target.value })} />
              </label>
            </div>
            <p className="t-foot muted">Size, area and direction are fixed by the site. To change them, add the board again.</p>
            <footer className="wz-foot">
              <button type="button" className="btn-ghost" onClick={() => setEdit(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Save changes
              </button>
            </footer>
          </form>
        ) : (
          <div className="od-grid">
            <div className="od-card od-facts">
              {([
                ['billboard', 'Type', digital ? 'Digital screen' : 'Static board'],
                ['frame', 'Size', sizeText(b)],
                ...(digital ? [] : [[b.lit === 'NON' ? 'moon' : 'sun', 'Lighting', b.lit === 'FRONT' ? 'Front-lit' : b.lit === 'BACK' ? 'Back-lit' : 'Not lit']]),
                ['pin', 'Area', b.locality],
                ['road', 'Faces', b.site.facing.replace('-bound traffic', '').replace(/^./, (c) => c.toUpperCase())],
              ] as [IconName, string, string][]).map(([icon, k, v]) => (
                <div key={k}>
                  <span className="od-ico">
                    <Icon name={icon} size={18} />
                  </span>
                  <small>{k}</small>
                  <b>{v}</b>
                </div>
              ))}
            </div>
            <div className="od-card od-price">
              <small>Rent for 30 days</small>
              <b className="tabular">{formatMoney(monthlyRent(b))}</b>
              {r7 !== undefined && <span className="tabular">{formatMoney(r7)} for 7 days</span>}
            </div>
            <div className={`od-card od-lic ${lic === undefined || lic < 90 ? 'is-warn' : ''}`}>
              <small>Licence</small>
              <b className="tabular">{b.licence.number ?? 'Not recorded'}</b>
              <span>{b.licence.validTo ? `Valid to ${fmtDate(b.licence.validTo)}${lic !== undefined ? ' · ' + (lic < 0 ? 'expired' : lic + ' days left') : ''}` : 'Add the licence number'}</span>
            </div>
          </div>
        )}
      </section>
      <section className="wz-card" aria-labelledby="od-a">
        <header>
          <h2 id="od-a" className="ow-h">
            Block dates for upkeep or your own use
          </h2>
          <p className="ow-sub">{from ? 'Now press the last day.' : 'Press the first day, then the last. Buyers see those days as unavailable.'}</p>
        </header>
        <div className="od-cal">
          <AvailabilityCalendar board={b} today={today} earliest={today} start={from ?? today} days={1} onPick={pickBlock} months={1} showRun={false} bare={!from} />
        </div>
        {from && (
          <p className="od-pend tabular">
            From {fmtDate(from)}.{' '}
            <button type="button" className="link" onClick={() => setFrom(undefined)}>
              Cancel
            </button>
          </p>
        )}
        {ranges.length > 0 && (
          <ul className="od-blocks" aria-label="Dates you have blocked">
            {ranges.map((r) => (
              <li key={r.from}>
                <span className="tabular">{r.from === r.to ? fmtDate(r.from) : `${fmtDate(r.from)} to ${fmtDate(r.to)}`}</span>
                <button type="button" onClick={() => setBlocked(b.id, r.days, false)} aria-label={`Open ${fmtDate(r.from)} to buyers again`}>
                  <Icon name="x" size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="wz-card" aria-labelledby="od-p">
        <header className="ow-row">
          <div>
            <h2 id="od-p" className="ow-h">
              Photos
            </h2>
            <p className="ow-sub tabular">{photoAge > 90 ? `The newest is ${photoAge} days old. A fresh photo helps it rent.` : `The newest was taken ${photoAge} days ago.`}</p>
          </div>
          <button type="button" className="btn-ghost btn-sm" onClick={() => pick.current?.click()} disabled={busy || total >= MAX_OWNER_PHOTOS}>
            <Icon name="upload" size={16} />
            {busy ? 'Adding…' : 'Add photos'}
          </button>
          <input ref={pick} className="sr-only" type="file" accept="image/*" multiple name="photos" aria-label="Add photos" tabIndex={-1} onChange={(e) => { if (e.target.files) void take(e.target.files); e.target.value = ''; }} />
        </header>
        <ul className="od-photos">
          {total < MAX_OWNER_PHOTOS && (
            <li className="od-ph-empty">
              <button type="button" onClick={() => pick.current?.click()} disabled={busy} aria-label="Add a photo">
                <Icon name="plus" size={24} />
              </button>
            </li>
          )}
          {Array.from({ length: Math.min(b.photos.length, MAX_OWNER_PHOTOS) }, (_, i) => (
            <li key={`s${i}`}>
              <BoardPhoto board={b} slot={i % 3} caption={false} />
              <span className="od-ph-act">
                <em>{i === 0 ? 'Current' : 'On the listing'}</em>
              </span>
            </li>
          ))}
          {mine.slice(0, MAX_OWNER_PHOTOS - b.photos.length).map((i) => (
            <li key={i.id}>
              <img src={i.url} alt={i.name} />
              <span className="od-ph-act">
                <span />
                <button type="button" onClick={() => void removeImage(i)} aria-label={`Remove ${i.name}`}>
                  <Icon name="x" size={14} />
                </button>
              </span>
            </li>
          ))}
        </ul>
        {notes.map((n) => (
          <Notice key={n} tone="warning">{n}</Notice>
        ))}
      </section>
    </main>
  );
}
