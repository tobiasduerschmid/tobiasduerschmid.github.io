// Reconstruct a local view-space surface from the resolved float depth.
// The set supplies its painted environment for missing and off-screen light.
// This pass only adds light from objects actually hit in the moving picture.
import * as T from '/three/three.module.js';
import { canvas, finiteLight, pass } from '/js/light-pass.mjs';

const rays = `
  ${finiteLight}
  in vec2 at;
  out vec4 result;
  uniform highp sampler2D depth;
  uniform sampler2D radiance;
  uniform mat4 camera, inverseCamera;
  uniform vec3 sun;
  uniform vec2 texel;
  uniform float contact, farPlane;
  vec3 pointAt(vec2 uv) {
    vec4 p = inverseCamera * vec4(uv*2.-1., textureLod(depth,uv,0.).r*2.-1., 1.);
    return p.xyz / p.w;
  }
  vec2 project(vec3 p) {
    vec4 q = camera * vec4(p,1.);
    return .5+.5*q.xy/q.w;
  }
  vec3 slope(vec3 p,vec2 d) {
    vec3 a = pointAt(at+d)-p, b = p-pointAt(at-d);
    return abs(a.z)<abs(b.z) ? a : b;
  }
  // March with short steps near the origin. An interval must cross the
  // visible side of an object. Refine that interval before looking up light.
  float trace(vec3 p,vec3 dir,float span,float footprint,int steps,out vec2 hit) {
    float previous=0., gap=-1.;
    for (int i=1; i<=steps; ++i) {
      float s=float(i)/float(steps), travel=span*s*s + 2.*footprint;
      vec3 q=p+dir*travel;
      if (q.z>-.0001) break;
      vec2 uv=project(q);
      if (any(lessThan(uv,texel))||any(greaterThan(uv,1.-texel))) break;
      float separation=pointAt(uv).z-q.z;
      if (separation>0. && gap<=0. && previous>0.) {
        float a=previous, b=travel;
        for(int k=0;k<5;k++) {
          float mid=(a+b)*.5;
          vec3 eye=p+dir*mid;
          if (pointAt(project(eye)).z>eye.z) b=mid;
          else a=mid;
        }
        vec3 h=p+dir*b;
        hit=project(h);
        float error=pointAt(hit).z-h.z;
        vec2 dist=min(hit,1.-hit);
        float confidence=(1.-smoothstep(footprint,footprint*4.+.001*b,abs(error))) *
          smoothstep(.0,.07,min(dist.x,dist.y)) * (1.-smoothstep(.5,1.,b/span));
        return confidence * smoothstep(2.,8.,length((hit-at)/texel));
      }
      previous=travel;
      gap=separation;
    }
    return 0.;
  }
  void main(){
    result=textureLod(radiance,at,0.);
    // The skin, teeth and eyes integrate the actual light sources in their
    // own materials. Don't mirror shirt buttons across a grazing cheek.
    // The signed marker belongs only to this floating-point intermediate.
    if(result.a<0.){result.a=1.;return;}
    vec3 p=pointAt(at);
    if (-p.z>=farPlane*.985 || p.z>=0.) return;
    vec3 dx=slope(p,vec2(texel.x,0.)), dy=slope(p,vec2(0.,texel.y));
    vec3 surface=cross(dx,dy);
    if (dot(surface,surface)<1.e-28) return;
    vec3 n=normalize(surface), v=normalize(-p);
    float cosV=min(1.,dot(n,v));
    if (cosV<=.025) return;
    float footprint=max(-p.z*2.*texel.y/camera[1][1],.000001);
    float confidence=1.-smoothstep(5.,16.,max(length(dx),length(dy))/footprint);
    if (confidence<=0.) return;
    vec3 start=p+n*footprint*1.75;
    vec3 c=max(result.rgb,vec3(0.));
    vec2 hit;
    // Trace toward the key for contacts too small for the scene's shadow map.
    float key=dot(n,sun);
    if (key>0. && contact>0.) {
      float block=trace(start,sun,min(-p.z*.14,.24),footprint,12,hit);
      c*=1.-.14*contact*key*block;
    }
    // Fresnel-weighted, energy conserving. A miss retains the environment
    // specular lobe. Clamp fireflies close to a subpixel emitter.
    vec3 direction=reflect(-v,n);
    float weight=trace(start,direction,min(-p.z*1.2,12.),footprint,28,hit);
    if (weight>0.) {
      vec3 incoming=textureLod(radiance,hit,0.).rgb;
      if (!finiteLight(incoming)) incoming=c;
      incoming=min(incoming,vec3(1.4)+c*2.);
      float fresnel=.018+.19*pow(1.-cosV,5.);
      c=mix(c,incoming,weight*fresnel);
    }
    result.rgb=mix(result.rgb,c,confidence);
  }`;

export function lightRays() {
  const layer = canvas(), sun = new T.Vector3(), toward = new T.Vector3();
  const bounce = pass(rays,{ depth:null,radiance:null,camera:null,inverseCamera:null,
    texel:new T.Vector2(), sun, contact:0, farPlane:1 });
  function cast(renderer,target,radiance,camera,scene) {
    if (!camera.isPerspectiveCamera || !target.depthTexture) return radiance;
    const light = scene.userData.sun;
    const contact = light?.isDirectionalLight && light.intensity>0;
    if (contact) {
      light.getWorldPosition(sun);
      light.target.getWorldPosition(toward);
      sun.sub(toward).transformDirection(camera.matrixWorldInverse);
    }
    layer.setSize(target.width,target.height);
    bounce.draw(renderer,layer,{ depth:target.depthTexture, radiance, contact:Number(!!contact), farPlane:camera.far,
      camera:camera.projectionMatrix, inverseCamera:camera.projectionMatrixInverse, texel:new T.Vector2(1/target.width,1/target.height) });
    return layer.texture;
  }
  return { cast, dispose(){ layer.dispose(); bounce.dispose(); } };
}
