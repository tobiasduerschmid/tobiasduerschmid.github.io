export const clamp = n => Math.min(1, Math.max(0, n));
export function ease(value) {
  const u = clamp(value);
  return u * u * (3 - 2 * u);
}

// Throttle is a parabolic pulse. Its integral changes the velocity smoothly
// from 0 to 1. Integrating again gives the distance including unpowered coast.
function thrust(t, start, stop) {
  const u = clamp((t - start) / (stop - start));
  return 4 * u * (1 - u);
}

function displacement(t, start, stop) {
  const duration = stop - start;
  const u = clamp((t - start) / duration);
  return duration * u ** 3 * (1 - u / 2) + Math.max(0, t - stop);
}

function approach(side, time) {
  const elapsed = time / (side < 0 ? 6.45 : 8.36);
  const t = clamp(elapsed);
  // Both vehicles have entry speed. After the last correction, opposing
  // thrusters arrest the approach before the runners contact the deck.
  const travel = u => 0.68 * u + 0.48 * displacement(u, -0.08, 0.25)
    - 1.16 * displacement(u, 0.49, 0.95);
  const progress = (travel(t) - travel(0)) / (travel(1) - travel(0));
  const lateral = clamp(1 - (t - displacement(t, 0.19, 0.63)) / 0.41);
  const descent = clamp(1 - (t - displacement(t, 0.66, 1)) / 0.83);
  const entry = side < 0 ? 0.34 : 0.292;
  return {
    distance: entry + (0.95 - entry) * progress,
    offset: side * 57 + 19 * lateral,
    clearance: 21 * descent,
    drive: thrust(t, -0.08, 0.25),
    brake: thrust(t, 0.49, 0.95),
    lift: thrust(t, 0.66, 1),
    trim: thrust(t, 0.19, 0.63),
    secured: ease((elapsed - 1) * 21),
    alignment: 1 - ease(t / 0.63),
  };
}

// Rotate the entire rigid cabin about its centre of mass. Its half-length
// in camera units is .067, with 760 transverse units per unit of depth.
export function podFrame(side, time) {
  const state = approach(side, time);
  const { distance, offset, clearance, alignment } = state;
  const bank = -side * 0.105 * alignment;
  const yaw = 0.09 * alignment;
  const pitch = 0.043 * alignment;
  const height = 1.12 * 19 + clearance;

  return { ...state, side, ...pose([offset, height, -distance * 760], bank, yaw, pitch) };
}

// A slow attitude correction keeps the instrument facing Wanderer while
// its orbit carries the buoy a little farther from the bridge.
export function buoyFrame(time) {
  const drift = Math.atan(time / 12);
  return pose([47 + 109 * drift, 169 + 23 * drift, -877 - 161 * drift],
    .24 - .062 * drift, -.58 + .21 * drift, .23 + .09 * drift);
}

export function buoyLamp(time, frame) {
  const [x,y,z] = frame.world(0,124,-19);
  const scale = -910 / z;
  const intensity = .15 + .58 * Math.cos(time * 1.12) ** 8;
  return { x:800 + x*scale, y:450 - y*scale, depth:1-.8*scale, intensity };
}

function pose(origin, bank, yaw, pitch) {
  const sb = Math.sin(bank), cb = Math.cos(bank);
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  const sp = Math.sin(pitch), cp = Math.cos(pitch);
  // Column-major axes let the software camera and the GPU share one pose.
  const basis = [cb * cy - sb * sp * sy, sb * cp, -cb * sy - sb * sp * cy,
    -sb * cy - cb * sp * sy, cb * cp, sb * sy - cb * sp * cy,
    cp * sy, sp, cp * cy];
  const world = (x, y, z) => origin.map((v, i) => v + x * basis[i] + y * basis[i + 3] + z * basis[i + 6]);
  return { basis, origin, world };
}
