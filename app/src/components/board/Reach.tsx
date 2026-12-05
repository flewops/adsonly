import { formatCount } from '../../domain/money';
import type { Board } from '../../domain/types';
import { estimateNote } from '../Area';
import { litText, sizeText } from '../labels';
import { VBars } from './VBars';
import { Icon, type IconName } from '../Icon';

const k = (n: number) => (n >= 1000 ? `${formatCount(Math.round(n / 100) / 10)}K`.replace('.0K', 'K') : formatCount(n));

/** Four parts of the day, in clock hours, so the busiest stretch can be named plainly. */
const PARTS: { label: string; hours: string; test: (h: number) => boolean }[] = [
  { label: 'Morning', hours: '5 to 11 am', test: (h) => h >= 5 && h < 11 },
  { label: 'Midday', hours: '11 am to 4 pm', test: (h) => h >= 11 && h < 16 },
  { label: 'Evening', hours: '4 to 9 pm', test: (h) => h >= 16 && h < 21 },
  { label: 'Night', hours: '9 pm to 5 am', test: (h) => h >= 21 || h < 5 },
];

const SHORT: Record<string, string> = { Morning: 'Morning', Midday: 'Noon', Evening: 'Evening', Night: 'Night' };

/** How long a driver or rider has the board in view: viewing distance over road speed. */
export const seenFor = (b: Board): number => Math.max(1, Math.round(b.site.viewingDistanceM / (b.site.speedKmh / 3.6)));

/** The facts about the board as icon tiles: an icon and one plain title each (size, format, lighting, direction). */
export function KeyFacts({ b }: { b: Board }) {
  const lit = b.format === 'DIGITAL' || b.lit !== 'NON';
  const facing = b.site.facing.replace('-bound traffic', '');
  const tiles: { icon: IconName; value: string; label: string }[] = [
    { icon: 'frame', value: sizeText(b), label: 'Size' },
    { icon: b.format === 'DIGITAL' ? 'screen' : 'billboard', value: b.format === 'DIGITAL' ? 'Digital screen' : 'Static board', label: 'Format' },
    { icon: lit ? 'sun' : 'moon', value: litText(b), label: 'Lighting' },
    { icon: 'road', value: `Faces ${facing}`, label: `Seen by ${facing}-bound traffic` },
  ];
  return (
    <ul className="kf">
      {tiles.map((t) => (
        <li key={t.label}>
          <span className="kf-ico">
            <Icon name={t.icon} size={22} strokeWidth={1.6} aria-label={t.label} role="img" />
          </span>
          <b>{t.value}</b>
        </li>
      ))}
    </ul>
  );
}

/** Three plain tiles, each with one claim and one picture: when they pass, how they pass, who is around. */
export function WhoSees({ b }: { b: Board }) {
  const r = b.reach.status === 'ESTIMATE' ? b.reach : undefined;
  const total = r ? r.hourly.reduce((a, c) => a + c, 0) : 0;
  const parts = r ? PARTS.map((p) => ({ ...p, share: r.hourly.reduce((a, c, h) => a + (p.test(h) ? c : 0), 0) / total })) : [];
  const busiest = parts.length ? parts.reduce((a, c) => (c.share > a.share ? c : a)) : undefined;
  const onFoot = r ? Math.round(r.daily * r.onFootShare) : 0;
  const tenth = r ? Math.round(r.onFootShare * 10) : 0;
  const weekendLift = r ? Math.round((r.weekendAvg / r.weekdayAvg - 1) * 100) : 0;

  return (
    <div className="ws">
      <div className="wt-grid">
        {r && busiest ? (
          <>
            <section className="wt" aria-labelledby="wt-when">
              <h3 id="wt-when">When they pass</h3>
              <p className="wt-big">
                {busiest.label} <span className="tabular">{Math.round(busiest.share * 100)}%</span>
              </p>
              <p className="wt-sub">{busiest.hours} is the busiest stretch.</p>
              <VBars short label="Share of people passing by time of day" rows={parts.map((p) => ({ label: SHORT[p.label], value: p.share, text: `${Math.round(p.share * 100)}%` }))} />
              <p className="wt-foot">Weekends run {weekendLift >= 0 ? `${weekendLift}% busier` : `${Math.abs(weekendLift)}% quieter`}.</p>
            </section>

            <section className="wt" aria-labelledby="wt-how">
              <h3 id="wt-how">How they pass</h3>
              <p className="wt-big">{tenth} in 10 on foot</p>
              <p className="wt-sub">{r.onFootShare >= 0.5 ? 'A walking crowd sees it up close, for longer.' : 'Mostly traffic: a bold, short message reads best.'}</p>
              <ul className="wt-people" aria-label={`${tenth} of every 10 on foot`}>
                {Array.from({ length: 10 }, (_, i) => (
                  <li key={i} className={i < tenth ? 'is-foot' : ''}>
                    <Icon name={i < tenth ? 'walk' : 'car'} size={22} strokeWidth={1.7} />
                  </li>
                ))}
              </ul>
              <p className="wt-foot tabular">
                {k(onFoot)} on foot · {k(r.daily - onFoot)} in vehicles
              </p>
            </section>
          </>
        ) : (
          <section className="wt wt-wide">
            <h3>When and how they pass</h3>
            <p className="wt-sub">{b.reach.status === 'OWNER_DECLARED' ? 'The owner declared a daily figure but gave no hour-by-hour pattern.' : 'No reliable audience data for this board, so no pattern is shown.'}</p>
          </section>
        )}

      </div>
      <p className="ws-note">{estimateNote(b)}. Based on places nearby, not audience measurement.</p>
    </div>
  );
}
