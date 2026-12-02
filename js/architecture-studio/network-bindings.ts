import type { AssemblyExpansion } from './assembly.ts';
import type { ArchitectureModel, Connection, ModelIssue } from './contracts.ts';
import { connectorCall, connectorLegs, correlatesReplies } from './named-connectors.ts';
import type { ConnectorLeg, ResolvedConnector } from './named-connectors.ts';
import type { PhysicalNetwork } from './network.ts';
import { elaborateArchitecture } from './router.ts';
import type { RoutingController } from './router.ts';

export function physicalPorts(model: ArchitectureModel) {
  const types = new Map(model.types.map(type => [type.id, type]));
  return new Map<string, { host: string; event: string }>(model.instances.flatMap(({ id, type, host }) => {
    const { inputs, outputs } = types.get(type)!;
    return [...inputs, ...outputs].map(port => [`${id}.${port.id}`, { host, event: port.event }] as const);
  }));
}

export type PhysicalPorts = ReturnType<typeof physicalPorts>;

export function physicalRoute(network: PhysicalNetwork, ports: PhysicalPorts, from: string, to: string, control = false) {
  const source = ports.get(from)!;
  const target = ports.get(to)!;
  return network.route(source.host, target.host, control ? null : source.event);
}

/** A control leg returns information to its source without an application payload. */
export function connectionControl(link: Connection, controller?: RoutingController): string | undefined {
  if (link.mode === 'call') return 'the blocking call’s terminal acknowledgment';
  if (controller?.telemetry.kind === 'sampled') return 'sampled routing telemetry';
  if (controller?.definition.onSettle?.length) return 'terminal routing feedback';
  return undefined;
}

/** Callee admission failures notify the invoking leaf even when another leaf supplies the normal reply. */
export function namedTransportLegs(connector: ResolvedConnector): (ConnectorLeg & { control?: string })[] {
  const legs = connectorLegs(connector);
  if (!correlatesReplies(connector)) return legs;
  const call = connectorCall(connector);
  return call ? [...legs, ...call.callers.map(({ request }) => ({
    from: call.callee, to: request, control: 'the call rejection notification',
  }))] : legs;
}

/** Check every possible authored delivery before a run, including both legs of a call. */
export function networkPathIssues(network: PhysicalNetwork, model: ArchitectureModel, named: readonly ResolvedConnector[],
  origins?: AssemblyExpansion['sourceMap']['connections']): ModelIssue[] {
  const ports = physicalPorts(model);
  const controllers = new Map(elaborateArchitecture(model).controllers.map(route => [route.output, route]));
  const issues: ModelIssue[] = [];
  const unjoined = new Set<string>();
  const check = (from: string, to: string, path: string, control?: string) => {
    if (physicalRoute(network, ports, from, to, Boolean(control)) !== null) return;
    const source = ports.get(from)!;
    const target = ports.get(to)!;
    const sites = network.unjoinedSites(source.host, target.host);
    if (sites) {
      const pair = [sites.from, sites.to].sort().join('>');
      if (!unjoined.has(pair)) issues.push({ path: 'siteLinks', networkSites: sites, message: `No connection joins site ${sites.from} to site ${sites.to}.` });
      unjoined.add(pair);
      return;
    }
    issues.push({ path, networkRoute: { fromHost: source.host, toHost: target.host },
      message: `No physical network path carries ${control ?? source.event} from ${source.host} to ${target.host}. In Deployment, connect the Network output on ${source.host} to the Network input on ${target.host}, or change the placement.` });
  };
  for (const [index, link] of model.connections.entries()) {
    const path = origins?.[link.id]?.path ?? `connections[${index}]`;
    check(link.from, link.to, path);
    const control = connectionControl(link, controllers.get(link.from));
    if (control) check(link.to, link.from, path, control);
  }
  for (const connector of named) {
    for (const { from, to, control } of namedTransportLegs(connector)) check(from.endpoint, to.endpoint, `${to.path}.endpoint`, control);
  }
  return issues;
}
