import { dockCamera } from './scene-sun.mjs';

// Station units are measured at the far crane. The same conversion applies
// to the ground, the arches and the operator lifts, including depth testing.
export const yardSpace = `
${dockCamera}
const float surveyScale = .56;
vec3 yardLight() { return dockRay()*vec3(1.,-1.,-1.); }
vec3 stationEye(float t) {
  vec3 eye = dockEye(t)*surveyScale;
  return vec3(eye.x,-eye.y,dockFocal-eye.z);
}
vec4 yardClip(vec3 point,float t) {
  vec3 pos = point-stationEye(t);
  float w = -pos.z/dockFocal;
  return shiftLens(vec4(pos.xy/vec2(836.,-470.5),w-1550.*surveyScale/dockFocal,w));
}
vec3 moveCrane(vec3 point, float motion, float t) {
  float w = 1.-point.z/dockFocal;
  if (motion == -2.) {
    float x = 126.*(1.-cos(.284*t));
    float y = .278*x - .000075*x*(x-376.);
    point.xy += w*vec2(x,y);
  }
  if (motion == -3.) point.y -= 45.*(1.-cos(t*.557))*w;
  return point;
}
vec3 lightSpace(vec3 pos) {
  vec3 light = yardLight();
  vec3 across = normalize(cross(light,vec3(0,1,0)));
  vec3 p = pos-vec3(0.,85.,-290.);
  return vec3(dot(p,across),dot(p,cross(across,light)),-dot(p,light))/vec3(1680.,770.,2850.);
}`;

export const yardShadows = `
uniform highp sampler2DShadow shadowMap;
float sunVisibility(vec3 pos,vec3 normal) {
  vec3 p = .5+.5*lightSpace(pos+.78*normal);
  p.z -= .00012;
  vec2 d = .59/vec2(textureSize(shadowMap,0));
  vec2 e = vec2(d.x,-d.y);
  return .25*(texture(shadowMap,p+vec3(d,0.))+texture(shadowMap,p-vec3(d,0.))+
              texture(shadowMap,p+vec3(e,0.))+texture(shadowMap,p-vec3(e,0.)));
}`;
