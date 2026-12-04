import type { ArchitectureModel } from './contracts.ts';
import { connectorCall, connectorLegs, correlatesReplies } from './named-connectors.ts';
import { elementPipeline } from './connector-elements.ts';
import type { ResolvedConnector } from './named-connectors.ts';
import { physicalPorts, physicalRoute } from './network-bindings.ts';
import { hopHosts } from './network.ts';
import type { PhysicalNetwork } from './network.ts';

type Edge = { next: string; topic?: string; via?: string[] };
type Graph = Map<string, Edge[]>;

function join(graph: Graph, from: string, to: string, topic?: string, via?: string[]): void {
  const destinations = graph.get(from) ?? [];
  destinations.push({ next: to, topic, via });
  graph.set(from, destinations);
}

/** Build the structural potential graph by port. It ignores guards, queue space, and routing observations. */
export function compileReachability(model: ArchitectureModel, connectors: readonly ResolvedConnector[], network: PhysicalNetwork) {
  const types = new Map(model.types.map(type => [type.id, type]));
  const hosts = new Map<string, string>();
  /** The component instance that owns each port. */
  const owners = new Map<string, string>();
  const edges: Graph = new Map();
  const joins = new Map<string, { branches: string[]; next: string; via: string[] }[]>();
  const ports = physicalPorts(model);
  const route = (from: string, to: string) => physicalRoute(network, ports, from, to);
  const calls = connectors.flatMap(connector => {
    if (!correlatesReplies(connector)) return [];
    const call = connectorCall(connector);
    return call ? [call] : [];
  });
  const connect = (from: string, to: string, topic?: string) => join(edges, from, to, topic);
  const transfer = (from: string, to: string, topic?: string) => {
    const path = route(from, to);
    if (path) join(edges, from, to, topic, path.flatMap(hop => hop.device ?? []));
  };

  for (const instance of model.instances) {
    const type = types.get(instance.type)!;
    const address = (port: string) => `${instance.id}.${port}`;
    for (const { id } of [...type.inputs, ...type.outputs]) {
      hosts.set(address(id), instance.host);
      owners.set(address(id), instance.id);
    }
    for (const handler of type.handlers) {
      for (const outcome of handler.outcomes) {
        if (outcome.probability <= 0) continue;
        for (const output of outcome.emit) connect(address(handler.input), address(output));
        for (const timer of outcome.timers ?? []) connect(address(handler.input), address(timer.input));
      }
    }
  }
  for (const link of model.connections) transfer(link.from, link.to);
  for (const connector of connectors) {
    if (correlatesReplies(connector)) continue;
    const legs = connectorLegs(connector);
    if (elementPipeline(connector.elements).join) {
      const paths = legs.map(({ from, to }) => route(from.endpoint, to.endpoint));
      if (legs.length < 2 || paths.some(path => path === null)) continue;
      const gate = { branches: legs.map(leg => leg.from.endpoint), next: legs[0].to.endpoint,
        via: paths.flatMap(path => path!.flatMap(hopHosts)) };
      for (const branch of gate.branches) joins.set(branch, [...joins.get(branch) ?? [], gate]);
    } else {
      for (const { from, to } of legs) transfer(from.endpoint, to.endpoint, to.match);
    }
  }
  for (const call of calls) {
    for (const { request } of call.callers) transfer(request.endpoint, call.callee.endpoint);
  }

  /** Whether a path joins `target` to `completion` through up hosts and serving components. */
  return (target: string, completion: string, isHostUp: (host: string) => boolean, topic?: string,
    isServing: (instance: string) => boolean = () => true): boolean => {
    const replies: Graph = new Map();
    const available = (port: string) => {
      const host = hosts.get(port);
      return host !== undefined && isHostUp(host) && isServing(owners.get(port)!);
    };
    function hasPath(start: string, finish: string): boolean {
      const visited = new Set([start]);
      const remaining = [start];
      while (remaining.length > 0) {
        const port = remaining.pop()!;
        if (!available(port)) continue;
        if (port === finish) return true;
        for (const gate of joins.get(port) ?? []) {
          if (visited.has(gate.next) || !gate.via.every(isHostUp)) continue;
          if (!gate.branches.every(branch => visited.has(branch) && available(branch))) continue;
          visited.add(gate.next);
          remaining.push(gate.next);
        }
        for (const { next, topic: subscription, via } of [...edges.get(port) ?? [], ...replies.get(port) ?? []]) {
          if (visited.has(next) || (subscription !== undefined && subscription !== topic)) continue;
          if (via && !via.every(isHostUp)) continue;
          visited.add(next);
          remaining.push(next);
        }
      }
      return false;
    }

    // A reachable response enables only its caller's return path, never another caller's.
    // A fixed point permits a callee to receive a nested reply before producing its own response.
    const pending = new Set(calls);
    let changed = pending.size > 0;
    while (changed) {
      changed = false;
      for (const call of pending) {
        if (!hasPath(call.callee.endpoint, call.response.endpoint)) continue;
        pending.delete(call);
        changed = true;
        for (const { request, returning } of call.callers) {
          const canCarry = (from: string, to: string) => route(from, to)?.every(hop => hopHosts(hop).every(isHostUp));
          if (canCarry(request.endpoint, call.callee.endpoint) && canCarry(call.response.endpoint, returning.endpoint)) {
            join(replies, request.endpoint, returning.endpoint);
          }
        }
      }
    }
    return hasPath(target, completion);
  };
}
