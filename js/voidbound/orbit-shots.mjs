import { chasing, joined, onTheWay, placeOfHer } from './buoy-chase.mjs';
import { cameraWords, launchBeats, onBuoy } from './buoy-motion.mjs';
import { timing } from './edit.mjs';
import { openingAudio } from './opening-cues.mjs';
import { clipCues, inShot, phrase } from './clip-clock.mjs';
import { openingPerformances } from './speech-cues.mjs';
import { holeAt } from './antenna-shape.mjs';
import { cameraMove, viewFrom } from './orbit-camera.mjs';
import { raised, wayHome, wayToStar } from './orbit-view.mjs';
import { closeFrom, closeTo, telescopeAt } from './cathedral-telescope.mjs';
import { between, outOf, within } from './frames.mjs';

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
const ease = (from, to, t) => { const u = Math.max(0, Math.min(1, (t-from)/(to-from))); return u*u*(3-2*u); };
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
// On the flight deck one camera runs through two scenes, on the clock of the second one. Past the portal to the buoy, to one of her
// cameras, to the other and back until both are in the picture, with the note that Mara wrote inside the lid. When Sophia has said what they
// will tell, it draws back and pans in one move, the lid falls, and the arm swings her out in front of the ringed planet. She turns to it, and
// her engine lights. From there on see launchView.
const parts = clipCues['buoy-away'].start-clipCues['two-cameras'].start;
const onDeckAt = (n, beats) => inShot('buoy-away', phrase(n, beats));
const launch = [
  { at:1.3, from:[-46,102,-94], to:[8,70,78] },
  { at:3.4, from:[-91,158,-98], to:[10,100,142] },
  { at:6.9, from:[-80,180,-80], to:[-106,154,326] },
  { at:9.5, from:[-66,186,-72], to:[-131,210,362], focal:1340 },
  { at:11.4, from:[-57,188,-60], to:[-178.1,295.9,707.0], focal:1350 },
];
// The recorded engine and hull sounds follow the camera's distance.
// Pan and change lenses on the accents without changing those paths.
const onDeck = cameraMove([
  { at:-parts, from:[-92,140,-268] },
  { at:3.1-parts, from:[-88,84,-78] },
  { at:5.8-parts, from:[-32,69,-14] },
  { at:8-parts, from:[-15,65,-8] },
  { at:10.3-parts, from:[39,64,-6] },
  { at:13.7-parts, from:[34,71,-42] },
  { at:16.7-parts, from:[7,75,-62] },
  { at:21.9-parts, from:[8,65,-31] },
  ...launch,
], [
  { at:-parts, to:[30,104,110] },
  // Both lenses wake on the accent. Visit each as Sophia names it.
  { at:onDeckAt(8), to:[10,57,64] },
  { at:cameraWords.optical-parts, to:[-1,51,56] },
  { at:onDeckAt(8,4), to:[-2,49,56], focal:1160 },
  { at:cameraWords.heat-parts, to:[21,48,56], focal:980 },
  { at:onDeckAt(8,10), to:[14,49,56], focal:1000 },
  // Draw back to compare them on “light”, then come in on “warm”.
  { at:onDeckAt(9), to:[15,49,60], focal:1190 },
  { at:onDeckAt(9,8), to:[17,47,66] },
  { at:onDeckAt(10,-2), to:[14,51,60], focal:1190 },
  ...launch,
]);
const inOrbitAt = (n, beats) => inShot('theories', phrase(n, beats));
const moves = {
  // Along her starboard side to the bow, while deck after deck gets light again.
  hull: cameraMove([
    { at:0, from:[600,120,-520], to:[165,20,1000] },
    { at:8, from:[430,80,40], to:[95,0,1250] },
  ]),
  // At the torn antenna. As the captain says “alone”, the ship from far away.
  sweep: cutAt(leftAlone, seconds => ({ ...tornAntenna(seconds), torn:true }), seconds => lonely(seconds-leftAlone)),
  // The star behind its plates, then through the telescope of the ship. She stays where she is, and so does the light on her crew.
  shell: cutAt(closeFrom, shellAfar, cutAt(closeTo, seconds => ({ ...shellAfar(seconds), telescope:telescopeAt(seconds) }), shellAgain)),
  // Let the stern enter the picture on “find this”, then hold the
  // ship in view as the Captain orders the crew to stay put.
  orbit: cameraMove([
    { at:0, from:[-32,158,264] },
    { at:5, from:[-38,204,150] },
    { at:11, from:[-78,298,-170] },
    { at:16, from:[-190,360,-760] },
    { at:22, from:[-720,320,-1750] },
    { at:32, from:[-2050,80,-3150] },
  ], [
    { at:0, to:[135,140,1400] },
    { at:inOrbitAt(5), to:[118,150,1400] },
    { at:inOrbitAt(5,8), to:[94,150,1400] },
    { at:inOrbitAt(6), to:[60,60,1200], focal:1180 },
    { at:inOrbitAt(6,8), to:[70,90,1000], focal:1200 },
    { at:inOrbitAt(7), to:[130,107,1000], roll:-.014 },
    { at:inOrbitAt(7,8), to:[190,130,1000], roll:-.03 },
    { at:inOrbitAt(7,16), to:[218,141,1000], roll:-.035, focal:1360 },
  ]),
};

// The picture runs on while the next one dissolves in.
const passingLasts = (timing('past-the-rings').lead+timing('past-the-rings').tail+timing('before-dawn').dissolve)/1000
  +openingAudio['past-the-rings'].duration;
/** The camera on its way past the ringed planet, by the second, and how long that takes. */
export const passing = [seconds => orbitCamera('rings', seconds), passingLasts];

// The first swell rolls from the stern to the bow in five beats. Give
// the last lamps another beat to warm up before “scan complete”.
const stern = inShot('cabins-open', phrase(0,-8)), bow = inShot('cabins-open', phrase(0,-3));
const waking = { hull: seconds => 120+(1655-120)*Math.max(0, seconds-stern)/(bow-stern) };

// Her engine throws her ahead, and then the camera leaves the deck and flies after her.
const setsOut = [launchBeats.burns, launchBeats.burns+1.3];
// The flight to the ringed planet is told much faster than it is: she passes as many of her own
// lengths while the green world falls back by its radius.
const worldWide = 26000;
// The hit of her engine shakes the camera for half a second, by some pixels.
function shaken(look, since) {
  if (since <= 0 || since > 1.6) return look;
  const hard = .0050*Math.min(1, since/.03)*Math.exp(-since/.22), [x, y] = [hard*Math.sin(59*since), hard*Math.cos(47*since+.5)];
  return within(look, viewFrom([0, 0, 0], [x, y, 1]).look);
}
function launchView(seconds) {
  // Until the camera moves the planet is as far as from the bridge.
  const clock = Math.max(seconds-joined, -5.4), way = onTheWay(clock), deck = onDeck(seconds);
  const share = ease(...setsOut, seconds), chase = chasing(clock);
  const look = within(way.skyward, chase.look), her = onBuoy('launch', seconds), off = outOf(look, placeOfHer(clock));
  const from = deck.from.map((v, i) => v+share*(her[i]-off[i]-v));
  return { ...way, from, look:shaken(between(deck.look, look, share), seconds-launchBeats.burns), focal:deck.focal+share*(chase.focal-deck.focal),
    beside:chase.from, left:from.map((v, i) => (v-deck.from[i])/worldWide), clock:seconds-joined };
}

/**
 * The camera of a scene at a moment, how far along her keel the cabins have light, how
 * far she holds her bow up and the way to the star from there. The deck lies level.
 */
export function orbitCamera(scene, seconds) {
  if (scene === 'rings') {
    const view = chasing(seconds), { focal, look, star, free, away } = view;
    // She stands at the origin of her own frame.
    return { ...view, buoy:{ focal, look, from:outOf(look, placeOfHer(seconds)).map(v => -v), star, free, away } };
  }
  // The hangar is the same place on the same clock, only before the launch, so the world outside does not jump between the two.
  if (scene === 'launch' || scene === 'hangar') return { ...launchView(scene === 'launch' ? seconds : seconds-parts), raised:0, star:wayToStar(0) };
  return { ...(moves[scene] ?? moves.orbit)(seconds), waking:waking[scene]?.(seconds), raised, star:wayToStar(raised) };
}
