import { cardLanes, leastRoom, parallelGap, roomBetween } from './diagram-detour.mjs';
import { diagramDetour, diagramDirectRoute, diagramUpwardRoute } from './diagram-surface-layout.mjs';

/**
 * How many places all searches of one drawing together look at for the best ways: at rest, and at each step of a drag, which
 * has to keep up with the hand. In a design of ordinary size a search ends long before its share. In a very large one the
 * drawing stays quick instead, and a few more lines cross.
 */
const searchBudget = 12000;
const dragBudget = 3000;

/**
 * The stretches of a drawn line that a detour keeps off. Lines that meet at one port may share a track there, as branches
 * do; two lines between the same two ports keep room for a caption between them.
 */
function stretchesToAvoid(line, other, { segments }) {
  const sameSource = line.sourcePort === other.sourcePort;
  const sameTarget = line.targetPort === other.targetPort;
  if (sameSource && sameTarget) return segments.map(segment => ({ ...segment, gap: parallelGap }));
  return sameSource || sameTarget ? [] : segments;
}

/** Give every line in `lines` that has none a shape in `shapes`. Those that run directly come first, so a detour knows them all. */
function routeMissing(lines, cards, shapes, budget) {
  const between = line => [...cards].filter(([id]) => id !== line.source && id !== line.target).map(([, box]) => box);
  const ends = line => [line.from, line.to, cards.get(line.source), cards.get(line.target)];
  const detours = [];
  for (const line of lines.filter(({ id }) => !shapes.has(id))) {
    const obstacles = between(line);
    const shape = line.upward ? diagramUpwardRoute(line.from, line.to, obstacles) : diagramDirectRoute(...ends(line), { ...line, obstacles });
    if (shape) shapes.set(line.id, shape);
    else detours.push(line);
  }
  // The lanes beside the cards are the same for every line that goes round them.
  const lanes = detours.length ? cardLanes([...cards.values()]) : undefined;
  for (const line of detours) {
    const drawn = lines.filter(({ id }) => shapes.has(id)).flatMap(other => stretchesToAvoid(line, other, shapes.get(other.id)));
    shapes.set(line.id, diagramDetour(...ends(line), { offset: line.offset, obstacles: between(line), drawn, lanes, patience: Math.ceil(budget / detours.length) }));
  }
}

const samePlace = (a, b) => Math.abs(a.x - b.x) < .01 && Math.abs(a.y - b.y) < .01;
const sameBox = (a, b) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/**
 * Decides the shape of every line of a diagram, and remembers it. The function it returns takes
 * - `lines`: `{ id, from, to, source, target, sourcePort, targetPort, offset, upward, laneShift, firstElbow }`, the two
 *   points a line joins, the ids of their cards and the keys of their ports; the rest as diagramDirectRoute takes it.
 * - `cards`: the box of every card the lines keep clear of, by id. What a card holds lies inside it and is not listed.
 * - `dragging`: while a card is on its way, a line that neither ends at a card that moved nor has one in its way stays as
 *   it was before the drag. So the rest of the picture holds still, and each step only looks for the ways of a few lines.
 * It returns each line's shape by its id, and looks for nothing when nothing has changed.
 */
export function createLineRoutes() {
  let settled = { shapes: new Map(), cards: new Map() };
  let last = {};
  return (lines, cards, { dragging = false } = {}) => {
    const drawing = JSON.stringify([lines, [...cards], dragging]);
    if (drawing === last.drawing) return last.shapes;
    const shapes = new Map();
    if (dragging) {
      const moved = [...cards].filter(([id, box]) => !settled.cards.has(id) || !sameBox(box, settled.cards.get(id))).map(([, box]) => box);
      for (const { id, from, to } of lines) {
        const before = settled.shapes.get(id);
        if (before?.segments.length && samePlace(before.segments[0].start, from) && samePlace(before.segments.at(-1).end, to)
          && before.segments.every(segment => moved.every(box => roomBetween(segment, box) >= leastRoom))) shapes.set(id, before);
      }
    }
    routeMissing(lines, cards, shapes, dragging ? dragBudget : searchBudget);
    if (!dragging) settled = { shapes, cards: new Map(cards) };
    last = { drawing, shapes };
    return shapes;
  };
}
