export const engineer = { name: 'Mara Chawla', role: 'Chief Engineer', portrait: 'engineer' };
export const captain = { name: 'Minho Ko', role: 'Captain', portrait: 'captain' };
export const pilot = { name: 'Malik Wright', role: 'Pilot', portrait: 'pilot' };
export const astrophysicist = { name: 'Sophia Ko', role: 'Astrophysicist', portrait: 'sophia' };

export const stations = {
  air: {
    name: 'Life Support',
    recording: 'Sophia’s sample kit',
    message: '“Two empty bottles. I’ve carried them all the way from Earth. If we find water, I want samples from two different places.”',
  },
  command: {
    name: 'Command',
    recording: 'Departure clearance',
    message: '“Stargazer, Earth Control. You’re clear to leave orbit. Everyone down here is counting with you.”',
  },
  radio: {
    name: 'Communications',
    recording: 'Open channel',
    message: '“Dad, remember teaching me to count the seconds between lightning and thunder? I wonder what a storm sounds like under another sun.”',
    date: 'Recorded before departure',
  },
};

const scheduling = {
  id: 'scheduling', label: 'Queue discipline',
  options: { arrival: 'Arrival order', deadline: 'Earliest deadline first' },
};

// Readings are snapshots at story beats. A failed trial never consumes ship resources.
// The ship log recaps only what the crew has learned so far, including after a skipped scene.
export const missions = [
  {
    title: 'Dead Air', station: 'air', speaker: engineer,
    status: { oxygen: 38, power: 72, hull: 86 },
    objective: 'Restore life support',
    recap: 'The jump tripped a breaker, and a stream of rock took out our antenna. We released a survey buoy to look for liquid water on the world below. Now all 24 of us are on reserve air.',
    dialogue: 'We made it to another star. Then both oxygen controllers went dark. We’ve got 24 people breathing reserve air.',
    task: 'Design the air service',
    briefing: 'The monitor needs a reading after either power rail fails. With failover it asks one service instance at a time. With active replicas it asks both. The probe only reads data, so a second reply is safe.',
    choices: [
      { id: 'replication', label: 'Service redundancy', options: { single: 'Single instance', replicated: 'Replica with failover', active: 'Active replicas' } },
      { id: 'placement', label: 'Deployment of the replica', options: { together: 'Same host', isolated: 'Independent host' },
        when: plan => plan.replication !== 'single' },
    ],
    initial: { replication: 'replicated', placement: 'together' },
    hint: 'A replica is another running copy. Failover lets the monitor switch to it. With active replicas, both answer each probe. If the host on rail A shuts down, which instances can still answer the monitor?',
    lesson: 'Replication and fault isolation',
    log: 'The replica survived a host failure because it ran in a different failure domain. A shared software bug can still take down both instances.',
  },
  {
    title: 'The Signal', station: 'radio', speaker: captain,
    status: { oxygen: 94, power: 68, hull: 86 },
    objective: 'Decode the survey beacon',
    recap: 'The fans are running. The buoy has a new scan, but our damaged antenna keeps losing the signal. Sophia needs the scan to tell whether the shape below the clouds is a coastline.',
    dialogue: 'Air’s flowing again. Hear that beacon? Our survey buoy has a new scan of the planet. The archive is tying up the processor, and life support needs it too.',
    task: 'Decouple the archive',
    briefing: 'Three requests arrive together, archive first. A blocking call holds the coordinator until the archive replies. Queued messages let the scheduler choose among all three requests.',
    choices: [
      { id: 'communication', label: 'Archive communication', options: { blocking: 'Blocking call', async: 'Asynchronous queue' } },
      scheduling,
    ],
    initial: { communication: 'blocking', scheduling: 'arrival' },
    hint: 'When can the coordinator actually release the air check? A scheduling rule can only prioritize work it has received. A tick is one unit of simulated time.',
    lesson: 'Asynchronous messaging and scheduling',
    log: 'Queuing released the coordinator. Deadline priority let urgent work run first. At sustained high load, this policy could starve the archive.',
  },
  {
    title: 'Double Echo', station: 'command', speaker: pilot,
    status: { oxygen: 96, power: 59, hull: 82 },
    objective: 'Launch two survey pods',
    recap: 'The scan suggests a coast and an inland lake. Sophia wants a sample from each. Malik stopped the countdown when two launch orders turned into three messages.',
    dialogue: 'Sophia wants samples from the coast and the lake. Eight researchers, two pods. I sent two launch orders over the damaged link. The hangar heard three. I stopped the countdown.',
    task: 'Prevent duplicate launches',
    briefing: 'The link can redeliver a request after it leaves the bridge. Decide where to filter duplicates, how to identify an order and how long to remember it.',
    choices: [
      { id: 'location', label: 'Duplicate detection', options: { sender: 'Bridge sender', receiver: 'Hangar receiver' } },
      { id: 'key', label: 'Recognize repeats by', options: { payload: 'Command text', number: 'Request number' } },
      { id: 'history', label: 'Keep a record of', options: { last: 'Last request', all: 'All requests this flight' } },
    ],
    initial: { location: 'sender', key: 'payload', history: 'last' },
    hint: 'The link repeats 41 after delivering 42. Which component sees every delivery? Can it tell a new order from an old one when 41 returns? Both original orders have the same text.',
    lesson: 'Idempotent receiver',
    log: 'The hangar recorded both request numbers and ignored the retry. This uses more memory. A restart would also need to preserve those records.',
  },
  {
    title: 'Last Light', station: 'command', speaker: engineer,
    status: { oxygen: 78, power: 42, hull: 76 },
    objective: 'Dock both survey pods',
    recap: 'Both teams have their samples. Sixteen of us are aboard and eight are flying back in two pods. Rail B just failed, and the buoy is about to pass behind the planet.',
    dialogue: 'Both pods are inbound. Rail B just blew. Keep the air running, guide the teams in and copy the route before the buoy slips behind the planet.',
    task: 'Design for overload',
    briefing: 'One processor on the surviving host must handle both air services, guidance and the archive. Set a scheduling policy and decide which features each service can shed under load.',
    choices: [
      scheduling,
      { id: 'voice', label: 'Guidance service', options: { full: 'Coordinates and voice', short: 'Coordinates only' } },
      { id: 'charts', label: 'Archive service', options: { full: 'Full charts', short: 'Route only' } },
    ],
    initial: { scheduling: 'arrival', voice: 'full', charts: 'full' },
    hint: 'The work arrives together in the order crew air, guidance, pod air and archive. Would changing the queue discipline alone fit the processor budget? Which features are optional?',
    lesson: 'Graceful degradation',
    log: 'Both teams got their coordinates and the archive saved the route. Cutting optional work kept the air flowing through docking.',
  },
];

export function ending(plan, recovered) {
  const voice = plan.voice === 'full';
  const charts = plan.charts === 'full';
  const result = {
    clip: 'harbor',
    title: 'A Second Reading',
    dialogue: 'All 24 aboard. With three ticks to spare, we ran the scan again. It matches both samples. Liquid water on the surface. Now we need to find out what’s in that air.',
  };
  if (voice) {
    result.clip = 'voices';
    result.title = 'First Rain';
    result.dialogue = 'All 24 aboard. Both samples confirm liquid water. You kept the channel open, so I heard Sophia say, “Listen.” That tapping on the roof of her pod was rain.';
  }
  if (charts) {
    result.clip = 'home';
    result.title = 'Another Blue World';
    result.dialogue = 'All 24 aboard. Both samples confirm liquid water. Look at the charts you saved. See that blue dot by the next star? We have a second world to explore.';
  }
  return {
    ...result, speaker: captain, objective: 'Review your voyage',
    status: { oxygen: 92, power: voice || charts ? 33 : 35, hull: 76 },
    reunion: recovered === Object.keys(stations).length
      ? 'Minho meets Sophia at the hatch. The two bottles she brought from Earth are full.'
      : 'Recover all three bridge recordings to meet Sophia and Minho at the hatch.',
  };
}
