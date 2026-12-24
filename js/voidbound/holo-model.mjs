// What the scanner of the bridge shows: the star system as far as the ship can look, as
// fine lines, points and globes. The largest orbit has a radius of about 1. y is up, and
// the star stands in the middle. The shaders are in holo-shaders.mjs.

const tau = 2*Math.PI;
/**
 * The bodies: where they stand, how large they are drawn, and how deep they press into the net
 * below. At the end of the shot the camera of holo-camera.mjs looks over the green world as the
 * bridge does. Star and ringed world then stand on the film where the window of the bridge shows
 * them, as large as there and with the same tilt of the ring. These numbers come from that.
 */
export const bodies = [
  { name:'star', at:[0,0,0], size:0.1806, pull:.030 },
  { name:'green', at:[-0.2604, 0.015, 0.856], size:0.0675, pull:.0060 },
  { name:'ringed', at:[-0.4669, -0.0075, 0.1484], size:0.0940, pull:.0075 },
];
const [star, green, ringed] = bodies;
/** How the ring leans: how far, and to which side. */
const ringLeans = { tilt:0.2872, side:-0.3190 };
const above = [.10,.95,.28], long = Math.hypot(...above);
/** Where the Stargazer is: low over the green planet. */
export const herPlace = green.at.map((v, i) => v+above[i]/long*(green.size*1.23));

// The colours and the frames, by their numbers in the shader.
const teal = 0, gold = 1, jade = 2, ember = 3;
const still = 0, starTurn = 1, greenTurn = 2, ringedTurn = 3, ringTurn = 4, belt = 6;
/** The frame that grows around the ship. */
export const ship = 5;
export const frames = 7;

const netLevel = -.31, rim = 1.40;
/** How deep the net hangs at a place. */
export function sag(x, z) {
  return netLevel-bodies.reduce((sum, { at, pull }) => sum+pull/(Math.hypot(x-at[0], z-at[2])+.055), 0);
}

function random(seed) {
  let state = seed;
  return () => (state = Math.imul(1664525, state)+1013904223 >>> 0)/4294967296;
}

// A pen that collects lines. Every line is an instance: from, frame, to, colour, light, and
// width in pixels of a film 1600 wide.
function pen() {
  const out = [];
  const line = (a, b, { colour = teal, light, width = 1, frame = still }) => out.push(...a, frame, ...b, colour, light, width);
  const curve = (at, steps, look) => { for (let i=0; i<steps; i++) line(at(i/steps), at((i+1)/steps), look); };
  const circle = (at, steps, look) => curve(s => at(s*tau), steps, look);
  return { out, line, curve, circle };
}

/** Everything that the globes stand in front of. */
function space() {
  const { out, line, curve, circle } = pen();
  const onNet = (r, a) => [r*Math.cos(a), sag(r*Math.cos(a), r*Math.sin(a)), r*Math.sin(a)];
  // The net shows how much every mass bends the space around it.
  for (let i=1; i<=20; i++) {
    const r = .068*i;
    circle(a => onNet(r, a), 60+5*i, { light:.13*(1-(r/1.5)**4), width:.75 });
  }
  for (let i=0; i<48; i++) {
    const a = i*tau/48, first = i%4 ? i%2 ? .42 : .19 : .045;
    curve(s => onNet(first+(1.36-first)*s, a), 40, { light:.095, width:.75 });
  }
  circle(a => [rim*Math.cos(a), netLevel, rim*Math.sin(a)], 240, { light:.34, width:1 });
  // The orbits. The way that a body has come is brighter, and fades behind it.
  for (const { at } of bodies.slice(1)) {
    const r = Math.hypot(at[0], at[2]), start = Math.atan2(at[2], at[0]);
    const place = a => [r*Math.cos(start+a), at[1]*Math.cos(a), r*Math.sin(start+a)];
    for (let i=0; i<200; i++) {
      line(place(i*tau/200), place((i+1)*tau/200), { light:.13+.72*Math.exp(-(200-i)/34), width:1.1, colour:at === green.at ? jade : teal });
    }
  }
  return new Float32Array(out);
}

/** The lines on the bodies and around them. */
function surfaces() {
  const { out, line, circle } = pen();
  const globe = ({ size }, look, parallels, meridians) => {
    for (let i=1; i<parallels; i++) {
      const lat = Math.PI*(i/parallels-.5);
      circle(a => [size*Math.cos(lat)*Math.cos(a), size*Math.sin(lat), size*Math.cos(lat)*Math.sin(a)], 64, look);
    }
    for (let i=0; i<meridians; i++) {
      const a = i*Math.PI/meridians;
      circle(b => [size*Math.cos(b)*Math.cos(a), size*Math.sin(b), size*Math.cos(b)*Math.sin(a)], 64, look);
    }
  };
  globe(green, { frame:greenTurn, colour:jade, light:.20, width:.9 }, 10, 9);
  globe(ringed, { frame:ringedTurn, colour:ember, light:.24, width:.9 }, 8, 7);
  // The ring of the broken world: many thin tracks with a gap.
  for (let i=0; i<26; i++) {
    const r = 1.36+.036*i, gap = Math.abs(r-1.92) < .05;
    if (!gap) circle(a => [ringed.size*r*Math.cos(a), 0, ringed.size*r*Math.sin(a)], 80, { frame:ringTurn, colour:gold, light:.16+.34*Math.abs(Math.sin(2.7*i+.5)), width:.9 });
  }
  // The ring that opens around the ship at the end.
  circle(a => [Math.cos(a), 0, Math.sin(a)], 200, { frame:ship, colour:gold, light:1, width:.9 });
  lattice((a, b) => line(a, b, { frame:starTurn, colour:gold, light:.55, width:1 }));
  return new Float32Array(out);
}

// The shell of the star: the edges of its plates, on a sphere of triangles.
function lattice(edge) {
  const g = (1+Math.sqrt(5))/2, unit = v => { const l = Math.hypot(...v); return v.map(x => x/l); };
  const corners = [[-1,g,0],[1,g,0],[-1,-g,0],[1,-g,0],[0,-1,g],[0,1,g],[0,-1,-g],[0,1,-g],[g,0,-1],[g,0,1],[-g,0,-1],[-g,0,1]].map(unit);
  let faces = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
    [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]].map(f => f.map(i => corners[i]));
  for (let level=0; level<2; level++) faces = faces.flatMap(([a, b, c]) => {
    const [ab, bc, ca] = [[a,b],[b,c],[c,a]].map(([p, q]) => unit(p.map((v, i) => v+q[i])));
    return [[a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca]];
  });
  const seen = new Set(), key = v => v.map(x => x.toFixed(3)).join();
  for (const face of faces) for (let i=0; i<3; i++) {
    const [a, b] = [face[i], face[(i+1)%3]], name = [key(a), key(b)].sort().join('|');
    if (seen.has(name)) continue;
    seen.add(name);
    edge(a.map(v => v*star.size), b.map(v => v*star.size));
    // Between two neighbours sits a plate: a small diamond across the edge.
    const middle = unit(a.map((v, n) => v+b[n])), along = b.map((v, n) => v-a[n]);
    const across = [middle[1]*along[2]-middle[2]*along[1], middle[2]*along[0]-middle[0]*along[2], middle[0]*along[1]-middle[1]*along[0]];
    const tips = [[.30,0],[0,.17],[-.30,0],[0,-.17]].map(([u, v]) => middle.map((m, n) => (m+u*along[n]+v*across[n])*star.size*1.004));
    tips.forEach((tip, n) => edge(tip, tips[(n+1)%4]));
  }
}

// Every point is an instance: its place, frame, colour, light, size in pixels, and chance.
const motes = 20;
function points() {
  const out = [], chance = random(77123), normal = () => chance()+chance()+chance()-1.5;
  const point = (at, colour, light, size, frame = still) => out.push(...at, frame, colour, light, size, chance());
  // Stones: a belt, and dust all over the plane.
  for (let i=0; i<4500; i++) {
    const a = chance()*tau, r = 1.12+.036*normal()+.018*Math.sin(3*a);
    point([r*Math.cos(a), .016*normal(), r*Math.sin(a)], chance() < .16 ? gold : teal, .05+.24*chance()**4, .8+1.1*chance()**5, belt);
  }
  for (let i=0; i<2200; i++) {
    const a = chance()*tau, r = .1+1.26*Math.sqrt(chance());
    point([r*Math.cos(a), .10*normal()*(.3+r), r*Math.sin(a)], teal, .05+.24*chance()**5, .7+.9*chance()**3);
  }
  // The ring of the broken world.
  for (let i=0; i<2400; i++) {
    const a = chance()*tau, r = 1.34+.94*chance();
    if (Math.abs(r-1.92) > .045) point([ringed.size*r*Math.cos(a), 0, ringed.size*r*Math.sin(a)], gold, .10+.42*chance()**2, .8, ringTurn);
  }
  // Motes in the air of the bridge, which the hologram lights.
  for (let i=0; i<70; i++) point([3.2*chance()-1.6, 1.7*chance()-.75, 3.6*chance()-1.2], i%5 ? teal : gold, .25+.75*chance()**2, 1.6+2.6*chance()**2, motes);
  return new Float32Array(out);
}

export const holoModel = () => ({ space:space(), surfaces:surfaces(), points:points() });

/** Middle, radius and kind of every globe, see `globeLook` in the shaders. */
export const globes = bodies.map(({ at, size }, kind) => [...at, size, kind]);

const turn = (at, spin, tilt = 0) => {
  const [c, s, k, t] = [Math.cos(spin), Math.sin(spin), Math.cos(tilt), Math.sin(tilt)];
  return [c*k,t,-s*k,0, -c*t,k,s*t,0, s,0,c,0, ...at,1];
};
/** Each frame at a moment, one matrix after the other. */
export function framesAt(seconds) {
  return new Float32Array([turn([0,0,0], 0), turn(star.at, .11*seconds, .3), turn(green.at, .16*seconds, .2), turn(ringed.at, .2*seconds, .47),
    turn(ringed.at, ringLeans.side, ringLeans.tilt),
    turn(herPlace, 0, -.10), turn([0,0,0], -.035*seconds)].flat());
}
