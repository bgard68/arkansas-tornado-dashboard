// The unit of the roads build and lengths in it. Pure: points in, metres out.
//
// A point is [lat, lon] in ten-thousandths of a degree, like everywhere in the roads build;
// a place between two points of a line need not be a whole number of them.
import { COORDINATE_DECIMALS } from './config.mjs';

/** How many of the build's units make a degree: positions have four decimals. */
export const UNITS_PER_DEGREE = 10 ** COORDINATE_DECIMALS;
/** A degree of latitude is taken as 111,320 metres, a little more than it is in these states. */
export const METRES_PER_UNIT = 111_320 / UNITS_PER_DEGREE;

/** How many metres one unit of longitude is at a latitude, which is given in units too. */
export const eastMetresPerUnit = (lat) => METRES_PER_UNIT * Math.cos((lat / UNITS_PER_DEGREE) * (Math.PI / 180));

/** Metres between two points. East-west distances use the latitude halfway between them. */
export function metresBetween([latA, lonA], [latB, lonB]) {
  return Math.hypot((lonB - lonA) * eastMetresPerUnit((latA + latB) / 2), (latB - latA) * METRES_PER_UNIT);
}

/** How far along a line each of its points lies, in metres from the first. */
export function metresAlong(points) {
  const along = [0];
  for (let index = 1; index < points.length; index += 1) along.push(along[index - 1] + metresBetween(points[index - 1], points[index]));
  return along;
}

/** The length of a line in metres. */
export const lineMetres = (points) => metresAlong(points).at(-1);
