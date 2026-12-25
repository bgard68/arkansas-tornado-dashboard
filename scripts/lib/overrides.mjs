// Every reviewed departure from a source, and every value kept although another source disagrees.
//
// One row per field. When `value` equals `sourceValue` the source's value stands and only the
// note is published. If a source later changes a value listed here, the build stops, because the
// row must then be reviewed again.
import { cstToEpoch } from './time.mjs';

const SPC_KEPT = 'SPC\'s values are shown.';

const shifted = (error, start) => `SPC and NCEI place this tornado ${error}, away from the counties they both name. `
  + 'The path is drawn where it fits those counties; the correction is inferred, and so are any cities listed. '
  + `Start as recorded: ${start}.`;

const justOutside = (town, reason = 'recorded position is inside') => (
  `NCEI's account places this tornado just outside ${town}. ${town} is listed because the ${reason} the town limits.`);

export const OVERRIDES = [
  {
    id: 'spc-19821202-964', field: 'path', geom: 'segments',
    sourceValue: [[35.83, -93.1], [36.3, -92.77]],
    value: [[33.83, -93.1], [34.1, -92.88], [34.15, -92.83], [34.3, -92.77]],
    evidence: 'SPC and NCEI name Clark, Dallas and Hot Spring; only latitude -2 fits. Inner points: NCEI county ends, same shift.',
    note: shifted('two degrees too far north', '35.83, -93.10'),
  },
  {
    id: 'spc-19821203-990', field: 'path', geom: 'segments',
    sourceValue: [[35.92, -92.17], [35.98, -91.98]],
    value: [[34.92, -92.17], [34.95, -92.08], [34.98, -91.98]],
    evidence: 'SPC and NCEI name Pulaski and Lonoke; only latitude -1 fits. Inner point: NCEI county end, same shift.',
    note: shifted('one degree too far north', '35.92, -92.17'),
  },
  {
    id: 'spc-19821223-1004', field: 'path', geom: 'line',
    sourceValue: [[34.18, -93.92], [34.48, -93.77]],
    value: [[34.18, -92.92], [34.48, -92.77]],
    evidence: 'SPC and NCEI name Hot Spring; only longitude +1 fits.',
    note: shifted('one degree too far west', '34.18, -93.92'),
  },
  {
    id: 'spc-19821223-1006', field: 'path', geom: 'line',
    sourceValue: [[35.53, -92.65], [35.72, -92.55]],
    value: [[34.53, -92.65], [34.72, -92.55]],
    evidence: 'SPC and NCEI name Saline; only latitude -1 fits.',
    note: shifted('one degree too far north', '35.53, -92.65'),
  },
  {
    id: 'spc-20021109-904', field: 'path', geom: 'segments',
    sourceValue: [[35.52, -89.9], [35.7, -90.05]],
    value: [[35.35, -90.5333], [35.35, -90.5167], [35.4333, -90.2], [35.45, -90.2167], [35.5167, -89.9], [35.6, -89.6333]],
    evidence: 'NCEI 5323697, 5323698, 5323701, 5323702 in time order. Left out: the Mississippi County end 35.70, -90.05, which contradicts the Tennessee start 35.52, -89.90.',
    note: 'SPC\'s single row for this tornado joins its Tennessee start to its Arkansas end. The path follows NCEI\'s county rows instead, leaving out one point that would make it double back.',
  },
  {
    id: 'spc-20021109-904', field: 'time', sourceValue: '22:05', value: '21:15',
    evidence: 'SPC\'s Arkansas segment row and NCEI 5323697 both start at 21:15; 22:05 is the entry into Tennessee.',
    note: 'SPC\'s main row gives 22:05 and a start in Tennessee. The start shown, 21:15 in Arkansas, is from SPC\'s Arkansas row and NCEI.',
  },
  {
    id: 'spc-20021109-904', field: 'startState', sourceValue: 'TN', value: 'AR',
    evidence: 'SPC\'s Arkansas segment row and NCEI 5323697 start in Cross County, Arkansas.',
  },
  {
    id: 'spc-20021109-904', field: 'ar',
    sourceValue: { ef: 2, inj: 1, fat: 0, lenMi: 33.6, widYd: 440 },
    value: { ef: 2, inj: 0, fat: 0, lenMi: 33.6, widYd: 440 },
    evidence: 'NCEI has 0 injuries in all three Arkansas counties and 1 in Tennessee (5323702). SPC repeats the one injury in both states.',
    note: 'NCEI places the one injury in Covington, Tennessee, so it is not counted for Arkansas.',
  },
  {
    id: 'ncei-1326477', field: 'time', sourceValue: '07:57', value: '05:57',
    evidence: 'NWS survey starts 11:57 UTC (05:57 CST), and the storm report 2 S Kingsland is timed 12:11 UTC.',
    note: 'NCEI gives 07:57. The NWS damage survey and a storm report both put this tornado about two hours earlier, so 05:57 is shown.',
  },
  {
    id: 'ncei-1335384', field: 'date', sourceValue: '2026-04-28', value: '2026-04-28',
    evidence: 'NWS survey is dated one day earlier; the storm report at 2026-04-29 00:52 UTC agrees with NCEI.',
    note: 'The NWS damage survey is dated one day earlier. NCEI and a storm report agree on the date shown.',
  },
  {
    id: 'spc-19790709-487', field: 'officialCounties', sourceValue: ['05067'], value: ['05067'],
    isConflictExplained: true,
    evidence: 'SPC and NCEI name Jackson, but the point is in Jefferson. No whole-degree shift fits.',
    note: 'SPC and NCEI name Jackson County, but the recorded position is in Jefferson County. '
      + 'Either could be wrong. No city is inferred.',
  },
  {
    id: 'spc-19940411-100', field: 'officialCounties', sourceValue: ['05091'], value: ['05071'],
    evidence: 'SPC and the county code of NCEI 10315178 both say Miller, but SPC\'s and NCEI\'s coordinates and NCEI\'s text put it at Hartman, Johnson County.',
    note: 'SPC and NCEI both code this tornado to Miller County, but their coordinates and NCEI\'s description place it at Hartman, in Johnson County.',
  },
  {
    id: 'spc-19950417-134', field: 'ef', sourceValue: 1, value: 1, evidence: 'NCEI 10317489: F0.',
    note: `NCEI rates this tornado F0. ${SPC_KEPT}`,
  },
  {
    id: 'spc-19951027-1114', field: 'inj', sourceValue: 0, value: 0, evidence: 'NCEI 10317304: 6 injuries.',
    note: `NCEI reports 6 injuries; SPC lists none. ${SPC_KEPT}`,
  },
  {
    id: 'spc-19940702-691', field: 'path', sourceValue: [[36.25, -90.97]], value: [[36.25, -90.97]],
    evidence: 'NCEI 10317145: "touched down one mile south of Pocahontas".',
    note: justOutside('Pocahontas'),
  },
  {
    id: 'spc-19960527-319', field: 'path', sourceValue: [[34.57, -92.57]], value: [[34.57, -92.57]],
    evidence: 'NCEI 5554751: "in an open area just east of Benton".',
    note: justOutside('Benton'),
  },
  {
    id: 'spc-19970301-174', field: 'path', sourceValue: [[35.95, -91.57], [35.95, -91.55]], value: [[35.95, -91.57], [35.95, -91.55]],
    evidence: 'NCEI 5600792: "about 1 mile northwest of Cave City".',
    note: justOutside('Cave City', 'drawn line enters'),
  },
  {
    id: 'spc-19980426-218', field: 'date', sourceValue: '1998-04-26', value: '1998-04-26',
    evidence: 'NCEI 5641108: 27 April 1998, 00:30 CST. SPC row 219 (27 April, 00:50) starts at 34.70, -92.55, where this one ends.',
    note: 'NCEI dates this tornado April 27, 1998, at the same time of day. SPC\'s next record, dated April 27, '
      + `starts where this one ends, so SPC's date is probably a day early. ${SPC_KEPT}`,
  },
  {
    id: 'spc-19990121-102', field: 'ef', sourceValue: 3, value: 3,
    evidence: 'NCEI 5685648: F1, 17 mi, 150 yd. SPC row 103 (18:24) has the same 39 mi and 417 yd, and NCEI\'s 17 + 7 + 15 mi for both is 39.',
    note: 'SPC rates this tornado F3; NCEI rates it F1, 17 miles long and 150 yards wide. SPC repeats the length and '
      + `width of the 18:24 tornado, so its values here are doubtful. ${SPC_KEPT}`,
  },
  {
    id: 'spc-19990121-103', field: 'lenMi', sourceValue: 39, value: 39,
    evidence: 'NCEI 5685649 and 5685650: 7 + 15 = 22 mi. SPC row 102 (18:21) has the same 39 mi and 417 yd.',
    note: `NCEI gives this tornado 22 miles. SPC gives it the same length and width as the 18:21 tornado. ${SPC_KEPT}`,
  },
  {
    id: 'spc-19990121-763', field: 'ef', sourceValue: 2, value: 2, evidence: 'NCEI 5685667: F0.',
    note: `NCEI rates this tornado F0. ${SPC_KEPT}`,
  },
  {
    id: 'spc-19990121-761', field: 'path', sourceValue: [[35.13, -90.82]], value: [[35.13, -90.82]],
    evidence: 'NCEI 5685665: "just west of Colt".',
    note: justOutside('Colt'),
  },
  {
    id: 'spc-19990121-763', field: 'path', sourceValue: [[36.08, -90.97]], value: [[36.08, -90.97]],
    evidence: 'NCEI 5685667: "just northwest of Walnut Ridge".',
    note: justOutside('Walnut Ridge'),
  },
  {
    id: 'spc-19990603-463', field: 'path', sourceValue: [[36.27, -90.3]], value: [[36.27, -90.3]],
    evidence: 'NCEI 5706058: "just east of Rector".',
    note: justOutside('Rector'),
  },
  {
    id: 'spc-19990405-897', field: 'officialCounties', sourceValue: ['05121'], value: ['05121'],
    evidence: 'NCEI 5695334: Randolph County and 36.27, -90.97 in its fields, Paragould in its text.',
    note: 'NCEI\'s description says Paragould, but SPC and NCEI both place this tornado in Randolph County, at Pocahontas.',
  },
  {
    id: 'spc-19990403-275', field: 'widYd', sourceValue: 50, value: 50,
    evidence: 'SPC\'s whole-track row says 50 yd, its Arkansas segment row 100 yd.',
    note: 'SPC gives a width of 50 yards for the whole track but 100 yards for its Arkansas part. Both are shown as recorded.',
  },
  {
    id: 'spc-20170430-1704300056-01', field: 'officialCounties', sourceValue: ['05093'], value: ['05093'],
    evidence: 'NCEI 695232 names Mississippi County and, in Missouri, Dunklin County; not Craighead, which the survey line crosses.',
    note: 'In Arkansas, NCEI\'s account names only Mississippi County.',
  },
  {
    id: 'spc-20251018-2510181450-01', field: 'ef', sourceValue: 1, value: 1,
    evidence: 'NCEI 1295571: EF0 in the rating field, EF1 in its text.',
    note: `NCEI lists this tornado as EF0, although its description says EF1. ${SPC_KEPT}`,
  },
];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function applyRow(tornado, row, report) {
  if (!same(tornado[row.field], row.sourceValue)) {
    throw new Error(`${row.id}: ${row.field} is now ${JSON.stringify(tornado[row.field])}, `
      + 'not the value reviewed in the tables of corrections in scripts/lib; review that row again');
  }
  report.add(same(row.sourceValue, row.value) ? 'kept-after-review' : 'overridden', {
    source: tornado.source, id: tornado.sourceId, reason: row.evidence,
    field: row.field, sourceValue: row.sourceValue, value: row.value,
  });
  return {
    ...tornado, [row.field]: row.value,
    ...(row.geom && { geom: row.geom }),
    ...(row.isConflictExplained && { isConflictExplained: true }),
    notes: [...(tornado.notes ?? []), ...(row.note ? [row.note] : [])],
  };
}

/** Applies the table. Every row must meet its tornado exactly once. */
export function applyOverrides(tornadoes, report, overrides = OVERRIDES) {
  const rowsById = Map.groupBy(overrides, (row) => row.id);
  const result = tornadoes.map((tornado) => {
    const rows = rowsById.get(tornado.id);
    if (!rows) return tornado;
    rowsById.delete(tornado.id);
    const changed = rows.reduce((current, row) => applyRow(current, row, report), tornado);
    return { ...changed, epoch: cstToEpoch(changed.date, changed.time) };
  });
  if (rowsById.size > 0) throw new Error(`Overrides without a tornado: ${[...rowsById.keys()].join(', ')}`);
  return result;
}
