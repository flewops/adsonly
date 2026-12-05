import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Easing, FlatList, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Appear, DECEL, SCREEN_IN, SCREEN_OUT, Offset, Reveal, ScrollCtx, useRevealed } from '../../src/anim';
import { takeHeroFrom } from '../../src/heroTransition';
import { BoardCard, compact, Heart, litText, sizeText } from '../../src/bits';
import { AroundMap } from '../../src/AroundMap';
import { BOARD_BY_ID, monthlyRent } from '../../src/core/data/boards';
import { monthName } from '../../src/core/domain/dates';
import { demographics } from '../../src/core/domain/demographics';
import { dailyReach, nearestBoards } from '../../src/core/domain/explore';
import { listingGaps, LIVE_BOARDS } from '../../src/core/domain/listing';
import { formatMoney } from '../../src/core/domain/money';
import { font, r, s, useTheme } from '../../src/theme';
import { BoardPhoto, Button, Icon, Press, Segmented, T } from '../../src/ui';

export default function BoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const b = id ? BOARD_BY_ID[id] : undefined;
  if (!b) return <Missing />;
  return <Detail key={b.id} id={b.id} />;
}

function Missing() {
  const router = useRouter();
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: s[3], padding: s[6], backgroundColor: c.bg }}>
      <T v="t2">That board is not listed.</T>
      <T color={c.ink3} style={{ textAlign: 'center' }}>
        The link may be old. Every board you can book is on the map.
      </T>
      <Button title="Back to the map" onPress={() => router.replace('/')} />
    </View>
  );
}

function Detail({ id }: { id: string }) {
  const b = BOARD_BY_ID[id];
  const { c } = useTheme();
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const { width, height: winH } = useWindowDimensions();
  const [from] = useState(() => takeHeroFrom(id)); // set when you came from a card: its photo grows into this page, and shrinks back into the card on the way out
  const open = useRef(new Animated.Value(from ? 0 : 1)).current; // the photo's rectangle, card to hero: layout props, so it runs on the JS thread
  const veil = useRef(new Animated.Value(from ? 0 : 1)).current; // the page's own background, fading in over the list so the old screen dissolves instead of cutting
  const intro = useRef(new Animated.Value(0)).current; // everything else, on the native thread, so a busy JS thread cannot make it stutter
  const [landed, setLanded] = useState(!from);
  const [heroReady, setHeroReady] = useState(!from); // the real hero photo has loaded: only then does it take over from the travelling one
  const settled = !from || (landed && heroReady);
  const [ready, setReady] = useState(false); // the heavy lower sections mount once the photo has landed, so the transition has the thread to itself
  const leaving = useRef(false);
  const calm = useRef(false); // the system asks for less motion
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return;
      calm.current = reduce;
      if (reduce) {
        open.setValue(1);
        intro.setValue(1);
        veil.setValue(1);
        setLanded(true);
        return;
      }
      Animated.timing(intro, { toValue: 1, duration: 720, easing: SCREEN_IN, useNativeDriver: true }).start();
      if (from) {
        Animated.timing(veil, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
        Animated.timing(open, { toValue: 1, duration: 640, easing: SCREEN_IN, useNativeDriver: false }).start(({ finished }) => finished && setLanded(true));
      }
    });
    const t = setTimeout(() => setReady(true), from ? 720 : 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const close = () => {
    if (leaving.current) return;
    leaving.current = true;
    if (!from || calm.current) return router.back();
    setLanded(false); // the photo is the overlay again and flies back to its card; interrupting the entrance mid-way works too
    Animated.parallel([
      Animated.timing(intro, { toValue: 0, duration: 260, easing: SCREEN_OUT, useNativeDriver: true }),
      Animated.timing(veil, { toValue: 0, duration: 300, delay: 60, easing: SCREEN_OUT, useNativeDriver: true }),
      Animated.timing(open, { toValue: 0, duration: 360, easing: SCREEN_OUT, useNativeDriver: false }),
    ]).start(() => router.back());
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);
  const [bottom, setBottom] = useState(winH); // the lowest point scrolled into view, so sections rise in as they arrive
  const seen = useRef(winH);
  const scrollY = useRef(new Animated.Value(0)).current;
  const [shot, setShot] = useState(0);
  const [view, setView] = useState<'who' | 'how' | 'hours'>('who');
  const heroH = Math.min(width, 520);
  const gaps = listingGaps(b);
  const d = demographics(b);
  const reach = dailyReach(b.reach);
  const near = nearestBoards(b, LIVE_BOARDS, 4);
  const hourly = b.reach.status === 'ESTIMATE' ? b.reach.hourly : undefined;
  const peak = hourly ? hourly.indexOf(Math.max(...hourly)) : 0;
  const walkShare = b.reach.status === 'ESTIMATE' ? Math.round(b.reach.onFootShare * 100) : 0;

  const barOpacity = scrollY.interpolate({ inputRange: [heroH - 120, heroH - 70], outputRange: [0, 1], extrapolate: 'clamp' });
  const heroShift = scrollY.interpolate({ inputRange: [-200, 0, 600], outputRange: [-100, 0, 180], extrapolate: 'clamp' });
  const heroScale = scrollY.interpolate({ inputRange: [-200, 0], outputRange: [1.4, 1], extrapolate: 'clamp' });

  return (
    <View style={{ flex: 1 }}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, opacity: veil }]} />
      <Animated.ScrollView
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: true,
          listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
            const low = e.nativeEvent.contentOffset.y + winH;
            if (low > seen.current + 24) {
              seen.current = low;
              setBottom(low);
            }
          },
        })} scrollEventThrottle={16} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 + inset.bottom }}>
        <Animated.View style={{ height: heroH, overflow: 'hidden', opacity: settled ? 1 : 0, transform: [{ translateY: heroShift }, { scale: heroScale }] }}>
          <FlatList
            data={[0, 1, 2]}
            initialNumToRender={1}
            windowSize={3}
            keyExtractor={(x) => String(x)}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setShot(Math.round(e.nativeEvent.contentOffset.x / width))}
            renderItem={({ item }) => <BoardPhoto board={b} slot={item} priority={item === 0} fade={item === 0 ? 0 : 180} onLoad={item === 0 ? () => setHeroReady(true) : undefined} style={{ width, height: heroH }} />}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          />
          <View pointerEvents="none" style={{ position: 'absolute', bottom: s[10], alignSelf: 'center', flexDirection: 'row', gap: 6 }}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={{ width: i === shot ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === shot ? '#fff' : 'rgba(255,255,255,0.55)' }} />
            ))}
          </View>
        </Animated.View>

        <ScrollCtx.Provider value={{ bottom, top: heroH - s[6] }}>
        <Animated.View style={{ marginTop: -s[6], backgroundColor: c.bg, borderTopLeftRadius: r.xxl, borderTopRightRadius: r.xxl, paddingHorizontal: s[4], paddingTop: s[6], gap: s[8], opacity: intro.interpolate({ inputRange: [0.3, 0.8], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ translateY: intro.interpolate({ inputRange: [0.2, 1], outputRange: [40, 0], extrapolate: 'clamp' }) }] }}>
          <Appear delay={220} rise={16} style={{ gap: s[1] }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: s[2] }}>
              <T v="t2" style={{ flexShrink: 1 }}>
                {b.name}
              </T>
              {b.licence.state === 'CHECKED' && <Icon name="shield" size={22} color={c.accent} />}
            </View>
            <T color={c.ink3}>
              {b.locality}, {b.city}
            </T>
          </Appear>

          <Appear delay={220} i={1} rise={18} style={{ marginTop: -s[4] }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: s[3] }}>
              <Fact icon="maximize" label={sizeText(b)} />
              <Fact icon={b.format === 'DIGITAL' ? 'monitor' : 'billboard'} label={b.format === 'DIGITAL' ? 'Digital screen' : 'Static board'} />
              <Fact icon="sun" label={litText(b)} />
              <Fact icon="navigation" label={`Faces ${b.site.facing.split('-')[0].toLowerCase()}`} />
            </View>
          </Appear>

          {ready && (
          <>
          <Reveal>
          <Section title="Around the board">
            <AroundMap board={b} />
          </Section>
          </Reveal>

          <Offset>
            <Reveal>
              <T v="t3" style={{ marginBottom: s[3] }}>
                Who sees this board
              </T>
            </Reveal>
            {reach !== undefined && (
              <Reveal delay={60} style={{ alignSelf: 'flex-start' }}>
              <View style={{ alignSelf: 'flex-start', minWidth: 208, padding: s[4], borderRadius: r.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line2, marginBottom: s[3] }}>
                <Icon name="users" size={22} color={c.accent} />
                <T style={{ fontSize: 28, lineHeight: 32, letterSpacing: -0.6, fontFamily: font.semi, marginTop: s[3] }}>{compact(reach)}</T>
                <T v="foot" color={c.ink3}>
                  People pass each day
                </T>
              </View>
              </Reveal>
            )}
            <Reveal delay={100}>
            <View style={{ padding: s[4], borderRadius: r.xl, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line2, gap: s[4] }}>
              <Segmented value={view} onChange={setView} options={[{ value: 'who', label: 'Who' }, { value: 'how', label: 'How' }, { value: 'hours', label: 'Busy hours' }]} />
              {view === 'who' && (
                <View style={{ gap: s[4] }}>
                  <View style={{ flexDirection: 'row', gap: s[8] }}>
                    <Stat label="Men" value={`${100 - Math.round(d.female)}%`} />
                    <Stat label="Women" value={`${Math.round(d.female)}%`} />
                  </View>
                  <Bars rows={d.age.map((x) => ({ label: x.label, value: x.pct, text: `${x.pct}%` }))} />
                </View>
              )}
              {view === 'how' && (
                <View style={{ gap: s[4] }}>
                  <View style={{ flexDirection: 'row', gap: s[8] }}>
                    <Stat label="Walk" value={`${walkShare}%`} />
                    <Stat label="Ride or drive" value={`${100 - walkShare}%`} />
                  </View>
                  {hourly && <Bars rows={hourly.map((v, h) => ({ label: h % 6 === 0 ? String(h) : '', value: v, text: compact(v) }))} thin />}
                </View>
              )}
              {view === 'hours' && hourly && (
                <View style={{ gap: s[3] }}>
                  <T v="foot" color={c.ink3}>
                    Busiest around <T v="foot" semi>{clock(peak)} to {clock(peak + 1)}</T>
                  </T>
                  <Bars rows={hourly.map((v, h) => ({ label: h % 6 === 0 ? clock(h) : '', value: v, text: compact(v), hot: h === peak }))} thin />
                </View>
              )}
            </View>
            </Reveal>
            <Reveal delay={140} style={{ marginTop: s[3] }}>
            <View style={{ flexDirection: 'row', gap: s[3], alignItems: 'center', padding: s[3] + 1, borderRadius: r.lg, backgroundColor: 'rgba(11,92,173,0.08)', borderWidth: 1, borderColor: 'rgba(11,92,173,0.18)' }}>
              <Icon name="info" size={20} color="#0b5cad" />
              <View style={{ flex: 1 }}>
                <T v="foot" semi>
                  AI Analytics
                </T>
                <T v="foot" color={c.ink2}>
                  These are estimates, not exact counts.
                </T>
                {b.reach.status === 'ESTIMATE' && (
                  <T v="cap" color={c.ink3} style={{ marginTop: 2 }}>
                    {b.reach.source}, {monthName(b.reach.asOf)}
                  </T>
                )}
              </View>
            </View>
            </Reveal>
          </Offset>

          <Divider />

          <Reveal>
          <Section title="More boards nearby">
            <FlatList horizontal data={near} keyExtractor={(x) => x.board.id} showsHorizontalScrollIndicator={false} ItemSeparatorComponent={() => <View style={{ width: s[3] }} />} style={{ marginHorizontal: -s[4] }} contentContainerStyle={{ paddingHorizontal: s[4] }} renderItem={({ item }) => <View style={{ width: Math.min(260, width * 0.66) }}><BoardCard board={item.board} sub={`${item.km.toFixed(1)} km away`} onPress={() => router.replace(`/board/${item.board.id}`)} /></View>} />
          </Section>
          </Reveal>
          </>
          )}
        </Animated.View>
        </ScrollCtx.Provider>
      </Animated.ScrollView>

      {from && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            overflow: 'hidden',
            opacity: settled ? 0 : 1,
            left: open.interpolate({ inputRange: [0, 1], outputRange: [from.x, 0] }),
            top: open.interpolate({ inputRange: [0, 1], outputRange: [from.y, 0] }),
            width: open.interpolate({ inputRange: [0, 1], outputRange: [from.w, width] }),
            height: open.interpolate({ inputRange: [0, 1], outputRange: [from.h, heroH] }),
            borderRadius: open.interpolate({ inputRange: [0, 1], outputRange: [from.radius, 0] }),
          }}
        >
          <BoardPhoto board={b} slot={0} priority fade={0} bare style={{ flex: 1 }} />
          {/* the sheet's rounded lip rides on the photo's bottom edge, so it is there the whole way and the hand-over to the real page changes nothing */}
          <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: s[6], borderTopLeftRadius: r.xxl, borderTopRightRadius: r.xxl, backgroundColor: c.bg, opacity: open.interpolate({ inputRange: [0.5, 0.9], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ translateY: open.interpolate({ inputRange: [0.5, 1], outputRange: [s[6], 0], extrapolate: 'clamp' }) }] }} />
        </Animated.View>
      )}

      <Animated.View pointerEvents="box-none" style={{ opacity: intro.interpolate({ inputRange: [0.6, 0.92], outputRange: [0, 1], extrapolate: 'clamp' }), position: 'absolute', top: 0, left: 0, right: 0, paddingTop: inset.top + s[2], paddingHorizontal: s[4], height: inset.top + 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: barOpacity, backgroundColor: c.bg, borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: c.line2 }]}>
        </Animated.View>
        <GlassButton icon="chevron-left" label="Back" onPress={close} />
        <Animated.View pointerEvents="none" style={{ flex: 1, opacity: barOpacity, paddingHorizontal: s[3] }}>
          <T v="callout" numberOfLines={1} style={{ textAlign: 'center' }}>
            {b.name}
          </T>
        </Animated.View>
        <View style={{ flexDirection: 'row', gap: s[2] }}>
          <GlassButton icon="share" label="Share" onPress={() => void Share.share({ message: `${b.name}, ${b.locality}. ${formatMoney(monthlyRent(b))} for 30 days on Adsonly.` })} />
          <Heart board={b} />
        </View>
      </Animated.View>

      <Animated.View style={{ opacity: intro.interpolate({ inputRange: [0.4, 0.85], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ translateY: intro.interpolate({ inputRange: [0.3, 1], outputRange: [48, 0], extrapolate: 'clamp' }) }], position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: s[4], paddingTop: s[3], paddingBottom: s[3] + inset.bottom, backgroundColor: c.bg, borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: c.line2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: s[4] }}>
        {gaps.length ? (
          <View style={{ flex: 1 }}>
            <T v="callout">Not open for booking yet</T>
            <T v="foot" color={c.ink3}>
              Missing {gaps.join(', ')}.
            </T>
          </View>
        ) : (
          <>
            <View style={{ flexShrink: 1 }}>
              <T style={{ fontSize: 24, lineHeight: 28, letterSpacing: -0.5, fontFamily: font.semi }}>{formatMoney(monthlyRent(b))}</T>
              <T v="foot" color={c.ink3}>
                / 30 days
              </T>
            </View>
            <Button title="Choose dates" style={{ width: 176 }} onPress={() => router.push({ pathname: '/book/[id]', params: { id: b.id } })} />
          </>
        )}
      </Animated.View>
    </View>
  );
}

const clock = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h % 24 < 12 ? 'am' : 'pm'}`;

/** A thin rule between blocks of the page; the page's own gap puts the same space above and below it. */
function Divider() {
  const { c } = useTheme();
  return <View style={{ height: 1, backgroundColor: c.line2 }} />;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View>
      <T v="t3" style={{ marginBottom: s[3] }}>
        {title}
      </T>
      {children}
    </View>
  );
}
function Fact({ icon, label }: { icon: string; label: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexBasis: '45%', flexGrow: 1, minHeight: 92, padding: s[4], borderRadius: r.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line2, justifyContent: 'space-between' }}>
      <Icon name={icon} size={22} color={c.accent} />
      <T v="callout">{label}</T>
    </View>
  );
}
function Stat({ label, value }: { label: string; value: string }) {
  const { c } = useTheme();
  return (
    <View>
      <T v="foot" color={c.ink3}>
        {label}
      </T>
      <T v="t2">{value}</T>
    </View>
  );
}
function Bars({ rows, thin }: { rows: { label: string; value: number; text: string; hot?: boolean }[]; thin?: boolean }) {
  const { c } = useTheme();
  const revealed = useRevealed();
  const max = Math.max(...rows.map((x) => x.value), 1);
  const top = rows.reduce((m, x, i) => (x.value > rows[m].value ? i : m), 0);
  const AREA = 132; // room for the bars and the chip above the tallest one
  const MAXBAR = 92;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: thin ? 2 : 8, height: AREA + 22 }}>
      {rows.map((x, i) => (
        <BarCol key={i} on={revealed} i={i} step={thin ? 14 : 55} h={Math.max(4, (x.value / max) * MAXBAR)} chip={x.hot || (!thin && i === top) ? x.text : undefined} color={i === top ? c.accent : c.line3} radius={thin ? 2 : 6} label={x.label} />
      ))}
    </View>
  );
}

/** One bar: it grows up from the baseline when its chart arrives, one after another, and the value chip lands last. */
function BarCol({ on, i, step, h, chip, color, radius, label }: { on: boolean; i: number; step: number; h: number; chip?: string; color: string; radius: number; label: string }) {
  const { c } = useTheme();
  const v = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) return;
    Animated.timing(v, { toValue: 1, duration: 620, delay: 120 + i * step, easing: DECEL, useNativeDriver: true }).start();
    if (chip) Animated.timing(pop, { toValue: 1, duration: 420, delay: 120 + i * step + 420, easing: DECEL, useNativeDriver: true }).start();
  }, [on, i, step, chip, v, pop]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
      {chip !== undefined && (
        <Animated.View style={{ position: 'absolute', bottom: 22 + h + 8, paddingHorizontal: 6, height: 20, borderRadius: 8, backgroundColor: c.ink, justifyContent: 'center', opacity: pop, transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }, { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }}>
          <T v="cap" semi color={c.bg} style={{ lineHeight: 16 }} numberOfLines={1}>
            {chip}
          </T>
        </Animated.View>
      )}
      <Animated.View style={{ width: '100%', height: h, borderRadius: radius, backgroundColor: color, transformOrigin: 'center bottom', transform: [{ scaleY: v }] }} />
      <T v="cap" color={c.ink3} style={{ height: 18, marginTop: 4, fontSize: 10 }} numberOfLines={1}>
        {label}
      </T>
    </View>
  );
}
function GlassButton({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Press onPress={onPress} label={label} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.glass, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={20} />
    </Press>
  );
}
