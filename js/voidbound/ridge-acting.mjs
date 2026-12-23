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
//   star     light of the star in her eyes
const score = {
  // The star dims: she attends. It brightens: she wonders. It does so again
  // and again: wonder turns into joy.
  browInFar:   [[9.90,10.36,2.7],[10.66,11.12,.9],[11.62,12.60,-2.2],[13.1,14.1,-.5]],
  browInNear:  [[9.86,10.30,3.3],[10.62,11.05,1.0],[11.55,12.52,-2.9],[13.0,14.1,-.5]],
  browOutFar:  [[9.95,10.42,.5],[10.65,11.14,3.0],[11.60,12.62,-2.4]],
  browOutNear: [[9.92,10.38,.4],[10.60,11.06,3.9],[11.50,12.55,-3.1]],
  gather:      [[9.88,10.34,1.7],[10.60,11.02,-1.6]],
  lidsFar:     [[9.62,9.98,3.4],[10.60,10.96,1.7],[11.66,12.55,-2.7],[13.1,14.0,-.4]],
  lidsNear:    [[9.62,9.96,3.7],[10.58,10.93,2.0],[11.60,12.50,-3.1],[13.1,14.0,-.4]],
  lowerFar:    [[9.66,10.10,-.4],[11.92,12.66,1.9],[13.1,14.1,-.5]],
  lowerNear:   [[9.66,10.08,-.4],[11.80,12.56,2.7],[13.0,14.1,-.7]],
  seal:        [[9.92,10.42,.42],[10.66,11.14,-.5],[11.46,12.3,.1],[13.1,14.1,.08]],
  jaw:         [[9.88,10.40,-.030],[10.64,11.18,.040],[11.44,12.42,-.014],[13.0,14.2,-.006]],
  lip:         [[10.7,11.2,.5],[11.62,12.56,1.7],[13.1,14.1,-.5]],
  smileNear:   [[10.74,11.24,.12],[11.42,12.50,.80],[13.0,14.1,-.18]],
  smileFar:    [[11.60,12.62,.78],[13.1,14.2,-.18]],
  cheekNear:   [[11.52,12.56,.92],[13.05,14.1,-.2]],
  cheekFar:    [[11.72,12.70,.84],[13.1,14.2,-.2]],
  nostrils:    [[10.62,10.98,1],[11.22,11.86,-.8]],
  swallow:     [[10.18,10.48,1],[10.54,10.94,-1]],
  star:        [[9.76,10.08,-.8],[10.54,10.84,.95],[11.26,11.48,-.7],[11.74,11.98,.7],[12.20,12.40,-.55],[12.60,12.86,.6]],
};
// Where each line stands at the cut.
const atRest = { lidsFar:-2.6, lidsNear:-2.6, lowerFar:.5, lowerNear:.6, jaw:-.009, star:1 };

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

// A lid falls fast and opens again at half the speed, slower towards the end.
const falls = .085, stays = .034, opens = .34;
function blinkAt(start, t) {
  const down = clamp((t-start)/falls), up = clamp((t-start-falls-stays)/opens);
  const rise = 1-(1-up)**2.6;
  return down*down*(3-2*down)-rise*rise*(3-2*rise);
}
// She blinks as if to check whether she saw right, and once more as her
// smile lands.
const [,smileLands] = score.smileNear[1];
export const blinks = [9.33,smileLands+.12];

// Nobody holds a star with still eyes. They jump around it by a degree at
// most, in a thirtieth of a second: when, how far to the right, how far down.
// The jumps add up to nothing, so she looks at the star again in the end.
const jumps = [[8.94,.55,-.3],[9.17,-.8,.25],[10.24,.7,.2],[11.42,-.6,-.35],[12.06,.55,.3],[13.18,-.75,.15],[13.56,.35,-.25]];
const jumpSeconds = .034;
const gazeAt = t => jumps.reduce(([x,y],[at,dx,dy]) => {
  const u = eased([at,at+jumpSeconds,1],t);
  return [x+u*dx,y+u*dy];
},[0,0]);

const degrees = Math.PI/180;

export function faceAt(story) {
  const act = Object.fromEntries(lines.map(name => [name,lineAt(name,story)+(drifting[name] ?? 0)*drift(name,story)]));
  const blink = blinks.reduce((sum,start) => sum+blinkAt(start,story),0);
  // The lower lid comes up a little in a blink and slides towards the nose.
  // The upper one stops where it meets it, higher when she smiles.
  const lower = [act.lowerFar,act.lowerNear].map(smile => smile*(1-.4*blink)+2.2*blink);
  const open = [act.lidsFar,act.lidsNear].map(lids => lids*degrees);
  return {
    act, blink, gaze:gazeAt(story),
    lidTurn:open.map((from,eye) => from+(shutTurn+(lower[eye]+.4)/lidRadius-from)*blink),
    lowerLid:[...lower,7*blink],
  };
}
