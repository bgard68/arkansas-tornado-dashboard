// A small SVG column chart with a tooltip, keyboard focus and a text version.
// It knows nothing about tornadoes; charts.js supplies the rows.
(() => {
  'use strict';
  const Core = globalThis.TornadoCore;
  const UI = (globalThis.TornadoUI ??= {});
  const { el, svg } = UI;

  const HEIGHT = 200;
  const MARGIN = { top: 20, right: 14, bottom: 24 };
  const AXIS_ROOM = { short: 34, long: 44 }; // left of the bars, for numbers up to 999 and above
  const MAX_BAR = 24;
  const BAR_GAP = 2;

  /** Whole-number axis steps of 1, 2 or 5 times a power of ten, about four of them. */
  function axisTicks(largest) {
    const rough = Math.max(1, largest / 4);
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough);
    const count = Math.max(1, Math.ceil(largest / step));
    return Array.from({ length: count + 1 }, (_, i) => i * step);
  }

  // Rounded at the top, square on the baseline.
  function barPath(x, y, width, height) {
    const r = Math.min(4, width / 2, height);
    return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`;
  }

  /** Everything needed to place marks for a given width. */
  function layout(rows, width, labelRoom) {
    const ticks = axisTicks(Math.max(...rows.map(({ value }) => value)));
    const bottom = HEIGHT - MARGIN.bottom;
    const left = ticks.at(-1) < 1000 ? AXIS_ROOM.short : AXIS_ROOM.long;
    const band = (width - left - MARGIN.right) / rows.length;
    return {
      width,
      left,
      ticks,
      bottom,
      band,
      labelEvery: [1, 2, 5, 10].find((step) => step * band >= labelRoom) ?? 20,
      xOf: (position) => left + band * (position + 0.5),
      yOf: (value) => bottom - (value / ticks.at(-1)) * (bottom - MARGIN.top),
    };
  }

  const drawAxis = ({ ticks, yOf, width, left }) => ticks.map((tick) => svg('g', { class: tick === 0 ? 'axis baseline' : 'axis' },
    svg('line', { x1: left, x2: width - MARGIN.right, y1: yOf(tick), y2: yOf(tick) }),
    svg('text', { x: left - 6, y: yOf(tick), dy: '0.32em', 'text-anchor': 'end' }, Core.formatNumber(tick))));

  const drawTickLabels = (rows, { labelEvery, xOf }) => rows.map((row, i) => {
    const text = row.tick(labelEvery);
    return text === null ? null : svg('text', { class: 'tick', x: xOf(i), y: HEIGHT - 6, 'text-anchor': 'middle' }, text);
  });

  // Only the tallest bar gets a number; the axis, tooltip and table carry the rest.
  function drawPeakLabel(rows, { xOf, yOf }) {
    const largest = Math.max(...rows.map(({ value }) => value));
    if (largest === 0) return null;
    const position = rows.findIndex(({ value }) => value === largest);
    return svg('text', { class: 'peak', x: xOf(position), y: yOf(largest) - 6, 'text-anchor': 'middle' }, Core.formatNumber(largest));
  }

  function drawBar(row, position, { band, bottom, xOf, yOf }) {
    const width = Math.min(MAX_BAR, Math.max(1, band - BAR_GAP));
    const top = yOf(row.value);
    return svg('g', { class: row.partial ? 'bar partial' : 'bar', role: 'img', tabindex: -1, 'aria-label': [row.title, ...row.lines].join(', ') },
      // The whole column is the hover target, so thin bars are easy to hit.
      svg('rect', { class: 'hit', x: xOf(position) - band / 2, y: MARGIN.top, width: band, height: bottom - MARGIN.top }),
      row.value > 0 ? svg('path', { d: barPath(xOf(position) - width / 2, top, width, bottom - top) }) : null);
  }

  /**
   * `labelRoom` is the width in pixels each axis label needs.
   * update({ label, rows, table }) redraws. A row is { value, title, lines, tick, partial }:
   * tick(every) returns the axis label when one is drawn every `every` rows, or null, and
   * `partial` marks a bar whose count is not final.
   */
  function createBarChart(container, { labelRoom }) {
    const tip = el('div', { class: 'chart-tip', hidden: true });
    const stage = el('div', { class: 'chart-stage' });
    const textVersion = el('details', { class: 'chart-table' });
    container.replaceChildren(el('div', { class: 'chart-frame' }, stage, tip), textVersion);
    let model = null;
    let bars = [];
    let active = 0;
    let drawnWidth = 0;

    const hideTip = () => { tip.hidden = true; };
    function showTip(row, x, y) {
      tip.replaceChildren(el('strong', {}, row.title), ...row.lines.map((line) => el('span', {}, line)));
      tip.hidden = false;
      const half = tip.offsetWidth / 2;
      tip.style.left = `${Math.max(half, Math.min(x, stage.clientWidth - half))}px`;
      tip.style.top = `${Math.max(tip.offsetHeight, y - 8)}px`;
    }

    // One bar at a time is in the tab order; the arrow keys move between bars.
    function setActive(position) {
      bars[active]?.setAttribute('tabindex', '-1');
      active = position;
      bars[active].setAttribute('tabindex', '0');
    }

    function draw() {
      drawnWidth = stage.clientWidth;
      if (drawnWidth === 0 || model === null) return; // hidden tab: drawn when it is shown
      const { rows, label } = model;
      const plan = layout(rows, drawnWidth, labelRoom);
      bars = rows.map((row, i) => drawBar(row, i, plan));
      bars.forEach((bar, i) => {
        const show = () => showTip(rows[i], plan.xOf(i), plan.yOf(rows[i].value));
        bar.addEventListener('pointerenter', show);
        bar.addEventListener('focus', show);
        bar.addEventListener('pointerleave', hideTip);
        bar.addEventListener('blur', hideTip);
      });
      setActive(Math.min(active, rows.length - 1));
      stage.replaceChildren(svg('svg', { width: drawnWidth, height: HEIGHT, role: 'group', 'aria-label': `${label}. Use the arrow keys to move between bars.` },
        drawAxis(plan), bars, drawTickLabels(rows, plan), drawPeakLabel(rows, plan)));
    }

    stage.addEventListener('keydown', (event) => {
      const last = bars.length - 1;
      const target = {
        ArrowRight: Math.min(last, active + 1), ArrowLeft: Math.max(0, active - 1), Home: 0, End: last,
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      setActive(target);
      bars[target].focus();
    });
    // On the document, because a tooltip opened by the mouse leaves the focus elsewhere.
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || tip.hidden) return;
      event.preventDefault(); // so that the same press does not also leave a state in focus
      hideTip();
    });
    new ResizeObserver(() => {
      if (stage.clientWidth !== drawnWidth) draw();
    }).observe(stage);

    return {
      update(next) {
        model = next;
        hideTip();
        draw();
        textVersion.replaceChildren(el('summary', {}, 'Show as a table'), el('div', { class: 'table-scroll' }, next.table));
      },
    };
  }

  Object.assign(UI, { createBarChart });
})();
