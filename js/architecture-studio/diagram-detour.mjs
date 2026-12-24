// The way round for a line that cannot run directly between its two ports. Lines are painted under the cards, so a line
// that ran behind one would be lost there. All lines here leave a card's right side and enter a card's left side; the
// caller mirrors a line that runs the other way.
import { cheapestPath } from './cheapest-path.mjs';

/** The least distance ahead of its source at which a target faces it, with room for a line's elbow between the two. */
export const facingDistance = 42;
/** The room a line keeps from a card where there is any: beside it, and above or below it. */
const besideRoom = 20;
const aboveRoom = 22;
/** The least room from a card, clear of the pins and handles on its edge; where cards stand closer, just outside them. */
export const leastRoom = 10;
const tightRoom = 1;
/** Within this distance of a card a line pays up to a share more for its length, rising ever faster, so between two cards it runs midway. */
const comfortableRoom = 40;
const nearnessShare = 1 / 8;
/** How far apart two lines run side by side; and two lines between the same two ends, with a caption between them. */
const laneGap = 10;
export const parallelGap = 26;
/** What a line pays beyond its length, in the same units; for a run close beside another line, that many times its length. */
const cornerCost = 120;
const crossingCost = 600;
const besideLineFactor = 2;
/** Two lines on one track read as a junction, so this is the last resort. */
const sharedTrackCost = 2000;

const rightOf = box => box.x + box.width;
const bottomOf = box => box.y + box.height;

function stretchBetween(start, end) {
  return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y),
    horizontal: start.y === end.y };
}

/** The free distance between a stretch of a line and a card; negative where the stretch runs behind the card. */
export const roomBetween = (stretch, card) => Math.max(card.x - rightOf(stretch), stretch.x - rightOf(card),
  card.y - bottomOf(stretch), stretch.y - bottomOf(card));

/**
 * What a stretch pays for a line drawn before it: for crossing it, or for running along it or nearer beside it than the
 * line's `gap`. A crossing at the point where two stretches meet counts for the one that ends there, seen left to right or
 * top down.
 */
function costOfMeeting(stretch, line) {
  if (stretch.horizontal === line.horizontal) {
    const apart = Math.abs(stretch.horizontal ? line.y - stretch.y : line.x - stretch.x);
    if (apart >= (line.gap ?? laneGap)) return 0;
    const sideBySide = stretch.horizontal ? line.x < rightOf(stretch) && rightOf(line) > stretch.x
      : line.y < bottomOf(stretch) && bottomOf(line) > stretch.y;
    if (!sideBySide) return 0;
    return apart < laneGap / 2 ? sharedTrackCost : (stretch.width + stretch.height) * besideLineFactor;
  }
  const crosses = stretch.horizontal
    ? line.x > stretch.x && line.x <= rightOf(stretch) && stretch.y > line.y && stretch.y < bottomOf(line)
    : line.y > stretch.y && line.y <= bottomOf(stretch) && stretch.x > line.x && stretch.x < rightOf(line);
  return crosses ? crossingCost : 0;
}

/** The usual ways past what stands between two ports: below the line's two cards, above them, or below one of the others. */
function usualWays(source, target, { from, to, others, offset }) {
  const reach = besideRoom + Math.min(offset, besideRoom);
  const room = aboveRoom + offset;
  const shelves = [Math.max(bottomOf(from), bottomOf(to)) + room, Math.min(from.y, to.y) - room, ...others.map(card => bottomOf(card) + room)];
  return shelves.map(y => [source, { x: source.x + reach, y: source.y }, { x: source.x + reach, y },
    { x: target.x - reach, y }, { x: target.x - reach, y: target.y }, target]);
}

/**
 * Whether a line through `points` keeps clear of every card and every drawn line. Where it leaves its source and enters its
 * target it touches those two cards, and what it meets right there it would meet on any way.
 */
function meetsNothing(points, { from, to, others, drawn }) {
  const stretches = points.slice(1).map((end, index) => stretchBetween(points[index], end));
  const clearOf = (cards, some) => some.every(stretch => cards.every(card => roomBetween(stretch, card) >= leastRoom));
  return clearOf(others, stretches) && clearOf([from], stretches.slice(1)) && clearOf([to], stretches.slice(0, -1))
    && stretches.slice(1, -1).every(stretch => drawn.every(line => !costOfMeeting(stretch, line)));
}

/** Where a line turns outside a port on a card's `side` (1 right, -1 left): halfway to a card in its way, if that is near. */
function turningPlace(port, card, side, cards) {
  const edge = side > 0 ? rightOf(card) : card.x;
  let room = besideRoom;
  for (const other of cards) {
    if (other === card || port.y <= other.y - leastRoom || port.y >= bottomOf(other) + leastRoom) continue;
    const gap = side > 0 ? other.x - edge : edge - rightOf(other);
    if (gap >= 0) room = Math.min(room, gap / 2);
  }
  return edge + side * room;
}

/**
 * The lanes beside cards across one direction. Each of `cards` is seen that way: from its `low` to its `high` side, and from
 * where it `begins` to where it `ends` along the lanes. There is a lane at `room` outside each side, and one midway between
 * a card and the nearest one that faces it.
 */
function lanesBeside(cards, room) {
  const places = [];
  for (const card of cards) {
    places.push(card.low - room, card.high + room);
    let next = Infinity;
    let previous = -Infinity;
    for (const other of cards) {
      if (other.begins >= card.ends + 2 * besideRoom || card.begins >= other.ends + 2 * besideRoom) continue;
      if (other.low >= card.high) next = Math.min(next, other.low);
      if (other.high <= card.low) previous = Math.max(previous, other.high);
    }
    if (next < Infinity) places.push((card.high + next) / 2);
    if (previous > -Infinity) places.push((card.low + previous) / 2);
  }
  return [...new Set(places)];
}

/**
 * All lanes one line may take across one direction, in order: `places`, and where a drawn line takes one of them (`tracks`,
 * each `at` a place with its `gap`) the next free ones beside it, as well as the lanes round everything drawn.
 */
function openLanes(places, tracks) {
  const open = [...places];
  const takenBy = place => tracks.find(({ at, gap }) => Math.abs(at - place) < gap);
  for (const place of places) {
    for (const direction of [-1, 1]) {
      let lane = place;
      for (let track = takenBy(lane), tries = 0; track && tries < 4; track = takenBy(lane), tries++) {
        lane = track.at + direction * track.gap;
        open.push(lane);
      }
    }
  }
  if (tracks.length) open.push(Math.min(...tracks.map(({ at, gap }) => at - gap)), Math.max(...tracks.map(({ at, gap }) => at + gap)));
  return [...new Set(open)].sort((a, b) => a - b);
}

/** A port from which this many lane crossings can be reached is not closed in. */
const openPlaces = 200;

const [right, down, left, up] = [0, 1, 2, 3];
const headings = [{ column: 1, row: 0 }, { column: 0, row: 1 }, { column: -1, row: 0 }, { column: 0, row: -1 }];

/**
 * What a line pays on the lanes at `columns` and `rows` for each stretch between two neighbouring lane crossings: `way` for
 * its length, more beside a card, and for running along or close beside a drawn line; Infinity where it would come nearer
 * than `room` to a card; and `crossings` for the drawn lines it crosses there.
 */
function priceLanes({ columns, rows, cards, drawn }, room) {
  /** All that a line can meet on a whole lane: the cards near it, and the drawn lines beside and across it. */
  const surroundings = new Map();
  const alongLane = (place, horizontal) => {
    const key = horizontal ? place : -place - 1;
    if (!surroundings.has(key)) {
      const lane = horizontal ? stretchBetween({ x: columns[0] - 1, y: rows[place] }, { x: columns.at(-1), y: rows[place] })
        : stretchBetween({ x: columns[place], y: rows[0] - 1 }, { x: columns[place], y: rows.at(-1) });
      surroundings.set(key, { cards: cards.filter(card => roomBetween(lane, card) < comfortableRoom), lines: drawn.filter(line => costOfMeeting(lane, line)) });
    }
    return surroundings.get(key);
  };
  // By the stretch's number. Many ways lead over the same stretch, so each is priced once.
  const ways = new Float64Array(columns.length * rows.length * 2).fill(NaN);
  const crossings = new Float64Array(columns.length * rows.length * 2);
  const stretchTo = (column, row, toColumn, toRow) => {
    const horizontal = row === toRow;
    const number = (Math.min(column, toColumn) * rows.length + Math.min(row, toRow)) * 2 + (horizontal ? 0 : 1);
    if (!Number.isNaN(ways[number])) return number;
    const stretch = stretchBetween({ x: columns[column], y: rows[row] }, { x: columns[toColumn], y: rows[toRow] });
    const near = alongLane(horizontal ? row : column, horizontal);
    const length = stretch.width + stretch.height;
    ways[number] = length;
    for (const card of near.cards) {
      const free = roomBetween(stretch, card);
      if (free < room) ways[number] = Infinity;
      else if (free < comfortableRoom) ways[number] += length * nearnessShare * (1 - free / comfortableRoom) ** 2;
    }
    if (ways[number] === Infinity) return number;
    for (const line of near.lines) (line.horizontal === horizontal ? ways : crossings)[number] += costOfMeeting(stretch, line);
    return number;
  };
  return {
    way: (column, row, toColumn, toRow) => ways[stretchTo(column, row, toColumn, toRow)],
    crossings: (column, row, toColumn, toRow) => crossings[stretchTo(column, row, toColumn, toRow)],
  };
}

/**
 * The corners of a cheap way over the lanes at `columns` and `rows`, from where a line turns out of its source's port
 * (`turnOut`) to where it turns into its target's (`turnIn`), at least `room` from every card; null if there is none.
 */
function wayOverLanes({ columns, rows, turnOut, turnIn, cards, drawn }, room, patience) {
  const prices = priceLanes({ columns, rows, cards, drawn }, room);
  const goal = { column: columns.indexOf(turnIn.x), row: rows.indexOf(turnIn.y) };
  // A state is a lane crossing and the heading in which the line arrives there, as one number.
  const stateAt = (column, row, heading) => (column * rows.length + row) * 4 + heading;
  const columnOf = state => Math.floor(state / 4 / rows.length);
  const rowOf = state => Math.floor(state / 4) % rows.length;
  const headingOf = state => state % 4;
  const isInside = (column, row) => column >= 0 && row >= 0 && column < columns.length && row < rows.length;

  const visitNext = crossingShare => (state, visit) => {
    const column = columnOf(state);
    const row = rowOf(state);
    const heading = headingOf(state);
    // At its goal a line that arrives up or down still turns into the port.
    if (column === goal.column && row === goal.row && heading !== left) visit(stateAt(column, row, right), cornerCost);
    for (const next of [right, down, left, up]) {
      const toColumn = column + headings[next].column;
      const toRow = row + headings[next].row;
      if (next === (heading + 2) % 4 || !isInside(toColumn, toRow)) continue;
      const price = prices.way(column, row, toColumn, toRow) + crossingShare * prices.crossings(column, row, toColumn, toRow);
      if (price < Infinity) visit(stateAt(toColumn, toRow, next), price + (next === heading ? 0 : cornerCost));
    }
  };
  /** The distance to the goal, and the least corners a line with this heading needs to arrive there running right. */
  const costToGo = state => {
    const column = columnOf(state);
    const row = rowOf(state);
    const heading = headingOf(state);
    const passed = column > goal.column;
    const corners = heading === right ? (passed ? 4 : row === goal.row ? 0 : 2) : heading === left ? 2 : passed ? 3 : 1;
    return Math.abs(columns[column] - turnIn.x) + Math.abs(rows[row] - turnIn.y) + corners * cornerCost;
  };
  /** Whether cards close in on the goal: from there, wherever a line could come from, only a few lane crossings are free. */
  const isClosedIn = () => {
    const reached = new Set([stateAt(goal.column, goal.row, 0)]);
    const waiting = [goal];
    while (waiting.length) {
      const { column, row } = waiting.pop();
      for (const next of [right, down, left, up]) {
        // No line comes to its target's port from the card's own side.
        if (next === right && column === goal.column && row === goal.row) continue;
        const [toColumn, toRow] = [column + headings[next].column, row + headings[next].row];
        const place = stateAt(toColumn, toRow, 0);
        if (!isInside(toColumn, toRow) || reached.has(place) || prices.way(column, row, toColumn, toRow) === Infinity) continue;
        if (reached.size === openPlaces) return false;
        reached.add(place);
        waiting.push({ column: toColumn, row: toRow });
      }
    }
    return true;
  };
  const search = {
    count: columns.length * rows.length * 4, first: stateAt(columns.indexOf(turnOut.x), rows.indexOf(turnOut.y), right),
    last: stateAt(goal.column, goal.row, right), costToGo, isClosedIn,
  };
  const crossingsOn = path => path.slice(1).reduce((sum, state, index) => {
    const [column, row, toColumn, toRow] = [columnOf(path[index]), rowOf(path[index]), columnOf(state), rowOf(state)];
    return sum + (column === toColumn && row === toRow ? 0 : prices.crossings(column, row, toColumn, toRow));
  }, 0);
  // The first way crosses the drawn lines wherever it likes, which makes it quick to find. Only if it does cross one, the
  // search looks for a way that is cheaper with its crossings counted, as far as its patience goes.
  const quick = cheapestPath({ ...search, visitNext: visitNext(0) }, { patience });
  if (!quick) return null;
  const crossings = crossingsOn(quick.path);
  const better = crossings && cheapestPath({ ...search, visitNext: visitNext(1) }, { limit: quick.cost + crossings, patience });
  const { path } = better || quick;
  // Its corners are where it leaves in another heading than it arrived, into the target always right.
  return path.filter((state, index) => headingOf(state) !== headingOf(path[index + 1] ?? right))
    .map(state => ({ x: columns[columnOf(state)], y: rows[rowOf(state)] }));
}

/** The lanes beside `cards` in both directions. They are the same for every line of a drawing, so they are worked out once. */
export function cardLanes(cards) {
  return {
    columns: lanesBeside(cards.map(card => ({ low: card.x, high: rightOf(card), begins: card.y, ends: bottomOf(card) })), besideRoom),
    rows: lanesBeside(cards.map(card => ({ low: card.y, high: bottomOf(card), begins: card.x, ends: rightOf(card) })), aboveRoom),
  };
}

/**
 * The points of a line from `source`, on the right side of card `from`, to `target`, on the left side of card `to`, round
 * these two and the `others`. Where the target is ahead, the line passes what stands between on its usual way, as long as
 * it meets no card and none of the lines already `drawn` there: a diagram laid out around such a line keeps it. Any other
 * line takes the cheapest way that runs behind no card: short, with few corners, crossing few drawn lines and running
 * along none, at least `gap` beside those that carry one. `offset` moves the usual ways of a second line between the same
 * two cards outward. `lanes` are the cardLanes of all these cards. `patience` is how many places the search looks at before
 * it settles for a good way instead of the best; one that runs behind no card it finds in any case.
 */
export function detourPoints(source, target, { from, to, others = [], drawn = [], offset = 0, lanes = cardLanes([from, to, ...others]), patience }) {
  const surroundings = { from, to, others, drawn, offset };
  const usual = usualWays(source, target, surroundings);
  if (target.x - source.x >= facingDistance) {
    const free = usual.find(points => meetsNothing(points, surroundings));
    if (free) return free;
  }
  const cards = [from, to, ...others];
  const turnOut = { x: turningPlace(source, from, 1, cards), y: source.y };
  const turnIn = { x: turningPlace(target, to, -1, cards), y: target.y };
  const tracks = axis => drawn.filter(line => line.horizontal === (axis === 'y')).map(line => ({ at: line[axis], gap: line.gap ?? laneGap }));
  const columns = openLanes([...lanes.columns, turnOut.x, turnIn.x], tracks('x'));
  const rows = openLanes([...lanes.rows, turnOut.y, turnIn.y], tracks('y'));
  // A card that covers a port, as one dragged over it does, leaves no way out of it: no need to look for one.
  const ways = [stretchBetween(source, turnOut), stretchBetween(turnIn, target)];
  const roomAtPorts = Math.min(...others.flatMap(card => ways.map(way => roomBetween(way, card))));
  for (const room of [leastRoom, tightRoom].filter(least => least <= roomAtPorts)) {
    const corners = wayOverLanes({ columns, rows, turnOut, turnIn, cards, drawn }, room, patience);
    if (corners) return [source, ...corners, target];
  }
  // The cards leave no way at all, as when one covers a port: the line still joins its two ports.
  return usual[0];
}
