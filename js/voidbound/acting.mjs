// Offsets from each crew member's resting expression. A pose is a destination,
// held through a thought. Breathing, blinks and articulation run independently.
function pose(gazeX, gazeY, turn, nod, brow, smile, lean = 0, expression = {}) {
  return { gazeX, gazeY, turn, nod, brow, smile, lean, arch:0, tilt:0, asymmetry:0, squint:0, ...expression };
}

const rest = pose(0, 0, 0, 0, 0, 0);
// The interviewer is at the lens. Pick slightly different points on
// their face when the thought changes. Instrument marks stay in cabin space.
export const listenerMark = { gazeX:-.26, gazeY:.14 };
const explain = pose(-.24, .14, -.04, .03, .12, .04);
const insist = pose(-.29, .11, -.09, .14, -.21, -.12, .1, { squint:.21, arch:-.16 });
const reassure = pose(-.23, .17, .02, .09, .14, .24, .12, { squint:.12, asymmetry:.13 });
const question = pose(.13, -.03, .10, -.06, .28, -.06, .1, { tilt:.26, squint:-.16 });
const alarm = pose(-.18, -.12, -.03, -.13, .42, -.28, -.68, { squint:-.42, arch:.16 });
const warning = pose(-.24, .12, -.06, .07, -.28, -.21, .08, { squint:.14, arch:-.15 });
const exhausted = pose(-.26, .46, -.08, .25, -.16, -.16, .56, { squint:.29, tilt:-.17 });

// The rail indicators are below the engineer's left hand. The second
// bank of displays is to the right, with the flight deck window above it.
const panel = pose(-.62, .68, -.23, .21, -.14, -.06, .52);
const checkFault = pose(-.68, .72, -.27, .26, -.34, -.2, .77, { squint:.15, arch:-.19 });
const readLog = pose(.35, .59, .14, .17, -.08, -.04, .39);
const compare = pose(-.31, .51, -.12, .16, .14, .02);
const listen = pose(.43, .15, .17, .04, .22, -.04, .36);
const windowView = pose(.49, -.17, .22, -.12, .13, -.07);
const danger = pose(.49, -.17, .16, -.07, -.12, -.24, .33, { arch:.12, squint:.13 });
const disbelief = pose(.27, -.09, .12, -.14, .39, -.15, -.45, { squint:-.31, tilt:-.27 });
const remember = pose(-.41, .21, -.17, .04, .07, -.11, -.32);
const regret = pose(-.35, .60, -.14, .26, -.24, -.29, -.08, { arch:.39, squint:.14, asymmetry:-.10 });
const relief = pose(-.23, .27, -.12, .12, .12, .36, -.05, { squint:.23, asymmetry:.14 });
const hope = pose(-.03, -.09, -.02, -.10, .25, .16);
// Sophia is photographed in three-quarter view looking up into the room.
// Keep the same lens target as she recalls the night and leans closer.
// These are actor coordinates, before the entire shot is mirrored.
const address = pose(-.60, .49, -.21, .065, .06, .17, 0, { asymmetry:.04 });
const recall = pose(-.69, .53, -.14, .13, .08, .29, -.21, { squint:.09, asymmetry:.11 });
const welcome = pose(-.57, .47, -.18, .085, .16, .37, .13, { squint:.09, asymmetry:.12 });
const skyward = pose(.09, -.32, .035, -.105, .32, .23, .03, { squint:-.16 });
// She leans in to examine the evidence, then lifts her chin as she
// recognises it. Save the cheek lift for sharing the answer.
const study = pose(-.64, .51, -.27, .14, -.14, -.07, .43, { squint:.16, arch:-.09 });
const curious = pose(-.55, .47, -.19, .048, .23, .27, .35, { squint:-.19, tilt:.14, asymmetry:.12 });
const discovery = pose(-.58, .46, -.23, -.083, .29, .29, .04, { squint:-.23, tilt:-.07 });
const delighted = pose(-.62, .49, -.16, .022, .21, .54, .18, { squint:.10, asymmetry:.09 });
const awe = pose(-.58, .48, -.17, -.079, .27, -.035, -.22, { squint:-.20 });
const apprehensive = pose(-.64, .53, -.18, .095, -.06, -.35, -.28, { arch:.19, tilt:-.08, squint:-.13 });
const concern = pose(-.58, .51, -.18, .14, -.18, -.2, .07, { arch:.32, tilt:-.14 });
const wonder = pose(.44, -.21, .18, -.17, .37, .32, .03, { squint:-.23, tilt:.11 });
const tender = pose(-.31, .43, -.15, .15, .15, .31, .15, { squint:.17, arch:.19, asymmetry:.11 });
const uncertain = pose(-.29, .12, -.09, .09, -.08, -.16, .39, { arch:.27, tilt:-.14 });
const confide = pose(-.29, .12, -.09, .075, .19, .07, .48);
const eyeContact = pose(listenerMark.gazeX, listenerMark.gazeY, -.08, .015, .03, -.03);
const resolve = pose(-.25, .08, -.10, .115, -.11, -.14);

// Sophia's upturned portrait has its own lens target. Keep that
// eyeline as the interviewer takes over from the speaker.
export function viewerMark(person) {
  return person === 'hana' ? address : eyeContact;
}

// The flight controls are below the lens. The pilot has the clock
// just above them. Keep his eyes there until the count goes past twelve.
const controls = pose(.18, .46, .07, .13, -.07, -.04, .41);
const flightClock = pose(.15, .31, .06, .09, -.02, -.08);
const overdue = pose(.15, .30, .06, .045, .19, -.14);
const radio = pose(-.19, .11, -.055, .03, .08, -.10);
const promise = pose(-.23, .10, -.07, .045, .13, .24, .26);
const steady = pose(-.22, .09, -.07, .055, .025, .04);
const earpiece = pose(.16, .23, .09, .055, .09, -.02);
const search = pose(.15, .49, .06, .14, -.22, -.24);

function feeling(inner, press, incline) {
  return { inner, press, incline };
}

const composed = feeling(-.11, .19, .04);
const focused = feeling(-.33, .29, .11);
const fond = feeling(.19, .07, -.36);
const intent = feeling(-.04, .37, .39);
const uneasy = feeling(.27, .42, .07);
const shaken = feeling(.43, .48, -.18);
const determined = feeling(-.22, .43, -.07);

// In close-up the eyes can change targets several times while a single
// thought develops. Let the last change of focus carry the reaction.
function take(poses, from, to) {
  return { poses, from, to };
}

const opening = {
  // The only break in direct address is a glance at the seventh dim.
  // She shares the last number with us before revealing the pattern.
  'lost-0': take([address, ['kid', recall], ['changed', address]], fond, composed),
  'lost-1': take([address, ['stars', recall], ['noticed', awe], ['dimming', study]], composed, intent),
  'lost-2': take([study, ['interesting', curious], ['patterns', discovery]], intent, fond),
  'lost-3': take([discovery, ['twice', curious], ['bright', address]], fond, composed),
  'lost-4': take([address, ['five', curious], ['seven', skyward], ['eleven', discovery]], composed, intent),
  'lost-5': take([discovery, ['prime', delighted]], intent, fond),
  'lost-6': take([delighted, ['primes', address], ['hundred', curious], ['again', discovery]], fond, intent),
  'shipyard-0': take([address, ['primes', study]], composed, intent),
  'shipyard-1': take([study, ['who', curious], ['became', welcome], ['find', delighted, -.27]], intent, fond),
  'shipyard-2': take([welcome, ['told', address], ['enormously', awe], ['closes', study]], fond, intent),
  // She is still intrigued when she begins the admission. Carry the
  // recovery through the ship's construction and into its naming.
  'shipyard-3': take([curious, ['scared', apprehensive, -.23], ['dim', concern], ['built', address],
    ['go', discovery]], intent, composed),
  'shipyard-4': take([discovery, ['lunar', recall], ['named', delighted]], composed, fond),
  // Hold the lens while each listener appears on the other side.
  'preface-0': take([address, ['father', recall], ['concerned', concern]], fond, uneasy),
  'preface-1': take([address, ['shown', awe], ['paradise', welcome]], composed, fond),
  'preface-2': take([address, ['aliens', study], ['curious', curious], ['meet', welcome]], intent, fond),
  'preface-3': take([welcome, ['possible', curious], ['you', delighted]], fond, composed),
  'preface-4': take([delighted, ['controls', address], ['barrier', concern]], composed, determined),
  // Mara calls the architect away from the console to the sunrise.
  'preface-5': take([eyeContact, ['sunrise', windowView], ['beautiful', wonder]], composed, fond),
  // On the private channel Sophia looks out toward the star she has
  // counted, then back to her father for the admission.
  'distress-1': take([tender, ['star', wonder], ['life', tender], ['not', remember],
    ['what', uncertain]], fond, feeling(.47, .36, -.15)),
  // Mara hears the fans stop.
  'charter-0': take([radio, ['fans', panel], ['off', checkFault]], focused, uneasy),

  // Minho answers his daughter privately, then addresses the whole ship.
  'crossing-0': take([listen, ['go', promise]], fond, composed),
  'crossing-1': take([promise, ['brace', steady], ['take', resolve]], composed, determined),
  'crossing-2': take([eyeContact, ['seconds', controls], ['jumping', flightClock]], determined, focused),
  'crossing-3': take([flightClock, ['twelve', overdue]], focused, uneasy),
  'crossing-4': take([overdue, ['rock', alarm]], uneasy, shaken),
  'arrival-dark-1': take([windowView, ['where', question]], uneasy, intent),
  'arrival-dark-2': take([controls, ['orbit', readLog], ['above', windowView], ['something', disbelief]], focused, uneasy),
  // Sophia watches the light through the window while it counts, and
  // turns to her father only when she can say what it is doing.
  'arrival-dark-3': take([windowView, ['prime', question], ['star', windowView]], focused, intent),
  'arrival-dark-4': take([windowView, ['wait', disbelief], ['next', windowView]], focused, intent),
  'arrival-dark-5': take([windowView, ['we', promise], ['here', relief], ['but', danger, -.14]], intent, uneasy),

  // The captain checks the backup as Mara traces the fault.
  'air-loss-0': take([panel, ['breaker', checkFault], ['oxygen', radio]], uneasy, focused),
  'air-loss-1': take([listen, ['backup', question]], intent, uneasy),
  'air-loss-2': take([disbelief, ['worked', radio], ['yesterday', remember], ['tested', regret]], uneasy, shaken),
  'air-loss-3': take([readLog, ['twenty', eyeContact], ['reserve', resolve]], uneasy, determined),
  'kite-0': take([panel, ['breaker', compare], ['what', question]], focused, uneasy),
  'kite-1': take([question, ['coding', controls], ['kite', radio]], uneasy, intent),

  'restored-0': take([listen, ['power', panel], ['held', reassure]], focused, fond),
  'restored-1': take([reassure, ['buoy', controls], ['pulse', listen]], fond, intent),
  'decoded-0': take([controls, ['coastline', wonder], ['inland', compare]], focused, fond),
  'decoded-1': take([windowView, ['ready', controls]], focused, determined),
  'inbound-0': take([controls, ['two', relief], ['four', eyeContact]], focused, composed),
  'inbound-1': take([eyeContact, ['engineering', panel], ['hand', confide]], composed, uneasy),
  'safe-dock-0': take([controls, ['green', relief], ['readings', hope]], focused, fond),
  'chart-dock-0': take([reassure, ['buoy', readLog], ['saved', wonder]], composed, fond),
  'voice-dock-0': take([eyeContact, ['channel', tender], ['recorded', relief]], composed, fond),

  // Address the player directly. Mara checks the failed panel just once.
  'your-watch-0': take([confide, ['architect', eyeContact], ['architect', compare, .97],
    ['keep', eyeContact], ['breathing', resolve]], composed, determined),
  'your-watch-1': take([steady, ['ship', compare], ['fix', promise]], focused, fond),
};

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

// One inflection within the larger pose. The eyes hold the listener on
// this word. A brow moves first, followed by the cheek and then the chin.
// Negative squint opens the eyes. Tilt and corner lift are unilateral.
// Seconds from the stressed word to the chin's deepest point, then
// seconds to recover. A startled lift can be fast. Regret lingers.
const catchBreath = { brow:.15, tilt:.11, squint:-.18, nod:-.056, arch:.08, peak:.11, recovery:.78 };
const concede = { brow:.08, tilt:-.16, squint:.07, nod:.073, arch:.19, asymmetry:-.07, peak:.26, recovery:.54 };
const challenge = { brow:-.04, tilt:.29, squint:.14, nod:-.037, arch:-.10, asymmetry:.08, peak:.21, recovery:.66 };
const underline = { brow:-.09, tilt:-.08, squint:.12, nod:.082, arch:-.13, peak:.14, recovery:.39 };
const ache = { brow:.045, tilt:-.12, squint:.095, nod:.06, arch:.25, asymmetry:-.095, peak:.36, recovery:.94 };
const soften = { brow:.05, tilt:.12, squint:.12, nod:.04, arch:.13, asymmetry:.10, smile:.08, peak:.32, recovery:.71 };
const realise = { brow:.12, tilt:.21, squint:-.10, nod:-.055, arch:-.10, peak:.17, recovery:.51 };

// Word positions come from the actual recording. Choose a contrast, a
// discovery or an admission, rather than animating every accented syllable.
const inflections = {
  'lost-0': [['kid', soften], ['forever', concede]],
  'lost-1': [['noticed', realise]],
  'lost-2': [['interesting', realise], ['patterns', underline]],
  'lost-3': [['twice', underline]],
  'lost-4': [['eleven', realise]],
  'lost-5': [['prime', catchBreath]],
  'lost-6': [['seven', realise], ['two', underline]],
  'shipyard-0': [['order', underline]],
  'shipyard-1': [['who', realise], ['find', underline]],
  'shipyard-2': [['enormously', catchBreath]],
  'shipyard-3': [['curious', realise], ['scared', ache], ['built', underline], ['look', soften]],
  'shipyard-4': [['stargazer', underline]],
  'preface-3': [['you', underline]],
  'preface-4': [['barrier', underline]],
  'preface-5': [['beautiful', soften]],
  'distress-1': [['half', soften], ['what', concede]],
  'crossing-0': [['out', soften]],
  'crossing-2': [['jumping', underline]],
  'arrival-dark-1': [['where', challenge]],
  'arrival-dark-2': [['four', underline], ['something', realise]],
  'arrival-dark-3': [['prime', realise]],
  'arrival-dark-4': [['wait', realise], ['eleven', underline]],
  'arrival-dark-5': [['finally', realise]],
  'charter-0': [['fans', catchBreath]],
  'air-loss-0': [['oxygen', underline]],
  'air-loss-1': [['backup', realise]],
  'air-loss-2': [['myself', concede]],
  'air-loss-3': [['reserve', underline]],
  'kite-0': [['again', challenge]],
  'kite-1': [['kite', realise]],
  'your-watch-0': [['breathing', underline]],
  'your-watch-1': [['together', soften], ['fix', underline]],
  'restored-0': [['still', realise], ['held', soften]],
  'restored-1': [['pulse', catchBreath]],
  'decoded-0': [['coastline', catchBreath]],
  'decoded-1': [['both', underline]],
  'inbound-0': [['two', soften]],
  'inbound-1': [['hand', concede]],
  'safe-dock-0': [['green', soften]],
  'voice-dock-0': [['recorded', soften]],
  'chart-dock-0': [['buoy', realise]],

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

export function accentTimes(clip, starts) {
  return (inflections[clip] ?? []).map(([word]) => starts?.[word]/100).filter(Number.isFinite);
}

function inflect(result, clip, seconds, starts) {
  for (const [word, feeling] of inflections[clip] ?? []) {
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
  const viewer = viewerMark(person);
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
  return answer;
}

function closeUpReaction({ poses, from, to }, seconds, starts) {
  const [word,,delay = 0] = poses.at(-1);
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
// line. Positive inner-brow lift conveys worry. Negative values knit the
// brows in concentration. Press is applied only when the lips are closed.
export function subtext(clip,seconds,starts) {
  if (opening[clip]?.poses) return closeUpReaction(opening[clip], seconds, starts);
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
      return { inner:0, press:0, incline:0 };
  }
}

/** Sample on the recording clock. Replaying or seeking needs no previous frame. */
export function direction(clip, seconds, duration, starts) {
  const line = opening[clip]?.poses ?? performances[clip];
  if (!Array.isArray(line)) return { ...rest };
  const result = { ...line[0] };
  for (let i = 1; i < line.length; i++) {
    const [word, target, delay = 0] = line[i];
    const mark = starts?.[word];
    const onset = Number.isFinite(mark) ? mark / 100 : duration * i / line.length;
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
  inflect(result, clip, seconds, starts);
  return result;
}
