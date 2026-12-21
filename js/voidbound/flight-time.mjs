import { sceneTime, timing } from './edit.mjs';
import { jumpCommand, impact as pilotWarning } from './flight-clock.mjs';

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
export const ignition = contact - drawIn, cutoff = 7.98;
const impact = 6, dolly = .34;
const coastSpeed = .061, ramp = .18, boost = .64;
const acceleration = .07, runaway = .007;
const separation = 300, lag = 335;

// Register the point where the light bends and the apparent aperture
// overtakes the camera on both paths. These times use the retimed shot.
const opening = .51, extent = 2150, peak = .15, settle = .65;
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

// The hull hit in render_voidbound_foley.py leads the pilot's warning by
// 420 ms. Bring all the jump layers to the same strike frame, easing back
// onto the original camera path by cutoff. Both endpoints keep their speed.
const strike = sceneTime('crossing', lead + pilotWarning - .42);
export function jumpTime(seconds) {
  const approach = ease((seconds-ignition)/(strike-ignition));
  const recovery = ease((cutoff-seconds)/(cutoff-strike));
  return coast(seconds, 8.7, 2) + (impact-strike)*approach*recovery;
}

export const warpEntry = t => ease((t - ignition) / opening);
export const warpRadius = t => extent * warpEntry(t);
export function warpStretch(t) {
  const age = t - ignition;
  return ease((age - drawIn) / (peak - drawIn)) * ease((settle - age) / (settle - peak));
}

// Integrate the launch ramp, then coast at cutoff velocity. The camera
// follows most of the way until the impact throws it behind the ship.
// Both renderers sample this trajectory directly, including on seeks.
export function tunnelSpeed(time) {
  const burn = Math.max(0, Math.min(time, cutoff) - ignition);
  return coastSpeed + boost * Math.min(1, burn / ramp)
    + burn * (acceleration + runaway * burn * burn);
}

export function tunnelTravel(time) {
  const powered = Math.min(time, cutoff);
  const burn = Math.max(0, powered - ignition);
  const rise = Math.min(burn, ramp);
  const launch = boost * (rise * rise / (2 * ramp) + burn - rise);
  return coastSpeed * powered + launch + burn * burn * (acceleration / 2 + runaway / 4 * burn * burn)
    + (time - powered) * tunnelSpeed(cutoff);
}

export function jumpDistance(time) {
  const overrun = Math.max(0, Math.min(time, cutoff) - impact);
  return separation * (tunnelTravel(time) - coastSpeed * time)
    + lag * overrun * (overrun + 2 * Math.max(0, time - cutoff));
}

export function jumpApproach(time) {
  return Math.min(time, ignition) + dolly * Math.atan(Math.max(0, time - ignition) / dolly);
}

// The GPU also needs velocity at earlier instants, for each particle's
// shutter interval and the momentum inherited when a fragment tears free.
export const jumpTravel = `
const float ignition = ${ignition};
const float cutoff = ${cutoff};
const float coastSpeed = ${coastSpeed};
const float ramp = ${ramp};
const float boost = ${boost};
const float contact = ${contact};
// Place the opening on the projected heading of the bow, then ease
// into the vanishing point of the corridor as the camera enters it.
vec2 apertureCenter(float t) {
  return riftCenter - vec2(0.,43.)*(1.-smoothstep(ignition,ignition+.35,t));
}
float warpEntry(float t) { return smoothstep(0.,${opening},t-ignition); }
float warpRadius(float t) { return ${extent.toFixed(1)}*warpEntry(t); }
float warpStretch(float t) {
  float age = t-ignition;
  return smoothstep(${drawIn},${peak},age)*(1.-smoothstep(${peak},${settle},age));
}
float jumpApproach(float t) {
  return min(t,ignition)+${dolly}*atan(max(0.,t-ignition)/${dolly});
}
float tunnelSpeed(float t) {
  float burn = max(0.,min(t,cutoff)-ignition);
  return coastSpeed + boost*min(1.,burn/ramp) + burn*(${acceleration}+${runaway}*burn*burn);
}
float tunnelTravel(float t) {
  float powered = min(t,cutoff);
  float burn = max(0.,powered-ignition);
  float rise = min(burn,ramp);
  float launch = boost*(rise*rise/(2.*ramp)+burn-rise);
  float d = coastSpeed*powered + launch + burn*burn*(${acceleration/2}+${runaway/4}*burn*burn);
  return d + (t-powered)*tunnelSpeed(cutoff);
}
float jumpDistance(float t) {
  float overrun = max(0.,min(t,cutoff)-${impact.toFixed(1)});
  return ${separation.toFixed(1)}*(tunnelTravel(t)-coastSpeed*t)
       + ${lag.toFixed(1)}*overrun*(overrun+2.*max(0.,t-cutoff));
}`;
