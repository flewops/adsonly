import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { needsYou, useBookingRows } from '../../src/bookings';
import { loadAccount } from '../../src/api/boot';
import { login, logout, register, useAuth } from '../../src/api/auth';
import { LIVE } from '../../src/api/config';
import { PhoneCheck } from '../../src/PhoneCheck';
import { resetWorld } from '../../src/store';
import { r, s, useTheme } from '../../src/theme';
import { Button, Card, Icon, Press, Segmented, T, tap } from '../../src/ui';

/** The account: who you are on this phone, how the app looks, and the way to start over. */
export default function Profile() {
  const { c, mode, setMode } = useTheme();
  const inset = useSafeAreaInsets();
  const router = useRouter();
  const auth = useAuth();
  const [signing, setSigning] = useState(false);
  const signIn = async (create: boolean) => {
    setSigning(true);
    try {
      if (await (create ? register() : login())) await loadAccount();
    } finally {
      setSigning(false);
    }
  };
  const todo = useBookingRows().filter(needsYou).length;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top + s[2] }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: s[4], paddingBottom: 150, gap: s[5] }} showsVerticalScrollIndicator={false}>
        <T v="t1">Profile</T>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: s[4] }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="user" size={28} color={c.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="callout">{!LIVE ? 'Advertiser' : auth.authenticated ? (auth.me?.name ?? 'Signed in') : 'Not signed in'}</T>
            <T v="foot" color={c.ink3}>
              {!LIVE ? 'Saved on this phone' : auth.authenticated ? `${auth.me?.accountType === 'owner' ? 'Board owner' : 'Advertiser'}${auth.me?.companyName ? ` · ${auth.me.companyName}` : ''}` : 'Sign in to book boards and keep your campaigns'}
            </T>
          </View>
        </Card>
        {LIVE && auth.authenticated && auth.me && auth.me.onboarded && auth.me.phoneRequired && !auth.me.phoneVerified && <PhoneCheck me={auth.me} />}
        {LIVE && (
          <View style={{ gap: s[3] }}>
            {auth.authenticated ? (
              <Button kind="ghost" title="Sign out" onPress={() => void logout()} />
            ) : (
              <>
                <Button title={signing ? 'Opening sign in' : 'Sign in'} disabled={signing} onPress={() => void signIn(false)} />
                <Button kind="ghost" title="Create an account" disabled={signing} onPress={() => void signIn(true)} />
              </>
            )}
          </View>
        )}
        <Press onPress={() => router.push('/bookings')} label="My bookings" style={{ minHeight: 60, borderRadius: r.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line2, flexDirection: 'row', alignItems: 'center', gap: s[3], paddingHorizontal: s[4] }}>
          <Icon name="billboard" size={20} color={c.accent} />
          <View style={{ flex: 1 }}>
            <T v="callout">My bookings</T>
            {todo > 0 && (
              <T v="foot" color={c.accent}>
                {todo} need{todo === 1 ? 's' : ''} you
              </T>
            )}
          </View>
          <Icon name="chevron-right" size={18} color={c.ink3} />
        </Press>
        <View style={{ gap: s[3] }}>
          <T v="callout">Appearance</T>
          <Segmented
            value={mode}
            onChange={(m) => {
              tap();
              setMode(m);
            }}
            options={[
              { value: 'system', label: 'Match phone' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </View>
        {!LIVE && <Press
          onPress={() =>
            Alert.alert('Start over?', 'This clears your campaigns, bookings and saved boards on this phone and brings back the sample data.', [
              { text: 'Keep them', style: 'cancel' },
              { text: 'Start over', style: 'destructive', onPress: () => resetWorld() },
            ])
          }
          label="Start over with sample data"
          style={{ minHeight: 56, borderRadius: r.lg, backgroundColor: c.sunken, flexDirection: 'row', alignItems: 'center', gap: s[3], paddingHorizontal: s[4] }}
        >
          <Icon name="refresh-cw" size={18} color={c.ink2} />
          <T>Start over with sample data</T>
        </Press>}
        <T v="foot" color={c.ink3} style={{ textAlign: 'center' }}>
          Payment is not live yet, so nothing here moves money.
        </T>
      </ScrollView>
    </View>
  );
}
