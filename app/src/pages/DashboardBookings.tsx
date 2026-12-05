import { Fragment, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { StatusChip } from '../components/Chips';
import { Icon } from '../components/Icon';
import { PLACEMENT_LABEL, placementDates } from '../components/labels';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Notice } from '../components/ui/Notice';
import { Segmented } from '../components/ui/Segmented';
import { BOARD_BY_ID } from '../data/boards';
import { UNACCEPTED } from '../domain/engine';
import { hrefOf, TAB_LABEL, TAB_OF, useBookings, useWithdraw, type Row, type View } from './dashboardData';

type Key = 'board' | 'start';
const TABS: View[] = ['all', 'artwork', 'approval', 'live', 'completed'];
const EMPTY: Record<View, string> = {
  all: 'No bookings yet. Pick a board on the map and it will show up here.',
  artwork: 'Nothing needs artwork. Once an owner accepts a booking, upload your design here.',
  approval: 'Nothing is waiting on an owner. Requests you send show up here until they accept.',
  live: 'Nothing is live. A board appears here from setup until its run is checked.',
  completed: 'No completed bookings yet. Finished and cancelled bookings are kept here.',
};

/** Every booking on one table, by where it stands. Withdraw a request the owner has not accepted from its row. */
export function DashboardBookings() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const { rows, counts } = useBookings();
  const { asking, setAsking, notice, error, withdraw } = useWithdraw();
  const asked = params.get('tab');
  const tab: View = TABS.includes(asked as View) ? (asked as View) : 'all';
  const [q, setQ] = useState('');
  const [key, setKey] = useState<Key>('start');
  const [dir, setDir] = useState<1 | -1>(1);

  const askRow = rows.find((r) => r.p.id === asking);
  const needle = q.trim().toLowerCase();
  const shown = useMemo(() => {
    const list = rows.filter((r) => (tab === 'all' || TAB_OF[r.p.state] === tab) && (!needle || BOARD_BY_ID[r.p.boardId].name.toLowerCase().includes(needle) || BOARD_BY_ID[r.p.boardId].locality.toLowerCase().includes(needle)));
    const v = (r: Row) => (key === 'board' ? BOARD_BY_ID[r.p.boardId].name : r.p.start);
    return list.sort((a, b) => (v(a) < v(b) ? -1 : v(a) > v(b) ? 1 : 0) * dir);
  }, [rows, tab, needle, key, dir]);

  const sort = (k: Key) => {
    if (k === key) setDir((d) => (d === 1 ? -1 : 1));
    else {
      setKey(k);
      setDir(1);
    }
  };
  const th = (k: Key, label: string) => (
    <th scope="col" aria-sort={key === k ? (dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => sort(k)}>
        {label}
        <Icon name="chevron-down" size={14} className={key === k ? (dir === 1 ? 'is-up' : '') : 'is-idle'} />
      </button>
    </th>
  );

  return (
    <>
    <main className="ow-page" id="main">
      <header className="ow-head">
        <div>
          <h1 className="t-large">My bookings</h1>
          <p className="bx-line">{rows.length} boards booked. Open one for its details.</p>
        </div>
      </header>

      <div className="ot-tools">
        <label className="sb-input ot-search">
          <Icon name="search" size={18} />
          <input type="search" name="find" autoComplete="off" spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your bookings…" aria-label="Search your bookings" />
        </label>
        <Segmented
          label="Show bookings that are"
          value={tab}
          onChange={(v) => {
            setAsking(undefined);
            setParams({ tab: v }, { replace: true });
          }}
          options={[
            { value: 'all', label: `All ${rows.length}` },
            { value: 'artwork', label: `${TAB_LABEL.artwork} ${counts.artwork}` },
            { value: 'approval', label: `${TAB_LABEL.approval} ${counts.approval}` },
            { value: 'live', label: `${TAB_LABEL.live} ${counts.live}` },
            { value: 'completed', label: `${TAB_LABEL.completed} ${counts.completed}` },
          ]}
        />
      </div>

      {notice && <Notice tone="success" title="Request withdrawn">{notice}</Notice>}
      {error && (
        <Notice tone="error" title="That did not work">
          {error}
        </Notice>
      )}

      <div className="ot-wrap">
        <table className="ot is-bookings">
          <thead>
            <tr>
              {th('board', 'Board')}
              {th('start', 'Dates')}
              <th scope="col">Status</th>
              <th scope="col" className="ot-go">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const b = BOARD_BY_ID[r.p.boardId];
              const to = hrefOf(r.c, r.p);
              return (
                <Fragment key={r.p.id}>
                  <tr tabIndex={0} onClick={() => nav(to)} onKeyDown={(e) => e.key === 'Enter' && nav(to)}>
                    <th scope="row">
                      <Link to={to} onClick={(e) => e.stopPropagation()}>
                        {b.name}
                      </Link>
                    </th>
                    <td className="tabular">{placementDates(r.p)}</td>
                    <td>
                      <StatusChip {...PLACEMENT_LABEL[r.p.state]} />
                    </td>
                    <td className="ot-go">
                      {UNACCEPTED.includes(r.p.state) ? (
                        <button
                          type="button"
                          className="btn-ghost btn-sm is-danger"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAsking(r.p.id);
                          }}
                        >
                          Cancel request
                        </button>
                      ) : (
                        <Link className="ot-edit" to={to} onClick={(e) => e.stopPropagation()}>
                          Open
                        </Link>
                      )}
                    </td>
                  </tr>
                </Fragment>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={4} className="ot-none">
                  {needle ? 'No bookings match. Clear the search.' : EMPTY[tab]}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="ws-note">Open a booking for its dates, artwork, proof and payments. A request can be cancelled for free until the owner accepts it.</p>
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
