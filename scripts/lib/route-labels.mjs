// The route numbers of a roads file: where each goes, on the drawn line of its numbered
// route and about evenly along it, and the order the file lists them in. Pure: roads in,
// numbers with a place each out, in a fixed order.
//
// A point is [lat, lon] in ten-thousandths of a degree, like everywhere in the roads build.
import { ROADS } from './config.mjs';
import { indexLines } from './near-lines.mjs';
import { metresAlong, metresBetween, UNITS_PER_DEGREE } from './road-measure.mjs';
import { joinRoads } from './road-network.mjs';
import { NUMBERED_CLASS_IDS } from './route-number.mjs';
import { workLimit } from './work-limit.mjs';

// --- The order ---

/**
 * The places of one route from one end of it to the other: from the place farthest from the
 * middle of them all, always on to the nearest place not yet taken. A route in several pieces,
 * or one that turns back on itself, comes out in an order that is near enough.
 */
function fromEndToEnd(places, work) {
  if (places.length < 3) return places;
  const middle = [0, 1].map((at) => places.reduce((sum, place) => sum + place[at], 0) / places.length);
  let last = 0;
  for (const [index, place] of places.entries()) {
    if (metresBetween(place, middle) > metresBetween(places[last], middle)) last = index;
  }
  const rest = places.map((_, index) => index).filter((index) => index !== last);
  const order = [places[last]];
  while (rest.length > 0) {
    // Every place still to come is measured: the number of places squared, for all of a route.
    work.spend(rest.length);
    let [nearest, metres] = [0, Infinity];
    for (const [at, index] of rest.entries()) {
      const here = metresBetween(places[last], places[index]);
      if (here < metres) [nearest, metres] = [at, here];
    }
    [last] = rest.splice(nearest, 1);
    order.push(places[last]);
  }
  return order;
}

/**
 * The places of one route in rounds: its middle place, then the middle of each half, then of
 * each quarter, and so on, so that the rounds up to any one are spread about evenly.
 */
function inRounds(places) {
  const rounds = [];
  let spans = places.length > 0 ? [[0, places.length]] : [];
  while (spans.length > 0) {
    const halves = [];
    rounds.push(spans.map(([from, to]) => {
      const middle = Math.floor((from + to) / 2);
      if (middle > from) halves.push([from, middle]);
      if (to > middle + 1) halves.push([middle + 1, to]);
      return places[middle];
    }));
    spans = halves;
  }
  return rounds;
}

/**
 * The route numbers as the file lists them, [classId, number, lat, lon] in degrees. The page
 * takes them in this order and leaves out one that would cover a number already written, so
 * the order decides which numbers a zoomed-out map shows. All numbers of the most important
 * class come first, then those of the next. Within a class the middle of every route comes
 * first, then the middle of each half of every route, and so on; within such a round the
 * routes keep the order they are given in.
 * @param {{classId: number, number: number, places: number[][]}[]} routes each with a place or more
 * @param {{spend: (count: number) => void}} work
 * @returns {number[][]}
 */
export function inMapOrder(routes, work) {
  const labels = [];
  for (const classId of NUMBERED_CLASS_IDS) {
    const ofClass = routes.filter((route) => route.classId === classId);
    const rounds = ofClass.map(({ places }) => inRounds(fromEndToEnd(places, work)));
    const most = rounds.reduce((length, each) => Math.max(length, each.length), 0);
    for (let round = 0; round < most; round += 1) {
      for (const [index, { number }] of ofClass.entries()) {
        for (const [lat, lon] of rounds[index][round] ?? []) labels.push([classId, number, lat / UNITS_PER_DEGREE, lon / UNITS_PER_DEGREE]);
      }
    }
  }
  return labels;
}

// --- The places ---

/** `count` places on a line: the middle of each of `count` parts of equal length. */
function spreadAlong(points, along, count) {
  const places = [];
  let index = 1;
  for (let part = 0; part < count; part += 1) {
    const target = ((part + 0.5) * along.at(-1)) / count;
    while (along[index] < target) index += 1;
    const share = (target - along[index - 1]) / (along[index] - along[index - 1]);
    places.push([0, 1].map((at) => points[index - 1][at] + share * (points[index][at] - points[index - 1][at])));
  }
  return places;
}

/**
 * The connected pieces of a route: for each of its joined lines, which piece it belongs to
 * and how long that piece is in all. Joined lines end where the route forks or stops, so two
 * lines belong to one piece when they share an end point, directly or through others. The
 * two sides of a divided highway are one piece only where the source joins them.
 * @param {{points: number[][], along: number[]}[]} lines
 * @param {{spend: (count: number) => void}} work
 * @returns {{piece: number, metres: number}[]} one for each line, in the order of the lines
 */
function connectedPieces(lines, work) {
  const pieceOf = lines.map((_, index) => index);
  const find = (index) => {
    let piece = index;
    while (pieceOf[piece] !== piece) piece = pieceOf[piece];
    // Every line passed on the way now points straight at its piece, so no way is walked twice.
    for (let at = index; pieceOf[at] !== piece;) [at, pieceOf[at]] = [pieceOf[at], piece];
    return piece;
  };
  const firstAt = new Map();
  for (const [index, { points }] of lines.entries()) {
    for (const [lat, lon] of [points[0], points.at(-1)]) {
      const key = `${lat} ${lon}`;
      work.spend(1);
      if (firstAt.has(key)) pieceOf[find(index)] = find(firstAt.get(key));
      else firstAt.set(key, index);
    }
  }
  const metres = new Map();
  for (const [index, { along }] of lines.entries()) metres.set(find(index), (metres.get(find(index)) ?? 0) + along.at(-1));
  return lines.map((_, index) => ({ piece: find(index), metres: metres.get(find(index)) }));
}

/** The roads of each route together, the most important class first and then by number. */
function byRoute(roads) {
  const routes = new Map();
  for (const { classId, number, points } of roads) {
    const key = `${classId} ${number}`;
    if (!routes.has(key)) routes.set(key, { classId, number, roads: [] });
    routes.get(key).roads.push({ classId, points });
  }
  return [...routes.values()].sort((a, b) => a.classId - b.classId || a.number - b.number);
}

/**
 * The route numbers of a file, [classId, number, lat, lon] in degrees, in the order the page
 * takes them: see inMapOrder.
 *
 * A route gets numbers only if `mayCarry(classId, number)` says so: see listedRoutes in
 * scripts/lib/route-number.mjs. One whose lines in the state are shorter than
 * `shortestMetres` together gets none either: a few metres under a route's name are more
 * often a slip in the source than a road anyone knows by that number. For the same reason
 * a connected piece of a route that is shorter than `shortestMetres` gets no number, however
 * long the rest of the route is: the source names a short stretch of another road after a
 * route now and then, such as 900 metres of Interstate 35E in Dallas after Interstate 35.
 *
 * The source lists a route as many roads: each side of a divided highway on its own, and a
 * route may be in several pieces. So the roads of a route are joined into lines, the longest
 * line is taken first, and each line is given a place for about every `everyMetres` of its
 * length, and one when it is shorter. A place is moved onto the nearest drawn line of the
 * route's class, and left out when none runs within `snapMetres`: where a U.S. highway runs
 * along an interstate, or a state highway along either, the line there is drawn as the more
 * important road, and the route has no number on that stretch. A place is also left out when
 * the route has a number within `apartMetres` already, which is what keeps the second side of
 * a divided highway, and a short piece beside a long one, from getting a number of its own.
 *
 * `counts` says for each class that carries numbers how many routes and numbers it has, how
 * many places were left out for either reason (`offRoad`, `tooClose`), and which routes got
 * no number at all, each as [number, metres of its lines]: those not allowed (`unlisted`),
 * those too short (`tooShort`), and those that are listed and long enough and have no line
 * of their own anywhere, or only short pieces (`without`). `stubs` lists the short pieces
 * that were passed over, each as [number, metres of the piece, lat, lon of one of its ends
 * in degrees].
 * `work` counts the steps and stops them at its limit: see scripts/lib/work-limit.mjs. The
 * steps depend on the order of the roads; the result does not.
 * @param {{classId: number, number: number, points: number[][]}[]} numbered the roads that
 *   carry a number: see scripts/lib/route-number.mjs
 * @param {{classId: number, points: number[][]}[]} drawn the lines of the file, thinned
 * @param {(classId: number, number: number) => boolean} mayCarry
 * @param {{spend: (count: number) => void}} [work]
 * @param {{spacing: Map<number, {everyMetres: number, apartMetres: number}>, snapMetres: number, shortestMetres: number}} [settings]
 */
export function placeRouteLabels(numbered, drawn, mayCarry, work = workLimit(ROADS.labels.maxWorkSteps, 'These route numbers'), settings = ROADS.labels) {
  const { spacing, snapMetres, shortestMetres } = settings;
  const linesOf = (classId) => drawn.filter((line) => line.classId === classId).map(({ points }) => points);
  const indexes = new Map(NUMBERED_CLASS_IDS.map((classId) => [classId, indexLines(linesOf(classId), work)]));
  const counts = new Map(NUMBERED_CLASS_IDS.map((classId) => [classId, { routes: 0, labels: 0, offRoad: 0, tooClose: 0, unlisted: [], tooShort: [], stubs: [], without: [] }]));
  const placed = [];
  for (const { classId, number, roads } of byRoute(numbered)) {
    const [index, count] = [indexes.get(classId), counts.get(classId)];
    if (index === undefined || !spacing.has(classId)) throw new Error(`Roads of class ${classId} carry no route numbers`);
    const { everyMetres, apartMetres } = spacing.get(classId);
    const lines = joinRoads(roads, [classId], work).map(({ points }) => ({ points, along: metresAlong(points) }));
    const metres = lines.reduce((sum, { along }) => sum + along.at(-1), 0);
    if (mayCarry(classId, number) !== true) {
      count.unlisted.push([number, metres]);
      continue;
    }
    if (metres < shortestMetres) {
      count.tooShort.push([number, metres]);
      continue;
    }
    const places = [];
    const pieces = connectedPieces(lines, work);
    const passedOver = new Set();
    const whole = lines.map((line, at) => ({ ...line, ...pieces[at] }));
    // The longest first; lines of one length keep the fixed order that joining gives them.
    for (const { points, along, piece, metres: pieceMetres } of whole.sort((a, b) => b.along.at(-1) - a.along.at(-1))) {
      if (pieceMetres < shortestMetres) {
        // Counted once for each piece, at the first end of its longest line.
        if (!passedOver.has(piece)) count.stubs.push([number, pieceMetres, points[0][0] / UNITS_PER_DEGREE, points[0][1] / UNITS_PER_DEGREE]);
        passedOver.add(piece);
        continue;
      }
      for (const place of spreadAlong(points, along, Math.max(1, Math.round(along.at(-1) / everyMetres)))) {
        const { metres: away, point } = index.nearest(place);
        if (!(away <= snapMetres)) {
          count.offRoad += 1;
          continue;
        }
        const onRoad = point.map(Math.round);
        // Every number the route has so far is measured against the new place.
        work.spend(places.length);
        if (places.some((other) => metresBetween(other, onRoad) < apartMetres)) count.tooClose += 1;
        else places.push(onRoad);
      }
    }
    if (places.length === 0) {
      count.without.push([number, metres]);
      continue;
    }
    placed.push({ classId, number, places });
    count.routes += 1;
    count.labels += places.length;
  }
  return { labels: inMapOrder(placed, work), counts };
}
