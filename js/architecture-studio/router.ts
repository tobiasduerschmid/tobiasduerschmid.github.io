import type { ArchitectureModel, ComponentType, Connection } from './contracts.ts';
import {
  legacyDispatchTelemetry, resolveRoutingPolicy, resolveRoutingTelemetry,
} from './router-policy.ts';
import type { RouterDefinition, RoutingAttachment, RoutingTelemetry } from './router-policy.ts';

export {
  createRoutingRuntime, legacyDispatchDefinition, legacyDispatchTelemetry,
  resolveRoutingPolicy, resolveRoutingTelemetry, routingLibrary,
} from './router-policy.ts';
export type {
  RouterDefinition, RoutingAttachment, RoutingOfferAction, RoutingPredicate,
  RoutingDecisionEvidence, RoutingRuntime, RoutingScore, RoutingStep, RoutingStepEvidence,
  RoutingTarget, RoutingTelemetry, RoutingTerminalAction,
} from './router-policy.ts';
export { validateRouting } from './router-validation.ts';

export interface RoutingOrigin {
  type: string;
  instance: string;
  port: string;
  path: string;
  policyName?: string;
}

export interface RoutingController {
  id: string;
  type: string;
  instance: string;
  host: string;
  output: string;
  definition: RouterDefinition;
  telemetry: RoutingTelemetry;
  weights: Record<string, number>;
  implicit: boolean;
}

export interface ElaboratedArchitecture {
  model: ArchitectureModel;
  controllers: RoutingController[];
  sourceMap: Record<string, RoutingOrigin>;
}

/** Instantiate a library balancer as an ordinary, editable component type. */
export function createLoadBalancerType(options: {
  id: string;
  event: string;
  policy: RoutingAttachment['policy'];
  telemetry?: RoutingTelemetry;
  durationMs?: number;
}): ComponentType {
  const { id, event, policy, telemetry = { kind: 'live' }, durationMs = 0 } = options;
  return {
    id,
    inputs: [{ id: 'receive', event }],
    outputs: [{ id: 'offer', event }],
    handlers: [{ input: 'receive', outcomes: [{ probability: 1, durationMs, emit: ['offer'] }] }],
    routes: [{ output: 'offer', policy: typeof policy === 'string' ? policy : resolveRoutingPolicy(policy), telemetry: { ...telemetry } }],
  };
}

type ElaboratedType = Omit<ComponentType, 'routes'> & {
  routes?: (Omit<RoutingAttachment, 'policy'> & { policy: RouterDefinition })[];
};

function elaborateType({ routes, ...type }: ComponentType): ElaboratedType {
  return routes ? {
    ...type,
    routes: routes.map(route => ({
      ...route,
      policy: resolveRoutingPolicy(route.policy),
      telemetry: resolveRoutingTelemetry(route.telemetry),
      ...(route.weights && { weights: { ...route.weights } }),
    })),
  } : type;
}

/** Elaborate validated attachment references without changing bound endpoints or host IDs. */
export function elaborateArchitecture(model: ArchitectureModel): ElaboratedArchitecture {
  const types = model.types.map(elaborateType);
  const typeIndices = new Map(types.map((type, index) => [type.id, index]));
  const dispatches = new Map<string, { first: number; links: Connection[] }>();
  for (const [index, connection] of model.connections.entries()) {
    if (connection.mode !== 'dispatch') continue;
    const group = dispatches.get(connection.from) ?? { first: index, links: [] };
    group.links.push(connection);
    dispatches.set(connection.from, group);
  }
  const controllers: RoutingController[] = [];
  const origins: [string, RoutingOrigin][] = [];
  for (const instance of model.instances) {
    const typeIndex = typeIndices.get(instance.type)!;
    const type = types[typeIndex];
    for (const port of type.outputs) {
      const output = `${instance.id}.${port.id}`;
      const dispatch = dispatches.get(output);
      if (dispatch === undefined) continue;

      const routeIndex = type.routes?.findIndex(attachment => attachment.output === port.id) ?? -1;
      const route = type.routes?.[routeIndex];
      const original = model.types[typeIndex].routes?.[routeIndex];
      const id = `route:${output}`;
      const weights = Object.fromEntries(dispatch.links.flatMap(link => {
        const weight = link.weight ?? route?.weights?.[link.to];
        return weight === undefined ? [] : [[link.to, weight]];
      }));
      controllers.push({
        id, type: type.id, instance: instance.id, host: instance.host, output,
        definition: route?.policy ?? resolveRoutingPolicy(),
        telemetry: route?.telemetry ?? { ...legacyDispatchTelemetry },
        weights, implicit: route === undefined,
      });
      origins.push([id, {
        type: type.id, instance: instance.id, port: port.id,
        path: route ? `types[${typeIndex}].routes[${routeIndex}]` : `connections[${dispatch.first}]`,
        ...(typeof original?.policy === 'string' && { policyName: original.policy }),
      }]);
    }
  }
  return { model: { ...model, types }, controllers, sourceMap: Object.fromEntries(origins) };
}
