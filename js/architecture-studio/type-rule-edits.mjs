// Editing a component type's rules as sentences (type-first flow, spec section 3). Each function is one action of the
// student: it takes the design, returns a new valid design, and never changes its argument. A refused edit throws an
// Error whose message the Studio shows. A rule is a handler (`handler` is its index), and an outcome is addressed by
// its index in the handler. Where one of the diagram's edit functions does the whole job, it is used, so the sentence
// form and the type's diagram change the same records in the same way; the rest is composed from them here. Rules on
// a monitoring port, and monitoring ports themselves, are edited in Availability only.
import { eventTypeOrder, validateArchitecture } from './analysis.mjs';
import { normalizeOutcomeMass } from './diagram-edit-utils.mjs';
import { diagramAdd, diagramConnect, diagramRemove, diagramUpdate } from './diagram-model.mjs';
import { diagramType } from './diagram-projection.mjs';
import { isMonitoringPort, managedByWatchdog } from './type-rules.mjs';

const behaviorOf = typeId => ({ kind: 'behavior', typeId });
const node = id => ({ kind: 'node', id });
const edge = id => ({ kind: 'edge', id });
const outcomeId = (handler, outcome) => `outcome:${handler}:${outcome}`;
/** A share as a short decimal: drift such as 0.12000000000000001 goes, a third stays a third to twelve places. */
const tidy = share => Number(share.toFixed(12));

/** The design, when it is valid; otherwise the first issue, as the Studio states it. */
function checked(model) {
  const [issue] = validateArchitecture(model);
  if (issue) throw new Error(issue.message);
  return model;
}

/** The rule's type, refusing a rule that does not exist or whose input a watchdog manages. */
function editableRule(model, typeId, handler) {
  const type = diagramType(model, behaviorOf(typeId));
  const rule = type.handlers[handler];
  if (!rule) throw new Error(`Choose a rule of ${typeId}.`);
  if (isMonitoringPort(model, type, rule.input)) throw new Error(managedByWatchdog);
  return type;
}

/** The outcome's type and record, refusing as `editableRule` does and an outcome the rule does not have. */
function editableOutcome(model, typeId, handler, outcome) {
  const type = editableRule(model, typeId, handler);
  const record = type.handlers[handler].outcomes[outcome];
  if (!record) throw new Error(`Choose an outcome of the rule for ${type.handlers[handler].input}.`);
  return { type, record };
}

/** The port's direction, `input` or `output`, refusing a port the type does not have or that monitoring owns. */
function editablePort(model, typeId, portId) {
  const type = diagramType(model, behaviorOf(typeId));
  const direction = ['input', 'output'].find(side => type[`${side}s`].some(port => port.id === portId));
  if (!direction) throw new Error(`Choose a port of ${typeId}.`);
  if (isMonitoringPort(model, type, portId)) throw new Error(managedByWatchdog);
  return { type, direction };
}

function requireFreePortId(type, id) {
  if ([...type.inputs, ...type.outputs].some(port => port.id === id)) throw new Error(`${type.id} already has a port ${id}.`);
}

/** Whether a handler waits for the input or a timer schedules it. */
function inputInUse(type, portId) {
  return type.handlers.some(handler => handler.input === portId
    || handler.outcomes.some(outcome => outcome.timers?.some(timer => timer.input === portId)));
}

/**
 * Make the shares add to exactly 1. The last outcome with a share takes one minus the sum of those before it (the
 * outcomes after it have none), so the sum in outcome order is 1 with no drift; if rounding left nothing for it, it
 * gets none and the one before it takes the rest.
 */
function settleShares(outcomes) {
  for (const outcome of outcomes) outcome.probability = tidy(outcome.probability);
  for (let last = Math.max(0, outcomes.findLastIndex(outcome => outcome.probability > 0)); ; last -= 1) {
    const before = outcomes.slice(0, last).reduce((sum, outcome) => sum + outcome.probability, 0);
    const rest = 1 - before;
    if (rest >= 0 || last === 0) {
      outcomes[last].probability = before + tidy(rest) === 1 ? tidy(rest) : rest;
      return;
    }
    outcomes[last].probability = 0;
  }
}

/** A fresh design from a diagram edit, with the rule's shares settled. */
function withSettledShares(model, typeId, handler) {
  settleShares(diagramType(model, behaviorOf(typeId)).handlers[handler].outcomes);
  return checked(model);
}

/**
 * The event type the rule is for: a type that a message at its input can be, or `undefined` for any. The rule then
 * handles messages of that type and its subtypes, unless a rule for a more specific type takes them. The design's
 * validation refuses a type that no message at the input can be, and a second rule with the same guards.
 */
export function setRuleEvent(model, typeId, handler, event) {
  editableRule(model, typeId, handler);
  return checked(diagramUpdate(model, behaviorOf(typeId), node(`handler:${handler}`), { event }).model);
}

/**
 * The type a new rule beside the rule would be for: the first subtype, in declaration order, of what the rule handles
 * (its own type, or its input's) that has no rule of its own with the same state and request class. Null when every
 * subtype has one.
 */
export function nextRuleEvent(model, typeId, handler) {
  const type = diagramType(model, behaviorOf(typeId));
  const rule = type.handlers[handler];
  const general = rule.event ?? type.inputs.find(port => port.id === rule.input)?.event;
  const taken = new Set(type.handlers.filter(item => item.input === rule.input && item.state === rule.state
    && item.requestClass === rule.requestClass).map(item => item.event));
  return eventTypeOrder(model).subtypes(general).find(event => !taken.has(event)) ?? null;
}

/** Where a new rule for the rule's input goes: after the input's last rule, so other inputs' rules move least. */
export function newRulePosition(type, handler) {
  return type.handlers.findLastIndex(item => item.input === type.handlers[handler].input) + 1;
}

/**
 * Saved positions in the type's activity diagram follow their rules when the rules from `at` on move one place down:
 * `handler:N` and `outcome:N:M` for N ≥ at become N + 1.
 */
function shiftRulePositions(model, typeId, at) {
  const key = `behavior:${typeId}`;
  const saved = model.diagramLayout?.[key];
  if (!saved) return;
  model.diagramLayout[key] = Object.fromEntries(Object.entries(saved).map(([id, position]) => {
    const [, kind, index, rest] = /^(handler|outcome):(\d+)(.*)$/.exec(id) ?? [];
    return [kind && Number(index) >= at ? `${kind}:${Number(index) + 1}${rest}` : id, position];
  }));
}

/**
 * A rule for a more specific type, after the input's last rule (`newRulePosition`): for the same input, state and
 * request class, for `nextRuleEvent`, with a copy of the rule's outcomes. The rule stays for every other type. Saved
 * diagram positions of the rules after it move with them.
 */
export function addRuleForType(model, typeId, handler) {
  editableRule(model, typeId, handler);
  const event = nextRuleEvent(model, typeId, handler);
  const next = structuredClone(model);
  const type = diagramType(next, behaviorOf(typeId));
  const rule = type.handlers[handler];
  if (!event) throw new Error(`Every more specific type at ${rule.input} already has a rule of its own.`);
  const at = newRulePosition(type, handler);
  type.handlers.splice(at, 0, { ...structuredClone(rule), event });
  shiftRulePositions(next, typeId, at);
  return checked(next);
}

/**
 * The event type the outcome sends on `output`: the output's type or one of its subtypes (validation refuses any other),
 * or `undefined` for what the outcome sends without one: what it received when that is one of the output's types, else
 * the output's own type.
 */
export function setSendType(model, typeId, handler, outcome, output, event) {
  const position = editableOutcome(model, typeId, handler, outcome).record.emit.indexOf(output);
  if (position < 0) throw new Error(`This outcome does not send ${output}.`);
  return checked(diagramUpdate(model, behaviorOf(typeId), edge(`emission:${handler}:${outcome}:${position}`), { as: event }).model);
}

/** The time one outcome of the rule works for. */
export function setRuleTime(model, typeId, handler, outcome, durationMs) {
  editableOutcome(model, typeId, handler, outcome);
  if (!Number.isFinite(durationMs) || durationMs < 0) throw new Error('Enter a processing time of 0 ms or more.');
  return checked(diagramUpdate(model, behaviorOf(typeId), node(outcomeId(handler, outcome)), { durationMs }).model);
}

/** The input the rule waits for: an existing input port of the type. */
export function setRuleInput(model, typeId, handler, input) {
  const type = editableRule(model, typeId, handler);
  if (!type.inputs.some(port => port.id === input)) throw new Error(`Choose an input of ${typeId}.`);
  if (isMonitoringPort(model, type, input)) throw new Error(managedByWatchdog);
  const from = { node: `input:${input}`, port: 'trigger' };
  return checked(diagramConnect(model, behaviorOf(typeId), from, { node: `handler:${handler}`, port: 'trigger' }).model);
}

/** Send on one more output, after the others: an existing output port id, or `{ id, event }` for a new port. */
export function addRuleOutput(model, typeId, handler, outcome, output) {
  const { type, record: { emit } } = editableOutcome(model, typeId, handler, outcome);
  const view = behaviorOf(typeId);
  const sender = outcomeId(handler, outcome);
  if (isMonitoringPort(model, type, typeof output === 'string' ? output : output.id)) throw new Error(managedByWatchdog);
  if (typeof output !== 'string') {
    requireFreePortId(type, output.id);
    const added = diagramAdd(model, view, 'output', node(sender));
    return checked(diagramUpdate(added.model, view, added.select, { id: output.id, event: output.event }).model);
  }
  if (!type.outputs.some(port => port.id === output)) throw new Error(`Choose an output of ${typeId}.`);
  if (emit.includes(output)) throw new Error(`This outcome already sends ${output}.`);
  return checked(diagramConnect(model, view, { node: sender, port: 'emit' }, { node: `output:${output}`, port: 'emit' }).model);
}

/** Stop sending on the output at `position` of the outcome's outputs; the port stays. */
export function removeRuleOutput(model, typeId, handler, outcome, position) {
  editableOutcome(model, typeId, handler, outcome);
  return checked(diagramRemove(model, behaviorOf(typeId), edge(`emission:${handler}:${outcome}:${position}`)).model);
}

/** Another possible outcome: an equal share, the others shrunk in proportion, the first outcome's time, no output. */
export function addRuleOutcome(model, typeId, handler) {
  editableRule(model, typeId, handler);
  const { model: next } = diagramAdd(model, behaviorOf(typeId), 'outcome', node(`handler:${handler}`));
  const { outcomes } = diagramType(next, behaviorOf(typeId)).handlers[handler];
  const added = outcomes.at(-1);
  added.durationMs = outcomes[0].durationMs;
  normalizeOutcomeMass(outcomes, added, 1 / outcomes.length);
  return withSettledShares(next, typeId, handler);
}

/** Remove an outcome; its share goes to the others in proportion. The last outcome of a rule stays. */
export function removeRuleOutcome(model, typeId, handler, outcome) {
  editableOutcome(model, typeId, handler, outcome);
  return withSettledShares(diagramRemove(model, behaviorOf(typeId), node(outcomeId(handler, outcome))).model, typeId, handler);
}

/** The share (0..1) of one outcome; the others keep their proportions among themselves. */
export function setRuleShare(model, typeId, handler, outcome, share) {
  editableOutcome(model, typeId, handler, outcome);
  const updated = diagramUpdate(model, behaviorOf(typeId), node(outcomeId(handler, outcome)), { probability: share });
  return withSettledShares(updated.model, typeId, handler);
}

/**
 * The rule waits for a new input port `{ id, event }` instead: the port is added and the rule points at it, with its
 * guard and outcomes as they were; the port it waited for stays. One edit, validated once, since in between two rules
 * could share an input with the same guard.
 */
export function moveRuleToNewInput(model, typeId, handler, input) {
  editableRule(model, typeId, handler);
  const next = structuredClone(model);
  const type = diagramType(next, behaviorOf(typeId));
  requireFreePortId(type, input.id);
  type.inputs.push({ id: input.id, event: input.event });
  type.handlers[handler].input = input.id;
  return checked(next);
}

/** A new input port `{ id, event }` with its rule: 10 ms, sending nothing. */
export function addRule(model, typeId, input) {
  requireFreePortId(diagramType(model, behaviorOf(typeId)), input.id);
  const view = behaviorOf(typeId);
  const added = diagramAdd(model, view, 'input');
  return checked(diagramUpdate(added.model, view, added.select, { id: input.id, event: input.event }).model);
}

/**
 * Remove the rule, and its input port when nothing else in the type uses it; while a connector or anything else outside
 * the type uses that port, the diagram's refusal names it and nothing changes.
 */
export function removeRule(model, typeId, handler) {
  const { input } = editableRule(model, typeId, handler).handlers[handler];
  const view = behaviorOf(typeId);
  const { model: next } = diagramRemove(model, view, node(`handler:${handler}`));
  if (inputInUse(diagramType(next, view), input)) return checked(next);
  return checked(diagramRemove(next, view, node(`input:${input}`)).model);
}

/** A port's new id and event type, with every reference to it in the type and on its components. */
export function renameTypePort(model, typeId, portId, { id, event }) {
  const { type, direction } = editablePort(model, typeId, portId);
  if (id !== portId) requireFreePortId(type, id);
  return checked(diagramUpdate(model, behaviorOf(typeId), node(`${direction}:${portId}`), { id, event }).model);
}

/** Remove a port that no rule, timer, routine, connector, workload or tactic uses; the diagram's refusal names a user outside the type. */
export function removeTypePort(model, typeId, portId) {
  const { direction } = editablePort(model, typeId, portId);
  return checked(diagramRemove(model, behaviorOf(typeId), node(`${direction}:${portId}`)).model);
}
