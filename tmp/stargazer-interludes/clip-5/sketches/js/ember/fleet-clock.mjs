// Film time to the exterior fleet clock. The launch stays on the beat.
// The pace then eases forward so the shorter fleet views still arrive
// at the sail. The lead-in stays close to real time, without the dip
// and catch-up that used to rush the departure.
import {track} from '../film-architect-camera.mjs';

const settle = 355;
const launch = track([
  [325.32,325.32],[327.82,327.83],[329.08,329.08],[330.30,330.20],
  [331.40,331.26],[332.40,332.34],[333.40,333.46],[334.40,334.62],
  [335.40,335.80],[336.40,337.02],[337.20,338.08],[337.72,338.78],
  [338.24,339.56],[339.28,341.32],[340.45,343.48],[341.37,344.59],
  [346.81,346.94],[347.65,347.65],[settle,settle]
]);

// The camera can linger inside the glass while the fleet is still
// visible. Continue in real time beyond the final retiming mark.
export function exteriorClock(time) {
  return time >= settle ? [time] : launch(time);
}
