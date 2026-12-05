import type { ISODate } from './types';

// All calendar maths is done in IST (UTC+5:30) so results never depend on the viewer's time zone.
const IST_MS = 330 * 60_000;
const DAY = 86_400_000;
export const HOUR = 3_600_000;
export const MINUTE = 60_000;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const dayNumber = (iso: ISODate): number => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY;
};
const fromDayNumber = (n: number): ISODate => new Date(n * DAY).toISOString().slice(0, 10);

export const addDays = (iso: ISODate, n: number): ISODate => fromDayNumber(dayNumber(iso) + n);
export const diffDays = (a: ISODate, b: ISODate): number => dayNumber(a) - dayNumber(b);
export const compareDates = (a: ISODate, b: ISODate): number => dayNumber(a) - dayNumber(b);

/** IST calendar day of an instant. */
export const isoOf = (ms: number): ISODate => fromDayNumber(Math.floor((ms + IST_MS) / DAY));

/** Instant for `hour` o'clock IST on a calendar day. */
export const atHour = (iso: ISODate, hour: number): number => dayNumber(iso) * DAY - IST_MS + hour * HOUR;

export const parseDemoStart = (s: string): number => new Date(s).getTime();

const parts = (iso: ISODate) => {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d, dow: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
};

export const dowOf = (iso: ISODate): number => parts(iso).dow;
export const monthName = (iso: ISODate): string => `${MONTHS_LONG[parts(iso).m - 1]} ${parts(iso).y}`;
export const dayOfMonth = (iso: ISODate): number => parts(iso).d;
export const firstOfMonth = (iso: ISODate): ISODate => `${iso.slice(0, 8)}01`;
export const addMonths = (iso: ISODate, n: number): ISODate => {
  const { y, m } = parts(iso);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-01`;
};
export const daysInMonth = (iso: ISODate): number => {
  const { y, m } = parts(iso);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** "27 Oct" */
export const fmtDate = (iso: ISODate): string => `${parts(iso).d} ${MONTHS[parts(iso).m - 1]}`;
/** "Tue, 27 Oct" */
export const fmtDateDow = (iso: ISODate): string => `${DOW[parts(iso).dow]}, ${fmtDate(iso)}`;
/** "27 Oct 2026" */
export const fmtDateFull = (iso: ISODate): string => `${fmtDate(iso)} ${parts(iso).y}`;

const istParts = (ms: number) => {
  const d = new Date(ms + IST_MS);
  return { h: d.getUTCHours(), min: d.getUTCMinutes() };
};
/** "10:00 am" */
export const fmtTime = (ms: number): string => {
  const { h, min } = istParts(ms);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(min).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};
/** "Tue, 27 Oct, 10:00 am" */
export const fmtDateTime = (ms: number): string => `${fmtDateDow(isoOf(ms))}, ${fmtTime(ms)}`;
/** "27 Oct, 10:00 am" */
export const fmtDateTimeShort = (ms: number): string => `${fmtDate(isoOf(ms))}, ${fmtTime(ms)}`;

/** "23h 41m", "2d 4h", "12m" */
export const fmtDuration = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / MINUTE));
  const d = Math.floor(total / 1440);
  const h = Math.floor((total % 1440) / 60);
  const m = total % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}m`;
};

export const fmtRange = (start: ISODate, endExclusive: ISODate): string =>
  `${fmtDate(start)} – ${fmtDate(addDays(endExclusive, -1))}`;
