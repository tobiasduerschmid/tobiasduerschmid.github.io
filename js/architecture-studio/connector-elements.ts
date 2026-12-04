// A connector type's behavior as a short pipeline of first-class elements. This module is the data model only:
// presets, settings, composition rules, parameter checks and classification. How a pipeline runs lives in
// connector-runtime.ts, so neither depends on the other's choices.
import { namedConnectorProtocols } from './named-connectors.ts';
import type { ConnectorSettings, NamedConnectorKind } from './named-connectors.ts';
import { isMonitoringKind } from './watch.ts';

export type BufferScope = 'shared' | 'receiver';
export type WhenFull = 'block' | 'drop-newest' | 'drop-oldest';
export type DistributeTo = 'all' | 'matching' | 'one-ready';
export type WhenBusy = 'reject' | 'wait' | 'poll';

export type ConnectorElement =
  | { element: 'join'; timeoutMs: number }
  | { element: 'buffer'; scope: BufferScope; capacity: number; whenFull: WhenFull }
  | { element: 'distribute'; to: DistributeTo }
  | { element: 'transfer'; delayMs: number }
  | { element: 'deliver'; whenBusy: WhenBusy; retryMs?: number }
  | { element: 'reply'; timeoutMs: number; replyDelayMs: number; callerWaits: boolean };

export type ConnectorElementName = ConnectorElement['element'];
type Of<Name extends ConnectorElementName> = Extract<ConnectorElement, { element: Name }>;

/** A connector's elements by slot, in canonical order. Distribute, Transfer and Deliver are always present. */
export interface ElementPipeline {
  join?: Of<'join'>;
  shared?: Of<'buffer'>;
  distribute: Of<'distribute'>;
  receiver?: Of<'buffer'>;
  transfer: Of<'transfer'>;
  deliver: Of<'deliver'>;
  reply?: Of<'reply'>;
}

/** Canonical order of the slots, with the name each takes in a sentence. */
const slots = [
  ['join', 'Join'], ['shared', 'shared Buffer'], ['distribute', 'Distribute'], ['receiver', 'receiver Buffer'],
  ['transfer', 'Transfer'], ['deliver', 'Deliver'], ['reply', 'Reply'],
] as const;
type Slot = typeof slots[number][0];
const orderSentence = `The order is ${slots.map(([, name]) => name).join(', ')}.`;

const slotOf = (element: ConnectorElement): Slot => element.element === 'buffer' ? element.scope : element.element;

export const elementRules = Object.freeze({
  bufferForWaiting: 'Wait and poll need a buffer to hold the item.',
  readyForSharedWaiting: 'With only a shared buffer, waiting needs Distribute to one ready receiver.',
  directOnly: 'Join and Reply carry each item straight to its receiver, so they combine with no buffer.',
  joinOrReply: 'Join and Reply cannot be combined.',
  replyNeedsCallRoles: 'Reply needs the request and reply roles of a call–return connector type.',
  callRolesNeedReply: 'A connector type with request and reply roles needs Reply.',
  required: 'Add {name}: every connector has one Distribute, one Transfer and one Deliver.',
});

const freeze = (elements: ConnectorElement[]) => Object.freeze(elements.map(element => Object.freeze(element)));
const fanout = (to: DistributeTo): ConnectorElement[] => [{ element: 'distribute', to }, { element: 'transfer', delayMs: 0 }, { element: 'deliver', whenBusy: 'reject' }];
const queue: ConnectorElement[] = [{ element: 'buffer', scope: 'shared', capacity: 8, whenFull: 'drop-newest' },
  { element: 'distribute', to: 'one-ready' }, { element: 'transfer', delayMs: 0 }, { element: 'deliver', whenBusy: 'poll', retryMs: 1 }];

const presets: Readonly<Record<NamedConnectorKind, readonly ConnectorElement[]>> = Object.freeze({
  broadcast: freeze(fanout('all')),
  'publish-subscribe': freeze(fanout('matching')),
  pipe: freeze([{ element: 'buffer', scope: 'shared', capacity: 8, whenFull: 'block' }, { element: 'distribute', to: 'one-ready' },
    { element: 'transfer', delayMs: 0 }, { element: 'deliver', whenBusy: 'wait' }]),
  'message-queue': freeze(queue),
  'competing-queue': freeze(queue),
  'correlated-join': freeze([{ element: 'join', timeoutMs: 1000 }, ...fanout('all')]),
  'call-return': freeze([...fanout('all'), { element: 'reply', timeoutMs: 1000, replyDelayMs: 0, callerWaits: true }]),
  // The Reply's timeout is the watchdog's (watch.ts, `withWatchdogTimeout`); 200 ms is the default ping/echo timeout.
  'ping-echo': freeze([...fanout('all'), { element: 'reply', timeoutMs: 200, replyDelayMs: 0, callerWaits: false }]),
  heartbeat: freeze(fanout('all')),
});

/** The catalog kind as a composition of elements, with the catalog's default parameters. */
export function presetElements(kind: NamedConnectorKind): ConnectorElement[] {
  return presets[kind].map(element => ({ ...element }));
}

/** Index the elements by slot. The list must be valid (see `elementIssues`). */
export function elementPipeline(elements: readonly ConnectorElement[]): ElementPipeline {
  const pipeline: Partial<Record<Slot, ConnectorElement>> = {};
  for (const element of elements) pipeline[slotOf(element)] = element;
  return pipeline as ElementPipeline;
}

/** The connector settings an element list takes: each maps onto exactly one element parameter. */
export function settingTargets(elements: readonly ConnectorElement[]): Set<keyof ConnectorSettings> {
  const { join, shared, deliver, reply } = elementPipeline(elements);
  const keys = new Set<keyof ConnectorSettings>(['delayMs']);
  if (shared) keys.add('capacity').add('overflow');
  if (deliver?.whenBusy === 'poll') keys.add('retryMs');
  if (join || reply) keys.add('timeoutMs');
  if (reply) keys.add('replyDelayMs').add('blocking');
  return keys;
}

/** Apply connector settings to the element parameters they name. Settings without a target are ignored. */
export function applySettings(elements: readonly ConnectorElement[], settings: ConnectorSettings = {}): ConnectorElement[] {
  return elements.map(element => {
    switch (element.element) {
      case 'transfer': return settings.delayMs === undefined ? { ...element } : { ...element, delayMs: settings.delayMs };
      case 'buffer':
        if (element.scope !== 'shared') return { ...element };
        return {
          ...element, ...(settings.capacity !== undefined && { capacity: settings.capacity }),
          ...(settings.overflow !== undefined && { whenFull: settings.overflow === 'drop' ? 'drop-newest' : 'block' }),
        };
      case 'deliver':
        return element.whenBusy === 'poll' && settings.retryMs !== undefined ? { ...element, retryMs: settings.retryMs } : { ...element };
      case 'join': return settings.timeoutMs === undefined ? { ...element } : { ...element, timeoutMs: settings.timeoutMs };
      case 'reply':
        return {
          ...element, ...(settings.timeoutMs !== undefined && { timeoutMs: settings.timeoutMs }),
          ...(settings.replyDelayMs !== undefined && { replyDelayMs: settings.replyDelayMs }),
          ...(settings.blocking !== undefined && { callerWaits: settings.blocking }),
        };
      default: return { ...element };
    }
  });
}

/** A connector type's elements: its own or its kind's preset, then the type's settings, then the instance's. */
export function connectorElements(
  type: { kind: NamedConnectorKind; elements?: readonly ConnectorElement[]; settings?: ConnectorSettings }, overrides?: ConnectorSettings,
): ConnectorElement[] {
  const base = type.elements ? type.elements.map(element => ({ ...element })) : presetElements(type.kind);
  return applySettings(applySettings(base, type.settings), overrides);
}

/** Whether a type of this base kind may attach several receivers. With one, Distribute has nothing to choose. */
export function admitsSeveralReceivers(base: NamedConnectorKind): boolean {
  return namedConnectorProtocols[base].maximum.output > 1;
}

/**
 * The catalog kind an element list behaves as. `base` is the type's kind, which fixes how many receivers it may have:
 * a shared queue in front of several possible receivers is a competing-consumer queue. A monitoring kind's elements are
 * fixed, so it stays its own kind.
 */
export function classifyElements(elements: readonly ConnectorElement[], base?: NamedConnectorKind): NamedConnectorKind {
  if (base !== undefined && isMonitoringKind(base)) return base;
  const { join, shared, distribute, deliver, reply } = elementPipeline(elements);
  if (reply) return 'call-return';
  if (join) return 'correlated-join';
  if (distribute?.to === 'matching') return 'publish-subscribe';
  if (shared) {
    if (shared.whenFull === 'block' && deliver?.whenBusy === 'wait') return 'pipe';
    return base !== undefined && admitsSeveralReceivers(base) ? 'competing-queue' : 'message-queue';
  }
  return 'broadcast';
}

export interface ElementIssue {
  /** The element's position, when the issue concerns one element. */
  index?: number;
  /** The element parameter, when the issue concerns one parameter. */
  field?: string;
  message: string;
}

type Row = Record<string, unknown>;
const row = (value: unknown): value is Row => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const finiteTime = (value: unknown, minimum = 0) => typeof value === 'number' && Number.isFinite(value) && value >= minimum && value <= 1e12;
const timeMessage = 'Enter a finite time in milliseconds within the supported range.';
const choice = <T extends string>(values: readonly T[]) => (value: unknown): value is T => values.includes(value as T);

const parameterChecks: Record<string, Record<string, (value: unknown) => string | undefined>> = {
  join: { timeoutMs: value => finiteTime(value, Number.MIN_VALUE) ? undefined : timeMessage },
  buffer: {
    scope: value => choice(['shared', 'receiver'])(value) ? undefined : 'Choose shared or receiver.',
    capacity: value => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 10000 ? undefined : 'Enter a capacity from 1 to 10000 items.',
    whenFull: value => choice(['block', 'drop-newest', 'drop-oldest'])(value) ? undefined : 'Choose block, drop-newest or drop-oldest.',
  },
  distribute: { to: value => choice(['all', 'matching', 'one-ready'])(value) ? undefined : 'Choose all, matching or one-ready.' },
  transfer: { delayMs: value => finiteTime(value) ? undefined : timeMessage },
  deliver: {
    whenBusy: value => choice(['reject', 'wait', 'poll'])(value) ? undefined : 'Choose reject, wait or poll.',
    retryMs: value => value === undefined || finiteTime(value, Number.MIN_VALUE) ? undefined : timeMessage,
  },
  reply: {
    timeoutMs: value => finiteTime(value, Number.MIN_VALUE) ? undefined : timeMessage,
    replyDelayMs: value => finiteTime(value) ? undefined : timeMessage,
    callerWaits: value => typeof value === 'boolean' ? undefined : 'Enter true or false.',
  },
};

/** Check one element's shape and parameters. Returns the issues, or the element when it is well formed. */
function checkElement(value: unknown, index: number): ElementIssue[] | ConnectorElement {
  if (!row(value) || typeof value.element !== 'string' || !Object.hasOwn(parameterChecks, value.element)) {
    return [{ index, field: 'element', message: 'Choose join, buffer, distribute, transfer, deliver or reply.' }];
  }
  const checks = parameterChecks[value.element];
  const issues: ElementIssue[] = [];
  for (const key of Object.keys(value)) {
    if (key !== 'element' && !Object.hasOwn(checks, key)) issues.push({ index, field: key, message: 'This parameter is unavailable for this element.' });
  }
  for (const [key, check] of Object.entries(checks)) {
    const message = check(value[key]);
    if (message) issues.push({ index, field: key, message });
  }
  if (value.element === 'deliver' && value.whenBusy === 'poll' && value.retryMs === undefined) {
    issues.push({ index, field: 'retryMs', message: 'Enter a retry interval for poll.' });
  }
  return issues.length ? issues : value as ConnectorElement;
}

/** Order and multiplicity: canonical slots, each at most once, Distribute, Transfer and Deliver exactly once. */
function orderIssues(elements: readonly ConnectorElement[]): ElementIssue[] {
  const issues: ElementIssue[] = [];
  const rank = (slot: Slot) => slots.findIndex(([name]) => name === slot);
  const seen = new Set<Slot>();
  let furthest = -1;
  for (const [index, element] of elements.entries()) {
    const slot = slotOf(element);
    const [, name] = slots[rank(slot)];
    if (seen.has(slot)) {
      issues.push({ index, message: `Use one ${name}.` });
      continue;
    }
    seen.add(slot);
    if (rank(slot) < furthest) {
      issues.push({ index, message: `${name} is out of order: place it before ${slots[furthest][1]}. ${orderSentence}` });
      continue;
    }
    furthest = rank(slot);
  }
  for (const slot of ['distribute', 'transfer', 'deliver'] as const) {
    if (!seen.has(slot)) issues.push({ message: elementRules.required.replace('{name}', slots[rank(slot)][1]) });
  }
  return issues;
}

/** The composition rules over a well-formed, well-ordered list. `callRoles` says whether the base has request and reply roles. */
function compositionIssues(pipeline: ElementPipeline, callRoles: boolean): ElementIssue[] {
  const { join, shared, distribute, receiver, deliver, reply } = pipeline;
  const issues: ElementIssue[] = [];
  const holds = deliver.whenBusy !== 'reject';
  if (holds && !shared && !receiver) issues.push({ message: elementRules.bufferForWaiting });
  else if (holds && shared && !receiver && distribute.to !== 'one-ready') issues.push({ message: elementRules.readyForSharedWaiting });
  if ((join || reply) && (shared || receiver)) issues.push({ message: elementRules.directOnly });
  if (join && reply) issues.push({ message: elementRules.joinOrReply });
  if (reply && !callRoles) issues.push({ message: elementRules.replyNeedsCallRoles });
  if (!reply && callRoles) issues.push({ message: elementRules.callRolesNeedReply });
  return issues;
}

/**
 * Everything wrong with an authored element list on a type of the given base kind: shape and parameters of each element,
 * then order, then the composition rules. An empty list of issues means the composition runs as documented.
 */
export function elementIssues(value: unknown, callRoles: boolean): ElementIssue[] {
  if (!Array.isArray(value) || value.length > slots.length) return [{ message: `Enter a list of up to ${slots.length} elements.` }];
  const checked = value.map(checkElement);
  const malformed = checked.flatMap(result => Array.isArray(result) ? result : []);
  if (malformed.length) return malformed;
  const elements = checked as ConnectorElement[];
  const order = orderIssues(elements);
  return order.length ? order : compositionIssues(elementPipeline(elements), callRoles);
}
