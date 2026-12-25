// Tornadoes of the current year that an NWS damage survey confirms and NCEI does not list, although
// their office has filed other events for that month. The owner approved each one. Without a row
// here, such a survey stays in the build report and is not added (see tracks.mjs).
//
// One table for all states, because a tornado can touch two of them. The build stops when a survey
// changes, when it touches a state its row does not name, or when a tornado that `distinctFrom`
// does not name turns up close to it. Once a listed tornado matches the survey, that record is
// used and the row can go. All rows go when SPC takes over the year.

const NO_OTHER = 'NCEI has no tornado within 3 miles on any date in 2026.';
const REPORTED = `Tornado storm report at the same time and place. ${NO_OTHER}`;

const row = (id, name, states, [date, time], ef, lenMi, from, to, evidence, distinctFrom = []) => (
  { id, name, states, date, time, ef, lenMi, from, to, evidence, distinctFrom });

export const SURVEYED_TORNADOES = [
  row('2571610', 'Westport', ['LA'], ['2026-02-14', '20:41'], 1, 0.23, [30.97, -92.8], [30.97, -92.79],
    `NCEI's text for that day speaks of 13 tornadoes and lists 12. ${REPORTED}`),
  row('2620772', 'Folsom', ['LA'], ['2026-04-04', '18:46'], 0, 0.34, [30.64, -90.23], [30.64, -90.23],
    `Ground survey, aerial images and radar debris. ${NO_OTHER}`),
  row('2583189', 'Choctaw Road', ['MS'], ['2026-03-11', '19:41'], 1, 2.9, [31.51, -89.79], [31.49, -89.75],
    'NCEI 1321483 says that it "merged with the Choctaw Road tornado", which has no row of its own.',
    ['ncei-1321483', 'ncei-1321484', 'ncei-1321486']),
  row('2573976', 'Shawnee', ['MO'], ['2026-03-06', '23:34'], 0, 7.87, [39.03, -94.74], [39.05, -94.59], REPORTED),
  row('2626781', 'Clinton 1', ['MO'], ['2026-04-15', '17:03'], 1, 2.5, [38.34, -93.79], [38.36, -93.76], REPORTED),
  row('2627173', 'Clinton 2', ['MO'], ['2026-04-15', '17:09'], 0, 1.85, [38.37, -93.77], [38.4, -93.75],
    `A storm chaser's video shows a second tornado. ${NO_OTHER}`),
  row('2641172', 'Belton', ['MO'], ['2026-04-17', '16:19'], 1, 4.81, [38.8, -94.54], [38.82, -94.46], REPORTED),
  row('2759572', 'Whitakerville', ['MO'], ['2026-04-17', '18:25'], 1, 1.61, [38.22, -93.35], [38.22, -93.32],
    'Drawn on July 29, 2026, after new analysis. Its text says that it was south of the other tornadoes near Warsaw.',
    ['ncei-1329353', 'ncei-1329354']),
  row('2642382', 'Stanberry', ['MO'], ['2026-04-23', '18:58'], 1, 4.31, [40.22, -94.55], [40.24, -94.48], REPORTED),
  row('2649172', 'Nashua', ['MO'], ['2026-04-23', '19:57'], 0, 1.66, [39.3, -94.58], [39.3, -94.55], REPORTED),
  row('2642381', 'Kearney', ['MO'], ['2026-04-23', '20:11'], 0, 1.13, [39.36, -94.37], [39.36, -94.35], REPORTED),
  row('2649173', 'Clinton County', ['MO'], ['2026-04-23', '20:11'], 0, 1.47, [39.46, -94.49], [39.46, -94.47], REPORTED),
  row('2660780', 'Slater-Glasgow', ['MO'], ['2026-04-27', '05:52'], 2, 36.51, [39.2, -93.16], [39.25, -92.49], REPORTED),
  row('2665972', 'Chariton-Randolph', ['MO'], ['2026-04-27', '06:11'], 1, 24.48, [39.35, -92.8], [39.38, -92.35], REPORTED),
  row('2663981', 'Renick', ['MO'], ['2026-04-27', '06:29'], 0, 8.58, [39.32, -92.46], [39.35, -92.31], REPORTED),
  row('2677575', 'Linn County 1', ['MO'], ['2026-05-16', '17:22'], 0, 1.42, [39.96, -93.31], [39.97, -93.28], REPORTED),
  row('2677576', 'Linn County 2', ['MO'], ['2026-05-16', '17:28'], 1, 2.58, [40, -93.29], [39.98, -93.25],
    `The survey calls it a second tornado. ${REPORTED}`),
  row('2677574', 'Chula', ['MO'], ['2026-05-16', '17:43'], 0, 0.2, [39.92, -93.43], [39.92, -93.43], REPORTED),
  row('2823975', 'Worth County', ['MO'], ['2026-05-18', '18:13'], -1, 0.26, [40.46, -94.48], [40.46, -94.48],
    `Seen by several spotters; no damage. ${REPORTED}`),
  row('2681584', 'Fillmore', ['MO'], ['2026-05-18', '19:11'], 0, 4.86, [40.02, -94.99], [40.05, -94.91],
    `NCEI has only wind damage at Fillmore. ${REPORTED}`),
  row('2713990', 'Putnam County', ['MO'], ['2026-06-10', '15:49'], 0, 0.66, [40.57, -92.79], [40.57, -92.78],
    `Less certain: NCEI's text for that day speaks of 9 tornadoes and has 9 rows, without this one. ${REPORTED}`),
  row('2713991', 'Adair County', ['MO'], ['2026-06-10', '17:36'], 0, 6.79, [40.11, -92.59], [40.16, -92.49],
    `Less certain, as for Putnam County, but a spotter saw it too. ${REPORTED}`),
  row('2713983', 'Avondale', ['MO'], ['2026-06-13', '19:34'], 0, 9.24, [39.14, -94.55], [39.17, -94.38], REPORTED),
  row('2713987', 'Liberty', ['MO'], ['2026-06-13', '19:47'], 0, 3.43, [39.24, -94.42], [39.26, -94.36], REPORTED),
];
