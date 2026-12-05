import type { Board, Certainty, DesignPackage, Format, LicenceState, Lit, NicheTag, ReachInfo } from '../domain/types';
import { inr } from '../domain/money';
import { ESTIMATE_AS_OF, ESTIMATE_SOURCE, placesFor, POPULATION } from './places';

/*
 * 95 FICTIONAL boards. Locality and city names are real; coordinates are the approximate locality
 * centroid plus a small deterministic offset — none of these is a real site, owner or price.
 */

/** Map view for the whole city: centre and longitude span in degrees. */
export const CHENNAI_VIEW = { lat: 13.005, lng: 80.185, span: 0.32 };

export const NICHE_LABEL: Record<NicheTag, string> = {
  IT_CORRIDOR: 'IT corridor',
  COLLEGES: 'Colleges',
  RETAIL: 'Retail',
  HOSPITALS: 'Hospitals',
  HIGHWAY: 'Highway',
  RESIDENTIAL: 'Residential',
};
export const NICHES = Object.keys(NICHE_LABEL) as NicheTag[];

export const DESIGN_PACKAGES: DesignPackage[] = [
  { id: 'DSG-1', name: 'Essential layout', detail: 'One layout, one revision', price: inr(4500), provider: 'Marina Studio' },
  { id: 'DSG-2', name: 'Standard layout', detail: 'Two concepts, two revisions', price: inr(9000), provider: 'Kolam Works' },
  { id: 'DSG-3', name: 'Full creative', detail: 'Concept, layout, four revisions', price: inr(16000), provider: 'Anna Salai Creative' },
];

export const OWNERS: Record<string, { id: string; name: string; shop: string }> = {
  'OWN-1': { id: 'OWN-1', name: 'Raghavan', shop: 'Hardware shop owner' },
  'OWN-2': { id: 'OWN-2', name: 'Sundari', shop: 'Property owner' },
  'OWN-3': { id: 'OWN-3', name: 'Mohan', shop: 'Building owner' },
};
export const ADVERTISER = { id: 'ADV-1', name: 'Meena', business: 'Bakery owner' };

const PROVIDER = 'Chennai Flex Works';

type Row = [
  num: number,
  name: string,
  locality: string,
  city: string,
  lat: number,
  lng: number,
  w: number,
  h: number,
  format: Format,
  lit: Lit,
  rent30: number,
  rent7: number,
  certainty: Certainty,
  licence: LicenceState,
  tags: NicheTag[],
  owner: string,
  photoDates: string[],
  confirmedOn: string,
  daily: number,
];

// prettier-ignore
const ROWS: Row[] = [
  [1, 'Adyar Signal Frontage', 'Adyar', 'Chennai', 13.0067, 80.257, 20, 10, 'STATIC', 'FRONT', 60000, 0, 'BOOKABLE_NOW', 'CHECKED', ['RESIDENTIAL', 'RETAIL'], 'OWN-1', ['2026-10-14', '2026-10-14'], '2026-10-24', 41000],
  [2, 'T. Nagar Pondy Bazaar Mega Board', 'T. Nagar', 'Chennai', 13.0418, 80.2341, 30, 20, 'STATIC', 'FRONT', 140000, 0, 'OWNER_CONFIRMS', 'CHECKED', ['RETAIL'], 'OWN-2', ['2026-10-18'], '2026-10-23', 92000],
  [3, 'Anna Nagar Roundtana Screen', 'Anna Nagar', 'Chennai', 13.085, 80.2101, 12, 6, 'DIGITAL', 'NON', 90000, 28000, 'BOOKABLE_NOW', 'CHECKED', ['RESIDENTIAL', 'RETAIL'], 'OWN-3', ['2026-10-20'], '2026-10-25', 52000],
  [4, 'OMR Thoraipakkam Digital Wall', 'Thoraipakkam', 'Chennai', 12.9391, 80.233, 20, 10, 'DIGITAL', 'NON', 85000, 27000, 'OWNER_CONFIRMS', 'CHECKED', ['IT_CORRIDOR', 'HIGHWAY'], 'OWN-2', ['2026-10-09'], '2026-10-22', 67000],
  [5, 'Guindy Kathipara Overbridge Board', 'Guindy', 'Chennai', 13.0067, 80.2206, 40, 10, 'STATIC', 'BACK', 110000, 0, 'ENQUIRY_ONLY', 'UNCHECKED', ['HIGHWAY', 'COLLEGES'], 'OWN-3', ['2026-03-14'], '2026-08-02', 0],
  [6, 'Velachery Bypass Hoarding', 'Velachery', 'Chennai', 12.9815, 80.218, 20, 10, 'STATIC', 'FRONT', 45000, 0, 'OWNER_CONFIRMS', 'CHECKED', ['RETAIL', 'RESIDENTIAL'], 'OWN-1', ['2026-10-05'], '2026-10-21', 38000],
  [7, 'Tambaram Railway Road Board', 'Tambaram', 'Chennai', 12.9249, 80.1, 30, 10, 'STATIC', 'NON', 38000, 0, 'ENQUIRY_ONLY', 'EXPIRED', ['COLLEGES', 'HIGHWAY'], 'OWN-2', ['2025-11-02'], '2026-07-11', 0],
  [8, 'Porur Junction Hoarding', 'Porur', 'Chennai', 13.0382, 80.1565, 20, 10, 'STATIC', 'FRONT', 52000, 0, 'BOOKABLE_NOW', 'CHECKED', ['HIGHWAY', 'RESIDENTIAL'], 'OWN-3', ['2026-10-11'], '2026-10-24', 36000],
  [9, 'Egmore Hospital Road Screen', 'Egmore', 'Chennai', 13.0732, 80.2609, 10, 5, 'DIGITAL', 'NON', 70000, 22000, 'OWNER_CONFIRMS', 'CHECKED', ['HOSPITALS', 'RETAIL'], 'OWN-1', ['2026-10-16'], '2026-10-20', 48000],
  [10, 'Mylapore Tank Street Board', 'Mylapore', 'Chennai', 13.0368, 80.2676, 20, 15, 'STATIC', 'FRONT', 95000, 0, 'OWNER_CONFIRMS', 'CHECKED', ['RETAIL', 'RESIDENTIAL'], 'OWN-2', ['2026-09-29'], '2026-10-19', 58000],
  [11, 'Perungudi Toll Plaza Board', 'Perungudi', 'Chennai', 12.965, 80.2461, 40, 20, 'STATIC', 'BACK', 125000, 0, 'ENQUIRY_ONLY', 'UNCHECKED', ['IT_CORRIDOR', 'HIGHWAY'], 'OWN-3', ['2026-08-21'], '2026-09-04', 0],
  [12, 'Sholinganallur Junction Screen', 'Sholinganallur', 'Chennai', 12.901, 80.2279, 20, 10, 'DIGITAL', 'NON', 80000, 26000, 'OWNER_CONFIRMS', 'CHECKED', ['IT_CORRIDOR'], 'OWN-2', ['2026-10-17'], '2026-10-23', 59000],
  [13, 'Kilpauk Medical College Board', 'Kilpauk', 'Chennai', 13.0836, 80.2425, 20, 10, 'STATIC', 'FRONT', 48000, 0, 'BOOKABLE_NOW', 'CHECKED', ['HOSPITALS', 'COLLEGES'], 'OWN-1', ['2026-10-08'], '2026-10-25', 33000],
  [14, 'Ashok Nagar Pillar Road Board', 'Ashok Nagar', 'Chennai', 13.0373, 80.2123, 25, 12, 'STATIC', 'FRONT', 58000, 0, 'OWNER_CONFIRMS', 'CHECKED', ['RETAIL'], 'OWN-3', ['2026-10-13'], '2026-10-22', 39000],
  [15, 'Chromepet GST Road Board', 'Chromepet', 'Chennai', 12.9516, 80.1462, 30, 15, 'STATIC', 'BACK', 65000, 0, 'ENQUIRY_ONLY', 'UNCHECKED', ['HIGHWAY', 'RESIDENTIAL'], 'OWN-2', ['2026-07-09'], '2026-08-18', 0],
  [16, 'Nungambakkam High Road Board', 'Nungambakkam', 'Chennai', 13.0569, 80.2425, 20, 10, 'STATIC', 'FRONT', 60000, 0, 'OWNER_CONFIRMS', 'CHECKED', ['RETAIL', 'HOSPITALS'], 'OWN-1', ['2026-10-15', '2026-10-15'], '2026-10-25', 44000],
  [17, 'Besant Nagar Beach Road Screen', 'Besant Nagar', 'Chennai', 13.0002, 80.2668, 12, 6, 'DIGITAL', 'NON', 55000, 18000, 'BOOKABLE_NOW', 'CHECKED', ['RETAIL', 'RESIDENTIAL'], 'OWN-3', ['2026-10-19'], '2026-10-25', 31000],
  [18, 'Taramani Tidel Road Board', 'Taramani', 'Chennai', 12.9885, 80.242, 30, 15, 'STATIC', 'FRONT', 48000, 0, 'OWNER_CONFIRMS', 'CHECKED', ['HIGHWAY', 'IT_CORRIDOR'], 'OWN-2', ['2026-10-02'], '2026-10-21', 34000],
  [19, 'Koyambedu Market Road Board', 'Koyambedu', 'Chennai', 13.0694, 80.1948, 20, 10, 'STATIC', 'FRONT', 32000, 0, 'BOOKABLE_NOW', 'CHECKED', ['RETAIL', 'HIGHWAY'], 'OWN-1', ['2026-10-10'], '2026-10-24', 27000],
  [20, 'Kodambakkam Liberty Signal Screen', 'Kodambakkam', 'Chennai', 13.0522, 80.2253, 10, 5, 'DIGITAL', 'NON', 42000, 14000, 'OWNER_CONFIRMS', 'CHECKED', ['RESIDENTIAL', 'COLLEGES'], 'OWN-3', ['2026-10-21'], '2026-10-23', 22000],
  [21, 'Saidapet Metro Road Board', 'Saidapet', 'Chennai', 13.0213, 80.2231, 20, 10, 'STATIC', 'FRONT', 30000, 0, 'OWNER_CONFIRMS', 'CHECKED', ['RETAIL', 'COLLEGES'], 'OWN-2', ['2026-10-12'], '2026-10-20', 24000],
  [22, 'Pallavaram Radial Road Board', 'Pallavaram', 'Chennai', 12.9675, 80.1491, 25, 12, 'STATIC', 'BACK', 34000, 0, 'ENQUIRY_ONLY', 'UNCHECKED', ['RESIDENTIAL', 'HIGHWAY'], 'OWN-3', ['2026-06-04'], '2026-08-30', 0],
  [23, 'Ambattur Industrial Estate Board', 'Ambattur', 'Chennai', 13.1143, 80.1548, 20, 10, 'STATIC', 'FRONT', 26000, 0, 'BOOKABLE_NOW', 'CHECKED', ['RESIDENTIAL', 'HIGHWAY'], 'OWN-1', ['2026-10-07'], '2026-10-24', 19000],
];

// More boards across the city, generated from one table so the map and list feel populated. Still fictional:
// real locality names and centroids, deterministic sizes, rents, tags and dates.
// [locality, lat, lng, tags]
// prettier-ignore
const MORE: [string, number, number, NicheTag[], string?][] = [
  ['Alwarpet', 13.0339, 80.2519, ['RETAIL', 'RESIDENTIAL']],
  ['Kotturpuram', 13.0198, 80.2428, ['COLLEGES', 'RESIDENTIAL']],
  ['Royapettah', 13.0525, 80.2625, ['HOSPITALS', 'RETAIL']],
  ['Triplicane', 13.0586, 80.276, ['RETAIL', 'RESIDENTIAL']],
  ['Teynampet', 13.045, 80.25, ['RETAIL', 'HIGHWAY']],
  ['Purasawalkam', 13.085, 80.249, ['RETAIL', 'RESIDENTIAL']],
  ['Perambur', 13.1186, 80.233, ['RESIDENTIAL', 'HIGHWAY']],
  ['Villivakkam', 13.107, 80.209, ['RESIDENTIAL', 'RETAIL']],
  ['Thiruvanmiyur', 12.983, 80.2594, ['IT_CORRIDOR', 'RESIDENTIAL']],
  ['Pallikaranai', 12.934, 80.214, ['IT_CORRIDOR', 'HIGHWAY']],
  ['Medavakkam', 12.919, 80.192, ['RESIDENTIAL', 'HIGHWAY']],
  ['Madipakkam', 12.962, 80.198, ['RESIDENTIAL', 'COLLEGES']],
  ['Adambakkam', 12.988, 80.205, ['RESIDENTIAL', 'RETAIL']],
  ['Alandur', 13.003, 80.201, ['HIGHWAY', 'RESIDENTIAL']],
  ['Vadapalani', 13.05, 80.212, ['RETAIL', 'HOSPITALS']],
  ['Virugambakkam', 13.056, 80.195, ['RESIDENTIAL', 'RETAIL']],
  ['Valasaravakkam', 13.042, 80.173, ['RESIDENTIAL', 'HIGHWAY']],
  ['Maduravoyal', 13.063, 80.17, ['HIGHWAY', 'RESIDENTIAL']],
  ['Mogappair', 13.087, 80.17, ['RESIDENTIAL', 'COLLEGES']],
  ['Washermanpet', 13.113, 80.285, ['RETAIL', 'HIGHWAY']],
  ['Tondiarpet', 13.126, 80.29, ['RESIDENTIAL', 'HIGHWAY']],
  ['Thiruvottiyur', 13.164, 80.3, ['HIGHWAY', 'RESIDENTIAL']],
  ['Madhavaram', 13.148, 80.23, ['HIGHWAY', 'RETAIL']],
  ['Manapakkam', 13.024, 80.176, ['IT_CORRIDOR', 'COLLEGES']],
  ['Ramapuram', 13.03, 80.185, ['IT_CORRIDOR', 'RESIDENTIAL']],
  ['Perumbakkam', 12.899, 80.206, ['RESIDENTIAL', 'HOSPITALS']],
  ['Navalur', 12.845, 80.226, ['IT_CORRIDOR', 'HIGHWAY']],
  ['Siruseri', 12.825, 80.22, ['IT_CORRIDOR']],
  ['Karapakkam', 12.919, 80.231, ['IT_CORRIDOR', 'RESIDENTIAL']],
  ['Pammal', 12.969, 80.133, ['RESIDENTIAL', 'HIGHWAY']],
  ['Vandalur', 12.892, 80.081, ['HIGHWAY', 'COLLEGES']],
  ['Avadi', 13.115, 80.101, ['HIGHWAY', 'RESIDENTIAL']],
  ['Poonamallee', 13.048, 80.097, ['HIGHWAY', 'COLLEGES']],
  ['Redhills', 13.19, 80.18, ['HIGHWAY']],
  ['Thirumangalam', 13.085, 80.202, ['RETAIL', 'RESIDENTIAL']],
  ['Saidapet', 13.022, 80.222, ['COLLEGES', 'HOSPITALS']],
  ['Pallavaram', 12.968, 80.15, ['HIGHWAY', 'RETAIL']],
  ['Kelambakkam', 12.787, 80.22, ['IT_CORRIDOR', 'HIGHWAY']],
];
const SUFFIX: Record<NicheTag, string> = {
  IT_CORRIDOR: 'Tech Park Frontage',
  COLLEGES: 'College Gate Board',
  RETAIL: 'Market Junction Board',
  HOSPITALS: 'Hospital Road Board',
  HIGHWAY: 'Highway Hoarding',
  RESIDENTIAL: 'Main Road Board',
};
const SIZES: [number, number][] = [[20, 10], [30, 10], [12, 6], [20, 15], [30, 20], [25, 12], [40, 20]];
const OWNER_IDS = ['OWN-1', 'OWN-2', 'OWN-3'];
const day = (n: number) => `2026-10-${String(5 + (n % 18)).padStart(2, '0')}`;

// Busy spots get several boards within a few hundred metres: [locality, centre lat, centre lng, tags, how many]
// prettier-ignore
const DENSE: [string, number, number, NicheTag[], number][] = [
  ['T. Nagar', 13.0418, 80.2341, ['RETAIL'], 5],
  ['Anna Nagar', 13.085, 80.2101, ['RESIDENTIAL', 'RETAIL'], 4],
  ['Adyar', 13.0067, 80.257, ['RESIDENTIAL', 'RETAIL'], 3],
  ['Velachery', 12.9815, 80.218, ['RETAIL', 'RESIDENTIAL'], 4],
  ['Guindy', 13.0067, 80.2206, ['HIGHWAY', 'COLLEGES'], 3],
  ['Mylapore', 13.0368, 80.2676, ['RETAIL', 'RESIDENTIAL'], 3],
  ['Nungambakkam', 13.0569, 80.2425, ['RETAIL', 'HOSPITALS'], 3],
  ['Sholinganallur', 12.901, 80.2279, ['IT_CORRIDOR'], 4],
  ['Porur', 13.0382, 80.1565, ['HIGHWAY', 'RESIDENTIAL'], 3],
  ['Egmore', 13.0732, 80.2609, ['HOSPITALS', 'RETAIL'], 2],
];
const SPOTS = ['Signal Junction Board', 'Corner Hoarding', 'Flyover Board', 'Crossing Screen', 'Metro Exit Board', 'Bus Stop Board'];
const DENSE_SPECS: [string, number, number, NicheTag[], string?][] = DENSE.flatMap(([locality, lat, lng, tags, n], d) =>
  Array.from({ length: n }, (_, k): [string, number, number, NicheTag[], string] => {
    const angle = (k * 137.5 + d * 53) * (Math.PI / 180);
    const r = 0.0016 + k * 0.0006; // about 180 m to 450 m from the centre
    return [locality, lat + Math.sin(angle) * r, lng + Math.cos(angle) * r, tags, SPOTS[(k + d) % SPOTS.length]];
  }),
);

const EXTRA_ROWS: Row[] = [...MORE, ...DENSE_SPECS].map(([locality, lat, lng, tags, spot], i): Row => {
  const num = ROWS.length + 1 + i;
  const digital = i % 4 === 1;
  const [w, h] = digital ? SIZES[2 + (i % 2)] : SIZES[i % SIZES.length];
  const unchecked = i % 11 === 10; // a few boards nobody has checked yet: enquiry only, no audience figure
  const rent30 = Math.round((26000 + ((i * 7919) % 70000) + (tags.includes('IT_CORRIDOR') ? 22000 : 0) + w * h * 40) / 1000) * 1000;
  const certainty: Certainty = unchecked ? 'ENQUIRY_ONLY' : i % 3 === 0 ? 'BOOKABLE_NOW' : 'OWNER_CONFIRMS';
  return [
    num,
    `${locality} ${digital ? 'Digital Screen' : (spot ?? SUFFIX[tags[0]])}`,
    locality,
    'Chennai',
    lat,
    lng,
    w,
    h,
    digital ? 'DIGITAL' : 'STATIC',
    digital ? 'NON' : unchecked ? 'NON' : i % 2 ? 'FRONT' : 'BACK',
    rent30,
    digital ? Math.round((rent30 * 0.31) / 1000) * 1000 : 0,
    certainty,
    unchecked ? 'UNCHECKED' : 'CHECKED',
    tags,
    OWNER_IDS[i % 3],
    unchecked ? ['2026-04-12'] : [day(i), day(i + 5)],
    day(i + 2),
    unchecked ? 0 : 14000 + ((i * 3719) % 46000),
  ];
});
ROWS.push(...EXTRA_ROWS);

// Owner-declared reach, to demonstrate that label (source + date always shown).
const OWNER_DECLARED: Record<number, { value: number; asOf: string }> = {
  3: { value: 52000, asOf: '2026-09-30' },
  12: { value: 59000, asOf: '2026-09-18' },
};

const BLOCKED: Record<number, Board['blockedRanges']> = {
  1: [
    { start: '2026-12-08', end: '2026-12-13', kind: 'HELD' },
    { start: '2026-12-14', end: '2027-01-13', kind: 'BOOKED' },
  ],
  16: [
    { start: '2026-12-08', end: '2026-12-13', kind: 'HELD' },
    { start: '2026-12-14', end: '2027-01-13', kind: 'BOOKED' },
  ],
  2: [{ start: '2026-11-10', end: '2026-12-10', kind: 'BOOKED' }],
  3: [{ start: '2026-11-20', end: '2026-11-27', kind: 'BOOKED' }],
  4: [{ start: '2026-11-15', end: '2026-12-15', kind: 'BOOKED' }],
  6: [{ start: '2026-12-01', end: '2026-12-06', kind: 'HELD' }],
  8: [{ start: '2026-11-28', end: '2026-12-28', kind: 'BOOKED' }],
  9: [{ start: '2026-11-08', end: '2026-11-15', kind: 'BOOKED' }],
  10: [{ start: '2026-12-02', end: '2026-12-09', kind: 'HELD' }],
  13: [{ start: '2026-11-18', end: '2026-12-18', kind: 'BOOKED' }],
  14: [{ start: '2026-11-12', end: '2026-12-02', kind: 'BOOKED' }],
};

// --- Illustrative footfall model (demo only) -----------------------------------------------------
// Hour-of-day weights per context. Shapes are plausible, not measured.
const PROFILE: Record<NicheTag, number[]> = {
  IT_CORRIDOR: [1, 1, 1, 1, 1, 2, 4, 8, 13, 12, 7, 6, 7, 6, 6, 7, 9, 13, 14, 9, 5, 3, 2, 1],
  COLLEGES: [1, 1, 1, 1, 1, 2, 4, 9, 13, 9, 7, 7, 8, 7, 7, 9, 11, 7, 5, 4, 3, 2, 1, 1],
  RETAIL: [1, 1, 1, 1, 1, 2, 3, 4, 6, 8, 10, 11, 11, 10, 10, 11, 13, 15, 16, 14, 10, 6, 3, 1],
  HOSPITALS: [2, 1, 1, 1, 2, 3, 5, 8, 11, 12, 11, 10, 9, 9, 9, 9, 9, 8, 7, 5, 4, 3, 2, 2],
  HIGHWAY: [3, 2, 2, 2, 3, 5, 8, 11, 12, 10, 8, 8, 8, 8, 8, 9, 11, 13, 12, 10, 8, 6, 5, 4],
  RESIDENTIAL: [1, 1, 1, 1, 2, 4, 9, 13, 10, 6, 5, 5, 5, 5, 5, 6, 8, 12, 13, 12, 8, 5, 3, 2],
};
const WEEKEND: Record<NicheTag, number> = { IT_CORRIDOR: 0.62, COLLEGES: 0.7, RETAIL: 1.22, HOSPITALS: 0.9, HIGHWAY: 0.95, RESIDENTIAL: 1.08 };
const ON_FOOT: Record<NicheTag, number> = { IT_CORRIDOR: 0.34, COLLEGES: 0.58, RETAIL: 0.66, HOSPITALS: 0.52, HIGHWAY: 0.14, RESIDENTIAL: 0.5 };

export const buildHourly = (tags: NicheTag[], daily: number): number[] => {
  const weights = Array.from({ length: 24 }, (_, h) => tags.reduce((s, t) => s + PROFILE[t][h], 0));
  const total = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => Math.floor((w / total) * daily));
  raw[weights.indexOf(Math.max(...weights))] += daily - raw.reduce((a, b) => a + b, 0); // keep the sum exact
  return raw;
};

const reachFor = (num: number, licence: LicenceState, tags: NicheTag[], daily: number): ReachInfo => {
  const declared = OWNER_DECLARED[num];
  if (declared) return { status: 'OWNER_DECLARED', value: declared.value, source: 'Declared by the owner, not verified', asOf: declared.asOf };
  if (licence !== 'CHECKED' || daily === 0) return { status: 'NO_RELIABLE_DATA' };
  const weekend = tags.reduce((s, t) => s + WEEKEND[t], 0) / tags.length;
  const share = tags.reduce((s, t) => s + ON_FOOT[t], 0) / tags.length;
  return {
    status: 'ESTIMATE',
    source: ESTIMATE_SOURCE,
    asOf: ESTIMATE_AS_OF,
    daily,
    onFootShare: Math.round(share * 100) / 100,
    hourly: buildHourly(tags, daily),
    weekdayAvg: Math.round((daily * 7) / (5 + 2 * weekend)),
    weekendAvg: Math.round(((daily * 7) / (5 + 2 * weekend)) * weekend),
  };
};

const FACING = ['north-bound traffic', 'south-bound traffic', 'east-bound traffic', 'west-bound traffic'];
const roadFor = (tags: NicheTag[]): { road: string; speed: number } =>
  tags.includes('IT_CORRIDOR') ? { road: 'Expressway service road', speed: 45 } : tags.includes('HIGHWAY') ? { road: 'Arterial road', speed: 50 } : tags.includes('RETAIL') ? { road: 'Market street', speed: 25 } : { road: 'Neighbourhood road', speed: 30 };
const FT = 0.3048;

const jitter = (n: number, k: number) => Math.round(Math.sin(n * 12.9898 + k * 78.233) * 1000) / 1000 * 0.004;

const build = (r: Row): Board => {
  const [num, name, locality, city, lat, lng, w, h, format, lit, rent30, rent7, certainty, licence, tags, owner, photoDates, confirmedOn, daily] = r;
  const n3 = String(num).padStart(3, '0');
  const digital = format === 'DIGITAL';
  return {
    id: `DEMO-${n3}`,
    ownerId: owner,
    name,
    format,
    lit,
    locality,
    city,
    lat: lat + jitter(num, 1),
    lng: lng + jitter(num, 2),
    sizeFt: { w, h },
    photos: photoDates.map((takenOn, i) => ({ tone: (num + i * 2) % 6, takenOn })),
    rateCard: digital
      ? [
          { periodDays: 7, rent: inr(rent7) },
          { periodDays: 30, rent: inr(rent30) },
        ]
      : [{ periodDays: 30, rent: inr(rent30) }],
    included: digital
      ? ['Playlist slot on the screen', 'Scheduling and playback', 'Display proof at start and end']
      : ['Display space for the period', 'Lighting where the board is lit', 'Start and end proof photos'],
    excluded: digital
      ? ['Creative design', 'GST and platform fee (shown in the price sheet)']
      : ['Printing and mounting (optional, itemised)', 'Creative design', 'Removal (optional)', 'GST and platform fee (shown in the price sheet)'],
    serviceRates: digital
      ? { mountingPerSqFt: inr(6), removalPerSqFt: inr(4), providerName: 'Screen operator' }
      : { printingPerSqFt: inr(12), mountingPerSqFt: inr(6), removalPerSqFt: inr(4), providerName: PROVIDER },
    certainty,
    certaintyConfirmedAt: confirmedOn,
    licence:
      licence === 'CHECKED'
        ? { state: 'CHECKED', number: `CHN-OH-${String(1000 + num * 7).padStart(4, "0")}`, issuer: "City licensing office", validTo: `2028-0${(num % 9) + 1}-28`, checkedOn: `2026-10-${String(10 + (num % 14)).padStart(2, '0')}` }
        : licence === 'EXPIRED'
          ? { state: 'EXPIRED', number: `CHN-OH-${String(1000 + num * 7).padStart(4, "0")}`, issuer: "City licensing office", validTo: '2026-06-30' }
          : { state: 'UNCHECKED', number: `CHN-OH-${String(1000 + num * 7).padStart(4, "0")}`, issuer: "City licensing office", validTo: `2028-0${(num % 9) + 1}-28` },
    reach: reachFor(num, licence, tags, daily),
    context: tags,
    site: {
      facing: FACING[num % 4],
      roadType: roadFor(tags).road,
      speedKmh: roadFor(tags).speed,
      viewingDistanceM: Math.round((h * FT * 20) / 10) * 10,
      lighting: digital ? 'Screen runs 6 am to midnight' : lit === 'NON' ? 'Not lit' : `${lit === 'FRONT' ? 'Front' : 'Back'}-lit, 6 pm to 11 pm`,
    },
    creative: digital
      ? { kind: 'DIGITAL', resolution: w >= 12 ? { w: 1920, h: 960 } : { w: 1280, h: 640 }, slotSec: 10, loopSec: 60, file: 'MP4 (H.264) or JPG, no audio' }
      : { kind: 'STATIC', printMm: { w: Math.round(w * FT * 1000), h: Math.round(h * FT * 1000) }, bleedMm: 25, file: 'PDF or TIFF, 100 dpi at full size', material: 'Flex, 280 gsm' },
    area: { population: POPULATION[locality], places: placesFor(num, locality, tags) },
    blockedRanges: BLOCKED[num] ?? [],
  };
};

export const BOARDS: Board[] = ROWS.map(build);
export const BOARD_BY_ID: Record<string, Board> = Object.fromEntries(BOARDS.map((b) => [b.id, b]));
/** With the API on, the listings come from it. The arrays are replaced in place, so every importer sees the new boards. */
export function replaceBoards(list: Board[]) {
  BOARDS.splice(0, BOARDS.length, ...list);
  for (const k of Object.keys(BOARD_BY_ID)) delete BOARD_BY_ID[k];
  for (const b of list) BOARD_BY_ID[b.id] = b;
}
export const getBoard = (id: string): Board => {
  const b = BOARD_BY_ID[id];
  if (!b) throw new Error(`Unknown board ${id}`);
  return b;
};

export const boardArea = (b: Board): number => b.sizeFt.w * b.sizeFt.h;
export const monthlyRent = (b: Board): number => b.rateCard.find((r) => r.periodDays === 30)!.rent;
