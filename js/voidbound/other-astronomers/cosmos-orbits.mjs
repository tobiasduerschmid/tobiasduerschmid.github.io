// A parcel of the cosmic web falls into a growing galaxy. Length is in
// final disc radii, time in seconds of the gravity shot. This is a tracer
// model in a prescribed potential, without feedback or gas self-gravity.
// The ordering of the stellar populations and the deepening potential
// follow Yu et al. (arXiv 2210.03845) and Hopkins et al. (2301.08263).
const smooth = x => {
  const u = Math.max(0, Math.min(1, x));
  return u*u*(3-2*u);
};

// The forming galaxy is a time-lapse. Slow the collapse to a still in
// the rotating disc, keeping the same velocity at both ends of the blend.
// Seven seconds is the reference orientation for the close-up.
const begin = 3.65, duration = 2.5;
export const settled = begin+duration;
const phase = time => -.24*(time-7);
export function discMotion(time) {
  const u = Math.max(0, Math.min(1, (time-begin)/duration));
  // Integral of one minus smoothstep.
  const sample = time < begin ? time : begin+duration*u*(1-u*u*(1-.5*u));
  const angle = phase(time), infallAngle = -phase(sample);
  return { angle, sample, infallAngle, webAngle:angle+infallAngle };
}

// A cored logarithmic halo gives a nearly flat outer rotation curve.
// The softened central mass (Plummer radius .12) accumulates later.
// Each midpoint uses a single field for all the parcels.
function field(time) {
  const growth = smooth((time-1.25)/4.5), centre = smooth((time-2.4)/4.2);
  return {
    speed2:.36+.5425*growth,
    core2:(.38-.24*growth)**2,
    flatten:1+.38*centre,
    mass:.067*centre,
  };
}

function parcels(seeds) {
  const values = () => new Float64Array(seeds.length/3);
  const p = { x:values(), y:values(), z:values(), vx:values(), vy:values(), vz:values(), cooling:values(), born:values() };
  for (let i = 0, j = 0; i < seeds.length; i += 3, j++) {
    const x = seeds[i], y = seeds[i+1], z = seeds[i+2];
    // Nearby parcels share infall, spin and cooling time. Using the initial
    // location as the key also keeps each path identical across quality tiers.
    const knot = Math.cos(6*x+5*z)*Math.sin(5*y-7*x)+Math.cos(4*y-3*z)*Math.sin(8*z-2*x);
    const delay = smooth(.5+.36*knot);
    const spin = (.235+.142*delay+.025*Math.sin(4*x+2*z))/Math.sqrt(.09+x*x+y*y+.27*z*z);
    const infall = .13+.036*knot;
    p.x[j] = x;
    p.y[j] = y;
    p.z[j] = z;
    p.vx[j] = -infall*x+spin*y;
    p.vy[j] = -infall*y-spin*x;
    p.vz[j] = -.24*z+.043*Math.sin(4*y-6*x);
    p.cooling[j] = 1.04+3*delay;
    p.born[j] = Infinity;
  }
  return p;
}

// Leapfrog. Evaluate gravity and gas drag together halfway through each step.
function advance(p, time, step) {
  const half = step*.5;
  const { speed2, core2, flatten, mass } = field(time+half);
  for (let j = 0; j < p.x.length; j++) {
    let vx = p.vx[j], vy = p.vy[j], vz = p.vz[j];
    const x = p.x[j]+half*vx, y = p.y[j]+half*vy, z = p.z[j]+half*vz;
    const r2 = x*x+y*y, zz = z*z, softened = r2+zz+.12*.12;
    const halo = speed2/(core2+r2+flatten*zz), core = mass/(softened*Math.sqrt(softened));
    const vertical = flatten*halo+core;
    let pull = halo+core, down = vertical*z;

    // Each cooling interval lasts a local dynamical time plus one second.
    // Old stars born before settling keep their inclined, eccentric orbits.
    const cooling = p.cooling[j];
    if (cooling > 0) {
      const rate = Math.sqrt(pull), spent = step*rate/(1+rate);
      const gas = cooling < spent ? cooling/spent : 1;
      if (cooling <= spent) p.born[j] = time+gas*step;
      p.cooling[j] = cooling-spent;

      // Radial drag exerts no torque about z. The gas can radiate kinetic
      // energy away while keeping its clockwise angular momentum.
      const radialLoss = gas*Math.min(3.5, 1.25*rate), verticalLoss = gas*1.47*Math.sqrt(vertical);
      const radial = (x*vx+y*vy)/Math.max(1e-12, r2);
      pull = (pull+radialLoss*radial)/(1+half*radialLoss);
      down = (down+verticalLoss*vz)/(1+half*verticalLoss);
    }
    vx -= step*x*pull;
    vy -= step*y*pull;
    vz -= step*down;
    p.x[j] = x+half*vx;
    p.y[j] = y+half*vy;
    p.z[j] = z+half*vz;
    p.vx[j] = vx;
    p.vy[j] = vy;
    p.vz[j] = vz;
  }
}

/** Packed xyz seeds in disc coordinates. Each row holds one orbit from
 * start to end inclusive. Texels hold xyz and age since star formation,
 * negative while still gas. The disc turns clockwise viewed from +z. */
export function collapse(seeds, { start = 1.25, end = 14.75, samples = 271 } = {}) {
  const width = samples, height = seeds.length/3;
  if (!Number.isInteger(height) || !Number.isInteger(width) || width < 2 || !Number.isFinite(end-start) || end <= start) {
    throw new RangeError('Expected xyz triples and at least two samples over a positive interval');
  }
  const data = new Float32Array(4*width*height);
  const interval = (end-start)/(width-1), divisions = Math.ceil(interval/.025), step = interval/divisions;
  const p = parcels(seeds);
  for (let i = 0; i < width; i++) {
    if (i > 0) {
      const time = start+(i-1)*interval;
      for (let k = 0; k < divisions; k++) advance(p, time+k*step, step);
    }
    for (let j = 0, out = 4*i; j < height; j++, out += 4*width) {
      data[out] = p.x[j];
      data[out+1] = p.y[j];
      data[out+2] = p.z[j];
    }
  }
  // With the birth time known, gas and star can share one continuous clock.
  for (let j = 0; j < height; j++) {
    const birth = p.born[j];
    for (let i = 0; i < width; i++) data[4*(j*width+i)+3] = Number.isFinite(birth) ? start+i*interval-birth : -1;
  }
  return { data, width, height, start, end };
}
