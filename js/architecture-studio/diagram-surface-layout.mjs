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
export function diagramBoxes(cards, positions = {}, { gap = columnGap, deviceGap = hostGap, balance = false, topInset = 0, grid } = {}) {
  const ahead = value => (grid ? Math.ceil(value / grid - 1e-9) * grid : value);
  const nearest = value => (grid ? Math.round(value / grid) * grid : value);
  const contents = layoutDeploymentContents(cards, positions);
  const standalone = cards.filter(item => !item.parent);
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

function segmentCrossesBox(segment, box, clearance = 0) {
  return segment.x < box.x + box.width + clearance && segment.x + segment.width > box.x - clearance &&
    segment.y < box.y + box.height + clearance && segment.y + segment.height > box.y - clearance;
}

function sharesTrack(segment, other) {
  if (segment.horizontal !== other.horizontal) return false;
  const [along, across, length] = segment.horizontal ? ['x', 'y', 'width'] : ['y', 'x', 'height'];
  const overlap = Math.min(segment[along] + segment[length], other[along] + other[length]) - Math.max(segment[along], other[along]);
  return overlap > 4 && Math.abs(segment[across] - other[across]) < 4;
}

export function diagramRoute(source, target, sourceBox, targetBox, {
  offset = 0, laneShift = 0, obstacles = [], avoidTracks = [], firstElbow = .5,
} = {}) {
  const span = target.x - source.x;
  const clear = route => route.segments.every(segment => obstacles.every(box => !segmentCrossesBox(segment, box, 6)));
  // Ends that face each other right to left (leaving a box's left side for another's right side) route like left to right.
  const leftward = Boolean(sourceBox && targetBox) && source.x <= sourceBox.x && target.x >= targetBox.x + targetBox.width;
  if ((leftward ? -span : span) >= 42 && !offset) {
    // Measured ports carry sub-pixel noise; ends less than half a unit apart are one row.
    if (Math.abs(source.y - target.y) < .5) {
      const route = orthogonalRoute([source, { x: target.x, y: source.y }]);
      if (clear(route)) return route;
    }
    const [low, high] = [Math.min(source.x, target.x) + 16, Math.max(source.x, target.x) - 16];
    for (const ratio of [firstElbow, .32, .68]) {
      const x = Math.max(low, Math.min(high, source.x + span * ratio + laneShift));
      const route = orthogonalRoute([source, { x, y: source.y }, { x, y: target.y }, target]);
      if (clear(route)) return route;
    }
  }

  const floor = Math.max(source.y, target.y, (sourceBox?.y ?? source.y) + (sourceBox?.height ?? 0),
    (targetBox?.y ?? target.y) + (targetBox?.height ?? 0));
  const ceiling = Math.min(source.y, target.y, sourceBox?.y ?? source.y, targetBox?.y ?? target.y);
  const obstacleFloors = obstacles.map(box => box.y + box.height);
  const routeAt = (y, extension) => {
    const startX = source.x + extension;
    const endX = target.x - extension;
    return orthogonalRoute([source, { x: startX, y: source.y }, { x: startX, y }, { x: endX, y }, { x: endX, y: target.y }, target]);
  };
  let fallback;
  // Excursions around boxes can cross another connector, but a shared track implies a junction.
  for (const shift of avoidTracks.length ? [0, 10, 20, 30, 40, 50, 60] : [0]) {
    const extension = 20 + Math.min(offset, 20) + shift;
    const clearance = 22 + offset + shift;
    const shelves = new Set([floor + clearance, ceiling - clearance, ...obstacleFloors.map(y => y + clearance)]);
    for (const y of shelves) {
      const route = routeAt(y, extension);
      if (!clear(route)) continue;
      fallback ??= route;
      if (!route.segments.some(segment => avoidTracks.some(other => sharesTrack(segment, other)))) return route;
    }
  }
  return fallback ?? routeAt(floor + 22 + offset, 20 + Math.min(offset, 20));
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

export function diagramRouteLabel(geometry, route, occupied, size, otherSegments, branch, nearDestination = false) {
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
  const candidates = [5, 13, 24, 44].flatMap(distance => anchors.flatMap(anchor => alongside(distance, anchor)));
  // With no free place, the place that covers the least of cards, handles and grips, so a crowded caption stays readable.
  const covered = position => occupied.reduce((sum, other) => sum + sharedArea(diagramLabelBox(position, size), other), 0);
  const leastCovered = () => candidates.reduce((best, position) => (covered(position) < covered(best) ? position : best));
  return (branch && anchors.find(position => fits(position, false))) ??
    candidates.find(position => fits(position)) ??
    candidates.find(position => fits(position, false)) ?? (candidates.length ? leastCovered() : { x: 24, y: 24 });
}

/** The area two boxes share; zero when they only touch. */
export function sharedArea(a, b) {
  return Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
}
