// Dead Air's architecture: the cabin air loop as the student finds it, the named design options the exercise
// recognises, and Kite's patch. Everything else about the exercise (its words, steps and table) lives in dead-air.mjs.
import { behavior, claim, device, leg, member, offer, when } from '../../architecture-studio/example-constructors.mjs';
import { blankModel } from '../../architecture-studio/model.mjs';

const CONTROLLERS = ['primary', 'spare'];
const RAILS = { RailA: 'A', RailB: 'B' };
const RESERVE_PARTS = ['sensor', 'cabin', 'fans'];

/** The cabin air loop as found after the jump: both oxygen controllers on rail A. */
export function startingDesign() {
  return {
    ...blankModel(),
    title: 'Stargazer · Dead Air',
    hosts: [device('Reserve'), device('RailA'), device('RailB')],
    types: [
      behavior('AirSensor', { tick: 'Clock', level: 'Level' }, { read: 'Sample', reading: 'Reading' },
        [when('tick', ['read']), when('level', ['reading'])]),
      behavior('CabinAir', { measure: 'Sample', circulate: 'Airflow' }, { level: 'Level' },
        [when('measure', ['level']), when('circulate')]),
      behavior('OxygenController', { measure: 'Reading' }, { command: 'FanCommand' },
        [when('measure', ['command'], { durationMs: 1 })]),
      behavior('FanDrive', { command: 'FanCommand' }, { drive: 'Airflow' }, [when('command', ['drive'])]),
    ],
    instances: [
      member('sensor', 'AirSensor', 'Reserve'), member('cabin', 'CabinAir', 'Reserve'),
      member('fans', 'FanDrive', 'Reserve'),
      member('primary', 'OxygenController', 'RailA'), member('spare', 'OxygenController', 'RailA'),
    ],
    connections: [
      leg('sample', 'sensor.read', 'cabin.measure'),
      leg('level', 'cabin.level', 'sensor.level'),
      leg('primaryReading', 'sensor.reading', 'primary.measure'),
      leg('spareReading', 'sensor.reading', 'spare.measure'),
      leg('primaryCommand', 'primary.command', 'fans.command'),
      leg('spareCommand', 'spare.command', 'fans.command'),
      leg('airflow', 'fans.drive', 'cabin.circulate'),
    ],
    workloads: [{
      ...offer('cycles', 'sensor.tick', 'fans.drive', 0, 2),
      schedule: 'periodic', intervalMs: 2, untilMs: 40,
      observations: [{ id: 'commands', output: 'fans.drive' }],
    }],
    styleClaims: [claim('process-control', {
      sensor: ['sensor'], controller: [...CONTROLLERS], actuator: ['fans'], plant: ['cabin'],
    })],
    experiment: { horizonMs: 40, replications: 1, seed: 17 },
  };
}

const withControllersOn = (primaryHost, spareHost) => design => {
  const copy = structuredClone(design);
  copy.instances.find(item => item.id === 'primary').host = primaryHost;
  copy.instances.find(item => item.id === 'spare').host = spareHost;
  return copy;
};

/** The designs Dead Air recognises, in the order of its quality impact table. */
export const options = Object.freeze([
  { id: 'as-found', build: withControllersOn('RailA', 'RailA'), readiness: 'passive' },
  { id: 'both-on-b', build: withControllersOn('RailB', 'RailB'), readiness: 'passive' },
  { id: 'passive-redundancy', build: withControllersOn('RailA', 'RailB'), readiness: 'passive' },
  { id: 'active-redundancy', build: withControllersOn('RailA', 'RailB'), readiness: 'active' },
].map(Object.freeze));

/** The design with the crew's workload and experiment, whatever the student did to them. */
export function normalize(design) {
  const { workloads, experiment } = startingDesign();
  return { ...design, workloads, experiment };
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
const hostOf = (design, id) => design.instances.find(item => item.id === id)?.host;

// Each fixed part of the exercise: whether a design keeps it, and the sentence that names it when it does not.
const fixedParts = [
  {
    keeps: (design, start) => Array.isArray(design.instances) && design.instances.length === start.instances.length
      && start.instances.every(({ id, type }) => design.instances.some(item => item.id === id && item.type === type)),
    sentence: 'Dead Air keeps its five components as they are: the sensor, the cabin air, the fans, the primary and the spare.',
  },
  {
    keeps: design => RESERVE_PARTS.every(id => hostOf(design, id) === 'Reserve'),
    sentence: 'Dead Air keeps the sensor, the cabin air and the fans on reserve power.',
  },
  {
    keeps: (design, start) => Array.isArray(design.types) && design.types.length === start.types.length
      && start.types.every(type => equivalent(design.types.find(item => item.id === type.id), type)),
    sentence: 'Dead Air keeps every component type as it is, with its ports and service times.',
  },
  {
    keeps: (design, start) => Array.isArray(design.connections)
      && !design.connectorInstances?.length && !design.assemblies?.length && !design.tacticApplications?.length
      && sameList(connectionKeys(design.connections), connectionKeys(start.connections)),
    sentence: 'Dead Air keeps the connections of the air loop as they are.',
  },
  {
    keeps: design => CONTROLLERS.every(id => Object.hasOwn(RAILS, hostOf(design, id))),
    sentence: 'Dead Air keeps each oxygen controller on RailA or RailB.',
  },
];

/**
 * Which named option a reported design is. A design that changes a part the exercise holds fixed is no option,
 * and `fixedPart` names that part. `controls.readiness` is the coach panel's choice, which the Studio cannot express.
 */
export function recognise(design, controls) {
  const start = startingDesign();
  const broken = design && typeof design === 'object'
    ? fixedParts.find(part => !part.keeps(design, start))
    : fixedParts[0];
  if (broken) return { optionId: null, fixedPart: broken.sentence };
  const [primaryHost, spareHost] = CONTROLLERS.map(id => hostOf(design, id));
  if (primaryHost === spareHost) return { optionId: primaryHost === 'RailA' ? 'as-found' : 'both-on-b' };
  return { optionId: controls.readiness === 'active' ? 'active-redundancy' : 'passive-redundancy' };
}

/** Kite's patch: the spare started on the primary's rail. Names the rail they now share and the one left free. */
export function kitePatch(design) {
  const patched = structuredClone(design);
  const sharedHost = hostOf(patched, 'primary');
  patched.instances.find(item => item.id === 'spare').host = sharedHost;
  const sharedRail = RAILS[sharedHost];
  return { design: patched, sharedRail, otherRail: sharedRail === 'A' ? 'B' : 'A' };
}
