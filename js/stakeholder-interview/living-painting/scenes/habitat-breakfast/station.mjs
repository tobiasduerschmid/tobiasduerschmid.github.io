import {smoothstep} from '../../solid.mjs';

/** Signs of life at the station: a rover on the winding road, the lamps, and someone in the garden dome. */

// The road, from where the haze takes it to where it disappears behind the window bar.
const ROAD = [
  [2586, 573], [2612, 578], [2630, 584], [2633, 590], [2622, 596], [2614, 598], [2640, 600], [2680, 604], [2686, 608],
  [2666, 616], [2660, 622], [2672, 627], [2716, 636], [2766, 647], [2808, 656], [2834, 664], [2836, 671], [2812, 680],
  [2786, 687], [2778, 694], [2788, 703], [2822, 717], [2874, 731], [2918, 743], [2960, 754], [3018, 766],
];
const ROAD_AT = ROAD.reduce((lengths, [x, y], i) => {
  if (i === 0) return [0];
  const [fromX, fromY] = ROAD[i - 1];
  // Distance on the ground: far stretches of road are longer than they look.
  return [...lengths, lengths[i - 1] + Math.hypot(x - fromX, (y - fromY) * 3) / roverSize((y + fromY) / 2)];
}, []);
const ROAD_LENGTH = ROAD_AT.at(-1);
const PLUME_PUFFS = 10, PUFF_SECONDS = .42;

/** Half the length of the rover where the ground is seen at height y. */
function roverSize(y) { return (y - 352) / 62; }

function onRoad(distance) {
  const at = Math.min(ROAD_LENGTH, Math.max(0, distance));
  const next = Math.max(1, ROAD_AT.findIndex(length => length >= at));
  const t = (at - ROAD_AT[next - 1]) / (ROAD_AT[next] - ROAD_AT[next - 1]);
  const [a, b] = [ROAD[next - 1], ROAD[next]];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

const DRIVE_SECONDS = 46;

/** How far the rover still is from the haze, from 1 to 0. It starts behind the window bar, so it drives into view, and
    leaves for good: once the camera has moved, the bar could not hide its return. */
const roverWay = time => Math.max(0, 1 - time / DRIVE_SECONDS);
/** How much of it the haze lets through. */
const seenThroughHaze = way => smoothstep(0, .09, way);

function plume(time) {
  const puffs = [];
  for (let i = 0; i < PLUME_PUFFS; i++) {
    // Every puff was raised at a fixed moment, then stays behind, grows, drifts with the wind and thins.
    const age = (time / PUFF_SECONDS % 1 + i) * PUFF_SECONDS;
    const way = roverWay(time - age);
    const [x, y] = onRoad(way * ROAD_LENGTH);
    const size = roverSize(y);
    const raised = time > age ? seenThroughHaze(way) : 0;
    const thickness = raised * smoothstep(0, .5, age) * (1 - age / (PUFF_SECONDS * PLUME_PUFFS));
    puffs.push(x - age * size * .7, y - size * (.35 + age * .3), size * (.55 + age * .5), thickness);
  }
  return puffs;
}

export function setStationUniforms(gl, uniforms, time) {
  const way = roverWay(time);
  const place = onRoad(way * ROAD_LENGTH), ahead = onRoad((way - .012) * ROAD_LENGTH);
  const clear = .45 + .55 * smoothstep(575, 690, place[1]);    // far off, the air between us takes its darkness
  gl.uniform4f(uniforms.uRover, ...place, roverSize(place[1]), seenThroughHaze(way) * clear);
  gl.uniform1f(uniforms.uRoverFacing, ahead[0] < place[0] ? -1 : 1);
  gl.uniform4fv(uniforms.uPlume, plume(time));
}

// Lamps on the walkway, the masts and the airlock: place, then how far the glow reaches.
const LAMPS = [
  [2906, 762, 9], [2917, 762, 9], [2968, 756, 7], [2983, 757, 12], [3069, 754, 8], [3183, 720, 14], [3206, 729, 8],
  [3226, 708, 14], [3237, 729, 12], [3238, 780, 8], [3284, 779, 8], [3324, 778, 8],
];

export const STATION = `
uniform sampler2D uMasts;          // the lamps before anyone switched them on
uniform vec4 uRover, uPlume[${PLUME_PUFFS}];
uniform float uRoverFacing;        // -1 while it drives to the left
const vec4 LAMP_BOX = vec4(2880., 656., 3352., 796.);

/* What each lamp adds to the picture. */
vec3 lampGlow(vec2 p) {
  float near = within(p, LAMP_BOX, 4.);
  return near > 0. ? near * max(painting(p) - plate(uMasts, p, LAMP_BOX), 0.) : vec3(0.);
}

/* How strongly the lamps here burn, compared with the painting. */
vec3 lampStrength(vec2 p) {
  const vec3 places[${LAMPS.length}] = vec3[${LAMPS.length}](${LAMPS.map(lamp => `vec3(${lamp.map(value => value.toFixed(1)).join(', ')})`).join(', ')});
  float light = 1.;
  for (int i = 0; i < ${LAMPS.length}; i++) {
    vec2 away = (p - places[i].xy) / places[i].z;
    float own = float(i) * 3.7;
    light += .8 * exp(-dot(away, away)) * (noise(vec2(uTime * .9, own)) - noise(vec2(0., own)));
  }
  // The tall mast warns low flyers: a slow swell, not a flash.
  vec2 away = p - vec2(3306., 689.);
  light -= .93 * (1. - pow(.5 + .5 * cos(uTime * 2.1), 1.4)) * smoothstep(34., 22., length(away));
  // A sinking lamp goes from white to amber.
  return pow(vec3(max(light, .02)), light < 1. ? vec3(1., 2.5, 4.2) : vec3(1.));
}

float box(vec2 at, vec2 centre, vec2 reach, float soft) {
  vec2 outside = abs(at - centre) - reach;
  return smoothstep(soft, -soft, max(outside.x, outside.y));
}

/* The dust it raises hangs in the sun behind it. */
vec3 roverPlume(vec2 p, vec3 seen) {
  float clear = 1.;
  for (int i = 0; i < ${PLUME_PUFFS}; i++) {
    vec2 away = (p - uPlume[i].xy) / (uPlume[i].z * vec2(1.7, .9));
    clear *= 1. - uPlume[i].w * .62 * exp(-dot(away, away));
  }
  return mix(litDust(p, 90., 1.2) + vec3(.16, .2, .12), seen, clear);
}

/* A boxy rover driving away, small enough to be a few strokes of the brush: no darker and no sharper than the rocks
   around it, with one sunlit edge. */
vec3 rover(vec2 p, vec3 seen) {
  float size = uRover.z, soft = max(.19, (uPixel * .55 + .9) / size), shown = uRover.w;
  vec2 at = (p - uRover.xy) / size;
  if (shown <= 0. || abs(at.x) > 7. || abs(at.y) > 5.) return seen;
  // Its shadow falls towards us, away from the sun.
  vec2 shadow = (at - vec2(-.7, .28)) / vec2(1.7, .3);
  seen *= 1. - .5 * shown * exp(-dot(shadow, shadow));
  vec2 cabin = vec2(uRoverFacing * .3, -1.12);
  float body = max(box(at, vec2(0., -.66), vec2(1., .2), soft), box(at, cabin, vec2(.56, .34), soft));
  float wheels = box(at, vec2(0., -.22), vec2(.92, .2), soft);
  float lit = max(box(at, vec2(.92, -.7), vec2(.14, .26), soft), box(at, cabin + vec2(.46, -.02), vec2(.14, .36), soft));
  seen = mix(seen, vec3(.29, .115, .075), wheels * shown);
  seen = mix(seen, mix(vec3(.37, .15, .095), vec3(1., .56, .28), lit), body * shown);
  // Its lamps shine ahead, so we see little of them; the red ones face us.
  vec2 front = at - vec2(uRoverFacing * 1.08, -.62), rear = at - vec2(-uRoverFacing * 1.05, -.68), pool = (at - vec2(uRoverFacing * 2.9, .1)) / vec2(1.7, .4);
  seen += shown * vec3(1., .8, .5) * (.4 * exp(-dot(front, front) * 14.) + .11 * exp(-dot(front, front) * 1.6));
  seen += shown * vec3(.68, .1, .034) * exp(-dot(rear, rear) * 9.);
  return seen + shown * .22 * softPainting(p, 12.) * exp(-dot(pool, pool));
}

/* The rover drives behind the lamps, so their glow is lifted off first and laid over it again. */
vec3 stationRoad(vec2 p, vec3 seen) {
  vec3 glow = lampGlow(p), road = roverPlume(p, seen - glow);
  return mix(rover(p, road), road, smoothstep(.06, .4, glow.g)) + glow * lampStrength(p);
}

/* Someone is up in the garden dome: its light breathes and shifts among the plants. */
vec3 garden(vec2 p, vec3 seen) {
  vec2 inside = (p - vec2(3513., 770.)) / vec2(150., 95.);
  float glow = smoothstep(1., .35, length(inside)) * step(p.y, 818.);
  float breath = noise(vec2(uTime * .33, 2.)) - noise(vec2(0., 2.)) + .8 * (noise(p / 46. + vec2(uTime * .24, 0.)) - noise(p / 46.));
  return seen * (1. + glow * .34 * breath);
}
`;
