# The data for the other states

This describes what is different in the files for Louisiana, Mississippi, Missouri, Oklahoma, Tennessee and Texas in `assets/data/`. Everything it does not mention follows [the rules for Arkansas](DATA.md): the sources, the 50 years from 1977 to 2026, how paths, counties and cities are worked out, and what stops a refresh.

**Arkansas had the closest review.** Its city hits were compared with the written accounts one by one. In the other states they come from the drawn paths and 2024 city limits only. A listed city was not necessarily damaged, and a city that is not listed may have been.

## What each file holds

| State | Tornadoes | Counties | Cities, towns and villages | NWS offices whose 2026 filings decide |
|---|---|---|---|---|
| Louisiana | 2,072 | 64 parishes | 304 | LIX, SHV, LCH, JAN |
| Mississippi | 2,408 | 82 | 300 | JAN, MEG, LIX, MOB |
| Missouri | 2,051 | 114 and the city of St. Louis | 948 | EAX, SGF, LSX, PAH, MEG, DVN |
| Oklahoma | 3,188 | 77 | 599 | OUN, TSA, AMA, SHV |
| Tennessee | 1,194 | 95 | 345 | OHX, MEG, MRX, HUN |
| Texas | 6,856 | 254 | 1,228 | FWD, EWX, HGX, CRP, BRO, SJT, MAF, LUB, AMA, OUN, SHV, LCH, EPZ |

A tornado that crossed a state line is in the file of every listed state it touched. Each file gives the state's own share of its deaths and injuries, where SPC or NCEI has one.

For a total, use the page for all states (`?state=ALL`) and not the sum of the single pages. It joins the seven files by tornado, so each one counts once. Its deaths and injuries are the shares of the listed states added up, or the whole track where a share is missing. If two files contradict each other, or one is missing, the page shows an error and no total.

## Differences from Arkansas

- **Records that look alike.** SPC sometimes lists two or more tornadoes with the same time and position. Accounts show that some of these are separate tornadoes, so all are kept, and each has a note. A few may be one tornado listed twice, which would make the counts slightly too high.
- **Time zones.** NCEI files eastern Tennessee in Eastern time and the far west of Texas in Mountain time. All times are shown in Central Standard Time.
- **Unreliable locations.** More records have an official county more than 10 miles from their position, most of them in Texas. They keep the official county, are marked on the page, and get no cities. For Arkansas each such record was studied. Here only the ones below were, where the sources themselves prove what is wrong.
- **Tornadoes that only NCEI lists** through 2025 are left out, as for Arkansas. A comparison found up to 222 of them in the six states. Some are the same tornado under another date or place, so the number is an upper limit.
- **Damage surveys** for 2026 fill the months for which an office has filed nothing with NCEI. Surveys marked "N/A" are shown as unrated.
- **Surveyed tornadoes that NCEI lacks.** 24 tornadoes of 2026 were surveyed by the NWS but are not in NCEI, although their office has filed other events for that month: 21 in Missouri, two in Louisiana and one in Mississippi. 20 of them are from the Kansas City office, whose filings for the spring look unfinished. The owner approved each one after a review, and each has a note on the page. Two, in Putnam and Adair counties on June 10, are less certain than the rest. Seven more surveys were not added, because they are tornadoes that are already listed. Three of them now supply the line of a corrected record.
- **Landspouts filed as wind** are left out, as for Arkansas. Most of them are in West Texas, so weak tornadoes since 2021 are undercounted there. [DATA.md](DATA.md#limits) has the numbers.
- **Merged cities.** Nashville, Lynchburg and Hartsville, in Tennessee, are governed together with their counties. Their Census limits are used under their everyday names.

The boundaries, populations and surveys were collected on December 25, 2026. "Last night" is the same night as for Arkansas, December 22 to 23.

## Corrections

These follow [`scripts/lib/neighbour-overrides.mjs`](../scripts/lib/neighbour-overrides.mjs). Each one has a note on the page, except the two that only decide how rows of NCEI are used (SPC 2006241141-01, and NCEI 1324378 and 1324386).

| Tornado | Field | Original | Used | Evidence |
|---|---|---|---|---|
| Mississippi, 2020-06-24, SPC 2006241141-01 | County | Jackson added by NCEI 899311 | Harrison only | NCEI's own points and the survey line are in Harrison County, as in SPC. |
| Mississippi, 2026-03-11, NCEI 1324378 and 1324386 | Count | Rows that meet end to end | 2 tornadoes | NCEI's text says the second is distinct from the first. |
| Mississippi, 2026-06-18, NCEI 1350451 and 1351023 | Count and county | 2 tornadoes, in Greene and in Stone | 1, in Stone | Same time, path and text. The coordinates, the NWS survey and the roads in the text are in Stone County. |
| Mississippi, 2026-03-11, NCEI 1321489 and 1323856 | Count | 2 tornadoes | 1 | Same time, path, figures and text. |
| Mississippi, 2026-04-25, NCEI 1330654 and 1351318 | Count | 2 tornadoes | 1 | Same time, path and roads; lengths of 2.62 and 2.63 miles. |
| Mississippi, 2020-04-23, SPC 2004230204-01 | County | Pike | Amite | NCEI 887009 and survey 2391576 put this part of the track in Amite County. SPC 2004230220-01 has the Pike County part. |
| Missouri, 1984-10-16, SPC 839 | County | Code 677, which does not exist | Greene | NCEI's coordinates for that part are in Greene County (077). |
| Missouri, 2006-03-12, SPC 122 and 129 | County | Hickory listed with 129 | Hickory listed with 122 | Hickory is about 50 miles from 129. NCEI 5493708 continues 122 there. |
| Missouri, 2026-04-17, NCEI 1329359 | Time | 19:46 | 18:46 | Survey 2638774 and storm reports. With this time, the survey's line is used too. |
| Missouri, 2026-04-17, NCEI 1329360 | Time | 19:59 | 18:59 | Survey 2633598 and a storm report. With this time, the survey's line is used too. |
| Oklahoma, 1984-04-26, SPC 200 | Time zone | Unknown | CST | NCEI gives the same time as CST. |
| Tennessee, 2002-11-09, SPC 904 | Time, start, path | As in SPC's main row | As in the Arkansas file | See [the Arkansas corrections](DATA.md). |
| Tennessee, 1997-01-24, SPC 50 and 58 | County, injuries, width | Swapped | Wilson, 0, 440 yd for 50; Bedford, 3, 400 yd for 58 | NCEI 5589119 and 5589731. |
| Tennessee, 2009-04-10, SPC 0904100959-01 | County | Humphreys | Humphreys and Houston | NCEI 164738 says that it lifted in Houston County, where the recorded end is. |
| Tennessee, 2009-10-09, SPC 0910091312-01 | County | Robertson | Robertson and Davidson | NCEI 192715 says that it continued into Davidson County, where the recorded end is. Nashville is listed with it, because its limits cover most of that county. |
| Tennessee, 2026-08-01, NCEI 1374933 and 1348506 | Length | 2.01 miles, two rows that overlap | 1.77 miles | Survey 2758864 gives 1.77 miles for the whole track. |
| Texas, 1980-05-28, SPC 324 | County | Hale | Hansford | NCEI names Hansford, where the position is. |
| Texas, 1982-05-11, SPC 271 | Time zone | Unknown | CST | It fits SPC's numbering, which is in time order. NCEI does not know the zone either. |
| Texas, 2006-12-29, SPC 1092 and 1093 | Position | Swapped | As in NCEI | NCEI 7136 and 7688. |
| Texas, 2008-06-20, SPC 0806201421-01 | County | Walker | Waller | NCEI's text says one mile east of Monaville, which is in Waller County. |
| Texas, 2010-05-14, SPC 1005141156-01 | County | Winkler | Winkler and Ector | NCEI 235469 says that it moved into Ector County, where the recorded end is. |
| Texas, 2026-05-01, NCEI 1332219 | Path | One point | The survey's line | Survey 2667172 has the same time, length and text, about a mile from NCEI's point. |
| Texas, 2026-05-26, NCEI 1340662 | Time | 09:20 | 21:20 | NCEI's own text says late night. Survey 2687581 and the tornado report give 21:20. |

## Reviewed surveys

[`scripts/lib/surveyed-tornadoes.mjs`](../scripts/lib/surveyed-tornadoes.mjs) lists those 24 tornadoes with their evidence. When NCEI lists one of them in the same place and at the same time, its record is used, and the report says that the row can go. A refresh stops when a survey was withdrawn, when its time, rating, casualties, length, width or line changed, when it touches a state that its row does not name, or when a listed tornado within 3 miles and a day has not been reviewed as another one.

## Refresh

`npm run build:data -- --state TX --refresh` downloads the sources again and rebuilds one state. Only the repository owner may publish the result. The same checks stop a refresh, with minimums for each state in [`scripts/lib/states.mjs`](../scripts/lib/states.mjs). The report is saved as `.cache/build-report-TX.json`.

Refresh all seven files together, at the yearly rollover and at any other time, so that a tornado that crossed a state line has the same record in each and all files are about the same dates and night. Otherwise the tests can fail, because the page for all states could not join them.

These four kinds of error do not stop the build. Look for them before publishing a refresh:

- A survey in the report as `survey-not-listed` that lies on a listed tornado but has another time. If they are whole hours apart, one clock is probably wrong. The same goes for a matched survey whose time is listed under `survey-differs`, and for a tornado listed under `track-without-report`.
- A tornado of the current year that NCEI gives as one point with a length of a mile or more.
- A tornado listed in the wrong county, or in too few. The report has two lists: `county-rows-refused`, where NCEI names a county that the record does not have, and `county-path-only`, where a drawn line enters a county that is not listed. The first is short, so read all of it. In the second, read NCEI's account for the longest stretches and for lines that start or end in the unlisted county.
- Rows of NCEI that were joined although both begin in the same place. Their lengths add up to too much.

Then follow [the review record](REVIEWS.md#the-corrections-of-december-25): two sources that agree, a row with evidence and a note, and the owner's approval.

At the yearly rollover, remove all rows from `surveyed-tornadoes.mjs` first: SPC then decides about that year.
