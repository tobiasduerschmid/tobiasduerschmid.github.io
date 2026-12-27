import { coreWakes } from './core-light.mjs';
import { memoryStill, memoryEnd, progress } from './discovery.mjs';
import { hullStrike, jumpStart } from './flight-clock.mjs';
import { reactionStill, pullBack, starCues } from './reaction-cues.mjs';
import { timing } from './edit.mjs';
import { inShot, phrase } from './clip-clock.mjs';
import { buoyOnScreen } from './route-screen.mjs';
import { leftAlone } from './orbit-shots.mjs';

const ventStill = {shot:'vent',until:Infinity};

export function filmAngle(shot,time) {
  if (shot.id === 'charter') return ventStill;
  if (time == null) return;
  if (shot.id === 'lost') return memoryStill(time);
  if (shot.id === 'shipyard') return reactionStill(time);
}

// Without motion the crossing has three pictures: before the jump, in the
// tunnel, and after the rock. The untimed transcript stays in the tunnel.
const jumpLegs = [
  { shot:'ready', until:jumpStart },
  { shot:'tunnel', until:hullStrike },
  { shot:'hit', until:Infinity },
];
// The core has two: on standby, and awake once Mara has brought it online.
const coreLegs = [
  { shot:'standby', until:coreWakes.start + coreWakes.steps[1] },
  { shot:'awake', until:Infinity },
];
// The torn antenna, and then the ship alone in the dark.
const sweepLegs = [
  { shot:'antenna', until:leftAlone - timing('far-from-home').lead/1000 },
  { shot:'alone', until:Infinity },
];
export function stillLeg(shot,time) {
  if (time == null) return;
  const legs = { crossing:jumpLegs, kite:coreLegs, 'far-from-home':sweepLegs }[shot.id];
  return legs?.find(leg => time < leg.until);
}

// The adult narrator joins once the film leaves her childhood close-up.
export function portraitWeight(shot,time) {
  if (shot.id === 'lost') return progress(memoryEnd-.30,memoryEnd+.16,time);
  return 1;
}

// How far the camera has left the last observation for the newspapers. The crop
// of the window goes the same way, from that of the one shot to the other's.
export function pulledBack(shot,time) {
  return shot.id === 'shipyard' && time != null ? pullBack(time) : 1;
}

// How far the camera has flown from Sophia's desk into the telescope photograph.
export function flight(shot,time) {
  return shot.id === 'shipyard' && time != null ? progress(starCues.something,starCues.large,time) : 0;
}

// The clip ends on the bridge, where the player takes over. It begins close to the star
// and draws back, so that the whole bridge is there when the captain turns to them. Between
// the ringed world and the star a small light is on its way, and answers every second beat.
// The screen marks it and draws its course, see route-screen.mjs.
// It begins with the star where the flight before has left it, and as large.
const near = .74, held = [.77, 1];
// Reach full speed on the half-phrase, then settle as “dawn” lands.
const dawn = inShot('before-dawn',phrase(14));
export function dawnWatch(shot,time) {
  if (shot.id !== 'before-dawn' || time == null) return;
  const seconds = time+timing(shot.id).lead/1000;
  const t = Math.min(1,Math.max(0,seconds/dawn)), eased = t*t*t*(t*(6*t-15)+10);
  const since = ((seconds%1.2)+1.2)%1.2, beat = Math.exp(-since/.09)+.7*Math.exp(-((since+1.03)%1.2)/.09);
  const [x, y] = buoyOnScreen(seconds);
  return { framing:[...held,near+(1-near)*eased], beacon:[x/1600,y/900,.34+.5*beat], seconds, beat };
}
