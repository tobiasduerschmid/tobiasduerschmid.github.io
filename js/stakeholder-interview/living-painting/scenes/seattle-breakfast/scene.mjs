import {drift} from '../../motion.mjs';
import {OWN_UNIT, createPicture, createProgram} from '../../webgl.mjs';
import {FULL_FRAME_VERTEX} from '../../shaders.mjs';
import {PLANT_BOX, createPlant} from './plant.mjs';
import {createRain} from './rain.mjs';
import {createSteam} from './steam.mjs';
import {BEACON, FIRS, OUTSIDE_VIEW} from './view.mjs';
import {WINDOW} from './window.mjs';

export {retouch} from './retouch.mjs';

export const images = {
  sky: {file: 'sky.webp', mipmaps: true, repeat: true}, skyLight: {file: 'sky-light.webp', repeat: true},
  land: {file: 'land.webp', mipmaps: true}, mountain: {file: 'mountain.webp', mipmaps: true},
  water: {file: 'water.webp', mipmaps: true}, waterLight: {file: 'water-light.webp'},
  ferry: {file: 'ferry.webp', mipmaps: true}, ferryLight: {file: 'ferry-light.webp', mipmaps: true},
  near: {file: 'near.webp', mipmaps: true}, glass: {file: 'glass.webp'},
  wall: {file: 'wall.webp', mipmaps: true}, leaves: {file: 'leaves.webp'}, retouch: {file: 'retouch.webp'},
};

const REST_VIEW = `${OUTSIDE_VIEW}
in vec2 vPoint; out vec4 color;
void main() { float still; color = vec4(outside(vPoint, still), 1.); }`;

const PICTURE = `${OUTSIDE_VIEW}${PLANT_BOX}
uniform sampler2D uRest, uGlass, uTracks, uWall;
uniform vec3 uBeacon;    // place, and how bright it glows
in vec2 vPoint; out vec4 color;

/*
 * What the glass adds to the view: the painted drops. They are whatever the painting shows and the clean view lacks.
 * The second value tells what lies here: glass at all, no leaf in front of it, a painted drop on it.
 */
vec3 window(vec2 p, vec3 glass) {
  vec2 at = boxed(p, WINDOW), aside = vec2(2.5 / (WINDOW.z - WINDOW.x), 0.), track = texture(uTracks, at).rg;
  float dry = 1. - track.r, slope = 0.;
  if (track.g > 0.) {      // the water on a fresh track bends the view a little and has a bright and a dark side
    slope = texture(uTracks, at + aside).g - texture(uTracks, at - aside).g;
    p.x += 5.5 * slope;
  }
  float still;
  vec3 view = outside(p, still);
  float lamp = 1. - smoothstep(20., 30., distance(p, uBeacon.xy));
  // Drops in front of the far shore cannot be told from its lights, so nothing is wiped away there.
  float held = max(max(glass.b * dry, p.y < SHORE ? still : still * dry), max(lamp, 1. - alive(1.5)));
  vec3 rest = plate(uRest, p, WINDOW), drops = painting(p) - rest;
  drops *= mix(vec3(1.), min(view / max(rest, .02), 1.), step(drops, vec3(0.)));     // a dark drop darkens what is behind it now
  // Where another cloud has come up behind a drop, only its light and dark still fit, not the colour it once took on.
  drops = mix(drops, vec3(dot(drops, vec3(.3, .59, .11))), min(1., 4. * distance(view, rest)) * (1. - max(still, lamp)));
  vec3 seen = view + drops * held * mix(1., glass.g, alive(.6)) * mix(1., uBeacon.z, lamp);
  return seen * (1. - (slope > 0. ? .16 : .3) * slope) + max(0., -slope) * vec3(.035, .042, .05);
}
void main() {
  color = vec4(painting(vPoint), 1.);
  // The plant's leaves are drawn on top. Before they stir, the wall behind them takes the place of the painted ones.
  if (within(vPoint, PLANT, 1.) > 0.) color.rgb = over(color.rgb, cutOut(uWall, vPoint, PLANT) * vec4(1., 1., 1., alive(.6)));
  if (vPoint.x <= WINDOW.x || vPoint.x >= WINDOW.z || vPoint.y >= WINDOW.w) return;
  vec3 glass = matte(uGlass, vPoint, WINDOW);
  if (glass.r > .004) color.rgb = mix(color.rgb, window(vPoint, glass), glass.r);
}`;

/** Distance covered after setting off gently from rest. */
const travelled = (time, speed, start = 1) => speed * (time - start * (1 - Math.exp(-time / start)));

/** The ferry leaves the right pane, stays away for a minute, and a later one comes in from the left. */
const FERRY = {speed: 8, gone: 1960, back: -1530};
function ferryPlace(time) {
  const lap = FERRY.gone - FERRY.back;
  return (travelled(time, FERRY.speed, 2) - FERRY.back) % lap + FERRY.back;
}

/** The dark deck crosses the whole sky and meets its own end. The clouds near the dawn come to rest before they leave its colours. */
const cloudDrift = time => [travelled(time, 13), travelled(drift(time), 7), travelled(drift(time), 2.6)];

/**
 * How far each fir's tip leans, in painting pixels. A gust crosses the view from the right, and every tree swings back
 * at its own pace: a tall conifer takes four to five seconds, so nothing here is quicker.
 */
function firLean(time, [x], i) {
  const roused = 1 - Math.exp(-time * time / 3);
  const at = time + x / 700;
  const gust = .55 + .3 * Math.sin(at * .53) + .15 * Math.sin(at * 1.21 + 2);
  return roused * -gust * (3 + 4.5 * Math.sin(at * (1.4 + i % 5 * .09) + i * 2.4));
}

/** Office windows: box, first time the light goes out, how long it stays out, and how long it stays on. */
const ROOMS = [
  [[2411, 728, 2453, 743], 9, 16, 41], [[2590, 753, 2622, 768], 3.5, 22, 37], [[2824, 663, 2848, 676], 17, 12, 53],
  [[2699, 729, 2729, 743], 6, 31, 29], [[3104, 712, 3138, 726], 12, 18, 47], [[2728, 749, 2772, 763], 21, 14, 61],
  [[2892, 536, 2918, 551], 14, 26, 33], [[3176, 735, 3190, 749], 5, 19, 57],
];
function roomDark(time, [, first, out, on]) {
  const since = time - first;
  if (since < 0) return 0;
  const at = since % (out + on);
  return Math.min(1, at / .25) * Math.min(1, Math.max(0, (out - at) / .25));
}

const CARS = [{from: 1240, speed: 15, y: 827}, {from: 2560, speed: -12, y: 831}, {from: 700, speed: 12, y: 826}];
/** Headlights creep along the shore. Trees and walls hide them now and then. */
function carLight(time, {from, speed, y}, i) {
  const length = 2900;
  const x = 610 + ((from - 610 + speed * time) % length + length) % length;
  const seen = Math.sin(x / 61 + i * 2) + Math.sin(x / 23 + i);
  return [x, y + (x - 1500) / 330, Math.min(1, time / 2) * Math.min(1, Math.max(0, .55 + seen))];
}

function beaconGlow(time) {
  const beat = .5 + .5 * Math.cos(2 * Math.PI * time / BEACON.period);
  return .18 + .82 * beat * beat;
}

export function createScene(gl, {bind}) {
  const picture = createProgram(gl, FULL_FRAME_VERTEX, PICTURE);
  const restProgram = createProgram(gl, FULL_FRAME_VERTEX, REST_VIEW);
  const empty = gl.createVertexArray();

  function setMotion({uniforms}, time) {
    gl.uniform3f(uniforms.uClouds, ...cloudDrift(time));
    gl.uniform1f(uniforms.uSailed, ferryPlace(time));
    gl.uniform4fv(uniforms.uRooms, ROOMS.flatMap(([box]) => box));
    gl.uniform1fv(uniforms.uDark, ROOMS.map(room => roomDark(time, room)));
    gl.uniform3fv(uniforms.uCars, CARS.flatMap((car, i) => carLight(time, car, i)));
    gl.uniform3fv(uniforms.uFirs, FIRS.flatMap((fir, i) => [...fir, firLean(time, fir, i)]));
  }

  function drawFrame(program, frame, time) {
    gl.useProgram(program.program);
    bind(program, frame, time);
    setMotion(program, time);
    gl.bindVertexArray(empty);
  }

  // The clean view at time 0. What the painting shows beyond it are the drops on the glass.
  const rest = createPicture(gl, {box: WINDOW, width: 2880, height: 1240, mipmaps: true});
  let restDrawn = false;
  function drawRestOnce() {
    if (restDrawn) return;
    restDrawn = true;
    rest.draw(frame => {
      gl.disable(gl.BLEND);
      drawFrame(restProgram, frame, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }
  const rain = createRain(gl, {bind});
  const steam = createSteam(gl, {bind});
  const plant = createPlant(gl, {bind});

  function useTexture(uniform, unit, texture) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(uniform, unit);
  }

  return {
    draw(time, frame) {
      drawRestOnce();
      rain.move(time);
      gl.viewport(0, 0, frame.width, frame.height);
      gl.disable(gl.BLEND);
      drawFrame(picture, frame, time);
      useTexture(picture.uniforms.uRest, OWN_UNIT, rest.texture);
      useTexture(picture.uniforms.uTracks, OWN_UNIT + 1, rain.tracks);
      gl.uniform3f(picture.uniforms.uBeacon, ...BEACON.place, beaconGlow(time));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      rain.draw(time, frame);
      plant.draw(time, frame);
      steam.draw(time, frame);
    },
  };
}
