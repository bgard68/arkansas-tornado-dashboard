// Combines the sources into the published dataset. Pure: inputs in, dataset and counts out.
import { SPC_LAST_YEAR, URLS } from './config.mjs';
import { auditArkansas, auditNeighbours } from './border-audit.mjs';
import { createStateLookup, linkCounties, normaliseCounties, normalisePlaces, normaliseStates } from './boundaries.mjs';
import { describeCoverage } from './coverage.mjs';
import { dropDuplicates, reportTouching } from './duplicates.mjs';
import { readReports, readTornadoWarnings } from './iem.mjs';
import { readPastRows, readRoster } from './ncei.mjs';
import { applyOverrides } from './overrides.mjs';
import { assignPlaces } from './places-hit.mjs';
import { readSpc } from './spc.mjs';
import { reportsWithoutTrack, summariseNight, tracksWithoutReport } from './storm-reports.mjs';
import { addStruckTowns, removeTownsOutside } from './struck-towns.mjs';
import { readSurveys } from './surveys.mjs';
import { epochToCst } from './time.mjs';
import { drawTracks } from './tracks.mjs';

function describeSources(inputs, window, coverage) {
  const { startYear, endYear } = window.data;
  const entries = [
    ['spc', 'NOAA/NWS Storm Prediction Center tornado database', URLS.spcTornadoes, inputs.spcTornadoes,
      `Tornadoes ${startYear}-${SPC_LAST_YEAR}`],
    ['spc-segments', 'NOAA/NWS Storm Prediction Center state segments', URLS.spcSegments, inputs.spcSegments,
      `Arkansas part of multi-state tornadoes ${startYear}-${SPC_LAST_YEAR}`],
    ['ncei', 'NOAA NCEI Storm Events Database', URLS.nceiIndex + inputs.stormEvents.name, inputs.stormEvents,
      `${coverage} (preliminary). Also county rows for ${startYear}-${SPC_LAST_YEAR}`],
    ['dat', 'NWS Damage Assessment Toolkit', URLS.datLines, inputs.surveys,
      `Surveyed lines, mostly from 2016 on; the only tornado source in ${endYear} where NCEI has nothing yet (preliminary)`],
    ['iem', 'Iowa Environmental Mesonet archive of NWS warnings and storm reports', `${URLS.iem}/`, inputs.warnings,
      'Last-night warnings and storm reports; cross-check for the current year'],
    ['census-boundaries', 'U.S. Census Bureau TIGERweb, 2024 generalized boundaries', URLS.counties, inputs.counties,
      'Counties and incorporated places as of January 1, 2024'],
    ['census-population', 'U.S. Census Bureau population estimates', URLS.population, inputs.population,
      'City and town population, July 1, 2024'],
  ];
  return entries.map(([id, name, url, input, covers]) => (
    { id, name, url, retrieved: epochToCst(Date.parse(input.retrieved)).date, coverage: covers }));
}

/** Time of the newest download, and of the oldest one that describes last night. */
function retrievalTimes(inputs) {
  const every = [...Object.values(inputs), ...inputs.pastStormEvents].map((input) => input.retrieved).filter(Boolean);
  const live = [inputs.surveys, inputs.yearReports, inputs.warnings].map((input) => input.retrieved);
  return { generatedAt: every.sort().at(-1), checkedAt: live.sort()[0] };
}

export function buildDataset(inputs, window, report) {
  const counties = normaliseCounties(inputs.counties.value);
  const places = linkCounties(normalisePlaces(inputs.places.value, inputs.population.value, report), counties);
  const stateLookup = createStateLookup(counties, normaliseStates(inputs.states.value));

  const spc = readSpc({
    tornadoesCsv: inputs.spcTornadoes.value, segmentsCsv: inputs.spcSegments.value,
    startYear: window.data.startYear, report,
  });
  auditNeighbours(spc.elsewhere, counties, stateLookup, report);
  const roster = readRoster(inputs.stormEvents.value, report);

  const tracks = drawTracks({
    listed: applyOverrides([...spc.tornadoes, ...roster.tornadoes], report),
    surveys: readSurveys(inputs.surveys.value, report),
    countyRows: inputs.pastStormEvents.flatMap((file) => readPastRows(file.readText(), report)),
    filed: roster.filed,
    until: window.night.end,
  }, { counties, stateLookup }, report);
  auditArkansas(tracks, stateLookup, report);
  const placed = dropDuplicates(tracks, report).map((tornado) => assignPlaces(tornado, { counties, places }, report));
  const tornadoes = removeTownsOutside(addStruckTowns(placed, places, report), places, report)
    .sort((a, b) => a.epoch - b.epoch || a.id.localeCompare(b.id));
  reportTouching(tornadoes, report);

  const stormReports = readReports(inputs.yearReports.value);
  const thisYear = tornadoes.filter((tornado) => tornado.prelim);
  reportsWithoutTrack(stormReports, thisYear, report);
  tracksWithoutReport(stormReports, thisYear, report);

  const { generatedAt, checkedAt } = retrievalTimes(inputs);
  return {
    dataset: {
      generatedAt, window: window.data,
      sources: describeSources(inputs, window, describeCoverage(roster.filed, window.data.endYear)),
      tornadoes, counties, places,
      lastNight: summariseNight({
        night: window.night, checkedAt, tornadoes, reports: stormReports,
        warnings: readTornadoWarnings(inputs.warnings.value, inputs.warningTexts),
      }),
    },
    sourceRows: {
      spc: spc.totalRows, ncei: roster.totalRows,
      surveys: inputs.surveys.value.length, stormReports: inputs.yearReports.value.length,
    },
  };
}
