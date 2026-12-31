// The Skeptic swims up to its friends, and the lens stays with it: from behind, round its side while it looks
// back once, and then ahead of it, so that one sees its face over the garden that it leaves.
import * as T from '/three/three.module.js';
import {fade,pulse,track} from './film-architect-camera.mjs';
import {vec} from './film-forms.mjs';
import {look} from './draft-kit.mjs';
import {world} from './film-garden-camera.mjs';
import {skeptic} from './film-garden-places.mjs';
import {swimCourse} from './film-swim-course.mjs';

const {sin}=Math;
export const size=1.17, number=14;
/** It looks along the beam, to where the lights come from. */
const above=vec(12,38,-25);

// The lens follows the way and not every stroke. So one sees the body surge ahead of it and fall back a little in each glide.
const calm=[-1.2,-.8,-.4,0,.4,.8,1.2];
let course;
/** The middle of its head, smoothed over about two strokes. */
function head(t){
  course??=swimCourse({number,size,stations:skeptic});
  const sum=vec();
  let weights=0;
  for(const away of calm){
    const {place,nose}=course(t+away), share=Math.exp(-2*away*away);
    sum.addScaledVector(vec(...place).addScaledVector(vec(...nose),.95*size),share);
    weights+=share;
  }
  return sum.divideScalar(weights);
}

// Seconds of the film, the lens and its aim as seen from the head, field in degrees, aperture, and how much
// "up" in the picture is where its back looks. While the lens hangs over it that is what holds the face upright.
const beside=track([
  [499,[2.7,-.6,5.9],[0,-.9,0],40.3,.32,0],
  [501.8,[3.7,-.3,3.9],[.35,-.6,0],40,.30,0],
  [503.8,[4.0,.6,.9],[.1,-.5,0],39,.30,0],
  [505.7,[2.7,1.15,-.55],[0,-.28,0],38,.30,.08],
  // Ahead of it and a little over its back, so that the wings beat to both sides of the face.
  [508,[2.05,2.35,.05],[0,-.42,.05],39.5,.28,.62],
  [510.4,[1.5,2.6,.22],[0,-.32,.13],40,.28,.95],
  [512.6,[1.1,2.42,.10],[0,-.26,.12],38.5,.29,1],
  [516.2,[1.0,2.36,.08],[0,-.26,.12],38,.29,1],
  // Round behind it once more. Beside its wings stands the tower with the old window, where it hung its lamp every evening.
  [518,[2.0,1.75,1.05],[.05,-.32,.1],40,.24,.62],
  [519.7,[2.95,.6,2.05],[.25,-.45,-.1],41,.15,.1],
  [521.2,[3.2,-.45,2.95],[.72,-.68,-.45],42,.06,0],
  [523,[3.05,-1.0,3.5],[1.0,-.87,-.68],43,.035,0]
]);
const spine=vec(0,.42,1).normalize(),upright=vec(0,1,0);
export const table=vec(4.1,3.7,3.6);          // where the lens stands during the supper
const eyeAt=t=>head(t).add(vec(...beside(t).slice(0,3)));
const before=new T.PerspectiveCamera();
const handover=t=>fade(499.6,501.5,t);

/** Takes over from the camera of the meal, which has set CAMERA for the same moment, while the Skeptic sets out. */
export function ride(camera,t){
  const takes=handover(t);
  if(!takes)return;
  before.position.copy(camera.position);
  before.quaternion.copy(camera.quaternion);
  const {fov,userData:{aperture,focus}}=camera;
  const [ex,ey,ez,ax,ay,az,field,iris,over]=beside(t), at=head(t), eye=at.clone().add(vec(ex,ey,ez));
  look(camera,world(eye.toArray()),world(at.clone().add(vec(ax,ay,az)).toArray()),{fov:field,aperture:iris,focus:eye.distanceTo(at)});
  // Turn the picture about the axis of the lens until the chosen "up" stands upright.
  const wanted=upright.clone().lerp(spine,over).applyQuaternion(camera.quaternion.clone().invert());
  camera.rotateZ(-Math.atan2(wanted.x,wanted.y));
  camera.updateMatrixWorld();
  if(takes===1)return;
  camera.position.lerpVectors(before.position,camera.position,takes);
  camera.quaternion.slerp(before.quaternion,1-takes);
  camera.fov=T.MathUtils.lerp(fov,camera.fov,takes);
  camera.userData.aperture=T.MathUtils.lerp(aperture,camera.userData.aperture,takes);
  camera.userData.focus=T.MathUtils.lerp(focus,camera.userData.focus,takes);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

/** What it looks at on its way: the light, and while the lens is ahead of it a place just above the lens, so that the eyes meet ours. */
export const ahead=t=>above.clone().lerp(eyeAt(t).add(vec(0,.5,-.1)),fade(507,508.6,t)*(1-fade(518.2,520,t)));

/** What it feels: light-hearted at the table (5 of 10), a start and wonder when the light comes, overjoyed like the others (9),
 *  and then one climb: 8 when it sets out, and 10, the most in the whole film, on "it stopped asking this question". */
export function feels(t){
  const sees=fade(489.9,490.25,t), knows=fade(492.6,495,t), sets=fade(499.4,500.6,t);
  const summit=fade(515.78,517.2,t), climbs=.60*fade(500.6,515.78,t)+.40*summit;
  const back=pulse(504.9,505.5,506.7,507.3,t), last=fade(518.6,520,t);
  // The eyes find us first. Let the shoulders carry the spin, then
  // present the full smile. Follow the same handover as the camera.
  const spin=pulse(494.45,494.96,495.42,496.05,t);
  const takes=handover(t);
  const lens=takes?eyeAt(t).lerp(table,1-takes):table;
  return {
    joy:.5*(1-sees)+.9*knows-.1*sets+.2*climbs,
    // The smile gathers on the climb. Save the open laugh for the last words.
    gape:-.065*sets+.185*fade(515.87,517.27,t)-.06*last,
    wonder:.9*sees-.7*knows+.35*last,
    love:.35*(1-sees)+.5*back,
    excite:.3*sees+.4*knows+.3*climbs,
    tilt:.12*back+.07*summit*sin(.83*(t-511))*(1-last),
    lens,show:.35+.4*knows*(1-sets)+.3*sets+.15*summit-.28*last-.215*spin
  };
}
