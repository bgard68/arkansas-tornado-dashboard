// Route numbers on the map, each on a small road sign: which of them are shown, from which zoom,
// and the room each takes. Pure code, no DOM. They come from a roads file, the most important first.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  // A sign by kind of road, in pixels as map.css draws it: its height, the room beside the
  // number on each side, and its least width. The border lies inside these.
  const SIGNS = new Map([
    [1, { height: 22, padding: 5, leastWidth: 22 }], // interstate: a shield
    [2, { height: 22, padding: 5, leastWidth: 22 }], // U.S. highway: a shield
    [3, { height: 20, padding: 7, leastWidth: 28 }], // state highway: an oval
  ]);
  /**
   * A kind of road whose numbers start later than its lines. State highways are drawn from zoom
   * 8.5, but there are so many that their numbers would cover the map before zoom 10.
   */
  const NUMBERS_FROM_ZOOM = new Map([[3, 10]]);
  /** The same route is not signed again closer than this, so a road is not a row of signs. */
  const SAME_ROUTE_NUMBER_APART = 200;
  /** More signs than this on one map would be read before the paths are. */
  const MOST_ROUTE_NUMBERS = 30;
  /** A small map gets fewer: one sign for this many square pixels, which is ten on a phone. */
  const MAP_FOR_ONE_SIGN = 12_000;

  /**
   * Of a state's route numbers, the ones to show at this zoom: those of the kinds of road in
   * `kindIds`, whose lines are on the map, but for a kind whose numbers start later than its lines.
   * The zoom is steadied first: it arrives as 9.999999999999998 as often as 10.
   */
  const routeNumbersAt = (labels, kindIds, zoom) => labels.filter(({ classId }) => (
    kindIds.includes(classId) && Core.steadyZoom(zoom) >= (NUMBERS_FROM_ZOOM.get(classId) ?? -Infinity)));

  /** The size of the sign for a road of this kind around a number whose text is `textWidth` wide. */
  function routeSignSize(classId, textWidth) {
    const { height, padding, leastWidth } = SIGNS.get(classId);
    return { width: Math.max(leastWidth, textWidth + 2 * padding), height };
  }

  /** One list from several, taking from each in turn, so that no list has to wait for all of another. */
  function inTurn(lists) {
    const merged = [];
    const longest = Math.max(0, ...lists.map(({ length }) => length));
    for (let at = 0; at < longest; at += 1) {
      for (const list of lists) {
        if (at < list.length) merged.push(list[at]);
      }
    }
    return merged;
  }

  /** How many signs a map of this size may show, `view` being its { left, right, top, bottom } box. */
  const mostRouteNumbers = ({ left, right, top, bottom }) => (
    Math.min(MOST_ROUTE_NUMBERS, Math.floor(((right - left) * (bottom - top)) / MAP_FOR_ONE_SIGN)));

  /**
   * The signs to show, of `candidates` in their order, which is the order of the roads file: the
   * first that fits wins its place. A candidate is { text, width, height, point: { x, y } }:
   * `text` names its route, such as "US 67", and the size is that of its sign, which map.css
   * centers on its point. One is left out when it would be cut off by `view`, touch a box in
   * `taken` or a sign already chosen, come within `clearance` of `path`, or stand too near
   * another sign of the same route. All are in pixels of one frame; `path` is a list of { x, y }
   * and may be empty.
   */
  function chooseRouteNumbers({ candidates, view, taken, path, clearance }) {
    const most = mostRouteNumbers(view);
    const chosen = [];
    const boxes = [...taken];
    for (const candidate of candidates) {
      if (chosen.length === most) break;
      const { text, point } = candidate;
      const box = Core.roomAround(candidate, point);
      if (!Core.hasRoom(box, { view, taken: boxes, path, clearance })) continue;
      const isNear = (other) => other.text === text
        && Math.hypot(other.point.x - point.x, other.point.y - point.y) < SAME_ROUTE_NUMBER_APART;
      if (chosen.some(isNear)) continue;
      boxes.push(box);
      chosen.push(candidate);
    }
    return chosen;
  }

  Object.assign(Core, {
    SAME_ROUTE_NUMBER_APART, MOST_ROUTE_NUMBERS, routeNumbersAt, routeSignSize, inTurn, mostRouteNumbers, chooseRouteNumbers,
  });
})();
