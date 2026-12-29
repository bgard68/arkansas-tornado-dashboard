// From a Census roads archive to a roads file: the class of each road, the packing that the
// page unpacks, the file's exact form, and the checks that stop a bad file from being written.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../assets/js/roads.js';
import { ALLOWED_HOSTS, ROADS } from '../../scripts/lib/config.mjs';
import * as roadClasses from '../../scripts/lib/road-classes.mjs';
import { readRoadSource, roadArchive, roadClass } from '../../scripts/lib/road-source.mjs';
import { buildRoadLines, deserializeRoads, findRoadsProblems, packLine, roadsFile, serializeRoads } from '../../scripts/lib/roads.mjs';
import { STATE_CODES, stateProfile } from '../../scripts/lib/states.mjs';
import { workLimit } from '../../scripts/lib/work-limit.mjs';
import { BASE, dbfOf, roadsZip, shpOf, zipOf } from './helpers/road-archive.mjs';

const Core = globalThis.TornadoCore;
const { ROAD_CLASS_IDS } = roadClasses;
const ARKANSAS = stateProfile('AR');
const SOURCE = { name: 'Made-up roads', url: 'https://data.example/roads.zip', vintage: 'TIGER/Line 2025', retrieved: '2026-12-25' };

/** Four roads around Little Rock, one of each class, as [lon, lat] like the source has them. */
const INTERSTATE = [[-92.3, 34.7], [-92.2, 34.7], [-92.1, 34.75]];
const US_ROAD = [[-92.3, 34.8], [-92.2, 34.7]];
const STATE_ROAD = [[-92.4, 34.6], [-92.3, 34.6]];
const COUNTY_ROAD = [[-92.4, 34.5], [-92.3, 34.5]];
const fourRoads = () => [
  { type: 'I', kind: 'S1100', parts: [INTERSTATE] }, { type: 'U', kind: 'S1200', parts: [US_ROAD] },
  { type: 'S', kind: 'S1200', parts: [STATE_ROAD] }, { type: 'C', kind: 'S1200', parts: [COUNTY_ROAD] },
];
const units = (line) => line.map(([lon, lat]) => [Math.round(lat * 1e4), Math.round(lon * 1e4)]);
const read = (archive) => readRoadSource(archive, BASE);

/** The same numbers on every run, so a failure can be repeated. */
function numbersFrom(seed) {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

test('the build and the page name the same classes of road', () => {
  const pageIds = Core.ROAD_CLASSES.map(({ id }) => id);
  assert.deepEqual(ROAD_CLASS_IDS, pageIds);
  // The build has a name for each, which the reader of the Census files uses: in the page's order.
  const { INTERSTATE: interstate, US_HIGHWAY: usHighway, STATE_HIGHWAY: stateHighway, OTHER_MAIN_ROAD: other } = roadClasses;
  assert.deepEqual([interstate, usHighway, stateHighway, other], pageIds);
  assert.deepEqual(Core.ROAD_CLASSES.map(({ name }) => name), ['Interstate', 'U.S. highway', 'State highway', 'Other main road']);
});

test('the route type decides the class, and a business loop is not an interstate', () => {
  const classOf = (RTTYP, MTFCC) => roadClass({ RTTYP, MTFCC });
  assert.deepEqual(['I', 'U', 'S', 'C', 'M', 'O', ''].map((type) => classOf(type, 'S1100')), [1, 2, 3, 4, 4, 4, 4]);
  assert.deepEqual(['I', 'U', 'S', 'C', 'M', 'O', ''].map((type) => classOf(type, 'S1200')), [4, 2, 3, 4, 4, 4, 4]);
});

test('each state has an archive of its own on an allowed host', () => {
  assert.deepEqual(roadArchive(ARKANSAS), {
    baseName: 'tl_2025_05_prisecroads',
    url: 'https://www2.census.gov/geo/tiger/TIGER2025/PRISECROADS/tl_2025_05_prisecroads.zip',
    name: 'U.S. Census Bureau TIGER/Line Shapefiles, primary and secondary roads',
    vintage: 'TIGER/Line 2025',
  });
  const urls = STATE_CODES.map((code) => roadArchive(stateProfile(code)).url);
  assert.equal(new Set(urls).size, 7);
  for (const url of urls) {
    assert.match(url, /^https:\/\/www2\.census\.gov\/geo\/tiger\/TIGER2025\/PRISECROADS\/tl_2025_\d\d_prisecroads\.zip$/);
    assert.ok(ALLOWED_HOSTS.has(new URL(url).host));
  }
});

test('an archive gives its roads with their class, rounded to four decimals, latitude first', () => {
  const { roads, kinds } = read(roadsZip([
    ...fourRoads(), { type: 'I', kind: 'S1200', parts: [[[-92.123449, 34.700051], [-92.12345, 34.70005]]] },
    { type: '', kind: 'S1200', parts: [STATE_ROAD] },
  ]));
  assert.deepEqual(roads.slice(0, 4), [
    { classId: 1, points: units(INTERSTATE) }, { classId: 2, points: units(US_ROAD) },
    { classId: 3, points: units(STATE_ROAD) }, { classId: 4, points: units(COUNTY_ROAD) },
  ]);
  assert.deepEqual(roads[4], { classId: 4, points: [[347_001, -921_234], [347_001, -921_234]] });
  assert.deepEqual(roads[0].points[0], [347_000, -923_000]);
  assert.deepEqual([...kinds], [['- S1200', 1], ['C S1200', 1], ['I S1100', 1], ['I S1200', 1], ['S S1200', 1], ['U S1200', 1]]);
});

test('a line in several parts gives one road for each part', () => {
  const { roads, kinds } = read(roadsZip([{ type: 'U', kind: 'S1200', parts: [US_ROAD, STATE_ROAD] }]));
  assert.deepEqual(roads, [{ classId: 2, points: units(US_ROAD) }, { classId: 2, points: units(STATE_ROAD) }]);
  assert.deepEqual([...kinds], [['U S1200', 1]]);
});

test('an archive whose table does not fit its lines is refused', () => {
  const table = (rows) => ({ '.dbf': dbfOf(rows.map(([RTTYP, MTFCC]) => ({ RTTYP, MTFCC }))) });
  const withTable = (rows) => () => read(roadsZip(fourRoads(), { files: table(rows) }));
  const good = [['I', 'S1100'], ['U', 'S1200'], ['S', 'S1200'], ['C', 'S1200']];
  assert.equal(withTable(good)().roads.length, 4);
  assert.throws(withTable(good.slice(0, 3)), /tl_2025_05_prisecroads\.dbf has 3 rows for the 4 lines of tl_2025_05_prisecroads\.shp/);
  assert.throws(withTable([...good, ['M', 'S1200']]), /has 5 rows for the 4 lines/);
  assert.throws(withTable([]), /has 0 rows for the 4 lines/);
});

test('a kind of road the build does not know is refused, not guessed at', () => {
  const withKind = (type, kind) => () => read(roadsZip([...fourRoads(), { type, kind, parts: [US_ROAD] }]));
  assert.throws(withKind('X', 'S1200'), /tl_2025_05_prisecroads\.dbf has an unknown kind of road in row 5: \{"RTTYP":"X","MTFCC":"S1200"\}/);
  assert.throws(withKind('i', 'S1100'), /unknown kind of road in row 5/);
  assert.throws(withKind('I', 'S1400'), /unknown kind of road in row 5/);
  assert.throws(withKind('U', ''), /unknown kind of road in row 5/);
});

test('an archive that is not the expected shapefile in plain degrees is refused', () => {
  const withFiles = (files) => () => read(roadsZip(fourRoads(), { files }));
  assert.throws(withFiles({ '.prj': Buffer.from('PROJCS["NAD_1983_UTM_Zone_15N",GEOGCS["GCS_North_American_1983"]]') }), /tl_2025_05_prisecroads\.prj is not in degrees/);
  assert.throws(withFiles({ '.prj': Buffer.from('GEOGCS["GCS_WGS_1984"]') }), /\.prj is not in degrees/);
  assert.throws(withFiles({ '.shp': shpOf([[US_ROAD]], { shapeType: 5 }) }), /tl_2025_05_prisecroads\.shp holds shapes of type 5/);
  assert.throws(withFiles({ '.dbf': dbfOf([{ NAME: 'x' }], [['NAME', 'C', 10]]) }), /tl_2025_05_prisecroads\.dbf has no text column RTTYP/);
  assert.throws(() => read(roadsZip(fourRoads(), { base: 'tl_2025_22_prisecroads' })), /tl_2025_05_prisecroads\.zip does not hold "tl_2025_05_prisecroads\.prj"/);
  assert.throws(() => read(Buffer.from('<html>Not found</html>')), /tl_2025_05_prisecroads\.zip has no end record/);
  // More than the cap allows, by what the archive itself states.
  const huge = zipOf([{ name: `${BASE}.shp`, content: Buffer.alloc(10), bytes: ROADS.maxUnzippedBytes + 1 }]);
  assert.throws(() => read(huge), /would unpack to more than 104857600 bytes/);
});

// --- Packing ---

test('a packed line is what the page unpacks', () => {
  // The two examples that tests/ui/roads.test.mjs gives the page's reader.
  assert.equal(packLine([[347_465, -922_896], [347_565, -922_696]]), 'qseT~oiw@gEoK');
  assert.equal(packLine([[3_850_000, -12_020_000], [4_070_000, -12_095_000], [4_325_200, -12_645_300]]), '_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  assert.equal(packLine([[0, 0], [0, 0]]), '????');
  // By hand: the steps are -1 and 1, then 16 and -17, then 1 and 32.
  assert.equal(packLine([[-1, 1], [15, -16], [16, 16]]), '@A_@`@A_A');
});

test('any line comes back from the page as it went in', () => {
  const random = numbersFrom(11);
  const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
  for (let round = 0; round < 200; round += 1) {
    let [lat, lon] = [whole(250_000, 415_000), whole(-1_075_000, -810_000)];
    const reach = [1, 40, 5_000][round % 3];
    const line = Array.from({ length: whole(2, 60) }, () => {
      [lat, lon] = [lat + whole(-reach, reach), lon + whole(-reach, reach)];
      return [lat, lon];
    });
    const text = packLine(line);
    assert.match(text, /^[?-~]+$/);
    assert.deepEqual(Core.decodeRoadLine(text), line.map(([pointLat, pointLon]) => [pointLat / 1e4, pointLon / 1e4]), text);
  }
});

// --- The lines of a file ---

test('roads become packed lines by class, with counts of what the file must hold', () => {
  const { roads } = read(roadsZip(fourRoads()));
  const { lines, counts } = buildRoadLines(roads);
  // The U.S. highway ends on the interstate, which keeps that point; the other roads stand alone.
  assert.deepEqual(lines.map(([classId, text]) => [classId, Core.decodeRoadLine(text)]), [
    [1, [[34.7, -92.3], [34.7, -92.2], [34.75, -92.1]]], [2, [[34.7, -92.2], [34.8, -92.3]]],
    [3, [[34.6, -92.4], [34.6, -92.3]]], [4, [[34.5, -92.4], [34.5, -92.3]]],
  ]);
  assert.deepEqual([...counts.byClass], [[1, { lines: 1, points: 3 }], [2, { lines: 1, points: 2 }], [3, { lines: 1, points: 2 }], [4, { lines: 1, points: 2 }]]);
  assert.deepEqual([counts.movedMetres, counts.tooShort, counts.tooSmall], [0, 0, 0]);
});

test('thinning uses the tolerance of the settings unless another is given', () => {
  // The middle point lies 0.0001 degree, about 11 metres, off the straight line.
  const bent = [{ classId: 3, points: [[347_000, -923_000], [347_001, -922_990], [347_000, -922_980]] }];
  assert.equal(ROADS.toleranceMetres, 15);
  assert.deepEqual(buildRoadLines(bent).counts.byClass.get(3), { lines: 1, points: 2 });
  assert.ok(Math.abs(buildRoadLines(bent).counts.movedMetres - 11.132) < 0.001);
  assert.deepEqual(buildRoadLines(bent, 10).counts.byClass.get(3), { lines: 1, points: 3 });
});

test('joining and thinning count their steps together, against one limit', () => {
  // One straight road of three points. Joining: the second stretch is looked for among the 1
  // at its start, then the walk passes the 2 at the middle point and the 1 at the end.
  // Thinning: the 1 point in between is measured. 1 + 2 + 1 + 1.
  const straight = [{ classId: 3, points: [[347_000, -923_000], [347_000, -922_990], [347_000, -922_980]] }];
  const work = workLimit(5, 'These roads');
  assert.equal(buildRoadLines(straight, 15, work).lines.length, 1);
  assert.equal(work.steps(), 5);
  // A limit of 4 is passed by the thinning, and one of 3 already by the joining.
  for (const limit of [4, 3]) {
    assert.throws(() => buildRoadLines(straight, 15, workLimit(limit, 'These roads')), { message: `These roads would take more than ${limit} steps of work, which no real roads come near` });
  }
});

/**
 * The steps that joining and thinning each state's 2025 archive took, as the build prints
 * them ("work to join and thin"). The archives are too large to keep beside the tests, so
 * the numbers are written down here; a build shows them again whenever it runs.
 */
const REAL_STEPS = { AR: 4_616_376, LA: 3_910_071, MS: 3_256_694, MO: 3_678_172, OK: 2_209_770, TN: 6_299_578, TX: 5_876_400 };

test('the limit on work is far above what the real archives need, and is the one that applies', () => {
  assert.deepEqual(Object.keys(REAL_STEPS), STATE_CODES);
  const most = Object.values(REAL_STEPS).reduce((a, b) => Math.max(a, b));
  assert.equal(ROADS.maxWorkSteps, 60_000_000);
  // More than nine times the most any state needs, and not so much more that it stops nothing.
  assert.ok(ROADS.maxWorkSteps > 9 * most && ROADS.maxWorkSteps < 20 * most, `${ROADS.maxWorkSteps / most} times`);
  // One road that runs into a point 11,000 times needs 60.5 million steps to join.
  const crowded = [300_000, -950_000];
  const spokes = Array.from({ length: 11_000 }, (_, index) => [[300_001 + Math.floor(index / 100), -950_000 + (index % 100)], crowded]).flat();
  assert.throws(() => buildRoadLines([{ classId: 1, points: [crowded, ...spokes] }]), { message: 'These roads would take more than 60000000 steps of work, which no real roads come near' });
});

test('what comes down to a single point is left out and counted', () => {
  const sliver = { classId: 2, points: [[347_000, -923_000], [347_000, -923_000]] };
  const loop = { classId: 4, points: [[347_100, -923_000], [347_100, -922_999], [347_101, -922_999], [347_100, -923_000]] };
  const real = { classId: 3, points: [[347_000, -923_000], [347_000, -922_000]] };
  const { lines, counts } = buildRoadLines([sliver, loop, real]);
  assert.deepEqual(lines, [[3, packLine(real.points)]]);
  assert.deepEqual([counts.tooShort, counts.tooSmall], [1, 1]);
  assert.deepEqual([...counts.byClass.values()].map((entry) => entry.lines), [0, 0, 1, 0]);
});

test('two lines that thinning makes the same are kept once, as the more important class', () => {
  // Two lanes between the same two crossings, each bowing about 11 metres to its own side.
  const [west, east] = [[347_000, -923_000], [347_000, -922_900]];
  const lane = (classId, bow) => ({ classId, points: [west, [347_000 + bow, -922_950], east] });
  const crossing = (point) => ({ classId: 3, points: [[point[0] - 100, point[1]], point, [point[0] + 100, point[1]]] });
  const { lines, counts } = buildRoadLines([lane(2, -1), lane(1, 1), crossing(west), crossing(east)]);
  assert.deepEqual(lines.map(([classId, text]) => [classId, Core.decodeRoadLine(text).length]), [[1, 2], [3, 3], [3, 3]]);
  assert.equal(counts.same, 1);
  assert.deepEqual([...counts.byClass.values()].map((entry) => entry.lines), [1, 0, 2, 0]);
  // With a tolerance that keeps the bows, both lanes stay.
  assert.equal(buildRoadLines([lane(2, -1), lane(1, 1), crossing(west), crossing(east)], 5).lines.length, 4);
});

test('two rings that thinning makes the same are kept once, whichever way round each runs', () => {
  // Two rings of different classes through the same three crossings. Between the crossings
  // each goes its own way, a few metres apart, and the first step from the lowest point of
  // the interstate leads west, that of the U.S. highway east.
  const [low, west, east] = [[347_000, -923_000], [347_100, -923_050], [347_100, -922_950]];
  const between = { lowWest: [-25, -1], westEast: [0, 1], eastLow: [25, 1] };
  const ring = (classId, side) => ({
    classId,
    points: [
      low, [347_050 + side * between.lowWest[1], -923_000 + between.lowWest[0]], west,
      [347_100 + side * between.westEast[1], -923_000], east,
      [347_050 + side * between.eastLow[1], -923_000 + between.eastLow[0]], low,
    ],
  });
  const { lines, counts } = buildRoadLines([ring(1, 1), ring(2, -1)]);
  assert.deepEqual(lines.map(([classId, text]) => [classId, Core.decodeRoadLine(text)]), [
    [1, [[34.7, -92.3], [34.71, -92.305], [34.71, -92.295], [34.7, -92.3]]],
  ]);
  assert.equal(counts.same, 1);
  // The two do run in opposite directions: with a tolerance of nothing, each keeps its own points.
  const apart = buildRoadLines([ring(1, 1), ring(2, -1)], 0).lines.map(([, text]) => Core.decodeRoadLine(text));
  assert.deepEqual(apart.map((line) => line[2]), [[34.71, -92.305], [34.71, -92.295]]);
});

test('the same roads in any order give the same lines', () => {
  const { roads } = read(roadsZip(fourRoads()));
  const turned = roads.toReversed().map(({ classId, points }) => ({ classId, points: points.toReversed() }));
  assert.deepEqual(buildRoadLines(turned), buildRoadLines(roads));
  assert.deepEqual(read(roadsZip(fourRoads())), read(roadsZip(fourRoads())));
});

// --- The file ---

const smallFile = (lines = [[1, 'qseT~oiw@gEoK'], [3, 'qseT~oiw@gEoK']], source = SOURCE) => roadsFile({ state: ARKANSAS, source, lines });
const countsOf = (...perClass) => ({ byClass: new Map(ROAD_CLASS_IDS.map((id, index) => [id, { lines: perClass[index]?.[0] ?? 0, points: perClass[index]?.[1] ?? 0 }])) });
const SMALL_COUNTS = countsOf([1, 2], [0, 0], [1, 2]);
const problemsOf = (changes = {}) => findRoadsProblems({
  text: serializeRoads(smallFile()), counts: SMALL_COUNTS, state: ARKANSAS, readRoads: Core.readRoads,
  minimum: { lines: 2, points: 4 }, maxBytes: 1_000, ...changes,
});

test('a file is one assignment of plain JSON with one road on each line', () => {
  assert.equal(serializeRoads(smallFile()), [
    'globalThis.TORNADO_ROADS = {',
    '"schemaVersion":1,',
    '"state":"AR",',
    '"source":{"name":"Made-up roads","url":"https://data.example/roads.zip","vintage":"TIGER/Line 2025","retrieved":"2026-12-25"},',
    '"lines":[',
    '[1,"qseT~oiw@gEoK"],',
    '[3,"qseT~oiw@gEoK"]',
    ']',
    '};',
    '',
  ].join('\n'));
  assert.equal(Core.ROADS_SCHEMA_VERSION, smallFile().schemaVersion);
});

test('a file reads back as it was written, whatever characters it holds', () => {
  // A backslash is one of the characters of a packed line; the others here could end a script or a line.
  const hostile = smallFile([[2, 'qseT~oiw@gE\\K']], { ...SOURCE, name: '</script><script>alert(1)</script> \u2028\u2029 "quoted"' });
  const text = serializeRoads(hostile);
  assert.deepEqual(deserializeRoads(text), hostile);
  assert.doesNotMatch(text, /[<\u2028\u2029]/);
  assert.equal(text.split('\n').length, 9);
  assert.deepEqual(deserializeRoads(serializeRoads(smallFile())), smallFile());
});

test('text that is not exactly a roads file is not read', () => {
  const text = serializeRoads(smallFile());
  const body = text.slice('globalThis.TORNADO_ROADS = '.length, -2);
  // Not the one assignment, from its first character to its last.
  for (const wrong of ['', body, text.slice(0, -1), `alert(1);${text}`, ` ${text}`, text.replace('TORNADO_ROADS', 'TORNADO_DATA'),
    text.replaceAll('\n', '\r\n'), `${text}\n`, text.replace('};\n', '}\n')]) {
    assert.throws(() => deserializeRoads(wrong), /^Error: Not a roads file$/, wrong.slice(0, 40));
  }
  // The assignment, but of something that is more than plain JSON.
  for (const wrong of [`${text}alert(1);\n`, text.replace('};\n', '};alert(1);\n'), text.replace('"schemaVersion":1', '"schemaVersion":alert(1)'),
    text.replace('};\n', '}/* x */;\n'), text.replace('"state"', 'state')]) {
    assert.throws(() => deserializeRoads(wrong), SyntaxError, wrong.slice(0, 40));
  }
});

test('a sound file has no problems', () => {
  assert.deepEqual(problemsOf(), []);
});

test('a file the page would refuse is not written, and the page gives the reason', () => {
  const refused = [
    [serializeRoads({ ...smallFile(), state: 'TX' }), 'the file is about another state'],
    [serializeRoads({ ...smallFile(), schemaVersion: 2 }), 'the file has an unknown format'],
    [serializeRoads(smallFile([[1, 'qseT~oiw@gEoK'], [5, 'qseT~oiw@gEoK']])), 'road 2 is damaged'],
    // In the middle of the Atlantic, far from every state.
    [serializeRoads(smallFile([[1, packLine([[347_465, -500_000], [347_565, -500_000]])]])), 'road 1 is damaged'],
    [serializeRoads(smallFile([])), 'the file has no list of roads'],
  ];
  for (const [text, reason] of refused) assert.deepEqual(problemsOf({ text }), [`The page would refuse the file: ${reason}`]);
  assert.deepEqual(problemsOf({ state: stateProfile('TX') }), ['The page would refuse the file: the file is about another state']);
});

test('a file that does not read back as what was packed is not written', () => {
  assert.deepEqual(problemsOf({ counts: countsOf([1, 2], [0, 0], [1, 3]) }), ['Class 3 reads back as 1 lines and 2 points, not the 1 and 3 that were packed']);
  assert.deepEqual(problemsOf({ counts: countsOf([1, 2], [1, 2], [0, 0]) }), [
    'Class 2 reads back as 0 lines and 0 points, not the 1 and 2 that were packed',
    'Class 3 reads back as 1 lines and 2 points, not the 0 and 0 that were packed',
  ]);
});

test('a state with suspiciously few roads, or a file that is too large, is not written', () => {
  assert.deepEqual(problemsOf({ minimum: { lines: 3, points: 4 } }), ['Only 2 lines and 4 points; at least 3 and 4 are expected']);
  assert.deepEqual(problemsOf({ minimum: { lines: 2, points: 5 } }), ['Only 2 lines and 4 points; at least 2 and 5 are expected']);
  // The small file is 245 bytes: the nine lines above and their line ends.
  assert.deepEqual(problemsOf({ maxBytes: 244 }), ['The file would be 245 bytes; the limit is 244']);
  assert.deepEqual(problemsOf({ maxBytes: 245 }), []);
  // Without a minimum of its own, the settings decide: two lines are far too few for Arkansas.
  assert.match(findRoadsProblems({ text: serializeRoads(smallFile()), counts: SMALL_COUNTS, state: ARKANSAS, readRoads: Core.readRoads })[0], /^Only 2 lines and 4 points; at least 3200 and 54000 are expected$/);
  assert.deepEqual(problemsOf({ state: { code: 'ZZ' }, text: serializeRoads({ ...smallFile(), state: 'ZZ' }), minimum: undefined }), ['No smallest number of roads is set for ZZ']);
});

test('every state has a smallest number of roads, and the limits fit the page and the repository', () => {
  assert.deepEqual(Object.keys(ROADS.minimums), STATE_CODES);
  // The page refuses a file of more than 100,000 lines.
  for (const { lines, points } of Object.values(ROADS.minimums)) assert.ok(lines >= 2_000 && points >= 20_000 && lines < 100_000);
  // scripts/hygiene/file-metadata.mjs refuses a file of more than 1,048,576 bytes.
  assert.ok(ROADS.maxFileBytes <= 1024 * 1024);
});
