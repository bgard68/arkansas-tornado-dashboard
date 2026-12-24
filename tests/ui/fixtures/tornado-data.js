// Made-up sample in the shape of data/tornado-data.js. Boxes stand in for real boundaries
// and none of these tornadoes happened. Tests must not depend on the real data file.
globalThis.TORNADO_DATA = {
  schemaVersion: 1,
  generatedAt: '2026-12-23T18:00:00Z',
  window: { startYear: 1977, endYear: 2026, start: '1977-01-01', end: '2026-12-23' },
  sources: [
    { id: 'spc', name: 'Sample source', url: 'https://example.com/data', retrieved: '2026-12-23', coverage: 'Sample rows' },
  ],
  tornadoes: [
    { id: 'clark-ef4', date: '1997-03-01', time: '14:20', year: 1997, month: 3, ef: 4, inj: 100, fat: 6, lenMi: 22.5, widYd: 880, path: [[33.9, -93.3], [34.15, -93.05]], point: false, geom: 'line', counties: ['05019'], cities: ['0501870'], startState: 'AR', multiState: false, source: 'spc', prelim: false },
    { id: 'pulaski-dot', date: '1999-01-21', time: '18:05', year: 1999, month: 1, ef: 2, inj: 3, fat: 0, lenMi: 0, widYd: 0, path: [[34.75, -92.3]], point: true, geom: 'point', counties: ['05119'], cities: ['0541000'], startState: 'AR', multiState: false, source: 'spc', prelim: false },
    { id: 'split-known', date: '2008-02-05', time: '17:00', year: 2008, month: 2, ef: 4, inj: 40, fat: 8, lenMi: 60, widYd: 700, path: [[34.7, -92.5], [34.9, -92.2]], point: false, geom: 'segments', counties: ['05119'], cities: [], startState: 'AR', multiState: true, ar: { ef: 2, inj: 5, fat: 2, lenMi: 20, widYd: 400 }, source: 'spc', prelim: false },
    { id: 'split-unknown', date: '2011-04-25', time: '20:30', year: 2011, month: 4, ef: 3, inj: 10, fat: 1, lenMi: 30, widYd: 300, path: [[33.85, -93.35], [34.0, -93.2]], point: false, geom: 'line', counties: ['05019'], cities: [], startState: 'TX', multiState: true, ar: null, source: 'spc', prelim: false },
    { id: 'johnson-unknown', date: '2014-06-10', time: null, year: 2014, month: 6, ef: -1, inj: 0, fat: 0, lenMi: 0.5, widYd: null, path: [[35.36, -93.46], [35.365, -93.455]], point: false, geom: 'line', counties: ['05071'], cities: [], startState: 'AR', multiState: false, source: 'ncei', prelim: false, notes: ['Made-up note about this record.'] },
    { id: 'two-counties', date: '2026-04-02', time: '03:10', year: 2026, month: 4, ef: 1, inj: 0, fat: 0, lenMi: 9, widYd: 100, path: [[34.1, -93.05], [34.65, -92.5]], point: false, geom: 'survey', counties: ['05019', '05119'], cities: [], startState: 'AR', multiState: false, source: 'dat', prelim: true },
  ],
  counties: [
    { fips: '05019', name: 'Clark', polygons: [[[[33.8, -93.4], [34.2, -93.4], [34.2, -93.0], [33.8, -93.0], [33.8, -93.4]]]] },
    { fips: '05071', name: 'Johnson', polygons: [[[[35.3, -93.7], [35.7, -93.7], [35.7, -93.2], [35.3, -93.2], [35.3, -93.7]]]] },
    { fips: '05119', name: 'Pulaski', polygons: [[[[34.6, -92.6], [35.0, -92.6], [35.0, -92.1], [34.6, -92.1], [34.6, -92.6]]]] },
  ],
  places: [
    { geoid: '0501870', name: 'Arkadelphia', kind: 'city', pop: 10380, lat: 34.1, lon: -93.1, polygons: [[[[34.07, -93.13], [34.13, -93.13], [34.13, -93.07], [34.07, -93.07], [34.07, -93.13]]]] },
    { geoid: '0514140', name: 'Clarksville', kind: 'city', pop: 9381, lat: 35.46, lon: -93.46, polygons: [[[[35.43, -93.49], [35.49, -93.49], [35.49, -93.43], [35.43, -93.43], [35.43, -93.49]]]] },
    { geoid: '0541000', name: 'Little Rock', kind: 'city', pop: 202591, lat: 34.74, lon: -92.33, polygons: [[[[34.7, -92.4], [34.8, -92.4], [34.8, -92.25], [34.7, -92.25], [34.7, -92.4]]]] },
    { geoid: '0549999', name: 'Smalltown', kind: 'town', pop: null, lat: 33.95, lon: -93.2, polygons: [] },
  ],
  lastNight: {
    nightOf: '2026-12-22',
    windowStart: '2026-12-22T18:00:00Z',
    windowEnd: '2026-12-23T18:00:00Z',
    checkedAt: '2026-12-23T17:45:00Z',
    confirmedTornadoes: 0,
    warnings: [
      { id: 'later', office: 'LZK', eventId: 12, issued: '2026-12-23T05:50:00Z', expires: '2026-12-23T06:30:00Z', basis: 'RADAR INDICATED', polygons: [[[[34.6, -92.7], [34.9, -92.7], [34.9, -92.3], [34.6, -92.7]]]], counties: ['05119'] },
      { id: 'earlier', office: 'TSA', eventId: 74, issued: '2026-12-23T02:44:00Z', expires: '2026-12-23T03:15:00Z', basis: 'RADAR INDICATED', polygons: [[[[35.3, -93.7], [35.6, -93.7], [35.6, -93.3], [35.3, -93.7]]]], counties: ['05071'] },
    ],
    reports: [
      { time: '2026-12-23T05:38:00Z', type: 'TSTM WND DMG', place: '2 E Sampleton', county: 'Johnson', lat: 35.5, lon: -93.5, remark: 'Trees down.' },
    ],
  },
};
