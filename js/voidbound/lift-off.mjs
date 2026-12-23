import { yardSpace } from './yard-space.mjs';
import { hullFrame } from './wanderer-frame.mjs';
import { dustBlows } from './launch.mjs';

// Five lift jets, in the coordinates of the hull drawings. They stand on the
// near side of the keel, where the hull does not hide them from the crane.
const keel = [[566,464,45],[700,460,45],[907,427,40],[1040,411,40],[1146,398,35]];
export const liftNozzles = `const vec3 nozzles[${keel.length}] = vec3[](${keel.map(at => `vec3(${at.map(v => v+'.')})`).join(',')});`;
const lifters = `
${hullFrame}
${liftNozzles}
// In the berth, y down. She rises from there.
vec3 mooredNozzle(int i) {
  return dockSpace(nozzles[i])*vec3(1.,-1.,-1.)*surveyScale+vec3(0.,0.,dockFocal);
}
float jetHeight() { return (takeoff.climb+takeoff.gain)*surveyScale; }
`;

/** The light of the lift jets on soil and stones: one pool each, wider and weaker as she climbs. */
export const jetLight = `
${lifters}
vec3 jetsOn(vec3 point, vec3 n) {
  if (takeoff.jets <= 0.) return vec3(0.);
  float width = 30.+.42*jetHeight();
  float sum = 0.;
  for (int i=0;i<nozzles.length();i++) {
    vec3 way = mooredNozzle(i)-vec3(0.,jetHeight(),0.)-point;
    vec2 d = way.xz/width;
    sum += exp2(-2.*dot(d,d))*max(0.,dot(n,normalize(way)));
  }
  return vec3(.5,.7,1.)*sum*takeoff.jets*1.15*pow(30./width,1.35);
}`;

const jetVertex = `#version 300 es
precision highp float;
out vec2 q;
${yardSpace}
${lifters}
uniform float time;
const float reach = 62.;
void main() {
  const vec2 corners[6] = vec2[6](vec2(-1),vec2(1,-1),vec2(1),vec2(-1),vec2(1),vec2(-1,1));
  q = corners[gl_VertexID]*reach;
  gl_Position = yardClip(mooredNozzle(gl_InstanceID)-vec3(0.,jetHeight(),0.),time);
  gl_Position.y += (takeoff.tilt-takeoff.trim)/dockCenter.y*gl_Position.w;
  gl_Position.xy += q/dockCenter*gl_Position.w;
}`;
// Gas spreads at once in a vacuum. Close to the bell it is short and hot,
// below that only a wide fan remains, too thin to hide anything.
const jetFragment = `#version 300 es
precision highp float;
in vec2 q;
out vec4 color;
uniform float time;
${yardSpace}
void main() {
  float down = -q.y;
  if (down < -2.) discard;
  float d = max(0.,down);
  float throat = exp2(-q.x*q.x/3.2-d*d/22.)*smoothstep(-2.,.6,down);
  float angle = q.x/(5.+d);
  float fan = exp2(-3.2*angle*angle)*5./(5.+d)*(1.-smoothstep(20.,62.,length(q)));
  color = vec4((vec3(.72,.88,1.)*throat*1.15+vec3(.32,.55,1.)*fan*.13)*takeoff.jets,0.);
}`;

// Grains fly on parabolas. Nothing holds them up and nothing makes them billow.
const grains = 7000;
const [starts, blowing, thins, ends] = dustBlows.map(s => s.toFixed(2));
const dustVertex = `#version 300 es
precision highp float;
uniform float time;
out vec2 q;
flat out vec3 tint;
${yardSpace}
${lifters}
float random(float n) { return fract(sin(n*12.9898)*43758.5453); }
// The plain around the dock, in station units below the lens.
const float ground = 199.;
// Lunar gravity, sped up. At true speed the flat arcs would outlast the shot.
const float gravity = 90.;
vec3 place(vec3 from, vec3 speed, float age) { return from+speed*age+vec3(0.,.5*gravity*age*age,0.); }
void main() {
  const vec2 corners[6] = vec2[6](vec2(-1),vec2(1,-1),vec2(1),vec2(-1),vec2(1),vec2(-1,1));
  float id = float(gl_InstanceID);
  float s = takeoff.clock;
  float slope = .02+.13*pow(random(id+.7),2.);
  float speed = 260.+420.*random(id+3.1);
  float life = 2.*speed*slope/gravity;
  float cycle = life+.25*random(id+8.3);
  float clock = s/cycle+random(id+1.9);
  float age = fract(clock)*cycle;
  float born = s-age;
  float seed = id+floor(clock)*17.31;
  int source = int(floor(float(nozzles.length())*random(seed+2.2)));
  // The gas arrives thinner the higher she is. Soon it lifts nothing more.
  float blow = smoothstep(${starts},${blowing},born)*(1.-smoothstep(${thins},${ends},born));
  vec3 foot = mooredNozzle(source);
  float angle = 6.2831853*random(seed+5.7);
  vec2 outward = vec2(cos(angle),sin(angle));
  vec3 from = vec3(foot.x,ground,foot.z)+vec3(outward.x,0.,outward.y)*(14.+26.*random(seed+6.1));
  vec3 v = speed*vec3(outward.x,-slope,outward.y);
  // Half a film exposure on each side makes a short streak.
  vec4 a = yardClip(place(from,v,max(0.,age-.01)),time), b = yardClip(place(from,v,min(age+.01,life)),time);
  vec2 along = (b.xy/b.w-a.xy/a.w)*dockCenter;
  vec2 dir = normalize(along+vec2(.0001,0.)), side = vec2(-dir.y,dir.x);
  // Most of it is too fine to see as grains and reads as a thin flat sheet.
  bool sheet = random(id+4.4)<.6;
  float width = sheet ? 3.+9.*age/life : .45+.4*random(id+9.4);
  q = corners[gl_VertexID];
  vec4 mid = .5*(a+b);
  mid.xy += (dir*(.5*length(along)+width*(sheet ? 2.4 : 1.))*q.x+side*width*q.y)/dockCenter*mid.w;
  bool visible = age<life && blow>.004 && min(a.w,b.w)>.32;
  gl_Position = visible ? mid : vec4(2.,2.,2.,1.);
  float near = exp2(-speed*age/70.);
  float fade = blow*(1.-smoothstep(.6,1.,age/life))*smoothstep(0.,.1,age/life);
  tint = (vec3(1.,.93,.82)*.2+vec3(.5,.7,1.)*.55*near)*fade*(sheet ? .075 : .75);
}`;
const dustFragment = `#version 300 es
precision highp float;
in vec2 q;
flat in vec3 tint;
out vec4 color;
void main() { color = vec4(tint*exp2(-3.4*dot(q,q)),0.); }`;

/** Draws into the dock after all solid parts, against their depth. */
export function createLiftOff(gl, compile) {
  const dust = compile(gl,dustFragment,dustVertex);
  const jets = compile(gl,jetFragment,jetVertex);
  if (!dust || !jets) throw new Error('Lift-off shader unavailable');
  const empty = gl.createVertexArray();
  return seconds => {
    gl.bindVertexArray(empty);
    for (const [pass,count] of [[dust,grains],[jets,keel.length]]) {
      gl.useProgram(pass.program);
      gl.uniform1f(pass.uniforms.time,seconds);
      gl.drawArraysInstanced(gl.TRIANGLES,0,6,count);
    }
    gl.bindVertexArray(null);
  };
}
