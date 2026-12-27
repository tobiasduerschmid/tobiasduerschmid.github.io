// Directs a line: where its speaker looks, the slow feeling under it and the
// inflection on a single word. A film line has its notes in the score. The
// replies of the interviews and the bridge have theirs in the tables below.
import { headRadians } from '../face-engine/pose-units.mjs';
import { filmScore } from './film-score.mjs';
import {
  ache, address, aimOf, alarm, apprehensive, catchBreath, challenge, checkFault, compare, concede, concern, confide,
  controls, curious, disbelief, exhausted, explain, eyeContact, facingViewer, feeling, flightClock, hope, insist,
  listen, marks, neutral, panel, pose, question, readLog, realise, reassure, recall, regret, relief, remember,
  resolve, rest, search, soften, study, tender, uncertain, underline, warning, welcome, windowView, wonder,
} from './poses.mjs';

// Somebody without marks of their own faces us like most of the crew.
const placed = person => Object.hasOwn(marks,person) ? person : 'engineer';

/** Where this person finds whoever looks through the lens. */
export function viewerMark(person) {
  return marks[placed(person)].viewer;
}

// Opening pose, then the first word of each change. Keep the final
// reaction for the handover to listening, even through trailing silence.
const performances = {
  'bridge-0': [windowView, ['cabin', { ...panel, brow:.05, arch:.12 }], ['people', uncertain]],
  'bridge-1': [relief, ['hear', listen], ['archive', panel], ['needs', insist]],
  'bridge-2': [disbelief, ['eight', windowView], ['damaged', readLog], ['hangar', alarm], ['stopped', insist]],
  'bridge-3': [exhausted, ['blew', checkFault], ['keep', insist], ['probe', windowView]],
  harbor: [relief, ['scan', readLog], ['samples', compare], ['water', wonder]],
  voices: [reassure, ['kept', eyeContact], ['heard', tender], ['rain', hope]],
  home: [relief, ['look', eyeContact], ['saved', readLog], ['blue', windowView], ['second', wonder]],
  'bridge-new-instrument': [relief, ['sophia', listen], ['star', windowView], ['she', eyeContact]],
  'bridge-keep-watching': [windowView, ['somewhere', eyeContact], ['two', readLog], ['once', hope]],
  'bridge-builders-machine': [relief, ['sophia', windowView], ['probes', readLog], ['mara', eyeContact]],

  // Sophia recalls a lifetime at the telescope, defends every reading,
  // then waits for her father to answer before reporting the return.
  'intro-1-sophia': [address, ['star', recall], ['now', curious], ['finally', welcome]],
  'intro-2-sophia': [{ ...address, smile:0 }, ['twenty', study], ['every', concern], ['afford', apprehensive]],
  'intro-3-sophia': [concern, ['hear', { ...concern, nod:-.036, lean:.29, brow:.21 }],
    ['we', address], ['samples', welcome], ['charts', curious], ['whole', address]],

  // Dead Air. Mara checks the supplies, Minho remembers the darkened deck.
  'intro-0-engineer': [panel, ['drill', remember], ['different', question]],
  coast: [panel, ['ten', readLog], ['stops', alarm], ['controller', eyeContact], ['rail', warning]],
  outage: [warning, ['rail', checkFault], ['stayed', compare], ['host', explain], ['we', eyeContact], ['deploy', hope]],
  drill: [explain, ['second', compare], ['never', regret], ['shared', warning]],
  wiring: [panel, ['independent', readLog], ['same', reassure]],
  'intro-0-captain': [warning, ['reserve', remember], ['doors', insist]],
  deck: [remember, ['blank', alarm], ['corridor', listen], ['mara', explain]],
  'air-need': [insist, ['either', panel], ['serve', reassure], ['wait', warning]],
  budget: [insist, ['floor', readLog], ['shortest', explain]],

  // The Signal. Follow the sound, then the clock that ran out.
  'intro-1-captain': [listen, ['tonight', resolve]],
  beacon: [explain, ['coordinator', readLog], ['pulse', windowView], ['turned', regret]],
  clock: [explain, ['pulse', listen], ['beat', panel], ['every', reassure]],
  deadline: [insist, ['occupies', readLog], ['starting', warning], ['aim', windowView]],
  'intro-1-engineer': [panel, ['switch', hope], ['tonight', eyeContact]],
  queue: [panel, ['waiting', compare], ['minho', listen], ['antenna', explain]],
  timings: [panel, ['archive', readLog], ['both', explain]],
  archive: [remember, ['buffer', panel], ['never', regret]],

  // Double Echo. The pilot follows the light, then his own course. Mara reads
  // the full sequence in one glance, then traces the missing receipt.
  'intro-2-pilot': [windowView, ['see', eyeContact], ['guidance', controls], ['beam', resolve]],
  orders: [insist, ['both', readLog], ['want', explain], ['third', warning], ['own', resolve]],
  'lost-ack': [readLog, ['nothing', question], ['tell', remember], ['order', warning]],
  intent: [insist, ['separate', explain], ['retry', readLog], ['receipt', question]],
  'intro-2-engineer': [panel, ['shows', { ...reassure, smile:.42 }]],
  arrival: [readLog, ['malik', listen], ['show', explain], ['order', panel]],
  retry: [panel, ['repeat', explain], ['original', insist], ['receipt', readLog], ['antenna', warning]],
  memory: [explain, ['docking', compare], ['reboots', checkFault], ['recover', insist]],

  // Last Light. Minho gives himself a moment before he can meet our gaze.
  'intro-3-engineer': [exhausted, ['processor', panel], ['eight', readLog], ['collar', warning]],
  collar: [panel, ['both', insist], ['cabins', readLog], ['docking', compare], ['borrow', warning]],
  cut: [compare, ['repair', relief], ['chance', reassure], ['both', insist]],
  'air-limit': [exhausted, ['same', panel], ['due', insist], ['transmission', warning]],
  'intro-3-pilot': [controls, ['collar', windowView], ['they', eyeContact]],
  'intro-3-captain': [listen, ['daughter', tender], ['asking', remember], ['answer', confide]],
  voice: [tender, ['all', remember], ['costs', regret], ['check', eyeContact], ['give', confide]],
  window: [insist, ['route', readLog], ['optional', explain], ['show', hope], ['alone', reassure]],
  sizes: [panel, ['route', readLog], ['probe', windowView], ['anything', warning], ['overwritten', regret]],
};

function ease(t) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

// Word positions come from the actual recording. Choose a contrast, a
// discovery or an admission, rather than animating every accented syllable.
const inflections = {
  'bridge-0': [['star', soften], ['reserve', ache]],
  'bridge-1': [['beacon', realise], ['needs', underline]],
  'bridge-2': [['three', challenge], ['stopped', underline]],
  'bridge-3': [['blew', catchBreath], ['air', underline]],
  harbor: [['spare', soften], ['water', realise]],
  voices: [['heard', soften], ['rain', realise]],
  home: [['look', soften], ['second', realise]],
  'bridge-new-instrument': [['you', soften], ['dawn', underline]],
  'bridge-keep-watching': [['mirrors', realise], ['beam', underline]],
  'bridge-builders-machine': [['aboard', soften], ['coming', underline]],

  'intro-0-engineer': [['different', challenge]],
  coast: [['ten', underline], ['stops', catchBreath], ['controller', underline]],
  outage: [['stopped', underline], ['live', realise], ['deploy', soften]],
  drill: [['never', concede], ['fails', underline]],
  wiring: [['independent', underline], ['same', soften]],
  'intro-0-captain': [['reserve', ache]],
  deck: [['blank', catchBreath], ['still', realise]],
  'air-need': [['one', underline], ['either', challenge], ['wait', underline]],
  budget: [['leave', underline], ['infirmary', ache]],
  'intro-1-sophia': [['life', soften], ['finally', realise]],
  'intro-2-sophia': [['evidence', underline]],
  'intro-3-sophia': [['samples', soften]],
  'intro-1-captain': [['quietly', underline]],
  beacon: [['six', underline], ['waited', concede], ['away', ache]],
  clock: [['zero', underline], ['one', realise]],
  deadline: [['result', underline], ['starting', challenge]],
  'intro-1-engineer': [['heat', realise]],
  queue: [['waiting', concede], ['exactly', underline]],
  timings: [['three', underline], ['ten', underline], ['same', realise]],
  archive: [['clean', soften], ['never', ache]],
  'intro-2-pilot': [['light', realise], ['beam', underline]],
  orders: [['both', underline], ['each', challenge], ['own', ache]],
  'lost-ack': [['nothing', catchBreath], ['missing', concede]],
  intent: [['separate', underline], ['identical', challenge], ['retry', realise]],
  'intro-2-engineer': [['old', concede]],
  arrival: [['same', challenge], ['meant', underline]],
  retry: [['repeat', realise], ['original', underline], ['again', concede]],
  memory: [['reboots', challenge], ['recover', underline]],
  'intro-3-engineer': [['one', underline], ['eight', ache]],
  collar: [['both', underline], ['four', underline], ['borrow', challenge]],
  cut: [['running', realise], ['chance', soften], ['both', underline]],
  'air-limit': [['same', underline], ['share', challenge]],
  'intro-3-pilot': [['need', underline]],
  'intro-3-captain': [['daughter', soften], ['asking', ache], ['answer', underline]],
  voice: [['here', soften], ['costs', ache], ['give', concede]],
  window: [['seven', underline], ['optional', concede], ['alone', underline]],
  sizes: [['voice', concede], ['ten', underline], ['overwritten', ache]],
};

function looksOf(clip) {
  return filmScore[clip]?.looks ?? performances[clip];
}

function accentsOf(clip) {
  return filmScore[clip]?.accents ?? inflections[clip] ?? [];
}

// How strained somebody is through consecutive lines, from 0 to 1. One breath
// runs through all of them, so the worst line counts.
export const stressOf = lines => Math.max(...lines.map(({ stress = 0 }) => stress));

// When a look is due. Without its word in the recording the looks share the
// line evenly.
function dueAt(looks, i, starts, duration) {
  const [word,, delay = 0] = looks[i];
  const mark = starts?.[word];
  return (Number.isFinite(mark) ? mark/100 : duration*i/looks.length)+delay;
}

/** The words that the notes of a line name for its looks and accents. */
export function notedWords(clip) {
  return [...(looksOf(clip) ?? []).slice(1),...accentsOf(clip)].map(([word]) => word);
}

export function accentTimes(clip, starts) {
  return accentsOf(clip).map(([word]) => starts?.[word]/100).filter(Number.isFinite);
}

function inflect(result, clip, seconds, starts) {
  for (const [word, feeling] of accentsOf(clip)) {
    const age = seconds - starts?.[word]/100;
    const { peak, recovery } = feeling;
    if (!(age > -accentLead && age < peak+recovery)) continue;
    const rise = ease((age+accentLead)/(peak+.08))*(1-ease((age-peak+.07)/recovery));
    const settle = ease((age+.06)/(peak+.16))*(1-ease((age-peak)/recovery));
    result.brow += feeling.brow*rise;
    result.tilt += feeling.tilt*rise;
    result.arch += feeling.arch*rise;
    result.squint += feeling.squint*settle;
    result.asymmetry += (feeling.asymmetry ?? 0)*settle;
    result.smile += (feeling.smile ?? 0)*settle;
    result.nod += feeling.nod*ease((age+.08)/(peak+.08))*(1-ease((age-peak)/recovery));
  }
}

// Responses to the student's question. Length varies with the two voices.
// Start at the listener, look once at the source of the answer and come
// back to the listener. A personal question can hold the eyes down instead.
const listenFor = {
  coast: panel, outage: checkFault, drill: regret, wiring: compare, deck: remember,
  'air-need': resolve, budget: readLog, beacon: listen, clock: flightClock,
  deadline: resolve, queue: panel, timings: readLog, archive: regret,
  orders: readLog, 'lost-ack': search, intent: disbelief, arrival: readLog,
  retry: readLog, memory: panel, collar: checkFault, cut: relief,
  'air-limit': compare, voice: tender, window: windowView, sizes: readLog,
  'intro-3-captain': tender,
};

// What a question brings to mind, and the share of the question after which the
// eyes go there.
function broughtToMind(person, reply) {
  const target = listenFor[reply] ?? (person === 'pilot' ? controls : facingViewer[placed(person)]);
  const privateThought = reflective(target);
  return { target, privateThought, start:privateThought ? .4 : target === readLog ? .21 : .32 };
}

/** The share of a question after which what it stirs is on the face. */
export const stirredAfter = (person, reply) => broughtToMind(person,reply).start+.08;

export function listeningPose(person, reply, progress, duration = 1.8) {
  const viewer = facingViewer[placed(person)];
  const { target, privateThought, start } = broughtToMind(person,reply);
  const checking = target === checkFault || target === search || target === panel || target === readLog;
  // A longer recording gives the listener a longer look at the panel,
  // without stretching the saccade itself.
  const move = .057/duration;
  const eyes = ease((progress-start)/move)*(privateThought ? 1 : 1-ease((progress-.74)/move));
  const head = ease((progress-start-.045)/.2)*(privateThought ? 1 : 1-ease((progress-.8)/.28));
  const beat = ease((progress-start+.08)/.16)*(1-ease((progress-.66)/.32));
  const acknowledgement = privateThought ? 0 : ease((progress-.63)/.11)*(1-ease((progress-.74)/.23));
  const { gazeX:look, gazeY:down, turn } = viewer;
  const answer = pose(look+eyes*(target.gazeX-look), down+eyes*(target.gazeY-down),
    turn+head*(target.turn-turn), target.nod*head+(checking ? .042 : .09)*acknowledgement,
    .08+beat*(target.brow-.06), -.045+beat*target.smile*(privateThought ? .24 : .44));
  answer.arch = privateThought ? .21*beat : -.08*beat;
  answer.tilt = (person === 'pilot' ? .18 : -.11)*beat;
  answer.squint = checking ? .17*beat : -.035*beat;
  answer.lean = target.lean*head;
  // The inner brows go along with the rest. The body tilts the head.
  answer.inner = answer.brow;
  answer.incline = 0;
  return answer;
}

// In close-up the eyes can change targets several times while a single
// thought develops. Let the last change of focus carry the reaction.
function undertone({ looks, undertone:[from, to, on] }, seconds, starts) {
  const [word,,delay = 0] = on ? [on] : looks.length > 1 ? looks.at(-1) : [];
  const mark = starts?.[word];
  if (!Number.isFinite(mark)) return { ...from };
  const age = seconds - mark/100 - delay;
  return feeling(
    from.inner + (to.inner-from.inner)*ease((age+.12)/.52),
    from.press + (to.press-from.press)*ease((age+.03)/.41),
    from.incline + (to.incline-from.incline)*ease((age-.04)/.83),
  );
}

// Slow expressions span pauses and continue into the silence after a
// line. Press is applied only when the lips are closed.
export function subtext(clip,seconds,starts) {
  if (filmScore[clip]) return undertone(filmScore[clip], seconds, starts);
  const after = (word,span=.5) => ease((seconds-(starts?.[word] ?? 0)/100+.14)/span);
  switch (clip) {
    case 'bridge-0':
      return feeling(.45*after('stopped')+.1*after('people'), .12, -.1*after('people'));
    case 'intro-1-sophia':
      return feeling(.18*after('life'), .07, -.21*after('star')+.28*after('finally'));
    case 'intro-2-sophia':
      return feeling(-.21*after('twenty')+.39*after('afford'), .29, .13*after('every'));
    case 'intro-3-sophia': {
      const waiting = after('hear')-after('we');
      return feeling(.17+.31*waiting-.21*after('samples'), .1+.27*waiting, -.18*waiting);
    }
    case 'intro-3-captain':
      return { inner: .64*after('daughter')-.29*after('answer'), press:.52, incline:-.56 };
    case 'voice':
      return { inner: .49+.36*after('costs')-.56*after('check'), press:.69,
        incline: -.58+.72*after('check',1) };
    case 'voices':
      return { inner: .64*after('rain'), press:.2, incline:.48*after('heard') };
    case 'outage':
      return { inner: -.61*after('stopped')+.75*after('live'), press:.31, incline:.27*after('host') };
    case 'archive':
    case 'drill':
      return { inner:.59*after('never'), press:.57, incline:-.39*after('never') };
    case 'orders':
      return { inner: -.43+.93*after('own'), press:.53, incline:.27-.65*after('third') };
    case 'lost-ack':
      return { inner: .65*after('nothing')-.32*after('tell'), press:.45, incline:.43*after('nothing') };
    case 'intent':
      return { inner: -.38+.44*after('retry'), press:.36, incline:-.23 };
    default:
      return { ...neutral };
  }
}

// Seconds before a word at which the eyes, or the brows, set out for its look,
// and the brows for its accent.
const eyesLead = .18, lookLead = .14, accentLead = .17;
const leap = .16; // seconds the eyes take to get there

// A thing that somebody sees before they find the word for it shows on the face
// at once, by half. Seconds from the moment the eyes land.
const noticed = { lids:.15, brows:.2, span:.35, share:.5 };

const apart = (a, b) => Math.hypot(a.gazeX-b.gazeX, a.gazeY-b.gazeY);

// Lost in thought somebody looks at nothing in particular.
const reflective = pose => pose === remember || pose === regret || pose === tender;

const people = ['viewer','lens','crew','captain','engineer','pilot','hana'];

// Whoever goes on looking at somebody they talk to has not seen anything new.
function onSomebody(aim, person) {
  const places = marks[person];
  return people.some(name => places[name] && apart(aim,places[name]) <= .3);
}

// When the eyes landed on the thing that look number `i` puts into words, if
// it does. For a listener's face or a thought the feeling waits for the word.
function landedOnSight(looks, i, starts, duration, person) {
  // Only of somebody known it is known where they find things.
  if (i < 2 || !Object.hasOwn(marks,person)) return undefined;
  const named = looks[i][1];
  if (reflective(named.as ?? named)) return undefined;
  const [from, seen, then] = [i-2,i-1,i].map(at => aimOf(at ? looks[at][1] : looks[0], person));
  if (apart(from,seen) <= .15 || apart(seen,then) > .15 || onSomebody(seen,person)) return undefined;
  const landed = dueAt(looks,i-1,starts,duration)-eyesLead+leap;
  return Number.isFinite(landed) ? landed : undefined;
}

/**
 * The moments, in seconds of the recording, at which the authored face sets out for something new:
 * a look, something seen that is named later, an accent, or the change of the slow feeling, which
 * goes along with the last look. `person` is who speaks.
 */
export function changeTimes(clip, starts, duration, person) {
  const looks = looksOf(clip) ?? [];
  const sights = looks.map((_,i) => landedOnSight(looks,i,starts,duration,person)).filter(at => at !== undefined);
  return [
    ...looks.slice(1).map((_,i) => dueAt(looks,i+1,starts,duration)-lookLead),
    ...sights.map(at => at+noticed.lids),
    ...accentTimes(clip,starts).map(at => at-accentLead),
  ];
}

/** The stretches of a line, in seconds of the recording, that are said eye to eye with whoever watches. */
export function facingTimes(clip, starts, duration) {
  const looks = looksOf(clip) ?? [];
  const setsOut = i => i ? dueAt(looks,i,starts,duration)-eyesLead : 0;
  return looks.flatMap((look,i) => (i ? look[1] : look).toward === 'lens'
    ? [[setsOut(i),i+1 < looks.length ? setsOut(i+1) : duration]] : []);
}

// A head that has far to go takes longer. This many radians are no long way.
const shortWay = .14;
function longWay(from, to) {
  const way = Math.hypot((to.turn-from.turn)*headRadians.turn,(to.nod-from.nod)*headRadians.nod);
  return Math.max(1,Math.sqrt(way/shortWay));
}

const nowhere = { gazeX:0, gazeY:0, turn:0, nod:0, incline:0 };
const startling = target => target === alarm || target === disbelief || target === checkFault;

/** Where a line takes the eyes and the head, and when, for `planTurns` in head-turn.mjs. */
export function lineAims(clip, duration, starts, person) {
  const looks = looksOf(clip) ?? [rest];
  return looks.map((look,i) => {
    if (!i) return { at:-Infinity, aim:aimOf(look,person) };
    const target = look[1].toward ? look[1].as : look[1];
    // A startle is caught quickly. A remembered thought takes longer to draw the head away.
    return { at:dueAt(looks,i,starts,duration)-eyesLead, aim:aimOf(look[1],person),
      pace:startling(target) ? .65 : target && reflective(target) ? 1.45 : 1 };
  });
}

/** The pose a list of looks has led to. `person` is whose marks a look towards somebody means. A `still` head stays where it is, because `planTurns` moves it. */
export function followLooks(looks, seconds, duration, starts, person, still = false) {
  const [first] = looks;
  const result = still ? { ...rest, ...(first.toward ? first.as : first), ...nowhere } : { ...rest, ...first.as, ...aimOf(first, person) };
  for (let i = 1; i < looks.length; i++) {
    const look = looks[i][1];
    const { gazeX, gazeY, turn, nod, incline = 0 } = aimOf(look, person);
    // Turning to somebody can leave the expression alone.
    const target = look.toward ? look.as : look;
    const age = seconds - dueAt(looks, i, starts, duration);
    if (!Number.isFinite(age)) continue;
    const landed = target && landedOnSight(looks, i, starts, duration, person);
    if (landed !== undefined) {
      const share = after => noticed.share*ease((seconds-landed-after)/noticed.span);
      for (const key of ['brow','arch','tilt']) result[key] += (target[key]-result[key])*share(noticed.brows);
      result.squint += (target.squint-result.squint)*share(noticed.lids);
    }
    if (age <= -eyesLead) continue;

    // The eyes find the subject just before naming it. The head follows
    // and takes up a little of the turn as the eyes settle on their mark.
    const eyes = ease((age + eyesLead) / leap);
    // A startle is caught quickly. A remembered thought takes longer
    // to draw the head away. Weight follows the eyes and neck last.
    const startled = startling(target);
    const thoughtful = reflective(target);
    const from = aimOf(i > 1 ? looks[i-1][1] : first, person);
    const travel = (startled ? .39 : thoughtful ? .93 : .64)*longWay(from,{ turn, nod });
    const head = ease((age + .02) / travel);
    // Only eye contact is exact at once.
    const gaze = look.toward === 'lens' ? eyes : eyes + .065 * (eyes - head);
    if (!still) {
      result.gazeX += (gazeX - result.gazeX) * gaze;
      result.gazeY += (gazeY - result.gazeY) * gaze;
      result.turn += (turn - result.turn) * head;
    }
    // The chin and the side tilt come a little later than the turn.
    const settle = ease((age - .04) / (travel+.06));
    if (!still) {
      result.nod += (nod - result.nod) * settle;
      result.incline += (incline - result.incline) * settle;
    }
    if (!target) continue;
    result.lean += (target.lean - result.lean) * ease((age - .075) / (travel+.38));
    // The expression starts around the eyes. A smile takes longer to
    // reach the cheeks. On a shock the lids open before the head moves.
    const brow = ease((age + lookLead) / (startled ? .28 : .43));
    for (const key of ['brow','arch','tilt']) result[key] += (target[key]-result[key])*brow;
    const release = ease((age+.06)/(thoughtful ? .81 : .64));
    result.smile += (target.smile-result.smile)*release;
    result.asymmetry += (target.asymmetry-result.asymmetry)*release;
    const lid = target.squint < 0 ? brow : ease((age-.04)/(thoughtful ? .71 : .51));
    result.squint += (target.squint-result.squint)*lid;
  }
  return result;
}

/** `still` leaves the eyes and the head to `planTurns`. Sample on the recording clock. Replaying or seeking needs no previous frame. */
export function direction(clip, seconds, duration, starts, person, still = false) {
  const looks = looksOf(clip);
  if (!looks?.length) return { ...rest };
  const result = followLooks(looks, seconds, duration, starts, person, still);
  inflect(result, clip, seconds, starts);
  return result;
}
