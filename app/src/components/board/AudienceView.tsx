import { useState } from 'react';
import { NICHE_LABEL } from '../../data/boards';
import { LIVE } from '../../api/config';
import { demographics } from '../../domain/demographics';
import type { Board, NicheTag } from '../../domain/types';
import { Icon, type IconName } from '../Icon';
import { Notice } from '../ui/Notice';
import { Segmented } from '../ui/Segmented';
import { VBars } from './VBars';

type View = 'hours' | 'who' | 'how' | 'for';

const compact = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}K` : String(n));
const NICHE_ICON: Record<NicheTag, IconName> = { IT_CORRIDOR: 'building', COLLEGES: 'college', RETAIL: 'bag', HOSPITALS: 'hospital', HIGHWAY: 'road', RESIDENTIAL: 'home' };
const hourLabel = (h: number) => (h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`);
const clock = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h % 24 < 12 ? 'am' : 'pm'}`;
const hourRange = (h: number) => `${clock(h)} to ${clock((h + 1) % 24)}`;

/**
 * Who sees this board, kept to the few things that matter, in short plain words: how many pass, which hours are busy
 * (slide through the day), who they are, how they travel and who the board suits.
 */
export function AudienceView({ b }: { b: Board }) {
  const d = demographics(b);
  const r = b.reach.status === 'ESTIMATE' ? b.reach : undefined;
  const peak = r ? r.hourly.indexOf(Math.max(...r.hourly)) : 0;
  const [hour, setHour] = useState(peak);
  // With the API on, the figures come from map data. Age and gender are not among them: no free source has them per board.
  const [view, setView] = useState<View>(LIVE ? 'hours' : 'who');
  if (!r) {
    return (
      <div className="ad">
        <p className="ad-none">We have no numbers for this board.</p>
      </div>
    );
  }
  const max = Math.max(...r.hourly);
  const tenth = Math.round(r.onFootShare * 10);
  const men = Math.round((100 - d.female) * 10) / 10;
  const here = r.hourly[hour];

  return (
    <div className="ad">
      <ul className="dm-size ad-stat" aria-label="Reach">
        <li>
          <Icon name="users" size={20} strokeWidth={1.6} />
          <b className="tabular">{compact(r.daily)}</b>
          <span>People pass each day, estimated</span>
        </li>
      </ul>

      <div className="ad-box">
        <Segmented
          label="What to show"
          value={view}
          onChange={setView}
          options={[
            ...(LIVE ? [] : [{ value: 'who' as View, label: 'Who' }]),
            { value: 'how', label: 'How' },
            { value: 'hours', label: 'Busy hours' },
            { value: 'for', label: 'Good for' },
          ]}
        />

        {view === 'hours' && (
          <section className="ad-day ad-panel" aria-label="Busy hours">
            <div className="ad-top">
                <p className="ad-read tabular" aria-live="polite">
                <b>{hourRange(hour)}</b>
              </p>
            </div>
            <div className="ad-bars" aria-hidden="true">
              {r.hourly.map((v, h) => (
                <button key={h} type="button" tabIndex={-1} className={h === hour ? 'is-on' : h === peak ? 'is-peak' : ''} style={{ height: `${Math.max(4, (v / max) * 100)}%` }} data-tip={`${compact(v)} people`} onClick={() => setHour(h)} />
              ))}
            </div>
            <input className="ad-range" type="range" min={0} max={23} step={1} value={hour} onChange={(e) => setHour(Number(e.target.value))} aria-label="Hour of the day" aria-valuetext={`${hourRange(hour)}, about ${compact(here)} people`} />
            <div className="ad-ticks tabular" aria-hidden="true">
              {[0, 6, 12, 18, 23].map((h) => (
                <span key={h}>{hourLabel(h)}</span>
              ))}
            </div>
          </section>
        )}

        {view === 'who' && (
          <section className="ad-card ad-panel is-stack" aria-label="Who">
              <ul className="ad-facts" aria-label="Men and women">
              <li>
                <span>Men</span>
                <b className="tabular">{Math.round(men)}%</b>
              </li>
              <li>
                <span>Women</span>
                <b className="tabular">{Math.round(d.female)}%</b>
              </li>
            </ul>
            <div className="ad-viz">
              <VBars short label="Share of people by age" rows={d.age.map((x) => ({ label: x.label, value: x.pct, text: `${x.pct}%` }))} />
            </div>
          </section>
        )}

        {view === 'how' && (
          <section className="ad-card ad-panel is-stack" aria-label="How">
              <ul className="ad-facts is-key" aria-label="Walking and riding">
              <li>
                <span>Walk</span>
                <b className="tabular">{tenth * 10}%</b>
              </li>
              <li>
                <span>Ride or drive</span>
                <b className="tabular">{100 - tenth * 10}%</b>
              </li>
            </ul>
            <div className="ad-viz">
              <div className="ad-mix" role="img" aria-label="Walking and riding people by hour of the day">
                {r.hourly.map((v, h) => (
                  <i key={h} style={{ height: `${Math.max(4, (v / max) * 100)}%` }}>
                    <u style={{ height: `${(1 - r.onFootShare) * 100}%` }} />
                    <em style={{ height: `${r.onFootShare * 100}%` }} />
                  </i>
                ))}
              </div>
              <div className="ad-ticks tabular" aria-hidden="true">
                {[0, 6, 12, 18, 23].map((h) => (
                  <span key={h}>{hourLabel(h)}</span>
                ))}
              </div>
            </div>
          </section>
        )}

        {view === 'for' && (
          <section className="ad-card ad-panel is-stack" aria-label="Good for">
              {b.context.length > 0 ? (
              <ul className={`ad-tiles ${b.context.length <= 2 ? 'is-few' : ''}`}>
                {b.context.map((n) => (
                  <li key={n}>
                    <Icon name={NICHE_ICON[n]} size={24} strokeWidth={1.6} />
                    <span>{NICHE_LABEL[n]}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ad-sub">Anyone.</p>
            )}
          </section>
        )}
      </div>
      <Notice tone="info" title="An estimate, not a count">
        {r.basis ? `${r.source}. Based on: ${r.basis}` : 'These are estimates, not exact counts.'}
      </Notice>
    </div>
  );
}
