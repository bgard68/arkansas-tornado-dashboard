// Tornadoes of the current year that an NWS damage survey confirms and NCEI does not list, although
// their office has filed other events for that month. The owner approved each one. Without a row
// here, such a survey stays in the build report and is not added (see tracks.mjs).
//
// One table for all states, because a tornado can touch two of them. The build stops when a survey
// changes, when it touches a state its row does not name, or when a tornado that `distinctFrom`
// does not name turns up close to it. Once a listed tornado matches the survey, that record is
// used and the row can go. All rows go when SPC takes over the year.

const NO_OTHER = 'NCEI has no tornado within 3 miles on any date in 2026.';
/** Most of these reports were sent by the survey team, so they repeat the survey and do not prove it. */
const REPORTED = `The NWS also sent a tornado storm report for the same time and place. ${NO_OTHER}`;

/** `line` identifies the surveyed line, see lineCode() in reviewed-surveys.mjs. None of these tornadoes hurt anyone. */
const row = (id, name, states, [date, time], ef, lenMi, widYd, line, evidence, distinctFrom = []) => (
  { id, name, states, date, time, ef, inj: 0, fat: 0, lenMi, widYd, line, evidence, distinctFrom });

export const SURVEYED_TORNADOES = [
  row('2571610', 'Westport', ['LA'], ['2026-02-14', '20:41'], 1, 0.23, 50, '52c1fb2890d6',
    `NCEI's text for that day speaks of 13 tornadoes and lists 12. ${REPORTED}`),
  row('2620772', 'Folsom', ['LA'], ['2026-04-04', '18:46'], 0, 0.34, 25, 'bcf17fa6cabc',
    'Ground survey, aerial images and radar debris. NCEI\'s nearest tornado is 2.96 miles away, on February 15.'),
  row('2583189', 'Choctaw Road', ['MS'], ['2026-03-11', '19:41'], 1, 2.9, 250, 'fe386d48a41d',
    'NCEI 1321483 says that it "merged with the Choctaw Road tornado", which has no row of its own.',
    ['ncei-1321483', 'ncei-1321484', 'ncei-1321486']),
  row('2573976', 'Shawnee', ['MO'], ['2026-03-06', '23:34'], 0, 7.87, 50, 'ad9a94b3e15a', REPORTED),
  row('2626781', 'Clinton 1', ['MO'], ['2026-04-15', '17:03'], 1, 2.5, 75, '409e6e5ecdd9', REPORTED),
  row('2627173', 'Clinton 2', ['MO'], ['2026-04-15', '17:09'], 0, 1.85, 30, '9c3b5f7a6b86',
    `A security video of Henry County Emergency Management and a storm chaser's report show a second tornado. ${NO_OTHER}`),
  row('2641172', 'Belton', ['MO'], ['2026-04-17', '16:19'], 1, 4.81, null, 'ec4a95f92ddc', REPORTED),
  row('2759572', 'Whitakerville', ['MO'], ['2026-04-17', '18:25'], 1, 1.61, 150, '217edcfda370',
    'Drawn on July 29, 2026, after new analysis. Its text says that it was south of the other tornadoes near Warsaw.',
    ['ncei-1329353', 'ncei-1329354']),
  row('2642382', 'Stanberry', ['MO'], ['2026-04-23', '18:58'], 1, 4.31, 100, '179828c375fa', REPORTED),
  row('2649172', 'Nashua', ['MO'], ['2026-04-23', '19:57'], 0, 1.66, 75, '7f85102c5085', REPORTED),
  row('2642381', 'Kearney', ['MO'], ['2026-04-23', '20:11'], 0, 1.13, 100, 'fa7d77c670d7', REPORTED),
  row('2649173', 'Clinton County', ['MO'], ['2026-04-23', '20:11'], 0, 1.47, 50, 'ac6c80944e66', REPORTED),
  row('2660780', 'Slater-Glasgow', ['MO'], ['2026-04-27', '05:52'], 2, 36.51, 350, '4b7d4a54fd1d', REPORTED),
  row('2665972', 'Chariton-Randolph', ['MO'], ['2026-04-27', '06:11'], 1, 24.48, 300, 'c2f8751b69f6', REPORTED),
  row('2663981', 'Renick', ['MO'], ['2026-04-27', '06:29'], 0, 8.58, 50, 'd78f72c50973', REPORTED),
  row('2677575', 'Linn County 1', ['MO'], ['2026-05-16', '17:22'], 0, 1.42, 100, 'ebc2937250e6', REPORTED),
  row('2677576', 'Linn County 2', ['MO'], ['2026-05-16', '17:28'], 1, 2.58, 200, '494cfc2e7afb',
    `The survey calls it a second tornado. ${REPORTED}`),
  row('2677574', 'Chula', ['MO'], ['2026-05-16', '17:43'], 0, 0.2, 50, '2adc62f837eb', REPORTED),
  row('2823975', 'Worth County', ['MO'], ['2026-05-18', '18:13'], -1, 0.26, null, 'abc5cb0b3ffe',
    `Seen by several spotters; no damage. ${REPORTED}`),
  row('2681584', 'Fillmore', ['MO'], ['2026-05-18', '19:11'], 0, 4.86, 75, 'f2a261cbb51c',
    `NCEI has only wind damage at Fillmore. ${REPORTED}`),
  row('2713990', 'Putnam County', ['MO'], ['2026-06-10', '15:49'], 0, 0.66, 75, 'c856f604d382',
    `Less certain: NCEI's text for that day speaks of 9 tornadoes and has 9 rows, without this one. ${REPORTED}`),
  row('2713991', 'Adair County', ['MO'], ['2026-06-10', '17:36'], 0, 6.79, 75, '441f50f202b2',
    `Less certain, as for Putnam County, but a spotter saw it too. ${REPORTED}`),
  row('2713983', 'Avondale', ['MO'], ['2026-06-13', '19:34'], 0, 9.24, 200, '3d626ded1707', REPORTED),
  row('2713987', 'Liberty', ['MO'], ['2026-06-13', '19:47'], 0, 3.43, 100, '9b9cbf813611', REPORTED),
];
