// One state in focus on the page with all states: the change itself, the bar above the map that
// says so, the ways back, and the address, so that Back, a reload and a copied link show the same.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el, button } = UI;

  // Escape in an opened menu closes the menu. A browser may pass the key on to the page as well.
  const isOpenMenu = (node) => CSS.supports('selector(:open)') && node.matches('select:open');

  /** `onLeave` runs for the button and for Escape, unless Escape had something nearer to close. */
  function createFocusBar({ container, onLeave }) {
    const text = el('p');
    container.replaceChildren(text, button('Back to all states', {}, onLeave));
    // On the window, so that the search box and the chart tooltips get the key first.
    addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.repeat || event.defaultPrevented) return;
      if (container.hidden || isOpenMenu(event.target)) return;
      onLeave();
    });
    return {
      update({ scope: { state } }) {
        container.hidden = state === Core.ALL_STATES;
        text.textContent = `Showing ${state.name} only`;
      },
    };
  }

  /** `onChange(state)` runs for open(state) and when the reader goes back or forward. */
  function createFocusAddress({ onChange }) {
    let isRefused = false; // then the address no longer says what is shown
    addEventListener('popstate', () => {
      if (!isRefused) onChange(Core.focusFromQuery(location.search));
    });
    return {
      open(state) {
        try {
          history.pushState(null, '', Core.queryForFocus(state));
        } catch (error) {
          // Some browsers refuse a new address for a page opened from a folder. The state is
          // still shown; only Back and a reload do not know about it.
          if (error.name !== 'SecurityError') throw error;
          isRefused = true;
          console.info('The address was not changed', error.name);
        }
        onChange(state);
      },
    };
  }

  /**
   * Only on the page with all states: choosing a state changes this page, and there are ways back.
   * `guard` and the rest are app.js's: `current()` gives what the page shows now, `rescope(state)`
   * makes the page about another state and returns its scope, `addPanel` takes a part to keep updated,
   * `announce(text)` tells screen readers, and `focusMenu()` puts the keyboard on the State menu.
   * Returns `open(code)` for the State menu, and `show(state)` for the state an address names.
   */
  function startStateFocus({ guard, current, rescope, setState, closeSearch, showInMenu, addPanel, announce, focusMenu }) {
    /** Makes the whole page about one state, or all again, without loading it again. */
    function changeScope(next) {
      const { scope: before, filters, selected } = current();
      if (next === before.state) return;
      const { activeElement } = document;
      closeSearch(); // an open list offers places of the state before
      const scope = rescope(next);
      showInMenu(next.code);
      const keepsPlace = filters.place !== null && scope.index.get(filters.place.id) !== undefined;
      setState({
        filters: keepsPlace ? filters : { ...filters, place: null, cityScope: 'limits' },
        selected: scope.recordOf(selected),
        showWarned: false, // the new state may have no warned area, and then no button either
      });
      announce(`Showing ${next === Core.ALL_STATES ? 'all seven states' : `${next.name} only`}. ${
        Core.plural(current().shown.length, 'tornado', 'tornadoes')}.`);
      // Building a panel again takes the focus from inside it.
      if (document.activeElement === document.body && activeElement !== document.body) focusMenu();
    }

    const address = createFocusAddress({ onChange: changeScope });
    addPanel(guard('The bar above the map', 'focus-bar', (container) => createFocusBar({
      container,
      onLeave() {
        address.open(Core.ALL_STATES);
        focusMenu();
      },
    })));
    return {
      open: (code) => address.open(Core.STATE_CHOICES.find((choice) => choice.code === code)),
      show: changeScope,
    };
  }

  Object.assign(UI, { createFocusBar, createFocusAddress, startStateFocus });
})();
