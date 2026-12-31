// What the two before the window do in shot 34, in seconds of the film. The little one has not made up its mind yet: it lifts its free
// wing to their star, then tips it over to the grown one, and the grown one leans in. Whenever the star goes dark it starts and presses
// close, and the grown one takes it under its wing.
import * as T from '/three/three.module.js';
import {fade,pulse} from './film-architect-camera.mjs';
import {upright} from './film-neck.mjs';
import {feltAt} from './film-feelings.mjs';
import {arriving,headFrame} from './pair-face.mjs';

/** Who looks at what, for eyes and heads: [from, until, what]. 'star' is their star outside the window,
 * 'crew' the others who circle behind them. All of the crew look where they swim, until the light of the little one reaches them. */
export const looks={
  little:[[347,360.9,'star'],[360.9,362.5,'big'],[362.5,364.2,'star'],[364.2,367.6,'big'],[367.6,374.4,'star'],[374.4,376.8,'big'],
    [376.8,379.6,'star'],[379.6,387,'big'],[387,395.2,'star'],[395.2,407,'big']],
  big:[[347,358.8,'star'],[358.8,363.2,'little'],[363.2,364.6,'star'],[364.6,369.6,'little'],[369.6,376.6,'star'],[376.6,387,'little'],
    [387,395.3,'star'],[395.3,407,'little']],
  crew:[[395.6,400.6,'little']]
};

/** Whose eyes are sharp, from which second on, for js/film-face-focus.mjs. Null leaves the focus on the camera's own way, as in the wide pictures of the whirl. */
export const sharpOn=[
  [347,null], [358.4,'big'], [360.8,'little'], [364.7,['little','big']], [369.6,'big'],
  // "So that little one is still little."
  [376.5,'little'], [386.5,null],
  // Found again in the dark: both, with the hands between them.
  [400.4,['little','big']]
];

/** How far the lens is open at second T, as a multiple of what the camera's way asks for. Twice while the pair is what we look at (Tobias, 30 December 2026):
 * the star behind them softens a little and keeps its girders. It opens and closes in a second, together with the pulls of `sharpOn`. */
export const lensOpen=t=>1+pulse(358.2,359.2,386.3,387.3,t)+fade(400.2,401.2,t);

/** What they feel, in the words of js/pair-face.mjs: [from, until, how much of what, how many seconds it takes to come and to go (.5)].
 * As strong as review-film-2026-12-30/fixes/FEELINGS.md grades them: a tenth is one of its ten steps. The ship is a gentle scene.
 * SHOW: how far the head comes round, so that we see the face. Rows that overlap add up. */
export const feelings={
  little:[
    [347,361.2,{wonder:.4,show:.35}],
    // The star, look! And you? Trusting, and pleased with itself.
    [361.2,364.2,{wonder:.6,show:.85}], [364.2,368,{joy:.35,love:.3,show:.9}],
    [368,374.4,{wonder:.4,show:.4}], [374.4,376.8,{love:.35,joy:.2,show:.75}],
    [376.8,379.6,{wonder:.55,show:.95}], [379.6,381.72,{joy:.3,love:.35,wonder:.15,show:.95}],
    // For a breath the star is gone: the greatest fright of the film, and a small one. Then it is back, and somebody was there all the time.
    [381.72,382.7,{fear:.8,show:.95},.16], [382.7,384,{fear:.25,love:.25,show:.95}], [384,387,{love:.4,joy:.25,show:.95}], [387,395,{wonder:.35,show:.4}],
    // This time it stays dark. It is held, and the fright goes out of it.
    [395,397.2,{fear:.8,show:.95},.16], [397.2,401.6,{fear:.4,love:.15,show:.95}], [401.6,403.8,{fear:.12,love:.35,show:.95},.8], [403.8,408,{love:.4,joy:.32,show:.95},.8]
  ],
  big:[
    [347,358.8,{love:.2,show:.35}], [358.8,363.2,{love:.35,joy:.2,show:.8}], [363.2,364.6,{wonder:.2,love:.2,show:.5}],
    [364.6,369.6,{love:.4,joy:.28,show:.9}],
    // Back to the star that it will not see again.
    [369.6,376.6,{sorrow:.3,love:.25,show:.7},.8],
    [376.6,382,{love:.4,joy:.25,show:.95}], [382,383.4,{love:.35,worry:.4,show:.95},.25], [383.4,387,{love:.4,joy:.25,show:.95}],
    [387,395.3,{love:.25,sorrow:.15,show:.5}],
    [395.3,397,{worry:.45,love:.25,show:.95},.25], [397,408,{love:.42,joy:.28,show:.95},.8]
  ]
};
/** The crew are at home here: content and calm. When the star shuts they start; then the light of the little one reaches them, LATE seconds after it began,
 * and they are glad of it. What face() of js/pair-face.mjs takes. */
export function crewFeels(t,late) {
  const start=pulse(394.95,395.2,395.7,396.6,t), reached=pulse(395.6,396.2,399.4,402,t-late);
  return {joy:.2+.2*reached,love:.1*(1-start),wonder:.3*reached,fear:.5*start*(1-reached),posture:.6};
}
/** The feelings of WHO at second T, all together, as they come to a living face: the eyes first, then the mouth, then the ears and the head. */
export function feelingOf(who,t) {
  const feeling=arriving(at=>feltAt(feelings[who],at),t);
  // The child watches for the answer. Only the parent closes its eyes
  // with the answering squeeze, then meets the child's gaze again.
  const watch=pulse(403.92,404.32,405.16,405.58,t);
  if(watch){
    feeling.still=watch;
    if(who==='big')feeling.blink=pulse(404.60,404.737,404.79,405.01,t);
  }
  return feeling;
}

/** The lamps on a head light the face beside it: gold from the grown one, blue from the little one. Without them the faces would be black before their star. */
export function lampsOfTheHeads(scene) {
  const lights=[new T.PointLight(0xffc48a,0,2.2),new T.PointLight(0x8fdcff,0,2.2)];
  for(const light of lights){light.userData.noHaze=true;scene.add(light);}
  const at=new T.Vector3(), way=new T.Vector3();
  return (pair,viewer,t,dark)=>{
    const [big,little]=[pair.big,pair.little].map(faceAt);
    // Against the blazing star an eye needs more light on a face than in the dark.
    const near=(.35+.65*fade(358,363,t))*(3.8-2.8*dark);
    // Each companion receives a little more light from the other's
    // glowing wing as they squeeze one another's hand.
    const {asks,holds} = acting(t);
    [[lights[0],little,big],[lights[1],big,little]].forEach(([light,face,from],i)=>{
      way.copy(viewer).sub(face).normalize();
      at.copy(face).addScaledVector(way,.9).addScaledVector(from.clone().sub(face).normalize(),.34);
      light.position.copy(at);
      light.intensity=(i?.6:.62)*near*(1+(i?.48*asks:.73*holds));
    });
  };
}
const star=new T.Vector3(1,-60,1.4);
const crown=one=>new T.Vector3(0,.05,-.92).applyMatrix4(one.root.matrixWorld);
const faceAt=one=>new T.Vector3(0,.03,-.91).applyMatrix4(headFrame(one,new T.Matrix4())).applyMatrix4(one.root.matrixWorld);
const glance=.99;
/** Turns the two faces: eyes and heads follow `looks`, the faces show `feelings`. PAIR of js/pair.mjs, after pose(). VIEWER is the camera. */
export function showFaces(pair,t,viewer,extra={}) {
  pair.root.updateWorldMatrix(true,true);
  const places={star,big:crown(pair.big),little:crown(pair.little)};
  for(const who of ['little','big']) {
    // The place that is looked at glides from one thing to the next.
    const row=looks[who].findLast(([from])=>from-glance/2<=t)??looks[who][0], before=looks[who][looks[who].indexOf(row)-1]??row;
    const grown=who==='big', friend=grown?'little':'big';
    const {show=0,...feeling}=feelingOf(who,t);
    const toward=(duration,lead=0)=>T.MathUtils.lerp(+(before[2]===friend),+(row[2]===friend),fade(row[0]-duration/2,row[0]+duration/2,t+lead));
    // Solve the two attainable orientations before interpolating. The star is behind the pair.
    // Interpolating the wish itself would send a nose through the wrong side of the neck.
    const toStar=upright(pair[who],new T.Vector3(1,0,grown?-.3:.3),viewer,show,grown?.8:.7);
    const close=upright(pair[who],places[friend].clone().sub(places[who]),viewer,show,grown?.8:.7);
    if(grown) {
      // Bow over the little one, with the near ear held back from the sight line.
      close.turn-=.14*show;
      close.tilt+=.22*show;
    } else {
      // At the first eclipse the little one shrinks back from the glass, then
      // tips its nose up for reassurance. Keep the eyes on the parent throughout.
      const startle=pulse(381.69,381.97,382.22,383.1,t);
      close.turn-=.33*startle;
      close.lift+=.31*startle;
      close.tilt+=.14*startle;
    }
    const head=toward(grown?.68:glance), eyes=toward(.27,.12);
    const pose={...feeling,head:false,posture:.55,...extra[who]};
    for(const angle of ['turn','lift','tilt'])pose[angle]=T.MathUtils.lerp(toStar[angle],close[angle],head);
    const at=grown?faceAt(pair.little):places.big;
    const lookAt=star.clone().sub(places[who]).setLength(at.distanceTo(places[who])).add(places[who]).lerp(at,eyes);
    pair[who].face({...pose,lookAt});
  }
}

/** Everything they do that is not breathing, each from 0 to 1. */
export function acting(t) {
  return {
    // It shows the star with its wing …
    lift:pulse(362.55,363.7,366.7,368.6,t),
    // … and turns with it to the grown one: and you, what do you say?
    tip:pulse(364.15,365.25,366.5,368.9,t),
    // The grown one leans in, and takes its time to go back.
    lean:pulse(364.75,366.3,369,373.2,t),
    // On "still little" they turn to each other once more, more quietly.
    near:pulse(376.4,379.2,386,390.6,t),
    // The start: quick to come, and over in a second.
    // The second time we see it from far away, so it is larger.
    start:pulse(381.76,381.98,382.2,382.9,t)+2.1*pulse(394.98,395.2,395.5,396.4,t),
    // It presses close, and the wing of the grown one comes round it.
    close:.75*pulse(382,382.9,385.6,389.4,t)+fade(395.3,396.8,t),
    shelter:.75*pulse(382.3,383.7,386,390,t)+fade(395.7,397.8,t),
    // In the lasting dark it comes down to it altogether, head to head.
    stoop:.62*pulse(376.4,379.4,386,390.6,t)+fade(396.2,399.6,t),
    wraps:fade(396.2,399.6,t),
    // Two short bows. The small hand closes first, the parent answers on the next pair.
    asks:fade(403.806,404.205,t),
    holds:fade(404.595,404.994,t)
  };
}

/** Adds the acting to the breathing pair. GESTURE as pair.pose() in js/pair.mjs takes it. Gives back what the free wing of each does. */
export function together(gesture,t) {
  const {big,little,hands}=gesture, {lift,tip,lean,near,start,close,shelter,stoop,wraps,asks,holds}=acting(t);
  little.lean+=.10*lift-.38*tip-.10*near;
  little.at[0]+=.03*tip-.02*near;
  little.at[2]+=.05*lift;
  little.look+=.16*lift;
  big.lean+=.17*lean+.09*near;
  big.at[0]+=.13*lean+.07*near;
  big.at[2]-=.10*lean+.05*near;
  big.forward-=.05*lean;
  big.cradle.left-=.10*lean+.06*near;
  // The joined hands go along with both.
  hands.at[0]+=.02*lean;
  hands.at[2]+=.05*lift-.02*lean;
  // The start goes through the whole small body: it shrinks back from the pane, wings drawn in.
  little.at[1]+=.07*start;
  little.lean-=.20*start+.12*close;
  little.cradle.left-=.34*start+.16*close;
  little.cradle.right-=.34*start+.10*close;
  // It takes the joined hands along, so the grip stays as it is. The other hand comes with it from the pane.
  const [aside,up]=[-.17*close+.05*stoop,.05*close+.03*stoop];
  little.at[0]+=aside;
  little.at[2]+=up;
  hands.at[0]+=aside;
  hands.at[2]+=up;
  // Where the small head comes over, the joined hands make room for it, or a finger would lie in its cheek.
  const recoil=near*start;
  hands.at[0]-=.05*tip+.04*close+.03*near+.043*recoil;
  hands.at[2]-=.028*recoil;
  // Twice the small elbow comes so near that the long fingers straighten a little, or their tips would lie in it.
  gesture.opens=.16*(pulse(367.9,369,373.6,374.8,t)+pulse(396.6,397.3,398.3,399.1,t));
  gesture.glass=[aside,.05*start+.012*close+.03*stoop,up];
  big.lean+=.10*shelter+.27*stoop;
  big.at[2]-=.28*stoop+.03*wraps;
  big.at[0]+=.05*shelter-.03*wraps;
  big.cradle.left-=.20*shelter;
  // So near, its elbow goes up beside the head instead of hanging down, or the wrist would have to fold.
  big.overhand=true;
  big.elbow=[.55-.35*stoop,-.8+.2*stoop,.1-1.1*stoop];
  // Until the skin gives by a millimetre or two. More would push a finger through the other hand.
  gesture.squeeze={little:[.02,.008,0,.01,.01,.02].map(by=>by*asks),big:[.04,.14,.08,.16,.16,.04].map(by=>by*holds)};
  // Roll the outer thumb out of the way as the little wrist turns under it.
  gesture.thumbSpread=.085*pulse(394.58,395.11,395.52,396.08,t);
  // SWEEP and BOW are those of film-free-wing.mjs: the little one points, the grown one lays its near wing over the little one's back.
  return {little:[1.02*lift+.04*tip,.10*lift-.05*tip],big:[.10*shelter+.50*wraps,0]};
}
