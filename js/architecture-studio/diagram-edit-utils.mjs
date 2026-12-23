export function unusedId(prefix, taken) {
  const ids = new Set(taken);
  for (let index = 1; ; index += 1) {
    const suffix = String(index);
    const id = `${prefix.slice(0, 40 - suffix.length)}${suffix}`;
    if (!ids.has(id)) return id;
  }
}

/** The scopes a student authors components in: the design itself and every assembly definition. */
export const authoredScopes = model => [model, ...(model.assemblyLibrary ?? [])];

export function addHost(model) {
  const id = unusedId('Host', model.hosts.map(host => host.id));
  model.hosts.push({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
  return id;
}

export function normalizeOutcomeMass(outcomes, selected = null, probability = 1) {
  if (!Number.isFinite(probability) || probability < 0 || probability > 1) throw new Error('Enter a probability between 0 and 1.');
  const adjusted = outcomes.filter(item => item !== selected);
  if (!adjusted.length) {
    if (probability !== 1) throw new Error('An only outcome must have probability 1.');
    return;
  }
  const mass = adjusted.reduce((sum, item) => sum + item.probability, 0);
  const remaining = selected ? 1 - probability : 1;
  for (const [index, item] of adjusted.entries()) {
    item.probability = mass ? item.probability * remaining / mass : (index ? 0 : remaining);
  }
  if (selected) selected.probability = probability;
}

/**
 * State the event type an outcome sends on `output` (its `emitAs`), or clear it with `undefined`. An outcome with no
 * stated type keeps no `emitAs`, so a design that never states one keeps its shape.
 */
export function setSentType(outcome, output, event) {
  const stated = { ...outcome.emitAs };
  if (event === undefined) delete stated[output];
  else stated[output] = event;
  if (Object.keys(stated).length) outcome.emitAs = stated;
  else delete outcome.emitAs;
}

/** An outcome's output renamed in its sends: the stated type follows its output. */
export function renameSentOutput(outcome, before, after) {
  outcome.emit = outcome.emit.map(output => (output === before ? after : output));
  if (!outcome.emitAs || !Object.hasOwn(outcome.emitAs, before)) return;
  const event = outcome.emitAs[before];
  setSentType(outcome, before, undefined);
  setSentType(outcome, after, event);
}

/** The send at `position` leaves the outcome, and its stated type with it. */
export function removeSend(outcome, position) {
  const [output] = outcome.emit.splice(position, 1);
  if (!outcome.emit.includes(output)) setSentType(outcome, output, undefined);
}

/** Move a replica a recorded tactic adds (`{ application, id }`) to `host`, in the tactic's own request. */
export function moveReplica(model, { application, id }, host) {
  const request = model.tacticApplications?.find(item => item.id === application)?.request;
  const replica = request?.replicas?.find(item => item.id === id);
  if (!replica) throw new Error(`The tactic ${application} no longer adds ${id}.`);
  replica.host = host;
}
