import type { ArchitectureModel, ComponentType, ModelIssue, Workload } from './contracts.ts';
import { validateModel } from './model.mjs';
import { EventTypeOrder, monitoringEventTypes, namedEventTypes, resolvedEventSizes } from './event-types.ts';
import { inputRules, reachableEventTypes } from './event-flow.ts';
import { mostSpecificRules } from './rule-choice.ts';
import type { ResolvedConnector } from './named-connectors.ts';

const MAX_DECLARATIONS = 128;
const MAX_PARENTS = 8;
const MAX_MIX = 16;
const ID = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const ID_MESSAGE = 'Use an identifier up to 40 characters that starts with a letter and contains only letters, digits, underscores, or hyphens.';

type Report = (path: string, message: string) => void;
type Row = Record<string, unknown>;
const isId = (value: unknown): value is string => typeof value === 'string' && ID.test(value);
const isRow = (value: unknown): value is Row => Boolean(value && typeof value === 'object' && !Array.isArray(value));
/** The indefinite article before an event type's name, by its first letter: "an Upload", "a Reply". */
const article = (type: string) => /^[AEIOU]/i.test(type) ? 'an' : 'a';
const sentenceArticle = (type: string) => article(type) === 'an' ? 'An' : 'A';

/** The refusal for a connection whose output cannot travel to its input; today's wording when nothing is declared. */
export function connectionRefusal(order: EventTypeOrder) {
  return (from: string, to: string): string | undefined => {
    if (order.conforms(from, to)) return undefined;
    return order.declared ? 'The output\'s event type must be the input\'s type or one of its subtypes.'
      : 'Both ports must have the same event type.';
  };
}

/**
 * Validate a flat (elaborated) design: the structural checks of `validateModel`, with connections compared by the event
 * type order, and the declarations, which need no order; then, once the design is structurally valid, every other
 * edit-blocking event type check. The order may come from the authored design, which also knows the event types of
 * assembly boundaries.
 */
export function validateFlatModel(model: unknown, { forRun = false, order }: { forRun?: boolean; order?: EventTypeOrder } = {}): ModelIssue[] {
  const flat = model as ArchitectureModel;
  const resolved = order ?? EventTypeOrder.of(isRow(model) ? flat : {});
  const structural: ModelIssue[] = validateModel(model, { forRun, connectionEvents: connectionRefusal(resolved) });
  const issues = [...structural, ...(isRow(model) ? eventTypeIssues(flat) : [])];
  return structural.length ? issues : [...issues, ...orderedEventIssues(flat, resolved)];
}

/**
 * The edit-blocking event type checks that read the order against ports, rules and workloads, so they need a
 * structurally valid flat design: rule guards, send types, mixes, and completion and observation filters.
 */
function orderedEventIssues(model: ArchitectureModel, order: EventTypeOrder): ModelIssue[] {
  const issues: ModelIssue[] = [];
  const report: Report = (path, message) => issues.push({ path, message });
  const ports = portEvents(model);
  model.types.forEach((type, index) => checkHandlers(type, `types[${index}]`, ports.get(type.id)!, order, report));
  model.workloads.forEach((workload, index) => checkWorkload(workload, `workloads[${index}]`, ports, model, order, report));
  return issues;
}

/** Declarations: identifiers, uniqueness, limits, known parents, no cycles, and no monitoring types. */
export function eventTypeIssues(model: Partial<ArchitectureModel>): ModelIssue[] {
  const issues: ModelIssue[] = [];
  const report: Report = (path, message) => issues.push({ path, message });
  const { eventTypes } = model;
  if (eventTypes === undefined) return issues;
  if (!Array.isArray(eventTypes) || eventTypes.length > MAX_DECLARATIONS) {
    report('eventTypes', `Declare at most ${MAX_DECLARATIONS} event types.`);
    return issues;
  }
  const named = namedEventTypes(model);
  const declared = new Set<string>();
  for (const [index, declaration] of eventTypes.entries()) {
    const path = `eventTypes[${index}]`;
    if (!isRow(declaration)) {
      report(path, 'Enter an event type declaration.');
      continue;
    }
    const { id, parents } = declaration;
    if (!isId(id)) report(`${path}.id`, ID_MESSAGE);
    else if (monitoringEventTypes.has(id)) report(`${path}.id`, monitoringMessage(id));
    else if (declared.has(id)) report(`${path}.id`, `The event type ${id} is already declared.`);
    else declared.add(id);
    if (!Array.isArray(parents) || parents.length > MAX_PARENTS) {
      report(`${path}.parents`, `Give an event type at most ${MAX_PARENTS} parents.`);
      continue;
    }
    const seen = new Set<string>();
    for (const [position, parent] of parents.entries()) {
      const item = `${path}.parents[${position}]`;
      if (!isId(parent)) report(item, ID_MESSAGE);
      else if (monitoringEventTypes.has(parent)) report(item, monitoringMessage(parent));
      else if (!named.has(parent)) report(item, `Choose a known event type as a parent: a declared one, or one a port carries. ${parent} is neither.`);
      else if (seen.has(parent)) report(item, `Name ${parent} once among the parents.`);
      seen.add(parent);
    }
  }
  reportCycles(eventTypes, report);
  return issues;
}

function monitoringMessage(type: string) {
  return `${type} carries monitoring messages and cannot take part in the event type hierarchy.`;
}

/** Each declaration that is its own proper ancestor, with the shortest chain that shows it. */
function reportCycles(eventTypes: unknown[], report: Report) {
  const parents = new Map<string, string[]>();
  for (const declaration of eventTypes) {
    if (isRow(declaration) && isId(declaration.id) && !parents.has(declaration.id) && Array.isArray(declaration.parents)) {
      parents.set(declaration.id, declaration.parents.filter(isId));
    }
  }
  for (const [index, declaration] of eventTypes.entries()) {
    if (!isRow(declaration) || !isId(declaration.id) || !Array.isArray(declaration.parents)) continue;
    const chain = chainBack(declaration.id, parents);
    if (chain) {
      report(`eventTypes[${index}].parents`,
        `${chain.join(' is a ')}, so ${declaration.id} would be its own ancestor. Remove one of these parents.`);
    }
  }
}

/** The shortest chain `type is a … is a type`, when one exists. */
function chainBack(type: string, parents: ReadonlyMap<string, string[]>): string[] | undefined {
  const previous = new Map<string, string>();
  const pending = [...new Set(parents.get(type) ?? [])];
  pending.forEach(parent => previous.set(parent, type));
  while (pending.length) {
    const next = pending.shift()!;
    if (next === type) {
      const chain = [type];
      for (let step = previous.get(type)!; step !== type; step = previous.get(step)!) chain.unshift(step);
      return [type, ...chain];
    }
    for (const parent of parents.get(next) ?? []) {
      if (previous.has(parent)) continue;
      previous.set(parent, next);
      pending.push(parent);
    }
  }
  return undefined;
}

type PortEvents = { inputs: ReadonlyMap<string, string>; outputs: ReadonlyMap<string, string> };

function portEvents(model: ArchitectureModel): Map<string, PortEvents> {
  return new Map(model.types.map(type => [type.id, {
    inputs: new Map(type.inputs.map(port => [port.id, port.event])),
    outputs: new Map(type.outputs.map(port => [port.id, port.event])),
  }]));
}

/** Rule guards by event type and the type each outcome sends on an output. Guard uniqueness is structural (model.mjs). */
function checkHandlers(type: ComponentType, path: string, ports: PortEvents, order: EventTypeOrder, report: Report) {
  for (const [index, handler] of type.handlers.entries()) {
    const item = `${path}.handlers[${index}]`;
    const accepted = ports.inputs.get(handler.input)!;
    if (handler.event !== undefined) {
      if (!isId(handler.event) || !order.has(handler.event)) {
        report(`${item}.event`, 'Choose an event type that the design declares or a port carries.');
      } else if (!order.canOccurTogether(handler.event, accepted)) {
        report(`${item}.event`, `No ${handler.event} can arrive at ${handler.input}: it accepts ${accepted}, and no event type is both. Choose ${accepted} or a type related to it.`);
      }
    }
    handler.outcomes.forEach((outcome, position) => {
      if (outcome.emitAs !== undefined) checkSendTypes(outcome.emitAs, outcome.emit, `${item}.outcomes[${position}].emitAs`, ports, order, report);
    });
  }
}

function checkSendTypes(emitAs: unknown, emit: readonly string[], path: string, ports: PortEvents, order: EventTypeOrder, report: Report) {
  if (!isRow(emitAs)) {
    report(path, 'Enter the event type this outcome sends on each output.');
    return;
  }
  for (const [output, sent] of Object.entries(emitAs)) {
    const carried = ports.outputs.get(output);
    if (!emit.includes(output) || carried === undefined) report(`${path}.${output}`, `List ${output} among this outcome's emissions, or remove its event type.`);
    else if (typeof sent !== 'string' || !order.conforms(sent, carried)) {
      report(`${path}.${output}`, `Send ${article(carried)} ${carried} or one of its subtypes on ${output}.`);
    }
  }
}

/** The event type of a port at an `instance.port` address of the flat design. */
function addressEvent(address: string, direction: keyof PortEvents, ports: Map<string, PortEvents>, model: ArchitectureModel) {
  const [instance, port] = address.split('.');
  const type = model.instances.find(candidate => candidate.id === instance)?.type;
  return type === undefined ? undefined : ports.get(type)?.[direction].get(port);
}

function checkWorkload(workload: Workload, path: string, ports: Map<string, PortEvents>, model: ArchitectureModel, order: EventTypeOrder, report: Report) {
  if (workload.mix !== undefined) checkMix(workload.mix, `${path}.mix`, addressEvent(workload.target, 'inputs', ports, model)!, order, report);
  const filter = (event: unknown, output: string, field: string) => {
    if (event === undefined) return;
    const carried = addressEvent(output, 'outputs', ports, model)!;
    if (!isId(event) || !order.has(event)) report(field, 'Choose an event type that the design declares or a port carries.');
    else if (!order.canOccurTogether(event, carried)) {
      report(field, `No ${event} can leave ${output}: it carries ${carried}, and no event type is both.`);
    }
  };
  filter(workload.completionEvent, workload.completion, `${path}.completionEvent`);
  workload.observations?.forEach((observation, index) => filter(observation.event, observation.output, `${path}.observations[${index}].event`));
}

function checkMix(mix: unknown, path: string, target: string, order: EventTypeOrder, report: Report) {
  if (!Array.isArray(mix) || mix.length > MAX_MIX) {
    report(path, `List up to ${MAX_MIX} event types of arrivals.`);
    return;
  }
  const seen = new Set<string>();
  let total = 0;
  let sharesValid = true;
  for (const [index, entry] of mix.entries()) {
    const item = `${path}[${index}]`;
    if (!isRow(entry)) {
      report(item, 'Enter an event type and its share.');
      sharesValid = false;
      continue;
    }
    const { event, share } = entry;
    if (typeof event !== 'string' || !order.conforms(event, target)) report(`${item}.event`, `Choose ${target} or one of its subtypes.`);
    else if (seen.has(event)) report(`${item}.event`, `Name ${event} once in the mix.`);
    else seen.add(event);
    if (typeof share === 'number' && Number.isFinite(share) && share > 0 && share <= 1) total += share;
    else {
      report(`${item}.share`, 'Enter a share above 0 and at most 1.');
      sharesValid = false;
    }
  }
  if (!mix.length) report(path, 'List at least one event type of arrivals, or omit the mix.');
  else if (sharesValid && Math.abs(total - 1) > 1e-9) report(path, 'The shares of the arriving event types must sum to 1.');
}

/** Run-blocking: a type whose parents resolve to different payload sizes must state its own. */
export function eventSizeIssues(model: ArchitectureModel, order: EventTypeOrder): ModelIssue[] {
  const bytes = (value: number) => `${value.toLocaleString('en')} B`;
  return resolvedEventSizes(model, order).conflicts.map(({ type, inherited }) => {
    const sources = inherited.map(({ from, bytes: size }) => `${bytes(size)} from ${from}`);
    const listed = `${sources.slice(0, -1).join(', ')} and ${sources.at(-1)}`;
    return { path: `eventSizes.${type}`, message: `${type} inherits ${listed}. Give ${type} its own payload size.` };
  });
}

/** An event type can reach a receiving port, and no rule of its component type handles it. */
export function missingRuleIssue(path: string, endpoint: string, typeId: string, portId: string, event: string): ModelIssue {
  return {
    path, missingRule: { endpoint, typeId, portId, event },
    message: `${sentenceArticle(event)} ${event} can reach ${endpoint}, but no rule of ${typeId} for ${portId} handles ${article(event)} ${event}. Add a rule for ${event} or for one of its supertypes.`,
  };
}

/** An event type that can reach a port matches two rules with equally specific event guards, `guards`, at `handlers`. */
export function ambiguousRuleIssue(path: string, endpoint: string, typeId: string, portId: string, event: string,
  handlers: [number, number], guards: [string, string]): ModelIssue {
  return {
    path, ambiguousRule: { endpoint, typeId, portId, event, handlers, guards },
    message: `${sentenceArticle(event)} ${event} at ${endpoint} matches the rules for ${guards[0]} and for ${guards[1]} equally. Add a rule for ${event}, so it is clear which applies.`,
  };
}

/**
 * Run-blocking, for a flat design that declares event types. Coverage: every type that can reach an input a connection,
 * connector or workload delivers to has a rule that matches it. Ambiguity: rule choice leaves one event guard for every
 * type that can reach an input, in every state the component can be in and for every request class. Endpoints and
 * paths are those of the flat design.
 */
export function eventFlowIssues(model: ArchitectureModel, connectors: readonly ResolvedConnector[], order: EventTypeOrder): ModelIssue[] {
  const delivered = new Set([
    ...model.connections.map(connection => connection.to), ...model.workloads.map(workload => workload.target),
    ...connectors.flatMap(connector => connector.attachments.filter(binding => binding.direction === 'output').map(binding => binding.endpoint)),
  ]);
  const typeIndices = new Map(model.types.map((type, index) => [type.id, index]));
  const typeOf = new Map(model.instances.map(instance => [instance.id, instance.type]));
  const issues: ModelIssue[] = [];
  for (const [endpoint, events] of reachableEventTypes(model, connectors, order)) {
    const [instance, portId] = endpoint.split('.');
    const index = typeIndices.get(typeOf.get(instance)!)!;
    const type = model.types[index];
    const { rules, situations } = inputRules(type, portId);
    // An input without any rule is a missing handler, reported by the structural check, or a watchdog's watch input.
    if (!rules.length) continue;
    const path = `types[${index}].handlers`;
    for (const event of events) {
      if (delivered.has(endpoint) && !rules.some(rule => rule.event === undefined || order.isA(event, rule.event))) {
        issues.push(missingRuleIssue(path, endpoint, type.id, portId, event));
        continue;
      }
      const tie = situations.map(situation => tiedRules(mostSpecificRules(rules, { ...situation, event }, order))).find(Boolean);
      if (tie) {
        issues.push(ambiguousRuleIssue(path, endpoint, type.id, portId, event,
          [type.handlers.indexOf(tie[0]), type.handlers.indexOf(tie[1])], [tie[0].event!, tie[1].event!]));
      }
    }
  }
  return issues;
}

/** The first two of the most specific rules whose event guards differ, when rule choice cannot tell them apart. */
function tiedRules<Rule extends { event?: string }>(specific: readonly Rule[]): [Rule, Rule] | undefined {
  const second = specific.find(rule => rule.event !== specific[0].event);
  return second ? [specific[0], second] : undefined;
}
