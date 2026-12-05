import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { setHeroFrom } from './heroTransition';
import { Animated, Easing, View } from 'react-native';
import { monthlyRent } from './core/data/boards';
import { formatMoney } from './core/domain/money';
import type { Board } from './core/domain/types';
import { fs, r, s, useTheme } from './theme';
import { BoardPhoto, Icon, Press, T, tap } from './ui';
import { toggleSaved, useSaved } from './store';

export const sizeText = (b: Board): string => `${b.sizeFt.w} × ${b.sizeFt.h} ft`;
export const litText = (b: Board): string => (b.format === 'DIGITAL' ? 'Self-lit' : b.lit === 'FRONT' ? 'Front-lit' : b.lit === 'BACK' ? 'Back-lit' : 'Not lit');
export const compact = (n: number): string => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}K` : String(n));
export const plural = (n: number, one: string): string => `${n} ${n === 1 ? one : `${one}s`}`;

/** The heart: it pops when you save, the way a like does. */
export function Heart({ board, glass = true, size = 44, onPhoto = false }: { board: Board; glass?: boolean; size?: number; onPhoto?: boolean }) {
  const { c } = useTheme();
  const saved = useSaved().includes(board.id);
  const pop = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (saved) Animated.sequence([Animated.timing(pop, { toValue: 1.25, duration: 130, easing: Easing.out(Easing.quad), useNativeDriver: true }), Animated.spring(pop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true })]).start();
  }, [saved, pop]);
  return (
    <Press onPress={() => { tap(saved ? 'light' : 'medium'); toggleSaved(board.id); }} haptic={false} label={saved ? `Remove ${board.name} from saved` : `Save ${board.name}`} role="checkbox" accessibilityState={{ checked: saved }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: onPhoto ? 'rgba(255,255,255,0.26)' : glass ? c.glass : c.sunken, borderWidth: onPhoto ? 1 : 0, borderColor: 'rgba(255,255,255,0.4)', alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <Icon name="heart" size={onPhoto ? 19 : 20} color={saved ? (onPhoto ? '#fff' : c.accent) : onPhoto ? '#fff' : c.ink} />
        {saved && <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }} />}
      </Animated.View>
    </Press>
  );
}

/** A listing: the photograph large, then its name, place, reach and price. */
export function BoardCard({ board: b, index = 0, onPress, rent, sub }: { board: Board; index?: number; onPress?: () => void; rent?: string; sub?: string }) {
  const { c } = useTheme();
  const router = useRouter();
  const rise = useRef(new Animated.Value(index < 6 ? 0 : 1)).current;
  const photo = useRef<{ measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void }>(null);
  useEffect(() => {
    if (index < 6) Animated.timing(rise, { toValue: 1, duration: 520, delay: index * 45, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start();
  }, [index, rise]);
  return (
    <Animated.View style={{ opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }}>
      <Press
        onPress={() => {
          const go = onPress ?? (() => router.push(`/board/${b.id}`));
          // remember where the photo is, so the board page can grow it from here (only for a plain open: a custom press replaces the page in place)
          if (onPress || !photo.current) return go();
          photo.current.measureInWindow((x, y, w, h) => {
            if (w > 0 && h > 0) setHeroFrom({ id: b.id, x, y, w, h, radius: r.xl + 4 });
            go();
          });
        }}
        scale={0.985} haptic={false} label={`${b.name}, ${formatMoney(monthlyRent(b))} for 30 days`}>
        <View ref={photo as never} collapsable={false} style={{ aspectRatio: 16 / 10, borderRadius: r.xl + 4, overflow: 'hidden' }}>
          <BoardPhoto board={b} priority={index < 2} style={{ flex: 1 }} />
        </View>
        <View style={{ paddingTop: s[3], paddingHorizontal: s[1], gap: 2 }}>
          <T v="callout" numberOfLines={1}>
            {b.name}
          </T>
          {!!sub && (
            <T v="foot" color={c.ink3} numberOfLines={1}>
              {sub}
            </T>
          )}
          <T v="callout" style={{ marginTop: s[1] }}>
            {rent ?? formatMoney(monthlyRent(b))}
            <T v="foot" color={c.ink3}>
              {rent ? '' : ' / 30 days'}
            </T>
          </T>
        </View>
      </Press>
      <View style={{ position: 'absolute', top: s[3], right: s[3] }}>
        <Heart board={b} onPhoto size={38} />
      </View>
    </Animated.View>
  );
}

export function SectionTitle({ children }: { children: string }) {
  return (
    <T v="t3" style={{ marginBottom: s[3] }}>
      {children}
    </T>
  );
}

export { fs, Image };
