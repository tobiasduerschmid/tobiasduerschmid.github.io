// Where everything floats in light-hall.mjs, and where one stands.
//
// Lengths are those of bridge-room.mjs: one unit is the radius of the round deck, the eye of the painting is the
// origin, x to the right, y up and z into the room.
export const eye = [836, 515], lens = 2283;
const inRoom = (x, y, far) => [(x-eye[0])/lens*far, (eye[1]-y)/lens*far, far];
/** Where everything floats. */
export const floats = { shell:{ at:inRoom(1112, 318, 6), radius:.63 } };
export const plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), times = (a, k) => a.map(v => v*k), dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const unit = a => times(a, 1/Math.hypot(...a)), mix = (a, b, t) => a+(b-a)*t, mixed = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
export function random(seed) { return () => { seed = seed+0x6D2B79F5 | 0; let t = Math.imul(seed^seed>>>15, 1|seed); t = t+Math.imul(t^t>>>7, 61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }


// Kinds of light. Each can be raised and lowered by itself.
export const kinds = { plate:0, truss:1, core:2, ringed:3, ring:4, moon:5, dust:6, rising:7, orbit:8, mark:9, air:10 };
export const gold = [1, .52, .13], amber = [1, .34, .06], cream = [1, .74, .36], cold = [.72, .87, 1];
// The moon goes around its planet in a plane, given here by two ways in it. The star lies in the same plane, so from the pole of the moon it is always on the horizon. Some mirrors of the shell follow the moon, see
// cathedral-aims.mjs.
const uphill = [-.476, .770, -.425], across = [-.861, -.506, .047], orbitWide = .5;
floats.ringed = { at:plus(plus(floats.shell.at, uphill, 1.685), across, 2.033), radius:.175 };
/** The way to the pole of the moon where the crater is. */
export const moonsPole = unit(cross(uphill, across));
/** A place of the moon's way. */
export const onOrbit = turn => plus(plus(floats.ringed.at, across, -orbitWide*Math.cos(turn)), uphill, orbitWide*Math.sin(turn));
/** Where the moon is after so many COUNTS, and with it the light of the plates that lean. */
export const moonAfter = counts => onOrbit(-.17-.23*counts);
export const moonRadius = .0235;

/** The plane that cuts the shell open stops so far before the star, in radii of the shell. */
export const cutEnds = .03;
/** How high the round deck lies, and with how many beams the projector in it draws. */
export const deck = -1435/lens, beams = 9;
/** So many radians all mirrors turn in a dim, until they lie flat in their frames. */
export const swing = Math.PI/2;
export const turnedBy = yaw => ({ right:[Math.cos(yaw), 0, Math.sin(yaw)], up:[0, 1, 0], ahead:[-Math.sin(yaw), 0, Math.cos(yaw)] });
/** Where the walk begins, and where it ends. */
export const views = {
  // From low behind the chair, as in the painting.
  before:{ from:[0, 0, 0], yaw:0, look:[lens*1600/1400, (836-190)*1600/1400, (515-44)*1600/1400], focus:5.45 },
  // A few steps nearer, lower, and to the right around the chair.
  after:{ from:[.62, -.15, 1.32], yaw:.112, look:[2000, 838, 566], focus:4.6 },
};
