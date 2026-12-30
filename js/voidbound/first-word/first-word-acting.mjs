// How the crew acts in clip 3. A take is one person from one moment to another, in one breath: what they say in it, where they look between their words, and what goes over their face while others speak.
// Everything hangs on the words of the lines (first-word-times.mjs), so it moves along when the clip changes its lengths.
import { takeFrom } from '../cold-plates-acting.mjs';
import { begins as glassBegins, when as glass } from './glass-scenes.mjs';
import { trailing } from '../head-turn.mjs';
import { lineWith } from './first-word-lines.mjs';
import { ends, line, said, shot } from './first-word-times.mjs';

// --- What goes over a face -------------------------------------------------------------------------------------------------
const stir = (at, adds, { holds = .5, rises = .4, falls = .7 } = {}) => ({ at, holds, rises, falls, adds });
/** The eyes open and the brows go up. */
const startles = (at, much = .7, holds = .4) => stir(at, { awake:.8*much, brow:.18*much, squint:-.16*much, nod:-.05*much }, { holds, rises:.2 });
/** A smile that comes slowly and stays for a while: one corner of the mouth leads, then the eyes join. SIDE is the corner. */
const smiles = (at, much = .3, holds = 1.6, side = 1) => [stir(at-.12, { asymmetry:.42*much*side, tilt:.20*much*side }, { holds:.5*holds, rises:.5, falls:1.1 }), stir(at, { smile:.9*much, squint:.42*much, inner:.20*much }, { holds, rises:.65, falls:1.0 })];
/** Somebody thinks about what they have just heard: the brows draw together a little, one more than the other, and the chin comes down. */
const ponders = (at, much = .5, holds = 1.4) => stir(at, { brow:-.22*much, tilt:-.24*much, nod:.10*much, smile:-.16*much, squint:.14*much }, { holds, rises:.5, falls:.8 });
/** They look closely: the lids come together, and they lean in. */
const peers = (at, much = .6, holds = .9) => stir(at, { squint:.36*much, brow:-.22*much, lean:.28*much, smile:-.14*much }, { holds, rises:.42, falls:.7 });
/** The face lets go: the brows rise on the inside, and the painted frown eases. */
const softens = (at, much = .6, holds = 1.4) => stir(at, { inner:.30*much, eased:.7*much, press:-.10*much, brow:.05*much }, { holds, rises:.7, falls:1.1 });
const breathes = (at, much = 1) => stir(at, { breath:.28*much, nod:-.09*much }, { holds:.12, rises:.5, falls:.6 });
const nods = (at, much = 1) => stir(at, { nod:.11*much }, { holds:.06, rises:.26, falls:.42 });
const tilts = (at, much = 1, holds = 1.4) => stir(at, { incline:.5*much, turn:.03*much }, { holds, rises:.6, falls:.9 });
/** A moment of a shot, by how much of it has gone. */
const within = ({ from, to }, share) => from+share*(to-from);
/** Somebody is on screen from the beginning of one shot to the end of another, or a little longer. */
const through = (first, last = first, { early = 0, late = 0 } = {}) => [shot(first).from-early, shot(last).to+late];

// --- The takes ---------------------------------------------------------------------------------------------------------------
/**
 * SAYS are lines, by a part of their words. The NOTES to a take are { seen, glances, eyeContact, swallows, stirs, atWindow }: SEEN is when the face is on screen, if that is longer than its lines, GLANCES are
 * looks in the silence, [when, look], and STIRS what goes over the face. Whoever says nothing at all has a `who`, a `mood` and a first `look` instead. The notes are only read when the take is needed.
 */
/** When the Captain holds the key of the intercom down: while he calls her, and once more in the silence, after which he waits for an answer. */
export const pressesTheKey = () => [[said('Sophia, say again?')-.12, ends('Sophia, say again?')-.02], [ends('Sophia, say again?')+.26, said('Architect, I promised')-.36]];
/**
 * What Sophia does at the door of the pod: her hand REACHES for the sign while the Captain still speaks, and LIES on it. Then she PUSHES the door with the same hand, and it rolls on by itself until it is SHUT but for a gap. At that moment one hears its
 * bolt, see `hatch` in sounds/cues.mjs.
 */
export const atTheDoor = () => { const speaks = ends('I’ll keep the channel open'), { to } = shot('16-the-first-word-we-use'); return { reaches:speaks-.45, lies:speaks+1.05, pushes:to-2.78, shut:to-.42 }; };
/** When we see the two between the shelves. There a new picture begins, and with it a new take of his. */
export const betweenTheShelves = () => glassBegins+glass.swims;
const takes = {
  // --- The hall
  // The library has gone dark again below him. He asks what he has asked for two days, and then his eyes go to the one he would have to send.
  'the Captain in the dark':{ says:['Or why they wanted'], notes:() => ({ seen:[shot('02-why-somebody').from-1, ends('Or why they wanted')+1.5],
    stirs:[stir(shot('02-why-somebody').from-1, { eased:.5, awake:.2 }, { holds:9, rises:.5 }), ponders(said('wanted somebody to come')-.1, .5, 1.1), breathes(said('I’d like to know')-.55, .8), stir(said('before I send')+.2, { inner:.16, press:.12 }, { holds:.9 }), softens(said('down there')-.1, .8, 1.2)] }) },
  'Sophia in the hall':{ says:['Then let’s find out! They built'], notes:() => ({ seen:[ends('Or why they wanted')-1, shot('02b-all-the-rows').to+1.5], glances:[[ends('Or why they wanted')-1, 'study']],
    stirs:[startles(said('Then let’s find')-.12, .8, .5), smiles(said('find out!')-.1, .42, 1.0), peers(said('They built it')+.1, .5, .7), startles(said('has to be a place')-.05, .6, .5), smiles(said('a place to start')+.2, .40, 1.6, -1)] }) },
  // Mara sees the difficulty, and it amuses her. Then she hears that there is one thing in all of them, looks again, and the conclusion is hers.
  'Mara compares':{ says:['But with every flash', 'Then it’s the same thing'], notes:() => ({ seen:through('03-every-row-differs', '03b-one-shape', { late:1 }), glances:[[said('Not quite')+.45, 'to crew question'], [said('This shape')+.4, 'windowView']], eyeContact:[said('just a moment')-.4, said('later each')],
    stirs:[tilts(said('every row is')-.1, .6, .8), startles(said('This shape')+.9, .5, .6), peers(said('And each time')+.2, .7, 1.6), startles(said('Then it’s the same')-.6, .7, .5), stir(said('just a moment')-.1, { inner:.16, tilt:.2 }, { holds:.7 }), smiles(ends('Then it’s the same')-.4, .45, 1.6)] }) },
  'Sophia finds it':{ says:['Not quite.'], notes:() => ({ seen:through('03b-one-shape'), stirs:[smiles(said('Not quite')+.1, .30, .5), peers(said('This shape')-.1, .6, .9), stir(said('And each time')-.2, { awake:.35, brow:.08 }, { holds:1.2 }), smiles(said('farther along')+.2, .36, 1.4)] }) },
  // She turns to whoever has built this ship's software, and there is thanks in it. Then she has an idea, and at last she looks at the row again.
  'Sophia asks the Architect':{ says:['Architect, your software'], notes:() => ({ seen:[said('just a moment later')-.5, shot('04-it-moves').from+3], eyeContact:[said('Architect, your')+.2, said('didn’t it?')+.35],
    stirs:[stir(said('Architect, your')-.15, { incline:.45, asymmetry:.16 }, { holds:1.4, rises:.6 }), nods(said('didn’t it?')+.1, .8), breathes(said('We will let')-.45, .9), startles(said('We will let')+.1, .7, .5), smiles(said('just like it')+.1, .26, 1.2, -1), tilts(said('learned ours')-.1, -.6, .5)] }) },
  'Malik sees them swim':{ says:['They’re swimming!'], notes:() => ({ seen:[shot('04-it-moves').from, ends('They’ve carved a whole story')+.6], glances:[[ends('They’re swimming!')+.5, 'wonder']], stirs:[peers(shot('04-it-moves').from+2.4, .6, .5), smiles(ends('They’re swimming!')+.1, .36, 1.6), startles(said('carved a whole')+.3, .8, .8)] }) },
  'Mara sees a film':{ says:['They’ve carved a whole story'], notes:() => ({ seen:[said('They’re swimming')+.2, ends('They’ve carved a whole story')+1], stirs:[startles(said('They’re swimming')+.7, .8, .9), stir(ends('They’ve carved a whole story')-.3, { inner:.2, tilt:.25 }, { holds:.8 })] }) },
  'Sophia wonders':{ says:['Is that them?'], notes:() => ({ seen:[said('Is that them?')-1, ends('Is that them?')+1.5], stirs:[breathes(said('Is that them?')-.7, .8), stir(ends('Is that them?')-.2, { inner:.2, awake:.25, smile:.12 }, { holds:1.2 })] }) },
  // Father and daughter. She is with the swimmers. He has said what he sees, and then he looks at her.
  'Sophia watches':{ who:'hana', mood:['hope', .75], look:'skyward', notes(now = shot('05-he-looks-at-her'), comes = said('waiting for')) { return { seen:[comes-1, now.to+1.4], glances:[[within(now, .30), 'wonder']],
    stirs:[stir(comes+.4, { smile:.16, squint:.05, awake:.35 }, { holds:1.0, rises:.8, falls:1.2 }), breathes(within(now, .05), .7), smiles(within(now, .40), .40, 3, -1)] }; } },
  'the Captain looks at her':{ says:['The big one’s waiting'], notes(now = shot('05-he-looks-at-her')) { return { seen:[said('Is that them?')-.5, now.to+1.4], glances:[[ends('The big one’s waiting')-.32, 'beside tender']],
    stirs:[stir(said('Is that them?')-.5, { eased:1, awake:.3 }, { holds:12, rises:.5 }), softens(said('waiting for')+.1, .7, 1.0), smiles(within(now, .10), .44, 4)], swallows:[within(now, .72)] }; } },

  // --- The words
  // Mara reads the row, Malik is quick and sure of himself, the Captain asks what else it could be, and Sophia, who is a step ahead, lets the others find it. One can see that.
  'Mara finds a pair':{ says:['Here! The big one has one sign.', 'Then what’s this?'], notes:() => ({ seen:[shot('07b-what-changes').from, ends('Easy! It’s turning')+1], glances:[[said('It’s the same sign, only')+.3, 'to crew steady'], [said('So it means')+.9, 'windowView'], [said('Easy!')+.3, 'to crew question']],
    stirs:[nods(ends('It’s the same sign, only')+.02, 1), smiles(ends('It’s the same sign, only')-.4, .26, .5), peers(said('something, little')-.2, .7, .7), tilts(ends('Then what’s this?')+.1, .5, .6)] }) },
  'Malik is quick':{ says:['It’s the same sign, only smaller.', 'Easy! It’s turning around.'], notes:() => ({ seen:[shot('07b-what-changes').from, ends('Or it’s waiting. That fits')], glances:[[said('Then what’s this?')+.2, 'windowView'], [said('something, little')+.5, 'to engineer reassure'], [said('Or it’s waiting')+.35, 'to captain question']],
    stirs:[peers(said('the same sign, only')-.2, .6, .7), smiles(ends('It’s the same sign, only')+.1, .3, .8), smiles(said('something, little')+.6, .4, .8, -1), ponders(said('Or it’s waiting')+.5, .7, 1)] }) },
  'the Captain asks what else':{ says:['Or it’s waiting. That fits'], notes:() => ({ seen:through('07b-what-changes'), glances:[[said('Then we need a second')+.3, 'to hana steady'], [said('Kite, where else')+.2, 'windowView']], stirs:[stir(said('That fits, too')-.1, { asymmetry:.18, tilt:.16 }, { holds:.8 }), nods(said('a second picture')+.3, .7)] }) },
  'Sophia wants a second picture':{ says:['Then we need a second picture.'], notes:() => ({ seen:through('07b-what-changes', '07b-what-changes', { late:1 }), glances:[[said('Easy!')+.3, 'to father steady'], [said('Or it’s waiting')+.3, 'to father curious']],
    stirs:[stir(said('Easy!')+.3, { smile:.26, asymmetry:.24, brow:.14, incline:.3 }, { holds:1.2, rises:.4, falls:.5 }), smiles(said('That fits, too')+.3, .5, .3)] }) },
  // One guess after the other falls. Malik has nothing left, and then he has it. One can see it before he says it.
  'Malik gets it':{ says:['No. But it comes back!'], notes:() => ({ seen:through('07c-where-else', '07c-where-else', { late:1 }), glances:[[said('A light can’t')+.3, 'compare'], [said('And it doesn’t wait')+.4, 'lost steady'], [said('No. But')-.25, 'windowView']],
    stirs:[ponders(said('A light can’t')+.4, .8, 1.6), ponders(said('it doesn’t wait')+.2, .9, .5), breathes(said('No. But')-.5, .7), startles(said('But it comes')-.22, 1, .4), smiles(ends('No. But it comes back!')+.2, .5, 3)] }) },
  'Mara crosses them out':{ says:['A light can’t turn around.'], notes:() => ({ seen:[shot('07c-where-else').from, ends('No. But it comes back!')+1], glances:[[said('No. But')+.2, 'to crew question']], stirs:[stir(said('And it doesn’t wait')-.2, { press:.22, tilt:-.2 }, { holds:.8 }), startles(ends('No. But it comes back!')-.35, .7, .7), smiles(ends('No. But it comes back!'), .4, 1)] }) },

  // --- The test
  // He is glad with them, and he gets an honest answer.
  'the Captain asks':{ says:['That’s a nice guess.'], notes:() => ({ seen:[shot('07-the-first-word').from, ends('We need one that')], glances:[[said('I don’t, Captain')+.3, 'windowView']], stirs:[smiles(said('a nice guess')-.1, .22, .5), nods(said('It fits the pictures')+.9, .8), smiles(said('It fits the pictures')+1.4, .24, .8)] }) },
  'Sophia knows where':{ says:['The sea goes on around the edge'], notes:() => ({ seen:through('07-the-first-word', '07-the-first-word', { late:1 }), glances:[[said('We need one that')-.2, 'study'], [said('Here the little one is')+.5, 'windowView']], stirs:[startles(said('that nobody has seen')+.4, .8, .6), ponders(said('Here the little one is')+.8, .3, 1.2)] }) },
  'Malik sees one':{ says:['I only see one.'], notes:() => ({ seen:[shot('08-the-back-of-the-slab').from, ends('Give me a moment.')], stirs:[peers(shot('08-the-back-of-the-slab').from+1, .7, 1.2), stir(ends('I only see one.')-.3, { inner:.2, press:.2 }, { holds:.8 })] }) },
  // She holds her breath, and it does not happen.
  'Sophia waits for it':{ says:['It’ll come back.'], notes:() => ({ seen:[shot('11-it-does-not-come-back').from, ends('It’ll come back.')+4], glances:[[shot('11-it-does-not-come-back').from, 'skyward']], stirs:[ponders(said('This time it doesn’t')+.9, .5, .8), stir(ends('It’ll come back.')+.8, { inner:.22, smile:-.12, awake:.2 }, { holds:3, rises:1.2 })] }) },

  // --- The data
  // A lamp that is off, and a stone that shines. Malik has said it by the way, and then he sees it, too.
  'Malik and the lamp':{ says:['Mara, your lamp is still on.'], notes:() => ({ seen:[shot('13-what-the-stone-keeps').from, ends('No, it isn’t. The stone')+1], glances:[[said('No, it isn’t')+.6, 'windowView']], stirs:[startles(said('giving the light')+.5, .8, 2)] }) },
  'Mara and her lamp':{ says:['No, it isn’t. The stone'], notes:() => ({ seen:[shot('13-what-the-stone-keeps').from, ends('The inside is glass')], glances:[[said('Mara, your lamp')+.5, 'to pilot question'], [said('The inside is glass')+.3, 'windowView']], stirs:[ponders(said('No, it isn’t')-.1, .7, .7), softens(ends('No, it isn’t. The stone')-.5, .6, 1), startles(said('it’s full of digits')+.3, .7, 1)] }) },
  'Sophia and the list':{ says:['Then there has to be a list', 'It’s a dictionary. The whole'], notes:() => ({ seen:[said('Then there has to be a list')-1, shot('13d-the-whole-crater').from+1], glances:[[said('The corners! I took')+.4, 'study']], stirs:[startles(said('every picture has its own')+.35, 1, .5), stir(said('It’s a dictionary')-.2, { inner:.2, awake:.3 }, { holds:.9 }), smiles(said('The whole crater')+.2, .5, 2)] }) },

  // --- Three meanings
  // The first sentence of the library, in a light that gets weaker. What the Captain hears in it he says to himself, and then his eyes go to her. She has understood, and nobody says so.
  'Malik is glad':{ says:['Then the little one left, too.'], notes:() => ({ seen:[shot('14-one-count').from-2, ends('Or it hasn’t, and somebody’s')], glances:[[shot('14-one-count').from-2, 'skyward'], [said('Or it hasn’t')+.45, 'to captain steady']],
    stirs:[stir(said('left, too')+.2, { inner:.24, press:.14 }, { holds:.9 }), breathes(said('And it got')-.6, .8), softens(said('got home')+.1, .8, 1.4), smiles(ends('And it got home')-.2, .34, .9), ponders(said('somebody’s calling it')+.2, .6, 2)] }) },
  'the Captain hears a call':{ says:['Or it hasn’t, and somebody’s', 'That’s what worries me.', 'Well, a spider doesn’t teach'], notes:() => ({ seen:through('14-one-count', '14c-go-down', { early:2, late:1 }),
    glances:[[shot('14-one-count').from-2, 'skyward'], [ends('Or it hasn’t, and somebody’s')+.25, 'beside tender'], [said('Captain, I’ve decoded')+.35, 'skyward'], [said('And where are the plates')+.3, 'beside steady'], [said('Under the surface')+.4, 'skyward'], [said('Where they left')+1.2, 'down steady'], [said('Go down, Sophia')-.40, 'beside tender'], [said('Sophia, and Malik')+1.05, 'skyward']],
    // He hears himself only when he has said it.
    stirs:[stir(shot('14-one-count').from-2, { eased:.8, awake:.25 }, { holds:70, rises:.5 }), softens(said('Little one, come back')-.2, .7, 1.6), stir(ends('Or it hasn’t, and somebody’s')+.15, { awake:.35, inner:.26, brow:.06, smile:-.10 }, { holds:.8, rises:.35, falls:1.2 }), startles(said('the little one is us')+.4, .5, .5), stir(said('That’s what worries')-.2, { press:.2, inner:.12 }, { holds:1.2 }),
      startles(said('It’s a manual')+.3, .7, .8), peers(said('It explains how')+.4, .5, 2.5), ponders(said('one place empty')-.2, .6, 1.2), breathes(said('Well, a spider')-.55, .9), smiles(said('teach the flies')+.1, .30, .9), stir(said('Go down')-.45, { press:.24, brow:-.06 }, { holds:.3 }), stir(said('Go down, Sophia')-.42, { gazeX:.45, gazeY:-.20, nod:.04 }, { holds:1.35, rises:.3, falls:.4 }), softens(said('Sophia, and Malik')-.1, 1, 1.0), nods(said('half an hour')+.1, .8)],
    swallows:[ends('Or it hasn’t, and somebody’s')+.75, said('Go down, Sophia')-.75] }) },
  'Sophia understands':{ says:['Or the little one is us.', 'And where are the plates?'], notes:() => ({ seen:through('14-one-count', '14c-go-down', { early:2, late:1 }),
    glances:[[shot('14-one-count').from-2, 'skyward'], [said('Little one, come back')+1.1, 'beside steady'], [said('Captain, I’ve decoded')+.5, 'skyward'], [said('one place empty')+.9, 'beside steady']],
    stirs:[ponders(ends('Or it hasn’t, and somebody’s')-.8, .35, .8), breathes(said('Or the little one is us')-.5, .7), startles(said('is us')-.1, .6, .8), stir(said('That’s what worries me')+.3, { inner:.2, awake:.2, press:.1 }, { holds:1.2, rises:.6 }), startles(said('It’s a manual')+.1, .9, .9), smiles(said('a manual')+.5, .4, 2.5), startles(said('one place empty')+.3, .7, .9),
      smiles(said('teach the flies')+.5, .34, .8), startles(said('Go down, Sophia')+.35, .6, .6), smiles(said('Go down, Sophia')+.9, .46, 2.2), nods(ends('Well, a spider doesn’t')-.1, .9)] }) },

  // --- Down, and back
  // At the door of the pod she lays her hand on the sign and reads it, and it takes her a moment to know who has drawn it. The door goes past her, and she looks ahead.
  'Sophia reads the door':{ who:'hana', mood:['interest', .3], look:'windowView', notes(now = atTheDoor()) { return { seen:[shot('15-the-line').from-1, shot('16-the-first-word-we-use').to+1], glances:[[shot('15-the-line').from-1, 'windowView'], [now.reaches+.10, 'beside tender'], [now.pushes+.55, 'windowView']],
    // The sign is beside her, a little below her eyes.
    stirs:[stir(now.reaches+.15, { gazeX:.10, gazeY:1.35, nod:.42 }, { holds:now.pushes-now.reaches-.35, rises:.5, falls:.7 }), softens(now.lies+.10, .7, 2), smiles(now.lies+.45, .60, 3), breathes(now.pushes-.35, .6)] }; } },
  // Sophia behind her visor, in one breath from the glass under the dust to the last burst, with everything that she says there. A door without a handle puzzles her, and then her own lamp opens it. In the lock the dust lifts off the floor before her
  // eyes, and it takes her two seconds to know why. What she looks at, and what goes over her face in the hall while she is silent, is in archive-face-acting.mjs.
  'Sophia in the archive':{ says:['Captain, we’ve found them!', 'There’s a door here', 'Look, the dust is floating!', 'Malik, turn off your lamp', 'They wanted somebody to see', 'It goes down for kilometres', 'There aren’t any stairs.', 'It’s the light through the plate.'], notes:() => ({ seen:[shot('17b-under-the-floor').from, shot('17h-half-an-hour').to+1], swallows:[said('That was one fifty-seven')+.35],
    stirs:[startles(said('Captain, we’ve found')-.5, .9, .6), startles(said('found them!')-.1, .7, .5), stir(said('Each plate holds')-.3, { inner:.20, awake:.30 }, { holds:1.6 }), smiles(said('monoliths together')+.1, .40, 1.8),
      peers(said('There’s a door')-.3, .6, 1.2), startles(said('door here')-.2, .5, .4), stir(said('no handle')-.15, { inner:.22, tilt:.22, brow:-.08 }, { holds:1.0 }), ponders(said('Tilt your lamp')-.2, .5, 1.0), startles(said('meets the mark')+.15, .9, .6), smiles(said('meets the mark')+.5, .42, 1.6),
      startles(said('Look, the dust')-.45, .8, .6), stir(said('Look, the dust')-.1, { awake:.45, inner:.22, brow:.10 }, { holds:2.6, rises:.5 }), breathes(said('gas in here')-.75, .8), startles(said('gas in here')-.30, 1, .6), smiles(said('gas in here')+.15, .50, 3.2), softens(ends('gas in here')+.4, .6, 2),
      stir(said('Malik, turn off')-.3, { lean:.10, awake:.20, inner:.10 }, { holds:1.8, rises:.4 }), nods(ends('for a moment')-.1, .6),
      breathes(said('They wanted somebody to see')-.8, .8), softens(said('They wanted somebody to see')-.2, .8, 3.0), stir(said('somebody to see')-.1, { inner:.24, awake:.25 }, { holds:1.6, rises:.6 }), smiles(said('see this')+.1, .34, 2.4),
      // She laughs in disbelief while she says it.
      breathes(said('It goes down for')-.62, 1.2), startles(said('It goes down for')-.12, .8, .7), stir(said('goes down for')+.15, { nod:.10, lean:.12 }, { holds:.25, rises:.3 }), smiles(said('for kilometres')+.05, .46, 1.0), startles(said('and every wall')-.05, .9, .8), smiles(said('full of plates')-.05, .62, 2.6),
      // First she wonders, and in the silence between the two sentences she knows it.
      stir(said('There aren’t any stairs')-.2, { inner:.16, tilt:.18, brow:-.06 }, { holds:1.3 }), breathes(said('They swam in here')-.52, .7), startles(said('They swam in here')-.30, .9, .6), softens(said('They swam in here')+.2, .7, 2.0), smiles(said('just like us')-.05, .85, 3.0),
      // Quietly she finds it out. Then she plays.
      breathes(said('It’s the light through')-.50, .6), startles(said('through the plate')-.05, .6, .6), stir(said('Look, now it’s on you!')-.30, { lean:.16, awake:.30 }, { holds:.5, rises:.25 }), smiles(said('on you!')-.20, .80, 2.0)] }) },
  // Malik beside her in the archive. What he looks at and feels second by second is in archive-face-acting.mjs. He says nothing until they are between the shelves. There a smile is in his eyes before he teases her, and then he looks past her and has no breath left.
  'Malik in the glass':{ who:'pilot', mood:['interest', .35], look:'windowView', notes:() => ({ seen:[shot('17b-under-the-floor').from, betweenTheShelves()] }) },
  'Malik in the light':{ says:['Hold still.', 'Sophia, it’s all of them!'], notes:() => ({ seen:[betweenTheShelves()-1, shot('17h-half-an-hour').to+1],
    stirs:[stir(said('Hold still.')-.55, { squint:.22, asymmetry:.24, smile:.16 }, { holds:.9, rises:.45 }), smiles(said('on your cheek')-.10, .70, 1.6), startles(said('it’s all of them!')-.62, 1, .7), breathes(said('Sophia, it’s all')-.30, .9), stir(said('it’s all of them!')-.10, { awake:.5, inner:.22, brow:.12 }, { holds:1.8, rises:.3 })] }) },
  // The key goes down, and nobody answers. He looks at the one person who can still do something.
  'the Captain alone':{ says:['Sophia, say again?', 'Architect, I promised her'], notes:() => ({ seen:through('19-architect', '19-architect', { early:1, late:1 }), glances:[[ends('Sophia, say again?')+.30, 'lost steady'], [said('Architect, I promised')-.34, 'to lens eyeContact']], eyeContact:[said('I promised her')-.2, shot('19-architect').to],
    stirs:[...pressesTheKey().map(([from, to]) => stir(from-.22, { lean:.34, trunk:-.20, nod:.10 }, { holds:to-from, rises:.26, falls:.34 })), stir(ends('Sophia, say again?')+.05, { awake:.4, brow:.10, inner:.16 }, { holds:.5, rises:.25, falls:.5 }), stir(said('Architect, I promised')-.3, { inner:.20, nod:.10, squint:-.42, awake:.65, eased:.45, smile:-.10 }, { holds:9, rises:.5 }), stir(ends('Architect, I promised')+.1, { press:.18 }, { holds:3 })] }) },
};
export const takeNames = Object.keys(takes);

const silent = ({ who, mood, look }, { seen:[from, to] }) => ({ who, words:'', begins:from, lasts:to-from, cue:['0SIL', {}], act:{ to:'self', mood, looks:[look], cues:[], end:'hold' } });
const made = new Map();
/**
 * The take of that name, or the one line that contains these words if it belongs to no other take: { who, begins, ends, lines, pose(time), hairLag(time), plan(after) }. LINES says when each of its lines is spoken, { begins, ends }, and PLAN where eyes
 * and head are aimed so long after it begins, without what words and feelings add.
 */
export function takeOf(name) {
  if (made.has(name)) return made.get(name);
  const planned = takes[name] ?? { says:[name] }, plan = planned.notes?.() ?? {}, notes = { ...plan, stirs:plan.stirs?.flat() }, parts = planned.says?.map(lineWith) ?? [silent(planned, notes)], { pose, plan:aims } = takeFrom('first-word '+name, parts, notes), last = parts.at(-1);
  // Free hair lags behind the turn and the nod of the head.
  const take = { who:parts[0].who, begins:parts[0].begins, ends:last.begins+last.lasts, lines:parts.filter(({ words }) => words).map(({ begins, lasts }) => ({ begins, ends:begins+lasts })), pose, plan:aims, hairLag:time => ['turn', 'nod'].map(key => trailing(t => pose(t)[key], time)) };
  made.set(name, take);
  return take;
}
/** The name of the take in which a line is said. */
export const takeWith = part => { const { words } = line(part); return Object.keys(takes).find(name => takes[name].says?.some(says => words.includes(says))) ?? words; };
