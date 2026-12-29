// Launch geography, in metres along the axis of the harbour. Only the
// empty stretches use a different scale on film. A view from a relay
// offshore takes over from the city camera as the last train passes.
// The separation is story geography, not an engineering clearance.
export const coast = 1800;
export const harbourBearing = Math.PI/6;
export const home = [-coast/6,0,coast];
export const observatory = [-64,71,215];

// Register the two views as if one camera could see through the entire
// channel. The width of the city blocks, rockets and swimmers is unchanged.
export const inShot = metres => metres/10;
export const bankOffset = home.map(inShot);
