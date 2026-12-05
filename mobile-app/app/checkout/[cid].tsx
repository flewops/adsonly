import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { boardOf } from '../../src/bookings';
import { litText, sizeText } from '../../src/bits';
import { BOARD_BY_ID } from '../../src/core/data/boards';
import { SLOT_RESERVATION_MINUTES } from '../../src/core/config/product';
import { fmtDateTime } from '../../src/core/domain/dates';
import { campaignPrice } from '../../src/core/domain/engine';
import { formatMoney } from '../../src/core/domain/money';
import { withSingleFee } from '../../src/core/domain/pricing';
import { placementDates } from '../../src/labels';
import { actions } from '../../src/api/actions';
import { useWorld } from '../../src/store';
import { r, s, useTheme } from '../../src/theme';
import { BoardPhoto, Button, Card, Icon, Press, T, tap } from '../../src/ui';

/** The last look before a hold: each board, one itemised total, and one button. */
export default function Checkout() {
  const { cid } = useLocalSearchParams<{ cid: string }>();
  const { c } = useTheme();
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const world = useWorld();
  const camp = cid ? world.campaigns[cid] : undefined;
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (camp && camp.payment.state !== 'NONE') router.replace(`/campaign/${camp.id}`);
  }, [camp, router]);

  if (!camp)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: s[3], padding: s[6], backgroundColor: c.bg }}>
        <T v="t2">This booking is no longer here.</T>
        <T color={c.ink3} style={{ textAlign: 'center' }}>
          It may have been cancelled.
        </T>
        <Button title="Back to the map" onPress={() => router.replace('/')} />
      </View>
    );

  const price = campaignPrice(camp);
  const needsReserve = camp.placements.filter((p) => BOARD_BY_ID[p.boardId].certainty === 'BOOKABLE_NOW' && p.state === 'DRAFT');
  const reserved = camp.placements.filter((p) => p.state === 'RESERVED');
  const submit = async () => {
    setBusy(true);
    setError(undefined);
    const res = await actions.authorise(camp.id);
    setBusy(false);
    if (!res.ok) setError(res.error);
    else {
      tap('medium');
      router.replace(`/campaign/${camp.id}`);
    }
  };
  const again = async () => {
    for (const p of needsReserve) {
      const res = await actions.reserve(camp.id, p.id);
      if (!res.ok) setError(res.error);
    }
  };
  const cancel = () =>
    Alert.alert('Cancel this booking?', 'Your slot is released. Nothing has been charged.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Cancel booking',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            for (const p of [...camp.placements]) await actions.removeDraft(camp.id, p.id);
            router.replace('/');
          })();
        },
      },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top }}>
      <View style={{ paddingHorizontal: s[4], paddingTop: s[2], flexDirection: 'row', alignItems: 'center', gap: s[3] }}>
        <Press onPress={() => router.back()} label="Back" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line2, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-left" size={22} />
        </Press>
        <T v="callout">Review and hold</T>
      </View>
      <ScrollView contentContainerStyle={{ padding: s[4], paddingBottom: 160, gap: s[4] }} showsVerticalScrollIndicator={false}>
        <T v="t2">Your {camp.placements.length === 1 ? 'booking' : 'boards'}</T>
        {camp.placements.map((p) => {
          const b = boardOf(p);
          return (
            <Card key={p.id} pad={s[3]} style={{ flexDirection: 'row', gap: s[3], alignItems: 'center' }}>
              <BoardPhoto board={b} style={{ width: 88, aspectRatio: 4 / 3, borderRadius: r.md }} />
              <View style={{ flex: 1 }}>
                <T v="callout" numberOfLines={1}>
                  {b.name}
                </T>
                <T v="foot" color={c.ink3} numberOfLines={1}>
                  {b.locality} · {sizeText(b)} · {litText(b)}
                </T>
                <T v="foot" semi>
                  {placementDates(p)}
                </T>
              </View>
            </Card>
          );
        })}
        <Card style={{ gap: s[3] }}>
          <T v="foot" color={c.ink3}>
            Total to hold
          </T>
          <T v="t1">{formatMoney(price.total)}</T>
          <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: c.line2 }} />
          {withSingleFee(price.lines).map((l) => (
            <View key={l.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: s[3] }}>
              <T style={{ flex: 1 }} color={l.kind === 'GST' || l.kind === 'PLATFORM_FEE' ? c.ink3 : c.ink}>
                {l.label}
                {camp.placements.length > 1 && l.boardName ? `  ·  ${l.boardName}` : ''}
              </T>
              <T>{formatMoney(l.amount)}</T>
            </View>
          ))}
          <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: c.line2 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T v="callout">Total</T>
            <T v="callout">{formatMoney(price.total)}</T>
          </View>
        </Card>
        {needsReserve.length > 0 ? (
          <Card style={{ backgroundColor: c.accentSoft, borderColor: 'transparent', gap: s[2] }}>
            <T v="callout">Your {SLOT_RESERVATION_MINUTES}-minute reservation ended</T>
            <T v="foot" color={c.ink2}>
              Reserve the slot again to continue.
            </T>
            <Button small kind="ghost" title="Reserve again" onPress={again} style={{ alignSelf: 'flex-start' }} />
          </Card>
        ) : (
          reserved.length > 0 && (
            <View style={{ flexDirection: 'row', gap: s[2], alignItems: 'center' }}>
              <Icon name="clock" size={14} color={c.ink3} />
              <T v="foot" color={c.ink3}>
                Your slot is reserved until {fmtDateTime(Math.min(...reserved.map((p) => p.reservedUntil ?? Infinity)))}.
              </T>
            </View>
          )
        )}
        {error && (
          <Card style={{ backgroundColor: c.accentSoft, borderColor: 'transparent' }}>
            <T v="callout" color={c.danger}>
              That did not go through
            </T>
            <T v="foot">{error}</T>
          </Card>
        )}
        <T v="cap" color={c.ink3}>
          Payment is not live yet. Holding here records your approval in the app; no money moves.
        </T>
        <Press onPress={cancel} label="Cancel and release the slot" style={{ minHeight: 44, justifyContent: 'center' }}>
          <T semi color={c.ink2} style={{ textDecorationLine: 'underline' }}>
            Cancel and release the slot
          </T>
        </Press>
      </ScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: s[4], paddingBottom: s[3] + inset.bottom, backgroundColor: c.bg, borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: c.line2, flexDirection: 'row', alignItems: 'center', gap: s[4] }}>
        <View>
          <T v="foot" color={c.ink3}>
            {error ? 'That did not go through' : 'Total to hold'}
          </T>
          <T v="t3">{formatMoney(price.total)}</T>
        </View>
        <Button style={{ flex: 1 }} title={busy ? 'Holding…' : error ? 'Try again' : 'Hold'} disabled={busy || needsReserve.length > 0} onPress={submit} />
      </View>
    </View>
  );
}
