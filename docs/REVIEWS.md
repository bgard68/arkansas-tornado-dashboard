# Review record

This records who reviewed the dashboard and its data from December 23 to 31, 2026, their main findings, what was fixed, what was not, and why.

**The reviewers were AI agents.** Each was given a role, such as "senior data scientist", and worked separately from the agents that built its part. None is a person, a meteorologist or a member of the National Weather Service (NWS), and no outside expert has checked this project. The repository owner made the decisions marked "owner".

The rules for the data are in [DATA.md](DATA.md) and [OTHER-STATES.md](OTHER-STATES.md). This page explains how they were tested.

- [Who reviewed what](#who-reviewed-what)
- [High wind or tornado: the review of December 25](#high-wind-or-tornado-the-review-of-december-25)
- [Data: findings](#data-findings)
- [Code, security and publishing: findings](#code-security-and-publishing-findings)
- [The page: findings](#the-page-findings)
- [Not fixed](#not-fixed)
- [Never tested](#never-tested)
- [The corrections of December 25](#the-corrections-of-december-25)
- [Roads on the map: the review of December 28](#roads-on-the-map-the-review-of-december-28)
- [Route numbers and the street map: the second review of December 28](#route-numbers-and-the-street-map-the-second-review-of-december-28)
- [The atlas look: the review of December 29](#the-atlas-look-the-review-of-december-29)
- [Slow files and false failures: the review of December 30](#slow-files-and-false-failures-the-review-of-december-30)
- [The minimatch warning: the review of December 31](#the-minimatch-warning-the-review-of-december-31)

## Who reviewed what

| Role | What it checked | Last verdict |
|---|---|---|
| Data scientist | The method, disputed records, every new data file, the 24 surveyed tornadoes, wind against tornado | Approved |
| Data auditor | A second Arkansas list, made from the raw files without reading the build's code, then compared with the published one | Approved |
| Town searcher | NCEI's written accounts, searched for all 500 Arkansas places | List delivered; the data scientist and the auditor accepted it |
| State data checkers (four) | Every flagged record in Louisiana and Mississippi, Missouri and Tennessee, Oklahoma, and Texas | Lists delivered |
| Software architect | Structure, module size, duplicated rules, failure handling | Approved |
| Software engineer | Code, tests, error handling, speed; breaks planted on purpose | Approved |
| Security engineer | Hostile data, hostile addresses, downloads, the local server | Approved |
| DevSecOps engineer | Secret scanning, git hooks, workflows, publishing, GitHub settings | Approved |
| Designer | Layout, colors, contrast and wording, in dark and light, at desktop, tablet and phone sizes | Approved |
| Quality assurance (QA) | The page, the data and a clean copy, against a written test plan | Approved |
| Final inspector | The finished version and the other verdicts | Approved |
| Rules reviewer | The owner's standing rules: tests are never weakened, no check is bypassed, claims are verified | Approved |

The first Arkansas version and its follow-ups had all of these roles except the state data checkers. The six other states and the page for all states had a smaller team: data scientist, QA, architect, security, DevSecOps and rules.

The reviewers rejected or held back early versions. The data scientist and the auditor each refused the first Arkansas files, and both approved only after a corrected file had been rebuilt.

## High wind or tornado: the review of December 25

**The question:** does the dashboard miss tornadoes that were filed as wind, or count wind damage as tornadoes?

**The rule today:** the NWS decides. A damage survey labelled "TSTM/Wind" (thunderstorm wind) is left out, and a record from NCEI counts only when its type is Tornado.

**The data scientist recommended** keeping the rule and changing no record. On December 25, 2026, the owner decided to leave the landspouts out and to add a note.

| Question | Finding | Does the build handle it? |
|---|---|---|
| 1. Does a wind survey hide a tornado? | No unlisted tornado was found. One survey is mislabelled, but its tornado is listed | Partly |
| 2. Do listed tornadoes turn out to be wind? | Five are described as gustnadoes, and one was probably a microburst | No |
| 3. Do NCEI's wind records describe tornadoes? | Yes. About 69 landspouts are not listed, 60 of them in Texas | No |
| 4. Are there other labels to worry about? | No | Yes |
| 5. Is the rule right? | Yes, with a note for readers | Yes. The note is in DATA.md |

### 1. Wind surveys

The toolkit download holds 172 different wind surveys, some of them stored more than once, and 89 touch the seven states. For 71 of the 89, no listed tornado is within 5 miles and 90 minutes, and none of their texts claims one. Another 17 have a listed tornado nearby that is separate from the wind damage or lies inside it.

One is mislabelled: survey 2416381 in Texas (June 5, 2025) has the time and end points of a listed tornado, SPC 2506051655-01. That tornado counts as it should, but it is drawn as a line between two points instead of the surveyed 15.

- **What the build does:** it leaves these surveys out and lists each in the build report. Tests cover this. It does not compare them with listed tornadoes.
- **Not fixed:** the one Texas line. Only the drawing is affected, and an exception for one record was not worth a new rule.
- **Limits:** 11 of the 89 surveys have no text to read, and the storm reports used for comparison cover only 2026.

### 2. Listed tornadoes that may have been wind

A gustnado is a small whirl along a storm's outflow. Under [NWS Instruction 10-1605](https://www.weather.gov/media/directives/010_pdfs/pd01016005curr.pdf) of July 26, 2021, section 46.2, it is not a tornado.

| Listed tornado | State | What the source says |
|---|---|---|
| 1999-12-03, SPC 686 | Arkansas | Gustnado |
| 2000-05-20, SPC 231 | Tennessee | Gustnado |
| 2005-08-13, SPC 356 | Missouri | Gustnado |
| 2006-03-09, SPC 60 | Missouri | Gustnado |
| 2016-05-19, SPC 1605192200-01 | Louisiana | Gustnado |
| 2009-02-11, SPC 0902111403-01 | Tennessee | More likely a microburst (survey 2275170) |

None of the six has deaths or injuries. For four more, all in Texas, the source says only "probably" or "possibly" a gustnado: 1997-05-08 (SPC 1029), 1998-04-26 (506, with 2 injuries), 2000-03-26 (650) and 2004-05-27 (1029). Two Tennessee tornadoes of May 18, 1995 (439 and 487) are not in doubt, but a later NWS review found that part of each track was wind.

- **What the build does:** nothing. It does not read these texts.
- **Not changed, on purpose:** SPC and NCEI still list all of them as tornadoes, and the dashboard follows them. Removing some would replace the official list with our own reading.

### 3. Tornadoes filed as wind

NCEI's files hold 152,704 wind records for the seven states, 106,235 of them with text. A word search marked 754 for reading.

**Landspouts are the real gap.** A landspout is a usually weak tornado that forms from the ground up. Section 47.4 of the same instruction says that it is to be filed as a tornado when reliable reports meet the criteria. Since June 2021, some offices have filed landspouts as wind: 74 records, almost all from Lubbock, Midland, Amarillo and Memphis. In the same period 42 records of landspouts were filed as tornadoes; five of them describe a landspout that was also filed as wind.

About 69 of the 74 are not on the dashboard: 60 in Texas, four in Arkansas, two each in Missouri and Oklahoma, and one in Tennessee. None has deaths or injuries. Three of the Texas ones, from May 2023, are in NCEI as tornadoes too, but SPC, the list of record through 2025, does not have them. The four in Arkansas:

| Date | Where | NCEI record |
|---|---|---|
| May 13, 2022 | Near Dell, Mississippi County | 1025072 |
| April 25, 2025 | Northeast of Blytheville, Mississippi County | 1266777 |
| May 19, 2026 | St. Francis County | 1345204 |
| July 4, 2026 | East of Paragould, Greene County | 1363225 |

**Other cases, also not listed:**

- Four single wind records describe a tornado or contradict a survey: Louisiana, June 21, 2021 (NCEI 968110, survey 1107485); Texas, October 18, 1993 (10355751) and July 2, 1995 (10353935); and Missouri, June 7, 1995 (10332390).
- In about 52 records the NWS itself says only that it may have been a tornado.
- Up to 116 damage surveys say tornado where the dashboard lists none nearby. Some are tests, or tornadoes listed at another time or place. 35 of them were filed as wind or say that they are not in the official records; 30 of those are in Tennessee, mostly from later reviews by the Nashville office.

What was decided:

- **What the build does:** nothing. It ignores wind records without a warning.
- **Left out, on purpose (owner):** adding the landspouts would mean reclassifying official records. It would also raise the 2026 count for Texas by about a third, because of how a few offices file and not because of the weather. A note in [DATA.md](DATA.md#limits) tells readers about the undercount.
- **The Tennessee surveys stay out too:** neither SPC nor NCEI has accepted them, so the data scientist advised against adding them. Where the official lists already cover the month, surveys are not added automatically, because the same source also holds test entries and tornadoes that NCEI lists under another time.
- **Limits:** about 35 regional summaries from 1993 to 1995 and most of the records close to a listed tornado were not read in full. Two Texas summaries of 2026 mention landspouts that were not traced, so 69 may be slightly low. Newer NWS guidance to these offices may exist.

### 4. Other labels

"N/A", "UNKNOWN" and "EFU" mean a tornado without a rating, and the page shows it as unrated. Two odd labels, "Tropical" and "EF3+", occur once each, far from the seven states. The build stops at an unknown label on a survey in or near one of the seven states, or on the state's own NCEI record of the current year, so a person has to look. Nothing needed to change.

### 5. Suggested, not done

The data scientist suggested two more lines in the build report: wind records of the current year that mention a landspout, and wind surveys that lie on a listed tornado. They would change no data. They have not been added, because the owner has not asked for them.

## Data: findings

### Fixed

| Finding | Found by | What was done |
|---|---|---|
| Straight lines gave tornadoes counties that they never hit | Data scientist | Official county codes decide. A surveyed line adds a county only under a stated rule, with a note |
| Four Arkansas paths of December 1982 were drawn in the wrong part of the state | Data auditor | Moved by the one whole-degree shift that fits the named counties, and marked as inferred |
| One Arkansas tornado was in the wrong county, one was two hours late, and one doubled back on itself | Data auditor, data scientist | Corrected, with the evidence in DATA.md |
| One Arkansas tornado of 2004 got a county and a note from another tornado's NCEI record | Town searcher | The two are no longer matched |
| Towns that written accounts name were missing, and some were listed that the tornado missed | Data scientist, data auditor, town searcher | Accounts were searched for every place name. 16 towns were added by account and three removed, each with a note |
| Mayflower was missing from the EF4 of April 27, 2014 | Data scientist, data auditor | The surveyed path, which reaches it, replaced the straight line |
| Warnings listed two counties that were never warned | Data auditor | The warning's own text decides |
| "Confirmed last night" could have counted storm reports without a survey | Data scientist | Only a survey or an NCEI record counts |
| Losing the whole survey source would have passed every check | Data scientist, architect | Each source and each year has its own loss limit |
| A path could lose its detail in a refresh without notice | Architect | Each path is compared with its earlier version |
| 2026 tornadoes were split at county lines, merged with a neighbor or filed twice, mostly in Mississippi and Louisiana | State data checkers, data scientist | Rows up to half a mile apart are joined, two tornadoes were kept apart, and three double filings count once |
| One tornado had different figures in the Arkansas and Tennessee files | Data scientist, architect | Both use the reviewed version, and a test compares all border tornadoes |
| 24 surveyed tornadoes of 2026 were missing, 21 of them in Missouri | State data checkers, data scientist | Added from a reviewed list (owner). Seven similar surveys were already listed tornadoes and stayed out |
| Listed tornadoes in the six other states lacked a county | State data checkers | Corrected where a survey line that fits, or NCEI, proves it. Of 25 cases rechecked for this record, 16 are fixed. The other nine are below |
| Nine tornadoes in Mississippi, Missouri, Tennessee and Texas had a wrong county, time, place or length | State data checkers, data scientist, architect, DevSecOps | Corrected (owner). See [the corrections](#the-corrections-of-december-25) |

### Not fixed, and why

| Finding | Found by | Reason |
|---|---|---|
| Two tornadoes may lack a county that NCEI's account names: Ray, Missouri (November 27, 2005, SPC 550) and Live Oak, Texas (July 20, 2005, SPC 1043) | State data checkers, data scientist | Only a straight line is drawn, which never adds a county. SPC lists the Ray and Live Oak parts as tornadoes of their own |
| Seven more of the 25 cases | State data checkers | They rest only on a straight line, or on a survey that does not fit the record |
| Through 2025, many unlisted surveys lie on a listed tornado but have another time, often by a whole number of hours | Search made for the first six corrections | Not read one by one. SPC's time is kept, and it is not known which clock is wrong |
| Up to 222 tornadoes through 2025 in the six other states are only in NCEI, and more are only in surveys | State data checkers | SPC is the list of record. Some are the same tornado under another date or place |
| Some tornadoes may be listed twice, and SPC may have merged a few, such as in Oklahoma in 1999 | State data checkers | The sources do not prove it. Look-alikes are kept and have a note |
| City hits in the six other states were not compared with written accounts | Known from the start | Only Arkansas got that review. The README and OTHER-STATES.md say so |
| SPC and NCEI disagree about some ratings, places and injuries, including a doubtful F3 in 1999 | Data auditor, data scientist | SPC's value is kept. The conflicts found in Arkansas are listed in DATA.md |
| Two Louisiana storm reports show the county as "LAC075" | DevSecOps | The source sends the code instead of the name |

## Code, security and publishing: findings

### Fixed

| Finding | Found by | What was done |
|---|---|---|
| Text from a source could forge lines in the build's output, and record ids were not checked | Security | Text is cleaned before it is printed, and ids must match a fixed pattern |
| The secret scan could be switched off by a file in a commit, and missed a secret added in a merge | DevSecOps | Such files are refused, and the whole history is scanned |
| The build could publish a file that the page refuses | Architect, security | The build runs the page's own check before it writes |
| One failing panel could leave the whole page empty | Architect | Each panel fails by itself |
| Two tornadoes with the same place and minute could both vanish | Software engineer | Both are kept, and a circle of rows stops the build |
| Documentation could trigger a deployment | DevSecOps | Only the files that make up the site do |
| CodeQL raised 97 alerts, 96 of them in the minified Leaflet file | CodeQL | The readable Leaflet file is used, and the other alert, in a test, was corrected |
| Six CodeQL alerts remained in Leaflet. None has a security severity | CodeQL | Closed one by one with a written reason (owner). Leaflet's file stays unchanged so that it can be compared with the original. Moving to Leaflet 2.0 after its release was suggested |
| The steps for accepting a lost record told people to raise a safety limit | Rules reviewer | They now say to stop and get the owner's approval first |
| Every negative number in a survey was read as zero, casualties included | Rules reviewer | -99, the source's mark for "not entered", still counts as zero. Any other negative casualty number or length stops the build. Any other negative width is read as not entered, and the report says so |
| The survey download had no page limit | Security | It stops at 100 pages |
| A share for the wrong state in a data file gave wrong totals on the page for all states | Security | The page refuses such a file |
| One test claimed more than it checked, and defects planted on purpose showed gaps in others | Rules reviewer, QA, software engineer, architect | The test was renamed. New tests cover missing border tornadoes, empty city lists, changed surveys and forgotten state settings |
| A test for very short tracks was removed together with the check that it covered | Architect, security | A new test covers short tracks under the current check |

Larger data files needed higher size limits: 4 MB for five states and 8 MB for Texas, by exact file name (owner).

## The page: findings

### Fixed

| Finding | Found by | What was done |
|---|---|---|
| The selected tornado's path could be hidden: by the phone layout, by place names or by a tooltip | Designer | All three were corrected |
| City names did not appear until the map was moved | Software engineer | They appear at once |
| The keyboard lost its place after closing or resetting something | Software engineer | It moves to a sensible place |
| The phone view hid one warning and one storm report | Designer | All are shown |
| Unreliable locations looked like any other | Architect | They have a warning and a hollow line, and get no cities |
| "ft smith" and "mt ida" found nothing | QA | Short and long forms of Fort, Mount and Saint are both found |
| At 320 pixels, the page for all states scrolled sideways | Check before publishing | Tab labels wrap |
| In light colors, the first dimmed land beside a state in focus made EF0 paths too faint (contrast 2.77, where 3 is the least) | Check before publishing | A lighter color, and a test of path contrast in dark and light |

## Not fixed

These are about the code and the page. They were judged optional: none of them shows a wrong figure today.

| Item | Found by | Why it can wait |
|---|---|---|
| Once an office has filed anything for a month, a new survey that NCEI lacks is left out. This is how the 24 above were missed | Architect | Adding it automatically could count a tornado twice. The build report lists each one, so it has to be read at every refresh |
| In the current year, a new tornado can hide one that disappeared, and lost points on a path may go unnoticed | Data scientist, data auditor | Ids can change in that year. DATA.md tells the owner to read the changes line by line |
| The total numbers of 2026 tornadoes from NCEI and from surveys are not fixed in a test | QA | They are meant to change with each refresh |
| A correction to an NCEI row that no longer matches anything is ignored without a message | Architect | A test of the published data would notice a wrong result |
| Two short rows of different counties in the same minute, within half a mile, stop a refresh | Architect | The build stops and publishes nothing wrong. No current record does this |
| The order of the lines on the map, and what happens after a second loading error, have no test | Architect | A mistake there would affect the look or the message, not the figures |
| When the data file of Arkansas never answers, no page starts, and nothing says why. For the other files the page has said so since [December 30](#slow-files-and-false-failures-the-review-of-december-30) | Security | `index.html` loads that file before the page's own code, so that code cannot speak. A cure means a script ahead of it, and a change to the tested loading order |
| On the page for all states, searching "st louis" also lists places in Louisiana, at the end | QA | The right places come first |
| The pages for Missouri and Texas mention whole-track casualties for a tornado that has none, and Oklahoma's count includes one | QA, architect | The sentence is true but not needed |
| The number of states is written as a word in a few places | Architect | It matters only if a state is added |
| Building the data has a 60-second limit in the tests, which a busy computer can pass | Data scientist | The test fails and nothing is published |

## Never tested

- A real phone. Phone sizes were tested in a desktop browser.
- Firefox and Safari. Only Chrome and Edge were used.
- A screen reader. Keyboard use and contrast were checked.
- A slow connection.
- Tornadoes that SPC, NCEI and the surveys all lack.
- Cities in Arkansas before 1993 against a written account, because NCEI has none for those years.

## The corrections of December 25

The owner approved these nine corrections on December 25, 2026: six first, then the last three in the table, which the review of the six had confirmed. They changed nine records and nothing else. No count of tornadoes, deaths or injuries changed.

### What was wrong, how it was found and how it was fixed

| Tornado | The issue | How it was found | How it was fixed |
|---|---|---|---|
| Mississippi, April 23, 2020, SPC 2004230204-01 (EF2) | It was listed in Pike County. This part of the track is in Amite County | A state data checker compared SPC's county with NCEI's. NCEI 887009 and survey 2391576 both name Amite | The county is now Amite. The rest of the track, SPC 2004230220-01, stays in Pike |
| Missouri, April 17, 2026, NCEI 1329359 (EF1) | It was an hour late: 19:46 | The data scientist compared it with survey 2638774 and the storm reports, which fit 18:46 | The time is now 18:46. The survey then matched, so its line replaced the straight one |
| Missouri, April 17, 2026, NCEI 1329360 (EF0) | It was an hour late: 19:59 | The same comparison, with survey 2633598 and a storm report | The time is now 18:59, with the survey's line |
| Texas, May 1, 2026, NCEI 1332219 (EF1) | It was drawn as one point, about a mile from the track | The data scientist compared it with survey 2667172, which has the same time, length and text | The survey's line is used |
| Tennessee, August 1, 2026, NCEI 1374933 (EF0) | The path ran back over its first quarter mile, and the length was 2.01 miles instead of 1.77 | The architect and DevSecOps saw the path turn back. NCEI's two county rows overlap, and so do the two surveys | Two surveys that start in the same place are no longer joined. The length is the survey's |
| Tennessee, April 10, 2009, SPC 0904100959-01 (EF1) | Houston County was missing | A state data checker found it in NCEI 164738, which says that the tornado lifted there | Houston was added to Humphreys |
| Tennessee, October 9, 2009, SPC 0910091312-01 (EF1) | Davidson County was missing | A state data checker had listed it. A search for more errors like the first six found it again: NCEI 192715 says that the tornado continued into Davidson County | Davidson was added to Robertson. Nashville was added with it, because its limits cover most of Davidson County. The note says so |
| Texas, May 14, 2010, SPC 1005141156-01 (EF0) | Ector County was missing | The search had skipped it, because another tornado of that day in Ector is close by. The data scientist found it in NCEI 235469 | Ector was added to Winkler |
| Texas, May 26, 2026, NCEI 1340662 (EF1) | It was 12 hours early: 09:20 | A state data checker had seen that the survey says 21:20. NCEI's own text says late night, and its wind record 1340774 has the storm there at 21:25 | The time is now 21:20 |

### How each correction was checked

1. The evidence was read in the original files of NCEI, the surveys and the storm reports.
2. The build was run before the change, to show that it reproduces the published files.
3. The build was run after each change, and every record of all seven files was compared. The files for Arkansas, Louisiana and Oklahoma are the same to the byte.
4. The new test for the Tennessee path failed before the fix and passes with it.

One existing test counts the counties and cities listed in each state. Three of its numbers changed (owner): counties in Tennessee from 1,385 to 1,387, because of Houston and Davidson; cities in Tennessee from 605 to 606, because of Nashville; and counties in Texas from 7,181 to 7,182, because of Ector.

### Were there more?

After the first six, all seven files were searched for the same kinds of error:

- **Paths that run back:** no other track is counted twice. Sixteen more touch an earlier point or turn back by more than about 155 degrees, with more than 0.1 mile on both sides. Twelve are single surveys drawn that way, three have a step of up to 0.2 mile where two surveys meet, and one, from 1986, follows the positions in SPC's county rows.
- **Points with a length of a mile or more in 2026:** no others.
- **A survey in 2026 with another time than its listed tornado:** five tornadoes use the line of such a survey. NCEI's time and date are right for four of them, according to its own text (two) or storm reports (two). The fifth, in Texas on May 26, was 12 hours early and is now corrected.
- **Missing counties that NCEI's account names:** two whose missing part has no record of its own: the Tennessee tornado of October 9, 2009, which a state data checker had listed before, and the Texas tornado of May 14, 2010. Both are now corrected. For the others, such as several in Arkansas on November 27, 2005, SPC lists the other part as a tornado of its own. This search covered straight lines since 1993 whose end or start is in an unlisted county, and only accounts that write the county's name.

### How to prevent it

**What now happens by itself:**

- The build stops when a source changes a value that was corrected, so that a person looks at it again.
- Tests check that each correction is in the published file, with its note.
- Two surveys that start within 0.01 mile of each other are never joined. Tests cover this, and that a real continuation is still joined.

**What still needs a person:** a wrong hour, a misplaced point, a missing county or overlapping rows in new data do not stop the build, because they look like valid records. The build report flags some of them. The steps to look for them before publishing are in [OTHER-STATES.md](OTHER-STATES.md#refresh).

**Before any correction:**

1. Have two sources that agree against the listed value, or NCEI's own account and the recorded position.
2. Add a row with the original value, the evidence and a note for readers. Never edit a data file by hand.
3. Get the owner's approval for that record.
4. Rebuild all seven files and compare every record. Only the approved ones may change.

## Roads on the map: the review of December 28

The roads were built by two agents at the same time, one for the data files and one for the map, against a file format that was written and tested first. One finished version then went to five reviewers at once. Their findings were fixed together, and each reviewer with findings checked the fixes.

### Who reviewed, and the result

| Role | What it did | Result |
|---|---|---|
| Security and DevSecOps (one reviewer, both roles) | Gave the build 750,000 damaged archives and a 400 MB zip bomb, gave the page 16 hostile roads files, and searched every added line for private text | Three low findings, all in the build, none in the page. Approved the fixes and the finished version, in both roles |
| Quality assurance (QA) | Planted 84 mistakes one at a time, used the page in a browser at five widths, and checked the seven roads files | The tests caught 79 of 84. Two low defects and one test that hung. After the fixes: all three closed, and 35 of 36 new planted mistakes noticed |
| Software architect | Structure, dependencies, figures written twice, what happens to roads when the state changes | Approved, with one moderate and six low notes |
| Designer | Looked at the real page in both color themes and measured how strong the drawn roads were | Approved on three conditions. Approved after the fixes |
| Rules reviewer | The owner's standing rules: tests are never weakened, claims are verified, nothing private is published | Three points: one test change that needed the owner's answer, and two figures |

### Fixed

| Finding | Found by | What was done |
|---|---|---|
| Roads could not be seen at the zoom where Arkansas and Oklahoma open. The color passed its contrast test at 2.2, but a drawn line one pixel wide reached about 1.4 | Designer | A stronger gray and wider lines (owner). Roads still have no color, are thinner than the thinnest tornado path at every zoom, and are weaker than a path of any rating |
| Roads disappeared closer than zoom 11, which is where a search for a town ends | Designer | Roads show up to zoom 13, and from zoom 11 a note says that paths are approximate (owner). This changed the first plan |
| The legend listed kinds of road that were not drawn, and its samples were too thin to see | Designer | The key sits beside the Roads box, lists a kind only while the map draws it, and its samples are at least one pixel high |
| The Roads box moved when it was ticked, so a second click on the same spot missed it | QA | The bar keeps its height on wide screens, and the key no longer changes the legend above it |
| On a change of state, the roads' message for screen readers was replaced at once by the page's | QA, architect | The page has one function for its messages, and the roads have a message area of their own |
| Five of 84 planted mistakes were not noticed by any test | QA | A test for each. After the fixes QA planted 36 more, and 35 were noticed |
| One test hung instead of failing, because a failed comparison printed a whole roads file | QA | It compares the parts that matter and fails in under a second |
| An archive inside every size limit could keep the build running for hours | Security | The build counts its steps and stops at 60 million, about nine times what the 2025 files need. A third slow loop was found while fixing the two that were reported |
| The build looked at a file and then opened it, which a code scanner reports as a race | Security | The file is opened once |
| A failed build printed its error without the cause, such as "HTTP 404" | Security | The causes are printed too |
| The code that switches the state reached two parts of the page by name | Architect | They are passed to it |
| With a failed map the Roads box did nothing and said nothing, and an error in the roads would have replaced the working map | Architect | The Roads bar is hidden when there is no map, and the roads fail by themselves |
| Figures were written in more than one place: the precision, the kinds of road, the reader of a data file, and the Census year and zoom levels in the documents | Architect, rules reviewer | One copy each, or a test that fails when the copies differ |
| A comment gave the largest archive as 26 MB. Measured, it is 24.1 | Rules reviewer | Corrected |
| The README said that small local roads take "about 765 MB", which nothing in the repository shows | Rules reviewer | It now says the figure was measured once, on December 25, 2026 |
| The message for roads that could not be loaded looked like a caption | Designer | Normal text color, and it says how to try again |

Two existing tests said that the data folder holds only the six tornado files. With the owner's approval, asked for each test, they now require exactly those six and the seven roads files, and nothing else. No other existing test was changed except by adding to it.

### Not fixed, and why

| Item | Found by | Why it can wait |
|---|---|---|
| Roads have no names or numbers, such as I-40 | Designer | Not needed to publish. It needs new data and a review of its own, and is the suggested next step |
| Small local roads are not included | Known from the start | Too large for a web page. See [DATA.md](DATA.md#roads) |
| A road can lie up to 22 metres from where the Census has it, about one and a half pixels at the closest zoom | Data builder | Roads are background. Half that error would make the files 27 to 40 percent larger |
| The line that notices a file changing while it is read has no test. It is the one planted mistake that went unnoticed after the fixes | Security, QA | It would need two programs racing each other |
| The tornado build also prints an error without its cause | Security | Outside this change. Nothing wrong is published |
| The tests have two stand-ins for the map library | Architect | The second models the order of drawing, script loading and map events, which the first does not |
| A roads note that comes back with the same words is not read out again | Map builder | The note stays visible beside the box |
| The count of 171 short roads left out is not fixed in a test | Rules reviewer | Every build prints it |
| When a state's roads could not be loaded, the note still says to zoom in for more roads, beside the failure message | Designer, QA | Found in the last check. The failure message is shown and says how to try again |
| At the zoom where Arkansas opens, interstates are faint under 1,694 paths | Map builder, designer | The key and the note show that the box did something and say to zoom in. From zoom 8.5 the roads are clear |

### Never tested

- CodeQL had not run on this change when it was reviewed. It runs only on GitHub, after publishing.
- A real download of the Census archives by the build. The files were built from copies downloaded on December 25, 2026.
- A real phone or touch screen, Firefox and Safari, and a screen reader.
- The designer did not look at the pages for Tennessee, Missouri and Mississippi.

### What kept the gaps small

1. **The format first.** Both builders worked against one tested file format, so the two halves fitted the first time they were joined.
2. **One finished version, one review.** Five reviewers saw the same version at the same time. Nothing changed under them while they worked.
3. **Every new test was proved.** The builders broke the code on purpose about 200 times, and QA 120 times, to see each test fail.
4. **Look at the page, not only at the number.** The road color met its contrast figure while the drawn roads could not be seen. A thin line has to be measured as it is drawn.
5. **Ask before changing a test, once for each test.** Two tests held the same rule, and the owner was asked about both.

## Route numbers and the street map: the second review of December 28

Two things were added the same day: route numbers on signs along the roads, and a Street map box that shows a street map from OpenStreetMap under the paths. The file format for the numbers was written and tested first. Four senior reviewers were asked about the plan before the building, three builders then worked at the same time, and the finished version went to five reviewers at once.

### What the reviewers changed before anything was built

| Finding | Found by | What was done |
|---|---|---|
| The rule for reading a number from a Census name accepts routes that no longer exist, such as US 66 | QA | Lists of each state's current Interstate and U.S. highways. The lists were compared once with Wikipedia's lists, and 18 numbers were left off |
| The page sends no word of where it is, and OpenStreetMap answers such a request with a picture that says "Access blocked" | Designer | Each picture is asked for with the site's address and nothing more. The page itself still sends none |
| The street map must not be on before the reader chooses it, and its address must not come from anywhere a visitor or a file can write | Security | Off on every visit, never remembered. The address is fixed in one file and cannot be replaced. Tests send hostile addresses, storage and data |
| A list of numbers that something had put on every object would have been read as the file's | Security | Only the file's own list is read |
| The order of the signs was decided twice, in the build and on the page | Architect | Once, in the build |

### Who reviewed the finished version, and the result

| Role | What it did | Result |
|---|---|---|
| Security and DevSecOps (one reviewer, both roles) | Opened the page in a browser with hostile addresses and storage, tried to replace the fixed address, sent 10,000 signs and signs with markup, gave the build hostile archives and names, and searched every added line for private text | Changes required: the first finding below. Nothing hostile got through. After the fixes the final version went back to this reviewer, whose approval was needed to publish |
| Quality assurance (QA) | Used the page in a browser at two widths in both themes, with the keyboard, and with pictures made to fail | One moderate and three low defects |
| Software architect | Structure, who holds what, duplication, and the six points of its first review | One finding to fix, the same as security's. The six points were done |
| Designer | Looked at the real page in both themes at two widths | Approved on two conditions, both met |
| Rules reviewer | The owner's standing rules | Two points: one test change that needed the owner's answer in plain words, and two lint exceptions |

### Fixed

| Finding | Found by | What was done |
|---|---|---|
| When the bar with the two boxes failed while the street map was on, the street map stayed on with no box left to switch it off, and OpenStreetMap went on being asked for pictures | Architect, security | A failure of the bar now switches the street map off and puts the map back as it was. Three tests fail without it |
| While the street map was on, the browser's console filled with errors: the map library lets go of a picture by giving it an empty picture written as a `data:` address, which the page's policy refuses | QA, security | A picture that is let go has its address taken away instead. The policy was not widened. Seen in a browser: no such error while zooming, moving and unticking |
| A hairline showed between the pictures of the street map, in both themes | Designer, QA | The pictures are painted without the library's blending |
| On the dark map white signs were the brightest marks, brighter than the paths | Designer | Signs are dimmed on the dark map and not on the light one |
| On the dark map the street map came light, and the strongest tornadoes, which are drawn palest there, were the hardest to see | Map builder | The dark theme turns the street map dark |
| A sign "I-35" stood on I-35E in Dallas, from a Census record 0.9 km long | Data builder | A piece of a route shorter than 1 km gets no sign. Six more such pieces of interstates went with it |
| Two lint exceptions in new tests | Rules reviewer | The tests were rewritten to need none |
| The page and the README said different things about what OpenStreetMap receives, and gave two sizes for the largest file | Security | The same words and the same figure in both |

One existing test was changed, with the owner's approval in plain words. It said that the page's policy names no outside address. It now requires the whole policy to be exactly as written, with one outside address, for pictures from OpenStreetMap, and fails if a second is added. No other existing test was changed except by adding to it.

### Not fixed, and why

| Item | Found by | Why it can wait |
|---|---|---|
| Business, bypass and lettered routes such as US 71B have no sign, nor do state routes that the Census files under a name only | QA | Their names in the Census files do not give a plain number. See [DATA.md](DATA.md#roads) |
| The lists of current routes were compared with one source, on one day. State highway numbers were compared with none | Route checker | A second source would take as long again. The build prints every name that gave no number |
| A sign follows the Census name of a road, which can be an older line of the route: a "67" stands on Broadway Street in Little Rock | QA | The Census file does name that street "US Hwy 67" |
| At zoom 8 to 11 a small move of the map can make a sign move or disappear | QA | Signs give way to place names, which change with the view. It does not happen from zoom 12 |
| At zoom 9 over Rogers and Springdale, I-49 has no shield: place names take the room | Designer | It has two from zoom 11 |
| On a phone the bar under the map is taller with both boxes ticked and the notes shown | Designer, QA | Nothing is cut off |
| With the street map on, the notes are one paragraph, with the caution last | Designer | All of it is shown and read out |
| The map module grew from 159 to about 220 lines and now also holds the street map's effects | Architect | Coordination only. A split is named for the next change that grows it |
| The kinds of road are keyed in four places on the page | Architect | Tests hold them together |
| OpenStreetMap promises no service and may block a site without notice | Known from its policy | The street map is an extra. When its pictures do not come, the box unticks itself and says so |

### Never tested

- CodeQL had not run on this change when it was reviewed. It runs only on GitHub, after publishing.
- What OpenStreetMap receives was read from the code and from the pictures' addresses in a browser, not from the network itself.
- Whether OpenStreetMap serves pictures to the published site. It did to a copy served from this computer.
- A real phone or touch screen, Firefox and Safari, and a screen reader.
- The last fix to the zoom limit when the street map goes off was not proved by breaking it on purpose. Its test passes.

### What kept the gaps small, and what did not

1. **Ask the reviewers before building.** Two of the five findings above would have been built wrong: signs for routes that no longer exist, and a street map of "Access blocked" pictures.
2. **Check the builders' claims.** The lead compared all seven files with the published ones and ran every test again, and did not pass a builder's figures on unread.
3. **A fix made during a review is not reviewed.** Fixes were made while reviewers were still reading. Security said so, and the final version went back to it.
4. **A stand-in cannot show what the real thing does.** The console errors and the hairlines appear only with the real map library in a real browser. Both were found by looking.

## The atlas look: the review of December 29

The page got a light theme that looks like a printed atlas and a Colors menu. Both themes got dots for cities, stars for capitals, the names of the surrounding states and a border around each state. The page now opens on the last three years, with roads on. The owner saw pictures of both themes before the review.

### Who reviewed it, and the result

| Role | What it checked | Verdict |
|---|---|---|
| Designer | 18 pictures: nine views in both themes, with measured contrast and brightness | Approved, three small points |
| Security engineer | Stored choices, addresses, the content rules of the page, outside requests, the new picture | Approved, one outdated comment |
| DevSecOps engineer | Line endings, secrets, the published files, page weight | Approved, two outdated comments |
| QA and architect | All tests, the changed tests one by one, 21 breaks planted on purpose, the page in a browser | Approved, five small points |

### Fixed

| Finding | Found by | What was done |
|---|---|---|
| Five of the 21 planted breaks were not noticed by any test: the map not painted again after a choice of colors, roads asked for before the state in focus is shown, two in the placing of city names and one in that of state names | QA | A test for each |
| The words about roads promised U.S. highways in every first view. Texas and all states open with interstates only | Designer | Reworded |
| Two comments said that roads wait for the reader to switch them on | Security, DevSecOps, QA | Reworded |

### Tests that changed with the page

Tests that held the old behavior were changed because the owner asked for the new one: one dark look, gray interstates everywhere, roads off and all years shown at first, the old zoom levels. Two more were changed with the owner's separate approval, which the rules reviewer asked for: the border of a single state is drawn over the paths, as on the page for all states, and an interstate is 0.7 pixels wide in the farthest views, where it had to be a whole pixel. QA compared them one by one and found no loosening beyond that, except one missing case, which is tested again.

### Not fixed

- The thick line around a state picked on the page for all states fills small bays on the Texas coast. It was so before this change, and the designer said it can wait.
- The page for all states loads all seven roads files when it opens. Compressed on the reviewer's computer they are about 1.1 MB of 4.8 MB.
- A few paths cross the names of Mississippi and Alabama below Tennessee. Both can be read.

### Not checked

A real phone, Firefox and Safari, and a screen reader. CodeQL runs only on GitHub, after publishing.

## Local roads of Arkansas: the review of December 29

Zoomed in, the map of Arkansas now shows county roads, streets and street names. The owner saw the size of the files and pictures of both themes, and approved the look, before the review.

### Who reviewed it, and the result

| Role | What it checked | Verdict |
|---|---|---|
| Designer | The page in both themes on a wide and a narrow screen, with a missing file, a slow one and the state border | Changes needed: three. |
| Security engineer | Hostile files, archives and addresses, and all 75 published files | Approved, three small points. |
| DevSecOps engineer | Workflows, line endings, secrets, a rebuild that gave the same bytes | Approved |
| QA and architect | All tests, 34 mistakes planted on purpose, all 75 files against the source archives | Changes needed: one defect and one wrong figure. |

### Fixed

| Finding | Found by | What was done |
|---|---|---|
| Street names were written over tornado paths that were not selected | Designer | No street name comes near a path on the map, also after the filters change |
| When the file of a county could not be loaded, all roads there vanished closer than zoom 13 | Designer | The main roads of the state stay until every county in view has loaded |
| Beside the border, the other state was empty without a word | Designer | A note says that only Arkansas has roads this close |
| Route signs stayed after the Roads box was unticked closer than zoom 13 | QA | They go with the roads |
| The data notes gave 4,995 main roads. There are 5,995 | QA | Corrected, and a test compares the figures in the documents with the files |
| Fourteen planted mistakes were not noticed by any test | QA | A test for each |
| One road could have any number of points, which would have made placing its name slow | Security | At most 5,000. The longest real road has 578 |
| The same small function stood in three files | Architect | One copy |

### Tests that changed with the page

Seven existing tests held the old rule for Arkansas: roads and signs hidden closer than zoom 13, and the map no closer than zoom 14. The owner approved their change to the new rule. The old rule is still tested on another state.

### Not fixed

- Paths of unknown rating are gray, as roads are. They are thicker and of another gray.
- Between zoom 11.5 and 13 nothing says that local roads are still loading. The main roads are there.

### Not checked

A real phone, Firefox and Safari, and a screen reader. CodeQL runs only on GitHub, after publishing.

## Slow files and false failures: the review of December 30

Three small changes from the list of what was left. Five reviewers voted on that list, first separately and then after reading each other's reasons, and all five ended in favor of these three. The owner then chose them.

- **No failure in the page's own words.** `index.html` held the text of the error screen at all times, hidden. A tool that reads the page without running its scripts could take it for a real failure. `loading-messages.js` now writes it when something fails, and without JavaScript the page says what it is.
- **A slow file is said to be slow.** After 10 seconds the loading message adds that it takes longer than usual. It never calls a slow file damaged, and a late file still opens the page.
- **"mt home" finds Mountain Home.** "Mt" now matches Mountain as a word of its own, so not Mountainburg. The list still shows at most ten places.

### Who reviewed it, and the result

| Role | What it checked | Verdict |
|---|---|---|
| QA | A test plan before the building, then 44 mistakes planted on purpose | Changes needed: one false sentence in this record, and nine mistakes that no test noticed. After the fixes: approved |
| Software architect | What each file is responsible for, and what each design principle gains here | Approved, three small points |
| Security engineer | Hostile data and addresses, the content policy, the speed of the search | Approved |
| DevSecOps engineer | Publishing, line endings, private text, undoing the change | Approved |
| Rules reviewer | The owner's standing rules, the tests above all | Approved, two notes on this record |

Eight of the nine mistakes now fail a test. The ninth changes a text that the page for all states replaces at once.

### Tests that changed with the page

Six existing test files load the new script as well. No check in them changed.

### Not fixed

- The data file of Arkansas can still stall without a word. See [Not fixed](#not-fixed).
- `app.js` still does too much: besides connecting the parts, it holds what the reader can do, the keyboard focus and the rules for the roads and the street map. The architect suggests moving the roads and the street map out first, as a change of its own.
- The first loading text stands in `index.html` and in `loading-messages.js`, which always writes its own. Emptying the first makes an existing test fail that checks its words, so that needs the owner's decision.
- The error screen does not say that a reload may help.
- On the page for all states, a screen reader may repeat the note on a slow file each time another file arrives.
- For up to ten minutes after publishing, a browser can hold old and new files together, and the page may not start. A reload should help.
- `npm audit` gives one warning of moderate severity, for `minimatch` 11.0.22 ([GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr)): a pattern made for the purpose can make it slow. Only ESLint uses it here, with the project's own patterns, and it is not part of the site. GitHub listed no alert for it on December 30. The owner chose to record it and not to update it now. Versions after 11.0.24 are not affected. **Fixed on December 31:** see [The minimatch warning](#the-minimatch-warning-the-review-of-december-31).

No open item is known to be critical or of high severity.

### After publishing

CodeQL reported one alert, in a new test that removed tags from a text with a pattern. The test now compares the exact text, and the alert is closed. The pages for Arkansas, Texas and all states were opened on the published site and worked.

### Not checked

A real phone, Firefox and Safari, and a screen reader.

## The minimatch warning: the review of December 31

**Who checked:** a DevSecOps engineer, an AI agent like the others, read the hosting, the workflows and GitHub's open alerts. The lead reviewer made the update and ran the checks.

**How it was attacked:** it was not. The site is static files on GitHub Pages, with no server code to overload, and the package is not part of the site.

**What was found:** one open alert of moderate severity, for `minimatch` 11.0.22 ([GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr)). It is the warning recorded on December 30, for which GitHub listed no alert then.

**The bug:** a pattern made for the purpose can make `minimatch` slow. Only ESLint uses it here, with the project's own patterns.

**How it was fixed:** the owner decided on December 31 to update every package with a known vulnerability. `package-lock.json` now has `minimatch` 11.0.33 and the version of `@isaacs/nonrecursive-glob-match` it needs, 1.1.15. Nothing else changed.

**How it was checked:** `npm audit` reports no vulnerabilities. All 1,375 tests, the linter and the hygiene check pass.

**How to prevent it:** run `npm audit` as well as reading GitHub's alerts, because the alert came after the `npm audit` warning.
