import { toStar } from './archive-light.mjs';
import { stagedAt } from './archive-staging.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { said } from './first-word-times.mjs';
import { smoothly } from './glass-curves.mjs';
import { begins, flashAt, scenes, when } from './glass-scenes.mjs';

// Where our camera is while a face fills the picture: Sophia's when the light comes, and when she tells her father what she sees, and then both together when the hall answers. It stands about where she was painted from, 27 degrees to her right, and goes with her while she sinks. Metres and axes as in
// glass-measures.mjs, seconds AFTER the first shot of the archive begins.

const degrees = Math.PI/180, plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), unit = v => v.map(x => x/Math.hypot(...v)), dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0), cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
/** The helmet of somebody, 0 for hers and 1 for his: which way it points, how large they are, and where its middle is. */
const headAt = (after, who = 0) => { const { pose:{ head:{ frame, origin }, size } } = stagedAt(after).people[who]; return { frame, size, middle:plus(origin, frame[1], .128*size) }; };

/** A camera at a place that looks this WAY. LEVEL is what is to its right. */
const looking = (from, way, level, more) => ({ from, look:[...level, ...cross(way, level), ...way], ...more });
/**
 * A camera so far AWAY from the middle of her head, so many degrees ASIDE to her right and so many metres HIGH over it. It looks at a place so far to the RIGHT of her head in our picture and so far DOWN from it. The horizon goes half of the way with her
 * head. FRAME is where her helmet points, and MIDDLE the middle of it.
 */
function beside({ frame:[right, up, ahead], size, middle }, { away, aside, high, right:across, down, ...lens }) {
  const toUs = plus(ahead.map(v => v*Math.cos(aside*degrees)), right, Math.sin(aside*degrees)), acrossIs = [-toUs[2], 0, toUs[0]], from = plus(plus(middle, toUs, away), up, high), to = plus(plus(middle, acrossIs, across), up, -down);
  const way = unit(plus(to, from, -1)), level = unit(cross(unit(plus(up, [0, 1, 0])), way)), eyes = plus(plus(middle, up, .034*size), ahead, .02*size);
  return looking(from, way, level, { ...lens, focus:Math.hypot(...plus(eyes, from, -1)) });
}

/**
 * The light comes, and we stay with her for six seconds. In the dark we get nearer by a hair. While she holds her breath we come nearer still, and go around her a little, so that the ribs of the vault glide over the glass before her. When she turns to
 * him we begin to give way. The lens is long, so that nothing of her face is drawn wide. It answers { from, look, focal, focus, aperture }.
 */
export function faceCamera(after) {
  const since = after-scenes.light;
  return beside(headAt(after), {
    away:.74+.055*soft(-since, 0, 3.6)-.022*soft(since, .5, 3.4)+.045*soft(since, 4.6, 8.6), aside:26-2*soft(-since, 0, 4)+8*soft(since, .4, 7.2), high:.060, right:.030, down:.022, focal:1874, aperture:.40+.2*soft(-since, 0, 3),
  });
}

/** The honest cut to her, and her last word. */
const speaksFrom = when.speaks, answered = said('Take your time')-begins;
/** Where the star stands in our picture while she speaks, seen from the middle of her helmet, as rows of [second, how far out, how many degrees to the left of straight up]. How far out is 1 at the edge of the helmet: inside of it the star is hidden. */
const alongTheEdge = smoothly([[speaksFrom-1, .84, 58], [speaksFrom, .86, 57], [speaksFrom+1.5, .93, 49], [speaksFrom+3.2, .90, 40], [speaksFrom+5.4, .89, 37], [when.leaves, .88, 36]], ['first', 'last']);
/** Half the width of her helmet with its shell, for somebody 1.75 m tall. */
const helmetWide = .158;
/**
 * She tells him what she sees: head and shoulders on the left third, and on the right the burning wall and the deep. The star stands behind her, at the upper left edge of her helmet and almost hidden, and it wanders along that edge while she speaks. So
 * where we stand depends on the star. She has said it, and the Captain answers. There we stay with her, quite still, and come only a little nearer, so slowly that nobody notices.
 */
export function speaksCamera(after) {
  const { frame:[, up], size, middle } = headAt(after), star = toStar(flashAt(after).rises), upright = unit(plus(up, [0, 1, 0]));
  // Give her pointing hand the lower third until the Captain answers.
  const shows = 1-soft(after, speaksFrom+3.16, answered+1.34);
  const [out, leftOfUp] = alongTheEdge(after), away = 1.20+.386*shows-.06*soft(after, speaksFrom, speaksFrom+4.5)-.22*soft(after, answered-.7, when.leaves+.3), off = out*Math.asin(helmetWide*size/away), across = unit(cross(upright, star)), over = cross(star, across);
  // The way from us to her: so much to the right of the star and below it that the star stands where it shall.
  const toHer = unit(plus(plus(star, across, Math.tan(off)*Math.sin(leftOfUp*degrees)), over, -Math.tan(off)*Math.cos(leftOfUp*degrees))), from = plus(middle, toHer, -away), level = unit(cross(upright, toHer));
  const way = unit(plus(plus(plus(middle, level, .155+.054*shows), cross(toHer, level), -.050-.10*shows), from, -1)), square = unit(plus(level, way, -dot(level, way))), eyes = plus(middle, up, .034*size), lens = { focal:1560, focus:Math.hypot(...plus(eyes, from, -1)), aperture:.45 };
  return looking(from, way, square, lens);
}
/**
 * Both faces, near. The hall is full of writing, and they look at each other and cannot say a word. We stand before the middle between them, a little nearer to her, with both helmets as large as the picture allows, and drift around them by a few degrees, so
 * that the light glides over the glass. The horizon stays level.
 */
export function bothCamera(after) {
  const [her, him] = [0, 1].map(who => headAt(after, who)), share = soft(after, when.faces-.6, when.gathers+.6), middle = her.middle.map((v, i) => .5*(v+him.middle[i])), beside_ = unit([him.middle[0]-her.middle[0], 0, him.middle[2]-her.middle[2]]);
  // In front is where both helmets are open to: across the line between them, on the side to which they look.
  const across = [beside_[2], 0, -beside_[0]], front = dot(across, plus(her.frame[2], him.frame[2])) < 0 ? across.map(v => -v) : across, turn = (-5+9*share)*degrees, away = 1.47-.05*share;
  const from = plus(plus(plus(middle, front, away*Math.cos(turn)), beside_, away*Math.sin(turn)), [0, 1, 0], -.116), to = plus(middle, [0, 1, 0], -.171), way = unit(plus(to, from, -1)), level = unit(cross([0, 1, 0], way));
  return looking(from, way, level, { focal:1260, focus:Math.min(...[her, him].map(({ middle:place, frame }) => Math.hypot(...plus(plus(place, frame[2], .06), from, -1)))), aperture:.08 });
}
