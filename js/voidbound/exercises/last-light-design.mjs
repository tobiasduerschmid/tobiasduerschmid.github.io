// Last Light's architecture: the docking system as the student finds it after rail B fails, the named designs the
// exercise recognises, the two counts the quality impact table reads (does docking know pod air acted, and what
// adding the bridge display edits), and Kite's patch. The words live in last-light.mjs; the timing in
// measure-frame.mjs.
//
// Two decisions are independent of each other, as the exercises file insists:
// - the connection, which decides who must be sure: the tracker calls each listener in turn (as found), publishes
//   each position to every listener, or publishes it to all but pod air, which docking calls and waits for;
// - the frame plan, which decides who is served first and who gets less: the processor's scheduling (the Studio's
//   own host field) and whether the voice channel and the charts run in full or sampled. Sampling is modelled as a
//   shorter service time.
// The design's workloads are the four reports, aimed at each job directly with its own deadline and priority,
// because the Studio schedules by a workload's deadline and priority; the tracker and docking show the connection.
import { behavior, call, callProtocol, claim, device, leg, member, offer, when } from '../../architecture-studio/example-constructors.mjs';
import { blankModel } from '../../architecture-studio/model.mjs';
import { evaluateStyleClaim } from '../../architecture-studio/analysis.mjs';
import { LISTENERS, SAMPLING, SCHEDULING, listener } from './last-light-frame.mjs';

export const CONNECTIONS = Object.freeze(['called-in-turn', 'all-subscribe', 'call-for-pod-air']);
const FEED = 'positions';
const POD_AIR_CALL = 'podAirCall';
const PODS = 'Pods';
const PROCESSOR = 'Processor';
const CALLED_BY_TRACKER = ['crewAir', 'charts', 'voice', 'docking'];

/** The design as found: every listener called in turn, reports taken in arrival order, everything in full. */
export const AS_FOUND = Object.freeze({ connection: 'called-in-turn', scheduling: 'arrival', voice: 'full', charts: 'full' });

function trackerType(connection) {
  if (connection === 'called-in-turn') {
    const outputs = Object.fromEntries(CALLED_BY_TRACKER.map(id => [id, 'Position']));
    return behavior('Tracker', { report: 'PodReport' }, outputs, [when('report', CALLED_BY_TRACKER)]);
  }
  return behavior('Tracker', { report: 'PodReport' }, { publish: 'Position' }, [when('report', ['publish'])]);
}

function jobType({ type, id }, ticks) {
  return behavior(type, { report: 'Position' }, { done: 'Done' }, [when('report', ['done'], { durationMs: ticks[id] })]);
}

const subscribers = connection => connection === 'all-subscribe'
  ? ['crewAir', 'charts', 'voice', 'podAir', 'docking'] : ['crewAir', 'charts', 'voice', 'docking'];

function feed(connection) {
  return { id: FEED, type: 'PositionFeed', attachments: [
    { role: 'publish', endpoint: 'tracker.publish' },
    ...subscribers(connection).map(id => ({ role: 'deliver', endpoint: id + (id === 'docking' ? '.fix' : '.report') })),
  ] };
}

const podAirCall = () => call(POD_AIR_CALL, 'PodAirCall', 'docking.ask', 'podAir.report', 'podAir.done', 'docking.acted');

// The style each design claims, as the Studio's style check reads it; each claim of a design passes.
const styleClaim = (id, profile, roles) => ({ id, profile, roles });
const dockingCallsPodAir = () => styleClaim('docking-calls-pod-air', 'call-return', { caller: ['docking'], callee: ['podAir'] });

function connectionParts(connection) {
  if (connection === 'called-in-turn') {
    return {
      connections: CALLED_BY_TRACKER.map(id => leg('call-' + id, 'tracker.' + id, id + (id === 'docking' ? '.fix' : '.report'), 'call')),
      connectorInstances: [podAirCall()],
      styleClaims: [styleClaim('tracker-calls-in-turn', 'call-return', { caller: ['tracker'], callee: CALLED_BY_TRACKER }), dockingCallsPodAir()],
    };
  }
  const published = styleClaim('position-published', 'implicit-invocation', { announcer: ['tracker'], handler: subscribers(connection) });
  if (connection === 'all-subscribe') return { connections: [], connectorInstances: [feed(connection)], styleClaims: [published] };
  return { connections: [], connectorInstances: [feed(connection), podAirCall()], styleClaims: [published, dockingCallsPodAir()] };
}

/** The four reports, held fixed: each aimed at its job at tick 0, in the order they reach the processor as found. */
function reports() {
  return LISTENERS.map(({ id, deadline, priority }) => ({ ...offer(id, id + '.report', id + '.done', 0, deadline), priority }));
}

/** The parts of a Last Light design that follow from its frame plan; everything else of `design` is kept. */
function designParts({ connection, scheduling, voice, charts }) {
  const ticks = { crewAir: listener('crewAir').ticks.full, podAir: listener('podAir').ticks.full,
    voice: listener('voice').ticks[voice], charts: listener('charts').ticks[charts] };
  return {
    hosts: [device(PODS, 4), { ...device(PROCESSOR, 1), scheduling }],
    types: [
      trackerType(connection),
      behavior('Docking', { fix: 'Position', acted: 'Done' }, { ask: 'Position', confirmed: 'Docked' },
        [when('fix', ['ask']), when('acted', ['confirmed'])]),
      ...LISTENERS.map(job => jobType(job, ticks)),
    ],
    instances: [member('tracker', 'Tracker', PODS), member('docking', 'Docking', PODS),
      ...LISTENERS.map(({ id, type }) => member(id, type, PROCESSOR))],
    connectorTypes: [
      { id: 'PositionFeed', kind: 'publish-subscribe', roles: [
        { id: 'publish', direction: 'input', event: 'Position' }, { id: 'deliver', direction: 'output', event: 'Position' },
      ] },
      callProtocol('PodAirCall', 'Position', 'Done'),
    ],
    ...connectionParts(connection),
    workloads: reports(),
    experiment: { horizonMs: 20, replications: 1, seed: 17 },
  };
}

/** The design with `changes` to its frame plan (`{ connection?, scheduling?, voice?, charts? }`), the rest kept. */
export function withFrame(design, changes = {}) {
  const current = frameOf(design);
  const frame = { ...AS_FOUND, ...Object.fromEntries(Object.entries(current).filter(([, value]) => value)), ...changes };
  return { ...structuredClone(design), ...designParts(frame) };
}

/** The docking system as the student finds it. */
export function startingDesign() {
  return { ...blankModel(), title: 'Stargazer · Last Light', ...designParts(AS_FOUND) };
}

const typeOf = (design, id) => design?.types?.find(type => type.id === id);
const ticksOf = (design, type) => typeOf(design, type)?.handlers?.[0]?.outcomes?.[0]?.durationMs;
const sampling = (design, id) => Object.entries(listener(id).ticks).find(([, ticks]) => ticks === ticksOf(design, listener(id).type))?.[0] ?? null;

/** How the position reaches the listeners, or null when the design connects them some other way. */
export function connectionOf(design) {
  const instances = design?.connectorInstances ?? [];
  const delivers = instances.filter(item => item.type === 'PositionFeed')
    .flatMap(item => item.attachments.filter(part => part.role === 'deliver').map(part => part.endpoint.split('.')[0])).sort();
  const calls = (design?.connections ?? []).filter(link => link.mode === 'call' && link.from.startsWith('tracker.'))
    .map(link => link.to.split('.')[0]).sort();
  const docked = instances.some(item => item.type === 'PodAirCall'
    && item.attachments.some(part => part.role === 'caller' && part.endpoint === 'docking.ask')
    && item.attachments.some(part => part.role === 'callee' && part.endpoint === 'podAir.report'));
  const same = (left, right) => left.join() === [...right].sort().join();
  if (docked && !delivers.length && same(calls, CALLED_BY_TRACKER)) return 'called-in-turn';
  if (calls.length) return null;
  if (!docked && same(delivers, subscribers('all-subscribe'))) return 'all-subscribe';
  if (docked && same(delivers, subscribers('call-for-pod-air'))) return 'call-for-pod-air';
  return null;
}

/** The design's frame plan: its connection, the processor's scheduling, and what runs sampled. */
export function frameOf(design) {
  const processor = design?.hosts?.find(host => host.id === PROCESSOR);
  return {
    connection: connectionOf(design),
    scheduling: processor ? processor.scheduling ?? 'arrival' : null,
    voice: sampling(design, 'voice'),
    charts: sampling(design, 'charts'),
  };
}

/** The designs Last Light recognises, in the order of its quality impact table. */
const named = (id, frame) => Object.freeze({ id, frame: Object.freeze(frame), build: design => withFrame(design, frame) });
const urgentFirst = { connection: 'call-for-pod-air', scheduling: 'deadline' };
export const options = Object.freeze([
  named('as-found', AS_FOUND),
  named('all-subscribe', { connection: 'all-subscribe', scheduling: 'deadline', voice: 'sampled', charts: 'sampled' }),
  named('call-both-full', { ...urgentFirst, voice: 'full', charts: 'full' }),
  named('call-voice-full', { ...urgentFirst, voice: 'full', charts: 'sampled' }),
  named('call-charts-full', { ...urgentFirst, voice: 'sampled', charts: 'full' }),
  named('call-both-sampled', { ...urgentFirst, voice: 'sampled', charts: 'sampled' }),
]);

const optionFor = ({ connection, voice, charts }) => {
  if (connection === 'called-in-turn') return 'as-found';
  if (connection === 'all-subscribe') return 'all-subscribe';
  return { 'full/full': 'call-both-full', 'full/sampled': 'call-voice-full', 'sampled/full': 'call-charts-full', 'sampled/sampled': 'call-both-sampled' }[voice + '/' + charts];
};

/** The design with the crew's reports and experiment, whatever the student did to them. */
export function normalize(design) {
  const { workloads, experiment } = startingDesign();
  return { ...design, workloads, experiment };
}

const sameJson = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const hostKey = ({ id, slots }) => id + ':' + slots;
const instanceKey = ({ id, type, host }) => [id, type, host].join(':');
const workloadKey = ({ id, target, completion, startMs, schedule }) => [id, target, completion, startMs, schedule].join(':');
const timesKey = ({ id, deadlineMs, priority }) => [id, deadlineMs, priority].join(':');
const fixedDesign = startingDesign();

// Each part the exercise holds fixed: whether a design keeps it, and the sentence that names it when it does not.
const fixedParts = [
  {
    keeps: design => sameJson((design.hosts ?? []).map(hostKey).sort(), fixedDesign.hosts.map(hostKey).sort()),
    sentence: 'Last Light keeps its two computers as they are: the pods’ computer with four lanes and one processor with one lane.',
  },
  {
    keeps: design => sameJson((design.instances ?? []).map(instanceKey).sort(), fixedDesign.instances.map(instanceKey).sort()),
    sentence: 'Last Light keeps every component where it runs: the tracker and docking on the pods’ computer, the four jobs on the processor.',
  },
  {
    keeps: design => ['crewAir', 'podAir'].every(id => ticksOf(design, listener(id).type) === listener(id).ticks.full),
    sentence: 'Last Light keeps crew air’s and pod air’s service times as Mara measured them: 2 ticks each.',
  },
  {
    keeps: design => ['voice', 'charts'].every(id => sampling(design, id)),
    sentence: 'Last Light keeps the voice channel at 3 ticks in full or 1 sampled, and the charts at 4 ticks in full or 2 sampled.',
  },
  {
    keeps: design => sameJson((design.workloads ?? []).map(workloadKey), fixedDesign.workloads.map(workloadKey)),
    sentence: 'Last Light keeps the four reports as they reach the processor, crew air’s report first and pod air’s last, all at tick 0.',
  },
  {
    keeps: design => sameJson((design.workloads ?? []).map(timesKey), fixedDesign.workloads.map(timesKey)),
    sentence: 'Last Light keeps each job’s deadlines and priority as the crew set them.',
  },
  {
    keeps: design => ['Docking', 'Tracker'].every(id => {
      const connection = connectionOf(design);
      const shape = id === 'Docking' ? typeOf(fixedDesign, id) : connection && trackerType(connection);
      return shape && sameJson(typeOf(design, id), shape);
    }),
    sentence: 'Last Light keeps the tracker and docking as they are. To change how the position reaches the jobs, choose a connection in the coach panel.',
  },
  {
    keeps: design => connectionOf(design) !== null,
    sentence: 'Last Light reaches each job in one of three ways: the tracker calls it, the tracker’s publication delivers it, or, for pod air, docking calls it. Choose a connection in the coach panel.',
  },
  {
    keeps: design => SCHEDULING.includes(frameOf(design).scheduling),
    sentence: 'Last Light’s processor schedules first come, first served, by earliest deadline or by fixed priority.',
  },
];

/** Which named design a reported design is; a design that changes a part the exercise holds fixed is none. */
export function recognise(design) {
  if (!design || typeof design !== 'object') return { optionId: null, fixedPart: fixedParts[0].sentence };
  const broken = fixedParts.find(part => !part.keeps(design));
  if (broken) return { optionId: null, fixedPart: broken.sentence };
  return { optionId: optionFor(frameOf(design)) };
}

/** Whether docking learns that pod air acted: the Studio's style check of the claim that docking calls pod air. */
export function dockingKnows(design) {
  return evaluateStyleClaim(design, claim('call-return', { caller: ['docking'], callee: ['podAir'] })).length === 0;
}

/** The design with a fifth listener, the bridge display, added the way the design adds listeners. */
export function withBridgeDisplay(design) {
  const added = structuredClone(design);
  added.types.push(behavior('BridgeDisplay', { report: 'Position' }, { done: 'Done' }, [when('report', ['done'], { durationMs: 1 })]));
  added.instances.push(member('bridgeDisplay', 'BridgeDisplay', PROCESSOR));
  if (connectionOf(design) === 'called-in-turn') {
    const tracker = typeOf(added, 'Tracker');
    tracker.outputs.push({ id: 'bridgeDisplay', event: 'Position' });
    tracker.handlers[0].outcomes[0].emit.push('bridgeDisplay');
    added.connections.push(leg('call-bridgeDisplay', 'tracker.bridgeDisplay', 'bridgeDisplay.report', 'call'));
  } else {
    added.connectorInstances.find(item => item.id === FEED).attachments.push({ role: 'deliver', endpoint: 'bridgeDisplay.report' });
  }
  return added;
}

/** The components that existed before and change when the bridge display is added: their record or their type. */
export function bridgeDisplayEdits(design) {
  const after = withBridgeDisplay(design);
  return design.instances.filter(instance => {
    const later = after.instances.find(item => item.id === instance.id);
    return !sameJson(instance, later) || !sameJson(typeOf(design, instance.type), typeOf(after, later.type));
  }).map(instance => instance.id);
}

/** Kite's patch: pod air made a subscriber like the others, so docking no longer calls it and waits for its reply. */
export function kitePatch(design) {
  return { design: withFrame(design, { connection: 'all-subscribe' }) };
}

/**
 * Every design that can reach Guard, with its coach controls: a frame plan that meets the card, under either
 * scheduling that serves it.
 */
export function guardedDesigns() {
  return options.filter(option => option.id.startsWith('call-') && option.id !== 'call-both-full')
    .flatMap(option => ['deadline', 'priority'].map(scheduling => withFrame(option.build(startingDesign()), { scheduling })))
    .map(design => ({ design, controls: frameOf(design) }));
}

/** The coach's controls, each read from the design and applied to it. */
export const controlIds = Object.freeze(['connection', 'scheduling', 'voice', 'charts']);
export const controlChoices = Object.freeze({ connection: CONNECTIONS, scheduling: SCHEDULING, voice: SAMPLING, charts: SAMPLING });
