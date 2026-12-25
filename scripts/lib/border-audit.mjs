// Checks SPC's state assignment against the map, in both directions. Reports; changes nothing.
import { boundsOf, pointToPathMiles, samplePath } from './geometry.mjs';
import { ARKANSAS } from './states.mjs';

const SAMPLE_MILES = 0.05;

/** Edges that belong to one county only: together they are the state line. */
function stateLine(counties) {
  const edges = new Map();
  for (const ring of counties.flatMap((county) => county.polygons.flat())) {
    for (let index = 1; index < ring.length; index += 1) {
      const edge = [ring[index - 1], ring[index]];
      const key = edge.map(String).sort().join('|');
      edges.set(key, edges.has(key) ? null : edge);
    }
  }
  return [...edges.values()].filter(Boolean);
}

/** SPC tornadoes with no part in the state on record whose line or point still falls in it. */
export function auditNeighbours(elsewhere, counties, stateLookup, report, state = ARKANSAS) {
  const line = stateLine(counties);
  const box = boundsOf(counties.flatMap((county) => county.polygons.flat(2)));
  for (const row of elsewhere) {
    const track = boundsOf(row.path);
    if (track.north < box.south || track.south > box.north || track.east < box.west || track.west > box.east) continue;
    const samples = samplePath(row.path, SAMPLE_MILES);
    const inside = samples.filter(stateLookup.inState);
    if (inside.length === 0) continue;
    const depth = Math.max(...inside.map((point) => Math.min(...line.map((edge) => pointToPathMiles(point, edge)))));
    report.add('excluded', {
      source: 'spc', id: `${row.date} ${row.om}`,
      reason: `SPC records it in ${row.state} without a part in ${state.name}, but its position falls inside ${state.name}`,
      countyCodes: row.countyCodes.filter((code) => Number(code) !== 0), path: row.path,
      deepestMiles: Number(depth.toFixed(2)), shareInside: Number((inside.length / samples.length).toFixed(2)),
    });
  }
}

/** Tornadoes SPC places in the state whose line or point never touches it. */
export function auditOwnTornadoes(tornadoes, stateLookup, report, state = ARKANSAS) {
  for (const tornado of tornadoes) {
    if (samplePath(tornado.path, SAMPLE_MILES).some(stateLookup.inState)) continue;
    report.add(`outside-${state.slug}`, {
      source: tornado.source, id: tornado.sourceId,
      reason: `official ${state.name} tornado drawn outside the state; counties come from the official codes`,
      counties: tornado.officialCounties, path: tornado.path,
    });
  }
}
