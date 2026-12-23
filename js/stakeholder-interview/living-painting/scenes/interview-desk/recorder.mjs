/** The recorder is listening: its light breathes, and its display shows how loud the room is. */

// The glass of the display, clockwise from the top left, in painting pixels.
const DISPLAY = [[2841, 723], [3064, 697], [3111, 785], [2887, 817]];

/** Column-major matrix from painting pixels to the unit square that these four corners span in perspective. */
function toUnitSquare([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const size = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / size, h = (dx1 * dy3 - dx3 * dy1) / size;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3;
  const d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
  // The inverse up to scale, which is all that a projection needs.
  return [
    e - y0 * h, y0 * g - d, d * h - e * g,
    x0 * h - b, a - x0 * g, b * g - a * h,
    b * y0 - x0 * e, x0 * d - a * y0, a * e - b * d,
  ];
}

export const RECORDER = `
const mat3 TO_DISPLAY = mat3(${toUnitSquare(DISPLAY).map(value => value.toFixed(4)).join(', ')});
const vec4 RECORDER_BOX = vec4(2700., 640., 3300., 900.);
const vec2 SIGNAL_LIGHT = vec2(3158., 766.);
const float COLUMNS = 34., PACE = 5.;    // bars across the display, and new ones each second
/* How loud the voices were when this bar was written: syllables inside sentences, with pauses between. */
float loudness(float bar) {
  float sentence = smoothstep(.3, .52, noise(vec2(bar * .11, 2.7)));
  return .05 + .95 * sentence * (.25 + .75 * noise(vec2(bar * .83, 9.1)));
}
float strip(float at, float reach, float soft) { return smoothstep(reach + soft, reach - soft, abs(at)); }
vec3 display(vec2 p) {
  vec3 q = TO_DISPLAY * vec3(p, 1.);
  vec2 at = q.xy / q.z;
  float soft = max(uPixel * .9, 1.7);
  float glassEdge = min(min(at.x, 1. - at.x) * 225., min(at.y, 1. - at.y) * 100.);
  float awake = smoothstep(.7, 2.4, uTime) * smoothstep(-1.5, 4., glassEdge);
  if (awake <= 0.) return vec3(0.);
  // The sound written so far runs to the left; the newest bar stands at the right.
  float place = (at.x - .06) / .88 * COLUMNS, written = floor(place + fract(uTime * PACE)) + floor(uTime * PACE) - COLUMNS;
  float inBar = fract(place + fract(uTime * PACE)) - .5;
  float tall = loudness(written) * .23;
  float wave = strip(inBar, .3, soft / 6.) * strip(at.y - .66, tall, soft / 95.) * smoothstep(0., 1., place) * smoothstep(COLUMNS, COLUMNS - 1., place);
  // Two level meters, one for each microphone.
  float now = uTime * PACE - 1.;
  float level = mix(loudness(floor(now)), loudness(floor(now) + 1.), smoothstep(0., 1., fract(now)));
  float lower = step(.25, at.y);
  level = clamp(level * mix(.98, .84, lower) + .05 * (noise(vec2(uTime * 7., lower * 5.)) - .5), .03, 1.);
  float segment = (at.x - .06) / .88 * 22.;
  float row = strip(at.y - mix(.155, .315, lower), .045, soft / 95.);
  float block = strip(fract(segment) - .5, .36, soft / 9.) * row * step(0., segment) * step(segment, 22.);
  float full = smoothstep(-.6, .6, level * 22. - floor(segment) - .5);
  vec3 ink = mix(vec3(.95, .72, .36), vec3(1., .42, .14), smoothstep(16., 18., segment));
  float vignette = 1. - .45 * length(at - vec2(.45, .5));
  return awake * vignette * (vec3(.085, .068, .034) + block * ink * mix(.06, .52, full) + wave * vec3(.72, .56, .30) * .55);
}
/* The light and its glow on the casing dim together. Only the white-hot middle turns orange as it fades. */
vec3 signalLight(vec2 p, vec3 seen) {
  vec2 off = p - SIGNAL_LIGHT;
  float breath = 1. - .46 * exp(-dot(off, off) / 2600.) * (.5 - .5 * cos(uTime * 2.55));
  return seen * mix(vec3(breath), vec3(pow(breath, .6), pow(breath, 1.35), pow(breath, 2.6)), smoothstep(.2, .6, seen.b));
}
vec3 recorder(vec2 p, vec3 seen) { return signalLight(p, seen) + display(p); }
`;
