import { ESTIMATE_AS_OF, ESTIMATE_SOURCE, PLACE_LABEL } from '../data/places';
import { fmtDate } from '../domain/dates';
import { fmtDistance, footfall } from '../domain/explore';
import { formatCount } from '../domain/money';
import type { Board, Place, PlaceCategory } from '../domain/types';
import { Icon, type IconName } from './Icon';

export const PLACE_ICON: Record<PlaceCategory, IconName> = {
  MALL: 'bag',
  MARKET: 'store',
  SCHOOL: 'school',
  COLLEGE: 'college',
  HOSPITAL: 'hospital',
  OFFICE: 'building',
  TRANSIT: 'train',
  WORSHIP: 'temple',
  PARK: 'tree',
};

const thousands = (n: number) => `${formatCount(Math.round(n / 1000))}K`;

/** A card's one quiet audience line, or nothing when there is no figure worth showing. */
export function footfallShort(b: Board): string | undefined {
  const f = footfall(b.reach);
  if (f.kind === 'ESTIMATE') return `${thousands(f.lo)}–${thousands(f.hi)} pass daily`;
  if (f.kind === 'DECLARED') return `${thousands(f.value)} pass daily, owner says`;
  return undefined;
}

export function PlaceList({ places }: { places: Place[] }) {
  return (
    <ul className="places">
      {places.map((p) => (
        <li key={p.name}>
          <span className="place-ico">
            <Icon name={PLACE_ICON[p.category]} size={16} />
          </span>
          <span className="place-name">
            <span className="strong">{p.name}</span>
            <span className="muted t-foot">{PLACE_LABEL[p.category].one}</span>
          </span>
          <span className="tabular muted t-foot place-d">{fmtDistance(p.distanceM)}</span>
        </li>
      ))}
    </ul>
  );
}

export const estimateNote = (b: Board): string => {
  const f = footfall(b.reach);
  if (f.kind === 'NONE') return 'No reliable audience data for this board.';
  return `${f.source} · ${monthYear(f.asOf)}`;
};
const monthYear = (iso: string) => `${fmtDate(iso).split(' ')[1]} ${iso.slice(0, 4)}`;

/** The source line for footfall shown in lists: estimates always carry their source and month. */
export const FOOTFALL_SOURCE = `Footfall is an ${ESTIMATE_SOURCE.toLowerCase()} · ${monthYear(ESTIMATE_AS_OF)}`;
