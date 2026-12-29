// The states the dashboard covers, and which one this page shows. Pure code, no DOM.
// Texts and totals ask here what they are about, so it is not handed through every function.
// It is set once, when the page starts. Only the page with all states changes it later, to put one
// state in focus and to go back, and only through state-scope.js.
(() => {
  'use strict';
  const Core = (globalThis.TornadoCore ??= {});

  // The last three forms stand in a list: "County, parish or city", "Counties, parishes and cities".
  const COUNTY = {
    one: 'county', many: 'counties', One: 'County', Many: 'Counties',
    oneListed: 'county', OneListed: 'County', ManyListed: 'Counties',
  };
  const PARISH = {
    one: 'parish', many: 'parishes', One: 'Parish', Many: 'Parishes',
    oneListed: 'parish', OneListed: 'Parish', ManyListed: 'Parishes',
  };
  const COUNTY_OR_PARISH = {
    one: 'county or parish', many: 'counties and parishes', One: 'County or parish', Many: 'Counties and parishes',
    oneListed: 'county, parish', OneListed: 'County, parish', ManyListed: 'Counties, parishes',
  };

  /** `capital` is the Census id of its city; `area` is what the state calls its counties; `example` is a place to look for, for the search box. */
  const STATES = [
    { code: 'AR', name: 'Arkansas', fips: '05', capital: '0541000', area: COUNTY, example: 'Clark County' },
    { code: 'LA', name: 'Louisiana', fips: '22', capital: '2205000', area: PARISH, example: 'Caddo Parish' },
    { code: 'MS', name: 'Mississippi', fips: '28', capital: '2836000', area: COUNTY, example: 'Hinds County' },
    { code: 'MO', name: 'Missouri', fips: '29', capital: '2937000', area: COUNTY, example: 'Greene County' },
    { code: 'OK', name: 'Oklahoma', fips: '40', capital: '4055000', area: COUNTY, example: 'Tulsa County' },
    { code: 'TN', name: 'Tennessee', fips: '47', capital: '4752006', area: COUNTY, example: 'Davidson County' },
    { code: 'TX', name: 'Texas', fips: '48', capital: '4805000', area: COUNTY, example: 'Dallas County' },
  ];
  /** Shown when no other state is asked for. Its data file is part of index.html. */
  const [HOME_STATE] = STATES;

  /**
   * All of them on one page. It stands in for a state wherever one is shown, but no data file is
   * about it. `adjective` goes before a noun, where a state uses its name; see stateWord().
   */
  const ALL_STATES = {
    code: 'ALL', name: 'the seven states', menuName: 'All states',
    adjective: 'seven-state', Adjective: 'Seven-state',
    area: COUNTY_OR_PARISH, example: 'Dallas, TX',
  };
  /** What the State menu offers. */
  const STATE_CHOICES = [ALL_STATES, ...STATES];

  const findIn = (choices, code) => choices.find((state) => state.code === code) ?? null;

  let shown = HOME_STATE;

  /** Sets what every text and total on this page is about. */
  function showState(code) {
    const state = findIn(STATE_CHOICES, code);
    if (state === null) throw new RangeError('Unknown state');
    shown = state;
  }

  const shownState = () => shown;
  const showsAllStates = () => shown === ALL_STATES;

  /** One form of a state's name: 'name', 'menuName', 'adjective' or 'Adjective'. A state has the same for all. */
  const stateWord = (form, state = shown) => state[form] ?? state.name;

  /** The code asked for by an address ending such as "?state=TX". Anything not on the list means Arkansas. */
  function stateFromQuery(search) {
    const address = new URL('https://localhost/');
    address.search = search;
    const asked = address.searchParams.get('state') ?? '';
    return (findIn(STATE_CHOICES, asked.toUpperCase()) ?? HOME_STATE).code;
  }

  /** The state in focus at an address such as "?state=ALL&focus=TX", or ALL_STATES for none. */
  function focusFromQuery(search) {
    const address = new URL('https://localhost/');
    address.search = search;
    const asked = address.searchParams.get('focus') ?? '';
    return (stateFromQuery(search) === ALL_STATES.code && findIn(STATES, asked.toUpperCase())) || ALL_STATES;
  }

  const queryForFocus = ({ code }) => `?state=ALL${code === ALL_STATES.code ? '' : `&focus=${code}`}`;

  /** The address ending that shows a state; Arkansas needs none. */
  const queryForState = (code) => (code === HOME_STATE.code ? '' : `?state=${code}`);

  const stateDataPath = (code) => (code === HOME_STATE.code
    ? 'data/tornado-data.js' : `assets/data/tornado-data-${code.toLowerCase()}.js`);

  /** The state a data file is about, or null when it names an unknown one. Arkansas's file names none. */
  const stateOfData = ({ state = HOME_STATE.code }) => findIn(STATES, state);

  /** The state a county or city is in. Census ids start with the state's two digits. */
  const stateOfPlace = (id) => STATES.find(({ fips }) => id.startsWith(fips));

  /** Whether a city, by its Census id, is the capital of its state. */
  const isCapital = (id) => STATES.some(({ capital }) => capital === id);

  /** The field that holds a state's own part of a tornado that crossed its border: `ar`, `tx`, or `all`. */
  const shareKey = ({ code }) => code.toLowerCase();

  Object.assign(Core, {
    STATES, HOME_STATE, ALL_STATES, STATE_CHOICES, showState, shownState, showsAllStates, stateWord,
    stateFromQuery, queryForState, focusFromQuery, queryForFocus, stateDataPath, stateOfData, stateOfPlace, isCapital, shareKey,
  });
})();
