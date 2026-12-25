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
  // Choosing a state opens its page. Once all states are on this one, start() puts it in focus here.
  let goToState = (code) => { location.search = Core.queryForState(code); };
  const startStatePicker = () => guard('The state choice', 'state-field', () => UI.initStatePicker({
    select: byId('state'), confirm: byId('state-go'), go: (code) => goToState(code), choices: Core.STATE_CHOICES,
  }));

  function showDataError({ file, total, problems }) {
    showLoading(false);
    startColors(() => {}); // nothing is drawn on a canvas here, so nothing needs redrawing
    byId('dashboard').hidden = true;
    byId('data-error').hidden = false;
    byId('data-error-file').textContent = file;
    byId('data-error-list').replaceChildren(...problems.map((text) => UI.el('li', {}, text)));
    console.error(`The data file has ${total} problem(s)`, problems);
  }

  const isOneColumn = matchMedia('(max-width: 1023.98px)');

  function reveal(id, block = 'nearest') {
    byId(id).scrollIntoView({ block, behavior: UI.prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  function start(data, files, withStatePicker) {
    const now = Date.now();
    const dataWindow = data.window; // the same in every state's file
    const openScope = Core.createScopes(data, files);
    let scope = openScope(Core.shownState());
    const state = { filters: Core.defaultFilters(dataWindow), shown: data.tornadoes, selected: null, showWarned: false };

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
      index: scope.index,
      tornadoes: data.tornadoes,
      warnings: data.lastNight.warnings,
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
      guard('The yearly chart', 'year-chart', (container) => UI.createYearChart({ container })),
      guard('The monthly chart', 'month-chart', UI.createMonthChart),
    ];
    const otherPanels = [
      withMap,
      withLegend,
      guard('The card order', 'rail-error', () => UI.createRailOrder({
        nightCard: byId('last-night'), sidePanel: byId('side-panel'), isOneColumn,
      })),
    ];
    const buildScopedPanels = () => UI.createScopedPanels({
      scope,
      guard,
      now,
      onSelectPlace: selectPlaceFromTable,
      onChooseTornado: chooseTornadoFromList,
      onCloseTornado: closeTornado,
      onToggleWarned: toggleWarned,
    });
    let scopedPanels = buildScopedPanels();

    function setState(patch) {
      Object.assign(state, patch);
      const { filters } = state;
      if ('filters' in patch) state.shown = Core.filterTornadoes(scope.data.tornadoes, filters, scope.index);
      // A path the filters removed cannot stay selected.
      if (!state.shown.includes(state.selected)) state.selected = null;
      const place = filters.place === null ? null : scope.index.get(filters.place.id);
      const view = {
        scope,
        preliminaryYears: scope.preliminaryYears,
        filters,
        place,
        radiusMiles: place?.type === 'city' && filters.cityScope !== 'limits' ? filters.cityScope : null,
        tornadoes: state.shown,
        selected: state.selected,
        showWarned: state.showWarned,
      };
      const byFilters = 'filters' in patch ? [...filterPanels, ...scopedPanels.byFilters] : [];
      for (const withPanel of [...byFilters, ...otherPanels, ...scopedPanels.always]) withPanel((panel) => panel.update(view));
      byId('announcement').textContent = view.selected === null
        ? `${Core.plural(view.tornadoes.length, 'tornado', 'tornadoes')} shown.`
        : `Selected: ${UI.tornadoName(view.selected)}, ${UI.tornadoTime(view.selected)}.`;
    }

    /** Makes the whole page about one state, or all again, without loading it again. */
    function changeScope(next) {
      if (next === scope.state) return;
      const { activeElement } = document;
      const { filters, selected } = state;
      withSearch((search) => search.close()); // an open list offers places of the state before
      scope = openScope(next);
      UI.showStateWords(next, Core.HOME_STATE);
      scopedPanels = buildScopedPanels();
      withStatePicker((picker) => picker.show(next.code));
      const keepsPlace = filters.place !== null && scope.index.get(filters.place.id) !== undefined;
      setState({
        filters: keepsPlace ? filters : { ...filters, place: null, cityScope: 'limits' },
        selected: scope.recordOf(selected),
        showWarned: false, // the new state may have no warned area, and then no button either
      });
      byId('announcement').textContent = `Showing ${next === Core.ALL_STATES ? 'all seven states' : `${next.name} only`}. ${
        Core.plural(state.shown.length, 'tornado', 'tornadoes')}.`;
      // Building a panel again takes the focus from inside it.
      if (document.activeElement === document.body && activeElement !== document.body) focusStateMenu();
    }
    const focusStateMenu = () => byId('state').focus({ preventScroll: true });

    /** Only on the page with all states: choosing a state changes this page, and there are ways back. */
    function startFocus() {
      const address = UI.createFocusAddress({ onChange: changeScope });
      goToState = (code) => address.open(Core.STATE_CHOICES.find((choice) => choice.code === code));
      otherPanels.push(guard('The bar above the map', 'focus-bar', (container) => UI.createFocusBar({
        container,
        onLeave() {
          address.open(Core.ALL_STATES);
          focusStateMenu();
        },
      })));
    }

    const showsAllStates = Core.showsAllStates();
    if (showsAllStates) startFocus();
    setState({ filters: state.filters });
    const withSearch = guard('The place search', 'place-field', () => UI.initPlaceSearch({
      input: byId('place-input'), list: byId('place-list'), search: (text) => Core.searchPlaces(scope.index, text), onSelectPlace: selectPlace,
    }));
    startColors(() => withMap((map) => map.restyle()));
    if (showsAllStates) changeScope(Core.focusFromQuery(location.search));
  }

  function showLoading(on) {
    byId('state-loading').hidden = !on;
    byId('dashboard').hidden = on;
  }

  Core.showState(Core.stateFromQuery(location.search));
  UI.showStateWords(Core.shownState(), Core.HOME_STATE);
  const withStatePicker = startStatePicker();
  showLoading(true); // Arkansas's data is already here, so its page never gets to draw this
  UI.loadStateData(Core.shownState(), {
    onReady(data, files) {
      showLoading(false);
      start(data, files, withStatePicker);
    },
    onFault: showDataError,
    onProgress(loaded, total) {
      byId('state-loading').textContent = loaded === total ? 'Drawing the map of all states' : `Loading all states: ${loaded} of ${total} files`;
    },
  });
})();
