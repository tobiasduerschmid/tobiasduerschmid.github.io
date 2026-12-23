import { parseDocument } from './studio-dsl-codec.mjs';
import { responsibilityKinds, responsibilityLimits } from './responsibility-limits.mjs';

const VERSION = 1;
const MAX_TIME_MS = 1e12;
/** Simulation time runs in whole nanoseconds; beyond 8e9 ms a nanosecond count is no longer exact in a double. */
const MAX_HORIZON_MS = 8e9;
const MAX_FILE_LENGTH = 512 * 1024;
const ID = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const ADDRESS = /^[A-Za-z][A-Za-z0-9_-]{0,39}\.[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const MODES = ['queue', 'call', 'dispatch'];
const SCHEDULES = ['once', 'periodic', 'poisson'];
/** How a host's free lane picks its next waiting job; absent means `arrival`. */
const SCHEDULING_POLICIES = ['arrival', 'priority', 'deadline'];
/** The events a watchdog's Watch and a Heartbeat routine carry. */
export const monitoringEvents = Object.freeze({ ping: 'Ping', echo: 'Echo', heartbeat: 'Heartbeat' });
const WATCH_METHODS = ['ping-echo', 'heartbeat'];
const ON_FAILURE = ['restart', 'report'];

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isId(value) {
  return typeof value === 'string' && ID.test(value);
}

function rows(list, path, report, limit = 32) {
  if (!Array.isArray(list) || list.length > limit) {
    report(path, `Enter a list with at most ${limit} items.`);
    return [];
  }
  const entries = [];
  for (const [index, row] of list.entries()) {
    const itemPath = `${path}[${index}]`;
    if (isRecord(row)) entries.push([row, itemPath]);
    else report(itemPath, 'Enter an object.');
  }
  return entries;
}

function indexById(entries, report) {
  const indexed = new Map();
  for (const [row, path] of entries) {
    if (!isId(row.id)) report(`${path}.id`, 'Use an identifier up to 40 characters that starts with a letter and contains only letters, digits, underscores, or hyphens.');
    else if (indexed.has(row.id)) report(`${path}.id`, `The identifier ${row.id} is already in use here.`);
    else indexed.set(row.id, row);
  }
  return indexed;
}

function checkInteger(value, min, max, path, report) {
  if (!Number.isInteger(value) || value < min || value > max) {
    report(path, `Enter a whole number from ${min} to ${max}.`);
  }
}

function checkQuantity(value, path, report, { positive = false, max = MAX_TIME_MS } = {}) {
  if (!Number.isFinite(value) || value < 0 || (positive && value === 0) || value > max) {
    report(path, `Enter a finite number ${positive ? 'greater than zero' : 'at least zero'} and at most ${max}.`);
  }
}

function checkPorts(list, path, report) {
  const ports = rows(list, path, report);
  for (const [port, portPath] of ports) {
    if (!isId(port.event)) report(`${portPath}.event`, 'Enter a valid event type identifier.');
  }
  return indexById(ports, report);
}

function checkHandler(handler, path, definition, report) {
  const alternatives = rows(handler.outcomes, `${path}.outcomes`, report, 24);
  let mass = 0;
  for (const [outcome, item] of alternatives) {
    checkQuantity(outcome.probability, `${item}.probability`, report, { max: 1 });
    checkQuantity(outcome.durationMs, `${item}.durationMs`, report);
    mass += typeof outcome.probability === 'number' ? outcome.probability : 0;
    if (outcome.nextState !== undefined && !definition.states.has(outcome.nextState)) {
      report(`${item}.nextState`, 'Choose a declared component state.');
    }
    if (outcome.timers !== undefined) {
      for (const [timer, timerPath] of rows(outcome.timers, `${item}.timers`, report)) {
        if (!definition.inputs.has(timer.input)) report(`${timerPath}.input`, 'Choose a local input port.');
        checkQuantity(timer.delayMs, `${timerPath}.delayMs`, report);
      }
    }
    if (!Array.isArray(outcome.emit) || outcome.emit.length > 32) {
      report(`${item}.emit`, 'Enter a list of up to 32 output port identifiers.');
      continue;
    }
    for (const output of outcome.emit) {
      if (!definition.outputs.has(output)) report(`${item}.emit`, 'Each emission must name an output port on this component type.');
    }
  }
  if (Math.abs(mass - 1) > 1e-9) report(`${path}.outcomes`, 'Alternative probabilities must sum to 1.');
}

function checkStates(type, path, report) {
  const states = new Set();
  if (type.states !== undefined && (!Array.isArray(type.states) || type.states.length > 32)) {
    report(`${path}.states`, 'Enter up to 32 state identifiers.');
  } else {
    for (const state of type.states ?? []) {
      if (!isId(state) || states.has(state)) report(`${path}.states`, 'Use unique state identifiers.');
      else states.add(state);
    }
  }
  if ((states.size || type.initialState !== undefined) && !states.has(type.initialState)) {
    report(`${path}.initialState`, 'Choose a declared initial state.');
  }
  return states;
}

const isTime = (value, minimum) => Number.isFinite(value) && value >= minimum && value <= MAX_TIME_MS;

function checkPortChoice(ports, id, event, path, message, report) {
  if (ports.get(id)?.event !== event) report(path, message);
}

/** A watchdog's Watch: the method, positive times in the order the method needs, and the ports it sends and takes on. */
function checkWatch(watch, path, { inputs, outputs }, report) {
  if (!isRecord(watch)) {
    report(path, 'Enter the watchdog\'s Watch settings.');
    return;
  }
  const { method, intervalMs, timeoutMs } = watch;
  if (!WATCH_METHODS.includes(method)) report(`${path}.method`, 'Choose ping/echo or heartbeat.');
  if (!ON_FAILURE.includes(watch.onFailure)) report(`${path}.onFailure`, 'Choose to restart the component or to report only.');
  const timed = ['intervalMs', 'timeoutMs'].filter(key => {
    if (isTime(watch[key], Number.MIN_VALUE)) return true;
    report(`${path}.${key}`, 'Enter a time above 0 ms.');
    return false;
  });
  if (timed.length === 2 && method === 'ping-echo' && timeoutMs >= intervalMs) {
    report(`${path}.timeoutMs`, 'For ping/echo, enter a timeout shorter than the interval.');
  }
  if (timed.length === 2 && method === 'heartbeat' && timeoutMs <= intervalMs) {
    report(`${path}.timeoutMs`, 'For heartbeat, enter a timeout longer than the interval.');
  }
  if (method === 'ping-echo') {
    checkPortChoice(outputs, watch.output, monitoringEvents.ping, `${path}.output`, 'Choose an output with event Ping.', report);
    checkPortChoice(inputs, watch.input, monitoringEvents.echo, `${path}.input`, 'Choose an input with event Echo.', report);
  } else if (method === 'heartbeat') {
    if (watch.output !== undefined) report(`${path}.output`, 'A heartbeat watchdog only receives. Remove its output.');
    checkPortChoice(inputs, watch.input, monitoringEvents.heartbeat, `${path}.input`, 'Choose an input with event Heartbeat.', report);
  }
}

/** Heartbeat routines: each on a distinct output that carries Heartbeat. */
function checkHeartbeats(list, path, outputs, report) {
  const used = new Set();
  for (const [routine, item] of rows(list, path, report)) {
    checkPortChoice(outputs, routine.output, monitoringEvents.heartbeat, `${item}.output`, 'Choose an output with event Heartbeat.', report);
    if (used.has(routine.output)) report(`${item}.output`, 'Give each output one Heartbeat routine.');
    used.add(routine.output);
  }
}

const isWritten = value => typeof value === 'string' && value.trim() !== '';

/** A type's purpose, when it has one: written, and at most `responsibilityLimits.purpose` characters. */
function checkPurpose(purpose, path, report) {
  if (purpose === undefined) return;
  if (!isWritten(purpose)) report(path, 'Write the purpose, or leave it out.');
  else if (purpose.length > responsibilityLimits.purpose) {
    report(path, `Write the purpose in at most ${responsibilityLimits.purpose} characters.`);
  }
}

/** A type's responsibilities: at most `responsibilityLimits.count`, each of a known kind with written text. */
function checkResponsibilities(list, path, report) {
  if (list === undefined) return;
  if (Array.isArray(list) && list.length > responsibilityLimits.count) {
    report(path, `List at most ${responsibilityLimits.count} responsibilities.`);
    return;
  }
  for (const [responsibility, item] of rows(list, path, report)) {
    if (!responsibilityKinds.includes(responsibility.kind)) report(`${item}.kind`, 'Choose knows, does or decides.');
    if (!isWritten(responsibility.text)) report(`${item}.text`, 'Write what the component must know, do or decide.');
    else if (responsibility.text.length > responsibilityLimits.text) {
      report(`${item}.text`, `Write the responsibility in at most ${responsibilityLimits.text} characters.`);
    }
  }
}

/** The design as the simulation reads it: its component types without their purpose and responsibilities. */
export function withoutResponsibilities(design) {
  return {
    ...design,
    types: design.types?.map(({ purpose, responsibilities, ...type }) => type),
  };
}

function checkTypes(types, report) {
  indexById(types, report);
  const definitions = new Map();
  for (const [type, path] of types) {
    const inputs = checkPorts(type.inputs, `${path}.inputs`, report);
    const outputs = checkPorts(type.outputs, `${path}.outputs`, report);
    for (const id of inputs.keys()) {
      if (outputs.has(id)) report(`${path}.outputs`, `Use distinct identifiers for inputs and outputs. Both have ${id}.`);
    }
    const states = checkStates(type, path, report);
    const handlers = new Set();
    const guards = new Set();
    for (const [handler, item] of rows(type.handlers, `${path}.handlers`, report)) {
      if (!inputs.has(handler.input)) report(`${item}.input`, 'Choose an input port on this component type.');
      if (handler.state !== undefined && !states.has(handler.state)) report(`${item}.state`, 'Choose a declared guard state.');
      if (handler.requestClass !== undefined && !isId(handler.requestClass)) {
        report(`${item}.requestClass`, 'Enter a valid request class identifier.');
      }
      // A guard is the input, state, event type and request class; telling them apart needs no event type order.
      const guard = JSON.stringify([handler.input, handler.state, handler.event, handler.requestClass]);
      if (guards.has(guard)) report(`${item}.input`, 'Use one handler for each input and guard. Put its alternatives in that handler.');
      guards.add(guard);
      checkHandler(handler, item, { inputs, outputs, states }, report);
      handlers.add(handler.input);
    }
    if (type.watch !== undefined) checkWatch(type.watch, `${path}.watch`, { inputs, outputs }, report);
    if (type.heartbeats !== undefined) checkHeartbeats(type.heartbeats, `${path}.heartbeats`, outputs, report);
    checkPurpose(type.purpose, `${path}.purpose`, report);
    checkResponsibilities(type.responsibilities, `${path}.responsibilities`, report);
    definitions.set(type.id, { inputs, outputs, handlers, watchdog: type.watch !== undefined });
  }
  return definitions;
}

function checkHosts(hosts, report) {
  for (const [host, path] of hosts) {
    checkInteger(host.slots, 1, 64, `${path}.slots`, report);
    if (host.scheduling !== undefined && !SCHEDULING_POLICIES.includes(host.scheduling)) {
      report(`${path}.scheduling`, 'Choose first come, first served, fixed priority or earliest deadline first.');
    }
    if (host.mttfMs !== null || host.mttrMs !== null) {
      checkQuantity(host.mttfMs, `${path}.mttfMs`, report, { positive: true });
      checkQuantity(host.mttrMs, `${path}.mttrMs`, report, { positive: true });
    }
    for (const field of ['idleW', 'activeW', 'downW']) {
      checkQuantity(host[field], `${path}.${field}`, report, { max: 1e9 });
    }
    if (host.outages !== undefined) checkSetTimes(host.outages, `${path}.outages`, report, 'Outages of one host must not overlap.');
  }
  return indexById(hosts, report);
}

/**
 * A host's outages or a component's crashes at a set time: each starts at or after 0 and lasts a while; two may touch
 * but not overlap.
 */
function checkSetTimes(outages, path, report, overlap) {
  const valid = [];
  for (const [outage, itemPath] of rows(outages, path, report, 16)) {
    checkQuantity(outage.atMs, `${itemPath}.atMs`, report);
    checkQuantity(outage.forMs, `${itemPath}.forMs`, report, { positive: true });
    if (Number.isFinite(outage.atMs) && outage.atMs >= 0 && Number.isFinite(outage.forMs) && outage.forMs > 0) {
      valid.push({ outage, itemPath });
    }
  }
  valid.sort((first, second) => first.outage.atMs - second.outage.atMs);
  for (let index = 1; index < valid.length; index += 1) {
    const { atMs, forMs } = valid[index - 1].outage;
    if (valid[index].outage.atMs < atMs + forMs) report(valid[index].itemPath, overlap);
  }
}

function indexPorts(instances, types, hosts, report) {
  indexById(instances, report);
  const inputs = new Map();
  const outputs = new Map();
  const streams = new Set();
  for (const [instance, path] of instances) {
    const definition = types.get(instance.type);
    if (!definition) report(`${path}.type`, 'Choose an existing component type.');
    if (!hosts.has(instance.host)) report(`${path}.host`, 'Choose an existing host.');
    checkInteger(instance.queue, 0, 10000, `${path}.queue`, report);
    if (instance.mttfMs !== undefined && instance.mttfMs !== null && !isTime(instance.mttfMs, Number.MIN_VALUE)) {
      report(`${path}.mttfMs`, 'Enter a mean time to failure above 0 ms, or leave it empty for a component that never crashes.');
    }
    if (instance.startupMs !== undefined && !isTime(instance.startupMs, 0)) report(`${path}.startupMs`, 'Enter a startup time of 0 ms or more.');
    if (instance.standby !== undefined && instance.standby !== true) report(`${path}.standby`, 'Mark a warm spare with true, or leave the mark out.');
    if (instance.crashes !== undefined) checkSetTimes(instance.crashes, `${path}.crashes`, report, 'Crashes of one component must not overlap.');
    const stream = instance.streamId ?? instance.id;
    if (instance.streamId !== undefined && (typeof stream !== 'string' || !stream || stream.length > 512)) {
      report(`${path}.streamId`, 'Use a stable routing or behavior stream identity up to 512 characters.');
    } else if (streams.has(stream)) {
      report(`${path}.streamId`, 'Each instance must have a distinct behavior stream identity.');
    }
    streams.add(stream);
    if (!definition || !isId(instance.id)) continue;
    for (const [id, port] of definition.inputs) {
      inputs.set(`${instance.id}.${id}`, { event: port.event, typeId: instance.type, hasHandler: definition.handlers.has(id) });
    }
    for (const [id, port] of definition.outputs) outputs.set(`${instance.id}.${id}`, port);
  }
  return { inputs, outputs };
}

export function missingHandlerIssue(path, endpoint, typeId, portId, event) {
  return {
    path, missingHandler: { endpoint, typeId, portId, event },
    message: `${endpoint} accepts ${event} events. Its component type ${typeId} has no handler for ${portId}, so the simulator cannot process an event arriving there. In ${typeId} behavior, select ${portId} and choose Add Handler.`,
  };
}

function checkEndpoint(ports, address, path, direction, report, requireHandler = false) {
  const port = typeof address === 'string' && ADDRESS.test(address) && ports.get(address);
  if (!port) report(path, `Choose an existing instance ${direction} port.`);
  else if (requireHandler && !port.hasHandler) {
    const issue = missingHandlerIssue(path, address, port.typeId, address.split('.')[1], port.event);
    report(path, issue.message, { missingHandler: issue.missingHandler });
  }
  return port;
}

function hasCallCycle(graph) {
  const current = new Set();
  const visited = new Set();
  function visit(instance) {
    if (current.has(instance)) return true;
    if (visited.has(instance)) return false;
    current.add(instance);
    if ((graph.get(instance) || []).some(visit)) return true;
    current.delete(instance);
    visited.add(instance);
    return false;
  }
  return [...graph.keys()].some(visit);
}

/**
 * Without a declared event type order, a connection joins ports of the same event type.
 * @param {string} from @param {string} to @returns {string | undefined}
 */
function sameEventType(from, to) {
  return from === to ? undefined : 'Both ports must have the same event type.';
}

function checkConnections(connections, ports, report, forRun, connectionEvents) {
  indexById(connections, report);
  const routes = new Map();
  const calls = new Map();
  for (const [link, path] of connections) {
    const output = checkEndpoint(ports.outputs, link.from, `${path}.from`, 'output', report);
    const input = checkEndpoint(ports.inputs, link.to, `${path}.to`, 'input', report, forRun);
    const refusal = output && input && connectionEvents(output.event, input.event);
    if (refusal) report(path, refusal);
    if (!MODES.includes(link.mode)) report(`${path}.mode`, 'Choose queued, blocking call, or dispatch.');
    checkQuantity(link.delayMs, `${path}.delayMs`, report);
    if (link.weight !== undefined) {
      if (link.mode !== 'dispatch') report(`${path}.weight`, 'Weights apply to dispatch connections.');
      checkQuantity(link.weight, `${path}.weight`, report, { positive: true });
    }
    if (!output || !input) continue;

    if (!routes.has(link.from)) routes.set(link.from, { mode: link.mode, delayMs: link.delayMs, targets: new Set() });
    const route = routes.get(link.from);
    if (route.targets.has(link.to)) report(`${path}.to`, 'This output already connects to that input.');
    if (route.mode !== link.mode) report(`${path}.mode`, 'Use one routing mode for each output.');
    if (route.mode === 'call' && route.targets.size) report(`${path}.mode`, 'A blocking call output has exactly one destination.');
    if (route.mode === 'dispatch' && route.delayMs !== link.delayMs) report(`${path}.delayMs`, 'Targets of a dispatch output must share the same delay.');
    route.targets.add(link.to);

    if (link.mode === 'call') {
      const sender = link.from.split('.')[0];
      if (!calls.has(sender)) calls.set(sender, []);
      calls.get(sender).push(link.to.split('.')[0]);
    }
  }
  if (hasCallCycle(calls)) report('connections', 'Blocking calls contain a cycle. Use a queued connector for feedback.');
}

function checkWorkloadObservations(value, outputs, path, report) {
  const entries = rows(value, path, report, 16);
  indexById(entries, report);
  for (const [observation, item] of entries) {
    checkEndpoint(outputs, observation.output, `${item}.output`, 'output', report);
    if (observation.deadlineMs !== undefined) checkQuantity(observation.deadlineMs, `${item}.deadlineMs`, report, { positive: true });
    const { requestClasses } = observation;
    if (requestClasses !== undefined && (!Array.isArray(requestClasses) || requestClasses.length > 32 ||
      requestClasses.some(value => !isId(value)) || new Set(requestClasses).size !== requestClasses.length)) {
      report(`${item}.requestClasses`, 'Use up to 32 distinct request class identifiers.');
    }
  }
}

/** A run needs something that starts work: a workload, or a watchdog, which watches on its own. */
function checkWorkloads(workloads, ports, report, forRun, hasWatchdog) {
  indexById(workloads, report);
  if (forRun && workloads.length === 0 && !hasWatchdog) report('workloads', 'Add at least one workload to run the simulation.');
  for (const [workload, path] of workloads) {
    checkEndpoint(ports.inputs, workload.target, `${path}.target`, 'input', report, forRun);
    checkEndpoint(ports.outputs, workload.completion, `${path}.completion`, 'output', report);
    if (workload.priority !== undefined) checkInteger(workload.priority, 0, 9, `${path}.priority`, report);
    if (workload.requestClass !== undefined && !isId(workload.requestClass)) {
      report(`${path}.requestClass`, 'Enter a valid request class identifier.');
    }
    if (workload.assertions !== undefined) {
      for (const [assertion, item] of rows(workload.assertions, `${path}.assertions`, report)) {
        checkEndpoint(ports.outputs, assertion.output, `${item}.output`, 'output', report);
        checkInteger(assertion.count, 0, 10000, `${item}.count`, report);
        if (assertion.withinMs !== undefined) checkQuantity(assertion.withinMs, `${item}.withinMs`, report);
      }
    }
    if (workload.observations !== undefined) checkWorkloadObservations(workload.observations, ports.outputs, `${path}.observations`, report);
    if (!SCHEDULES.includes(workload.schedule)) report(`${path}.schedule`, 'Choose once, periodic, or Poisson arrivals.');
    if (workload.schedule === 'once') {
      if (workload.intervalMs !== null) report(`${path}.intervalMs`, 'A one-time input has no interval.');
    } else {
      checkQuantity(workload.intervalMs, `${path}.intervalMs`, report, { positive: true });
    }
    checkQuantity(workload.startMs, `${path}.startMs`, report);
    if (workload.untilMs !== null) {
      checkQuantity(workload.untilMs, `${path}.untilMs`, report);
      if (workload.untilMs < workload.startMs) report(`${path}.untilMs`, 'End the input window at or after its start.');
    }
    checkQuantity(workload.deadlineMs, `${path}.deadlineMs`, report, { positive: true });
    const share = workload.onTimeTarget;
    if (share !== undefined && !(Number.isFinite(share) && share > 0 && share <= 1)) {
      report(`${path}.onTimeTarget`, 'Enter a share above 0% and at most 100%.');
    }
  }
}

function checkExperiment(experiment, report) {
  if (!isRecord(experiment)) {
    report('experiment', 'Enter the experiment settings.');
    return;
  }
  checkQuantity(experiment.horizonMs, 'experiment.horizonMs', report, { positive: true, max: MAX_HORIZON_MS });
  checkInteger(experiment.replications, 1, 200, 'experiment.replications', report);
  checkInteger(experiment.seed, 0, 0xffffffff, 'experiment.seed', report);
  const { observationStartMs = 0, observationEndMs = experiment.horizonMs } = experiment;
  if (experiment.observationStartMs !== undefined || experiment.observationEndMs !== undefined) {
    checkQuantity(observationStartMs, 'experiment.observationStartMs', report);
    checkQuantity(observationEndMs, 'experiment.observationEndMs', report, { positive: true });
    if (observationEndMs <= observationStartMs || observationEndMs > experiment.horizonMs) {
      report('experiment.observationWindow', 'The observation window needs positive length within the experiment horizon.');
    }
  }
}

export function blankModel() {
  return {
    version: VERSION, title: 'Untitled architecture',
    types: [], instances: [], hosts: [], connections: [], workloads: [],
    experiment: { horizonMs: 10000, replications: 8, seed: 17 },
  };
}

/**
 * Validate a saved draft or an executable snapshot without changing it. `connectionEvents(output, input)` returns the
 * refusal for a connection between ports of those event types; the TypeScript core passes the declared order
 * (event-validation.ts), which also owns every event type check that needs the order.
 */
export function validateModel(model, { forRun = false, connectionEvents = sameEventType } = {}) {
  const issues = [];
  const report = (path, message, detail = {}) => issues.push({ path, message, ...detail });
  if (!isRecord(model) || model.version !== VERSION) {
    report('version', `Use an Architecture Studio model with version ${VERSION}.`);
    return issues;
  }
  if (typeof model.title !== 'string' || !model.title.trim() || model.title.length > 120) {
    report('title', 'Enter a design title with 1 to 120 characters.');
  }
  checkExperiment(model.experiment, report);
  const types = checkTypes(rows(model.types, 'types', report), report);
  const hosts = checkHosts(rows(model.hosts, 'hosts', report), report);
  const instances = rows(model.instances, 'instances', report, 64);
  const ports = indexPorts(instances, types, hosts, report);
  const hasWatchdog = instances.some(([instance]) => types.get(instance.type)?.watchdog === true);
  checkConnections(rows(model.connections, 'connections', report, 192), ports, report, forRun, connectionEvents);
  checkWorkloads(rows(model.workloads, 'workloads', report), ports, report, forRun, hasWatchdog);
  return issues;
}

/** Read a flat version 1 design from DSL or a saved legacy JSON file. */
export function parseModel(text) {
  if (typeof text !== 'string' || !text.trimStart().startsWith('{')) return parseDocument(text, validateModel);
  if (text.length > MAX_FILE_LENGTH) throw new Error('Choose a design smaller than 512 KB.');
  let model;
  try {
    model = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  const [firstIssue] = validateModel(model);
  if (firstIssue) throw new Error(`${firstIssue.path}: ${firstIssue.message}`);
  return model;
}
