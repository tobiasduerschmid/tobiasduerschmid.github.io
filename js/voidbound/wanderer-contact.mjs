import { filmDetail } from './film-detail.mjs';

// Leave enough of the adjacent tile in the depth picture for the widest
// pair of taps. Otherwise a vertical seam would move over the hull.
// Stay odd like the one-texel base guard, so the same 2 × 2 fragments
// share derivatives if the adaptive camera drops the extra shading.
export const contactBorder = 21;

export const hullContact = `
${filmDetail}
#ifdef FILM_DETAIL
// Opposite horizons cancel on an inclined plate. In the corner beneath a
// flange, more of the sky disappears on one side than opens on the other.
// Depth here is 1 - near / distance. Ratios remove each camera's near plane.
vec4 nearbyPlate(highp sampler2D depth, sampler2D image, vec2 at, float centre, float reach) {
  float rise = (1.-textureLod(depth,at,0.).x-centre)/centre;
  float close = 1.-smoothstep(.025,.12,abs(rise));
  // The opposite face can return light as well as block it. Bright
  // windows tint their reveals and blue drive light catches on the rims.
  vec3 other = textureLod(image,at,0.).rgb;
  float bright = smoothstep(.49,.90,max(max(other.r,other.g),other.b));
  return close*vec4(other*other*bright,rise*inversesqrt(rise*rise+reach*reach));
}

vec3 contactShade(vec4 colour, highp sampler2D depth, sampler2D image, vec2 at) {
  float centre = 1.-textureLod(depth,at,0.).x;
  if (centre < .00001) return colour.rgb;
  vec2 size = vec2(textureSize(depth,0));
  float radius = clamp(size.x/3840.,.65,2.);
  // Keep the same directions from frame to frame. The extra pairs in an
  // offscreen exposure fill in the gaps without a screen-space noise mask.
  const vec2 offsets[8] = vec2[](vec2(2.,0.),vec2(0.,3.),vec2(4.,4.),vec2(-6.,6.),
                                vec2(1.,2.),vec2(-3.,1.),vec2(-2.,5.),vec2(9.,3.));
  int count = filmDetail() > 1. ? 8 : 4;
  float shade_ = 0.;
  vec3 spill = vec3(0.);
  for (int i=0; i<count; ++i) {
    vec2 step_ = round(offsets[i]*radius);
    float reach = length(step_)/size.x;
    vec2 delta = step_/size;
    vec4 pair = nearbyPlate(depth,image,at+delta,centre,reach)+nearbyPlate(depth,image,at-delta,centre,reach);
    shade_ += max(0.,pair.w-.11);
    spill += pair.rgb;
  }
  float reflected = 1.-smoothstep(.28,.80,max(colour.r,max(colour.g,colour.b)));
  return colour.rgb*(1.-reflected*min(.54,.63*shade_/float(count))) + .135*colour.a*reflected*spill/float(count);
}
#endif
`;
