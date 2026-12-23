import { captain, engineer, pilot } from './voyage.mjs';

// The same lines feed the recording session, timed captions and silent reading.
// A pause belongs to the incoming line and is measured in seconds.
export const speakers = {
  hana: 'Dr. Sophia Ko · Astrophysicist', tower: 'Earth Control', captain: 'Captain ' + captain.name,
  engineer: engineer.name + ' · Chief engineer', pilot: pilot.name + ' · Pilot', kite: 'Kite · Coding agent',
};

function line(person, words, pause = 0) {
  return { person, words, pause };
}

// Sophia tells what the picture cannot show. Nobody is on camera for it.
function narration(words, pause = 0) {
  return { ...line('hana', words, pause), narration: true };
}

// Place and title are only heard, from a screen reader, before the shot begins.
// They tell nobody more than the crew knows at that moment.
export const prologue = [
  {
    id: 'lost', scene: 'lost', location: 'A hill on Earth  /  One night, years ago', title: 'A star that counts',
    // Group sizes of the star's dims. See count.mjs.
    count: [2, 3, 5, 7, 11],
    lines: [
      narration('I was a kid during the one night that changed our world forever.'),
      narration('During that night, I gazed at the stars and noticed that one star kept dimming and brightening over and over again.', .3),
      narration('But even more interesting, the dimming had patterns.', .35),
      narration('The star dims twice and then stays bright for a while.', .15),
      narration('Then it dims three times, then five, then seven, then eleven.', .3),
      narration('All of them are prime numbers.', .5),
      narration('The star counts primes until 157 and then starts again at two.', .15),
    ],
  },
  {
    id: 'shipyard', scene: 'yard', location: 'From Earth to the Moon  /  The years after that night', title: 'So we built a ship',
    lines: [
      narration('Nothing in nature produces the primes in order.'),
      narration('So the whole world asked who was counting. I became an astrophysicist to find out!', .3),
      narration('Telescopes told us that something enormously large opens and closes in front of that star.', .4),
      narration('Curious and also scared by who might be able to dim a star, we built an interstellar ship to go and look.', .4),
      narration('We assembled her on the lunar base and named her the Stargazer.', .15),
    ],
  },
  {
    id: 'preface', scene: 'departure', location: 'Earth orbit  /  Launch day', title: 'One last sunrise',
    lines: [
      narration('Our captain, my father, Minho, is concerned that there might be danger waiting for us near the star.'),
      narration('Malik, our pilot, believes God has shown us where we can find paradise.', .2),
      narration('Mara, our chief engineer, thinks there are advanced aliens who are curious to meet other intelligent lifeforms.', .3),
      narration('And all of this would not be possible without you, our software architect.', .4),
      narration('Your software controls the ship that is the only barrier between us and outer space.', .2),
      line('engineer', 'Hey, look at this sunrise over Earth. Isn’t it beautiful from space?', .6),
    ],
  },
  {
    id: 'distress', scene: 'signal', location: 'Stargazer  /  Captain’s console', title: 'Private channel',
    lines: [
      line('pilot', 'Captain, your daughter’s on the private channel.'),
      line('hana', 'Watching this star for half my life has not brought me closer to an answer. What might be waiting for us there?', .9),
    ],
  },
  {
    id: 'crossing', scene: 'jump', location: 'Stargazer  /  First interstellar jump', title: 'Twelve seconds',
    lines: [
      line('captain', 'Let’s go and find out.'),
      line('captain', 'All hands, brace for the jump. Malik, take us to the Prime Star. A quarter light-year out. No closer.', 1.05),
      line('pilot', 'Twelve light-years in twelve seconds. Jumping now.', .715),
      line('pilot', 'Ten seconds. Eleven. Twelve.', 9.65),
      line('pilot', 'Captain, a rock just hit our ship!', .36),
    ],
  },
  {
    id: 'arrival-dark', scene: 'bridge', location: 'Stargazer  /  Bridge', title: 'Out of the jump',
    // The ship arrives mid-count. Sophia knows which prime comes next.
    count: [7, 11],
    lines: [
      line('pilot', 'Emergency exit. The drive’s offline. We’ve lost the main antenna.'),
      line('captain', 'Where are we?', .42),
      line('pilot', 'The guidance system caught us in a parking orbit. Four hundred kilometres above… something.', .49),
      // Sophia recognises the pattern as the first group unfolds.
      line('hana', 'Could that be the Prime Star?', .88665),
      line('hana', 'Seven. Wait. Next is eleven.', .37795),
      line('hana', 'Eleven. We are finally here. But we’re too close.', 5),
    ],
  },
  {
    id: 'charter', scene: 'orders', location: 'Stargazer  /  Air vent', title: 'The fans stop',
    lines: [
      line('engineer', 'Captain, it’s Mara. The fans of our vents just turned off.'),
    ],
  },
  {
    id: 'air-loss', scene: 'blackout', location: 'Engineering  /  Emergency power', title: 'A call from engineering',
    // Outside the window the star goes on counting where the arrival left it.
    // Nobody here follows it, so its dims are soft, and no caption or guide
    // counts them.
    count: [13, 17, 19], unspoken: true,
    lines: [
      line('engineer', 'The jump tripped a breaker. We lost the oxygen controller.'),
      line('captain', 'Did the backup kick in?', .54),
      line('engineer', 'No. It worked yesterday. I tested it myself.', .73),
      line('captain', 'Cabins sealed. Twenty-four of us on reserve air.', .77),
    ],
  },
  {
    id: 'kite', scene: 'core', location: 'Stargazer  /  Software bay', title: 'Meet Kite',
    lines: [
      line('engineer', 'I can reset the breaker. What if it trips again?'),
      line('engineer', 'I’m bringing our coding agent online. Kite, can you fix this?', .78),
      line('kite', 'I can code the fix but need guidance on what to do.', .58),
    ],
  },
  {
    id: 'your-watch', scene: 'bridge', location: 'Your assignment  /  Software architect', title: 'Keep the crew breathing',
    lines: [
      line('captain', 'You’re our software architect. Keep us breathing. Then Malik, scan for vessels. Let’s see if we’re alone.'),
      line('engineer', 'We built this ship together. We’ll fix her together.', .75),
    ],
  },
];

// The science team can make a stronger claim after each successful repair.
export const passages = {
  restored: {
    id: 'restored', scene: 'signal', location: 'Life support  /  Online', title: 'The fans start turning',
    lines: [
      line('engineer', 'Hear that? I cut power to one controller and the fans are still turning. Your fix held.'),
      line('engineer', 'There’s the survey buoy. Hear that pulse under the static?', 1.05),
    ],
  },
  decoded: {
    id: 'decoded', scene: 'pioneer', location: 'Communications  /  Signal locked', title: 'Two places to land',
    lines: [
      line('engineer', 'Your decoder beat the clock. Sophia thinks that’s a coastline. See the smaller patch inland?'),
      line('pilot', 'Could be a lake. I’ll get two survey pods ready. We can sample both sites before dark.', 1.05),
    ],
  },
  inbound: {
    id: 'inbound', scene: 'rescue', location: 'Survey complete  /  Return flight', title: 'One last pass',
    lines: [
      line('pilot', 'The hangar caught the repeat. Two pods went down, four researchers in each. They’ve got their samples.'),
      line('engineer', 'Both pods are on their way back to us. Come down to engineering. I could use a hand.', .95),
    ],
  },
  reunion: {
    id: 'reunion', scene: 'reunion', location: 'Docking bay  /  All hands accounted for', title: 'Two bottles',
    lines: [
      line('engineer', 'Hey. Over here. You’ll want to see this.'),
      line('hana', 'Remember those empty bottles, Dad? Here. One from the lake. One from the sea.', 1.65),
      line('captain', 'Twelve light-years. And here it is, in my hand.', 1.18),
    ],
  },
  harbor: {
    id: 'safe-dock', scene: 'rescue', location: 'Docking bay  /  Both pods secured', title: 'One more scan',
    lines: [line('engineer', 'Both docking lights just went green. You left us three ticks. That’s enough time to check the readings against the samples.')],
  },
  voices: {
    id: 'voice-dock', scene: 'rescue', location: 'Docking bay  /  Both pods secured', title: 'An open channel',
    lines: [line('engineer', 'Both pods are in. You kept the channel open. Wait till you hear what Sophia recorded on the way up.')],
  },
  home: {
    id: 'chart-dock', scene: 'rescue', location: 'Docking bay  /  Both pods secured', title: 'Beyond this orbit',
    lines: [line('engineer', 'Both pods made it on coordinates alone. Come see what the buoy picked up in the charts you saved.')],
  },
};
