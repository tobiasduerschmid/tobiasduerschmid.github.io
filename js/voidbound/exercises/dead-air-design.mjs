// Dead Air's architecture: the cabin air loop as the student finds it, the named design options the exercise
// recognises, and Kite's patch. Everything else about the exercise (its words, steps and table) lives in dead-air.mjs.
//
// The two oxygen controllers take one of two shapes, each something the Studio simulates:
// - passive: the controller `primary` with a heartbeat watchdog, and the warm spare `spare`, a replica that the
//   tactic Replicate and distribute adds with `standby: true`. The spare takes over when the watchdog stops hearing
//   the primary. The Studio cannot make an authored component a spare, so the spare is moved in the tactic's row.
// - active: two authored controllers, each given its own copy of every reading by a queue connection, so both
//   decide every cycle.
import { behavior, claim, device, leg, member, offer, when } from '../../architecture-studio/example-constructors.mjs';
import { blankModel } from '../../architecture-studio/model.mjs';
import { TIMEOUT_RANGE } from './dead-air-dial.mjs';

const RAILS = { RailA: 'A', RailB: 'B' };
const RESERVE_PARTS = ['sensor', 'cabin', 'fans', 'monitor'];
const TACTIC = 'warmSpare';

// The watchdog hears a heartbeat every tick and suspects the primary after four silent ticks; a controller needs
// two ticks to start. The timer runs from the last heartbeat, so a rail cut at tick 10 has the spare serving at
// about tick 15.2, and the first command after the cut goes out at tick 16.
export const HEARTBEAT = Object.freeze({ intervalMs: 1, timeoutMs: 4, startupMs: 2 });

// The heartbeat timeout is the one value of the watchdog type the student sets, on the controller rack's dial. The
// Studio refuses a timeout no longer than the interval; above 8 ticks the fans wait past their coast on every value.
export { TIMEOUT_RANGE };
const WATCHDOG = 'HeartbeatWatchdog';
const watchOf = design => design?.types?.find?.(type => type.id === WATCHDOG)?.watch;
const timeoutInRange = ticks => Number.isInteger(ticks) && ticks >= TIMEOUT_RANGE.min && ticks <= TIMEOUT_RANGE.max;

/** The heartbeat timeout of the design's watchdog, in ticks; undefined for a design without the watchdog type. */
export function timeoutOf(design) {
  return watchOf(design)?.timeoutMs;
}

/** The same design with its watchdog's heartbeat timeout set to `ticks`. */
export function withTimeout(design, ticks) {
  const copy = structuredClone(design);
  watchOf(copy).timeoutMs = ticks;
  return copy;
}

export const RAIL_POWER = Object.freeze({ slots: 1, idleW: 1, activeW: 4 });
const railComputer = id => ({ ...device(id), ...RAIL_POWER });

// Measurements reset the crew's workload for each rail cut. Give every run
// fresh inputs without building another set of hosts, components and tactics.
function crewExperiment() {
  return {
    workloads: [{
      ...offer('cycles', 'sensor.tick', 'fans.drive', 0, 2),
      schedule: 'periodic', intervalMs: 2, untilMs: 80,
      observations: [{ id: 'commands', output: 'fans.drive' }],
    }],
    experiment: { horizonMs: 80, replications: 1, seed: 17 },
  };
}

function sharedParts() {
  const controller = behavior('OxygenController', { measure: 'Reading' }, { command: 'FanCommand', heartbeat: 'Heartbeat' },
    [when('measure', ['command'], { durationMs: 1 })]);
  controller.heartbeats = [{ output: 'heartbeat' }];
  return {
    ...blankModel(),
    title: 'Stargazer · Dead Air',
    // The card's two checks as the Studio runs them: rail A cut at tick 10, then rail B at tick 50, each for 20 ticks.
    // A rail feeds one controller computer: it idles at 1 W and draws 4 W more while it works on a reading.
    hosts: [device('Reserve'), { ...railComputer('RailA'), outages: [{ atMs: 10, forMs: 20 }] },
      { ...railComputer('RailB'), outages: [{ atMs: 50, forMs: 20 }] }],
    types: [
      behavior('AirSensor', { tick: 'Clock', level: 'Level' }, { read: 'Sample', reading: 'Reading' },
        [when('tick', ['read']), when('level', ['reading'])]),
      behavior('CabinAir', { measure: 'Sample', circulate: 'Airflow' }, { level: 'Level' },
        [when('measure', ['level']), when('circulate')]),
      controller,
      behavior('FanDrive', { command: 'FanCommand' }, { drive: 'Airflow' }, [when('command', ['drive'])]),
      { id: WATCHDOG, inputs: [{ id: 'heartbeat', event: 'Heartbeat' }], outputs: [], handlers: [],
        watch: { method: 'heartbeat', intervalMs: HEARTBEAT.intervalMs, timeoutMs: HEARTBEAT.timeoutMs, onFailure: 'restart', input: 'heartbeat' } },
    ],
    eventSizes: { Heartbeat: 128 },
    connectorTypes: [{ id: 'Heartbeat', kind: 'heartbeat', roles: [
      { id: 'monitored', direction: 'input', event: 'Heartbeat' }, { id: 'watchdog', direction: 'output', event: 'Heartbeat' },
    ] }],
    ...crewExperiment(),
  };
}

const reserve = () => [
  member('sensor', 'AirSensor', 'Reserve'), member('cabin', 'CabinAir', 'Reserve'), member('fans', 'FanDrive', 'Reserve'),
  member('monitor', WATCHDOG, 'Reserve'),
];
const controllerOn = (id, host) => ({ ...member(id, 'OxygenController', host), startupMs: HEARTBEAT.startupMs });
const loop = () => [
  leg('sample', 'sensor.read', 'cabin.measure'),
  leg('level', 'cabin.level', 'sensor.level'),
  leg('primaryReading', 'sensor.reading', 'primary.measure'),
  leg('primaryCommand', 'primary.command', 'fans.command'),
  leg('airflow', 'fans.drive', 'cabin.circulate'),
];
const watching = ids => [{ id: 'watch', type: 'Heartbeat', settings: { delayMs: 0 }, attachments: [
  ...ids.map(id => ({ role: 'monitored', endpoint: `${id}.heartbeat` })), { role: 'watchdog', endpoint: 'monitor.heartbeat' },
] }];
const processControl = controllers => [claim('process-control', {
  sensor: ['sensor'], controller: controllers, actuator: ['fans'], plant: ['cabin'],
})];

/** Passive redundancy: the primary on `primaryHost` and its warm spare on `spareHost`. */
export function passiveDesign(primaryHost, spareHost) {
  return {
    ...sharedParts(),
    instances: [...reserve(), controllerOn('primary', primaryHost)],
    connections: loop(),
    connectorInstances: watching(['primary']),
    tacticApplications: [{ id: TACTIC, request: {
      id: 'replicate-and-distribute', instanceId: 'primary', ingressConnectionId: 'primaryReading',
      replicas: [{ id: 'spare', host: spareHost, standby: true }], requireDistinctHosts: false,
    } }],
    styleClaims: processControl(['primary']),
  };
}

/** Active redundancy: both controllers get every reading and command the fans every cycle. */
export function activeDesign(primaryHost, spareHost) {
  const connections = loop();
  connections.splice(3, 0, leg('spareReading', 'sensor.reading', 'spare.measure'));
  connections.splice(5, 0, leg('spareCommand', 'spare.command', 'fans.command'));
  return {
    ...sharedParts(),
    instances: [...reserve(), controllerOn('primary', primaryHost), controllerOn('spare', spareHost)],
    connections,
    connectorInstances: watching(['primary', 'spare']),
    styleClaims: processControl(['primary', 'spare']),
  };
}

/** The cabin air loop as found after the jump: the primary and its warm spare both on rail A. */
export function startingDesign() {
  return passiveDesign('RailA', 'RailA');
}

const replicaOf = design => design?.tacticApplications?.find(item => item.id === TACTIC)?.request?.replicas?.[0];
const hostOf = (design, id) => design?.instances?.find(item => item.id === id)?.host;

/** Where each controller runs, whichever shape the design has. */
export function controllerHosts(design) {
  return { primary: hostOf(design, 'primary'), spare: replicaOf(design)?.host ?? hostOf(design, 'spare') };
}

/** The design's readiness: `passive` with a warm spare, `active` with two deciding controllers. */
export function readinessOf(design) {
  return replicaOf(design) ? 'passive' : 'active';
}

/** The same design shape with its controllers moved. */
export function withControllerHosts(design, primaryHost, spareHost) {
  const copy = structuredClone(design);
  copy.instances.find(item => item.id === 'primary').host = primaryHost;
  const replica = replicaOf(copy);
  if (replica) replica.host = spareHost;
  else copy.instances.find(item => item.id === 'spare').host = spareHost;
  return copy;
}

/**
 * The design in the other shape, keeping where the controllers run and the heartbeat timeout: what the coach's
 * readiness control applies.
 */
export function withReadiness(design, readiness) {
  const { primary, spare } = controllerHosts(design);
  const shape = readiness === 'active' ? activeDesign(primary, spare) : passiveDesign(primary, spare);
  const ticks = timeoutOf(design);
  return ticks === undefined ? shape : withTimeout(shape, ticks);
}

/** The designs Dead Air recognises, in the order of its quality impact table. */
export const options = Object.freeze([
  { id: 'as-found', build: () => passiveDesign('RailA', 'RailA'), readiness: 'passive' },
  { id: 'both-on-b', build: () => passiveDesign('RailB', 'RailB'), readiness: 'passive' },
  { id: 'passive-redundancy', build: () => passiveDesign('RailA', 'RailB'), readiness: 'passive' },
  { id: 'active-redundancy', build: () => activeDesign('RailA', 'RailB'), readiness: 'active' },
].map(Object.freeze));

/** The design with the crew's workload and experiment, whatever the student did to them. */
export function normalize(design) {
  return { ...design, ...crewExperiment() };
}

// Studio's text editor can reorder object fields while preserving array order (copied from mission-checks.mjs).
function equivalent(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  const keys = Object.keys(left);
  return Array.isArray(left) === Array.isArray(right) && keys.length === Object.keys(right).length
    && keys.every(key => Object.hasOwn(right, key) && equivalent(left[key], right[key]));
}

const connectionKeys = connections => connections.map(({ from, to, mode }) => `${from}>${to}>${mode}`).sort();
const sameList = (left, right) => left.length === right.length && left.every((item, index) => item === right[index]);
// Hosts are judged by the parts below, so a moved component is named by where it may run.
const instanceKey = ({ id, type, startupMs = 0, mttfMs = null }) => `${id}:${type}:${startupMs}:${mttfMs}`;
const attachmentKeys = design => (design.connectorInstances ?? []).flatMap(item => (item.attachments ?? [])
  .map(({ role, endpoint }) => `${item.type}:${role}:${endpoint}`)).sort();
const railPowerKeeps = design => Object.keys(RAILS).every(id => {
  const host = design.hosts?.find(item => item.id === id);
  return host && Object.entries(RAIL_POWER).every(([key, value]) => host[key] === value);
});
const tacticKey = design => (design.tacticApplications ?? []).map(({ id, request = {} }) => JSON.stringify({
  id, tactic: request.id, of: request.instanceId, ingress: request.ingressConnectionId,
  replicas: (request.replicas ?? []).map(({ id: replica, standby = false }) => ({ replica, standby })),
}));

// Each fixed part of the exercise, compared with the shape of the same readiness: whether a design keeps it, and
// the sentence that names it when it does not.
const fixedParts = [
  {
    keeps: (design, shape) => Array.isArray(design.instances) && design.instances.length === shape.instances.length
      && sameList(design.instances.map(instanceKey).sort(), shape.instances.map(instanceKey).sort()),
    sentence: 'Dead Air keeps its components as they are: the sensor, the cabin air, the fans, the watchdog and the oxygen controllers.',
  },
  {
    keeps: design => RESERVE_PARTS.every(id => hostOf(design, id) === 'Reserve'),
    sentence: 'Dead Air keeps the sensor, the cabin air, the fans and the watchdog on reserve power.',
  },
  {
    // A design without the watchdog type is named by the part below.
    keeps: design => timeoutOf(design) === undefined || timeoutInRange(timeoutOf(design)),
    sentence: `Dead Air keeps the heartbeat timeout between ${TIMEOUT_RANGE.min} and ${TIMEOUT_RANGE.max} ticks.`,
  },
  {
    keeps: (design, shape) => Array.isArray(design.types) && design.types.length === shape.types.length
      && shape.types.every(type => equivalent(design.types.find(item => item.id === type.id), type)),
    sentence: 'Dead Air keeps every component type as it is, with its ports, service times and the watchdog’s heartbeat timing.',
  },
  {
    keeps: (design, shape) => Array.isArray(design.connections) && !design.assemblies?.length
      && sameList(connectionKeys(design.connections), connectionKeys(shape.connections))
      && sameList(attachmentKeys(design), attachmentKeys(shape)),
    sentence: 'Dead Air keeps the connections of the air loop and the watchdog as they are.',
  },
  {
    keeps: (design, shape) => sameList(tacticKey(design), tacticKey(shape)),
    sentence: 'Dead Air keeps the spare a warm spare of the primary. To let both controllers decide, choose active redundancy in the coach panel.',
  },
  {
    keeps: design => Object.values(controllerHosts(design)).every(host => Object.hasOwn(RAILS, host)),
    sentence: 'Dead Air keeps each oxygen controller on RailA or RailB.',
  },
  {
    keeps: railPowerKeeps,
    sentence: 'Dead Air keeps the rails’ computers as they are: one processing lane, 1 W idle and 4 W more at work.',
  },
];

/**
 * Which named option a reported design is. A design that changes a part the exercise holds fixed is no option,
 * and `fixedPart` names that part. The design's own shape says how ready the spare is.
 */
export function recognise(design) {
  if (!design || typeof design !== 'object') return { optionId: null, fixedPart: fixedParts[0].sentence };
  const readiness = readinessOf(design);
  const plain = readiness === 'active' ? activeDesign('RailA', 'RailB') : startingDesign();
  // The timeout is the student's to set within the dial, so the shape is compared at the design's own timeout.
  const shape = timeoutInRange(timeoutOf(design)) ? withTimeout(plain, timeoutOf(design)) : plain;
  const broken = fixedParts.find(part => !part.keeps(design, shape));
  if (broken) return { optionId: null, fixedPart: broken.sentence };
  const { primary, spare } = controllerHosts(design);
  if (primary === spare) return { optionId: primary === 'RailA' ? 'as-found' : 'both-on-b' };
  return { optionId: readiness === 'active' ? 'active-redundancy' : 'passive-redundancy' };
}

/** Kite's patch: the spare started on the primary's rail. Names the rail they now share and the one left free. */
export function kitePatch(design) {
  const { primary } = controllerHosts(design);
  const sharedRail = RAILS[primary];
  return { design: withControllerHosts(design, primary, primary), sharedRail, otherRail: sharedRail === 'A' ? 'B' : 'A' };
}
