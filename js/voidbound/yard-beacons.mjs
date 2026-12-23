import { yardSpace } from './yard-space.mjs';

// Every optical halo is attached to a modeled lamp, including those on
// the moving lifts. Test against opaque geometry before adding the halo.
export const beaconVertex = `#version 300 es
precision highp float;
layout(location=1) in vec4 anchor;
layout(location=2) in vec2 light;
uniform float time;
out vec2 q;
flat out vec3 tint;
${yardSpace}
void main() {
  const vec2 corners[] = vec2[6](vec2(-1),vec2(1,-1),vec2(1),vec2(-1),vec2(1),vec2(-1,1));
  vec3 point = moveCrane(anchor.xyz,light.y,time);
  gl_Position = yardClip(point,time);
  float radius = anchor.w;
  q = corners[gl_VertexID]*vec2(1.9,1.);
  gl_Position.xy += 11.*q*radius/dockCenter;
  gl_Position.z -= .0031*radius;
  float gate = .7+.29*cos(time*2.16-point.x*.013);
  tint = light.x==6. ? vec3(.092,.56,1.47)*gate :
         light.x==5. ? vec3(1.27,.57,.14)*gate : vec3(1.22,.72,.28);
  tint *= (smoothstep(.52,1.73,radius)+.16)*(.81+.24*cos(point.x*.37));
}`;

export const beaconFragment = `#version 300 es
precision highp float;
in vec2 q;
flat in vec3 tint;
out vec4 color;
void main() {
  float d = dot(q,q);
  float bloom = .91*exp2(-187.*d)+.32*exp2(-24.*d)+.096*exp2(-4.8*d);
  float streak = .31*exp2(-abs(q.y)*42.-2.*abs(q.x));
  color = vec4(tint*(bloom+streak),0.);
}`;
