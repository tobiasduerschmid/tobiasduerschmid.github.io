/**
 * The moving stage of a pipeline (editor-pipeline.mjs): a run's flow drawn over the Architecture diagram on one clock.
 * What it draws at each moment comes from flow-timeline.mjs (`flowFrame`); this module owns the clock, the geometry it
 * reads from the drawn diagram, and the drawing.
 *
 * - One clock for the stage: model time runs `slow` times slower than real time, and the loop starts again at the end
 *   of the timeline's window. `setTimeline` with `restart` starts it from 0 (a new run); annotations alone keep it.
 * - An item is a dot beside its pipe, on the left of its direction of travel, so it never hides the line, its arrowhead
 *   or a port. An item in service rides a track under its card for its service time. The items waiting in front of a
 *   card stand in a line back along the pipe that brings them, with their number beside the port. A mark changes the
 *   item's shape, not only its colour; a hold rings its port and says "waiting".
 * - Still (reduced motion, or the page's still pictures): each pipe's items a second and each card's longest queue as
 *   a bar with its number, drawn once. The legend states the slowing, any thinning, and holds Pause.
 * The drawing is hidden from screen readers; `summary()` is its text, which the stage's note carries.
 */
import { flowFrame, flowSummary, steadyCrossing } from './flow-timeline.mjs';

const SVG = 'http://www.w3.org/2000/svg';
const DOT = 4;
const SIDE = 8;
const QUEUE_STEP = 11;
/** The most items drawn on one span of pipe (SPAN_PX): about 10 px apart, two dots' width with a gap. */
const DENSEST = 4;
/** The length of pipe (drawing px) an item crosses in `pipeMs`: about the gap between two cards of a row. */
const SPAN_PX = 40;
/** Where the line of words under a card stands: below the track its served items ride (drawing px from its foot). */
const BAND_BASELINE = 23;
/** How far past its card the line of words may reach: into the gap before the next card, not under it. */
const BAND_REACH = 20;
const shapes = ['plain', 'damaged', 'late', 'unpaired', 'doubled'];
/** The legend's words for each mark's shape. */
const MARK_WORDS = [['damaged', '×', 'damaged'], ['late', '●', 'late'], ['unpaired', '□', 'without its pair'], ['doubled', '◎', 'counted twice']];

const svg = (document, name, attributes = {}) => {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
};

const circle = (cx, cy, radius) => `M${cx - radius} ${cy}a${radius} ${radius} 0 1 0 ${2 * radius} 0a${radius} ${radius} 0 1 0 ${-2 * radius} 0`;

/** A marked item is drawn this much larger than a plain one, so its shape reads at a stage's zoom. */
const MARK_SCALE = 1.8;

/** Path data for an item of `shape` centred on (x, y). */
function itemPath(shape, x, y) {
  const r = shape === 'plain' ? DOT : DOT * MARK_SCALE;
  if (shape === 'damaged') return `M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`;
  if (shape === 'unpaired') return `M${x - r} ${y - r}h${2 * r}v${2 * r}h${-2 * r}Z`;
  if (shape === 'doubled') return `${circle(x - 2, y, r - 1)}${circle(x + 2, y, r - 1)}`;
  return circle(x, y, r);
}

/** A point `at` (0…1) along `route` (its sampled points and lengths), and its unit direction there. */
function along(route, at) {
  const target = Math.max(0, Math.min(1, at)) * route.length;
  let index = 1;
  while (index < route.cumulative.length - 1 && route.cumulative[index] < target) index += 1;
  const [x0, y0] = route.points[index - 1];
  const [x1, y1] = route.points[index];
  const span = route.cumulative[index] - route.cumulative[index - 1] || 1;
  const part = (target - route.cumulative[index - 1]) / span;
  const dx = (x1 - x0) / span;
  const dy = (y1 - y0) / span;
  return { x: x0 + (x1 - x0) * part, y: y0 + (y1 - y0) * part, dx, dy };
}

/** A route's polyline from its path element: the corners of the Studio's orthogonal lines. */
function routeOf(path) {
  const length = path.getTotalLength();
  if (!length) return null;
  const steps = Math.max(2, Math.ceil(length / 6));
  const points = [];
  for (let index = 0; index <= steps; index += 1) {
    const point = path.getPointAtLength(length * index / steps);
    points.push([point.x, point.y]);
  }
  const cumulative = [0];
  for (let index = 1; index < points.length; index += 1) {
    cumulative.push(cumulative[index - 1] + Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]));
  }
  return { points, cumulative, length: cumulative.at(-1) };
}

/**
 * Mount the moving stage in the diagram `viewport`. `stage()` answers, for the diagram drawn now:
 * `{ edgeOf(connection) → drawn edge id | null, cardOf(instance) → drawn card id | null, nameOf(instance), pipeName(connection) }`.
 * `options`: `slow`, `pipeMs`, `announce(text)` (the stage's note), `labels` (the legend's words).
 */
export function mountDiagramFlow(viewport, stage, { slow, pipeMs, legend: legendPanel, onClock = () => {} }) {
  const document = viewport.ownerDocument;
  const window = document.defaultView;
  const layer = svg(document, 'svg', { class: 'studio-diagram-flow', 'aria-hidden': 'true', focusable: 'false', preserveAspectRatio: 'none' });
  const paths = Object.fromEntries(shapes.map(shape => [shape, svg(document, 'path', { class: `studio-flow-item is-${shape}` })]));
  const tracks = svg(document, 'path', { class: 'studio-flow-track' });
  const holdRings = svg(document, 'path', { class: 'studio-flow-hold' });
  const bypassLines = svg(document, 'path', { class: 'studio-flow-bypass' });
  const texts = svg(document, 'g', { class: 'studio-flow-texts' });
  layer.append(bypassLines, tracks, ...Object.values(paths), holdRings, texts);
  const legend = legendPanel ?? document.createElement('div');
  legend.classList.add('studio-flow-legend');
  const legendText = document.createElement('p');
  const pause = document.createElement('button');
  pause.type = 'button';
  pause.className = 'studio-flow-pause';
  legend.append(legendText, pause);
  const note = document.createElement('p');
  note.className = 'sr-only studio-flow-note';
  viewport.append(layer);
  if (!legendPanel) viewport.parentElement.append(legend);
  viewport.parentElement.append(note);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let timeline = null;
  let clock = 0;
  let last = null;
  let frame = 0;
  let pageStill = false;
  let paused = false;
  let geometry = null;
  let source = null;
  // The drawing time of one span of pipe: the page's pipeMs, or longer so a steady stream never leaves its pipe empty.
  let crossing = pipeMs;
  // How many items each pipe shows in the frame drawn last (state().onPipes).
  let onPipes = {};
  // A replay the page plays from its start (playFlow): its speed against the stage's pace, and whether it runs once.
  let speed = 1;
  let once = false;
  // Whether the diagram drawn is the stage (the Architecture); on any other the flow is hidden and stands still.
  let active = true;

  const still = () => pageStill || reduced.matches;
  // A moment the page holds the stage at (showFlowAt): the clock stands there until the page plays or lets go.
  let held = null;
  const moving = () => Boolean(timeline) && active && !still() && !paused && held === null;
  // The page hears the clock while it runs, about ten times a second, and once whenever it stops.
  let lastHeard = -Infinity;
  const hear = (now, force = false) => {
    if (!force && now - lastHeard < 100) return;
    lastHeard = now;
    onClock(clock);
  };

  /** The drawn diagram's routes and cards, in drawing coordinates, read once per redraw of the diagram. */
  function readGeometry() {
    const routes = new Map();
    for (const path of viewport.querySelectorAll('path.studio-diagram-route-hit[data-diagram-edge]')) {
      const id = path.dataset.diagramEdge;
      if (id) routes.set(id, routeOf(path));
    }
    const cards = new Map();
    for (const card of viewport.querySelectorAll('.studio-diagram-node[data-diagram-node]')) {
      if (!card.getClientRects().length) continue;
      cards.set(card.dataset.diagramNode, { x: card.offsetLeft, y: card.offsetTop, width: card.offsetWidth, height: card.offsetHeight });
    }
    // A pipe's span: its length in SPAN_PX, so every item moves at one speed (flow-timeline.mjs); a shorter pipe is one span.
    const spans = new Map([...routes].filter(([id, route]) => id.startsWith('connection:') && route)
      .map(([id, route]) => [id.slice('connection:'.length), Math.max(1, route.length / SPAN_PX)]));
    return { routes, cards, spans };
  }

  function placeLayer() {
    const links = viewport.querySelector('.studio-diagram-links');
    const box = links?.getAttribute('viewBox');
    if (box && layer.getAttribute('viewBox') !== box) layer.setAttribute('viewBox', box);
  }

  /**
   * The words under each card, in the band its row keeps below it (diagram-surface-layout.mjs), one line a card, so they
   * never lie on a card's name or on each other: `${card} → [words]`.
   */
  function bandWords(byCard) {
    for (const [card, words] of byCard) {
      const box = geometry.cards.get(card);
      if (!box || !words.length) continue;
      // The line may reach into the gap after the card, never under the next card: the words that do not fit are left
      // out, last first (they are in order of weight; the stage's text alternative says them all).
      const room = box.width + BAND_REACH;
      const line = text(box.x, box.y + box.height + BAND_BASELINE, words.join(' · '), 'studio-flow-label');
      for (let kept = words.length - 1; kept > 0 && line.getComputedTextLength() > room; kept -= 1) {
        line.textContent = words.slice(0, kept).join(' · ');
      }
      if (line.getComputedTextLength() > room) line.remove();
    }
  }
  /** The page's lasting words under a card: its traces (counts the game made), then its labels. */
  const addLasting = (byCard, labels) => {
    for (const [instance, words] of timeline.traces ?? new Map()) for (const line of words) addWord(byCard, stage().cardOf(instance), line);
    for (const [instance, words] of labels) addWord(byCard, stage().cardOf(instance), words);
  };
  /** Lines that are not pipes (the page's `bypass`): up from the reader's source, along above the top row, down to it. */
  function drawBypass() {
    let data = '';
    const lines = stage().bypass?.() ?? [];
    const tops = [...geometry.cards.values()].map(box => box.y);
    const lane = Math.min(...tops) - 18;
    for (const line of lines) {
      const from = geometry.cards.get(stage().cardOf(line.from));
      const to = geometry.cards.get(stage().cardOf(line.to));
      if (!from || !to) continue;
      const [x0, x1] = [from.x + from.width / 2, to.x + to.width / 2];
      data += `M${x0} ${from.y}V${lane}H${x1}V${to.y}`;
      if (line.label) text(Math.min(x0, x1) + 6, lane - 5, line.label, 'studio-flow-label');
    }
    bypassLines.setAttribute('d', data);
  }
  const addWord = (byCard, card, words) => {
    if (!card || !words) return;
    if (!byCard.has(card)) byCard.set(card, []);
    byCard.get(card).push(words);
  };

  function text(x, y, words, className) {
    const element = svg(document, 'text', { x, y, class: className });
    element.textContent = words;
    texts.append(element);
    return element;
  }

  /** The route of a connection as drawn now, by its id. */
  function routeFor(connection) {
    const edge = stage().edgeOf(connection);
    return edge ? geometry.routes.get(edge) ?? null : null;
  }

  function drawMoving() {
    // At most DENSEST items to a span of pipe, so dots stand apart (a busier pipe is thinned, and the legend says so).
    const drawnFrame = flowFrame(timeline, clock, { pipeMs: crossing, spans: geometry.spans, densest: DENSEST });
    onPipes = Object.fromEntries([...drawnFrame.pipes].map(([connection, items]) => [connection, items.length]));
    const data = Object.fromEntries(shapes.map(shape => [shape, '']));
    // Every dot of this frame stands apart from the others: one that would touch a dot already drawn (two items a few
    // milliseconds apart, a queue meeting its pipe) is drawn once.
    const placed = [];
    const dot = (shape, x, y) => {
      if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 2 * DOT + 1)) return;
      placed.push([x, y]);
      data[shape] += itemPath(shape, x, y);
    };
    let trackData = '';
    let ringData = '';
    texts.replaceChildren();
    for (const [connection, items] of drawnFrame.pipes) {
      const route = routeFor(connection);
      if (!route) continue;
      for (const item of items) {
        const point = along(route, item.at);
        // Beside the line, on the left of its direction of travel (above a pipe that runs right).
        dot(item.mark ?? 'plain', point.x + point.dy * SIDE, point.y - point.dx * SIDE);
      }
    }
    const queued = new Map();
    const band = new Map();
    for (const [instance, state] of drawnFrame.cards) {
      const card = stage().cardOf(instance);
      if (!card) continue;
      queued.set(card, (queued.get(card) ?? 0) + state.queued);
    }
    // An item in service is inside its card: it is not drawn there (a dot under a card read as a stray mark). It appears
    // on the card's outgoing pipe when its service ends, so a slow box still shows as a gap after it.
    for (const [card, count] of queued) {
      if (!count) continue;
      const route = stage().incomingRoute(card, geometry);
      const box = geometry.cards.get(card);
      if (!route || !box) continue;
      const room = Math.max(1, Math.floor(route.length / QUEUE_STEP) - 1);
      for (let index = 0; index < Math.min(count, room); index += 1) {
        const point = along(route, 1 - (index + 1) * QUEUE_STEP / route.length);
        dot('plain', point.x + point.dy * SIDE, point.y - point.dx * SIDE);
      }
      if (count > 1) addWord(band, card, `${count} waiting`);
    }
    // The page's lasting counts come before a passing hold, which the ring at the port shows as well.
    for (const [instance, words] of timeline.traces ?? new Map()) for (const line of words) addWord(band, stage().cardOf(instance), line);
    for (const hold of drawnFrame.holds) {
      const card = stage().cardOf(hold.instance);
      const box = card && geometry.cards.get(card);
      if (!box) continue;
      const port = stage().portPoint(card, hold.port, geometry) ?? { x: box.x, y: box.y + box.height / 2 };
      ringData += circle(port.x, port.y, 9);
      addWord(band, card, 'holding');
    }
    for (const [instance, words] of drawnFrame.labels) addWord(band, stage().cardOf(instance), words);
    bandWords(band);
    drawBypass();
    for (const shape of shapes) paths[shape].setAttribute('d', data[shape]);
    tracks.setAttribute('d', trackData);
    holdRings.setAttribute('d', ringData);
    return drawnFrame.thinned;
  }

  function drawStill() {
    const summary = flowSummary(timeline);
    for (const shape of shapes) paths[shape].setAttribute('d', '');
    holdRings.setAttribute('d', '');
    let trackData = '';
    texts.replaceChildren();
    // Under each card: its longest queue, the page's lasting words, then the rate of each pipe that brings it items.
    const band = new Map();
    addLasting(band, timeline.labels);
    for (const [connection, rate] of summary.pipes) {
      if (!routeFor(connection)) continue;
      addWord(band, stage().receiverOf(connection), `${rate}/s`);
    }
    const longest = new Map();
    for (const [instance, { longestQueue }] of summary.cards) {
      const card = stage().cardOf(instance);
      if (card) longest.set(card, Math.max(longest.get(card) ?? 0, longestQueue));
    }
    for (const [card, count] of longest) {
      const box = geometry.cards.get(card);
      if (!box || count < 2) continue;
      const width = Math.min(box.width - 8, 4 + count * 2);
      trackData += `M${box.x + 4} ${box.y + box.height + 4}h${width}`;
      (band.get(card) ?? band.set(card, []).get(card)).unshift(`${count} waiting`);
    }
    bandWords(band);
    drawBypass();
    tracks.setAttribute('d', trackData);
    return new Map();
  }

  const thinText = lines => {
    const span = document.createElement('span');
    span.className = 'sr-only';
    span.textContent = ` ${lines.join(' ')}`;
    return span;
  };
  function renderLegend(thinned) {
    legend.hidden = !timeline || !active;
    const thin = [...thinned].map(([connection, step]) => `${stage().pipeName(connection)}: one dot for ${step} items.`);
    // A page that keeps the clock itself (pipeline.clock 'page') has its own pace and Play: the legend alone here.
    const pageClock = Boolean(stage().pageClock?.());
    const pace = pageClock ? '' : still() ? 'Still: items a second, longest queues.' : `${slow} times slower than real time.`;
    // One short line in the bar; which pipes are thinned, and by how much, is said in full to screen readers.
    // Each mark the page laid over the run is named, with its shape, so no mark on a pipe goes unexplained.
    const kinds = new Set([...(timeline?.marks?.values?.() ?? [])].flat().map(mark => mark.mark));
    const marks = MARK_WORDS.filter(([kind]) => kinds.has(kind))
      .map(([kind, shape, words]) => `${shape} ${stage().markWords?.(kind) ?? words}`);
    const run = stage().runLegend?.() ?? [];
    const words = [pace, thin.length ? 'A busy pipe: one dot for several items.' : '', marks.length ? `${marks.join(', ')}.` : '',
      run.length ? `${run.join(', ')}.` : ''].filter(Boolean).join(' ');
    legendText.replaceChildren(words, ...(thin.length ? [thinText(thin)] : []));
    legend.hidden ||= pageClock && !legendText.textContent.trim();
    pause.hidden = still() || pageClock;
    pause.textContent = paused ? 'Play motion' : 'Pause motion';
    pause.setAttribute('aria-pressed', String(paused));
  }

  function draw() {
    if (!timeline || !active) {
      for (const shape of shapes) paths[shape].setAttribute('d', '');
      tracks.setAttribute('d', '');
      holdRings.setAttribute('d', '');
      texts.replaceChildren();
      renderLegend(new Map());
      return;
    }
    geometry ??= readGeometry();
    placeLayer();
    stage().showState?.(timeline, clock);
    renderLegend(still() ? drawStill() : drawMoving());
  }

  function tick(now) {
    frame = 0;
    if (!moving()) return;
    if (last !== null) {
      const next = clock + (now - last) * speed / slow;
      // A replay played from its start stops at its end, so the page sees it finish; the stage's own loop starts again.
      if (once && next >= timeline.windowMs) {
        clock = timeline.windowMs;
        once = false;
        last = null;
        draw();
        hear(now, true);
        return;
      }
      clock = next % timeline.windowMs;
    }
    last = now;
    draw();
    hear(now);
    frame = window.requestAnimationFrame(tick);
  }

  function play() {
    if (frame || !moving()) return;
    last = null;
    frame = window.requestAnimationFrame(tick);
  }

  function stop() {
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
  }

  function refreshNote() {
    note.textContent = timeline ? stage().describe(flowSummary(timeline), { slow, still: still() }) : '';
  }

  // The surface lays the diagram out again on its own (a card that grew, the fonts loading): a moved line or card makes
  // the geometry read anew.
  const moved = new window.MutationObserver(records => {
    if (records.every(record => layer.contains(record.target))) return;
    geometry = null;
    if (timeline && !moving()) draw();
  });
  moved.observe(viewport, { subtree: true, attributes: true, attributeFilter: ['d', 'style'] });

  pause.addEventListener('click', () => {
    paused = !paused;
    if (paused) stop();
    draw();
    play();
  });
  reduced.addEventListener('change', () => { stop(); draw(); play(); refreshNote(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else play(); });
  draw();

  return {
    /** Draw `indexed` (flow-timeline.mjs `indexTimeline`, with any annotations); `restart` starts the clock at 0. */
    setTimeline(indexed, { restart = false, from = source } = {}) {
      timeline = indexed;
      crossing = indexed ? steadyCrossing(indexed, pipeMs) : pipeMs;
      source = from;
      if (restart || clock >= (indexed?.windowMs ?? 0)) clock = 0;
      // A held moment stays through a new run or a new design.
      if (held !== null) clock = held;
      refreshNote();
      draw();
      play();
    },
    /** The diagram was drawn again: read its routes and cards anew. */
    geometryChanged() {
      geometry = null;
      if (timeline && !moving()) draw();
    },
    /** The drawn routes by edge id (drawing coordinates), for finding the pipe under a drop. */
    routes() {
      geometry ??= readGeometry();
      return geometry.routes;
    },
    /** Show the flow (the stage is drawn) or hide it (another view is). */
    setActive(on) {
      if (active === on) return;
      active = on;
      layer.classList.toggle('is-hidden', !on);
      stop();
      draw();
      play();
    },
    setStill(on) {
      pageStill = on;
      stop();
      draw();
      play();
      refreshNote();
    },
    state: () => ({
      clockMs: clock, durationMs: timeline?.windowMs ?? 0, slow, pipeMs: crossing, source, speed, held,
      progress: timeline ? Math.min(1, clock / timeline.windowMs) : 0, playing: once, onPipes,
      motion: !timeline ? 'none' : still() ? 'still' : held !== null ? 'held' : paused ? 'paused' : 'moving', summary: note.textContent,
    }),
    /**
     * Play the run from `from` (model ms) to its end at `speed` times the stage's pace, then stand at the end. Paused by
     * the student, it stands at `from` until they press Play.
     */
    play({ from = 0, speed: pace = 1 } = {}) {
      speed = pace > 0 ? pace : 1;
      clock = Math.max(0, Math.min(from, timeline?.windowMs ?? 0));
      once = true;
      held = null;
      // The student's Pause holds through a replay (WCAG 2.2.2): the replay starts at its start and waits for Play.
      stop();
      draw();
      play();
    },
    /** Draw the frame at model time `clockMs` now (tests, and a page that wants a moment). */
    showAt(clockMs) {
      clock = clockMs;
      draw();
    },
    /**
     * Stand the stage still at model time `ms` until the page plays (play) or lets go (`null`, the motion goes on from
     * there). The page hears the moment as a clock event.
     */
    holdAt(ms) {
      stop();
      if (ms === null) {
        held = null;
        play();
        return;
      }
      held = Math.max(0, Math.min(ms, timeline?.windowMs ?? ms));
      clock = held;
      draw();
      hear(window.performance.now(), true);
    },
  };
}
