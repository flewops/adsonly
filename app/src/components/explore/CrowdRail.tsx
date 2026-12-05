import { NICHE_LABEL, NICHES } from '../../data/boards';
import type { NicheTag } from '../../domain/types';
import { Icon, type IconName } from '../Icon';

const ICON: Record<NicheTag, IconName> = {
  IT_CORRIDOR: 'building',
  COLLEGES: 'college',
  RETAIL: 'bag',
  HOSPITALS: 'hospital',
  HIGHWAY: 'road',
  RESIDENTIAL: 'home',
};

/** "Pick your crowd", inside Filters: location context from nearby places, not audience measurement. */
export function CrowdPicker({ value, onChange }: { value: NicheTag[]; onChange: (n: NicheTag[]) => void }) {
  return (
    <fieldset className="seg-group">
      <legend className="t-foot muted">Pick your crowd <span>Choose as many as you like</span></legend>
      {NICHES.map((n) => (
        <button key={n} type="button" className={`crowd-chip ${value.includes(n) ? 'is-on' : ''}`} aria-pressed={value.includes(n)} onClick={() => onChange(value.includes(n) ? value.filter((x) => x !== n) : [...value, n])}>
          <Icon name={ICON[n]} size={16} />
          {NICHE_LABEL[n]}
        </button>
      ))}
      <p className="t-cap muted crowd-note">Based on places near the board. Not audience measurement.</p>
    </fieldset>
  );
}
