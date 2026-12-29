# The data: sources, rules and limits

This describes how `data/tornado-data.js` is made, for people who want to check it, cite it or refresh it. It is not an official National Weather Service (NWS) product.

This page is about Arkansas. The same rules made the files for the six other states; [The data for the other states](OTHER-STATES.md) lists the differences. The [review record](REVIEWS.md) says who checked the data, what they found, and what was not fixed.

All times are Central Standard Time (UTC-6) all year, as in the source records. SPC is the NWS Storm Prediction Center. NCEI is NOAA's National Centers for Environmental Information.

## Coverage and sources

The data covers 50 calendar years, 1977 to 2026, and all 75 counties.

| Source | Used for | Covers |
|---|---|---|
| [SPC tornado database](https://www.spc.noaa.gov/wcm/) | The list of record through 2025: dates, ratings, deaths, injuries, length, width, start and end points, counties | 1977 to 2025 |
| [NCEI Storm Events](https://www.ncei.noaa.gov/stormevents/) | The 2026 list. For earlier years it only refines SPC records | January to August 2026, with the gaps below |
| [NWS Damage Assessment Toolkit](https://apps.dat.noaa.gov/stormdamage/damageviewer/) | Surveyed paths, and 2026 tornadoes not yet in NCEI | Mostly 2016 on |
| [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/) | Archived NWS tornado warnings and storm reports | The last night; 2026 reports as a cross-check |
| [U.S. Census Bureau](https://tigerweb.geo.census.gov/) | Boundaries of counties, cities and towns; [population estimates](https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/cities/totals/) | 2024 |

Known gaps, as of the NCEI files dated November 19, 2026:

- **August 2026:** NCEI has nothing from the Little Rock and Jackson, Mississippi, offices.
- **September 2026 on:** NCEI has nothing from any office that covers Arkansas. These months rest on NWS damage surveys alone, and only on surveys that include a path line. A tornado surveyed without one is missing.
- **March 2025:** NCEI has no records from the Little Rock office. The tornadoes are listed from SPC, but 7 of the 15 have no NCEI row in Arkansas to compare with, all on March 14.
- **Older NCEI rows without coordinates:** the build report calls 4,822 rows for 1977 to 2025 unusable. Of these, 4,576 are in neighboring states and 246 in Arkansas, nearly all because NCEI gives no coordinates. No tornado is lost, because these years are listed from SPC. The rows just cannot refine a path or confirm a county.

Everything in 2026 is preliminary. Ratings, paths and casualties can change, and tornadoes can be added or removed.

## Which tornadoes are included

- **Through 2025:** every tornado that SPC starts in Arkansas or gives an official Arkansas segment. A tornado that only NCEI lists is left out. One example is an F0 in Franklin County on March 11, 2006, at 21:44 (NCEI event 5493717). SPC has no matching record, and NCEI's position is about 9 miles from Ozark although its description says just west of town.
- **2026:** every tornado with an Arkansas row in NCEI. County rows are joined into one tornado when one ends where and when the next begins. Rows of two different counties may lie up to half a mile apart, because offices do not always place the county line at the same point.
- **2026, not yet in NCEI:** a survey line that touches Arkansas is added when its NWS office has filed nothing with NCEI for that month. After the office files, NCEI decides. A survey that NCEI still lacks then is added only after a review; Arkansas has none, and [the other states have 24](OTHER-STATES.md).

Not included:

- **Border cases.** For 14 tornadoes through 2025, SPC gives a neighboring state and no Arkansas part, but the plotted position falls inside Arkansas. The position may be wrong, so SPC's state is followed. In the other direction, three official Arkansas tornadoes plot just outside the state and are kept.
- **Storm reports without a tornado record.** On June 7, 2026, a trained spotter reported a brief tornado near Nail, in Newton County. It is in neither NCEI nor the survey lines, so it is not counted.
- **Tornadoes filed as wind.** The NWS decides what is a tornado: a survey labelled as thunderstorm wind is left out, and an NCEI record counts only when its type is Tornado. This leaves out some landspouts; see [Limits](#limits).
- **Survey lines that match no listed tornado** in a month that is already covered. The build report lists them.

If a record is an exact repeat of another, the page keeps both and says so when SPC lists them, and removes one otherwise. Arkansas has no such repeat. Records that start where another ends stay separate, as in the source, although some may be one tornado.

## How the figures are worked out

**Paths.** Each tornado gets the best line available, in this order:

1. The NWS survey line, if it fits the record: both ends within 1 mile and the start within 15 minutes. If both ends are within 0.2 mile, the times may differ by up to three days, because some surveys carry a wrong date. Two survey lines are joined when they continue each other. Only the line is taken from the survey.
2. A line through the county-line points in NCEI's county rows, unless that is much longer than the recorded length.
3. A straight line from the recorded start to the recorded end.
4. A single point, when no end was recorded.

**Counties.** The official county codes, from SPC or from matching NCEI rows, decide. A straight line never adds a county. A survey line adds one that the source does not list when at least 0.5 mile of it lies inside, or at least 0.1 mile if NCEI's account names that county. Each such record has a note. A tornado known only from a survey gets every county its line touches.

**Cities and towns.** A place counts as hit when its 2024 limits lie within half the tornado's recorded width of the drawn path, and part of the place is in a county that was hit. NCEI's written account can override the line, unless accounts disagree or a short, precisely located track contradicts it. It adds a town when it says outright that the town, or something in it, was hit. It removes a town when it says that the tornado missed or passed by it. Three towns that the line touches are left out for that reason: Summit (April 22, 1996), Weiner (January 17, 1999) and Bay (January 21, 1999). Words such as "near" or "just west of" change nothing. Each change has a note on the record, and its evidence is in [`scripts/lib/struck-towns.mjs`](../scripts/lib/struck-towns.mjs).

**Unreliable locations.** When an official county is more than 10 miles from the path, the record is marked, keeps its official county and gets no cities.

**Deaths and injuries.** These are the source's figures for the tornado; NCEI's are direct deaths and injuries only. When a tornado crossed a state line, the dashboard's totals use the Arkansas part; rating, length and width are for the whole track. Casualties cannot be divided among counties or cities: every place that a tornado hit shows its full Arkansas figures, so adding places together counts people twice.

One tornado has no Arkansas split: the EF3 at Siloam Springs on December 6, 2026, which began in Oklahoma. The survey gives 36 injuries and no deaths for the whole track, and all of them count in the Arkansas totals until NCEI publishes a split.

## Corrections and conflicts

When SPC and NCEI disagree, SPC's value is kept. A value is changed only when the evidence shows an error. The conflicts found so far are listed here and noted on the dashboard; there may be others. These tables follow [`scripts/lib/overrides.mjs`](../scripts/lib/overrides.mjs). Numbers after NCEI are event numbers.

**Changed.** Positions show the start and end of the path.

<!-- corrections: start -->
| Tornado | Field | Original | Used | Evidence |
| --- | --- | --- | --- | --- |
| 1982-12-02, SPC 964 | Position | 35.83, -93.10 to 36.30, -92.77 | 33.83, -93.10 to 34.30, -92.77 (inferred) | SPC and NCEI name Clark, Dallas and Hot Spring; only latitude -2 fits. Inner points: NCEI county ends, same shift. |
| 1982-12-03, SPC 990 | Position | 35.92, -92.17 to 35.98, -91.98 | 34.92, -92.17 to 34.98, -91.98 (inferred) | SPC and NCEI name Pulaski and Lonoke; only latitude -1 fits. Inner point: NCEI county end, same shift. |
| 1982-12-23, SPC 1004 | Position | 34.18, -93.92 to 34.48, -93.77 | 34.18, -92.92 to 34.48, -92.77 (inferred) | SPC and NCEI name Hot Spring; only longitude +1 fits. |
| 1982-12-23, SPC 1006 | Position | 35.53, -92.65 to 35.72, -92.55 | 34.53, -92.65 to 34.72, -92.55 (inferred) | SPC and NCEI name Saline; only latitude -1 fits. |
| 1994-04-11, SPC 100 | County | Miller | Johnson | SPC and the county code of NCEI 10315178 both say Miller, but SPC's and NCEI's coordinates and NCEI's text put it at Hartman, Johnson County. |
| 2002-11-09, SPC 904 | Position | 35.52, -89.90 to 35.70, -90.05 | 35.35, -90.53 to 35.60, -89.63 | NCEI 5323697, 5323698, 5323701, 5323702 in time order. Left out: the Mississippi County end 35.70, -90.05, which contradicts the Tennessee start 35.52, -89.90. |
| 2002-11-09, SPC 904 | Time | 22:05 | 21:15 | SPC's Arkansas segment row and NCEI 5323697 both start at 21:15; 22:05 is the entry into Tennessee. |
| 2002-11-09, SPC 904 | Start state | TN | AR | SPC's Arkansas segment row and NCEI 5323697 start in Cross County, Arkansas. |
| 2002-11-09, SPC 904 | Arkansas injuries | 1 | 0 | NCEI has 0 injuries in all three Arkansas counties and 1 in Tennessee (5323702). SPC repeats the one injury in both states. |
| 2026-03-11, NCEI 1326477 | Time | 07:57 | 05:57 | NWS survey starts 11:57 UTC (05:57 CST), and the storm report 2 S Kingsland is timed 12:11 UTC. |
<!-- corrections: end -->

The four December 1982 positions are inferred, and so are the cities listed for them. SPC and NCEI give the same coordinates, far from the counties that both name. For each, only one shift by whole degrees reaches all of those counties, which suggests a typing error.

**Reviewed and kept.**

<!-- conflicts: start -->
| Tornado | Field | Value kept | What disagrees |
| --- | --- | --- | --- |
| 1979-07-09, SPC 487 | County | Jackson | SPC and NCEI name Jackson, but the point is in Jefferson. No whole-degree shift fits. |
| 1994-07-02, SPC 691 | Position | 36.25, -90.97 | NCEI 10317145: "touched down one mile south of Pocahontas". |
| 1995-04-17, SPC 134 | Rating | F1 | NCEI 10317489: F0. |
| 1995-10-27, SPC 1114 | Injuries | 0 | NCEI 10317304: 6 injuries. |
| 1996-05-27, SPC 319 | Position | 34.57, -92.57 | NCEI 5554751: "in an open area just east of Benton". |
| 1997-03-01, SPC 174 | Position | 35.95, -91.57 to 35.95, -91.55 | NCEI 5600792: "about 1 mile northwest of Cave City". |
| 1998-04-26, SPC 218 | Date | 1998-04-26 | NCEI 5641108: 27 April 1998, 00:30 CST. SPC row 219 (27 April, 00:50) starts at 34.70, -92.55, where this one ends. |
| 1999-01-21, SPC 761 | Position | 35.13, -90.82 | NCEI 5685665: "just west of Colt". |
| 1999-01-21, SPC 102 | Rating | F3 | NCEI 5685648: F1, 17 mi, 150 yd. SPC row 103 (18:24) has the same 39 mi and 417 yd, and NCEI's 17 + 7 + 15 mi for both is 39. |
| 1999-01-21, SPC 103 | Length | 39 mi | NCEI 5685649 and 5685650: 7 + 15 = 22 mi. SPC row 102 (18:21) has the same 39 mi and 417 yd. |
| 1999-01-21, SPC 763 | Rating | F2 | NCEI 5685667: F0. |
| 1999-01-21, SPC 763 | Position | 36.08, -90.97 | NCEI 5685667: "just northwest of Walnut Ridge". |
| 1999-04-03, SPC 275 | Width | 50 yd | SPC's whole-track row says 50 yd, its Arkansas segment row 100 yd. |
| 1999-04-05, SPC 897 | County | Randolph | NCEI 5695334: Randolph County and 36.27, -90.97 in its fields, Paragould in its text. |
| 1999-06-03, SPC 463 | Position | 36.27, -90.30 | NCEI 5706058: "just east of Rector". |
| 2017-04-30, SPC 1704300056-01 | County | Mississippi | NCEI 695232 names Mississippi County and, in Missouri, Dunklin County; not Craighead, which the survey line crosses. |
| 2025-10-18, SPC 2510181450-01 | Rating | EF1 | NCEI 1295571: EF0 in the rating field, EF1 in its text. |
| 2026-04-28, NCEI 1335384 | Date | 2026-04-28 | NWS survey is dated one day earlier; the storm report at 2026-04-29 00:52 UTC agrees with NCEI. |
<!-- conflicts: end -->

When a matched survey gives a different rating, the record keeps its own and has a note.

## Limits

- **Lines are approximate.** Most paths before the survey years are straight lines, and many tornadoes are single points. The real track may have curved.
- **Older positions are coarse.** Through 2006, SPC's coordinates are rounded to 0.01 degree, or 0.6 to 0.7 mile.
- **Four positions near Hagarville are doubtful.** SPC, NCEI and the written accounts put these tornadoes in Johnson County, but the recorded positions are 3 to 4.5 miles outside it, in Pope County: September 15, 1996 (SPC 782); May 4, 1999 (376); November 1, 2004 (705); and November 11, 2004 (697). Johnson County is shown.
- **Some lengths do not fit the line.** For eight SPC records, the recorded length and the drawn line differ by more than 5 miles and by more than a factor of two: November 27, 1994 (SPC 1061); March 1, 1997 (671); January 21, 1999 (81, 98 and 102); November 23, 2001 (561); March 9, 2006 (62); and February 24, 2007 (0702241520-01). The recorded length is shown.
- **SPC and NCEI lengths can differ.** SPC's is shown. Besides the lengths in the table above, examples are March 15, 1984 (SPC 50), 26 miles in SPC and 16 in NCEI; January 21, 1999 (81), 16 and 8; and January 21, 1999 (762), 16 and 36. There are others.
- **A line may cross a county that is not listed.** The official counties are shown, not the ones a straight line happens to enter.
- **City hits are estimates.** Most come only from drawn lines and 2024 city limits, even for tornadoes decades ago with rounded positions. Unless a note says so, a listed city was not necessarily damaged, and a city that is not listed may have been.
- **Older city hits cannot be checked.** NCEI has no written account, of the tornado or of its storm, for any Arkansas tornado before 1993. For those 339 tornadoes, the cities rest on the drawn line alone.
- **Closest calls.** Wrightsville (February 18, 2000) and Ashdown (April 4, 2011) are not listed, although their limits are within 0.1 mile of the path. Two towns are not listed although an account names them. For Smithville (March 14, 2025), NWS statements disagree, and the survey line passes about 1.6 miles away. For Beedeville (February 24, 2018), the recorded track is only 0.2 mile long and lies about 2.9 miles away.
- **Small parts of towns are ignored.** A town belongs to a county only when at least 2% of its area lies there. That leaves out four official parts, each about 1% of the town or less: Horseshoe Bend in Sharp and Fulton counties, Jennette in St. Francis County and Big Flat in Searcy County. As of December 23, 2026, this changes no tornado's cities.
- **Two rating scales.** Tornadoes before February 1, 2007 were rated on the F scale, and later ones on the [EF scale](https://www.spc.noaa.gov/efscale/).
- **Unrated does not mean weak.** It means that no rating could be given, often because nothing was there to damage.
- **Widths are not comparable over time.** They were average widths through 1994 and are maximum widths since 1995, according to [Agee and Childs (2014)](https://doi.org/10.1175/JAMC-D-13-0235.1).
- **Weak tornadoes since 2021 are undercounted, mostly in West Texas.** Landspouts are usually weak tornadoes that form from the ground up. Some NWS offices, above all Lubbock, Midland, Amarillo and Memphis, file them as wind, although [the NWS instruction](https://www.weather.gov/media/directives/010_pdfs/pd01016005curr.pdf) (section 47.4) calls them tornadoes when reliable reports meet its criteria. About 69 since June 2021 are not listed here: 60 in Texas, four in Arkansas, two each in Missouri and Oklahoma, and one in Tennessee. None has deaths or injuries. Three of the Texas ones, from May 2023, are in NCEI as tornadoes too, but SPC does not have them. All of them stay out because the dashboard follows the official lists. The repository owner decided on December 25, 2026 to leave them out; [the review](REVIEWS.md#high-wind-or-tornado-the-review-of-december-25) has the details.
- **Counts are not a climate trend.** Reporting has improved, and weak tornadoes were often missed in earlier decades.

## Roads

Roads are background on the map, not tornado data. No figure, list or filter uses them.

- **Source.** U.S. Census Bureau, TIGER/Line Shapefiles 2025, primary and secondary roads, [one archive per state](https://www2.census.gov/geo/tiger/TIGER2025/PRISECROADS/), retrieved December 25, 2026. The archives say the files are not copyrighted and are free to use when the Census Bureau is named as the source. TIGER/Line is its registered trademark.
- **Kinds of road.** Interstate, U.S. highway, state highway and "other main road". The last holds county roads, roads known only by a name such as turnpikes and tollways, Texas farm and ranch roads, and the business loops and spurs of interstates.
- **Shared stretches.** The source lists a stretch once for every route that uses it. It is drawn once, as its most important kind.
- **Accuracy.** Positions are rounded to four decimals, about 11 metres, like every other position. Lines are then thinned: no point that was left out is more than 15 metres from its line, and the build prints that distance for every state. Together, a published road lies at most 22 metres from where the Census has it, about one and a half pixels at zoom 13, the closest zoom that shows roads from these files. The 22 metres were measured once against the source files, not by a test. 171 source roads shorter than the rounding are left out.
- **Route numbers.** 15,126 signs in all, from 1,455 (Mississippi) to 4,027 (Texas). A route gets signs when the Census file names it plainly: "I- 40", "US Hwy 67", "State Hwy 7" or "State Rte 7". An interstate or U.S. highway number must also be on the list of its state's current routes in `scripts/lib/config.mjs`. Those lists were compared once, on December 28, 2026, with Wikipedia's lists of each state's Interstate and U.S. highways, one source for each state. Eighteen numbers that the Census files name are not on them and get no sign, among them US 66, retired in 1985, and I-181 in Tennessee, now I-26. State highway numbers were not compared with any list. Signs stand about 10 km apart along an interstate or U.S. highway and about 15 km apart along a state highway, each within 50 metres of a drawn line of its own kind.
- **No sign.** Business, bypass, spur, alternate and lettered routes, such as US 71B, I-35E or Missouri's lettered state routes; Texas loops and spurs; state routes that the Census files as a road with a name only; a stretch that two routes share, which is drawn as the more important one; and a piece of a route shorter than 1 km. For every state the build prints the names that gave no number.
- **Size.** 165 KB (Oklahoma) to 479 KB (Texas) per state, 2.0 MB for all seven.
- **Rebuild.** `npm run roads` builds all seven files again and gives the same bytes from the same archives. It writes nothing when a file would be refused by the page, or holds far fewer roads than the 2025 files gave. It stops when a state's roads take more than 60 million steps to join and thin, about nine times what the 2025 files need, so a damaged archive cannot keep it running.
- **Limits.** These files hold no small local roads and no names, and a route number can be missing. From zoom 11 a note warns that tornado paths are approximate. Outside Arkansas, closer than zoom 13 roads are hidden, because paths are not exact to the street.

### Local roads of Arkansas

- **Source.** U.S. Census Bureau, TIGER/Line Shapefiles 2025, all roads, [one archive per county](https://www2.census.gov/geo/tiger/TIGER2025/ROADS/), retrieved December 29, 2026.
- **Where they show.** Local roads from zoom 11.5 and street names from zoom 14, down to zoom 16. Up to zoom 13 the main roads come from the state's file; closer, they come from the county's, which is more exact, once every county in view has loaded. The note that paths are approximate stays at every one of these zooms.
- **What is in them.** 254,241 lines: 248,246 local roads and 5,995 main roads. Local roads are the Census classes S1400 (neighborhood roads, rural roads and city streets), S1630 (ramps) and S1640 (service roads).
- **What is left out.** 30,811 records: 23,479 private roads, 3,596 internal Census lines, 2,508 tracks for four-wheel drive, 774 alleys, 408 parking lot roads, 30 walkways and 16 bike paths.
- **Names.** As the Census writes them, in short form, such as "N 2nd St" or "Co Rd 878". 178,441 lines have a name. A road with two names is in the files twice.
- **Accuracy.** Positions are rounded to five decimals, about one metre, and no point that was left out is more than 4 metres from its line. That says how closely the files follow the Census, not how exact the Census is.
- **Size.** 61 to 691 KB per county, 13.9 MB for all 75. They are loaded only for counties in view.
- **Rebuild.** `npm run roads:local` builds all 75 files. It writes none of them when one would be refused by the page, reaches out of its county, or holds far fewer roads than expected.

## Street map

The Street map box shows a ready-made street map under the tornado paths. It is background, like the roads: no figure, list or filter uses it.

- **Source.** Map pictures from OpenStreetMap's own server, `tile.openstreetmap.org`. © OpenStreetMap contributors. The map data is available under the Open Database License: see [openstreetmap.org/copyright](https://www.openstreetmap.org/copyright). The credit stands in the corner of the map while the pictures show.
- **What leaves your browser.** Nothing, until the box is ticked. While it is ticked, each picture is asked for from OpenStreetMap, which receives your internet address, your browser type, the address of this site (never the page or what you searched) and, through the pictures asked for, the area you view. What OpenStreetMap keeps of that is for its own privacy policy to say.
- **One address.** The page's content policy allows pictures from that one address, and nothing else from any other site. The address is fixed in `assets/js/street-map.js`. Nothing in the page's address, in storage or in a data file can change it, and tests send hostile values to show it.
- **No promise of service.** OpenStreetMap's tile usage policy, read on December 28, 2026, gives no guarantee and says that access may be blocked without notice. When a picture does not come, the box unticks itself and says so, and the rest of the page does not depend on it. A blocked site is sent pictures that say "Access blocked", which the page cannot tell from a map.
- **Not offered** when the page is opened from a folder: there the browser tells the server nothing about the page, and every picture would be refused. Nothing is stored for use offline, which the policy does not permit.
- **Accuracy.** A street map invites reading a path to the house. Paths are approximate: a line over a street or building does not mean it was hit. The note beside the box says so from zoom 11, and the map stops at zoom 17.

## Last night

The "last night" card covers noon to noon CST. It shows three different things:

- **Confirmed tornadoes** have a record in the list: a damage survey line or an NCEI entry. Only these are counted and drawn as paths.
- **Tornado warnings** cover areas where a tornado was possible. The counties are the ones named in the warning text. A warning is never counted as a tornado.
- **Storm reports** are first accounts. A report never adds a tornado.

When the data was checked on December 23, 2026, the night of December 22 had no confirmed Arkansas tornado, four tornado warnings based on radar, and one report of thunderstorm wind damage near Watalula, in Franklin County.

Surveys can take days. A later refresh downloads all survey lines again, so a new survey for that night becomes a tornado and the count goes up. When its office files with NCEI, the NCEI record replaces it and keeps the survey line.

## Refresh and recovery

**Only the repository owner may update the published data.** The live site is view-only. Nobody else, automated tools included, may refresh, import or edit the data in this repository without the owner's approval.

You need Node.js and a copy of the repository. Run the commands in its main folder.

| Command | What it does |
|---|---|
| `npm run build:data -- --refresh` | Downloads the sources again and rebuilds the data for the default night, `DEFAULT_NIGHT` in `scripts/lib/config.mjs` |
| `npm run build:data -- --refresh --state TX` | The same for another state: LA, MS, MO, OK, TN or TX |
| `npm run build:data -- --refresh --night YYYY-MM-DD` | The same for another night, named by the date of its evening. Use the most recent night: surveys after it are left out |
| `npm run build:data` | Rebuilds from the downloads in `.cache/`, and downloads only what is missing |
| `npm run check` | Runs every check that must pass before publishing |

The build prints a report of every record that was joined, matched, excluded, rejected or in conflict, and saves it as `.cache/build-report.json`. Read it before you commit.

Refresh all seven states for the same night and commit their files together. The page for all states joins them, so the tests stop a mix of nights, dates or different records of one tornado.

The tests check the reviewed corrections and the format of the data file. They do not compare the file with the sources: only a rebuild from the sources proves that it is current.

### What stops a refresh

If anything below happens, the build ends with an error and leaves the existing data file as it was. No option skips a check.

- **A download fails** after eight attempts, or the answer is not the expected data.
- **A source looks cut short.** The minimums are 70,000 SPC rows, 10,000 NCEI rows for the current year, 700 survey lines, 1,000 storm reports, 490 cities and towns (95% with a population) and 1,600 tornadoes. There must be exactly 75 counties.
- **Tornadoes disappear.** Each calendar year is compared with itself. The new data may lose at most five SPC tornadoes, and no current-year tornado or surveyed path. When SPC takes over the finished year, that year may have up to five fewer tornadoes and five fewer surveyed paths. A year that has left the 50-year window is not compared.
- **Paths lose detail.** No path drawn through county-line points may lose any of them, unless it gets a survey line instead.
- **A row that may be an Arkansas tornado cannot be read,** or has an impossible value.
- **The sources contradict themselves:** SPC's two files list different Arkansas tornadoes, or NCEI's county rows can be joined in more than one way.
- **A reviewed value has changed.** Every correction names the value it was based on. If the source changes it, or the record is gone, a person must review that correction again.
- **The page would reject the file.** The build runs the page's own checks.

**How losses are counted.** In a year that SPC covers in both files, each tornado is compared with itself, so a gain elsewhere never makes up for a loss. A tornado that is gone takes its path with it: if it had a survey line or county-line points, the refresh stops even though five SPC tornadoes may be lost. An SPC id is made from the date and SPC's own number. If SPC corrects either, the tornado counts as gone.

In the current year and the year SPC takes over, ids can change. Tornadoes whose id is in both files are still compared with themselves. The others are only counted, so there a path that gains detail can hide another that loses it, and lost points on a path are not noticed. In the year SPC takes over, a lost survey line can also stop the refresh if that year had paths through county-line points. For these two years, read the diff of the data file with extra care even when the refresh succeeds.

**Accepting a genuine removal.** Sometimes a source really does withdraw a tornado or a survey. The error then names each limit that was passed, such as `currentYear` or `surveyed`, with the number lost:

1. Read the build report for the cause. It lists rows that could not be used, and survey lines that no longer fit a tornado. It does not name a tornado that is simply gone; step 4 does. If many records are affected, suspect a fault in the source: stop here and keep the existing file.
2. **Stop and get the repository owner's approval for this removal.** Without it, keep the existing file. With it, in `scripts/lib/config.mjs`, raise only the named limits in `SANITY.maxLost`, and only to the number lost. Do not commit this.
3. Run `npm run build:data`, without `--refresh` so that it uses the same downloads, and with the same `--night` if you gave one.
4. Run `git diff data/tornado-data.js`. Each record has its own line, so the diff shows exactly which tornadoes were removed or changed. Confirm each loss in the report and at the source. If you cannot, run `git restore data/tornado-data.js`, undo the limits as in step 5, and stop.
5. Set each limit back to its old value by hand. Do not use `git restore` on `config.mjs`: during a yearly rollover it would also undo the new `SPC_LAST_YEAR` and `DEFAULT_NIGHT`. Check that `git diff HEAD -- scripts/lib/config.mjs` shows no change in `SANITY`, and run `npm run check`, which fails if a limit is still raised.
6. Show the owner exactly which records were removed or changed. Only after they approve, commit the data files by themselves, or together with the rollover's own changes during a yearly rollover.

### Undo a refresh

Commit the seven data files together and nothing else. To go back, run `git revert <commit>` for that commit and push. The site then publishes the previous data.

### Yearly rollover

The configuration covers one SPC year at a time. Until the rollover, the build refuses a night that ends in the next year. So the last night it can show is December 30, 2026, until SPC has published 2026. Surveys for earlier 2026 nights can still be added.

When SPC has published the finished year, and NCEI and the storm reports for the new year have reached the minimums above:

1. In `scripts/lib/config.mjs`, set `SPC_LAST_YEAR` to the year SPC has published, and `DEFAULT_NIGHT` to a night that ends in the following year. The SPC addresses and the 50-year window (`YEARS_COVERED`) follow from these.
2. Review the rows in `scripts/lib/overrides.mjs` and `scripts/lib/neighbour-overrides.mjs` whose `id` starts with `ncei-`. SPC now lists those tornadoes under new ids, and the build stops until each row is updated or removed. Remove the rows in `scripts/lib/surveyed-tornadoes.mjs`.
3. Update the years in `index.html`, `package.json`, `README.md`, `docs/OTHER-STATES.md` and this file, the tests that look up tornadoes of the finished year by their old ids, and the counts in `tests/data/published-together.test.mjs`.
4. Refresh, read the report, and run `npm run check`. If the refresh stops because a tornado or a path's detail is gone, follow "Accepting a genuine removal" above.
5. Commit all of these changes together, once the owner approves. To undo a rollover, revert that whole commit.
