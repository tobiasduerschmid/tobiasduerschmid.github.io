/**
 * What travels in a pipe, shown under it (a pipeline stage's `showSample`, editor-pipeline.mjs): a short text, and
 * optionally a small chart of numbers the page passes or a strip of frame tiles. A sample stands under the middle of
 * its pipe, below the row's cards, joined to the pipe by a thin leader; samples of neighbouring pipes that would meet
 * stand one under the other. They are drawn in the diagram's own coordinates, inside its stage, so they move and scale
 * with the cards; the page keeps room for them under the last row (`pipeline.samples`, pipeline-graph.mjs).
 *
 * mountPipeSamples(root, { pipeName(connection) }) → { set(connection, sample | null), clear(), place(), has() }
 * sample: { text, chart?: { values: [number], alt }, tiles?: { count, dark: [index] } }
 */
const SVG = 'http://www.w3.org/2000/svg';
const CHART = Object.freeze({ width: 96, height: 22 });
/** Room between a row's cards and its first sample, and between two samples one under the other (drawing px). */
const UNDER = 10;
const BETWEEN = 4;

const element = (document, tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** A line chart of `values` in a CHART-sized box: the lowest value at the foot, the highest at the top. */
function chartOf(document, { values, alt }) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'studio-pipe-sample-chart');
  svg.setAttribute('viewBox', `0 0 ${CHART.width} ${CHART.height}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', alt);
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  const step = values.length > 1 ? CHART.width / (values.length - 1) : 0;
  const line = document.createElementNS(SVG, 'polyline');
  line.setAttribute('points', values.map((value, index) => `${(index * step).toFixed(1)},${(1 + (CHART.height - 2) * (1 - (value - low) / span)).toFixed(1)}`).join(' '));
  svg.append(line);
  return svg;
}

/** A strip of `count` frame tiles, those at `dark` black. */
function tilesOf(document, { count, dark = [] }) {
  const strip = element(document, 'span', 'studio-pipe-sample-tiles');
  strip.setAttribute('role', 'img');
  const black = dark.filter(index => index >= 0 && index < count).length;
  strip.setAttribute('aria-label', `${count} frames${black ? `, ${black} of them black` : ''}`);
  for (let index = 0; index < count; index += 1) {
    const tile = element(document, 'span', `studio-pipe-sample-tile${dark.includes(index) ? ' is-dark' : ''}`);
    strip.append(tile);
  }
  return strip;
}

export function mountPipeSamples(root, { pipeName }) {
  const document = root.ownerDocument;
  const samples = new Map();
  let layer = null;

  const stageOf = () => root.querySelector('[data-studio-viewport] .studio-diagram-stage');

  function render(connection, sample) {
    const box = element(document, 'div', 'studio-pipe-sample');
    box.dataset.pipeSample = connection;
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', `On the ${pipeName(connection).replace(/^Pipe/, 'pipe')}: ${sample.text}`);
    box.append(element(document, 'span', 'studio-pipe-sample-leader'));
    box.lastChild.setAttribute('aria-hidden', 'true');
    box.append(element(document, 'span', 'studio-pipe-sample-text', sample.text));
    if (sample.chart?.values?.length) box.append(chartOf(document, sample.chart));
    if (sample.tiles?.count > 0) box.append(tilesOf(document, sample.tiles));
    return box;
  }

  /** Each sample under the middle of its pipe, below the cards of its row, clear of the samples placed before it. */
  function place() {
    const stage = stageOf();
    if (!stage) return;
    if (!layer || layer.parentElement !== stage) {
      layer = element(document, 'div', 'studio-pipe-samples');
      stage.append(layer);
    }
    const cards = [...stage.querySelectorAll('.studio-diagram-node')].map(card => {
      const x = parseFloat(card.style.getPropertyValue('--diagram-x')) || 0;
      const y = parseFloat(card.style.getPropertyValue('--diagram-y')) || 0;
      return { left: x, top: y, right: x + card.offsetWidth, bottom: y + card.offsetHeight };
    });
    const placed = [];
    for (const [connection, sample] of samples) {
      const path = root.querySelector(`path.studio-diagram-route-hit[data-diagram-edge="connection:${connection}"]`);
      let box = layer.querySelector(`[data-pipe-sample="${connection}"]`);
      if (!path) { box?.remove(); continue; }
      if (!box || box.sampleOf !== sample) {
        box?.remove();
        box = render(connection, sample);
        box.sampleOf = sample;
        layer.append(box);
      }
      const middle = path.getPointAtLength(path.getTotalLength() / 2);
      // The row the pipe runs along: the cards its middle lies beside.
      const row = cards.filter(card => middle.y >= card.top - 1 && middle.y <= card.bottom + 1);
      const left = Math.min(...cards.map(card => card.left));
      const right = Math.max(...cards.map(card => card.right));
      const width = box.offsetWidth;
      const height = box.offsetHeight;
      const x = Math.max(left, Math.min(right - width, middle.x - width / 2));
      let y = (row.length ? Math.max(...row.map(card => card.bottom)) : middle.y) + UNDER;
      for (let moved = true; moved;) {
        moved = false;
        for (const other of placed) {
          if (x < other.right && x + width > other.left && y < other.bottom && y + height > other.top) {
            y = other.bottom + BETWEEN;
            moved = true;
          }
        }
      }
      placed.push({ left: x, right: x + width, top: y, bottom: y + height });
      box.style.setProperty('--diagram-x', `${x}px`);
      box.style.setProperty('--diagram-y', `${y}px`);
      // The leader from the pipe's middle down to the sample, at the pipe's own x.
      box.style.setProperty('--sample-leader-x', `${middle.x - x}px`);
      box.style.setProperty('--sample-leader-length', `${y - middle.y}px`);
    }
  }

  return {
    set(connection, sample) {
      if (sample === null || sample === undefined) samples.delete(connection);
      else {
        if (typeof sample?.text !== 'string') throw new Error('A sample needs its text.');
        samples.set(connection, sample);
      }
      place();
      if (!samples.has(connection)) layer?.querySelector(`[data-pipe-sample="${connection}"]`)?.remove();
    },
    clear() {
      samples.clear();
      layer?.replaceChildren();
    },
    place,
    has: connection => samples.has(connection),
  };
}
