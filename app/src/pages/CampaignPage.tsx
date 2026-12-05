import { LIVE, PAYMENTS } from '../api/config';
import { Notice } from '../components/ui/Notice';
import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArtworkUpload } from '../components/campaign/ArtworkUpload';
import { CampaignName } from '../components/campaign/CampaignName';
import { Ladder } from '../components/campaign/Ladder';
import { PlacementSummary } from '../components/campaign/PlacementSummary';
import { StatusChip } from '../components/Chips';
import { Icon } from '../components/Icon';
import { ENQUIRY_REPLY_HOURS } from '../config/product';
import { BOARD_BY_ID } from '../data/boards';
import { fmtDate, fmtDateDow, fmtDateTime, isoOf } from '../domain/dates';
import { useActions } from '../api/actions';
import { campaignPrice, campaignStatus } from '../domain/engine';
import { formatMoney } from '../domain/money';
import { withSingleFee } from '../domain/pricing';
import { artworkDue } from '../domain/timeline';
import type { CampaignStatus, PaymentState, Placement } from '../domain/types';
import { campaignLabel, nextAction, PLACEMENT_LABEL } from '../components/labels';
import { useProofs } from '../sim/ownerProofs';
import { useStoreState } from '../sim/store';

const STAGES = ['Confirm', 'Artwork', 'Live', 'Review', 'Settled'] as const;
const STAGE_OF: Record<CampaignStatus, number> = { DRAFT: 0, ENQUIRY: 0, AWAITING_OWNER: 0, NEEDS_ATTENTION: 0, CONFIRMED: 1, LIVE: 2, IN_REVIEW: 3, DISPUTED: 3, COMPLETED: 4, CANCELLED: -1 };
const PAYMENT_TEXT: Record<PaymentState, string> = {
  NONE: 'No hold yet',
  AUTHORISED: 'Held, not charged',
  CAPTURED_HELD: 'Captured and held',
  SETTLED: 'Settled',
  AUTH_RELEASED: 'Hold released',
  REFUND_PENDING: 'Refund pending',
  REFUNDED: 'Refunded',
};

/** With the API on and payments off, nothing was held or charged, so no line may say it was. */
const payText = (s: PaymentState): string => (LIVE && !PAYMENTS && (s === 'AUTHORISED' || s === 'CAPTURED_HELD' || s === 'SETTLED') ? 'No payment taken yet' : PAYMENT_TEXT[s]);

/** W-06: where a campaign stands, what is waiting on whom, and what you can do about it. */
export function CampaignPage() {
  const { cid } = useParams();
  const actions = useActions();
  const { world } = useStoreState();
  const [confirming, setConfirming] = useState(false);
  const ownerPhotos = Object.values(useProofs());
  const [error, setError] = useState<string>();
  const c = cid ? world.campaigns[cid] : undefined;

  if (!c) {
    return (
      <div className="bp">
        <main className="bp-in empty" id="main">
          <Icon name="clock" size={28} strokeWidth={1.4} />
          <h1 className="t-title2">That campaign is not here.</h1>
          <p className="muted">It may have been removed. Your campaigns are listed together.</p>
          <Link className="btn-primary" to="/dashboard/campaigns">
            See my campaigns
          </Link>
        </main>
      </div>
    );
  }
  if (c.placements.length > 0 && c.placements.every((p) => p.state === 'DRAFT' || p.state === 'RESERVED') && c.payment.state === 'NONE') return <Navigate to={`/checkout/${c.id}`} replace />;

  const photos = ownerPhotos.filter((p) => c.placements.some((x) => x.boardId === p.boardId));
  const status = campaignStatus(c);
  const label = campaignLabel(c);
  const price = campaignPrice(c);
  const stage = STAGE_OF[status];
  const canCancel = !['LIVE', 'IN_REVIEW', 'DISPUTED', 'COMPLETED', 'CANCELLED'].includes(status) && !c.placements.some((p) => ['LIVE', 'AWAITING_END_PROOF', 'IN_REVIEW', 'DISPUTED'].includes(p.state));
  const act = async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    const r = await fn();
    setError(r.ok ? undefined : r.error);
  };

  const detail = (p: Placement) => {
    const b = BOARD_BY_ID[p.boardId];
    switch (p.state) {
      case 'AWAITING_OWNER':
        return p.ladder ? (
          <div className="pl-detail">
            <p className="t-callout">
              Owner confirms by <strong>{fmtDateTime(p.ladder.deadlineAt)}</strong>.
            </p>
            <Ladder run={p.ladder} now={world.now} />
          </div>
        ) : null;
      case 'DECLINED':
        return (
          <div className="pl-detail">
            <p className="t-callout">The owner can’t do these dates. Nothing has been charged.</p>
            <div className="pl-actions">
              <button className="btn-ghost btn-sm" onClick={() => act(() => actions.drop(c.id, p.id))}>
                Drop this board
              </button>
              <Link className="btn-primary btn-sm" to={`/find?start=${p.start}`}>
                Find another board
              </Link>
            </div>
          </div>
        );
      case 'CHANGE_PROPOSED':
        return (
          <div className="pl-detail">
            <p className="t-callout">
              The owner can start on <strong>{p.decline?.alternateDates ? fmtDateDow(p.decline.alternateDates) : 'another date'}</strong> instead.
            </p>
            <div className="pl-actions">
              <button className="btn-primary btn-sm" onClick={() => act(() => actions.acceptDates(c.id, p.id))}>
                Accept new dates
              </button>
              <button className="btn-ghost btn-sm" onClick={() => act(() => actions.drop(c.id, p.id))}>
                Drop this board
              </button>
            </div>
          </div>
        );
      case 'EXPIRED':
        return (
          <div className="pl-detail">
            <p className="t-callout">The owner did not reply in time, so your hold was released. You have not been charged.</p>
            {p.offeredAgain && <p className="note-box plain">The owner has since said they can still do it. Nothing is booked until you choose to go ahead.</p>}
            <div className="pl-actions">
              <Link className="btn-primary btn-sm" to={`/find?start=${p.start}`}>
                Find another board
              </Link>
              <button className="btn-ghost btn-sm" onClick={() => act(() => actions.drop(c.id, p.id))}>
                Drop this board
              </button>
            </div>
          </div>
        );
      case 'ENQUIRY_SENT':
        return (
          <div className="pl-detail">
            <p className="t-callout">
              Enquiry sent to the owner. A quote usually arrives within about {ENQUIRY_REPLY_HOURS} hours{p.quoteAt ? `, by ${fmtDateTime(p.quoteAt)}` : ''}. Nothing is held.
            </p>
          </div>
        );
      case 'QUOTE_RECEIVED':
        return (
          <div className="pl-detail">
            <p className="t-callout">The owner’s quote is in. Review it, then hold the booking.</p>
            <div className="pl-actions">
              <Link className="btn-primary btn-sm" to={`/checkout/${c.id}`}>
                Review and hold
              </Link>
            </div>
          </div>
        );
      case 'CREATIVE_PENDING':
        return (
          <div className="pl-detail">
            <p className="t-callout">
              {p.artwork?.submittedAt ? 'Your artwork is in review. A decision comes within 2 days; approved, or changes needed.' : `Send your artwork by ${fmtDate(artworkDue(p.start, b.format))}.`}
            </p>
            {p.artwork?.changes && (
              <Notice tone="warning" title="The owner asked for changes">
                {p.artwork.changes}. Send the new file below.
              </Notice>
            )}
            {!p.artwork?.submittedAt && (
              <ArtworkUpload board={b} placementId={p.id} onSend={(file) => act(() => actions.artwork(c.id, p.id, file))} />
            )}
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="bp">
      <main className="bp-in" id="main">
        <nav className="bp-nav" aria-label="Breadcrumb">
          <Link className="back" to="/dashboard/campaigns">
            <Icon name="chevron-left" size={18} />
            My campaigns
          </Link>
        </nav>

        <div className="cp-name">
          <CampaignName id={c.id} name={c.name} />
        </div>

        <section className="cp-hero" aria-labelledby="cp-title">
          <span className="cp-ico">
            <Icon name={label.icon} size={28} strokeWidth={1.6} />
          </span>
          <div className="cp-copy">
            <h1 id="cp-title">{label.label}</h1>
            <p>{nextAction(c, world.now)}</p>
            <div className="chips">
              <span className="chip">
                <Icon name="lock" size={14} />
                {payText(c.payment.state)}
              </span>
            </div>
          </div>
          <p className="cp-total tabular">
            {formatMoney(price.total)}
            <small>{c.name}</small>
          </p>
          {stage >= 0 && (
            <ol className="cp-stages" aria-label="Campaign stages">
              {STAGES.map((s, i) => (
                <li key={s} className={i < stage ? "is-done" : i === stage ? "is-now" : ""} aria-current={i === stage ? "step" : undefined}>
                  <span className="cp-dot" aria-hidden="true">
                    {i + 1}
                  </span>
                  {s}
                </li>
              ))}
            </ol>
          )}
        </section>

        <div className="bp-cols">
          <div className="bp-main">
            <section className="wz-card wz-step" aria-labelledby="cp-boards">
              <h2 id="cp-boards" className="t-title2">
                {c.placements.length > 1 ? 'Boards in this campaign' : 'Board'}
              </h2>
              {error && (
                <Notice tone="error" title="That did not work">{error}</Notice>
              )}
              {c.placements.map((p) => {
                const pl = PLACEMENT_LABEL[p.state];
                return (
                  <PlacementSummary key={p.id} p={p}>
                    <div className="chips">
                      <StatusChip {...pl} />
                    </div>
                    {detail(p)}
                  </PlacementSummary>
                );
              })}
              {c.placements.length === 0 && <p className="empty-note">No boards are left in this campaign.</p>}
            </section>

            {photos.length > 0 && (
              <section className="wz-card wz-step" aria-labelledby="cp-photo">
                <header>
                  <h2 id="cp-photo">Photo from the owner</h2>
                  <p>The owner sent this when the board was set up. Check the banner is the right one.</p>
                </header>
                <ul className="pf-grid">
                  {photos.map((p) => (
                    <li key={p.id} className="pf-item">
                      <img src={p.image} alt={`Photo of ${BOARD_BY_ID[p.boardId].name} from the owner`} />
                      <div>
                        <b>{BOARD_BY_ID[p.boardId].name}</b>
                        <small className="tabular">Sent {fmtDate(isoOf(p.sentAt))}</small>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <div className="bp-side">
            <aside className="wz-card" aria-label="Campaign summary">
              <div className="book-head">
                <p className="t-foot muted">Total</p>
                <p className="t-title1 strong tabular">{formatMoney(price.total)}</p>
                <p className="t-cap muted">{payText(c.payment.state)}</p>
              </div>
              <dl className="price-lines">
                {withSingleFee(price.lines).map((l) => (
                  <div key={l.id}>
                    <dt>
                      {l.label}
                      {c.placements.length > 1 && l.boardName && <span className="t-cap muted block">{l.boardName}</span>}
                    </dt>
                    <dd className="tabular">{formatMoney(l.amount)}</dd>
                  </div>
                ))}
                <div className="total">
                  <dt>Total</dt>
                  <dd className="tabular">{formatMoney(price.total)}</dd>
                </div>
              </dl>
              {canCancel &&
                (confirming ? (
                  <Notice
                    tone="warning"
                    label="Confirm cancellation"
                    title="Cancel this campaign?"
                    actions={
                      <div className="pl-actions">
                        <button
                          className="btn-primary btn-sm"
                          onClick={() => {
                            act(() => actions.cancelCampaign(c.id));
                            setConfirming(false);
                          }}
                        >
                          Yes, cancel
                        </button>
                        <button className="btn-ghost btn-sm" onClick={() => setConfirming(false)}>
                          Keep it
                        </button>
                      </div>
                    }
                  >
                    {c.payment.state === 'AUTHORISED' ? 'Your hold is released in full.' : 'Nothing has been charged.'}
                  </Notice>
                ) : (
                  <button className="btn-ghost" onClick={() => setConfirming(true)}>
                    Cancel campaign
                  </button>
                ))}
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}
