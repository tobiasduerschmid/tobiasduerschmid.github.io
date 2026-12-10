// The comments a Code view derives from the design: what an outcome of a handler does, how weighted outcomes read as
// alternatives, and the origin mark of a line that exists because of something other than its own authoring.
// The texts are the same in every language; printers only wrap them in comment syntax.

const joined = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const share = probability => `${Number((probability * 100).toFixed(1))}%`;

/** The outputs an outcome emits on, each with the event type it sends as when the outcome states one: `reply as TimedOut`. */
export const emittedPorts = ({ emit, emitAs }) => emit.map(port => (emitAs?.[port] ? `${port} as ${emitAs[port]}` : port));

/**
 * What one outcome does, such as `works 820 ms, then emits decoded` or `works 900 ms, then emits reply as TimedOut`.
 * @param {{ durationMs: number, emit: string[], emitAs?: Record<string, string>, nextState?: string,
 *   timers?: { input: string, delayMs: number }[] }} outcome
 * @returns {string}
 */
export function outcomeComment({ durationMs, emit, emitAs, nextState, timers = [] }) {
  const work = emit.length ? `works ${durationMs} ms, then emits ${joined(emittedPorts({ emit, emitAs }))}`
    : `works ${durationMs} ms and ends the path`;
  const move = nextState ? `, then moves to ${nextState}` : '';
  const scheduled = timers.map(timer => `, and sets a timer for ${timer.input} after ${timer.delayMs} ms`).join('');
  return `${work}${move}${scheduled}`;
}

/**
 * One comment per outcome of a handler. Several outcomes are alternatives, each led by its share, such as
 * `80%: works 0 ms, then emits save`; a single outcome is stated without a share.
 * @param {object[]} outcomes
 * @returns {string[]}
 */
export function alternativeComments(outcomes) {
  if (outcomes.length < 2) return outcomes.map(outcomeComment);
  return outcomes.map(outcome => `${share(outcome.probability)}: ${outcomeComment(outcome)}`);
}

/** The stub comment of a handler whose outcomes are not written yet. */
export const noOutcomeComment = 'has no outcome yet';

/** The comment that opens the method of an input with several handlers, which it tries in the engine's order. */
export const handlerOrderComment = 'the first handler whose guard holds takes the item';

/** The comment after the handlers of an input when each has a guard: the engine rejects an item none admits. */
export const noGuardHoldsComment = 'no guard holds: the item is rejected';

/** The comment that stands for a handler tried after one with the same guard, which the engine never chooses. */
export const shadowedHandlerComment = 'never chosen: an earlier handler of this input has the same guard';

/**
 * The place of an input port that no handler handles, such as `receives Sound on hear and has no handler`.
 * @param {{ input: string, event: string }} port
 * @returns {string}
 */
export function unhandledInputComment({ input, event }) {
  return `receives ${event} on ${input} and has no handler`;
}

/**
 * A timer whose input no handler handles, so no method can be scheduled, such as
 * `sets a timer for wake after 3 ms, which no handler handles`.
 * @param {{ input: string, delayMs: number }} timer
 * @returns {string}
 */
export function unhandledTimerComment({ input, delayMs }) {
  return `sets a timer for ${input} after ${delayMs} ms, which no handler handles`;
}

const tacticChanges = {
  added: id => `added by ${id}`,
  changed: id => `changed by ${id}`,
  inside: id => `changed inside by ${id}`,
};

const originMarks = {
  authored: () => null,
  tactic: ({ id, change }) => tacticChanges[change](id),
  style: ({ role, label }) => `role ${role} in ${label}`,
  crossing: ({ from, to, also = [] }) => [{ from, to }, ...also].map(pair => `crosses ${pair.from} to ${pair.to}`).join(', '),
  watchdog: ({ id }) => `added when ${id} was connected`,
};

/**
 * The text that marks a line by its origin, such as `added by tactic-1`, or null for authored code. A line with
 * several origins (`alongside`: a crossing under a tactic's mark, the roles of several style claims) names each,
 * once per distinct text, the primary origin first.
 * @param {{ kind: string, alongside?: { kind: string }[] }} origin
 * @returns {string|null}
 */
export function originMark(origin) {
  const marks = [origin, ...(origin.alongside ?? [])].map(each => originMarks[each.kind](each)).filter(Boolean);
  return marks.length ? [...new Set(marks)].join(', ') : null;
}

/**
 * Whether a member's origins include one that `holds`, the primary origin or one alongside it.
 * @param {{ alongside?: object[] }} origin
 * @param {(origin: object) => boolean} holds
 */
export function hasOrigin(origin, holds) {
  return [origin, ...(origin?.alongside ?? [])].some(each => each && holds(each));
}

/** A number as the Studio writes it, such as `1,200`; a value a draft has not set yet reads `?`. */
const quantity = value => (Number.isFinite(value) ? value.toLocaleString('en-US') : '?');

/**
 * A component's life-cycle times, simulator assumptions stated on its creation line, such as
 * `mean time to failure 20,000 ms, startup time 1,000 ms`; null when it has the defaults (it never fails, starts at once).
 * @param {{ mttfMs?: number|null, startupMs?: number }} times
 * @returns {string|null}
 */
export function lifecycleComment({ mttfMs, startupMs }) {
  const parts = [...(mttfMs != null ? [`mean time to failure ${quantity(mttfMs)} ms`] : []),
    ...(startupMs ? [`startup time ${quantity(startupMs)} ms`] : [])];
  return parts.length ? parts.join(', ') : null;
}

/**
 * The comment of a Heartbeat routine, such as `Heartbeat routine: sends on heartbeat when the component begins serving,
 * then every interval of each watchdog it is attached to: pulse, 1,000 ms`. The routine beats to each watchdog at that
 * watchdog's interval, as the engine runs one routine per watchdog, so it names each watchdog an occurrence's output is
 * attached to; one attached to none sends nothing.
 * @param {{ output: string, watchdogs: { id: string, intervalMs: number }[] }} routine
 * @returns {string}
 */
export function heartbeatComment({ output, watchdogs }) {
  const start = `Heartbeat routine: sends on ${output} when the component begins serving`;
  if (!watchdogs.length) return `${start}; ${output} is attached to no watchdog, so it sends nothing`;
  const named = watchdogs.map(({ id, intervalMs }) => `${id}, ${quantity(intervalMs)} ms`).join('; ');
  return `${start}, then every interval of each watchdog it is attached to: ${named}`;
}

const arrivals = {
  periodic: ({ intervalMs }) => `every ${quantity(intervalMs)} ms`,
  poisson: ({ intervalMs }) => `at random, every ${quantity(intervalMs)} ms on average`,
  once: ({ startMs }) => `once, at ${quantity(startMs)} ms`,
};

/**
 * Where a workload meets the code: the comment at the port where it arrives, such as
 * `contact arrives here every 250 ms`, and at the output that completes it, such as
 * `contact completes here within 1,200 ms`. Workloads are assumptions of the model, so they are comments only.
 * @param {{ id: string, schedule: string, startMs: number, intervalMs: number|null, deadlineMs: number,
 *   onTimeTarget?: number, requestClass?: string }} workload
 * @returns {{ arrives: string, completes: string }}
 */
export function workloadComment(workload) {
  const arrival = arrivals[workload.schedule]?.(workload) ?? workload.schedule;
  const requestClass = workload.requestClass ? `, as request class ${workload.requestClass}` : '';
  const share = workload.onTimeTarget !== undefined && workload.onTimeTarget < 1
    ? ` for at least ${Number((workload.onTimeTarget * 100).toFixed(1))}% of requests` : '';
  return {
    arrives: `${workload.id} arrives here ${arrival}${requestClass}`,
    completes: `${workload.id} completes here within ${quantity(workload.deadlineMs)} ms${share}`,
  };
}

const carrierLabels = { site: 'site', 'site-link': 'site link', 'network-link': 'network link' };

/**
 * The comment a site, site link or network link puts before the code whose messages it carries, such as
 * `over network link ground-ingest: 2 ms, 100 Mbps`.
 * @param {{ kind: 'site'|'site-link'|'network-link', id: string, latencyMs: number, bandwidthMbps: number }} carrier
 * @returns {string}
 */
export function carrierComment({ kind, id, latencyMs, bandwidthMbps }) {
  return `over ${carrierLabels[kind]} ${id}: ${quantity(latencyMs)} ms, ${quantity(bandwidthMbps)} Mbps`;
}

/**
 * The one comment of the Code view of a network element or host that has no line of the design's code: a host nothing
 * is placed on, such as `Nothing is placed on host Spare.`, or a site or link that carries no binding, such as
 * `Site link uplink carries no binding of this design.` or, for a site, `Site Local carries no traffic between hosts.`
 * @param {{ kind: 'host'|'site'|'site-link'|'network-link', id: string }} element
 * @returns {string}
 */
export function emptyElementComment({ kind, id }) {
  if (kind === 'host') return `Nothing is placed on host ${id}.`;
  if (kind === 'site') return `Site ${id} carries no traffic between hosts.`;
  const label = carrierLabels[kind];
  return `${label[0].toUpperCase()}${label.slice(1)} ${id} carries no binding of this design.`;
}

/** What an arrival comment adds before the output that completes the workload, such as `Archive.written`. */
export const completesAtPhrase = ', and completes at ';

/**
 * The experiment as a comment in the system's wiring, such as `experiment: 23,000 ms simulated, 8 runs, seed 17`.
 * @param {{ horizonMs: number, replications: number, seed: number }} experiment
 * @returns {string}
 */
export function experimentComment({ horizonMs, replications, seed }) {
  const runs = replications === 1 ? '1 run' : `${quantity(replications)} runs`;
  return `experiment: ${quantity(horizonMs)} ms simulated, ${runs}, seed ${seed}`;
}

const routingFields = {
  eligible: 'the eligible receivers',
  admissible: 'the receivers that can admit the item now',
  'known-queue': 'the receivers whose queue length is known',
  'positive-weight': 'the receivers with a positive weight',
};

const routingScores = {
  queueLength: () => 'the shortest reported queue',
  load: () => 'the lowest load',
  weight: () => 'the smallest weight',
  outstanding: ({ ledger }) => `the fewest items outstanding in ledger ${ledger}`,
};

const routingSteps = {
  filter: ({ field }) => `keep ${routingFields[field] ?? field}`,
  rotate: ({ cursor }) => `start after the receiver that cursor ${cursor} names`,
  minimize: ({ by }) => `keep those with ${routingScores[by.field]?.(by) ?? by.field}`,
  first: () => 'take the first',
  random: ({ weight }) => (weight ? 'take one at random, as likely as its weight' : 'take one at random'),
  advance: ({ cursor }) => `then move cursor ${cursor} to the chosen receiver`,
  reserve: ({ ledger }) => `then count the chosen receiver's item in ledger ${ledger}`,
  release: ({ ledger }) => `remove the receiver's item from ledger ${ledger}`,
};

/**
 * One step or action of an inline routing policy, such as `keep the eligible receivers` or
 * `then count the chosen receiver's item in ledger offers`.
 * @param {{ op: string }} step
 * @returns {string}
 */
export function routingStepComment(step) {
  return routingSteps[step.op]?.(step) ?? step.op;
}

const telemetries = {
  blind: () => 'sees no reported receiver state',
  live: () => 'sees receiver state as it is',
  sampled: ({ periodMs, delayMs, maxAgeMs }) => `sees receiver state sampled every ${quantity(periodMs)} ms`
    + `${delayMs ? `, ${quantity(delayMs)} ms late` : ''}${maxAgeMs ? `, until it is ${quantity(maxAgeMs)} ms old` : ''}`,
};

/**
 * What a routing policy sees of its receivers, a model assumption, such as `sees receiver state as it is`.
 * @param {{ kind: string, periodMs?: number, delayMs?: number, maxAgeMs?: number, terminalDelayMs?: number }} telemetry
 * @returns {string}
 */
export function telemetryComment(telemetry) {
  const seen = telemetries[telemetry.kind]?.(telemetry) ?? `sees receiver state ${telemetry.kind}`;
  return telemetry.terminalDelayMs ? `${seen}, and hears that one is done ${quantity(telemetry.terminalDelayMs)} ms late` : seen;
}

/** What opens the comment of a routing assumption at its output, such as `routing sees receiver state as it is`. */
export const routingPhrase = 'routing ';
