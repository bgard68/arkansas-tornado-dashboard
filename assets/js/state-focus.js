// One state in focus on the page with all states: the bar above the map that says so, the ways
// back, and the address, so that Back, a reload and a copied link show the same thing.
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

  Object.assign(UI, { createFocusBar, createFocusAddress });
})();
