// The routing part of the architectural code model. A routing attachment of a component type is stated on its
// output: a built-in policy by the framework class that output passes, an inline policy by a class of the design that
// fills the framework's policy interface as a stub, its steps, telemetry and updates as derived comments. What the
// policy sees of its receivers is a model assumption, so it is a comment at the output. A weight belongs to the
// connection it weighs, so the wiring states it on that binding (code-wiring.mjs reads it with `routeWeight`).
// Members hold model facts only; printers decide the syntax.
import { routingLibrary } from './analysis.mjs';
import { routingStepComment, telemetryComment } from './code-comments.mjs';
import { authored } from './code-members.mjs';
import { codeTargetKey } from './code-targets.mjs';

const list = value => (Array.isArray(value) ? value : []);
const routeTarget = (typeId, output) => ({ kind: 'route', id: `${typeId}.${output}` });
const inline = route => Boolean(route.policy) && typeof route.policy === 'object';

/**
 * The routing an output of a type is declared with, or undefined when no routing attachment names it.
 * `policy` is the `routingLibrary` id of a built-in policy, else null; `policyUnit` is the id of the class of an
 * inline policy and `policyTarget` its target.
 * @param {{ id: string, routes?: object[] }} type
 * @param {string} output
 * @returns {{ policy: string|null, policyUnit?: string, policyTarget?: object, telemetry?: string }|undefined}
 */
export function routingOf(type, output) {
  const route = list(type.routes).find(item => item.output === output);
  if (!route) return undefined;
  const builtIn = typeof route.policy === 'string' && Object.hasOwn(routingLibrary, route.policy) ? route.policy : null;
  return {
    policy: builtIn,
    ...(inline(route) && { policyUnit: codeTargetKey(routeTarget(type.id, output)), policyTarget: routeTarget(type.id, output) }),
    ...(route.telemetry && { telemetry: telemetryComment(route.telemetry) }),
  };
}

/**
 * Whether any routing attachment of a type routes by an inline policy rather than a built-in one.
 * @param {{ routes?: object[] }} type
 * @returns {boolean}
 */
export const hasInlinePolicy = type => list(type.routes).some(inline);

/**
 * The weight a routing attachment gives the receiver a connection reaches, or undefined when it names none.
 * @param {{ routes?: object[] }|undefined} type The sending component's type.
 * @param {string} output The output the connection leaves.
 * @param {string} receiver The connection's `to` endpoint, as the weights name it.
 * @returns {number|undefined}
 */
export function routeWeight(type, output, receiver) {
  const weights = list(type?.routes).find(item => item.output === output)?.weights;
  return weights && Object.hasOwn(weights, receiver) ? weights[receiver] : undefined;
}

/**
 * One class per inline routing policy of a type: its `choose` states the steps and then the updates on choosing,
 * its `settled` the updates when a receiver is done, and the class what the policy sees.
 * @param {{ id: string, routes?: object[] }} type
 * @returns {import('./code-model.mjs').Unit[]}
 */
export function policyClasses(type) {
  return list(type.routes).filter(inline).map(route => {
    const target = routeTarget(type.id, route.output);
    const { steps = [], onChoose = [], onSettle = [] } = route.policy;
    return {
      id: codeTargetKey(target), kind: 'policy-class', name: `${type.id} ${route.output} policy`,
      base: { concept: 'policy-interface' }, target, origin: authored, members: [],
      data: {
        ...(route.telemetry && { telemetry: telemetryComment(route.telemetry) }),
        choose: [...steps, ...onChoose].map(routingStepComment),
        settled: onSettle.map(routingStepComment),
      },
    };
  });
}

/** `Type.output` split at its first dot; null without one. */
function routeParts(id) {
  const dot = id.indexOf('.');
  return dot > 0 ? { type: id.slice(0, dot), output: id.slice(dot + 1) } : null;
}

/**
 * The focus of a routing attachment: its output in the component class, with the framework class of a built-in
 * policy, or the design's own policy class and the framework's policy interface. Null when no route names the output.
 */
export const routingFocusByKind = {
  route(codeModel, target) {
    const parts = routeParts(target.id);
    const unit = parts && codeModel.units.find(item => item.kind === 'component-class' && item.target.id === parts.type);
    const output = unit?.members.find(item => item.kind === 'output' && item.data.port === parts.output);
    const routing = output?.data.routing;
    if (!routing) return null;
    const policy = routing.policyUnit && codeModel.units.find(item => item.id === routing.policyUnit);
    if (policy) return { unit, members: [output.id], also: [{ unit: policy, members: [policy.id] }], framework: [{ concept: 'policy-interface' }] };
    return { unit, members: [output.id], framework: routing.policy ? [{ concept: `policy:${routing.policy}` }] : [] };
  },
};
