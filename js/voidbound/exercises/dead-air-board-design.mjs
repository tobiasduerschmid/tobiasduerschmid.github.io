// Dead Air on one board (design section 25): the cabin air loop as a Studio model the student edits, the space of
// designs phase 3 opens, the drills that judge them, and what a run of a drill measures. The present exercise's
// model (dead-air-design.mjs) keeps working beside this one.
//
// One tick is one simulated millisecond. The sensor, the cabin air and the fans run on the reserve battery's host;
// the oxygen controllers and the watchdog that wakes the spare run on the rail computers.
import { behavior, claim, device, leg, member, offer, when } from '../../architecture-studio/example-constructors.mjs';
import { blankModel } from '../../architecture-studio/model.mjs';
import { HEARTBEAT, STARTUP_TICKS } from './dead-air-board-parts.mjs';

export const RAILS = Object.freeze(['RailA', 'RailB']);
export const RESERVE = 'Reserve';
const WATCHDOG_TYPE = 'HeartbeatWatchdog';
const CONTROLLER_TYPE = 'OxygenController';

export { HEARTBEAT, STARTUP_TICKS };
/** A rail computer: one processing lane, 1 W idle and 4 W more while it works on a reading. */
export const RAIL_POWER = Object.freeze({ slots: 1, idleW: 1, activeW: 4 });
const railComputer = id => ({ ...device(id), ...RAIL_POWER });

function types(timeoutMs) {
  const controller = behavior(CONTROLLER_TYPE, { measure: 'Reading' }, { command: 'FanCommand', heartbeat: 'Heartbeat' },
    [when('measure', ['command'], { durationMs: 1 })]);
  controller.heartbeats = [{ output: 'heartbeat' }];
  return [
    behavior('AirSensor', { tick: 'Clock', level: 'Level' }, { read: 'Sample', reading: 'Reading' },
      [when('tick', ['read']), when('level', ['reading'])]),
    behavior('CabinAir', { measure: 'Sample', circulate: 'Airflow' }, { level: 'Level' },
      [when('measure', ['level']), when('circulate')]),
    controller,
    behavior('FanDrive', { command: 'FanCommand' }, { drive: 'Airflow' }, [when('command', ['drive'])]),
    { id: WATCHDOG_TYPE, inputs: [{ id: 'heartbeat', event: 'Heartbeat' }], outputs: [], handlers: [],
      watch: { method: 'heartbeat', intervalMs: HEARTBEAT.intervalMs, timeoutMs, onFailure: 'restart', input: 'heartbeat' } },
  ];
}

/**
 * The ship's data bus as explicit links, each as fast as the Studio's LAN (0.2 ms, 1000 Mbps), so that a drill can
 * stall one of them: a cable from the reserve computer to each rail computer, and one between the rail computers.
 * Readings and commands take the direct cable between the reserve computer and a controller's rail; a heartbeat
 * between the rail computers takes `railLink`. Every cable runs both ways; its ends are named from port to starboard, so
 * that the Studio draws it straight to the computer beside it (deploymentLayout).
 */
export const BUS_LINKS = Object.freeze({ reserveA: ['RailA', 'Reserve'], reserveB: ['Reserve', 'RailB'], railLink: ['RailA', 'RailB'] });
const shipBus = () => Object.entries(BUS_LINKS).map(([id, [from, to]]) =>
  ({ id, from, to, latencyMs: 0.2, bandwidthMbps: 1000, bidirectional: true }));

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

/**
 * Where the Studio draws the parts (`model.diagramLayout`, by view key and node id), so that the loop reads as a loop
 * and each view fits the board's frame as large as it can. Architecture and Availability share the key `topology`, so
 * one set of positions serves both; the watchdog and its heartbeat connector only show in Availability.
 *
 * The sensor and the cabin air sit on top, the sample line straight between them, with the level reading coming back
 * over the top; below that line the loop runs left to right: sensor, controller, fans, then up into the cabin air.
 * Every line between two parts leaves an output on a card's right side for an input on another card's left, and the
 * Studio draws such a line straight or with one bend only when its target stands at least 42 px right of its source,
 * so the chain sensor, controller, fans, cabin needs four columns: they stand 45 px apart, the least that keeps every
 * line straight or with one bend, which makes the loop as narrow as it can be (the board fits it by width). The
 * watchdog's connector sits under the fans and the watchdog under the cabin air, so Availability is no wider than
 * Architecture. With an active spare, the spare stands above the primary in the controllers' column; each controller
 * then sends commands to the fans and heartbeats to the connector below them, so one heartbeat line has to cross one
 * command line. The positions were searched by a script over the Studio's own routing (design section 32).
 *
 * In Deployment (deploymentLayout) the three computers stand in a row, 48 px apart at the width their parts give them
 * with compact cards, each with its parts stacked in one column, so every design fits the board's frame at about the
 * same size. A part the student drags lands where it is dropped; the board stacks it again before the next run.
 */
function diagramLayout(active, choices) {
  const controllers = active
    ? { 'instance:spare': { x: 270, y: 100 }, 'instance:primary': { x: 270, y: 300 } }
    : { 'instance:primary': { x: 270, y: 100 } };
  return {
    topology: {
      'instance:sensor': { x: 0, y: 0 },
      ...controllers,
      'instance:fans': { x: 540, y: 100 },
      'instance:cabin': { x: 810, y: 0 },
      'connector-instance:watch': active ? { x: 540, y: 330 } : { x: 540, y: 240 },
      'instance:monitor': active ? { x: 850, y: 300 } : { x: 850, y: 210 },
    },
    deployment: deploymentLayout(choices),
  };
}

/** Compact cards (show.cards 'compact'), as the Studio draws them: a computer's width by its parts, a card's height. */
// The Studio draws a link out of each computer along a 20 px stub. Under 40 px apart the two stubs of neighbours
// overlap, and their link doubles back in a tall hairpin beside the computer; 48 px keeps it one straight line.
const COMPACT = Object.freeze({ gap: 48, emptyWidth: 211, oneColumnWidth: 267, header: 95, cardStep: 70, partGap: 4 });
// The rail parts' compact cards: the primary with its tactic's row, the warm spare with its note and the key that moves it.
const RAIL_CARDS = Object.freeze({ primary: 110, spare: 130, monitor: 96 });

/**
 * Where the computers and their parts stand in Deployment for a design: as in the ship, bow up (board-blueprint.mjs), the
 * rail A computer to port, the reserve computer in the core, the rail B computer to starboard, each 48 px after the one
 * before. The cables run as in any row of three: two straight, the one between the outer two over the top. Every computer stacks its parts in one column (primary, spare, watchdog, in that
 * order, on whichever computer each runs), so a computer is never wider than one card and the row of three fits the
 * board's frame at any design; a computer without parts is narrower. A place in a host is relative to it. The warm
 * spare is a tactic's replica (`replica:spare`) with a passive spare, an instance of its own with both deciding.
 */
export function deploymentLayout({ primary = 'RailA', spare = 'RailA', detector = 'RailA' } = {}) {
  const hosts = { primary, spare, monitor: detector };
  const parts = host => Object.keys(RAIL_CARDS).filter(id => hosts[id] === host);
  const width = host => (host === RESERVE || parts(host).length ? COMPACT.oneColumnWidth : COMPACT.emptyWidth);
  const core = width('RailA') + COMPACT.gap;
  const railB = core + width(RESERVE) + COMPACT.gap;
  const stacked = {};
  for (const host of [RESERVE, 'RailA', 'RailB']) {
    let y = COMPACT.header + (host === RESERVE ? 3 * COMPACT.cardStep : 0);
    for (const id of parts(host)) {
      stacked['instance:' + id] = { x: 20, y };
      if (id === 'spare') stacked['replica:spare'] = { x: 20, y };
      y += RAIL_CARDS[id] + COMPACT.partGap;
    }
  }
  return {
    'host:Reserve': { x: core, y: 0 },
    'host:RailA': { x: 0, y: 0 },
    'host:RailB': { x: railB, y: 0 },
    'instance:sensor': { x: 20, y: COMPACT.header },
    'instance:cabin': { x: 20, y: COMPACT.header + COMPACT.cardStep },
    'instance:fans': { x: 20, y: COMPACT.header + 2 * COMPACT.cardStep },
    ...stacked,
  };
}

/**
 * Any design of the space: where the primary, the spare and the watchdog run, how ready the spare is, and the
 * heartbeat timeout in ticks.
 * - `passive`: the spare is a warm spare of the primary, added by the tactic Replicate and distribute. The watchdog
 *   watches the primary; when it suspects the primary, the spare takes over after its startup.
 * - `active`: both controllers are authored, each gets every reading and commands the fans every cycle; the
 *   watchdog watches both and restarts one it suspects.
 */
export function boardDesign({ primary = 'RailA', spare = 'RailA', detector = 'RailA', readiness = 'passive',
  timeoutTicks = HEARTBEAT.timeoutMs, startupTicks = STARTUP_TICKS, sensorHost = RESERVE } = {}) {
  const active = readiness === 'active';
  const controllerOn = (id, host) => ({ ...member(id, CONTROLLER_TYPE, host), startupMs: startupTicks });
  const connections = loop();
  if (active) {
    connections.splice(3, 0, leg('spareReading', 'sensor.reading', 'spare.measure'));
    connections.splice(5, 0, leg('spareCommand', 'spare.command', 'fans.command'));
  }
  return {
    ...blankModel(),
    title: 'Stargazer · Dead Air',
    hosts: [device(RESERVE), railComputer('RailA'), railComputer('RailB')],
    networkLinks: shipBus(),
    types: types(timeoutTicks),
    eventSizes: { Heartbeat: 128 },
    connectorTypes: [{ id: 'Heartbeat', kind: 'heartbeat', roles: [
      { id: 'monitored', direction: 'input', event: 'Heartbeat' }, { id: 'watchdog', direction: 'output', event: 'Heartbeat' },
    ] }],
    instances: [
      member('sensor', 'AirSensor', sensorHost), member('cabin', 'CabinAir', RESERVE), member('fans', 'FanDrive', RESERVE),
      member('monitor', WATCHDOG_TYPE, detector),
      controllerOn('primary', primary),
      ...(active ? [controllerOn('spare', spare)] : []),
    ],
    connections,
    connectorInstances: watching(active ? ['primary', 'spare'] : ['primary']),
    tacticApplications: active ? [] : [{ id: 'warmSpare', request: {
      id: 'replicate-and-distribute', instanceId: 'primary', ingressConnectionId: 'primaryReading',
      replicas: [{ id: 'spare', host: spare, standby: true }], requireDistinctHosts: false,
    } }],
    workloads: [{
      ...offer('cycles', 'sensor.tick', 'fans.drive', 0, 2),
      schedule: 'periodic', intervalMs: 2, untilMs: 80,
      observations: [{ id: 'commands', output: 'fans.drive' }],
    }],
    experiment: { horizonMs: 80, replications: 1, seed: 17 },
    styleClaims: [claim('process-control', {
      sensor: ['sensor'], controller: active ? ['primary', 'spare'] : ['primary'], actuator: ['fans'], plant: ['cabin'],
    })],
    diagramLayout: diagramLayout(active, { primary, spare, detector }),
  };
}

/**
 * The system as found after the jump: the air sensor, the cabin air and the fans on the reserve battery's host; the
 * primary oxygen controller, its warm spare and the heartbeat watchdog that wakes the spare all on the computer on
 * rail A; the computer on rail B runs nothing.
 */
export function asFound() {
  return boardDesign();
}
