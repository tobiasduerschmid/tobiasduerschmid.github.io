// The strip of tape at the mouth of the vent shows its wind. It hangs from a
// clasp over the opening, and the air that comes out lifts it. There is weight
// aboard, so when the fan runs down the strip sinks, swings and hangs.
//
// It is a chain in the air of the fan, worked out once from start to rest. A
// frame looks its time up, so a pause or a jump in the film changes nothing.
// Lengths are those of the vent: x to the right, y down, z out of the wall.

/** Where the tape leaves its clasp. */
export const clasp = [-158,-244,91];
const length = 186, links = 12, link = length/links;
/** The direction across the tape. It bends about this line. */
export const across = [.8,0,-.6];
// The wind comes out of the wall. At the rim it is drawn towards the middle.
const wind = [.6,0,.8];

const gravity = 9810;      // the opening is some 60 cm wide, a unit is a millimetre
const airSpeed = 2500;     // at full speed of the fan
const drag = 4*gravity/airSpeed**2;   // full wind lifts it to about 60 degrees
const damping = 1, stiffness = .1;
const grille = 68;         // it cannot swing through the bars of the opening
// Steps and stored pictures a second, and the seconds before and after it stops.
const rate = 240, stored = 120, before = 2.4, after = 4;

const flow = [0,0,0];

// Gusts run down the tape, never in the same way twice, and die with the wind.
const gust = (t,i) => .34*Math.sin(23*t-.7*i)+.2*Math.sin(37.3*t-1.1*i+1)+.1*Math.sin(61*t-1.7*i+2);
const sway = (t,i) => .09*Math.sin(17*t-.5*i+4)+.06*Math.sin(29.7*t-.9*i);

// One step from the points NOW and PAST. All points lie one after the other, x y z.
function step(now, past, time, speed) {
  const next = Float64Array.from(now);
  for (let i=1; i<=links; i++) {
    const at = 3*i, below = 3*Math.min(links,i+1), above = at-3;
    const outwards = airSpeed*speed*(1+gust(time,i)), aside = airSpeed*speed*sway(time,i);
    // Air presses on the face of the tape and slips along it.
    let slip = 0, size = 0;
    for (let k=0; k<3; k++) {
      const span = now[below+k]-now[above+k];
      flow[k] = outwards*wind[k]+aside*across[k]-(now[at+k]-past[at+k])*rate;
      slip += flow[k]*span;
      size += span*span;
    }
    for (let k=0; k<3; k++) flow[k] -= slip/size*(now[below+k]-now[above+k]);
    const strength = drag*Math.hypot(flow[0],flow[1],flow[2]);
    for (let k=0; k<3; k++) {
      const moved = now[at+k]-past[at+k];
      const force = (k === 1 ? gravity : 0)+strength*flow[k]-damping*moved*rate;
      next[at+k] += moved+force/rate**2;
    }
  }
  for (let at=3; at<3*links; at++) next[at] += stiffness*((next[at-3]+next[at+3])/2-next[at]);
  // The tape keeps its length.
  for (let round=0; round<10; round++) for (let i=1; i<=links; i++) {
    const b = 3*i, a = b-3, x = next[b]-next[a], y = next[b+1]-next[a+1], z = next[b+2]-next[a+2];
    const share = (1-link/Math.sqrt(x*x+y*y+z*z))/(i>1 ? 2 : 1);
    next[b] -= share*x; next[b+1] -= share*y; next[b+2] -= share*z;
    if (i>1) { next[a] += share*x; next[a+1] += share*y; next[a+2] += share*z; }
    next[b+2] = Math.max(grille,next[b+2]);
  }
  return next;
}

/** Along the tape at so many places its position is known, the clasp first. */
export const stripPoints = links+1;

/**
 * SPEED tells how fast the air of the fan is at a time, from 0 to 1, and STOP
 * when the fan stands still. Returns the points of the tape at any time, one
 * after the other as x y z.
 */
export function ventStrip(speed, stop) {
  const start = stop-before, frames = [];
  // It starts close to where full wind holds it.
  let now = Float64Array.from({ length:3*stripPoints },(_,at) => {
    const k = at%3;
    return clasp[k]+(at-k)/3*link*(k === 1 ? .5 : .866*wind[k]);
  });
  let past = now;
  for (let i=0; i<=(before+after)*rate; i++) {
    if (i%(rate/stored) === 0) frames.push(now);
    const time = start+i/rate, next = step(now,past,time,speed(time));
    past = now;
    now = next;
  }
  const shown = new Float32Array(3*stripPoints);
  return time => {
    const place = Math.min(frames.length-1.001,Math.max(0,(time-start)*stored)), i = Math.floor(place);
    for (let at=0; at<shown.length; at++) shown[at] = frames[i][at]+(place-i)*(frames[i+1][at]-frames[i][at]);
    return shown;
  };
}
