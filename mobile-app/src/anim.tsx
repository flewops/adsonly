import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

/** The one curve for entrances: a fast start that settles softly, no bounce. The video's decelerate curve. */
export const DECEL = Easing.bezier(0.23, 1, 0.32, 1);
/** Screen-to-screen motion: iOS's drawer curve for arrivals (quick to move, long to settle) and a standard in-out for the way back, which is shorter. */
export const SCREEN_IN = Easing.bezier(0.32, 0.72, 0, 1);
export const SCREEN_OUT = Easing.bezier(0.4, 0, 0.2, 1);

/**
 * A piece of a screen that rises in: it fades up from `rise` pixels below, `i` steps after the screen arrives, one after another.
 * Mount it again (change its key) to play it again.
 */
export function Appear({ children, i = 0, delay = 0, rise = 14, step = 70, duration = 520, style }: { children: ReactNode; i?: number; delay?: number; rise?: number; step?: number; duration?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration, delay: delay + i * step, easing: DECEL, useNativeDriver: true }).start();
  }, [v, i, delay, step, duration]);
  return <Animated.View style={[{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) }] }, style]}>{children}</Animated.View>;
}

/** A number that rolls to its new value instead of jumping: the total in the booking bar. */
export function useRolling(target: number, duration = 650): number {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const start = from.current;
    if (start === target) return;
    v.setValue(0);
    const id = v.addListener(({ value }) => {
      const now = Math.round(start + (target - start) * value);
      from.current = now;
      setShown(now);
    });
    Animated.timing(v, { toValue: 1, duration, easing: DECEL, useNativeDriver: false }).start(() => {
      from.current = target;
      setShown(target);
    });
    return () => v.removeListener(id);
  }, [target, duration, v]);
  return shown;
}

/** 0 to 1 over `duration` ms once `on` is true, and back again when it turns false. */
export function useToggle(on: boolean, duration = 280, native = true): Animated.Value {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: on ? 1 : 0, duration, easing: DECEL, useNativeDriver: native }).start();
  }, [on, v, duration, native]);
  return v;
}

/** Where the page has been scrolled to: `bottom` is the lowest point on screen, in content pixels; `top` is where the section container starts. */
export const ScrollCtx = createContext<{ bottom: number; top: number }>({ bottom: 99999, top: 0 });
const RevealedCtx = createContext(true);
/** True once the section this component sits in has come into view. */
export const useRevealed = () => useContext(RevealedCtx);

/**
 * A section that stays hidden until it scrolls into view, then rises in. Anything inside can read `useRevealed()` to start its own
 * motion (the bars of a chart growing) at the same moment.
 */
export function Reveal({ children, rise = 24, delay = 0, style }: { children: ReactNode; rise?: number; delay?: number; style?: StyleProp<ViewStyle> }) {
  const { bottom, top } = useContext(ScrollCtx);
  const [y, setY] = useState<number>();
  const [shown, setShown] = useState(false);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (shown || y === undefined || bottom < top + y + 56) return;
    setShown(true);
    Animated.timing(v, { toValue: 1, duration: 560, delay, easing: DECEL, useNativeDriver: true }).start();
  }, [bottom, top, y, shown, delay, v]);
  return (
    <RevealedCtx.Provider value={shown}>
      <Animated.View onLayout={(e) => setY(e.nativeEvent.layout.y)} style={[{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) }] }, style]}>
        {children}
      </Animated.View>
    </RevealedCtx.Provider>
  );
}

/** Marks a block whose children are revealed on their own: their positions count from this block, not from the page. */
export function Offset({ children }: { children: ReactNode }) {
  const { bottom, top } = useContext(ScrollCtx);
  const [y, setY] = useState(0);
  return (
    <ScrollCtx.Provider value={{ bottom, top: top + y }}>
      <Animated.View onLayout={(e) => setY(e.nativeEvent.layout.y)}>{children}</Animated.View>
    </ScrollCtx.Provider>
  );
}
