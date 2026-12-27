import { cueSheet, dockStop, launchAccent, sceneTime, timing } from './edit.mjs';
import { prologue } from './narrative.mjs';

// The dock and the orbit are two shots of one launch. Both read this score.
// Camera zero stays with the crane. The two images are already mixing
// then, and their exposure peaks together at the accent.
const { lead } = timing('shipyard');
const { shipyard, preface, distress } = cueSheet(prologue);
const cut = preface.start - shipyard.start;
const handover = launchAccent - preface.start;
const dissolve = timing('preface').dissolve/1000;
const orbitBegins = handover - dissolve/2, dockGone = handover + dissolve/2;
const orbitEnds = distress.start - preface.start;
// Scene seconds of the dock's slow clock per second of film.
const dockRate = sceneTime('shipyard',cut) - sceneTime('shipyard',cut-1);
const afterCut = dockSeconds => (dockSeconds-dockStop)/dockRate;
const dockMoment = s => dockStop+s*dockRate;

// The arms are clear a moment before she moves. Her name follows them.
const armsLetGo = -5.8, armTravel = 1.7, armStagger = .18;
const liftOff = -3.2;
const ignition = -3.9;
/** Grains leave the ground from the first to the second moment, and stop between the last two. */
export const dustBlows = [ignition+.2, ignition+1.4, liftOff+.8, liftOff+2.5];
/** When the painted dock gives way to the plate with the ship above it. */
export const plateChanges = [liftOff+.7, liftOff+1.6];
/** The workboat burns up and away on the dock's own clock, before she needs the sky. */
export const boatLeaves = [dockMoment(liftOff-6.2), dockMoment(liftOff-3.1)];

const clamp = x => Math.max(0,Math.min(1,x));
function ramp(from,to,x) {
  const t = clamp((x-from)/(to-from));
  return t*t*(3-2*t);
}
// Starts and stops without a jerk.
function glide(from,to,x) {
  const t = clamp((x-from)/(to-from));
  return t*t*t*(t*(6*t-15)+10);
}
// Way covered by something whose speed grows from 0 to 1 between two moments,
// along `glide`, and then stays there.
function gathered(from,to,s) {
  const x = clamp((s-from)/(to-from));
  return (to-from)*x**4*(x*x-3*x+2.5)+Math.max(0,s-to);
}

// One fall for both shots. The dock drops away below her, and Earth takes over
// at the same speed. It eases only after the dissolve, while her engines turn
// the climb into forward flight. Film pixels per second, 1672 to the width.
// Faster clouds would flicker, and slower ones would take the weight out of her climb.
// Two bars to the sunrise (72.27 s), two more to finish the turn (77.07 s).
const twoBars = 4.8;
const fallSpeed = 126, settled = handover + twoBars;
const fallingAt = (speed,s) => speed*(gathered(liftOff,0,s)-gathered(dockGone,settled,s));
// The lens tilts up after her. That share of the fall also moves the sky.
const tiltSpeed = 42;
// The ground slides aft below her. It seems to slow down as she climbs away from
// it, until only the true speed of an orbit is left at this scale.
const aftSpeed = 62, aloftBy = 15, cruise = 5;
const flown = s => aftSpeed*(gathered(dockGone-.4,settled-.4,s)-gathered(settled-.4,aloftBy,s))
  + cruise*(gathered(dockGone,settled,s)-gathered(orbitEnds,orbitEnds+3,s));
// At this moment she flies over exactly the coast that earth-views.mjs composes.
const composed = 22;
// Any moment after the fall.
const atRest = settled;
// Film pixels of one dock unit at the lit deck, the brightest thing below her.
const deckScale = .52;
// How far she gains on the crane, in dock units, and how far the lens follows
// her down meanwhile, in film pixels. She ends 40 pixels higher in the picture.
const gained = 157, trimmed = 86;
/** When her hull slides in front of the Sun, seen from the crane. */
const eclipse = [-1.75,-1.35];

function flight(s) {
  const engines = ramp(-2.6,4,s);
  return {
    clock: s,
    // The second of the dock's clock whose crane she was last seen from.
    crane: dockMoment(Math.min(0,s)),
    // Dock units. The crane follows her at a distance that hardly changes.
    climb: (fallSpeed-tiltSpeed)*gathered(liftOff,0,s)/deckScale,
    // Her own pose rests from the cut to the end of the dissolve, so that a
    // held last frame still matches. She gains on the crane before that.
    gain: gained*glide(liftOff,0,s),
    trim: trimmed*glide(liftOff,0,s),
    turn: ramp(dockGone,settled+twoBars,s),
    // Film pixels downward. A shifted lens keeps the pillars upright.
    tilt: fallingAt(tiltSpeed,s),
    // How far the sky, the horizon and the ground still have to go in orbit.
    sky: fallingAt(tiltSpeed,atRest)-fallingAt(tiltSpeed,s),
    horizon: fallingAt(fallSpeed,atRest)-fallingAt(fallSpeed,s),
    ground: flown(composed)-flown(s),
    // Two dark pictures mix into a darker one. The camera opens for as long as
    // the dock and Earth share the screen, in both shots alike.
    aperture: 1+.2*(ramp(-.5,handover,s)-ramp(handover,2.6,s)),
    engines,
    // The first gas grows out of the glow of the idle bells.
    pilot: ramp(0,.06,engines),
    jets: ramp(ignition,ignition+1.3,s),
    dockLamps: 1-ramp(-3,.6,s),
    sunlight: 1-ramp(...eclipse,s),
    // The tilt would let the hidden Sun out again below her.
    farSun: 1-ramp(orbitBegins-.5,orbitBegins,s),
    // It melts into the near Earth together with the dock, but faster, before
    // its bright rim would cross the new horizon.
    farEarth: 1-ramp(orbitBegins,orbitBegins+.62*dissolve,s),
    // Not before she looks over the edge of Earth.
    sunrise: ramp(settled-2.85,settled+2.85,s),
    // The hull arrives as dark as she left and picks up the planet's light.
    earthglow: ramp(0,3,s),
  };
}
// Long before anything happens. Shaders count on a finite clock.
const moored = flight(-60);
const arrived = { sky:0, horizon:0, ground:0 };
export const launchFields = Object.keys(moored);

/**
 * Everything about the launch that a frame needs. A `berthed` dock stands idle,
 * in the menu or for a silent reader, and stays there however long it is shown.
 * An orbit continues the `dock` that was in the picture before it, see
 * takeOver. Without one it follows the whole launch.
 * `painted` plates serve players that cannot let the world fall. The dock's has
 * no Earth, which would stand beside the near one while they dissolve.
 */
export function launchAt(scene, seconds, { berthed = false, painted = false, dock } = {}) {
  if (scene === 'yard') {
    const state = berthed ? moored : flight(afterCut(seconds));
    return { ...state, berthed, crane:seconds, ...painted && { farEarth:0 } };
  }
  if (scene !== 'departure') return { ...moored, ...arrived, sunrise:1, earthglow:1 };
  const orbit = flight(seconds);
  if (painted) return { ...orbit, ...arrived };
  if (!dock) return orbit;
  const { crane, gain, trim } = dockPose(dock,seconds);
  return { ...orbit, crane, gain, trim, sky:dock.speed*orbit.sky, horizon:dock.speed*orbit.horizon,
    aperture:1+dock.speed*(orbit.aperture-1) };
}

/**
 * What the orbit continues when a viewer leaves the dock early: her pose there,
 * and the share of the full speed at which the world was falling past her.
 * `before` is what the last frame continued. A dock that has moved since then is
 * still running below the orbit.
 */
export function takeOver(state, orbitSeconds, before) {
  if (state === before?.state) return before;
  return { state, at:orbitSeconds, running:!!before,
    speed:before?.speed ?? glide(liftOff,0,state.clock-orbitSeconds) };
}

// She goes on rising by the dock's own clock when the dock has left the screen.
// Beside a held picture of the dock she keeps still.
function dockPose({ state, at, running }, orbitSeconds) {
  const since = running ? orbitSeconds-at : 0;
  const { gain, trim } = state.berthed ? state : flight(state.clock+since);
  return { gain, trim, crane:state.crane+since*(state.berthed ? 1 : dockRate) };
}

/** Voice time at which stills change from the dock to the ship above it. */
export const aloft = cut-lead/1000-1.9;

/** The launch at a moment of the narration, for the light on the people. */
export function launchLight(id, voiceTime) {
  const s = id === 'shipyard' ? voiceTime+lead/1000-cut : voiceTime+timing(id).lead/1000;
  // The portrait still has the dock's fill at camera zero. Keep that
  // direction through the first part of the dissolve to avoid a step.
  return { ...flight(s), settled:ramp(0,dockGone,s) };
}

/** How far a welding arm is folded away from her, from 0 to 1. */
export function armReleased(index, dockSeconds) {
  const start = armsLetGo+armStagger*index;
  return glide(start,start+armTravel,afterCut(dockSeconds));
}
