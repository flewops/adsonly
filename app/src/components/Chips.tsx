import { fmtDate } from '../domain/dates';
import type { Board, Certainty } from '../domain/types';
import { Icon, RingGlyph, type IconName } from './Icon';
import type { Tone } from './labels';

export const CERTAINTY: Record<Certainty, { label: string; ring: 'solid' | 'dashed' | 'hollow'; hint: string }> = {
  BOOKABLE_NOW: { label: 'Bookable now', ring: 'solid', hint: 'Confirmed on the spot' },
  OWNER_CONFIRMS: { label: 'Owner confirms', ring: 'dashed', hint: 'The owner replies within 24 hours' },
  ENQUIRY_ONLY: { label: 'Enquiry only', ring: 'hollow', hint: 'Ask first, no payment yet' },
};

/** Availability: a shape and a label. `compact` drops the chip container for cards and previews. */
export function CertaintyChip({ certainty, compact }: { certainty: Certainty; compact?: boolean }) {
  const c = CERTAINTY[certainty];
  return (
    <span className={compact ? 'cert' : `chip chip-cert chip-${certainty.toLowerCase()}`} title={c.hint}>
      <RingGlyph kind={c.ring} size={compact ? 13 : 14} />
      {c.label}
    </span>
  );
}

export function LicenceChip({ licence }: { licence: Board['licence'] }) {
  const map: Record<Board['licence']['state'], { label: string; icon: IconName; tone: string }> = {
    CHECKED: { label: licence.checkedOn ? `Licence checked ${fmtDate(licence.checkedOn)}` : 'Licence checked', icon: 'shield-check', tone: 'ok' },
    UNCHECKED: { label: 'Licence not checked', icon: 'shield', tone: 'warn' },
    EXPIRED: { label: 'Licence expired', icon: 'shield-alert', tone: 'danger' },
  };
  const m = map[licence.state];
  return (
    <span className={`chip chip-lic chip-${m.tone}`}>
      <Icon name={m.icon} size={14} />
      {m.label}
    </span>
  );
}

const TONE_CLASS: Record<Tone, string> = { neutral: '', ink: 'chip-ink', money: 'chip-money', warn: 'chip-warn', danger: 'chip-danger', info: 'chip-info' };

/** A status from the booking engine: always an icon and a label, never colour alone. */
export function StatusChip({ label, tone, icon }: { label: string; tone: Tone; icon: IconName }) {
  return (
    <span className={`chip ${TONE_CLASS[tone]}`}>
      <Icon name={icon} size={14} />
      {label}
    </span>
  );
}
