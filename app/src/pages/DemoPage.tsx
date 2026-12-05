import { campaignLabel, nextAction } from '../components/labels';
import { Icon } from '../components/Icon';
import { campaignPrice, nextDue } from '../domain/engine';
import { HOUR, fmtDateTime, fmtDuration } from '../domain/dates';
import { formatMoney } from '../domain/money';
import { buildScenario, SCENARIOS } from '../sim/scenarios';
import { useStore, useStoreState } from '../sim/store';

const SPEEDS: { label: string; value: number }[] = [
  { label: 'Paused', value: 0 },
  { label: '×1', value: 1 },
  { label: '×60', value: 60 },
  { label: '×3600', value: 3600 },
];

export function DemoPage() {
  const store = useStore();
  const { world, speed, failNextAuth } = useStoreState();
  const due = nextDue(world);

  return (
    <main className="demo">
      <header>
        <p className="t-eyebrow">Internal · Simulation console</p>
        <h1 className="t-title1">Demo clock</h1>
        <p className="demo-clock tabular" aria-live="off">
          {fmtDateTime(world.now)}
        </p>
        <p className="muted t-callout">{due === undefined ? 'Nothing is scheduled.' : `Next event in ${fmtDuration(due - world.now)}, ${fmtDateTime(due)}`}</p>
      </header>

      <section aria-label="Clock controls">
        <div className="demo-row" role="group" aria-label="Speed">
          {SPEEDS.map((s) => (
            <button key={s.label} className="demo-btn" aria-pressed={speed === s.value} onClick={() => store.setSpeed(s.value)}>
              {s.value === 0 ? <Icon name="pause" size={16} /> : <Icon name="play" size={16} />}
              {s.label}
            </button>
          ))}
        </div>
        <div className="demo-row" role="group" aria-label="Jump">
          {[1, 6, 24].map((h) => (
            <button key={h} className="demo-btn" onClick={() => store.jump(h * HOUR)}>
              +{h}h
            </button>
          ))}
          <button className="demo-btn" onClick={() => store.nextEvent()} disabled={due === undefined}>
            Next event
          </button>
          <button className="demo-btn" onClick={() => store.reset()}>
            <Icon name="refresh" size={16} />
            Reset demo
          </button>
        </div>
        <label className="demo-check">
          <input type="checkbox" checked={failNextAuth} onChange={(e) => store.setFailNextAuth(e.target.checked)} />
          Fail the next authorisation (simulated)
        </label>
      </section>

      <section aria-label="Scenarios">
        <h2 className="t-title3">Scenarios</h2>
        <ul className="demo-grid">
          {SCENARIOS.map((s) => (
            <li key={s.id}>
              <button className="demo-card" onClick={() => store.replaceWorld(buildScenario(s.id).world)}>
                <span className="strong">{s.label}</span>
                <span className="muted t-foot">{s.hint}</span>
                <span className="muted t-cap">{s.screens.join(' · ')}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Campaigns">
        <h2 className="t-title3">Campaigns in this world</h2>
        {world.order.length === 0 ? (
          <p className="muted">No campaigns yet.</p>
        ) : (
          <ul className="demo-list">
            {world.order.map((id) => {
              const c = world.campaigns[id];
              const l = campaignLabel(c);
              return (
                <li key={id}>
                  <span className="strong">{c.name}</span>
                  <span className="demo-chip">
                    <Icon name={l.icon} size={14} />
                    {l.label}
                  </span>
                  <span className="tabular">{formatMoney(campaignPrice(c).total)}</span>
                  <span className="muted t-foot">{nextAction(c, world.now)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-label="Audit log">
        <h2 className="t-title3">Latest audit events</h2>
        <ol className="demo-audit t-foot">
          {world.audit
            .slice(-12)
            .reverse()
            .map((e) => (
              <li key={e.id}>
                <span className="tabular muted">{fmtDateTime(e.at)}</span> {e.actor} · {e.entity} · {e.action}
              </li>
            ))}
        </ol>
      </section>
    </main>
  );
}
