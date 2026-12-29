// How one sees into a plate of glass, as formulas for shaders. A plate is a box around its own origin with the half sizes HALF, in metres; its large faces look along z.
/** Fused silica in air. */
export const inAir = 1.46;

/** Where a point inside the glass seems to be. Light leaves the glass at another angle than it had in it, so a point stands higher than it is, and points at different depths move against each other. */
export const seenThroughGlass = `
uniform vec3 eye,halfOf;
uniform float ior;
// An eye inside the glass looks through a flat window at its own height, so nothing jumps when it dives in. X, Y where the way from the eye to P meets the face, Z the tangent of the angle outside.
vec3 meetsFace(vec3 p,vec3 from) {
  vec2 aside=p.xy-from.xy; float l=max(1e-7,length(aside)), side=from.z < 0. ? -1. : 1., face=min(halfOf.z,abs(from.z)-1e-6), above=abs(from.z)-face, under=max(0.,face-side*p.z), nn=ior*ior, t=l/(above+under/ior);
  // Snell's law, solved by Newton. The function is nearly straight, three steps are exact to a thousandth of a pixel.
  float s=nn+(nn-1.)*t*t; t-=(above*t+under*t/sqrt(s)-l)/(above+under*nn/(s*sqrt(s)));
  s=nn+(nn-1.)*t*t; t-=(above*t+under*t/sqrt(s)-l)/(above+under*nn/(s*sqrt(s)));
  s=nn+(nn-1.)*t*t; t-=(above*t+under*t/sqrt(s)-l)/(above+under*nn/(s*sqrt(s)));
  return vec3(from.xy+aside/l*above*t,t);
}`;

/** A lens like that of a real camera: how large the picture of a point gets that is not in focus. OPENING is the width of its aperture in metres, FOCUS the distance that is sharp, PIXELS one metre in the distance of one metre. */
export const circleOfConfusion = `
uniform float opening,focus,pixels;
float confusion(float far) { return .5*opening*pixels*(far-focus)/(max(far,1e-4)*focus); }`;

/** The part of light that glass throws back, for a ray that comes from outside with the cosine C. */
export const fresnel = `
float mirrored(float c,float n) { float g=sqrt(max(0.,n*n-1.+c*c)), a=(g-c)/(g+c), b=(c*(g+c)-1.)/(c*(g-c)+1.); return .5*a*a*(1.+b*b); }`;

/** Reflection at the water boundary, then the sum of the successive returns
 *  from a partially reflective backing. A clear window has no backing. */
export const wetGlass = `
${fresnel}
float wetReflection(float cosine, float index, float backing) {
  float f=mirrored(clamp(abs(cosine),0.,1.),index/1.333);
  return f+backing*(1.-f)*(1.-f)/(1.-backing*f);
}`;
