// The crater at the pole of the new moon and the library in it, as numbers that every picture of it shares.
// Lengths are in kilometres. The middle of the crater's floor is 0, y is up along the axis of the moon, x is
// to the right and z towards the side from which the ship looks.

/** The moon, and where the ship stands above its pole: she looks down into the crater at this angle. */
export const moonRadius = 300, looksDown = 28*Math.PI/180;
/** The way to the star: level with the floor, so its light never comes in. It stands to the right and behind. */
export const starWay = [.8, 0, -.6];
/** The way to the mirrors beside the star that send their light here, and the way to the ship. */
export const lampRise = 28*Math.PI/180;
export const lampWay = [starWay[0]*Math.cos(lampRise), Math.sin(lampRise), starWay[2]*Math.cos(lampRise)];
export const shipWay = [0, Math.sin(looksDown), Math.cos(looksDown)];
/** The ringed planet stands on the horizon behind the far rim, a little to the left. Its radius is an angle. */
export const planetWay = [-.35, -.02, -.94], planetSize = 12.8*Math.PI/180;

/** The rim, the foot of the walls, and how deep the middle lies under the crest of the rim. */
export const rim = 42, foot = 33, deep = 8.2, bowl = 1.6, outside = 1.2;
const waves = [[2,.55,.7],[3,.42,2.1],[5,.36,4.4],[7,.24,1.3],[11,.16,5.2],[17,.10,.4]];
/** How far the rim lies outside its mean circle, and how much its crest stands above or below the mean, at an angle atan2(z, x). */
export const rimShift = a => waves.reduce((s, [n, h, p]) => s+h*Math.sin(n*a+p), 0);
export const rimCrest = a => waves.reduce((s, [n, h, p]) => s+.62*h*Math.sin((n+1)*a+1.7*p), 0);
/** The ground without its small forms: a bowl, a wall with a rounded foot, the crest, and the slope outside. */
export function ground(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x), edge = rim+rimShift(a), low = bowl*(Math.min(r, foot)/foot)**2, top = deep+rimCrest(a);
  if (r <= foot) return low;
  if (r < edge) { const t = (r-foot)/(edge-foot); return low+(top-low)*(t*t*(1.9-.9*t)); }
  return top-(outside+.6)*(1-Math.exp(-(r-edge)/9))-(r*r-edge*edge)/(2*moonRadius);
}
export const craterShape = `
const float rimRadius=${rim.toFixed(1)}, footRadius=${foot.toFixed(1)}, craterDeep=${deep.toFixed(2)}, bowlRise=${bowl.toFixed(2)}, rimOutside=${outside.toFixed(2)}, moonBall=${moonRadius.toFixed(1)};
float rimShift(float a) { return ${waves.map(([n, h, p]) => `${h.toFixed(3)}*sin(${n.toFixed(1)}*a+${p.toFixed(3)})`).join('+')}; }
float rimCrest(float a) { return ${waves.map(([n, h, p]) => `${(.62*h).toFixed(4)}*sin(${(n+1).toFixed(1)}*a+${(1.7*p).toFixed(3)})`).join('+')}; }
float craterGround(vec2 q) {
  float r=length(q), a=atan(q.y,q.x), edge=rimRadius+rimShift(a), low=bowlRise*pow(min(r,footRadius)/footRadius,2.), top=craterDeep+rimCrest(a);
  if (r <= footRadius) return low;
  if (r < edge) { float t=(r-footRadius)/(edge-footRadius); return low+(top-low)*t*t*(1.9-.9*t); }
  return top-(rimOutside+.6)*(1.-exp(-(r-edge)/9.))-(r*r-edge*edge)/(2.*moonBall);
}`;

/** The primes that the star counts. Ring by ring they are the numbers of stones: 37 rings, 2,584 stones, one for every dim. */
export const primes = [2,3,5,7,11,13,17,19,23,29,31,37,41,43,47,53,59,61,67,71,73,79,83,89,97,101,103,107,109,113,127,131,137,139,149,151,157];
/** A stone: how wide, how thick and how tall. It faces the middle. */
export const stone = { wide:.52, thick:.15, tall:1.0 };
export const ringAt = k => .9+.83*(k+1);
/** All stones, from the middle outwards: { ring, number, x, z, y, turn }, where turn is the angle of its place. */
export const stones = primes.flatMap((count, ring) => Array.from({ length:count }, (_, number) => {
  const turn = 2*Math.PI*(number+.5*(ring%2))/count+.61*ring, r = ringAt(ring), x = r*Math.cos(turn), z = r*Math.sin(turn);
  return { ring, number, x, z, y:ground(x, z), turn };
}));
