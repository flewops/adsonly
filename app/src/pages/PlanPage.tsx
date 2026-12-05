import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AvailabilityCalendar } from '../components/board/AvailabilityCalendar';
import { BoardPhoto } from '../components/BoardPhoto';
import { CrowdPicker } from '../components/explore/CrowdRail';
import { Icon } from '../components/Icon';
import { sizeText } from '../components/labels';
import { Select } from '../components/ui/Dropdown';
import { Notice } from '../components/ui/Notice';
import { Segmented } from '../components/ui/Segmented';
import { Wizard, type WizardStep } from '../components/ui/Wizard';
import { BOARD_BY_ID, monthlyRent, NICHE_LABEL } from '../data/boards';
import { addDays, fmtDate, fmtDateDow, isoOf } from '../domain/dates';
import { useActions } from '../api/actions';
import { CAMPAIGN_NAME_MAX } from '../domain/engine';
import { cpm, dailyReach } from '../domain/explore';
import { LIVE_BOARDS } from '../domain/listing';
import { formatMoney, inr } from '../domain/money';
import { boardRent, defaultBrief, fitToBudget, firstStart, planBoards, planTotal, REACH_STEPS, RUN_LENGTHS, runLabel, suggestedName, type Brief } from '../domain/plan';
import { priceBreakdown } from '../domain/pricing';
import { parseFilters } from '../domain/urlState';
import { useShortlist } from '../sim/shortlist';
import { useNow, useStore } from '../sim/store';

type Step = 'when' | 'who' | 'kind' | 'boards' | 'review';
const ORDER: Step[] = ['when', 'who', 'kind', 'boards', 'review'];
type Sort = 'match' | 'price' | 'reach' | 'cpm';

const KEY = 'adsonly.plan';
const LOCALITIES = [...new Set(LIVE_BOARDS.map((b) => b.locality))].sort();
const PER_AREA = LIVE_BOARDS.reduce<Record<string, number>>((m, b) => ({ ...m, [b.locality]: (m[b.locality] ?? 0) + 1 }), {});
const compact = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}K` : String(n));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

interface Saved {
  brief: Brief;
  selected: string[];
  name?: string;
  step: Step;
}

const remember = (s: Saved) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* an unsent plan is a convenience only */
  }
};
const recall = (): Saved | undefined => {
  try {
    const raw = sessionStorage.getItem(KEY);
    const s = raw ? (JSON.parse(raw) as Saved) : undefined;
    return s && ORDER.includes(s.step) ? s : undefined;
  } catch {
    return undefined;
  }
};
const forget = () => {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
};

/** Run a campaign: when, who and where, what kind of boards, then pick them, name the campaign and book them together. */
export function PlanPage() {
  const now = useNow();
  const today = isoOf(now);
  const navigate = useNavigate();
  const store = useStore();
  const actions = useActions();
  const [params] = useSearchParams();
  const savedIds = useShortlist();

  // Where it starts: from saved boards (all of them ticked), from what was on the map (its filters), or where the person left off.
  const [init] = useState<Saved>(() => {
    const base = defaultBrief(today);
    if (params.get('saved') === '1') {
      const ids = savedIds.filter((id) => BOARD_BY_ID[id]);
      return { brief: base, selected: ids, step: 'boards' };
    }
    if (params.has('niche') || params.has('fmt') || params.has('lit') || params.has('start') || params.has('days')) {
      const f = parseFilters(params);
      const days = f.days === 7 ? 7 : 30;
      return { brief: { ...base, niches: f.niches, format: f.format, litOnly: f.litOnly, start: f.start && f.start > base.start ? f.start : base.start, days }, selected: [], step: 'when' };
    }
    const kept = recall();
    return kept ? { ...kept, brief: { ...defaultBrief(today), ...kept.brief, start: kept.brief.start < firstStart(today) ? firstStart(today) : kept.brief.start } } : { brief: base, selected: [], step: 'when' };
  });
  const [brief, setBrief] = useState<Brief>(init.brief);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(init.selected));
  const [step, setStep] = useState<Step>(init.step);
  const [name, setName] = useState<string | undefined>(init.name);
  const [sort, setSort] = useState<Sort>('match');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const fromSaved = params.get('saved') === '1';

  const set = (patch: Partial<Brief>) => setBrief((b) => ({ ...b, ...patch }));
  const plan = useMemo(() => planBoards(LIVE_BOARDS, brief, today), [brief, today]);
  const chosen = useMemo(() => plan.matches.filter((b) => selected.has(b.id)), [plan, selected]);
  const total = planTotal(chosen, brief);
  const over = brief.budget !== undefined && total > brief.budget ? total - brief.budget : 0;
  const title = (name ?? suggestedName(brief)).trim();
  const at = ORDER.indexOf(step);

  useEffect(() => {
    remember({ brief, selected: [...selected], name, step });
  }, [brief, selected, name, step]);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [step]);

  const shown = useMemo(() => {
    const rows = [...plan.matches];
    if (sort === 'price') rows.sort((a, c) => monthlyRent(a) - monthlyRent(c));
    if (sort === 'reach') rows.sort((a, c) => (dailyReach(c.reach) ?? 0) - (dailyReach(a.reach) ?? 0));
    if (sort === 'cpm') rows.sort((a, c) => (cpm(a) ?? Infinity) - (cpm(c) ?? Infinity));
    return rows;
  }, [plan, sort]);

  const toggle = (id: string) =>
    setSelected((cur) => {
      const n = new Set(cur);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const pickAll = () => setSelected(new Set(plan.matches.map((b) => b.id)));
  const fit = () => brief.budget !== undefined && setSelected(new Set(fitToBudget(plan.matches, brief, brief.budget).map((b) => b.id)));

  const last = addDays(brief.start, brief.days - 1);
  const reachable: Record<Step, boolean> = { when: true, who: true, kind: true, boards: plan.matches.length > 0, review: chosen.length > 0 };
  const go = (s: Step) => reachable[s] && setStep(s);
  const next = () => go(ORDER[Math.min(at + 1, ORDER.length - 1)]);
  const notes: Record<Step, string | undefined> = {
    when: `${fmtDate(brief.start)} to ${fmtDate(last)}`,
    who: [...brief.niches.map((n) => NICHE_LABEL[n]), ...brief.areas].join(', ') || 'Anyone, anywhere',
    kind: [brief.format === 'STATIC' ? 'Static' : brief.format === 'DIGITAL' ? 'Digital' : '', brief.budget !== undefined ? `Up to ${formatMoney(brief.budget)}` : ''].filter(Boolean).join(' · ') || 'Any board',
    boards: chosen.length ? `${plural(chosen.length, 'board')} · ${formatMoney(total)}` : undefined,
    review: undefined,
  };
  const titles: Record<Step, string> = { when: 'When', who: 'Who and where', kind: 'Kind of boards', boards: 'Choose boards', review: 'Name and book' };
  const steps: WizardStep[] = ORDER.map((id, i) => ({
    id,
    title: titles[id],
    note: i < at ? notes[id] : undefined,
    state: i === at ? 'now' : i < at ? 'done' : 'todo',
    onGo: i !== at && reachable[id] && i <= at + 1 ? () => go(id) : undefined,
  }));

  const create = async (hold: boolean) => {
    setBusy(true);
    setError(undefined);
    const made = await actions.createCampaign({ name: title.slice(0, CAMPAIGN_NAME_MAX) || suggestedName(brief), multi: true, drafts: chosen.map((b) => ({ boardId: b.id, start: brief.start, periods: 1, periodDays: brief.days, services: {} })) });
    if (!made.ok) {
      setError(made.error);
      setBusy(false);
      return;
    }
    const cid = made.value;
    if (hold) {
      // boards that confirm on the spot are held while the person checks out; the rest wait for their owner
      for (const p of store.getSnapshot().world.campaigns[cid].placements) {
        if (BOARD_BY_ID[p.boardId].certainty === 'BOOKABLE_NOW') {
          const r = await actions.reserve(cid, p.id);
          if (!r.ok) {
            setError(r.error);
            setBusy(false);
            return;
          }
        }
      }
    }
    forget();
    navigate(hold ? `/checkout/${cid}` : `/dashboard/campaigns?saved=${cid}`);
  };

  const budgetBar = brief.budget !== undefined && (
    <div className="pl-meter" role="img" aria-label={over ? `${formatMoney(over)} over your budget` : `${formatMoney(brief.budget - total)} left in your budget`}>
      <span className={over ? 'is-over' : ''} style={{ width: `${Math.min(100, (total / brief.budget) * 100)}%` }} />
    </div>
  );
  const budgetLine =
    brief.budget !== undefined ? (over ? `${formatMoney(over)} over your ${formatMoney(brief.budget)} budget` : `${formatMoney(brief.budget - total)} left of ${formatMoney(brief.budget)}`) : undefined;
  const onBoards = step === 'boards';

  return (
    <div className="bp">
      <main className="bp-in wz" id="main">
        <nav className="bp-nav" aria-label="Breadcrumb">
          <Link className="back" to="/find">
            <Icon name="chevron-left" size={18} />
            Back to the map
          </Link>
        </nav>
        <header className="wz-head">
          <h1 className="t-large">Run a campaign</h1>
          <p>Say what you need, pick from the boards that fit, and book them together.</p>
        </header>

        <Wizard
          steps={steps}
          aside={
            onBoards ? undefined : (
              <div className={`wz-card pl-aside is-${step}`}>
                {step !== 'review' && (
                  <>
                    <div className="book-head">
                      <p className="t-foot muted">Boards that fit</p>
                      <p className="t-title1 strong tabular" aria-live="polite">
                        {plan.matches.length}
                      </p>
                    </div>
                    <dl className="wz-rows">
                      <div>
                        <dt>Runs</dt>
                        <dd className="tabular">
                          {fmtDate(brief.start)} to {fmtDate(last)}
                        </dd>
                      </div>
                      <div>
                        <dt>For</dt>
                        <dd>{runLabel(brief.days)}</dd>
                      </div>
                    </dl>
                    {plan.unavailable > 0 && <p className="t-foot muted">{plural(plan.unavailable, 'more board')} fit but {plan.unavailable === 1 ? 'is' : 'are'} taken on these dates.</p>}
                    {plan.enquiryOnly > 0 && <p className="t-foot muted">{plural(plan.enquiryOnly, 'board')} can only be asked about one at a time, so {plan.enquiryOnly === 1 ? 'it is' : 'they are'} left out.</p>}
                    <button type="button" className="btn-primary book-cta" disabled={plan.matches.length === 0} onClick={next}>
                      {plan.matches.length === 0 ? 'No boards fit' : step === 'kind' ? `See ${plural(plan.matches.length, 'board')}` : 'Next'}
                    </button>
                  </>
                )}
                {step === 'review' && <ReviewAside boards={chosen} brief={brief} over={over} budgetBar={budgetBar} busy={busy} error={error} onHold={() => create(true)} onSave={() => create(false)} />}
              </div>
            )
          }
        >
          {step === 'when' && <WhenStep brief={brief} set={set} today={today} />}
          {step === 'who' && <WhoStep brief={brief} set={set} />}
          {step === 'kind' && <KindStep brief={brief} set={set} />}

          {step === 'boards' && (
            <section className="wz-card wz-step pl-long" aria-labelledby="pl-pick">
              <header className="pl-head">
                <div>
                  <h2 id="pl-pick">{plural(plan.matches.length, 'board')} fit your brief</h2>
                  <p>{fromSaved ? 'Your saved boards are ticked. Go back to change the brief and see more.' : 'Tick the ones you want. Prices are the rent for the whole run; the platform fee and GST are added at the end.'}</p>
                </div>
                <button type="button" className="btn-ghost btn-sm" onClick={() => go('when')}>
                  Edit brief
                </button>
              </header>
              <BriefChips brief={brief} />
              <div className="pl-bar-tools">
                <p className="t-foot tabular" aria-live="polite">
                  {chosen.length} of {plan.matches.length} ticked
                </p>
                <div className="pl-tools">
                  {brief.budget !== undefined && (
                    <button type="button" className="btn-ghost btn-sm" onClick={fit}>
                      Fit my budget
                    </button>
                  )}
                  <button type="button" className="btn-ghost btn-sm" onClick={chosen.length === plan.matches.length ? () => setSelected(new Set()) : pickAll} disabled={plan.matches.length === 0}>
                    {chosen.length === plan.matches.length && chosen.length > 0 ? 'Clear all' : 'Tick all'}
                  </button>
                  <Select
                    label="Sort"
                    value={sort}
                    align="right"
                    onChange={setSort}
                    options={[
                      { value: 'match', label: 'Best match' },
                      { value: 'price', label: 'Price, low to high' },
                      { value: 'reach', label: 'Most people passing' },
                      { value: 'cpm', label: 'Lowest cost per 1,000 people' },
                    ]}
                  />
                </div>
              </div>
              {shown.length === 0 ? (
                <div className="empty is-mid">
                  <Icon name="pin" size={28} strokeWidth={1.4} />
                  <h3 className="t-title3">No boards fit.</h3>
                  <p className="muted">Try other dates, more areas or fewer filters.</p>
                  <button type="button" className="btn-primary" onClick={() => go('when')}>
                    Edit brief
                  </button>
                </div>
              ) : (
                <ul className="pl-grid" aria-label="Boards that fit">
                  {shown.map((b) => (
                    <PickCard key={b.id} b={b} brief={brief} on={selected.has(b.id)} onToggle={() => toggle(b.id)} />
                  ))}
                </ul>
              )}
            </section>
          )}

          {step === 'review' && (
            <>
              <section className="wz-card wz-step" aria-labelledby="pl-name-h">
                <header>
                  <h2 id="pl-name-h">Name your campaign</h2>
                  <p>You can change it later, from the campaign or your dashboard.</p>
                </header>
                <label className="pl-field">
                  <span className="sr-only">Campaign name</span>
                  <input type="text" name="campaign-name" autoComplete="off" maxLength={CAMPAIGN_NAME_MAX} value={name ?? suggestedName(brief)} onChange={(e) => setName(e.target.value)} onFocus={(e) => name === undefined && e.target.select()} />
                </label>
              </section>

              <section className="wz-card wz-step" aria-labelledby="pl-boards-h">
                <header>
                  <h2 id="pl-boards-h">{plural(chosen.length, 'board')}</h2>
                  <p>
                    {fmtDateDow(brief.start)} to {fmtDate(last)} · {runLabel(brief.days)}. Rent for the run is shown for each board.
                  </p>
                </header>
                <ul className="pl-rows">
                  {chosen.map((b) => (
                    <li key={b.id}>
                      <span className="pl-thumb">
                        <BoardPhoto board={b} caption={false} />
                      </span>
                      <span className="pl-info">
                        <b>{b.name}</b>
                        <small>
                          {b.locality} · {sizeText(b)} · {b.format === 'DIGITAL' ? 'Digital' : 'Static'}
                        </small>
                      </span>
                      <span className="pl-price tabular">{formatMoney(boardRent(b, brief))}</span>
                      <button type="button" className="icon-btn" aria-label={`Remove ${b.name}`} onClick={() => (chosen.length === 1 ? go('boards') : toggle(b.id))}>
                        <Icon name="x" size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>

              <Notice tone="info" title="Artwork goes to each board separately">
                Boards come in different sizes, so each one needs its own file, and each owner approves their own. Nothing is due now. After an owner says yes, you add that board’s artwork from the campaign page.
              </Notice>
            </>
          )}
        </Wizard>
      </main>

      <div className={`pl-mobile ${onBoards ? 'is-always' : ''}`} role="region" aria-label="Your campaign">
        {step === 'boards' || step === 'review' ? (
          <p className="tabular">
            <b>
              {plural(chosen.length, 'board')} · {formatMoney(total)}
            </b>
            <span className={over ? 'pl-over' : undefined}>{budgetLine ?? 'With the platform fee and GST'}</span>
          </p>
        ) : (
          <p className="tabular">
            <b>{plural(plan.matches.length, 'board')} fit</b>
            <span>
              {fmtDate(brief.start)} to {fmtDate(last)}
            </span>
          </p>
        )}
        {step === 'review' ? (
          <button type="button" className="btn-primary" disabled={busy || chosen.length === 0} onClick={() => create(true)}>
            Hold
          </button>
        ) : onBoards ? (
          <button type="button" className="btn-primary" disabled={chosen.length === 0} onClick={() => go('review')}>
            {chosen.length ? 'Review campaign' : 'Choose a board'}
          </button>
        ) : (
          <button type="button" className="btn-primary" disabled={plan.matches.length === 0} onClick={next}>
            {step === 'kind' ? `See ${plan.matches.length}` : 'Next'}
          </button>
        )}
      </div>
    </div>
  );
}

function WhenStep({ brief, set, today }: { brief: Brief; set: (p: Partial<Brief>) => void; today: string }) {
  const [picking, setPicking] = useState(false);
  return (
    <section className="wz-card wz-step" aria-labelledby="pl-when">
      <header>
        <h2 id="pl-when">When should it run?</h2>
        <p>Pick the first day, then the last. Every board in the campaign goes live on the same day for the same time.</p>
      </header>
      <AvailabilityCalendar today={today} earliest={firstStart(today)} start={brief.start} days={brief.days} onPick={() => {}} onRange={(start, days) => set({ start, days })} onPicking={setPicking} showRun={false} />
      {!picking && (
        <p className="pl-run tabular" aria-live="polite">
          <b>
            {fmtDateDow(brief.start)} to {fmtDateDow(addDays(brief.start, brief.days - 1))}
          </b>
          <span>{runLabel(brief.days)}</span>
        </p>
      )}
      <Segmented variant="chips" hideLabel={false} label="Or start on the first day and run for" value={String(brief.days)} onChange={(v) => set({ days: Number(v) })} options={RUN_LENGTHS.map((d) => ({ value: String(d), label: runLabel(d) }))} />
    </section>
  );
}

function WhoStep({ brief, set }: { brief: Brief; set: (p: Partial<Brief>) => void }) {
  const [q, setQ] = useState('');
  const matches = LOCALITIES.filter((l) => !brief.areas.includes(l) && l.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8);
  return (
    <>
      <section className="wz-card wz-step" aria-labelledby="pl-who">
        <header>
          <h2 id="pl-who">Who do you want to reach?</h2>
          <p>Leave it empty to see boards for every crowd.</p>
        </header>
        <CrowdPicker value={brief.niches} onChange={(niches) => set({ niches })} />
      </section>
      <section className="wz-card wz-step" aria-labelledby="pl-where">
        <header>
          <h2 id="pl-where">Where?</h2>
          <p>Leave it empty to see boards across the whole city.</p>
        </header>
        <div className="pl-area">
          <label className="pl-field">
            <span className="sr-only">Areas</span>
            <span className="pl-search">
              <Icon name="search" size={16} />
              <input type="search" name="area" autoComplete="off" spellCheck={false} placeholder="Add an area, like Adyar…" value={q} onChange={(e) => setQ(e.target.value)} />
            </span>
          </label>
          <ul className="pl-suggest" aria-label="Areas">
            {matches.length === 0 && <li className="pl-none">No area matches “{q}”.</li>}
            {matches.map((l) => (
              <li key={l}>
                <button
                  type="button"
                  onClick={() => {
                    set({ areas: [...brief.areas, l] });
                    setQ('');
                  }}
                >
                  <span>
                    <Icon name="pin" size={16} />
                    {l}
                  </span>
                  <small className="tabular">{plural(PER_AREA[l], 'board')}</small>
                </button>
              </li>
            ))}
          </ul>
          {brief.areas.length > 0 && (
            <ul className="pl-tags" aria-label="Chosen areas">
              {brief.areas.map((a) => (
                <li key={a}>
                  <button type="button" className="pl-tag" onClick={() => set({ areas: brief.areas.filter((x) => x !== a) })} aria-label={`Remove ${a}`}>
                    {a}
                    <Icon name="x" size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}

function KindStep({ brief, set }: { brief: Brief; set: (p: Partial<Brief>) => void }) {
  const [budgetText, setBudgetText] = useState(brief.budget === undefined ? '' : String(Math.round(brief.budget / 100)));
  const setBudget = (text: string) => {
    const digits = text.replace(/[^\d]/g, '').slice(0, 8);
    setBudgetText(digits);
    set({ budget: digits ? inr(Number(digits)) : undefined });
  };
  return (
    <>
      <section className="wz-card wz-step" aria-labelledby="pl-kind">
        <header>
          <h2 id="pl-kind">What kind of boards?</h2>
          <p>Leave everything as it is to see every kind.</p>
        </header>
        <Segmented variant="chips" hideLabel={false} label="Format" value={brief.format ?? 'ANY'} onChange={(v) => set({ format: v === 'ANY' ? undefined : v, ...(v === 'DIGITAL' ? { litOnly: false } : {}) })} options={[{ value: 'ANY', label: 'Any' }, { value: 'STATIC', label: 'Static' }, { value: 'DIGITAL', label: 'Digital' }]} />
        <Segmented variant="chips" hideLabel={false} label="People passing each day" value={String(brief.minReach)} onChange={(v) => set({ minReach: Number(v) })} options={REACH_STEPS.map((n) => ({ value: String(n), label: n ? `${compact(n)}+` : 'Any' }))} />
        <label className={`switch-row ${brief.format === 'DIGITAL' ? 'is-disabled' : ''}`}>
          <span>
            Lit boards only
            <span className="t-foot muted block">{brief.format === 'DIGITAL' ? 'Digital screens are always lit' : 'Front-lit or back-lit static boards'}</span>
          </span>
          <input type="checkbox" role="switch" checked={brief.litOnly && brief.format !== 'DIGITAL'} disabled={brief.format === 'DIGITAL'} onChange={(e) => set({ litOnly: e.target.checked })} />
        </label>
      </section>

      <section className="wz-card wz-step" aria-labelledby="pl-money">
        <header>
          <h2 id="pl-money">What is your budget?</h2>
          <p>The most you want to spend on the whole campaign, with the platform fee and GST. It is optional; we show how much is left as you choose.</p>
        </header>
        <label className="pl-field">
          <span className="sr-only">Total budget in rupees</span>
          <span className="pl-money">
            <Icon name="rupee" size={16} />
            <input type="text" inputMode="numeric" name="budget" autoComplete="off" placeholder="No limit" value={budgetText ? Number(budgetText).toLocaleString('en-IN') : ''} onChange={(e) => setBudget(e.target.value)} />
          </span>
        </label>
        <div className="pl-presets" role="group" aria-label="Budget shortcuts">
          {[50000, 100000, 250000, 500000].map((n) => (
            <button key={n} type="button" className={`crowd-chip ${budgetText === String(n) ? 'is-on' : ''}`} aria-pressed={budgetText === String(n)} onClick={() => setBudget(budgetText === String(n) ? '' : String(n))}>
              {formatMoney(inr(n))}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

/** The brief as a row of plain chips, so the list below always says what it is a list of. */
function BriefChips({ brief }: { brief: Brief }) {
  const chips = [
    `${fmtDate(brief.start)} · ${runLabel(brief.days)}`,
    ...brief.niches.map((n) => NICHE_LABEL[n]),
    ...brief.areas,
    brief.format === 'STATIC' ? 'Static' : brief.format === 'DIGITAL' ? 'Digital' : '',
    brief.litOnly ? 'Lit' : '',
    brief.minReach ? `${compact(brief.minReach)}+ a day` : '',
    brief.budget !== undefined ? `Up to ${formatMoney(brief.budget)}` : '',
  ].filter(Boolean);
  return (
    <ul className="pl-sum" aria-label="Your brief">
      {chips.map((c) => (
        <li key={c}>{c}</li>
      ))}
    </ul>
  );
}

function PickCard({ b, brief, on, onToggle }: { b: (typeof LIVE_BOARDS)[number]; brief: Brief; on: boolean; onToggle: () => void }) {
  const reach = dailyReach(b.reach);
  return (
    <li className={`bt pl-card ${on ? 'is-selected' : ''}`}>
      <div className="bt-photo">
        <BoardPhoto board={b} caption={false} />
        <div className="bt-chips">
          <span className="bt-chip">
            <Icon name="frame" size={13} />
            {sizeText(b)}
          </span>
          <span className="bt-chip">
            <Icon name={b.format === 'DIGITAL' ? 'screen' : 'billboard'} size={13} />
            {b.format === 'DIGITAL' ? 'Digital' : 'Static'}
          </span>
        </div>
        <span className="pl-tick" aria-hidden="true">
          <Icon name="check" size={16} strokeWidth={2.4} />
        </span>
      </div>
      <div className="bt-body">
        <p className="bt-name">
          <button type="button" role="checkbox" aria-checked={on} className="bt-open pl-toggle" onClick={onToggle}>
            {b.name}
          </button>
        </p>
        <p className="pl-sub">
          {b.locality}
          {reach ? ` · ${compact(reach)} pass daily` : ''}
        </p>
        <p className="bt-price tabular">
          {formatMoney(boardRent(b, brief))}
          <span> for {runLabel(brief.days)}</span>
        </p>
      </div>
      <Link className="pl-view" to={`/boards/${b.id}?start=${brief.start}`} target="_blank" rel="noreferrer" aria-label={`View ${b.name} in a new tab`}>
        <Icon name="arrow-up-right" size={16} />
      </Link>
    </li>
  );
}

function ReviewAside({ boards, brief, over, budgetBar, busy, error, onHold, onSave }: { boards: typeof LIVE_BOARDS; brief: Brief; over: number; budgetBar: React.ReactNode; busy: boolean; error?: string; onHold: () => void; onSave: () => void }) {
  const price = priceBreakdown(boards.map((b, i) => ({ id: `r${i}`, boardId: b.id, periods: 1, periodDays: brief.days, services: {} })));
  const sum = (k: string) => price.lines.filter((l) => l.kind === k).reduce((s, l) => s + l.amount, 0);
  return (
    <>
      <div className="book-head">
        <p className="t-foot muted">Total to hold</p>
        <p className="t-title1 strong tabular">{formatMoney(price.total)}</p>
      </div>
      <dl className="price-lines">
        <div>
          <dt>Rent · {plural(boards.length, 'board')}</dt>
          <dd className="tabular">{formatMoney(sum('RENT'))}</dd>
        </div>
        <div>
          <dt>
            Platform fee
            <span className="t-cap muted block">5% of the rent</span>
          </dt>
          <dd className="tabular">{formatMoney(sum('PLATFORM_FEE'))}</dd>
        </div>
        <div>
          <dt>GST</dt>
          <dd className="tabular">{formatMoney(price.gst)}</dd>
        </div>
        <div className="total">
          <dt>Total</dt>
          <dd className="tabular">{formatMoney(price.total)}</dd>
        </div>
      </dl>
      {brief.budget !== undefined && (
        <div className="pl-budget">
          {budgetBar}
          <p className={`t-foot tabular ${over ? 'pl-over' : 'muted'}`}>{over ? `${formatMoney(over)} over your budget` : `Within your ${formatMoney(brief.budget)} budget`}</p>
        </div>
      )}
      {error && (
        <Notice tone="error" title="That did not go through">
          {error}
        </Notice>
      )}
      <button type="button" className="btn-primary book-cta" disabled={busy} onClick={onHold}>
        {busy ? 'Working…' : 'Hold and continue'}
      </button>
      <button type="button" className="btn-ghost" disabled={busy} onClick={onSave}>
        Save as a draft
      </button>
      <p className="t-cap muted">Payment is not live yet. Holding records your approval in the app; no money moves.</p>
    </>
  );
}
