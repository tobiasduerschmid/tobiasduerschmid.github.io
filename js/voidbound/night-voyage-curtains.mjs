// The ways of the aurora's curtains over the ground, around the place below the camera at the beginning: x to the right, y ahead, in radii of the world.
// Each one winds in round, uneven curves. Its direction swings to and fro, and where it swings far it runs back for a while and hangs in folds.

/** How far away each one is, how much its curves reach into the depth, how many it has, how strongly it winds, and what makes it different from the others. */
const ways = [
  { far:.178, deep:2.0, curves:5.4, winds:1.80, own:3.7 },
  { far:.255, deep:2.1, curves:7.3, winds:1.45, own:1.6 },
  { far:.330, deep:1.95, curves:7.0, winds:1.50, own:8.1 },
];
export const curtains = ways.length, points = 640;
const around = 1.12; // so far it goes to both sides, as an angle

const lane = new Float32Array(points), depth = new Float32Array(points), data = new Float32Array(4*curtains*points);
/** Where all of them hang at TIME: for each point its place and which way the curtain runs there, one curtain after the other. */
export function curtainsAt(time) {
  ways.forEach(({ far, deep, curves, winds, own }, i) => {
    let x = 0, y = 0;
    for (let j = 0; j < points; j++) {
      const s = 2*j/(points-1)-1, k = curves*(s+.10*Math.sin(2.3*s+own));
      // Some curves are wide and some narrow, and small curls run along the large ones.
      const swings = .78+.34*Math.sin(2.9*s+2.1*own)+.16*Math.sin(7.1*s-own), curls = .5+.5*Math.sin(4.3*s+3.*own);
      const heading = winds*swings*(Math.sin(k+own-.055*time)+.36*Math.sin(2.31*k+2.7*own+.085*time))+curls*(.42*Math.sin(5.3*k+own*1.7-.21*time)+.20*Math.sin(11.7*k+own*4.1+.33*time));
      lane[j] = x += Math.cos(heading); depth[j] = y += Math.sin(heading);
    }
    // Both ends hang where they are, or the whole curtain would swing with each of its curves.
    const wide = lane[points-1]-lane[0], rises = (depth[points-1]-depth[0])/(points-1), from = lane[0], low = depth[0], size = 2*around*far/wide;
    let middle = 0; for (let j = 0; j < points; j++) middle += (depth[j]-low-rises*j)/points;
    for (let j = 0; j < points; j++) {
      const a = 2*around*(lane[j]-from)/wide-around, r = far+deep*size*(depth[j]-low-rises*j-middle), at = 4*(i*points+j);
      data[at] = r*Math.sin(a); data[at+1] = r*Math.cos(a);
    }
    for (let j = 0; j < points; j++) {
      const at = 4*(i*points+j), a = 4*(i*points+Math.max(0, j-1)), b = 4*(i*points+Math.min(points-1, j+1)), [dx, dy] = [data[b]-data[a], data[b+1]-data[a+1]], l = Math.hypot(dx, dy) || 1;
      data[at+2] = dx/l; data[at+3] = dy/l;
    }
  });
  return data;
}
