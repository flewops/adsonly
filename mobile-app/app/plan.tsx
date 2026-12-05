import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, FlatList, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { compact, litText, plural, sizeText } from '../src/bits';
import { Calendar } from '../src/Calendar';
import { BOARD_BY_ID, monthlyRent, NICHE_LABEL, NICHES } from '../src/core/data/boards';
import { addDays, fmtDate, fmtDateDow, isoOf } from '../src/core/domain/dates';
import { CAMPAIGN_NAME_MAX } from '../src/core/domain/engine';
import { dailyReach } from '../src/core/domain/explore';
import { LIVE_BOARDS } from '../src/core/domain/listing';
import { formatMoney, inr } from '../src/core/domain/money';
import { boardRent, defaultBrief, firstStart, fitToBudget, planBoards, planTotal, REACH_STEPS, RUN_LENGTHS, runLabel, suggestedName, type Brief } from '../src/core/domain/plan';
import { priceBreakdown } from '../src/core/domain/pricing';
import { actions } from '../src/api/actions';
import { getWorld, useNow, useSaved } from '../src/store';
import { r, s, useTheme } from '../src/theme';
import { BoardPhoto, Button, Card, Chip, Empty, Icon, Press, Segmented, T, tap } from '../src/ui';

type Step = 'when' | 'who' | 'kind' | 'boards' | 'review';
const ORDER: Step[] = ['when', 'who', 'kind', 'boards', 'review'];
const TITLES: Record<Step, string> = { when: 'When', who: 'Who and where', kind: 'Kind of boards', boards: 'Choose boards', review: 'Name and book' };
const LOCALITIES = [...new Set(LIVE_BOARDS.map((b) => b.locality))].sort();
const PER_AREA = LIVE_BOARDS.reduce<Record<string, number>>((m, b) => ({ ...m, [b.locality]: (m[b.locality] ?? 0) + 1 }), {});

/** Run a campaign: when, who and where, what kind, then pick boards, name it and book them together. */
export default function Plan() {
  const { c } = useTheme();
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const { saved: fromSaved } = useLocalSearchParams<{ saved?: string }>();
  const today = isoOf(useNow());
  const savedIds = useSaved();
  const [brief, setBrief] = useState<Brief>(() => defaultBrief(today));
  const [step, setStep] = useState<Step>(fromSaved === '1' ? 'boards' : 'when');
  const [selected, setSelected] = useState<Set<string>>(() => new Set(fromSaved === '1' ? savedIds.filter((i) => BOARD_BY_ID[i]) : []));
  const [name, setName] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const fade = useRef(new Animated.Value(1)).current;

  const set = (p: Partial<Brief>) => setBrief((b) => ({ ...b, ...p }));
  const plan = useMemo(() => planBoards(LIVE_BOARDS, brief, today), [brief, today]);
  const chosen = useMemo(() => plan.matches.filter((b) => selected.has(b.id)), [plan, selected]);
  const total = planTotal(chosen, brief);
  const over = brief.budget !== undefined && total > brief.budget ? total - brief.budget : 0;
  const at = ORDER.indexOf(step);
  const last = addDays(brief.start, brief.days - 1);
  const title = (name ?? suggestedName(brief)).trim();

  const go = (to: Step) => {
    tap();
    Animated.timing(fade, { toValue: 0, duration: 100, useNativeDriver: true }).start(() => {
      setStep(to);
      Animated.timing(fade, { toValue: 1, duration: 260, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start();
    });
  };
  const canNext = step === 'boards' ? chosen.length > 0 : step === 'review' ? chosen.length > 0 : plan.matches.length > 0;
  const nextLabel = step === 'kind' ? `See ${plural(plan.matches.length, 'board')}` : step === 'boards' ? (chosen.length ? 'Review campaign' : 'Choose a board') : step === 'review' ? 'Hold and continue' : 'Next';
  const toggle = (id: string) => setSelected((cur) => { const n = new Set(cur); if (!n.delete(id)) n.add(id); return n; });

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
      for (const p of getWorld().campaigns[cid].placements) {
        if (BOARD_BY_ID[p.boardId].certainty === 'BOOKABLE_NOW') {
          const res = await actions.reserve(cid, p.id);
          if (!res.ok) {
            setError(res.error);
            setBusy(false);
            return;
          }
        }
      }
    }
    tap('medium');
    router.replace(hold ? `/checkout/${cid}` : '/campaigns');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top }}>
      <View style={{ paddingHorizontal: s[4], paddingTop: s[2], gap: s[3] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: s[3] }}>
          <Press onPress={() => (at === 0 ? router.back() : go(ORDER[at - 1]))} label="Back" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line2, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="chevron-left" size={22} />
          </Press>
          <View style={{ flex: 1 }}>
            <T v="callout">Run a campaign</T>
            <T v="foot" color={c.ink3}>
              Step {at + 1} of 5 · {TITLES[step]}
            </T>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {ORDER.map((o, i) => (
            <View key={o} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < at ? c.ink : i === at ? c.accent : c.line2 }} />
          ))}
        </View>
      </View>

      <Animated.View style={{ flex: 1, opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
        {step === 'boards' ? (
          <FlatList
            data={plan.matches}
            keyExtractor={(b) => b.id}
            contentContainerStyle={{ padding: s[4], paddingBottom: 160, gap: s[6] }}
            initialNumToRender={4}
            windowSize={7}
            ListHeaderComponent={
              <View style={{ gap: s[3] }}>
                <T v="t2">{plural(plan.matches.length, 'board')} fit your brief</T>
                <T color={c.ink3}>{fromSaved === '1' ? 'Your saved boards are ticked. Go back to change the brief and see more.' : 'Tick the ones you want. Prices are the rent for the whole run; the platform fee and GST come at the end.'}</T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: s[2] }}>
                  <Tag>{`${fmtDate(brief.start)} · ${runLabel(brief.days)}`}</Tag>
                  {brief.niches.map((n) => <Tag key={n}>{NICHE_LABEL[n]}</Tag>)}
                  {brief.areas.map((a) => <Tag key={a}>{a}</Tag>)}
                  {brief.format && <Tag>{brief.format === 'STATIC' ? 'Static' : 'Digital'}</Tag>}
                  {brief.budget !== undefined && <Tag>{`Up to ${formatMoney(brief.budget)}`}</Tag>}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <T v="foot" color={c.ink3}>
                    {chosen.length} of {plan.matches.length} ticked
                  </T>
                  <View style={{ flexDirection: 'row', gap: s[2] }}>
                    {brief.budget !== undefined && <Button small kind="ghost" title="Fit my budget" onPress={() => setSelected(new Set(fitToBudget(plan.matches, brief, brief.budget!).map((b) => b.id)))} />}
                    <Button small kind="ghost" title={chosen.length === plan.matches.length && chosen.length > 0 ? 'Clear all' : 'Tick all'} onPress={() => setSelected(chosen.length === plan.matches.length ? new Set() : new Set(plan.matches.map((b) => b.id)))} />
                  </View>
                </View>
              </View>
            }
            ListEmptyComponent={<Empty icon="map-pin" title="No boards fit." body="Try other dates, more areas or fewer filters." action={<Button title="Edit brief" onPress={() => go('when')} />} />}
            renderItem={({ item: b }) => {
              const on = selected.has(b.id);
              const reach = dailyReach(b.reach);
              return (
                <Press onPress={() => toggle(b.id)} haptic={false} role="checkbox" label={b.name} accessibilityState={{ checked: on }} scale={0.985}>
                  <View style={{ aspectRatio: 4 / 3, borderRadius: r.xl, overflow: 'hidden', borderWidth: on ? 3 : 0, borderColor: c.ink }}>
                    <BoardPhoto board={b} style={{ flex: 1 }} />
                    <View style={{ position: 'absolute', top: s[3], right: s[3], width: 30, height: 30, borderRadius: 15, backgroundColor: on ? c.ink : c.surface, borderWidth: on ? 0 : 1, borderColor: c.line3, alignItems: 'center', justifyContent: 'center' }}>
                      {on && <Icon name="check" size={16} color={c.bg} />}
                    </View>
                  </View>
                  <View style={{ paddingTop: s[3], paddingHorizontal: s[1], gap: 2 }}>
                    <T v="callout" numberOfLines={1}>
                      {b.name}
                    </T>
                    <T v="foot" color={c.ink3} numberOfLines={1}>
                      {b.locality}
                      {reach ? ` · ${compact(reach)} pass daily` : ''} · {sizeText(b)}
                    </T>
                    <T v="callout">
                      {formatMoney(boardRent(b, brief))}
                      <T v="foot" color={c.ink3}>
                        {' '}
                        for {runLabel(brief.days)}
                      </T>
                    </T>
                  </View>
                </Press>
              );
            }}
          />
        ) : (
          <ScrollView contentContainerStyle={{ padding: s[4], paddingBottom: 160, gap: s[5] }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {step === 'when' && <When brief={brief} set={set} today={today} />}
            {step === 'who' && <Who brief={brief} set={set} />}
            {step === 'kind' && <Kind brief={brief} set={set} />}
            {step === 'review' && (
              <Review brief={brief} chosen={chosen} over={over} name={name} setName={setName} toggle={toggle} error={error} busy={busy} onSave={() => create(false)} goBoards={() => go('boards')} />
            )}
          </ScrollView>
        )}
      </Animated.View>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: s[4], paddingBottom: s[3] + inset.bottom, backgroundColor: c.bg, borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: c.line2, flexDirection: 'row', alignItems: 'center', gap: s[4] }}>
        <View style={{ flex: 1 }}>
          {step === 'boards' || step === 'review' ? (
            <>
              <T v="callout">
                {plural(chosen.length, 'board')} · {formatMoney(total)}
              </T>
              <T v="foot" color={over ? c.danger : c.ink3} semi={!!over}>
                {brief.budget === undefined ? 'With the platform fee and GST' : over ? `${formatMoney(over)} over your ${formatMoney(brief.budget)} budget` : `${formatMoney(brief.budget - total)} left of ${formatMoney(brief.budget)}`}
              </T>
            </>
          ) : (
            <>
              <T v="callout">{plural(plan.matches.length, 'board')} fit</T>
              <T v="foot" color={c.ink3}>
                {fmtDate(brief.start)} to {fmtDate(last)}
              </T>
            </>
          )}
        </View>
        <Button title={busy ? 'Working…' : nextLabel} disabled={!canNext || busy} onPress={() => (step === 'review' ? create(true) : go(ORDER[at + 1]))} />
      </View>
    </View>
  );
}

function Tag({ children }: { children: string }) {
  const { c } = useTheme();
  return (
    <View style={{ height: 28, paddingHorizontal: s[3], borderRadius: r.pill, backgroundColor: c.sunken, justifyContent: 'center' }}>
      <T v="cap" semi color={c.ink2}>
        {children}
      </T>
    </View>
  );
}

function When({ brief, set, today }: { brief: Brief; set: (p: Partial<Brief>) => void; today: string }) {
  const { c } = useTheme();
  return (
    <>
      <T v="t2">When should it run?</T>
      <T color={c.ink3}>Pick the first day, then the last. Every board goes live on the same day for the same time.</T>
      <Calendar today={today} earliest={firstStart(today)} start={brief.start} days={brief.days} chosen onRange={(start, days) => set({ start, days })} />
      <T semi>
        {fmtDateDow(brief.start)} to {fmtDateDow(addDays(brief.start, brief.days - 1))} · {runLabel(brief.days)}
      </T>
      <T v="foot" color={c.ink3}>
        Or start on the first day and run for
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: s[2] }}>
        {RUN_LENGTHS.map((d) => (
          <Chip key={d} label={runLabel(d)} on={brief.days === d} onPress={() => set({ days: d })} />
        ))}
      </View>
    </>
  );
}

function Who({ brief, set }: { brief: Brief; set: (p: Partial<Brief>) => void }) {
  const { c } = useTheme();
  const [q, setQ] = useState('');
  const matches = LOCALITIES.filter((l) => !brief.areas.includes(l) && l.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6);
  return (
    <>
      <T v="t2">Who do you want to reach?</T>
      <T color={c.ink3}>Leave it empty to see boards for every crowd.</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: s[2] }}>
        {NICHES.map((n) => (
          <Chip key={n} label={NICHE_LABEL[n]} on={brief.niches.includes(n)} onPress={() => set({ niches: brief.niches.includes(n) ? brief.niches.filter((x) => x !== n) : [...brief.niches, n] })} />
        ))}
      </View>
      <T v="t2" style={{ marginTop: s[4] }}>
        Where?
      </T>
      <T color={c.ink3}>Leave it empty to see boards across the whole city.</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: s[3], height: 52, paddingHorizontal: s[4], borderRadius: r.lg, backgroundColor: c.sunken }}>
        <Icon name="search" size={18} color={c.ink3} />
        <TextInput value={q} onChangeText={setQ} placeholder="Add an area, like Adyar…" placeholderTextColor={c.ink3} autoCorrect={false} accessibilityLabel="Add an area" style={{ flex: 1, height: '100%', color: c.ink, fontFamily: 'Inter_400Regular', fontSize: 16 }} />
      </View>
      {q.length > 0 && (
        <View style={{ borderRadius: r.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line2, overflow: 'hidden' }}>
          {matches.length === 0 && <T color={c.ink3} style={{ padding: s[4] }}>No area matches “{q}”.</T>}
          {matches.map((l, i) => (
            <Press key={l} onPress={() => { set({ areas: [...brief.areas, l] }); setQ(''); }} label={l} style={{ minHeight: 48, paddingHorizontal: s[4], flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
              <T>{l}</T>
              <T v="foot" color={c.ink3}>
                {plural(PER_AREA[l], 'board')}
              </T>
            </Press>
          ))}
        </View>
      )}
      {brief.areas.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: s[2] }}>
          {brief.areas.map((a) => (
            <Press key={a} onPress={() => set({ areas: brief.areas.filter((x) => x !== a) })} label={`Remove ${a}`} style={{ height: 36, paddingHorizontal: s[3], borderRadius: r.pill, borderWidth: 1, borderColor: c.line3, flexDirection: 'row', alignItems: 'center', gap: s[2] }}>
              <T v="foot" semi>
                {a}
              </T>
              <Icon name="x" size={14} color={c.ink3} />
            </Press>
          ))}
        </View>
      )}
    </>
  );
}

const BUDGETS = [50000, 100000, 250000, 500000];
function Kind({ brief, set }: { brief: Brief; set: (p: Partial<Brief>) => void }) {
  const { c } = useTheme();
  const [text, setText] = useState(brief.budget === undefined ? '' : String(Math.round(brief.budget / 100)));
  useEffect(() => {
    if (brief.budget === undefined) setText('');
  }, [brief.budget]);
  const change = (t: string) => {
    const digits = t.replace(/[^\d]/g, '').slice(0, 8);
    setText(digits);
    set({ budget: digits ? inr(Number(digits)) : undefined });
  };
  return (
    <>
      <T v="t2">What kind of boards?</T>
      <T color={c.ink3}>Leave everything as it is to see every kind.</T>
      <Segmented value={brief.format ?? 'ANY'} onChange={(v) => set({ format: v === 'ANY' ? undefined : v, ...(v === 'DIGITAL' ? { litOnly: false } : {}) })} options={[{ value: 'ANY', label: 'Any' }, { value: 'STATIC', label: 'Static' }, { value: 'DIGITAL', label: 'Digital' }]} />
      <T v="foot" semi color={c.ink3}>
        People passing each day
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: s[2] }}>
        {REACH_STEPS.map((n) => (
          <Chip key={n} label={n ? `${compact(n)}+` : 'Any'} on={brief.minReach === n} onPress={() => set({ minReach: n })} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', opacity: brief.format === 'DIGITAL' ? 0.5 : 1 }}>
        <View style={{ flex: 1 }}>
          <T>Lit boards only</T>
          <T v="foot" color={c.ink3}>
            {brief.format === 'DIGITAL' ? 'Digital screens are always lit' : 'Front-lit or back-lit static boards'}
          </T>
        </View>
        <Switch value={brief.litOnly && brief.format !== 'DIGITAL'} disabled={brief.format === 'DIGITAL'} onValueChange={(v) => set({ litOnly: v })} trackColor={{ true: c.accent, false: c.sunken }} thumbColor="#fff" />
      </View>
      <T v="t2" style={{ marginTop: s[4] }}>
        What is your budget?
      </T>
      <T color={c.ink3}>The most you want to spend on the whole campaign, with the platform fee and GST. Optional.</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: s[3], height: 52, paddingHorizontal: s[4], borderRadius: r.lg, backgroundColor: c.sunken }}>
        <Icon name="rupee" size={18} color={c.ink3} />
        <TextInput value={text ? Number(text).toLocaleString('en-IN') : ''} onChangeText={change} keyboardType="number-pad" placeholder="No limit" placeholderTextColor={c.ink3} accessibilityLabel="Total budget in rupees" style={{ flex: 1, height: '100%', color: c.ink, fontFamily: 'Inter_400Regular', fontSize: 16 }} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: s[2] }}>
        {BUDGETS.map((n) => (
          <Chip key={n} label={formatMoney(inr(n))} on={text === String(n)} onPress={() => change(text === String(n) ? '' : String(n))} />
        ))}
      </View>
    </>
  );
}

function Review({ brief, chosen, over, name, setName, toggle, error, busy, onSave, goBoards }: { brief: Brief; chosen: typeof LIVE_BOARDS; over: number; name?: string; setName: (n: string) => void; toggle: (id: string) => void; error?: string; busy: boolean; onSave: () => void; goBoards: () => void }) {
  const { c } = useTheme();
  const price = priceBreakdown(chosen.map((b, i) => ({ id: `r${i}`, boardId: b.id, periods: 1, periodDays: brief.days, services: {} })));
  const sum = (k: string) => price.lines.filter((l) => l.kind === k).reduce((a, l) => a + l.amount, 0);
  return (
    <>
      <T v="t2">Name your campaign</T>
      <T color={c.ink3}>You can change it later, from the campaign or your dashboard.</T>
      <TextInput value={name ?? suggestedName(brief)} onChangeText={setName} maxLength={CAMPAIGN_NAME_MAX} onFocus={() => {}} selectTextOnFocus placeholderTextColor={c.ink3} accessibilityLabel="Campaign name" style={{ height: 52, borderRadius: r.lg, paddingHorizontal: s[4], backgroundColor: c.sunken, color: c.ink, fontFamily: 'Inter_400Regular', fontSize: 16 }} />
      <T v="t3" style={{ marginTop: s[3] }}>
        {plural(chosen.length, 'board')}
      </T>
      <T v="foot" color={c.ink3}>
        {fmtDateDow(brief.start)} to {fmtDate(addDays(brief.start, brief.days - 1))} · {runLabel(brief.days)}. Rent for the run is shown for each board.
      </T>
      <Card pad={s[3]}>
        {chosen.map((b, i) => (
          <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: s[3], paddingVertical: s[3], borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
            <BoardPhoto board={b} style={{ width: 64, aspectRatio: 4 / 3, borderRadius: r.md }} />
            <View style={{ flex: 1 }}>
              <T semi numberOfLines={2}>
                {b.name}
              </T>
              <T v="foot" color={c.ink3} numberOfLines={1}>
                {b.locality} · {sizeText(b)} · {litText(b)}
              </T>
              <T semi style={{ marginTop: s[1] }}>
                {formatMoney(boardRent(b, brief))}
              </T>
            </View>
            <Press onPress={() => (chosen.length === 1 ? goBoards() : toggle(b.id))} label={`Remove ${b.name}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={16} color={c.ink3} />
            </Press>
          </View>
        ))}
      </Card>
      <Card style={{ gap: s[3] }}>
        <Line label={`Rent · ${plural(chosen.length, 'board')}`} value={formatMoney(sum('RENT'))} />
        <Line label="Platform fee · 5% of the rent" value={formatMoney(sum('PLATFORM_FEE'))} mute />
        <Line label="GST" value={formatMoney(price.gst)} mute />
        <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: c.line2 }} />
        <Line label="Total to hold" value={formatMoney(price.total)} bold />
        {brief.budget !== undefined && (
          <T v="foot" color={over ? c.danger : c.ink3} semi={!!over}>
            {over ? `${formatMoney(over)} over your budget` : `Within your ${formatMoney(brief.budget)} budget`}
          </T>
        )}
      </Card>
      <Card style={{ backgroundColor: c.accentSoft, borderColor: 'transparent', gap: s[1] }}>
        <T v="callout">Artwork goes to each board separately</T>
        <T v="foot" color={c.ink2}>
          Boards come in different sizes, so each one needs its own file, and each owner approves their own. Nothing is due now. After an owner says yes, you add that board’s artwork from the campaign page.
        </T>
      </Card>
      {error && (
        <Card style={{ backgroundColor: c.accentSoft, borderColor: 'transparent' }}>
          <T v="callout" color={c.danger}>
            That did not go through
          </T>
          <T v="foot">{error}</T>
        </Card>
      )}
      <Button kind="ghost" title="Save as a draft" disabled={busy} onPress={onSave} />
      <T v="cap" color={c.ink3}>
        Payment is not live yet. Holding records your approval in the app; no money moves.
      </T>
    </>
  );
}

function Line({ label, value, mute, bold }: { label: string; value: string; mute?: boolean; bold?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: s[3] }}>
      <T v={bold ? 'callout' : 'body'} color={mute ? c.ink3 : c.ink} style={{ flex: 1 }}>
        {label}
      </T>
      <T v={bold ? 'callout' : 'body'}>{value}</T>
    </View>
  );
}

export { monthlyRent };
