import { useRouter } from 'expo-router';
import { Alert, FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { campaignHref } from '../../src/bookings';
import { BOARD_BY_ID } from '../../src/core/data/boards';
import { fmtDate, addDays } from '../../src/core/domain/dates';
import { campaignPrice, campaignStatus, endDate } from '../../src/core/domain/engine';
import { formatMoney } from '../../src/core/domain/money';
import type { Campaign } from '../../src/core/domain/types';
import { campaignLabel } from '../../src/labels';
import { actions } from '../../src/api/actions';
import { useWorld } from '../../src/store';
import { r, s, useTheme } from '../../src/theme';
import { BoardPhoto, Button, Card, Empty, Icon, Press, T } from '../../src/ui';

const NOT_YET = ['DRAFT', 'RESERVED', 'ENQUIRY_SENT', 'QUOTE_RECEIVED', 'AWAITING_OWNER', 'DECLINED', 'CHANGE_PROPOSED', 'EXPIRED'];

/** Campaigns planned across several boards, each with its own name, boards and progress. */
export default function Campaigns() {
  const { c } = useTheme();
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const world = useWorld();
  const camps = world.order.map((id) => world.campaigns[id]).filter((x): x is Campaign => !!x && !!x.multi);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top + s[2] }}>
      <FlatList
        data={camps}
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ paddingHorizontal: s[4], paddingBottom: 150, gap: s[4], flexGrow: 1 }}
        ListHeaderComponent={
          <View style={{ gap: s[4], marginBottom: s[2] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <T v="t1">Campaigns</T>
            </View>
            <T color={c.ink3}>Boards you planned and book together. Single bookings are under Bookings.</T>
            <Button title="New campaign" icon="plus" onPress={() => router.push('/plan')} />
          </View>
        }
        ListEmptyComponent={<Empty icon="layers" title="No campaigns yet." body="Say what you need, pick from the boards that fit, and book them all at once." action={<Button title="Run a campaign" onPress={() => router.push('/plan')} />} />}
        renderItem={({ item }) => <CampaignCard camp={item} />}
      />
    </View>
  );
}

function CampaignCard({ camp }: { camp: Campaign }) {
  const { c } = useTheme();
  const router = useRouter();
  const live = camp.placements.filter((p) => p.state !== 'CANCELLED');
  const confirmed = live.filter((p) => !NOT_YET.includes(p.state)).length;
  const artwork = live.filter((p) => p.artwork?.submittedAt).length;
  const boards = live.map((p) => BOARD_BY_ID[p.boardId]);
  const start = live.reduce((m, p) => (m && m < p.start ? m : p.start), '');
  const end = live.reduce((m, p) => (m > endDate(p) ? m : endDate(p)), '');
  const label = campaignLabel(camp);
  const draft = campaignStatus(camp) === 'DRAFT' && camp.payment.state === 'NONE';
  return (
    <Card style={{ gap: s[3] }} pad={s[4]}>
      <Press onPress={() => router.push(campaignHref(camp) as never)} scale={0.985} label={`Open ${camp.name}`} style={{ gap: s[3] }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: s[3] }}>
          <T v="t3" style={{ flex: 1 }} numberOfLines={2}>
            {camp.name}
          </T>
          <View style={{ height: 28, paddingHorizontal: s[3], borderRadius: r.pill, backgroundColor: c.sunken, flexDirection: 'row', alignItems: 'center', gap: s[2] }}>
            <Icon name={label.icon === 'message' ? 'message-circle' : label.icon} size={13} color={c.ink2} />
            <T v="cap" semi>
              {label.label}
            </T>
          </View>
        </View>
        <T v="foot" color={c.ink3}>
          {live.length} {live.length === 1 ? 'board' : 'boards'}
          {start ? ` · ${fmtDate(start)} to ${fmtDate(addDays(end, -1))}` : ''}
          {live.length ? ` · ${formatMoney(campaignPrice(camp).total)}` : ''}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {boards.slice(0, 6).map((b, i) => (
            <BoardPhoto key={b.id} board={b} style={{ width: 44, height: 44, borderRadius: 22, marginLeft: i ? -10 : 0, borderWidth: 3, borderColor: c.surface }} />
          ))}
          {boards.length > 6 && (
            <T semi color={c.ink3} style={{ marginLeft: s[3] }}>
              +{boards.length - 6}
            </T>
          )}
        </View>
        <View style={{ flexDirection: 'row', gap: s[4] }}>
          <View style={{ flex: 1 }}>
            <T v="cap" color={c.ink3}>
              Owners confirmed
            </T>
            <T semi>
              {confirmed} of {live.length}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T v="cap" color={c.ink3}>
              Artwork sent
            </T>
            <T semi>{confirmed === 0 ? 'After owners confirm' : `${artwork} of ${live.length}`}</T>
          </View>
        </View>
      </Press>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: s[2] }}>
        {draft && (
          <Button
            small
            kind="danger"
            title="Discard draft"
            onPress={() =>
              Alert.alert('Discard this draft?', `${camp.name} has not been held, so nothing has been charged. It will be marked as cancelled.`, [
                { text: 'Keep it', style: 'cancel' },
                { text: 'Discard', style: 'destructive', onPress: () => void actions.cancelCampaign(camp.id) },
              ])
            }
          />
        )}
        <Button small title={draft ? 'Continue' : 'Open'} onPress={() => router.push(campaignHref(camp) as never)} />
      </View>
    </Card>
  );
}
