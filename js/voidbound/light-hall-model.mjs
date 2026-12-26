import { leanTo, litFrom, intoShell } from './cathedral-aims.mjs';
import { cornersOf, facingNear, leaners, onSkeleton, placed } from './light-hall-net.mjs';
import { amber, beams, cream, cross, deck, dot, floats, gold, kinds, mix, mixed, moonAfter, onOrbit, plus, random, swing, times, unit } from './light-hall-places.mjs';
import { clamped, flares, flight, hallClock, momentAt, soft, wave } from './light-hall-time.mjs';

// The sculpture of light-hall.mjs: its points and rays, and the few mirrors that have a part in the story. The shell itself is in light-hall-shell.mjs.

const far = (a, b) => Math.hypot(...plus(a, b, -1));
/** A place of the hall counted from the star, in radii of the shell. */
const fromStar = to => intoShell(times(plus(to, floats.shell.at, -1), 1/floats.shell.radius));
/** How far a mirror has to turn around its axle to throw the light of the star to a place of the hall. */
const aimedAt = ({ own }, to) => leanTo(own, fromStar(to));
/** The place of the star from which that light comes. */
const sourceOf = ({ own }, to) => { const place = fromStar(to); return placed(litFrom(own, leanTo(own, place), place)); };
/** They swing out one after the other along their arc, as a fan opens. */
const leansFrom = k => hallClock.lean+1.35*k/(leaners.length-1), leansFully = .50;
/** How far one of them is turned at a TIME. Until it leans it turns like all others. Then it keeps its lean also while all others are shut, for that is when its light falls into the crater. */
const turnOf = (plate, k, time, { shut, aim }) => mix(swing*(1-shut), aimedAt(plate, aim), soft(leansFrom(k), leansFrom(k)+leansFully, time));
/** So many mirrors show how the light goes back, evenly around at the rim of the open net. They look straight at the star then. */
const around = 32;
const facing = (() => {
  const S = floats.shell, way = unit(plus(momentAt(hallClock.waves[0]).model.from, S.at, -1)), one = unit(cross(way, [0, 1, 0])), two = cross(one, way);
  return Array.from({ length:around }, (_, k) => {
    const turn = 2*Math.PI*k/around, out = unit(plus(plus(times(one, Math.cos(turn)), two, Math.sin(turn)), way, -.05));
    return { mesh:facingNear(out), late:k/around };
  });
})();

/** All that keeps its place, as rows of numbers for the graphics card. It rests now and then for the film to go on. */
export function* sculpture() {
  const next = random(5141), grains = { lattice:[], core:[], around:[] }, S = floats.shell;
  // OUT is the way that a grain on a ball looks: the ones on the far side are faint.
  const grain = (kind, at, size, light, tint, out = [0, 0, 0]) => grains[kind === kinds.truss ? 'lattice' : kind === kinds.core || kind === kinds.air ? 'core' : 'around'].push(...at, size, ...out, light, kind, ...tint);
  const somewhere = () => { const z = 2*next()-1, a = 2*Math.PI*next(), s = Math.sqrt(1-z*z); return [s*Math.cos(a), z, s*Math.sin(a)]; };

  // Here and there the skeleton glints. As the sculpture gathers and goes, these are its points.
  for (let i = 0; i < 3600; i++) { if (i%300 === 0) yield; const { at, out } = onSkeleton(next()); grain(kinds.truss, at, .0011+.0016*next()**4, .22+1.5*next()**6, mixed(gold, cream, next()), out); }

  // The star: points that stand denser towards the middle.
  for (let i = 0; i < 16000; i++) { if (i%4000 === 0) yield; const p = somewhere(), r = i < 11000 ? .495*Math.pow(next(), .5) : .506+.022*next()**2; grain(kinds.core, plus(S.at, p, r*S.radius), .0009+.0018*next()**3, .10+.75*next()**4, mixed(amber, cream, next()*(1.2-r))); }

  // Dust hangs in the shell. The star lights it, the more the nearer it is.
  for (let i = 0; i < 6000; i++) { if (i%4000 === 0) yield; const p = somewhere(), r = Math.cbrt(mix(.58**3, .97**3, next())); grain(kinds.air, plus(S.at, p, r*S.radius), .0007+.0012*next()**4, (.05+.55*next()**5)*.36/(r*r), mixed(gold, cream, next())); }

  // A world of light: its lands and clouds in points. Which side is lit the shader knows.
  function* world(kind, { at, radius }, tint, count, share) {
    for (let i = 0; i < count; i++) { if (i%4000 === 0) yield; const p = somewhere(), light = share(p); if (next() < light) grain(kind, plus(at, p, radius), .0006+.0009*next()**3, .25+.9*next()**3, mixed(tint, cream, .35*next()), p); }
  }
  const ember = [1, .30, .06], tip = unit([-.28, .93, -.52]);
  yield* world(kinds.ringed, floats.ringed, ember, 26000, p => { const crack = Math.abs(Math.sin(5*p[0]+3*Math.sin(4*p[1]+p[2]*2))+.8*Math.sin(6*p[2]+3*Math.sin(3*p[0]+2))); return crack < .30 ? 1 : .22; });
  const P = floats.ringed, e1 = unit(cross(tip, [0, 0, 1])), e2 = cross(tip, e1), onRing = (r, a) => plus(plus(P.at, e1, r*Math.cos(a)*P.radius), e2, r*Math.sin(a)*P.radius);
  for (let i = 0; i < 24000; i++) {
    if (i%4000 === 0) yield;
    const r = 1.32+1.02*next(), lane = Math.sin(41*r)+.6*Math.sin(97*r+1);
    if (r > 1.76 && r < 1.88 || lane < -.55 && next() > .15) continue;
    grain(kinds.ring, onRing(r, 2*Math.PI*next()), .0006+.0012*next()**5, .16+.7*next()**4, mixed([1, .52, .22], [.90, .80, .66], (r-1.3)/1.05));
  }
  // Something soft inside, so that it is a body and not a cage.
  grain(kinds.ringed, P.at, .80*P.radius, .08, ember);

  // The moon shines a little into the hall around it. It moves, so this is given from its own middle.
  grain(kinds.moon, [0, 0, 0], .055, .16, [.42, .62, 1]);

  yield;
  // The way on which it goes around its planet.
  for (let i = 0; i < 260; i++) grain(kinds.orbit, onOrbit(i/260*2*Math.PI), .0013, .95, [.36, .56, .86]);

  // Motes that belong to nothing, and lights that rise from the steps and become the shell.
  for (let i = 0; i < 1500; i++) grain(kinds.dust, [mix(-2.2, 2.2, next()), mix(-.60, 1.2, next()), mix(3.4, 7.4, next())], .0006+.0014*next()**5, .05+.3*next()**5, next() < .6 ? gold : [.45, .68, .95]);
  for (let i = 0; i < 4200; i++) {
    const t = Math.pow(next(), .75), a = 2*Math.PI*next(), r = mix(.62, .30, t)*(.55+.45*next()), y = mix(-.62, S.at[1]-.90*S.radius, t);
    grain(kinds.rising, [S.at[0]+r*Math.cos(a), y, 6+r*Math.sin(a)], .0007+.0015*next()**5, (.10+.7*next()**4)*(.3+.7*t), mixed(amber, cream, next()));
  }
  return { grains };
}
/** A mirror for the graphics card, turned by TURN. WHITE is how far it is a mirror of cold light, and SHINES how much light is on it. It is drawn larger than it is, or one would not find it. */
function faceOf(plate, turn, white, shines) {
  const [a, b, tip] = cornersOf(plate, turn, 1.6);
  return [...a, 1, ...b, white, ...tip, shines, ...gold, 1, ...plate.out, 0];
}
/** For the shell itself: how far each of the mirrors that lean is turned. */
export const leansAt = (time, now) => leaners.map((plate, k) => turnOf(plate, k, time, now));
/** Where the beams of the projector in the deck stand, for the MODEL as it is now: faint, and gone before they reach the shell. */
export function projected({ at, size }) {
  const S = floats.shell, home = p => plus(S.at, plus(p, at, -1), 1/size), foot = [at[0], deck, Math.max(at[2], 5.6)];
  return Array.from({ length:beams }, (_, k) => {
    const turn = 2*Math.PI*(k+.5)/beams, off = [Math.cos(turn), 0, Math.sin(turn)];
    return [...home(plus(foot, off, .10)), 2.4, ...plus(plus(S.at, off, .78*S.radius), [0, -1, 0], .5*S.radius), .8+.4*Math.sin(5*k)];
  }).flat();
}
/** The line around the cut is drawn in so many straight parts. */
export const rimParts = 72;
const golden = [1, .66, .24], white = [.72, .87, 1];
/**
 * A ray of light along PLACES, a bend at each. It is drawn as far as SHOWN, from 0 to 1 of its whole way, and a dash of light with the strength FLASH is at
 * the place RUNS of it. TINTS and STRENGTHS are those of its parts.
 */
function rayAlong(rays, places, tints, strengths, shown, runs = 0, flash = 0) {
  const lengths = places.slice(1).map((place, i) => far(place, places[i])), whole = lengths.reduce((a, b) => a+b, 0);
  let begins = 0;
  lengths.forEach((length, i) => {
    const ends = begins+length;
    if (shown*whole > begins) rays.push(...places[i], strengths[i], ...places[i+1], shown*whole, ...tints[i], begins, ends, runs*whole, flash, 0);
    begins = ends;
  });
}
/** How strong a comet is that has done so much of its WAY. At the end its tail goes out softly. */
const comet = way => way < 0 ? 0 : soft(-.02, .10, way)*(1-soft(1, 1.11, way));
/** What changes from picture to picture: the plates that show how the light goes, its rays, and the marks on the moon's way. */
export function moving(time, { shut, aim, draw, met, fades, cut, cutting }) {
  const faces = [], rays = [], grains = [], S = floats.shell, { faces:[from, to], waves, noticed, counts } = hallClock, lit = 1-fades;
  // Where the plane cuts the shell runs a fine bright line.
  if (cutting > 0) {
    const way = cut.slice(0, 3), one = unit(cross(way, [0, 1, 0])), two = cross(one, way), wide = Math.sqrt(Math.max(0, S.radius**2-cut[3]**2)), on = k => { const turn = 2*Math.PI*k/rimParts; return plus(plus(plus(S.at, way, cut[3]), one, wide*Math.cos(turn)), two, wide*Math.sin(turn)); };
    for (let k = 0; k < rimParts; k++) rayAlong(rays, [on(k), on(k+1)], [golden], [.55*Math.sqrt(cutting)], 2);
  }
  // Nearly all face the star: a ray goes to a mirror, and straight back.
  const stands = 1-soft(to, to+.5, time);
  for (const { mesh, late } of facing) {
    const begins = from+.10+.30*late, out = (time-begins)/.70, shown = clamped(out), arrives = soft(begins+.40, begins+.56, time)*mix(.45, 1, stands), back = waves.reduce((sum, at) => sum+flares(time-at, .25), 0);
    if (shown === 0 || stands === 0) continue;
    const onto = mesh.middle, foot = plus(S.at, unit(plus(onto, S.at, -1)), .525*S.radius), at = waves.findLast(at => at <= time) ?? Infinity, home = (time-at)/wave;
    faces.push(...faceOf(mesh, 0, 0, 1.2*arrives+back*stands));
    // One sees light by its glint on the mirror, small as that is.
    for (const [size, light] of [[.0080, .9], [.026, .10]]) grains.push(...onto, size, ...mesh.out, light*(arrives*stands+1.6*back*stands), kinds.mark, 1, .74, .36);
    // Light runs out like a comet, and later back. Where it has been only a thin ray stays.
    const thin = .20*stands, leaves = out < .61;
    rayAlong(rays, [foot, onto, foot], [golden, golden], [thin, thin], shown, leaves ? out : .5+.5*home, comet(leaves ? out*1.8 : home)*stands);
  }
  // Those that lean: first two of them glint. Then one after another swings out, and throws the light of the star to where the moon is.
  const last = counts.findLast(at => at <= time), since = time-(last ?? time+1), after = flares(since, .45);
  leaners.forEach((plate, k) => {
    const begins = leansFrom(k), t = soft(begins, begins+leansFully, time), glint = noticed[k] ? flares(time-noticed[k], .30) : 0, white_ = Math.max(t, glint), shines = t ? .35*t+.8*after+1.4*flares(time-begins-.20, .20) : glint;
    if (white_ > 0) faces.push(...faceOf(plate, turnOf(plate, k, time, { shut, aim }), white_, shines));
    // As small as they are, one finds them by their gleam.
    if (white_ > 0) for (const [size, light] of [[.0085, 1.5], [.030, .16]]) grains.push(...plate.middle, size, 0, 0, 0, light*(.62*white_+.7*shines)*lit, kinds.mark, ...white);
    if (t === 0) return;
    const heart = plate.middle;
    // After each count a faint line stays where its light went. The next count leaves only a trace of it, and the one after that nothing.
    counts.forEach((at, i) => {
      const next = soft(0, .4, time-(counts[i+1] ?? Infinity)), second = soft(0, .4, time-(counts[i+2] ?? Infinity)), strength = soft(at+.65, at+1.05, time)*(.09*(1-next)+.03*(next-second)*(1-draw))*lit;
      if (strength > .005) rayAlong(rays, [heart, moonAfter(i)], [white], [strength], 1);
    });
    const strong = (.30+.45*after)*lit;
    rayAlong(rays, [sourceOf(plate, aim), heart, aim], [golden, white], [.42*lit, strong], soft(begins+.25, begins+.95, time), since/flight, comet(since/flight)*lit);
  });
  if (draw > 0) {
    counts.forEach((at, i) => { const strength = soft(at+.65, at+1.05, time)*draw; if (strength > 0) for (const [size, light] of [[.0070, .8], [.028, .07]]) grains.push(...moonAfter(i), size, 0, 0, 0, light*strength, kinds.mark, .50, .72, 1); });
    if (met > .01) grains.push(...aim, .060, 0, 0, 0, .6*met, kinds.mark, .55, .76, 1);
  }
  return { faces, rays, grains };
}
/** So many plates, parts of rays, and points of light `moving` gives at most. */
export const mostMoving = { face:around+leaners.length, ray:2*around+leaners.length*(hallClock.counts.length+2)+rimParts, grain:2*(around+leaners.length+hallClock.counts.length)+1 };
