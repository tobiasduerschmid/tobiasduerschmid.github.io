import { detourPoints, facingDistance } from './diagram-detour.mjs';
import { layoutDeploymentContents, outerFirst } from './diagram-surface-containment.mjs';

const diagramMargin = 24;
const columnGap = 112;
const rowGap = 30;
const hostGap = 50;
export const diagramCoordinateLimit = 100000;

export function diagramPosition(geometry, point) {
  const { x, y } = geometry.snap(point);
  const withinDrawingRange = value => Math.max(-diagramCoordinateLimit, Math.min(diagramCoordinateLimit, value));
  return { x: withinDrawingRange(x), y: withinDrawingRange(y) };
}

/**
 * Where each card is drawn. With `grid` (the snap grid, geometry.SNAP_GRID), every card the layout places, every card
 * it moves down to keep it clear, and every saved position it shows sits on a crossing of that grid: the only places
 * a drag or a Move button can put a card. A card shown between grid lines could never be moved back into line with
 * it. Placed and pushed cards go to the next grid line, so their gaps are never smaller than without the grid.
 */
export function diagramBoxes(cards, positions = {}, { gap = columnGap, deviceGap = hostGap, balance = false, topInset = 0, grid, stageRowGap } = {}) {
  const ahead = value => (grid ? Math.ceil(value / grid - 1e-9) * grid : value);
  if (cards.some(item => !item.parent && item.node.row !== undefined)) return rowBoxes(cards, { gap, ahead, stageRowGap });
  const nearest = value => (grid ? Math.round(value / grid) * grid : value);
  const contents = layoutDeploymentContents(cards, positions);
  // Cards in a band (the event type hierarchy) are placed under the columns, after them.
  const banded = cards.filter(item => !item.parent && item.node.band);
  const standalone = cards.filter(item => !item.parent && !item.node.band);
  const columns = new Map();
  const heights = new Map();
  const boxes = new Map();
  const hosts = standalone.filter(item => item.contents);
  const firstHostColumn = standalone.some(item => !item.contents) ? 1 : 0;
  const hostColumns = new Map(hosts.map(({ node }, index) => [node.id, firstHostColumn + index]));
  const columnOf = (node, index) => hostColumns.get(node.id) ?? node.column ?? index % 3;
  standalone.forEach(({ node, card }, index) => {
    const column = columnOf(node, index);
    columns.set(column, Math.max(columns.get(column) ?? 0, card.offsetWidth));
    heights.set(column, (heights.get(column) ?? 0) + card.offsetHeight + rowGap);
  });
  const columnsX = new Map();
  const columnsY = new Map();
  const tallest = Math.max(0, ...heights.values());
  let x = ahead(diagramMargin);
  for (const column of [...columns.keys()].sort((left, right) => left - right)) {
    columnsX.set(column, x);
    columnsY.set(column, ahead(diagramMargin + topInset + (balance ? Math.min(170, (tallest - heights.get(column)) / 2) : 0)));
    x = ahead(x + columns.get(column) + (hosts.length ? deviceGap : gap));
  }
  const rowsOf = new Map();
  standalone.forEach((item, index) => {
    const { node, card } = item;
    const column = columnOf(node, index);
    const y = columnsY.get(column);
    const saved = Object.hasOwn(positions, node.id) ? positions[node.id] : null;
    const shown = saved && { ...saved, x: nearest(saved.x), y: nearest(saved.y) };
    const box = { x: columnsX.get(column), y, ...shown, width: card.offsetWidth, height: card.offsetHeight };
    boxes.set(node.id, box);
    rowsOf.set(box, rowsHeight(item));
    columnsY.set(column, ahead(y + card.offsetHeight + rowGap));
  });
  if (banded.length) {
    const columnsBottom = Math.max(diagramMargin + topInset - rowGap, ...[...boxes.values()].map(box => box.y + box.height));
    const band = layeredBand(banded.map(({ node, card }) => ({ id: node.id, band: node.band, width: card.offsetWidth, height: card.offsetHeight })),
      { x: ahead(diagramMargin), y: ahead(columnsBottom + bandGap) }, ahead);
    for (const item of banded) {
      const saved = Object.hasOwn(positions, item.node.id) ? positions[item.node.id] : null;
      const box = { ...band.get(item.node.id), ...(saved && { x: nearest(saved.x), y: nearest(saved.y) }) };
      boxes.set(item.node.id, box);
      rowsOf.set(box, rowsHeight(item));
    }
  }
  keepCardsApart(boxes, rowsOf, ahead);
  for (const { node, parent } of outerFirst(cards)) {
    if (!parent) continue;
    const local = contents.get(node.id);
    const outer = boxes.get(parent.node.id);
    boxes.set(node.id, {
      ...local,
      x: outer.x + parent.card.clientLeft + local.x,
      y: outer.y + parent.card.clientTop + local.y,
      local: { x: local.x, y: local.y },
    });
  }
  return boxes;
}

/**
 * The room between two rows of a pipeline: a joining pipe turns there, and the moving stage writes a line of words under
 * each card (its queue, its hold, the page's label; diagram-flow.mjs), which must not reach the row below.
 */
const pipelineRowGap = 30;

/**
 * A pipeline's cards in rows and columns (pipeline-graph.mjs gives each its `row` and `column`): a column as wide as its
 * widest card, a row as tall as its tallest, `gap` between columns, the cards of a row centred on one line, where a
 * filter's ports are (half way down its sides), so the pipes along a row run straight. In a row where most cards carry a
 * caption (`node.note`), every card is made as tall as the row (its `min-block-size`, a measured value), so the row reads
 * as one band. Saved positions do not apply: the rows are the layout.
 */
/** The extra room before a column that a pipe rises into from another row: the rising line stands clear of both cards. */
const risingGap = 24;

function rowBoxes(cards, { gap, ahead, stageRowGap = pipelineRowGap }) {
  const standalone = cards.filter(item => !item.parent);
  const widths = new Map();
  const heights = new Map();
  // The cards of a row are one height (the tallest's): measured at their own height first.
  for (const { card } of standalone) card.style.removeProperty('min-block-size');
  for (const { node, card } of standalone) {
    widths.set(node.column, Math.max(widths.get(node.column) ?? 0, card.offsetWidth));
    // A card spanning rows (pipeline-connectors.mjs `rowSpan`) does not set a row's height; the rows set its place.
    if (!node.rowSpan) heights.set(node.row, Math.max(heights.get(node.row) ?? 0, card.offsetHeight));
  }
  for (const { node } of standalone) {
    if (!node.rowSpan) continue;
    for (let row = node.rowSpan[0]; row <= node.rowSpan[1]; row += 1) if (!heights.has(row)) heights.set(row, 0);
  }
  // A column a pipe rises into from another row (pipeline-graph.mjs `riseBefore`) has a wider gap before it.
  const risen = new Set(standalone.filter(({ node }) => node.riseBefore).map(({ node }) => node.column));
  const starts = (sizes, space, extraBefore = () => 0) => {
    const at = new Map();
    let next = ahead(diagramMargin);
    for (const key of [...sizes.keys()].sort((left, right) => left - right)) {
      if (at.size) next = ahead(next + extraBefore(key));
      at.set(key, next);
      next = ahead(next + sizes.get(key) + space);
    }
    return at;
  };
  // A row of captioned cards (most of its cards carry a note: what each box does) reads as one band, every card as tall
  // as its tallest; a row with a caption here and there keeps each card its own height, so one tall card does not
  // make the whole row, and the fit, taller.
  const captioned = new Map();
  for (const { node } of standalone) {
    const [notes, all] = captioned.get(node.row) ?? [0, 0];
    captioned.set(node.row, [notes + (node.note ? 1 : 0), all + 1]);
  }
  const banded = row => { const [notes, all] = captioned.get(row); return notes * 2 > all; };
  for (const { node, card } of standalone) if (banded(node.row)) card.style.setProperty('min-block-size', `${heights.get(node.row)}px`);
  const xs = starts(widths, gap, column => (risen.has(column) ? risingGap : 0));
  const ys = starts(heights, stageRowGap);
  return new Map(standalone.map(({ node, card }) => {
    if (node.rowSpan) {
      // A spanning card stands over its rows: the bus fills them (its height a measured value), a sender is centred.
      const top = ys.get(node.rowSpan[0]);
      const bottom = ys.get(node.rowSpan[1]) + heights.get(node.rowSpan[1]);
      if (node.spanFill) card.style.setProperty('min-block-size', `${Math.max(card.offsetHeight, bottom - top)}px`);
      const height = card.offsetHeight;
      return [node.id, { x: xs.get(node.column), y: node.spanFill ? top : top + (bottom - top - height) / 2, width: card.offsetWidth, height }];
    }
    return [node.id, {
      x: xs.get(node.column), y: ys.get(node.row) + (heights.get(node.row) - card.offsetHeight) / 2, width: card.offsetWidth, height: card.offsetHeight,
    }];
  }));
}

/** The room between the columns and the band, and between the band's layers, where generalizations run. */
const bandGap = 48;
const layerGap = 56;
const bandColumnGap = 40;

/**
 * A layered drawing of a hierarchy (after Sugiyama: layers, then an order within each layer, then x): each item's `band`
 * holds its `layer` and the ids of its `parents`, which lie in layers above it. The first layer keeps the items' own
 * order, left to right. Each later layer is ordered by the mean centre of each item's parents, which leaves no crossing
 * where the order allows one, and is placed as close under those centres as the items' widths allow: neighbours that
 * would overlap form a block centred on what its members want, so a parent's children spread evenly beneath it and an
 * only child sits straight below. Returns each item's box; the band starts at `origin`, its top-left corner.
 */
export function layeredBand(items, origin, ahead = value => value) {
  const boxes = new Map();
  const centre = id => boxes.get(id).x + boxes.get(id).width / 2;
  const layers = [...new Set(items.map(item => item.band.layer))].sort((a, b) => a - b);
  let y = origin.y;
  for (const layer of layers) {
    const members = items.filter(item => item.band.layer === layer);
    const parentsOf = item => item.band.parents.filter(parent => boxes.has(parent));
    // Where an item's centre wants to be: under its parents' mean centre; an item without parents placed has no wish.
    const wish = item => (parentsOf(item).length
      ? parentsOf(item).reduce((sum, parent) => sum + centre(parent), 0) / parentsOf(item).length : null);
    const ordered = [...members].sort((left, right) =>
      (wish(left) ?? -Infinity) - (wish(right) ?? -Infinity) || items.indexOf(left) - items.indexOf(right));
    for (const [item, x] of spread(ordered, wish, origin.x, ahead)) boxes.set(item.id, { x, y, width: item.width, height: item.height });
    y = ahead(y + Math.max(...members.map(item => item.height)) + layerGap);
  }
  // A layer wider than the one above it may reach left of the band's start: the whole band moves right instead, so
  // every layer keeps its place under its parents.
  const shift = origin.x - Math.min(...[...boxes.values()].map(box => box.x));
  if (shift > 0) for (const box of boxes.values()) box.x += shift;
  return boxes;
}

/**
 * The x of each of `ordered`, kept in that order, at least `bandColumnGap` apart and not left of `left`: every item as
 * near its wished centre as its neighbours allow (items without a wish line up from the left). Overlapping neighbours
 * merge into a block placed at the mean of its members' wishes, the least total distance from them.
 */
function spread(ordered, wish, left, ahead) {
  // Items without a wish (the first layer) line up from `left`; the others may go left of it (see layeredBand).
  const floor = ordered.every(item => wish(item) === null) ? left : -Infinity;
  const blocks = [];
  for (const item of ordered) {
    const wanted = wish(item);
    let block = { items: [item], width: item.width, sum: wanted === null ? null : wanted - item.width / 2, count: 1 };
    const start = candidate => (candidate.sum === null ? -Infinity : candidate.sum / candidate.count);
    const end = candidate => start(candidate) + candidate.width;
    while (blocks.length && (block.sum === null || end(blocks.at(-1)) + bandColumnGap > start(block))) {
      const previous = blocks.pop();
      // Each member's wish counts as a wish for the block's start, less its offset within the block.
      const offset = previous.width + bandColumnGap;
      const wishes = [previous.sum, block.sum === null ? null : block.sum - offset * block.count].filter(value => value !== null);
      const counts = (previous.sum === null ? 0 : previous.count) + (block.sum === null ? 0 : block.count);
      block = {
        items: [...previous.items, ...block.items], width: previous.width + bandColumnGap + block.width,
        sum: wishes.length ? wishes.reduce((total, value) => total + value, 0) : null, count: counts || 1,
      };
      if (block.sum === null) break;
    }
    blocks.push(block);
  }
  const placed = new Map();
  let free = floor;
  for (const block of blocks) {
    let x = block.sum === null ? free : Math.max(free, block.sum / block.count);
    for (const item of block.items) {
      x = ahead(Math.max(x, free));
      placed.set(item, x);
      free = x + item.width + bandColumnGap;
      x = free;
    }
  }
  return placed;
}

/**
 * The height a card's overlay or tactic rows and its annotation lines (stereotype, tagged values) add, measured in the page; a test
 * may state the rows' height directly.
 */
function rowsHeight(item) {
  const stereotype = (item.annotations ?? []).reduce((sum, line) => sum + line.offsetHeight, 0);
  if (item.rowsHeight !== undefined) return item.rowsHeight + stereotype;
  const rows = item.overlay;
  if (!rows) return stereotype;
  return stereotype + rows.offsetHeight + parseFloat(rows.ownerDocument.defaultView.getComputedStyle(rows).marginBlockStart || 0);
}

/**
 * Rows and annotation lines make a card taller than it was when its neighbours were placed. Top to bottom
 * by saved position, a card that overlaps an earlier card as displayed moves down to sit one row gap below it, when
 * the two were clear of each other where they were saved or either shows rows (a student who drops a card where
 * the rows make it look free cannot see the saved positions). Cards saved on top of each other with no rows stay as
 * they are, as a drop on a card leaves them, and the saved positions never change.
 */
function keepCardsApart(boxes, rowsOf, ahead = value => value) {
  const placed = [];
  const savedBottom = new Map();
  for (const box of [...boxes.values()].sort((left, right) => left.y - right.y || left.x - right.x)) {
    const savedTop = box.y;
    savedBottom.set(box, box.y + box.height - rowsOf.get(box));
    const separate = above => savedTop >= savedBottom.get(above) || rowsOf.get(above) > 0 || rowsOf.get(box) > 0;
    const covering = () => placed.find(above => box.x < above.x + above.width && above.x < box.x + box.width &&
      separate(above) && box.y < above.y + above.height && above.y < box.y + box.height);
    for (let above = covering(); above; above = covering()) box.y = ahead(above.y + above.height + rowGap);
    placed.push(box);
  }
}

/**
 * Saved positions sit on the layout grid, but a port's height on its card follows the card's text, so ports on
 * different kinds of card rarely meet on one grid line. For display only, a card whose wire to a card left of it
 * misses that card's port by at most `tolerance` (half a grid step, the most the grid can leave) moves by the
 * difference, so the wire runs straight. Cards are taken left to right, and each moves at most once, toward a card
 * already taken, so a chain lines up end to end and a cycle cannot move a card twice. A card that already meets one
 * neighbour stays, and `fixed` cards (those holding other cards) never move.
 *
 * `wires` hold each end's card and port height: `{ from: { node, y }, to: { node, y } }`. Returns each moved card's
 * vertical shift.
 */
export function portAlignmentShifts(boxes, wires, { tolerance, fixed = new Set() }) {
  const shifts = new Map();
  const taken = new Set();
  const order = [...boxes].sort(([leftId, left], [rightId, right]) =>
    left.x - right.x || left.y - right.y || (leftId < rightId ? -1 : leftId > rightId ? 1 : 0));
  for (const [id] of order) {
    if (!fixed.has(id)) {
      const misses = wires.flatMap(({ from, to }) => {
        const [own, other] = from.node === id ? [from, to] : to.node === id ? [to, from] : [];
        return own && other.node !== id && taken.has(other.node) ? [other.y + (shifts.get(other.node) ?? 0) - own.y] : [];
      });
      const nearest = misses.reduce((best, miss) => (best === undefined || Math.abs(miss) < Math.abs(best) ? miss : best), undefined);
      if (nearest !== undefined && Math.abs(nearest) > 1e-6 && Math.abs(nearest) <= tolerance) shifts.set(id, nearest);
    }
    taken.add(id);
  }
  return shifts;
}

export function diagramBounds(geometry, boxes) {
  const list = [...boxes];
  return list.length ? list.reduce(geometry.unionBox) : { x: 0, y: 0, width: 0, height: 0 };
}

export function diagramPlacement(geometry, boxes, point, viewport) {
  if (!boxes.size) return diagramPosition(geometry, point);
  const occupied = [...boxes.values()];
  const width = Math.max(...occupied.map(box => box.width));
  const height = Math.max(...occupied.map(box => box.height));
  const alternatives = [point, ...occupied.flatMap(box => [
    { x: box.x + box.width + columnGap, y: box.y },
    { x: box.x - width - columnGap, y: box.y },
    { x: box.x, y: box.y + box.height + rowGap },
    { x: box.x, y: box.y - height - rowGap },
  ])];
  const clipping = ({ x, y }) => viewport ?
    Math.max(viewport.x - x, 0, x + width - viewport.x - viewport.width) +
    Math.max(viewport.y - y, 0, y + height - viewport.y - viewport.height) : 0;
  const available = alternatives.map(candidate => diagramPosition(geometry, candidate))
    .filter(candidate => occupied.every(box => !geometry.overlaps({ ...candidate, width, height }, box)))
    .sort((left, right) => clipping(left) - clipping(right) ||
      Math.hypot(left.x - point.x, left.y - point.y) - Math.hypot(right.x - point.x, right.y - point.y));
  return available[0] ?? diagramPosition(geometry, geometry.freePlaceRightOf(occupied));
}

function coordinate(value) { return Math.round(value * 100) / 100; }

function coordinates(point) { return `${coordinate(point.x)} ${coordinate(point.y)}`; }

/** Sketch the element's silhouette before it has an authored position. */
export function diagramPlacementOutline({ x, y }, { notation, width, height, eventDirection }) {
  const right = x + width;
  const bottom = y + height;
  if (notation === 'device' || notation === 'host-role') {
    const depth = 10;
    return `M${x} ${y} l${depth} ${-depth} h${width} V${bottom - depth} l${-depth} ${depth} H${x} Z M${x} ${y} H${right} l${depth} ${-depth} M${right} ${y} V${bottom}`;
  }
  if (notation === 'state' || notation === 'action') {
    const corner = 12;
    return `M${x + corner} ${y} H${right - corner} Q${right} ${y} ${right} ${y + corner}
      V${bottom - corner} Q${right} ${bottom} ${right - corner} ${bottom}
      H${x + corner} Q${x} ${bottom} ${x} ${bottom - corner} V${y + corner} Q${x} ${y} ${x + corner} ${y} Z`;
  }
  if (notation === 'event') {
    const tip = 14;
    const yMiddle = y + height / 2;
    return eventDirection === 'receive'
      ? `M${x} ${y} H${right} V${bottom} H${x} L${x + tip} ${yMiddle} Z`
      : `M${x} ${y} H${right - tip} L${right} ${yMiddle} L${right - tip} ${bottom} H${x} Z`;
  }
  return `M${x} ${y} H${right} V${bottom} H${x} Z`;
}

function orthogonalRoute(points) {
  const segments = [];
  let path = `M${coordinates(points[0])}`;
  for (let i = 1; i < points.length; i++) {
    const start = points[i - 1];
    const end = points[i];
    if (start.x === end.x && start.y === end.y) continue;
    const horizontal = start.y === end.y;
    path += horizontal ? ` H${coordinate(end.x)}` : ` V${coordinate(end.y)}`;
    segments.push({
      start, end, horizontal,
      x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
      width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y),
    });
  }
  return { path, segments };
}

/**
 * The line through `points` (orthogonal) without the places where it runs past its turn and comes back: where a stretch is
 * followed, one turn later, by a stretch back the other way along the same axis, the turn moves to where it came back to.
 * The line then stays between the two ends of the stretch it shortened, so it keeps clear of whatever it was clear of.
 */
export function diagramStraightened(points) {
  const axis = (a, b) => (Math.abs(a.y - b.y) < .01 ? 'x' : 'y');
  const merged = list => list.filter((point, index) => index === 0 || Math.abs(point.x - list[index - 1].x) > .01 || Math.abs(point.y - list[index - 1].y) > .01)
    .filter((point, index, all) => index === 0 || index === all.length - 1 || axis(all[index - 1], point) !== axis(point, all[index + 1]));
  let list = merged(points.map(point => ({ x: point.x, y: point.y })));
  for (let changed = true; changed;) {
    changed = false;
    for (let index = 0; index + 3 < list.length; index += 1) {
      const [a, b, c, d] = list.slice(index, index + 4);
      const along = axis(a, b);
      if (axis(c, d) !== along || axis(b, c) === along) continue;
      if (Math.sign(b[along] - a[along]) === Math.sign(d[along] - c[along])) continue;
      // Back past where it came from would need a turn the other way: leave that line as it is.
      if (Math.sign(d[along] - a[along]) !== Math.sign(b[along] - a[along])) continue;
      list[index + 1] = { ...b, [along]: d[along] };
      list[index + 2] = { ...c, [along]: d[along] };
      list = merged(list);
      changed = true;
      break;
    }
  }
  return orthogonalRoute(list);
}

function segmentCrossesBox(segment, box, clearance = 0) {
  return segment.x < box.x + box.width + clearance && segment.x + segment.width > box.x - clearance &&
    segment.y < box.y + box.height + clearance && segment.y + segment.height > box.y - clearance;
}

/** Whether a line runs right to left: out of its source card's left side and into its target card's right side. */
function runsLeftward(source, target, sourceBox, targetBox) {
  return Boolean(sourceBox && targetBox) && source.x <= sourceBox.x && target.x >= targetBox.x + targetBox.width;
}

/**
 * The line between two ports that face each other: straight when they share a row, else with one elbow channel between
 * them. Null when the ports do not face each other with room for a channel, when other cards (`obstacles`) stand in
 * every channel tried, or for a second line between the same two cards (`offset`), which the first would cover.
 */
export function diagramDirectRoute(source, target, sourceBox, targetBox, { offset = 0, laneShift = 0, obstacles = [], firstElbow = .5 } = {}) {
  const span = target.x - source.x;
  const clear = route => route.segments.every(segment => obstacles.every(box => !segmentCrossesBox(segment, box, 6)));
  // Ends that face each other right to left route like left to right.
  if ((runsLeftward(source, target, sourceBox, targetBox) ? -span : span) < facingDistance || offset) return null;
  // Measured ports carry sub-pixel noise; ends less than half a unit apart are one row.
  if (Math.abs(source.y - target.y) < .5) {
    const route = orthogonalRoute([source, { x: target.x, y: source.y }]);
    if (clear(route)) return route;
  }
  const [low, high] = [Math.min(source.x, target.x) + 16, Math.max(source.x, target.x) - 16];
  // The channel half way, then a third of the way from either end, then right beside either end: a line that rises
  // to a card past another (a pipeline's branch joining the row above) turns in the last gap before its target.
  for (const ratio of [firstElbow, .32, .68, 1, 0]) {
    const x = Math.max(low, Math.min(high, source.x + span * ratio + laneShift));
    const route = orthogonalRoute([source, { x, y: source.y }, { x, y: target.y }, target]);
    if (clear(route)) return route;
  }
  return null;
}

/** The way round the cards for a line that cannot run directly (detourPoints), clear of the lines already `drawn` where it can be. */
export function diagramDetour(source, target, sourceBox, targetBox, { offset = 0, obstacles = [], drawn = [], lanes, patience } = {}) {
  // Ways round are looked for left to right: for a line that runs right to left, in a mirror.
  const mirrored = runsLeftward(source, target, sourceBox, targetBox);
  const seen = ({ width = 0, height = 0, ...rest }) => ({ ...rest, width, height, x: mirrored ? -(rest.x + width) : rest.x });
  // A line on its way to the pointer ends at no card: a card without a size stands for it.
  const points = detourPoints(seen(source), seen(target), {
    from: seen(sourceBox ?? source), to: seen(targetBox ?? target), others: obstacles.map(seen), drawn: drawn.map(seen), offset, patience,
    ...(!mirrored && { lanes }),
  });
  return orthogonalRoute(points.map(seen));
}

/** The line from `source` to `target`, ports on the right side of one card and the left side of another. */
export function diagramRoute(source, target, sourceBox, targetBox, options = {}) {
  return diagramDirectRoute(source, target, sourceBox, targetBox, options) ?? diagramDetour(source, target, sourceBox, targetBox, options);
}

/**
 * Where each upward line (a generalization) meets its cards: on its child's top edge and its parent's bottom edge. A card
 * with one such line on a side meets it in the middle of that side; one with several spreads them evenly along it, in
 * the order of the cards at their other ends, left to right, so each line has its own triangle and no two cross at the
 * card. `lines` are `{ id, from, to }` with node ids; returns each line's `{ from, to }` points.
 */
export function upwardLineEnds(lines, boxes) {
  const centre = id => boxes.get(id).x + boxes.get(id).width / 2;
  const ends = new Map(lines.map(line => [line.id, {}]));
  const spreadAlong = (side, own, other) => {
    const byCard = new Map();
    for (const line of lines) byCard.set(line[own], [...byCard.get(line[own]) ?? [], line]);
    for (const [id, attached] of byCard) {
      const box = boxes.get(id);
      const sorted = [...attached].sort((a, b) => centre(a[other]) - centre(b[other]));
      sorted.forEach((line, index) => {
        ends.get(line.id)[own] = {
          x: box.x + box.width * (index + 1) / (sorted.length + 1),
          y: side === 'top' ? box.y : box.y + box.height,
        };
      });
    }
  };
  spreadAlong('top', 'from', 'to');
  spreadAlong('bottom', 'to', 'from');
  return ends;
}

/** Whether the straight segment from `a` to `b` passes through `box`, grown by `clearance` (Liang–Barsky clipping). */
function lineCrossesBox(a, b, box, clearance = 0) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let low = 0;
  let high = 1;
  const edges = [[-dx, a.x - (box.x - clearance)], [dx, box.x + box.width + clearance - a.x],
    [-dy, a.y - (box.y - clearance)], [dy, box.y + box.height + clearance - a.y]];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) low = Math.max(low, t);
      else high = Math.min(high, t);
      if (low > high) return false;
    }
  }
  return true;
}

function straightRoute(points) {
  const segments = points.slice(1).map((end, index) => {
    const start = points[index];
    return {
      start, end, horizontal: start.y === end.y,
      x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y),
    };
  });
  return { path: `M${points.map(coordinates).join(' L')}`, segments };
}

/**
 * A generalization from a child's top edge (`source`) up to its parent's bottom edge (`target`): one straight line, which
 * may slant, when it passes through no other card. Otherwise it leaves the child straight up into the gap above it,
 * runs along that gap to a free channel, climbs the channel to the gap below the parent, and runs along to the parent.
 */
export function diagramUpwardRoute(source, target, obstacles = []) {
  const clear = (a, b) => obstacles.every(box => !lineCrossesBox(a, b, box, 4));
  if (clear(source, target)) return straightRoute([source, target]);
  const between = obstacles.filter(box => box.y < source.y && box.y + box.height > target.y);
  // The middle of the gap just above the child and of the gap just below the parent.
  const lower = (source.y + Math.max(target.y, ...between.filter(box => box.y + box.height <= source.y).map(box => box.y + box.height))) / 2;
  const upper = (target.y + Math.min(source.y, ...between.filter(box => box.y >= target.y).map(box => box.y))) / 2;
  const channels = [...new Set(between.flatMap(box => [box.x - bandColumnGap / 2, box.x + box.width + bandColumnGap / 2]))]
    .sort((a, b) => Math.abs(a - source.x) + Math.abs(a - target.x) - Math.abs(b - source.x) - Math.abs(b - target.x));
  for (const x of channels) {
    const points = [source, { x: source.x, y: lower }, { x, y: lower }, { x, y: upper }, { x: target.x, y: upper }, target];
    if (points.slice(1).every((point, index) => clear(points[index], point))) return straightRoute(points);
  }
  return straightRoute([source, target]);
}

/** An open arrowhead's length along its line, and how far it opens to each side. */
const arrowLength = 7;
const arrowSpread = 3;

/** The open arrowhead of a line that arrives from `from` at `end`, its tip `short` of that point. */
function arrowhead(from, end, short) {
  const length = Math.hypot(end.x - from.x, end.y - from.y) || 1;
  const [x, y] = [(end.x - from.x) / length, (end.y - from.y) / length];
  const tip = { x: end.x - x * short, y: end.y - y * short };
  const side = sign => coordinates({ x: tip.x - x * arrowLength - y * arrowSpread * sign, y: tip.y - y * arrowLength + x * arrowSpread * sign });
  return `M${side(-1)} L${coordinates(tip)} L${side(1)}`;
}

/**
 * The path of a line's arrowheads: one where it enters its target and, with `bothWays`, one where it enters its source.
 * Each tip touches the edge of the port that stands at the line's end, `target.reach` and `source.reach` from its middle.
 */
export function diagramArrowheads({ segments }, source, target, bothWays) {
  const [first, last] = [segments[0], segments.at(-1)];
  return [last && arrowhead(last.start, last.end, target.reach ?? 0), bothWays && first && arrowhead(first.end, first.start, source.reach ?? 0)]
    .filter(Boolean).join(' ');
}

export function diagramLabelBox(position, { width, height }) {
  return { x: position.x - width / 2, y: position.y - height / 2, width, height };
}

function segmentPoint({ start, end }, ratio) {
  return { x: start.x + (end.x - start.x) * ratio, y: start.y + (end.y - start.y) * ratio };
}

/** Place each grip on its end of the route, with space around the port itself. */
export function diagramGripPosition({ segments }, end) {
  const from = end === 'from';
  const segment = from ? segments[0] : segments.at(-1);
  if (!segment) return null;
  const distance = Math.min(segments.length === 1 ? 1 / 3 : 1, 26 / (segment.width + segment.height));
  return segmentPoint(segment, from ? distance : 1 - distance);
}

/** How far beside its line a caption may stand, the nearest first. */
const captionDistances = [5, 13, 24, 44];

/** Where a line's caption stands: beside the line, clear of the `cards` (and all else that is occupied) and of the `lines` where it can be. */
export function diagramRouteLabel(geometry, route, cards, size, lines, branch, nearDestination = false) {
  // Only what stands near the line can be in its caption's way.
  const reach = captionDistances.at(-1) + Math.max(size.width, size.height);
  const [left, top] = ['x', 'y'].map(axis => Math.min(...route.segments.map(segment => segment[axis])) - reach);
  const right = Math.max(...route.segments.map(segment => segment.x + segment.width)) + reach;
  const bottom = Math.max(...route.segments.map(segment => segment.y + segment.height)) + reach;
  const isNear = box => box.x < right && box.x + box.width > left && box.y < bottom && box.y + box.height > top;
  const occupied = cards.filter(isNear);
  const otherSegments = lines.filter(isNear);
  let ordered = route.segments;
  if (nearDestination || branch === 'destination') ordered = [...ordered].reverse();
  else if (!branch) ordered = [...ordered].sort((a, b) => b.width + b.height - a.width - a.height);
  const anchors = ordered.flatMap(segment => [.5, .25, .75].map(ratio => ({ ...segmentPoint(segment, ratio), horizontal: segment.horizontal })));
  const fits = (position, clearLines = true) => {
    const box = diagramLabelBox(position, size);
    return occupied.every(other => !geometry.overlaps(box, other)) &&
      (!clearLines || otherSegments.every(segment => !segmentCrossesBox(segment, box, 2)));
  };
  const alongside = (distance, { x, y, horizontal }) => horizontal
    ? [{ x, y: y - size.height / 2 - distance }, { x, y: y + size.height / 2 + distance }]
    : [{ x: x - size.width / 2 - distance, y }, { x: x + size.width / 2 + distance, y }];
  const candidates = captionDistances.flatMap(distance => anchors.flatMap(anchor => alongside(distance, anchor)));
  const placed = (branch && anchors.find(position => fits(position, false))) ?? candidates.find(position => fits(position));
  if (placed) return placed;
  // A caption wider than the gap between two cards may still fit beside its segment when it slides along it, as far as
  // one of the segment's ends, so it stays on its own line and clear of every other.
  const crossed = otherSegments.map(({ x, y, width, height }) => ({ x: x - 2, y: y - 2, width: width + 4, height: height + 4 }));
  const places = captionDistances.flatMap(distance => ordered.flatMap(segment => placesBeside(segment, size, distance, [...occupied, ...crossed])));
  // With no free place, the one where cards, handles, grips and lines cover the least, so a crowded caption stays readable.
  const covered = position => [...occupied, ...crossed].reduce((sum, other) => sum + sharedArea(diagramLabelBox(position, size), other), 0);
  return places.find(position => fits(position)) ??
    [...candidates, ...places].map(position => ({ position, area: covered(position) }))
      .reduce((best, place) => (place.area < best.area ? place : best), { position: { x: 24, y: 24 }, area: Infinity }).position;
}

/**
 * The places for a caption `distance` beside a segment, on either side: in its middle, and wherever the caption just clears
 * one of `boxes`, but no further along than where it starts or ends with the segment. Those nearest to the middle come first.
 */
function placesBeside({ start, end, horizontal }, { width, height }, distance, boxes) {
  const [along, across, length, depth] = horizontal ? ['x', 'y', width, height] : ['y', 'x', height, width];
  const extent = (box, axis) => (axis === 'x' ? box.width : box.height);
  const middle = (start[along] + end[along]) / 2;
  const reach = Math.abs(Math.abs(end[along] - start[along]) - length) / 2;
  return [-1, 1].flatMap(side => {
    const centre = start[across] + side * (depth / 2 + distance);
    const clearing = boxes.filter(box => box[across] < centre + depth / 2 && box[across] + extent(box, across) > centre - depth / 2)
      .flatMap(box => [box[along] - length / 2, box[along] + extent(box, along) + length / 2]);
    return [middle, ...clearing].filter(at => Math.abs(at - middle) <= reach).map(at => ({ [along]: at, [across]: centre }));
  }).sort((a, b) => Math.abs(a[along] - middle) - Math.abs(b[along] - middle));
}

/** The area two boxes share; zero when they only touch. */
export function sharedArea(a, b) {
  return Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
}
