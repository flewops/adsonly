import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BoardPhoto } from '../components/BoardPhoto';
import { CampaignName } from '../components/campaign/CampaignName';
import { StatusChip } from '../components/Chips';
import { Icon } from '../components/Icon';
import { campaignLabel } from '../components/labels';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Notice } from '../components/ui/Notice';
import { BOARD_BY_ID } from '../data/boards';
import { addDays, fmtDate } from '../domain/dates';
import { useActions } from '../api/actions';
import { campaignPrice, campaignStatus, endDate } from '../domain/engine';
import { formatMoney } from '../domain/money';
import type { Campaign } from '../domain/types';
import { useStoreState } from '../sim/store';
import { hrefOf } from './dashboardData';

const NOT_YET = ['DRAFT', 'RESERVED', 'ENQUIRY_SENT', 'QUOTE_RECEIVED', 'AWAITING_OWNER', 'DECLINED', 'CHANGE_PROPOSED', 'EXPIRED'];
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Campaigns planned across several boards: each keeps its own name, dates, boards and progress, apart from single bookings. */
export function DashboardCampaigns() {
  const { world } = useStoreState();
  const actions = useActions();
  const [params, setParams] = useSearchParams();
  const [asking, setAsking] = useState<string>();
  const [error, setError] = useState<string>();
  const camps = world.order.map((id) => world.campaigns[id]).filter((c): c is Campaign => !!c && !!c.multi);
  const savedId = params.get('saved');
  const saved = savedId ? world.campaigns[savedId] : undefined;
  const asked = asking ? world.campaigns[asking] : undefined;

  const discard = async () => {
    if (!asking) return;
    const r = await actions.cancelCampaign(asking);
    if (!r.ok) setError(r.error);
    setAsking(undefined);
  };

  return (
    <>
      <main className="ow-page" id="main">
        <header className="ow-head ow-row">
          <div>
            <h1 className="t-large">Campaigns</h1>
            <p className="bx-line">Boards you planned and book together. Single bookings are under My bookings.</p>
          </div>
          <Link className="btn-primary" to="/campaigns/new">
            <Icon name="plus" size={18} />
            New campaign
          </Link>
        </header>

        {saved && (
          <Notice
            tone="success"
            title="Saved as a draft"
            actions={
              <button type="button" className="btn-ghost btn-sm" onClick={() => setParams({}, { replace: true })}>
                Dismiss
              </button>
            }
          >
            {saved.name} is kept here. Open it when you are ready to hold the boards.
          </Notice>
        )}
        {error && (
          <Notice tone="error" title="That did not work">
            {error}
          </Notice>
        )}

        {camps.length === 0 ? (
          <div className="empty is-mid">
            <Icon name="layers" size={28} strokeWidth={1.4} />
            <h2 className="t-title3">No campaigns yet.</h2>
            <p className="muted">Say what you need, pick from the boards that fit, and book them all at once.</p>
            <Link className="btn-primary" to="/campaigns/new">
              Run a campaign
            </Link>
          </div>
        ) : (
          <ul className="cl-list" aria-label="Your campaigns">
            {camps.map((c) => (
              <CampaignCard key={c.id} c={c} fresh={c.id === savedId} onDiscard={() => setAsking(c.id)} />
            ))}
          </ul>
        )}
      </main>
      <ConfirmDialog open={!!asked} title="Discard this draft?" confirmLabel="Yes, discard it" cancelLabel="Keep it" onConfirm={discard} onCancel={() => setAsking(undefined)}>
        {asked && <p>{asked.name} has not been held, so nothing has been charged. It will be marked as cancelled.</p>}
      </ConfirmDialog>
    </>
  );
}

function CampaignCard({ c, fresh, onDiscard }: { c: Campaign; fresh: boolean; onDiscard: () => void }) {
  const status = campaignStatus(c);
  const live = c.placements.filter((p) => p.state !== 'CANCELLED');
  const confirmed = live.filter((p) => !NOT_YET.includes(p.state)).length;
  const artwork = live.filter((p) => p.artwork?.submittedAt).length;
  const boards = live.map((p) => BOARD_BY_ID[p.boardId]);
  const first = live[0];
  const start = live.reduce((m, p) => (m && m < p.start ? m : p.start), '');
  const end = live.reduce((m, p) => (m > endDate(p) ? m : endDate(p)), '');
  const href = first ? hrefOf(c, first) : `/campaigns/${c.id}`;
  const draft = status === 'DRAFT' && c.payment.state === 'NONE';
  return (
    <li className={`cl-card wz-card ${fresh ? 'is-fresh' : ''}`}>
      <div className="cl-top">
        <CampaignName id={c.id} name={c.name} as="h2" />
        <StatusChip {...campaignLabel(c)} />
      </div>
      <p className="cl-meta tabular">
        {plural(live.length, 'board')}
        {start && ` · ${fmtDate(start)} to ${fmtDate(addDays(end, -1))}`}
        {live.length > 0 && ` · ${formatMoney(campaignPrice(c).total)}`}
      </p>
      <div className="cl-photos" aria-hidden="true">
        {boards.slice(0, 6).map((b) => (
          <span key={b.id}>
            <BoardPhoto board={b} caption={false} />
          </span>
        ))}
        {boards.length > 6 && <em className="tabular">+{boards.length - 6}</em>}
      </div>
      <dl className="cl-prog">
        <div>
          <dt>Owners confirmed</dt>
          <dd className="tabular">
            {confirmed} of {live.length}
          </dd>
        </div>
        <div>
          <dt>Artwork sent</dt>
          <dd className="tabular">{confirmed === 0 ? 'After owners confirm' : `${artwork} of ${live.length}`}</dd>
        </div>
      </dl>
      <div className="cl-act">
        {draft && (
          <button type="button" className="btn-ghost btn-sm is-danger" onClick={onDiscard}>
            Discard draft
          </button>
        )}
        <Link className="btn-primary btn-sm" to={href}>
          {draft ? 'Continue' : 'Open'}
        </Link>
      </div>
    </li>
  );
}
