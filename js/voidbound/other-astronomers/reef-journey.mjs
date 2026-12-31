// The take of 'reef', 'spots' and 'window', and its echo 'child': where the camera, the child and the grown ones are, and how the day ends.
// Everything is a function of the seconds since the take began. tools/models/reef_plan.py keeps the city out of this way.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { eyeDistance } from './builder-face.mjs';
import { ease } from './sea.mjs';
import { travel } from './dive-timing.mjs';

/** Seconds of the take at which its shots begin. */
export const starts = { reef:0, spots:7.3, window:18.56 }, handover = 36.5;
/** So long is the way of the camera in 'reef'. The shot stretches it to its own length. */
export const opened = 7.84;

/** The softest curve through [second, value …] (a natural cubic spline). Speed never jumps. FIRST and LAST are the speeds at its ends. */
export function track(keys, first, last) {
  const n = keys.length, h = keys.slice(1).map((k, i) => k[0]-keys[i][0]), size = keys[0].length-1;
  const bends = Array.from({ length:size }, (_, k) => {
    const v = keys.map(key => key[k+1]), rise = h.map((d, i) => (v[i+1]-v[i])/d), a = [], b = [], bend = Array(n);
    for (let i = 0; i < n; i++) {
      const before = i ? h[i-1] : 0, after = i < n-1 ? h[i] : 0, wanted = 6*((i < n-1 ? rise[i] : last?.[k] ?? 0)-(i ? rise[i-1] : first?.[k] ?? rise[0]));
      const m = 2*(before+after)-(i ? before*a[i-1] : 0);
      a[i] = after/m;
      b[i] = (wanted-(i ? before*b[i-1] : 0))/m;
    }
    for (let i = n-1; i >= 0; i--) bend[i] = b[i]-(i < n-1 ? a[i]*bend[i+1] : 0);
    return bend;
  });
  return time => {
    const t = T.MathUtils.clamp(time, keys[0][0], keys[n-1][0]);
    let i = 0;
    while (i < n-2 && t > keys[i+1][0]) i++;
    const u = t-keys[i][0], w = keys[i+1][0]-t, d = h[i];
    return bends.map((bend, k) => (bend[i]*w**3+bend[i+1]*u**3)/(6*d)+(keys[i][k+1]/d-bend[i]*d/6)*w+(keys[i+1][k+1]/d-bend[i+1]*d/6)*u);
  };
}

// 'reef' comes to rest where 'mind' begins: before the asking stone, with the road of water above it on the left.
const firstEye = track([[0, 8.4,1.2,83], [2.5, 7.6,-1,78.8], [4.4, 7.3,-4.6,76.8], [6, 10.2,-9,75.4], [7.84, 15,-9,73.2]], [0,-.4,-1.7], [0,0,0]);
const firstTarget = track([[0, .6,11,52], [1.3, 1.2,1.5,50], [3, 2,-6,44], [4.6, 6,-8.4,46], [6.2, 14,-9.4,58], [7.84, 16.9,-9.9,66]], undefined, [0,0,0]);
// 'spots' and 'window'.
const throughCity = track([
  [7.3, 2.75,-9.6,60.1], [8.6, 2.1,-9.95,58], [10.5, 1.9,-10.25,56.3], [13, 1.7,-10.7,53.4], [15.5, 1.5,-11.2,50.2],
  [18.5, .6,-11.6,44.5], [21.5, -1.7,-10.6,36.4], [24.5, -5.4,-7.6,26.5], [27, -13.4,-1.6,13.5], [29, -15.6,.7,1.2], [30.4, -10.9,1.05,-6.7], [31.6, -9.75,.95,-6.95], [32.7, -9.45,.9,-6.95],
  [33.9, -10.6,-3.1,-4.4], [35.2, -5.4,-6.8,2.2], [36.5, 0,-7.5,5.6]], undefined, [0,-3,0]);
const aim = track([
  [7.3, 3.02,-10.5,58], [8.6, 3.05,-10.65,56.7], [10.5, 3,-10.95,55.1], [13, 2.75,-11.45,52.2], [15.5, 1.4,-12.2,47],
  [18.5, -.5,-11.6,36], [21.5, -3.4,-9.4,24], [24.5, -6.4,-4.4,11], [27, -6,-1,2], [29, -4.8,-.1,-1.4], [30.4, -5,.45,-2.2], [31.6, -5.25,.42,-2.35], [32.7, -5.35,.38,-2.4],
  [33.9, -5.2,-6,-.8], [35.2, -1.6,-12.6,1.2], [36.5, 0,-14.7,5.6-7.2*Math.tan(T.MathUtils.degToRad(16.8))]], undefined, [0,-3,0]);
const swim = track([
  [0, 8,3.4,90], [2, 6.9,.7,80.2], [4, 5.2,-3.2,70.5], [6, 3.9,-7.4,63], [7.5, 3.2,-9.9,59], [9, 3,-10.65,56.7], [11, 2.95,-11,54.6], [13, 2.7,-11.4,52.2], [15.5, 1.5,-12.1,47.2], [18.5, -.6,-12.3,39.4],
  [21.5, -3.3,-10.2,29.6], [24.5, -7.6,-6.2,19], [27, -12.3,-1.4,8], [28.6, -11.2,-.1,.2], [30.1, -7.5,.6,-3.85], [31.4, -6.5,.85,-3.75], [40, -6.5,.85,-3.75]], undefined, [0,0,0]);
const apart = track([[0, 4.6,3.9,90.5], [1.8, 4.9,1.3,81.5], [3.6, 5.2,-1.8,72], [6, 6.8,-5.8,61.5], [9, 8.8,-9.2,50.4], [12, 12.2,-9.7,43.6], [14, 13.4,-9.95,38], [18, 8.6,-9.2,31.5], [24, 6,-6.4,19]], undefined, [1,.6,-4]);

// Ease the last stroke to rest without letting the spline carry the child
// through the curved glass. Integrating a smoothstep keeps velocity and
// acceleration continuous at both ends. The focus follows this same path.
function settle(s, at, span) {
  const u = T.MathUtils.clamp((s-at+span)/(2*span), 0, 1);
  return Math.min(s, at+span) - 2*span*u**3*(1-.5*u);
}
const child = s => swim(settle(s, 31.4, .86));

// Dampen the brief vertical recoil of the camera as it pauses to look in.
// The same filtered eye drives the focus and the streaks on the way down.
function atWindow(path) {
  return s => {
    const mix = ease(28.4,30.9,s)*(1-ease(32.5,34.7,s)), p = path(s);
    if (!mix) return p;
    const a = path(s-.88), b = path(s-.44), c = path(s+.44), d = path(s+.88);
    return p.map((v,i) => v+mix*(a[i]+4*b[i]+4*c[i]+d[i]-10*v)/16);
  };
}
const eye = atWindow(throughCity), target = atWindow(aim);

// Ease into the window, start sinking on “then I realized”, and turn
// toward the trench on “deep down”.
// The swimmer and the planets keep running on the film clock.
export function windowTime({seconds, duration, dropAt, tiltAt}) {
  const take = starts.window+seconds;
  const enter = 29.75, beside = 32, sill = 33.6;
  if (take < enter) return take + 1.38*ease(0,7.7,seconds)*(1-ease(7.74,11.14,seconds));
  if (seconds < dropAt) {
    return enter + travel(take-enter, starts.window+dropAt-enter, beside-enter, 1,.3,2,1.1);
  }
  if (seconds < tiltAt) {
    return beside + travel(seconds-dropAt, tiltAt-dropAt, sill-beside, .3,.68,.6,1.12);
  }
  return sill + travel(seconds-tiltAt, duration-tiltAt, handover-sill, .68,1,.65,.57);
}

// Dolly obliquely along the glass. The near wing slips aside as
// the orrery comes into focus. Rejoin the old path below the sill.
function peek(s) {
  return ease(30.86,32.16,s)*(1-ease(32.48,34.1,s));
}
function windowEye(s) {
  const p = eye(s), inwards = peek(s);
  // Look across the model far enough to send the bright rear lamp cages
  // to the left of the meridians by parallax.
  const side = .98*ease(31.36,32.04,s)*(1-ease(32.42,33.79,s));
  p[0] += .95*inwards + along.x*side;
  p[2] += 2.36*inwards + along.z*side;
  return p;
}

/** Use the velocity of the retimed camera, including the approach to the cut. */
export function windowMotion(frame) {
  const here = windowTime(frame), before = windowTime({...frame,seconds:frame.seconds-.001});
  return new T.Vector3(...windowEye(here)).sub(new T.Vector3(...windowEye(before))).multiplyScalar(1000);
}

const sampled = (path, from, to) => Array.from({ length:25 }, (_, i) => new T.Vector3(...path(from+(to-from)*i/24)));
const points = list => list.map(place => new T.Vector3(...place)), take = sampled(eye, starts.spots, 30.4);
// 'mind' goes on where 'reef' ends, so both have one way. Where reef-mind.mjs and gathering.mjs lead the camera stands here only roughly.
const opening = [...sampled(firstEye, 0, opened), ...points([[13.5,-6,76], [11.4,-2.4,79.6], [6.6,6.2,85], [2.4,12.2,87.6]])];
const ways = { reef:opening, mind:opening, spots:take, window:take, child:points([eye(30.5)]), crowd:points([[7.5,-3.2,37], [3.5,-1.2,34.6]]) };
/** Points of the way that the camera takes in a shot. By them the city decides once for each shot what has to be drawn finely. 'spots' and 'window' are one take and have one way. */
export const wayOf = name => ways[name] ?? ways.reef;

/** The day ends during the take. HOUR is the hour of water.mjs: late afternoon, sunset, last red, blue hour. SUN is about how much daylight is left,
 *  LIGHT how strong all daylight is, BED the clock by which one window after the other goes dark, CLEAR lets one see the whole city at the beginning,
 *  NEAR is 1 while one looks at the three spots. */
const hours = track([[0, .58], [8, .60], [14, .655], [18.5, .725], [21.5, .772], [24.5, .822], [28, .852], [31.5, .864], [40, .866]], [0], [0]);
export function dayAt(s, opening = false) {
  // The first look at the city has a lower, more golden sun.
  const later = opening ? ease(4.2, 7.8, s) : 1, sun = 1-ease(17, 26, s);
  return { hour:T.MathUtils.lerp(.645, hours(s)[0], later), sun, light:opening ? T.MathUtils.lerp(2, 1.7, later) : 1+sun, bed:1.08*ease(17.5, 25.95, s), lantern:.35+.65*ease(13, 25, s), clear:1-ease(4.5, 8, s), near:opening ? ease(6.6, opened, s) : 1-ease(14, 19, s) };
}

const here = new T.Vector3(), next = new T.Vector3(), before = new T.Vector3(), way = new T.Euler(0,0,0,'YXZ');
/** The way a swimmer faces who follows PATH: along it, and leaning into its curves. */
function heading(path, s, out, lean = 1) {
  here.set(...path(s)); next.set(...path(s+.25)).sub(here); before.set(...path(s-.25)).sub(here).negate();
  const yaw = v => Math.atan2(-v.x,-v.z), turn = Math.atan2(Math.sin(yaw(next)-yaw(before)), Math.cos(yaw(next)-yaw(before)))/.25, v = next.add(before);
  way.set(Math.asin(T.MathUtils.clamp(v.y/(v.length()+1e-6), -.8, .8)), yaw(v), T.MathUtils.clamp(turn*lean, -1, 1));
  return out.setFromEuler(way);
}

// At the window the child lies against the pane as a ray lies against the glass of an aquarium: belly and wings to the light, back to us.
const outward = new T.Vector3(-.866,0,-.5);
// LIE turns it in the plane of the pane: 0 is upright, positive leans its head to the left as we see it.
function against(rise, lie, roll, out) {
  const along = new T.Vector3(.5*Math.sin(lie), Math.cos(lie), -.866*Math.sin(lie)).addScaledVector(outward, -rise).normalize(), side = new T.Vector3().crossVectors(outward, along.clone().negate()).normalize();
  const back = along.clone().negate(), up = new T.Vector3().crossVectors(back, side);
  return out.setFromRotationMatrix(new T.Matrix4().makeBasis(side, up, back)).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1), roll));
}

const free = new T.Quaternion(), bound = new T.Quaternion(), tilt = new T.Quaternion();
export function childAt(s, time) {
  heading(child, settle(s, 28.9, .32), free, .8);
  // While she looks at the spots the left wing is raised towards us.
  const shown = ease(6.8, 9.2, s)*(1-ease(14, 17, s));
  free.multiply(tilt.setFromAxisAngle(new T.Vector3(0,0,1), 1.0*shown+.07*Math.sin(time*.8)*(1-ease(28,30,s))));
  // Lean in with the last stroke so the neck needn't fold all the way to the pane.
  against(.12+.24*ease(29.75,31.45,s), .62+.05*Math.sin(time*.4), .05*Math.sin(time*.5), bound);
  const place = child(s);
  // Follow the edge of the curved pane as he turns back from the chart.
  // His tail leads the pan, then clears both carriers before the focus lands.
  const aside = ease(31.38,31.83,s);
  place[0] += along.x*.70*aside;
  place[1] += .22*aside;
  place[2] += along.z*.70*aside;
  return { at:[place[0], place[1]+.03*Math.sin(time*.7)*ease(29,31,s), place[2]], turn:free.clone().slerp(bound, ease(28.4, 30.6, s)), still:ease(28.6, 30.8, s), glide:shown };
}
// Years later, at the same pane. ALONG is to the left as we see it, towards the sea.
const along = new T.Vector3(.5,0,-.866), onPane = (radius, side, y) => [-.866*radius+along.x*side, y, -.5*radius+along.z*side];
// The grown one's head stays before the quiet golden wall, inside the arch. The end of its wing lies beside the small one, a little behind it, and never before its face.
const grown = track([[0, ...onPane(7.72,-.05,.6)], [2.4, ...onPane(7.74,-.05,.6)], [5, ...onPane(7.83,.26,.39)], [7.2, ...onPane(7.72,.41,.32)], [12, ...onPane(7.7,.41,.32)]], [0,0,0]);
// The little one comes up beside the pane from below, on one bend that gets slower and slower.
const little = track([[.4, ...onPane(9.1,-3.9,-3.9)], [1.8, ...onPane(8.9,-2.95,-2.6)], [3.2, ...onPane(8.7,-2.1,-1.5)], [4.6, ...onPane(8.52,-1.5,-.86)], [6.4, ...onPane(8.36,-1.1,-.42)], [8.7, ...onPane(8.29,-.95,-.22)], [12, ...onPane(8.29,-.95,-.22)]], undefined, [0,0,0]);

/** Along PATH with the back to us, leaning back a little: so one sees wings, crown and eyes all the way, and nothing has to turn over at the pane. */
function backToUs(path, s, out) {
  const back = next.set(...path(s+.2)).sub(before.set(...path(s-.2))).normalize().addScaledVector(outward, .5).normalize().negate(), side = here.crossVectors(outward, back).normalize();
  return out.setFromRotationMatrix(new T.Matrix4().makeBasis(side, before.crossVectors(back, side), back));
}

/** The grown one makes room and holds a wing over the small one for a moment. PART goes from 0 to 1 through the shot, which was planned for eleven seconds. */
export function yearsLater(part, time) {
  const s = part*11, settled = ease(6, 8, s), over = ease(3, 5.6, s)*(1-.55*ease(7.6, 10, s));
  backToUs(little, Math.min(s, 7.4), free);
  against(.10, .75+.05*Math.sin(time*.5), .04*Math.sin(time*.6), bound);
  return {
    grown:{ at:grown(s), turn:against(.10, .55-.50*ease(2.4, 6, s)+.03*Math.sin(time*.35), .05+.30*over, new T.Quaternion()), moving:ease(2.2, 3.6, s)*(1-ease(6, 7.6, s)) },
    little:{ at:little(s), turn:free.clone().slerp(bound, settled), still:settled },
  };
}

// In 'spots' the elder swims beside the child and above the camera, outside the picture, so the child shows us its eyes when it looks up.
const beside = [-1.6, 2.4, 1.4], ahead = s => child(s).map((v, i) => v + beside[i]);
export function elderAt(s, time, withChild = false) {
  const elder = withChild && s < 14.2 ? ahead : apart;
  heading(elder, s, free, .8).multiply(tilt.setFromAxisAngle(new T.Vector3(0,0,1), .06*Math.sin(time*.6)));
  return { at:elder(s), turn:free.clone(), visible:s < 23 };
}

// Pull in dioptres so the blur changes evenly as the lens moves between planes.
function pullFocus(lens, distance, share) {
  lens.focus = 1/T.MathUtils.lerp(1/lens.focus, 1/distance, share);
}

/** OPENING: the shot 'reef', which has a way of its own. SUBJECT: whose eyes the lens is set to, once the camera is with it. */
export function cameraAt(camera, s, opening = false, windowFrame, subject) {
  const inwards = windowFrame ? peek(s) : 0;
  const model = windowFrame?.lamp;
  const study = windowFrame ? ease(16.35,18.4,windowFrame.seconds)*(1-ease(20.3,23.55,windowFrame.seconds)) : 0;
  camera.position.set(...(opening ? firstEye : windowFrame ? windowEye : eye)(s));
  camera.up.set(0,1,0);
  here.set(...(opening ? firstTarget : target)(s));
  if (windowFrame) {
    // Track the sill with the eye still level. Only the look direction
    // tips over the edge. Keep the yaw and return to the original lens path.
    const { seconds, tiltAt } = windowFrame;
    here.x += .84*inwards;
    here.z += .61*inwards;
    const level = ease(31.8,32.12,s)*(1-ease(0,1.28,seconds-tiltAt));
    const range = Math.hypot(here.x-camera.position.x,here.z-camera.position.z);
    here.y = T.MathUtils.lerp(here.y, camera.position.y-range*Math.tan(4.22*Math.PI/180), level);
  }
  here.y -= .28*inwards;
  // Pan along the child's gaze. Keep the star just below centre while the
  // two planets cross the frame, then pick up the sill before the tilt.
  if (study) {
    const axis = next.copy(model);
    axis.y += .12;
    axis.sub(camera.position).setLength(here.distanceTo(camera.position));
    here.lerp(axis.add(camera.position), study);
  }
  camera.lookAt(here);
  camera.rotateZ(.018*Math.sin(s*.45)*(1-(opening ? ease(5, 7.8, s) : ease(33, 36, s))));
  camera.updateMatrixWorld();
  const near = opening || !subject ? here.set(...child(s)).distanceTo(camera.position) : eyeDistance(camera, subject), pull = opening ? 0 : 1-ease(33, 34.5, s);
  // It begins with a wide look up into the sun. The nearer the child, the longer the lens.
  const wide = opening ? T.MathUtils.lerp(38, 50, 1-ease(1.5, 7.4, s)) : 39-6.4*inwards-.7*study;
  if (camera.fov !== wide) { camera.fov = wide; camera.updateProjectionMatrix(); }
  camera.userData.focus = T.MathUtils.lerp(opening ? T.MathUtils.lerp(16, 7.6, ease(5.5, 7.6, s)) : 14, near, pull);
  camera.userData.aperture = T.MathUtils.lerp(.18, .9, opening ? 0 : 1-ease(15, 19, s))+.35*ease(29,31,s)*(1-ease(32,34,s));
  // Start on “See”, hold through “left wing”, then catch the next look up at the elder.
  const seconds = s - starts.spots;
  const marks = ease(2.41, 3.22, seconds)*(1-ease(5.1, 6.32, seconds));
  if (subject && marks > 0) {
    // Centre of the ivory patches on the child's raised wing, in body space.
    // Stop down a little to keep all three in focus as the wing banks.
    const wing = subject.root.localToWorld(here.set(-.40, .10, .055));
    pullFocus(camera.userData, -wing.applyMatrix4(camera.matrixWorldInverse).z, marks);
    camera.userData.aperture *= 1-.28*marks;
  }
  if (windowFrame) {
    // Pull from the child to the engraved dials, once the child has looked at the chart and back.
    const inside = ease(17.2,18.2,windowFrame.seconds)*(1-ease(32.65,34.38,s));
    const distance = -here.copy(model).applyMatrix4(camera.matrixWorldInverse).z;
    pullFocus(camera.userData, distance, inside);
    camera.userData.aperture += .49*inside;
  }
}
