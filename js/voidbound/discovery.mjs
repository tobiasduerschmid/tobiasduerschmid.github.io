import { openingAudio } from './opening-cues.mjs';
import { airShader } from './night-air.mjs';
import { areas, skyView } from './night-view.mjs';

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
export const skyEnd = areas.sky[3];
const orbit = patterns + 1.65;
// Cross the two images on the 14.68 s accent. The eye has already
// settled on the glint by then, and the end of the move stays put.
const dissolve = 1.26;
export const memoryPlates = ['ridge', 'night', 'mist', 'wonder'];

export function progress(start, end, seconds) {
  const t = Math.min(1, Math.max(0, (seconds-start)/(end-start)));
  return t*t*(3-2*t);
}

// Use the same change of angle in the still player.
const hill = { shot:'hill', until:closeUpStart };
export const memoryEnd = orbit;
const eyes = { shot:'eyes', until:orbit-dissolve/2 };
export function memoryStill(story) {
  if (story == null || story >= eyes.until) return;
  return story < hill.until ? hill : eyes;
}

export function memoryExposure(story) {
  return story == null ? 0 : 1-progress(orbit-dissolve,orbit,story);
}

export const skyMotion = `
vec2 skyTrack(float launch) {
  return vec2(28.,6.)*sin(time*.088) + launch*vec2(179.+22.*sin(time*.18),-3.);
}
`;
/** Where the counting star stands over the Earth, on the clock of the camera. The same path as skyTrack. */
export const starPlace = seconds => [
  744-28*Math.sin(seconds*.088)-179-22*Math.sin(seconds*.18), 170-6*Math.sin(seconds*.088)+3 ];

// The close lens. It moves in from before the cut and comes to rest with her,
// before the dissolve lays the star on the light in her eye.
export const centre = [836,470.5], closeFocal = 3650;
const movesIn = [closeUpStart-1.13,orbit-1.6], reach = .045;
const follow = story => progress(...movesIn,story);
export const closeLensAt = story => ({ scale:1.029+.213*follow(story), advance:reach*follow(story),
  pivot:[0,(248-centre[1])*(1-91/closeFocal)] });
/** The way of the close lens as long as nothing has to lie on the star. */
export function wayToStar(story, seconds) {
  const goal = starPlace(seconds), u = follow(story);
  return [758,218].map((v,k) => v+u*(goal[k]-v));
}

export const nightCamera = `${airShader}
uniform float story;
uniform float time;
uniform vec2 aside;
uniform vec2 aim;       // of the close lens, see ridge-aim.mjs
const vec2 gate = vec2(1672.,941.);
const float night = ${closeUpStart.toFixed(3)};
const float patterns = ${orbit.toFixed(3)};

float approach() { return smoothstep(-1.,night+1.,story); }
float follow() { return smoothstep(${movesIn.map(v => v.toFixed(3)).join(',')},story); }
// The light in her eye takes the shape of the star before the star is seen.
float matchEye() { return smoothstep(patterns-3.,patterns-1.6,story); }
float closeLens() { return 1.029+.213*follow(); }
vec2 track() { return vec2(183.,-26.)*(.465-smoothstep(-1.,night+1.64,story)) + vec2(0.,-44.); }
// At the telescope the lens moves on rails. A nearby section at depth
// z crosses more of the gate than a distant one. On the face we track
// the far eye instead, landing on the star before the orbit appears.
const vec2 centre = vec2(836.,470.5);
const vec2 valleyLens = vec2(2.78,2.50);
const vec2 valleyShift = vec2(0.,44.);
float focal(bool near) { return near ? ${closeFocal}. : ${wideFocal}.; }
vec3 unproject(vec3 p, bool near) {
  return vec3((p.xy-centre)*(1.-p.z/focal(near)),p.z);
}
// Shift the set by a fraction of a pixel, in clip units.
vec4 offset(vec4 clip) { return clip+vec4(aside*clip.w,0.,0.); }
vec4 expose(vec3 p,bool near) {
  float w = 1.-p.z/focal(near);
  float advance = near ? ${reach}*follow() : .17*approach()+.042*smoothstep(night-1.1,night+.36,story);
  float scale = near ? closeLens() : 1.;
  vec2 shift = near ? aim-centre : track();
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
uniform float count;    // how far the star has dimmed, 0 to 1
${skyView}
float radial(vec2 d, vec2 r) { return exp2(-dot(d/r,d/r)); }

vec3 guide(vec2 d) {
  // It leads the other stars from the start and grows while Sophia looks up.
  // The glint gathers light through the first swell at 5.07 s.
  float power=(.55+.45*smoothstep(3.46,5.86,story))*(1.-.94*count);
  // To the naked eye even the brightest star is hardly more than a point.
  // Here short fine rays set it apart; over the Earth it also gets a glow.
  float w=max(.5,.57*fwidth(d.x));
  float rays=radial(d,vec2(10.,w))+radial(d,vec2(w,7.));
  float core=radial(d,vec2(.92));
  float halo=.18*radial(d,vec2(3.3))+.02*radial(d,vec2(12.));
  return power*(vec3(.57,.8,1.)*(.22*rays/w+halo)+vec3(2.,2.1,2.2)*core);
}

void main() {
  vec2 p = vec2(uv.x,1.-uv.y)*gate;
  vec3 rgb=skyBehind(uv,phase);
  if (phase==0.) rgb+=guide(p-vec2(${guideStar.join(',')}));
  color=vec4(rgb,1.);
}`;
