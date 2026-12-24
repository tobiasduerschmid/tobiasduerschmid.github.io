import { timing } from './edit.mjs';
import { openingAudio } from './opening-cues.mjs';
import { clipCues, inShot, phrase, pieceBegins } from './clip-clock.mjs';
import { openingPerformances } from './speech-cues.mjs';
import { holeAt } from './antenna-shape.mjs';
import { cameraMove } from './orbit-camera.mjs';
import { raised, wayHome, wayToStar } from './orbit-view.mjs';
import { closeFrom, closeTo } from './shell-close.mjs';
import { nearerBy, starFree, starHere } from './ringed-world.mjs';

// Where the camera stands in each shot from outside, by the clock of its picture.
// See orbit-camera.mjs for the places.
const above = 9000; // no ship in the way
const degrees = Math.PI/180;
// A point far away, seen from FROM: so far to the right of the bow and so far up.
const towards = (from, azimuth, rise) => [Math.sin(azimuth*degrees)*Math.cos(rise*degrees), Math.sin(rise*degrees),
  Math.cos(azimuth*degrees)*Math.cos(rise*degrees)].map((v, i) => from[i]+900*v);
const sunOut = inShot('far-from-home', phrase(1));
/** The cut from the torn antenna to the ship, small in the dark: on the captain's word “alone”. */
export const leftAlone = inShot('far-from-home', clipCues['far-from-home'].lines[2]+openingPerformances['far-from-home-2'][1].alone/100);
const cutAt = (time, before, after) => seconds => (seconds < time ? before : after)(seconds);
const mark = (at, from, azimuth, rise, more) => ({ at, from, to:towards(from, azimuth, rise), ...more });
const home = wayHome(raised), homeAzimuth = Math.atan2(home[0], home[2])/degrees, homeRise = Math.asin(home[1])/degrees;
// The star behind its plates, from the ship.
const shellAfar = cameraMove([
  { at:0, from:[0,above,0], to:[215,above+24,1260], focal:2500 },
  { at:22, from:[0,above,0], to:[232,above+30,1260], focal:3500 },
]);
// Back on the ship, and larger: now one knows what the small dark plates are.
const shellAgain = cameraMove([
  { at:closeTo, from:[0,above,0], to:[226,above+36,1260], focal:3620 },
  { at:closeTo+6.4, from:[0,above,0], to:[232,above+42,1260], focal:3850 },
]);
// Low over the plates, in the frame of shell-grid.mjs: over the top of the shell towards its horizon.
const shellClose = cameraMove([
  { at:closeFrom, from:[.075,1.16,-.40], to:[.02,.655,-.115], focal:900 },
  { at:closeFrom+3.2, from:[.050,1.15,-.33], to:[.01,.755,-.03], focal:885 },
  { at:closeFrom+6.4, from:[.02,1.135,-.25], to:[.005,.835,.04], focal:875 },
  { at:closeTo, from:[-.005,1.12,-.17], to:[0,.885,.10], focal:870 },
]);
// Before the torn antenna the camera stands on the line that leads from the hole in its bowl
// away from the Sun, or ASIDE of that line to the left. So the Sun shows through the hole
// as soon as ASIDE is less than the hole is wide.
const away = 41, leftwards = [-home[2], 0, home[0]].map(v => v/Math.hypot(home[0], home[2]));
const before = (at, aside, below, azimuth, rise, roll) => mark(at, holeAt.map((v, i) => v-away*home[i]+aside*leftwards[i]-(i === 1 ? below : 0)), homeAzimuth+azimuth, homeRise+rise, { focal:965, roll });
// The camera slides past the writing in the bowl of the antenna, more and more slowly, and with the
// warm turn of the music the Sun comes out in the hole where Earth was painted.
const tornAntenna = cameraMove([
  before(0, 6.6, -.5, .3, -1.4, .052),
  before(sunOut-.2, 2.35, -.5, .8, -1.4, .046),
  before(sunOut+2.6, .35, -.2, 1.2, -1.35, .038),
  before(13, -.7, .1, 1.6, -1.3, .031),
]);
// Far off, with her back to the star: nothing around her lights but the dark.
const lonely = cameraMove([
  { at:0, from:[9208,-1326,-7183], to:[8522,-1181,-6470], focal:1700 },
  { at:6, from:[12313,-1773,-9605], to:[11627,-1628,-8892], focal:1700 },
]);
const moves = {
  // Along her starboard side to the bow, while deck after deck gets light again.
  hull: cameraMove([
    { at:0, from:[600,120,-520], to:[165,20,1000] },
    { at:8, from:[430,80,40], to:[95,0,1250] },
  ]),
  // At the torn antenna. As the captain says “alone”, the ship from far away.
  sweep: cutAt(leftAlone, seconds => ({ ...tornAntenna(seconds), torn:true }), seconds => lonely(seconds-leftAlone)),
  // The star behind its plates.
  shell: cutAt(closeFrom, shellAfar, cutAt(closeTo, seconds => ({ ...shellClose(seconds), close:true }), shellAgain)),
  // From above her arches, with the star over them, back over her stern and away,
  // until she is small before the star and the planet.
  orbit: cameraMove([
    { at:0, from:[-32,158,264], to:[135,140,1400] },
    { at:5, from:[-38,204,150], to:[118,150,1400] },
    { at:11, from:[-78,298,-170], to:[85,150,1400] },
    { at:16, from:[-190,360,-760], to:[60,120,1200] },
    { at:22, from:[-720,320,-1750], to:[70,90,1000] },
    { at:32, from:[-2050,80,-3150], to:[190,130,1000], roll:-.03 },
  ]),
  // On the flight deck: past the portal to the buoy, to one of her cameras, to the other
  // and back until both are in the picture, with the note that Mara wrote inside the lid.
  hangar: cameraMove([
    { at:0, from:[-92,140,-268], to:[30,104,110] },
    { at:3.4, from:[-88,84,-78], to:[2,72,86] },
    { at:6.4, from:[-32,69,-14], to:[-4,50,58] },
    { at:8.8, from:[-15,65,-8], to:[2,48,56] },
    { at:11.4, from:[39,64,-6], to:[27,48,56] },
    { at:15.2, from:[34,71,-42], to:[15,47,60] },
    { at:18.4, from:[7,75,-62], to:[17,43,66] },
    // Closer to both lenses again, slowly, while she says what they will tell.
    { at:25.2, from:[10,63,-23], to:[14,50,60] },
  ]),
  // The lid falls, and the arm swings her out in front of the ringed planet. She turns to
  // it, and the lens follows her on her way until the planet stands in the middle.
  launch: cameraMove([
    { at:0, from:[-104,112,-128], to:[4,84,92] },
    { at:3.2, from:[-90,160,-92], to:[10,98,140] },
    { at:6.9, from:[-80,180,-80], to:[-106,154,326] },
    { at:9.5, from:[-66,186,-72], to:[-131,210,362], focal:1340 },
    { at:12.9, from:[-50,190,-50], to:[-188,328,828], focal:2000 },
    { at:15, from:[-44,192,-42], to:[-182,330,836], focal:2350 },
  ]),
  // Down on the night of the broken world, which hides the star. Its weight bends the way
  // around its edge. As Sophia says “now” the star comes out, and light runs over the ring.
  // Then low over the ring, leaning into the curve like the buoy ahead. As the star begins to
  // count, the camera rises, so that one sees each dark wave come all the way over the ring,
  // past the small moon, and at the end the ring is a road to the star. Lengths are those of fallen-light.mjs.
  rings: cameraMove([
    { at:0, from:[-1.00,.46,-3.10], to:[-.10,.02,0], roll:.05 },
    { at:2.4, from:[-.46,.36,-2.62], to:[.02,.05,0], roll:.02 },
    { at:4.8, from:[.265,.245,-2.12], to:[.52,.16,0], roll:-.05 },
    { at:6.2, from:[.655,.152,-1.76], to:[1.02,.13,0], roll:-.12 },
    { at:8, from:[1.03,.066,-1.27], to:[1.44,.115,1], roll:-.20 },
    { at:9.7, from:[1.30,.037,-.85], to:[1.70,.11,2], roll:-.16 },
    { at:11.2, from:[1.46,.098,-.52], to:[1.90,.10,3], roll:-.08 },
    { at:12.8, from:[1.57,.152,-.22], to:[2.05,.09,3.4], roll:-.03 },
    { at:14.4, from:[1.64,.172,.02], to:[2.20,.07,4], roll:0 },
  ]),
};

const passingLasts = (timing('past-the-rings').lead+timing('past-the-rings').tail+timing('past-the-rings').dissolve)/1000
  +openingAudio['past-the-rings'].duration;
/** The camera on its way past the ringed planet, by the second, and how long that takes. */
export const passing = [seconds => orbitCamera('rings', seconds), passingLasts];

// Where the camera sees the buoy ahead of it on this way, as seconds, then right, up
// and ahead in her own lengths. Behind her there is always the black planet or dark space.
// Before the shell of the star her wings would look like its plates.
const herPlace = cameraMove([
  { at:0, from:[183,-142,1700], to:[0,0,0] },
  { at:2.6, from:[130,-66,1750], to:[0,0,0] },
  { at:5.2, from:[-175,42,1850], to:[0,0,0] },
  { at:7.2, from:[-395,119,1950], to:[0,0,0] },
  { at:9.6, from:[-470,179,2050], to:[0,0,0] },
  { at:14.4, from:[-529,206,2700], to:[0,0,0] },
]);

// Her cabins get light from the stern to the bow, with the first swell of the music.
const lit = inShot('cabins-open', pieceBegins);
const waking = { hull: seconds => 120+560*Math.max(0, seconds-lit) };

/**
 * The camera of a scene at a moment, how far along her keel the cabins have light, how
 * far she holds her bow up and the way to the star from there. The deck lies level.
 */
export function orbitCamera(scene, seconds) {
  if (scene === 'rings') {
    const view = moves.rings(seconds), { look } = view, [x, y, z] = herPlace(seconds).from;
    // She stands at the origin of her own frame.
    const beside = [0, 1, 2].map(i => -(x*look[i]+y*look[3+i]+z*look[6+i]));
    const free = starFree(view.from);
    return { ...view, star:starHere, nearer:nearerBy, free, planet:view.from.map(v => -v), buoy:{ ...view, from:beside, star:starHere, free } };
  }
  const level = scene === 'hangar' || scene === 'launch' ? 0 : raised;
  return { ...(moves[scene] ?? moves.orbit)(seconds), waking:waking[scene]?.(seconds), raised:level, star:wayToStar(level) };
}
