import { openingAudio } from './opening-cues.mjs';
import { skyView } from './night-view.mjs';

// Direct the flashback on Sophia's voice clock so the reaction lands
// when she notices the dimming, independent of time on the title screen.
const [, night, patterns] = openingAudio.lost.starts;
// Cut while both cameras are moving left, holding Sophia's near eye
// in the same area of the frame. Both views stay sharp.
export const closeUpStart = night + 3.43;
export const guideStar = [350,187];
export const wideFocal = 1740;
// The sky stops here, in pixels of the 941 high gate. Everything below is
// landscape, whatever the camera does.
export const skyEnd = 550;
const orbit = patterns + 1.65;
export const memoryPlates = ['ridge', 'night', 'mist', 'stargazing', 'wonder'];

export function progress(start, end, seconds) {
  const t = Math.min(1, Math.max(0, (seconds-start)/(end-start)));
  return t*t*(3-2*t);
}

// Use the same change of angle in the still player.
const hill = { shot:'hill', until:closeUpStart };
export const memoryEnd = orbit;
const eyes = { shot:'eyes', until:orbit-.775 };
export function memoryStill(story) {
  if (story == null || story >= eyes.until) return;
  return story < hill.until ? hill : eyes;
}

export function memoryExposure(story) {
  return story == null ? 0 : 1-progress(orbit-1.55,orbit,story);
}

export const skyMotion = `
vec2 skyTrack(float launch) {
  return vec2(28.,6.)*sin(time*.088) + launch*vec2(179.+22.*sin(time*.18),-3.);
}
`;

export const nightCamera = `
uniform float story;
uniform float time;
uniform vec2 aside;
const vec2 gate = vec2(1672.,941.);
const float night = ${closeUpStart.toFixed(3)};
const float patterns = ${orbit.toFixed(3)};

float approach() { return smoothstep(-1.,night+1.,story); }
float follow() { return smoothstep(night-1.55,patterns+.12,story); }
float matchEye() { return smoothstep(patterns-2.88,patterns-.58,story); }
${skyMotion}
vec2 catchlight() {
  return mix(vec2(758.,218.),vec2(744.,170.)-skyTrack(1.),follow());
}
float closeLens() { return 1.029+.213*follow(); }
vec2 track() { return vec2(183.,-26.)*(.465-smoothstep(-1.,night+1.64,story)) + vec2(0.,-44.); }
// At the telescope the lens moves on rails. A nearby section at depth
// z crosses more of the gate than a distant one. On the face we track
// the far eye instead, landing on the star as the orbit resolves.
const vec2 centre = vec2(836.,470.5);
const vec2 valleyLens = vec2(2.78,2.50);
const vec2 valleyShift = vec2(0.,44.);
float focal(bool near) { return near ? 3650. : ${wideFocal}.; }
vec3 unproject(vec3 p, bool near) {
  return vec3((p.xy-centre)*(1.-p.z/focal(near)),p.z);
}
// Shift the set by a fraction of a pixel, in clip units.
vec4 offset(vec4 clip) { return clip+vec4(aside*clip.w,0.,0.); }
vec4 expose(vec3 p,bool near) {
  float w = 1.-p.z/focal(near);
  float advance = near ? .045*follow() : .17*approach()+.042*smoothstep(night-1.1,night+.36,story);
  float scale = near ? closeLens() : 1.;
  vec2 shift = near ? catchlight()-centre : track();
  vec2 pivot = near ? vec2(836.,248.)-centre : vec2(0.,-140.);
  p.xy -= near ? pivot*(1.-91./focal(true)) : advance*pivot;
  w -= advance;
  vec2 pixel = p.xy*scale + (near ? shift*w : shift);
  return vec4(pixel/vec2(836.,-470.5),w-1.,w);
}
`;

export const memoryShader = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
${nightCamera}
uniform float phase;
${skyView}
float radial(vec2 d, vec2 r) { return exp2(-dot(d/r,d/r)); }

vec3 guide(vec2 d) {
  float firstDim=smoothstep(6.56,6.98,story)-smoothstep(7.43,8.04,story);
  float power=(.32+.68*smoothstep(1.9,6.,story))*(1.-.94*firstDim);
  float w=max(.85,.57*fwidth(d.x));
  float rays=radial(d,vec2(36.,w))+radial(d,vec2(w,20.));
  float core=radial(d,vec2(2.2));
  float halo=.39*radial(d,vec2(11.))+.1*radial(d,vec2(38.));
  return power*(vec3(.57,.8,1.)*(.81*rays/w+halo)+vec3(2.,2.1,2.2)*core);
}

void main() {
  vec2 p = vec2(uv.x,1.-uv.y)*gate;
  vec3 rgb=skyBehind(uv,phase);
  if (phase==0.) rgb+=guide(p-vec2(${guideStar.join(',')}));
  color=vec4(rgb,1.);
}`;
