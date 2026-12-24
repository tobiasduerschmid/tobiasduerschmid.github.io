import { coreWakes } from './core-light.mjs';
import { memoryStill, memoryEnd, progress } from './discovery.mjs';
import { hullStrike, jumpStart } from './flight-clock.mjs';
import { reactionStill, pullBack, starCues } from './reaction-cues.mjs';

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
export function stillLeg(shot,time) {
  if (time == null) return;
  const legs = { crossing:jumpLegs, kite:coreLegs }[shot.id];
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
