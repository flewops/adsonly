import { useState } from 'react';
import { BOARD_BY_ID } from '../../data/boards';
import { useBoardImages } from '../../data/imageLibrary';
import { fmtDate } from '../../domain/dates';
import { ownerReply, reviewArtwork } from '../../domain/engine';
import { formatMoney } from '../../domain/money';
import type { Campaign, Placement } from '../../domain/types';
import { useStore } from '../../sim/store';
import { Icon } from '../Icon';
import { sizeText } from '../labels';
import { Notice } from '../ui/Notice';

export interface CampaignWork {
  c: Campaign;
  p: Placement;
}

/** What the owner is paid for the run: both halves of the rent, after the platform fee. */
const toOwner = (p: Placement) => p.payouts.first.amount + p.payouts.final.amount;
export const HOUR_MS = 3_600_000;

/** One board's request from an advertiser's campaign. The owner sees their own board only, and the name the advertiser gave the campaign. */
export function CampaignAskRow({ w, now }: { w: CampaignWork; now: number }) {
  const store = useStore();
  const [error, setError] = useState<string>();
  const { c, p } = w;
  const b = BOARD_BY_ID[p.boardId];
  const left = p.ladder ? Math.max(0, Math.ceil((p.ladder.deadlineAt - now) / HOUR_MS)) : 0;
  const answer = (reply: 'CONFIRM' | 'CANT_DO') => {
    const r = store.act((world) => ownerReply(world, p.id, reply));
    setError(r.ok ? undefined : r.error);
  };
  return (
    <li>
      <div>
        <b>{b.name}</b>
        <small className="tabular">
          From {fmtDate(p.start)} · {p.periodDays * p.periods} days · {formatMoney(toOwner(p))} to you
        </small>
        <small>Part of the campaign “{c.name}”</small>
        <small className="ow-left">{left} hours left</small>
        {error && <small className="ow-left">{error}</small>}
      </div>
      <span className="ow-act">
        <button type="button" className="btn-ghost btn-sm" onClick={() => answer('CANT_DO')}>
          Decline
        </button>
        <button type="button" className="btn-primary btn-sm" onClick={() => answer('CONFIRM')}>
          Confirm
        </button>
      </span>
    </li>
  );
}

/** Artwork the advertiser sent for the owner's board: look at it on its own, then approve it or say what to change. */
export function ArtworkReview({ items }: { items: CampaignWork[] }) {
  if (items.length === 0) return null;
  return (
    <section className="wz-card" aria-labelledby="ow-art">
      <header>
        <h2 id="ow-art" className="ow-h">
          Artwork to review
        </h2>
        <p className="ow-sub">Each board has its own file. Approve it, or say what to change and the advertiser sends it again.</p>
      </header>
      <ul className="ow-reqs ow-art">
        {items.map((w) => (
          <ArtworkRow key={w.p.id} w={w} />
        ))}
      </ul>
    </section>
  );
}

function ArtworkRow({ w }: { w: CampaignWork }) {
  const store = useStore();
  const { c, p } = w;
  const b = BOARD_BY_ID[p.boardId];
  const image = useBoardImages(`cart:${p.id}`)[0];
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const review = (decision: 'APPROVE' | 'CHANGES') => {
    const r = store.act((world) => reviewArtwork(world, p.id, decision, note));
    if (r.ok) {
      setError(undefined);
      setAsking(false);
    } else setError(r.error);
  };
  return (
    <li className="ow-artrow">
      <span className="ow-artimg">
        {image ? <img src={image.url} alt={`Artwork for ${b.name}`} /> : <Icon name="image" size={24} strokeWidth={1.4} />}
      </span>
      <div>
        <b>{b.name}</b>
        <small className="tabular">
          {sizeText(b)} · {b.format === 'DIGITAL' ? 'Digital' : 'Static'} · from {fmtDate(p.start)}
        </small>
        <small>
          “{c.name}” · {p.artwork?.fileName ?? 'File sent'}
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
            <button type="button" className="btn-primary btn-sm" onClick={() => review('CHANGES')}>
              Send
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setAsking(true)}>
              Ask for changes
            </button>
            <button type="button" className="btn-primary btn-sm" onClick={() => review('APPROVE')}>
              Approve
            </button>
          </>
        )}
      </span>
    </li>
  );
}
