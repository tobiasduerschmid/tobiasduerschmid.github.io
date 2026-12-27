// What glass and metal mirror on the way from the deep to the stars. The surroundings are painted beforehand for a few heights;
// for every picture the two nearest are mixed, so nothing jumps and a second that is opened directly mirrors the same.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { pass } from './light-pass.mjs';

const mixing = `
  in vec2 at; out vec4 color; uniform sampler2D low, high_; uniform float share;
  void main(){ color=mix(texelFetch(low,ivec2(gl_FragCoord.xy),0),texelFetch(high_,ivec2(gl_FragCoord.xy),0),share); }`;

/** STOPS: [{ at, paint }], PAINT(painter) gives a target of PMREMGenerator, all of one size. AT is any number that grows on the way. */
export async function createMirrors(renderer, stops, rest) {
  const painter = new T.PMREMGenerator(renderer), painted = [];
  for (const { at, paint } of stops) {
    painted.push({ at, target:paint(painter) });
    await rest();
  }
  const { width, height, texture } = painted[0].target;
  const target = new T.WebGLRenderTarget(width, height, { type:texture.type, format:texture.format, colorSpace:texture.colorSpace, minFilter:T.LinearFilter, magFilter:T.LinearFilter, generateMipmaps:false, depthBuffer:false });
  const mixer = pass(mixing, { low:null, high_:null, share:0 });
  target.texture.mapping = T.CubeUVReflectionMapping;
  target.texture.name = texture.name;
  target.texture.isPMREMTexture = true;
  return {
    texture:target.texture,
    mix(where) {
      const next = Math.max(1, painted.findIndex(({ at }) => at >= where)), last = where >= painted.at(-1).at ? painted.length - 1 : next;
      const [a, b] = [painted[last - 1], painted[last]], before = renderer.getRenderTarget();
      mixer.draw(renderer, target, { low:a.target.texture, high_:b.target.texture, share:T.MathUtils.clamp((where - a.at)/(b.at - a.at), 0, 1) });
      renderer.setRenderTarget(before);
    },
    dispose() { for (const { target:one } of painted) one.dispose(); target.dispose(); mixer.dispose(); painter.dispose(); },
  };
}
