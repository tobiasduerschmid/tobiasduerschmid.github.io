import { arcs, cross, dot, girders, hubs, plus, roses, scaled, unit } from './cathedral-shape.mjs';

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
  shell(line);
  return new Float32Array(out);
}

// The shell of the star as it is, see cathedral-shape.mjs: its girders, over them the great arches with two rails each, and the rose windows where these meet. The single mirrors would only flicker here.
function shell(line) {
  const out = v => scaled(unit(v), star.size), look = { frame:starTurn, colour:gold };
  for (const [a, b] of girders) line(out(hubs[a]), out(hubs[b]), { ...look, light:.26, width:.8 });
  /** A round of N short lines through the places AT(0 to 1). */
  const along = (at, n, more) => { for (let i=0; i<n; i++) line(at(i/n), at((i+1)/n), { ...look, ...more }); };
  const over = 1.022, half = .026, ring = .078;
  for (const [i, j] of arcs) {
    const from = roses[i], to = roses[j], aside = unit(cross(from, to)), angle = Math.acos(dot(from, to)), free = Math.sqrt(ring*ring-half*half)/over/angle;
    const way = s => plus(scaled(from, Math.sin((1-s)*angle)/Math.sin(angle)), to, Math.sin(s*angle)/Math.sin(angle));
    // They end at the rings, so nothing crosses the rose windows.
    for (const side of [-half, half]) along(s => scaled(plus(scaled(way(free+(1-2*free)*s), over), aside, side), star.size), 9, { light:.62, width:1.15 });
  }
  for (const rose of roses) {
    const one = unit(cross(rose, Math.abs(rose[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), two = cross(rose, one);
    for (const [wide, n, light] of [[ring, 24, .85], [ring*.45, 14, .55]]) along(s => scaled(plus(plus(scaled(rose, over), one, wide*Math.cos(tau*s)), two, wide*Math.sin(tau*s)), star.size), n, { light, width:1.1 });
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
