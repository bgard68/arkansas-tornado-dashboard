// Wiring only: holds the one state object and passes data and callbacks to the panels.
// Every change goes through setState(), which updates the panels from one shared view.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = globalThis.TornadoUI;
  const byId = (id) => document.getElementById(id);
  const guard = (name, id, create, onFailure) => UI.guardPanel(name, byId(id), () => create(byId(id)), onFailure);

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

  // The one voice for screen readers. The roads speak in a place of their own: the page and the
  // roads often speak at the same moment, as when another state comes into focus with roads on,
  // and in one place the later would write over the earlier before either is read out.
  const SPOKEN_IN = { page: 'announcement', roads: 'roads-announcement' };
  const announce = (text, voice = 'page') => { byId(SPOKEN_IN[voice]).textContent = text; };

  function reveal(id, block = 'nearest') {
    byId(id).scrollIntoView({ block, behavior: UI.prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  function start(data, files, withStatePicker) {
    const now = Date.now();
    const dataWindow = data.window; // the same in every state's file
    const openScope = Core.createScopes(data, files);
    let scope = openScope(Core.shownState());
    const state = { filters: Core.openingFilters(dataWindow), shown: data.tornadoes, selected: null, showWarned: false };

    // What the reader can do. Everything below only calls setState or moves the view.
    const setFilters = (patch) => setState({ filters: { ...state.filters, ...patch } });
    function resetFilters() {
      setFilters(Core.openingFilters(dataWindow));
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
      if (!state.shown.includes(tornado)) setFilters(Core.defaultFilters(dataWindow)); // older than the page opens with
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
    let streetSwitch = null; // only on a page that may ask for the street map, see addStreetSwitch()
    const withMap = guard('The map', 'map', (container) => UI.createMap({
      container,
      index: scope.index,
      tornadoes: data.tornadoes,
      warnings: data.lastNight.warnings,
      onSelectPlace: selectPlace,
      onChooseTornado: chooseTornado,
      onTierChange: (tier) => withLegend((legend) => legend.setTier(tier)),
      onRoadsStatus: (status) => withRoads((control) => control.show(status)),
      onStreetStatus: (status) => withRoads(() => streetSwitch?.show(status)),
      guardRoads: (work) => withRoads(() => work()),
    }));
    // Without the map the Roads box has nothing to switch, so it is not shown.
    function hideRoadsWithoutMap() {
      let isThere = false;
      withMap(() => { isThere = true; });
      byId('roads').hidden = !isThere;
    }
    /** The Street map box, in the bar of the Roads box and under its guard. */
    function addStreetSwitch(container) {
      streetSwitch = UI.createStreetControl({
        container,
        onToggle(on) {
          withMap((map) => map.showStreetMap(on));
          hideRoadsWithoutMap();
        },
        announce: (text) => announce(text, 'roads'),
      });
      // A browser may tick the box by itself when the page is shown again. The page unticks it.
      addEventListener('pageshow', ({ persisted }) => withRoads(() => streetSwitch.pageShown(persisted)));
    }
    // The boxes and the roads on the map are one part: a failure in either shows here, not in the map.
    const withRoads = guard('The roads', 'roads', (container) => {
      const control = UI.createRoadsControl({
        container,
        onToggle(on) {
          withMap((map) => map.showRoads(on));
          streetSwitch?.setRoadsTicked(on);
          hideRoadsWithoutMap();
        },
        announce: (text) => announce(text, 'roads'),
      });
      // Offered only where its pictures would come: not on a page opened from a folder.
      if (Core.streetMapAvailable(location.protocol)) addStreetSwitch(container);
      return control;
      // When the bar fails its boxes are gone. Where there was a Street map box, the street map
      // goes with it: no one could switch it off, and its server must not be asked for more.
    }, () => {
      if (streetSwitch !== null) withMap((map) => map.endStreetMap());
    });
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
      hideRoadsWithoutMap();
      announce(view.selected === null
        ? `${Core.plural(view.tornadoes.length, 'tornado', 'tornadoes')} shown.`
        : `Selected: ${UI.tornadoName(view.selected)}, ${UI.tornadoTime(view.selected)}.`);
    }

    /** Makes the page about another state, or all again. Only state-focus.js asks for this. */
    function rescope(next) {
      scope = openScope(next);
      UI.showStateWords(next, Core.HOME_STATE);
      scopedPanels = buildScopedPanels();
      return scope;
    }
    // Only on the page with all states: choosing a state changes this page.
    const focus = Core.showsAllStates() ? UI.startStateFocus({
      guard,
      current: () => ({ scope, ...state }),
      rescope,
      setState,
      announce,
      focusMenu: () => byId('state').focus({ preventScroll: true }),
      closeSearch: () => withSearch((search) => search.close()),
      showInMenu: (code) => withStatePicker((picker) => picker.show(code)),
      addPanel: (panel) => otherPanels.push(panel),
    }) : null;
    if (focus !== null) goToState = focus.open;
    setState({ filters: state.filters });
    const withSearch = guard('The place search', 'place-field', () => UI.initPlaceSearch({
      input: byId('place-input'), list: byId('place-list'), search: (text) => Core.searchPlaces(scope.index, text), onSelectPlace: selectPlace,
    }));
    startColors(() => withMap((map) => map.restyle()));
    focus?.show(Core.focusFromQuery(location.search));
    withRoads((control) => control.turnOn()); // last, so roads are only loaded for what the page has come to show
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
