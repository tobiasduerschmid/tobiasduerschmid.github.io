// The architectural code model: a design turned into language-neutral units (component classes, assembly classes
// and the system's wiring) whose members each stand for one model element, carry their origin, and name the elements
// they refer to. The wiring units come from code-wiring.mjs, the classes of customized connector types from
// code-connectors.mjs, inline routing policies from code-routing.mjs, base classes from style roles and the reading
// of a style claim from code-styles.mjs, the lines recorded tactics add or change from code-tactics.mjs, and a
// watchdog's Watch and a component's Heartbeat routines from code-watch.mjs.
// Members hold model facts only; every syntax and idiom decision belongs to a printer in code-printers/.
// `codeFocus` says, per kind of target, which unit a Code view shows and which of its lines are the element's own.
import { eventTypeOrder } from './analysis.mjs';
import { alternativeComments, emptyElementComment } from './code-comments.mjs';
import {
  codeModelTarget, codeTargetKey, handlerTarget, outcomeTarget, parseCodeTarget, portTarget, stateTarget, timerTarget, typeTarget,
} from './code-targets.mjs';
import { authored, codeMember } from './code-members.mjs';
import { connectorClasses, connectorFocusByKind, connectorTypeFacts } from './code-connectors.mjs';
import { assemblyClass, systemWiring, workloadMembers } from './code-wiring.mjs';
import { policyClasses, routingFocusByKind, routingOf } from './code-routing.mjs';
import { otherRoleMembers, styleClaimUnits, styleDecisions, styleFocusByKind } from './code-styles.mjs';
import { applyTactics, tacticFramework } from './code-tactics.mjs';
import { heartbeatMembers, watchdogConcept, watchFocusByKind, watchFramework, watchMembers, watchOfInput } from './code-watch.mjs';

export { enforcingRoles } from './code-style-roles.mjs';

/**
 * @typedef {import('./code-targets.mjs').CodeTarget} CodeTarget
 * @typedef {{ kind: 'authored' }
 *   | { kind: 'tactic', id: string, change: 'added'|'changed'|'inside' }
 *   | { kind: 'style', claim: string, role: string, label: string }
 *   | { kind: 'crossing', from: string, to: string, also?: { from: string, to: string }[] }
 *   | { kind: 'watchdog', id: string }} Origin
 * @typedef {{ id: string, kind: 'input'|'handler'|'output'|'state'|'comment'|'creation'|'binding'|'compose'|'role'|'watch'
 *   |'periodic',
 *   target: CodeTarget, origin: Origin, refs: CodeTarget[], data: object }} Member
 * @typedef {{ id: string, kind: 'component-class'|'assembly-class'|'wiring'|'connector-class'|'policy-class'
 *   |'comment-block'|'event-type', name: string, base: { concept: string, origin?: Origin }|null, target: CodeTarget,
 *   origin: Origin, members: Member[], data?: object }} Unit
 * `data` holds the facts of the unit itself: an assembly class's host roles and boundary ports (each port with the
 * `id` its lines carry as their `part`), the hosts of the system's wiring, an inline policy's steps, a comment block's
 * heading, an event type's parents (`parents`, as declared; `ordered`, in the design's one order of event types, each
 * more specific type before the types it is). A base class from a style role carries the
 * style origin that decided it. A comment block (a style claim's reading) has comment members whose `data.lines` are
 * lines of segments: strings, `{ target }` (the name of a model element) and `{ concept }` (a framework class).
 * @typedef {{ id: string, blocks: { title: string, unit: Unit, members: string[] }[], framework: FrameworkShown[] }} TacticView
 * One recorded tactic: the design's code before and after it, in pairs of titled blocks, each with the lines it
 * starts from or adds and changes in focus.
 * @typedef {{ units: Unit[], connectorTypes: ReturnType<typeof connectorTypeFacts>, tactics: TacticView[],
 *   eventOrder: object }} CodeModel
 * `connectorTypes` holds the facts of every Library connector type, also of catalog types, which have no unit.
 * `eventOrder` is the design's event type order (`eventTypeOrder(model)`), which says which type is a which.
 * @typedef {{ concept: string, parameters?: object, focus?: string[] }} FrameworkShown A framework class a Code
 *   view shows after the design's code: with the design's values for it (document names), or with the parts of
 *   the class in focus (a composition step's element concept, or `connector-role:{role id}`).
 */

const member = (kind, target, data, refs = []) => codeMember(kind, target, data, refs);
const list = value => (Array.isArray(value) ? value : []);

function uniqueTargets(targets) {
  const seen = new Set();
  return targets.filter(target => {
    const key = codeTargetKey(target);
    return !seen.has(key) && seen.add(key);
  });
}

/** Declared states first, then any state a handler names, in order of first mention. */
function statesOf(type) {
  const named = type.handlers.flatMap(handler => [handler.state, ...handler.outcomes.map(outcome => outcome.nextState)]);
  return [...new Set([...(type.states ?? []), ...named.filter(Boolean)])];
}

/**
 * How a handler sends on an output, which the code states as it is fixed when the code is written: the type it sends
 * (`as`) and how (`how`). The engine sends an outcome's stated type, else the handled message itself when it is one of
 * the output's type, else a new message of the output's type (event-types.ts, `sentEventType`). The handled message is
 * of the handler's guard type or a subtype of it (`handled`), and the code names it by its input's type. So a send is
 * `item` (the handled item passes on as it is), `cast` (it passes on, named as the output's type), `new` (a new event of
 * `as`), or `either` (the handled item when it is an `as`, else a new one). `hierarchy` says that `as` is declared in
 * the design's event type hierarchy, where the code may declare it otherwise than a plain event class.
 * @returns {{ as: string, how: 'item'|'cast'|'new'|'either', hierarchy?: true }}
 */
function sendOf(order, { handled, inputEvent }, outputEvent, sentAs) {
  const inHierarchy = event => order.declared && order.parents(event).length + order.subtypes(event).length > 0;
  const fact = (as, how) => ({ as, how, ...(inHierarchy(as) && { hierarchy: true }) });
  if (sentAs !== undefined) return fact(sentAs, 'new');
  if (outputEvent === undefined || outputEvent === inputEvent) return fact(outputEvent ?? inputEvent, 'item');
  if (handled !== undefined && order.isA(handled, outputEvent)) {
    return fact(outputEvent, inputEvent !== undefined && order.isA(inputEvent, outputEvent) ? 'item' : 'cast');
  }
  return fact(outputEvent, handled !== undefined && order.canOccurTogether(handled, outputEvent) ? 'either' : 'new');
}

function alternatives(type, handlerIndex, handler, order) {
  const comments = alternativeComments(handler.outcomes);
  const inputEvent = type.inputs.find(port => port.id === handler.input)?.event;
  const handling = { handled: handler.event ?? inputEvent, inputEvent };
  const outputEvent = port => type.outputs.find(item => item.id === port)?.event;
  return handler.outcomes.map((outcome, index) => ({
    id: codeTargetKey(outcomeTarget(type.id, handlerIndex, index)),
    target: outcomeTarget(type.id, handlerIndex, index),
    probability: outcome.probability,
    durationMs: outcome.durationMs,
    emit: outcome.emit,
    sent: Object.fromEntries(outcome.emit.map(port => [port, sendOf(order, handling, outputEvent(port), outcome.emitAs?.[port])])),
    ...(outcome.emitAs && { emitAs: outcome.emitAs }),
    ...(outcome.nextState && { nextState: outcome.nextState }),
    timers: (outcome.timers ?? []).map((timer, timerIndex) => ({
      id: codeTargetKey(timerTarget(type.id, handlerIndex, index, timerIndex)),
      target: timerTarget(type.id, handlerIndex, index, timerIndex),
      input: timer.input,
      delayMs: timer.delayMs,
    })),
    comment: comments[index],
  }));
}

/**
 * What every alternative of a handler does, which its stub states as code: the sends all of them make on the same
 * output as the same type, a state move they share, and the timers each sets alike. What only some alternatives do stays in their comments, so no printed
 * statement claims to run when only one alternative does it. With a single alternative its lines carry its outcome
 * (`part`) and each timer, so that their focus is the statements themselves.
 */
function commonEffects(alternatives) {
  if (!alternatives.length) return { sends: [], timers: [] };
  const [first, ...rest] = alternatives;
  const single = rest.length === 0;
  const sameSend = (other, port) => other.emit.includes(port) && other.emitAs?.[port] === first.emitAs?.[port];
  const sends = [...new Set(first.emit)].filter(port => rest.every(other => sameSend(other, port)));
  const moves = first.nextState !== undefined && rest.every(other => other.nextState === first.nextState);
  const sameTimer = (left, right) => left.input === right.input && left.delayMs === right.delayMs;
  const timers = first.timers.filter(timer => rest.every(other => other.timers.some(each => sameTimer(each, timer))));
  return {
    sends,
    ...(moves && { nextState: { state: first.nextState, ...(single && { part: first.id }) } }),
    timers: timers.map(({ input, delayMs, id }) => ({ input, delayMs, ...(single && { part: id }) })),
  };
}

/**
 * How deep an event type sits in the design's hierarchy: 0 for a root, else one more than its deepest parent. A proper
 * subtype is always deeper than the types it is.
 */
function eventDepth(order, event, seen = new Set()) {
  if (seen.has(event)) return 0;
  seen.add(event);
  return Math.max(-1, ...order.parents(event).map(parent => eventDepth(order, parent, seen))) + 1;
}

/**
 * How specific a handler's guard is, as the engine chooses (rule-choice.ts): a state guard first, then the most
 * specific event type (any event guard before none, a subtype before the types it is), then a request class. Tried
 * in this order, the authored order kept among equals, the first handler whose guard holds is the one the engine
 * chooses for every message whose type no two unrelated event guards both admit, which validation ensures; none
 * holding rejects it.
 */
const specificity = (handler, order) => [Number(handler.state !== undefined),
  handler.event === undefined ? 0 : 1 + eventDepth(order, handler.event), Number(handler.requestClass !== undefined)];
/** Sorts the more specific of two rankings first. */
function moreSpecific(left, right) {
  const index = left.findIndex((value, at) => value !== right[at]);
  return index < 0 ? 0 : right[index] - left[index];
}

/** Whether two handlers have the same guard, so that the one tried later is never chosen. */
export const sameGuard = (left, right) => left.state === right.state && left.requestClass === right.requestClass
  && left.event === right.event;

/**
 * The authored indexes of the handlers of one input, in the order the engine tries them.
 * @param {object} order The design's event type order (`eventTypeOrder(model)`); without it, the type's own.
 */
export function tryingOrder(type, input, order = eventTypeOrder({ types: [type] })) {
  const indexes = type.handlers.map((handler, index) => index).filter(index => type.handlers[index].input === input);
  return indexes.sort((first, second) => moreSpecific(specificity(type.handlers[first], order),
    specificity(type.handlers[second], order)));
}

function handlerMember(type, handler, index, shadowedBy, order) {
  const sends = [...new Set(handler.outcomes.flatMap(outcome => outcome.emit))];
  const nextStates = handler.outcomes.map(outcome => outcome.nextState).filter(Boolean);
  const timerInputs = handler.outcomes.flatMap(outcome => (outcome.timers ?? []).map(timer => timer.input));
  const refs = uniqueTargets([
    portTarget('input', type.id, handler.input),
    ...sends.map(port => portTarget('output', type.id, port)),
    ...[handler.state, ...nextStates].filter(Boolean).map(state => stateTarget(type.id, state)),
    ...timerInputs.map(input => portTarget('input', type.id, input)),
    ...(handler.event === undefined ? [] : [{ kind: 'event-type', id: handler.event }]),
  ]);
  const stated = alternatives(type, index, handler, order);
  // A handler tried after one with the same guard is never chosen: nothing of it runs.
  const always = shadowedBy ? { sends: [], timers: [] } : commonEffects(stated);
  return member('handler', handlerTarget(type.id, index), {
    input: handler.input,
    event: type.inputs.find(port => port.id === handler.input)?.event,
    index,
    ...(handler.state && { state: handler.state }),
    // The event guard: the handler takes only a message of this type or a subtype of it.
    ...(handler.event && { is: handler.event }),
    ...(handler.requestClass && { requestClass: handler.requestClass }),
    sends,
    always,
    // How each send of `always` sends (`sendOf`), alike in every alternative.
    sent: Object.fromEntries(always.sends.map(port => [port, stated[0].sent[port]])),
    ...(shadowedBy && { shadowedBy }),
    alternatives: stated,
  }, refs);
}

/**
 * An input port that handlers handle: the one method the wiring binds the port to, which tries its handlers in the
 * engine's order (`handlers`, by member id), followed by those handlers.
 */
function inputMembers(type, input, order) {
  const trying = tryingOrder(type, input, order);
  const id = index => codeTargetKey(handlerTarget(type.id, index));
  const handlers = trying.map((index, position) => {
    const earlier = trying.slice(0, position).find(other => sameGuard(type.handlers[other], type.handlers[index]));
    return handlerMember(type, type.handlers[index], index, earlier === undefined ? undefined : id(earlier), order);
  });
  const port = member('input', portTarget('input', type.id, input), {
    input, event: type.inputs.find(item => item.id === input)?.event, handlers: handlers.map(item => item.id),
  }, handlers.map(item => item.target));
  return [port, ...handlers];
}

/** An input port no handler handles still has a place: a comment in its class. */
function unhandledInputMember(type, port) {
  return member('comment', portTarget('input', type.id, port.id), { input: port.id, event: port.event, unhandled: true });
}

/** A draft type may lack a list the editor always writes; read it as empty. */
const withLists = type => ({ ...type, inputs: type.inputs ?? [], outputs: type.outputs ?? [],
  handlers: (type.handlers ?? []).map(handler => ({ ...handler, outcomes: handler.outcomes ?? [] })) });

/**
 * A component type's class. A watchdog type extends its method's framework watchdog, and its Watch is a member; the
 * Watch takes in its input itself, so that input is no unhandled port. Each Heartbeat routine is a periodic member.
 * @param {object} model The effective design, which says which watchdog a heartbeat output is attached to.
 * @param {object} order The design's event type order, which ranks event guards and says what a send sends.
 */
function componentClass(model, type, order, extraMembers = []) {
  const initial = type.initialState;
  const handled = new Set([...type.handlers.map(handler => handler.input), ...(type.watch ? [type.watch.input] : [])]);
  return {
    id: codeTargetKey(typeTarget(type.id)),
    kind: 'component-class',
    name: type.id,
    base: { concept: type.watch ? watchdogConcept(type.watch) : 'component' },
    target: typeTarget(type.id),
    origin: authored,
    members: [
      ...statesOf(type).map(state => member('state', stateTarget(type.id, state), { state, initial: state === initial })),
      ...type.outputs.map(port => {
        const routing = routingOf(type, port.id);
        return member('output', portTarget('output', type.id, port.id), { port: port.id, event: port.event, ...(routing && { routing }) });
      }),
      // Each handled input in the order of its first handler, its method before its handlers.
      ...[...new Set(type.handlers.map(handler => handler.input))].flatMap(input => inputMembers(type, input, order)),
      ...type.inputs.filter(port => !handled.has(port.id)).map(port => unhandledInputMember(type, port)),
      ...watchMembers(type),
      ...heartbeatMembers(model, type),
      ...extraMembers,
    ],
  };
}

/**
 * Adds an origin to a member's: the new one becomes primary, and an earlier origin that is not authored stays
 * alongside it, so that a tactic's line still says what it crosses and a line keeps the role of every claim.
 */
function addOrigin(origin, added) {
  const { alongside = [], ...primary } = origin;
  const kept = primary.kind === 'authored' ? alongside : [primary, ...alongside];
  return kept.length ? { ...added, alongside: kept } : added;
}

/** Each member of a unit that `origins` names gets those origins, in order; a later map's is primary. */
function withOrigins(units, ...maps) {
  return units.map(unit => {
    const changed = maps.map(origins => origins.get(unit.id)).filter(Boolean);
    if (!changed.length) return unit;
    const originOf = item => changed.reduce((origin, origins) => (origins.get(item.id) ?? [])
      .reduce(addOrigin, origin), item.origin);
    return { ...unit, members: unit.members.map(item => ({ ...item, origin: originOf(item) })) };
  });
}

/** A component class's base from the style claims, and the roles of later claims as comments in it. */
function withStyles(unit, decisions) {
  if (unit.kind !== 'component-class') return unit;
  return { ...unit, base: decisions.bases.get(unit.id) ?? unit.base, members: [...unit.members, ...otherRoleMembers(decisions, unit.id)] };
}

/** The units of the design that the first `count` applications leave, and what each of them touched. */
function designAt(model, applications, sources, count, order) {
  const { model: effective, origins, replicaOf, touched } = applyTactics(model, applications.slice(0, count), sources);
  const types = (effective.types ?? []).map(withLists);
  const workloads = workloadMembers(effective, typeId => types.find(type => type.id === typeId));
  const decisions = styleDecisions(model, effective, replicaOf);
  const units = [
    ...types.map(type => componentClass(effective, type, order, workloads.get(type.id))),
    ...connectorClasses(effective),
    ...types.flatMap(policyClasses),
    ...(effective.assemblyLibrary ?? []).map(definition => assemblyClass(effective, definition)),
    systemWiring(effective),
  ].map(unit => withStyles(unit, decisions));
  return { model: effective, units: withOrigins(units, decisions.creations, origins), touched, decisions };
}

/** Before and after one application: the system's wiring, then each class it changes, each as a titled pair. */
function tacticView(model, before, after, index) {
  const { id, tactic, before: startsFrom, classes, variants } = after.touched[index];
  const ofTactic = unit => unit.members.filter(item => item.origin.kind === 'tactic' && item.origin.id === id).map(item => item.id);
  const startingIn = unit => unit.members.filter(item => startsFrom.has(item.id)).map(item => item.id);
  const unitWith = (design, unitId) => design.units.find(unit => unit.id === unitId);
  const pair = (unitId, name) => {
    const [was, is] = [unitWith(before, unitId), unitWith(after, unitId)];
    const suffix = name ? `: ${name}` : '';
    return [{ title: `Before ${id}${suffix}`, unit: was, members: startingIn(was) },
      { title: `After ${id}${suffix}`, unit: is, members: ofTactic(is) }];
  };
  const wiring = unitWith(after, codeTargetKey({ kind: 'wiring', id: '' }));
  const changedOutputs = unit => ofTactic(unit);
  const classBlocks = [...classes].flatMap(typeId => {
    const unitId = codeTargetKey(typeTarget(typeId));
    const [was, is] = [unitWith(before, unitId), unitWith(after, unitId)];
    return [{ title: `Before ${id}: ${typeId}`, unit: was, members: changedOutputs(is) },
      { title: `After ${id}: ${typeId}`, unit: is, members: changedOutputs(is) }];
  });
  const insideBlocks = variants.flatMap(({ definition, origins }) => {
    const authoredClass = assemblyClass(model, list(model.assemblyLibrary).find(item => item.id === definition.id));
    const changed = withOrigins([assemblyClass(model, definition)], new Map([[authoredClass.id, origins]]))[0];
    const startsFrom = authoredClass.members.filter(item => origins.has(item.id)).map(item => item.id);
    return [{ title: `Before ${id}: ${definition.id}`, unit: authoredClass, members: startsFrom },
      { title: `After ${id}: ${definition.id}`, unit: changed, members: ofTactic(changed) }];
  });
  return { id, blocks: [...pair(wiring.id), ...classBlocks, ...insideBlocks],
    framework: (tacticFramework[tactic] ?? []).map(concept => ({ concept })) };
}

/**
 * The event types the design's code declares: every type the design declares and every parent it names, which the
 * Components view shows as the hierarchy. A design that declares none has none, and its code names its event types only.
 * Parents come before their children (`topological`); `generalFirst` reverses that for a class's list of parents,
 * which follows one order for the whole design, each type before the types it is, so that every language that reads
 * the list in order (Python's method resolution order) finds one consistent order. Ties keep the design's order.
 */
function hierarchyTypes(model, order) {
  const declared = list(model.eventTypes).map(declaration => declaration.id);
  const shown = [...new Set([...declared, ...declared.flatMap(type => order.parents(type))])];
  const children = type => shown.filter(other => order.parents(other).includes(type));
  /** Repeatedly takes the first type whose `before` types are all taken. */
  const layered = before => {
    const placed = [];
    while (placed.length < shown.length) {
      const next = shown.find(type => !placed.includes(type) && before(type).every(other => placed.includes(other) || !shown.includes(other)));
      placed.push(next ?? shown.find(type => !placed.includes(type)));
    }
    return placed;
  };
  const specificFirst = layered(children);
  return layered(type => order.parents(type)).map(type => ({ type, parents: order.parents(type),
    ordered: [...order.parents(type)].sort((left, right) => specificFirst.indexOf(left) - specificFirst.indexOf(right)) }));
}

/** The declaration of each event type of the hierarchy, in the order a language declares them: parents first. */
function eventTypeUnits(model, order) {
  return hierarchyTypes(model, order).map(({ type, parents, ordered }) => {
    const target = { kind: 'event-type', id: type };
    return { id: codeTargetKey(target), kind: 'event-type', name: type, base: null, target, origin: authored,
      data: { parents, ordered }, members: [] };
  });
}

/**
 * The units of a design's code: a declaration per event type of its hierarchy, a class per component type, a class per customized connector type, a class per
 * inline routing policy, a class per assembly definition, the system's wiring, and a comment block per style claim;
 * and per recorded tactic, the code before and after it.
 * @param {object} model The authored design document.
 * @param {object|null} inspection `inspectArchitecture(model)`, the source of the effective design that recorded tactics
 *   leave (`applications` with their edits, and `assemblySourceMap`), or null for a draft the engine rejects (a
 *   handler with no outcome, say); such a draft still has code, as authored, without tactics.
 * @returns {CodeModel}
 */
export function buildCodeModel(model, inspection) {
  const applications = inspection?.applications ?? [];
  const sources = inspection?.assemblySourceMap;
  const order = eventTypeOrder(model);
  const designs = applications.map((_, count) => designAt(model, applications, sources, count, order));
  const final = designAt(model, applications, sources, applications.length, order);
  designs.push(final);
  return {
    units: [...eventTypeUnits(model, order), ...final.units, ...styleClaimUnits(model, final.units, final.decisions)],
    connectorTypes: connectorTypeFacts(final.model),
    eventOrder: order,
    tactics: applications.map((_, index) => tacticView(model, designs[index], designs[index + 1], index)),
  };
}

const classOf = (codeModel, typeId) => codeModel.units.find(unit => unit.kind === 'component-class'
  && unit.target.kind === 'type' && unit.target.id === typeId);
const membersOfKind = (unit, kind) => unit.members.filter(item => item.kind === kind);
const memberWithId = (unit, id) => unit.members.find(item => item.id === id);
const handlerAt = (unit, index) => memberWithId(unit, codeTargetKey(handlerTarget(unit.target.id, index)));
/** The method of an input port that handlers handle, or undefined. */
const methodOf = (unit, input) => membersOfKind(unit, 'input').find(item => item.data.input === input);

/** Each returns the ids in focus for a target inside `unit`, or null when the target is not there. */
const focusByKind = {
  type: unit => [unit.id, ...unit.members.map(item => item.id)],
  input(unit, parts, target) {
    const method = methodOf(unit, parts.port);
    if (method) return [method.id, ...method.data.handlers];
    // A Watch's input is declared on the Watch's line, which carries the port as its part.
    const watch = watchOfInput(unit, parts.port);
    if (watch) return [watch.data.inputPart];
    return memberWithId(unit, codeTargetKey(target)) ? [codeTargetKey(target)] : null;
  },
  output: (unit, parts, target) => (memberWithId(unit, codeTargetKey(target)) ? [codeTargetKey(target)] : null),
  /** A handler's own lines; the only handler of its input also has the method's lines. */
  handler(unit, parts) {
    const handler = handlerAt(unit, parts.handler);
    if (!handler) return null;
    const method = methodOf(unit, handler.data.input);
    return method?.data.handlers.length === 1 ? [handler.id, method.id] : [handler.id];
  },
  outcome: (unit, parts) => {
    const alternative = handlerAt(unit, parts.handler)?.data.alternatives[parts.outcome];
    return alternative ? [alternative.id] : null;
  },
  timer(unit, parts) {
    const scheduler = handlerAt(unit, parts.handler);
    const alternative = scheduler?.data.alternatives[parts.outcome];
    const timer = alternative?.timers[parts.timer];
    if (!timer) return null;
    // A timer that is no statement of its handler (other alternatives do not set it) is stated in its comment only.
    const statedIn = scheduler.data.always.timers.some(item => item.part === timer.id) ? [] : [alternative.id];
    const triggered = methodOf(unit, timer.input);
    return [timer.id, ...statedIn, ...(triggered ? [triggered.id] : [])];
  },
  state(unit, parts, target) {
    if (!memberWithId(unit, codeTargetKey(target))) return null;
    const involved = membersOfKind(unit, 'handler').filter(item => item.data.state === parts.state
      || item.data.alternatives.some(alternative => alternative.nextState === parts.state));
    return [codeTargetKey(target), ...involved.map(item => item.id)];
  },
  ...watchFocusByKind,
};

/** Framework classes a Code view of a type-level target shows after the design's lines: a Watch's watchdog class. */
const frameworkOfKind = { watch: watchFramework };

/** An applied tactic: its first block is the unit, the others follow as further titled blocks. */
const tacticFocusByKind = {
  tactic(codeModel, target) {
    const view = (codeModel.tactics ?? []).find(item => item.id === target.id);
    if (!view) return null;
    const [first, ...rest] = view.blocks;
    return { unit: first.unit, title: first.title, members: first.members, also: rest, framework: view.framework };
  },
};

/** An event type of the hierarchy: its declaration. A type only ports carry has no declaration of the design's own. */
const eventTypeFocusByKind = {
  'event-type'(codeModel, target) {
    const unit = codeModel.units.find(item => item.kind === 'event-type' && item.target.id === target.id);
    return unit ? { unit, members: [unit.id] } : null;
  },
};

const wiringOf = (codeModel, scope) => codeModel.units.find(unit => (scope === undefined
  ? unit.kind === 'wiring' : unit.kind === 'assembly-class' && unit.target.id === scope));
const ownMember = (unit, target) => unit && memberWithId(unit, codeTargetKey(target));
const endsOf = item => [item.data.from, item.data.to, item.data.endpoint].filter(Boolean);
const bindingsWhere = (unit, holds) => membersOfKind(unit, 'binding').filter(holds).map(item => item.id);
const placedOn = (item, host) => item.data.host === host
  || (item.data.of === 'assembly' && item.data.hosts.some(binding => binding.host === host));

/** A creation and every binding with an end at the occurrence it creates. */
function occurrenceFocus(codeModel, target) {
  const unit = wiringOf(codeModel, target.scope);
  const creation = ownMember(unit, target);
  if (!creation) return null;
  return { unit, members: [creation.id,
    ...bindingsWhere(unit, item => endsOf(item).some(end => end.kind === target.kind && end.member === target.id))] };
}

/** One member of a wiring unit, and the members it names. */
const wiringMember = (related = () => []) => (codeModel, target) => {
  const unit = wiringOf(codeModel, target.scope);
  const own = ownMember(unit, target);
  return own ? { unit, members: [own.id, ...related(unit, own)] } : null;
};

/** A public port of an assembly definition: the lines of its class that declare it and say where it delegates. */
const publicPortFocus = side => (codeModel, target) => {
  const unit = wiringOf(codeModel, target.scope);
  const port = list(unit?.data?.[side]).find(item => item.port === target.id);
  return port ? { unit, members: [port.id] } : null;
};

/**
 * The Code view of a host nothing is placed on, or of a network element that carries no binding: a comment block whose
 * heading says so. It is an entry point like any other, so that every element has a Code view.
 */
function emptyElementView(target) {
  const unit = { id: codeTargetKey(target), kind: 'comment-block', name: target.id, base: null, target, origin: authored,
    data: { heading: emptyElementComment(target) }, members: [] };
  return { unit, members: [unit.id] };
}

/** A site or link: the comment before the lines it carries, or a view that says it carries none. */
const carrierFocus = (codeModel, target) => wiringMember((unit, own) => own.data.carries)(codeModel, target)
  ?? (list(wiringOf(codeModel)?.data.network).some(item => item.kind === target.kind && item.id === target.id)
    ? emptyElementView(target) : null);

/** Each returns the unit and the ids in focus for a wiring-level target, or null when it is not in the design. */
const wiringFocusByKind = {
  instance: occurrenceFocus,
  assembly: occurrenceFocus,
  connection: wiringMember(),
  attachment: wiringMember(),
  connector: wiringMember((unit, own) => bindingsWhere(unit, item => item.data.connector === own.data.connector)),
  site: carrierFocus,
  'site-link': carrierFocus,
  'network-link': carrierFocus,
  experiment: wiringMember(),
  host(codeModel, target) {
    const unit = wiringOf(codeModel);
    if (!unit?.data.hosts.includes(target.id)) return null;
    const kept = membersOfKind(unit, 'binding').filter(item => item.data.hosts?.includes(target.id));
    // A kept attachment needs its connector: the host's reading creates every connector it binds to.
    const connectors = new Set(kept.map(item => item.data.connector).filter(Boolean));
    const creations = membersOfKind(unit, 'creation').filter(item => placedOn(item, target.id)
      || (item.data.of === 'connector' && connectors.has(item.data.connector)));
    const members = [...creations, ...kept].map(item => item.id);
    return members.length ? { unit, members, filter: { host: target.id } } : emptyElementView({ kind: 'host', id: target.id });
  },
  'public-input': publicPortFocus('inputs'),
  'public-output': publicPortFocus('outputs'),
  /** A host role of an assembly definition: the creations its class places on that role. */
  'host-role'(codeModel, target) {
    const unit = wiringOf(codeModel, target.scope);
    if (!list(unit?.data?.hostRoles).includes(target.id)) return null;
    const placed = membersOfKind(unit, 'creation').filter(item => item.data.hostRole === target.id
      || (item.data.of === 'assembly' && item.data.hosts.some(binding => binding.host === target.id)));
    return placed.length ? { unit, members: placed.map(item => item.id) } : null;
  },
  'assembly-definition'(codeModel, target) {
    const unit = codeModel.units.find(item => item.kind === 'assembly-class' && item.target.id === target.id);
    return unit ? { unit, members: [unit.id, ...unit.members.map(item => item.id)] } : null;
  },
  workload(codeModel, target) {
    const key = codeTargetKey(target);
    const holding = codeModel.units.filter(unit => unit.kind === 'component-class' && memberWithId(unit, key));
    const unit = holding.find(item => memberWithId(item, key).data.arrives) ?? holding[0];
    return unit ? { unit, members: [key] } : null;
  },
};

/**
 * What a Code view opened for `target` shows: the unit, and the ids of the lines that are the element's own.
 * With `also`, the view shows further units of the design, each with its own lines in focus (the attachments that
 * use a role of a customized connector type, an inline routing policy, the classes and wiring a style claim decides,
 * the code after a tactic). A block may carry a `title` (`Before tactic-1`, `After tactic-1`); without one the first
 * block is "Your design" and a further one "Your design: {unit name}". With `framework`, it also shows those framework classes; the unit is
 * null when the design has no code of its own for the target (a catalog connector type, its elements and roles, a
 * framework class itself).
 * A printed line is in focus when its `member` or its `part` is one of `members`. With `filter`, the view shows only
 * the unit's own lines and the lines in focus: a host's reading of the system's wiring. Null when the target is not
 * in the design (it was deleted, or its id has the wrong form). A type-level target's `scope` does not matter; a
 * wiring-level target's `scope` names the assembly definition it is declared in.
 * @param {CodeModel} codeModel
 * @param {CodeTarget} scopedTarget
 * @returns {{ unit: Unit|null, title?: string, members: string[], context: 'unit', filter?: { host: string },
 *   also?: { unit: Unit, members: string[], title?: string }[], framework?: FrameworkShown[] }|null}
 */
export function codeFocus(codeModel, scopedTarget) {
  const target = codeModelTarget(scopedTarget);
  for (const byKind of [eventTypeFocusByKind, wiringFocusByKind, connectorFocusByKind, routingFocusByKind, styleFocusByKind,
    tacticFocusByKind]) {
    if (!Object.hasOwn(byKind, target.kind)) continue;
    const found = byKind[target.kind](codeModel, target);
    return found && { ...found, context: 'unit' };
  }
  const parts = Object.hasOwn(focusByKind, target.kind) ? parseCodeTarget(target) : null;
  const unit = parts && classOf(codeModel, parts.type);
  const members = unit ? focusByKind[target.kind](unit, parts, target) : null;
  if (!members) return null;
  const framework = frameworkOfKind[target.kind]?.(unit) ?? [];
  return { unit, members, context: 'unit', ...(framework.length && { framework }) };
}
