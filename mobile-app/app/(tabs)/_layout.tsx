import { Tabs, useRouter } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { needsYou, useBookingRows } from '../../src/bookings';
import { s, useTheme } from '../../src/theme';
import { Icon, Press, T, tap } from '../../src/ui';

const TABS: { name: string; label: string; icon: string }[] = [
  { name: 'index', label: 'Explore', icon: 'search' },
  { name: 'saved', label: 'Saved', icon: 'heart' },
  { name: 'campaigns', label: 'Campaigns', icon: 'layers' },
  { name: 'profile', label: 'Profile', icon: 'user' },
];

/** The bottom bar: a floating glass pill with an icon over a label. The tab you are on gets a soft orange wash. Bookings live under Profile. */
function TabBar({ state }: { state: { index: number; routes: { key: string; name: string }[] } }) {
  const router = useRouter();
  const { c, isDark } = useTheme();
  const inset = useSafeAreaInsets();
  const rows = useBookingRows();
  const todo = rows.filter(needsYou).length;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: s[4], paddingBottom: inset.bottom + s[2] }}>
      <View style={{ height: 64, borderRadius: 32, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: isDark ? 'rgba(26,27,29,0.96)' : 'rgba(255,255,255,0.96)', borderWidth: 1, borderColor: c.line2, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 10 }}>
        {state.routes.map((route, i) => {
          const t = TABS.find((x) => x.name === route.name);
          if (!t) return null;
          const on = state.index === i;
          const badge = t.name === 'profile' ? todo : 0;
          return (
            <Press
              key={route.key}
              haptic={false}
              scale={0.94}
              role="tab"
              label={badge ? `${t.label}, ${badge} need you` : t.label}
              accessibilityState={{ selected: on }}
              onPress={() => {
                if (!on) {
                  tap('light');
                  router.navigate((route.name === 'index' ? '/' : '/' + route.name) as never);
                }
              }}
              style={{ flex: 1, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: on ? c.accentSoft : 'transparent' }}
            >
              <View>
                <Icon name={t.icon} size={23} color={on ? c.accent : c.ink3} />
                {badge > 0 && (
                  <View style={{ position: 'absolute', top: -5, right: -9, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
                    <T v="cap" semi color={c.accentInk} style={{ lineHeight: 16 }}>
                      {badge > 9 ? '9+' : badge}
                    </T>
                  </View>
                )}
              </View>
              <T semi={on} color={on ? c.accent : c.ink3} style={{ fontSize: 10.5, lineHeight: 13 }} numberOfLines={1}>
                {t.label}
              </T>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { c } = useTheme();
  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <Tabs tabBar={(p) => <TabBar {...(p as any)} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}>
      {TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} />
      ))}
    </Tabs>
  );
}
