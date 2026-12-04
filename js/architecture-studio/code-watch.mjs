// The watchdog part of the architectural code model (spec section 7). A watchdog type's Watch is one member of its
// class, whose base is the framework's watchdog of its method; the member passes the Watch's interval, timeout and on
// failure, and names the input the Watch takes in itself. A Heartbeat routine is a periodic member of the watched
// component's class, with the watchdogs whose interval it sends at. Members hold model facts only; printers decide
// the syntax. The focus functions say which lines a Code view of a Watch or a Heartbeat routine puts in focus.
import { codeMember } from './code-members.mjs';
import { codeTargetKey, heartbeatTarget, portTarget, watchTarget } from './code-targets.mjs';

const list = value => (Array.isArray(value) ? value : []);
const memberOf = endpoint => endpoint.split('.')[0];

/** The framework class a watchdog type extends: its method's watchdog. */
export const watchdogConcept = watch => `watchdog:${watch.method}`;

/**
 * The Watch of a watchdog type as one member, or none for another type. Its input port has no handler and no other
 * place: the member's line declares it (`inputPart`), so that the port's Code view focuses that line.
 * @param {object} type
 * @returns {import('./code-model.mjs').Member[]}
 */
export function watchMembers(type) {
  const { watch } = type;
  if (!watch) return [];
  const input = portTarget('input', type.id, watch.input);
  return [codeMember('watch', watchTarget(type.id), {
    method: watch.method, intervalMs: watch.intervalMs, timeoutMs: watch.timeoutMs, onFailure: watch.onFailure,
    ...(watch.output !== undefined && { output: watch.output }), input: watch.input,
    event: type.inputs.find(port => port.id === watch.input)?.event, inputPart: codeTargetKey(input),
  }, [input, ...(watch.output !== undefined ? [portTarget('output', type.id, watch.output)] : [])])];
}

/** The watchdogs, with their interval, that some occurrence of `typeId` sends heartbeats to on `output`, in any scope. */
function heartbeatWatchdogs(model, typeId, output) {
  const typeOf = id => list(model.types).find(type => type.id === id);
  const found = new Map();
  for (const scope of [model, ...list(model.assemblyLibrary)]) {
    const occurrences = new Set(list(scope.instances).filter(item => item.type === typeId).map(item => item.id));
    for (const connector of list(scope.connectorInstances)) {
      const type = list(model.connectorTypes).find(item => item.id === connector.type);
      if (type?.kind !== 'heartbeat') continue;
      const roleOf = arm => list(type.roles).find(role => role.id === arm.role);
      const sends = connector.attachments.some(arm => roleOf(arm)?.direction === 'input' && occurrences.has(memberOf(arm.endpoint))
        && arm.endpoint.slice(arm.endpoint.indexOf('.') + 1) === output);
      if (!sends) continue;
      for (const arm of connector.attachments.filter(each => roleOf(each)?.direction === 'output')) {
        const watchdog = memberOf(arm.endpoint);
        const watch = typeOf(list(scope.instances).find(item => item.id === watchdog)?.type)?.watch;
        if (watch && !found.has(watchdog)) found.set(watchdog, { id: watchdog, intervalMs: watch.intervalMs });
      }
    }
  }
  return [...found.values()];
}

/**
 * Each Heartbeat routine of a type as a periodic member, with the watchdogs it sends at the interval of.
 * @param {object} model The effective design, whose connectors say which watchdog each output is attached to.
 * @param {object} type
 * @returns {import('./code-model.mjs').Member[]}
 */
export function heartbeatMembers(model, type) {
  return list(type.heartbeats).map(({ output }) => codeMember('periodic', heartbeatTarget(type.id, output), {
    output, event: type.outputs.find(port => port.id === output)?.event,
    watchdogs: heartbeatWatchdogs(model, type.id, output),
  }, [portTarget('output', type.id, output)]));
}

/** Each returns the ids in focus inside a component class, or null when the target is not there. */
export const watchFocusByKind = {
  watch: (unit, parts, target) => (unit.members.some(item => item.id === codeTargetKey(target)) ? [codeTargetKey(target)] : null),
  heartbeat: (unit, parts, target) => (unit.members.some(item => item.id === codeTargetKey(target)) ? [codeTargetKey(target)] : null),
};

/** The Watch member that declares an input of the class, if the input is a Watch's. */
export const watchOfInput = (unit, input) => unit.members.find(item => item.kind === 'watch' && item.data.input === input);

/** What a Code view of a Watch shows after the design's line: its framework watchdog, with the values the line passes. */
export function watchFramework(unit) {
  const watch = unit.members.find(item => item.kind === 'watch');
  if (!watch) return [];
  const { method, intervalMs, timeoutMs, onFailure } = watch.data;
  return [{ concept: watchdogConcept({ method }), parameters: { intervalMs, timeoutMs, onFailure } }];
}
