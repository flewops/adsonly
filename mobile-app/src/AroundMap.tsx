import { Camera, GeoJSONSource, Layer, Map, Marker, VectorSource, type CameraRef, type VectorSourceRef } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, View } from 'react-native';
import { Appear, DECEL } from './anim';
import { fmtDistance } from './core/domain/explore';
import type { Board } from './core/domain/types';
import { brandStyle, MAP_PALETTE } from './mapStyle';
import { r, s, useTheme } from './theme';
import { Icon, Press, T } from './ui';

const BASE_URL = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';

/** What is worth seeing around a board: groups of real map points (OpenStreetMap kinds), each with a colour and an icon. The same groups as the web product. */
export const AROUND: { id: string; label: string; icon: string; color: string; kinds: string[] }[] = [
  { id: 'school', label: 'Schools & colleges', icon: 'school', color: '#2f6fed', kinds: ['school', 'college', 'university', 'kindergarten', 'education'] },
  { id: 'food', label: 'Food & cafes', icon: 'utensils', color: '#e03131', kinds: ['restaurant', 'cafe', 'fast_food', 'bakery', 'bar', 'ice_cream'] },
  { id: 'health', label: 'Health', icon: 'hospital', color: '#2f9e44', kinds: ['hospital', 'clinic', 'doctors', 'pharmacy', 'dentist', 'blood_bank'] },
  { id: 'shop', label: 'Shops & malls', icon: 'bag', color: '#7048e8', kinds: ['supermarket', 'mall', 'department_store', 'convenience', 'clothes', 'marketplace', 'electronics'] },
  { id: 'transit', label: 'Transit', icon: 'train', color: '#0c8599', kinds: ['station', 'bus_station', 'bus_stop', 'subway', 'train_station'] },
  { id: 'landmark', label: 'Landmarks', icon: 'temple', color: '#b08900', kinds: ['place_of_worship', 'attraction', 'cinema', 'theatre', 'park', 'hotel', 'library', 'viewpoint', 'stadium', 'sports_centre', 'museum'] },
];

/** A little darker than the site's own map, so the coloured places stand out. */
const MAP_LOOK = {
  light: { ...MAP_PALETTE.light, land: '#dcdfdc', landuse: '#dcdfdc', park: '#c6d6c6', water: '#bacbd5', waterLine: '#b1c3cd', building: '#cdd1ce', buildingTop: '#d1d5d2', minor: '#f2f3f2', minorCase: '#c7cbc8', road: '#f6f7f6', roadCase: '#bdc2bf', major: '#fbfbfb', majorCase: '#b4b9b6', rail: '#c1c5c2', label: '#3d4341', labelSoft: '#5d6461', labelCity: '#1c201e', halo: '#e8eae8', waterLabel: '#5b717d', boundary: '#c1c5c2' },
  dark: { ...MAP_PALETTE.dark, land: '#0b0d0f', landuse: '#0c0e10', park: '#0f1411', water: '#06080a', waterLine: '#080a0c', building: '#13161a', buildingTop: '#15181c', minor: '#191c20', minorCase: '#0b0d0f', road: '#1e2226', roadCase: '#0b0d0f', major: '#262a30', majorCase: '#0b0d0f', halo: '#0b0d0f' },
};

const M_LAT = 110540;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);
const metres = (b: Board, lng: number, lat: number) => Math.round(Math.hypot((lng - b.lng) * mLng(b.lat), (lat - b.lat) * M_LAT));

interface Found {
  key: string;
  lng: number;
  lat: number;
  name: string;
  kind: string;
  group: string;
  m: number;
}

let base: Promise<{ sources: Record<string, { tiles?: string[] }> } & Record<string, unknown>> | undefined;
const loadBase = () =>
  (base ??= fetch(BASE_URL)
    .then((res) => {
      if (!res.ok) throw new Error(`Map style ${res.status}`);
      return res.json();
    })
    .catch((e) => {
      base = undefined;
      throw e;
    }));

const RADIUS_M = 700;
const SHOWN = 4;

/**
 * A flat map of the board and what is around it, as on the web. Real places (schools, food, health, shops, transit, landmarks)
 * are read from the map's own tiles, marked and named, and listed under the map with their distance. One category is shown at
 * a time: the first by default, and pressing a chip shows only that category and pulls the camera back to fit it.
 */
export function AroundMap({ board: b, height = 360 }: { board: Board; height?: number }) {
  const { c, isDark } = useTheme();
  const theme = isDark ? 'dark' : 'light';
  const accent = c.accent;
  const cam = useRef<CameraRef>(null);
  const src = useRef<VectorSourceRef>(null);
  const [style, setStyle] = useState<{ json: unknown; tiles: string[] }>();
  const [offline, setOffline] = useState(false);
  const [ready, setReady] = useState(false);
  const [found, setFound] = useState<Found[]>([]);
  const [pick, setPick] = useState<string | undefined>();
  const [scanned, setScanned] = useState(false);
  const [all, setAll] = useState(false); // four places by default; the rest open from the bottom of the card

  useEffect(() => {
    let alive = true;
    loadBase()
      .then((bs) => alive && setStyle({ json: bs, tiles: bs.sources.protomaps?.tiles ?? [] }))
      .catch(() => alive && setOffline(true));
    return () => {
      alive = false;
    };
  }, []);
  const mapStyle = useMemo(() => (style ? brandStyle(style.json as never, MAP_LOOK[theme]) : undefined), [style, theme]);

  // The places around a board do not change: read them from the loaded tiles once the map has drawn, trying again while tiles arrive.
  const tries = useRef(0);
  const scan = async () => {
    const feats = (await src.current?.querySourceFeatures({ sourceLayer: 'pois' })) ?? [];
    const seen = new globalThis.Map<string, Found>();
    for (const f of feats) {
      const p = (f.properties ?? {}) as { name?: unknown; kind?: unknown };
      const name = String(p.name ?? '');
      const kind = String(p.kind ?? '');
      const group = AROUND.find((g) => g.kinds.includes(kind))?.id;
      if (!name || !group || f.geometry.type !== 'Point') continue;
      const [lng, lat] = f.geometry.coordinates as [number, number];
      const m = metres(b, lng, lat);
      const key = `${name}|${kind}`;
      if (m <= RADIUS_M && !seen.has(key)) seen.set(key, { key, lng, lat, name, kind, group, m });
    }
    const next = [...seen.values()].sort((x, y) => x.m - y.m);
    tries.current += 1;
    if (next.length >= 8 || tries.current >= 6) {
      setFound(next);
      setScanned(true);
    } else setTimeout(() => void scan(), 1500);
  };

  const cats = AROUND.filter((g) => found.some((f) => f.group === g.id));
  const sel = pick ?? cats[0]?.id; // always one category; there is no view of all at once
  const shown = useMemo(() => found.filter((f) => f.group === sel), [found, sel]);
  const group = AROUND.find((g) => g.id === sel);
  const visible = all ? shown : shown.slice(0, SHOWN);
  // The rows past the fourth sit in a box whose maximum height opens up to their full height, so the card grows smoothly and the page does not jump.
  const open = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    setAll(false);
    open.setValue(0);
  }, [sel, open]);
  const toggle = () => {
    const next = !all;
    setAll(next);
    Animated.timing(open, { toValue: next ? 1 : 0, duration: 420, easing: DECEL, useNativeDriver: false }).start();
  };

  // Choosing a chip filters: only its places stay on the map and in the list, and the camera pulls back to show them all.
  const first = useRef(true);
  useEffect(() => {
    if (!ready) return;
    if (first.current) {
      first.current = false; // the opening view is the board, already framed
      return;
    }
    if (!sel || visible.length === 0) {
      cam.current?.easeTo({ center: [b.lng, b.lat], zoom: 16, duration: 500 });
      return;
    }
    const lngs = [b.lng, ...visible.map((x) => x.lng)];
    const lats = [b.lat, ...visible.map((x) => x.lat)];
    cam.current?.fitBounds([Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)], { padding: { top: 56, right: 40, bottom: 56, left: 40 }, duration: 600 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, ready, all]);

  const board = useMemo(() => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: [b.lng, b.lat] } }), [b.lng, b.lat]);
  const ring = MAP_LOOK[theme].halo;

  return (
    <View style={{ gap: s[4] }}>
      <View style={{ height, borderRadius: r.xl, overflow: 'hidden', backgroundColor: MAP_LOOK[theme].land, borderWidth: 1, borderColor: c.line2 }}>
        {mapStyle && (
          <Map
            style={{ flex: 1 }}
            mapStyle={mapStyle}
            logo={false}
            attribution
            touchRotate={false}
            touchPitch={false}
            compass={false}
            onDidFinishRenderingMapFully={() => {
              setReady(true);
              if (!scanned && tries.current === 0) void scan();
            }}
          >
            <Camera ref={cam} initialViewState={{ center: [b.lng, b.lat], zoom: 16 }} minZoom={14.5} maxZoom={18.5} />
            <VectorSource id="around-q" ref={src} tiles={style?.tiles ?? []} maxzoom={15}>
              <Layer id="around-q-dot" type="circle" source-layer="pois" paint={{ 'circle-radius': 1, 'circle-opacity': 0 }} />
            </VectorSource>
            <GeoJSONSource id="board-pt" data={board}>
              <Layer id="board-ring" type="circle" paint={{ 'circle-radius': 22, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': accent, 'circle-stroke-width': 2.5 }} />
              <Layer id="board-pin" type="circle" paint={{ 'circle-radius': 9, 'circle-color': accent, 'circle-stroke-color': ring, 'circle-stroke-width': 3 }} />
              <Layer id="board-name" type="symbol" layout={{ 'text-field': 'This board', 'text-font': ['Montserrat Medium'], 'text-size': 13, 'text-offset': [0, -1.7], 'text-anchor': 'bottom', 'text-allow-overlap': true }} paint={{ 'text-color': accent, 'text-halo-color': ring, 'text-halo-width': 2 }} />
            </GeoJSONSource>
            {group &&
              visible.map((p) => (
                <Marker key={p.key} id={p.key} lngLat={[p.lng, p.lat]} anchor="top" offset={[0, -16]}>
                  <View style={{ width: 96, alignItems: 'center' }}>
                    <PoiIcon icon={group.icon} color={group.color} ring={ring} />
                    <T numberOfLines={2} style={{ marginTop: 2, fontSize: 11, lineHeight: 13, textAlign: 'center', color: group.color, textShadowColor: ring, textShadowRadius: 3, fontFamily: 'Inter_600SemiBold' }}>
                      {p.name}
                    </T>
                  </View>
                </Marker>
              ))}
          </Map>
        )}
        {!ready && (
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: s[3], backgroundColor: c.sunken }}>
            {!offline && <ActivityIndicator color={c.ink3} />}
            <T v="foot" color={c.ink3}>
              {offline ? 'The map could not load. Check your connection.' : 'Loading the map…'}
            </T>
          </View>
        )}
      </View>

      <View style={{ gap: s[4] }}>
        {scanned && cats.length === 0 && <T color={c.ink3}>No named places were found within 700 m of this board.</T>}
        {!scanned && ready && (
          <T color={c.ink3} v="foot">
            Looking for places…
          </T>
        )}
        {cats.length > 0 && group && (
          <View style={{ borderRadius: r.xl, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line2, overflow: 'hidden' }}>
        {cats.length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: s[2], padding: s[3], borderBottomWidth: 1, borderBottomColor: c.line }} accessibilityRole="radiogroup">
                {cats.map((g, gi) => {
                  const n = found.filter((f) => f.group === g.id).length;
                  const on = sel === g.id;
                  return (
                    <Appear key={g.id} i={gi} step={55} rise={12}>
                    <Press onPress={() => setPick(g.id)} scale={0.95} role="radio" label={`${g.label}, ${n}`} accessibilityState={{ selected: on }} style={{ height: 36, paddingLeft: s[3], paddingRight: s[2], borderRadius: r.pill, backgroundColor: c.surface, borderWidth: on ? 2 : 1, borderColor: on ? g.color : c.line2, flexDirection: 'row', alignItems: 'center', gap: s[2] }}>
                      <Icon name={g.icon} size={16} color={g.color} />
                      <T v="foot" semi color={on ? c.ink : c.ink3}>
                        {g.label}
                      </T>
                      <View style={{ minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: 6, backgroundColor: on ? g.color : c.sunken, alignItems: 'center', justifyContent: 'center' }}>
                        <T v="cap" semi color={on ? '#fff' : c.ink2} style={{ lineHeight: 16 }}>
                          {n}
                        </T>
                      </View>
                    </Press>
                    </Appear>
                  );
                })}
              </View>
            )}
            {shown.slice(0, SHOWN).map((p, i) => (
              <Appear key={sel + p.key} i={i} step={60} delay={80} rise={10}>
                <Row p={p} i={i} group={group} />
              </Appear>
            ))}
            {shown.length > SHOWN && (
              <Animated.View style={{ overflow: 'hidden', maxHeight: open.interpolate({ inputRange: [0, 1], outputRange: [0, (shown.length - SHOWN) * 96] }), opacity: open }}>
                <View>
                  {shown.slice(SHOWN).map((p, i) => (
                    <Row key={sel + p.key} p={p} i={i + SHOWN} group={group} />
                  ))}
                </View>
              </Animated.View>
            )}
            {shown.length > SHOWN && (
              <Press onPress={toggle} label={all ? 'Show fewer places' : `See all ${shown.length} places`} style={{ height: 52, borderTopWidth: 1, borderTopColor: c.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: s[2] }}>
                <T semi color={c.ink}>
                  {all ? 'Show less' : `See all ${shown.length}`}
                </T>
                <Icon name={all ? 'chevron-up' : 'chevron-down'} size={18} color={c.ink} />
              </Press>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

/** One marker: a rounded square in the category colour with a ring that matches the map and the category glyph in white. */
function PoiIcon({ icon, color, ring }: { icon: string; color: string; ring: string }) {
  return (
    <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: ring, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 26, height: 26, borderRadius: 7, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={16} color="#fff" />
      </View>
    </View>
  );
}

function Row({ p, i, group }: { p: Found; i: number; group: (typeof AROUND)[number] }) {
  const { c } = useTheme();
  return (
    <View style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: s[3], paddingHorizontal: s[4], borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
      <View style={{ width: 32, height: 32, borderRadius: r.sm, backgroundColor: group.color + '24', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={group.icon} size={16} color={group.color} />
      </View>
      <View style={{ flex: 1 }}>
        <T numberOfLines={1}>{p.name}</T>
        <T v="cap" color={c.ink3}>
          {group.label}
        </T>
      </View>
      <T v="foot" color={c.ink2}>
        {fmtDistance(p.m)}
      </T>
    </View>
  );
}
