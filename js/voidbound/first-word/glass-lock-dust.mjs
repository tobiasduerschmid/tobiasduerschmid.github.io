import { gloveInTheRoom, lockTimes } from './glass-lock.mjs';
import { lock, ring } from './glass-lock-measures.mjs';

// How the dust in the lock moves, from the moment at which the gas streams in. It is calculated once, before the scene, grain by grain through one flow, so that any second can be asked for, and always gives the same picture. The gas
// comes out of the slots, runs inwards along the floor, meets in the middle, goes up there and comes down again along the plates: a slow roll as large as the room. Smaller whirls die away in it. Where her glove goes it takes the gas along,
// and vortices leave its fingers.

/** So many places are kept for every grain in a second, and between them it is on a smooth curve. Places are whole numbers of this fraction of a metre. */
export const keys = 12, fine = 4096;
const swirls = 7, every = .16, lasts = 2.4;

/** Always the same chance. */
export function chances(seed) { let now = seed; return () => (now = now*16807%2147483647)/2147483647; }
/** Whirls of every size as waves that neither gather nor thin out the gas: each has the way it runs, the way it moves the gas, its pace and where it begins. */
function whirls() {
  const chance = chances(4711);
  return Array.from({ length:swirls }, (_, i) => {
    const long = 2.4*1.45**i, a = 2*Math.PI*chance(), b = Math.acos(2*chance()-1), k = [Math.sin(b)*Math.cos(a), Math.cos(b), Math.sin(b)*Math.sin(a)], t = [chance()-.5, chance()-.5, chance()-.5], moves = [k[1]*t[2]-k[2]*t[1], k[2]*t[0]-k[0]*t[2], k[0]*t[1]-k[1]*t[0]], size = Math.hypot(...moves);
    return { k:k.map(v => v*long), moves:moves.map(v => v/size/1.45**(.55*i)), pace:.35+.22*i, from:6.28*chance() };
  });
}

/** The flow after so many seconds: it writes into OUT how fast the gas goes at a place, in metres a second. */
function createFlow() {
  const { gas } = lockTimes(), waves = whirls(), glove = after => gloveInTheRoom(gas+after), shed = [];
  // While the glove goes quickly a vortex leaves it, now over and now under the fingers, and turns the other way each time.
  for (let after = .5, n = 0; after < 8; after += every) {
    const [a, b] = [glove(after-.03), glove(after+.03)], way = b.map((v, i) => (v-a[i])/.06), fast = Math.hypot(...way);
    if (fast > .05) { const side = n++%2 ? 1 : -1, over = [0, 1, 0]; shed.push({ at:b.map((v, i) => v+.045*side*over[i]-.05*way[i]/fast), from:after, turns:side*Math.min(.055, .11*fast), drift:way.map(v => .16*v) }); }
  }
  const held = [0, 0, 0], goes = [0, 0, 0];
  let roll = 0, height = 1, whirl = 0, alive = [];
  return {
    /** Sets the clock. */
    at(after) {
      roll = 1.55*(1-Math.exp(-after/.12))*Math.exp(-after/1.15)+.055*Math.exp(-after/9);
      height = .16+.85*(1-Math.exp(-after/1.3));
      whirl = .85*(1-Math.exp(-after/.35))*Math.exp(-after/1.05)+.032;
      const now = glove(after), next = glove(after+.02);
      for (let i = 0; i < 3; i++) { held[i] = now[i]; goes[i] = (next[i]-now[i])/.02; }
      alive = shed.filter(({ from }) => after > from && after < from+lasts).map(one => { const age = after-one.from; return { x:one.at[0]+one.drift[0]*age, y:one.at[1]+(one.drift[1]+.02)*age, core:.0012+.0011*age, turns:one.turns*Math.exp(-age/1.1), z:one.at[2]+one.drift[2]*age }; });
      for (const wave of waves) wave.now = wave.from+wave.pace*after;
    },
    /** The view of our camera lies nearly along z. The vortices turn around that way, so one sees them as spirals. */
    into(out, x, y, z) {
      const r2 = x*x+z*z, R2 = lock.wide*lock.wide, up = Math.exp(-y/height), inside = Math.max(0, 1-r2/R2), in_ = -roll*inside*(1-y/height)*up*2.2;
      let u = x*in_, v = roll*(2-4*Math.min(1, r2/R2))*y*up*2.2, w = z*in_;
      for (const { k, moves, now } of waves) { const s = whirl*Math.sin(k[0]*x+k[1]*y+k[2]*z+now); u += moves[0]*s; v += moves[1]*s; w += moves[2]*s; }
      const gx = x-held[0], gy = y-held[1], gz = z-held[2], near = Math.exp(-(gx*gx+gy*gy+gz*gz)/.0085);
      if (near > .01) { u += (goes[0]-u)*near*.8; v += (goes[1]-v)*near*.8; w += (goes[2]-w)*near*.8; }
      for (const one of alive) {
        const dx = x-one.x, dy = y-one.y, dz = z-one.z, far = dx*dx+dy*dy, whole = Math.exp(-dz*dz/.020);
        if (whole < .02 || far > .16) continue;
        const s = one.turns*whole*(1-Math.exp(-far/one.core))/(6.283*(far+1e-5))*Math.exp(-far/.03);
        u -= dy*s; v += dx*s;
      }
      out[0] = u; out[1] = v; out[2] = w;
    },
  };
}

/**
 * The ways of MANY grains over so many SECONDS, as a generator that rests between two steps. It returns { places, rows }: for every key and every grain four whole numbers, x, y and z and how long ago it left the floor, one row of the picture
 * for each key.
 */
export function* dustWays(many, seconds) {
  const rows = Math.ceil(seconds*keys)+2, places = new Int16Array(4*many*rows), flow = createFlow(), chance = chances(20261228), out = [0, 0, 0];
  const x = new Float32Array(many), y = new Float32Array(many), z = new Float32Array(many), leaves = new Float32Array(many), sinks = new Float32Array(many);
  for (let i = 0; i < many; i++) {
    const r = ring.inner*Math.sqrt(chance())*.995, a = 2*Math.PI*chance();
    x[i] = r*Math.cos(a); z[i] = r*Math.sin(a); y[i] = .003+.018*chance()*chance();
    // The front of the gas comes from the slots. A few grains stick for a while.
    leaves[i] = .03+(ring.inner-r)*.34+.22*chance()+(chance() > .82 ? 1.1*chance() : 0); sinks[i] = .004+.020*chance()**3;
  }
  const small = 2, dt = 1/keys/small;
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < many; i++) { const n = 4*(row*many+i); places[n] = Math.round(x[i]*fine); places[n+1] = Math.round(y[i]*fine); places[n+2] = Math.round(z[i]*fine); places[n+3] = Math.round(Math.min(7.9, Math.max(-1, row/keys-leaves[i]))*fine); }
    for (let n = 0; n < small; n++) {
      const after = (row+n/small)/keys;
      flow.at(after);
      for (let i = 0; i < many; i++) {
        if (after < leaves[i]) continue;
        flow.into(out, x[i], y[i], z[i]);
        x[i] += out[0]*dt; y[i] = Math.min(lock.high-.01, Math.max(.004, y[i]+(out[1]-sinks[i])*dt)); z[i] += out[2]*dt;
        const r = Math.hypot(x[i], z[i]), most = lock.wide+.16;
        if (r > most) { x[i] *= most/r; z[i] *= most/r; }
        if (i%800 === 799) yield;
      }
    }
  }
  return { places, rows };
}
