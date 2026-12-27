import { clipping, head } from './library-valley-light.mjs';

// The stars over the library. There is no air, so they never twinkle, and they stand still while the camera moves.

const many = 9000;
/** Evenly scattered over the upper half of the sky and a little below the horizon: the way to each star, and how bright it is, 0 to 1. Always the same ones. */
function scattered() {
  let seed = 20261226;
  const next = () => { seed = (seed*1664525+1013904223)>>>0; return seed/4294967296; };
  return new Float32Array(Array.from({ length:many }, () => {
    const up = -.15+1.15*next(), around = 2*Math.PI*next(), flat = Math.sqrt(1-Math.min(1, up*up));
    return [flat*Math.cos(around), up, flat*Math.sin(around), next()**5, next()];
  }).flat());
}
const skyVertex = `${head}
layout(location=0) in vec4 star;
layout(location=1) in float tint;
${clipping}
uniform float pixel; // the size of a pixel of a film 1920 wide
flat out vec3 light;
out float spread;
void main() {
  gl_Position=clipped(eye+100.*star.xyz);
  gl_Position.z=gl_Position.w*.999999;
  float wide=(1.15+1.05*star.w)*pixel;
  gl_PointSize=ceil(5.*wide);
  spread=gl_PointSize/wide;
  light=(.13+.87*star.w)*(tint < .33 ? vec3(1.) : tint < .66 ? vec3(1.,.88,.72) : vec3(.78,.89,1.));
}`;
const skyFragment = `${head}
flat in vec3 light;
in float spread;
out vec4 color;
void main() { vec2 q=(gl_PointCoord-.5)*spread; color=vec4(light*exp2(-dot(q,q)*1.6),1.); }`;

export function createSky(gl, store, programs, tell) {
  const pass = programs.ask(skyFragment, skyVertex), array = store.array();
  gl.bindVertexArray(array);
  store.buffer(gl.ARRAY_BUFFER, scattered());
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
  gl.bindVertexArray(null);
  return {
    pass,
    /** Adds them wherever nothing else stands. The camera has been told. */
    draw(width) {
      tell.numbers(pass, { pixel:width/1920 });
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      gl.bindVertexArray(array);
      gl.drawArrays(gl.POINTS, 0, many);
      gl.bindVertexArray(null);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
  };
}
