import type { ComponentType } from './contracts.ts';
import type { StyleDiagnostic, StyleMode, StyleProfile, StyleRoute, StyleRule } from './design-rules-styles.ts';

export interface Binding {
  connector: { id: string; mode: StyleMode; blocking: boolean };
  source: string;
  sourceEndpoint: string;
  destination: string;
}

export interface ScopedEdge extends Binding {
  fromRole?: string;
  toRole?: string;
}

export function edgeFields(edge: ScopedEdge) {
  return { connectorId: edge.connector.id, fromRole: edge.fromRole, toRole: edge.toRole };
}

function matches(edge: ScopedEdge, route: StyleRoute): boolean {
  return edge.fromRole === route.from && edge.toRole === route.to && route.modes.includes(edge.connector.mode) &&
    (route.blocking === undefined || route.blocking === edge.connector.blocking);
}

function edgesOnCycles(edges: readonly ScopedEdge[]): ScopedEdge[] {
  const adjacency = new Map<string, string[]>();
  for (const { source, destination } of edges) {
    const next = adjacency.get(source) ?? [];
    next.push(destination);
    adjacency.set(source, next);
  }
  return edges.filter(({ source, destination }) => {
    const pending = [destination];
    const seen = new Set(pending);
    for (const instance of pending) {
      if (instance === source) return true;
      for (const candidate of adjacency.get(instance) ?? []) {
        if (seen.has(candidate)) continue;
        seen.add(candidate);
        pending.push(candidate);
      }
    }
    return false;
  });
}

function matchesBehavior(type: ComponentType, rule: Extract<StyleRule, { kind: 'handler-pair' }>): boolean {
  const cases = type.handlers.flatMap(handler => handler.outcomes.filter(outcome => outcome.probability > 0)
    .map(outcome => ({ input: handler.input, state: handler.state, guarded: handler.state !== undefined,
      assignsState: outcome.nextState !== undefined, emits: outcome.emit.length > 0 })));
  const matching = (pattern: typeof rule.first) => cases.filter(item =>
    (pattern.guarded === undefined || item.guarded === pattern.guarded) &&
    (pattern.assignsState === undefined || item.assignsState === pattern.assignsState) &&
    (pattern.emits === undefined || item.emits === pattern.emits));
  const second = matching(rule.second);
  return matching(rule.first).some(first => second.some(item =>
    (rule.inputs === 'same' ? first.input === item.input : first.input !== item.input) &&
    (!rule.differentGuardStates || first.state !== item.state)));
}

function reachableMembers(start: string[], edges: readonly ScopedEdge[], reverse: boolean): Set<string> {
  const pending = [...start];
  const reached = new Set(start);
  for (const id of pending) {
    for (const edge of edges) {
      const source = reverse ? edge.destination : edge.source;
      const next = reverse ? edge.source : edge.destination;
      if (source !== id || reached.has(next)) continue;
      reached.add(next);
      pending.push(next);
    }
  }
  return reached;
}

export interface StyleMember {
  classifier: string;
  hosts: Set<string>;
  types: Set<ComponentType>;
}

interface StyleFacts {
  edges: readonly ScopedEdge[];
  members: ReadonlyMap<string, StyleMember>;
  inRole: (role: string) => string[];
}

type Report = (ruleId: string, message: string, details?: Partial<StyleDiagnostic>) => void;

/** Interpret the same profile rules exposed to students, on the selected occurrence boundary. */
export function evaluateConstraints(profile: StyleProfile, { edges, members, inRole }: StyleFacts, report: Report): void {
  for (const rule of profile.rules) {
    switch (rule.kind) {
      case 'allow-routes':
        for (const edge of edges) {
          if (rule.routes.some(route => matches(edge, route))) continue;
          const message = `Connector ${edge.connector.id} uses ${edge.connector.mode} from ${edge.fromRole ?? 'an unassigned role'} to ${edge.toRole ?? 'an unassigned role'}. This binding violates ${rule.id}.`;
          report(rule.id, message, edgeFields(edge));
        }
        break;
      case 'require-binding': {
        const ownerRole = rule.owner === 'destination' ? rule.route.to : rule.route.from;
        const permitted = edges.filter(edge => matches(edge, rule.route));
        const minimum = rule.distinctNeighbors ?? 1;
        for (const instanceId of inRole(ownerRole)) {
          const groups = new Map<string, Set<string>>();
          for (const edge of permitted) {
            if (edge.source === edge.destination) continue;
            const key = rule.sameOutput ? edge.sourceEndpoint : '';
            const neighbors = groups.get(key) ?? new Set<string>();
            if (rule.owner !== 'destination' && edge.source === instanceId) neighbors.add(edge.destination);
            if (rule.owner !== 'source' && edge.destination === instanceId) neighbors.add(edge.source);
            groups.set(key, neighbors);
          }
          if ([...groups.values()].some(neighbors => neighbors.size >= minimum)) continue;
          const message = `Member ${instanceId} needs a permitted ${rule.route.from} to ${rule.route.to} binding${minimum > 1 ? ` with ${minimum} distinct neighbors` : ''}${rule.sameOutput ? ' from one output' : ''} within the scope.`;
          report(rule.id, message, { instanceId, fromRole: rule.route.from, toRole: rule.route.to });
        }
        break;
      }
      case 'require-path': {
        const back = rule.owner === 'source';
        const reachable = reachableMembers(inRole(back ? rule.to : rule.from), edges, back);
        for (const instanceId of inRole(back ? rule.from : rule.to)) {
          if (!reachable.has(instanceId)) report(rule.id, `Member ${instanceId} needs a path from ${rule.from} to ${rule.to}.`,
            { instanceId, fromRole: rule.from, toRole: rule.to });
        }
        break;
      }
      case 'host-placement': {
        const occupied = new Map<string, string>();
        for (const role of rule.roles) {
          for (const instanceId of inRole(role)) {
            for (const host of members.get(instanceId)?.hosts ?? []) {
              if (rule.relation === 'together' && occupied.size && !occupied.has(host)) {
                report(rule.id, `${instanceId} uses ${host}. Place the shared-memory participants on one device.`, { instanceId });
              } else if (rule.relation === 'separate-roles' && occupied.has(host) && occupied.get(host) !== role) {
                report(rule.id, `${instanceId} shares ${host} with role ${occupied.get(host)}. Place role ${role} on a separate device.`, { instanceId });
              }
              occupied.set(host, role);
            }
          }
        }
        break;
      }
      case 'distinct-types': {
        const classifiers = new Set(inRole(rule.role).flatMap(id => members.get(id)?.classifier ?? []));
        if (classifiers.size < rule.minimum) report(rule.id, `Role ${rule.role} needs at least ${rule.minimum} different component types.`);
        break;
      }
      case 'handler-pair':
        for (const instanceId of inRole(rule.role)) {
          const types = members.get(instanceId)?.types ?? [];
          if (![...types].some(type => matchesBehavior(type, rule))) report(rule.id, `Check the behavior of ${instanceId}. ${rule.explanation}`, { instanceId });
        }
        break;
      case 'acyclic':
        for (const edge of edgesOnCycles(edges)) {
          report(rule.id, `Connector ${edge.connector.id} participates in a cycle inside the selected scope.`, edgeFields(edge));
        }
    }
  }
}
