/**
 * The drawing of a pipeline stage: the Studio's Architecture or Deployment graph (diagram-projection.mjs) as a stage
 * shows it. Pure.
 *
 * - A closed fold is one card (`fold:<id>`); choosing it opens the branch in place. The pipes between its members are
 *   not drawn, and a pipe that leaves or enters it ends on a port of its card, which keeps the pipe's id, so a selection
 *   is still the connection.
 * - In the Architecture every card gets a `row` (its branch: the row of its first input; a row's source starts it) and a
 *   `column` (one past every card that feeds it), so the surface lays the cards out in rows and every pipe runs left
 *   to right (diagram-surface-layout.mjs, `diagramBoxes`).
 * - A card shows its stage name only, «source» or «sink» where it is one, and port names only where it has two inputs;
 *   a pipe has no caption, and its name says its ends and, where the page gave it, what it carries.
 */
import { foldOf, isStore, pipelineSources, stageName } from './pipeline-mission.mjs';
import { connectorGraph } from './pipeline-connectors.mjs';

const instanceNode = id => `instance:${id}`;
const foldNode = id => `fold:${id}`;
const memberOf = nodeId => (nodeId.startsWith('instance:') ? nodeId.slice('instance:'.length) : null);

/** The folds drawn closed: every fold but the open one. */
const closedFolds = pipeline => Object.keys(pipeline.folds).filter(id => id !== pipeline.open);

/** The card that stands for instance node `nodeId`: its closed fold's card, or itself. */
function standIn(pipeline, closed, nodeId) {
  const member = memberOf(nodeId);
  const fold = member && foldOf(pipeline, member);
  return fold && closed.has(fold) ? foldNode(fold) : nodeId;
}

/** A pipe's name: `Pipe from A to B`, and what it carries when the page said so; a store's lines say write or read. */
function pipeName(pipeline, cards, edge, connectionId, role) {
  const name = id => cards.get(id)?.label ?? id;
  const kind = pipeline.kinds[connectionId];
  const lead = role === 'write' ? `${name(edge.from.node)} writes into ${name(edge.to.node)}`
    : role === 'read' ? `${name(edge.to.node)} reads from ${name(edge.from.node)}` : `Pipe from ${name(edge.from.node)} to ${name(edge.to.node)}`;
  return `${lead}${kind ? `, ${kind}` : ''}`;
}

/** The fold cards, with a port for every member port a drawn line uses. */
function foldCards(pipeline, closed, graph, design) {
  const cards = new Map();
  for (const id of closed) {
    const { label, members } = pipeline.folds[id];
    const first = graph.nodes.find(node => node.id === instanceNode(members.find(member => graph.nodes.some(node => node.id === instanceNode(member)))));
    if (!first) continue;
    cards.set(foldNode(id), {
      id: foldNode(id), kind: 'fold', record: { id, members: [...members] }, label, notation: 'component', ports: [],
      detail: `${members.length} ${members.length === 1 ? 'filter' : 'filters'}`, cardClass: 'studio-pipeline-card studio-pipeline-fold',
      // Choosing the card opens the branch in place (editor-pipeline.mjs); its name says so.
      foldId: id,
      ...(first.containers && { containers: first.containers }),
      description: `${label}, folded: ${members.map(member => stageName(pipeline, design, member)).join(', ')}. Choose it to open it.`,
    });
  }
  return cards;
}

/** The port of a fold card that stands for `endpoint` ({ node, port } of a member), added on first use. */
function foldPort(card, endpoint, direction, pipeline, design) {
  const id = `${memberOf(endpoint.node)}.${endpoint.port}`;
  if (!card.ports.some(port => port.id === id)) {
    // Named by the box inside the fold it leads into or out of, as the stage names that box.
    const label = `${stageName(pipeline, design, memberOf(endpoint.node))} ${endpoint.port}`;
    card.ports.push({ id, label, direction, quiet: true });
  }
  return { node: card.id, port: id };
}

/** A card as the stage shows it: its name, a source's or sink's stereotype, no type, no behavior to open. */
function stageCard(node, pipeline, design, { sources, sinks }) {
  const id = memberOf(node.id);
  if (!id) return node;
  const inputs = node.ports.filter(port => port.direction === 'input' && !port.editOnly).length;
  const store = isStore(pipeline, design, id);
  const role = sources.has(id) ? 'source' : store ? 'data store' : sinks.has(id) ? 'sink' : null;
  const { open, openLabel, stereotypes, ...rest } = node;
  const card = {
    ...rest, label: stageName(pipeline, design, id), detail: '',
    cardClass: `studio-pipeline-card${inputs > 1 ? ' has-named-ports' : ''}${store ? ' studio-pipeline-store' : ''}${pipeline.unnamed.includes(id) ? ' is-unnamed' : ''}`,
    // A source's input is where the run's arrivals come in, not a pipe's end: the stage leaves it out.
    // A sink's output is where the run's measurement ends, not a pipe's start: the stage leaves it out too.
    ports: node.ports.filter(port => !(role === 'source' && port.direction === 'input') && !(role === 'sink' && port.direction === 'output'))
      .map(port => ({ ...port, quiet: inputs < 2 || port.direction !== 'input' })),
    // A card not named yet still carries its name and mark (when marks are shown), hidden by its class, so naming it
    // moves nothing.
    ...(role && pipeline.marks && { stereotypes: [role] }),
    ...(pipeline.notes[id] && { note: pipeline.notes[id] }),
    // A data store says what it is, also where marks are not shown.
    ...(store && { labelName: `${stageName(pipeline, design, id)}, a data store` }),
  };
  return card;
}

/**
 * The sinks: the boxes the run's measurement ends at (a workload's completion), and boxes whose type has no output. A box
 * whose output is still open is a filter waiting for its pipe, not a sink.
 */
function sinksOf(design) {
  const ends = new Set(design.workloads.map(workload => (workload.completion ?? '').split('.')[0]));
  const outputless = id => !design.types.find(type => type.id === design.instances.find(item => item.id === id)?.type)?.outputs.length;
  return new Set(design.instances.map(item => item.id).filter(id => ends.has(id) || outputless(id)));
}

/**
 * Rows and columns for the cards of `nodes` joined by `edges`: a row's source in column 0 of its row; every other card
 * in the row of the card feeding its first input (`rowOfFirstInput`), one column past every card feeding it, and past a
 * card already in that cell. A card no row reaches goes into the last row.
 */
function placeInRows(nodes, edges, rowOfSource, firstInput) {
  const feeders = new Map(nodes.map(node => [node.id, []]));
  for (const edge of edges) if (feeders.has(edge.to.node) && edge.from.node !== edge.to.node) feeders.get(edge.to.node).push(edge);
  const placed = new Map();
  const taken = new Set();
  const lastRow = Math.max(0, ...rowOfSource.values());
  const pending = [...nodes];
  for (let guard = nodes.length * nodes.length + 1; pending.length && guard > 0; guard -= 1) {
    const index = pending.findIndex(node => feeders.get(node.id).every(edge => placed.has(edge.from.node) || !feeders.has(edge.from.node)));
    // A cycle: place the card with the fewest unplaced feeders first, so the layout still ends.
    const at = index >= 0 ? index : 0;
    const [node] = pending.splice(at, 1);
    const inputs = feeders.get(node.id).filter(edge => placed.has(edge.from.node));
    const first = inputs.find(edge => firstInput(node, edge)) ?? inputs[0];
    const row = rowOfSource.get(node.id) ?? (first ? placed.get(first.from.node).row : lastRow);
    let column = rowOfSource.has(node.id) ? 0 : Math.max(0, ...inputs.map(edge => placed.get(edge.from.node).column + 1));
    while (taken.has(`${row}:${column}`)) column += 1;
    taken.add(`${row}:${column}`);
    placed.set(node.id, { row, column });
  }
  return placed;
}

/**
 * `graph` (the Architecture or the Deployment of `design`) as the stage `pipeline` draws it. Returns a new graph; the
 * Architecture's cards carry `row` and `column`, and the graph `layout: 'rows'`.
 */
/** The room under a pipeline's last row for samples: a line of text, a small chart and a strip of frame tiles. */
export const SAMPLE_ROOM = 78;

export function pipelineGraph(graph, pipeline, design, { layout } = {}) {
  const closed = new Set(closedFolds(pipeline));
  const sources = pipelineSources(pipeline);
  // A stage whose connectors carry the story (exercise 3): connectors drawn as what they promise, in columns.
  if (layout === 'columns' && graph.key === 'topology') {
    return connectorGraph(graph, pipeline, design, node => stageCard(node, pipeline, design, { sources, sinks: sinksOf(design) }));
  }
  const folds = foldCards(pipeline, closed, graph, design);
  const cards = new Map();
  for (const node of graph.nodes) {
    const stand = standIn(pipeline, closed, node.id);
    if (stand !== node.id) {
      if (!cards.has(stand) && folds.has(stand)) cards.set(stand, folds.get(stand));
      continue;
    }
    cards.set(node.id, stageCard(node, pipeline, design, { sources, sinks: sinksOf(design) }));
  }
  const storeIds = new Set(design.instances.filter(item => isStore(pipeline, design, item.id)).map(item => `instance:${item.id}`));
  const storeEnd = edge => (storeIds.has(edge.to.node) ? 'write' : storeIds.has(edge.from.node) ? 'read' : null);
  const edges = [];
  for (const edge of graph.edges) {
    const from = standIn(pipeline, closed, edge.from.node);
    const to = standIn(pipeline, closed, edge.to.node);
    if (from === to && from !== edge.from.node) continue;
    const moved = {
      ...edge,
      from: from === edge.from.node ? edge.from : foldPort(cards.get(from), edge.from, 'output', pipeline, design),
      to: to === edge.to.node ? edge.to : foldPort(cards.get(to), edge.to, 'input', pipeline, design),
    };
    // Every member of a closed fold runs where its first member does: one Runs on line, from the fold's card.
    if (edge.kind === 'allocation' && from !== edge.from.node) {
      if (edges.some(item => item.kind === 'allocation' && item.from.node === from)) continue;
      edges.push({ ...moved, id: `allocation:${from}`, from: { node: from, port: 'host' } });
      const card = cards.get(from);
      if (!card.ports.some(port => port.id === 'host')) card.ports.push({ id: 'host', label: 'Runs on', direction: 'output', editOnly: true });
      continue;
    }
    if (edge.kind === 'connection') {
      // A pipe is selected to look into it; its ends are moved by the stage's edits, so it carries no grips.
      // A line into a data store writes into it, a line out of one is its reader's: not pipes, and drawn as such.
      const role = storeEnd(edge);
      Object.assign(moved, { label: 'Pipe', caption: false, notation: 'pipe', rewire: [], name: pipeName(pipeline, cards, moved, edge.record.id, role),
        ...(role && { lineRole: role }) });
    }
    edges.push(moved);
  }
  const nodes = [...cards.values()];
  if (graph.notation === 'deployment' || graph.key !== 'topology') return { ...graph, nodes, edges };
  const rowIndex = new Map(pipeline.rows.map((row, index) => [instanceNode(row.source), index]));
  const firstInput = (node, edge) => {
    const ports = node.ports.filter(port => port.direction === 'input');
    return ports[0]?.id === edge.to.port;
  };
  const pipes = edges.filter(edge => edge.kind === 'connection');
  const placed = placeInRows(nodes, pipes, rowIndex, firstInput);
  // Rows are stacked by where each branch joins the rows above it: a branch whose pipe leaves its row at an earlier
  // column stands higher, so its rising pipe meets no branch below it (no crossing). The first row stays first.
  const joinColumn = row => Math.min(Infinity, ...pipes.filter(edge => placed.get(edge.from.node)?.row === row
    && placed.get(edge.to.node) && placed.get(edge.to.node).row !== row).map(edge => placed.get(edge.to.node).column));
  const order = [...new Set([...placed.values()].map(cell => cell.row))].sort((left, right) => left - right);
  const [first, ...rest] = order;
  const stacked = [first, ...rest.map((row, index) => ({ row, index })).sort((left, right) => joinColumn(left.row) - joinColumn(right.row)
    || left.index - right.index).map(item => item.row)].filter(row => row !== undefined);
  const rowAt = new Map(stacked.map((row, index) => [row, index]));
  for (const cell of placed.values()) cell.row = rowAt.get(cell.row) ?? cell.row;
  // A pipe that rises from another row into a column runs up the gap before that column: the gap is widened, so the
  // pipe keeps clear of the card beside it (a line along a card's edge reads as part of it).
  const risenInto = new Set(pipes.filter(edge => placed.get(edge.from.node) && placed.get(edge.to.node)
    && placed.get(edge.from.node).row !== placed.get(edge.to.node).row).map(edge => placed.get(edge.to.node).column));
  for (const cell of placed.values()) if (risenInto.has(cell.column)) cell.riseBefore = true;
  // A step not named yet is called by its place in its row, on its card and on its pipes.
  const unnamedName = new Map(nodes.filter(node => pipeline.unnamed.includes(memberOf(node.id)))
    .map(node => [node.id, `step ${placed.get(node.id).column + 1}`]));
  for (const edge of edges) {
    if (edge.notation !== 'pipe' || (!unnamedName.has(edge.from.node) && !unnamedName.has(edge.to.node))) continue;
    const name = id => unnamedName.get(id) ?? cards.get(id)?.label ?? id;
    edge.name = `Pipe from ${name(edge.from.node)} to ${name(edge.to.node)}`;
  }
  return {
    ...graph, layout: 'rows', edges,
    nodes: nodes.map(node => ({ ...node, ...placed.get(node.id),
      ...(unnamedName.has(node.id) && { labelName: `${unnamedName.get(node.id).replace(/^s/, 'S')}, not named yet` }) })),
    rows: stacked.map(row => pipeline.rows[row]?.label).filter(Boolean),
    // Lines that are not pipes (pipeline-mission.mjs `bypass`) run above the top row: the drawing keeps room for them.
    ...(pipeline.bypass.length && { bypassRoom: 38 }),
    // What travels in a pipe stands under the row (editor-pipeline-samples.mjs): the drawing keeps room for it.
    ...(pipeline.samples && { sampleRoom: SAMPLE_ROOM }),
  };
}
