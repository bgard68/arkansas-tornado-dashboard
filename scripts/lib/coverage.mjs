// What NCEI covers in the current year. Each NWS office files on its own, so a month is covered
// for one office and not for another.
import { SPC_LAST_YEAR } from './config.mjs';
import { filingKey } from './ncei.mjs';
import { ARKANSAS } from './states.mjs';
import { epochToCst } from './time.mjs';

/**
 * Whether the official lists already cover a survey, so that a survey they lack is a question
 * for the report and not a new tornado. A track surveyed by two of the state's offices is covered only
 * when both have filed.
 */
export function isCovered({ epoch, offices }, filed, state = ARKANSAS) {
  const { date } = epochToCst(epoch);
  if (Number(date.slice(0, 4)) <= SPC_LAST_YEAR) return true;
  const local = offices.filter((office) => state.offices.includes(office));
  const responsible = local.length > 0 ? local : offices;
  const month = date.slice(0, 7).replace('-', '');
  return responsible.length > 0 && responsible.every((office) => filed.has(filingKey(office, month)));
}

/** Readable coverage, such as "Tornadoes 2026-01 to 2026-08; nothing filed yet by LZK for 2026-08". */
export function describeCoverage(filed, year, state = ARKANSAS) {
  const months = Array.from({ length: 12 }, (_, index) => `${year}${String(index + 1).padStart(2, '0')}`);
  const isFiled = (office, month) => filed.has(filingKey(office, month));
  const last = months.findLastIndex((month) => state.offices.some((office) => isFiled(office, month)));
  if (last < 0) throw new Error(`No ${state.name} office has filed anything with NCEI for ${year}`);
  const readable = (month) => `${month.slice(0, 4)}-${month.slice(4)}`;
  const gaps = months.slice(0, last + 1).flatMap((month) => {
    const absent = state.offices.filter((office) => !isFiled(office, month));
    return absent.length > 0 ? [`${absent.join(', ')} for ${readable(month)}`] : [];
  });
  return `Tornadoes ${readable(months[0])} to ${readable(months[last])}`
    + (gaps.length > 0 ? `; nothing filed yet by ${gaps.join('; ')}` : '');
}
