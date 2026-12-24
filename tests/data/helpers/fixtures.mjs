// Small made-up source rows. Each builder returns one valid row; a test changes only what it is about.
import { createReport } from '../../../scripts/lib/report.mjs';
import { readSpc } from '../../../scripts/lib/spc.mjs';

const quoted = (value) => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);

/** CSV text from objects that all have the same keys. */
export function csvOf(rows) {
  const names = Object.keys(rows[0]);
  return `${[names, ...rows.map((row) => names.map((name) => quoted(String(row[name]))))]
    .map((fields) => fields.join(',')).join('\n')}\n`;
}

export const ofKind = (report, kind) => report.entries.filter((entry) => entry.kind === kind);

// --- SPC ---------------------------------------------------------------------

export const spcRow = (changes = {}) => ({
  om: '500', yr: '2000', mo: '05', dy: '01', date: '2000-05-01', time: '12:00:00', tz: '3', st: 'AR', stf: '05', stn: '1',
  mag: '1', inj: '0', fat: '0', loss: '0', closs: '0', slat: '34.05', slon: '-93.95', elat: '34.1', elon: '-93.9',
  len: '5', wid: '100', ns: '1', sn: '1', sg: '1', f1: '1', f2: '0', f3: '0', f4: '0', fc: '0', edat: '', etime: '',
  ...changes,
});

/** Reads rows as SPC's two files: all of them, and the whole-track rows on their own. */
export function readSpcRows(rows, { wholeRows = rows.filter((row) => row.sg === '1'), startYear = 1977 } = {}) {
  const report = createReport();
  const result = readSpc({ tornadoesCsv: csvOf(wholeRows), segmentsCsv: csvOf(rows), startYear, report });
  return { ...result, report };
}

/** One tornado from Oklahoma into Arkansas: whole track, then one row per state. */
export function crossingRows({ whole = {}, oklahoma = {}, arkansas = {} } = {}) {
  const shared = { om: '700', ns: '2', slon: '-94.1', elon: '-93.9' };
  return [
    spcRow({ ...shared, st: 'OK', sn: '0', mag: '3', inj: '10', fat: '3', len: '12', wid: '400', f1: '0', ...whole }),
    spcRow({ ...shared, st: 'OK', sg: '2', mag: '3', inj: '4', fat: '1', len: '7', wid: '400', elon: '-94', f1: '1', ...oklahoma }),
    spcRow({ ...shared, st: 'AR', sg: '2', mag: '2', inj: '6', fat: '2', len: '5', wid: '200', slon: '-94', f1: '1', ...arkansas }),
  ];
}

// --- NCEI --------------------------------------------------------------------

export const nceiRow = (changes = {}) => ({
  EVENT_ID: '9000001', EVENT_TYPE: 'Tornado', STATE: 'ARKANSAS', CZ_FIPS: '1', CZ_NAME: 'FIRST', CZ_TIMEZONE: 'CST-6',
  WFO: 'LZK', BEGIN_YEARMONTH: '202603', BEGIN_DATE_TIME: '07-MAR-26 12:00:00', END_DATE_TIME: '07-MAR-26 12:05:00',
  TOR_F_SCALE: 'EF1', TOR_LENGTH: '5', TOR_WIDTH: '100', INJURIES_DIRECT: '0', DEATHS_DIRECT: '0',
  BEGIN_LAT: '34.1', BEGIN_LON: '-93.9', END_LAT: '34.1', END_LON: '-93.8', TOR_OTHER_CZ_NAME: '',
  ...changes,
});

// --- Damage surveys ----------------------------------------------------------

/** A survey line; `path` is [[lat, lon], ...] and `at` is a UTC time. */
export function surveyFeature({ id = 1, at = '2026-03-07T18:00:00Z', path = [[34.1, -93.9], [34.1, -93.8]], ...attributes } = {}) {
  const epoch = Date.parse(at);
  return {
    attributes: {
      objectid: id, event_id: `Survey ${id}`, wfo: 'LZK', stormdate: epoch, starttime: epoch, efscale: 'EF1',
      length: 5.7, width: 100, injuries: 0, fatalities: 0, ...attributes,
    },
    geometry: { paths: [path.map(([lat, lon]) => [lon, lat])] },
  };
}

// --- Tornado records as the build passes them around --------------------------

export function tornadoRecord(changes = {}) {
  const date = changes.date ?? '2026-03-07';
  const time = changes.time ?? '12:00';
  return {
    id: 'spc-20260307-1', sourceId: '2026-03-07 1', date, time, epoch: Date.parse(`${date}T${time}:00-06:00`),
    ef: 1, inj: 0, fat: 0, lenMi: 5.7, widYd: 100, path: [[34.1, -93.9], [34.1, -93.8]], geom: 'line',
    officialCounties: ['05001'], startState: 'AR', multiState: false, source: 'spc', prelim: false, ...changes,
  };
}
