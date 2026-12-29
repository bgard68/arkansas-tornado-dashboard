// Street names along their streets: where on a line a name can stand, at what angle, and which
// names are shown. Pure code, no DOM. All positions are { x, y } in pixels of one frame.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  /** As map.css draws a name, in pixels. */
  const LINE_HEIGHT = 13;
  /** A street may bend this far, in pixels, from a straight line under its name. */
  const MOST_BEND = 3;
  /** From this slope on, 75 degrees, a street counts as running north and south. */
  const STEEP = (75 * Math.PI) / 180;
  /** A street is this much longer than its name, so that the name does not reach over its ends. */
  const ROOM_AT_ENDS = 8;
  /** The same name is not written again closer than this. A long street is often several lines. */
  const SAME_NAME_APART = 320;
  const MOST_NAMES = 60;
  /** A small map gets fewer: one name for this many square pixels. */
  const MAP_FOR_ONE_NAME = 12_000;

  const apart = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

  /** The part of the segment a-b inside the box, as [from, to], or null when none is. */
  function cutToBox(a, b, box) {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    let [from, to] = [0, 1];
    for (const [step, room] of [[-dx, a.x - box.left], [dx, box.right - a.x], [-dy, a.y - box.top], [dy, box.bottom - a.y]]) {
      if (step === 0 && room < 0) return null;
      if (step < 0) from = Math.max(from, room / step);
      if (step > 0) to = Math.min(to, room / step);
    }
    if (from >= to) return null;
    const at = (share) => ({ x: a.x + share * dx, y: a.y + share * dy });
    return [from === 0 ? a : at(from), to === 1 ? b : at(to)];
  }

  /** The pieces of a line that lie inside the box, each a list of two or more points. */
  function piecesInside(points, box) {
    const pieces = [];
    for (let i = 1; i < points.length; i += 1) {
      const cut = cutToBox(points[i - 1], points[i], box);
      if (cut === null) continue;
      if (pieces.length > 0 && pieces.at(-1).at(-1) === cut[0]) pieces.at(-1).push(cut[1]);
      else pieces.push(cut);
    }
    return pieces;
  }

  /** How far the points between two others are from the straight line through those two, at most. */
  function bend(points, from, to) {
    const [a, b] = [points[from], points[to]];
    const length = apart(a, b);
    let most = 0;
    for (let i = from + 1; i < to; i += 1) {
      const off = length === 0 ? apart(a, points[i])
        : Math.abs((b.x - a.x) * (points[i].y - a.y) - (b.y - a.y) * (points[i].x - a.x)) / length;
      most = Math.max(most, off);
    }
    return most;
  }

  /**
   * The longest nearly straight stretch of a line inside the box, as { length, point, angle }:
   * its middle, and its slope in radians, turned so that a name on it is never upside down.
   * Null when no part of the line is inside.
   */
  function straightStretch(points, box) {
    let best = null;
    for (const piece of piecesInside(points, box)) {
      let from = 0;
      for (let to = 1; to < piece.length; to += 1) {
        while (from < to - 1 && bend(piece, from, to) > MOST_BEND) from += 1;
        const length = apart(piece[from], piece[to]);
        if (length > 0 && (best === null || length > best.length)) best = { length, a: piece[from], b: piece[to] };
      }
    }
    if (best === null) return null;
    const { length, a, b } = best;
    const slope = Math.atan2(b.y - a.y, b.x - a.x);
    // Streets that run about north and south all read upward, whichever way they lean.
    let angle = slope;
    if (slope > STEEP) angle -= Math.PI;
    if (slope <= STEEP - Math.PI) angle += Math.PI;
    return { length, point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, angle };
  }

  /** The room a slanted name takes: a row of small boxes, since one box around it all would be far too large. */
  function boxesAlong({ point, angle, width }) {
    const count = Math.max(1, Math.ceil(width / LINE_HEIGHT));
    const step = width / count;
    return Array.from({ length: count }, (_, i) => {
      const along = (i + 0.5) * step - width / 2;
      return Core.roomAround({ width: step, height: LINE_HEIGHT }, { x: point.x + along * Math.cos(angle), y: point.y + along * Math.sin(angle) });
    });
  }

  const mostStreetNames = ({ left, right, top, bottom }) => (
    Math.min(MOST_NAMES, Math.floor(((right - left) * (bottom - top)) / MAP_FOR_ONE_NAME)));

  /**
   * The names to show. A candidate is { name, classId, width, length, point, angle }, with the
   * stretch from straightStretch() and the width of the name. Main roads come first, then the
   * streets with the longest stretch. A name is left out when it does not fit on its stretch,
   * when it would be cut off by `view`, touch a box in `taken` or another name, come within
   * `clearance` of `path` or of one of `paths`, each { points, clearance }, or stand too near
   * the same name.
   */
  function chooseStreetNames({ candidates, view, taken, path, clearance, paths = [] }) {
    const most = mostStreetNames(view);
    const chosen = [];
    const boxes = [...taken];
    const lines = [{ points: path, clearance }, ...paths];
    const ranked = candidates.filter(({ length, width }) => length >= width + ROOM_AT_ENDS)
      .sort((a, b) => a.classId - b.classId || b.length - a.length);
    for (const candidate of ranked) {
      if (chosen.length >= most) break;
      if (chosen.some(({ name, point }) => name === candidate.name && apart(point, candidate.point) < SAME_NAME_APART)) continue;
      const own = boxesAlong(candidate);
      if (!own.every((box) => Core.hasRoom(box, { view, taken: boxes, path: [], clearance: 0 })
        && lines.every((line) => Core.hasRoom(box, { view, taken: [], path: line.points, clearance: line.clearance })))) continue;
      boxes.push(...own);
      chosen.push(candidate);
    }
    return chosen;
  }

  Object.assign(Core, { SAME_NAME_APART, MOST_STREET_NAMES: MOST_NAMES, straightStretch, mostStreetNames, chooseStreetNames });
})();
