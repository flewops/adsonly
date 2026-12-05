import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';

// Free vector tiles from CARTO (OpenStreetMap data), restyled to the product's own calm palette.
// Their attribution comes with the source and stays visible, as their terms ask.
const BASE_URL = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';

type Role = 'land' | 'landuse' | 'park' | 'water' | 'waterLine' | 'building' | 'buildingTop' | 'minor' | 'minorCase' | 'road' | 'roadCase' | 'major' | 'majorCase' | 'rail' | 'label' | 'labelSoft' | 'labelCity' | 'halo' | 'waterLabel' | 'boundary';

/** Mapbox Light 2D and Dark 2D look: monochrome land, pale or deep water, thin roads, no colour, quiet labels. */
export type Palette = Record<Role, string>;
export const MAP_PALETTE: Record<'light' | 'dark', Palette> = {
  light: {
    land: '#f1f2f1',
    landuse: '#f1f2f1',
    park: '#e7ece6',
    water: '#dfe6ea',
    waterLine: '#d5dde1',
    building: '#ebedec',
    buildingTop: '#eff1f0',
    minor: '#ffffff',
    minorCase: '#e6e8e7',
    road: '#ffffff',
    roadCase: '#dcdfdd',
    major: '#ffffff',
    majorCase: '#d3d7d5',
    rail: '#dcdfdd',
    label: '#5c6260',
    labelSoft: '#8a908d',
    labelCity: '#2c302e',
    halo: '#f6f7f6',
    waterLabel: '#8d9aa1',
    boundary: '#dcdfdd',
  },
  dark: {
    land: '#15171a',
    landuse: '#16181b',
    park: '#181c1a',
    water: '#0d0f11',
    waterLine: '#101214',
    building: '#1a1c1f',
    buildingTop: '#1c1e21',
    minor: '#212428',
    minorCase: '#15171a',
    road: '#272a2e',
    roadCase: '#15171a',
    major: '#30343a',
    majorCase: '#15171a',
    rail: '#202326',
    label: '#8a8f94',
    labelSoft: '#7b8085',
    labelCity: '#b4b9bd',
    halo: '#15171a',
    waterLabel: '#4e555a',
    boundary: '#25282c',
  },
};

let base: Promise<StyleSpecification> | undefined;
/** Fetched once per session; a failure clears the cache so a later visit can try again. */
export const loadBaseStyle = (): Promise<StyleSpecification> =>
  (base ??= fetch(BASE_URL)
    .then((r) => {
      if (!r.ok) throw new Error(`Map style ${r.status}`);
      return r.json() as Promise<StyleSpecification>;
    })
    .catch((e) => {
      base = undefined;
      throw e;
    }));

/** A land-coloured canvas to show while the real style loads. */
export const blankStyle = (theme: 'light' | 'dark'): StyleSpecification => ({
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': MAP_PALETTE[theme].land } }],
});

// Points of interest, house numbers, minor street names and admin lines are noise at city scale.
const DROP = /^(poi_|housenumber|watername_lake_pois|roadname_minor|boundary_county|boundary_state|aeroway-taxiway|place_hamlet)/;

export function brandStyle(s: StyleSpecification, theme: 'light' | 'dark' | Palette): StyleSpecification {
  const p = typeof theme === 'string' ? MAP_PALETTE[theme] : theme;
  return { ...s, layers: s.layers.filter((l) => !DROP.test(l.id)).map((l) => restyle(l, p)) };
}

function restyle(l: LayerSpecification, p: Palette): LayerSpecification {
  const id = l.id;
  const paint: Record<string, unknown> = { ...('paint' in l ? l.paint : {}) };
  const layout: Record<string, unknown> = { ...('layout' in l ? l.layout : {}) };
  const road = (fill: boolean) => (/mot|trunk/.test(id) ? (fill ? p.major : p.majorCase) : /pri|sec/.test(id) ? (fill ? p.road : p.roadCase) : fill ? p.minor : p.minorCase);

  if (l.type === 'background') paint['background-color'] = p.land;
  else if (id === 'landuse_residential') {
    paint['fill-color'] = p.landuse;
    paint['fill-opacity'] = 1;
  } else if (/^(landcover|landuse|park_)/.test(id)) {
    paint['fill-color'] = p.park;
    paint['fill-opacity'] = 0.9;
  } else if (id === 'water') paint['fill-color'] = p.water;
  else if (id === 'waterway') paint['line-color'] = p.waterLine;
  else if (id.startsWith('aeroway')) paint['line-color'] = p.building;
  else if (id.startsWith('boundary')) paint['line-color'] = p.boundary;
  else if (/_path/.test(id)) {
    paint['line-color'] = p.minorCase;
    paint['line-opacity'] = 0.7;
  } else if (/rail_dash$/.test(id)) paint['line-color'] = p.land;
  else if (/rail/.test(id)) paint['line-color'] = p.rail;
  else if (/_case/.test(id)) paint['line-color'] = road(false);
  else if (/_fill/.test(id)) paint['line-color'] = road(true);
  else if (id === 'building') paint['fill-color'] = p.building;
  else if (id === 'building-top') {
    paint['fill-color'] = p.buildingTop;
    paint['fill-outline-color'] = p.building;
  } else if (l.type === 'symbol') {
    const water = /water/.test(id);
    const city = /place_(city|capital)/.test(id);
    paint['text-color'] = water ? p.waterLabel : city ? p.labelCity : /^roadname|suburbs|villages/.test(id) ? p.labelSoft : p.label;
    paint['text-halo-color'] = water ? p.water : p.halo;
    paint['text-halo-width'] = 1.4;
    paint['text-halo-blur'] = 0.5;
    if ('icon-color' in paint) paint['icon-color'] = p.labelSoft;
    if (city) {
      layout['text-transform'] = 'uppercase';
      layout['text-letter-spacing'] = 0.16;
    } else if (id.startsWith('place_')) {
      layout['text-transform'] = 'none';
      layout['text-letter-spacing'] = 0.01;
    }
  }
  return { ...l, paint, layout } as LayerSpecification;
}
