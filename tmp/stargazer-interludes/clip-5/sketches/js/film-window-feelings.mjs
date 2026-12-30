// What the three friends feel at the window, second by second, and how it shows. The scene by scene list is review-film-2026-12-30/fixes/FEELINGS.md.
// Seconds of the film. One line is one feeling: [from, until, what face() of js/pair-face.mjs takes]. Neighbours melt into each other over MELT seconds
// on either side of their border, so a feeling turns at a moment one can name, and never jumps.
import * as T from '/three/three.module.js';
import {fade,pulse} from './film-architect-camera.mjs';
import {arriving} from './pair-face.mjs';

const MELT=.24;
/** SHOW in a line: how far the head comes round to the camera, for we swim behind them. Where nothing is said it is this much. */
const SHOWN=.55;

// Joy goes by the ten steps of that list, a tenth each: play 3, the greeter 4, the lamp that lights 6 for a moment,
// an Architect and a Listener 4, best friends 6. The usual carefulness of the Skeptic is worry of about .3.
const maker=[
  // Play, and then the tongue between the teeth.
  [20,33.2,{joy:.3,wonder:.2}], [33.2,40.1,{doubt:.35,smile:-.1,open:-.1}],
  // It fails once, and it winces. Then it lights, and it shows the others.
  [40.1,41.3,{doubt:.3,wonder:.25}], [41.3,42.25,{sorrow:.35,worry:.4,open:-.35,ears:-.2,show:.75}], [42.25,42.8,{wonder:.85,show:.8}],
  [42.8,44.6,{joy:.6,wonder:.35,excite:.4,show:.9}], [44.6,48.2,{joy:.4,show:.7}],
  [48.2,53,{love:.35,joy:.2}], [53,58.6,{love:.3,joy:.15,show:.4}],
  // It becomes an Architect: certain, proud.
  [58.6,60.4,{wonder:.55,show:.8}], [60.4,63.6,{joy:.4,wonder:.1,lift:.12,ears:.15,show:.9}], [63.6,67.4,{joy:.35,show:.75}],
  // Glad for the Listener, amused about the Skeptic.
  [67.4,75,{wonder:.3,joy:.3}], [75,81,{doubt:-.35,smile:.25}], [81,86.6,{joy:.25}],
  // The quarrel: look at it, just look at it!
  [86.6,89.7,{joy:.25,excite:.2,show:.7}], [89.7,91.2,{wonder:.6,joy:.3,excite:.7,gape:.35,ears:.2,show:.9}],
  [91.2,92.7,{doubt:-.7,gape:.18,excite:.3,show:.85}], [92.7,99,{joy:.6,love:.5,wonder:.1,show:.95}]
];
const listener=[
  [20,41.9,{joy:.3,wonder:.2}], [41.9,43.4,{wonder:.75,show:.7}], [43.4,45.3,{joy:.35,wonder:.3,show:.75}],
  // Hello! A little shy when the fish really comes, and then delighted.
  [45.3,46.2,{wonder:.55,love:.3,worry:.12,show:.8}], [46.2,48.6,{joy:.45,wonder:.2,excite:.3,show:.85}],
  [48.6,53,{love:.4,wonder:.15}], [53,58.6,{love:.4,joy:.15,show:.4}], [58.6,64,{wonder:.3,joy:.3}], [64,67.4,{joy:.3}],
  // It becomes a Listener: up and out through the window.
  // The head leans so that an ear stands on either side of it: turned further to us, the near one would lie across its neck.
  [67.4,69.8,{wonder:.7,ears:.2,tilt:-.3,show:.5}], [69.8,73,{wonder:.5,love:.5,joy:.2,ears:.4,tilt:-.5,show:.5}], [73,76.4,{joy:.4,love:.4,ears:.2,tilt:-.4,show:.5}],
  [76.4,84.6,{love:.35,wonder:.15}], [84.6,89.8,{love:.35,joy:.2,show:.7}],
  // Arms open: no, please, think of the others.
  [89.8,90.6,{worry:.35,wonder:.25,show:.85}], [90.6,92.2,{worry:.5,wonder:.45,gape:.3,ears:.3,excite:.3,show:.9}], [92.2,92.9,{doubt:.3,love:.3,show:.85}],
  [92.9,99,{love:.55,joy:.6,wonder:.1,show:.95}]
];
const skeptic=[
  [20,41.6,{worry:.25,joy:.15}], [41.6,43.2,{wonder:.6,worry:.2,show:.7}], [43.2,45.6,{wonder:.35,joy:.25,show:.65}], [45.6,47,{worry:.25,wonder:.25}],
  // And one kept asking: how does it do that? Careful, not unhappy.
  [47,49.4,{worry:.35,doubt:.45,show:.8}], [49.4,52.6,{worry:.45,doubt:.25,wonder:.2,show:.85}], [52.6,58.6,{worry:.25,love:.2,show:.4}],
  [58.6,67.4,{wonder:.25,worry:.25}], [67.4,75.4,{worry:.3,love:.2}],
  // It becomes a Skeptic, with a frown.
  [75.4,78.2,{worry:.45,show:.8}], [78.2,81.2,{doubt:.75,worry:.25,show:.85}], [81.2,84.8,{worry:.4,show:.8}], [84.8,89.6,{worry:.4,doubt:.25,show:.75}],
  [89.6,91.1,{worry:.5,show:.85}], [91.1,92.6,{doubt:.9,worry:.3,show:.9}],
  // Even the Skeptic. A little unsure still, and happy.
  [92.6,99,{love:.5,joy:.55,wonder:.1,worry:.08,show:.95}]
];
export const feelings={maker,listener,skeptic};
/** Whose eyes are sharp from which second on: rows for faceFocus() of film-face-focus.mjs. The lights on the backs may be soft. */
export const sharp=[
  [20,['maker','skeptic']], [40.0,'maker'], [45.1,'listener'], [48.0,'skeptic'], [52.6,['maker','listener','skeptic']],
  [58.4,'maker'], [67.6,'listener'], [76.6,'skeptic'], [85.6,['maker','listener','skeptic']], [90.6,'listener'], [91.4,'skeptic'], [92.5,['maker','listener','skeptic']]
];

/** Years later, alone at the same window. Seconds since the cut to it. It hangs the lamp with all its care, looks out, and hopes against what it knows. */
export const waiting=[
  [-9,3.9,{worry:.3,love:.35,show:.7}], [3.9,6.1,{worry:.45,show:.8}], [6.1,7.6,{love:.6,smile:.1,show:.85}],
  [7.6,30,{sorrow:.5,love:.35,wonder:.15,show:.8}]
];
/** What it looks at: the lamp, and then the dark water. */
export const waitingLooks=[[-9,7.3,'lamp'],[7.3,30,'sea']];

/** What is felt at second T, on its way through the face: the eyes have it first, then the mouth, then ears and head. */
export const feltAt=(rows,t)=>arriving(at=>mixture(rows,at),t);

function mixture(rows,t) {
  const felt={show:0};
  for(const [from,until,{show=SHOWN,...parts}] of rows) {
    const share=fade(from-MELT,from+MELT,t)*(1-fade(until-MELT,until+MELT,t));
    if(!share)continue;
    felt.show+=share*show;
    for(const [name,much] of Object.entries(parts))felt[name]=(felt[name]??0)+share*much;
  }
  return felt;
}

/** Where the eyes are, between the last thing and the next: they go a little ahead of the head. PLACES are in the axes of FRAME. */
export function eyesOn(rows,t,places,frame) {
  const at=new T.Vector3(),ahead=t+.16;
  let sum=0;
  for(const [from,until,what] of rows) {
    const share=fade(from-.16,from+.16,ahead)*(1-fade(until-.16,until+.16,ahead));
    sum+=share;
    at.addScaledVector(places[what],share);
  }
  // With a large change of gaze goes a blink, two times out of three.
  const blink=rows.reduce((most,[from],i)=>i%3===2?most:Math.max(most,pulse(from-.20,from-.09,from-.05,from+.16,t)),0);
  return sum>.01?{lookAt:frame.localToWorld(at.divideScalar(sum)),weight:Math.min(1,sum),blink}:{};
}
