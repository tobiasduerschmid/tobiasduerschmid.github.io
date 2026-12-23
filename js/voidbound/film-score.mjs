// The score of the film: what every line means, in one place. A writer says
// here whom a line is for, what the person feels, where the eyes go and which
// words carry the feeling, all tied to words of the recording. The rules that
// turn it into movement are in acting.mjs, delivery.mjs and js/face-engine/.
// The speaker of a line is named in narrative.mjs. A line is its scene and its
// place in the scene, counted from 0.
//
// to         whom the first word is for: a person, the viewer, the crew on the
//            intercom, or the speaker's own self
// mood       what the speaker feels at the breath before the first word:
//            [emotion, level from 0 to 1]
// looks      the pose at the start, then [word, pose, delay in seconds]. A pose
//            can be toward(somebody). Without looks and without blocking the
//            speaker looks at `to`.
// undertone  the slow feeling under the line, from and to. It changes with the
//            last look.
// accents    [word, inflection]: the words on which the face makes a point
// cues       feelings on words, in the format of createEmotionTrack
// speech     how far jaw and lips go, in the format of createSpeechTrack
// blocking   gaze, head and face in one list, in place of looks and undertone:
//            the start, then [word, change, delay in seconds]
// end        'hold' if the last feeling stays up to the cut, else 'ease'
// Written down already, but not read yet:
// stress     from 0, calm, to 1, an emergency
// before     what the speaker follows in silence before the line
import {
  ache, address, alarm, apprehensive, awe, catchBreath, challenge, checkFault, compare, composed, concede, concern,
  confide, controls, curious, danger, delighted, determined, disbelief, discovery, eyeContact, feeling, flightClock,
  focused, fond, hope, intent, listen, marks, neutral, overdue, panel, promise, question, radio, readLog, realise,
  reassure, recall, regret, relief, remember, resolve, shaken, skyward, soften, steady, study, tender, toward,
  uncertain, underline, uneasy, welcome, windowView, wonder,
} from './poses.mjs';

// Fills in what a writer leaves out: the line is calm and marks nothing.
function notes(line) {
  const looks = line.blocking ? [] : [toward(line.to)];
  return { looks, accents:[], cues:[], stress:0, end:'ease', ...line };
}

export const filmScore = {
  // A star that counts. Sophia tells us about the night in her childhood that
  // changed the world. She only looks away once, at the seventh dim.

  // She is back in that night for a moment.
  'lost-0': notes({
    to:'viewer',
    looks:[address, ['kid', recall], ['changed', address]],
    undertone:[fond, composed],
    accents:[['kid', soften], ['forever', concede]],
    cues:[{ at:'changed', emotion:{ smile:-.15, inner:.35, press:.4 }, offset:-.24, attack:.74, hold:1.8 }],
  }),
  // The child notices that one star behaves oddly.
  'lost-1': notes({
    to:'viewer',
    looks:[address, ['stars', recall], ['noticed', awe], ['dimming', study]],
    undertone:[composed, intent],
    accents:[['noticed', realise]],
  }),
  // She leads us towards the puzzle.
  'lost-2': notes({
    to:'viewer',
    looks:[study, ['interesting', curious], ['patterns', discovery]],
    undertone:[intent, fond],
    accents:[['interesting', realise], ['patterns', underline]],
    cues:[{ at:'interesting', emotion:'interest', intensity:.56, offset:-.12, hold:.56 }],
  }),
  // The first group of dims.
  'lost-3': notes({
    to:'viewer',
    looks:[discovery, ['twice', curious], ['bright', address]],
    undertone:[fond, composed],
    accents:[['twice', underline]],
  }),
  // She counts along with the star, and shares the last number with us before
  // she reveals the pattern.
  'lost-4': notes({
    to:'viewer',
    looks:[address, ['five', curious], ['seven', skyward], ['eleven', discovery]],
    undertone:[composed, intent],
    accents:[['eleven', realise]],
  }),
  // She lets us in on the answer.
  'lost-5': notes({
    to:'viewer',
    looks:[discovery, ['prime', delighted]],
    undertone:[intent, fond],
    accents:[['prime', catchBreath]],
  }),
  // The star really counts, and it never stops.
  'lost-6': notes({
    to:'viewer',
    looks:[delighted, ['primes', address], ['hundred', curious], ['again', discovery]],
    undertone:[fond, intent],
    accents:[['seven', realise], ['two', underline]],
  }),

  // So we built a ship.

  // No natural thing counts primes.
  'shipyard-0': notes({
    to:'viewer',
    looks:[address, ['primes', study]],
    undertone:[composed, intent],
    accents:[['order', underline]],
  }),
  // The question that made her an astrophysicist.
  'shipyard-1': notes({
    to:'viewer',
    looks:[study, ['who', curious], ['became', welcome], ['find', delighted, -.27]],
    undertone:[intent, fond],
    accents:[['who', realise], ['find', underline]],
  }),
  // The size of the thing leaves her in awe.
  'shipyard-2': notes({
    to:'viewer',
    looks:[welcome, ['told', address], ['enormously', awe], ['closes', study]],
    undertone:[fond, intent],
    accents:[['enormously', catchBreath]],
  }),
  // She is still intrigued when she begins the admission. She recovers while
  // she tells of the ship's construction.
  'shipyard-3': notes({
    to:'viewer',
    looks:[curious, ['scared', apprehensive, -.23], ['dim', concern], ['built', address], ['go', discovery]],
    undertone:[intent, composed],
    accents:[['curious', realise], ['scared', ache], ['built', underline], ['look', soften]],
    cues:[{ at:'scared', emotion:{ inner:.81, squint:-.25, incline:-.44, press:.42 }, offset:-.24, attack:.47,
      until:'we', release:.72 }],
  }),
  // She is proud of the ship when she names it.
  'shipyard-4': notes({
    to:'viewer',
    looks:[discovery, ['lunar', recall], ['named', delighted]],
    undertone:[composed, fond],
    accents:[['stargazer', underline]],
  }),

  // One last sunrise. Sophia introduces the crew and keeps the lens while each
  // of them appears on the other side.

  // Her father, whom she loves, is worried.
  'preface-0': notes({
    to:'viewer',
    looks:[address, ['father', recall], ['concerned', concern]],
    undertone:[fond, uneasy],
    cues:[
      { at:'father', emotion:'affection', intensity:.72, offset:-.16, hold:.7 },
      { at:'danger', emotion:'concern', intensity:.82, offset:-.24, attack:.49, hold:1.1 },
    ],
  }),
  // Malik believes, and she respects that.
  'preface-1': notes({
    to:'viewer',
    looks:[address, ['shown', awe], ['paradise', welcome]],
    undertone:[composed, fond],
    cues:[{ at:'paradise', emotion:'relief', intensity:.5, offset:-.23 }],
  }),
  // Mara hopes for somebody to meet, and it is catching.
  'preface-2': notes({
    to:'viewer',
    looks:[address, ['aliens', study], ['curious', curious], ['meet', welcome]],
    undertone:[intent, fond],
    cues:[{ at:'curious', emotion:'interest', intensity:.76, offset:-.13 }],
  }),
  // She thanks the player.
  'preface-3': notes({
    to:'viewer',
    looks:[welcome, ['possible', curious], ['you', delighted]],
    undertone:[fond, composed],
    accents:[['you', underline]],
  }),
  // How much depends on the player's software.
  'preface-4': notes({
    to:'viewer',
    looks:[delighted, ['controls', address], ['barrier', concern]],
    undertone:[composed, determined],
    accents:[['barrier', underline]],
  }),
  // Mara calls the architect away from the console to the sunrise. She has seen
  // it already and smiles before she speaks.
  'preface-5': notes({
    to:'viewer',
    mood:['joy', .5],
    looks:[eyeContact, ['sunrise', windowView], ['beautiful', wonder]],
    undertone:[composed, fond],
    accents:[['beautiful', soften]],
    cues:[{ at:'beautiful', emotion:'joy', intensity:.7, offset:-.23 }],
    end:'hold',
  }),

  // Private channel.

  // Malik turns from his instruments to the captain and puts the call through.
  'distress-0': notes({
    to:'captain',
    undertone:[neutral, neutral],
    blocking:[
      { gazeX:.19, gazeY:.4, nod:.13, turn:.07, inner:-.14 },
      ['your', { ...marks.pilot.captain, brow:.16, inner:.18, smile:.15, incline:-.22 }],
      ['private', { brow:.04, smile:.045, lean:.26, press:.2 }],
    ],
  }),
  // Sophia looks out toward the star she has counted, then back to her father
  // for the admission. Her small smile for the star dies on “my life”, before
  // she says that it has not brought an answer.
  'distress-1': notes({
    to:'captain',
    mood:['longing', .5],
    looks:[tender, ['star', wonder], ['life', tender], ['not', remember], ['what', uncertain]],
    undertone:[fond, feeling(.47, .36, -.15)],
    accents:[['half', soften], ['what', concede]],
    cues:[
      { at:'star', emotion:{ smile:.14 }, offset:-.2, until:'life', release:.5 },
      { at:'life', emotion:{ smile:0 }, offset:-.25, attack:.5, until:'not', release:.5 },
      { at:'what', emotion:'concern', intensity:.44, offset:-.11, hold:Infinity },
    ],
    end:'hold',
  }),

  // Twelve seconds. Minho answers his daughter privately, then addresses the
  // whole ship.

  // He says yes to her.
  'crossing-0': notes({
    to:'hana',
    looks:[listen, ['go', promise]],
    undertone:[fond, composed],
    accents:[['out', soften]],
    speech:{ jaw:.95, lips:.97 },
    cues:[
      { at:"let's", emotion:'affection', intensity:.62, attack:.41, hold:.52 },
      { at:'out', emotion:{ lean:.42 }, offset:-.11, attack:.52 },
    ],
  }),
  // The order to jump, first to everybody, then to Malik.
  'crossing-1': notes({
    to:'crew',
    looks:[promise, ['brace', steady], ['take', resolve]],
    undertone:[composed, determined],
  }),
  // Malik reports, checks the time and jumps.
  'crossing-2': notes({
    to:'captain',
    looks:[eyeContact, ['seconds', controls], ['jumping', flightClock]],
    undertone:[determined, focused],
    accents:[['jumping', underline]],
  }),
  // He reads the clock aloud. At twelve they should be out.
  'crossing-3': notes({
    to:'self',
    looks:[flightClock, ['twelve', overdue]],
    undertone:[focused, uneasy],
  }),
  // The impact.
  'crossing-4': notes({
    to:'captain',
    looks:[overdue, ['rock', alarm]],
    undertone:[uneasy, shaken],
  }),

  // Under another sun.

  // The ship fell out of the jump. Malik finishes the shutdown check, looks out
  // in the pause and finds that the antenna is gone.
  'arrival-dark-0': notes({
    to:'captain',
    mood:['strain', .5],
    undertone:[neutral, neutral],
    blocking:[
      { gazeX:.18, gazeY:.54, nod:.17, turn:.08, brow:-.16, inner:-.21, press:.32, lean:.38 },
      ['offline', { gazeX:.46, gazeY:-.16, nod:-.12, turn:.19, brow:.14, inner:.06, lean:-.19 }, .24],
      ['lost', { gazeX:-.34, gazeY:.57, turn:-.15, nod:.2, squint:.1, lean:.35 }],
      ['antenna', { brow:.06, arch:.26, inner:.54, squint:-.19, smile:-.25, press:.48, incline:-.18 }],
    ],
    cues:[{ at:'antenna', emotion:'alarm', intensity:.41, attack:.19 }],
  }),
  // Minho wants to know one thing.
  'arrival-dark-1': notes({
    to:'pilot',
    looks:[windowView, ['where', question]],
    undertone:[uneasy, intent],
    accents:[['where', challenge]],
  }),
  // Malik reads out the orbit, looks up and has no word for what he sees.
  'arrival-dark-2': notes({
    to:'captain',
    looks:[controls, ['orbit', readLog], ['above', windowView], ['something', disbelief]],
    undertone:[focused, uneasy],
    accents:[['four', underline], ['something', realise]],
  }),
  // Sophia watches the light through the window while it counts. She turns to
  // her father only when she can say what it is doing.
  'arrival-dark-3': notes({
    to:'self',
    looks:[windowView, ['prime', question], ['star', windowView]],
    undertone:[focused, intent],
    accents:[['prime', realise]],
  }),
  // She has counted seven and waits for the next prime.
  'arrival-dark-4': notes({
    to:'self',
    looks:[windowView, ['wait', disbelief], ['next', windowView]],
    undertone:[focused, intent],
    accents:[['wait', realise], ['eleven', underline]],
  }),
  // Eleven, as she said. They have arrived, and then she sees how close they are.
  'arrival-dark-5': notes({
    to:'self',
    before:{ follows:'count' },
    looks:[windowView, ['we', promise], ['here', relief], ['but', danger, -.14]],
    undertone:[intent, uneasy],
    accents:[['finally', realise]],
    cues:[
      { at:'finally', emotion:'relief', offset:-.11, attack:.54, hold:.64, release:.51 },
      { at:'but', emotion:'alarm', intensity:.5, offset:-.16, attack:.24 },
    ],
    end:'hold',
  }),

  // A break in the clouds.

  // Mara has heard the fans stop and is worried before she calls.
  'charter-0': notes({
    to:'captain',
    mood:['concern', .45],
    looks:[radio, ['fans', panel], ['off', panel]],
    undertone:[focused, uneasy],
    accents:[['fans', catchBreath]],
    cues:[{ at:'off', emotion:'concern', intensity:.75, offset:-.3, attack:.22 }],
    end:'hold',
  }),

  // Reserve air only.

  // Mara traces the fault and finds out what is lost.
  'air-loss-0': notes({
    to:'captain',
    looks:[panel, ['breaker', checkFault], ['oxygen', radio]],
    undertone:[uneasy, focused],
    accents:[['oxygen', underline]],
    cues:[
      { at:'lost', emotion:'alarm', intensity:.45, offset:-.14, attack:.19, hold:.13 },
      { at:'oxygen', emotion:'resolve', intensity:.5, attack:.42, hold:.46 },
    ],
  }),
  // Minho hears her out and asks for the backup.
  'air-loss-1': notes({
    to:'engineer',
    looks:[listen, ['backup', question]],
    undertone:[intent, uneasy],
    accents:[['backup', realise]],
  }),
  // She had tested it herself, and blames herself.
  'air-loss-2': notes({
    to:'captain',
    looks:[disbelief, ['worked', radio], ['yesterday', remember], ['tested', regret]],
    undertone:[uneasy, shaken],
    accents:[['myself', concede]],
    cues:[
      { at:'yesterday', emotion:'concern', intensity:.71, offset:-.21, attack:.45, hold:.52 },
      { at:'myself', emotion:'regret', intensity:.69, offset:-.24, hold:.52 },
    ],
  }),
  // He seals the cabins and counts his people.
  'air-loss-3': notes({
    to:'crew',
    looks:[readLog, ['twenty', eyeContact], ['reserve', resolve]],
    undertone:[uneasy, determined],
    accents:[['reserve', underline]],
  }),

  // Meet Kite.

  // Mara could fix it by hand, but that would not last.
  'kite-0': notes({
    to:'self',
    looks:[panel, ['breaker', compare], ['what', question]],
    undertone:[focused, uneasy],
    accents:[['again', challenge]],
  }),
  // She wakes the ship's coding agent and asks it for help.
  'kite-1': notes({
    to:'self',
    looks:[question, ['coding', controls], ['kite', radio]],
    undertone:[uneasy, intent],
    accents:[['kite', realise]],
  }),
  // Kite offers to help. It has no face.
  'kite-2': notes({ to:'engineer', looks:[], undertone:[neutral, neutral] }),

  // Keep the crew breathing.

  // Minho hands the ship to the player, then gives Malik his order.
  'your-watch-0': notes({
    to:'viewer',
    looks:[confide, ['architect', eyeContact], ['architect', compare, .97], ['keep', eyeContact],
      ['breathing', resolve]],
    undertone:[composed, determined],
    accents:[['breathing', underline]],
  }),
  // Mara checks the failed panel just once. Then she stands by the player.
  'your-watch-1': notes({
    to:'viewer',
    mood:['affection', .35],
    looks:[steady, ['ship', compare], ['fix', promise]],
    undertone:[focused, fond],
    accents:[['together', soften], ['fix', underline]],
    end:'hold',
  }),

  // After the repairs.

  // Let the sound of the fans register before Mara gives the student credit.
  'restored-0': notes({
    to:'viewer',
    looks:[listen, ['power', panel], ['held', reassure]],
    undertone:[focused, fond],
    accents:[['still', realise], ['held', soften]],
    cues:[
      { at:'turning', emotion:'relief', intensity:.55, offset:-.33, attack:.54 },
      { at:'fix', emotion:'joy', intensity:.68, offset:-.18, attack:.49, hold:.68 },
    ],
  }),
  // Her attention shifts back to the radio.
  'restored-1': notes({
    to:'viewer',
    looks:[reassure, ['buoy', controls], ['pulse', listen]],
    undertone:[fond, intent],
    accents:[['pulse', catchBreath]],
    cues:[{ at:'pulse', emotion:'interest', intensity:.58, offset:-.17, attack:.34 }],
  }),
  // Mara sees a coast where no one has been.
  'decoded-0': notes({
    to:'viewer',
    looks:[controls, ['coastline', wonder], ['inland', compare]],
    undertone:[focused, fond],
    accents:[['coastline', catchBreath]],
  }),
  // Malik wants to land, and soon.
  'decoded-1': notes({
    to:'viewer',
    looks:[windowView, ['ready', controls]],
    undertone:[focused, determined],
    accents:[['both', underline]],
  }),
  // The pods are down and everybody is well.
  'inbound-0': notes({
    to:'viewer',
    looks:[controls, ['two', relief], ['four', eyeContact]],
    undertone:[focused, composed],
    accents:[['two', soften]],
  }),
  // Mara asks the player for a hand.
  'inbound-1': notes({
    to:'viewer',
    looks:[eyeContact, ['engineering', panel], ['hand', confide]],
    undertone:[composed, uneasy],
    accents:[['hand', concede]],
  }),
  // The two bottles. The last picture has no faces in its corners.
  'reunion-0': notes({ to:'viewer', undertone:[neutral, neutral] }),
  'reunion-1': notes({ to:'captain', undertone:[neutral, neutral] }),
  'reunion-2': notes({ to:'hana', undertone:[neutral, neutral] }),
  // Both pods are home, with time to spare.
  'safe-dock-0': notes({
    to:'viewer',
    looks:[controls, ['green', relief], ['readings', hope]],
    undertone:[focused, fond],
    accents:[['green', soften]],
    cues:[{ at:'green', emotion:'relief', intensity:.71, offset:-.22, attack:.49, hold:.87 }],
  }),
  // The player kept the channel open, and there is something to hear.
  'voice-dock-0': notes({
    to:'viewer',
    looks:[eyeContact, ['channel', tender], ['recorded', relief]],
    undertone:[composed, fond],
    accents:[['recorded', soften]],
    cues:[
      { at:'kept', emotion:'affection', intensity:.52, offset:-.17, until:'open' },
      { at:'sophia', emotion:'joy', intensity:.57, offset:-.23, hold:.77 },
    ],
  }),
  // The pods found home on coordinates alone.
  'chart-dock-0': notes({
    to:'viewer',
    looks:[reassure, ['buoy', readLog], ['saved', wonder]],
    undertone:[composed, fond],
    accents:[['buoy', realise]],
    cues:[
      { at:'alone', emotion:'relief', intensity:.58, offset:-.24 },
      { at:'buoy', emotion:'interest', intensity:.72, offset:-.28, until:'charts' },
    ],
  }),
};

// The people Sophia introduces in the preface, who listen while she speaks.
// One of `names` brings them into the picture, and `beat` is the word that
// moves them. `reactions` says how strongly each control answers to each stage
// of being introduced. Mara acknowledges the introduction, the pilot lifts his
// eyes from the controls, and Minho lets his guard down at “my father”.
export const rollCall = [
  { person:'engineer', names:['mara','engineer'], beat:'curious', reactions:{
    brow:{ register:.17, settle:-.17, glance:.21 },
    tilt:{ glance:.19 },
    asymmetry:{ settle:.18 },
    smile:{ settle:.22, respond:.19 },
    squint:{ settle:.14, respond:.11 },
    incline:{ settle:.17 },
    nod:{ nod:.14 },
    turn:{ settle:-.06, glance:.18 },
  } },
  { person:'pilot', names:['malik','pilot'], beat:'shown', reactions:{
    brow:{ register:.16, respond:.13 },
    tilt:{ register:.19 },
    smile:{ settle:.16, respond:.15 },
    squint:{ settle:.07, respond:-.19 },
    nod:{ constant:.15, settle:-.24, respond:-.15 },
    turn:{ settle:.11, respond:.16 },
  } },
  { person:'captain', names:['captain','minho'], beat:'danger', reactions:{
    brow:{ constant:-.11, register:.19, respond:-.17 },
    inner:{ register:.23, respond:.18 },
    smile:{ settle:.32, respond:-.21 },
    squint:{ settle:.16, respond:-.08 },
    incline:{ settle:-.29, respond:.24 },
    nod:{ nod:.12, respond:.11 },
    turn:{ settle:-.08 },
  } },
];
