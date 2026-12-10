import {
  alternatives, fail, fieldPath, id, introduced, keyword, mapped, milliseconds, number, property, record, slot, symbolReference, text,
} from './studio-dsl-schema.mjs';
import { responsibilityKinds } from './responsibility-limits.mjs';

const many = { required: true, repeat: true };
const repeat = empty => ({ repeat: true, empty });
const required = { required: true };

const port = record([id(), ['direction', alternatives('Input', 'Output')], id('event', 'event')]);
const timer = record([id('input', 'localInput'), 'After', ['delayMs', milliseconds]]);
const eventType = symbolReference('eventType');
// A send reads *as*: `Emit reply As Stored;` sends a Stored on reply.
const emission = record([id('output', 'localOutput'), ['as', introduced('As', eventType)]]);
const outcomeFields = record([], [
  property('Probability', 'probability', number, required),
  property('Duration', 'durationMs', milliseconds, required),
  slot('Emit', 'emit', emission, many),
  property('NextState', 'nextState', symbolReference('state')),
  slot('Timer', 'timers', timer, repeat('Timers')),
]);

/** `emit` lists the outputs; `emitAs` holds the event type an outcome sends on an output, the same for each of its Emit lines. */
const outcome = mapped(outcomeFields, (value, _note, { locations }, path) => {
  const sent = new Map();
  const emit = value.emit.map(({ output, as }, index) => {
    const at = `${path}.emit[${index}]`;
    locations.copyPrefix(`${at}.output`, at);
    if (sent.has(output) && sent.get(output) !== as) {
      fail(`Send ${output} as one event type in this outcome: give each Emit ${output} the same As.`, locations.get(at), at);
    }
    sent.set(output, as);
    if (as !== undefined) locations.copyPrefix(`${at}.as`, `${path}.emitAs.${output}`);
    return output;
  });
  const emitAs = Object.fromEntries([...sent].filter(([, as]) => as !== undefined));
  return Object.keys(emitAs).length ? { ...value, emit, emitAs } : { ...value, emit };
}, ({ emit, emitAs, ...value }) => ({ ...value, emit: emit.map(output => ({ output, as: emitAs?.[output] })) }));

const handler = record([id('input', 'localInput')], [
  property('InState', 'state', symbolReference('state')),
  // A rule guard reads *is*: the rule handles a message of this type or a subtype.
  property('Is', 'event', eventType),
  property('RequestClass', 'requestClass', symbolReference('requestClass')), slot('Outcome', 'outcomes', outcome, many),
]);

const routePredicates = alternatives('eligible', 'admissible', 'known-queue', 'positive-weight');
const routeScores = alternatives('queueLength', 'load', 'weight');
const minimize = mapped(record(['Minimize', ['field', routeScores]]),
  ({ field }) => ({ op: 'minimize', by: { field } }), value => value.by);
const outstanding = mapped(record(['Minimize', ['field', alternatives('outstanding')], 'Ledger', id('ledger', 'ledger')]),
  by => ({ op: 'minimize', by }), value => value.by);
const random = mapped(record(['Random']), () => ({ op: 'random' }), () => ({}));
const weighted = mapped(record(['Random', ['weight', alternatives('weight')]]), item => ({ op: 'random', ...item }), value => value);

function operation(name, signature = []) {
  return mapped(record([name, ...signature]), result => ({ op: name.toLowerCase(), ...result }), value => value);
}

const instruction = (codec, other, useOther) => ({
  forms: [...codec.forms, ...(other?.forms ?? [])],
  choose: value => useOther?.(value) ? other : codec,
});

function instructions(variants) {
  return {
    forms: Object.values(variants).flatMap(variant => variant.forms),
    read(note, context, path) {
      const name = note.args[0];
      const variant = variants[name?.value?.toLowerCase?.()];
      if (!variant || name.kind !== 'word' || !Object.hasOwn(variants, name.value.toLowerCase())) {
        fail(`Choose ${Object.keys(variants).join(', ')} after ${note.name}.`, name?.at ?? note.end, path);
      }
      return variant.choose(note).read(note, context, path);
    },
    write(name, value) { return variants[value.op].choose(value).write(name, value); },
  };
}

const stepVariants = {
  filter: instruction(operation('Filter', [['field', routePredicates]])),
  rotate: instruction(operation('Rotate', [id('cursor', 'cursor')])),
  minimize: instruction(minimize, outstanding, value => keyword(value.args?.[1]?.value ?? value.by?.field, 'outstanding')),
  first: instruction(operation('First')),
  random: instruction(random, weighted, value => value.args?.[1] || value.weight),
};
const chooseVariants = {
  advance: instruction(operation('Advance', [id('cursor', 'cursor')])),
  reserve: instruction(operation('Reserve', [id('ledger', 'ledger')])),
};
const settleVariants = { release: instruction(operation('Release', [id('ledger', 'ledger')])) };

const policy = mapped(record([], [
  property('Version', 'version', number), property('Label', 'label', text),
  slot('Step', 'steps', instructions(stepVariants), many),
  slot('OnChoose', 'onChoose', instructions(chooseVariants), repeat('SelectionActions')),
  slot('OnSettle', 'onSettle', instructions(settleVariants), repeat('TerminalActions')),
]), value => ({ version: 1, ...value }), value => value);

const telemetry = record([['kind', alternatives('blind', 'live', 'sampled')]], [
  property('Period', 'periodMs', milliseconds), property('Delay', 'delayMs', milliseconds),
  property('MaximumAge', 'maxAgeMs', milliseconds), property('TerminalDelay', 'terminalDelayMs', milliseconds),
], { optionalBody: true });

const weight = record([id('destination', 'routeDestination'), ['weight', number]]);
const routeFields = record([id('output', 'localOutput')], [
  property('Use', 'preset', symbolReference('policy')), slot('Policy', 'policy', policy), slot('Telemetry', 'telemetry', telemetry),
  slot('Weight', 'weights', weight, repeat('Weights')),
]);

const route = mapped(routeFields, ({ preset, policy, weights, ...value }, note, { locations }, path) => {
  if ((preset === undefined) === (policy === undefined)) fail('Choose one library policy with Use or define a Policy block.', note.at, `${path}.policy`);
  if (preset !== undefined) locations.copyPrefix(`${path}.preset`, `${path}.policy`);
  if (!weights) return { ...value, policy: preset ?? policy };

  const byDestination = new Map();
  for (const [index, item] of weights.entries()) {
    const weightPath = `${path}.weights[${index}]`;
    if (byDestination.has(item.destination)) fail(`Give ${item.destination} only one destination weight.`, locations.get(weightPath), weightPath);
    byDestination.set(item.destination, item.weight);
    locations.copyPrefix(`${weightPath}.weight`, `${path}.weights.${item.destination}`);
  }
  return { ...value, policy: preset ?? policy, weights: Object.fromEntries(byDestination) };
}, ({ policy, weights, ...value }) => ({
  ...value, ...(typeof policy === 'string' ? { preset: policy } : { policy }),
  ...(weights !== undefined && { weights: Object.entries(weights).map(([destination, weight]) => ({ destination, weight })) }),
}));

// A watchdog's Watch; `pingEcho` is the text spelling of the method ping-echo.
const methodSpellings = { pingEcho: 'ping-echo', heartbeat: 'heartbeat' };
const watchMethod = mapped(record([['method', alternatives(...Object.keys(methodSpellings))]]),
  ({ method }) => methodSpellings[method], method => ({ method: Object.keys(methodSpellings).find(key => methodSpellings[key] === method) ?? method }));
const watch = record([], [
  slot('Method', 'method', watchMethod, required),
  property('Interval', 'intervalMs', milliseconds, required),
  property('Timeout', 'timeoutMs', milliseconds, required),
  property('OnFailure', 'onFailure', alternatives('restart', 'report'), required),
  property('Output', 'output', symbolReference('localOutput')),
  property('Input', 'input', symbolReference('localInput'), required),
]);
const heartbeatRoutine = record([id('output', 'localOutput')]);
// An obligation of the type in the sense of Responsibility-Driven Design: `Responsibility does "…";`.
const responsibility = record([['kind', alternatives(...responsibilityKinds)], ['text', text]]);

const componentFields = record([id()], [
  property('Purpose', 'purpose', text),
  slot('Responsibility', 'responsibilities', responsibility, { repeat: true }),
  slot('Port', 'ports', port, many),
  property('State', 'states', undefined, repeat('States')),
  property('Initial', 'initialState', symbolReference('state')),
  slot('On', 'handlers', handler, many),
  slot('Route', 'routes', route, repeat('Routes')),
  slot('Watch', 'watch', watch),
  slot('Heartbeat', 'heartbeats', heartbeatRoutine, repeat('Heartbeats')),
]);

export const behavior = mapped(componentFields, ({ ports, ...value }, _note, { locations }, path) => {
  const directions = { Input: 'inputs', Output: 'outputs' };
  const typedPorts = { inputs: [], outputs: [] };
  for (const [index, { direction, ...port }] of ports.entries()) {
    const list = directions[direction];
    const target = `${fieldPath(path, list)}[${typedPorts[list].length}]`;
    locations.copyPrefix(`${fieldPath(path, 'ports')}[${index}]`, target);
    typedPorts[list].push(port);
  }
  return { ...value, ...typedPorts };
}, ({ inputs, outputs, ...value }) => ({
  ...value, ports: [...inputs.map(port => ({ ...port, direction: 'Input' })), ...outputs.map(port => ({ ...port, direction: 'Output' }))],
}));
