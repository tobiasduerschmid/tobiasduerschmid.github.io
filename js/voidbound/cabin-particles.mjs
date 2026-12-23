import { projection } from './cabin-materials.mjs';

// Dust in the light of a cabin. Each instance is a flake or a sunlit grain.
// A one-axis spin keeps the flakes tumbling continuously between frames, even
// when the narration is paused or sought.
export const particleVertex = `#version 300 es
precision highp float;
uniform float time;
uniform float phase;
out vec2 local;
out vec3 view;
flat out float flake;
flat out vec4 energy;
flat out float radius;
flat out float grain;
${projection}

float rnd(float x) {
  float p = fract(x*.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

vec3 spin(vec3 p,vec3 axis,float angle) {
  float c = cos(angle);
  return p*c + cross(axis,p)*sin(angle) + axis*dot(axis,p)*(1.-c);
}

// Four sides per half of an irregular, flattened octahedron.
vec3 shard(int index) {
  int face = index/3;
  if (index%3 == 0) return vec3(.12,-.11,face<4?.28:-.17);
  int vertex = (face + index%3 - 1)%4;
  if (vertex == 0) return vec3(1.1,.31,0.);
  if (vertex == 1) return vec3(.33,.61,.07);
  if (vertex == 2) return vec3(-1.,-.15,-.06);
  return vec3(-.27,-.59,0.);
}

void main() {
  bool solid = gl_VertexID >= 6;
  float id = float(gl_InstanceID) + (solid ? 213. : 1.);
  float a = rnd(id*1.432);
  float b = rnd(id*5.676);
  float c = rnd(id*9.171);
  float d = rnd(id*.643);
  grain = rnd(id+18.65);
  bool bay = phase == 3.;
  float cycle = 10. + 12.*a;
  float age = fract(b + time/cycle);
  vec3 start = vec3(bay ? 614.+441.*c : 87.+684.*c,bay?574.:564.,430.*d-227.);
  vec3 velocity = vec3(11.*(a-.65),bay?-39.:-18.,5.*(d-.72));
  vec3 eye = lift(start)+velocity*(age*cycle);
  eye.x += 6.4*sin(id+age*5.)+15.*age*age;
  float opacity = sin(3.14159265*age);
  vec3 light = bay ? vec3(1.,.747,.4) : mix(vec3(.23,.94,.96),vec3(1.,.68,.29),c);
  energy = vec4(light, opacity*(.31+.51*grain));
  radius = solid ? .73+2.4*grain : .43+1.41*grain*grain;
  flake = solid ? 1. : 0.;
  if (solid) {
    vec3 axis = normalize(vec3(a-.44,.2+b,c-.46));
    vec3 chip = shard(gl_VertexID-6)*radius;
    vec3 offset = spin(chip,axis,id*.32+(.51+grain*1.3)*time);
    view = eye+offset;
    local = chip.xy;
    gl_Position = project(view);
  } else {
    vec2 corners[6] = vec2[6](vec2(-1),vec2(1,-1),vec2(1),vec2(-1),vec2(1),vec2(-1,1));
    // Grains in front of and behind the plane of focus grow soft.
    radius += abs(eye.z)*.008;
    local = corners[gl_VertexID]*radius*4.;
    view = eye+vec3(local,0.);
    gl_Position = project(view);
  }
}`;

export const particleFragment = `#version 300 es
precision highp float;
uniform vec2 resolution;
uniform float phase;
uniform sampler2D frame;
in vec2 local;
in vec3 view;
flat in float flake;
flat in vec4 energy;
flat in float radius;
flat in float grain;
out vec4 color;

float visibility(vec2 p) {
  if (phase == 3.) {
    float gap = min(p.x-627.,1054.-p.x);
    float beam = (p.x + .42*p.y - 945.) / 146.;
    return smoothstep(0.,87.,gap)*(.22+.78*exp2(-beam*beam))*(1.-smoothstep(426.,522.,p.y));
  }
  float shade = min(p.x - 90.,757.-p.x);
  return smoothstep(0.,83.,shade)*(1.-smoothstep(364.,449.,p.y));
}
void main() {
  vec2 p = vec2(gl_FragCoord.x,resolution.y-gl_FragCoord.y)*1600./resolution.x;
  float visible = visibility(p)*energy.a;
  if (flake > .5) {
    vec3 n = normalize(cross(dFdx(view),dFdy(view)));
    vec3 metal = texture(frame,local*.21+grain).rgb;
    float rim = max(0.,dot(n,normalize(vec3(.6,-.47,-.53))));
    float light = .28+.66*rim+.5*pow(rim,11.);
    vec3 colorant = energy.rgb*light*(metal+.29);
    color = vec4(colorant*visible,visible*.71);
  } else {
    float d = dot(local,local)/(radius*radius);
    float halo = exp2(-d*.42);
    float shine = exp2(-d*1.94);
    float energyConservation = min(1.,1.8/radius);
    const float strength = 1.13;
    vec3 glow = energy.rgb*(shine+.169*halo)*strength*visible*energyConservation;
    color = vec4(glow,0.);
  }
}`;
