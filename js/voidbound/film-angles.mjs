import { memoryStill, memoryEnd, progress } from './discovery.mjs';
import { reactionStill, study, boardEnd, starCues } from './reaction-cues.mjs';

const ventStill = {shot:'vent',until:Infinity};

export function filmAngle(shot,time) {
  if (time == null) return;
  if (shot.id === 'lost') return memoryStill(time);
  if (shot.id === 'charter') return ventStill;
  if (shot.id === 'shipyard') return reactionStill(time);
}

// Hide the adult narrator during her childhood and graduation photographs.
export function portraitWeight(shot,time) {
  if (shot.id === 'lost') return progress(memoryEnd-.30,memoryEnd+.16,time);
  if (shot.id === 'shipyard') return 1-progress(study-.41,study,time)+progress(boardEnd,boardEnd+.44,time);
  return 1;
}

// How far the camera has flown from Sophia's desk into the telescope photograph.
export function flight(shot,time) {
  return shot.id === 'shipyard' && time != null ? progress(starCues.something,starCues.large,time) : 0;
}
