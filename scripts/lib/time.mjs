// Time rules in one place: Central Standard Time (UTC-6) all year, and the data window.
import { SPC_LAST_YEAR, YEARS_COVERED } from './config.mjs';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const CST_OFFSET = 6 * 60 * MINUTE;
/** A "night" runs from noon CST to noon CST. */
const NIGHT_START_UTC = 'T18:00:00Z';
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** Epoch ms for a CST date and time; NaN when either is not a real calendar value. */
export function cstToEpoch(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  const utc = Date.parse(`${date}T${time}:00Z`);
  if (Number.isNaN(utc) || new Date(utc).toISOString().slice(0, 10) !== date) return NaN;
  return utc + CST_OFFSET;
}

export function epochToCst(epoch) {
  const iso = new Date(epoch - CST_OFFSET).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/** NCEI writes "07-MAR-26 05:37:00", with records from 1950 on. Returns epoch ms, or NaN. */
export function nceiToEpoch(text) {
  const parts = /^(\d{2})-([A-Z]{3})-(\d{2}) (\d{2}:\d{2}):\d{2}$/.exec(text);
  if (!parts) return NaN;
  const month = MONTHS.indexOf(parts[2]) + 1;
  const century = Number(parts[3]) >= 50 ? '19' : '20';
  return cstToEpoch(`${century}${parts[3]}-${String(month).padStart(2, '0')}-${parts[1]}`, parts[4]);
}

export function isoSeconds(epoch) {
  return new Date(epoch).toISOString().replace('.000Z', 'Z');
}

export const minutesBetween = (a, b) => Math.abs(a - b) / MINUTE;

/** The data window and the last-night window for the evening of `night` (YYYY-MM-DD). */
export function windowForNight(night) {
  const start = Date.parse(`${night}${NIGHT_START_UTC}`);
  if (Number.isNaN(cstToEpoch(night, '12:00'))) throw new Error(`Not a calendar date: ${night}`);
  const end = start + DAY;
  const lastDay = new Date(end).toISOString().slice(0, 10);
  const endYear = Number(lastDay.slice(0, 4));
  if (endYear !== SPC_LAST_YEAR + 1) {
    throw new Error(`The night of ${night} ends in ${endYear}, but this release covers nights that end in `
      + `${SPC_LAST_YEAR + 1}. For a yearly rollover, change SPC_LAST_YEAR and DEFAULT_NIGHT in `
      + 'scripts/lib/config.mjs once SPC has published that year; see "Yearly rollover" in docs/DATA.md.');
  }
  const startYear = endYear - YEARS_COVERED + 1;
  return {
    data: { startYear, endYear, start: `${startYear}-01-01`, end: lastDay },
    night: { nightOf: night, start, end },
  };
}
