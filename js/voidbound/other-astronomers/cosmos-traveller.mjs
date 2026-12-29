// Every neutrino in the flight has the same light profile. Its pulse is
// a tracking cue, with no claim about a physical glow, radius or frequency.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { curve } from './cosmos-path.mjs';
import { ease } from './sea.mjs';

// Both the swarm and the tracking shot use distance on this clock. After
// the last collision, the film accelerates gradually into free flight.
export function flight(since) {
  const t = Math.max(0,since);
  return { free:ease(0,1.35,t), flown:9*t*t/(t+1.7), speed:9*(1-(1.7/(t+1.7))**2) };
}

// Streak coordinates and length are in units of the projected radius.
// The light travels along the same projected velocity as the particle.
export const trail = `
  out vec3 streak;
  out vec2 direction;
  out float phase, power;
  uniform float since;
  void trace(inout vec4 eye, float radius, vec2 velocity, float exposure) {
    float rate=length(velocity), tail=min(-eye.z*.47, rate*exposure);
    // A foreground speck sweeps across more of the frame in a single
    // exposure. Let it run out of focus as it passes close to the lens.
    // Follow the last traveller into the tracking shot at full exposure.
    float crossing=.5*projectionMatrix[1][1]*rate/(-eye.z);
    float blur=(1.-smoothstep(0.,.82,since))*crossing/6.3;
    power*=inversesqrt(1.+blur*blur*blur*blur);
    direction=rate>1e-5 ? velocity/rate : vec2(1.,0.);
    float x=mix(-tail-radius,radius,uv.x), y=position.y*radius;
    eye.xy+=direction*x+vec2(-direction.y,direction.x)*y;
    streak=vec3(x,y,tail)/radius;
    gl_Position=projectionMatrix*eye;
  }`;

// The two folds of light are visible on every nearby particle. As the
// image shrinks to a pinpoint their light merges into one cool glint.
export const neutrino = `
  in vec3 streak;
  in vec2 direction;
  in float phase, power;
  uniform float motion, since;
  out vec4 colour;
  float bell(float x) { return exp(-x*x); }
  // Keep the integrated light of a fast crossing. A Gaussian broadened
  // along the flight axis has the variance of a uniform shutter interval
  // plus that of the original spot. Its area stays constant as it widens.
  float spot(vec2 p, float width, float variance) {
    float along = inversesqrt(width*width + 2.*variance);
    return bell(p.x*along)*bell(p.y/width)*(width*along);
  }
  void main() {
    float pixel=length(dFdx(streak.xy));
    // The survivor comes to rest in the moving frame of the tracking shot.
    float sweep=.101*streak.z;
    float travel=sweep*inversesqrt(1.+sweep*sweep/(1.42*1.42))*(1.-smoothstep(0.,.82,since));
    float variance=travel*travel/12.;
    vec2 centre=streak.xy+vec2(.5*travel,0.);
    float gather=inversesqrt(1.+variance*6.);
    float r=length(centre*vec2(gather,1.));
    float t=phase*6.2831853, pulse=.5+.5*cos(t), age=fract(phase);
    float taper=smoothstep(-streak.z-.01,0.,streak.x)*smoothstep(0.,.29,-streak.x);
    float thin=sqrt(.004+.16*pixel*pixel);
    vec3 light=vec3(.08,.39,.72)*taper*bell(streak.y/thin)*(.063/thin);
    float shade=0.;
    if (r<1.) {
      float spread=.096+.032*pulse*motion;
      float width=sqrt(spread*spread+.17*pixel*pixel);
      vec3 head=vec3(3.,4.,4.5)*spot(centre,width,variance)*spread*spread/(width*width);
      head+=vec3(.06,.48,1.35)*spot(centre,spread*1.87,variance);
      head+=vec3(.04,.10,.22)*spot(centre,.41,variance);
      float clear=gather*(1.-smoothstep(.06,.30,pixel));
      if (clear>0.) {
        vec2 q=mat2(direction,vec2(-direction.y,direction.x))*vec2(centre.x*gather,centre.y);
        float angle=.5+.84*sin(.19*t), s=sin(angle), c=cos(angle);
        vec2 p=mat2(c,s,-s,c)*q;
        p.y+=.38*p.x*p.x*sin(t*.32);
        float d=length(p*vec2(.91,1.25)), front=.15+.61*age;
        float band=.027+.032*age+.28*pixel;
        float wave=bell((d-front)/band)*.035/band+.27*bell((d-front+.07)/.119);
        vec2 axis=vec2(sin(d*4.+t*.24),cos(d*4.+t*.24));
        float fold=dot(axis,p)/max(.06,length(p)), crest=pow(abs(fold),3.);
        vec3 tint=mix(vec3(.27,.25,1.4),vec3(.02,1.,1.),smoothstep(-.4,.4,fold));
        head+=clear*tint*((.08+.80*crest)*wave*(1.-pulse)*motion
          +(.31+.29*motion*pulse)*crest*crest*bell((d-.29)/.19));
        float offset=dot(p,vec2(axis.y,-axis.x)), fine=.009+.46*pixel*(1.+3.*d);
        float silk=bell(offset/fine)+.52*bell((offset+.041)/fine);
        head+=clear*mix(tint,vec3(1.),.42)*(.008/fine)*silk*bell((d-.28)/.18);
      }
      // Let a fast pass keep its colour through the shoulder of the tone
      // curve. It should not flare up as more pixels leave saturation.
      float rollOff=inversesqrt(1.+variance*13.);
      light+=head*rollOff*(1.-smoothstep(.77,1.,r));
      shade=.78*gather*bell(pow(r/.565,2.));
    }
    colour=vec4(light*power,shade*min(1.,power));
  }`;

// The camera changes reference frame only once the very last peer has gone.
// Carry the actual position, projected velocity, tail, phase and diameter of
// the surviving instance into the close pass. The blend also has a velocity.
export const followLast = `
  uniform float release, gain, trailTime;
  uniform vec3 target;
  uniform vec2 velocity;
  void follow(inout vec4 eye, inout float radius, inout vec2 axis, inout float exposure) {
    if (since <= 0.) return;
    vec2 rate = axis/(-eye.z);
    float carry = exp(-since/.16);
    vec2 incoming = eye.xy/(-eye.z) + .16*(1.-carry)*rate;
    vec2 outgoing = target.xy/(-target.z);
    float t = min(since/.82, 1.), blend = t*t*(3.-2.*t);
    float depth = mix(-eye.z,-target.z,blend);
    vec2 tracking = mix(rate*carry,velocity,blend) + 6.*t*(1.-t)/.82*(outgoing-incoming);
    radius = depth*mix(radius/(-eye.z), release, blend);
    eye = vec4(depth*mix(incoming,outgoing,blend),-depth,1.);
    axis = depth*tracking;
    power = mix(power,gain,blend);
    exposure = mix(exposure,trailTime,blend);
  }`;

// Framing offsets in picture heights along the free flight after isolation.
export function soloCamera(cue, contact) {
  const marks = [6.15,6.4,8.22,9.13,10.13,11.56,12.15,13.04,13.48].map(t => flight(t).flown);
  const x = curve(marks,[.34,.32,-.18,.04,.39,-.12,-.18,.12,.10]);
  const y = curve(marks,[.085,.085,.02,.095,-.11,.01,.10,-.09,.04]);
  const target = new T.Vector3(), velocity = new T.Vector2(), point = new T.Vector3();
  const before = new T.Vector2(), after = new T.Vector2(), step = 1/480;
  const uniforms = { target:{value:target}, velocity:{value:velocity}, since:{value:0}, release:{value:0}, gain:{value:0}, trailTime:{value:.106} };
  const freeFlight = time => ease(0,.47,contact.time-time);

  // Blend the image coordinates before restoring depth. The approaching
  // glass starts many metres behind the particle and would pull its path
  // sharply sideways if we blended the two positions in 3D.
  function projected(time, high, out) {
    const flown = flight(time-cue.free).flown, reach = freeFlight(time);
    out.set(x(flown)*high, y(flown)*high);
    if (reach === 1) return 1.3;
    contact.inView(time,point);
    const distance = -point.z;
    out.x = T.MathUtils.lerp(point.x/distance,out.x,reach);
    out.y = T.MathUtils.lerp(point.y/distance,out.y,reach);
    return Math.min(1.3,distance*(1-.34*reach));
  }

  function follow(camera, time) {
    const since = uniforms.since.value = time-cue.gone;
    const left = contact.time-time;
    if (since<=0 || left<=0) return;
    const high = 2/camera.projectionMatrix.elements[5];
    const depth = projected(time, high, before);
    target.set(before.x*depth,before.y*depth,-depth);
    // The shutter follows the camera turn and the change of course, even
    // when a single frame is drawn in isolation. Shorten it near the glass.
    projected(time-step, high, before);
    projected(time+step, high, after);
    velocity.subVectors(after,before).multiplyScalar(.5/step);
    uniforms.trailTime.value = T.MathUtils.lerp(.018,.106,freeFlight(time));
    uniforms.release.value = (.064/1.3)*(.58+.42*ease(0,.16,left));
    uniforms.gain.value = ease(0,.034,left)*1.18;
  }
  return { uniforms, follow };
}
