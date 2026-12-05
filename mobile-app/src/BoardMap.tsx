import { Camera, GeoJSONSource, Layer, Map, type CameraRef } from '@maplibre/maplibre-react-native';
import { useMemo, useRef } from 'react';
import { monthlyRent } from './core/data/boards';
import { formatCompact } from './core/domain/money';
import type { Board } from './core/domain/types';
import { useTheme } from './theme';

const LIGHT = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';
const DARK = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
const CENTER: [number, number] = [80.2339, 13.0418];

/** The same quiet CARTO map as the web product, with a round price chip per board; boards close together merge into a count. */
export function BoardMap({ boards, selectedId, savedIds, onSelect, onBackground }: { boards: Board[]; selectedId?: string; savedIds: Set<string>; onSelect: (id: string) => void; onBackground?: () => void }) {
  const { c, isDark } = useTheme();
  const cam = useRef<CameraRef>(null);
  const data = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: boards.map((b) => ({
        type: 'Feature' as const,
        id: b.id,
        properties: { id: b.id, label: formatCompact(monthlyRent(b)), sel: b.id === selectedId ? 1 : 0, saved: savedIds.has(b.id) ? 1 : 0 },
        geometry: { type: 'Point' as const, coordinates: [b.lng, b.lat] },
      })),
    }),
    [boards, selectedId, savedIds],
  );
  return (
    <Map style={{ flex: 1 }} mapStyle={isDark ? DARK : LIGHT} logo={false} attribution touchRotate={false} touchPitch={false} compass={false} onPress={() => onBackground?.()}>
      <Camera ref={cam} initialViewState={{ center: CENTER, zoom: 10.4 }} />
      <GeoJSONSource
        id="boards"
        data={data}
        cluster
        clusterRadius={46}
        clusterMaxZoom={14}
        onPress={(e) => {
          const f = e.nativeEvent.features?.[0];
          const p = f?.properties as { id?: string; point_count?: number } | null | undefined;
          if (p?.point_count && f?.geometry.type === 'Point') cam.current?.easeTo({ center: f.geometry.coordinates as [number, number], zoom: 13, duration: 450 });
          else if (p?.id) onSelect(p.id);
        }}
      >
        <Layer id="clusters" type="circle" filter={['has', 'point_count']} paint={{ 'circle-radius': 20, 'circle-color': c.ink, 'circle-opacity': 0.9 }} />
        <Layer id="cluster-count" type="symbol" filter={['has', 'point_count']} layout={{ 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 13, 'text-font': ['Montserrat Medium'], 'text-allow-overlap': true }} paint={{ 'text-color': c.bg }} />
        <Layer
          id="chips"
          type="circle"
          filter={['!', ['has', 'point_count']]}
          paint={{
            'circle-radius': ['case', ['==', ['get', 'sel'], 1], 24, 19],
            'circle-color': ['case', ['==', ['get', 'sel'], 1], c.ink, c.surface],
            'circle-stroke-color': ['case', ['==', ['get', 'saved'], 1], c.accent, c.line3],
            'circle-stroke-width': ['case', ['==', ['get', 'saved'], 1], 3, 1],
          }}
        />
        <Layer id="labels" type="symbol" filter={['!', ['has', 'point_count']]} layout={{ 'text-field': ['get', 'label'], 'text-size': 11, 'text-font': ['Montserrat Medium'], 'text-allow-overlap': true }} paint={{ 'text-color': ['case', ['==', ['get', 'sel'], 1], c.bg, c.ink] }} />
      </GeoJSONSource>
    </Map>
  );
}
