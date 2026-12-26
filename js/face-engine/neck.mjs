import { coupledRoll, gazeArc, globeRadius, headRadians, neckShare, skullJoints } from './pose-units.mjs';

// How a head sits on its neck and turns on it. Camera space throughout: x to the
// right, y down, z towards the lens.
//
// A head nods about the axis through its own ears, turns about its neck and tips
// about the line of its nose. A painted head looks past the camera, so none of
// the three is an axis of the picture. A nod about the picture's own axis would
// bring one eye down farther than the other and tip the head to its shoulder.

const add = (a,b,k = 1) => [a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = v => { const length=Math.hypot(...v); return v.map(x => x/length); };

// A turn about one axis (Rodrigues' formula). Y points down, so a positive
// angle about X lifts the chin, about Y it turns the front to the right of
// the picture, and about Z it tips the head to the right.
function about(axis,angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return v => add(add(v.map(x => c*x),cross(axis,v),s),axis,(1-c)*dot(axis,v));
}

/** A nod, then a turn, then a tilt, in radians about three axes of a body. */
export function turned({ right, down, front },{ nod = 0, turn = 0, tilt = 0 },share = 1) {
  const steps = [about(right,-share*nod),about(down,share*turn),about(front,share*tilt)];
  return v => steps.reduce((point,step) => step(point),v);
}

/**
 * The yaw and pitch by which the front of a head has turned away from the rest
 * view, in radians. `front` is where the lens axis went. Positive is right and
 * down in the picture.
 */
export function facing([x,y]) {
  return [Math.asin(x/Math.sqrt(1-y*y)),Math.asin(y)];
}

// The head turns on the tooth of the second vertebra. That one belongs to the
// neck, and the upper neck stands about halfway between the line from joint to
// joint and the upright of the skull.
const neckLine = unit([0,1,2].map(i => skullJoints.base[i]-skullJoints.atlas[i]));
const pillar = unit(add([0,1,0],neckLine));

/** The three axes on which a head turns, from the axes of its skull in the camera. */
export function neckAxes(axes) {
  const [right,down,front] = [0,3,6].map(i => unit(axes.slice(i,i+3)));
  return { right, front, down:[0,1,2].map(j => pillar[0]*right[j]+pillar[1]*down[j]+pillar[2]*front[j]) };
}

const picture = [[1,0,0],[0,1,0],[0,0,1]];
const matrix = rotate => picture.flatMap(rotate);

/**
 * A pose of a portrait on the axes of its head: `neck` and `skull`, the turns of
 * the lower neck and of the head on top of it as matrices column by column, and
 * `counter`, the yaw and pitch that the eyes take back.
 */
export function headTurn(axes,{ turn = 0, nod = 0, incline = 0 }) {
  const angles = { turn:turn*headRadians.turn, nod:nod*headRadians.nod,
    tilt:coupledRoll*turn+headRadians.incline*incline };
  const skull = turned(axes,angles);
  return { neck:matrix(turned(axes,angles,neckShare)), skull:matrix(skull), counter:facing(skull(picture[2])) };
}

// The share of its radius that an iris can move, as in the shader.
const reach = x => Math.max(-.78,Math.min(.78,x));

/**
 * The yaw and pitch that the eyes take back so that they stay on their target. A head tips and nods while it turns,
 * so the plain angles of its front are up to a degree off for eyes that look far aside. Here the sightline goes
 * back through the whole rotation. `arcY` is the vertical travel of these eyes (gazeArc).
 */
export function heldCounter({ skull },{ gazeX = 0, gazeY = 0 },arcY) {
  const x = gazeX*gazeArc.portraitX/globeRadius, y = gazeY*arcY/globeRadius, z = Math.sqrt(Math.max(0,1-x*x-y*y));
  const [side,down] = [0,3].map(i => skull[i]*x+skull[i+1]*y+skull[i+2]*z), level = Math.sqrt(1-down*down);
  return [Math.asin(reach(x/level))-Math.asin(reach(side/level)),Math.asin(reach(y))-Math.asin(reach(down))];
}

/** Where a turn from `headTurn` takes a point of the head, with its two joints in camera space. */
export function onNeck({ neck, skull },{ base, atlas }) {
  const times = (m,v) => [0,1,2].map(j => m[j]*v[0]+m[3+j]*v[1]+m[6+j]*v[2]);
  const top = add(times(neck,add(atlas,base,-1)),base);
  return point => add(times(skull,add(point,atlas,-1)),top);
}
