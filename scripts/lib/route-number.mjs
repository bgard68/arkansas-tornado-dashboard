// Which roads carry a route number on the map, and what the number is. Pure.
//
// The name of a road comes from the Census file, so nothing of it is passed on: a name either
// is exactly one of the forms below, and gives a whole number, or gives nothing. A number on
// the map must never be wrong; a road without one is acceptable.
import { INTERSTATE, STATE_HIGHWAY, US_HIGHWAY } from './road-classes.mjs';

/**
 * The whole name, for each class that carries numbers. The Census writes an interstate as
 * "I- 40", with a space after the hyphen, a U.S. highway as "US Hwy 67", and a state highway
 * as "State Hwy 7" or "State Rte 7". A number has no leading zero, and one to three digits;
 * a state highway's may have four, as Louisiana numbers its routes into the thousands.
 * Anything more is another road and gets no number: a business route, bypass, spur, loop or
 * alternate ("US Hwy 71 Bus", "State Spur 5"), a direction ("E US Hwy 64", "US Hwy 64 E"), an
 * old alignment, a lane for buses and car pools, and a route with a letter or a part of its
 * own, such as "I- 35 E" in Texas, "US Hwy 11E" in Tennessee, "State Hwy A" in Missouri and
 * "State Rte 3132-1" in Louisiana.
 */
const NAME_FORMS = new Map([
  [INTERSTATE, /^I- ([1-9][0-9]{0,2})$/],
  [US_HIGHWAY, /^US Hwy ([1-9][0-9]{0,2})$/],
  [STATE_HIGHWAY, /^State (?:Hwy|Rte) ([1-9][0-9]{0,3})$/],
]);

/** The classes of road whose routes carry a number, most important first. */
export const NUMBERED_CLASS_IDS = [...NAME_FORMS.keys()];

/**
 * The classes whose numbers must be on a state's list, and what the list is called there:
 * see `listed` in scripts/lib/config.mjs. The names in the Census files carry designations
 * that are stale or wrong, such as an interstate that was renumbered, a U.S. highway that no
 * longer exists, and a state highway filed as a U.S. highway of the same number. A name alone
 * therefore never puts an interstate or a U.S. number on the map.
 */
const LIST_OF_CLASS = new Map([[INTERSTATE, 'interstates'], [US_HIGHWAY, 'usHighways']]);

/**
 * Which routes of a state may carry their number, as `mayCarry(classId, number)`. An
 * interstate or a U.S. highway may only when its number is on the state's list; with no list
 * at all, none may. A state highway needs no list. No other class carries a number.
 * @param {{interstates?: number[], usHighways?: number[]}} [lists]
 * @returns {(classId: number, number: number) => boolean}
 */
export function listedRoutes(lists) {
  const listed = new Map([...LIST_OF_CLASS].map(([classId, key]) => [classId, new Set(Object.hasOwn(lists ?? {}, key) ? lists[key] : [])]));
  return (classId, number) => NAME_FORMS.has(classId) && (!listed.has(classId) || listed.get(classId).has(number));
}

/**
 * The route number of a road of class `classId` that the source calls `name`, or null when it
 * gets none. An interstate that is only a secondary road has another class, and so no number.
 * @param {number} classId
 * @param {unknown} name
 * @returns {number | null}
 */
export function routeNumber(classId, name) {
  const form = NAME_FORMS.get(classId);
  const digits = form !== undefined && typeof name === 'string' ? form.exec(name)?.[1] : undefined;
  return digits === undefined ? null : Number(digits);
}
