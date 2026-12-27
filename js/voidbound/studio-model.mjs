import { behavior, device, leg, member, offer, when } from '../architecture-studio/example-constructors.mjs';
import { blankModel } from '../architecture-studio/model.mjs';

export const queueJobs = Object.freeze({
  archive: Object.freeze({ name: 'Archive', duration: 4, deadline: 10 }),
  beacon: Object.freeze({ name: 'Beacon', duration: 3, deadline: 6 }),
  air: Object.freeze({ name: 'Crew air', duration: 2, deadline: 3 }),
});

/** Each additional transmission costs two ticks. */
export function rescueJobs({ voice, charts }) {
  return {
    air: { name: 'Crew air', duration: 2, deadline: 4 },
    signal: { name: voice === 'full' ? 'Voice message' : 'Coordinates', duration: voice === 'full' ? 3 : 1, deadline: 7 },
    guests: { name: 'Pod air', duration: 2, deadline: 4 },
    archive: { name: charts === 'full' ? 'Full charts' : 'Route only', duration: charts === 'full' ? 4 : 2, deadline: 10 },
  };
}

function controllers({ replication, placement }) {
  const services = [member('primary', 'Controller', 'RailA')];
  if (replication !== 'single') {
    services.push(member('backup', 'Controller', placement === 'isolated' ? 'RailB' : 'RailA'));
  }
  return services;
}

function airSystem(plan) {
  const services = controllers(plan);
  // Studio dispatches to one available service. A queued fan-out reaches every connected service.
  const probe = plan.replication === 'replicated' ? 'dispatch' : 'queue';
  return {
    hosts: [device('Reserve'), device('RailA'), device('RailB')],
    types: [
      behavior('AirMonitor', { sample: 'Clock', confirm: 'Reading' }, { check: 'Probe', ready: 'Status' },
        [when('sample', ['check']), when('confirm', ['ready'])]),
      behavior('Controller', { probe: 'Probe' }, { result: 'Reading' }, [when('probe', ['result'], { durationMs: 1 })]),
    ],
    instances: [member('monitor', 'AirMonitor', 'Reserve'), ...services],
    connections: services.flatMap(({ id }) => [
      leg(id + 'Probe', 'monitor.check', id + '.probe', probe),
      leg(id + 'Reading', id + '.result', 'monitor.confirm'),
    ]),
    workloads: [{
      ...offer('airCheck', 'monitor.sample', 'monitor.ready', 0, 2),
      observations: [{ id: 'readings', output: 'monitor.ready' }],
    }],
  };
}

// Jobs are declared in arrival order. A synchronous archive call runs before
// the scheduler can release queued work, even under deadline scheduling.
function releaseOrder({ scheduling, communication }, jobs) {
  const order = Object.keys(jobs);
  if (scheduling === 'deadline') order.sort((left, right) => jobs[left].deadline - jobs[right].deadline);
  if (communication === 'blocking') return ['archive', ...order.filter(id => id !== 'archive')];
  return order;
}

function burstWorkload(order, jobs) {
  const observations = order.map(id => ({ id, output: id + '.done', deadlineMs: jobs[id].deadline }));
  return {
    ...offer('burst', 'scheduler.start', order.at(-1) + '.done', 0, jobs.archive.deadline),
    observations,
    // A timely final output alone can hide a missed intermediate deadline.
    assertions: observations.map(({ output, deadlineMs }) => ({ output, count: 1, withinMs: deadlineMs })),
  };
}

function schedule(plan, jobs, processor) {
  const order = releaseOrder(plan, jobs);
  const typeOf = id => jobs[id].name.replaceAll(' ', '');
  const scheduler = plan.scheduling === 'deadline' ? 'EarliestDeadline' : 'ArrivalOrder';
  const outputs = Object.fromEntries(order.map(id => [id, 'Task']));
  const protocol = id => id === 'archive' && plan.communication === 'blocking' ? 'call' : 'queue';
  return {
    hosts: [device(processor, 1)],
    types: [
      behavior(scheduler, { start: 'Burst' }, outputs, [when('start', order)]),
      ...order.map(id => behavior(typeOf(id), { start: 'Task' }, { done: 'Completion' },
        [when('start', ['done'], { durationMs: jobs[id].duration })])),
    ],
    instances: [member('scheduler', scheduler, processor), ...order.map(id => member(id, typeOf(id), processor))],
    connections: order.map(id => leg(id + 'Request', 'scheduler.' + id, id + '.start', protocol(id))),
    workloads: [burstWorkload(order, jobs)],
  };
}

function rescueSchedule(plan, air) {
  const survivingHost = controllers(air).find(service => service.host !== 'RailB').host;
  return schedule(plan, rescueJobs(plan), survivingHost);
}

function launchFilter({ key, history }) {
  const numbers = [41, 42];
  // Both orders have identical text, so either text-based policy keeps only one distinct record.
  const textState = history === 'all' ? 'SeenFlightText' : 'SeenText';
  const record = number => key === 'number' ? 'Seen' + number : textState;
  const states = ['Empty', ...new Set(numbers.map(record))];
  if (key === 'number' && history === 'all') states.push('SeenBoth');
  const handlers = states.flatMap(state => numbers.map(number => {
    const duplicate = state === 'SeenBoth' || state === record(number);
    let nextState = record(number);
    if (duplicate) nextState = state;
    else if (state !== 'Empty' && history === 'all') nextState = 'SeenBoth';
    return when('request', duplicate ? [] : ['forward'], {
      state, nextState, requestClass: 'Order' + number, durationMs: 1,
    });
  }));
  return behavior('OrderFilter', { request: 'Order' }, { forward: 'Order' }, handlers, states);
}

function hangar(plan) {
  const sender = plan.location === 'sender';
  // A late duplicate could still be on its way to the bay when the experiment ends.
  const outputs = sender ? ['bay.sent'] : ['bay.sent', 'filter.forward'];
  return {
    hosts: [device('Bridge'), device('Hangar')],
    types: [
      launchFilter(plan),
      behavior('RadioLink', { deliver: 'Order' }, { delivery: 'Order' }, [when('deliver', ['delivery'])]),
      behavior('Launcher', { fire: 'Order' }, { sent: 'Pod' }, [when('fire', ['sent'])]),
    ],
    instances: [member('filter', 'OrderFilter', sender ? 'Bridge' : 'Hangar'),
      member('radio', 'RadioLink', 'Bridge'), member('bay', 'Launcher', 'Hangar')],
    connections: sender
      ? [leg('submit', 'filter.forward', 'radio.deliver'), leg('command', 'radio.delivery', 'bay.fire')]
      : [leg('command', 'radio.delivery', 'filter.request'), leg('accepted', 'filter.forward', 'bay.fire')],
    // Replay the recorded traffic from within the link, downstream of any sender filter.
    workloads: [41, 42, 41].map((number, index) => ({
      ...offer(index === 2 ? 'retry41' : 'request' + number, 'radio.deliver', 'radio.delivery', 2 * index, 2, 'Order' + number),
      assertions: outputs.map(output => ({ output, count: index === 2 ? 0 : 1 })),
    })),
  };
}

const cases = [
  {
    build: airSystem,
    scope: 'Each rail is a host. The monitor accepts repeated readings on reserve power. Studio counts replies with both rails up and checks reachability after each outage. Failover time remains unmeasured.',
    scenario: {
      id: 'air', title: 'Keep air flowing for 24 people', quality: 'Availability',
      source: 'Power distribution', stimulus: 'One power rail fails.',
      environment: 'After the jump, with the monitor on reserve power.', artifact: 'Oxygen controllers',
      response: 'Keep a controller available to answer the monitor.',
      measure: 'At least one controller remains reachable after either single rail failure.',
    },
  },
  {
    build: plan => schedule(plan, queueJobs, 'ShipProcessor'),
    scope: 'One processor serves a fixed burst. A blocking archive call delays requests the scheduler has yet to release. The starter scheduler takes zero time. One tick equals one simulated millisecond.',
    scenario: {
      id: 'beacon', title: 'Decode the survey beacon while keeping air flowing', quality: 'Performance',
      source: 'Ship systems', stimulus: 'The archive, survey beacon and air check all request service at tick zero.',
      environment: 'One processor completes one job at a time.', artifact: 'Job queue',
      response: 'Decode the survey probe’s scan before the antenna turns away and meet both shipboard deadlines.',
      measure: 'Finish crew air by tick 3, beacon by tick 6 and archive by tick 10.',
    },
  },
  {
    build: hangar,
    scope: 'Studio replays three deliveries after the sender and counts launches per delivery. This tests duplicate handling during one flight. Restart recovery needs a separate test.',
    scenario: {
      id: 'pods', title: 'Launch two survey pods', quality: 'Reliability',
      source: 'Bridge', stimulus: 'A lost reply leads to delivery of orders 41, 42, then 41 again.',
      environment: 'Both orders carry the same command text.', artifact: 'Hangar launch controller',
      response: 'Launch one pod for the coast and one for the inland lake. Ignore the retry.',
      measure: 'One launch for 41, one for 42 and zero for the repeated 41.',
    },
  },
  {
    build: rescueSchedule,
    scope: 'Studio runs one burst on rail A after rail B fails. One tick equals one simulated millisecond. Crew air feeds the cabins. Pod air fills the docking collar. Guidance takes one tick for coordinates or three with voice. The archive takes two ticks for the route or four with full charts.',
    scenario: {
      id: 'rescue', title: 'Guide both pods back before the blackout', quality: 'Performance',
      source: 'Survey pods', stimulus: 'Both pods approach as rail B fails.',
      environment: 'One processor has ten ticks before the survey probe passes behind the planet.', artifact: 'Docking queue',
      response: 'Supply air to the 16 aboard and the eight in the pods, send docking coordinates and save the route from the probe.',
      measure: 'Finish both air jobs by tick 4, guidance by tick 7 and the archive by tick 10.',
    },
  },
];

/** A fresh Studio design for a zero-based mission. The final mission uses the deployed air plan. */
export function missionDesign(index, plan, air) {
  const { build, scenario } = cases[index];
  return {
    ...blankModel(),
    title: 'Stargazer · ' + scenario.title,
    experiment: { horizonMs: 20, replications: 1, seed: 17 },
    ...build(plan, air),
    review: { scenarios: [{ ...scenario, metric: 'manual' }] },
  };
}

export function modelScope(index) {
  return cases[index].scope;
}
