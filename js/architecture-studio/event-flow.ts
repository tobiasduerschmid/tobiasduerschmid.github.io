// Which event types can reach each input of an elaborated design. A sound data-flow analysis: it follows the types
// from the workloads through rule choice, emissions, timers, connections and connectors until nothing changes, using
// the same rule choice and the same message type rules as the simulator, with every positive probability possible.
import type { ArchitectureModel, ComponentType, Handler } from './contracts.ts';
import { carriedEventType, joinedEventType, sentEventType } from './event-types.ts';
import type { EventTypeOrder } from './event-types.ts';
import { chooseRule } from './rule-choice.ts';
import type { RuleSituation } from './rule-choice.ts';
import { connectorLegs } from './named-connectors.ts';
import type { ResolvedConnector } from './named-connectors.ts';
import { elementPipeline } from './connector-elements.ts';
import { isMonitoringKind } from './watch.ts';

/** Above this many combinations of branch types, a join contributes its role type and the branches' common ancestors. */
const MAX_JOIN_COMBINATIONS = 256;

/** A join connector: the outputs its branches leave, and the inputs (with their role's type) its continuation reaches. */
type JoinGate = { branches: string[]; receivers: { endpoint: string; event: string }[] };

/** The rules of one input of a component type, with every situation they can be chosen in. */
export interface InputRules {
  rules: Handler[];
  situations: Omit<RuleSituation, 'event'>[];
}

/**
 * The rules of `port` and the situations rule choice can meet there: each state the component can be in (its initial
 * state and every state an outcome enters), crossed with each request class a rule of the input names and any other class.
 */
export function inputRules(type: ComponentType, port: string): InputRules {
  const rules = type.handlers.filter(handler => handler.input === port);
  const entered = type.handlers.flatMap(handler => handler.outcomes)
    .flatMap(outcome => outcome.probability > 0 && outcome.nextState !== undefined ? [outcome.nextState] : []);
  const states = [...new Set([type.initialState, ...entered])];
  const classes = [...new Set([...rules.flatMap(rule => rule.requestClass ?? []), undefined])];
  return { rules, situations: states.flatMap(state => classes.map(requestClass => ({ state, requestClass }))) };
}

/** Every way to take one type from each set. */
function* combinations(sets: readonly ReadonlySet<string>[], prefix: string[] = []): Generator<string[]> {
  if (prefix.length === sets.length) {
    yield prefix;
    return;
  }
  for (const type of sets[prefix.length]) yield* combinations(sets, [...prefix, type]);
}

/** The types a join can deliver, given the types each branch can send. */
function joinedTypes(order: EventTypeOrder, branches: readonly ReadonlySet<string>[], roleEvent: string): string[] {
  const count = branches.reduce((product, set) => product * set.size, 1);
  if (count <= MAX_JOIN_COMBINATIONS) return [...combinations(branches)].map(types => joinedEventType(order, types, roleEvent));
  const common = order.types.filter(ancestor => branches.every(set => [...set].some(type => order.isA(type, ancestor))));
  return [roleEvent, ...common];
}

/** Each port's declared type, and each input's rules, keyed `instance.port`. */
function portsOf(model: ArchitectureModel) {
  const portEvents = new Map<string, string>();
  const inputs = new Map<string, InputRules>();
  const rulesByType = new Map(model.types.map(type => [type.id, { type, rules: type.inputs.map(port => [port.id, inputRules(type, port.id)] as const) }]));
  for (const instance of model.instances) {
    const { type, rules } = rulesByType.get(instance.type)!;
    for (const port of [...type.inputs, ...type.outputs]) portEvents.set(`${instance.id}.${port.id}`, port.event);
    for (const [port, rule] of rules) inputs.set(`${instance.id}.${port}`, rule);
  }
  return { portEvents, inputs };
}

/**
 * How messages leave outputs: the inputs each output's connections and connector legs carry them to, and the joins its
 * branches feed. `seeds` are where types start: workload targets (their mix, else the target's type) and monitoring
 * ports, whose pings, echoes and heartbeats carry their port's type.
 */
function wiringOf(model: ArchitectureModel, connectors: readonly ResolvedConnector[], portEvents: ReadonlyMap<string, string>) {
  const moves = new Map<string, string[]>();
  const move = (from: string, to: string) => moves.set(from, [...moves.get(from) ?? [], to]);
  const gates = new Map<string, JoinGate[]>();
  const seeds: [string, string][] = [];
  for (const connection of model.connections) move(connection.from, connection.to);
  for (const connector of connectors) {
    if (elementPipeline(connector.elements).join) {
      const gate = {
        branches: connector.attachments.filter(binding => binding.direction === 'input').map(binding => binding.endpoint),
        receivers: connector.attachments.filter(binding => binding.direction === 'output').map(({ endpoint, event }) => ({ endpoint, event })),
      };
      for (const branch of gate.branches) gates.set(branch, [...gates.get(branch) ?? [], gate]);
      continue;
    }
    const monitoring = isMonitoringKind(connector.kind);
    for (const { from, to } of connectorLegs(connector)) {
      move(from.endpoint, to.endpoint);
      if (monitoring) seeds.push([from.endpoint, portEvents.get(from.endpoint)!], [to.endpoint, portEvents.get(to.endpoint)!]);
    }
  }
  for (const { target, mix } of model.workloads) {
    for (const event of mix?.map(entry => entry.event) ?? [portEvents.get(target)!]) seeds.push([target, event]);
  }
  return { moves, gates, seeds };
}

/** The event types that can reach each input of a flat design, keyed `instance.input`. */
export function reachableEventTypes(model: ArchitectureModel, connectors: readonly ResolvedConnector[], order: EventTypeOrder):
  Map<string, Set<string>> {
  const { portEvents, inputs } = portsOf(model);
  const { moves, gates, seeds } = wiringOf(model, connectors, portEvents);
  const reached = new Map<string, Set<string>>();
  const pending: [string, string][] = [];
  const reach = (address: string, event: string) => {
    const set = reached.get(address) ?? new Set<string>();
    if (set.has(event)) return;
    set.add(event);
    reached.set(address, set);
    pending.push([address, event]);
  };
  /** A message of type `event` handled at an input: what the chosen rule's outcomes send and schedule, in every situation. */
  const handle = (address: string, event: string, { rules, situations }: InputRules) => {
    const instance = address.split('.')[0];
    for (const situation of situations) {
      for (const outcome of chooseRule(rules, { ...situation, event }, order)?.outcomes ?? []) {
        if (outcome.probability <= 0) continue;
        for (const output of outcome.emit) {
          const at = `${instance}.${output}`;
          reach(at, sentEventType(order, event, portEvents.get(at)!, outcome.emitAs?.[output]));
        }
        for (const { input } of outcome.timers ?? []) {
          const at = `${instance}.${input}`;
          reach(at, carriedEventType(order, event, portEvents.get(at)!));
        }
      }
    }
  };
  /** A message of type `event` leaving an output: every input it moves to, and every join it is a branch of. */
  const leave = (address: string, event: string) => {
    for (const to of moves.get(address) ?? []) reach(to, event);
    for (const { branches, receivers } of gates.get(address) ?? []) {
      const sent = branches.map(branch => reached.get(branch));
      if (sent.some(set => set === undefined)) continue;
      for (const receiver of receivers) {
        for (const type of joinedTypes(order, sent as Set<string>[], receiver.event)) reach(receiver.endpoint, type);
      }
    }
  };
  seeds.forEach(([address, event]) => reach(address, event));
  while (pending.length) {
    const [address, event] = pending.pop()!;
    const rules = inputs.get(address);
    if (rules) handle(address, event, rules);
    else leave(address, event);
  }
  return new Map([...reached].filter(([address]) => inputs.has(address)));
}
