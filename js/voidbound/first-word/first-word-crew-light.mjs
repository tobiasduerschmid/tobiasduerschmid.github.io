// The light on the faces of clip 3. Everybody is lit by what they look at: the great screen with the golden stone on it, the stone's own blue, the ship's lamp on a dark wall, or the few consoles that are on at night.
// A light comes from the side to which the portraits look, and leaves the far cheek in a shade in which one still sees the eye.
import { faceLight } from '../cold-plates-people.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import * as inEyes from '../seen-in-eyes.mjs';
import { blended, dimmed } from './first-word-people.mjs';
import { said } from './first-word-times.mjs';

const lit = (direction, key, fill, rim, mirrors, modelled = .85) => ({ ...faceLight(direction, key, fill), rim, modelled, mirrors }), nothing = [0, 0, 0, .20];
/** A broad field of some COLOUR in the eyes, where the screen is. */
const field = (direction, colour) => ({ ...inEyes.slabs(direction), colour, world:nothing });

/** The bridge at night. Its few consoles stand low, so their light comes from below and is weak and warm; from behind comes a trace of teal. */
export const consoles = lit([.52, .22], [1.9, 1.25, .70], [.42, .45, .52], [.10, .34, .40], field([.5, .3], [.20, .13, .06]));
/** The stone on the great screen, as the star's plates light it. */
export const goldenStone = lit([.50, -.12], [2.65, 1.94, 1.10], [.50, .49, .50], [.16, .24, .34], inEyes.slabs([.46, -.22]));
/** Sophia has the palest skin and was painted in a cooler light than the others. For the same gold on her face she needs a warmer one. */
export const goldFor = (who, light) => who === 'hana' ? { ...light, key:light.key.map((v, i) => v*[1.06, .98, .74][i]), fill:light.fill.map((v, i) => v*[1.06, .90, .62][i]) } : light;
/** The same stone when it only gives back what it has kept. */
export const blueStone = lit([.48, -.04], [.95, 2.35, 5.4], [.12, .24, .48], [.05, .13, .30], field([.46, -.10], [.10, .26, .50]));
/** What is left in the stones after a flash, far below: it reaches a face from one side only, and the other side stays black. */
export const lastBlue = lit([.92, .22], [1.65, 4.2, 9.8], [.016, .036, .092], [.03, .10, .30], field([.5, .24], [.06, .16, .34]), 1);
/** At the window over the shining crater: the blue comes from below and from behind, and only draws the edge of a face. */
export const craterLight = lit([.95, .42], [1.05, 2.7, 6.3], [.020, .045, .115], [.10, .33, .82], field([.5, .30], [.10, .26, .50]), 1);
/** The same for Sophia. Her hair was painted in warm light and keeps some of its gold, so the blue on her has less red and green in it. */
export const craterOnSophia = { ...craterLight, key:[.68, 2.45, 6.3], fill:[.014, .042, .115], rim:[.05, .29, .82] };
/** The first gold of a new count, which comes in flat through the window and only touches the side of a face. */
export const firstGold = lit([.95, .16], [3.3, 2.45, 1.42], [.030, .036, .056], [.30, .21, .11], inEyes.slabs([.5, .1]), 1);
/** On Sophia it is only an edge. */
export const goldOnSophia = goldFor('hana', lit([.95, .10], [2.6, 1.95, 1.2], [.020, .030, .062], [.55, .38, .18], inEyes.slabs([.5, .1]), 1));
/** A dark wall outside, and on it the white spot of the ship's lamp. */
export const farLamp = lit([.72, -.16], [1.55, 2.35, 3.9], [.075, .115, .195], [.08, .17, .28], { ...inEyes.star([.5, -.12], 1, { large:1.1 }), colour:[.60, .68, .78] });
/** Next to no light: one lamp somewhere behind, and the eyes used to the dark. */
export const darkness = lit([.40, .10], [.55, .66, .90], [.17, .21, .31], [.05, .12, .18], field([.5, .2], [.03, .04, .06]));

/** How far a change has gone that takes so many seconds. */
const by = (time, at, lasts = .8) => soft(time, at, at+lasts);
/** What lights a face in the corner during a shot. Whatever is not here has the golden stone. */
const changes = {
  // The light on the stone goes out while Mara still thinks, and with Malik's word it is there again.
  '07c-where-else':time => dimmed(goldenStone, 1-.52*by(time, said('Under a light that goes out')+1.2, 1.2)*(1-by(time, said('comes back!'), .5))),
  '08-the-back-of-the-slab':() => farLamp,
  '11-it-does-not-come-back':() => farLamp,
  '13b-the-list':() => blueStone,
  '13-what-the-stone-keeps':time => blended(darkness, blueStone, .25+.75*by(time, said('Mara, your lamp'), 7)),
};
/** The light on somebody in the corner of the picture at a time. */
export const cornerLight = (name, time, who) => goldFor(changes[name] ? undefined : who, changes[name]?.(time) ?? goldenStone);
/** In the pod: the lamp over the door from above on the right, and from behind the gold of the bay, as long as the door is open. */
export const cabinLamp = (gold, lamp) => ({ ...lit([.40, -.46], [3.3, 3.25, 3.0].map(v => v*lamp), [.30, .315, .34].map(v => v*lamp), [.95, .56, .21].map(v => v*gold), inEyes.star([.4, -.4], .35, { large:.5 }), 1) });
