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


// The old four missions' bridge scenes: station, readings, speaker, recorded line and recap. Each exercise stands
// at a mission's index (exercise-registry.mjs) and keeps its station and readings; an exercise with a bridge scene of
// its own replaces the line and the recap (game.mjs sceneAt). `lesson` and `log` name the drills in the ship log,
// `initial` is the docking drill's starting plan (drills.mjs), and the crew interviews read `title` and `objective`
// (crew-dialogue.mjs). Readings are snapshots at story beats.
export const missions = [
  {
    title: 'Dead Air', station: 'air', speaker: engineer,
    status: { oxygen: 38, power: 72, hull: 86 },
    objective: 'Restore life support',
    recap: 'A fragment hit us as we came out of the jump. We lost the main antenna, and a damaged power line tripped a breaker. Our survey buoy is looking for liquid water below. All 24 of us are on reserve air.',
    dialogue: 'We made it to another star. Then the cabin air stopped moving. We’ve got 24 people breathing reserve air.',
    lesson: 'Replication and fault isolation',
    log: 'The replica survived a host failure because it ran in a different failure domain. A shared software bug can still take down both instances.',
  },
  {
    title: 'The Signal', station: 'radio', speaker: captain,
    status: { oxygen: 94, power: 68, hull: 86 },
    objective: 'Decode the survey beacon',
    recap: 'The fans are running. The buoy has a new scan, but our short-range antenna keeps losing the signal. Sophia needs the scan to tell whether the shape below the clouds is a coastline.',
    dialogue: 'Air’s flowing again. Hear that beacon? Our survey buoy has a new scan of the planet. The archive is tying up the processor, and life support needs it too.',
    lesson: 'Asynchronous messaging and scheduling',
    log: 'Queuing released the coordinator. Deadline priority let urgent work run first. At sustained high load, this policy could starve the archive.',
  },
  {
    title: 'Double Echo', station: 'command', speaker: pilot,
    status: { oxygen: 96, power: 59, hull: 82 },
    objective: 'Launch two survey pods',
    recap: 'The scan suggests a coast and an inland lake. Sophia wants a sample from each. Malik stopped the countdown when two launch orders turned into three messages.',
    dialogue: 'Sophia wants samples from the coast and the lake. Eight researchers, two pods. I sent two launch orders over the damaged link. The hangar heard three. I stopped the countdown.',
    lesson: 'Idempotent receiver',
    log: 'The hangar recorded both request numbers and ignored the retry. This uses more memory. A restart would also need to preserve those records.',
  },
  {
    title: 'Last Light', station: 'command', speaker: engineer,
    status: { oxygen: 78, power: 42, hull: 76 },
    objective: 'Dock both survey pods',
    recap: 'Both teams have their samples. Sixteen of us are aboard and eight are flying back in two pods. Rail B just failed, and the buoy is about to pass behind the planet.',
    dialogue: 'Both pods are inbound. Rail B just blew. Keep the air running, guide the teams in and copy the route before the buoy slips behind the planet.',
    initial: { scheduling: 'arrival', voice: 'full', charts: 'full' },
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
