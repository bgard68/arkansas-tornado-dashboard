// Small pieces that describe a tornado the same way everywhere: line sample, rating,
// headline, tags and hover tip.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el } = UI;

  /** A short piece of line in the rating's color and width, as drawn on the map. */
  function lineSample(ef, { tier, uncertain = false } = {}) {
    const level = ef === Core.UNKNOWN_EF ? 'unknown' : ef;
    const node = el('span', { class: `sample ef-${level}${uncertain ? ' uncertain' : ''}`, 'aria-hidden': 'true' });
    if (!uncertain) node.style.height = `${Core.pathWidth(ef, tier)}px`;
    return node;
  }

  const ratingOf = ({ ef, date }) => Core.ratingLabel(ef, date);

  /** The sample next to its text label, so color is never the only cue. */
  const ratingMark = (tornado) => el('span', { class: 'rating' }, lineSample(tornado.ef), ratingOf(tornado));

  const tornadoName = (tornado) => (tornado.ef === Core.UNKNOWN_EF
    ? 'Tornado, rating unknown'
    : `${ratingOf(tornado)} tornado`);

  const tornadoTime = ({ date, time }) => `${Core.formatDate(date)}, ${Core.formatTime(time)}`;

  const tag = (text) => el('span', { class: 'tag' }, text);

  /** The hover box used all over the map: a bold line, then plain lines. */
  const mapTip = (title, ...lines) => el('div', { class: 'tip' },
    el('strong', {}, title), lines.filter(Boolean).map((line) => el('span', {}, line)));

  const tornadoTip = (tornado) => mapTip(tornadoName(tornado), tornadoTime(tornado),
    tornado.locationConflict ? 'Location unreliable' : null, 'Click for details');

  Object.assign(UI, { lineSample, ratingMark, tornadoName, tornadoTime, tag, mapTip, tornadoTip });
})();
