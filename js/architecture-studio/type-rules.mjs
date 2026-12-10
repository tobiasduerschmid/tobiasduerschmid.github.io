// The rules of a component type (type-first flow, spec sections 2 and 3). A rule is a handler, read as the sentence
// form and the type's card read it: the input it waits for, its guard, and each outcome's share, time, outputs, timers
// and state change. A rule on a port that a watchdog manages is a monitoring rule. With the rules, what the type's
// card says of its responsibilities, as a CRC card does: its purpose, what it must know, do or decide, and the types
// it works with. Pure: the model in, records and text out; type-rule-edits.mjs and type-responsibility-edits.mjs
// hold the edits.
import { eventTypeOrder } from './analysis.mjs';
import { authoredScopes } from './diagram-edit-utils.mjs';
import { isMonitoringConnector, isMonitoringTypePort } from './monitoring-filter.mjs';
import { isWatchPort } from './watch-edits.mjs';
import { watchDetail } from './watch-summary.mjs';

const ruleNumberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, useGrouping: false });
/**
 * A number of a rule (a time, a share) as the card, the sentence form and its fields show it: to two decimals, without
 * digit grouping, so the text reads as the number a field takes ("1500 ms", as the Watch tags show times too).
 */
export const ruleNumber = value => ruleNumberFormat.format(value);
const ms = value => `${ruleNumber(value)} ms`;
const monitoringTag = ' (monitoring)';
/** What a monitoring rule or port says, and why an edit of one is refused: Availability edits it. */
export const managedByWatchdog = 'Managed by its watchdog. Edit it in Availability.';

/**
 * A handler's guard, as its rule line and the type's diagram caption it, in the order a rule is chosen by:
 * 'state = Open, is Failed, request class = stage', or ''.
 */
export function guardText(handler) {
  return [handler.state && `state = ${handler.state}`, handler.event && `is ${handler.event}`,
    handler.requestClass && `request class = ${handler.requestClass}`].filter(Boolean).join(', ');
}

/**
 * Whether the port of the type, input or output, belongs to monitoring: a port of a watchdog's Watch, the output of a
 * Heartbeat routine, or a port that a component of the type attaches to a monitoring connector, whatever else uses it.
 * The ports monitoring-filter.mjs knows as monitoring ports, plus the Watch's own.
 */
export function isMonitoringPort(model, type, portId) {
  return isWatchPort(model, { type: type.id }, portId) || isMonitoringTypePort(model, type.id, portId);
}

/**
 * The event types a rule for an input of `inputEvent` can be for, besides any: every type that only some messages at
 * the input can be. A supertype of the input's type is none of these, since every message there is one. Empty for a
 * type with no subtype and no type that shares one with it.
 */
export function ruleEventChoices(order, inputEvent) {
  return order.types.filter(type => !order.isA(inputEvent, type) && order.canOccurTogether(type, inputEvent));
}

/** The types a rule for `inputEvent` guarded by `event` (none: any) handles. */
function handledTypes(order, inputEvent, event) {
  return [inputEvent, ...order.types].filter(type => order.isA(type, inputEvent) && (!event || order.isA(type, event)));
}

/**
 * Each send of an outcome: its output and the output's event type (`event`), the type it is stated to send as (`as`,
 * or null), the more specific types it may state (`asChoices`, the output's subtypes), and what it sends without one (`sentAs`): 'as received' when every type the rule
 * handles is already one of the output's, since the message then moves on unchanged, else 'as <output type>'.
 */
function sendsOf(outcome, type, handled, order) {
  return outcome.emit.map(output => {
    const event = type.outputs.find(port => port.id === output)?.event;
    const passes = handled.every(item => order.conforms(item, event));
    return {
      output, event, as: outcome.emitAs?.[output] ?? null, sentAs: passes ? 'as received' : `as ${event}`,
      asChoices: event === undefined ? [] : order.subtypes(event),
    };
  });
}

function outcomeOf(outcome, index, sends) {
  return {
    index, share: outcome.probability, durationMs: outcome.durationMs, sends,
    nextState: outcome.nextState ?? null, timers: (outcome.timers ?? []).map(({ input, delayMs }) => ({ input, delayMs })),
  };
}

/**
 * One rule per handler of the type, in handler order: the input and its event type (`inputEvent`), the event type the
 * rule is for (`event`, or null for any) with the other types it could be for (`eventChoices`), its guard as text, and
 * its outcomes with their sends.
 */
export function typeRules(model, type) {
  const order = eventTypeOrder(model);
  return type.handlers.map((handler, index) => {
    const sent = new Set(handler.outcomes.flatMap(outcome => outcome.emit));
    const inputEvent = type.inputs.find(port => port.id === handler.input)?.event;
    const handled = handledTypes(order, inputEvent, handler.event);
    return {
      handler: index, input: handler.input, inputEvent, event: handler.event ?? null,
      eventChoices: inputEvent === undefined ? [] : ruleEventChoices(order, inputEvent),
      guard: guardText(handler), monitoring: isMonitoringPort(model, type, handler.input),
      outcomes: handler.outcomes.map((outcome, position) => outcomeOf(outcome, position, sendsOf(outcome, type, handled, order))),
      routed: (type.routes ?? []).filter(route => sent.has(route.output)).map(({ output, policy }) => ({ output, policy })),
    };
  });
}

/** The output ids of an outcome's sends, as a line reads them: 'charged, mail', or 'nothing'. */
export const sentOutputs = outcome => outcome.sends.map(send => send.output).join(', ') || 'nothing';

/** A rule as one line: 'charge → 250 ms → charged', or 'notify → 2 outcomes, mean 160 ms' for several outcomes. */
export function ruleLine(rule) {
  const { outcomes } = rule;
  const result = outcomes.length === 1
    ? `${ms(outcomes[0].durationMs)} → ${sentOutputs(outcomes[0])}`
    : `${outcomes.length} outcomes, mean ${ms(outcomes.reduce((sum, item) => sum + item.share * item.durationMs, 0))}`;
  return `${rule.guard ? `[${rule.guard}] ` : ''}${rule.input} → ${result}`;
}


/** The lines of a type's card: rule lines, the Watch line of a watchdog type, Heartbeat routines; at most `limit`, then '+ N more'. */
export function ruleLines(model, type, limit = 4) {
  const lines = [
    ...typeRules(model, type).map(rule => `${ruleLine(rule)}${rule.monitoring ? monitoringTag : ''}`),
    ...(type.watch ? [`Watch · ${watchDetail(type.watch)}`] : []),
    ...(type.heartbeats ?? []).map(routine => `Heartbeat on ${routine.output}${monitoringTag}`),
  ];
  return lines.length > limit ? [...lines.slice(0, limit), `+ ${lines.length - limit} more`] : lines;
}

/**
 * The component types whose components the endpoint `member.port` of `scope` reaches, each with the side the port is
 * on: `{ type, sends }`, where `sends` is true for an output. Through an assembly occurrence's boundary port, these are
 * the types inside it. `open` holds the definitions being resolved, so a draft whose assemblies contain one another
 * still ends.
 */
function endpointTypes(model, scope, address, open = new Set()) {
  const [member, port] = address.split('.');
  const instance = scope.instances?.find(item => item.id === member);
  if (instance) {
    const type = model.types.find(item => item.id === instance.type);
    return [{ type: instance.type, sends: Boolean(type?.outputs.some(item => item.id === port)) }];
  }
  const occurrence = scope.assemblies?.find(item => item.id === member);
  const definition = (model.assemblyLibrary ?? []).find(item => item.id === occurrence?.definition);
  if (!definition || open.has(definition.id)) return [];
  const boundary = [...definition.inputs.map(item => [item.id, item.to]), ...definition.outputs.map(item => [item.id, item.from])]
    .find(([id]) => id === port);
  return boundary ? endpointTypes(model, definition, boundary[1], new Set([...open, definition.id])) : [];
}

/**
 * The side of a connector's role, from the connector type's declaration: true on the side that starts an interaction
 * (a role that takes a request in, or gives a reply back out: a call–return's `caller` and `return`), false on the side
 * that serves it (`callee` and `response`). Without a reply phase this is the sending roles against the receiving
 * ones. Undefined when the connector type or the role is not declared.
 */
function roleSide(model, connector, roleId) {
  const role = model.connectorTypes?.find(type => type.id === connector.type)?.roles?.find(item => item.id === roleId);
  return role && (role.direction === 'input') !== (role.phase === 'reply');
}

/**
 * The other component types that the type's components are connected to, in any scope (the design and every assembly
 * definition), by a line or a typed connector, in either direction: each once, in name order. A line joins its two
 * ends. On a typed connector the components on one side of its roles work with those on the other side, never with
 * another on their own side: two subscribers of one channel, two parallel branches, or two callers of one call–return
 * connector are no collaborators of each other, and a caller works with its callee through the request and the
 * reply. They are derived, never typed. Watchdog types and monitoring connectors do not count, and a type is not its
 * own collaborator.
 */
export function typeCollaborators(model, typeId) {
  const watchdogTypes = new Set(model.types.filter(type => type.watch).map(type => type.id));
  const found = new Set();
  for (const scope of authoredScopes(model)) {
    // Each joined end is a type with its side: a line's sender against its receiver, a connector's role sides.
    const ends = (address, side) => endpointTypes(model, scope, address).map(end => ({ type: end.type, side: side ?? end.sends }));
    const joined = [
      ...(scope.connections ?? []).map(link => [...ends(link.from, true), ...ends(link.to, false)]),
      ...(scope.connectorInstances ?? []).filter(connector => !isMonitoringConnector(model, connector))
        .map(connector => connector.attachments.flatMap(attachment => ends(attachment.endpoint, roleSide(model, connector, attachment.role)))),
    ];
    for (const group of joined) {
      const members = group.filter(end => !watchdogTypes.has(end.type));
      for (const end of members.filter(item => item.type === typeId)) {
        for (const other of members.filter(item => item.side !== end.side)) found.add(other.type);
      }
    }
  }
  found.delete(typeId);
  return [...found].sort((a, b) => a.localeCompare(b, 'en'));
}

/** The components of the type in every scope: the design and every assembly definition. */
export function typeUseCount(model, typeId) {
  return authoredScopes(model).flatMap(scope => scope.instances).filter(item => item.type === typeId).length;
}

/** 'Used by 3 components', 'Used by 1 component' or 'Not placed yet'. */
export function typeUseText(model, typeId) {
  const count = typeUseCount(model, typeId);
  if (!count) return 'Not placed yet';
  return `Used by ${count} ${count === 1 ? 'component' : 'components'}`;
}

/** The word that leads a responsibility of each kind, on the card and in the Kind select. */
export const responsibilityKindWords = Object.freeze({ knows: 'Knows', does: 'Does', decides: 'Decides' });

/**
 * What a type's card says of its responsibilities, as a CRC card does, or null when the type has neither a purpose
 * nor a responsibility: `{ purpose, lines: [{ kind: 'Knows', text }], more, collaborators }`, with at most `limit`
 * lines and `more` counting the rest. Text is as the student wrote it.
 */
export function typeCardResponsibilities(model, type, limit = 4) {
  const responsibilities = type.responsibilities ?? [];
  if (!type.purpose && !responsibilities.length) return null;
  return {
    purpose: type.purpose ?? null,
    lines: responsibilities.slice(0, limit).map(({ kind, text }) => ({ kind: responsibilityKindWords[kind], text })),
    more: Math.max(0, responsibilities.length - limit),
    collaborators: typeCollaborators(model, type.id),
  };
}

/** The text as a sentence for a screen reader: a full stop added only when it has no closing mark of its own. */
const sentence = text => (/[.!?]$/.test(text) ? text : `${text}.`);

/**
 * What a type's card shows, as text for its description: its purpose, every responsibility led by its kind and the
 * types it works with, then 'Receives decode (Frame). Sends decoded (Frame).', each line of `ruleLines` and the use.
 * A side without ports leaves its sentence out.
 */
export function typeCardDescription(model, type) {
  const card = typeCardResponsibilities(model, type, Infinity);
  const crc = card ? [
    card.purpose, ...card.lines.map(line => `${line.kind} ${line.text}`),
    card.collaborators.length && `Works with ${card.collaborators.join(', ')}`,
  ].filter(Boolean) : [];
  const listed = ports => ports.map(port => (port.event ? `${port.id} (${port.event})` : port.id)).join(', ');
  const sentences = [['Receives', listed(type.inputs)], ['Sends', listed(type.outputs)]]
    .filter(([, ports]) => ports).map(([verb, ports]) => `${verb} ${ports}`);
  return [...crc, ...sentences, ...ruleLines(model, type), typeUseText(model, type.id)].map(sentence).join(' ');
}
