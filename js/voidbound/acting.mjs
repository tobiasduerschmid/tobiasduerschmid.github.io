// Directs a line: where its speaker looks, the slow feeling under it and the
// inflection on a single word. A film line has its notes in the score. The
// replies of the interviews and the bridge have theirs in the tables below.
import { filmScore } from './film-score.mjs';
import {
  ache, address, aimOf, alarm, apprehensive, catchBreath, challenge, checkFault, compare, concede, concern, confide,
  controls, curious, disbelief, exhausted, explain, eyeContact, facingViewer, feeling, flightClock, hope, insist,
  listen, marks, neutral, panel, pose, question, readLog, realise, reassure, recall, regret, relief, remember,
  resolve, rest, search, soften, study, tender, underline, warning, welcome, windowView, wonder,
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
  'bridge-0': [alarm, ['oxygen', checkFault], ['people', warning]],
  'bridge-1': [relief, ['hear', listen], ['archive', panel], ['needs', insist]],
  'bridge-2': [disbelief, ['eight', windowView], ['damaged', readLog], ['hangar', alarm], ['stopped', insist]],
  'bridge-3': [exhausted, ['blew', checkFault], ['keep', insist], ['buoy', windowView]],
  harbor: [relief, ['scan', readLog], ['samples', compare], ['water', wonder]],
  voices: [reassure, ['kept', eyeContact], ['heard', tender], ['rain', hope]],
  home: [relief, ['look', eyeContact], ['saved', readLog], ['blue', windowView], ['second', wonder]],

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
  'intro-1-captain': [listen, ['moment', remember], ['water', hope]],
  beacon: [explain, ['coordinator', readLog], ['pulse', windowView], ['turned', regret]],
  clock: [explain, ['pulse', listen], ['beat', panel], ['every', reassure]],
  deadline: [insist, ['occupies', readLog], ['starting', warning], ['aim', windowView]],
  'intro-1-engineer': [readLog, ['starts', explain], ['finish', insist]],
  queue: [panel, ['waiting', compare], ['minho', listen], ['antenna', explain]],
  timings: [panel, ['archive', readLog], ['both', explain]],
  archive: [remember, ['buffer', panel], ['never', regret]],

  // Double Echo. The pilot checks the order against the hangar. Mara reads
  // the full sequence in one glance, then traces the missing receipt.
  'intro-2-pilot': [windowView, ['each', readLog], ['hangar', question], ['three', disbelief]],
  orders: [insist, ['both', readLog], ['want', explain], ['third', warning], ['own', resolve]],
  'lost-ack': [readLog, ['nothing', question], ['tell', remember], ['order', warning]],
  intent: [insist, ['separate', explain], ['retry', readLog], ['receipt', question]],
  'intro-2-engineer': [reassure, ['message', panel], ['reset', explain]],
  arrival: [readLog, ['malik', listen], ['show', explain], ['order', panel]],
  retry: [panel, ['repeat', explain], ['original', insist], ['receipt', readLog], ['antenna', warning]],
  memory: [explain, ['docking', compare], ['reboots', checkFault], ['recover', insist]],

  // Last Light. Minho gives himself a moment before he can meet our gaze.
  'intro-3-engineer': [exhausted, ['processor', panel], ['eight', readLog], ['collar', warning]],
  collar: [panel, ['both', insist], ['cabins', readLog], ['docking', compare], ['borrow', warning]],
  cut: [compare, ['repair', relief], ['chance', reassure], ['both', insist]],
  'air-limit': [exhausted, ['same', panel], ['due', insist], ['transmission', warning]],
  'intro-3-captain': [listen, ['daughter', tender], ['asking', remember], ['answer', confide]],
  voice: [tender, ['all', remember], ['costs', regret], ['check', eyeContact], ['give', confide]],
  window: [insist, ['route', readLog], ['optional', explain], ['show', hope], ['alone', reassure]],
  sizes: [panel, ['route', readLog], ['buoy', windowView], ['anything', warning], ['overwritten', regret]],
};

function ease(t) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

// Word positions come from the actual recording. Choose a contrast, a
// discovery or an admission, rather than animating every accented syllable.
const inflections = {
  'bridge-0': [['star', catchBreath], ['dark', underline]],
  'bridge-1': [['beacon', realise], ['needs', underline]],
  'bridge-2': [['three', challenge], ['stopped', underline]],
  'bridge-3': [['blew', catchBreath], ['air', underline]],
  harbor: [['spare', soften], ['water', realise]],
  voices: [['heard', soften], ['rain', realise]],
  home: [['look', soften], ['second', realise]],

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
  'intro-1-captain': [['coast', catchBreath]],
  beacon: [['six', underline], ['waited', concede], ['away', ache]],
  clock: [['zero', underline], ['one', realise]],
  deadline: [['result', underline], ['starting', challenge]],
  'intro-1-engineer': [['finish', underline]],
  queue: [['waiting', concede], ['exactly', underline]],
  timings: [['three', underline], ['ten', underline], ['same', realise]],
  archive: [['clean', soften], ['never', ache]],
  'intro-2-pilot': [['three', challenge]],
  orders: [['both', underline], ['each', challenge], ['own', ache]],
  'lost-ack': [['nothing', catchBreath], ['missing', concede]],
  intent: [['separate', underline], ['identical', challenge], ['retry', realise]],
  'intro-2-engineer': [['intact', soften]],
  arrival: [['same', challenge], ['meant', underline]],
  retry: [['repeat', realise], ['original', underline], ['again', concede]],
  memory: [['reboots', challenge], ['recover', underline]],
  'intro-3-engineer': [['one', underline], ['eight', ache]],
  collar: [['both', underline], ['four', underline], ['borrow', challenge]],
  cut: [['running', realise], ['chance', soften], ['both', underline]],
  'air-limit': [['same', underline], ['share', challenge]],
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

export function accentTimes(clip, starts) {
  return accentsOf(clip).map(([word]) => starts?.[word]/100).filter(Number.isFinite);
}

function inflect(result, clip, seconds, starts) {
  for (const [word, feeling] of accentsOf(clip)) {
    const age = seconds - starts?.[word]/100;
    const { peak, recovery } = feeling;
    if (!(age > -.17 && age < peak+recovery)) continue;
    const rise = ease((age+.17)/(peak+.08))*(1-ease((age-peak+.07)/recovery));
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

export function listeningPose(person, reply, progress, duration = 1.8) {
  const viewer = facingViewer[placed(person)];
  const target = listenFor[reply] ?? (person === 'pilot' ? controls : viewer);
  const privateThought = target === tender || target === regret || target === remember;
  const checking = target === checkFault || target === search || target === panel || target === readLog;
  const start = privateThought ? .4 : target === readLog ? .21 : .32;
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
function undertone({ looks, undertone:[from, to] }, seconds, starts) {
  const [word,,delay = 0] = looks.length > 1 ? looks.at(-1) : [];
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

/** The pose a list of looks has led to. `person` is whose marks a look towards somebody means. */
export function followLooks(looks, seconds, duration, starts, person) {
  const [first] = looks;
  const result = first.toward ? { ...rest, ...aimOf(first, person) } : { ...first };
  for (let i = 1; i < looks.length; i++) {
    const [word, look, delay = 0] = looks[i];
    const target = aimOf(look, person);
    const mark = starts?.[word];
    const onset = Number.isFinite(mark) ? mark / 100 : duration * i / looks.length;
    const age = seconds - onset - delay;
    if (!Number.isFinite(age) || age <= -.18) continue;

    // The eyes find the subject just before naming it. The head follows
    // and takes up a little of the turn as the eyes settle on their mark.
    const eyes = ease((age + .18) / .16);
    // A startle is caught quickly. A remembered thought takes longer
    // to draw the head away. Weight follows the eyes and neck last.
    const startled = target === alarm || target === disbelief || target === checkFault;
    const reflective = target === remember || target === regret || target === tender;
    const travel = startled ? .39 : reflective ? .93 : .64;
    const head = ease((age + .02) / travel);
    const gaze = eyes + .065 * (eyes - head);
    result.gazeX += (target.gazeX - result.gazeX) * gaze;
    result.gazeY += (target.gazeY - result.gazeY) * gaze;
    result.turn += (target.turn - result.turn) * head;
    result.nod += (target.nod - result.nod) * ease((age - .04) / (travel+.06));
    // Turning to somebody leaves the expression alone.
    if (look.toward) continue;
    result.lean += (target.lean - result.lean) * ease((age - .075) / (travel+.38));
    // The expression starts around the eyes. A smile takes longer to
    // reach the cheeks. On a shock the lids open before the head moves.
    const brow = ease((age + .14) / (startled ? .28 : .43));
    for (const key of ['brow','arch','tilt']) result[key] += (target[key]-result[key])*brow;
    const release = ease((age+.06)/(reflective ? .81 : .64));
    result.smile += (target.smile-result.smile)*release;
    result.asymmetry += (target.asymmetry-result.asymmetry)*release;
    const lid = target.squint < 0 ? brow : ease((age-.04)/(reflective ? .71 : .51));
    result.squint += (target.squint-result.squint)*lid;
  }
  return result;
}

/** Sample on the recording clock. Replaying or seeking needs no previous frame. */
export function direction(clip, seconds, duration, starts, person) {
  const looks = looksOf(clip);
  if (!looks?.length) return { ...rest };
  const result = followLooks(looks, seconds, duration, starts, person);
  inflect(result, clip, seconds, starts);
  return result;
}
