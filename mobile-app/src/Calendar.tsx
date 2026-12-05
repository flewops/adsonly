import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, View } from 'react-native';
import { DECEL } from './anim';
import { addDays, addMonths, dayOfMonth, daysInMonth, diffDays, dowOf, firstOfMonth, monthName } from './core/domain/dates';
import { dayStatus } from './core/domain/engine';
import { MAX_DAYS, MIN_DAYS } from './core/domain/pricing';
import type { Board, ISODate } from './core/domain/types';
import { Icon, Press, T, tap } from './ui';
import { s, useTheme } from './theme';

type Cell = 'AVAILABLE' | 'HELD' | 'BOOKED' | 'PAST' | 'SOON';
const LOCK = 6; // after a first day, the next six days cannot end the run
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ROW = 40;
const DOT = 34;

/**
 * One month at a time. The first press is the first day, the next later day is the last. Days that are past, too soon or taken
 * cannot be pressed. With a board, its own booked and held days are shown; without one (a campaign) only past and too-soon days are.
 *
 * As in the booking video: the first and last day are solid circles that grow in, the days between fill in one after another as
 * separate soft circles, and the month slides out and in when you change it.
 */
export function Calendar({ board, today, earliest, start, days, chosen, onRange, single, onAnchor }: { board?: Board; today: ISODate; earliest: ISODate; start?: ISODate; days: number; chosen: boolean; onRange: (start: ISODate, days: number) => void; single?: (d: ISODate) => void; onAnchor?: (a?: ISODate) => void }) {
  const { c } = useTheme();
  const [first, setFirst] = useState(() => firstOfMonth(start ?? earliest));
  const [anchor, setAnchor] = useState<ISODate | undefined>();
  const flip = useRef(new Animated.Value(1)).current;
  const dir = useRef(1);

  const status = (d: ISODate): Cell => {
    const st = board ? dayStatus(board, d, today) : d < today ? 'PAST' : 'AVAILABLE';
    return st === 'AVAILABLE' && d < earliest ? 'SOON' : st;
  };
  const reach = useMemo(() => {
    if (!anchor) return undefined;
    for (let i = 1; i <= MAX_DAYS; i++) if (status(addDays(anchor, i)) !== 'AVAILABLE') return addDays(anchor, i);
    return addDays(anchor, MAX_DAYS + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor, board, today, earliest]);

  const s0 = anchor ?? start;
  const end = s0 ? addDays(s0, anchor ? 1 : days) : undefined; // exclusive
  const press = (d: ISODate) => {
    tap();
    if (single) return single(d);
    if (anchor && diff(d, anchor) > LOCK) {
      onRange(anchor, Math.min(MAX_DAYS, diff(d, anchor) + 1));
      setAnchor(undefined);
      onAnchor?.(undefined);
    } else {
      onRange(d, MIN_DAYS);
      setAnchor(d);
      onAnchor?.(d);
    }
  };

  // Changing the month: the old one slides out the way you are going, the new one slides in from the other side.
  const go = (to: ISODate, d: 1 | -1) => {
    dir.current = d;
    Animated.timing(flip, { toValue: 0, duration: 130, easing: DECEL, useNativeDriver: true }).start(() => {
      setFirst(to);
      Animated.timing(flip, { toValue: 1, duration: 300, easing: DECEL, useNativeDriver: true }).start();
    });
  };
  const slide = {
    opacity: flip,
    transform: [{ translateX: flip.interpolate({ inputRange: [0, 1], outputRange: [-dir.current * 40, 0] }) }],
  };

  const lead = (dowOf(first) + 6) % 7; // Monday first
  const n = daysInMonth(first);
  const cells = Array.from({ length: 42 }, (_, i) => (i < lead || i >= lead + n ? undefined : addDays(first, i - lead)));
  const showRun = !!s0 && (chosen || !!anchor);

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 40 }}>
        <Animated.View style={slide}>
          <T style={{ fontSize: 17, lineHeight: 24, letterSpacing: -0.2, fontFamily: 'Inter_600SemiBold' }} accessibilityRole="header">
            {monthName(first)}
          </T>
        </Animated.View>
        <View style={{ flexDirection: 'row', gap: s[2] }}>
          <Press label="Previous month" onPress={() => go(addMonths(first, -1), -1)} disabled={first <= firstOfMonth(today)} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.line2 }}>
            <Icon name="chevron-left" size={18} />
          </Press>
          <Press label="Next month" onPress={() => go(addMonths(first, 1), 1)} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.line2 }}>
            <Icon name="chevron-right" size={18} />
          </Press>
        </View>
      </View>
      <View style={{ flexDirection: 'row', marginTop: s[3] }}>
        {WEEK.map((w) => (
          <View key={w} style={{ flex: 1, alignItems: 'center', height: 20, justifyContent: 'center' }}>
            <T style={{ fontSize: 12.5, lineHeight: 20, fontFamily: 'Inter_600SemiBold' }} color={c.ink3}>
              {w}
            </T>
          </View>
        ))}
      </View>
      <Animated.View style={[{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }, slide]}>
        {cells.map((d, i) => {
          if (!d) return <View key={i} style={{ width: `${100 / 7}%`, height: ROW }} />;
          const st = status(d);
          const off = anchor ? diff(d, anchor) : 0;
          const usable = st === 'AVAILABLE' && (!reach || off <= 0 || d < reach);
          const inRun = showRun && !!s0 && !!end && d >= s0 && d < end;
          const isStart = showRun && d === s0;
          const isEnd = showRun && !!end && d === addDays(end, -1);
          const edge = isStart || isEnd;
          const order = inRun && s0 ? diff(d, s0) : 0;
          const taken = st === 'BOOKED' || st === 'HELD';
          // the days right after a first day cannot end the run: shown faint until you pick a later last day
          const locked = !!anchor && off >= 1 && off <= LOCK && st === 'AVAILABLE' && !!reach && d < reach;
          return (
            <View key={d} style={{ width: `${100 / 7}%`, height: ROW, alignItems: 'center', justifyContent: 'center' }}>
              <Dot kind={edge ? 'edge' : inRun ? 'between' : undefined} order={order} />
              <Press onPress={() => press(d)} disabled={!usable} haptic={false} scale={0.9} label={d} style={{ width: DOT + 6, height: ROW, alignItems: 'center', justifyContent: 'center', position: 'absolute' }}>
                <View style={{ width: DOT, height: DOT, borderRadius: DOT / 2, alignItems: 'center', justifyContent: 'center', borderWidth: d === today && !edge ? 1 : 0, borderColor: c.line3, opacity: locked ? 0.32 : 1 }}>
                  <T style={{ fontSize: 15.5, lineHeight: 22, fontFamily: edge ? 'Inter_600SemiBold' : 'Inter_400Regular', textDecorationLine: taken ? 'line-through' : 'none' }} color={edge ? c.accentInk : usable ? c.ink : taken ? c.ink3 : c.line3}>
                    {dayOfMonth(d)}
                  </T>
                </View>
              </Press>
            </View>
          );
        })}
      </Animated.View>
    </View>
  );
}

/** The circle behind a day: solid for the first and last day, soft for the days between. It grows in (the days between one after another) and shrinks away. */
function Dot({ kind, order }: { kind?: 'edge' | 'between'; order: number }) {
  const { c } = useTheme();
  const v = useRef(new Animated.Value(kind ? 1 : 0)).current;
  const last = useRef(kind);
  const [shown, setShown] = useState(kind);
  useEffect(() => {
    if (last.current === kind) return;
    const entering = !!kind;
    last.current = kind;
    if (kind) setShown(kind);
    Animated.timing(v, { toValue: entering ? 1 : 0, duration: entering ? 360 : 140, delay: entering && kind === 'between' ? Math.min(order, 20) * 28 : 0, easing: DECEL, useNativeDriver: true }).start(({ finished }) => {
      if (finished && !entering) setShown(undefined);
    });
  }, [kind, order, v]);
  if (!shown) return null;
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: shown === 'edge' ? c.accent : c.accentSoft, opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }} />;
}

const diff = (a: ISODate, b: ISODate) => diffDays(a, b);
