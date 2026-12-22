// The Builders' Machine's two architectures. Part 1 is the builders' shell as the crew reconstructed it, which the
// student reads and the Studio simulates: eight plates in two rings of four, each plate a peer running the same rule.
// Part 2 is the crew's twelve probes, which the student decides for: who holds the authority to open a shutter.
// Everything else about the exercise (its words, steps and table) lives in builders-machine.mjs; the probes are
// measured on a fixed trace (measure-trace.mjs), not by the Studio.
//
// A probe design is one of four named options, read from the design itself as three flags:
// - authority: `central` when the Stargazer's coordinator sends each shutter its command live, `delegated` when the
//   coordinator sends each probe a plan and the probe's own shutter timer sends the command;
// - versions: a central command carries a version (its event is `VersionedOpen`, not `Open`);
// - expiry: a delegated plan carries an expiry time (its event is `PlanWithExpiry`, not `Plan`). A delegated plan
//   always carries its version.
import { behavior, call, callProtocol, claim, device, leg, member, offer, when } from '../../architecture-studio/example-constructors.mjs';
import { blankModel } from '../../architecture-studio/model.mjs';

// ---------------------------------------------------------------- Part 1: the builders' shell

const PLATES = Object.freeze(['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4']);
export const RINGS = Object.freeze(['A', 'B']);
// Each plate senses its position every 10 ms; the run lasts 400 ms, so every plate has 40 chances to turn.
export const SHELL = Object.freeze({ periodMs: 10, horizonMs: 400, outageFromMs: 100, outageForMs: 200 });

const platesOf = ring => PLATES.filter(plate => plate[0] === ring);
const nextInRing = plate => {
  const ring = platesOf(plate[0]);
  return ring[(ring.indexOf(plate) + 1) % ring.length];
};
const low = plate => plate.toLowerCase();

/**
 * The shell's control as the crew reconstructed it: every plate on its own computer, with a sensor, a rule and a
 * mirror drive; each plate's rule tells the next plate's rule in its ring where it is. `ringsDown` lists the rings
 * whose computers lose power from 100 ms to 300 ms.
 */
export function shellDesign(ringsDown = []) {
  return {
    ...blankModel(),
    title: 'Stargazer · The builders’ shell',
    hosts: PLATES.map(plate => ({
      ...device('Plate' + plate, 2),
      outages: ringsDown.includes(plate[0]) ? [{ atMs: SHELL.outageFromMs, forMs: SHELL.outageForMs }] : [],
    })),
    types: [
      behavior('PlateSensor', { tick: 'Clock' }, { position: 'Position' }, [when('tick', ['position'], { durationMs: 1 })]),
      behavior('PlateRule', { position: 'Position', neighbour: 'Position' }, { turn: 'Turn', tell: 'Position' },
        [when('position', ['turn', 'tell'], { durationMs: 1 }), when('neighbour', [])]),
      behavior('MirrorDrive', { turn: 'Turn' }, { turned: 'Turned' }, [when('turn', ['turned'], { durationMs: 1 })]),
    ],
    instances: PLATES.flatMap(plate => [
      member('sensor' + plate, 'PlateSensor', 'Plate' + plate),
      member('rule' + plate, 'PlateRule', 'Plate' + plate),
      member('mirror' + plate, 'MirrorDrive', 'Plate' + plate),
    ]),
    connections: PLATES.flatMap(plate => [
      leg('sense' + plate, 'sensor' + plate + '.position', 'rule' + plate + '.position'),
      leg('turn' + plate, 'rule' + plate + '.turn', 'mirror' + plate + '.turn'),
      leg('tell' + plate, 'rule' + plate + '.tell', 'rule' + nextInRing(plate) + '.neighbour'),
    ]),
    workloads: PLATES.map(plate => ({
      ...offer('plate' + low(plate), 'sensor' + plate + '.tick', 'mirror' + plate + '.turned', 0, SHELL.periodMs),
      schedule: 'periodic', intervalMs: SHELL.periodMs, untilMs: SHELL.horizonMs,
    })),
    experiment: { horizonMs: SHELL.horizonMs, replications: 1, seed: 17 },
    styleClaims: [claim('peer-to-peer', { peer: PLATES.map(plate => 'rule' + plate) })],
  };
}

/** The workload of each plate, for reading a run: its plate and ring. */
export const plateWorkloads = Object.freeze(PLATES.map(plate => Object.freeze({ id: 'plate' + low(plate), plate, ring: plate[0] })));

// ---------------------------------------------------------------- Part 2: the twelve probes

export const PROBES = Object.freeze(Array.from({ length: 12 }, (_, index) => index + 1));
// The link to every probe takes 100 ms each way (Malik).
export const LINK_MS = 100;

const probeHost = probe => 'Probe' + probe;
const shutter = probe => 'shutter' + probe;
const timer = probe => 'timer' + probe;
const ports = (prefix, event) => Object.fromEntries(PROBES.map(probe => [prefix + probe, event]));
const portIds = prefix => PROBES.map(probe => prefix + probe);
const says = (kind, text) => ({ kind, text });

const openEvent = versions => versions ? 'VersionedOpen' : 'Open';
const planEvent = expiry => expiry ? 'PlanWithExpiry' : 'Plan';

/** What every probe design shares: the ship, the twelve probe computers, the link to each, and the dim forecast. */
function shared() {
  return {
    ...blankModel(),
    title: 'Stargazer · The twelve probes',
    hosts: [device('Stargazer'), ...PROBES.map(probe => device(probeHost(probe), 1))],
    networkLinks: PROBES.map(probe => ({
      id: 'link' + probe, from: 'Stargazer', to: probeHost(probe), bidirectional: true, bandwidthMbps: 100, latencyMs: LINK_MS,
    })),
    eventSizes: { Open: 100, VersionedOpen: 100, Ack: 100, Plan: 100, PlanWithExpiry: 100, Report: 100 },
    experiment: { horizonMs: 1000, replications: 1, seed: 17 },
  };
}

const dimForecast = completion => ({
  ...offer('dim', 'coordinator.forecast', completion(1), 0, 400),
  observations: PROBES.map(probe => ({ id: 'opened' + probe, output: completion(probe) })),
});

/** Central control: the coordinator sends each shutter its command live and collects each acknowledgement. */
export function centralDesign({ versions = false } = {}) {
  const event = openEvent(versions);
  return {
    ...shared(),
    types: [
      {
        ...behavior('Coordinator', { forecast: 'DimForecast', ...ports('ack', 'Ack') }, ports('open', event),
          [when('forecast', portIds('open'), { durationMs: 1 }), ...portIds('ack').map(id => when(id, []))]),
        responsibilities: [
          says('decides', 'When each shutter opens: it sends each probe the command at the moment the shutter must open.'),
          says('knows', 'Which probes acknowledged the command.'),
        ],
      },
      {
        ...behavior('Shutter', { open: event }, { opened: 'ShutterOpened', ack: 'Ack' }, [when('open', ['opened', 'ack'], { durationMs: 1 })]),
        responsibilities: [
          says('does', 'Opens the shutter as soon as a command arrives, and acknowledges it.'),
          ...(versions ? [says('knows', 'The version of the last command it acted on, so it ignores a command it has already obeyed.')] : []),
        ],
      },
    ],
    instances: [member('coordinator', 'Coordinator', 'Stargazer'), ...PROBES.map(probe => member(shutter(probe), 'Shutter', probeHost(probe)))],
    connections: [],
    connectorTypes: [callProtocol('Command', event, 'Ack', { blocking: false, timeoutMs: 400 })],
    connectorInstances: PROBES.map(probe => call('command' + probe, 'Command', 'coordinator.open' + probe,
      shutter(probe) + '.open', shutter(probe) + '.ack', 'coordinator.ack' + probe)),
    workloads: [dimForecast(probe => shutter(probe) + '.opened')],
    styleClaims: [claim('client-server', { client: ['coordinator'], server: PROBES.map(shutter) })],
  };
}

/** Delegated control: the coordinator sends each probe a plan with a version; each probe's timer opens its shutter. */
export function delegatedDesign({ expiry = true } = {}) {
  const event = planEvent(expiry);
  return {
    ...shared(),
    types: [
      {
        ...behavior('Coordinator', { forecast: 'DimForecast', ...ports('report', 'Report') }, ports('plan', event),
          [when('forecast', portIds('plan'), { durationMs: 1 }), ...portIds('report').map(id => when(id, []))]),
        responsibilities: [
          says('decides', expiry ? 'The plan: its version, the moment the shutters open, and when the plan expires.'
            : 'The plan: its version and the moment the shutters open.'),
          says('knows', 'What each probe reported.'),
        ],
      },
      {
        ...behavior('ShutterTimer', { plan: event }, { open: 'Open', report: 'Report' }, [when('plan', ['open', 'report'], { durationMs: 1 })]),
        responsibilities: [
          says('knows', expiry ? 'The newest plan it holds: its version, its moment and its expiry time.' : 'The newest plan it holds: its version and its moment.'),
          says('decides', 'When its own shutter opens, from that plan, by its own clock.'),
          ...(expiry ? [says('does', 'Keeps the shutter closed once its plan has expired, and reports why.')] : []),
        ],
      },
      {
        ...behavior('Shutter', { open: 'Open' }, { opened: 'ShutterOpened' }, [when('open', ['opened'], { durationMs: 1 })]),
        responsibilities: [says('does', 'Opens the shutter when its timer says so.')],
      },
    ],
    instances: [
      member('coordinator', 'Coordinator', 'Stargazer'),
      ...PROBES.flatMap(probe => [member(timer(probe), 'ShutterTimer', probeHost(probe)), member(shutter(probe), 'Shutter', probeHost(probe))]),
    ],
    connections: PROBES.flatMap(probe => [
      leg('plan' + probe, 'coordinator.plan' + probe, timer(probe) + '.plan'),
      leg('open' + probe, timer(probe) + '.open', shutter(probe) + '.open'),
      leg('report' + probe, timer(probe) + '.report', 'coordinator.report' + probe),
    ]),
    workloads: [dimForecast(probe => shutter(probe) + '.opened')],
    styleClaims: [],
  };
}

/** A probe design from its three flags; `versions` is a central design's, `expiry` a delegated one's. */
export function probeDesign({ authority, versions, expiry }) {
  return authority === 'delegated' ? delegatedDesign({ expiry }) : centralDesign({ versions });
}

const coordinatorType = design => design?.types?.find(type => type.id === 'Coordinator');
const outputEvents = type => new Set((type?.outputs ?? []).map(port => port.event));

/**
 * The three flags a probe design shows: who sends the command that opens a shutter, and what the coordinator sends.
 * A delegated plan always carries its version.
 */
export function flagsOf(design) {
  const events = outputEvents(coordinatorType(design));
  if (events.has('Plan') || events.has('PlanWithExpiry')) return { authority: 'delegated', versions: true, expiry: events.has('PlanWithExpiry') };
  return { authority: 'central', versions: events.has('VersionedOpen'), expiry: false };
}

/** The probe designs The Builders' Machine recognises, in the order of its quality impact table. */
export const options = Object.freeze([
  { id: 'central', build: () => centralDesign({ versions: false }) },
  { id: 'central-versioned', build: () => centralDesign({ versions: true }) },
  { id: 'delegated-no-expiry', build: () => delegatedDesign({ expiry: false }) },
  { id: 'delegated', build: () => delegatedDesign({ expiry: true }) },
].map(Object.freeze));

/** The option a set of flags names. */
export function optionIdOf({ authority, versions, expiry }) {
  if (authority === 'delegated') return expiry ? 'delegated' : 'delegated-no-expiry';
  return versions ? 'central-versioned' : 'central';
}

/** The probes as the crew first wires them: the ship sends each shutter its command live. */
export function startingDesign() {
  return centralDesign({ versions: false });
}

/** The design with the dim forecast and the experiment as the exercise runs them, whatever the student did to them. */
export function normalize(design) {
  const { workloads, experiment } = probeDesign(flagsOf(design));
  return { ...design, workloads, experiment };
}

// Studio's text editor can reorder object fields while keeping array order.
function equivalent(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  const keys = Object.keys(left);
  return Array.isArray(left) === Array.isArray(right) && keys.length === Object.keys(right).length
    && keys.every(key => Object.hasOwn(right, key) && equivalent(left[key], right[key]));
}
const sameAs = field => (design, shape) => equivalent(design[field] ?? [], shape[field] ?? []);
const typeKey = ({ responsibilities, purpose, ...type }) => type;
const sameTypes = (design, shape) => Array.isArray(design.types) && design.types.length === shape.types.length
  && shape.types.every(type => equivalent(typeKey(design.types.find(item => item.id === type.id) ?? {}), typeKey(type)));

// Each part the exercise holds fixed, compared with the named option of the same flags, and the sentence that names it.
const fixedParts = [
  { keeps: sameAs('hosts'), sentence: 'The Builders’ Machine keeps the ship and the twelve probe computers as Mara set them up.' },
  { keeps: sameAs('networkLinks'), sentence: 'The Builders’ Machine keeps the link as Malik measured it: 100 ms each way between the ship and every probe.' },
  { keeps: sameAs('instances'), sentence: 'The Builders’ Machine keeps the coordinator on the ship and each probe’s parts on that probe’s own computer.' },
  {
    keeps: sameTypes,
    sentence: 'The Builders’ Machine keeps every component as the crew wrote it. Choose who holds the authority, and what a command or a plan carries, with the simple controls.',
  },
  {
    keeps: (design, shape) => sameAs('connections')(design, shape) && sameAs('connectorInstances')(design, shape) && sameAs('connectorTypes')(design, shape),
    sentence: 'The Builders’ Machine keeps the connections as the crew wired them, one to each probe.',
  },
];

/**
 * Which named option a reported probe design is. A design that changes a part the exercise holds fixed is no option,
 * and `fixedPart` names that part.
 */
export function recognise(design) {
  if (!design || typeof design !== 'object' || !coordinatorType(design)) return { optionId: null, fixedPart: fixedParts[3].sentence };
  const flags = flagsOf(design);
  const shape = probeDesign(flags);
  const broken = fixedParts.find(part => !part.keeps(design, shape));
  if (broken) return { optionId: null, fixedPart: broken.sentence };
  return { optionId: optionIdOf(flags) };
}

/** Kite's patch: the student's delegated plan sent without an expiry time. */
export function kitePatch(design) {
  const flags = flagsOf(design);
  return { design: probeDesign({ ...flags, expiry: false }) };
}
