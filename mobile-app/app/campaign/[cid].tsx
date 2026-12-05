import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { boardOf, nextLine } from '../../src/bookings';
import { litText, sizeText } from '../../src/bits';
import { CAMPAIGN_NAME_MAX, campaignPrice, campaignStatus } from '../../src/core/domain/engine';
import { formatMoney } from '../../src/core/domain/money';
import { withSingleFee } from '../../src/core/domain/pricing';
import type { CampaignStatus, Placement } from '../../src/core/domain/types';
import { campaignLabel, nextAction, PLACEMENT_LABEL, placementDates } from '../../src/labels';
import { actions } from '../../src/api/actions';
import { LIVE, PAYMENTS } from '../../src/api/config';
import { useNow, useWorld } from '../../src/store';
import { r, s, useTheme } from '../../src/theme';
import { BoardPhoto, Button, Card, Icon, Press, Sheet, T, tap } from '../../src/ui';

const STAGES = ['Confirm', 'Artwork', 'Live', 'Review', 'Settled'];
const STAGE_OF: Record<CampaignStatus, number> = { DRAFT: 0, ENQUIRY: 0, AWAITING_OWNER: 0, NEEDS_ATTENTION: 0, CONFIRMED: 1, LIVE: 2, IN_REVIEW: 3, DISPUTED: 3, COMPLETED: 4, CANCELLED: -1 };
const PAYMENT: Record<string, string> = { NONE: 'No hold yet', AUTHORISED: 'Held, not charged', CAPTURED_HELD: 'Captured and held', SETTLED: 'Settled', AUTH_RELEASED: 'Hold released', REFUND_PENDING: 'Refund pending', REFUNDED: 'Refunded' };

/** Where a campaign stands, what waits on whom, and what you can do about it. Each board has its own artwork. */
export default function CampaignScreen() {
  const { cid } = useLocalSearchParams<{ cid: string }>();
  const { c } = useTheme();
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const world = useWorld();
  const now = useNow();
  const camp = cid ? world.campaigns[cid] : undefined;
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string>();
  const [error, setError] = useState<string>();

  if (!camp)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: s[3], padding: s[6], backgroundColor: c.bg }}>
        <T v="t2">That campaign is not here.</T>
        <Button title="See my campaigns" onPress={() => router.replace('/campaigns')} />
      </View>
    );

  const status = campaignStatus(camp);
  const label = campaignLabel(camp);
  const price = campaignPrice(camp);
  const stage = STAGE_OF[status];
  const canCancel = !['LIVE', 'IN_REVIEW', 'DISPUTED', 'COMPLETED', 'CANCELLED'].includes(status) && !camp.placements.some((p) => ['LIVE', 'AWAITING_END_PROOF', 'IN_REVIEW', 'DISPUTED'].includes(p.state));
  const run = async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    const res = await fn();
    setError(res.ok ? undefined : res.error);
    return res.ok;
  };
  const pickArtwork = async (p: Placement) => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (res.canceled) return;
    tap('medium');
    const a = res.assets[0];
    void run(() => actions.artwork(camp.id, p.id, { uri: a.uri, name: a.fileName ?? 'artwork.jpg', type: a.mimeType ?? 'image/jpeg' }));
  };
  const save = async () => {
    const res = await actions.rename(camp.id, name);
    if (res.ok) setRenaming(false);
    else setNameError(res.error);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top }}>
      <View style={{ paddingHorizontal: s[4], paddingTop: s[2], flexDirection: 'row', alignItems: 'center', gap: s[3] }}>
        <Press onPress={() => (router.canGoBack() ? router.back() : router.replace('/campaigns'))} label="Back" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line2, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-left" size={22} />
        </Press>
        <T v="callout" numberOfLines={1} style={{ flex: 1 }}>
          {camp.name}
        </T>
        <Button small kind="ghost" title="Rename" onPress={() => { setName(camp.name); setNameError(undefined); setRenaming(true); }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: s[4], paddingBottom: 60 + inset.bottom, gap: s[4] }} showsVerticalScrollIndicator={false}>
        <Card style={{ gap: s[4] }}>
          <View style={{ flexDirection: 'row', gap: s[4], alignItems: 'center' }}>
            <View style={{ width: 56, height: 56, borderRadius: r.lg, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={label.icon === 'eye' ? 'eye' : label.icon === 'check' ? 'check' : label.icon === 'alert' ? 'alert' : 'clock'} size={26} color={c.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <T v="t2">{label.label}</T>
              <T color={c.ink3}>{nextAction(camp, now)}</T>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <T v="t1">{formatMoney(price.total)}</T>
            <T v="foot" color={c.ink3}>
              {LIVE && !PAYMENTS && ['AUTHORISED', 'CAPTURED_HELD', 'SETTLED'].includes(camp.payment.state) ? 'No payment taken yet' : PAYMENT[camp.payment.state]}
            </T>
          </View>
          {stage >= 0 && (
            <View style={{ gap: s[2] }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {STAGES.map((x, i) => (
                  <View key={x} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < stage ? c.ink : i === stage ? c.accent : c.line2 }} />
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {STAGES.map((x, i) => (
                  <T key={x} v="cap" semi={i === stage} color={i === stage ? c.ink : c.ink3} style={{ flex: 1 }} numberOfLines={1}>
                    {x}
                  </T>
                ))}
              </View>
            </View>
          )}
        </Card>

        {error && (
          <Card style={{ backgroundColor: c.accentSoft, borderColor: 'transparent' }}>
            <T v="callout" color={c.danger}>
              That did not work
            </T>
            <T v="foot">{error}</T>
          </Card>
        )}

        <T v="t3">{camp.placements.length > 1 ? 'Boards in this campaign' : 'Board'}</T>
        {camp.placements.map((p) => {
          const b = boardOf(p);
          const pl = PLACEMENT_LABEL[p.state];
          return (
            <Card key={p.id} pad={s[3]} style={{ gap: s[3] }}>
              <View style={{ flexDirection: 'row', gap: s[3] }}>
                <BoardPhoto board={b} style={{ width: 88, aspectRatio: 4 / 3, borderRadius: r.md }} />
                <View style={{ flex: 1, gap: 2 }}>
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
              </View>
              <View style={{ alignSelf: 'flex-start', height: 28, paddingHorizontal: s[3], borderRadius: r.pill, backgroundColor: c.sunken, flexDirection: 'row', alignItems: 'center', gap: s[2] }}>
                <Icon name={pl.icon === 'message' ? 'message-circle' : pl.icon} size={13} color={c.ink2} />
                <T v="cap" semi>
                  {pl.label}
                </T>
              </View>
              <T v="foot" color={c.ink3}>
                {nextLine(camp, p, now)}
              </T>
              {p.state === 'CREATIVE_PENDING' && !p.artwork?.submittedAt && (
                <View style={{ gap: s[2] }}>
                  {p.artwork?.changes && (
                    <View style={{ padding: s[3], borderRadius: r.md, backgroundColor: c.accentSoft }}>
                      <T v="foot" semi>
                        The owner asked for changes
                      </T>
                      <T v="foot">{p.artwork.changes}. Send the new file below.</T>
                    </View>
                  )}
                  <Button small icon="upload" title="Choose artwork" onPress={() => void pickArtwork(p)} style={{ alignSelf: 'flex-start' }} />
                  <T v="cap" color={c.ink3}>
                    Each board has its own file, and each owner approves their own.
                  </T>
                </View>
              )}
              {(p.state === 'DECLINED' || p.state === 'CHANGE_PROPOSED' || p.state === 'EXPIRED') && (
                <Button small kind="ghost" title="Drop this board" onPress={() => void run(() => actions.drop(camp.id, p.id))} style={{ alignSelf: 'flex-start' }} />
              )}
            </Card>
          );
        })}

        <Card style={{ gap: s[3] }}>
          <T v="t3">Total</T>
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

        {canCancel && (
          <Button
            kind="ghost"
            title="Cancel campaign"
            onPress={() =>
              Alert.alert('Cancel this campaign?', camp.payment.state === 'AUTHORISED' ? 'Your hold is released in full.' : 'Nothing has been charged.', [
                { text: 'Keep it', style: 'cancel' },
                { text: 'Yes, cancel', style: 'destructive', onPress: () => void run(() => actions.cancelCampaign(camp.id)) },
              ])
            }
          />
        )}
      </ScrollView>

      <Sheet
        open={renaming}
        onClose={() => setRenaming(false)}
        title="Rename campaign"
        footer={<Button title="Save" onPress={save} style={{ flex: 1 }} />}
      >
        <TextInput autoFocus value={name} onChangeText={(t) => { setName(t); setNameError(undefined); }} maxLength={CAMPAIGN_NAME_MAX} onSubmitEditing={save} returnKeyType="done" placeholderTextColor={c.ink3} accessibilityLabel="Campaign name" style={{ height: 52, borderRadius: r.lg, paddingHorizontal: s[4], backgroundColor: c.sunken, color: c.ink, fontFamily: 'Inter_400Regular', fontSize: 16, borderWidth: nameError ? 1 : 0, borderColor: c.danger }} />
        {nameError && (
          <T v="foot" color={c.danger} style={{ marginTop: s[2] }}>
            {nameError}
          </T>
        )}
      </Sheet>
    </View>
  );
}
