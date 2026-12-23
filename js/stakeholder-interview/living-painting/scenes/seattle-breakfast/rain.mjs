import {createPicture, createProgram} from '../../webgl.mjs';
import {FRAGMENT_HEADER, HEADER} from '../../shaders.mjs';
import {fallingRain, sittingDrops} from './drops.mjs';
import {runningDrops} from './runs.mjs';
import {WINDOW, WINDOW_BOX} from './window.mjs';

const KIND = {drop: 0, film: 1, rain: 2, wipe: 3};

/**
 * One small box per mark: centre and half size, then strength, kind and a trait. The trait tilts falling rain and
 * wet tracks. From 0 to 1 it decides the shape a drop keeps for its whole life.
 */
const VERTEX = `${HEADER}
layout(location = 0) in vec4 aPlace;     // centre, half width, half height
layout(location = 1) in vec3 aLook;      // strength, kind, lean or lot
uniform float uPixel;
out vec2 vPoint; out vec2 vInside; flat out vec4 vPlace; flat out vec3 vLook;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vec2 size = max(aPlace.zw, vec2(uPixel * .5));
  // Marks thinner than a screen pixel are drawn one pixel wide and fainter, so they never flicker.
  float fade = min(1., aPlace.z / size.x);
  vec2 reach = size + uPixel;
  vInside = corner * reach / size;
  vPlace = vec4(aPlace.xy, size); vLook = vec3(aLook.x * fade, aLook.yz);
  float lean = aLook.y == ${KIND.rain}. || aLook.y == ${KIND.film}. ? aLook.z : 0.;
  vPoint = aPlace.xy + corner * reach + vec2(lean * corner.y * reach.y, 0.);
  gl_Position = vec4(vPoint * uView.xy + uView.zw, 0., 1.);
}`;

const FRAGMENT = `${FRAGMENT_HEADER}${WINDOW_BOX}
uniform sampler2D uGlass;
in vec2 vPoint; in vec2 vInside; flat in vec4 vPlace; flat in vec3 vLook;
out vec4 color;

/* A drop is a tiny lens: it shows the view upside down, so it is dark above and bright below. */
vec4 lens() {
  float lot = vLook.z, turn = atan(vInside.y, vInside.x), heavy = smoothstep(4.5, 9., vPlace.z);
  float running = smoothstep(1.2, 1.7, vPlace.w / vPlace.z);
  vec2 at = vec2(vInside.x * (1. + .28 * max(0., -vInside.y) * running), vInside.y);
  at *= 1. + (1. - running) * (.09 * sin(2. * turn + lot * 40.) + .06 * sin(3. * turn + lot * 90.));   // no drop at rest is round
  float away = length(at), edge = max(uPixel / vPlace.z, .16);
  float cover = 1. - smoothstep(1. - edge, 1. + edge * .5, away);
  vec3 around = softPainting(vPlace.xy, 40.);
  vec3 seen = mix(softPainting(vPlace.xy - at * (.45 + .55 * away * away) * vec2(70., 120.) - vec2(0., 20.), mix(26., 14., heavy)), around, .4 - .25 * heavy);
  seen *= 1. - (.5 + .22 * heavy) * smoothstep(.3, 1., away) * smoothstep(.35, -.7, at.y);
  // The lower rim gathers the light of the sky above the drop.
  vec3 sky = max(around, softPainting(vPlace.xy - vec2(0., 110.), 60.));
  seen += (mix(around, sky, heavy) * (.5 + .5 * heavy) + vec3(.04, .05, .065) * (1. + heavy)) * smoothstep(.1, .75, at.y) * (1. - smoothstep(.75, 1.05, away));
  // The kitchen lamp glints on the front of the larger ones.
  seen += heavy * vec3(.95, .72, .42) * (1. - smoothstep(.1, .1 + max(.16, uPixel / vPlace.z), distance(at, vec2(.36, -.42))));
  // The smallest beads are a point of light on dark clouds and a dark point on the bright dawn, as painted.
  vec3 point = mix(around * 1.45 + vec3(.07, .08, .095), around * .62 + vec3(.05, .03, .07), smoothstep(.22, .42, dot(around, vec3(.3, .59, .11))));
  seen = mix(seen, point, smoothstep(5., 2.2, vPlace.z) * .75);
  return vec4(seen, 1.) * cover;
}
vec4 rain() {
  float body = (1. - smoothstep(.3, 1., abs(vInside.x))) * (1. - smoothstep(.2, 1., abs(vInside.y)));
  return vec4(softPainting(vPlace.xy, 60.) * .5 + vec3(.1, .12, .16), 0.) * body * .34;
}
void main() {
  float kind = vLook.y;
  // The state of the glass: where it was wiped, and how thick the water stands on a fresh track.
  if (kind == ${KIND.wipe}.) { color = vec4(vLook.x * (1. - smoothstep(.6, 1., abs(vInside.x))), 0., 0., 1.); return; }
  if (kind == ${KIND.film}.) {
    float ends = 1. - smoothstep(vPlace.w - 5., vPlace.w, abs(vInside.y) * vPlace.w);
    color = vec4(0., vLook.x * max(0., 1. - vInside.x * vInside.x) * ends, 0., 1.); return;
  }
  float glass = matte(uGlass, vPoint, WINDOW).r;
  color = (kind == ${KIND.drop}. ? lens() : rain()) * vLook.x * glass;
}`;

const FLOATS = 7;

/** Marks to draw together: a growing list on the page's side and a buffer of the same size on the graphics side. */
function createMarks(gl, most) {
  const data = new Float32Array(most * FLOATS);
  const array = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  [[4, 0], [3, 4]].forEach(([size, offset], location) => {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, FLOATS * 4, offset * 4);
    gl.vertexAttribDivisor(location, 1);
  });
  gl.bindVertexArray(null);
  let count = 0;
  return {
    clear() { count = 0; },
    add: kind => (x, y, halfWidth, halfHeight, strength, trait = 0) => {
      if (count < most) data.set([x, y, halfWidth, halfHeight, strength, kind, trait], count++ * FLOATS);
    },
    draw() {
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * FLOATS);
      gl.enable(gl.BLEND);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    },
  };
}

export function createRain(gl, {bind}) {
  const program = createProgram(gl, VERTEX, FRAGMENT);
  const glass = createPicture(gl, {box: WINDOW, width: 1440, height: 620, format: gl.RG8});
  const water = createMarks(gl, 4000);
  const tracks = createMarks(gl, 4000);
  const [drop, rain] = [KIND.drop, KIND.rain].map(water.add);
  const [wipe, film] = [KIND.wipe, KIND.film].map(tracks.add);

  function drawMarks(marks, frame, time) {
    gl.useProgram(program.program);
    bind(program, frame, time);
    marks.draw();
  }

  return {
    /** What running drops did to the glass. Red: painted beads wiped away. Green: how thick the water stands on a track. */
    tracks: glass.texture,
    /** Work out where everything is now, and draw the tracks. Call this before anything reads them. */
    move(time) {
      water.clear();
      tracks.clear();
      fallingRain(time, rain);
      sittingDrops(time, drop);
      runningDrops(time, {drop, film, wipe});
      glass.draw(frame => {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.blendEquation(gl.MAX);
        drawMarks(tracks, frame, time);
        gl.blendEquation(gl.FUNC_ADD);
      });
    },
    draw(time, frame) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      drawMarks(water, frame, time);
    },
  };
}
