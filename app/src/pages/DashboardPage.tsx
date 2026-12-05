import { Link } from 'react-router-dom';
import { StatusChip } from '../components/Chips';
import { Icon, type IconName } from '../components/Icon';
import { PLACEMENT_LABEL, placementDates } from '../components/labels';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Notice } from '../components/ui/Notice';
import { BOARD_BY_ID } from '../data/boards';
import { UNACCEPTED } from '../domain/engine';
import { hrefOf, needsYou, nextLine, useBookings, useWithdraw, waitingOnOwner, type Row } from './dashboardData';

/** The overview: three numbers, what needs you, and what is waiting on an owner (with a way to withdraw it). The full list is on My bookings. */
export function DashboardPage() {
  const { world, rows, counts } = useBookings();
  const { asking, setAsking, notice, error, withdraw } = useWithdraw();
  const askRow = rows.find((r) => r.p.id === asking);
  const todo = rows.filter(needsYou);
  const waiting = rows.filter(waitingOnOwner);

  const kpis: { icon: IconName; label: string; value: number; to: string }[] = [
    { icon: 'image', label: 'Needs artwork', value: counts.artwork, to: '/dashboard/bookings?tab=artwork' },
    { icon: 'clock', label: 'Awaiting approval', value: counts.approval, to: '/dashboard/bookings?tab=approval' },
    { icon: 'eye', label: 'Live', value: counts.live, to: '/dashboard/bookings?tab=live' },
  ];

  const line = (r: Row) => {
    const b = BOARD_BY_ID[r.p.boardId];
    return (
      <li key={r.p.id} className="db-li">
        <div>
          <b>{b.name}</b>
          <small className="tabular">
            {b.locality} · {placementDates(r.p)}
          </small>
          <small className={needsYou(r) ? 'ow-why' : undefined}>{nextLine(r.c, r.p, world.now)}</small>
        </div>
        <span className="ow-act">
          <StatusChip {...PLACEMENT_LABEL[r.p.state]} />
          {UNACCEPTED.includes(r.p.state) && (
            <button type="button" className="btn-ghost btn-sm is-danger" onClick={() => setAsking(r.p.id)}>
              Cancel request
            </button>
          )}
          <Link className="btn-ghost btn-sm" to={hrefOf(r.c, r.p)}>
            Open
          </Link>
        </span>
      </li>
    );
  };

  return (
    <>
    <main className="ow-page" id="main">
      <header className="ow-head">
        <div>
          <h1 className="t-large">Overview</h1>
          <p className="bx-line">Here is where your bookings stand.</p>
        </div>
      </header>

      <ul className="dm-size ow-kpis is-three" aria-label="Your bookings">
        {kpis.map((k) => (
          <li key={k.label}>
            <Link to={k.to} className="ow-kpi">
              <Icon name={k.icon} size={20} />
              <b className="tabular">{k.value}</b>
              <span>{k.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      {notice && (
        <Notice tone="success" title="Request withdrawn">
          {notice}
        </Notice>
      )}
      {error && (
        <Notice tone="error" title="That did not work">
          {error}
        </Notice>
      )}

      <section className="wz-card" aria-labelledby="db-todo">
        <header>
          <h2 id="db-todo" className="ow-h">
            Needs you
          </h2>
          <p className="ow-sub">Things that are waiting on you before a board can go live or be paid.</p>
        </header>
        {todo.length === 0 ? <p className="cv-none">Nothing is waiting on you.</p> : <ul className="ow-reqs">{todo.map(line)}</ul>}
      </section>

      <section className="wz-card" aria-labelledby="db-wait">
        <header>
          <h2 id="db-wait" className="ow-h">
            Waiting for owners
          </h2>
          <p className="ow-sub">Owners have not accepted these yet. You can withdraw any of them at no cost.</p>
        </header>
        {waiting.length === 0 ? <p className="cv-none">Every request has an answer.</p> : <ul className="ow-reqs">{waiting.map(line)}</ul>}
      </section>

      <p className="ws-note">
        <Link className="link" to="/dashboard/bookings">
          See all {rows.length} bookings
        </Link>
      </p>
    </main>
    <ConfirmDialog
      open={!!askRow}
      title="Cancel this request?"
      confirmLabel="Yes, cancel it"
      cancelLabel="Keep it"
      onConfirm={() => askRow && withdraw(askRow)}
      onCancel={() => setAsking(undefined)}
    >
      {askRow && (
        <p>
          {BOARD_BY_ID[askRow.p.boardId].name}: the owner has not accepted it yet. {askRow.c.payment.state === 'NONE' ? 'Nothing has been charged.' : 'Your hold on it is released.'}
        </p>
      )}
    </ConfirmDialog>
    </>
  );
}
