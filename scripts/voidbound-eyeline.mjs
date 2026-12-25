// How far a portrait looks past the camera, in degrees. The fitted head knows where the two eyeballs lie, so the
// iris of an eye that meets the camera has to stand right in front of the middle of its ball. This compares that
// place with the one where the face engine draws the iris. Used by scripts/measure-voidbound-lens.mjs and the tests.
import { faces } from '../js/voidbound/crew-geometry.mjs';
import { headTurn, neckAxes, onNeck } from '../js/face-engine/neck.mjs';
import { gazeArc, globeRadius, skullJoints } from '../js/face-engine/pose-units.mjs';

const degrees = 180/Math.PI;
const middle = 362, lensDistance = 1440; // the camera of the portraits, see shaders.mjs

// The middle of an eyeball in millimetres of the skull. The heads carry the two balls as pieces of their own. This is
// the middle of the piece that lies closest behind an opening of the lids.
function eyeball({ positions, indices }, lids) {
  const beside = Array.from({ length:positions.length/3 },() => []);
  for (let k=0; k<indices.length; k+=3) {
    const [a,b,c] = indices.subarray(k,k+3);
    beside[a].push(b,c); beside[b].push(c,a); beside[c].push(a,b);
  }
  const skin = pieceOf(beside,lids[0]), at = i => positions.subarray(3*i,3*i+3);
  const middle = [0,1,2].map(j => lids.reduce((sum,i) => sum+positions[3*i+j],0)/lids.length);
  let nearest, least = Infinity;
  for (let i=0; i<beside.length; i++) {
    const distance = Math.hypot(...at(i).map((v,j) => v-middle[j]));
    if (!skin.has(i) && beside[i].length && distance<least) { least = distance; nearest = i; }
  }
  const ball = [...pieceOf(beside,nearest)].map(at);
  return [0,1,2].map(j => (Math.min(...ball.map(p => p[j]))+Math.max(...ball.map(p => p[j])))/2);
}
function pieceOf(beside, start) {
  const piece = new Set([start]);
  for (const i of piece) for (const j of beside[i]) piece.add(j);
  return piece;
}

const smooth = (from,to,x) => { const t = Math.min(1,Math.max(0,(x-from)/(to-from))); return t*t*(3-2*t); };
const within = (x,most) => Math.min(most,Math.max(-most,x));

// `projected` as in shaders.mjs, and back.
const intoSpace = ([x,y,z]) => [x,y].map(v => middle+(v-middle)*(1-z/lensDistance)).concat(z);
const ontoPicture = ([x,y,z]) => [x,y].map(v => middle+(v-middle)/(1-z/lensDistance));

// Where the engine draws the iris on the plate, as `gaze` and `turnEye` in the shaders do.
function drawnIris(face, eye, { gazeX, gazeY }, [turned, lowered]) {
  const [x,y,radiusX,radiusY,,,biasX,biasY] = face.irises[eye];
  const arcY = face.sideLit ? gazeArc.portraitSideLit : gazeArc.portraitLow-.11*smooth(.27,.77,gazeY);
  const across = (biasX+(eye ? -1 : 1)*.87*Math.max(0,gazeY))/radiusX+gazeX*(face.sideTravel?.[eye] ?? 1)*gazeArc.portraitX;
  const down = biasY*(face.sideLit ? 1 : .74)/radiusY+gazeY*arcY;
  const pitch = within(Math.sin(Math.asin(within(down/globeRadius,.78))-lowered),.78);
  const level = Math.sqrt(1-pitch*pitch);
  const yaw = within(Math.sin(Math.asin(within(across/(globeRadius*level),.78))-turned),.78);
  return [x+globeRadius*yaw*level*radiusX,y+globeRadius*pitch*radiusY];
}

// Building a head takes long, and it never changes.
const heads = new WeakMap();
function headOf({ model }) {
  if (!heads.has(model)) {
    const head = model.geometry(true);
    heads.set(model,{ ...head, balls:[0,1].map(eye => eyeball(head,head.margins[eye])) });
  }
  return heads.get(model);
}

// Where on the plate the iris would have to be to meet the camera.
function meetingIris(face, eye, head) {
  const { axes, origin, margins, positions, camera, balls } = headOf(face);
  const inCamera = ([x,y,z]) => origin.map((start,i) => start+x*axes[i]+y*axes[3+i]+z*axes[6+i]);
  const vertex = i => [...positions.slice(3*i,3*i+3)];
  const loop = margins[eye], ends = [loop[0],loop[loop.length/2]], corners = ends.map(vertex);
  // The painted eye may lie a little beside that of the head, so measure from its corners, as deep as they are drawn.
  const painted = [face.eyes[eye][0],face.eyes[eye].at(-1)].map(([x,y],i) => intoSpace([x,y,camera[3*ends[i]+2]]));
  const between = ([a,b]) => a.map((v,i) => (v+b[i])/2);
  const offset = between(corners).map((v,i) => balls[eye][i]-v);
  const ball = between(painted).map((v,i) => v+offset[0]*axes[i]+offset[1]*axes[3+i]+offset[2]*axes[6+i]);

  const move = onNeck(head,{ base:inCamera(skullJoints.base), atlas:inCamera(skullJoints.atlas) });
  const wanted = ontoPicture(move(ball));
  // The cornea is drawn on the surface between the middles of the two lids.
  const depth = between([.25,.75].map(share => [camera[3*loop[Math.round(share*loop.length)]+2]]))[0];
  let place = face.irises[eye].slice(0,2);
  for (let pass=0; pass<12; pass++) {
    const seen = ontoPicture(move(intoSpace([...place,depth])));
    place = place.map((v,i) => v+wanted[i]-seen[i]);
  }
  return place;
}

// Where the fitted head puts a look that meets the camera in the picture, in degrees to the right. Sophia is painted
// farther from the side than anybody else, and by the geometry alone her irises went too far into the corners.
// This was chosen by eye, and by somebody who rated eight unnamed versions.
const seenStraight = { hana:6.1 };

/**
 * How far the two eyes of `person` together look past the camera: `side` in degrees, positive to the right of the
 * picture, and `down`, negative above the camera. `pose` is what the face engine draws.
 */
export function pastCamera(person, { gazeX = 0, gazeY = 0, turn = 0, nod = 0, incline = 0 }) {
  const face = faces[person], pose = { gazeX, gazeY, turn, nod, incline };
  const head = headTurn(neckAxes(headOf(face).axes),pose);
  const angles = [0,1].map(eye => {
    const drawn = drawnIris(face,eye,pose,head.counter), meeting = meetingIris(face,eye,head);
    return drawn.map((v,i) => Math.asin(within((v-meeting[i])/face.irises[eye][2+i]/globeRadius,1))*degrees);
  });
  const [side,down] = [0,1].map(i => (angles[0][i]+angles[1][i])/2);
  return { side:side-(seenStraight[person] ?? 0), down };
}
