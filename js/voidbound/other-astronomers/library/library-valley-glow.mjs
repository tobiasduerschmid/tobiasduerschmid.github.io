import { head } from './library-valley-light.mjs';
import { readAs } from './library-valley-passes.mjs';
import { city } from './library-valley-places.mjs';

// The blue light that the monoliths throw on the floor. Both wide faces of each glow from inside, evenly, so what reaches the floor depends only on where the stones stand. It is worked out once, stone by
// stone, into a map of the floor, and a moment only says how brightly they shine. In the middle of an avenue the floor is dark, because every stone is far away from there.

/** Half the width of the map, how far the light of one stone is followed, in kilometres, and how many points the map has. */
const half = 34, follows = 1.9, size = 1024, thick = .1375;

const vertex = `${head}
layout(location=0) in vec4 stone; // its middle, its width and its height
layout(location=1) in float turn;
out vec2 q;
flat out vec2 large;
void main() {
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; float c=cos(turn), s=sin(turn);
  q=corner*${follows.toFixed(2)}; large=stone.zw;
  gl_Position=vec4((stone.xy+vec2(c*q.x-s*q.y,s*q.x+c*q.y))/${half.toFixed(1)},0.,1.);
}`;
// A face is taken as three upright strips. What a strip throws on a level floor has an exact solution: it depends on how far away the strip is, and on how high it reaches.
const fragment = `${head}
in vec2 q;
flat in vec2 large;
out vec4 color;
float strip(float before,float aside) { float d=before*before+aside*aside+.0012; return before/6.2831853*(1./d-1./(d+large.y*large.y)); }
void main() {
  float before=abs(q.x)-${(thick/2).toFixed(4)};
  if (before < 0.) { color=vec4(0.); return; }
  float third=large.x/3.;
  color=vec4(third*(strip(before,q.y)+strip(before,q.y-third)+strip(before,q.y+third))*smoothstep(${follows.toFixed(2)},.9,length(q)),0.,0.,1.);
}`;

/** For shaders that ask how much of the glow of the stones reaches the floor at a place Q, from 0 to a half right before a face. */
export const glowLook = `
uniform sampler2D floorGlow;
float fromStones(vec2 q) { return texture(floorGlow,q*${(.5/half).toFixed(6)}+.5).x; }`;

export function createFloorGlow(gl, store, programs) {
  const pass = programs.ask(fragment, vertex);
  let map;
  function paint() {
    const array = store.array(), framebuffer = store.framebuffer();
    map = store.texture();
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.texStorage2D(gl.TEXTURE_2D, 1+Math.log2(size), gl.R16F, size, size);
    readAs(gl, gl.TEXTURE_2D, { small:gl.LINEAR_MIPMAP_LINEAR });
    gl.bindVertexArray(array);
    store.buffer(gl.ARRAY_BUFFER, new Float32Array(city.flatMap(({ x, z, wide, tall, aside, turn }) => [x-aside*Math.sin(turn), z+aside*Math.cos(turn), wide, tall, turn])));
    for (const [place, many, from] of [[0, 4, 0], [1, 1, 16]]) { gl.enableVertexAttribArray(place); gl.vertexAttribPointer(place, many, gl.FLOAT, false, 20, from); gl.vertexAttribDivisor(place, 1); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0);
    gl.viewport(0, 0, size, size);
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(pass.program);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, city.length);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  return { jobs:[paint], picture:() => map };
}
