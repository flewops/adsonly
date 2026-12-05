import { PAYMENTS } from '../api/config';
import { Notice } from '../components/ui/Notice';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Covers } from '../components/board/Covers';
import { PlacementSummary } from '../components/campaign/PlacementSummary';
import { Icon } from '../components/Icon';
import { Wizard, type WizardStep } from '../components/ui/Wizard';
import { SLOT_RESERVATION_MINUTES } from '../config/product';
import { BOARD_BY_ID } from '../data/boards';
import { useBoardImages } from '../data/imageLibrary';
import { artKey } from '../components/board/ArtworkStep';
import { addDays, fmtDate, fmtDateTime } from '../domain/dates';
import { useActions } from '../api/actions';
import { campaignPrice } from '../domain/engine';
import { formatMoney } from '../domain/money';
import { withSingleFee } from '../domain/pricing';
import { useStore, useStoreState } from '../sim/store';
import { haptic, useIsMobile } from '../mobile/useMobile';

/** Step 3 of the booking wizard: the last look at one itemised total, then the hold. */
export function CheckoutPage() {
  const { cid } = useParams();
  const store = useStore();
  const actions = useActions();
  const { world } = useStoreState();
  const navigate = useNavigate();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const phone = useIsMobile();
  const c = cid ? world.campaigns[cid] : undefined;
  const images = useBoardImages(artKey(c?.placements[0]?.boardId ?? ''));

  if (!c) {
    return (
      <div className="bp">
        <main className="bp-in empty" id="main">
          <Icon name="clock" size={28} strokeWidth={1.4} />
          <h1 className="t-title2">This booking is no longer here.</h1>
          <p className="muted">It may have been cancelled. Your search is waiting where you left it.</p>
          <Link className="btn-primary" to="/find">
            Back to the map
          </Link>
        </main>
      </div>
    );
  }
  if (c.payment.state !== 'NONE') return <Navigate to={`/campaigns/${c.id}`} replace />;

  const price = campaignPrice(c);
  const first = c.placements[0];
  const board = BOARD_BY_ID[first.boardId];
  const single = c.placements.length === 1;
  const needsReserve = c.placements.filter((p) => BOARD_BY_ID[p.boardId].certainty === 'BOOKABLE_NOW' && p.state === 'DRAFT');
  const reserved = c.placements.filter((p) => p.state === 'RESERVED');
  const query = `start=${first.start}${first.periodDays * first.periods !== 30 ? `&days=${first.periodDays * first.periods}` : ''}${first.services.design ? `&design=${first.services.design}` : ''}${first.services.printing ? '&print=1' : ''}${first.services.mounting ? '&mount=1' : ''}${first.services.removal ? '&remove=1' : ''}`;
  const editDates = `/boards/${first.boardId}/book?${query}`;
  const editExtras = `${editDates}&step=extras`;
  const last = addDays(first.start, first.periodDays * first.periods - 1);
  const extras = [first.services.printing && 'Printing', first.services.mounting && 'Installation', first.services.removal && 'Removal', first.services.design && 'Design'].filter(Boolean) as string[];

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    const fail = store.getSnapshot().failNextAuth;
    if (fail) store.setFailNextAuth(false);
    const r = await actions.authorise(c.id, { fail });
    setBusy(false);
    if (!r.ok) setError(r.error);
    else navigate(`/campaigns/${c.id}`);
  };
  const reserveAgain = async () => {
    for (const p of needsReserve) {
      const r = await actions.reserve(c.id, p.id);
      if (!r.ok) setError(r.error);
    }
  };
  const cancel = async () => {
    for (const p of [...c.placements]) await actions.removeDraft(c.id, p.id);
    navigate(`/boards/${first.boardId}`);
  };

  const steps: WizardStep[] = [
    { id: 'dates', title: 'Dates', note: `${fmtDate(first.start)} to ${fmtDate(last)}`, to: editDates, state: 'done' },
    { id: 'artwork', title: 'Your artwork', note: first.services.printing ? (images.length ? 'We print it. Design added' : 'We print it. Design to come') : images.length ? 'Added' : 'Own banner', to: `${editDates}&step=artwork`, state: 'done' },
    { id: 'extras', title: 'Installation', note: first.services.mounting || first.services.removal ? 'Installed for you' : 'You install it', to: editExtras, state: 'done' },
    { id: 'review', title: 'Review and hold', state: 'now' },
  ];

  return (
    <div className="bp">
      <main className="bp-in wz" id="main">
        <nav className="bp-nav" aria-label="Breadcrumb">
          <Link className="back" to={editExtras}>
            <Icon name="chevron-left" size={18} />
            Back
          </Link>
        </nav>
        <header className="wz-head">
          <h1 className="t-large">Review and hold</h1>
        </header>

        <Wizard
          steps={steps}
          aside={
            <div className="wz-card">
              <div className="book-head">
                <p className="t-foot muted">Total to hold</p>
                <p className="t-title1 strong tabular">{formatMoney(price.total)}</p>
              </div>
              <dl className="price-lines">
                {withSingleFee(price.lines).map((l) => (
                  <div key={l.id}>
                    <dt>
                      {l.label}
                      {!single && l.boardName && <span className="t-cap muted block">{l.boardName}</span>}
                    </dt>
                    <dd className="tabular">{formatMoney(l.amount)}</dd>
                  </div>
                ))}
                <div className="total">
                  <dt>Total</dt>
                  <dd className="tabular">{formatMoney(price.total)}</dd>
                </div>
              </dl>

              {needsReserve.length > 0 ? (
                <Notice
                  tone="warning"
                  title={`Your ${SLOT_RESERVATION_MINUTES}-minute reservation ended`}
                  actions={
                    <button type="button" className="btn-ghost btn-sm" onClick={reserveAgain}>
                      Reserve again
                    </button>
                  }
                >
                  Reserve the slot again to continue.
                </Notice>
              ) : (
                reserved.length > 0 && (
                  <p className="hold t-foot">
                    <Icon name="clock" size={14} />
                    Your slot is reserved until {fmtDateTime(Math.min(...reserved.map((p) => p.reservedUntil ?? Infinity)))}.
                  </p>
                )
              )}
              {error && (
                <Notice tone="error" title="That did not go through">
                  {error}
                </Notice>
              )}
              <button type="button" className="btn-primary book-cta" onClick={submit} disabled={busy || needsReserve.length > 0}>
                {busy ? (PAYMENTS ? 'Holding…' : 'Sending…') : error ? 'Try again' : PAYMENTS ? `Hold ${formatMoney(price.total)}` : 'Request booking'}
              </button>
              <p className="t-cap muted">{PAYMENTS ? 'Payment is not live yet. Holding here records your approval in the app; no money moves.' : 'No payment is taken at this stage. Your request goes to the owner, and money is not involved until payments open.'}</p>
              <button type="button" className="link" onClick={cancel}>
                Cancel and release the slot
              </button>
            </div>
          }
        >
          <section className="wz-card wz-step" aria-labelledby="ck-board">
            <header>
              <h2 id="ck-board">{single ? 'Your booking' : 'Your boards'}</h2>
            </header>
            {c.placements.map((p) => (
              <PlacementSummary key={p.id} p={p} />
            ))}
            {single && (
              <dl className="wz-rows">
                <div>
                  <dt>Dates</dt>
                  <dd>
                    {fmtDate(first.start)} to {fmtDate(last)}
                  </dd>
                  <dd>
                    <Link to={editDates}>Change</Link>
                  </dd>
                </div>
                <div>
                  <dt>Extras</dt>
                  <dd>{extras.length ? extras.join(', ') : 'None'}</dd>
                  <dd>
                    <Link to={editExtras}>Change</Link>
                  </dd>
                </div>
              </dl>
            )}
          </section>

          {single && (
            <section className="wz-card wz-step" aria-labelledby="ck-covers">
              <header>
                <h2 id="ck-covers">Who covers what</h2>
              </header>
              <Covers b={board} services={first.services} />
            </section>
          )}

        </Wizard>
      </main>
      {phone && (
        <div className="m-dock" role="region" aria-label="Hold this booking">
          <p className="tabular">
            <small>{error ? 'That did not go through' : 'Total to hold'}</small>
            <b>{formatMoney(price.total)}</b>
          </p>
          <button type="button" className="btn-primary" onClick={() => { haptic(10); submit(); }} disabled={busy || needsReserve.length > 0}>
            {busy ? 'Holding…' : error ? 'Try again' : 'Hold'}
          </button>
        </div>
      )}
    </div>
  );
}
