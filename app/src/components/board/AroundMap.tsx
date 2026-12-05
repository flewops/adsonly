import type { ExpressionSpecification } from 'maplibre-gl';
import { AttributionControl, Map as GLMap, NavigationControl, setWorkerUrl, type StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { fmtDistance } from '../../domain/explore';
import type { Board } from '../../domain/types';
import { useTheme } from '../../theme';
import { Icon, type IconName } from '../Icon';
import { markerName, registerMarkers } from './poiMarkers';
import { blankStyle, brandStyle, loadBaseStyle, MAP_PALETTE } from '../map/mapStyle';

setWorkerUrl(workerUrl);

/** What is worth seeing around a board: groups of real map points (OpenStreetMap kinds), each with a colour and an icon. */
export const AROUND: { id: string; label: string; icon: IconName; color: string; kinds: string[] }[] = [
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
const colorOf = (): ExpressionSpecification => ['match', ['get', 'kind'], ...AROUND.flatMap((g) => [g.kinds, g.color]), '#888888'] as unknown as ExpressionSpecification;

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

function layersFor(base: StyleSpecification, b: Board, theme: 'light' | 'dark', on: string[]): StyleSpecification {
  const dark = theme === 'dark';
  const accent = dark ? '#fb923c' : '#c2410c';
  const halo = MAP_LOOK[theme].halo;
  const s = brandStyle(base, MAP_LOOK[theme]);
  void on;
  const extra = [
    { id: 'board-ring', type: 'circle', source: 'board-pt', paint: { 'circle-radius': 22, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': accent, 'circle-stroke-width': 2.5 } },
    {
      id: 'around-icon',
      type: 'symbol',
      source: 'around-pts',
      layout: {
        'icon-image': ['match', ['get', 'kind'], ...AROUND.flatMap((g) => [g.kinds, markerName(g.id)]), markerName('landmark')],
        'icon-size': 0.875,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Regular'],
        'text-size': 11,
        'text-offset': [0, 1.5],
        'text-anchor': 'top',
        'text-max-width': 7,
        'text-padding': 4,
        'text-optional': true,
      },
      paint: { 'text-color': colorOf(), 'text-halo-color': halo, 'text-halo-width': 1.8 },
    },
    { id: 'board-pin', type: 'circle', source: 'board-pt', paint: { 'circle-radius': 9, 'circle-color': accent, 'circle-stroke-color': halo, 'circle-stroke-width': 3 } },
    {
      id: 'board-name',
      type: 'symbol',
      source: 'board-pt',
      layout: { 'text-field': 'This board', 'text-font': ['Noto Sans Regular'], 'text-size': 13, 'text-offset': [0, -1.7], 'text-anchor': 'bottom', 'text-allow-overlap': true },
      paint: { 'text-color': accent, 'text-halo-color': halo, 'text-halo-width': 2 },
    },
  ] as StyleSpecification['layers'];
  return {
    ...s,
    layers: [...s.layers, ...extra],
    sources: { ...s.sources, 'around-pts': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }, 'board-pt': { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [b.lng, b.lat] } } } },
  };
}

const hasWebGL = (): boolean => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
};

/**
 * A flat map of the board and what is around it. Real places (schools, food, health, shops, transit, landmarks) are
 * marked and named, and listed beside the map with their distance. One group is shown at a time; the first by default.
 */
export default function AroundMap({ board: b }: { board: Board }) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<GLMap | undefined>(undefined);
  const baseRef = useRef<StyleSpecification>(undefined);
  const [theme] = useTheme();
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const [failed] = useState(() => !hasWebGL());
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [pick, setPick] = useState<string | undefined>(); // the chosen category; until one is chosen the first is shown
  const onRef = useRef<string[]>([]);
  const [found, setFound] = useState<Found[]>([]);

  const scanned = useRef(false);
  const scan = (map: GLMap) => {
    if (scanned.current) return; // the places around a board do not change; read them once, from the first full view
    const seen = new Map<string, Found>();
    for (const f of map.querySourceFeatures('protomaps', { sourceLayer: 'pois' })) {
      const name = String(f.properties?.name ?? '');
      const kind = String(f.properties?.kind ?? '');
      const group = AROUND.find((g) => g.kinds.includes(kind))?.id;
      if (!name || !group || f.geometry.type !== 'Point') continue;
      const [lng, lat] = f.geometry.coordinates as [number, number];
      const m = metres(b, lng, lat);
      const key = `${name}|${kind}`;
      if (m <= 700 && !seen.has(key)) seen.set(key, { key, lng, lat, name, kind, group, m });
    }
    const next = [...seen.values()].sort((x, y) => x.m - y.m);
    if (next.length < 8) return; // tiles are still arriving
    scanned.current = true;
    // only when the places changed, so drawing them never triggers another scan
    setFound((cur) => (cur.length === next.length && cur.every((c, i) => c.key === next[i].key) ? cur : next));
  };

  useEffect(() => {
    const el = box.current;
    if (!el || failed) return;
    let alive = true;
    const map = new GLMap({ container: el, style: blankStyle(themeRef.current), center: [b.lng, b.lat], zoom: 16.2, minZoom: 14.5, maxZoom: 18.5, attributionControl: false, fadeDuration: 0 });
    mapRef.current = map;
    if (import.meta.env.DEV) (window as unknown as { __b3d?: GLMap }).__b3d = map; // lets the browser checks read the map
    map.scrollZoom.disable(); // the page scrolls; the wheel is not hijacked
    map.dragRotate.disable();
    map.touchZoomRotate.disableRotation();
    // marker images belong to the style, so they are added again whenever a style loads
    map.on('style.load', () => void registerMarkers(map, AROUND, MAP_LOOK[themeRef.current].halo).catch(() => {}));
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(el);
    let styled = false;
    map.on('idle', () => {
      if (!alive || !styled) return;
      setReady(true);
      scan(map);
    });
    loadBaseStyle()
      .then((base) => {
        if (!alive) return;
        baseRef.current = base;
        styled = true;
        map.setStyle(layersFor(base, b, themeRef.current, onRef.current));
        window.setTimeout(() => alive && setReady(true), 6000); // never leave the loading cover up if tiles are slow
      })
      .catch(() => alive && setOffline(true));
    return () => {
      alive = false;
      ro.disconnect();
      map.remove();
      mapRef.current = undefined;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b, failed]);

  useEffect(() => {
    const m = mapRef.current;
    if (m && baseRef.current) {
      setReady(false);
      m.setStyle(layersFor(baseRef.current, b, theme, onRef.current));
    }
  }, [theme, b]);

  // the map opens close on the board. Choosing a chip filters: only its places stay on the map and in the list, and the camera pulls back to show them all
  const cats = AROUND.filter((g) => found.some((f) => f.group === g.id));
  const sel = pick ?? cats[0]?.id; // always one category; there is no view of all at once
  const shown = found.filter((f) => f.group === sel);
  useEffect(() => {
    const m = mapRef.current;
    const src = m?.getSource('around-pts') as { setData?: (d: unknown) => void } | undefined;
    if (!m || !src?.setData) return;
    src.setData({ type: 'FeatureCollection', features: shown.map((r) => ({ type: 'Feature', properties: { kind: r.kind, name: r.name }, geometry: { type: 'Point', coordinates: [r.lng, r.lat] } })) });
  }, [shown, ready]);

  const first = useRef(true);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (first.current) {
      first.current = false; // the opening view is the board, already framed
      return;
    }
    if (!sel || shown.length === 0) {
      map.easeTo({ center: [b.lng, b.lat], zoom: 16.2, duration: 500 });
      return;
    }
    const lngs = [b.lng, ...shown.map((r) => r.lng)];
    const lats = [b.lat, ...shown.map((r) => r.lat)];
    map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: { top: 56, bottom: 56, left: 56, right: 72 }, maxZoom: 16.2, duration: 600 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, ready]);

  if (failed) {
    return (
      <div className="b3d b3d-off" role="status">
        <p className="muted">The map needs WebGL, which this browser has turned off.</p>
      </div>
    );
  }

  return (
    <div className="am">
      <div className="b3d">
        <div ref={box} className="b3d-gl" role="application" aria-label={`Map of what is around ${b.name}`} />
        {!ready && (
          <div className="am-load" role="status">
            {offline ? 'The map could not load. Check your connection.' : 'Loading the map…'}
          </div>
        )}
      </div>
      <div className="ap" aria-label="What is around the board">
        <div className="ap-box">
          <div className="ap-chips" role="group" aria-label="Show on the map">
            {AROUND.map((g) => {
              const n = found.filter((f) => f.group === g.id).length;
              if (!n) return null;
              const active = sel === g.id;
              return (
                <button key={g.id} type="button" className={`ap-chip ${active ? 'is-on' : ''}`} aria-pressed={active} onClick={() => setPick(g.id)} style={{ '--dot': g.color } as React.CSSProperties}>
                  <Icon name={g.icon} size={16} />
                  {g.label}
                  <b className="tabular">{n}</b>
                </button>
              );
            })}
          </div>
          <ol className="ap-list">
            {shown.map((r) => {
              const g = AROUND.find((x) => x.id === r.group)!;
              return (
                <li key={r.key} style={{ '--dot': g.color } as React.CSSProperties}>
                  <span className="ap-ico">
                    <Icon name={g.icon} size={16} />
                  </span>
                  <span className="ap-name">{r.name}</span>
                  <span className="ap-kind">{g.label}</span>
                  <span className="ap-dist tabular">{fmtDistance(r.m)}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}
