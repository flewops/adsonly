import { Link } from 'react-router-dom';
import { Icon, type IconName } from '../components/Icon';
import { BOARD_BY_ID } from '../data/boards';
import { StatusChip } from '../components/Chips';
import { fmtDate, isoOf, monthName } from '../domain/dates';
import { useSubmitted } from '../sim/ownerListings';
import { formatMoney } from '../domain/money';
import { daysUntil, earned, proofsDue, priceVsArea, nextPayout, occupancy, requests, series, stateOf } from '../domain/owner';
import { useProofs } from '../sim/ownerProofs';
import { reply, useReplies } from '../sim/ownerReplies';
import { ArtworkReview, CampaignAskRow } from '../components/owner/CampaignWork';
import { useNow } from '../sim/store';
import { useCampaignWork, useOwner } from './ownerData';

/** The overview: three numbers, what needs a reply, and what needs fixing. Everything else has its own page. */
export function OwnerDashboard() {
  const { boards, all, today, month } = useOwner();
  const replies = useReplies();
  const work = useCampaignWork();
  const clock = useNow();
  const proofs = useProofs();
  const photoDue = proofsDue(boards, today).filter((d) => !proofs[d.id]);
  const submitted = useSubmitted();
  const allReqs = requests(boards, today);
  const answeredCount = allReqs.filter((r) => replies[r.id]).length;
  const onTime = allReqs.filter((r) => replies[r.id]?.withinHours).length;
  const data = series(boards, today);
  const now = data[data.length - 1].total;
  const prev = data[data.length - 2].total;
  const change = prev ? Math.round(((now - prev) / prev) * 100) : 0;
  const live = boards.filter((b) => stateOf(b, today).state === 'RUNNING').length;
  const reqs = allReqs.filter((r) => !replies[r.id]);
  const pay = nextPayout(boards, today);
  const fixes = boards.flatMap((b) => {
    const out: { id: string; boardId: string; board: string; what: string }[] = [];
    const st = stateOf(b, today);
    if (st.why) out.push({ boardId: b.id, id: `${b.id}-s`, board: b.name, what: st.why });
    if (b.licence.validTo) {
      const left = daysUntil(b.licence.validTo, today);
      if (left < 120) out.push({ boardId: b.id, id: `${b.id}-l`, board: b.name, what: `Licence ends in ${left} days` });
    }
    if (st.state === 'SITTING_STILL') out.push({ boardId: b.id, id: `${b.id}-v`, board: b.name, what: `On rent only ${Math.round(occupancy(b, month) * 100)}% of ${monthName(month).split(' ')[0]}` });
    const pv = priceVsArea(b, all);
    if (pv.verdict === 'higher' && st.state === 'SITTING_STILL') out.push({ boardId: b.id, id: `${b.id}-p`, board: b.name, what: 'Rent is above the area and it is sitting still' });
    return out;
  });

  const kpis: { icon: IconName; label: string; value: string; note: string; to: string }[] = [
    { icon: 'rupee', label: `Earned in ${monthName(month).split(' ')[0]} · ${change >= 0 ? '+' : ''}${change}%`, value: formatMoney(boards.reduce((a, b) => a + earned(b, month), 0)), note: `${change >= 0 ? '+' : ''}${change}% on last month`, to: '/owner/earnings' },
    { icon: 'billboard', label: 'Boards running now', value: `${live} of ${boards.length}`, note: 'See every board', to: '/owner/boards' },
    { icon: 'calendar', label: `Next payout · ${fmtDate(pay.on)}`, value: formatMoney(pay.amount), note: 'After the start proof', to: '/owner/earnings' },
  ];

  return (
    <main className="ow-page" id="main">
      <header className="ow-head">
        <div>
          <h1 className="t-large">Overview</h1>
          <p className="bx-line">Here is what needs you today.</p>
        </div>
      </header>

      <ul className="dm-size ow-kpis is-three" aria-label="This month">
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

      {photoDue.length > 0 && (
        <section className="wz-card" aria-labelledby="ow-photo">
          <header>
            <h2 id="ow-photo" className="ow-h">
              Send a photo of the board
            </h2>
            <p className="ow-sub">Once a board is set up, a photo of it lets your first payment go out.</p>
          </header>
          <ul className="ow-reqs">
            {photoDue.map((d) => (
              <li key={d.id}>
                <div>
                  <b>{BOARD_BY_ID[d.boardId].name}</b>
                  <small className="tabular">
                    {d.days} days from {fmtDate(d.start)} · {formatMoney(d.amount)} to you after the photo
                  </small>
                </div>
                <Link className="btn-primary btn-sm" to="/owner/proofs">
                  <Icon name="camera" size={16} />
                  Send photo
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="wz-card" aria-labelledby="ow-req">
        <header>
          <h2 id="ow-req" className="ow-h">
            Waiting for your reply
          </h2>
          <p className="ow-sub">{answeredCount === 0 ? 'Reply within 24 hours, or the hold is released.' : `You have answered ${answeredCount} of ${allReqs.length}, ${onTime} within 24 hours.`}</p>
        </header>
        {reqs.length + work.asks.length === 0 ? (
          <p className="cv-none">Nothing is waiting.</p>
        ) : (
          <ul className="ow-reqs">
            {work.asks.map((w) => (
              <CampaignAskRow key={w.p.id} w={w} now={clock} />
            ))}
            {reqs.map((r) => (
              <li key={r.id}>
                <div>
                  <b>{BOARD_BY_ID[r.boardId].name}</b>
                  <small className="tabular">
                    From {fmtDate(r.start)} · {r.days} days · {formatMoney(r.amount)} to you
                  </small>
                  <small className="ow-left">{r.hoursLeft} hours left</small>
                </div>
                <span className="ow-act">
                  <button type="button" className="btn-ghost btn-sm" onClick={() => reply(r.id, 'no', r.hoursLeft)}>
                    Decline
                  </button>
                  <button type="button" className="btn-primary btn-sm" onClick={() => reply(r.id, 'yes', r.hoursLeft)}>
                    Confirm
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ArtworkReview items={work.artwork} />

      {submitted.length > 0 && (
        <section className="wz-card" aria-labelledby="ow-rev">
          <header>
            <h2 id="ow-rev" className="ow-h">
              Boards being reviewed
            </h2>
            <p className="ow-sub">We check the licence and the photo before a board goes live.</p>
          </header>
          <ul className="ow-reqs">
            {submitted.map((x) => (
              <li key={x.id}>
                <div>
                  <b>{x.name}</b>
                  <small className="tabular">
                    {x.locality} · {x.w} × {x.h} ft · {x.format === 'DIGITAL' ? 'Digital' : 'Static'} · sent {fmtDate(isoOf(x.submittedAt))}
                  </small>
                </div>
                <StatusChip label="In review" tone="info" icon="clock" />
              </li>
            ))}
          </ul>
        </section>
      )}

      {fixes.length > 0 && (
        <section className="wz-card" aria-labelledby="ow-fix">
          <header>
            <h2 id="ow-fix" className="ow-h">
              Needs your attention
            </h2>
          </header>
          <ul className="ow-reqs">
            {fixes.slice(0, 5).map((f) => (
              <li key={f.id}>
                <div>
                  <b>{f.board}</b>
                  <small className="ow-why">{f.what}</small>
                </div>
                <Link className="link" to={`/owner/boards/${f.boardId}`}>
                  Open
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
