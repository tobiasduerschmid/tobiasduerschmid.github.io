import { besideALamp, curve, mixed, nearer, sized, soft, standing } from './library-cameras.mjs';
import { lazily } from './library-swimming.mjs';
import { line, said, shot } from './first-word-times.mjs';
import { firstTake } from './library-first-take.mjs';
import { lampsAt } from './glass-visit.mjs';
import { down } from './library-way-down.mjs';
import { from_, hovering, lampSpot, speedOf, theirs } from './library-wide-parts.mjs';

// The shots that show how large the library is. In each of them stands one small thing that people have made, the ship, a lamp or a pod, and says so. In space there is no
// haze: what is far away is only small, and what no light reaches is black.

/** From the rim, seventeen kilometres above the floor: the whole library. */
const overview = { x:35, y:17, z:16.5, heading:204, rises:-21, focal:1090 };
/** One slow move for all of a shot around a place of the picture that is FAR away: from the size FROM to TO. */
function moving(name, camera, [from, to, x, y], far) {
  const { from:begins, to:stops } = shot(name);
  return time => nearer(camera, [x, y], sized(from, to, soft(time, begins, stops)), far);
}

const wholeCrater = lazily(() => {
  const camera = moving('13d-the-whole-crater', standing(overview), [1.08, 1, 50, 70], 34);
  return { moment:time => ({ camera:camera(time), night:.30, star:.45, glow:[3.6, 1e5, .009, 0], shines:.36, falls:.35, ship:{ ...hovering, awake:1, gold:.10, below:[.008, .036, .09] } }) };
});

/** Up from the shaft and past under the ship, until she hangs free against the black over the longest view of the library. At "all the light we have" her lamps come on, bank after bank, and then the breaker trips. */
const lastBurst = lazily(() => {
  const { from, to } = shot('18-the-last-burst'), lights = said('light we have'), breaks = said('The breaker tripped')-.6, ours = from+.30, above = line('twelve plates').begins+.4;
  // Once it has arrived, the camera drifts on by a hair.
  const drifts = { place:[-.011, .002, .018], turned:[.03, -.02] }, onwards = (values, speed, time) => values.map((v, i) => v+speed[i]*Math.max(0, time-above));
  const place = curve([[ours, ...theirs.place(ours)], [ours+.5, -5.66, .34, 7.19], [ours+1.55, -7.8, 2.0, 6.95], [ours+2.4, -11.8, 3.8, 6.3], [ours+3.2, -15.4, 6.8, 4.75], [ours+3.85, -17.6, 8.65, 3.45], [above, -18.6, 9.42, 2.85]], { leaves:speedOf(theirs.place, ours), arrives:drifts.place });
  const turned = curve([[ours, ...theirs.turned(ours)], [ours+.5, 267, 35], [ours+1.0, 264, 21], [ours+1.7, 261, 14], [ours+2.4, 254, 16], [ours+3.2, 276, 5.5], [ours+3.85, 299, -6], [above, 313.5, -12.6]], { leaves:speedOf(theirs.turned, ours), arrives:drifts.turned });
  const camera = time => { if (time < ours) return lampsAt(time).camera; const [x, y, z] = onwards(place(time), drifts.place, time), [heading, rises] = onwards(turned(time), drifts.turned, time), sinks = 9*soft(time, to-2.7, to-.05); return standing({ x, y, z, heading, rises:rises-sinks, focal:940 }); };
  // One sees her over the far half of the library, not over our heads. So that is where her light comes from: farther out on the same line of sight. The shadows then point away from her in the picture, too.
  // It stays there while the camera still flies, so the shadows lie still on the floor.
  const rests = camera(above), beyond = 4.4, shiner = rests.eye.map((v, i) => v+beyond*(hovering.at[i]-(i === 1 ? .12 : 0)-v));
  // The pods come up beside us, and their lamps graze the tops of the stones that we both leave behind. Then they climb to the ship.
  const rise = [0, 1].map(n => { const side = n ? -1 : 1, seen = (after, ...way) => [ours+after, ...from_(camera(ours+after), way)]; return curve([[ours, ...theirs.lamp(n)(ours)], seen(.4, 15*side, 3-3*n, 52-6*n), seen(.85, 27*side, 9-5*n, 112-14*n), seen(1.25, 42*side, 8-6*n, 190-10*n), seen(1.65, 62*side+10, -6, 290+30*n), seen(2.55, 90*side+120, -60, 620+150*n), [to, -13.2+.5*n, 7.6-.5*n, 1.2+.4*n]], { leaves:speedOf(theirs.lamp(n), ours) }); });
  const banks = [0, .32, .64, .96], hanging = [hovering.at[0], hovering.at[1]-.12, hovering.at[2]];
  return {
    moment:time => {
      const now = camera(time), on = banks.map(after => soft(time, lights+after, lights+after+.16)*(1-soft(time, breaks, breaks+.05))), white = on.reduce((sum, v) => sum+v, 0)/banks.length, arrives = soft(time, from+.1, ours+.8), dark = soft(time, breaks+.42, breaks+.95), near = time < ours ? lampsAt(time).lamps.map(({ at }) => at) : rise.map(way => way(time));
      return {
        camera:now, stars:mixed(besideALamp, 1, soft(time, ours+.2, ours+2.2)), night:.62*arrives*(1-.4*white), star:.24*arrives, smallLamps:near.map(at => [...at, mixed(2.4, .42, soft(time, ours+.6, ours+1.5))*soft(time, from, ours)]), faint:0, glow:[mixed(.16*white*soft(time, above, breaks), 3.4, dark), 1e5, .012, 0], shines:.32, falls:.45, flood:[...shiner, 1.2*white], floodSeen:time < above ? now : rests,
        ship:{ ...hovering, lamps:on, awake:mixed(1.05, .27, soft(time, breaks, breaks+.12)), gold:.10, below:[.045, .19, .46].map((v, i) => v*dark+[.50, .54, .58][i]*white) },
        lamps:time < ours ? lampsAt(time).lamps : near.map(at => lampSpot(now, at, 1.9)),
      };
    },
  };
});

/** By the name of the picture: what one sees of the library at a second of the film. */
export const wideShots = { '01-rim':firstTake, '09-library-at-dawn':firstTake, '09b-no-two-alike':firstTake, '13d-the-whole-crater':wholeCrater, '17-down':down, '18-the-last-burst':lastBurst };
