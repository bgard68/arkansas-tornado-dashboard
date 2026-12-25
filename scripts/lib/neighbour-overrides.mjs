// The reviewed corrections for the states other than Arkansas. Same rules as overrides.mjs: one
// row per field, and the build stops when a source changes a value that was reviewed.
//
// Only errors that the sources themselves prove are corrected. Records whose position and county
// disagree without such proof are published with a location conflict and no cities.
import { OVERRIDES } from './overrides.mjs';

/**
 * Fields of SPC's raw rows that cannot be read at all. They are replaced before the row is
 * checked; every other correction belongs in the table below.
 */
export const SPC_FIXES = {
  MO: [
    {
      date: '1984-10-16', om: '839', sg: '1', column: 'f2', from: '677', to: '77',
      evidence: 'No county has code 677. NCEI 10057560 has the same code and runs 37.08, -93.07 to 37.10, -93.05, in Greene County (077).',
    },
    {
      date: '2006-03-12', om: '129', sg: '-9', column: 'om', from: '129', to: '122',
      evidence: 'This row adds Hickory County to tornado 129, about 50 miles away. NCEI 5493708 (Hickory, 22:15, F0) continues '
        + 'the Polk County part of tornado 122, whose own row has no room for a fifth county.',
    },
  ],
  OK: [{
    date: '1984-04-26', om: '200', sg: '1', column: 'tz', from: '0', to: '3',
    evidence: 'Code 0 means that the time zone is unknown. NCEI 10105670 gives the same time, 19:32, as CST.',
  }],
  TX: [{
    date: '1982-05-11', om: '271', sg: '1', column: 'tz', from: '0', to: '3',
    evidence: 'Code 0 means that the time zone is unknown, as in NCEI 10127967. As CST, 14:25 fits SPC\'s numbering, '
      + 'which is in time order: 270 is at 13:35 and 272 at 15:55.',
  }],
};

/** Single NCEI rows that would be joined to, or matched with, a tornado in the wrong way. */
export const NCEI_FIXES = {
  MS: [
    {
      id: '1324386', field: 'startsAnew', from: false, to: true,
      evidence: 'It begins where 1324378 ends, but NCEI\'s text calls it "distinctly different to the predecessor tornado", with a path of its own.',
    },
    {
      id: '899311', field: 'county', from: '28059', to: '28047',
      evidence: 'Filed under Jackson County, but its points, 30.51, -88.94, and the survey line are in Harrison County, as in SPC.',
    },
  ],
};

/** A tornado that both states list, reviewed for Arkansas. The rows about its whole track hold for Tennessee too. */
const FROM_ARKANSAS = OVERRIDES.filter(({ id, field }) => id === 'spc-20021109-904' && ['path', 'time', 'startState'].includes(field));

const FILED_TWICE = 'NCEI lists this tornado twice, with the same time, place and description. It is counted once.';

export const NEIGHBOUR_OVERRIDES = {
  MS: [
    {
      id: 'ncei-1321489', field: 'time', sourceValue: '19:43', value: '19:43',
      evidence: 'NCEI 1323856 repeats time, path, figures and text.', note: FILED_TWICE,
    },
    {
      id: 'ncei-1330654', field: 'time', sourceValue: '00:53', value: '00:53',
      evidence: 'NCEI 1351318 repeats time, path and figures, except 2.63 for 2.62 miles, and describes the same roads.', note: FILED_TWICE,
    },
    {
      id: 'ncei-1350451', field: 'officialCounties', sourceValue: ['28041'], value: ['28131'],
      evidence: 'NCEI 1351023 is the same tornado, filed under Stone County. Coordinates, NWS survey 2739582 and the roads in NCEI\'s text '
        + '(Highway 26, King Bee Road) are all there too.',
      note: 'NCEI lists this tornado twice, once under Greene and once under Stone County. It is counted once, in Stone County, '
        + 'where its coordinates, its description and the NWS survey place it.',
    },
    {
      id: 'spc-20200423-2004230204-01', field: 'officialCounties', sourceValue: ['28113'], value: ['28005'],
      evidence: 'NCEI 887009 is a row for Amite County, 02:07 to 02:21, ending at the Pike County line. Survey 2391576 begins "in Amite County" '
        + 'and covers this record and 2004230220-01, which starts at that line and has the Pike County part. All but 0.02 mile of the drawn line is in Amite.',
      note: 'SPC names Pike County. NCEI and the NWS survey place this part of the track in Amite County. '
        + 'SPC\'s length covers the whole track, which continues as the 02:20 tornado.',
    },
  ],
  MO: [
    {
      id: 'spc-19841016-839', field: 'officialCounties', sourceValue: ['29043', '29077', '29225'], value: ['29043', '29077', '29225'],
      evidence: 'See SPC_FIXES: county code 677 read as 077.',
      note: 'SPC and NCEI give one county of this tornado a code that does not exist. It is read as Greene County, where NCEI\'s coordinates place that part.',
    },
    {
      id: 'spc-20060312-122', field: 'officialCounties',
      sourceValue: ['29011', '29057', '29039', '29167', '29085'], value: ['29011', '29057', '29039', '29167', '29085'],
      evidence: 'See SPC_FIXES: the Hickory County row belongs to this tornado.',
      note: 'SPC lists Hickory County with another tornado of that evening. NCEI\'s county rows show it belongs to this one.',
    },
    {
      id: 'spc-20060312-129', field: 'officialCounties',
      sourceValue: ['29109', '29043', '29077'], value: ['29109', '29043', '29077'],
      evidence: 'See SPC_FIXES: the Hickory County row belongs to tornado 122.',
      note: 'SPC also lists Hickory County, about 50 miles away. NCEI\'s county rows show that belongs to the 21:18 tornado.',
    },
    {
      id: 'ncei-1329359', field: 'time', sourceValue: '19:46', value: '18:46',
      evidence: 'NWS survey 2638774 starts 00:46 UTC (18:46 CST) on the same track. The storm report 2 N Gravois Mills is timed 00:51 UTC, '
        + 'and an emergency manager reported a tree down 3 S Gravois Mills at 00:50 UTC. NCEI has the time in daylight time.',
      note: 'NCEI gives 19:46. The NWS damage survey and storm reports put this tornado an hour earlier, so 18:46 is shown.',
    },
    {
      id: 'ncei-1329360', field: 'time', sourceValue: '19:59', value: '18:59',
      evidence: 'NWS survey 2633598 and the storm report 1 WNW Barnett are both timed 00:59 UTC (18:59 CST) on the same track. '
        + 'NCEI has the time in daylight time, as for 1329359.',
      note: 'NCEI gives 19:59. The NWS damage survey and a storm report put this tornado an hour earlier, so 18:59 is shown.',
    },
  ],
  OK: [{
    id: 'spc-19840426-200', field: 'time', sourceValue: '19:32', value: '19:32',
    evidence: 'See SPC_FIXES: time zone unknown in SPC, CST in NCEI 10105670.',
    note: 'SPC does not state the time zone of this tornado. NCEI gives the same time as Central Standard Time.',
  }],
  TN: [
    ...FROM_ARKANSAS,
    {
      id: 'spc-19970124-50', field: 'officialCounties', sourceValue: ['47003'], value: ['47189'],
      evidence: 'NCEI 5589119: Wilson County, Vine to Watertown, 36.03, -86.37 to 36.10, -86.17, 10.7 miles, 440 yards, no injuries.',
      note: 'SPC swaps the county, width and injuries of this tornado with those of another one at the same time. They are shown as NCEI has them.',
    },
    { id: 'spc-19970124-50', field: 'inj', sourceValue: 3, value: 0, evidence: 'NCEI 5589119: no injuries.' },
    { id: 'spc-19970124-50', field: 'widYd', sourceValue: 400, value: 440, evidence: 'NCEI 5589119: 440 yards.' },
    {
      id: 'spc-19970124-58', field: 'officialCounties', sourceValue: ['47189'], value: ['47003'],
      evidence: 'NCEI 5589731: Bedford County, Wheel, 35.48, -86.63 to 35.52, -86.60, 2.8 miles, 400 yards, 3 injuries.',
      note: 'SPC swaps the county, width and injuries of this tornado with those of another one at the same time. They are shown as NCEI has them.',
    },
    { id: 'spc-19970124-58', field: 'inj', sourceValue: 0, value: 3, evidence: 'NCEI 5589731: 3 injuries.' },
    { id: 'spc-19970124-58', field: 'widYd', sourceValue: 440, value: 400, evidence: 'NCEI 5589731: 400 yards.' },
    {
      id: 'spc-20090410-0904100959-01', field: 'officialCounties', sourceValue: ['47085'], value: ['47083', '47085'],
      evidence: 'NCEI 164738, filed under Humphreys: "lifted northeast of Silvertop in Houston County". The recorded end, 36.2374, -87.606, '
        + 'and about 5 of the 12 miles are there.',
      note: 'SPC lists only Humphreys County. NCEI\'s account says that the tornado ended in Houston County, where the recorded end is.',
    },
    {
      id: 'spc-20091009-0910091312-01', field: 'officialCounties', sourceValue: ['47147'], value: ['47037', '47147'],
      evidence: 'NCEI 192715, filed under Robertson: "continued on a 1.82 mile path east-northeast into Davidson County". It describes damaged trailers there. '
        + 'The recorded end, 36.375, -86.7657, and about 1.4 of the 1.8 miles are in Davidson, inside the merged limits of Nashville.',
      note: 'SPC lists only Robertson County. NCEI\'s account says that the tornado continued into Davidson County, where the recorded end is. '
        + 'Nashville is listed because its limits cover most of Davidson County.',
    },
    {
      id: 'ncei-1374933', field: 'lenMi', sourceValue: 2.01, value: 1.77,
      evidence: 'NCEI\'s rows 1374933 (Bledsoe, 0.26 miles) and 1348506 (Cumberland, 1.75 miles) both begin in Bledsoe County, so their sum counts '
        + 'the first part twice. NWS survey 2758864: "The total path length of the tornado was 1.77 miles." Survey 2758849 has the whole line.',
      note: 'NCEI\'s two county rows overlap and add up to 2.01 miles. The length shown is from the NWS damage survey.',
    },
  ],
  TX: [
    {
      id: 'spc-19820511-271', field: 'time', sourceValue: '14:25', value: '14:25',
      evidence: 'See SPC_FIXES: time zone unknown in both sources.',
      note: 'Neither SPC nor NCEI states the time zone of this tornado. The time is shown as recorded.',
    },
    {
      id: 'spc-19800528-324', field: 'officialCounties', sourceValue: ['48189'], value: ['48195'],
      evidence: 'NCEI 10130166 names Hansford County, and 36.22, -101.20 is inside it.',
      note: 'SPC names Hale County. NCEI names Hansford County, where the recorded position is.',
    },
    {
      id: 'spc-20061229-1092', field: 'path', sourceValue: [[31.24, -95.98], [31.26, -95.98]], value: [[32.18, -97.32], [32.38, -97.24]],
      evidence: 'NCEI 7136: Johnson County, 32.1758, -97.316 to 32.3796, -97.2442, 14.7 miles. SPC gives that position to tornado 1093.',
      note: 'SPC swaps the positions of this tornado and another one at the same time. The path is drawn where NCEI has it.',
    },
    {
      id: 'spc-20061229-1093', field: 'path', sourceValue: [[32.18, -97.32], [32.38, -97.24]], value: [[31.24, -95.98], [31.26, -95.98]],
      evidence: 'NCEI 7688: Leon County, 31.2355, -95.98 to 31.2645, -95.98, 2 miles. SPC gives that position to tornado 1092.',
      note: 'SPC swaps the positions of this tornado and another one at the same time. The path is drawn where NCEI has it.',
    },
    {
      id: 'spc-20080620-0806201421-01', field: 'officialCounties', sourceValue: ['48471'], value: ['48473'],
      evidence: 'NCEI 118180 says "one mile east of Monaville"; 29.95, -96.04 is in Waller County.',
      note: 'SPC and NCEI file this tornado under Walker County, but their coordinates and NCEI\'s description place it near Monaville, in Waller County.',
    },
    {
      id: 'ncei-1332219', field: 'path', sourceValue: [[28.7366, -96.9158], [28.7366, -96.9158]],
      value: [[28.7221, -96.9436], [28.7263, -96.9344], [28.7268, -96.9311], [28.7263, -96.9274]],
      evidence: 'NCEI gives one point as start and end of a track of 1.1 miles. NWS survey 2667172 has the same time, length and text, with this line. '
        + 'An emergency manager reported a destroyed outbuilding beside it, 3 W Dacosta, at 19:03 UTC.',
      note: 'NCEI gives one point about a mile away. The path is from the NWS damage survey.',
    },
    {
      id: 'ncei-1340662', field: 'time', sourceValue: '09:20', value: '21:20',
      evidence: 'NCEI\'s own account says "during the late night hours of May 26th". NWS survey 2687581 starts 03:20 UTC (21:20 CST) on the same track, '
        + 'and NCEI 1340774 has the storm\'s wind at New Berlin at 21:25.',
      note: 'NCEI gives 09:20. Its own account says late night, and the NWS damage survey and a storm report give 21:20, so 21:20 is shown.',
    },
    {
      id: 'spc-20100514-1005141156-01', field: 'officialCounties', sourceValue: ['48495'], value: ['48135', '48495'],
      evidence: 'NCEI 235469, filed under Winkler: "moved east northeast into western Ector County". The recorded end, 31.7931, -102.7788, '
        + 'and about 2.5 of the 3 miles are there. The Ector tornado of 12:15 (NCEI 235492) is a separate one.',
      note: 'SPC lists only Winkler County. NCEI\'s account says that the tornado moved into Ector County, where the recorded end is.',
    },
  ],
};
