import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Appear } from '../../src/anim';
import { BoardCard, compact, litText, plural, sizeText } from '../../src/bits';
import { BoardMap } from '../../src/BoardMap';
import { Calendar } from '../../src/Calendar';
import type { Board } from '../../src/core/domain/types';
import { BOARD_BY_ID, monthlyRent, NICHE_LABEL, NICHES } from '../../src/core/data/boards';
import { isoOf } from '../../src/core/domain/dates';
import { activeFilterCount, cpm, dailyReach, defaultFilters, rank, type Filters } from '../../src/core/domain/explore';
import { LIVE_BOARDS } from '../../src/core/domain/listing';
import { formatMoney, inr } from '../../src/core/domain/money';
import { earliestGoLive } from '../../src/core/domain/timeline';
import { BoardPhoto, Button, Chip, Empty, Icon, Press, Segmented, Sheet, T, tap } from '../../src/ui';
import { useNow, useSaved } from '../../src/store';
import { r, s, useTheme } from '../../src/theme';

type Sort = 'match' | 'price' | 'reach' | 'cpm';
type Panel = 'search' | 'filters' | undefined;
const SORTS: { value: Sort; label: string }[] = [
  { value: 'match', label: 'Best match' },
  { value: 'price', label: 'Price, low to high' },
  { value: 'reach', label: 'Most people passing' },
  { value: 'cpm', label: 'Lowest cost per 1,000 people' },
];
const LOCALITIES = [...new Set(LIVE_BOARDS.map((b) => b.locality))].sort();
const PER_AREA = LIVE_BOARDS.reduce<Record<string, number>>((m, b) => ({ ...m, [b.locality]: (m[b.locality] ?? 0) + 1 }), {});
const AREAS = ['Nungambakkam', 'T. Nagar', 'Anna Nagar', 'Mylapore'].filter((l) => LOCALITIES.includes(l)).concat(LOCALITIES.filter((l) => !['Nungambakkam', 'T. Nagar', 'Anna Nagar', 'Mylapore'].includes(l)).sort((x, y) => PER_AREA[y] - PER_AREA[x])).slice(0, 4);
const BUDGETS = [30000, 50000, 75000, 100000, 150000];

/** Explore: a search pill and quick chips on top, boards as large photographs, and a map from one button. */
export default function Explore() {
  const { c } = useTheme();
  const inset = useSafeAreaInsets();
  const router = useRouter();
  const today = isoOf(useNow());
  const saved = useSaved();
  const [f, setF] = useState<Filters>(defaultFilters);
  const [draft, setDraft] = useState<Filters>(defaultFilters);
  const [sort, setSort] = useState<Sort>('match');
  const [draftSort, setDraftSort] = useState<Sort>('match');
  const [panel, setPanel] = useState<Panel>();
  const [map, setMap] = useState(false);
  const [picked, setPicked] = useState<string>();
  const lastPick = useRef(0); // a chip press also reaches the map's own press handler: that one must not clear the choice it just made

  const ranked = useMemo(() => rank(LIVE_BOARDS, f), [f]);
  const list = useMemo(() => {
    const rows = [...ranked];
    if (sort === 'price') rows.sort((a, b) => monthlyRent(a) - monthlyRent(b));
    if (sort === 'reach') rows.sort((a, b) => (dailyReach(b.reach) ?? 0) - (dailyReach(a.reach) ?? 0));
    if (sort === 'cpm') rows.sort((a, b) => (cpm(a) ?? Infinity) - (cpm(b) ?? Infinity));
    return rows;
  }, [ranked, sort]);
  const draftCount = useMemo(() => rank(LIVE_BOARDS, draft).length, [draft]);
  const n = activeFilterCount(f) + (sort !== 'match' ? 1 : 0);
  const edit = (p: Partial<Filters>) => setDraft((d) => ({ ...d, ...p }));
  const open = (p: Panel) => {
    if (p === 'filters') {
      setDraft(f);
      setDraftSort(sort);
    }
    setPanel(p);
  };
  const apply = () => {
    setF(draft);
    setSort(draftSort);
    setPanel(undefined);
  };
  const pickedBoard = picked ? BOARD_BY_ID[picked] : undefined;
  useEffect(() => {
    if (picked && !list.some((b) => b.id === picked)) setPicked(undefined);
  }, [list, picked]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingTop: inset.top + s[2], paddingBottom: s[3], gap: s[3], backgroundColor: c.bg, zIndex: 5 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: s[2], paddingHorizontal: s[4] }}>
          <Press onPress={() => open('search')} scale={0.985} label="Search an area or a board" style={{ flex: 1, height: 48, borderRadius: r.pill, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line2, paddingHorizontal: s[4], flexDirection: 'row', alignItems: 'center', gap: s[3], shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 6, shadowOffset: { width: 0, height: 1 }, elevation: 1 }}>
            <Icon name="search" size={18} />
            <T color={f.query ? c.ink : c.ink3} semi={!!f.query} numberOfLines={1} style={{ flex: 1 }}>
              {f.query || 'Search an area'}
            </T>
          </Press>
          <Press onPress={() => open('filters')} scale={0.94} label={n ? `Filters, ${n} on` : 'Filters'} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: n ? c.ink : c.surface, borderWidth: n ? 0 : 1, borderColor: c.line2, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="sliders" size={20} color={n ? c.bg : c.ink} />
            {n > 0 && (
              <View style={{ position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
                <T v="cap" semi color={c.accentInk} style={{ lineHeight: 16 }}>
                  {n}
                </T>
              </View>
            )}
          </Press>
        </View>
      </View>

      {!map ? (
        <FlatList
          data={list}
          keyExtractor={(b) => b.id}
          contentContainerStyle={{ paddingHorizontal: s[4], paddingBottom: 170, gap: s[6] }}
          initialNumToRender={4}
          windowSize={7}
          removeClippedSubviews
          ListHeaderComponent={
            <View style={{ gap: s[4], marginBottom: s[1] }}>
              <T v="t2" accessibilityRole="header">
                Boards around you
              </T>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -s[4] }} contentContainerStyle={{ paddingHorizontal: s[4], gap: s[2] }}>
                <AreaChip label="All areas" on={!f.query} onPress={() => setF((x) => ({ ...x, query: '' }))} />
                {AREAS.map((l) => (
                  <AreaChip key={l} label={l} on={f.query === l} onPress={() => setF((x) => ({ ...x, query: x.query === l ? '' : l }))} />
                ))}
              </ScrollView>
            </View>
          }
          ListEmptyComponent={
            <Empty icon="map-pin" title="No boards here." body="Even billboards need a neighbourhood. Clear a filter or search a wider area." action={<Button title="Clear filters" onPress={() => setF(defaultFilters)} />} />
          }
          renderItem={({ item, index }) => <BoardCard board={item} index={index} />}
        />
      ) : (
        <View style={{ flex: 1 }}>
          <BoardMap boards={list} selectedId={picked} savedIds={new Set(saved)} onSelect={(id) => { tap(); lastPick.current = Date.now(); setPicked(id); }} onBackground={() => { if (Date.now() - lastPick.current > 400) setPicked(undefined); }} />
          {pickedBoard && (
            <Appear key={pickedBoard.id} rise={20} duration={380} style={{ position: 'absolute', left: s[4], right: s[4], bottom: 150 }}>
              <PinCard board={pickedBoard} onOpen={() => router.push(`/board/${pickedBoard.id}`)} />
            </Appear>
          )}
        </View>
      )}

      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 98 + inset.bottom, alignItems: 'center', transform: [{ translateY: map && pickedBoard ? -300 : 0 }] }}>
        <Press onPress={() => { setMap((m) => !m); setPicked(undefined); }} label={map ? 'Show the list' : 'Show the map'} style={{ height: 48, paddingHorizontal: s[5], borderRadius: r.pill, backgroundColor: c.ink, flexDirection: 'row', alignItems: 'center', gap: s[2], shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}>
          <Icon name={map ? 'list' : 'map'} size={18} color={c.bg} />
          <T v="foot" semi color={c.bg}>
            {map ? 'List' : 'Map'}
          </T>
        </Press>
      </View>

      <SearchSheet open={panel === 'search'} onClose={() => setPanel(undefined)} value={f.query} onPick={(q) => { setF((x) => ({ ...x, query: q })); setPanel(undefined); }} />
      <Sheet
        open={panel === 'filters'}
        onClose={() => setPanel(undefined)}
        title="Filters"
        tall
        footer={
          <>
            <Button kind="ghost" title="Clear all" onPress={() => { setDraft(defaultFilters); setDraftSort('match'); }} style={{ flex: 1 }} />
            <Button title={`Show ${plural(draftCount, 'board')}`} onPress={apply} style={{ flex: 2 }} />
          </>
        }
      >
        <View style={{ gap: s[8] }}>
          <Group title="Pick your crowd" note="Based on places near the board. Not audience measurement.">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: s[2] }}>
              {NICHES.map((k) => (
                <Chip key={k} label={NICHE_LABEL[k]} on={draft.niches.includes(k)} onPress={() => edit({ niches: draft.niches.includes(k) ? draft.niches.filter((y) => y !== k) : [...draft.niches, k] })} />
              ))}
            </View>
          </Group>
          <Group title="Format">
            <Segmented value={draft.format ?? 'ANY'} onChange={(v) => edit({ format: v === 'ANY' ? undefined : v, ...(v === 'DIGITAL' ? { litOnly: false } : {}) })} options={[{ value: 'ANY', label: 'Any' }, { value: 'STATIC', label: 'Static' }, { value: 'DIGITAL', label: 'Digital' }]} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', opacity: draft.format === 'DIGITAL' ? 0.5 : 1, marginTop: s[2] }}>
              <View style={{ flex: 1 }}>
                <T>Lit boards only</T>
                <T v="foot" color={c.ink3}>
                  {draft.format === 'DIGITAL' ? 'Digital screens are always lit' : 'Front-lit or back-lit static boards'}
                </T>
              </View>
              <Switch value={draft.litOnly && draft.format !== 'DIGITAL'} disabled={draft.format === 'DIGITAL'} onValueChange={(v) => edit({ litOnly: v })} trackColor={{ true: c.accent, false: c.sunken }} thumbColor="#fff" />
            </View>
          </Group>
          <Group title="Budget" note="Rent for 30 days. The itemised total, with GST and the platform fee, comes before you hold anything.">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: s[2] }}>
              <Chip label="Any" on={draft.maxRent === undefined} onPress={() => edit({ maxRent: undefined })} />
              {BUDGETS.map((b) => (
                <Chip key={b} label={`Up to ${compact(b)}`} on={draft.maxRent === inr(b)} onPress={() => edit({ maxRent: draft.maxRent === inr(b) ? undefined : inr(b) })} />
              ))}
            </View>
          </Group>
          <Group title="Dates" note="Pick the first day. Only boards free for the whole run stay in the list.">
            <Segmented value={String(draft.days)} onChange={(v) => edit({ days: Number(v) as 7 | 30 })} options={[{ value: '30', label: '30 days' }, { value: '7', label: '7 days' }]} />
            <View style={{ marginTop: s[3] }}>
              <Calendar today={today} earliest={earliestGoLive(today, 'STATIC')} start={draft.start} days={draft.days} chosen={!!draft.start} single={(d) => edit({ start: d })} onRange={() => {}} />
            </View>
            {!!draft.start && (
              <Press onPress={() => edit({ start: undefined })} label="Any dates" style={{ minHeight: 44, justifyContent: 'center' }}>
                <T semi color={c.accent}>
                  Any dates
                </T>
              </Press>
            )}
          </Group>
          <Group title="Sort by">
            {SORTS.map((x) => (
              <Press key={x.value} onPress={() => setDraftSort(x.value)} role="radio" label={x.label} accessibilityState={{ checked: draftSort === x.value }} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: c.line }}>
                <T>{x.label}</T>
                {draftSort === x.value && <Icon name="check" size={18} color={c.accent} />}
              </Press>
            ))}
          </Group>
        </View>
      </Sheet>
    </View>
  );
}

/** The card for a board picked on the map, as on the web: the photo, the name, then the four facts a buyer compares on a two-by-two grid. Pressing it opens the board. */
function PinCard({ board: b, onOpen }: { board: Board; onOpen: () => void }) {
  const { c } = useTheme();
  const facts = [
    { icon: 'map-pin', label: 'Location', value: b.locality },
    { icon: 'maximize', label: 'Size', value: sizeText(b) },
    { icon: b.format === 'DIGITAL' ? 'monitor' : 'billboard', label: 'Type', value: `${b.format === 'DIGITAL' ? 'Digital' : 'Static'} · ${litText(b)}` },
    { icon: 'rupee', label: '30 days', value: formatMoney(monthlyRent(b)) },
  ];
  return (
    <Press onPress={onOpen} scale={0.985} haptic={false} label={`Open ${b.name}`} style={{ padding: s[3], borderRadius: r.xxl, backgroundColor: c.surface, gap: s[3], shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 }}>
      <BoardPhoto board={b} style={{ height: 128, borderRadius: r.xl }} />
      <T v="callout" numberOfLines={1} style={{ paddingHorizontal: s[1] }}>
        {b.name}
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: s[3], paddingHorizontal: s[1] }}>
        {facts.map((f) => (
          <View key={f.label} style={{ width: '50%', gap: 2, paddingRight: s[2] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon name={f.icon} size={14} color={c.ink3} />
              <T v="cap" color={c.ink3}>
                {f.label}
              </T>
            </View>
            <T v="foot" semi numberOfLines={1}>
              {f.value}
            </T>
          </View>
        ))}
      </View>
    </Press>
  );
}

function AreaChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Press onPress={onPress} scale={0.95} role="radio" label={label} accessibilityState={{ selected: on }} style={{ height: 40, paddingHorizontal: s[4], borderRadius: r.pill, backgroundColor: on ? c.ink : c.surface, borderWidth: 1, borderColor: on ? c.ink : c.line2, justifyContent: 'center' }}>
      <T v="foot" semi color={on ? c.bg : c.ink}>
        {label}
      </T>
    </Press>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: s[3] }}>
      <T v="callout">{title}</T>
      {children}
      {!!note && (
        <T v="cap" color={c.ink3}>
          {note}
        </T>
      )}
    </View>
  );
}

function SearchSheet({ open, onClose, value, onPick }: { open: boolean; onClose: () => void; value: string; onPick: (q: string) => void }) {
  const { c } = useTheme();
  const [q, setQ] = useState(value);
  useEffect(() => {
    if (open) setQ(value);
  }, [open, value]);
  const needle = q.trim().toLowerCase();
  const areas = LOCALITIES.filter((l) => !needle || l.toLowerCase().includes(needle)).slice(0, 8);
  const boards = needle ? LIVE_BOARDS.filter((b) => b.name.toLowerCase().includes(needle)).slice(0, 4) : [];
  const Row = ({ icon, label, note, pick }: { icon: string; label: string; note?: string; pick: string }) => (
    <Press onPress={() => onPick(pick)} haptic={false} label={label} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: s[3], borderBottomWidth: 1, borderBottomColor: c.line }}>
      <Icon name={icon} size={18} color={c.ink3} />
      <T style={{ flex: 1 }} numberOfLines={1}>
        {label}
      </T>
      {note && (
        <T v="foot" color={c.ink3}>
          {note}
        </T>
      )}
    </Press>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Search" tall>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: s[3], height: 52, paddingHorizontal: s[4], borderRadius: r.lg, backgroundColor: c.sunken }}>
        <Icon name="search" size={18} color={c.ink3} />
        <TextInput autoFocus value={q} onChangeText={setQ} onSubmitEditing={() => onPick(q.trim())} returnKeyType="search" placeholder="An area or a board…" placeholderTextColor={c.ink3} autoCorrect={false} style={{ flex: 1, height: '100%', color: c.ink, fontFamily: 'Inter_400Regular', fontSize: 16 }} accessibilityLabel="Search an area or a board" />
      </View>
      <T v="foot" semi color={c.ink3} style={{ marginTop: s[5], marginBottom: s[1] }}>
        {needle ? 'Areas' : 'Popular areas'}
      </T>
      {areas.length === 0 && <T color={c.ink3} style={{ paddingVertical: s[4] }}>No area matches “{q}”.</T>}
      {areas.map((l) => (
        <Row key={l} icon="map-pin" label={l} note={plural(PER_AREA[l], 'board')} pick={l} />
      ))}
      {boards.length > 0 && (
        <>
          <T v="foot" semi color={c.ink3} style={{ marginTop: s[5], marginBottom: s[1] }}>
            Boards
          </T>
          {boards.map((b) => (
            <Row key={b.id} icon="billboard" label={b.name} pick={b.name} />
          ))}
        </>
      )}
      {!!value && (
        <Press onPress={() => onPick('')} label="Clear search" style={{ minHeight: 44, justifyContent: 'center', marginTop: s[3] }}>
          <T semi color={c.accent}>
            Clear search
          </T>
        </Press>
      )}
    </Sheet>
  );
}
