import type { ModelIssue } from './contracts.ts';
import { routingLibrary } from './router-policy.ts';

const IDENTIFIER = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const ADDRESS = /^[A-Za-z][A-Za-z0-9_-]{0,39}\.[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const predicates = new Set(['eligible', 'admissible', 'known-queue', 'positive-weight']);
const scores = new Set(['queueLength', 'load', 'weight', 'outstanding']);
const MAX_TIME_MS = 1e12;

type Report = (path: string, message: string) => void;
type RecordValue = Record<string, unknown>;

function record(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIdentifier(value: unknown): value is string {
  return typeof value === 'string' && IDENTIFIER.test(value);
}

function validateSelector(step: RecordValue, path: string, report: Report): void {
  switch (step.op) {
    case 'filter':
      if (typeof step.field !== 'string' || !predicates.has(step.field)) report(`${path}.field`, 'Choose a valid routing predicate.');
      break;
    case 'rotate':
      if (!isIdentifier(step.cursor)) report(`${path}.cursor`, 'Name a routing cursor with a valid identifier.');
      break;
    case 'minimize': {
      const { by } = step;
      if (!record(by) || typeof by.field !== 'string' || !scores.has(by.field)) {
        report(`${path}.by`, 'Choose a supported routing score.');
      } else if (by.field === 'outstanding' && !isIdentifier(by.ledger)) {
        report(`${path}.by.ledger`, 'Name an outstanding-offer ledger with a valid identifier.');
      }
      break;
    }
    case 'first': break;
    case 'random':
      if (step.weight !== undefined && step.weight !== 'weight') report(`${path}.weight`, 'Weight a draw by target weight, or omit weighting.');
      break;
    default: report(path, 'Choose filter, rotate, minimize, first, or random.');
  }
}

function validateSteps(steps: unknown, path: string, report: Report): void {
  if (!Array.isArray(steps) || steps.length === 0 || steps.length > 32) {
    report(path, 'Enter one to 32 routing steps, ending in a picker.');
    return;
  }
  for (const [index, step] of steps.entries()) {
    const item = `${path}[${index}]`;
    if (!record(step)) {
      report(item, 'Enter a routing step object.');
      continue;
    }
    validateSelector(step, item, report);
    const chooses = step.op === 'first' || step.op === 'random';
    if (chooses !== (index === steps.length - 1)) report(item, 'Only the final routing step picks a target.');
  }
}

function actionNames(actions: unknown, path: string, operations: Record<string, string>, report: Report): Set<string> {
  const ledgers = new Set<string>();
  if (actions === undefined) return ledgers;
  if (!Array.isArray(actions) || actions.length > 16) {
    report(path, 'Enter up to 16 routing actions.');
    return ledgers;
  }
  for (const [index, action] of actions.entries()) {
    const item = `${path}[${index}]`;
    if (!record(action) || typeof action.op !== 'string' || !Object.hasOwn(operations, action.op)) {
      report(item, `Choose ${Object.keys(operations).join(' or ')}.`);
      continue;
    }
    const field = operations[action.op];
    const name = action[field];
    if (!isIdentifier(name)) report(`${item}.${field}`, `Name a ${field} with a valid identifier.`);
    else if (field === 'ledger') ledgers.add(name);
  }
  return ledgers;
}

function validatePolicy(policy: unknown, path: string, report: Report): void {
  if (typeof policy === 'string' && Object.hasOwn(routingLibrary, policy)) return;
  if (!record(policy) || policy.version !== 1) {
    report(path, 'Choose a library policy or enter a version 1 routing definition.');
    return;
  }
  validateSteps(policy.steps, `${path}.steps`, report);
  const reserved = actionNames(policy.onChoose, `${path}.onChoose`, { advance: 'cursor', reserve: 'ledger' }, report);
  const released = actionNames(policy.onSettle, `${path}.onSettle`, { release: 'ledger' }, report);
  if ([...reserved].some(ledger => !released.has(ledger))) {
    report(`${path}.onSettle`, 'Release each reserved ledger on terminal status.');
  }
}

function validateTelemetry(telemetry: unknown, path: string, report: Report): void {
  if (telemetry === undefined) return;
  if (!record(telemetry) || typeof telemetry.kind !== 'string' || !['blind', 'live', 'sampled'].includes(telemetry.kind)) {
    report(path, 'Choose blind, live, or sampled routing telemetry.');
    return;
  }
  for (const field of ['periodMs', 'delayMs', 'maxAgeMs', 'terminalDelayMs']) {
    const value = telemetry[field];
    const requiresPeriod = field === 'periodMs' && telemetry.kind === 'sampled';
    if (value === undefined && !requiresPeriod) continue;
    const positive = field === 'periodMs';
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (positive && value === 0) || value > MAX_TIME_MS) {
      report(`${path}.${field}`, `Enter a finite time ${positive ? 'greater than zero' : 'at least zero'} and at most ${MAX_TIME_MS} ms.`);
    }
  }
}

function validateWeights(weights: unknown, path: string, report: Report): void {
  if (weights === undefined) return;
  if (!record(weights)) {
    report(path, 'Enter weights keyed by destination port.');
    return;
  }
  for (const [destination, value] of Object.entries(weights)) {
    if (!ADDRESS.test(destination) || typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 1e12) {
      report(`${path}.${destination}`, 'Give an instance.port destination a positive finite weight of at most one trillion.');
    }
  }
}

function otherConnectionModes(model: RecordValue): Map<unknown, Set<string>> {
  const instances = (Array.isArray(model.instances) ? model.instances : []).filter(record);
  const byId = new Map(instances.map(instance => [instance.id, instance.type]));
  const result = new Map<unknown, Set<string>>();
  const connections = (Array.isArray(model.connections) ? model.connections : []).filter(record);
  for (const link of connections) {
    if (link.mode === 'dispatch' || typeof link.from !== 'string') continue;
    const [instance, output] = link.from.split('.');
    if (!byId.has(instance) || !output) continue;
    const type = byId.get(instance);
    const ports = result.get(type) ?? new Set<string>();
    ports.add(output);
    result.set(type, ports);
  }
  return result;
}

/** Report routing-only issues alongside the model's structural validator. */
export function validateRouting(model: unknown): ModelIssue[] {
  const issues: ModelIssue[] = [];
  if (!record(model) || !Array.isArray(model.types)) return issues;
  const report: Report = (path, message) => { issues.push({ path, message }); };
  const otherModes = otherConnectionModes(model);
  for (const [typeIndex, type] of model.types.entries()) {
    if (!record(type) || type.routes === undefined) continue;
    const path = `types[${typeIndex}].routes`;
    if (!Array.isArray(type.routes) || type.routes.length > 32) {
      report(path, 'Enter up to 32 routing attachments.');
      continue;
    }
    const outputs = new Set((Array.isArray(type.outputs) ? type.outputs : []).filter(record).map(port => port.id));
    const attached = new Set<string>();
    for (const [routeIndex, route] of type.routes.entries()) {
      const item = `${path}[${routeIndex}]`;
      if (!record(route)) {
        report(item, 'Enter a routing attachment object.');
        continue;
      }
      const { output } = route;
      if (!isIdentifier(output) || !outputs.has(output)) report(`${item}.output`, 'Choose an output on this component type.');
      else if (attached.has(output)) report(`${item}.output`, 'Each output can have one routing attachment.');
      else if (otherModes.get(type.id)?.has(output)) report(`${item}.output`, 'A routed output must use dispatch connections.');
      if (typeof output === 'string') attached.add(output);
      validatePolicy(route.policy, `${item}.policy`, report);
      validateTelemetry(route.telemetry, `${item}.telemetry`, report);
      validateWeights(route.weights, `${item}.weights`, report);
    }
  }
  return issues;
}
