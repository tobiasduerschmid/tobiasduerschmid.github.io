import { soft } from '../cold-plates-cameras.mjs';
import { back, face, onBack, onWall } from './library-valley-places.mjs';

// The cameras in the library. They move like a heavy camera on a crane: each shot has one move, from its first second to its last, with a soft start and a soft stop.

const degrees = Math.PI/180;
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], unit = v => v.map(x => x/Math.hypot(...v)), dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0);
/** A camera at EYE that looks AHEAD. FOCAL is its focal length in units of a picture 1600 wide, ROLL turns the picture. `look` holds the ways right, up and back. */
export function looking(eye, ahead, focal, roll = 0) {
  const behind = unit(ahead).map(v => -v), level = unit(cross([0, 1, 0], behind)), upright = cross(behind, level), c = Math.cos(roll), s = Math.sin(roll);
  return { eye, look:[...level.map((v, i) => c*v+s*upright[i]), ...level.map((v, i) => c*upright[i]-s*v), ...behind], focal };
}
/** The way that looks HEADING degrees around from the crater's right side towards us, and RISES degrees up. */
export const towards = (heading, rises) => [Math.cos(heading*degrees)*Math.cos(rises*degrees), Math.sin(rises*degrees), Math.sin(heading*degrees)*Math.cos(rises*degrees)];
/** A camera anywhere in the crater. */
export const standing = ({ x, y, z, heading, rises, focal, roll }) => looking([x, y, z], towards(heading, rises), focal, roll);
/** A camera on the empty place before the reading wall: where ALONG the wall it stands, how far UP from the ground and how far AWAY, how it is TURNED to the right and RISES, in degrees. */
export function beforeWall({ along, up, away, turned = 0, rises = 0, focal, roll }) {
  const [, y, z] = onWall(along, up);
  return looking([face.x+away, y, z], towards(180+turned, rises), focal, roll);
}
/** The same behind the wall, in the avenue. */
export function behindWall({ along, up, away, turned = 0, rises = 0, focal, roll }) {
  const [, y, z] = onBack(along, up);
  return looking([back.x-away, y, z], towards(turned, rises), focal, roll);
}

/** Where a PLACE of the crater stands in the picture of a camera, on the layout of the film, 1600 by 900 from the upper left. */
export function inPicture({ eye, look, focal }, place) {
  const d = place.map((v, i) => v-eye[i]), [right, up, behind] = [0, 3, 6].map(i => dot(d, look.slice(i, i+3)));
  return [800-focal*right/behind, 450+focal*up/behind];
}
/** The way through a place [x, y] of the picture, given in percent of its width and height. */
const through = ({ look, focal }, [x, y]) => {
  const aside = (16*x-800)/focal, above = (450-9*y)/focal;
  return [0, 1, 2].map(i => look[i]*aside+look[3+i]*above-look[6+i]);
};
/** The same camera SIZE times nearer to what stands at a PLACE of its picture. That thing is FAR kilometres away, or it is the reading wall. */
export function nearer(camera, place, size, far) {
  const way = through(camera, place), goes = (far ?? (face.x-camera.eye[0])/way[0])*(1-1/size);
  return { ...camera, eye:camera.eye.map((v, i) => v+way[i]*goes) };
}
/** Between two sizes, so that each second changes the picture by the same factor. */
export const sized = (from, to, way) => from*(to/from)**way;
/** Between two numbers, lists of numbers, or sets of numbers with the same names. */
export const mixed = (a, b, way) => typeof a === 'number' ? a+(b-a)*way : Array.isArray(a) ? a.map((v, i) => mixed(v, b[i], way)) : Object.fromEntries(Object.entries(a).map(([name, v]) => [name, mixed(v, b[name] ?? v, way)]));

/** A soft curve through marks [second, ...numbers]. It rests before the first mark and after the last one, unless it LEAVES or ARRIVES with a speed, because somebody else has the camera there. */
export function curve(marks, { leaves = [], arrives = [] } = {}) {
  const last = marks.length-1, slope = (i, k) => i <= 0 ? leaves[k-1] ?? 0 : i >= last ? arrives[k-1] ?? 0 : (marks[i+1][k]-marks[i-1][k])/(marks[i+1][0]-marks[i-1][0]);
  return time => {
    const t = Math.min(marks[last][0], Math.max(marks[0][0], time)), i = Math.min(last-1, marks.findLastIndex(([at]) => at <= t)), [a, b] = [marks[i], marks[i+1]], long = b[0]-a[0], u = (t-a[0])/long;
    const u2 = u*u, u3 = u2*u;
    return a.slice(1).map((v, n) => (2*u3-3*u2+1)*v+(u3-2*u2+u)*long*slope(i, n+1)+(3*u2-2*u3)*b[n+1]+(u3-u2)*long*slope(i+1, n+1));
  };
}
/** What `soft` adds up to over the seconds: something that begins to run between FROM and TO has come so far. */
export function run(time, from, to) {
  const u = Math.min(1, Math.max(0, (time-from)/(to-from)));
  return (to-from)*u**4*(u*u-3*u+2.5)+Math.max(0, time-to);
}
export { soft };

/** So much of the sky a camera shows that is set for a lamp in somebody's hand. The archive of glass has it like that, and the way up out of it begins like that, so that nobody sees where one becomes the other. */
export const besideALamp = .60;
