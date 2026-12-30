import { pinLimb } from './glass-suit-pose.mjs';
import { doorSlab } from './glass-door.mjs';
import { cross, dot, long, plus, scaled, unit } from './glass-vectors.mjs';

// Support points on the actual sole, measured from the ankle. At the
// front the tread curves around the toe. The tilted boot rests on that arc.
const tread = [[.099, .125], [.0945, .1843], [.0943, .1859], [.0929, .1871], [.075, .1882]];
const up = [0, 1, 0];
const horizontal = ([x, , z]) => unit([x, 0, z]);
const heightOf = (pitch, size) => size*Math.max(...tread.map(([below, ahead]) => below*Math.cos(pitch)+ahead*Math.sin(pitch)));

/** Plant the leading sole flat, clear of the far rail. The boot behind
 * rests on the toe as the knee comes down. The ankle and shin must agree
 * on one place, or the rubber cuff separates from the suit. */
export function kneelOnGlass(sides, size, atDoor) {
  for (const [side, limb] of sides.entries()) {
    const { foot } = limb, [x, , z] = foot.origin;
    const right = horizontal(foot.frame[0]), pitch = side ? Math.asin(Math.max(-1, -foot.frame[2][1])) : 0;
    const front = plus(scaled(cross(right, up), Math.cos(pitch)), up, -Math.sin(pitch));
    foot.frame = [right, cross(front, right), front];
    const behind = atDoor ? doorSlab.pane.to[2]+.075+.205*size : -Infinity;
    const target = [x, heightOf(pitch, size), Math.max(behind, z)];
    limb.leg = pinLimb(limb.leg, target);
    if (side) supportKnee(limb.leg, size);
    foot.origin = limb.leg[2];
  }
}

function supportKnee(leg, size) {
  const [hip, knee, ankle] = leg, pad = .085*size;
  if (knee[1] >= pad) return;
  // The folded leg has two floor contacts. Swing the shin in the horizontal
  // plane as the hip lowers, keeping the full lengths of thigh and shin.
  const folded = (from, to, y) => {
    const way = plus(to, from, -1), distance = Math.sqrt(Math.max(0, long(way)**2-(y-from[1])**2));
    return plus([from[0], y, from[2]], horizontal(way), distance);
  };
  const joint = folded(hip, knee, pad);
  const end = plus(ankle, plus(joint, knee, -1));
  leg[1] = joint;
  leg[2] = folded(joint, end, ankle[1]);
  const axis = unit(plus(leg[2], hip, -1)), way = plus(joint, hip, -1);
  leg[3] = unit(plus(way, axis, -dot(way, axis)));
}
