import { cameraAt, clockAt, inPicture, lasts, shipAt } from './ring-flight-path.mjs';

// The stones of the ring for the flight across it: a loose swarm in and over the ring as far as one sees, and rocks close to the way of the camera, which
// sweep past it. Every stone is a place, a size, four numbers of chance and how far from the planet it circles, see createStones.

const kinds = 8/12;
// Where a place at this moment was when the clock of the stones began.
const back = ([x, y, z], orbit, t) => { const a = .017*(1.5/orbit)**1.5*(clockAt(t)-4), c = Math.cos(a), s = Math.sin(a); return [c*x-s*z, y, s*x+c*z]; };
export function *flightStones() {
  let seed = 77131;
  const random = () => (seed = Math.imul(1664525, seed)+1013904223 >>> 0)/4294967296, bell = () => random()+random()+random()-1.5;
  const eyes = Array.from({ length:96 }, (_, i) => cameraAt(lasts*i/95).from), hers = Array.from({ length:48 }, (_, i) => shipAt(-.5+(lasts+1.5)*i/47)), stones = [];
  const nearest = (way, [x, y, z]) => { let least = 1e9; for (const [a, b, c] of way) least = Math.min(least, (x-a)**2+(y-b)**2+(z-c)**2); return Math.sqrt(least); };
  const box = .0565, boxes = new Map(), boxAt = (x, z) => Math.floor(x/box)*4096+Math.floor(z/box);
  const crowded = ([x, y, z], size) => { for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) for (const [a, b, c, other] of boxes.get(boxAt(x+i*box, z+k*box)) ?? []) if ((x-a)**2+(y-b)**2+(z-c)**2 < (1.7*(size+other))**2) return true; return false; };
  const add = (at, size, orbit) => { if (size > .002) { const key = boxAt(at[0], at[2]); boxes.has(key) ? boxes.get(key).push([...at, size]) : boxes.set(key, [[...at, size]]); } stones.push([...at, size, random()*kinds, random(), random(), random(), orbit]); };
  // From the moment that the way ahead opens nothing large may come between us and it.
  const inTheWay = (at, size) => { for (let t = 5.8; t < lasts; t += .1) { const [x, y, z, focal] = inPicture(t, at); if (z > 0 && size*focal/z > 15 && x > -60 && x < 1660 && y > -60 && y < 960) return true; } return false; };
  const middle = eyes[60], here = Math.atan2(middle[2], middle[0]);
  for (let i = 0; i < 16000; i++) {
    if (i%600 === 599) yield;
    const near = i%2, orbit = near ? 1.55+.79*Math.sqrt(random()) : 1.32+1.02*Math.sqrt(random()), aside = here+(random()+random()-1)*(near ? .75 : 1.9);
    const at = [orbit*Math.cos(aside), (.012+.045*random()**3)*bell()+.004, orbit*Math.sin(aside)], away = nearest(eyes, at);
    const size = Math.min(.0085*Math.min(1, (1.25/away)**1.6), (near ? .00042 : .00058)*(random()+1e-5)**-.44);
    if (away < .016 || size/away < .0006 || size/away > .05 || nearest(hers, at) < .012+1.4*size || orbit > 1.775 && orbit < 1.885 && random() < .8 || crowded(at, size) || size > .0004 && away < .2 && inTheWay(at, size)) continue;
    add(at, size, orbit);
  }
  // Thousands of small ones in the ring below our way. One by one they are only a few pixels, but it is they that rush.
  for (let i = 0; i < 15000; i++) {
    if (i%600 === 599) yield;
    const at = eyes[Math.floor(26+68*random())].map((v, k) => v+(k === 1 ? 0 : .30*(random()+random()-1))), size = Math.min(.0011, .00013*(random()+1e-5)**-.5); at[1] = .010+.020*bell();
    const orbit = Math.hypot(at[0], at[2]), away = nearest(eyes, at);
    if (orbit > 2.335 || away < .010 || size/away > .03 || nearest(hers, at) < .010 || orbit > 1.775 && orbit < 1.885 && random() < .8) continue;
    stones.push([...at, size, random()*kinds, random(), random(), random(), orbit]);
  }
  // And some that we fly right past, below us, and most of them on the side to which we look.
  for (let i = 0; i < 26; i++) {
    const t = 2.8+5.6*(i+random())/26, { from, look } = cameraAt(t), side = random() < .72 ? 1 : -1, aside = side*(.012+.016*random()), up = -.003-.016*random(), size = .0006+.0013*random()**2;
    const at = from.map((v, k) => v+aside*look[k]+up*look[3+k]), orbit = Math.hypot(at[0], at[2]), then = back(at, orbit, t);
    if (orbit < 2.33 && nearest(eyes, at) > .007+1.5*size && nearest(hers, at) > .008+1.4*size && !inTheWay(at, size)) add(then, size, orbit);
  }
  return stones;
}
