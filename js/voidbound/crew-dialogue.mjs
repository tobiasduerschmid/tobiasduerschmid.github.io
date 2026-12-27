import { engineer, captain, pilot, missions } from './voyage.mjs';

function speaker({ name, role, portrait }, intro, turns) {
  return { id: portrait, name, role, cast: 'flight-crew', voice: 'text-only', intro, turns };
}

// Pin the exact words that establish a constraint, leaving the surrounding context in the transcript.
function evidence(quote, context) {
  return { evidence: quote, reply: quote + ' ' + context };
}

const deadAir = [
  speaker(engineer, 'The spare came on during yesterday’s drill. I need to know what was different this time.', [
    {
      id: 'outage', kind: 'Open', label: 'What went dark during the jump?',
      ...evidence('Both instances stopped when rail A tripped. Rail B stayed live.',
        'The other host runs on B. We could deploy a copy of the service there.'),
    },
    {
      id: 'drill', kind: 'Probe', label: 'How did you test the spare yesterday?',
      reply: 'I stopped the primary process. A second process took over. We never tested what happens when their shared power supply fails.',
    },
    {
      id: 'wiring', kind: 'Confirm', requires: ['deck'], lead: 'Check the power feeds behind the two dark displays.',
      label: 'Minho saw two displays go blank. What do the two controllers share?',
      ...evidence('Both copies run on the host fed by rail A. An independent host is running on B.',
        'They run the same controller software.'),
    },
  ]),
  speaker(captain, 'Twenty-four people are breathing from the reserve. I’ve shut the cabin doors to keep the pressure up.', [
    {
      id: 'deck', kind: 'Open', label: 'What did you see on the cabin deck?',
      reply: 'Both oxygen displays went blank together. The corridor lamps were still burning. Mara can trace the circuits back to the rails.',
    },
    {
      id: 'air-need', kind: 'Probe', requires: [['outage', 'wiring']], lead: 'Ask what the crew needs during a power cut.',
      label: 'If one rail fails again, what must still work?',
      ...evidence('At least one oxygen controller must stay on when either rail fails.',
        'One can serve all 24 of us. We can’t wait for a manual restart.'),
    },
    {
      id: 'budget', kind: 'React', requires: ['air-need'], label: 'Running a spare costs power. What can we give up?',
      reply: 'Cut the lights in the observation gallery. Leave the floor strips on. That corridor is the shortest way to the infirmary.',
    },
  ]),
];

const signal = [
  speaker(captain, 'For a moment the clouds parted. I could see a line like a coast. Sophia needs the scan to tell us if that’s water.', [
    {
      id: 'beacon', kind: 'Open', label: 'Walk me through the last beacon pulse.',
      ...evidence('Decoding takes 3 ticks and must finish by tick 6.',
        'The coordinator waited for the archive to reply. By the time we decoded the pulse, the antenna had turned away.'),
    },
    {
      id: 'clock', kind: 'Probe', label: 'When does the clock start?',
      reply: 'The antenna marks tick zero when the pulse arrives. A tick is one beat of the processor clock. Every job is ready at that instant.',
    },
    {
      id: 'deadline', kind: 'Confirm', requires: ['queue'], lead: 'Check the deadline for the beacon against the queue.',
      label: 'Mara has one processor. When do you need the decoded pulse?',
      ...evidence('I need the result by tick 6. Decoding occupies the processor for 3 ticks.',
        'Starting the job by then is too late. We need the result to aim the antenna for the next packet.'),
    },
  ]),
  speaker(engineer, 'The last processor is doing three jobs. Once it starts one, it has to finish before it can switch.', [
    {
      id: 'queue', kind: 'Open', label: 'What was running when the antenna turned?',
      reply: 'The archive held the processor for 4 ticks. The beacon was waiting behind it. Minho knows exactly when the antenna loses the signal.',
    },
    {
      id: 'timings', kind: 'Probe', requires: [['beacon', 'deadline']], lead: 'Find out how much time the other jobs can wait.',
      label: 'What are the air and archive deadlines?',
      ...evidence('Air takes 2 ticks and is due by tick 3. The archive takes 4 and is due by tick 10.',
        'Both deadlines start at the same tick zero as the beacon.'),
    },
    {
      id: 'archive', kind: 'React', requires: ['timings'], label: 'What would we lose if we skipped the archive?',
      reply: 'Our first clean image of the surface. If the next scan overwrites the buffer, we’ll never get to compare the two.',
    },
  ]),
];

const doubleEcho = [
  speaker(pilot, 'Four researchers in each pod. Sophia’s team will sample the coast. The other team gets the lake. So why does the hangar have three launches queued?', [
    {
      id: 'orders', kind: 'Open', label: 'Which launches did you authorize?',
      ...evidence('I sent orders 41 and 42. Both said “Launch one pod.”',
        'I want one pod for each of those orders. A third would leave our own crew without a spare.'),
    },
    {
      id: 'lost-ack', kind: 'Probe', label: 'What came back from the hangar?',
      reply: 'I got a receipt for the second launch. Nothing for the first one. I couldn’t tell whether the first order or its receipt had gone missing.',
    },
    {
      id: 'intent', kind: 'Confirm', requires: ['arrival'], lead: 'Compare the hangar log with the pilot’s intentions.',
      label: 'Mara saw three messages. How many pods did you mean to send?',
      ...evidence('Two pods. Orders 41 and 42 were separate launches with identical wording.',
        'I saw the link retry 41 when the receipt went missing.'),
    },
  ]),
  speaker(engineer, 'The receiver is intact. I pulled the message log before anyone reset the hangar computer.', [
    {
      id: 'arrival', kind: 'Open', label: 'What reached the hangar?',
      reply: 'Three messages, all with the same words. Malik can tell you how many he meant to send. I can show you the order they arrived in.',
    },
    {
      id: 'retry', kind: 'Probe', requires: [['orders', 'intent']], lead: 'Check when the first launch request reappeared.',
      label: 'In what order did those numbers arrive?',
      ...evidence('The log reads 41, 42, 41. The link can repeat an order after the bridge sends it.',
        'Retries keep the original number. The first receipt went out just as our damaged antenna cut out again.'),
    },
    {
      id: 'memory', kind: 'Confirm', requires: ['retry'], label: 'How long can a request come back?',
      reply: 'Until the flight ends. After docking we close that channel. If the hangar reboots before then, it has to recover its records.',
    },
  ]),
];

const lastLight = [
  speaker(engineer, 'Rail B is gone. One processor left. Sixteen of us aboard, eight coming through that docking collar. Everyone needs air.', [
    {
      id: 'collar', kind: 'Open', label: 'What has to happen before the pods dock?',
      ...evidence('Crew air and pod air take 2 ticks each. Both must finish by tick 4.',
        'One feeds our cabins, the other fills the docking collar. We can’t borrow air from one to cover the other.'),
    },
    {
      id: 'cut', kind: 'Probe', label: 'What happened to the air system when B failed?',
      reply: 'The computer on A is still running. Your first repair bought us this chance. Now we have to give both air services time on the processor.',
    },
    {
      id: 'air-limit', kind: 'Confirm', requires: ['voice'], lead: 'Check what a longer message would cost the air system.',
      label: 'Minho wants a voice channel. How much time does air need?',
      ...evidence('The two air jobs each need 2 ticks on the same processor, both due by tick 4.',
        'The transmission has to share that processor.'),
    },
  ]),
  speaker(captain, 'My daughter Sophia’s in the first pod. She keeps asking if I can hear her. I’d like to answer.', [
    {
      id: 'voice', kind: 'Open', label: 'What would you say if we opened a voice channel?',
      reply: '“I’m still here.” That’s all. I know that costs us time. Check with Mara before you give it to me.',
    },
    {
      id: 'window', kind: 'Probe', requires: [['collar', 'air-limit']], lead: 'Separate essential transmissions from what Minho hopes to save.',
      label: 'What do the pods need, and when does the link close?',
      ...evidence('Send coordinates by tick 7 and copy the route by tick 10. Voice and full charts are optional.',
        'The full charts could show us where to look next. The route alone lets us retrace this flight.'),
    },
    {
      id: 'sizes', kind: 'Confirm', requires: ['window'], label: 'How much time does each transmission take?',
      ...evidence('Coordinates take 1 tick, or 3 with voice. The route takes 2 ticks, or 4 with full charts.',
        'At tick 10 the survey probe slips behind the planet. Anything we haven’t copied by then gets overwritten on the next pass.'),
    },
  ]),
];

/** The old mission's crew interview at `index`, or null for a mission the old voyage never had. */
export function crewScenario(index) {
  const mission = missions[index];
  if (!mission) return null;
  const stakeholders = [deadAir, signal, doubleEcho, lastLight][index];
  const goals = stakeholders.map(person => ({
    id: person.id,
    label: person.name,
    requires: [person.turns.filter(turn => turn.evidence).map(turn => turn.id)],
    feedback: 'Pin a constraint from ' + person.name + '.',
  }));
  return { id: 'voidbound-' + index, title: mission.title, brief: mission.objective, stakeholders, goals };
}
