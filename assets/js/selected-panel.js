// Everything recorded about the tornado the reader chose.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el, button } = UI;

  const lineOrigins = (area) => ({
    survey: 'Surveyed damage line.',
    segments: `Straight lines between the points recorded for each ${area.one}; the real track may curve.`,
    line: 'Straight line between recorded points; the real track may curve.',
    point: 'Only one location recorded.',
  });

  const factRow = (term, value) => [el('dt', {}, term), el('dd', {}, value)];

  const casualties = (label, count, detail) => el('div', { class: 'casualty' },
    el('dt', {}, label), el('dd', { class: 'value' }, Core.formatNumber(count)), detail === null ? null : el('dd', { class: 'note' }, detail));

  function sourceLink(source) {
    const href = Core.safeHttpsUrl(source.url);
    return href === null ? source.name : el('a', { href, rel: 'noopener noreferrer' }, source.name);
  }

  const recordNotes = ({ notes = [], prelim }) => (
    prelim ? [...notes, 'Preliminary: the rating, path and counts can still change.'] : notes);

  function cityText(tornado, index) {
    if (tornado.locationConflict) return 'Not determined';
    return tornado.cities.length === 0 ? 'None' : Core.joinLabels(index.labels(tornado.cities));
  }

  function tornadoDetails(tornado, { index, sources }) {
    const share = (field, format) => Core.describeShare(tornado, field, format);
    const { area } = Core.shownState();
    const hasSplit = tornado.multiState && !Core.lacksStateSplit(tornado);
    const inState = Core.inState(tornado);
    const splitDetail = (field) => (inState[field] === tornado[field] ? null : share(field, Core.formatNumber));
    const notes = recordNotes(tornado);
    return [
      el('p', {}, UI.tornadoTime(tornado), ' ', tornado.prelim ? UI.tag('Preliminary') : null),
      tornado.locationConflict ? el('p', { class: 'record-warning' },
        'The mapped location is unreliable.') : null,
      el('dl', { class: 'casualties' },
        casualties('Deaths', inState.fat, splitDetail('fat')), casualties('Injuries', inState.inj, splitDetail('inj'))),
      Core.lacksStateSplit(tornado)
        ? el('p', { class: 'note' }, `All figures are for the whole track. The source gives no ${Core.splitName()}.`) : null,
      el('dl', { class: 'facts' },
        hasSplit ? factRow('Rating', share('ef', (ef) => Core.ratingLabel(ef, tornado.date))) : null,
        factRow('Length', share('lenMi', Core.formatLength)),
        factRow('Width', share('widYd', Core.formatWidth)),
        factRow(area.Many, tornado.counties.length === 0 ? 'None recorded' : Core.joinLabels(index.labels(tornado.counties))),
        factRow('Cities listed', cityText(tornado, index))),
      notes.length === 0 ? null : el('section', { class: 'record-notes' },
        el('h4', {}, 'About this record'), el('ul', {}, notes.map((text) => el('li', {}, text)))),
      el('p', { class: 'provenance' }, 'Source: ', sourceLink(sources.find(({ id }) => id === tornado.source)),
        '. ', lineOrigins(area)[tornado.geom]),
    ].filter(Boolean);
  }

  function createSelectedPanel({ container, index, sources, onClose }) {
    return {
      update({ selected }) {
        if (selected === null) {
          container.replaceChildren(el('p', { class: 'note' }, 'Choose a path on the map or a row in the list.'));
          return;
        }
        container.replaceChildren(
          el('div', { class: 'selected-head' },
            el('h3', {}, UI.lineSample(selected.ef, { uncertain: selected.locationConflict }), UI.tornadoName(selected)),
            button('Close', { 'aria-label': 'Close selected tornado' }, onClose)),
          ...tornadoDetails(selected, { index, sources }),
        );
      },
    };
  }

  Object.assign(UI, { createSelectedPanel });
})();
