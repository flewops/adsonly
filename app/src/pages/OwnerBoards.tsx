import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Segmented } from '../components/ui/Segmented';
import { StatusChip } from '../components/Chips';
import { Icon } from '../components/Icon';
import { daysUntil } from '../domain/owner';
import { formatMoney } from '../domain/money';
import { earned, freeFrom, occupancy, potential, priceVsArea, stateOf, vacantNext30, type BoardState } from '../domain/owner';
import { monthlyRent } from '../data/boards';
import { useSubmitted } from '../sim/ownerListings';
import { useOwner } from './ownerData';

type Key = 'board' | 'occ' | 'free' | 'earned' | 'rent';

/**
 * Every board on one table. Each column answers a question an owner acts on (see docs/OWNER_STATS.md): is it rented, will it
 * be, is the money keeping up, is the price right, are the papers in order. Click a heading to sort.
 */
export function OwnerBoards() {
  const nav = useNavigate();
  const submitted = useSubmitted();
  const { boards, all, today, month } = useOwner();
  const [key, setKey] = useState<Key>('earned');
  const [dir, setDir] = useState<1 | -1>(-1);

  const rows = useMemo(
    () =>
      boards.map((b) => ({
        b,
        st: stateOf(b, today),
        occ: Math.round(occupancy(b, month) * 100),
        free: vacantNext30(b, today),
        from: freeFrom(b, today),
        made: earned(b, month),
        could: potential(b, month),
        pv: priceVsArea(b, all),
        lic: b.licence.validTo ? daysUntil(b.licence.validTo, today) : undefined,
        photo: daysUntil(today, b.photos[0].takenOn),
      })),
    [boards, all, today, month],
  );
  const [filter, setFilter] = useState<'ALL' | BoardState | 'REVIEW'>('ALL');
  const [q, setQ] = useState('');
  const count = (f: BoardState) => rows.filter((r) => r.st.state === f).length;
  const needle = q.trim().toLowerCase();
  const match = (name: string) => !needle || name.toLowerCase().includes(needle);
  const shownReview = submitted.filter((x) => (filter === 'ALL' || filter === 'REVIEW') && match(x.name));
  const sorted = [...rows.filter((r) => (filter === 'ALL' || filter === r.st.state) && match(r.b.name))].sort((x, y) => {
    const v = (r: (typeof rows)[number]) => (key === 'board' ? r.b.name : key === 'occ' ? r.occ : key === 'free' ? r.free : key === 'earned' ? r.made : monthlyRent(r.b));
    const a = v(x);
    const c = v(y);
    return (a < c ? -1 : a > c ? 1 : 0) * dir;
  });
  const sort = (k: Key) => {
    if (k === key) setDir((d) => (d === 1 ? -1 : 1));
    else {
      setKey(k);
      setDir(k === 'board' ? 1 : -1);
    }
  };
  const th = (k: Key, label: string, right?: boolean) => (
    <th scope="col" aria-sort={key === k ? (dir === 1 ? 'ascending' : 'descending') : 'none'} className={right ? 'is-r' : ''}>
      <button type="button" onClick={() => sort(k)}>
        {label}
        <Icon name="chevron-down" size={14} className={key === k ? (dir === 1 ? 'is-up' : '') : 'is-idle'} />
      </button>
    </th>
  );

  return (
    <main className="ow-page" id="main">
      <header className="ow-head">
        <div>
          <h1 className="t-large">My boards</h1>
          <p className="bx-line">{rows.length} boards. Open one to see more or to edit it.</p>
        </div>
      </header>

      <div className="ot-tools">
        <label className="sb-input ot-search">
          <Icon name="search" size={18} />
          <input type="search" name="find" autoComplete="off" spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your boards…" aria-label="Search your boards" />
        </label>
        <Segmented
          label="Show boards that are"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'ALL', label: `All ${rows.length + submitted.length}` },
            { value: 'RUNNING', label: `Running ${count('RUNNING')}`, disabled: count('RUNNING') === 0 },
            { value: 'BOOKED_NEXT', label: `Booked next ${count('BOOKED_NEXT')}`, disabled: count('BOOKED_NEXT') === 0 },
            { value: 'SITTING_STILL', label: `Sitting still ${count('SITTING_STILL')}`, disabled: count('SITTING_STILL') === 0 },
            { value: 'NEEDS_ATTENTION', label: `Needs attention ${count('NEEDS_ATTENTION')}`, disabled: count('NEEDS_ATTENTION') === 0 },
            ...(submitted.length ? [{ value: 'REVIEW' as const, label: `In review ${submitted.length}` }] : []),
          ]}
        />
      </div>

      <div className="ot-wrap">
        <table className="ot">
          <thead>
            <tr>
              {th('board', 'Board')}
              {th('occ', 'On rent', true)}
              {th('earned', 'Earned this month', true)}
              {th('rent', 'Rent, 30 days', true)}
              <th scope="col" className="ot-go">
                <span className="sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.b.id} tabIndex={0} onClick={() => nav(`/owner/boards/${r.b.id}`)} onKeyDown={(e) => e.key === 'Enter' && nav(`/owner/boards/${r.b.id}`)}>
                <th scope="row">
                  <Link to={`/owner/boards/${r.b.id}`} onClick={(e) => e.stopPropagation()}>
                    {r.b.name}
                  </Link>
                </th>
                <td className="is-r tabular">{r.occ}%</td>
                <td className="is-r tabular">{formatMoney(r.made)}</td>
                <td className="is-r tabular">{formatMoney(monthlyRent(r.b))}</td>
                <td className="ot-go">
                  <Link className="ot-edit" to={`/owner/boards/${r.b.id}?edit=1`} onClick={(e) => e.stopPropagation()}>
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
            {shownReview.map((x) => (
              <tr key={x.id} className="is-review">
                <th scope="row">
                  {x.name} <StatusChip label="In review" tone="info" icon="clock" />
                </th>
                <td className="is-r">—</td>
                <td className="is-r">—</td>
                <td className="is-r tabular">{formatMoney(x.rent30 * 100)}</td>
                <td className="ot-go" />
              </tr>
            ))}
            {sorted.length + shownReview.length === 0 && (
              <tr>
                <td colSpan={5} className="ot-none">
                  No boards match. Clear the search or pick All.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="ws-note">Open a board for its free days, price against the area, licence and photo, and to edit any of it. Why these columns: docs/OWNER_STATS.md.</p>
    </main>
  );
}
