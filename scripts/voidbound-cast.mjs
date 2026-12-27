/** Direction for the crew. Always take the spoken words from the playable story. */
import { proposals, corrections } from '../js/voidbound/kite-lines.mjs';
import { crewScenario } from '../js/voidbound/crew-dialogue.mjs';
import { missions, stations, ending } from '../js/voidbound/voyage.mjs';

import { questions, questionClip, studentVoices } from '../js/voidbound/interviewer.mjs';
import { prologue, laterShots } from '../js/voidbound/narrative.mjs';
import { exercises } from '../js/voidbound/exercise-registry.mjs';
import { guardLines, kiteClip, kiteRecorded, checkInClip, payoffClip, spokenGuidePath } from '../js/voidbound/kite-clips.mjs';
import { guideLines } from '../js/voidbound/guide.mjs';
import * as crewMembers from '../js/voidbound/voyage.mjs';
import { exerciseDirections, sophiaSentences } from './voidbound-exercise-cast.mjs';
import * as crewClips from '../js/voidbound/crew-clips.mjs';
const { boardCrewLines } = crewClips;
const exerciseCrewLines = crewClips.exerciseCrewLines ?? {};

// The interview the game plays at mission `index`: the exercise's there, which may reword an opening under the
// same recording, else the old mission's.
const exerciseAt = index => exercises.find(exercise => exercise.content.missionIndex === index);
const interviewIndexes = [...new Set([...missions.keys(), ...exercises.map(exercise => exercise.content.missionIndex)])];
const scenarioAt = index => {
  const exercise = exerciseAt(index);
  const crew = missions[index] ? crewScenario(index) : null;
  return exercise ? exercise.scenario(crew) : crew;
};

const voices = {
  engineer: 'drama3-mara', captain: 'drama3-jules', pilot: 'drama3-pilot',
  hana: 'drama3-sophia', sophia: 'drama3-sophia', kite: 'drama3-ren', tower: 'drama3-male-a',
};

// Sophia's lines are written out as she says them: short tags, and at the
// four moments that matter most, punctuation that forces the emphasis. The
// captions keep the written words. The number is her pace in words per
// minute in the finished film; an emphatic line favours the liveliest take.
function said(spoken, pace = 0, emphatic = false) {
  return { spoken, pace, emphatic };
}
// A line that is acted out. Its directions are written the way one briefs an actor: the feeling, what lies behind it
// and whom it is for, and `slowly` where it needs time, because Drama 3 copies its pace from the voice's reference.
// FEELS names a feeling for each sentence, and the take that carries them best is kept (voidbound_feelings.py).
// The actor's own pauses stay, up to LONGEST seconds. A quiet line is mixed GAIN decibels lower.
// A line that takes its time can be spoken QUICKER, up to 1.08 times, which nobody hears.
function played(spoken, feels, { longest = .25, gain = 0, quicker = 1 } = {}) {
  return { spoken, feels, longest, gain, quicker };
}
// A line said plainly: takes with a laugh, a chuckle or a breath are passed over.
function plainly(note) {
  return { ...note, plainly: true };
}
// Two sentences of one caption line, each recorded and paced on its own.
function joined(...parts) {
  return { spoken: parts.map(part => part.spoken).join(' '), parts };
}

const ones = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven',
  'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
// The words of a spoken form, without its directions and tags.
const bare = text => text.replace(/\[[^\]]*\]|<\/?[a-z]+>/g, ' ');
// A number below a thousand, as she says it: 157 is one hundred and fifty-seven.
function spell(n) {
  if (n < 20) return ones[n];
  if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? '-' + ones[n % 10] : '');
  return ones[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + spell(n % 100) : '');
}

// Keep directions out of subtitles. The second entry puts a change of
// delivery on a particular phrase, even when it's mid-sentence.
const opening = {
  // Sophia narrates the opening: never a trailer voice, never a whisper.
  lost: [
    // The first sound of the film is her first word: no breath or laugh before it.
    said('[remembering, wistful] I was a kid during the one night that changed our world forever.', 160),
    said('[noticing, curious] During that night, I gazed at the stars and noticed that ONE star kept dimming and brightening over and over again.', 168),
    said('[puzzled, intrigued] But even more interesting, the dimming had — patterns.', 152),
    said('[thinking aloud, counting] The star dims twice and then stays bright for a while.', 155),
    said('[counting along, curious] Then it dims three times, then five, [realising, intrigued] then seven, then eleven.', 178),
    said('[realising, delighted] All of them are — prime numbers!', 140, true),
    said('[intrigued, explaining] The star counts primes until one hundred and fifty-seven [wondering] and then starts again at two.', 170),
  ],
  shipyard: [
    said('[thoughtful, certain] Nothing in nature produces the primes in order.', 168),
    joined(said('[wondering aloud] So the whole world asked — who was counting.', 150, true),
      said('[warm, determined] I became an astrophysicist to find out!', 165)),
    said('[curious, relishing it] Telescopes told us that something, enormously large, opens and closes in front of that star.', 170),
    said('[curious, a little uneasy] Curious and also scared by who might be able to dim a star, [warm, determined] we built an interstellar ship — to go and look!', 158, true),
    said('[warm, proud] We assembled her on the lunar base and named her the Stargazer.', 150),
  ],
  preface: [
    // She respects each person's belief: no laugh at anyone's reason for going.
    // She describes her father's worry sincerely.
    plainly(said('[earnest, fond concern] Our captain, my father, Minho, is concerned that there might be danger waiting for us near the star.', 158)),
    plainly(said('[sincere, respectful] Malik, our pilot, believes God has shown us where we can find paradise.', 170)),
    plainly(said('[sincere, warm] Mara, our chief engineer, thinks there are advanced aliens who are curious to meet other intelligent lifeforms.', 172)),
    // The stress falls on “you”: the dash gives her a beat before it.
    said('[direct, warm] And all of this would not be possible without — you, our software architect.', 155),
    said('[earnest, trusting] Your software controls the ship that is the only barrier between us and outer space.', 148),
    ['relaxed, inviting', { 'Isn’t it beautiful': 'soft, wistful' }],
  ],
  distress: [
    said('[tactful, low, smiling] Captain, your daughter’s on the private channel.', 170),
    said('[searching, wistful] Watching this star for half my life has not brought me closer to an answer. [quieter, curious] What might be waiting for us there?', 160),
  ],
  crossing: [
    'low, warm, resolved',
    ['raised voice, crisp, energised', { 'A quarter light-year': 'firm, quiet limit' }],
    said('[fast, clipped, eager] Twelve light-years in twelve seconds. [sharp, quick] Jumping now.', 180),
    // The jump clock follows each spoken number: keep the beat between them.
    said('[loud, tense, counting] Ten seconds. Eleven. Twelve.'),
    said('[shocked, shouting over noise] Captain, a rock just hit our ship!', 175),
  ],
  'arrival-dark': [
    said('[shaken, clipped] Emergency exit. The drive’s offline. [urgent, focused] We’ve lost the main antenna.', 182),
    'low, urgent, controlled',
    said('[confident, crisp, matter-of-fact] The guidance system caught us in a parking orbit. [brisk, precise] Four hundred kilometres [hesitates] above… [quietly, suddenly unsure] something.', 172),
    said('[quietly, wondering] Could that be the Prime Star?', 176),
    said('[barely breathing, counting] Seven. [sharp, intrigued] Wait. [certain, curious] Next is eleven.'),
    said('[realising, delighted] Eleven! [warm, moved] We are finally here! [quieter, worried] But we’re too close.', 0, true),
  ],
  charter: [
    ['quiet, urgent, alarmed', { 'The fans of our vents': 'grim, low' }],
  ],
  'air-loss': [
    'engineer diagnosing a fault, clear and quick',
    'wary, asking for confirmation, emphasize backup',
    ['stunned, searching for an explanation', { 'I tested': 'under your breath, shaken' }],
    'captain on an emergency channel, protective, keeping fear out of your voice',
  ],
  kite: [
    ['practical, focused', { 'What if': 'sharply concerned' }],
    ['purposeful, quick but clear', { 'Kite,': 'direct, asking a colleague' }],
    ['precise, even computer voice, matter of fact', { 'but need': 'honest, asking for help' }],
  ],
  'your-watch': [
    ['direct, trusting', { 'Keep us breathing.': 'firm, quiet plea', 'Then Malik,': 'brisk order' }],
    'steady, fierce, warm',
  ],
  // The clip after the first exercise is acted out, line by line. The captain gives his orders low and
  // warm, never like a sergeant.
  'still-turning': [
    played('[tense, her hand still on the switch] Rail A is off. [whispering, holding her breath to listen] Listen.', ['tense', 'hushed'], { longest:.5 }),
    played('[hardly daring to believe it, a smile breaking through, relieved] Still turning.', ['relief']),
  ],
  'cabins-open': [
    played('[captain on the intercom, relieved and glad, a clear strong order] Unseal all cabins.', ['relief'], { quicker:1.001 }),
    played('[professional, a little expectant] Scan complete.', ['plain']),
  ],
  'all-clear': [
    played('[reading, searching for anything at all] No drive trails, no transmissions, [quieter, giving up] no beacons.', ['sinking'], { quicker:1.08 }),
    played('[hushed, sobered, a chill going through him] No vessels but <slow>ours</slow>.', ['hushed'], { gain:-1.5, quicker:1.06 }),
  ],
  'far-from-home': [
    played('[very slowly, low, homesick, looking out into the dark] And nobody <slow>back home</slow> [pause] knows we made it.', ['longing'], { gain:-1, quicker:1.06 }),
    played('[softly, slowly, comforting an old friend] As soon as the antenna’s repaired, I’ll tell them. [pause] [sad, quiet] They’ll hear it... in <slow>twelve years</slow>.', ['tender', 'longing'], { quicker:1.08 }),
    played('[hollow, lonely, to himself] So we’re <slow>alone</slow>.', ['longing'], { longest:.35, gain:-2 }),
  ],
  plates: [
    played('[under his breath, staring up at something enormous] Not quite. [unsettled, not trusting his instruments] That isn’t a single object, Captain.', ['hushed', 'unsettled'], { quicker:1.06 }),
    played('[focused, reading the scan] I’m reading plates. [amazed, speeding up] Tens of thousands of them, identical, all at the same distance from the star. [stunned, almost whispering] Nothing in nature does that.', ['plain', 'amazed', 'hushed'], { quicker:1.1 }),
    // The first time anybody says the word for it aloud.
    played('[awestruck, as if a childhood dream stood in front of her] A Dyson sphere. [glowing, sharing it with her friends] A shell built around a star, to catch its light.', ['awe', 'glow'], { quicker:1.08 }),
    played('[smiling, amazed, quick] Astronomers have theorized about them for decades. [very soft, moved] Nobody has ever seen one. [breath] [awed, barely aloud] Until now.', ['glow', 'awe', 'awe'], { quicker:1.08 }),
  ],
  theories: [
    played('[thoughtful, uneasy, a normal voice] A star-sized web of plates, and nobody home. [low, a real question] Who built this?', ['unsettled', 'firm'], { longest:.2, quicker:1.1 }),
    played('[keen, an engineer who loves a bold design] Somebody who needed more power than a planet can provide. [delighted, almost laughing] So they <stress>plugged into a star</stress>.', ['glow', 'spark'], { longest:.14, quicker:1.12 }),
    played('[disagreeing, sure] A Dyson sphere doesn’t count primes. [passionate, thrilled, he truly believes it] Somebody wanted us to <stress>find</stress> this!', ['plain', 'hope'], { longest:.18, quicker:1.1 }),
    // His own pauses carry it. Orders for single words made it sound like a machine.
    played('[intense, leaning forward, warning his crew] Spiders build webs around lights, too. Not to catch the light. [the danger is suddenly clear to him] To catch the flies.', ['plain', 'unsettled', 'dread'], { longest:.9 }),
    played('[restless, speaking fast] From here we <stress>can’t</stress> tell what this device is! [breath] [quiet, hopeful, pleading with him] We would need... to be closer.', ['restless', 'longing'], { quicker:1.08 }),
    played('[firm, wide awake, a captain ending the discussion] We hold position until we know what this is.', ['firm'], { quicker:1.04 }),
  ],
  'two-cameras': [
    played('[an idea strikes her, quick and excited] Then let’s launch a probe! [eager, already planning it] It needs two cameras.', ['spark', 'spark'], { quicker:1.05 }),
    played('[eager, clear, counting on her fingers] I need an optical camera that shows me when a plate closes. [leaning in, fascinated, this is the clever part] I need a heat camera that shows me what the plate does with the light it blocks.', ['spark', 'glow'], { quicker:1.08 }),
    played('[bright, simple, delighted by how simple it is] A plate that absorbs the light warms up. [slower, softer] A plate that reflects it stays <slow>cold</slow>.', ['glow', 'hushed'], { quicker:1.08 }),
    played('[hopeful, bright] Warm could mean power. [the smile gone, uneasy, wondering where] Cold means the light goes somewhere else.', ['hope', 'unsettled'], { longest:.35, quicker:1.05 }),
  ],
  'buoy-away': [
    played('[brisk, hands busy] Optical checks out. [candid, a little uneasy about it] The heat camera is <stress>brand</stress>-new.', ['plain', 'unsettled'], { quicker:1.05 }),
    played('[soft, letting go of something precious] Probe <slow>away</slow>.', ['tender'], { gain:-1 }),
  ],
  'past-the-rings': [
    played('[very softly, slowly, close to tears, to herself] I’ve waited <slow>half my life</slow> [pause] for an answer. [breath] [smiling through the tears, hopeful] Now it’s on its way.', ['longing', 'hope'], { gain:-1, quicker:1.06 }),
    played('[tense, awake, in one breath] Let’s hope our probe isn’t the spider’s breakfast.', ['unsettled'], { quicker:1 }),
  ],
  'before-dawn': [
    played('[calm, exact, reading] The count is at one thirty-nine. [pause] [urgent, controlled] After one fifty-seven it rests for two hours, then starts again.', ['plain', 'urgent'], { quicker:1.08 }),
    played('[tender, wistful, breathing the last word] We call that moment <soft>dawn</soft>.', ['tender'], { gain:-1 }),
    played('[warm, trusting you] Architect. [energetic, determined, everything depends on this] I want both cameras working before dawn.', ['tender', 'urgent'], { quicker:1.06 }),
  ],
  decoded: [
    ['pointing at a scan, thrilled for a friend', { 'See the smaller': 'curious, rising inflection' }],
    said('[intrigued, practical] Could be a lake. [all business] I’ll get two survey pods ready. We can sample both sites before dark.', 170),
  ],
  inbound: [
    said('[quick, precise, relieved] The hangar caught the repeat. Two pods went down, four researchers in each. They’ve got their samples.', 172),
    ['reassuring your friend', { 'Come down': 'concerned, personal, quieter' }],
  ],
  reunion: [
    'a close friend quietly beckoning you closer, almost whispering',
    said('[warm, teasing] Remember those empty bottles, Dad? [tender, proud] Here. One from the lake. One from the sea.'),
    'wonder and pride in your daughter, gently, with a tiny pause',
  ],
  'safe-dock': ['relieved, a friend with a surprise for you, excited at the end'],
  'voice-dock': ['intimate and warm, smiling, remembering something wonderful'],
  'chart-dock': ['relieved, growing excitement, inviting a friend over to see a discovery'],
};

const directions = {
  'bridge-0': 'quiet panic held in check, quick and close, radioing a trusted friend from engineering, lower your voice on reserve air',
  'bridge-1': 'relieved at first, then alert, listening intently to a faint sound',
  'bridge-2': 'stunned, then clipped, urgent',
  'bridge-3': 'strained, urgent, commanding but in control, running out of time',
  'intro-0-engineer': 'under your breath, puzzled, natural inflection, stress yesterday and this time, quick and conversational',
  'intro-0-captain': 'authoritative, grave, keeping calm for the crew',
  outage: 'quick and conversational, walking a friend through a problem, a spark of hope on the last line',
  drill: 'thoughtful, regretful as the mistake sinks in',
  wiring: 'confident, reporting a discovery over the radio',
  deck: 'tense, remembering a frightening moment',
  'air-need': 'firm, direct, calm under pressure',
  budget: 'decisive, protective, low and clear',
  'intro-1-captain': 'hushed surprise, almost afraid to hope',
  'intro-1-engineer': 'brisk, practical, concentrating',
  beacon: 'precise, then frustrated at a missed chance',
  clock: 'clear, precise, explaining to a colleague',
  deadline: 'insistent, stress the time limit',
  queue: 'direct, clear, counting seconds',
  timings: 'methodical, careful and clear with the numbers',
  archive: 'quiet, serious, afraid of losing something precious',
  'intro-2-pilot': 'fast, alert, incredulous',
  'intro-2-engineer': 'focused, quietly confident, on task',
  orders: 'insistent, worried, precise',
  'lost-ack': 'puzzled, thinking aloud',
  intent: 'firm, then calmer',
  arrival: 'concerned, talking a colleague through the evidence',
  retry: 'measured, a short pause between numbers, intent',
  memory: 'matter of fact, then cautionary',
  'intro-3-engineer': 'weary, pressed for time, still resolute',
  'intro-3-captain': 'warm, a father asking a small personal favor',
  collar: 'urgent but precise, controlled breath',
  cut: 'quiet relief, then businesslike',
  'air-limit': 'insistent and precise despite fatigue',
  voice: 'very quietly, tender, struggling to hold composure',
  window: 'composed again, firm on the deadlines, hopeful',
  sizes: 'brisk and precise, grave on the last sentence',
  coast: 'an engineer stating a fact she knows well, plain and sure',
  'record-air': 'curious, hopeful, confiding',
  'record-command': 'routine flight control clearance, then a hint of a smile',
  'record-radio': 'warm, wondering',
  home: 'exhausted relief, then rising wonder and joy',
  voices: 'deeply moved, disbelieving, almost whispering the last sentence',
  harbor: 'scientist at heart, satisfaction, then curiosity about the next test',
};

const lines = [];
const cast = new Map();
// `face`: whether the line is shown with the speaker's moving face, so it needs mouth timing.
function line(id, person, words, { face, as = id, unlessTaken = false } = {}) {
  const delivery = directions[as] ?? exerciseDirections[as];
  if (!voices[person] || !delivery) throw new Error('Cast or direction missing for ' + id);
  // One recording, one wording: a reworded line needs a recording of its own.
  if (cast.has(id)) {
    if (cast.get(id) !== words && !unlessTaken) throw new Error(`Two wordings for the recording ${id}`);
    return;
  }
  cast.set(id, words);
  const direction = person === 'engineer' ? 'natural British English, warm lower register, ' + delivery : delivery;
  const entry = { id, voice: voices[person], words, direction };
  // Sophia's lines take a direction for each sentence (voidbound-exercise-cast.mjs).
  if (voices[person] === voices.hana && Array.isArray(delivery)) Object.assign(entry, sophiaSentences(words, delivery, id));
  if (face !== undefined) entry.face = face;
  lines.push(entry);
}

missions.forEach((mission, i) => line('bridge-' + i, mission.speaker.portrait, mission.dialogue));
for (const plan of [{}, { voice: 'full' }, { charts: 'full' }]) {
  const result = ending(plan, 3);
  line(result.clip, result.speaker.portrait, result.dialogue);
}
for (const [id, station] of Object.entries(stations)) {
  line('record-' + id, id === 'command' ? 'tower' : 'hana', station.message);
}
for (const { content } of exercises) {
  if (content.bridge) line(content.bridge.clip ?? 'bridge-' + content.id, content.bridge.speaker.portrait, content.bridge.dialogue);
}
const crewAt = index => missions[index] ? [crewScenario(index)] : [];
// A person or turn marked `unrecorded` is shown as text, so it is not recorded, nor is the question for it.
const unrecordedTurns = new Set();
// A turn still shown as text can be recorded ahead of its flag: VOIDBOUND_RECORD_UNRECORDED=id,id puts it in the cast.
const recordAhead = new Set((process.env.VOIDBOUND_RECORD_UNRECORDED ?? '').split(',').filter(Boolean));
for (const i of interviewIndexes) {
  for (const member of scenarioAt(i).stakeholders) {
    // Sophia is on camera in an interview, so her answers need mouth timing too.
    const face = member.id === 'sophia' || member.id === 'hana' ? true : undefined;
    if (!member.unrecorded) line('intro-' + i + '-' + member.id, member.id, member.intro, { face });
    for (const turn of member.turns) {
      if ((member.unrecorded || turn.unrecorded) && !recordAhead.has(turn.id)) unrecordedTurns.add(turn.id);
      else line(turn.id, member.id, turn.reply, { face });
    }
  }
  // The old mission's interview keeps its recordings, except where the exercise rewords a line under the same name.
  for (const member of crewAt(i).flatMap(scenario => scenario.stakeholders)) {
    line('intro-' + i + '-' + member.id, member.id, member.intro, { unlessTaken: true });
    for (const turn of member.turns) {
      if (!unrecordedTurns.has(turn.id)) line(turn.id, member.id, turn.reply, { unlessTaken: true });
    }
  }
}
// Quotes shown without a face: check-in framings and payoffs. Check-ins are not recorded while the exercises are
// rewritten (voidbound-recordings.test.js lists them as silent), but their directions are kept.
const portraitOf = name => Object.values(crewMembers).find(member => member?.name === name)?.portrait;
const recordNewText = false;
for (const { content } of exercises) {
  // Their recordings are named by their words; their directions by where they are said.
  for (const [lesson, words] of Object.entries(recordNewText ? content.checkIns?.framing ?? {} : {})) {
    line(checkInClip(words), content.checkIns.askedBy, words, { face: false, as: 'checkin-' + content.id + '-' + lesson });
  }
  if (content.payoff && !content.payoff.unrecorded) {
    line(payoffClip(content.payoff.text), portraitOf(content.payoff.speaker), content.payoff.text,
      { face: false, as: 'payoff-' + content.id });
  }
}
for (const { id, lines: script } of [...prologue, ...laterShots]) {
  if (opening[id]?.length !== script.length) throw new Error('Missing direction for ' + id);
  const cues = script.map(({ person, words, pause, narration }, i) => {
    if (!voices[person]) throw new Error('Uncast role ' + person);
    const note = opening[id][i];
    if (note.spoken) {
      const plain = text => bare(text).replace(/\d+/g, n => spell(+n)).toLowerCase()
        .match(/[a-z’']+/g).join(' ');
      if (plain(note.spoken) !== plain(words)) throw new Error(`Spoken form changes the words of ${id}-${i}`);
      const cue = { voice: voices[person], words, spoken: note.spoken, pause, person };
      // Pace counts the words as she says them: 157 is five spoken words.
      if (/\d/.test(words)) cue.said = bare(note.spoken).replace(/\s+/g, ' ').trim();
      if (note.feels) Object.assign(cue, { feels:note.feels, longest:note.longest, gain:note.gain, quicker:note.quicker });
      if (note.pace) cue.pace = note.pace;
      if (note.parts) cue.parts = note.parts;
      if (note.emphatic) cue.emphatic = true;
      if (note.plainly) cue.plainly = true;
      if (narration) cue.narration = true;
      return cue;
    }
    const [delivery, shifts = {}] = Array.isArray(note) ? note : [note];
    const direction = (person === 'engineer' ? 'natural British English, warm lower register, ' : '') + delivery;
    for (const phrase of Object.keys(shifts)) {
      if (words.split(phrase).length !== 2) throw new Error(`Ambiguous direction in ${id}: ${phrase}`);
    }
    const phrasing = Object.fromEntries(Object.entries(shifts).map(([phrase, tag]) =>
      [phrase, `[${tag}] ${phrase}`]));
    const cue = { voice: voices[person], words, direction, phrasing, pause, person };
    if (narration) cue.narration = true;
    if (person === 'captain') {
      cue.direction = 'brisk conversational pace, ' + direction;
      const personal = id === 'reunion' || id === 'crossing' && i === 0;
      cue.tempo = personal ? 172 : 188;
    }
    return cue;
  });
  lines.push({ id, cues });
}
// Kite's patch and verified lines are recorded in his own voice by scripts/render_kite_voice.py (scripts/kite-wordings.mjs):
// listed here so the cast names every recording, marked so render_voidbound.py leaves them alone.
for (const [index, words] of proposals.entries()) {
  lines.push({ id: 'patch-' + index, voice: voices.kite, words, owner: 'render_kite_voice',
    direction: 'bright, precise shipboard artificial intelligence, quick and curious, lightly pleased with your work, ask the architect for guidance' });
  lines.push({ id: 'verified-' + index, voice: voices.kite, words: corrections[index], owner: 'render_kite_voice',
    direction: 'calm and precise shipboard artificial intelligence, brisk acknowledgment, relieved and impressed, brief pause before the verdict' });
}
// The crew's lines on Dead Air's board are recorded by scripts/render_board_crew.py and timed by
// scripts/align_board_crew.py: listed so the cast names every recording, marked so render_voidbound.py leaves them.
for (const { clip, person, text } of [...boardCrewLines, ...Object.values(exerciseCrewLines).flat()]) {
  lines.push({ id: clip, voice: voices[person], words: text, direction: 'see scripts/render_board_crew.py', face: true, owner: 'render_board_crew' });
}
// Kite's Guard lines name the parts of the student's design: every wording is recorded.
const kiteSaid = new Set();
// Takes: six for a line over twelve words, where more can go wrong; three for a shorter one.
const kiteLine = (words, direction) => {
  if (kiteSaid.has(words)) return;
  kiteSaid.add(words);
  // Recorded in his own voice by scripts/render_kite_voice.py, like his patch and verified lines.
  lines.push({ id: kiteClip(words), voice: voices.kite, words, direction, takes: words.split(/\s+/).length > 12 ? 6 : 3, owner: 'render_kite_voice' });
};
for (const exercise of exercises) {
  if (!exercise.content.guard?.patchText) continue;
  const { entry } = await exercise.load();
  for (const { kind, words } of guardLines(entry)) {
    if (!kiteRecorded(exercise.content.guard, kind, words)) continue;
    kiteLine(words, kind !== 'correction'
      ? 'bright, precise shipboard artificial intelligence, quick and curious, lightly pleased with your work, ask the architect for guidance'
      : 'calm and precise shipboard artificial intelligence, brisk acknowledgment, relieved and impressed, brief pause before the verdict');
  }
  // His explanations of the console as it comes back online: recorded for Dead Air, whose places are built.
  const spoken = recordNewText || exercise.content.id === 'dead-air';
  for (const reveal of spoken ? exercise.content.console?.reveals ?? [] : []) {
    kiteLine(reveal.kite, 'calm and precise shipboard artificial intelligence, showing a colleague one part of the console, helpful, unhurried');
  }
}
// Kite's guide beside Dead Air (guide.mjs guideLines): the lines he says (kite-clips.mjs spokenGuidePath).
const guideDirection = 'calm, warm shipboard artificial intelligence, a colleague who knows the ship’s software, brief and unhurried, plain, never salesy';
for (const { content } of exercises.filter(exercise => exercise.content.id === 'dead-air')) {
  for (const { path, text } of guideLines(content.guide)) {
    if (spokenGuidePath(path)) kiteLine(text, guideDirection);
  }
}
const interviewDirection = [
  'brisk and alert, concerned, questioning a shipmate over the radio',
  'attentive and analytical, looking for a clue, natural conversational pace',
  'urgent, controlled, clear about the sequence of events',
  'calm under pressure, focused and compassionate with the crew',
  'curious and careful, asking a shipmate what the plan has to survive',
];
const prompts = new Set();
for (const index of interviewIndexes) {
  for (const [prompt, words] of [scenarioAt(index), ...crewAt(index)].flatMap(scenario => [...questions(scenario)])) {
    if (prompts.has(prompt) || unrecordedTurns.has(prompt)) continue;
    prompts.add(prompt);
    for (const [name, voice] of Object.entries(studentVoices)) {
      lines.push({ id: questionClip(name, prompt), voice, words, direction: interviewDirection[index] });
    }
  }
}
console.log(JSON.stringify(lines));
