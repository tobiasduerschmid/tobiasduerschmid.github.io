import { antennaParts, clearTo } from './antenna-geometry.mjs';
import { between, clamp, dot, mix, plus, stride, unit } from './antenna-mesh.mjs';
import { paintingTexture } from './antenna-painting.mjs';
import { antennaFragment, antennaVertex } from './antenna-shader.mjs';
import { axis, hole, middle, onBowl, pedestal, placed, right, up } from './antenna-shape.mjs';
import { aim, raised, wayHome } from './orbit-view.mjs';
import { shadowTarget } from './ship-light.mjs';

// What the rock left of the ship's main antenna, in close-up: the bowl that children and
// parents painted before she left, with a hole where they had painted Earth. The shape is in
// antenna-geometry.mjs, the painting in antenna-painting.mjs, the light in antenna-shader.mjs.

const reach = 21; // of the shadows, about the middle of the bowl
const shaded = [...plus(pedestal, placed(0, 0, 2)), reach];

const turnOf = (x, y, z) => {
  // Three turns, one after the other, about the axes of the bowl.
  const [a, b, c] = [x, y, z].map(v => [Math.cos(v), Math.sin(v)]);
  const own = [[b[0]*c[0], b[0]*c[1], -b[1]], [a[1]*b[1]*c[0]-a[0]*c[1], a[1]*b[1]*c[1]+a[0]*c[0], a[1]*b[0]], [a[0]*b[1]*c[0]+a[1]*c[1], a[0]*b[1]*c[1]-a[1]*c[0], a[0]*b[0]]];
  return own.flatMap(([u, v, w]) => [0,1,2].map(i => right[i]*u+up[i]*v+axis[i]*w));
};
// The torn pieces that drift beside the bowl: the large one, and splinters of it.
const adrift = [
  { at:[15.6,5.2,7.5], drift:[.055,.02,.03], turn:[.25,-.45,.9], spin:[.045,.075,-.035], size:1 },
  { at:[-14.5,8.2,3], drift:[-.05,.04,.05], turn:[1.1,.4,2], spin:[.2,-.13,.1], size:.17 },
  { at:[19.5,10.4,6], drift:[.06,-.02,.06], turn:[.4,1.2,1], spin:[-.17,.2,.1], size:.11 },
  { at:[16.8,3.2,4], drift:[.05,.03,.02], turn:[2.2,.3,.4], spin:[.13,.22,-.1], size:.14 },
  { at:[13.0,12.4,2], drift:[.04,.05,.02], turn:[.3,.9,3], spin:[-.2,.1,.2], size:.08 },
];
const still = [1,0,0, 0,1,0, 0,0,1];

// The inspection lamp follows the writing, from the first word to the last, and leaves.
function lampOf(seconds) {
  const a = mix(2.75, .30, between(.3, 4.5, seconds)), r = 8.6;
  const spot = plus(pedestal, onBowl(r*Math.cos(a), r*Math.sin(a))), from = plus(pedestal, placed(4+3*Math.cos(a), 3+2*Math.sin(a), 36));
  return { at:from, way:unit(plus(spot, from, -1)), power:.95*between(-.4, .15, seconds)*(1-between(4, 5, seconds)) };
}

// How much of the Sun shows through the hole, from 0 to 1. Its light spreads over the edge as it comes out.
const home = wayHome(raised), inBowl = v => [right, up, axis].map(way => dot(v, way));
function sunInHole({ from }) {
  const [x, y, z] = inBowl(plus(plus(from, pedestal, -1), middle, -1)), [u, v, w] = inBowl(home), far = (.7-z)/w;
  const off = [x+u*far-hole[0], y+v*far-hole[1]];
  return between(.15, .6, clearTo(Math.atan2(off[1], off[0]))-Math.hypot(...off));
}
const glareVertex = `#version 300 es
precision highp float;
uniform mat3 look;
uniform vec3 from;
uniform float focal;
uniform vec3 way;
out vec2 off;
void main() {
  vec3 eye = way*look;
  off = vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
  gl_Position = vec4((eye.xy/eye.z*focal+off*150.)/vec2(800.,450.),0.,1.);
}`;
const glareFragment = `#version 300 es
precision highp float;
in vec2 off;
out vec4 color;
uniform float strength;
uniform float starlight;
void main() {
  vec2 p = off*150.;
  float r = length(p), end = smoothstep(150.,60.,r);
  // The blades of the lens draw the light out into a few faint rays.
  float a = atan(p.y,p.x)+.3, rays = pow(abs(cos(3.*a)),46.)*exp2(-r/15.)*.15;
  vec3 light = vec3(1.,.93,.78)*1.1*exp2(-r*r/5.)+vec3(1.,.72,.36)*(.42*exp2(-r/6.5)+.13*exp2(-r/27.)+rays);
  color = vec4(light*strength*end,0.);
}`;

// Grain for every surface: three smooth noises that repeat, one per colour.
function grainTexture(gl) {
  const size = 256, pixels = new Uint8Array(4*size*size);
  let state = 7;
  const random = () => (state = (state*48271)%2147483647)/2147483647;
  for (let c=0; c<3; c++) {
    const sum = new Float32Array(size*size);
    for (let cells=8, weight=.5; cells<=128; cells*=2, weight*=.56) {
      const grid = Float32Array.from({ length:cells*cells }, random), step = cells/size;
      for (let y=0; y<size; y++) {
        const v = y*step, j = Math.floor(v), q = v-j, t = q*q*(3-2*q), low = j*cells, high = (j+1)%cells*cells;
        for (let x=0; x<size; x++) {
          const u = x*step, i = Math.floor(u), p = u-i, s = p*p*(3-2*p), next = (i+1)%cells;
          const a = grid[low+i], b = grid[high+i];
          sum[y*size+x] += weight*((a+(grid[low+next]-a)*s)*(1-t)+(b+(grid[high+next]-b)*s)*t-.5);
        }
      }
    }
    for (let i=0; i<sum.length; i++) pixels[4*i+c] = 255*clamp(.5+1.15*sum[i]);
  }
  const image = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, image);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return image;
}

export function createStump(gl, compile) {
  const pass = compile(gl, antennaFragment, antennaVertex);
  const depth = compile(gl, '#version 300 es\nprecision highp float;\nvoid main() {}', antennaVertex);
  const glare = compile(gl, glareFragment, glareVertex);
  if (!pass || !depth || !glare) throw new Error('Antenna unavailable');
  const { corners, faces, ranges } = antennaParts(), shadow = shadowTarget(gl, 2048, 2048);
  const painting = paintingTexture(gl, 3072), grain = grainTexture(gl);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
  for (const [slot, size, offset] of [[0, 3, 0], [1, 3, 3], [2, 4, 6], [3, 1, 10]]) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 4*stride, 4*offset);
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);

  const place = ({ program, uniforms }, name) => uniforms[name] ??= gl.getUniformLocation(program, name);
  function drawParts(program, seconds) {
    gl.uniform1f(place(program, 'time'), seconds);
    gl.bindVertexArray(vao);
    const part = (name, turn, shift, size) => {
      gl.uniformMatrix3fv(place(program, 'turn'), false, turn);
      gl.uniform3fv(place(program, 'shift'), shift);
      gl.uniform1f(place(program, 'size'), size);
      const [from, count] = ranges[name];
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 4*from);
    };
    part('bowl', still, pedestal, 1);
    for (const { at, drift, turn, spin, size } of adrift) {
      part('shard', turnOf(...turn.map((v, i) => v+spin[i]*seconds)), plus(pedestal, placed(...at.map((v, i) => v+drift[i]*seconds))), size);
    }
    gl.bindVertexArray(null);
  }
  function light(program, star, depthOnly) {
    gl.uniform1i(place(program, 'depthOnly'), depthOnly ? 1 : 0);
    gl.uniform3fv(place(program, 'sun'), star);
    gl.uniform4fv(place(program, 'shaded'), shaded);
    gl.uniform1f(place(program, 'texel'), 2*reach/2048);
  }

  /**
   * The shadows. Call it before the picture is begun. The star and the bowl stand still, and
   * the wires only tremble, so one exposure lasts.
   */
  let exposed = false;
  function expose(seconds, { star }) {
    if (exposed) return;
    exposed = true;
    shadow.render(() => {
      gl.useProgram(depth.program);
      light(depth, star, true);
      drawParts(depth, seconds);
    });
  }

  /** The antenna in the open picture. Nothing else stands there, only the sky. */
  function draw(seconds, standpoint) {
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    // First only the depth. Then each pixel works out its light once, for what is in front.
    gl.colorMask(false, false, false, false);
    gl.useProgram(depth.program);
    aim(gl, depth, standpoint);
    light(depth, standpoint.star, false);
    drawParts(depth, seconds);
    gl.colorMask(true, true, true, true);
    gl.depthFunc(gl.LEQUAL);
    gl.useProgram(pass.program);
    aim(gl, pass, standpoint);
    light(pass, standpoint.star, false);
    const lamp = lampOf(seconds);
    gl.uniform3fv(place(pass, 'lampAt'), lamp.at);
    gl.uniform3fv(place(pass, 'lampWay'), lamp.way);
    gl.uniform1f(place(pass, 'lampPower'), lamp.power);
    // The edge of a shadow is .06 wide, in a map that is twice REACH wide.
    gl.uniform1f(place(pass, 'shadowReach'), .06/(2*reach));
    for (const [unit, name, image] of [[0, 'painting', painting], [1, 'grain', grain], [5, 'shadowMap', shadow.image]]) {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D, image);
      gl.uniform1i(place(pass, name), unit);
    }
    drawParts(pass, seconds);
    gl.depthFunc(gl.LESS);
    gl.disable(gl.DEPTH_TEST);
    const shown = sunInHole(standpoint);
    if (shown) {
      gl.useProgram(glare.program);
      aim(gl, glare, standpoint);
      gl.uniform3fv(place(glare, 'way'), home);
      // The eye had grown used to the dark: the first light is the strongest.
      gl.uniform1f(place(glare, 'strength'), shown*(1+1.6*(1-shown)));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.BLEND);
    }
    gl.activeTexture(gl.TEXTURE0);
  }
  return { expose, draw };
}
