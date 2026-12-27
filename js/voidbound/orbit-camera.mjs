// A camera that can stand anywhere around the ship on her first orbit. Lengths are
// those of the hull: x to starboard, y up and z along the keel to the bow, from the
// middle of her stern. She is 1655 long. The bridge looks along z.

const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const scaled = (a, k) => a.map(v => v*k);
const unit = a => scaled(a, 1/Math.hypot(...a));
const plus = (a, b) => a.map((v, i) => v + b[i]);

// A curve through all marks [time, ...values] that bends as little as possible, so
// that nothing about the camera jumps. Before the first mark and after the last it
// goes straight on.
function through(marks) {
  const n = marks.length-1, step = i => marks[i+1][0]-marks[i][0];
  const slope = (i, k) => (marks[i+1][k]-marks[i][k])/step(i);
  // The bends of a natural spline, solved for each value.
  const bends = marks[0].map((_, k) => {
    if (!k || n < 2) return marks.map(() => 0);
    const upper = [0], rest = [0];
    for (let i=1; i<n; i++) {
      const p = 2*(step(i-1)+step(i))-step(i-1)*upper[i-1];
      upper[i] = step(i)/p;
      rest[i] = (6*(slope(i, k)-slope(i-1, k))-step(i-1)*rest[i-1])/p;
    }
    const bend = Array(n+1).fill(0);
    for (let i=n-1; i>0; i--) bend[i] = rest[i]-upper[i]*bend[i+1];
    return bend;
  });
  return t => {
    let i = 0;
    while (i < n-1 && t > marks[i+1][0]) i++;
    const h = step(i), a = (marks[i+1][0]-t)/h, b = 1-a;
    return marks[0].slice(1).map((_, j) => {
      const k = j+1, y0 = marks[i][k], y1 = marks[i+1][k], m0 = bends[k][i], m1 = bends[k][i+1];
      if (t < marks[0][0]) return y0+(t-marks[0][0])*((y1-y0)/h-h*(2*m0+m1)/6);
      if (t > marks[n][0]) return y1+(t-marks[n][0])*((y1-y0)/h+h*(m0+2*m1)/6);
      return a*y0+b*y1+((a**3-a)*m0+(b**3-b)*m1)*h*h/6;
    });
  };
}

/** A camera move with marks { at, from, to, roll, focal }. The aim and
 * lens can have their own timing while the camera follows a fixed path. */
export function cameraMove(path, framing = path) {
  const position = through(path.map(({ at, from }) => [at, ...from]));
  const aim = through(framing.map(({ at, to, roll = 0, focal = 1260 }) => [at, ...to, roll, focal]));
  return seconds => {
    const [x, y, z, roll, focal] = aim(seconds);
    return viewFrom(position(seconds), [x,y,z], { roll, focal });
  };
}

/**
 * The view from a place towards a point. `roll` turns the picture, in radians, and
 * `focal` is the focal length in units of a picture 1600 wide.
 * `look` holds the axes of the picture, right, up and ahead, as columns of a matrix
 * that takes a direction out of the picture into the space of the ship.
 */
export function viewFrom(from, to, { roll = 0, focal = 1260 } = {}) {
  const ahead = unit(sub(to, from)), level = unit(cross([0, 1, 0], ahead)), above = cross(ahead, level);
  const c = Math.cos(roll), s = Math.sin(roll);
  const right = plus(scaled(level, c), scaled(above, s)), up = plus(scaled(above, c), scaled(level, -s));
  return { from, look:[...right, ...up, ...ahead], focal };
}
