// The five figures every source gives for a tornado or a part of one: rating, injuries, deaths,
// length and width. One place for their limits, for reading them, and for combining parts.
import { checkedCount, checkedNumber, parseRating, UNRATED } from './codes.mjs';

const LIMITS = { ef: 5, inj: 5_000, fat: 1_000, lenMi: 400, widYd: 6_000 };

/** Checked figures from source text. The sources write width 0 when none was recorded: null here. */
export function readImpact({ rating, inj, fat, lenMi, widYd }) {
  return {
    ef: parseRating(rating),
    inj: checkedCount(inj, LIMITS.inj, 'Injuries'),
    fat: checkedCount(fat, LIMITS.fat, 'Deaths'),
    lenMi: checkedNumber(lenMi, 0, LIMITS.lenMi, 'Length'),
    widYd: checkedNumber(widYd, 0, LIMITS.widYd, 'Width') || null,
  };
}

/** Figures for a track recorded in parts: highest rating and width, summed casualties and length. */
export function combineImpacts(parts) {
  const sum = (key) => parts.reduce((total, part) => total + part[key], 0);
  return {
    ef: Math.max(...parts.map((part) => part.ef)),
    inj: sum('inj'),
    fat: sum('fat'),
    lenMi: Number(sum('lenMi').toFixed(2)),
    widYd: Math.max(...parts.map((part) => part.widYd ?? 0)) || null,
  };
}

export function isImpact(part) {
  const within = (key, min) => Number.isFinite(part[key]) && part[key] >= min && part[key] <= LIMITS[key];
  return Number.isInteger(part.ef) && within('ef', UNRATED)
    && Number.isInteger(part.inj) && within('inj', 0) && Number.isInteger(part.fat) && within('fat', 0)
    && within('lenMi', 0) && (part.widYd === null || within('widYd', 1));
}
