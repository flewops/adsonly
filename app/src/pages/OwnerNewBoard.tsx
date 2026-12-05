import { Notice } from '../components/ui/Notice';
import { ApiError, post, upload } from '../api/client';
import { LIVE } from '../api/config';
import { OLA_KEY, PlacePicker, reverse } from '../components/map/PlacePicker';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon, type IconName } from '../components/Icon';
import { Segmented } from '../components/ui/Segmented';
import { Select } from '../components/ui/Dropdown';
import { Wizard, type WizardStep } from '../components/ui/Wizard';
import { BOARDS } from '../data/boards';
import { fmtDate } from '../domain/dates';
import { formatMoney, inr } from '../domain/money';
import { areaRent, OWNER_FEE } from '../domain/owner';
import type { Board, Format, Lit } from '../domain/types';
import { submitBoard } from '../sim/ownerListings';

const LOCALITIES = [...new Set(BOARDS.map((b) => b.locality))].sort();
const FACING = ['North', 'East', 'South', 'West'];
type Step = 'board' | 'place' | 'proof' | 'price' | 'review';
const ORDER: { id: Step; title: string; note: string }[] = [
  { id: 'board', title: 'The board', note: 'Type and size' },
  { id: 'place', title: 'Where it stands', note: 'Area and direction' },
  { id: 'proof', title: 'Photo and licence', note: 'What buyers check' },
  { id: 'price', title: 'Your price', note: 'Rent for a run' },
  { id: 'review', title: 'Review', note: 'Then send it in' },
];

interface Form {
  name: string;
  format: Format;
  lit: Lit;
  w: string;
  h: string;
  locality: string;
  facing: string;
  photo?: string;
  licence: string;
  validTo: string;
  rent30: string;
  rent7: string;
}
const EMPTY: Form = { name: '', format: 'STATIC', lit: 'FRONT', w: '', h: '', locality: '', facing: 'South', licence: '', validTo: '', rent30: '', rent7: '' };

const Field = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => (
  <label className="of-field">
    <span>{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>
);

/** Add a board in five short steps. Every step asks only what buyers need to decide, and the last one shows what is still missing. */
export function OwnerNewBoard() {
  const nav = useNavigate();
  const [at, setAt] = useState(0);
  const [f, setF] = useState<Form>(EMPTY);
  const file = useRef<HTMLInputElement>(null);
  const [photoFile, setPhotoFile] = useState<File>();
  const [pos, setPos] = useState({ lat: '13.0827', lng: '80.2707' });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // Fill the area from a position, the same way dragging the pin does (only when the places service is set up).
  const fillArea = (lat: number, lng: number) => {
    if (!OLA_KEY || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
    void reverse(lat, lng).then((r) => r.locality && setF((x) => ({ ...x, locality: r.locality })));
  };
  const here = () => navigator.geolocation?.getCurrentPosition(
    (p) => {
      setPos({ lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) });
      fillArea(p.coords.latitude, p.coords.longitude);
    },
    () => setError('Could not get your location. Type it in instead.'),
  );
  const posOk = Number.isFinite(Number(pos.lat)) && Number.isFinite(Number(pos.lng)) && pos.lat.trim() !== '' && pos.lng.trim() !== '';
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));
  const digital = f.format === 'DIGITAL';

  const missing: { step: Step; what: string }[] = [];
  if (!f.name.trim()) missing.push({ step: 'board', what: 'A name for the board' });
  if (!(Number(f.w) > 0 && Number(f.h) > 0)) missing.push({ step: 'board', what: 'Width and height' });
  if (!f.locality) missing.push({ step: 'place', what: 'The area' });
  if (!f.photo) missing.push({ step: 'proof', what: 'A photo of the board' });
  if (!f.licence.trim()) missing.push({ step: 'proof', what: 'The licence number' });
  if (!f.validTo) missing.push({ step: 'proof', what: 'When the licence is valid to' });
  if (!(Number(f.rent30) > 0)) missing.push({ step: 'price', what: 'Rent for 30 days' });
  const gone = (s: Step) => missing.some((m) => m.step === s);

  const steps: WizardStep[] = ORDER.map((s, i) => ({ id: s.id, title: s.title, note: i < at && s.id !== 'review' ? (gone(s.id) ? 'Needs details' : 'Done') : s.note, state: i === at ? 'now' : i < at ? 'done' : 'todo', onGo: () => setAt(i) }));
  const take = (files: FileList | null) => {
    const x = files?.[0];
    if (!x || !x.type.startsWith('image/')) return;
    setPhotoFile(x);
    const r = new FileReader();
    r.onload = () => set({ photo: String(r.result) });
    r.readAsDataURL(x);
  };
  const net = Number(f.rent30) * (1 - OWNER_FEE);
  /** With the API on, the board is created on the server and the photo is added to it. */
  const sendLive = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const r = await post<{ board: Board }>('/owner/boards', {
        name: f.name.trim(), format: f.format, lit: digital ? 'NON' : f.lit, widthFt: Number(f.w), heightFt: Number(f.h), locality: f.locality,
        lat: Number(pos.lat), lng: Number(pos.lng), facing: `${f.facing}-bound traffic`, rent30: Math.round(Number(f.rent30) * 100),
        rent7: digital && Number(f.rent7) > 0 ? Math.round(Number(f.rent7) * 100) : undefined, licenceNumber: f.licence.trim(), licenceValidTo: f.validTo,
      });
      if (photoFile) {
        const form = new FormData();
        form.append('file', photoFile);
        await upload(`/owner/boards/${r.board.id}/photos`, form).catch(() => undefined);
      }
      nav(`/owner/boards/${r.board.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
      setBusy(false);
    }
  };
  const send = () => {
    if (LIVE) return void sendLive();
    submitBoard({ id: `NEW-${Date.now()}`, name: f.name.trim(), format: f.format, lit: digital ? 'NON' : f.lit, w: Number(f.w), h: Number(f.h), locality: f.locality, facing: f.facing, rent30: Number(f.rent30), rent7: Number(f.rent7) || undefined, licence: f.licence.trim(), validTo: f.validTo, submittedAt: Date.now() });
    nav('/owner');
  };

  const foot = (back: boolean, next?: () => void, label = 'Continue', disabled = false) => (
    <footer className="wz-foot">
      {back ? (
        <button type="button" className="btn-ghost" onClick={() => setAt(at - 1)}>
          Back
        </button>
      ) : (
        <Link className="btn-ghost" to="/owner">
          Cancel
        </Link>
      )}
      <button type="button" className="btn-primary" disabled={disabled} onClick={next ?? (() => setAt(at + 1))}>
        {label}
      </button>
    </footer>
  );

  return (
    <div className="bp">
      <main className="bp-in wz" id="main">
        <nav className="bp-nav" aria-label="Breadcrumb">
          <Link className="back" to="/owner">
            <Icon name="chevron-left" size={18} />
            Back to dashboard
          </Link>
        </nav>
        <header className="wz-head">
          <h1 className="t-large">Add a board</h1>
        </header>
        <Wizard
          steps={steps}
          aside={
            <div className="wz-card">
              <p className="t-foot muted">Your price, after the platform fee</p>
              <p className="t-title1 strong tabular">{net > 0 ? formatMoney(inr(net)) : '₹0'}</p>
              <p className="t-foot muted">for each 30 days it is rented. You are paid half after the start proof, half after the end proof.</p>
              <ul className="of-todo" aria-label="Still needed">
                {missing.length === 0 ? (
                  <li className="is-ok">
                    <Icon name="check" size={16} />
                    Ready to send
                  </li>
                ) : (
                  missing.slice(0, 4).map((m) => (
                    <li key={m.what}>
                      <Icon name="clock" size={16} />
                      {m.what}
                    </li>
                  ))
                )}
              </ul>
            </div>
          }
        >
          {ORDER[at].id === 'board' && (
            <section className="wz-card wz-step" aria-labelledby="wz-t">
              <header>
                <h2 id="wz-t">The board</h2>
              </header>
              <Field label="Name">
                <input value={f.name} onChange={(e) => set({ name: e.target.value })} name="name" autoComplete="off" placeholder="Adyar Signal Frontage" />
              </Field>
              <Segmented variant="chips" hideLabel={false} label="Type" value={f.format} onChange={(v) => set({ format: v })} options={[{ value: 'STATIC', label: 'Static board' }, { value: 'DIGITAL', label: 'Digital screen' }]} />
              {!digital && <Segmented variant="chips" hideLabel={false} label="Lighting" value={f.lit} onChange={(v) => set({ lit: v })} options={[{ value: 'FRONT', label: 'Front-lit' }, { value: 'BACK', label: 'Back-lit' }, { value: 'NON', label: 'Not lit' }]} />}
              <div className="of-row">
                <Field label="Width (ft)">
                  <input inputMode="numeric" value={f.w} onChange={(e) => set({ w: e.target.value.replace(/\D/g, '') })} name="w" autoComplete="off" placeholder="20" />
                </Field>
                <Field label="Height (ft)">
                  <input inputMode="numeric" value={f.h} onChange={(e) => set({ h: e.target.value.replace(/\D/g, '') })} name="h" autoComplete="off" placeholder="10" />
                </Field>
              </div>
              {foot(false, undefined, 'Continue', !f.name.trim() || !(Number(f.w) > 0 && Number(f.h) > 0))}
            </section>
          )}
          {ORDER[at].id === 'place' && (
            <section className="wz-card wz-step" aria-labelledby="wz-t">
              <header>
                <h2 id="wz-t">Where it stands</h2>
              </header>
              {LIVE && OLA_KEY ? (
                <>
                  <PlacePicker
                    value={posOk ? { lat: Number(pos.lat), lng: Number(pos.lng) } : undefined}
                    onPick={(p) => {
                      setPos({ lat: p.lat.toFixed(6), lng: p.lng.toFixed(6) });
                      if (p.locality) set({ locality: p.locality });
                    }}
                  />
                  <Field label="Area" hint="Filled from the pin. Change it if it is not what buyers call the area.">
                    <input value={f.locality} onChange={(e) => set({ locality: e.target.value })} name="locality" autoComplete="off" placeholder="Adyar" />
                  </Field>
                </>
              ) : (
                <div className="of-pick">
                  <span className="of-lab">Area</span>
                  <Select searchable label="Area" icon="pin" value={f.locality || '—'} onChange={(v) => set({ locality: v })} options={[{ value: '—', label: 'Choose an area' }, ...LOCALITIES.map((l) => ({ value: l, label: l }))]} />
                </div>
              )}
              <Segmented variant="chips" hideLabel={false} label="Traffic that sees the face is heading" value={f.facing} onChange={(v) => set({ facing: v })} options={FACING.map((x) => ({ value: x, label: x }))} />
              {LIVE && (
                <details open={!OLA_KEY}>
                  <summary className="t-foot muted">{OLA_KEY ? 'Type the coordinates instead' : 'Coordinates'}</summary>
                  <div className="of-row">
                    <Field label="Latitude">
                      <input inputMode="decimal" value={pos.lat} onChange={(e) => setPos({ ...pos, lat: e.target.value })} onBlur={() => posOk && fillArea(Number(pos.lat), Number(pos.lng))} name="lat" autoComplete="off" />
                    </Field>
                    <Field label="Longitude">
                      <input inputMode="decimal" value={pos.lng} onChange={(e) => setPos({ ...pos, lng: e.target.value })} onBlur={() => posOk && fillArea(Number(pos.lat), Number(pos.lng))} name="lng" autoComplete="off" />
                    </Field>
                  </div>
                  <button type="button" className="btn-ghost btn-sm" onClick={here}>
                    <Icon name="pin" size={16} />
                    Use my location
                  </button>
                </details>
              )}
              {LIVE && error && <Notice tone="error">{error}</Notice>}
              {foot(true, undefined, 'Continue', !f.locality.trim() || (LIVE && !posOk))}
            </section>
          )}
          {ORDER[at].id === 'proof' && (
            <section className="wz-card wz-step" aria-labelledby="wz-t">
              <header>
                <h2 id="wz-t">Photo and licence</h2>
              </header>
              <button type="button" className="lib-drop as-drop" onClick={() => file.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); take(e.dataTransfer.files); }}>
                {f.photo ? <img className="of-photo" src={f.photo} alt="Your board" /> : <><Icon name="image" size={24} strokeWidth={1.4} /><span>Click or drop a photo of the board</span></>}
              </button>
              <input ref={file} className="sr-only" type="file" accept="image/*" name="photo" tabIndex={-1} onChange={(e) => take(e.target.files)} />
              <div className="of-row">
                <Field label="Licence number">
                  <input value={f.licence} onChange={(e) => set({ licence: e.target.value })} name="licence" autoComplete="off" spellCheck={false} placeholder="CHN-OH-1001" />
                </Field>
                <Field label="Valid to">
                  <input type="date" value={f.validTo} onChange={(e) => set({ validTo: e.target.value })} name="validTo" autoComplete="off" />
                </Field>
              </div>
              {foot(true)}
            </section>
          )}
          {ORDER[at].id === 'price' && (
            <section className="wz-card wz-step" aria-labelledby="wz-t">
              <header>
                <h2 id="wz-t">Your price</h2>
              </header>
              <div className="of-row">
                <Field label="Rent for 30 days (₹)">
                  <input inputMode="numeric" value={f.rent30} onChange={(e) => set({ rent30: e.target.value.replace(/\D/g, '') })} name="rent30" autoComplete="off" placeholder="60000" />
                </Field>
                {digital && (
                  <Field label="Rent for 7 days (₹)">
                    <input inputMode="numeric" value={f.rent7} onChange={(e) => set({ rent7: e.target.value.replace(/\D/g, '') })} name="rent7" autoComplete="off" placeholder="18000" />
                  </Field>
                )}
              </div>
              {(() => {
                const a = f.locality ? areaRent(f.locality, BOARDS) : undefined;
                return a ? (
                  <p className="of-calc tabular">
                    {a.n} boards in {f.locality} rent for {formatMoney(a.low)} to {formatMoney(a.high)} for 30 days. The middle is {formatMoney(a.mid)}.
                  </p>
                ) : null;
              })()}
              <p className="of-calc tabular">
                {Number(f.rent30) > 0 ? `You receive ${formatMoney(inr(net))} after the ${OWNER_FEE * 100}% platform fee.` : 'Buyers see this price before they log in.'}
              </p>
              {foot(true, undefined, 'Continue', !(Number(f.rent30) > 0))}
            </section>
          )}
          {ORDER[at].id === 'review' && (
            <section className="wz-card wz-step" aria-labelledby="wz-t">
              <header>
                <h2 id="wz-t">Review and send</h2>
              </header>
              <dl className="wz-rows">
                {([
                  ['Board', `${f.name || '—'} · ${f.w || '?'} × ${f.h || '?'} ft`, 0],
                  ['Type', `${digital ? 'Digital screen' : 'Static board'}${digital ? '' : `, ${f.lit === 'FRONT' ? 'front-lit' : f.lit === 'BACK' ? 'back-lit' : 'not lit'}`}`, 0],
                  ['Where', `${f.locality || '—'}, facing ${f.facing.toLowerCase()}`, 1],
                  ['Licence', f.licence ? `${f.licence}${f.validTo ? `, valid to ${fmtDate(f.validTo)}` : ''}` : '—', 2],
                  ['Rent', f.rent30 ? `${formatMoney(inr(Number(f.rent30)))} for 30 days` : '—', 3],
                ] as [string, string, number][]).map(([k, v, s]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                    <button type="button" className="link" onClick={() => setAt(s)}>Change</button>
                  </div>
                ))}
              </dl>
              {missing.length > 0 && (
                <Notice tone="warning" title="Still missing before you can send this">
                  <ul className="of-gaps">
                    {missing.map((m) => (
                      <li key={m.what}>
                        {m.what}
                        <button type="button" className="link" onClick={() => setAt(ORDER.findIndex((o) => o.id === m.step))}>
                          Add
                        </button>
                      </li>
                    ))}
                  </ul>
                </Notice>
              )}
              {error && <Notice tone="error">{error}</Notice>}
              {foot(true, send, busy ? 'Sending…' : 'Send for review', missing.length > 0 || busy)}
            </section>
          )}
        </Wizard>
      </main>
    </div>
  );
}

export type { IconName };
