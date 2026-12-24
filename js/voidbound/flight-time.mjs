import { sceneTime, shotTime, timing } from './edit.mjs';
import { jumpCommand, collapseStart, fieldOff, hullStrike } from './flight-clock.mjs';

// Match velocity at the final camera mark, then coast within a safe range
// even if a silent reader stays on the shot indefinitely.
export function coast(seconds, mark, scale) {
  if (seconds <= mark) return Math.max(0, seconds);
  return mark + scale * Math.atan((seconds - mark) / scale);
}

// Follow the recorded word through the camera ramp, even when a new
// take of the captain's orders moves the command later in the shot.
const lead = timing('crossing').lead/1000;
export const contact = sceneTime('crossing', lead + jumpCommand);
const drawIn = -.03;
export const ignition = contact - drawIn;
export const impact = 6;
const dolly = .34;
const coastSpeed = .061, ramp = .18, boost = .64;
const separation = 300;

// Register the point where the light bends and the apparent aperture
// overtakes the camera on both paths. These times use the retimed shot.
const opening = .25, extent = 2150, peak = .115, settle = .345;
// The hull clears the bow wave before the tracking camera catches up.
// Beta is an optical proxy for the view through the bubble. It is
// neither the ship's local speed nor the impact velocity.
const release = .047, capture = .19, leadDistance = 525;
export const maxBeta = .96;
export const particleRate = 2.8;
const focalLength = 1470;
export const cameraBeta = t => maxBeta * ease((t - ignition - release) / (opening - release))
  * (1 - ease((t - collapse) / braking));

function ease(value) {
  const x = Math.max(0, Math.min(1, value));
  return x * x * (3 - 2 * x);
}

// The pilot says "now" as the leading edge arrives. Resolve the beam
// from absolute film time so playback, scrubbing and skipped frames
// produce the same transfer of light from bow to aperture.
export function driveBeam(t) {
  const elapsed = t - contact;
  if (elapsed <= -.27 || elapsed >= .15) return;
  const charge = ease((elapsed+.27)/.11) * ease((.09-elapsed)/.11);
  const power = ease((elapsed+.16)/.026) * ease((.15-elapsed)/.12);
  // A constant-speed front covers less of the image as depth increases.
  const travel = Math.max(0, Math.min(1, (elapsed+.16)/.16));
  return { charge, power, reach: 1.4*travel/(1+.4*travel) };
}

// The edit accelerates its clock during the count. Invert it once at
// equally spaced film instants so cruise covers equal distances per beat.
// Preserve the short entry and hit the rock on the first audible thud.
const hit = lead + hullStrike;
const cruise = lead + jumpCommand + 1.3;
const marks = Float64Array.from({ length:129 }, (_,i) =>
  sceneTime('crossing',cruise + (hit-cruise)*i/128));
const strike = marks.at(-1);
/**
 * Seconds of the viewer in one unit of film time, from the count to the end of
 * the shot. The clock runs through the hit evenly: what flies before it, and
 * what flies on after it, keeps its speed on the screen.
 */
export const secondsPerFilm = (hit-cruise) / (impact-marks[0]);
/** When the last engine is out after the hit, in film time. */
export const cutoff = impact + .95/secondsPerFilm;
export function jumpTime(seconds) {
  if (seconds <= marks[0]) return seconds;
  if (seconds >= strike) {
    const age = shotTime('crossing',seconds) - hit;
    return impact + coast(age,4.8,2)/secondsPerFilm;
  }
  let lo = 0, hi = 128;
  while (hi-lo > 1) {
    const mid = (hi+lo)>>1;
    if (marks[mid] > seconds) hi = mid;
    else lo = mid;
  }
  const beat = (lo+(seconds-marks[lo])/(marks[hi]-marks[lo]))/128;
  return marks[0] + (impact-marks[0])*beat;
}

// Convert the same voice marks as the effects stem through both camera
// clocks. Only the optical flow brakes here. Hull recoil still starts at 6.
export const collapse = jumpTime(sceneTime('crossing', lead + collapseStart));
export const emerged = jumpTime(sceneTime('crossing', lead + fieldOff));
const braking = emerged - collapse;

// The aperture recedes to a point as the field falls. Stars, debris and
// the hull remain separate so the collapse never scales the whole picture.
export const fieldLoss = t => ease((t - collapse) / braking);
export const warpEntry = t => ease((t - ignition) / opening) * (1 - fieldLoss(t));
export const warpRadius = t => extent * warpEntry(t);
export function warpStretch(t) {
  const age = t - ignition;
  return ease((age - drawIn) / (peak - drawIn)) * ease((settle - age) / (settle - peak));
}

// Integrate the optical velocity through the collapse for continuous
// camera travel. The remaining drift tracks the local debris field.
function distanceRamp(elapsed, duration) {
  const x = Math.max(0,Math.min(1,elapsed/duration));
  return duration*x*x*x*(1-.5*x) + Math.max(0,elapsed-duration);
}

export function tunnelSpeed(time) {
  return coastSpeed + boost*(ease((time-ignition)/ramp)-ease((time-collapse)/braking));
}

export function tunnelTravel(time) {
  return coastSpeed*time + boost*(distanceRamp(time-ignition,ramp)-distanceRamp(time-collapse,braking));
}

export function jumpDistance(time) {
  return leadDistance * ease((time - ignition - release) / (capture - release))
    + separation * (tunnelTravel(time) - coastSpeed*time);
}

export function jumpApproach(time) {
  return Math.min(time, ignition) + dolly * Math.atan(Math.max(0, time - ignition) / dolly);
}

export function frequencyRatio(beta, radius) {
  const cosine = focalLength / Math.hypot(focalLength, radius);
  return Math.sqrt(1 - beta * beta) / (1 - beta * cosine);
}

// The GPU also needs velocity at earlier instants, for each particle's
// shutter interval and the momentum inherited when a fragment tears free.
export const jumpTravel = `
const float ignition = ${ignition};
const float collapseAt = ${collapse};
const float emergedAt = ${emerged};
const float coastSpeed = ${coastSpeed};
const float ramp = ${ramp};
const float boost = ${boost};
const float contact = ${contact};
// The light at the bow and in the beam, see driveBeam.
vec2 beamLight(float t) {
  float elapsed = t-contact;
  return vec2(smoothstep(-.27,-.16,elapsed)*(1.-smoothstep(-.02,.09,elapsed)),
    smoothstep(-.16,-.134,elapsed)*(1.-smoothstep(.03,.15,elapsed)));
}
// How much of its light and colour the opening field has brought.
float fieldLight(float t) { return smoothstep(contact,ignition+.04,t); }
// Place the opening on the projected heading of the bow, then ease
// into the vanishing point of the corridor as the camera enters it.
vec2 apertureCenter(float t) {
  return riftCenter - vec2(0.,43.)*(1.-smoothstep(ignition,ignition+.35,t));
}
// Walls, stars, rock and sparks share one exposure. It is 1/48 on the film
// clock, which runs slower than the voices during the count, so everything
// that streams past is smeared along the course.
const float shutter = 1./48.;
const float particleRate = ${particleRate};
float cameraBeta(float t) {
  return ${maxBeta}*smoothstep(${release},${opening},t-ignition)*(1.-smoothstep(collapseAt,emergedAt,t));
}
float warpEntry(float t) {
  return smoothstep(0.,${opening},t-ignition)*(1.-smoothstep(collapseAt,emergedAt,t));
}
float warpRadius(float t) { return ${extent.toFixed(1)}*warpEntry(t); }
float warpStretch(float t) {
  float age = t-ignition;
  return smoothstep(${drawIn},${peak},age)*(1.-smoothstep(${peak},${settle},age));
}
float jumpApproach(float t) {
  return min(t,ignition)+${dolly}*atan(max(0.,t-ignition)/${dolly});
}
float distanceRamp(float elapsed, float duration) {
  float x = clamp(elapsed/duration,0.,1.);
  return duration*x*x*x*(1.-.5*x)+max(0.,elapsed-duration);
}
float tunnelSpeed(float t) {
  return coastSpeed+boost*(smoothstep(ignition,ignition+ramp,t)-smoothstep(collapseAt,emergedAt,t));
}
float tunnelTravel(float t) {
  return coastSpeed*t+boost*(distanceRamp(t-ignition,ramp)-distanceRamp(t-collapseAt,emergedAt-collapseAt));
}
float jumpDistance(float t) {
  return ${leadDistance.toFixed(1)}*smoothstep(${release},${capture},t-ignition)
       + ${separation.toFixed(1)}*(tunnelTravel(t)-coastSpeed*t);
}`;
