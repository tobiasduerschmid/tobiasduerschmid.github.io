// The words in which the acting is written: poses, the slow feelings under a
// line, inflections for a single word, and the places people look at. The
// film's score and the notes of the interviews (acting.mjs) both use them.

// Offsets from each crew member's resting expression. A pose is a destination,
// held through a thought. Breathing, blinks and articulation run independently.
export function pose(gazeX, gazeY, turn, nod, brow, smile, lean = 0, expression = {}) {
  return { gazeX, gazeY, turn, nod, brow, smile, lean, arch:0, tilt:0, asymmetry:0, squint:0, ...expression };
}

export const rest = { ...pose(0, 0, 0, 0, 0, 0), incline:0 };
// The interviewer is at the lens. Pick slightly different points on
// their face when the thought changes. Instrument marks stay in cabin space.
export const listenerMark = { gazeX:-.26, gazeY:.14 };
export const explain = pose(-.24, .14, -.04, .03, .12, .04);
export const insist = pose(-.29, .11, -.09, .14, -.21, -.12, .1, { squint:.21, arch:-.16 });
export const reassure = pose(-.23, .17, .02, .09, .14, .24, .12, { squint:.12, asymmetry:.13 });
export const question = pose(.13, -.03, .10, -.06, .28, -.06, .1, { tilt:.26, squint:-.16 });
export const alarm = pose(-.18, -.12, -.03, -.13, .42, -.28, -.68, { squint:-.42, arch:.16 });
export const warning = pose(-.24, .12, -.06, .07, -.28, -.21, .08, { squint:.14, arch:-.15 });
export const exhausted = pose(-.26, .46, -.08, .25, -.16, -.16, .56, { squint:.29, tilt:-.17 });

// The rail indicators are below the engineer's left hand. The second
// bank of displays is to the right, with the flight deck window above it.
export const panel = pose(-.62, .68, -.23, .21, -.14, -.06, .52);
export const checkFault = pose(-.68, .72, -.27, .26, -.34, -.2, .77, { squint:.15, arch:-.19 });
export const readLog = pose(.35, .59, .14, .17, -.08, -.04, .39);
export const compare = pose(-.31, .51, -.12, .16, .14, .02);
export const listen = pose(.43, .15, .17, .04, .22, -.04, .36);
export const windowView = pose(.49, -.17, .22, -.12, .13, -.07);
// Counting along with a light at the window. The smile makes room for attention.
export const counting = pose(.49, -.17, .22, -.12, .02, -.26, .16, { squint:.08 });
export const danger = pose(.49, -.17, .16, -.07, -.12, -.24, .33, { arch:.12, squint:-.16 });
export const disbelief = pose(.27, -.09, .12, -.14, .39, -.15, -.45, { squint:-.31, tilt:-.27 });
export const remember = pose(-.41, .21, -.17, .04, .07, -.11, -.32);
export const regret = pose(-.35, .60, -.14, .26, -.24, -.29, -.08, { arch:.39, squint:.14, asymmetry:-.10 });
export const relief = pose(-.23, .27, -.12, .12, .12, .36, -.05, { squint:.23, asymmetry:.14 });
export const hope = pose(-.03, -.09, -.02, -.10, .25, .16);
// Sophia is photographed in three-quarter view looking up into the room.
// Keep the same lens target as she recalls the night and leans closer.
// These are actor coordinates, before the entire shot is mirrored.
export const address = pose(-.60, .49, -.21, .065, .06, .17, 0, { asymmetry:.04 });
export const recall = pose(-.69, .53, -.14, .13, .08, .29, -.21, { squint:.09, asymmetry:.11 });
// Back at a place she was fond of, with her eyes on nothing in front of her.
export const lookBack = pose(-.18, .92, -.08, .25, .1, .3, -.12, { squint:.12, asymmetry:.1 });
export const welcome = pose(-.57, .47, -.18, .085, .16, .37, .13, { squint:.09, asymmetry:.12 });
export const skyward = pose(.09, -.32, .035, -.105, .32, .23, .03, { squint:-.16 });
// She leans in to examine the evidence, then lifts her chin as she
// recognises it. Save the cheek lift for sharing the answer.
export const study = pose(-.64, .51, -.27, .14, -.14, -.07, .43, { squint:.16, arch:-.09 });
export const curious = pose(-.55, .47, -.19, .048, .23, .27, .35, { squint:-.19, tilt:.14, asymmetry:.12 });
export const discovery = pose(-.58, .46, -.23, -.083, .29, .29, .04, { squint:-.23, tilt:-.07 });
export const delighted = pose(-.62, .49, -.16, .022, .21, .54, .18, { squint:.10, asymmetry:.09 });
// The same face to face with somebody: the eyes stay open.
export const beaming = { ...delighted, squint:-.05 };
export const awe = pose(-.58, .48, -.17, -.079, .27, -.035, -.22, { squint:-.20 });
export const apprehensive = pose(-.64, .53, -.18, .095, -.06, -.35, -.28, { arch:.19, tilt:-.08, squint:-.13 });
export const concern = pose(-.58, .51, -.18, .14, -.18, -.2, .07, { arch:.32, tilt:-.14 });
export const wonder = pose(.44, -.21, .18, -.17, .37, .32, .03, { squint:-.23, tilt:.11 });
export const tender = pose(-.31, .43, -.15, .15, .15, .31, .15, { squint:.17, arch:.19, asymmetry:.11 });
export const uncertain = pose(-.29, .12, -.09, .09, -.08, -.16, .39, { arch:.27, tilt:-.14 });
export const confide = pose(-.29, .12, -.09, .075, .19, .07, .48);
export const eyeContact = pose(listenerMark.gazeX, listenerMark.gazeY, -.08, .015, .03, -.03);
export const resolve = pose(-.25, .08, -.10, .115, -.11, -.14);

// The flight controls are below the lens. The pilot has the clock
// just above them. Keep his eyes there until the count goes past twelve.
export const controls = pose(.18, .46, .07, .13, -.07, -.04, .41);
export const flightClock = pose(.15, .31, .06, .09, -.02, -.08);
export const overdue = pose(.15, .30, .06, .045, .19, -.14);
export const radio = pose(-.19, .11, -.055, .03, .08, -.10);
// Into the microphone, to somebody who is not in the room. The eyes are level.
export const calling = pose(-.3, .74, -.16, .2, -.06, -.1, .3);
export const promise = pose(-.23, .10, -.07, .045, .13, .24, .26);
export const steady = pose(-.22, .09, -.07, .055, .025, .04);
export const earpiece = pose(.16, .23, .09, .055, .09, -.02);
export const search = pose(.15, .49, .06, .14, -.22, -.24);

// A glance at a second instrument beside the first. It is made with the eyes
// alone. Chin and brows are kept for a sight that matters.
export const secondGauge = { gazeX:-.2, gazeY:.96 };

// The slow feeling under a line. Positive inner-brow lift conveys worry.
// Negative values knit the brows in concentration.
export function feeling(inner, press, incline) {
  return { inner, press, incline };
}

export const neutral = feeling(0, 0, 0);
export const composed = feeling(-.11, .19, .04);
export const focused = feeling(-.33, .29, .11);
export const fond = feeling(.19, .07, -.36);
export const intent = feeling(-.04, .37, .39);
export const uneasy = feeling(.27, .42, .07);
export const shaken = feeling(.43, .48, -.18);
export const determined = feeling(-.22, .43, -.07);

// One inflection within the larger pose. The eyes hold the listener on
// this word. A brow moves first, followed by the cheek and then the chin.
// Negative squint opens the eyes. Tilt and corner lift are unilateral.
// Seconds from the stressed word to the chin's deepest point, then
// seconds to recover. A startled lift can be fast. Regret lingers.
export const catchBreath = { brow:.15, tilt:.11, squint:-.18, nod:-.056, arch:.08, peak:.11, recovery:.78 };
export const concede = { brow:.08, tilt:-.16, squint:.07, nod:.073, arch:.19, asymmetry:-.07, peak:.26, recovery:.54 };
export const challenge = { brow:-.04, tilt:.29, squint:.14, nod:-.037, arch:-.10, asymmetry:.08, peak:.21, recovery:.66 };
export const underline = { brow:-.09, tilt:-.08, squint:.12, nod:.082, arch:-.13, peak:.14, recovery:.39 };
export const ache = { brow:.045, tilt:-.12, squint:.095, nod:.06, arch:.25, asymmetry:-.095, peak:.36, recovery:.94 };
export const soften = { brow:.05, tilt:.12, squint:.12, nod:.04, arch:.13, asymmetry:.10, smile:.08, peak:.32, recovery:.71 };
export const realise = { brow:.12, tilt:.21, squint:-.10, nod:-.055, arch:-.10, peak:.17, recovery:.51 };

// How each person meets the eyes of whoever looks through the lens. Sophia's
// upturned portrait has its own lens target. Keep that eyeline as the
// interviewer takes over from the speaker.
export const facingViewer = { captain:eyeContact, engineer:eyeContact, pilot:eyeContact, hana:address };

// A place is where the eyes and the head go, without an expression.
function place({ gazeX, gazeY, turn, nod }) {
  return { gazeX, gazeY, turn, nod };
}

// Where each person finds the others and the things they name, in that
// person's own actor space. `viewer` is the interviewer, somewhere behind the
// lens. `crew` is everybody on the intercom. `lens` is the look straight at
// whoever watches, chosen for each portrait with
// scripts/measure-voidbound-lens.mjs. Most were painted looking up into the
// room, so the head turns a little, the chin comes down and the crown leans to the
// viewer's side. The eyes do the rest. A head that does all of it itself goes far
// beyond its painting: cheek and jaw become broad, and the person is no longer
// themselves. If it does nothing, they look down their nose.
export const marks = {
  captain: {
    viewer:place(facingViewer.captain), pilot:place(question), hana:place(listen), engineer:place(listen),
    crew:place(steady), window:place(windowView), lens:{ gazeX:-.39, gazeY:1.42, turn:-.15, nod:.14, incline:-.10 },
  },
  engineer: {
    viewer:place(facingViewer.engineer), captain:place(radio), panel:place(panel), window:place(windowView),
    crew:place(steady), hana:{ gazeX:-.12, gazeY:.24, turn:-.04, nod:.08 },
    // The core that Kite runs on stands on the side of the window.
    kite:{ gazeX:.42, gazeY:-.12, turn:.25, nod:-.1 },
    lens:{ gazeX:-.26, gazeY:1.95, turn:-.15, nod:.14, incline:-.14 },
  },
  pilot: {
    viewer:place(facingViewer.pilot), captain:{ gazeX:-.27, gazeY:.07, turn:-.13, nod:.02 },
    controls:place(controls), window:place(windowView), crew:place(steady),
    lens:{ gazeX:-.41, gazeY:1.12, turn:-.15, nod:.14, incline:-.16 },
  },
  hana: {
    viewer:place(facingViewer.hana), captain:place(uncertain), star:place(wonder), window:place(windowView),
    // The others around her on the bridge, and Mara at the hatch.
    crew:{ gazeX:-.34, gazeY:.33, turn:-.13, nod:.07 }, engineer:{ gazeX:.42, gazeY:.27, turn:.07, nod:.05 },
    lens:{ gazeX:-1.26, gazeY:.41, turn:-.235, nod:.085, incline:-.07 },
    // The people she introduces appear one after the other in the opposite corner
    // of the picture. She turns to her father. Malik gets a glance with little of
    // the head, and to Mara she also lifts her chin.
    father:{ gazeX:.48, gazeY:.38, turn:.12, nod:.14 },
    malik:{ gazeX:.4, gazeY:.35, turn:-.06, nod:.09 },
    mara:{ gazeX:.55, gazeY:.22, turn:.06, nod:-.03 },
  },
};

// Stands in a list of looks for the place where the speaker finds `target`.
// Eyes and head go there. The face takes on the expression of the pose `as`,
// or stays as it was.
export function toward(target, as) {
  return { toward:target, as };
}

// Where a look takes the eyes and the head: a pose, or a place in the marks.
export function aimOf(look, person) {
  if (!look.toward) return look;
  const found = marks[person]?.[look.toward];
  if (!found) throw new Error(`${person} does not know where to find ${look.toward}`);
  return found;
}
