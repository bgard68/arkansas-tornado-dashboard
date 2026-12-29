// The page's kinds of road, by the numbers that assets/js/roads.js gives them. The build
// names them here and nowhere else; tests/data/roads.test.mjs holds the two lists together.

export const INTERSTATE = 1;
export const US_HIGHWAY = 2;
export const STATE_HIGHWAY = 3;
export const OTHER_MAIN_ROAD = 4;

/** Most important first: where two kinds share a stretch of road, the earlier one keeps it. */
export const ROAD_CLASS_IDS = [INTERSTATE, US_HIGHWAY, STATE_HIGHWAY, OTHER_MAIN_ROAD];
