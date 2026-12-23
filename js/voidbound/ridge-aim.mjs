import { anatomy, faceGeometry } from './young-sophia.mjs';
import { observerLife } from './ridge-life.mjs';
import { faceAt, bodyAt, restsAt } from './ridge-acting.mjs';
import { centre, closeFocal, closeLensAt, closeUpStart, progress, starPlace, wayToStar } from './discovery.mjs';

// How young Sophia holds her head in the close-up, where that puts the light of
// the star in her far eye, and how the camera has to aim so that the star of
// the next shot lies exactly on it.

const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
// Matrices are lists of nine numbers, column by column, as WebGL takes them.
const times = (m,[x,y,z]) => [0,1,2].map(i => m[i]*x+m[i+3]*y+m[i+6]*z);
const back = (m,v) => [0,3,6].map(i => dot(m.slice(i,i+3),v));
const product = (a,b) => [0,3,6].flatMap(i => times(a,b.slice(i,i+3)));
function turnAbout(axis, angle) {
  const length = Math.hypot(...axis), [x,y,z] = axis.map(v => v/length);
  const c = Math.cos(angle), s = Math.sin(angle), k = 1-c;
  return [c+k*x*x,k*x*y+s*z,k*x*z-s*y, k*x*y-s*z,c+k*y*y,k*y*z+s*x, k*x*z+s*y,k*y*z-s*x,c+k*z*z];
}
const [across,upwards] = [0,3].map(i => Array.from(anatomy.slice(i,i+3)));

const place = ([x,y,z]) => [(x-centre[0])*(1-z/closeFocal),(y-centre[1])*(1-z/closeFocal),z];
const joint = place([1014,413,-27]);
/** What the collarbones do with full lungs. The head takes a third of it. */
export const clavicle = [-1,-4.6,4.2];

const eyeball = 11.6*Math.hypot(...across);   // radius
const star = [-.47,-.55,.76].map((v,_,all) => v/Math.hypot(...all));

/**
 * The turn of her head as a matrix, the way it goes with the breath, and how
 * far both irises move from where they were painted. `held` leaves out the small
 * jumps of her eyes.
 */
export function headPose(story) {
  const { pitch,yaw,sway } = observerLife(story), { head,breath } = bodyAt(story), { gaze } = faceAt(story);
  // One lift through the base of the skull carries the ear and the roots of the
  // hair. Small turns about the axis of the neck come on top.
  const turn = product(turnAbout(upwards,yaw),turnAbout(across,head-pitch));
  const base = times(turn,joint);
  // A star has one direction in the world, however the head turns.
  const ray = back(turn,star);
  const held = ray.slice(0,2).map((v,k) => eyeball*(v-star[k]));
  return {
    turn, sway, held,
    shift:joint.map((v,k) => v-base[k]+.32*breath*clavicle[k]),
    gaze:gaze.map((v,k) => held[k]+v),
  };
}

/** The painted lights in her far and in her near eye. They ride on the irises. */
export const eyeLights = [[836,248],[984,257]];
// The star of the next shot grows out of her far eye, at the left of the picture.
const [eyeLight] = eyeLights;
let depth;

// Where that light is, as the lens shows it before it aims anywhere, with the
// irises moved by `gaze`.
function reflection(story, { turn,shift,sway }, gaze) {
  depth ??= faceGeometry(false,() => 0).eyeDepth(eyeLight[0]);
  const [x,y,z] = place([eyeLight[0]+gaze[0],eyeLight[1]+gaze[1],depth]);
  const at = times(turn,[x+.5*sway,y,z]).map((v,k) => v+shift[k]);
  const { scale,advance,pivot } = closeLensAt(story), w = 1-at[2]/closeFocal-advance;
  return [0,1].map(k => (at[k]-pivot[k])*scale/w);
}

let last = [];
/**
 * Where the close lens looks, in units of the painting. It leaves the
 * cut on its old way and from its rest on holds the light in her eye on the star.
 * `seconds` is the clock of the camera, on which the star drifts. Every pass of
 * a picture asks, so the last answer is kept.
 */
export function aimAt(story, seconds) {
  if (last[0] === story && last[1] === seconds) return last[2];
  const free = wayToStar(story,seconds), goal = starPlace(seconds), pose = headPose(story);
  // The lens is too heavy to follow her small eye jumps.
  const light = reflection(story,pose,pose.held);
  const lands = progress(closeUpStart,restsAt,story);
  last = [story,seconds,free.map((v,k) => v+lands*(goal[k]-light[k]-v))];
  return last[2];
}

/** Where the light in her far eye lies on the screen, in units of the painting. */
export function lightAt(story, seconds) {
  const aim = aimAt(story,seconds), pose = headPose(story);
  return reflection(story,pose,pose.gaze).map((v,k) => v+aim[k]);
}
