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
//            can be toward(somebody), with the expression of another pose.
//            Without looks and without blocking the speaker looks at `to`.
// plannedTurns  let the eyes lead one continuous turn through the looks
//            of consecutive lines, even across a very short pause
// undertone  the slow feeling under the line, from and to. It changes with the
//            last look, or on a word given as the third
// accents    [word, inflection]: the words on which the face makes a point
// cues       feelings on words, in the format of createEmotionTrack
// speech     how far jaw and lips go, in the format of createSpeechTrack, and
//            `effort`: 0 as recorded to 1, a loud and urgent call with wide vowels
// stay       [first word, last word]: the eyes stay with the listener, and calmer,
//            from one to the other, for a phrase that matters without a stressed
//            word
// blocking   gaze, head and face in one list, in place of looks and undertone:
//            the start, then [word, change, delay in seconds]
// end        'hold' if the last feeling stays up to the cut, else 'ease'
// stress     from 0, calm, to 1, an emergency: the breath is quick and high, and
//            above .5 the eyes hurry from one point to the next
// before     what the speaker follows in silence before the line
// listens    whether the speaker stays in the picture until their next line, however long that takes
import {
  ache, address, alarm, apprehensive, awe, calling, catchBreath, challenge, checkFault, compare, composed, concede, concern,
  confide, controls, counting, curious, danger, beaming, delighted, determined, disbelief, discovery, explain, eyeContact, feeling, flightClock,
  focused, fond, hope, intent, listen, lookBack, marks, neutral, overdue, panel, promise, question, radio, readLog, realise,
  reassure, recall, regret, relief, remember, resolve, secondGauge, shaken, skyward, soften, steady, study, tender, toward,
  uncertain, underline, uneasy, welcome, windowView, wonder,
} from './poses.mjs';

// Fills in what a writer leaves out: the line is calm and marks nothing.
function notes(line) {
  const looks = line.blocking ? [] : [toward(line.to)];
  return { looks, accents:[], cues:[], stress:0, end:'ease', ...line };
}

export const filmScore = {
  // A star that counts. Sophia tells us about the night in her childhood that
  // changed the world.

  // She is back in that night for a moment, and it is dear to her. Then the word
  // “forever” weighs on her.
  'lost-0': notes({
    to:'viewer',
    mood:['affection', .3],
    looks:[address, ['kid', recall], ['changed', address]],
    undertone:[fond, composed],
    accents:[['kid', soften], ['forever', concede]],
    cues:[{ at:'changed', emotion:{ smile:-.15, inner:.35, press:.4 }, offset:-.24, attack:.74, hold:1.8 }],
  }),
  // The child looks up without a plan, and notices that one star behaves oddly.
  'lost-1': notes({
    to:'viewer',
    mood:['interest', .3],
    looks:[address, ['stars', recall], ['noticed', awe], ['dimming', study]],
    undertone:[composed, intent],
    accents:[['noticed', realise]],
    cues:[{ at:'noticed', emotion:'interest', intensity:.5, offset:-.2 }],
  }),
  // She knows what is coming and leads us towards the puzzle.
  'lost-2': notes({
    to:'viewer',
    mood:['interest', .44],
    looks:[study, ['interesting', curious], ['patterns', discovery]],
    undertone:[intent, fond],
    accents:[['interesting', realise], ['patterns', underline]],
    cues:[{ at:'interesting', emotion:'interest', intensity:.62, offset:-.12, hold:.56 }],
  }),
  // The first group of dims. She lets us find out for ourselves.
  'lost-3': notes({
    to:'viewer',
    mood:['interest', .33],
    looks:[discovery, ['twice', curious], ['bright', address]],
    undertone:[fond, composed],
    accents:[['twice', underline]],
  }),
  // She counts along with the star. With each number her smile comes and goes, a
  // little further each time, because she knows what they are.
  'lost-4': notes({
    to:'viewer',
    mood:['interest', .39],
    looks:[address, ['five', curious], ['seven', skyward], ['eleven', discovery]],
    undertone:[composed, intent],
    accents:[['eleven', realise]],
    cues:[
      { at:'three', emotion:'interest', intensity:.44, hold:.5 },
      { at:'five', emotion:'interest', intensity:.55, hold:.5 },
      { at:'seven', emotion:'interest', intensity:.66, hold:.5 },
    ],
  }),
  // She holds the answer back until she says it. Then she is as happy about it as
  // she was that night.
  'lost-5': notes({
    to:'viewer',
    mood:['joy', .33],
    looks:[discovery, ['prime', delighted]],
    undertone:[intent, fond],
    accents:[['prime', catchBreath]],
    cues:[{ at:'prime', emotion:'joy', intensity:.77, offset:-.2, hold:.9 }],
    end:'hold',
  }),
  // The star really counts, and it never stops. The joy of it stays with her.
  'lost-6': notes({
    to:'viewer',
    mood:['joy', .39],
    looks:[delighted, ['primes', address], ['hundred', curious], ['again', discovery]],
    undertone:[fond, intent],
    accents:[['seven', realise], ['two', underline]],
    end:'hold',
  }),

  // So we built a ship.

  // Still smiling at the count restarting. Let the discovery turn into a question.
  'shipyard-0': notes({
    to:'viewer',
    mood:['interest', .25],
    looks:[discovery, ['nature', welcome], ['primes', curious]],
    undertone:[fond, neutral],
    end:'hold',
  }),
  // The question of the whole world became hers. She is proud of it.
  'shipyard-1': notes({
    to:'viewer',
    mood:['interest', .39],
    looks:[curious, ['who', discovery], ['became', welcome], ['find', delighted, -.27]],
    undertone:[neutral, fond],
    accents:[['who', realise], ['find', underline]],
    cues:[{ at:'astrophysicist', emotion:'joy', intensity:.5, offset:-.2 }],
  }),
  // The size of the thing leaves her in awe, after all these years.
  'shipyard-2': notes({
    to:'viewer',
    mood:['interest', .33],
    looks:[welcome, ['told', address], ['enormously', awe], ['closes', study]],
    undertone:[fond, intent],
    accents:[['enormously', catchBreath]],
  }),
  // A brief check on “scared”. Her eyes stay on the puzzle as the tension
  // leaves her mouth, just before the laugh about building a ship.
  'shipyard-3': notes({
    to:'viewer',
    mood:['interest', .33],
    looks:[curious, ['scared', apprehensive, -.23], ['dim', awe], ['built', address], ['go', discovery]],
    undertone:[intent, composed],
    stay:[['able', 'dim']],
    accents:[['curious', realise], ['built', underline], ['look', soften]],
    cues:[
      { at:'scared', emotion:{ inner:.39, arch:.06, squint:-.21, incline:-.21 }, offset:-.3, attack:.42,
        until:'star', release:.7 },
      { at:'scared', emotion:{ smile:-.43, press:.23 }, offset:-.3, attack:.42, until:'who', release:.87 },
      { at:'we', emotion:'resolve', intensity:.4, offset:-.25 },
    ],
  }),
  // She remembers the lunar base, and is proud of the ship when she names it.
  'shipyard-4': notes({
    to:'viewer',
    mood:['joy', .33],
    looks:[discovery, ['lunar', lookBack], ['named', delighted]],
    undertone:[composed, fond],
    accents:[['stargazer', underline]],
    cues:[{ at:'stargazer', emotion:'joy', intensity:.55, offset:-.2 }],
    end:'hold',
  }),

  // One last sunrise. Sophia introduces the crew. She looks at each of them as
  // they appear on the other side, each time in another way, and comes back to us.

  // She understands her father's caution. A steady look as she explains it.
  'preface-0': notes({
    to:'viewer',
    mood:['affection', .3],
    looks:[address, ['captain', toward('father', welcome), .12], ['father', recall, .2],
      ['concerned', address]],
    undertone:[fond, neutral],
    stay:[['is', 'concerned'], ['waiting', 'us']],
    cues:[
      { at:'father', emotion:'affection', intensity:.72, offset:-.16, hold:.7 },
      { at:'concerned', emotion:'concern', intensity:.38, offset:-.22, attack:.5, hold:.5 },
      { at:'danger', emotion:{ brow:-.08, inner:.4, arch:.09, squint:.04, smile:-.51, press:.23, incline:-.09 },
        intensity:.9, offset:-.36, attack:.5, hold:.57, release:1.55 },
    ],
  }),
  // Malik believes, and she respects that.
  'preface-1': notes({
    to:'viewer',
    mood:['affection', .25],
    looks:[address, ['malik', toward('malik')], ['pilot', address], ['shown', awe], ['paradise', welcome]],
    undertone:[composed, fond],
    cues:[{ at:'paradise', emotion:'relief', intensity:.5, offset:-.23 }],
  }),
  // Mara hopes for somebody to meet, and it is catching.
  'preface-2': notes({
    to:'viewer',
    mood:['interest', .3],
    looks:[address, ['mara', toward('mara', welcome)], ['engineer', address, .2], ['aliens', study], ['curious', curious], ['meet', welcome]],
    undertone:[intent, fond],
    cues:[{ at:'curious', emotion:'interest', intensity:.76, offset:-.13 }],
  }),
  // She turns to the player and thanks them. She means it.
  'preface-3': notes({
    to:'viewer',
    mood:['affection', .35],
    looks:[welcome, ['possible', curious], ['without', toward('lens')], ['you', toward('lens', beaming)]],
    undertone:[fond, composed],
    accents:[['you', underline]],
    cues:[{ at:'you', emotion:'joy', intensity:.5, offset:-.2 }],
    end:'hold',
  }),
  // How much depends on the player's software. “Your software” is still said to
  // the player's eyes. The thought of outer space sobers her.
  'preface-4': notes({
    to:'viewer',
    mood:['resolve', .25],
    looks:[toward('lens', beaming), ['controls', address], ['barrier', concern]],
    undertone:[composed, determined],
    accents:[['barrier', underline]],
  }),
  // Mara calls the player away from the console: “Hey” is said to their eyes, and
  // with “sunrise” she turns to the window, so that they look along. She has seen
  // it already and smiles before she speaks.
  'preface-5': notes({
    to:'viewer',
    mood:['joy', .35],
    looks:[toward('lens', eyeContact), ['sunrise', windowView], ['beautiful', wonder]],
    undertone:[composed, fond],
    accents:[['beautiful', soften]],
    cues:[
      { at:'hey', emotion:{ tilt:.35, asymmetry:.34, smile:.48 }, offset:-.24, attack:.37, hold:.28 },
      // For a moment the sight of Earth takes the smile off her face.
      { at:'earth', emotion:{ brow:.46, inner:.34, squint:-.42, smile:-.12 }, offset:-.48, attack:.56, hold:.54, release:.75 },
      { at:'beautiful', emotion:'joy', intensity:.8, offset:-.23 },
    ],
    end:'hold',
  }),

  // Private channel.

  // Malik turns from his instruments to the captain and puts the call through. He
  // guesses that it is not about the ship, and is discreet about it.
  'distress-0': notes({
    to:'captain',
    mood:['resolve', .15],
    speech:{ effort:.5 },
    undertone:[neutral, neutral],
    blocking:[
      { gazeX:.19, gazeY:.4, nod:.13, turn:.07, inner:-.14 },
      ['your', { ...marks.pilot.captain, brow:.12, inner:.18, smile:.19, asymmetry:.18, incline:-.17 }, -.11],
      ['private', { brow:-.08, smile:-.03, asymmetry:0, lean:.16, press:.24 }],
    ],
  }),
  // Sophia looks out toward the star she has counted, then back to her father
  // for the admission. Her small smile for the star dies on “my life”, before
  // she says that it has not brought an answer. On “there” she looks out once
  // more: she wants to go, and she is afraid of it.
  'distress-1': notes({
    to:'captain',
    mood:['longing', .5],
    looks:[tender, ['star', toward('star', wonder)], ['life', tender], ['not', remember], ['what', uncertain],
      ['there', toward('star')]],
    undertone:[fond, feeling(.47, .36, -.15), 'what'],
    accents:[['half', soften], ['what', concede]],
    cues:[
      // She waits for him to answer, with nothing to smile about.
      { at:0, emotion:{ smile:-.5 }, offset:-1, until:'star', release:.6 },
      { at:'star', emotion:{ smile:.14 }, offset:-.2, until:'life', release:.5 },
      { at:'life', emotion:{ smile:0 }, offset:-.25, attack:.5, until:'not', release:.5 },
      // It costs her something to admit that half a lifetime has brought no answer.
      { at:'not', emotion:{ inner:.51, tilt:.16, smile:-.29 }, offset:-.2, attack:1.25, until:'answer', release:.95 },
      { at:'what', emotion:'concern', intensity:.44, offset:-.11, hold:Infinity },
      // Her mood would lift the sad mouth half of the way back.
      { at:'what', emotion:{ smile:-.24 }, offset:-.11, hold:Infinity },
    ],
    end:'hold',
  }),

  // Twelve seconds. Minho answers his daughter privately, then addresses the
  // whole ship.

  // He is afraid for her, and says yes.
  'crossing-0': notes({
    to:'hana',
    mood:['affection', .4],
    looks:[listen, ['go', promise]],
    undertone:[fond, composed],
    accents:[['out', soften]],
    speech:{ jaw:.95, lips:.97 },
    cues:[
      { at:"let's", emotion:'affection', intensity:.62, attack:.41, hold:.52 },
      { at:'go', emotion:{ brow:.42, inner:.4, squint:-.08 }, intensity:.6, offset:-.12, attack:.34, hold:.25, release:.7 },
      // The corner of his mouth lifts first. His eyes soften as he finishes the promise.
      { at:'find', emotion:{ asymmetry:.24, tilt:-.13 }, offset:-.19, attack:.31, hold:.21, release:.55 },
      { at:'out', emotion:{ lean:.42, inner:.35, squint:.26 }, offset:-.11, attack:.52 },
    ],
  }),
  // The order to jump, first to everybody, then to Malik beside him. How close
  // they may go is meant for all. “No closer” is the one thing he insists on, and
  // once it is said his face loosens.
  'crossing-1': notes({
    to:'crew',
    mood:['resolve', .4],
    looks:[promise, ['brace', steady], ['malik', toward('pilot'), -.25], ['take', toward('pilot', resolve)],
      ['a', toward('crew', resolve)]],
    undertone:[composed, determined],
    cues:[{ at:'no', emotion:'resolve', intensity:.7, offset:-.1, attack:.25, hold:.5 }],
  }),
  // Malik reports, checks the time and jumps. He has done this many times.
  'crossing-2': notes({
    to:'captain',
    mood:['resolve', .3],
    speech:{ effort:.5 },
    looks:[eyeContact, ['seconds', controls], ['jumping', flightClock]],
    undertone:[determined, focused],
    accents:[['jumping', underline]],
  }),
  // He reads the clock aloud. At twelve they should be out, and they are not.
  'crossing-3': notes({
    to:'self',
    mood:['strain', .3],
    looks:[flightClock, ['twelve', overdue]],
    undertone:[focused, uneasy],
    cues:[{ at:'twelve', emotion:'concern', intensity:.4, offset:-.1 }],
    end:'hold',
  }),
  // The impact.
  'crossing-4': notes({
    to:'captain',
    mood:['alarm', .6],
    looks:[overdue, ['rock', alarm]],
    undertone:[uneasy, shaken],
    end:'hold',
  }),

  // Out of the jump.

  // The ship fell out of the jump. Malik calls it out, wide awake. He works against
  // his fear: his eyes drop to the console for the drive, go to a second instrument
  // in the pause and find that the antenna is gone. Nobody at home will hear them.
  'arrival-dark-0': notes({
    to:'captain',
    stress:.8,
    // His portrait looks up and far away. The chin has to come down for a report.
    mood:['tension', .24],
    speech:{ effort:.9 },
    undertone:[neutral, neutral],
    blocking:[
      { gazeX:-.3, gazeY:.6, nod:.17, turn:-.18, brow:-.36, inner:.52, arch:.23, squint:-.46, smile:-.35, press:.4, lean:.3 },
      ["drive's", { gazeX:.24, gazeY:1.25, nod:.27, turn:.1, brow:-.49, inner:.27, tilt:-.14, squint:.18, smile:-.29, press:.53, lean:.4 }, -.08],
      ['offline', secondGauge, .24],
      ['lost', { gazeX:-.34, gazeY:.8, turn:-.17, nod:.22, tilt:-.09, squint:-.16, lean:.31 }],
      ['antenna', { brow:-.12, arch:.31, inner:.76, squint:-.36, smile:-.41, press:.38, incline:-.14 }],
    ],
    cues:[{ at:'antenna', emotion:'alarm', intensity:.3, attack:.3 }],
    end:'hold',
  }),
  // Minho wants to know one thing.
  'arrival-dark-1': notes({
    to:'pilot',
    stress:.6,
    mood:['alarm', .35],
    looks:[windowView, ['where', question]],
    undertone:[uneasy, uneasy],
    accents:[['where', challenge]],
    end:'hold',
  }),
  // Malik reads out the orbit, looks up and has no word for what he sees. It is
  // on his face before he says “something”.
  'arrival-dark-2': notes({
    to:'captain',
    stress:.6,
    mood:['tension', .29],
    speech:{ effort:.6 },
    looks:[controls, ['orbit', readLog], ['above', windowView, -.16], ['something', toward('window', disbelief)]],
    undertone:[focused, uneasy],
    accents:[['four', underline], ['something', realise]],
    cues:[
      { at:'orbit', emotion:{ squint:.22, inner:-.1, smile:-.15 }, offset:-.27, attack:.55, until:'kilometres' },
      { at:'above', emotion:{ squint:-.29, brow:.23, inner:.46, tilt:.21, smile:-.1 }, offset:.05, attack:.52 },
    ],
    end:'hold',
  }),
  // Sophia has forgotten the danger. She watches the light through the window
  // while it counts, and hardly dares to say what it might be.
  'arrival-dark-3': notes({
    to:'self',
    mood:['interest', .44],
    looks:[windowView, ['prime', question], ['star', windowView]],
    undertone:[focused, intent],
    accents:[['prime', realise]],
    end:'hold',
  }),
  // She has counted seven. If the next one is eleven, it is her star. Her smile
  // makes room for the waiting.
  'arrival-dark-4': notes({
    to:'self',
    mood:['interest', .33],
    looks:[windowView, ['wait', disbelief], ['next', counting]],
    undertone:[focused, intent],
    accents:[['wait', realise], ['eleven', underline]],
    cues:[{ at:'next', emotion:'resolve', intensity:.25, offset:-.2, hold:.4 }],
  }),
  // Eleven, as she said. A lifetime of waiting ends in relief, and then she sees
  // how close they are.
  'arrival-dark-5': notes({
    to:'self',
    before:{ follows:'count' },
    mood:['resolve', .2],
    looks:[counting, ['we', promise], ['here', relief], ['but', danger, -.14]],
    undertone:[intent, uneasy],
    accents:[['finally', realise]],
    cues:[
      { at:'finally', emotion:'relief', offset:-.11, attack:.54, hold:.64, release:.51 },
      { at:'but', emotion:'alarm', intensity:.5, offset:-.16, attack:.24 },
    ],
    end:'hold',
  }),

  // The fans stop.

  // Mara has heard the fans stop. She knows what that means and is worried before
  // she calls.
  'charter-0': notes({
    to:'captain',
    stress:.5,
    mood:['worry', .7],
    speech:{ effort:.6 },
    looks:[calling, ['fans', panel], ['off', calling, -.2]],
    undertone:[uneasy, shaken],
    accents:[['fans', catchBreath]],
    cues:[
      // She steels herself in the pause after her name, then checks the vent.
      { at:'mara', emotion:{ brow:-.54, tilt:-.27, inner:.31, squint:.25, press:.68 }, offset:-.1, attack:.46, hold:.34, release:.5 },
      { at:'fans', emotion:{ squint:-.63, tilt:.19 }, offset:-.17, attack:.37, hold:.21 },
      { at:'off', emotion:'worry', intensity:.55, offset:-.3, attack:.4 },
    ],
    end:'hold',
  }),

  // A call from engineering.

  // Mara traces the fault and finds out what is lost. She stays an engineer: first
  // the facts.
  'air-loss-0': notes({
    to:'captain',
    stress:.5,
    mood:['strain', .4],
    looks:[panel, ['breaker', checkFault], ['oxygen', radio]],
    undertone:[uneasy, focused],
    accents:[['oxygen', underline]],
    cues:[
      { at:'lost', emotion:'alarm', intensity:.45, offset:-.14, attack:.3, hold:.13 },
      { at:'oxygen', emotion:'resolve', intensity:.5, attack:.42, hold:.46 },
    ],
  }),
  // Minho hears her out and hopes for the backup.
  'air-loss-1': notes({
    to:'engineer',
    stress:.5,
    mood:['concern', .3],
    looks:[listen, ['backup', question]],
    undertone:[intent, uneasy],
    accents:[['backup', realise]],
    end:'hold',
  }),
  // She had tested it herself. She does not understand it, and blames herself.
  'air-loss-2': notes({
    to:'captain',
    stress:.5,
    mood:['concern', .4],
    looks:[disbelief, ['worked', radio], ['yesterday', remember], ['tested', regret]],
    undertone:[uneasy, shaken],
    accents:[['myself', concede]],
    cues:[
      { at:'yesterday', emotion:'concern', intensity:.71, offset:-.21, attack:.45, hold:.52 },
      { at:'myself', emotion:'regret', intensity:.69, offset:-.24, hold:.52 },
    ],
    end:'hold',
  }),
  // He seals the cabins like a captain. Then he counts his people, his daughter
  // among them, and the worry stays on his face.
  'air-loss-3': notes({
    to:'crew',
    stress:.5,
    mood:['resolve', .4],
    looks:[readLog, ['twenty', eyeContact], ['reserve', resolve]],
    undertone:[determined, uneasy],
    accents:[['reserve', underline]],
    // Worry leads here. The usual concern draws the brows down, which looks stern on him.
    cues:[{ at:'twenty', emotion:{ brow:.1, inner:.62, arch:.29, squint:-.09, smile:-.28, press:.39, incline:-.18 },
      intensity:.6, offset:-.2, attack:.5 }],
    end:'hold',
  }),

  // Meet Kite.

  // Mara could fix it by hand, but she does not trust it to last.
  'kite-0': notes({
    to:'self',
    stress:.5,
    mood:['worry', .7],
    speech:{ effort:.4 },
    looks:[panel, ['breaker', compare], ['what', uncertain]],
    undertone:[uneasy, shaken],
    accents:[['again', concede]],
    cues:[
      { at:'reset', emotion:{ brow:-.44, inner:.28, squint:.25, tilt:.22 }, offset:-.16, attack:.39, hold:.65 },
      { at:'what', emotion:{ brow:.16, inner:.6, squint:-.6, press:.53 }, offset:-.25, attack:.4, until:'trips' },
      { at:'again', emotion:{ asymmetry:-.22, smile:-.57, press:.61 }, offset:-.2, attack:.46 },
    ],
    end:'hold',
  }),
  // She has an idea: she wakes the ship's coding agent, turns to its core and asks
  // for help. There is hope in it.
  'kite-1': notes({
    to:'self',
    mood:['worry', .7],
    speech:{ effort:.3 },
    looks:[uncertain, ['coding', controls], ['kite', toward('kite', uncertain), -.15]],
    undertone:[shaken, uneasy],
    accents:[['kite', realise]],
    // A little hope lifts the brows and loosens the mouth. It is no smile yet.
    cues:[
      { at:'coding', emotion:{ brow:-.41, inner:.36, squint:.16, press:.56 }, offset:-.19, attack:.56, until:'online' },
      { at:'kite', emotion:{ brow:.39, inner:.65, tilt:.28, arch:.2, squint:-.51, smile:-.3, press:.08 }, offset:-.2, attack:.43, hold:.38 },
      { at:'fix', emotion:{ brow:.14, inner:.65, arch:.33, tilt:-.18, smile:-.28, press:.14 }, offset:-.24, attack:.52 },
    ],
    end:'hold',
  }),
  // Kite offers to help. It has no face.
  'kite-2': notes({ to:'engineer', looks:[], undertone:[neutral, neutral] }),

  // Keep the crew breathing.

  // Minho turns to the player and hands over the ship, eye to eye. His eyes soften
  // on the word that honours them. Then he gives Malik his order and is the
  // captain again, and turns back to us.
  'your-watch-0': notes({
    to:'viewer',
    mood:['resolve', .3],
    looks:[toward('crew', confide), ["you're", toward('lens'), -.2], ['architect', toward('lens', eyeContact)],
      ['malik', toward('pilot', resolve), -.15], ["let's", toward('lens', resolve), -.15]],
    undertone:[composed, determined, 'then'],
    accents:[['breathing', underline]],
    cues:[{ at:'architect', emotion:'affection', intensity:.6, offset:-.25, attack:.45, hold:.7 }],
  }),
  // Mara turns from Minho to the player, makes a promise, and looks at nobody
  // else.
  'your-watch-1': notes({
    to:'viewer',
    mood:['affection', .35],
    looks:[toward('captain', steady), ['we', toward('lens')], ['ship', toward('lens', compare)],
      ['fix', toward('lens', promise)]],
    undertone:[focused, fond],
    accents:[['together', soften], ['fix', underline]],
    cues:[
      // One corner lifts at the memory of building her. The promise is firmer.
      { at:'ship', emotion:{ asymmetry:.39, inner:.28, tilt:.17 }, offset:-.2, attack:.46, hold:.35 },
      { at:"we'll", emotion:{ brow:-.2, inner:-.28, smile:.02, press:.41 }, offset:-.4, attack:.31, hold:.14, release:.32 },
      { at:'fix', emotion:'joy', intensity:.72, offset:-.04, attack:.58 },
    ],
    end:'hold',
  }),

  // Clip 1, after the first repair. Four feelings run through it and nobody names them:
  // the hope for an answer at last, how alone they are out here, the wonder of what they
  // see, and the fear of who may have built it.

  // Mara has cut the rail herself. She holds her breath and listens for the fans.
  'still-turning-0': notes({
    to:'crew',
    plannedTurns:true,
    stress:.35,
    mood:['tension', .35],
    looks:[checkFault, ['listen', listen]],
    undertone:[focused, intent],
    accents:[['listen', catchBreath]],
    cues:[{ at:'listen', emotion:{ inner:.5, tilt:.28, smile:-.45 }, offset:-.12, attack:.4 }],
    end:'hold',
  }),
  // They turn. The fear of the last hour leaves her face, and she looks at the person
  // whose design held.
  'still-turning-1': notes({
    to:'viewer',
    plannedTurns:true,
    mood:['relief', .3],
    looks:[toward('lens', relief)],
    undertone:[intent, fond],
    accents:[['turning', soften]],
    cues:[
      // She finds our eyes in the pause. Keep listening until she knows.
      { at:'still', emotion:{ inner:.54, squint:-.29, smile:-.55, press:.46, asymmetry:0 }, offset:-.46, attack:.26, hold:.12, release:.47 },
      { at:'still', emotion:{ brow:.35, tilt:-.25, asymmetry:.32 }, offset:-.13, attack:.35, hold:.19, release:.56 },
      { at:'turning', emotion:'joy', intensity:.94, offset:.05, attack:.5 },
    ],
    end:'hold',
  }),
  // The order he has waited to give. Twenty-four people can come out again.
  'cabins-open-0': notes({
    to:'crew',
    mood:['relief', .4],
    looks:[steady, ['cabins', relief]],
    undertone:[composed, fond],
    accents:[['cabins', soften]],
    cues:[{ at:'cabins', emotion:'relief', intensity:.75, offset:-.15, attack:.5, hold:1.2 }],
    end:'hold',
  }),
  // One still sees the ship from outside. Malik looks up from his scanner to his captain.
  'cabins-open-1': notes({
    to:'captain',
    mood:['interest', .15],
    looks:[controls, ['complete', toward('captain')]],
    undertone:[focused, intent],
    end:'hold',
  }),
  // He reads out what is not there, and with every item he likes it less.
  'all-clear-0': notes({
    to:'captain',
    mood:['interest', .15],
    looks:[readLog, ['transmissions', controls]],
    undertone:[focused, uneasy],
    accents:[['beacons', underline]],
    cues:[{ at:'beacons', emotion:{ brow:-.12, inner:.48, smile:-.28, tilt:-.17 }, offset:-.45, attack:.72 }],
    end:'hold',
  }),
  // The one point that is left is them. Then he looks up at his captain.
  'all-clear-1': notes({
    to:'captain',
    mood:['concern', .15],
    looks:[windowView, ['ours', toward('captain', uncertain)]],
    undertone:[uneasy, uneasy],
    accents:[['ours', concede]],
    cues:[{ at:'ours', emotion:'concern', intensity:.6, offset:-.2, attack:.4 }],
    end:'hold',
  }),
  // He has known it since they arrived, and only now there is time to feel it. He says it
  // to the dark outside. Then he looks at the man who would have to send the message.
  'far-from-home-0': notes({
    to:'pilot',
    mood:['longing', .5],
    looks:[windowView, ['made', toward('pilot', confide)]],
    undertone:[uneasy, fond],
    accents:[['home', soften]],
    cues:[{ at:'home', emotion:'longing', intensity:.85, offset:-.25, attack:.55, hold:1.2 }],
    end:'hold',
  }),
  // Malik has nothing to give him but a promise, and he means it. The number hurts both.
  'far-from-home-1': notes({
    to:'captain',
    plannedTurns:true,
    mood:['affection', .3],
    looks:[toward('captain', steady), ["antenna's", { ...controls, gazeX:.095 }],
      ["i'll", toward('captain', confide), -.14], ['twelve', windowView, -.19]],
    undertone:[composed, uneasy],
    accents:[['tell', soften], ['years', ache]],
    cues:[
      { at:'tell', emotion:{ smile:.32, asymmetry:.17, squint:.13, inner:.21 }, offset:-.21, attack:.37, hold:.42, release:.6 },
      { at:'in', emotion:{ smile:-.22, brow:-.1, inner:.49, tilt:-.16, squint:-.11, press:.36 }, offset:-.15, attack:.74 },
    ],
    end:'hold',
  }),
  // Nobody is seen here: only the ship, small in the dark, and his voice.
  'far-from-home-2': notes({ to:'crew', mood:['longing', .4], undertone:[neutral, neutral] }),
  // Not quite alone. Malik looks up at the star and does not trust his instrument.
  'plates-0': notes({
    to:'captain',
    plannedTurns:true,
    mood:['interest', .35],
    looks:[windowView, ["isn't", disbelief], ['captain', toward('captain', uncertain), .05]],
    undertone:[intent, uneasy],
    accents:[['quite', catchBreath], ['single', realise]],
    end:'hold',
  }),
  // He reads it out, and hears what it means only when he says it.
  'plates-1': notes({
    to:'captain',
    plannedTurns:true,
    mood:['interest', .3],
    looks:[readLog, ['tens', { ...windowView, gazeY:-.09 }], ['distance', readLog], ['nothing', toward('captain', disbelief)]],
    undertone:[focused, uneasy],
    accents:[['thousands', underline], ['nature', realise]],
    cues:[
      { at:'tens', emotion:{ inner:.21, squint:-.23, tilt:.18 }, offset:-.12, attack:.36, until:'them' },
      { at:'identical', emotion:{ brow:-.18, squint:.19, tilt:-.19, smile:-.13 }, offset:-.22, attack:.43, until:'distance' },
      { at:'nature', emotion:'alarm', intensity:.54, offset:-.14, attack:.37, hold:.7 },
    ],
    end:'hold',
  }),
  // She knows the word for it. She looks up as she did on the hill as a child, and has to
  // tear herself away to explain it.
  'plates-2': notes({
    to:'crew',
    plannedTurns:true,
    mood:['interest', .66],
    looks:[wonder, ['shell', toward('crew', discovery)], ['catch', wonder]],
    undertone:[intent, fond],
    accents:[['dyson', catchBreath], ['light', soften]],
    cues:[
      { at:'sphere', emotion:'joy', intensity:.94, offset:-.2, attack:.45, hold:.6 },
      { at:'light', emotion:'affection', intensity:.65, offset:-.2, attack:.5, hold:.7 },
    ],
    end:'hold',
  }),
  // Decades of theories, and she is the first to stand before one.
  'plates-3': notes({
    to:'crew',
    plannedTurns:true,
    mood:['affection', .3],
    looks:[toward('crew', explain), ['nobody', skyward]],
    undertone:[composed, fond],
    accents:[['ever', realise], ['now', soften]],
    cues:[
      // She lets “nobody” sink in. As on the hill, the smile starts on one side.
      { at:'nobody', emotion:{ smile:-.24, squint:-.14 }, offset:-.18, attack:.51, until:'seen', release:.74 },
      { at:'seen', emotion:'longing', intensity:.6, offset:-.3, attack:.5, hold:.5 },
      { at:'until', emotion:{ asymmetry:.33, tilt:.18 }, offset:-.12, attack:.46, hold:.12, release:.59 },
      { at:'now', emotion:'joy', intensity:.95, offset:-.2, attack:.45, hold:1.4 },
    ],
    end:'hold',
  }),
  // The captain sees the same thing and asks who lives there.
  'theories-0': notes({
    to:'crew',
    mood:['tension', .25],
    looks:[windowView, ['who', toward('crew', question)]],
    undertone:[uneasy, uneasy],
    accents:[['home', concede], ['built', challenge]],
    end:'hold',
  }),
  // Mara admires the work, and the nerve of whoever did it.
  'theories-1': notes({
    to:'captain',
    mood:['interest', .5],
    looks:[wonder, ['power', toward('captain', explain)], ['plugged', toward('captain', discovery)]],
    undertone:[intent, fond],
    accents:[['more', underline], ['plugged', realise]],
    cues:[
      { at:'planet', emotion:{ inner:-.26, brow:-.16, squint:.25, smile:-.22 }, offset:-.37, attack:.46, until:'provide' },
      { at:'so', emotion:{ asymmetry:.41, tilt:.34 }, offset:-.26, attack:.38, hold:.18, release:.68 },
      { at:'plugged', emotion:'joy', intensity:.9, offset:-.08, attack:.51 },
    ],
    end:'hold',
  }),
  // Malik hears something else in it: a call.
  'theories-2': notes({
    to:'captain',
    plannedTurns:true,
    mood:['interest', .25],
    looks:[toward('captain', steady), ['primes', windowView], ['somebody', toward('captain', confide)]],
    undertone:[composed, fond],
    accents:[['primes', underline], ['find', soften]],
    cues:[
      { at:'count', emotion:{ smile:-.13, brow:-.21, squint:.18 }, offset:-.33, attack:.4, until:'primes' },
      { at:'find', emotion:{ smile:.37, asymmetry:.17, inner:.28, squint:.18 }, offset:-.31, attack:.47 },
    ],
    end:'hold',
  }),
  // He has seen something beautiful with a bad purpose before. The star goes dark on
  // “flies”.
  'theories-3': notes({
    to:'hana',
    stress:.3,
    mood:['tension', .3],
    looks:[windowView, ['flies', danger]],
    undertone:[uneasy, shaken],
    accents:[['spiders', underline], ['light', underline], ['flies', ache]],
    cues:[
      // His eyes narrow on the comparison, then open wide on its implication.
      { at:'not', emotion:{ brow:-.24, tilt:.29, squint:.25, nod:.12, press:.14 }, offset:-.24, attack:.62, until:'light', release:1.12 },
      // The shock settles back into caution as he turns to Sophia.
      { at:'flies', emotion:'worry', intensity:.96, offset:-.28, attack:.52, hold:1.2, release:1.4 },
    ],
    listens:true,
  }),
  // The star has just gone dark. She cannot say what it is, and wants to go closer so much that
  // standing still hurts. Her father decides, and she hears it.
  'theories-4': notes({
    to:'captain',
    mood:['concern', .4],
    looks:[windowView, ['tell', toward('captain', uncertain)]],
    undertone:[intent, uneasy],
    accents:[['closer', soften], ["can't", concede]],
    cues:[
      { at:"can't", emotion:{ inner:.8, brow:-.14, squint:-.1, smile:-.7, press:.4 }, intensity:.8, offset:-.2, attack:.4, hold:.9 },
      // Her appeal fades as she hears the order to hold position.
      { at:'closer', emotion:{ inner:.72, brow:.06, squint:-.1, smile:-.4, incline:-.2 }, intensity:.85, offset:-.35, attack:.5, hold:1, release:1.2 },
    ],
    listens:true,
  }),
  // Firm and final. Then he looks at the thing again, and one sees why.
  'theories-5': notes({
    to:'hana',
    mood:['resolve', .45],
    looks:[toward('hana', steady), ['this', windowView]],
    undertone:[determined, uneasy],
    accents:[['hold', underline]],
    stay:[['we', 'position']],
    cues:[{ at:'know', emotion:'concern', intensity:.55, offset:-.1, attack:.5, hold:1 }],
    end:'hold',
  }),
  // The way out comes to her in the middle of the breath.
  'two-cameras-0': notes({
    to:'crew',
    mood:['interest', .55],
    looks:[toward('captain', discovery), ['needs', toward('crew', explain)], ['two', toward('engineer', confide)]],
    undertone:[intent, fond],
    accents:[['probe', realise], ['two', underline]],
    cues:[{ at:'probe', emotion:'joy', intensity:.77, offset:-.2, attack:.4, hold:.7 }],
  }),
  // She explains what each camera is good for, one after the other.
  'two-cameras-1': notes({
    to:'crew',
    mood:['interest', .33],
    looks:[toward('crew', explain), ['closes', compare], ['heat', toward('crew', confide)], ['light', compare]],
    undertone:[focused, intent],
    accents:[['when', underline], ['does', underline]],
  }),
  // Both answers are simple, and only two cameras away.
  'two-cameras-2': notes({
    to:'crew',
    mood:['interest', .33],
    looks:[toward('crew', explain), ['reflects', compare]],
    undertone:[focused, fond],
    accents:[['warms', soften], ['cold', underline]],
    end:'ease',
  }),
  // One answer she hopes for, and one that she does not like.
  'two-cameras-3': notes({
    to:'captain',
    mood:['interest', .33],
    looks:[toward('captain', hope), ['cold', windowView], ['else', toward('captain', uncertain)]],
    undertone:[fond, uneasy],
    accents:[['power', realise], ['else', concede]],
    cues:[
      { at:'power', emotion:'hope', intensity:.9, offset:-.25, attack:.5, hold:.7 },
      { at:'else', emotion:'concern', intensity:.75, offset:-.2, attack:.5 },
    ],
    end:'hold',
  }),
  // Mara has checked what she could check. The rest she does not like.
  'buoy-away-0': notes({
    to:'hana',
    mood:['interest', .15],
    looks:[checkFault, ['heat', panel], ['new', toward('hana', uncertain)]],
    undertone:[focused, uneasy],
    accents:[['new', concede]],
    cues:[
      { at:'out', emotion:{ smile:.24, asymmetry:.26, tilt:.18, inner:.11 }, offset:-.28, attack:.37, hold:.18, release:.45 },
      { at:'heat', emotion:{ brow:.16, tilt:-.32, inner:.27, smile:-.21 }, offset:-.15, attack:.43, until:'brand' },
      { at:'new', emotion:'concern', intensity:.84, offset:-.3, attack:.45 },
    ],
    end:'hold',
  }),
  // His hand has let go. He looks after her.
  'buoy-away-1': notes({
    to:'captain',
    mood:['resolve', .25],
    looks:[controls, ['away', windowView]],
    undertone:[focused, composed],
    accents:[['away', soften]],
    end:'hold',
  }),
  // The wait of half a life, and then the first step out of it.
  'past-the-rings-0': notes({
    to:'viewer',
    mood:['longing', .45],
    looks:[address, ['answer', recall], ['now', skyward]],
    undertone:[fond, fond],
    accents:[['life', concede], ['way', soften]],
    cues:[
      { at:'answer', emotion:'longing', intensity:.7, offset:-.2, attack:.5, hold:.7 },
      { at:'now', emotion:'joy', intensity:.6, offset:-.1, attack:.6, hold:2.2 },
    ],
    end:'hold',
  }),
  // His warning about the flies has become personal. The probe is out of his hands.
  'past-the-rings-1': notes({
    to:'crew',
    stress:.3,
    mood:['concern', .54],
    looks:[windowView, ["isn't", toward('crew', concern)], ['breakfast', windowView]],
    undertone:[uneasy, uneasy],
    accents:[['breakfast', ache]],
    cues:[{ at:'breakfast', emotion:'worry', intensity:.9, offset:-.35, attack:.55, hold:1.8 }],
    end:'hold',
  }),
  // The count does not wait. He works out loud what time they have.
  'before-dawn-0': notes({
    to:'captain',
    stress:.25,
    mood:['interest', .25],
    looks:[readLog, ['after', toward('captain', steady)], ['starts', windowView]],
    undertone:[focused, uneasy],
    accents:[['nine', underline], ['two', underline]],
    cues:[{ at:'then', emotion:{ brow:-.24, tilt:-.13, smile:-.22, inner:.31 }, offset:-.17, attack:.57, hold:1.2 }],
  }),
  // A word that only the people out there know.
  'before-dawn-1': notes({
    to:'viewer',
    mood:['affection', .35],
    looks:[address, ['moment', recall]],
    undertone:[fond, fond],
    accents:[['dawn', soften]],
    cues:[{ at:'dawn', emotion:'affection', intensity:.65, offset:-.25, attack:.5, hold:.9 }],
    end:'hold',
  }),
  // He turns to the player, and everything depends on them again.
  'before-dawn-2': notes({
    to:'viewer',
    mood:['resolve', .35],
    looks:[toward('lens', eyeContact), ['working', toward('lens', resolve)]],
    undertone:[composed, determined],
    accents:[['both', underline], ['before', underline]],
    cues:[{ at:'architect', emotion:'affection', intensity:.5, offset:-.2, attack:.4, hold:.5 }],
    end:'hold',
  }),

  // After the later repairs. Whatever the player has done is said to their eyes.

  // Mara tells the player that they made it, and sees a coast where no one has
  // been.
  'decoded-0': notes({
    to:'viewer',
    mood:['joy', .3],
    looks:[toward('lens', reassure), ['sophia', controls], ['coastline', wonder], ['inland', compare]],
    undertone:[focused, fond],
    accents:[['coastline', catchBreath]],
  }),
  // Malik looks at the lake, and wants to land, and soon.
  'decoded-1': notes({
    to:'viewer',
    mood:['interest', .3],
    looks:[windowView, ['ready', controls]],
    undertone:[focused, determined],
    accents:[['both', underline]],
  }),
  // Malik reads it from his display: the pods are down and everybody is well.
  'inbound-0': notes({
    to:'viewer',
    mood:['relief', .35],
    looks:[controls, ['two', relief], ['four', eyeContact]],
    undertone:[focused, composed],
    accents:[['two', soften]],
  }),
  // Mara asks the player for a hand. She does not like to ask.
  'inbound-1': notes({
    to:'viewer',
    mood:['affection', .3],
    looks:[toward('lens', eyeContact), ['engineering', panel], ['could', toward('lens', confide), -.1]],
    undertone:[composed, uneasy],
    accents:[['hand', concede]],
  }),
  // The two bottles. The last picture has no faces in its corners.
  'reunion-0': notes({ to:'viewer', mood:['joy', .3], undertone:[neutral, neutral] }),
  'reunion-1': notes({ to:'captain', mood:['joy', .5], undertone:[neutral, neutral] }),
  'reunion-2': notes({ to:'hana', mood:['affection', .5], undertone:[neutral, neutral] }),
  // Mara sees both lights go green, and the player has left her time to spare.
  'safe-dock-0': notes({
    to:'viewer',
    mood:['relief', .4],
    looks:[controls, ['green', relief], ['you', toward('lens', reassure)], ['readings', hope]],
    undertone:[focused, fond],
    accents:[['green', soften]],
    cues:[{ at:'green', emotion:'relief', intensity:.71, offset:-.22, attack:.49, hold:.87 }],
  }),
  // The player kept the channel open, and there is something to hear.
  'voice-dock-0': notes({
    to:'viewer',
    mood:['affection', .35],
    looks:[toward('lens', eyeContact), ['channel', toward('lens', tender)], ['recorded', toward('lens', relief)]],
    undertone:[composed, fond],
    accents:[['recorded', soften]],
    cues:[
      { at:'kept', emotion:'affection', intensity:.52, offset:-.17, until:'open' },
      { at:'sophia', emotion:'joy', intensity:.57, offset:-.23, hold:.77 },
    ],
  }),
  // The pods found home on coordinates alone. That was the player's work, and so
  // are the charts. She has seen what is in them and watches the player hear it.
  'chart-dock-0': notes({
    to:'viewer',
    mood:['relief', .35],
    looks:[toward('lens', reassure), ['see', readLog], ['picked', toward('lens', wonder)]],
    undertone:[composed, fond],
    accents:[['probe', realise]],
    cues:[
      { at:'alone', emotion:'relief', intensity:.58, offset:-.24 },
      { at:'probe', emotion:'interest', intensity:.72, offset:-.28, until:'charts' },
    ],
  }),
};

// The people Sophia introduces in the preface, who listen while she speaks.
// One of `names` brings them into the picture, and `beat` is the word that
// moves them. `echo` is a later word of the sentence that gets a small second
// answer. `reactions` says how strongly each control answers to each stage of
// being introduced. Mara acknowledges the introduction, the pilot lifts his
// eyes from the controls, and Minho lets his guard down at “my father”.
export const rollCall = [
  { person:'engineer', names:['mara','engineer'], beat:'curious', echo:'meet', reactions:{
    brow:{ register:.24, settle:-.26, glance:.32 },
    inner:{ settle:.12, glance:-.19 },
    tilt:{ register:-.19, settle:.18, glance:.34 },
    asymmetry:{ settle:.24, glance:-.26 },
    smile:{ settle:.22, respond:.31 },
    squint:{ settle:.12, glance:-.32, respond:.17 },
    incline:{ settle:.17 },
    nod:{ nod:.14 },
    turn:{ constant:-.18, settle:.03, glance:-.16 },
  } },
  { person:'pilot', names:['malik','pilot'], beat:'shown', echo:'paradise', reactions:{
    brow:{ register:.16, glance:.17, respond:-.08 },
    tilt:{ register:.19, respond:-.15 },
    smile:{ settle:.08, respond:.31 },
    asymmetry:{ respond:.17 },
    squint:{ settle:.07, glance:-.22, respond:.21 },
    nod:{ constant:.15, settle:-.24, respond:-.15 },
    turn:{ settle:.11, respond:.16 },
  } },
  { person:'captain', names:['captain','minho'], beat:'concerned', echo:'danger', reactions:{
    brow:{ constant:-.11, register:.19, respond:-.17 },
    inner:{ register:.23, respond:.18 },
    smile:{ settle:.32, respond:-.21 },
    squint:{ settle:.16, respond:-.08 },
    incline:{ settle:-.29, respond:.24 },
    nod:{ nod:.12, respond:.11 },
    turn:{ settle:-.08 },
  } },
];
