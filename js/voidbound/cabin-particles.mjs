import { projection } from './cabin-materials.mjs';

// Each instance is either a motion-blurred ember, a flake of torn metal,
// or a sunlit grain. A one-axis spin keeps unpowered fragments tumbling
// continuously between frames, even when the narration is paused or sought.
export const particleVertex = `#version 300 es
precision highp float;
uniform float time;
uniform float phase;
out vec2 local;
out vec3 view;
flat out float flake;
flat out vec4 energy;
flat out float radius;
flat out float stretch;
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
  vec3 eye;
  vec3 velocity = vec3(0.);
  float age;
  grain = rnd(id+18.65);
  if (phase == 2.) {
    // Bursts follow the socket's thermal cycle. Solve constant gravity and
    // linear drag analytically. Each spark inherits the moving nozzle.
    float life = 1.19+.23*a;
    float t = mod(time-.08-.32*b-1.475*floor(c*2.),2.95);
    age = min(t/life,1.);
    float released = time-t;
    vec3 socket = vec3(781.+swing(released),140.,sin(released*1.4)*3.3);
    vec3 speed = vec3(279.*(a-.625),181.*(grain-.21),478.*(d-.53));
    speed.x += 11.27*cos(released*2.21)*exp(-.19*released);
    vec3 terminal = vec3(0.,950.,0.);
    float drag = exp(-.72*t);
    velocity = terminal + (speed-terminal)*drag;
    eye = lift(socket)+terminal*t+(speed-terminal)*(1.-drag)/.72;
    float alpha = smoothstep(.021,.116,t)*(1.-smoothstep(.22,.99,age));
    vec3 heatColor = mix(vec3(1.,.94,.76),vec3(1.,.244,.046),smoothstep(.04,.68,age));
    energy = vec4(heatColor,alpha);
    radius = solid ? 2.+5.6*grain : .6+1.37*grain;
  } else {
    bool bay = phase == 3.;
    float cycle = 10. + 12.*a;
    age = fract(b + time/cycle);
    vec3 start = vec3(bay ? 614.+441.*c : 87.+684.*c,bay?574.:564.,430.*d-227.);
    velocity = vec3(11.*(a-.65),bay?-39.:-18.,5.*(d-.72));
    eye = lift(start)+velocity*(age*cycle);
    eye.x += 6.4*sin(id+age*5.)+15.*age*age;
    float opacity = sin(3.14159265*age);
    vec3 light = bay ? vec3(1.,.747,.4) : mix(vec3(.23,.94,.96),vec3(1.,.68,.29),c);
    energy = vec4(light, opacity*(.31+.51*grain));
    radius = solid ? .73+2.4*grain : .43+1.41*grain*grain;
  }
  flake = solid ? 1. : 0.;
  if (solid) {
    vec3 axis = normalize(vec3(a-.44,.2+b,c-.46));
    vec3 chip = shard(gl_VertexID-6)*radius;
    float angular = phase==2.?7.+11.*grain:.51+grain*1.3;
    vec3 offset = spin(chip,axis,id*.32+angular*time);
    view = eye+offset;
    local = chip.xy;
    gl_Position = project(view);
    stretch = 0.;
  } else {
    vec2 corners[6] = vec2[6](vec2(-1),vec2(1,-1),vec2(1),vec2(-1),vec2(1),vec2(-1,1));
    vec2 projected = velocity.xy-eye.xy*velocity.z/(focal+eye.z);
    vec2 direction = normalize(projected+vec2(.0001));
    stretch = phase==2. ? length(projected)*.019 : 0.;
    float defocus = abs(eye.z)*(phase==2.?.0035:.008);
    radius += defocus;
    local = corners[gl_VertexID]*vec2(radius*4.+.5*stretch,radius*4.);
    vec2 offset = mat2(direction,vec2(-direction.y,direction.x))*local;
    view = eye+vec3(offset,0.);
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
flat in float stretch;
flat in float grain;
out vec4 color;

float visibility(vec2 p) {
  if (phase == 2.) {
    float monitor = 466.-.057*p.x-p.y;
    float sleeve = 1045.-.43*p.y-p.x;
    return smoothstep(0.,9.,min(monitor,sleeve)) * (1.-smoothstep(812.,887.,p.x));
  }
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
    if (phase==2.) colorant += vec3(.61,.18,.04)*energy.a;
    color = vec4(colorant*visible,visible*.71);
  } else {
    vec2 axis = vec2(max(0.,abs(local.x)-.5*stretch),local.y)/radius;
    float d = dot(axis,axis);
    float halo = exp2(-d*.42);
    float shine = exp2(-d*1.94);
    float energyConservation = min(1.,1.8/radius);
    const float strength = 1.13;
    vec3 glow = energy.rgb*(shine+.169*halo)*strength*visible*energyConservation;
    color = vec4(glow,0.);
  }
}`;
