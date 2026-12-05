import { fmtHours, peakWindow } from '../../domain/explore';

/** Hourly footfall bars: the busiest window in full amber, the rest quiet, the demo clock's hour flagged "now". */
export function UsageChart({ hourly, nowHour }: { hourly: number[]; nowHour?: number }) {
  const max = Math.max(...hourly);
  const peak = peakWindow(hourly);
  return (
    <div className="usage">
      <div className="usage-bars" role="img" aria-label={`Busiest ${fmtHours(peak)}`}>
        {hourly.map((v, h) => (
          <span key={h} className={`${h >= peak.from && h < peak.to ? 'is-peak' : ''} ${h === nowHour ? 'is-now' : ''}`} style={{ height: `${Math.max(6, (v / max) * 100)}%` }}>
            {h === nowHour && <i className="usage-now">now</i>}
          </span>
        ))}
      </div>
      <div className="usage-axis t-cap" aria-hidden="true">
        <span>12 am</span>
        <span>6 am</span>
        <span>12 pm</span>
        <span>6 pm</span>
        <span>12 am</span>
      </div>
    </div>
  );
}
