/**
 * The edits of a pipeline stage (a mission with `pipeline`, editor-pipeline.mjs), as pure functions on a design: a box
 * put into a pipe, taken out of the chain, moved along it, a pipe added or removed, boxes put on a processor. A pipe
 * is a connection; its id is its key, `from--to` by the instance ids at its ends (a Studio id cannot hold `>`). Also: the edit a change the Studio
 * made by its own means amounts to (describeChange), and the sentence that says what an edit did (editSentence).
 *
 * An edit is `{ op, ... }`:
 *   { op: 'insert', type, connection, instance? }  a new box of `type` put into pipe `connection`
 *   { op: 'insert', type, after, instance? }       a new box after box `after`: into its pipe out, or onto its open output
 *   { op: 'remove', instance }                       a box taken out; with one pipe in, that pipe's source feeds what it fed
 *   { op: 'move', instance, connection }             a box taken out as above and put into `connection`
 *   { op: 'connect', from, to, connection? }         a pipe between two ports ('instance.port')
 *   { op: 'disconnect', connection }                 a pipe removed
 *   { op: 'host', instances, host }                  boxes put on a host
 *   { op: 'batch', edits }                           the edits made one after another, as one change
 *   { op: 'update', instances }                      any other change (describeChange only)
 */

const instanceOf = (address = '') => address.split('.')[0];
const lowerFirst = text => `${text[0].toLowerCase()}${text.slice(1)}`;

/** The key of a new pipe from instance `from` to instance `to`: `from--to`, or `from--to--2` and on when it is taken. */
export function pipeKey(model, from, to) {
  const base = `${from}--${to}`;
  const taken = new Set(model.connections.map(link => link.id));
  if (!taken.has(base)) return base;
  for (let index = 2; ; index += 1) if (!taken.has(`${base}--${index}`)) return `${base}--${index}`;
}

const pipe = (model, from, to) => ({ id: pipeKey(model, instanceOf(from), instanceOf(to)), from, to, mode: 'queue', delayMs: 0 });
const typeOfInstance = (model, id) => model.types.find(type => type.id === model.instances.find(item => item.id === id)?.type);

/**
 * A sentence that refuses an edit, with its `code` for a page that says its own words; carried, not thrown, so a
 * caller can show it and say it. Codes: no-type, no-pipe, no-box, no-host, already-there, source, measured, open-output.
 */
const refuse = (code, refused) => ({ refused, code });

/** A new box's id: its type with a lower-case first letter, a hyphen and the lowest free number (`measureB-1`). */
export function newBoxId(model, type) {
  const taken = new Set([...model.instances.map(item => item.id), ...model.hosts.map(item => item.id)]);
  const base = lowerFirst(type);
  for (let index = 1; ; index += 1) if (!taken.has(`${base}-${index}`)) return `${base}-${index}`;
}

/**
 * Where a new box between `from` and `to` runs: where the filter beside it runs, the one upstream first. A source's
 * host (a camera's) and a sink's host (the bridge's) are not a filter's.
 */
function hostBeside(model, from, to, sources) {
  const isFilter = id => !sources.has(id) && model.connections.some(link => instanceOf(link.from) === id);
  const host = id => model.instances.find(item => item.id === id)?.host;
  return isFilter(from) ? host(from) : isFilter(to) ? host(to) : host(to) ?? host(from);
}

/** Put the existing box `id` into pipe `link` (both in `draft`): the pipe ends at its first input, leaves from its first output. */
function splice(draft, id, link) {
  const type = typeOfInstance(draft, id);
  draft.connections = draft.connections.filter(item => item !== link);
  draft.connections.push(pipe(draft, link.from, `${id}.${type.inputs[0].id}`));
  draft.connections.push(pipe(draft, `${id}.${type.outputs[0].id}`, link.to));
}

/**
 * Take box `id` out of `draft`: its pipes go, and the pipe into its first input (a Match's counted stream) feeds every
 * port it fed; a pipe into another input (a Match's partner) goes with the box.
 */
function takeOut(draft, id) {
  const type = typeOfInstance(draft, id);
  const into = draft.connections.filter(link => instanceOf(link.to) === id);
  const outOf = draft.connections.filter(link => instanceOf(link.from) === id);
  const first = into.find(link => link.to === `${id}.${type?.inputs[0]?.id}`) ?? (into.length === 1 ? into[0] : null);
  draft.connections = draft.connections.filter(link => !into.includes(link) && !outOf.includes(link));
  draft.instances = draft.instances.filter(item => item.id !== id);
  if (first) for (const link of outOf) draft.connections.push(pipe(draft, first.from, link.to));
}

const usedByWorkload = (model, id) => model.workloads.some(workload =>
  [workload.target, workload.completion, ...(workload.assertions ?? []).map(item => item.output),
    ...(workload.observations ?? []).map(item => item.output)].some(address => instanceOf(address) === id));

const editors = {
  insert(model, edit, context) {
    const type = model.types.find(item => item.id === edit.type);
    if (!type || !type.inputs.length || !type.outputs.length) return refuse('no-type', `There is no filter type ${edit.type} with an input and an output.`);
    if (edit.after !== undefined) return insertAfter(model, edit, type, context);
    const link = model.connections.find(item => item.id === edit.connection);
    if (!link) return refuse('no-pipe', 'Choose a pipe to put the filter into.');
    const { sources } = context;
    const draft = structuredClone(model);
    const [from, to] = [instanceOf(link.from), instanceOf(link.to)];
    const instance = edit.instance ?? newBoxId(draft, type.id);
    const target = draft.instances.find(item => item.id === to);
    draft.instances.push({ id: instance, type: type.id, host: hostBeside(draft, from, to, sources), queue: target?.queue ?? 16 });
    splice(draft, instance, draft.connections.find(item => item.id === link.id));
    return { model: draft, edit: { op: 'insert', type: type.id, instance, connection: link.id, between: [from, to] } };
  },
  remove(model, edit, { sources }) {
    if (!model.instances.some(item => item.id === edit.instance)) return refuse('no-box', 'That box is not on the stage.');
    if (sources.has(edit.instance)) return refuse('source', 'A source cannot be taken out: its branch would have nothing to read.');
    if (usedByWorkload(model, edit.instance)) return refuse('measured', 'This box cannot be taken out: the measurement ends at it.');
    const draft = structuredClone(model);
    takeOut(draft, edit.instance);
    return { model: draft, edit: { op: 'remove', instance: edit.instance } };
  },
  move(model, edit, context) {
    const link = model.connections.find(item => item.id === edit.connection);
    if (!link) return refuse('no-pipe', 'Choose a pipe to move the box into.');
    if ([link.from, link.to].some(address => instanceOf(address) === edit.instance)) return refuse('already-there', 'The box is already there.');
    const removed = editors.remove(model, { instance: edit.instance }, context);
    if (removed.refused) return removed;
    const kept = model.instances.find(item => item.id === edit.instance);
    const draft = removed.model;
    draft.instances.push(structuredClone(kept));
    // Taking the box out may have joined the very pipe it goes into to another; it goes in between the same two ends.
    const into = draft.connections.find(item => item.from === link.from && item.to === link.to);
    splice(draft, edit.instance, into);
    return { model: draft, edit: { op: 'move', instance: edit.instance, connection: link.id, between: [instanceOf(link.from), instanceOf(link.to)] } };
  },
  connect(model, edit) {
    const draft = structuredClone(model);
    const link = pipe(draft, edit.from, edit.to);
    draft.connections.push(link);
    return { model: draft, edit: { op: 'connect', connection: link.id, from: edit.from, to: edit.to } };
  },
  disconnect(model, edit) {
    if (!model.connections.some(item => item.id === edit.connection)) return refuse('no-pipe', 'That pipe is not on the stage.');
    const draft = structuredClone(model);
    draft.connections = draft.connections.filter(item => item.id !== edit.connection);
    return { model: draft, edit: { op: 'disconnect', connection: edit.connection } };
  },
  batch(model, edit, context) {
    let draft = model;
    const made = [];
    for (const step of edit.edits ?? []) {
      if (step.op === 'batch') return refuse('no-type', 'A batch holds single edits.');
      const result = applyPipelineEdit(draft, step, context);
      if (result.refused) return result;
      draft = result.model;
      made.push(result.edit);
    }
    return { model: draft, edit: { op: 'batch', edits: made } };
  },
  host(model, edit) {
    if (!model.hosts.some(item => item.id === edit.host)) return refuse('no-host', `There is no processor ${edit.host}.`);
    const draft = structuredClone(model);
    for (const item of draft.instances) if (edit.instances.includes(item.id)) item.host = edit.host;
    return { model: draft, edit: { op: 'host', instances: [...edit.instances], host: edit.host } };
  },
};

/**
 * A new box after box `after`: into the one pipe that leaves its first output, else onto that output while it is open.
 */
function insertAfter(model, edit, type, context) {
  const after = model.instances.find(item => item.id === edit.after);
  if (!after) return refuse('no-box', 'That box is not on the stage.');
  const output = model.types.find(item => item.id === after.type)?.outputs[0];
  if (!output) return refuse('open-output', 'Nothing can follow this box: it has no output.');
  const leaving = model.connections.filter(link => link.from === `${after.id}.${output.id}`);
  if (leaving.length === 1) {
    const made = editors.insert(model, { op: 'insert', type: type.id, connection: leaving[0].id, instance: edit.instance }, context);
    return made.refused ? made : { ...made, edit: { ...made.edit, after: after.id } };
  }
  if (leaving.length > 1) return refuse('open-output', 'This box feeds more than one pipe: choose the pipe to put the filter into.');
  const draft = structuredClone(model);
  const instance = edit.instance ?? newBoxId(draft, type.id);
  const host = context.sources.has(after.id) ? undefined : after.host;
  draft.instances.push({ id: instance, type: type.id, host: host ?? hostAfterSource(draft, after.id) ?? after.host, queue: after.queue ?? 16 });
  draft.connections.push(pipe(draft, `${after.id}.${output.id}`, `${instance}.${type.inputs[0].id}`));
  return { model: draft, edit: { op: 'insert', type: type.id, instance, after: after.id, connection: null, between: [after.id, null] } };
}

/** Where a filter after a source with no pipe yet runs: where most filters run. */
function hostAfterSource(model, sourceId) {
  const counts = new Map();
  for (const item of model.instances) if (item.id !== sourceId && model.connections.some(link => instanceOf(link.to) === item.id)) {
    counts.set(item.host, (counts.get(item.host) ?? 0) + 1);
  }
  return [...counts].sort((left, right) => right[1] - left[1])[0]?.[0];
}

/**
 * Make `edit` on `model`. `sources` is the set of the instances that start a row. Returns `{ model, edit }`, the edit
 * with what the Studio chose (a new box's id, the two ends of the pipe it went into), or `{ refused: sentence }`.
 */
export function applyPipelineEdit(model, edit, { sources = new Set() } = {}) {
  const editor = editors[edit?.op];
  if (!editor) return refuse('no-type', 'The stage cannot make that change.');
  return editor(model, edit, { sources });
}

const byId = list => new Map(list.map(item => [item.id, item]));
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

/**
 * The edit that takes design `before` to `after`, a change the Studio made by its own means (a pipe drawn between two
 * ports, a pipe deleted, a box dragged to a host, a field in Properties): a single added or removed pipe is `connect` or
 * `disconnect`, boxes that changed only their host are `host`, and anything else is `update` with the boxes it touched.
 */
export function describeChange(before, after) {
  const was = byId(before.connections);
  const is = byId(after.connections);
  const added = after.connections.filter(link => !was.has(link.id));
  const removed = before.connections.filter(link => !is.has(link.id));
  const sameElse = (left, right) => same({ ...left, connections: [] }, { ...right, connections: [] });
  if (added.length === 1 && !removed.length && sameElse(before, after)) {
    const [link] = added;
    return { op: 'connect', connection: link.id, from: link.from, to: link.to };
  }
  if (removed.length === 1 && !added.length && sameElse(before, after)) return { op: 'disconnect', connection: removed[0].id };
  const old = byId(before.instances);
  const touched = after.instances.filter(item => !same(item, old.get(item.id))).map(item => item.id);
  const gone = before.instances.filter(item => !after.instances.some(other => other.id === item.id)).map(item => item.id);
  const hostsOnly = touched.length && !gone.length && !added.length && !removed.length
    && touched.every(id => same({ ...old.get(id), host: '' }, { ...after.instances.find(item => item.id === id), host: '' }))
    && new Set(touched.map(id => after.instances.find(item => item.id === id).host)).size === 1;
  if (hostsOnly) return { op: 'host', instances: touched, host: after.instances.find(item => item.id === touched[0]).host };
  const ends = [...added, ...removed].flatMap(link => [instanceOf(link.from), instanceOf(link.to)]);
  return { op: 'update', instances: [...new Set([...touched, ...gone, ...ends])] };
}

/** What `edit` did, in one sentence; `nameOf(id)` names a box, a host or a pipe's end. */
export function editSentence(edit, nameOf) {
  const pair = ([from, to]) => `${nameOf(from)} and ${nameOf(to)}`;
  const list = ids => (ids.length < 3 ? ids.map(nameOf).join(' and ') : `${ids.slice(0, -1).map(nameOf).join(', ')} and ${nameOf(ids.at(-1))}`);
  switch (edit.op) {
    case 'insert': return edit.between?.[1] ? `${nameOf(edit.instance)} put between ${pair(edit.between)}.`
      : `${nameOf(edit.instance)} put after ${nameOf(edit.after)}.`;
    case 'batch': return edit.edits.map(step => editSentence(step, nameOf)).join(' ');
    case 'move': return `${nameOf(edit.instance)} moved between ${pair(edit.between)}.`;
    case 'remove': return `${nameOf(edit.instance)} taken out.`;
    case 'connect': return `Pipe from ${nameOf(instanceOf(edit.from))} to ${nameOf(instanceOf(edit.to))} added.`;
    case 'disconnect': return `Pipe ${edit.between ? `from ${nameOf(edit.between[0])} to ${nameOf(edit.between[1])} ` : ''}removed.`;
    case 'host': return `${list(edit.instances)} now ${edit.instances.length > 1 ? 'run' : 'runs'} on ${nameOf(edit.host)}.`;
    case 'undo': return 'Change undone.';
    case 'redo': return 'Change redone.';
    default: return edit.instances?.length ? `${list(edit.instances)} changed.` : 'Design changed.';
  }
}
