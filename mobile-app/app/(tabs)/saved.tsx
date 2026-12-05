import { useRouter } from 'expo-router';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BoardCard } from '../../src/bits';
import { BOARD_BY_ID } from '../../src/core/data/boards';
import { useSaved } from '../../src/store';
import { s, useTheme } from '../../src/theme';
import { Button, Empty, T } from '../../src/ui';

/** Every board you have saved, in one place: open it, remove it, or run a campaign with all of them. */
export default function Saved() {
  const { c } = useTheme();
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const ids = useSaved();
  const boards = ids.map((id) => BOARD_BY_ID[id]).filter(Boolean);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top + s[2] }}>
      <FlatList
        data={boards}
        keyExtractor={(b) => b.id}
        contentContainerStyle={{ paddingHorizontal: s[4], paddingBottom: 150, gap: s[8], flexGrow: 1 }}
        ListHeaderComponent={
          <View style={{ gap: s[4], marginBottom: s[2] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <T v="t1">Saved boards</T>
            </View>
            <T color={c.ink3}>{boards.length === 0 ? 'Boards you save show up here.' : `${boards.length} saved. Open one, or run a campaign with all of them.`}</T>
            {boards.length > 0 && <Button title="Run a campaign" icon="layers" onPress={() => router.push({ pathname: '/plan', params: { saved: '1' } })} />}
          </View>
        }
        ListEmptyComponent={<Empty icon="heart" title="Nothing saved yet." body="Press the heart on a board to keep it here." action={<Button title="Find boards" onPress={() => router.navigate('/')} />} />}
        renderItem={({ item, index }) => <BoardCard board={item} index={index} />}
      />
    </View>
  );
}
