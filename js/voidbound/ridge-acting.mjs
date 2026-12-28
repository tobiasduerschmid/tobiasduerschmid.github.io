import { shutTurn, lidRadius } from './young-sophia-eyes.mjs';

// What young Sophia's face does while she watches the star. Everything is a
// function of recording time, so a seek and a replay agree.
//
// The narrator is the grown-up Sophia. The girl says nothing: her lips part
// with wonder and with breath, never in time with the words.
//
// Each line is a list of moves: from when, until when, how much. A move
// starts and ends without a jerk, and moves of one line add up. The two sides
// of her face are separate lines, because no feeling is ever symmetrical.
//   brows    pixels up, the inner and the outer half of each brow
//   gather   pixels that the inner ends draw together
//   lids     degrees by which the upper lids open further than painted
//   lower    pixels that the lower lids rise
//   seal     share of the gap by which the lips close of their own accord
//   jaw      radians that the jaw drops
//   lip      pixels by which the upper lip bares the teeth
//   smile    pull on each corner of the mouth, cheek what follows above it
const score = {
  // The last dims of a group: she attends. The star rests: she holds her
  // breath. It begins again at 11.05: she wonders, and wonder turns into joy.
  browInFar:   [[9.90,10.36,2.7],[10.84,11.30,.9],[11.62,12.60,-2.2]],
  browInNear:  [[9.86,10.30,3.3],[10.80,11.23,1.0],[11.55,12.52,-2.9]],
  browOutFar:  [[9.95,10.42,.5],[10.83,11.32,3.0],[11.62,12.62,-2.4]],
  browOutNear: [[9.92,10.38,.4],[10.78,11.24,3.9],[11.54,12.55,-3.1]],
  gather:      [[9.88,10.34,1.7],[10.78,11.20,-1.6]],
  lidsFar:     [[9.62,9.98,3.4],[10.80,11.16,1.7],[11.66,12.55,-2.7]],
  lidsNear:    [[9.62,9.96,3.7],[10.78,11.13,2.0],[11.60,12.50,-3.1]],
  // The smile crests in the blink. On the outward breath the lips ease
  // first. Her cheeks keep a little of the smile under her eyes.
  lowerFar:    [[9.66,10.10,-.4],[11.92,12.66,1.9],[13.08,14.22,-.44]],
  lowerNear:   [[9.66,10.08,-.4],[11.80,12.56,2.7],[12.96,14.07,-.68]],
  // A tiny intake as the star returns. Her lips let go first. The
  // weight of the jaw follows and settles on the outward breath.
  seal:        [[9.92,10.42,.42],[10.82,11.24,-.5],[11.46,12.3,.1],[12.76,13.86,.14]],
  jaw:         [[9.88,10.40,-.030],[10.91,11.43,.044],[11.49,12.50,-.018],[12.63,13.62,-.006]],
  lip:         [[10.91,11.35,.5],[11.62,12.56,1.7],[12.60,13.49,-.85]],
  smileNear:   [[10.92,11.42,.12],[11.42,12.50,.86],[12.54,13.46,-.14]],
  smileFar:    [[11.60,12.62,.81],[12.68,13.62,-.15]],
  cheekNear:   [[11.52,12.56,.92],[12.95,14.07,-.16]],
  cheekFar:    [[11.72,12.70,.84],[13.06,14.2,-.13]],
  nostrils:    [[10.80,11.16,1],[11.36,11.98,-.8]],
  swallow:     [[10.18,10.48,1],[10.54,10.94,-1]],
};
// Where each line stands at the cut.
const atRest = { lidsFar:-2.6, lidsNear:-2.6, lowerFar:.5, lowerNear:.6, jaw:-.009 };

// The dissolve lays the star of the next shot on the light in her eye. Her
// stance and head come to rest for the match. The muscles of her face keep
// their own time as she breathes out.
const tires = 12.3;
export const restsAt = 13.3;
export function settled(t) {
  if (t <= tires) return t;
  const u = Math.min(1,(t-tires)/(restsAt-tires));
  return tires+(restsAt-tires)*(u-u*u*u+.5*u*u*u*u);
}

// The quintic easing starts and ends without speed and without acceleration.
const clamp = x => Math.max(0,Math.min(1,x));
function eased([from,to,change], t) {
  const u = clamp((t-from)/(to-from));
  return change*u*u*u*(10+u*(6*u-15));
}
export const lines = Object.keys(score);
const lineAt = (name,t) => score[name].reduce((sum,move) => sum+eased(move,t),atRest[name] ?? 0);

// No face holds still. Muscles that hold an expression drift by fractions of a
// pixel, each at its own pace.
const drifting = { browInFar:.35, browInNear:.4, browOutFar:.3, browOutNear:.35, lidsFar:.35, lidsNear:.35,
  lowerFar:.18, lowerNear:.2, seal:.018, smileNear:.03, smileFar:.03, cheekNear:.03, cheekFar:.03, nostrils:.12 };
const drift = (name,t) => {
  const seed = 1.7*lines.indexOf(name);
  return .5*Math.sin(2.1*t+seed)+.32*Math.sin(3.7*t+2.6*seed)+.18*Math.sin(6.3*t+4.1*seed);
};

// The first blink is quick, as if to check what she saw. She lets
// the second one linger over the smile.
function blinkAt({ start, falls, stays, opens }, t) {
  const down = clamp((t-start)/falls), up = clamp((t-start-falls-stays)/opens);
  const rise = 1-(1-up)**2.6;
  return down*down*(3-2*down)-rise*rise*(3-2*rise);
}
const [,smileLands] = score.smileNear[1];
const blinks = [
  { start:9.33, falls:.081, stays:.029, opens:.27 },
  { start:smileLands-.1, falls:.094, stays:.041, opens:.35 },
];

// Nobody holds a star with still eyes. They jump around it by one to two
// degrees, in a thirtieth of a second: when, then pixels to the right and down.
// The jumps add up to nothing, so she looks at the star again in the end.
// The second comes as her lids open again, just before her head rises.
const jumps = [[8.94,.88,-.42],[9.5,-1.28,.36],[10.24,1.1,.28],[11.24,-1.2,-.5],[12.02,.5,.28]];
const jumpSeconds = .034;
const gazeAt = t => jumps.reduce(([x,y],[at,dx,dy]) => {
  const u = eased([at,at+jumpSeconds,1],t);
  return [x+u*dx,y+u*dy];
},[0,0]);

// Head, breath and stance. A held breath interrupts her watching, then she
// recognizes something: the head goes up first, the breath follows.
//   head    radians that the chin is raised, against the painting
//   breath  1 with full lungs
//   lift    she stands up straight at the telescope, find: she has the star
const soft = (from,to,t) => { const u = clamp((t-from)/(to-from)); return u*u*(3-2*u); };
const deep = (from,to,t) => eased([from,to,1],t);
export function bodyAt(time) {
  const story = settled(time);
  return {
    head:-.034+.048*deep(9.52,10.81,story)-.011*deep(11.52,13.31,story),
    breath:.65*(soft(.1,1.42,story)-soft(1.72,3.5,story))+.48*(soft(3.78,5.31,story)-soft(5.44,7.84,story))
      +deep(9.53,10.97,story)-deep(11.46,14.19,story)+.09*deep(12.4,13.6,time)*Math.sin(1.9*(time-12.6)),
    lift:soft(.73,3.52,story), find:soft(5.87,7.98,story),
  };
}

const degrees = Math.PI/180;

export function faceAt(story) {
  const act = Object.fromEntries(lines.map(name => [name,lineAt(name,story)+(drifting[name] ?? 0)*drift(name,story)]));
  const blink = blinks.reduce((sum,move) => sum+blinkAt(move,story),0);
  // The lower lid comes up a little in a blink and slides towards the nose.
  // The upper one stops where it meets it, higher when she smiles.
  const lower = [act.lowerFar,act.lowerNear].map(smile => smile*(1-.4*blink)+2.2*blink);
  // A small change of fixation brings the upper lids along a little
  // later. They still meet the lower ones exactly during a blink.
  const follow = (.6*gazeAt(story-.035)[1]+.4*gazeAt(story-.07)[1])/lidRadius;
  const open = [act.lidsFar,act.lidsNear].map(lids => lids*degrees-.48*follow);
  return {
    act, blink, gaze:gazeAt(story),
    lidTurn:open.map((from,eye) => from+(shutTurn+lower[eye]/lidRadius-from)*blink),
    lowerLid:[...lower,7*blink],
  };
}
