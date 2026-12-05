import { Calendar, Camera, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Circle, Clock, Eye, Flag, Heart, Hospital, Image as ImageIcon, IndianRupee, Info, Landmark, Layers, List, Lock, Map as MapIcon, MapPin, Maximize, MessageCircle, Monitor, Navigation, Plus, Presentation, RefreshCw, School, Search, Share, ShieldCheck, ShoppingBag, SlidersHorizontal, Sun, TrainFront, TriangleAlert, Upload, User, Users, Utensils, Wrench, X, type LucideIcon } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Board } from './core/domain/types';
import { boardShot } from './photos';
import { font, fs, r, s, useTheme } from './theme';

// ---------- text ----------
type Variant = 'cap' | 'foot' | 'body' | 'callout' | 't3' | 't2' | 't1' | 'hero';
const V: Record<Variant, { size: number; line: number; semi?: boolean; track?: number }> = {
  cap: { size: fs.cap, line: 17 },
  foot: { size: fs.foot, line: 20 },
  body: { size: fs.body, line: 24 },
  callout: { size: fs.body, line: 24, semi: true },
  t3: { size: fs.t3, line: 26, semi: true, track: -0.1 },
  t2: { size: fs.t2, line: 30, semi: true, track: -0.2 },
  t1: { size: fs.t1, line: 38, semi: true, track: -0.4 },
  hero: { size: fs.hero, line: 46, semi: true, track: -0.8 },
};

export function T({ v = 'body', color, semi, style, ...p }: TextProps & { v?: Variant; color?: string; semi?: boolean }) {
  const { c } = useTheme();
  const d = V[v];
  return <Text {...p} style={[{ fontFamily: d.semi || semi ? font.semi : font.regular, fontSize: d.size, lineHeight: d.line, letterSpacing: d.track ?? 0, color: color ?? c.ink }, style]} />;
}

// ---------- icons ----------
// Every icon in the app is a Lucide icon (lucide.dev) and nothing else. Names are the app's own words; Lucide has no billboard, so a board on a stand stands in for it.
const ICONS: Record<string, LucideIcon> = {
  search: Search,
  sliders: SlidersHorizontal,
  heart: Heart,
  layers: Layers,
  user: User,
  users: Users,
  billboard: Presentation,
  monitor: Monitor,
  screen: Monitor,
  maximize: Maximize,
  frame: Maximize,
  sun: Sun,
  navigation: Navigation,
  shield: ShieldCheck,
  'shield-check': ShieldCheck,
  info: Info,
  clock: Clock,
  check: Check,
  x: X,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-up': ChevronUp,
  'chevron-down': ChevronDown,
  share: Share,
  map: MapIcon,
  list: List,
  'map-pin': MapPin,
  pin: MapPin,
  upload: Upload,
  tool: Wrench,
  image: ImageIcon,
  artwork: ImageIcon,
  eye: Eye,
  plus: Plus,
  'refresh-cw': RefreshCw,
  lock: Lock,
  alert: TriangleAlert,
  'alert-triangle': TriangleAlert,
  message: MessageCircle,
  'message-circle': MessageCircle,
  camera: Camera,
  flag: Flag,
  calendar: Calendar,
  school: School,
  utensils: Utensils,
  hospital: Hospital,
  bag: ShoppingBag,
  train: TrainFront,
  temple: Landmark,
  rupee: IndianRupee,
  approval: Clock,
};
export type IconName = string;
export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const { c } = useTheme();
  const Glyph = ICONS[name] ?? Circle;
  return <Glyph size={size} color={color ?? c.ink} strokeWidth={2} />;
}

export const tap = (strength: 'light' | 'medium' = 'light') => void Haptics.impactAsync(strength === 'light' ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

// ---------- press ----------
/** Every tappable thing answers on touch-down: it settles to 97% and springs back, with a light tap under the finger. */
export function Press({ onPress, style, children, scale = 0.97, haptic = true, disabled, label, role = 'button', hitSlop, ...rest }: { onPress?: () => void; style?: StyleProp<ViewStyle>; children: ReactNode; scale?: number; haptic?: boolean; disabled?: boolean; label?: string; role?: 'button' | 'link' | 'radio' | 'checkbox' | 'tab'; hitSlop?: number; accessibilityState?: object }) {
  const v = useRef(new Animated.Value(1)).current;
  const flat = StyleSheet.flatten(style) ?? {};
  const outerKeys = ['flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical', 'position', 'top', 'left', 'right', 'bottom'];
  const outer: Record<string, unknown> = {};
  for (const k of outerKeys) if (k in flat) outer[k] = (flat as Record<string, unknown>)[k];
  const to = (x: number, ms: number) => Animated.timing(v, { toValue: x, duration: ms, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start();
  return (
    <Pressable
      onPressIn={() => to(scale, 110)}
      onPressOut={() => to(1, 220)}
      onPress={() => {
        if (haptic) tap();
        onPress?.();
      }}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityLabel={label}
      hitSlop={hitSlop}
      style={outer as ViewStyle}
      {...rest}
    >
      <Animated.View style={[{ transform: [{ scale: v }], opacity: disabled ? 0.4 : 1 }, style, 'flex' in outer ? { flex: 1, alignSelf: 'stretch' } : 'width' in outer ? { alignSelf: 'stretch' } : null]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Button({ title, onPress, kind = 'primary', icon, disabled, style, small }: { title: string; onPress?: () => void; kind?: 'primary' | 'ghost' | 'ink' | 'danger'; icon?: IconName; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean }) {
  const { c } = useTheme();
  const bg = kind === 'primary' ? c.accent : kind === 'ink' ? c.ink : 'transparent';
  const fg = kind === 'primary' ? c.accentInk : kind === 'ink' ? c.bg : kind === 'danger' ? c.danger : c.ink;
  return (
    <Press onPress={onPress} disabled={disabled} label={title} style={[{ minHeight: small ? 40 : 52, paddingHorizontal: small ? s[4] : s[6], borderRadius: r.pill, backgroundColor: bg, borderWidth: kind === 'ghost' || kind === 'danger' ? StyleSheet.hairlineWidth * 2 : 0, borderColor: c.line3, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: s[2] }, style]}>
      {icon && <Icon name={icon} size={18} color={fg} />}
      <T v="callout" color={fg}>
        {title}
      </T>
    </Press>
  );
}

export function Chip({ label, on, onPress, icon, count }: { label: string; on?: boolean; onPress?: () => void; icon?: IconName; count?: number }) {
  const { c } = useTheme();
  return (
    <Press onPress={onPress} scale={0.95} role="checkbox" label={label} accessibilityState={{ checked: !!on }} style={{ height: 44, paddingHorizontal: s[4], borderRadius: r.pill, backgroundColor: on ? c.ink : c.surface, borderWidth: on ? 0 : 1, borderColor: c.line2, flexDirection: 'row', alignItems: 'center', gap: s[2] }}>
      {icon && <Icon name={icon} size={16} color={on ? c.bg : c.ink3} />}
      <T v="foot" semi color={on ? c.bg : c.ink}>
        {label}
      </T>
      {!!count && (
        <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, marginRight: -6 }}>
          <T v="cap" semi color={c.ink} style={{ lineHeight: 16 }}>
            {count}
          </T>
        </View>
      )}
    </Press>
  );
}

export function Segmented<V extends string>({ value, options, onChange }: { value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', padding: 4, borderRadius: r.lg, backgroundColor: c.sunken, gap: 2 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Press key={o.value} onPress={() => onChange(o.value)} scale={0.97} role="radio" label={o.label} accessibilityState={{ selected: on }} style={{ flex: 1, minHeight: 40, borderRadius: r.md, backgroundColor: on ? c.surface : 'transparent', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: on ? 0.08 : 0, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: on ? 1 : 0 }}>
            <T v="foot" semi color={on ? c.ink : c.ink3}>
              {o.label}
            </T>
          </Press>
        );
      })}
    </View>
  );
}

export function Card({ children, style, pad = s[5] }: { children: ReactNode; style?: StyleProp<ViewStyle>; pad?: number }) {
  const { c } = useTheme();
  return <View style={[{ backgroundColor: c.surface, borderRadius: r.xl, padding: pad, borderWidth: 1, borderColor: c.line2 }, style]}>{children}</View>;
}

export function Empty({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: s[3], paddingVertical: s[12], paddingHorizontal: s[6] }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.sunken, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={26} color={c.ink2} />
      </View>
      <T v="t3" style={{ textAlign: 'center' }}>
        {title}
      </T>
      <T color={c.ink3} style={{ textAlign: 'center' }}>
        {body}
      </T>
      {action}
    </View>
  );
}

// ---------- photo ----------
/** A board's photograph: always the real street picture, framed the way its slot says. */
export function BoardPhoto({ board, slot = 0, style, priority, fade = 180, bare, onLoad }: { board: Board; slot?: number; style?: StyleProp<ViewStyle>; priority?: boolean; fade?: number; bare?: boolean; onLoad?: () => void }) {
  const { c } = useTheme();
  const shot = boardShot(board.id, slot);
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: bare ? undefined : c.sunken }, style]}>
      <Image
        source={shot.zoom > 1 ? shot.source : shot.sm}
        contentFit="cover"
        contentPosition={shot.focus}
        transition={fade}
        onLoad={onLoad}
        priority={priority ? 'high' : 'normal'}
        recyclingKey={board.id + slot}
        accessibilityLabel={`${board.name}, photo`}
        style={{ width: '100%', height: '100%', transform: [{ scale: shot.zoom }, { rotate: shot.rotate }], transformOrigin: shot.origin }}
      />
    </View>
  );
}

// ---------- sheet ----------
const DRAWER = Easing.bezier(0.32, 0.72, 0, 1);

/**
 * The one bottom sheet. It rises on the drawer curve, follows the finger when dragged by its handle or title, and leaves on a
 * fling, a long enough pull, a tap on the dimmed screen or the back button.
 */
export function Sheet({ open, onClose, title, children, footer, tall, scroll = true }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; footer?: ReactNode; tall?: boolean; scroll?: boolean }) {
  const { c } = useTheme();
  const inset = useSafeAreaInsets();
  const [mounted, setMounted] = useState(open);
  const y = useRef(new Animated.Value(900)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const height = useRef(600);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (open) {
      setMounted(true);
      y.setValue(height.current);
      Animated.parallel([Animated.timing(y, { toValue: 0, duration: 380, easing: DRAWER, useNativeDriver: true }), Animated.timing(fade, { toValue: 1, duration: 320, easing: DRAWER, useNativeDriver: true })]).start();
    } else if (mounted) {
      Animated.parallel([Animated.timing(y, { toValue: height.current, duration: 300, easing: DRAWER, useNativeDriver: true }), Animated.timing(fade, { toValue: 0, duration: 260, useNativeDriver: true })]).start(() => setMounted(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,
      onPanResponderMove: (_, g) => {
        const dy = Math.max(0, g.dy);
        y.setValue(dy);
        fade.setValue(1 - Math.min(1, dy / height.current));
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > height.current * 0.3 || g.vy > 0.7) {
          tap();
          close.current();
        } else Animated.parallel([Animated.timing(y, { toValue: 0, duration: 280, easing: DRAWER, useNativeDriver: true }), Animated.timing(fade, { toValue: 1, duration: 200, useNativeDriver: true })]).start();
      },
    }),
  ).current;

  if (!mounted) return null;
  const Body = scroll ? ScrollView : View;
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim, opacity: fade }]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
        </Animated.View>
        <Animated.View
          onLayout={(e) => (height.current = e.nativeEvent.layout.height)}
          style={{ transform: [{ translateY: y }], backgroundColor: c.surface, borderTopLeftRadius: r.xxl, borderTopRightRadius: r.xxl, maxHeight: '92%', height: tall ? '92%' : undefined }}
        >
          <View {...pan.panHandlers} style={{ paddingTop: s[2], paddingHorizontal: s[4] }}>
            <View style={{ alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: c.line3, marginBottom: s[2] }} />
            <View style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <T v="t3">{title ?? ''}</T>
              <Press onPress={onClose} label="Close" style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.sunken, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="x" size={18} color={c.ink2} />
              </Press>
            </View>
          </View>
          <Body style={tall ? { flex: 1 } : undefined} contentContainerStyle={scroll ? { paddingHorizontal: s[4], paddingTop: s[2], paddingBottom: s[6] } : undefined} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {scroll ? children : <View style={{ paddingHorizontal: s[4], paddingBottom: s[6] }}>{children}</View>}
          </Body>
          {footer ? (
            <View style={{ flexDirection: 'row', gap: s[3], alignItems: 'center', paddingHorizontal: s[4], paddingTop: s[3], paddingBottom: s[3] + inset.bottom, borderTopWidth: 1, borderTopColor: c.line }}>{footer}</View>
          ) : (
            <View style={{ height: inset.bottom }} />
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

export const hair = StyleSheet.hairlineWidth;
export type { TextStyle };
