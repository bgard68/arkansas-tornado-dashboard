// Wiring only: holds the one state object and passes data and callbacks to the panels.
// Every change goes through setState(), which updates the panels from one shared view.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = globalThis.TornadoUI;
  const byId = (id) => document.getElementById(id);
  const guard = (name, id, create) => UI.guardPanel(name, byId(id), () => create(byId(id)));

  // The two menus in the page header also have to work when the data does not.
  const startColors = (onChange) => guard('The color choice', 'theme-field', () => UI.initTheme(byId('theme'), onChange));
  const startStatePicker = () => guard('The state choice', 'state-field', () => UI.initStatePicker({
    select: byId('state'), confirm: byId('state-go'), go: (code) => { location.search = Core.queryForState(code); },
  }));

  function showDataError({ total, problems }) {
    startColors(() => {}); // nothing is drawn on a canvas here, so nothing needs redrawing
    byId('dashboard').hidden = true;
    byId('data-error').hidden = false;
    byId('data-error-file').textContent = Core.stateDataPath(Core.shownState().code);
    byId('data-error-list').replaceChildren(...problems.map((text) => UI.el('li', {}, text)));
    console.error(`The data file has ${total} problem(s)`, problems);
  }

  const isOneColumn = matchMedia('(max-width: 1023.98px)');

  function reveal(id, block = 'nearest') {
    byId(id).scrollIntoView({ block, behavior: UI.prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  function start(data) {
    const { tornadoes, lastNight, window: dataWindow, sources } = data;
    const now = Date.now();
    const index = Core.buildPlaceIndex(data);
    const state = { filters: Core.defaultFilters(dataWindow), shown: tornadoes, selected: null, showWarned: false };

    // What the reader can do. Everything below only calls setState or moves the view.
    const setFilters = (patch) => setState({ filters: { ...state.filters, ...patch } });
    function resetFilters() {
      setFilters(Core.defaultFilters(dataWindow));
      withMap((map) => map.showWholeState());
    }
    const selectPlace = (place) => setFilters({ place, cityScope: 'limits' });
    // The buttons below disappear once used, so keyboard focus has to move on. Reset is the
    // natural next stop, except on phones, where it hides when there is nothing to reset.
    function focusFilters() {
      const reset = byId('reset');
      (reset.offsetParent === null ? byId('stats') : reset).focus({ preventScroll: true });
    }
    function clearPlace() {
      selectPlace(null);
      focusFilters();
    }
    function resetAndRefocus() {
      resetFilters();
      focusFilters();
    }
    function closeTornado() {
      setState({ selected: null });
      byId('tab-selected').focus({ preventScroll: true });
    }
    function chooseTornado(tornado) {
      setState({ selected: tornado });
      withTabs((activate) => activate('tab-selected'));
      if (isOneColumn.matches) reveal('map-panel', 'start');
      else reveal('workspace');
    }
    function chooseTornadoFromList(tornado) {
      if (!state.shown.includes(tornado)) resetFilters();
      withMap((map) => map.zoomToTornado(tornado));
      chooseTornado(tornado);
    }
    function selectPlaceFromTable(place) {
      selectPlace(place);
      reveal('map-panel');
    }
    function toggleWarned() {
      setState({ showWarned: !state.showWarned });
      if (state.showWarned) reveal('map-panel');
    }

    const withLegend = guard('The legend', 'legend', UI.createLegend);
    const withMap = guard('The map', 'map', (container) => UI.createMap({
      container,
      index,
      tornadoes,
      warnings: lastNight.warnings,
      onSelectPlace: selectPlace,
      onChooseTornado: chooseTornado,
      onTierChange: (tier) => withLegend((legend) => legend.setTier(tier)),
    }));
    const withTabs = guard('The tabs', 'side-tabs', UI.initTabs);

    // These depend on the filters alone, so choosing a tornado does not redraw them.
    const filterPanels = [
      guard('The filters', 'filter-fields', () => UI.createFilters({
        controls: {
          from: byId('from-year'), to: byId('to-year'), rating: byId('min-rating'), period: byId('period'), reset: byId('reset'),
        },
        window: dataWindow,
        onChange: setFilters,
        onReset: resetAndRefocus,
      })),
      guard('The chosen place', 'place-chip', (container) => UI.createPlaceChip({
        container, onClear: clearPlace, onScopeChange: (cityScope) => setFilters({ cityScope }),
      })),
      guard('The totals', 'stats', UI.createStatTiles),
      guard('The empty-map message', 'map-empty', (container) => UI.createEmptyNotice({ container, onReset: resetAndRefocus })),
      guard('The county ranking', 'county-ranking', (container) => UI.createRanking({
        container, type: 'county', index, onSelectPlace: selectPlaceFromTable,
      })),
      guard('The city ranking', 'city-ranking', (container) => UI.createRanking({
        container, type: 'city', index, onSelectPlace: selectPlaceFromTable,
      })),
      guard('The yearly chart', 'year-chart', (container) => UI.createYearChart({
        container, preliminaryYears: Core.preliminaryYears(tornadoes),
      })),
      guard('The monthly chart', 'month-chart', UI.createMonthChart),
    ];
    const allPanels = [
      ...filterPanels,
      withMap,
      withLegend,
      guard('The card order', 'rail-error', () => UI.createRailOrder({
        nightCard: byId('last-night'), sidePanel: byId('side-panel'), isOneColumn,
      })),
      guard('The tornado list', 'tornado-list', (container) => UI.createTornadoList({
        container, index, onChooseTornado: chooseTornadoFromList,
      })),
      guard('The selected tornado', 'selected-tornado', (container) => UI.createSelectedPanel({
        container, index, sources, onClose: closeTornado,
      })),
      guard('Last night', 'last-night', (container) => UI.createLastNightPanel({
        container, night: lastNight, tornadoes, index, now, onToggleWarned: toggleWarned, onChooseTornado: chooseTornadoFromList,
      })),
    ];

    function setState(patch, panels = 'filters' in patch ? allPanels : allPanels.slice(filterPanels.length)) {
      Object.assign(state, patch);
      const { filters } = state;
      if ('filters' in patch) state.shown = Core.filterTornadoes(tornadoes, filters, index);
      // A path the filters removed cannot stay selected.
      if (!state.shown.includes(state.selected)) state.selected = null;
      const place = filters.place === null ? null : index.get(filters.place.id);
      const view = {
        filters,
        place,
        radiusMiles: place?.type === 'city' && filters.cityScope !== 'limits' ? filters.cityScope : null,
        tornadoes: state.shown,
        selected: state.selected,
        showWarned: state.showWarned,
      };
      for (const withPanel of panels) withPanel((panel) => panel.update(view));
      byId('announcement').textContent = view.selected === null
        ? `${Core.plural(view.tornadoes.length, 'tornado', 'tornadoes')} shown.`
        : `Selected: ${UI.tornadoName(view.selected)}, ${UI.tornadoTime(view.selected)}.`;
    }

    setState({ filters: state.filters });
    guard('The place search', 'place-field', () => UI.initPlaceSearch({
      input: byId('place-input'), list: byId('place-list'), search: (text) => Core.searchPlaces(index, text), onSelectPlace: selectPlace,
    }));
    startColors(() => withMap((map) => map.restyle()));
    guard('The data time', 'freshness', (container) => UI.showFreshness(container, data, now));
    guard('The source list', 'sources', (container) => UI.showSources(container, data, index));
  }

  const showOneProblem = (text) => showDataError({ total: 1, problems: [text] });

  /** Starts the page only with sound data about the state in its heading. */
  function open(data) {
    showLoading(false);
    const check = Core.validateData(data);
    if (!check.ok) showDataError(check);
    else if (Core.stateOfData(data) !== Core.shownState()) showOneProblem(`the file is about ${Core.stateOfData(data).name}`);
    else start(data);
  }

  function showLoading(on) {
    byId('state-loading').hidden = !on;
    byId('dashboard').hidden = on;
  }

  Core.showState(Core.stateFromQuery(location.search));
  UI.showStateWords(Core.shownState(), Core.HOME_STATE);
  startStatePicker();
  showLoading(true); // Arkansas's data is already here, so its page never gets to draw this
  UI.loadStateData(Core.shownState().code, {
    onReady: open,
    onMissing() {
      showLoading(false);
      showOneProblem('the file could not be loaded');
    },
  });
})();
