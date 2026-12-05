import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

/** The Daylight tokens, the same roles as the web product: a pale canvas, white surfaces, near-black ink and one accent. */
export interface Colors {
  bg: string;
  sunken: string;
  surface: string;
  surface2: string;
  ink: string;
  ink2: string;
  ink3: string;
  line: string;
  line2: string;
  line3: string;
  accent: string;
  accentInk: string;
  accentSoft: string;
  danger: string;
  ok: string;
  warn: string;
  scrim: string;
  glass: string;
}

const light: Colors = {
  bg: '#f4f5f4',
  sunken: '#e4e7e5',
  surface: '#ffffff',
  surface2: '#f1f3f2',
  ink: '#121413',
  ink2: '#3a3e3c',
  ink3: '#5a615e',
  line: 'rgba(18,20,19,0.08)',
  line2: 'rgba(18,20,19,0.14)',
  line3: 'rgba(18,20,19,0.32)',
  accent: '#c2410c',
  accentInk: '#ffffff',
  accentSoft: 'rgba(194,65,12,0.10)',
  danger: '#b3261e',
  ok: '#0f7a47',
  warn: '#9a4b00',
  scrim: 'rgba(8,10,9,0.46)',
  glass: 'rgba(255,255,255,0.82)',
};
const dark: Colors = {
  bg: '#0e0f10',
  sunken: '#1a1b1d',
  surface: '#1a1b1d',
  surface2: '#242628',
  ink: '#f1f3f2',
  ink2: '#cfd3d1',
  ink3: '#9aa19e',
  line: 'rgba(255,255,255,0.07)',
  line2: 'rgba(255,255,255,0.12)',
  line3: 'rgba(255,255,255,0.28)',
  accent: '#fb923c',
  accentInk: '#1c0c04',
  accentSoft: 'rgba(251,146,60,0.14)',
  danger: '#ef6a60',
  ok: '#5fd28f',
  warn: '#f0a24b',
  scrim: 'rgba(0,0,0,0.6)',
  glass: 'rgba(26,27,29,0.82)',
};

/** Space on a 4 pt scale, radius and type steps, as in the web tokens. */
export const s = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 52 } as const;
export const r = { sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, pill: 999 } as const;
export const fs = { cap: 12, foot: 14, body: 16, t3: 20, t2: 24, t1: 32, hero: 40 } as const;
export const font = { regular: 'Inter_400Regular', semi: 'Inter_600SemiBold' } as const;

type Mode = 'system' | 'light' | 'dark';
interface Ctx {
  c: Colors;
  isDark: boolean;
  mode: Mode;
  setMode: (m: Mode) => void;
}
const ThemeCtx = createContext<Ctx>({ c: light, isDark: false, mode: 'system', setMode: () => {} });
const KEY = 'adsonly.theme';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<Mode>('system');
  useEffect(() => {
    void AsyncStorage.getItem(KEY).then((v) => (v === 'light' || v === 'dark') && setModeState(v));
  }, []);
  const setMode = useCallback((m: Mode) => {
    setModeState(m);
    void AsyncStorage.setItem(KEY, m);
  }, []);
  const isDark = mode === 'system' ? system === 'dark' : mode === 'dark';
  const value = useMemo(() => ({ c: isDark ? dark : light, isDark, mode, setMode }), [isDark, mode, setMode]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}
export const useTheme = (): Ctx => useContext(ThemeCtx);
