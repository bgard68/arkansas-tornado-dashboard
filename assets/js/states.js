// The states the dashboard covers, and which one this page shows. Pure code, no DOM.
// Choosing another state loads the page again, so one page shows one state for its whole
// life. That is why the state is set once here and not handed through every function.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  const COUNTY = { one: 'county', many: 'counties', One: 'County', Many: 'Counties' };
  const PARISH = { one: 'parish', many: 'parishes', One: 'Parish', Many: 'Parishes' };

  /** `area` is what the state calls its counties; `example` is one of them, for the search box. */
  const STATES = [
    { code: 'AR', name: 'Arkansas', fips: '05', area: COUNTY, example: 'Clark County' },
    { code: 'LA', name: 'Louisiana', fips: '22', area: PARISH, example: 'Caddo Parish' },
    { code: 'MS', name: 'Mississippi', fips: '28', area: COUNTY, example: 'Hinds County' },
    { code: 'MO', name: 'Missouri', fips: '29', area: COUNTY, example: 'Greene County' },
    { code: 'OK', name: 'Oklahoma', fips: '40', area: COUNTY, example: 'Tulsa County' },
    { code: 'TN', name: 'Tennessee', fips: '47', area: COUNTY, example: 'Davidson County' },
    { code: 'TX', name: 'Texas', fips: '48', area: COUNTY, example: 'Dallas County' },
  ];
  /** Shown when no other state is asked for. Its data file is part of index.html. */
  const [HOME_STATE] = STATES;

  const findState = (code) => STATES.find((state) => state.code === code) ?? null;

  let shown = HOME_STATE;

  /** Sets the state that every text and total on this page is about. Call it once, at the start. */
  function showState(code) {
    const state = findState(code);
    if (state === null) throw new RangeError('Unknown state');
    shown = state;
  }

  const shownState = () => shown;

  /** The code asked for by an address ending such as "?state=TX". Anything not on the list means Arkansas. */
  function stateFromQuery(search) {
    const address = new URL('https://localhost/');
    address.search = search;
    const asked = address.searchParams.get('state') ?? '';
    return (findState(asked.toUpperCase()) ?? HOME_STATE).code;
  }

  /** The address ending that shows a state; Arkansas needs none. */
  const queryForState = (code) => (code === HOME_STATE.code ? '' : `?state=${code}`);

  const stateDataPath = (code) => (code === HOME_STATE.code
    ? 'data/tornado-data.js' : `assets/data/tornado-data-${code.toLowerCase()}.js`);

  /** The state a data file is about, or null when it names an unknown one. Arkansas's file names none. */
  const stateOfData = ({ state = HOME_STATE.code }) => findState(state);

  /** The field that holds a state's own part of a tornado that crossed its border: `ar`, `tx`. */
  const shareKey = ({ code }) => code.toLowerCase();

  Object.assign(Core, {
    STATES, HOME_STATE, showState, shownState, stateFromQuery, queryForState, stateDataPath, stateOfData, shareKey,
  });
})();
