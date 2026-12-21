import { sunlight } from './ship-light.mjs';
import { orbitalSun, rescueSun, riftSource } from './scene-sun.mjs';
import { hullFrame } from './wanderer-frame.mjs';
import { jumpTravel } from './flight-time.mjs';

// Ship, breach, and ejected parts share one physical coordinate system.
// Both camera and residual motion are continuous through the failed burn.
export const jumpCamera = `
${hullFrame}
${riftSource}
${jumpTravel}
vec3 jumpLocalEye(vec3 st, float t) {
  float impact = max(t-6.,0.);
  float recoil = impact*exp(-impact*2.6);
  float bank = -.058+.026*t+recoil*1.8;
  // Ease out of the approach on ignition. Translate the rigid frame
  // along the vanishing ray, so depth alone shortens the hull and jets.
  vec3 course = vec3((riftCenter-vec2(836.,470.5))*vec2(1.,-1.)/1470.,1.);
  float approach = jumpApproach(t);
  vec3 heading = vec3(.57-.019*approach, .132+.001*approach, 1.);
  vec3 axis = normalize(mix(heading,course,smoothstep(6.,8.7,t)));
  vec3 lateral = normalize(cross(vec3(0.,1.,0.),axis));
  vec3 vertical = cross(axis,lateral);
  vec2 v = mat2(cos(bank),sin(bank),-sin(bank),cos(bank))*vec2(st.z,-st.y);
  vec3 stern = vec3(-243.,25.,804.)+vec3(8.,-3.,-29.)*approach+course*jumpDistance(t);
  return stern+axis*st.x+lateral*v.x+vertical*(v.y+20.*recoil);
}
vec3 jumpEye(vec3 st, float t) {
  return jumpLocalEye(keelSpace(st),t);
}
vec4 jumpClip(vec3 e) {
  return vec4(e.xy*1470./vec2(836.,470.5),e.z-510.,e.z);
}
`;

// Fly the camera out of the dock and circle the very same ship. Project the
// livery in the original dock camera before changing the viewing transform.
export const cruiseVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 station;
layout(location=1) in float finish;
layout(location=2) in vec2 detail;
out vec3 eye;
out vec3 world;
out vec2 local;
out vec3 paintUV;
flat out float material;
uniform float time;
uniform float phase;

mat2 rotate(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
const vec2 center = vec2(836.,470.5);
${jumpCamera}
${sunlight}
${orbitalSun}
${rescueSun}

vec3 camera(vec3 st) {
  if (phase==3.) {
    vec3 rel = dockSpace(st)-dockSpace(vec3(875.,386.,83.));
    rel.xz = rotate(-.087)*rel.xz;
    rel.yz = rotate(-.057)*rel.yz;
    return rel+vec3(-132.,51.,896.);
  }
  if (phase > 1.5) return jumpEye(st,time);
  vec3 p = dockSpace(st)-vec3(0.,117.,1842.);
  // Earth Control watches from slightly above the stern. Ease along the
  // hull without leaving orbit or entering the later jump camera.
  if (phase < 0.) {
    float t = atan(time*.091);
    p.xz = rotate(.33-.17*t)*p.xz;
    p.yz = rotate(-.23+.12*t)*p.yz;
    p.xy = rotate(.064+.04*t)*p.xy;
    return p+vec3(-18.+100.*t,63.+39.*t,2110.-202.*t);
  }
  float clock = time/8.4;
  if (clock > 1.) clock = 1. + .32*atan((clock-1.)/.32);
  float t = phase>.5 ? clock*(.45+.55*clock) : .5-.5*cos(time*.22);
  float rise = phase>.5 ? .5+.5*t : .5+.5*sin(time*.186);
  // A closer three-quarter view keeps the three engine bells distinct
  // and lets the upper deck run almost level out to the bow.
  p.xz = rotate(mix(.108,-.028,t))*p.xz;
  p.yz = rotate(-.014+.058*rise)*p.yz;
  p.xy = rotate(.13+.027*t)*p.xy;
  float away = phase*(t-.44);
  return p+vec3(68.-61.*t+107.*away,100.+19.*rise+19.*away,1640.+63.*t+343.*away);
}

void main() {
  world = dockSpace(station);
  paintUV = vec3(.5*(world.xy*1480./center+world.z),world.z);
  eye = camera(station);
  float f = phase==3. ? 1580. : phase>1.5 ? 1470. : 2090.;
  vec2 screen = eye.xy*f;
  if (finish >= 10. && finish < 14.) {
    // The projection of a straight ion stream aims at the vanishing point
    // of its own engine. Perspective separates the three axes in a chase.
    vec3 ahead = camera(station+vec3(45.,0.,0.));
    vec2 axis = normalize(ahead.xy/ahead.z-eye.xy/eye.z);
    screen += mat2(axis,vec2(-axis.y,axis.x))*detail*f;
  }
  gl_Position = vec4(screen/center,eye.z-(phase>1.5 ? 510. : 1560.),eye.z);
  vec2 source = phase==3. ? planetSun(3.,time)*center/vec2(800.,450.)-center :
                ((phase==2. ? riftCenter : orbitSun(time,phase < 0. ? 1. : 0.))-center)*vec2(1.,-1.);
  illuminate(eye-camera(vec3(966.,370.,0.)),vec3(source,f));
  local = detail;
  material = finish;
}`;
