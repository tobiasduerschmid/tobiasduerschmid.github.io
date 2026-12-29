import { noiseShader } from './night-noise.mjs';

// A pair of independent, continuous noises in part coordinates. Average
// out marks below a pixel so that the camera can travel over them.
export const instrumentGrain = `
${noiseShader}
vec2 grit(vec2 p, float pixel) {
  ivec2 tile=ivec2(floor(p));
  vec2 f=fract(p);
  f=f*f*(3.-2.*f);
  vec2 low=mix(chance(tile),chance(tile+ivec2(1,0)),f.x);
  vec2 high=mix(chance(tile+ivec2(0,1)),chance(tile+1),f.x);
  return (mix(low,high,f.y)-.5)*(1.-smoothstep(.55,1.35,pixel));
}
`;
