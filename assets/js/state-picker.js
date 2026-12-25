// The State menu in the page header. Choosing a state opens the page for it.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});

  /**
   * On Windows a closed menu changes with every arrow key. Leaving the page each time would stop
   * keyboard users at the next state on the list, so after such a change they press Enter or the
   * button beside the menu. `go(code)` opens one of the `choices`.
   */
  function initStatePicker({ select, confirm, go, choices = Core.STATES }) {
    const shown = Core.shownState().code;
    const menuName = (state) => Core.stateWord('menuName', state);
    let lastKey = null; // null after a mouse press or a touch
    let keyChangedIt = false; // the last key changed the closed menu

    select.replaceChildren(...choices.map((state) => UI.el('option', { value: state.code }, menuName(state))));

    function offerChoice() {
      const chosen = choices.find(({ code }) => code === select.value);
      confirm.hidden = chosen.code === shown;
      confirm.textContent = `Show ${menuName(chosen)}`;
      keyChangedIt = true;
    }
    function reset() {
      select.value = shown;
      confirm.hidden = true;
    }
    function open() {
      if (select.value !== shown) go(select.value);
    }

    select.addEventListener('pointerdown', () => { lastKey = null; });
    select.addEventListener('keydown', (event) => {
      // Any other Enter belongs to the browser: it opens the list, or takes the state marked in it.
      if (event.key === 'Enter' && keyChangedIt) {
        event.preventDefault();
        open();
      }
      lastKey = event.key;
      keyChangedIt = false;
    });
    select.addEventListener('change', () => {
      if (lastKey === null || lastKey === 'Enter') open();
      else offerChoice();
    });
    confirm.addEventListener('click', open);
    // The Back button can bring this page back as it was left, with the other state in the menu.
    addEventListener('pageshow', reset);
    reset();
  }

  Object.assign(UI, { initStatePicker });
})();
