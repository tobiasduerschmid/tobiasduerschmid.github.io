import { cutEnds, dot, floats, mix, mixed, moonAfter, plus, swing, times, turnedBy, unit, views } from './light-hall-places.mjs';

// What light-hall.mjs shows when, in seconds of the film.

/**
 * The words that the picture answers, and beats of the music. The model is cut OPEN and grows, its plates FACE the star for a while, and WAVES of light come back
 * from them. Two plates are NOTICED, then some LEAN. COUNTS are dims of the star in the model: with each one light goes over the plates that lean, and
 * after it they turn on. Then the view DRAWS back to where that light goes.
 * First the window goes dark, then the first SPARKS rise.
 */
export const hallClock = {
  begins:109.95, sparks:110.16, stands:111.08,
  // The shell splits on the stroke at 114.65. The following rays
  // keep their own flight times, including the last return to the star.
  opens:[114.10,115.20], cuts:[114.25,115.05], faces:[115.3,119.3], waves:[116.6,117.6],
  noticed:[119.7,120.2], lean:121.05, counts:[124.09,125.27,126.45,129.40,130.58,131.75],
  // Draw back on 128.83 and settle before the first beam to the moon.
  draws:[128.28,129.38], ringed:131.66, away:133.04, gone:133.54, ends:133.56,
};
export const clamped = x => Math.min(1, Math.max(0, x));
export const soft = (from, to, t) => { const x = clamped((t-from)/(to-from)); return x*x*x*(x*(6*x-15)+10); };
/** Up at once and slowly down again, SINCE seconds after something arrived. */
export const flares = (since, lasts) => since < 0 ? 0 : soft(0, .10, since)*Math.exp(-Math.max(0, since-.10)/lasts);

/** How far the plates are shut SINCE seconds after a dim began, as `shutAt` of the film has it. */
const shutSince = since => since < 0 || since > .36 ? 0 : soft(0, .12, since)*soft(0, .12, .36-since);
/** How far all plates have swung out: in the dims, and as long as one looks at how they face the star. */
const shutAt = time => { const { faces:[from, to], counts } = hallClock; return Math.max(soft(from, from+.5, time)*(1-soft(to, to+.5, time)), ...counts.map(at => shutSince(time-at))); };
/**
 * How much of the star's light still gets into the hall while the plates are SHUT so far. The star never goes out, and through the side that is cut OPEN it shines as before. But the
 * closed net keeps all of its light. A little more than nothing is left, for the hall not to vanish.
 */
const passes = (shut, open) => 1-shut*(1-.16)*(1-.70*open);

/** How long a wave of light is on its way from the plates into the star, and a count from the star to the moon. */
export const wave = .9, flight = .50;
// Where the shell is in the picture, and its radius there: while one looks into it, and when one sees where its light goes.
const large = [1050, 356, 306], small = [1175, 300, 225];
/**
 * The model can grow and move, because it is only light. AT is where its star is then, and SIZE how large it is. FROM is the place from which the model as it
 * was made looks the same.
 */
function modelAt(time, { from, right, up, ahead }, look, focus) {
  const { opens, draws } = hallClock, { at:star, radius } = floats.shell, d = plus(star, from, -1), z = dot(d, ahead), own = [look[1]+look[0]*dot(d, right)/z, look[2]-look[0]*dot(d, up)/z, look[0]*radius/z];
  const [x, y, r] = mixed(mixed(own, large, soft(...opens, time)), small, soft(...draws, time)), size = r/own[2];
  const at = plus(plus(plus(from, ahead, z), right, (x-look[1])*z/look[0]), up, (look[2]-y)*z/look[0]);
  // While it is open one looks into it from close by. So its rim is large and near, and what hangs at the back is small.
  const away = Math.hypot(...plus(from, at, -1))/size, near = mix(1, 2.1*radius/away, soft(...opens, time)*(1-soft(...draws, time)));
  return { at, size, look:[look[0]*near, mix(x, look[1], near), mix(y, look[2], near)], from:plus(star, plus(from, at, -1), near/size), focus:[focus/size*near, .010/size] };
}
/** Where we stand, and how large everything is for us. One walk around the chair, which arrives when the moon is named. From there it goes on, softly, until all goes out. */
function viewAt(time) {
  const a = views.before, b = views.after, w = soft(112.2, 131.8, time), closer = Math.max(0, time-115)**2/(Math.max(0, time-115)+9)*.0060;
  return { camera:{ from:plus(times(b.from, w), [-.35, .10, 1.1], closer), ...turnedBy(b.yaw*w) }, look:plus(mixed(a.look, b.look, w), [1200, 880, 0], closer), focus:mix(a.focus, b.focus, w) };
}
/** The way in which the shell is cut open: across our view at the end of the cut. It stays as it is when we walk on, or the edge would wander over the plates. */
const cutAcross = (() => { const end = hallClock.cuts[1], { camera, look, focus } = viewAt(end); return unit(plus(modelAt(end, camera, look, focus).from, floats.shell.at, -1)); })();
/** Everything that changes, at a time of the film. */
export function momentAt(time) {
  const { begins, sparks, stands, opens, cuts, faces, waves, counts, draws, ringed, away, gone } = hallClock;
  const { camera, look, focus } = viewAt(time);
  // At the end the plates and rays go out first. Their points drift apart, and the light in the hall sinks with them.
  const fades = soft(away, away+.26, time), light = soft(sparks+.12, stands+.05, time)*(1-soft(away+.04, gone, time)), inside = soft(...opens, time), draw = soft(...draws, time), shut = shutAt(time), last = counts.findLast(at => at <= time);
  // The star swells a little as its own light comes back.
  const swells = waves.reduce((sum, at) => sum+flares(time-at-.8*wave, .35), 0);
  // What has met the moon glows on for a moment.
  const met = draw*flares(time-(last ?? time+1)-.85*flight, .40);
  const model = modelAt(time, camera, look, focus), { at:star, radius } = floats.shell, cutting = clamped((time-cuts[0])/(cuts[1]-cuts[0]));
  // While light runs to the plates and back, all that has no part in it is darker.
  const showsWay = soft(faces[0], faces[0]+.5, time)*(1-soft(faces[1], faces[1]+.5, time)), named = soft(ringed, ringed+.4, time);
  return {
    camera, look, model, inside, shut, fades,
    // The plane that cuts the shell open comes from the front, and stops shortly before the middle. For us the opening gets wider evenly.
    cut:[...cutAcross, radius*mix(cutEnds, 1.06, Math.cos(Math.PI/2*mix(cutting, cutting*cutting*(3-2*cutting), .5)))], cutting:cutting*(1-cutting)*4,
    power:mix(1.35, 1.5, inside*(1-draw))*light*passes(shut, inside), star:2.0+.6*swells, swells, white:.6*met*(1-fades), day:1-soft(begins+.02, begins+.46, time),
    // What does not matter at the moment steps back: the plates that only hang there, and the worlds before one looks for them.
    strong:{ plate:mix(1, 1.05-.60*showsWay, inside), truss:mix(1, 1.9-1.1*showsWay, inside), core:.62-.50*soft(stands, stands+.9, time)+.9*soft(away, away+.15, time), air:mix(.5, .85, inside), ringed:3.6+3.2*named, ring:2+2.4*named, moon:1+2.4*met, dust:.8, rising:1.6*(1-inside), orbit:4.5*draw, mark:1 },
    told:[Math.min(1.5, Math.max(0, (time-sparks)/(stands+.12-sparks))), clamped((time-draws[0])/(draws[1]+.1-draws[0])), clamped((time-away)/(gone-away))],
    // Soon after each count the moon goes on, and the plates follow it.
    aim:moonAfter(counts.reduce((sum, at) => sum+soft(at+.62, at+1.10, time), 0)), draw, met,
  };
}
/** The light of the sculpture on somebody who speaks: gold, and later with a cold side. */
export function hallLight(time) {
  const { sparks, stands, lean, counts, away, gone } = hallClock, gather = soft(sparks+.12, stands+.2, time), out = soft(away, gone, time), cool = soft(lean+.4, counts[0], time), sends = Math.max(...counts.map(at => shutSince(time-at)));
  const key = (.10+.90*gather)*(1-.30*out)*passes(shutAt(time), soft(...hallClock.opens, time));
  return { direction:[.62, -.62], key:[2.15*key, 1.32*key, .56*key], fill:mixed([.36, .36, .42], [.30, .36, .50], cool).map(v => v*(.5+.5*gather)*(1-.15*out)), rim:mixed([.14, .20, .32], [.34, .50, .78], Math.min(1, .55*cool+.9*sends)).map(v => v*(1-.3*out)), modelled:.9 };
}
