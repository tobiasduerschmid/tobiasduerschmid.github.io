import { keelPoint } from './wanderer-frame.mjs';

const tau = Math.PI*2;

// The two arches of the jump drive on the back of the ship, aft then fore, in
// the coordinates of the hull drawing: the station along the keel, the height
// of the middle, the reach to the side and up, and how far the web flares.
// The geometry of the ship, and its light all start from here.
export const jumpArches = [
  { station:823, middle:382, side:85, rise:94, flare:9, port:1.04 },
  { station:931, middle:382, side:76, rise:84, flare:7, port:1.31 },
];
/** How much wider the arches stand on the near side. */
export const starboard = 1.145;

// A point of an arch at the angle A from the top, positive to starboard. DX
// runs along the keel, DR away from the middle.
export function archPoint({ station, middle, side, rise, flare, port }, a, dx = 0, dr = 0) {
  const web = dx > 0 ? Math.max(0,-Math.sin(a))*flare : 0;
  return [station+.82*dx+web, middle-(rise+dr)*Math.cos(a),
    (side+dr)*Math.sin(a)*(a > 0 ? starboard : port), a/tau];
}

// The ribs across each arch, and the angle between two of them.
export const ribs = { count:13, apart:.203 };

const number = value => value.toFixed(3);
const measured = jumpArches.map(arch => {
  const middle = keelPoint([arch.station,arch.middle,0]);
  const top = keelPoint(archPoint(arch,0)), side = keelPoint(archPoint(arch,Math.PI/2));
  return [middle[0], middle[1], middle[1]-top[1], side[2]];
});

// Along the keel, the height of the middle, the rise and the reach to the
// side, as distances from the stern. FEET is where an arch ends and the arm
// begins that closes it to a ring, in turns from the top. Needs nothing.
export const archShape = `
const vec4 arches[2] = vec4[2](${measured.map(m => `vec4(${m.map(number).join(',')})`).join(',')});
const float feet = .223;
vec3 onArch(vec4 arch, float a) {
  return vec3(arch.x,arch.y-arch.z*cos(a),arch.w*sin(a));
}
// The angle at which a place lies in a ring.
float ringAngle(vec4 arch, vec3 keel) { return atan(keel.z/arch.w,(arch.y-keel.y)/arch.z); }
// How far a place is from the feet, where the current enters: 0 there, 1 at
// the crown of the arch and at the lock below the keel. TURN is in turns.
float fromFeet(float turn) {
  float far = abs(turn);
  return far < feet ? 1.-far/feet : (far-feet)/(.5-feet);
}
`;
