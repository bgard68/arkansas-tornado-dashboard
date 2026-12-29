// The README, the data notes and the page repeat figures that the code decides: the Census
// year, the zoom levels and the limits of the build. A changed figure must change them too.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import "../../assets/js/roads.js";
import { ROADS } from "../../scripts/lib/config.mjs";
import { REPO_ROOT } from "./helpers/git-sandbox.mjs";

const { ROAD_CLASSES, ROADS_CAUTION_ZOOM, ROADS_MAX_ZOOM } = globalThis.TornadoCore;
const read = (...parts) => readFileSync(join(REPO_ROOT, ...parts), "utf8");
const readme = read("README.md");
const notes = read("docs", "DATA.md");
const page = read("index.html");

const year = /^TIGER\/Line (\d{4})$/.exec(ROADS.vintage)?.[1];

test("the Census year of the roads is the same wherever it is written", () => {
  assert.ok(year, "the vintage names a year");
  for (const [name, text] of [["README.md", readme], ["docs/DATA.md", notes]]) {
    assert.ok(text.includes(`TIGER/Line Shapefiles ${year}`), `${name} names the files of ${year}`);
    assert.ok(text.includes(`/TIGER${year}/PRISECROADS/`), `${name} links the folder of ${year}`);
  }
  assert.ok(page.includes(`TIGER/Line Shapefiles, ${year}.`), `index.html credits the files of ${year}`);
});

test("the zoom levels in the README and the data notes are the ones the page uses", () => {
  const [interstate, highway, ...rest] = ROAD_CLASSES.map(({ fromZoom }) => fromZoom);
  assert.deepEqual([...new Set(rest)].length, 1, "every other kind starts at one zoom level, as the README says");
  assert.ok(readme.includes(`Interstates show from zoom ${interstate}, U.S. highways from zoom ${highway} and the other roads from zoom ${rest[0]}.`));
  for (const [name, text] of [["README.md", readme], ["docs/DATA.md", notes]]) {
    assert.ok(text.includes(`From zoom ${ROADS_CAUTION_ZOOM} a note`), `${name} names the zoom of the caution`);
    assert.match(text, new RegExp(`[Cc]loser than zoom ${ROADS_MAX_ZOOM} (all )?roads are hidden`), `${name} names the closest zoom`);
  }
  assert.ok(notes.includes(`at zoom ${ROADS_MAX_ZOOM}, the closest zoom that shows roads`));
});

test("the limits of the build in the data notes are the ones the build uses", () => {
  assert.ok(notes.includes(`no point that was left out is more than ${ROADS.toleranceMetres} metres from its line`));
  assert.ok(notes.includes(`more than ${ROADS.maxWorkSteps / 1e6} million steps`));
});
