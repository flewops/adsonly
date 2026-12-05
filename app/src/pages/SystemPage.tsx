import { useState } from 'react';
import { PinCard } from '../components/explore/PinCard';
import { UsageChart } from '../components/explore/BoardPanel';
import { Icon, RingGlyph } from '../components/Icon';
import { BOARDS } from '../data/boards';
import { PRODUCT_NAME } from '../config/product';
import { useTheme } from '../theme';

const SWATCHES: { group: string; tokens: string[] }[] = [
  { group: 'Canvas', tokens: ['--bg', '--bg-soft', '--bg-sunken', '--surface', '--surface-2'] },
  { group: 'Ink', tokens: ['--ink', '--ink-2', '--ink-3', '--ink-4'] },
  { group: 'Accent', tokens: ['--accent', '--accent-hover', '--accent-soft', '--accent-line', '--money'] },
  { group: 'Status', tokens: ['--ok', '--warn', '--danger', '--info'] },
  { group: 'Map', tokens: ['--map-land', '--map-sea', '--map-road', '--map-major', '--map-park'] },
];
const TYPE = [
  ['t-display', 'Display 56'],
  ['t-large', 'Large title 44'],
  ['t-title1', 'Title 1, 32'],
  ['t-title2', 'Title 2, 24'],
  ['t-title3', 'Title 3, 19'],
  ['t-callout', 'Callout 15, body copy in panels'],
  ['t-foot', 'Footnote 13, sources and notes'],
] as const;
const HOURLY = [2, 1, 1, 1, 2, 4, 9, 18, 24, 20, 16, 14, 15, 14, 13, 15, 19, 26, 30, 24, 15, 9, 5, 3];

/** Internal reference for the Daylight design system: every token and shared component, in the live theme. */
export function SystemPage() {
  const [theme, toggle] = useTheme();
  const [tab, setTab] = useState('overview');
  const sample = BOARDS[0];
  return (
    <main className="bp sys" id="main">
      <div className="bp-in">
        <header className="sys-head">
          <div>
            <p className="t-eyebrow">{PRODUCT_NAME} design system</p>
            <h1 className="t-large">Daylight</h1>
            <p className="muted sys-lede">A photo-led, airy workspace with one green accent. Light is primary, the dark twin keeps the same roles. Written reference: DESIGN_SYSTEM.md.</p>
          </div>
          <button className="btn-ghost" onClick={toggle}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
            Show {theme === 'dark' ? 'light' : 'dark'}
          </button>
        </header>

        <section className="sys-sec">
          <h2 className="t-title2">Colour</h2>
          {SWATCHES.map((g) => (
            <div key={g.group} className="sys-group">
              <h3 className="sys-h">{g.group}</h3>
              <ul className="sys-swatches">
                {g.tokens.map((t) => (
                  <li key={t}>
                    <span className="sys-chip" style={{ background: `var(${t})` }} />
                    <code>{t}</code>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <section className="sys-sec">
          <h2 className="t-title2">Type</h2>
          <p className="muted t-foot">Geist variable. Size and weight carry the hierarchy; tracking tightens as size grows.</p>
          {TYPE.map(([c, label]) => (
            <p key={c} className={c}>
              {label}
            </p>
          ))}
        </section>

        <section className="sys-sec">
          <h2 className="t-title2">Controls</h2>
          <div className="sys-row">
            <button className="btn-primary">Primary action</button>
            <button className="btn-ghost">Secondary</button>
            <button className="btn-primary btn-sm">Small</button>
            <label className="check">
              <input type="checkbox" defaultChecked />
              <span>Only bookable now</span>
            </label>
            <input type="checkbox" role="switch" defaultChecked aria-label="Sample switch" />
            <input type="checkbox" role="switch" aria-label="Sample switch, off" />
          </div>
          <div className="tabs sys-tabs" role="tablist" aria-label="Sample tabs">
            {['overview', 'around', 'specs'].map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className="tab" onClick={() => setTab(t)}>
                {t[0].toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </section>

        <section className="sys-sec">
          <h2 className="t-title2">Floating glass</h2>
          <p className="muted t-foot">No navigation bar. Search, filters, round buttons, the list and the detail panel float over the map on one glass material. Listings are rows, not cards.</p>
          <div className="sys-row">
            <button className="glass-btn" aria-label="Saved">
              <Icon name="heart" size={18} />
            </button>
            <button className="glass-btn" aria-label="Campaigns">
              <Icon name="layers" size={18} />
            </button>
            <button className="crowd-chip is-on">
              <Icon name="college" size={16} />
              Colleges
            </button>
            <button className="crowd-chip">
              <Icon name="building" size={16} />
              IT corridor
            </button>
          </div>
          <div className="sys-rows">
            <article className="row">
              <div className="row-photo" />
              <div className="row-body">
                <h3 className="row-title">Adyar Signal Frontage</h3>
                <p className="row-meta">Adyar · 37K–45K pass daily</p>
                <p className="row-foot">
                  <span className="price-n tabular">₹60,000</span>
                  <span className="cert">
                    <RingGlyph kind="solid" size={13} />
                    Bookable now
                  </span>
                </p>
              </div>
              <button className="heart" aria-label="Save">
                <Icon name="heart" size={18} />
              </button>
            </article>
          </div>
        </section>

        <section className="sys-sec">
          <h2 className="t-title2">Map</h2>
          <p className="muted t-foot">Monochrome land and water, thin streets, quiet labels. Green marks what is selected or available. Each board is just its price.</p>
          <div className="sys-map">
            <div className="pins">
              <span className="pin" style={{ transform: 'translate3d(70px, 60px, 0)' }}>
                <span className="pin-face tabular">₹26K</span>
              </span>
              <span className="pin" style={{ transform: 'translate3d(230px, 90px, 0)' }}>
                <span className="pin-face tabular">₹48K</span>
              </span>
              <span className="pin is-hover" style={{ transform: 'translate3d(400px, 50px, 0)' }}>
                <span className="pin-face tabular">₹1.2L</span>
              </span>
              <span className="pin is-dim" style={{ transform: 'translate3d(520px, 110px, 0)' }}>
                <span className="pin-face tabular">₹72K</span>
              </span>
              <span className="pin is-saved" style={{ transform: 'translate3d(600px, 60px, 0)' }}>
                <span className="pin-face tabular">₹58K</span>
              </span>
              <span className="pin is-selected" style={{ transform: 'translate3d(700px, 130px, 0)' }}>
                <span className="pin-face tabular">₹90K</span>
              </span>
              <span className="cluster" style={{ transform: 'translate3d(160px, 140px, 0)' }}>
                <span className="cluster-face tabular">24</span>
              </span>
              <span className="cluster" style={{ transform: 'translate3d(330px, 150px, 0)' }}>
                <span className="cluster-face tabular">3</span>
              </span>
            </div>
          </div>
          <div className="sys-cards">
            <div className="sys-card-demo">
              <PinCard board={sample} />
            </div>
            <aside className="panel sys-panel" aria-label="Sample panel">
              <header className="panel-head">
                <div className="panel-title">
                  <h2>Detail panel</h2>
                  <p className="panel-sub">
                    <Icon name="pin" size={15} />
                    Adyar, Chennai
                  </p>
                </div>
              </header>
              <div className="panel-body">
                <h3 className="panel-h">Daily footfall</h3>
                <UsageChart hourly={HOURLY} nowHour={19} />
                <h3 className="panel-h">Board details</h3>
                <dl className="kv">
                  <div>
                    <dt>Rent</dt>
                    <dd className="money tabular">₹60,000 for 30 days</dd>
                  </div>
                  <div>
                    <dt>Size</dt>
                    <dd>20 × 10 ft</dd>
                  </div>
                </dl>
              </div>
            </aside>
          </div>
        </section>
      </div>
    </main>
  );
}
