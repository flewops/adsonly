import { useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { Segmented } from '../components/ui/Segmented';
import { VBars } from '../components/board/VBars';
import { fmtDate, monthName } from '../domain/dates';
import { formatCompact, formatMoney } from '../domain/money';
import { earned, moneyStatus, nextPayout, occupancy, potential, series } from '../domain/owner';
import { useOwner } from './ownerData';

/** Earnings: what came in, where the money is now, and which boards earn less than they could. */
export function OwnerEarnings() {
  const { boards, today, month } = useOwner();
  const [span, setSpan] = useState<'6' | '12'>('6');
  const data = series(boards, today, Number(span));
  const money = moneyStatus(boards, today);
  const pay = nextPayout(boards, today);
  const rows = boards
    .map((b) => ({ b, made: earned(b, month), could: potential(b, month), occ: Math.round(occupancy(b, month) * 100) }))
    .sort((x, y) => y.could - y.made - (x.could - x.made));
  const left = rows.reduce((a, r) => a + (r.could - r.made), 0);

  const buckets: { icon: IconName; label: string; value: number; note: string }[] = [
    { icon: 'check', label: 'Paid to you', value: money.paid, note: 'Last month, and the first half of this month' },
    { icon: 'lock', label: 'Held until the end proof', value: money.held, note: 'Released after the run ends and is checked' },
    { icon: 'calendar', label: 'Booked for next month', value: money.ahead, note: 'Confirmed, not yet started' },
  ];

  return (
    <main className="ow-page" id="main">
      <header className="ow-head">
        <div>
          <h1 className="t-large">Earnings</h1>
          <p className="bx-line">
            Next payout {formatMoney(pay.amount)} on {fmtDate(pay.on)}, after the start proof.
          </p>
        </div>
      </header>

      <ul className="dm-size ow-kpis is-three" aria-label="Where your money is">
        {buckets.map((k) => (
          <li key={k.label} title={k.note}>
            <Icon name={k.icon} size={20} />
            <b className="tabular">{formatMoney(k.value)}</b>
            <span>{k.label}</span>
          </li>
        ))}
      </ul>

      <section className="wz-card" aria-labelledby="oe-m">
        <header className="ow-row">
          <div>
            <h2 id="oe-m" className="ow-h">
              Earnings by month
            </h2>
            <p className="ow-sub">After the 5% platform fee.</p>
          </div>
          <Segmented variant="chips" label="Period" value={span} onChange={setSpan} options={[{ value: '6', label: '6 months' }, { value: '12', label: '12 months' }]} />
        </header>
        <VBars label="Earnings by month" rows={data.map((d) => ({ label: d.label, value: d.total, text: formatCompact(d.total), show: span === '6' }))} highlight={data.length - 1} thin={span === '12'} />
      </section>

      <section className="wz-card" aria-labelledby="oe-b">
        <header className="ow-row">
          <div>
            <h2 id="oe-b" className="ow-h">
              Earned against possible
            </h2>
            <p className="ow-sub">{monthName(month).split(' ')[0]}, board by board. Biggest gaps first.</p>
          </div>
          <div className="oe-left">
            <b className="tabular">{formatMoney(left)}</b>
            <small>left on the table</small>
          </div>
        </header>
        <table className="oe-t">
          <thead>
            <tr>
              <th scope="col">Board</th>
              <th scope="col">On rent</th>
              <th scope="col" className="is-r">Earned</th>
              <th scope="col" className="is-r">Possible</th>
              <th scope="col" className="is-r">Gap</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ b, made, could, occ }) => (
              <tr key={b.id}>
                <th scope="row">{b.name}</th>
                <td>
                  <span className="oe-bar" role="img" aria-label={`${occ}% on rent`}>
                    <i style={{ width: `${occ}%` }} />
                  </span>
                  <small className="tabular">{occ}%</small>
                </td>
                <td className="is-r tabular">{formatMoney(made)}</td>
                <td className="is-r tabular">{formatMoney(could)}</td>
                <td className="is-r tabular oe-gap">{formatMoney(could - made)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="ws-note">Worked out from each board's rent and bookings. Payment is not live yet, so nothing here moves money.</p>
    </main>
  );
}
