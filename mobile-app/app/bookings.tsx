import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { boardOf, campaignHref, needsYou, nextLine, TAB_LABEL, TAB_OF, useBookingRows, type Tab } from '../src/bookings';
import { UNACCEPTED } from '../src/core/domain/engine';
import { PLACEMENT_LABEL, placementDates } from '../src/labels';
import { actions } from '../src/api/actions';
import { useNow } from '../src/store';
import { r, s, useTheme } from '../src/theme';
import { Button, Card, Chip, Empty, Icon, Press, T } from '../src/ui';

type View_ = 'all' | Tab;

/** Where every booking stands: three numbers, what needs you, and the full list you can filter. */
export default function Bookings() {
  const { c } = useTheme();
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const now = useNow();
  const rows = useBookingRows();
  const [view, setView] = useState<View_>('all');
  const by = (t: Tab) => rows.filter((x) => TAB_OF[x.p.state] === t);
  const counts: Record<Tab, number> = { artwork: by('artwork').length, approval: by('approval').length, live: by('live').length, completed: by('completed').length };
  const todo = rows.filter(needsYou);
  const shown = view === 'all' ? rows : by(view);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top + s[2] }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: s[4], paddingBottom: 60, gap: s[5] }} showsVerticalScrollIndicator={false}>
        <Press onPress={() => router.back()} label="Back" style={{ alignSelf: 'flex-start', height: 36, paddingLeft: s[2], paddingRight: s[3] + 2, borderRadius: 18, backgroundColor: c.sunken, flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          <Icon name="chevron-left" size={18} color={c.ink2} />
          <T v="foot" color={c.ink2}>
            Back
          </T>
        </Press>
        <T v="t1">Bookings</T>
        <View style={{ flexDirection: 'row', gap: s[2] }}>
          {(['artwork', 'approval', 'live'] as Tab[]).map((t) => (
            <Press key={t} onPress={() => setView(t)} scale={0.97} label={`${TAB_LABEL[t]}, ${counts[t]}`} style={{ flex: 1, padding: s[4], borderRadius: r.xl, backgroundColor: c.surface, borderWidth: 1, borderColor: view === t ? c.accent : c.line2, gap: s[1] }}>
              <Icon name={t === 'artwork' ? 'image' : t === 'approval' ? 'clock' : 'eye'} size={20} color={c.accent} />
              <T v="t2" style={{ marginTop: s[2] }}>
                {counts[t]}
              </T>
              <T v="cap" color={c.ink3}>
                {TAB_LABEL[t]}
              </T>
            </Press>
          ))}
        </View>
        {todo.length > 0 && (
          <Card style={{ gap: s[3] }}>
            <T v="t3">Needs you</T>
            {todo.slice(0, 3).map((x) => (
              <Press key={x.p.id} onPress={() => router.push(campaignHref(x.c) as never)} label={boardOf(x.p).name} style={{ gap: 2 }}>
                <T semi>{boardOf(x.p).name}</T>
                <T v="foot" color={c.accent}>
                  {nextLine(x.c, x.p, now)}
                </T>
              </Press>
            ))}
          </Card>
        )}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: s[2] }} style={{ marginHorizontal: -s[4] }}>
          <View style={{ width: s[2] }} />
          <Chip label={`All ${rows.length}`} on={view === 'all'} onPress={() => setView('all')} />
          {(Object.keys(TAB_LABEL) as Tab[]).map((t) => (
            <Chip key={t} label={`${TAB_LABEL[t]} ${counts[t]}`} on={view === t} onPress={() => setView(t)} />
          ))}
          <View style={{ width: s[2] }} />
        </ScrollView>
        {shown.length === 0 ? (
          <Empty icon="billboard" title="No bookings here." body="Boards you book appear here, grouped by what they need." action={<Button title="Find boards" onPress={() => router.navigate('/')} />} />
        ) : (
          shown.map((x) => {
            const b = boardOf(x.p);
            const pl = PLACEMENT_LABEL[x.p.state];
            return (
              <Card key={x.p.id} pad={s[4]} style={{ gap: s[2] }}>
                <Press onPress={() => router.push(campaignHref(x.c) as never)} scale={0.985} label={`Open ${b.name}`} style={{ gap: 2 }}>
                  <T v="callout">{b.name}</T>
                  <T v="foot" color={c.ink3}>
                    {b.locality} · {placementDates(x.p)}
                  </T>
                  <View style={{ alignSelf: 'flex-start', marginTop: s[2], height: 28, paddingHorizontal: s[3], borderRadius: r.pill, backgroundColor: c.sunken, flexDirection: 'row', alignItems: 'center', gap: s[2] }}>
                    <Icon name={pl.icon === 'message' ? 'message-circle' : pl.icon} size={13} color={c.ink2} />
                    <T v="cap" semi>
                      {pl.label}
                    </T>
                  </View>
                  <T v="foot" color={needsYou(x) ? c.accent : c.ink3} style={{ marginTop: s[1] }}>
                    {nextLine(x.c, x.p, now)}
                  </T>
                </Press>
                {UNACCEPTED.includes(x.p.state) && (
                  <Button
                    small
                    kind="danger"
                    title="Cancel request"
                    style={{ alignSelf: 'flex-start' }}
                    onPress={() =>
                      Alert.alert('Cancel this request?', `${b.name}: the owner has not accepted it yet. ${x.c.payment.state === 'NONE' ? 'Nothing has been charged.' : 'Your hold on it is released.'}`, [
                        { text: 'Keep it', style: 'cancel' },
                        { text: 'Yes, cancel it', style: 'destructive', onPress: () => void actions.cancelPlacement(x.c.id, x.p.id) },
                      ])
                    }
                  />
                )}
              </Card>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}
