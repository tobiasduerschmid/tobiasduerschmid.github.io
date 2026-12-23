/** Every scene is authored in the pixels of the 3840 by 2160 painting, whatever size it is shown at. */
export const PAINTING = [3840, 2160];

export const HEADER = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec4 uView;      // painting pixels to clip space: scale, then offset
`;

export const FULL_FRAME_VERTEX = `${HEADER}
out vec2 vPoint;         // this fragment's position in the painting
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  vPoint = (corner - uView.zw) / uView.xy;
  gl_Position = vec4(corner, 0., 1.);
}`;

/**
 * Shared by every fragment shader. `painting(p)` takes its mip level from the screen, never from the lookup,
 * so a displaced, folded or branching lookup is exactly as sharp as the still picture and leaves no seams.
 */
export const FRAGMENT_HEADER = `${HEADER}
uniform sampler2D uPainting;
uniform float uTime;
uniform float uPixel;    // the size of one screen pixel, in painting pixels
const vec2 PAINTING = vec2(${PAINTING[0]}., ${PAINTING[1]}.);
const float SHARPNESS = .7;
vec4 sharpRead(sampler2D image, vec2 uv, vec2 pixelsAcross) {
  vec2 step = uPixel * SHARPNESS / pixelsAcross;
  return textureGrad(image, uv, vec2(step.x, 0.), vec2(0., step.y));
}
/* For images without transparency. */
vec3 sharp(sampler2D image, vec2 uv, vec2 pixelsAcross) { return sharpRead(image, uv, pixelsAcross).rgb; }
/* Images with transparency are stored multiplied by it. Every read of one has to pass through here. */
vec4 pureColor(vec4 stored) { return vec4(stored.rgb / max(stored.a, .004), stored.a); }
vec4 sharpWithAlpha(sampler2D image, vec2 uv, vec2 pixelsAcross) { return pureColor(sharpRead(image, uv, pixelsAcross)); }
vec3 painting(vec2 p) { return sharp(uPainting, p / PAINTING, PAINTING); }
/* The painting averaged over about this many of its pixels: the light on a surface without its detail. */
vec3 softPainting(vec2 p, float across) {
  return textureLod(uPainting, p / PAINTING, log2(max(1., across * float(textureSize(uPainting, 0).x) / PAINTING.x))).rgb;
}
/* Images that cover part of the painting. The box is left, top, right, bottom in painting pixels. */
vec2 boxed(vec2 p, vec4 box) { return (p - box.xy) / (box.zw - box.xy); }
vec3 plate(sampler2D image, vec2 p, vec4 box) { return sharp(image, boxed(p, box), box.zw - box.xy); }
vec3 matte(sampler2D image, vec2 p, vec4 box) { return textureLod(image, boxed(p, box), 0.).rgb; }
float within(vec2 p, vec4 box, float feather) {
  vec2 inside = min(p - box.xy, box.zw - p) / feather;
  return clamp(min(inside.x, inside.y), 0., 1.);
}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p) { float n = hash(p); return vec2(n, hash(p + n + 7.7)); }
float noise(vec2 p) {
  vec2 cell = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x), mix(hash(cell + vec2(0, 1)), hash(cell + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float sum = 0., size = .5;
  for (int i = 0; i < 5; i++) { sum += size * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.3; size *= .5; }
  return sum;
}
`;
