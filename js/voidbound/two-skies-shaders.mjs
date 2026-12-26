import { skyShader } from './two-skies-heavens.mjs';
import { anchor } from './net-places.mjs';

// What the shaders of the one plate have in common: the camera, the size of a pixel on a slanted
// surface, the hashes, the starlight under the plate and the metal over it.

/** How the camera looks: the place where the axis of its lens meets the picture, under the upper rim of the 900 lines, and its roll. */
export const horizon = 342, tilt = -.012;

export const chanceShader = `
vec4 chance(vec2 p) {
  uvec2 v = uvec2(ivec2(p))*1664525u+1013904223u;
  v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u;
  uvec2 w = v*1664525u+1013904223u; w.x += w.y*1664525u; w.y += w.x*1664525u; w ^= w>>16u;
  return vec4(v>>8u,w>>8u)/16777216.;
}
float value(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(chance(i).x,chance(i+vec2(1.,0.)).x,f.x),mix(chance(i+vec2(0.,1.)).x,chance(i+1.).x,f.x),f.y);
}`;

export const viewShader = `
uniform vec3 eye;
uniform float fine; // the width of a pixel in the picture's units
// Parts are a little stouter the farther away they are, so that one sees them at all.
float stouter(float far) { return .0004+.00035*far; }
uniform float focal; // of the lens, in the picture's units
/** The size of a pixel on the surface with the normal N, measured along U. FOOT is its size at a right angle to the view. */
float widthIn(vec3 u, vec3 n, vec3 way, float foot) {
  float along = dot(way,u), into = dot(way,n);
  return foot*sqrt(1.+along*along/max(1e-5,into*into));
}
/** How much of a pixel WIDE lies between two lines, if its middle is at X. Its rim is soft and reaches into the next one. */
float within(float x, float from, float to, float wide) { return smoothstep(-.7*wide,.7*wide,to-x)-smoothstep(-.7*wide,.7*wide,from-x); }`;

/** Only for a vertex shader. */
export const cameraShader = `
${viewShader}
uniform mat3 look; // right, up and ahead of the camera, in the directions of the plate
uniform float closest; // what is nearer than this is not seen
uniform vec2 axisAt; // where the axis of the lens meets the picture, from its middle, y up
/** The same camera and the same depths as those of the shell in open-shell.mjs. */
uniform float bent; // how strongly the ball is curved, see star-net.mjs, for these lengths
vec4 seenAt(vec3 world) {
  // It was laid out flat from the top of the ball.
  vec2 top_ = vec2(${anchor.map(v => v.toFixed(4)).join(',')}), off = world.xz-top_; float far_ = length(off), a = far_*bent, h = sin(.5*a);
  if (far_ > 1e-4) world = vec3(top_+off*(sin(a)*(1./bent+world.y)/far_),world.y-2.*h*h*(1./bent+world.y)).xzy;
  vec3 p = (world-eye)*look;
  return vec4((focal*p.xy+axisAt*p.z)/vec2(800.,450.),p.z-closest,p.z);
}`;

/** The last lines of a fragment shader whose `lit_` computes light: what the film would show of it. In the end light and what it covers have to come out as if both had been
 *  added as light first: then a thin bright line stays as bright as it is, however little of a pixel it fills. */
export const shownShader = `
uniform float there; // how much of it one sees
void main() {
  lit_();
  vec3 dark = exp(-1.32*color.rgb);
  color = there*vec4(1.-dark,1.-(1.-color.a)*dot(dark,vec3(.3333)));
}`;
/** The same shader, showing what it lights. */
export const showing = fragment => fragment.replace('void main()', 'void lit_()')+(fragment.includes('litAt') ? shownShader.replace('  lit_();', '  lit = litAt(at);\n  lit_();') : shownShader);

export const fireShader = `
uniform float burning; // how much of the starlight comes through the seams
uniform vec4 diagonal; // a girder that leads to the probe: a place on it and its way
uniform float apart_; // how much brighter it is than those beside it
float lit;
float litAt(vec2 at) { vec2 to = at-diagonal.xy; float ahead = dot(to,diagonal.zw), beside = length(to-diagonal.zw*max(0.,ahead)); return burning*mix(1.,.30+1.35*exp(-beside*beside/.7)+.35*exp(-beside*beside/24.),apart_); }
float litAt(vec3 at) { return litAt(at.xz); }
const vec3 fire = vec3(3.3,1.46,.31);`;

/** The scratched metal of clip 1. WIDE is the size of a pixel on it. */
export const alloyShader = `
uniform sampler2D alloy;
float worn(vec2 at, float wide) { return textureLod(alloy,at,log2(max(1.,wide*float(textureSize(alloy,0).x)))).r; }`;

/** The metal over the plate: cold sky from above, fire from below. Needs the pictures `alloy` and `sky`. */
export const metalShader = `
${skyShader}
${fireShader}
${alloyShader}
/** PART is 0 for girders, 1 for clamps and 2 for hubs. OFF is the way to the middle of the nearest seam, in the direction OUT. */
vec3 metal(vec3 p, vec3 way, vec3 n, float part, float off, vec2 out_, float seam, float foot) {
  float wear = worn(p.xz*1.7+p.y*3.,1.7*foot), near = exp(-max(0.,p.y)/.055)*exp(-max(0.,off-seam)/.055);
  vec3 body = (part > 1.5 ? vec3(.30,.31,.34) : part > .5 ? vec3(.34,.30,.25) : vec3(.27,.27,.29))*(.35+1.1*wear);
  vec3 toFire = normalize(vec3(0.,-1.,0.)+vec3(out_.x,0.,out_.y)*clamp((off-seam*.3)*9.,-1.,1.));
  float key = max(0.,dot(n,toFire)*.75+.25);
  vec3 ray = reflect(way,n), mirrored = ray.y > 0. ? skyAt(normalize(vec3(ray.x,ray.y,max(.05,abs(ray.z)))),4.) : fire*.30*near*lit;
  float edge = pow(1.-min(1.,abs(dot(n,way))),4.);
  vec3 rgb = body*(fire*key*near*1.5*lit*min(1.,seam/.014)+(vec3(.055,.120,.300)*(.45+.55*n.y)+vec3(.34,.27,.44)*pow(max(0.,dot(n,normalize(vec3(.10,.45,.85)))),2.))*mix(.12,1.,eyes));
  return rgb+mirrored*mix(.18,.75,edge)*(.4+.6*wear);
}
/** How much of the zigzag between a girder's rails covers a pixel, ALONG it and Y over the plate, all in girders of the size 1. R is the radius of
    a strut, and SIZE that of the pixel in both directions. STRUT says where on a strut that is, from -1 to 1 across it, and in which direction it leans. */
float zigzag(float along, float y, float r, vec2 size, out vec2 strut) {
  const float pace = .118;
  float m = (fract(along/pace)-.5)*pace, off = ((y+.010)/.044-abs(m)*2./pace)*.0273;
  strut = vec2(off/r,-sign(m));
  float cover = within(off,-r,r,length(size*vec2(.4624,.62)));
  return mix(cover,min(1.,73.*r),smoothstep(.035,.075,size.x))*within(y,0.,.034+r-.0026,size.y);
}`;
