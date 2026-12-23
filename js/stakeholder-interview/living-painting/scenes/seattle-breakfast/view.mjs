import {FRAGMENT_HEADER} from '../../shaders.mjs';
import {WINDOW_BOX} from './window.mjs';

/**
 * Seattle behind the window: clouds, mountain, city, water, ferry and firs, each cut from the painting and
 * complete behind what stands in front of it. `outside(p)` puts them together again. At time 0 it is the painted
 * view without the raindrops on the glass.
 */

/** The Space Needle's lamp and how often it breathes, in seconds. */
export const BEACON = {place: [929, 436], period: 2.5};

const PLACES = `${WINDOW_BOX}const vec4 LAND = vec4(620., 420., 3500., 848.);
const vec4 MOUNTAIN = vec4(2460., 300., 3500., 600.);
const vec4 WATER = vec4(620., 832., 3500., 1120.);
const vec4 NEAR = vec4(620., 820., 3500., 1240.);
const vec4 FERRY = vec4(1540., 876., 2000., 964.);     // with its wake
const vec4 FERRY_LIGHT = vec4(1540., 876., 2140., 1096.);
const float SHORE = 836.;
`;

const HELPERS = `
vec4 cutOut(sampler2D image, vec2 p, vec4 box) { return sharpWithAlpha(image, boxed(p, box), box.zw - box.xy); }
vec3 over(vec3 behind, vec4 front) { return mix(behind, front.rgb, front.a); }
float alive(float seconds) { return smoothstep(0., seconds, uTime); }
`;

const SKY = `
uniform sampler2D uSky, uSkyLight;
uniform vec3 uClouds;    // how far the deck, the middle clouds and the low clouds have drifted to the left

const float SKY_LENGTH = 3480.;   // the sky was lengthened until it meets its own left edge
const float SKY_ROWS = 1056.;
/* Where each cloud layer lies in the painting, and where it starts in the image: top, height, first row. */
const vec3 DECK = vec3(0., 472., 0.), MIDDLE = vec3(340., 264., 472.), LOW = vec3(460., 320., 736.);

vec3 skyLight(vec2 p) {
  vec3 root = texture(uSkyLight, vec2((p.x - WINDOW.x) / SKY_LENGTH, clamp(p.y / 784., .006, .994))).rgb;
  return root * root;
}
/* Clouds slide and churn, but the light stays where the sun is: a cloud takes on the light of its new place. */
vec4 clouds(vec3 layer, vec2 p, vec2 from) {
  from.y = clamp(from.y, layer.x + 2., layer.x + layer.y - 2.);
  vec2 size = vec2(SKY_LENGTH, SKY_ROWS);
  vec4 cloud = sharpWithAlpha(uSky, vec2(from.x - WINDOW.x, from.y - layer.x + layer.z) / size, size);
  cloud.rgb *= clamp(skyLight(p) / max(skyLight(from), .0004), .4, 2.5);
  return cloud;
}
/* Slow turning inside the clouds. It is zero at time 0 and never leaves its bounds. */
vec2 churn(vec2 p, float size) {
  vec2 at = p / vec2(size * 1.7, size);
  vec2 now = vec2(noise(at + vec2(uTime * .045, 3.)), noise(at + vec2(9., uTime * .06)));
  return now - vec2(noise(at + vec2(0., 3.)), noise(at + vec2(9., 0.)));
}
/* The clouds with the mountain among them, and how much of each pixel is the mountain, which never moves. */
vec3 sky(vec2 p, out float still) {
  still = 0.;
  vec2 slow = churn(p + vec2(uClouds.y, 0.), 95.);
  vec4 deck = p.y < DECK.y ? clouds(DECK, p, p + vec2(uClouds.x, 0.) + churn(p + vec2(uClouds.x, 0.), 150.) * vec2(46., 20.)) : vec4(0.);
  vec3 seen = deck.a > .999 ? deck.rgb : over(clouds(MIDDLE, p, p + vec2(uClouds.y, 0.) + slow * vec2(26., 12.)).rgb, deck);
  if (p.y > MOUNTAIN.y && p.x > MOUNTAIN.x && p.y < MOUNTAIN.w) {
    vec4 mountain = cutOut(uMountain, p, MOUNTAIN);
    seen = over(seen, mountain); still = mountain.a;
  }
  if (p.y < LOW.x) return seen;
  vec4 low = clouds(LOW, p, p + vec2(uClouds.z, 0.) + slow * vec2(18., 5.));
  still *= 1. - low.a;
  return over(seen, low);
}
`;

const CITY = `
uniform vec4 uRooms[8];     // lit windows that go dark now and then
uniform float uDark[8];
uniform vec3 uCars[3];      // headlights on the shore road: place, brightness

const vec3 FACADE = vec3(.075, .105, .14);     // a wall without a lit window

float cityLights(vec3 c) { return smoothstep(.16, .42, c.r - c.b); }
/* The city, and how much of each pixel the painting itself can show: all but the rooms where the light is out. */
vec4 city(vec2 p, out float still) {
  vec4 land = cutOut(uLand, p, LAND);
  still = land.a;
  if (p.y < 540. || land.a < .5) return land;
  float light = cityLights(land.rgb) * smoothstep(110., 130., abs(p.x - 924.) + max(0., p.y - 800.) * 4.);
  // Slow enough in space that a lamp flickers as one
  float flicker = noise(p / 17. + vec2(uTime * .55, 0.)) + noise(p / 23. - vec2(0., uTime * .9)) - 1.;
  // A lamp that dims turns to a deeper amber, not to olive.
  land.rgb *= pow(vec3(max(.05, 1. + light * flicker * .6 * alive(2.))), vec3(.8, 1.12, 1.35));
  if (p.x > 2400. && p.y < 775.) for (int i = 0; i < 8; i++) {
    float unlit = uDark[i] * smoothstep(0., 1., within(p, uRooms[i], 5.));
    land.rgb = mix(land.rgb, FACADE + land.rgb * .1, unlit); still *= 1. - unlit;
  }
  if (p.y > 795.) for (int i = 0; i < 3; i++) {
    vec2 to = p - uCars[i].xy; float reach = max(2., uPixel);
    float lamps = exp(-dot(to, to) / (reach * reach)) + .8 * exp(-dot(to - vec2(5.5, .3), to - vec2(5.5, .3)) / (reach * reach));
    land.rgb += uCars[i].z * (lamps * vec3(1.2, 1.08, .84) + .2 * exp(-dot(to, to) / 110.) * vec3(1., .74, .4));
  }
  return land;
}
`;

const SEA = `
uniform sampler2D uWater, uWaterLight, uFerry, uFerryLight;
uniform float uSailed;      // how far the ferry has come

/* The light on the water without its ripples: with the city's light columns, and without them. */
vec3 waterLight(vec2 p, float columns) {
  float row = clamp((p.y - WATER.y) / (WATER.w - WATER.y), .014, .986);
  return texture(uWaterLight, vec2((p.x - WATER.x) / (WATER.z - WATER.x), (row + 1. - columns) * .5)).rgb;
}
/* Two crossing trains of small waves. Their crests are long and flat, and finer towards the far shore. */
float ripples(vec2 p, vec2 size, float pace) {
  vec2 at = p / size;
  return noise(at + vec2(uTime * .31, -uTime * .9) * pace) + noise(at * vec2(.83, 1.13) + vec2(-uTime * .43, uTime * .37) * pace + 31.) - 1.;
}
float waves(vec2 p, float near) {
  float fine = .65 * ripples(p, vec2(17., 2.7), 1.25) + .55 * ripples(p, vec2(38., 5.9), .8), broad = ripples(p, vec2(52., 7.5), 1.);
  return mix(fine, broad, smoothstep(.12, .75, near));
}
/* The painted ripples travel for a few seconds and dissolve into the next ones, as real ones do. */
vec3 paintedRipples(vec2 p, vec2 drift) {
  const float LIFE = 4.6;
  float turn = uTime / LIFE + noise(p / vec2(420., 150.)) * 1.3 * alive(6.);
  float a = fract(turn), b = fract(turn + .5), weightA = 1. - abs(2. * a - 1.), weightB = 1. - weightA;
  vec2 pa = p + drift * (a - .5) * LIFE, pb = p + drift * (b - .5) * LIFE;
  vec3 ra = plate(uWater, pa, WATER) / max(waterLight(pa, 1.), .02), rb = plate(uWater, pb, WATER) / max(waterLight(pb, 1.), .02);
  vec3 mixed = (ra - 1.) * weightA + (rb - 1.) * weightB;
  mixed = mix(mixed, vec3(dot(mixed, vec3(.3, .59, .11))), .12 * alive(2.));   // ripples that move on keep a little less of the colour below them
  return max(vec3(.2), 1. + mixed / sqrt(weightA * weightA + weightB * weightB));
}
vec3 sea(vec2 p) {
  float near = clamp((p.y - SHORE) / 250., 0., 1.), living = alive(2.);
  float wave = waves(p, near), side = waves(p + vec2(311., 57.), near);
  vec2 bend = living * vec2(side * mix(1.2, 12., near * near), wave * mix(1.5, 7., near));
  // A column of light is the lamp seen in every wave that tilts the right way: it bends, breaks up and joins again.
  float facing = 1. + living * (wave * mix(1.3, 2.7, near) + (noise(vec2(p.x / 15., uTime * .55)) - .5) * .5);
  facing = max(facing, .06);
  vec3 still = waterLight(p, 0.), columns = waterLight(p + bend, 1.) - waterLight(p + bend, 0.);
  vec3 seen = (still * (1. + living * side * .16) + max(columns, 0.) * facing + min(columns, 0.)) * paintedRipples(p, vec2(9., -2.) * mix(.35, 1., near));
  // Below each column, near waves that stand just right throw its light at us in short dashes.
  float dash = ripples(p + vec2(97., 13.), vec2(19., 3.7), 1.2) + .3 * side;
  vec2 lamp = vec2(p.x + side * 22., 872.);
  vec3 glint = max(waterLight(lamp, 1.) - waterLight(lamp, 0.), 0.) * 2.4 + waterLight(lamp, 0.) * vec3(.3, .14, .1);
  seen += living * smoothstep(.34, .8, dash) * smoothstep(.2, .5, near) * glint * (1. - .5 * near);
  vec2 aboard = p - vec2(uSailed, 0.);
  if (within(aboard, FERRY_LIGHT, 1.) > 0.) {
    // Its lamps shine on the water below and flicker with the waves they fall on.
    vec3 lamps = plate(uFerryLight, aboard + bend * mix(.16, .65, smoothstep(948., 1010., p.y)), FERRY_LIGHT);
    seen += lamps * (1. + living * (.8 * facing - .4));
    if (within(aboard, FERRY, 1.) > 0.) {
      vec4 ferry = cutOut(uFerry, aboard, FERRY);
      // Foam stays on the water while the ferry sails on, so it streams along the wake.
      float foam = noise(vec2(p.x / 26., p.y / 3.1)) + noise(vec2(p.x / 9. + 5., p.y / 2.2)) - 1.;
      ferry.a = min(1., ferry.a * (1. + living * .5 * foam * smoothstep(1790., 1776., aboard.x)));
      seen = over(seen, ferry);
    }
  }
  return max(seen, 0.);
}
`;

/** Firs that stand clear of their neighbours, or close pairs that sway as one: middle and half width of the crown. */
export const FIRS = [
  [728, 96], [862, 34], [992, 46], [1060, 26], [1146, 48], [1225, 24], [1326, 84], [1504, 42],
  [2430, 40], [2572, 56], [2724, 90], [2860, 42], [3228, 86], [3405, 36],
];

const TREES = `
uniform sampler2D uNear;
uniform vec3 uFirs[${FIRS.length}];     // middle, half width, how far the tip leans now
/* Each crown bends as one piece about its foot: the lean depends on the tree and the height, never on the place across it. */
float lean(vec2 p) {
  float height = clamp((1070. - p.y) / 220., 0., 1.), sum = 0.;
  for (int i = 0; i < ${FIRS.length}; i++) sum += uFirs[i].z * (1. - smoothstep(0., 12., abs(p.x - uFirs[i].x) - uFirs[i].y));
  return sum * height * sqrt(height);
}
vec4 trees(vec2 p) { return cutOut(uNear, p.y > 1070. ? p : p - vec2(lean(p), 0.), NEAR); }
`;

const OUTSIDE = `
/* The view, and how much of each pixel never moves: there the painting itself can stay. */
vec3 outside(vec2 p, out float still) {
  still = 0.;
  if (p.y < SHORE - 6.) {
    vec4 land = p.y > LAND.y ? city(p, still) : vec4(0.);
    if (land.a > .998) return land.rgb;
    float mountain;
    vec3 behind = sky(p, mountain);
    still = max(still, mountain * (1. - land.a));
    return over(behind, land);
  }
  vec4 near = trees(p);
  if (p.y > 1108.) { still = 1.; return near.rgb; }
  if (near.a > .998) return near.rgb;
  vec3 seen = sea(p);
  if (p.y < LAND.w) seen = over(seen, city(p, still));
  return over(seen, near);
}
`;

export const OUTSIDE_VIEW = `${FRAGMENT_HEADER}
uniform sampler2D uLand, uMountain;
${PLACES}${HELPERS}${SKY}${CITY}${SEA}${TREES}${OUTSIDE}`;
