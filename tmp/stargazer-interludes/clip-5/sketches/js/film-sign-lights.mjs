// The lights in the sign of a group: violet cells, golden rays, green ripples. js/film-swimmers.mjs paints them on the skin of a body, seen from above.
// Each one lies wholly on the skin. At the rim of a wing a light is smaller, so that the edge never cuts it, and where there is no skin there is none.
import { factions, lots } from './draft-kit.mjs';
import { room } from './pair-lamps.mjs';

/** Every light is painted as rings round its middle. The dark cup, the widest ring that one sees, has so many times its radius. */
const CUP = 1.28, SMALLEST = .2;

/** [{ x, z, radius, cup, power }] on the resting body, half a wing span long 1. POWER 0: a light that rests. */
export function signLights(kind) {
  const random = lots(130), half = 1024;
  return factions[kind].lights.flatMap(([atX, atZ, scale, bright]) => {
    const x = atX + .005*(random() - .5), z = atZ + .006*(random() - .5), wanted = scale*(6.6 + 4*random())/half, power = random() < .067 ? 0 : bright*(.6 + .54*random());
    const radius = Math.min(wanted, room({ x, z })/CUP);
    return radius < SMALLEST*wanted ? [] : [{ x, z, radius, cup:CUP*radius, power }];
  });
}
