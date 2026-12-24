// Keyboard-ready tabs over markup that already has role="tab" and aria-controls.
(() => {
  'use strict';
  const UI = (globalThis.TornadoUI ??= {});

  /** Returns activate(tabId), so other parts of the page can open a tab. */
  function initTabs(tabList) {
    const tabs = [...tabList.querySelectorAll('[role="tab"]')];
    const panelOf = (tab) => document.getElementById(tab.getAttribute('aria-controls'));

    function show(chosen) {
      for (const tab of tabs) {
        tab.setAttribute('aria-selected', String(tab === chosen));
        tab.tabIndex = tab === chosen ? 0 : -1;
        panelOf(tab).hidden = tab !== chosen;
      }
    }

    for (const tab of tabs) tab.addEventListener('click', () => show(tab));
    tabList.addEventListener('keydown', (event) => {
      const current = tabs.indexOf(document.activeElement);
      const target = {
        ArrowRight: (current + 1) % tabs.length,
        ArrowLeft: (current - 1 + tabs.length) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (target === undefined || current < 0) return;
      event.preventDefault();
      show(tabs[target]);
      tabs[target].focus();
    });
    show(tabs[0]);
    return (tabId) => show(tabs.find(({ id }) => id === tabId));
  }

  Object.assign(UI, { initTabs });
})();
