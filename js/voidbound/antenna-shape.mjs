import { chance, clamp, cross, mix, plus, unit } from './antenna-mesh.mjs';

// Where the torn main antenna stands, how its bowl curves and where the rock tore it.
// Lengths are those of the hull, see orbit-camera.mjs. A place on the bowl is x to its right
// and y up, as somebody sees it who stands before it.

/** The top of the pedestal in the frame of orbit-camera.mjs. */
export const pedestal = [0,112,187];
/** The middle of the bowl, from there. The blow pushed it off to one side. */
export const middle = [5.0,23,-6.4];
const facing = 62.5*Math.PI/180, bowed = -.04;
export const axis = [Math.sin(facing)*Math.cos(bowed), Math.sin(bowed), Math.cos(facing)*Math.cos(bowed)];
export const right = unit(cross(axis, [0,1,0])), up = cross(right, axis);
/** The radius of the bowl, and four times the distance to its focus. */
export const wide = 13.5, quarter = 35;
/** The middle of the hole. */
export const hole = [1.6,-1.4];

/** A place from the middle of the bowl: X to the right, Y up, Z out of it. */
export const placed = (x, y, z) => [middle[0]+right[0]*x+up[0]*y+axis[0]*z, middle[1]+right[1]*x+up[1]*y+axis[1]*z, middle[2]+right[2]*x+up[2]*y+axis[2]*z];
/** The way across the bowl's skin at a place on it, out of it. */
export function outOf(x, y) {
  const u = -2/quarter*x, v = -2/quarter*y, long = Math.sqrt(1+u*u+v*v);
  return [(axis[0]+u*right[0]+v*up[0])/long, (axis[1]+u*right[1]+v*up[1])/long, (axis[2]+u*right[2]+v*up[2])/long];
}
/** A point of the bowl, LIFT above its skin. */
export const onBowl = (x, y, lift = 0) => plus(placed(x, y, (x*x+y*y)/quarter), outOf(x, y), lift);
/** The hole in the frame of orbit-camera.mjs. */
export const holeAt = plus(pedestal, onBowl(...hole));

const tau = 2*Math.PI;
const wrap = a => a-tau*Math.floor(a/tau+.5);

// The bite out of the rim, by the angle about the middle of the bowl: where, how broad, how deep.
const bite = { at:-.40, half:.26, deep:3.1 };
/** How much of the rim is missing at an angle, from 0 to 1. */
export const bitten = a => { const off = Math.abs(wrap(a-bite.at-.05*Math.sin(5*a)))/bite.half; return 1-clamp((off-.72)/.36)**.7; };

// Where the skin split into petals, by the angle about the hole.
const splits = [];
for (let a=.21, k=0; a<tau-.12; k++) { splits.push(a); a += .30+.42*chance(k+11); }
// The longest split runs on towards the bite.
const towardsBite = Math.atan2(11*Math.sin(bite.at)-hole[1], 11*Math.cos(bite.at)-hole[0]);

// Noise with corners, for torn metal, and smooth noise, around the whole circle.
const jagged = (a, times, seed) => { const x = (a/tau+1)*times, i = Math.floor(x); return mix(chance(i%times+seed), chance((i+1)%times+seed), x-i)-.5; };
const smooth = (a, times, seed) => { const x = (a/tau+1)*times, i = Math.floor(x), t = x-i; return mix(chance(i%times+seed), chance((i+1)%times+seed), t*t*(3-2*t))-.5; };
// A rock does not punch a circle.
const uneven = a => 1+.085*Math.cos(2*a-1.1)+.06*Math.sin(3*a+.4)+.035*Math.cos(5*a+2);

/**
 * One sheet of the skin, as it lies between the hole and the rim, by the angle A about the hole:
 * where it ends, how far out it begins to bend and how strongly. ROOT is the size of the hole at
 * the foot of its petals, PETAL how long they are, CURL how far they turn, in radians,
 * and LOOSE how unevenly it tore.
 */
export function sheet({ root, petal, curl, crack, seed, loose = .8, recede = 0 }) {
  return a => {
    const turn = ((a%tau)+tau)%tau, k = splits.findLastIndex(s => s <= turn), from = k < 0 ? splits.at(-1)-tau : splits[k], to = splits[k+1] ?? splits[0]+tau;
    const id = k < 0 ? splits.length-1 : k, share = (turn-from)/(to-from), tip = .28+.44*chance(id+seed), rise = share < tip ? share/tip : (1-share)/(1-tip);
    const length = mix(petal[0], petal[1], chance(id*3+seed+1)), foot = root*uneven(a)+loose*smooth(a, 8, seed+3)+.4*loose*smooth(a, 21, seed+4);
    const away = Math.min(turn-from, to-turn)*foot, side = Math.abs(wrap(a-towardsBite))*foot;
    // A split narrows to a point.
    const near = share < .5 ? id : (id+1)%splits.length, split = crack*(.35+chance(near+seed+2))*Math.max(0, 1-away/.13);
    const long = 3.4*Math.max(0, 1-side/.24)*(crack > 0 ? 1 : 0);
    const ends = foot-length*rise**.62+Math.max(split, long)+.20*jagged(a, 71, seed+5)+.11*jagged(a, 211, seed+6)+.05*jagged(a, 560, seed+7);
    const c = Math.cos(a), s = Math.sin(a);
    // The rim, or the edge of the bite. A ray from the hole meets it after a few steps.
    let rim = wide, lost;
    for (let i=0; i<5; i++) {
      const x = hole[0]+c*rim, y = hole[1]+s*rim, angle = Math.atan2(y, x), taken = lost = bitten(angle);
      const ring = wide-taken*(bite.deep+recede+1.5*jagged(angle, 97, seed+8)+.6*jagged(angle, 291, seed+9));
      const across = hole[0]*c+hole[1]*s;
      rim = -across+Math.sqrt(across*across-hole[0]**2-hole[1]**2+ring*ring);
    }
    return { cos:c, sin:s, ends, bend:foot+.35, curl:(turned => (Math.abs(turned) < .05 ? .05 : turned)/(length+.35))(mix(curl[0], curl[1], chance(id*5+seed+12))), rim, lost };
  };
}
