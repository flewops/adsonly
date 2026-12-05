import { Inter_400Regular, Inter_600SemiBold, useFonts } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { boot } from '../src/api/boot';
import { ThemeProvider, useTheme } from '../src/theme';

void SplashScreen.preventAutoHideAsync();

function Shell() {
  const { c, isDark } = useTheme();
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(c.bg);
  }, [c.bg]);
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="plan" />
        <Stack.Screen name="board/[id]" options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }} />
      </Stack>
    </>
  );
}

export default function Root() {
  const [fonts] = useFonts({ Inter_400Regular, Inter_600SemiBold });
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void boot().then(() => setReady(true));
  }, []);
  useEffect(() => {
    if (fonts && ready) void SplashScreen.hideAsync();
  }, [fonts, ready]);
  if (!fonts || !ready) return null;
  return (
    <>
      <SafeAreaProvider>
        <ThemeProvider>
          <Shell />
        </ThemeProvider>
      </SafeAreaProvider>
    </>
  );
}
