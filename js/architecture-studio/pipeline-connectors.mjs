/**
 * A stage whose connectors carry the story (a mission's `show.layout: 'columns'`, exercise 3): what sits on the line
 * between the components is drawn as what it promises.
 * - A message queue (a competing-consumers queue, a pipe) is a tray of cells, one cell per place it holds, on the line
 *   from its producer to its consumer(s).
 * - A publish-subscribe connector is one long channel, the event bus, with a tray of its own in front of each
 *   subscriber (that subscriber's buffer).
 * - A call (call-return) is a line from the caller to the callee that says "call".
 * Components keep their ports; a connector's ends are quiet and never shown. The layout is in columns: the components
 * that send (and those before them) on the left, the connectors in the middle, the receivers in one column on the
 * right, a row for each receiver.
 *
 * connectorGraph(graph, pipeline, design, card) → the stage's graph: `card(node)` draws a component's card (the
 * pipeline stage's own card, pipeline-graph.mjs).
 */

const QUEUE_KINDS = new Set(['message-queue', 'competing-queue', 'pipe']);
const RECEIVING_ROLES = new Set(['consumer', 'subscriber', 'callee', 'reader', 'to']);
const instanceNode = id => `instance:${id}`;
const connectorNode = id => `connector-instance:${id}`;
const trayNode = (bus, receiver) => `connector-tray:${bus}:${receiver}`;
const owner = endpoint => endpoint.split('.')[0];
const portOf = endpoint => endpoint.split('.')[1];

/** The most cells a tray draws; its second row starts at the 21st. */
export const TRAY_MOST = 40;
const DEFAULT_CAPACITY = 8;

/** The places a buffer holds: the attachment's own (a subscriber's), else the type's buffer element, else its settings. */
export function bufferOf(type, instance, attachment) {
  if (attachment?.buffer) return { capacity: attachment.buffer.capacity, whenFull: attachment.buffer.whenFull };
  const element = type?.elements?.find(item => item.element === 'buffer');
  if (element) return { capacity: element.capacity, whenFull: element.whenFull };
  const settings = { ...type?.settings, ...instance?.settings };
  return { capacity: settings.capacity ?? DEFAULT_CAPACITY, whenFull: settings.overflow === 'block' ? 'block' : 'drop-newest' };
}

/** The connector's direction for each of its type's roles: a role is receiving when the protocol's role is output. */
function receiving(type, roleId) {
  const role = type?.roles?.find(item => item.id === roleId);
  return role ? role.direction === 'output' && role.phase !== 'reply' : RECEIVING_ROLES.has(roleId);
}

/** Whether an attachment carries a call's reply (its role's phase is `reply`): the call's own line stands for it. */
function carriesReply(type, attachment) {
  return type?.roles?.find(role => role.id === attachment.role)?.phase === 'reply';
}

/** The output port of instance `id` a later program is drawn from: one no line uses yet, else its first. */
function laterPort(design, id) {
  const type = design.types.find(item => item.id === design.instances.find(entry => entry.id === id)?.type);
  const used = new Set((design.connectorInstances ?? []).flatMap(item => item.attachments.map(binding => binding.endpoint))
    .concat(design.connections.map(link => link.from)));
  return (type?.outputs.find(port => !used.has(`${id}.${port.id}`)) ?? type?.outputs[0])?.id ?? 'out';
}

export function connectorGraph(graph, pipeline, design, card) {
  const nameOf = id => card(graph.nodes.find(node => node.id === instanceNode(id)) ?? { id: instanceNode(id), ports: [] }).label ?? id;
  const typeOf = instance => (design.connectorTypes ?? []).find(type => type.id === instance.type);
  const nodes = [];
  const edges = [];
  const senders = new Set();
  const receivers = [];
  const receiverOf = new Map();
  const addReceiver = id => { if (!receivers.includes(id)) receivers.push(id); };
  const tray = (id, { name, buffer, label, connector, receiver, front }) => ({
    id, kind: 'connector-tray', notation: 'component', label, labelName: name, readOnly: false,
    record: { id: receiver ? `${connector}:${receiver}` : connector },
    cardClass: 'studio-pipeline-card studio-stage-tray', detail: '', stereotypes: [],
    ports: [{ id: 'in', label: 'in', direction: 'input', quiet: true }, { id: 'out', label: 'out', direction: 'output', quiet: true }],
    tray: { capacity: Math.max(1, Math.min(TRAY_MOST, buffer.capacity)), whenFull: buffer.whenFull },
    connector, ...(receiver && { receiver }), ...(front && { front }),
    ...(pipeline.notes[connector] && !receiver && { note: pipeline.notes[connector] }),
    ...(receiver && pipeline.notes[`${connector}:${receiver}`] && { note: pipeline.notes[`${connector}:${receiver}`] }),
  });
  const line = (id, from, to, extra = {}) => edges.push({
    id, kind: 'connector-line', from, to, label: 'Pipe', caption: false, notation: 'pipe', rewire: [], readOnly: true,
    record: { id: extra.receiver ? `${extra.connector}:${extra.receiver}` : extra.connector ?? id, mode: extra.notation === 'call' ? 'call' : 'queue' },
    ...extra, readOnly: false,
  });

  for (const instance of design.connectorInstances ?? []) {
    const type = typeOf(instance);
    const kind = type?.kind;
    // A reply goes back along the call's own line: its ends make no sender of the callee and no receiver of the caller.
    const ins = instance.attachments.filter(item => !receiving(type, item.role) && !carriesReply(type, item));
    const outs = instance.attachments.filter(item => receiving(type, item.role) && !/^(response|return|answer|report)$/.test(item.role));
    for (const item of ins) senders.add(owner(item.endpoint));
    const named = pipeline.names[instance.id];
    if (kind === 'call-return') {
      const caller = ins.find(item => item.role === 'caller') ?? ins[0];
      const callee = outs.find(item => item.role === 'callee') ?? outs[0];
      if (!caller || !callee) continue;
      // A call is as wide as a queue's tray, on its line, with its word on it ("call", or the page's name for it).
      const to = owner(callee.endpoint);
      addReceiver(to);
      const id = connectorNode(instance.id);
      nodes.push({
        id, kind: 'connector-call', notation: 'component', label: named ?? 'call', readOnly: false, record: { id: instance.id },
        labelName: `${named ? named[0].toUpperCase() + named.slice(1) : 'Call'} from ${nameOf(owner(caller.endpoint))} to ${nameOf(to)}`,
        cardClass: 'studio-pipeline-card studio-stage-call', detail: '', stereotypes: [], connector: instance.id,
        // The line says "call", and a call answers along it: a reply the model leaves out is no fault on this stage.
        ...(!instance.attachments.some(item => carriesReply(type, item)) && { quietProblems: true }),
        ports: [{ id: 'in', label: 'in', direction: 'input', quiet: true }, { id: 'out', label: 'out', direction: 'output', quiet: true }],
      });
      receiverOf.set(id, to);
      line(`connector:${instance.id}:from`, { node: instanceNode(owner(caller.endpoint)), port: portOf(caller.endpoint) }, { node: id, port: 'in' },
        { connector: instance.id, name: `${nameOf(owner(caller.endpoint))} calls` });
      line(`connector:${instance.id}:to`, { node: id, port: 'out' }, { node: instanceNode(to), port: portOf(callee.endpoint) },
        { connector: instance.id, name: `${nameOf(to)} answers the call` });
      continue;
    }
    if (kind === 'publish-subscribe' || kind === 'broadcast') {
      nodes.push({
        id: connectorNode(instance.id), kind: 'connector-bus', notation: 'component', label: named ?? 'event bus', record: { id: instance.id },
        labelName: `${named ?? 'Event bus'}${outs.length ? `, ${outs.length} subscriber${outs.length > 1 ? 's' : ''}` : ', no subscriber yet'}`,
        cardClass: 'studio-pipeline-card studio-stage-bus', detail: '', stereotypes: [], connector: instance.id, carrying: true,
        // A bus nobody has subscribed to yet is a step of the story here, not a fault: no error sign.
        ...(!outs.length && { quietProblems: true }),
        ports: [{ id: 'in', label: 'in', direction: 'input', quiet: true }, { id: 'out', label: 'out', direction: 'output', quiet: true }],
      });
      for (const item of ins) line(`connector:${instance.id}:from:${owner(item.endpoint)}`, { node: instanceNode(owner(item.endpoint)), port: portOf(item.endpoint) },
        { node: connectorNode(instance.id), port: 'in' }, { connector: instance.id, name: `${nameOf(owner(item.endpoint))} publishes on the ${named ?? 'event bus'}` });
      for (const item of outs) {
        const receiver = owner(item.endpoint);
        addReceiver(receiver);
        const id = trayNode(instance.id, receiver);
        nodes.push(tray(id, { name: `${named ?? 'Event bus'}: the queue for ${nameOf(receiver)}`, buffer: bufferOf(type, instance, item),
          label: 'queue', connector: instance.id, receiver, front: nameOf(receiver) }));
        receiverOf.set(id, receiver);
        line(`connector:${instance.id}:to:${receiver}`, { node: connectorNode(instance.id), port: 'out' }, { node: id, port: 'in' },
          { connector: instance.id, receiver, name: `${named ?? 'Event bus'} to ${nameOf(receiver)}'s queue` });
        line(`connector:${instance.id}:deliver:${receiver}`, { node: id, port: 'out' }, { node: instanceNode(receiver), port: portOf(item.endpoint) },
          { connector: instance.id, receiver, name: `${nameOf(receiver)} subscribes` });
      }
      continue;
    }
    // A queue (or a pipe): one tray on the line from its producer to its consumer, or to two competing consumers.
    const readers = outs.map(item => owner(item.endpoint));
    const label = named ?? (readers.length > 1 ? 'shared queue' : 'message queue');
    const name = `${QUEUE_KINDS.has(kind) || !kind ? 'Message queue' : kind} ${readers.length ? `to ${readers.map(nameOf).join(' and ')}` : 'with no reader yet'}`;
    nodes.push({ ...tray(connectorNode(instance.id), { name: named ? `${named[0].toUpperCase()}${named.slice(1)}, ${name[0].toLowerCase()}${name.slice(1)}` : name,
      buffer: bufferOf(type, instance), label, connector: instance.id, front: readers.length ? readers.map(nameOf).join(' and ') : null }),
      ...(!readers.length && { quietProblems: true }) });
    for (const reader of readers) addReceiver(reader);
    receiverOf.set(connectorNode(instance.id), readers[0] ?? null);
    for (const item of ins) line(`connector:${instance.id}:from:${owner(item.endpoint)}`, { node: instanceNode(owner(item.endpoint)), port: portOf(item.endpoint) },
      { node: connectorNode(instance.id), port: 'in' }, { connector: instance.id, name: `${nameOf(owner(item.endpoint))} puts into the ${label}` });
    for (const item of outs) line(`connector:${instance.id}:to:${owner(item.endpoint)}`, { node: connectorNode(instance.id), port: 'out' },
      { node: instanceNode(owner(item.endpoint)), port: portOf(item.endpoint) },
      { connector: instance.id, name: `${nameOf(owner(item.endpoint))} takes from the ${label}` });
  }

  // A program that joins later (pipeline.later): a dashed line from where it will be connected, the feed or the bus.
  for (const { instance: id, from } of pipeline.later ?? []) {
    // Once it is connected, its real line replaces the dashed one.
    if ((design.connectorInstances ?? []).some(item => item.attachments.some(binding => owner(binding.endpoint) === id))) continue;
    addReceiver(id);
    const bus = nodes.find(node => node.id === connectorNode(from));
    const input = design.types.find(type => type.id === design.instances.find(item => item.id === id)?.type)?.inputs[0]?.id ?? 'in';
    const fromEnd = bus ? { node: bus.id, port: 'out' } : { node: instanceNode(from), port: laterPort(design, from) };
    line(`later:${id}`, fromEnd, { node: instanceNode(id), port: input },
      { lineRole: 'later', name: `${nameOf(id)} joins later, from the ${bus ? (pipeline.names[from] ?? 'event bus') : nameOf(from)}` });
  }

  // The components: the stage's own cards. Plain connections (the camera's into the feed) stay pipes.
  // A port that only takes or gives a call's reply is not drawn: the call's line carries the answer.
  const replyEnds = new Set((design.connectorInstances ?? []).flatMap(instance => instance.attachments
    .filter(item => carriesReply(typeOf(instance), item)).map(item => item.endpoint)));
  for (const node of graph.nodes.filter(item => item.kind === 'instance')) {
    const id = node.id.slice('instance:'.length);
    const drawn = card({ ...node, ports: node.ports.filter(port => !replyEnds.has(`${id}.${port.id}`)) });
    const side = direction => drawn.ports.filter(port => port.direction === direction && !port.editOnly).length;
    nodes.push({ ...drawn, stateLine: true, portRows: Math.max(side('input'), side('output')) });
  }
  for (const edge of graph.edges.filter(item => item.kind === 'connection')) {
    edges.push({ ...edge, label: 'Pipe', caption: false, notation: 'pipe', rewire: [],
      name: `Pipe from ${nameOf(edge.from.node.slice('instance:'.length))} to ${nameOf(edge.to.node.slice('instance:'.length))}` });
  }

  // Columns: what comes before the senders, the senders, the bus, the trays, the receivers. Rows: one per receiver.
  const instanceIds = design.instances.map(item => item.id);
  const others = instanceIds.filter(id => !receivers.includes(id) && !senders.has(id));
  const pipes = graph.edges.filter(item => item.kind === 'connection');
  const depth = new Map();
  const reach = id => {
    if (depth.has(id)) return depth.get(id);
    depth.set(id, 0);
    const before = pipes.filter(edge => edge.to.node === instanceNode(id)).map(edge => edge.from.node.slice('instance:'.length));
    const value = before.length ? 1 + Math.max(...before.map(reach)) : 0;
    depth.set(id, value);
    return value;
  };
  const senderColumn = Math.max(0, ...[...senders].map(reach));
  const hasBus = nodes.some(node => node.kind === 'connector-bus');
  const busColumn = senderColumn + 1;
  const trayColumn = busColumn + (hasBus ? 1 : 0);
  const receiverColumn = trayColumn + 1;
  // Unattached components that are not before a sender (a program not connected yet) stand with the receivers.
  for (const id of others) if (!pipes.some(edge => edge.from.node === instanceNode(id))) addReceiver(id);
  // Rows in the order of the design's instances, so changing a connector moves no program, except that the programs on
  // one bus (its subscribers and whoever joins later from it) stand together: the bus spans their rows, and a row of
  // somebody else's between them would put that line behind the bus.
  const busOf = new Map();
  for (const node of nodes.filter(item => item.kind === 'connector-tray' && item.receiver)) busOf.set(node.receiver, node.connector);
  const attached = id => (design.connectorInstances ?? []).some(item => item.attachments.some(binding => owner(binding.endpoint) === id));
  for (const { instance: id, from } of pipeline.later ?? []) if (nodes.some(node => node.id === connectorNode(from)) && !attached(id)) busOf.set(id, from);
  const listed = [...receivers].sort((left, right) => instanceIds.indexOf(left) - instanceIds.indexOf(right));
  receivers.length = 0;
  for (const id of listed) {
    if (receivers.includes(id)) continue;
    receivers.push(...(busOf.has(id) ? listed.filter(other => busOf.get(other) === busOf.get(id)) : [id]));
  }
  const rowOf = new Map(receivers.map((id, index) => [id, index]));
  let extraRow = receivers.length;
  const rows = Math.max(1, receivers.length);
  const cells = new Map();
  // Trays first, so each bus spans the rows its trays took.
  const order = [...nodes].sort((left, right) => (left.kind === 'connector-bus') - (right.kind === 'connector-bus'));
  for (const node of order) {
    if (node.kind === 'instance') {
      const id = node.id.slice('instance:'.length);
      if (rowOf.has(id) && !senders.has(id)) cells.set(node.id, { row: rowOf.get(id), column: receiverColumn });
      else cells.set(node.id, { row: 0, column: reach(id), rowSpan: [0, rows - 1], spanCenter: true });
    } else if (node.kind === 'connector-tray' || node.kind === 'connector-call') {
      const receiver = receiverOf.get(node.id);
      const row = receiver !== null && receiver !== undefined && rowOf.has(receiver) ? rowOf.get(receiver) : extraRow++;
      cells.set(node.id, { row, column: trayColumn });
    } else if (node.kind === 'connector-bus') {
      const own = nodes.filter(item => item.kind === 'connector-tray' && item.connector === node.connector).map(item => cells.get(item.id)?.row)
        .filter(row => row !== undefined);
      // A bus nobody is on yet stands in the row of the program that is not connected yet (or joins later from it).
      const later = (pipeline.later ?? []).find(entry => entry.from === node.connector && rowOf.has(entry.instance));
      const free = receivers.find(id => rowOf.has(id) && !edges.some(edge => edge.to.node === instanceNode(id)));
      const freeRow = later ? rowOf.get(later.instance) : free !== undefined ? rowOf.get(free) : null;
      const span = own.length ? [Math.min(...own), Math.max(...own)] : freeRow !== null ? [freeRow, freeRow] : [extraRow, extraRow++];
      // Over several rows it fills them; in one row it is centred on it, as short as its word.
      cells.set(node.id, { row: span[0], column: busColumn, rowSpan: span, ...(span[1] > span[0] ? { spanFill: true } : { spanCenter: true }) });
      // A bus in one row lies along it, so it is no taller than the row.
      if (span[1] === span[0]) node.cardClass = `${node.cardClass} is-one-row`;
    }
  }
  const total = Math.max(rows, extraRow);
  for (const [id, cell] of cells) if (cell.rowSpan && cell.spanCenter && nodes.find(node => node.id === id)?.kind === 'instance') cells.set(id, { ...cell, rowSpan: [0, total - 1] });
  // A sender's output ports in the order of the rows they lead to, so its lines leave it without crossing.
  const rowAt = id => cells.get(id)?.row ?? Infinity;
  const leadsTo = new Map(edges.map(edge => [`${edge.from.node}.${edge.from.port}`, edge.to.node]));
  for (const node of nodes.filter(item => item.kind === 'instance')) {
    const ports = node.ports.filter(port => port.direction === 'output');
    if (ports.length < 2) continue;
    const ordered = [...ports].sort((left, right) => rowAt(leadsTo.get(`${node.id}.${left.id}`)) - rowAt(leadsTo.get(`${node.id}.${right.id}`)));
    node.ports = [...node.ports.filter(port => port.direction !== 'output'), ...ordered];
  }
  return {
    ...graph, layout: 'rows', columns: true,
    nodes: nodes.map(node => ({ ...node, ...cells.get(node.id) })),
    edges,
    rows: [],
  };
}
