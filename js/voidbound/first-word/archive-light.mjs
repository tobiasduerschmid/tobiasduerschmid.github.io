// The light in the archive. There are three kinds of it: the gold of the star, which falls through the clear floor over bay 11 and goes slanted down to bay 5; two cold white lamps; and moonlight. The monoliths above have stored the light of the star
// and shine blue, and between the flashes this stands as a wide silver shaft under the eye of the vault. Whatever the gold does not reach stays blue. What the hall itself throws back is in archive-hall-light.mjs, and what hangs in the gas in archive-air.mjs.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { lampWide } from './archive-air.mjs';
import { stagedAt, there } from './archive-staging.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { doorAt } from './glass-door.mjs';
import { caseFrame } from './glass-lift.mjs';
import { contact, larger, strokeTime } from './glass-swimmers.mjs';
import { plus } from './glass-vectors.mjs';
import { onDescent, onReturn, swimmerSeconds, afterglow, begins, comesBack, gas, herBay, inBay, scenes, when } from './glass-scenes.mjs';
import { bayAt, cleft, well, window_ } from './hall-measures.mjs';

const degrees = Math.PI/180, mix = (a, b, share) => a+(b-a)*share, colours = { gold:new T.Color(1, .695, .322), lamp:new T.Color(.80, .91, 1), lock:new T.Color(1, .965, .90), bounce:new T.Color(1, .50, .17), wall:new T.Color(1, .762, .468), burning:new T.Color(1, .64, .27), moon:new T.Color(.40, .62, 1), night:new T.Color(.13, .30, .85), deep:new T.Color(.03, .08, .26) };
/** The star stands so far away here that its light is as good as parallel, and only a round spot of it, so wide at the clear floor, gets into the hall. */
const farAway = 260, spot = 5.0;
/** How wide the star is as one sees it from here, as a part of its distance: a quarter of a degree. So every border of its shadows and every patch of its light is as much wider as this times the way that the light has gone since. */
export const starAcross = .0044;
/** What shines in the star and in a lamp, as the radius of a disc in metres. */
export const starWide = .5*starAcross*farAway;
export { lampGlass } from './glass-suit-hands.mjs';
/** The way to the star when it stands so many degrees over the horizon. */
export const toStar = rises => { const around = bayAt(herBay+6)+7*degrees, r = rises*degrees; return [Math.cos(around)*Math.cos(r), Math.sin(r), Math.sin(around)*Math.cos(r)]; };
/** Where its light meets the wall of her bay. */
export const patchAt = rises => { const [x, y, z] = toStar(rises), far = well.radius/Math.hypot(x, z); return [-x*far, -y*far, -z*far]; };

/**
 * What our eyes make of the light, second by second. In the great flash they have been in the dark for long and see all of the hall glow. In those of the half hour they are used to the light: the star is a third as bright, and what the hall
 * throws back is hardly there, so that the hall stays night around one burning place. STAR is how bright the gold is, and BACK how much of what the hall throws back one sees.
 */
export function eyesAt(after) {
  // In the deep their white suits stand in its full light, and we look at them from its side.
  const later = soft(after, scenes.plate-1, scenes.plate), inTheDeep = after < when.leaves ? 0 : 1-later;
  return { star:1-.68*later-.56*inTheDeep, back:1-.88*later };
}
/** How much the gold shines in the gas: little as long as we are in the shaft, or it would be a grey veil over everything, and more when we see it from beside it. */
const shines = after => [[when.drawsBack+4.2, when.stands-.2, 7], [when.plate, when.half, 1.4], [when.backs+1.3, when.faces-.44, 9], [when.writes-.01, when.writes, .8], [when.writes+2.6, when.writes+4.9, 9]].reduce((so, [from, to, then]) => mix(so, then, soft(after, from, to)), 1.7);
/** The gas in the hall AFTER so many seconds, for scene.userData.look: how much of it there is, and how much the gold shines in it. In the vacuum over the clear floor one sees no light on its way. */
export function gasAt(after) {
  const there_ = soft(after, gas-begins, gas-begins+2.6)*+(after < when.home);
  // Change the scattering on the lens cut. Her answer starts in
  // mid-shot now, with the same haze on either side of the first word.
  const inTheShaft = after < onDescent.depth ? 1 : after < onDescent.reports ? .35
    : after < when.leaves ? .13 : after < when.plate ? mix(1.5, .30, soft(after, when.leaves, when.leaves+3)) : 1;
  return { share:there_, haze:there_*shines(after)*inTheShaft };
}

/**
 * How strong the moonlight in the gas is, 0 to 1. Before the first gold one sees nothing of it, or it would hide the fine lines of the glass. After the gold it stands there as a silver shaft. Beside the gold our eyes see little of it, and when the gold
 * has gone out with the music, they need a second until they find it.
 */
export function moonAt(after) {
  const beside = (1-.65*stagedAt(after).gold)*(1-.52*soft(after, when.goes-1.3, when.goes)*(1-soft(after, when.goes, when.goes+1.5)));
  // When the gold is gone and we swim up, all of the shaft shines.
  // In the dark our eyes find a breath of it after a while. So the two hang black before something, and not only before nothing.
  if (after < when.full) return after < when.herFace ? .12*soft(after, when.inTheSky-.2, when.herFace-1.2) : .04*(1-soft(after, when.light, when.full));
  const column = after >= onDescent.hall && after < onDescent.light ? 1.83 : 1;
  return column*soft(after, when.dims, when.moonlit)*beside*(1+.5*soft(after, when.goes-.1, when.goes+.6))*+(after < when.home);
}
/**
 * How much of the blue of the night our eyes see. When they sink into the hall it is black: their beams find no floor and no wall. Then our eyes get used to the dark and find the fine lines of the glass, but the night between them stays black, or they
 * could not shine. All of its blue comes with the first gold.
 */
export const blueAt = after => after < when.dark ? 1 : soft(after, when.light, when.full);
/** How golden the gas is near the wall that burns: with the cut into the deep as much as in the picture before, then less and less, as we get away from the shaft. */
export const goldenAt = after => after < when.leaves || after > when.swims ? 0 : .0065*stagedAt(after).gold*(1-.75*soft(after, when.leaves+.4, when.leaves+3.4));
/** How much the gas in the lock glows in the light of their lamps while they sink out of it. It goes dark with the lamps. */
export const roomAt = after => after < when.dark || after > when.inTheSky ? 0 : .13*(1-soft(after, when.lampsDown, when.lampsDown+.35));
/** How much a gold that has its height at a second dazzles us, 0 to 1: more and more until then, and a moment later our eyes have got used to it. */
const dazzledBy = (after, first, height) => after < first ? 0 : after < height ? soft(after, first, height)**3 : Math.exp(-(after-height)/.22);

// Close down as the bright grille, moving work light and white sleeves
// fill the lens. Each change follows the entire gesture. Tracking the
// individual reflections instead makes the light pump between the ribs.
function irisAt(after) {
  const { flies, together, swims, half, backs, answers, faces, opensAgain, home } = when;
  const passing = (a, b, c, d) => soft(after, a, b)*(1-soft(after, c, d));
  if (after >= onDescent.hall && after < onDescent.light) return 1.48;
  if (after >= onDescent.depth && after < onDescent.reports) return .75;
  if (after < together) return 1-.20*passing(flies-1.6, flies-.5, flies+2.4, together);
  if (after >= swims && after < faces) {
    const lamp = 1-soft(after, half+1.25, half+2.7);
    const sleeves = passing(backs-1.45, backs+.9, answers+.18, answers+2.05);
    return 1-.23*lamp-.28*sleeves;
  }
  return after < home ? 1-.43*soft(after, opensAgain-.40, opensAgain+1.85) : 1;
}
/**
 * How far our aperture is open beside what is usual. In the dark it opens slowly and stays open until the gold stands at its height, so for a third of a second that is too bright. Right into the star it is nearly shut, and in the deep, too, where the wall
 * burns.
 */
export function apertureAt(after) {
  const inTheDark = .75*soft(after, when.inTheSky, when.inTheSky+2.6)*(1-soft(after, when.full, when.full+.45)), alongTheLight = .22*soft(after, when.drawsBack+1.2, when.drawsBack+3.4)*(1-soft(after, when.stands-3.2, when.stands-.6));
  const shut = after < onDescent.depth ? alongTheLight : after < when.leaves ? .30 : after < when.plate ? .44*(1-soft(after, when.dimsAgain, when.dimsAgain+3.5)) : 0;
  // Our eyes follow the rising light after the shot reverses.
  const greatPicture = .30*soft(after, when.writes+.62, when.writes+1.02)*(1-soft(after, when.goes, when.goes+.3));
  return irisAt(after)*(1+inTheDark+greatPicture+.55*dazzledBy(after, when.light, when.full)+.95*dazzledBy(after, when.again, when.fullAgain)-shut);
}
/** While we swim up, the gas before the window hides less, 0 to 1, so that one sees home through it: the stars, the galaxy and the monoliths. */
export const clearAt = after => after < when.home ? soft(after, when.goes, when.goes+1.2) : 0;

/** While the gold falls through the plate she stands in its cool shade. */
const inShade = after => soft(after, when.half-.1, when.half)*(1-soft(after, when.backs+.3, when.backs+1.8));

/** Where the light of the star that comes through the window meets the wall of the well: the four corners of the window, sent along its light. */
function burningAt(rises) {
  const [x, y, z] = toStar(rises).map(v => -v), across = x*x+z*z;
  return corners.map(([a, b]) => { const along = a*x+b*z, far = (-along+Math.sqrt(along*along-across*(a*a+b*b-well.radius**2)))/across; return there([a+x*far, y*far, b+z*far]); }).reverse();
}
const corners = [[-window_.half, -window_.half], [window_.half, -window_.half], [window_.half, window_.half], [-window_.half, window_.half]], theWindow = corners.map(([x, z]) => there([x, -.05, z]));
/**
 * Surfaces of her cleft for whoever is in it, as `inBay` tells places: the window at its end, behind and above them; the shelves on one side of its mouth, along which the third gold goes, so that they burn from there far into the deep; and the round piece of the
 * shelves beside her that her lamp lights.
 */
const inHers = places => places.map(place => there(inBay(herBay, place)));
// Light scattered by the twelve ground edges. The warm strip under the lip
// also reaches the underside of the hand, reflected in the clear floor.
const caseLight = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([x, z]) =>
  there(plus(plus(plus(caseFrame[3], caseFrame[0], .205*x), caseFrame[2], .15*z), caseFrame[1], .20)));
const theEnd = inHers([[-1.5, -22, -34.8], [1.5, -22, -34.8], [1.5, -11, -34.8], [-1.5, -11, -34.8]]), theShelves = inHers([[1.6, -15, -20.9], [1.45, -15, -27], [1.45, -21, -27], [1.6, -21, -20.9]]), besideThem = inHers([[1.6, -16.2, -20.4], [1.5, -16.2, -23.2], [1.5, -20, -23.2], [1.6, -20, -20.4]]);
// The ground edges one shelf above the transfer. A soft reflected
// strip across the knuckles makes the turn of the glove legible.
const overCarrier = inHers([
  [-1.46, -17.68, -22.18], [-1.46, -17.43, -22.18],
  [-1.46, -17.43, -21.45], [-1.46, -17.68, -21.45],
]);
const [originOfHers, aheadInHers] = [[0, 0, 0], [0, 0, 1]].map(place => new T.Vector3(...inBay(herBay, place)));
aheadInHers.sub(originOfHers);
/**
 * What a LAMP lights of the shelves on her side of the cleft, as a square before them that shines back into it: always a little ahead of the lamp. The beam itself swings to and fro with whoever wears it, and a patch that followed it would jump from one side to the other.
 */
// The largest visible patch of amber is the swimmer's wing. As it
// turns through the dust its light slides over the two white suits.
function wingLight(after) {
  const age = swimmerSeconds(after);
  const [x, y, z] = larger(strokeTime(age));
  const edge = 1.32;
  const corners = inHers([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([dx, dy]) =>
    [x+edge*dx, y+.65*edge*dy, z]));
  const glow = soft(age, -.27, 1.95)*(1-soft(age, 8.8, 10.28));
  const touch = Math.exp(-4*(age-contact)**2);
  return { corners, colour:colours.burning.clone().multiplyScalar(glow*(.59+.51*touch)), onPeople:3.9 };
}

function poolOf({ at }) {
  const from = new T.Vector3(...at).sub(originOfHers), wall = -(cleft.half-.02), ahead = from.dot(aheadInHers)+.7, half = .55;
  return inHers([[wall, from.y+half, ahead-half], [wall, from.y+half, ahead+half], [wall, from.y-half, ahead+half], [wall, from.y-half, ahead-half]]);
}
/**
 * What shines AFTER so many seconds as a surface, for archive-shine.mjs: the window, silver with the stored light of the monoliths, and gold while the star shines through its thin film of dust; and the wall that burns. Between the shelves one sees neither. There
 * it is the blue window at the end of the cleft, and what her lamp or the star lights beside them. Nothing shines from where we are.
 */
export function surfacesAt(after) {
  const { gold, rises } = stagedAt(after), star = gold*eyesAt(after).star, silver = after < when.herFace ? .38*soft(after, when.inTheSky-.5, when.herFace-1.7) : after < when.full ? .13*(1-soft(after, when.light, when.full)) : moonAt(after);
  // Far from the window there is little of its silver, but there our eyes find more in it. By moonlight it is all that lights the two.
  // In the deep it stands far above them, and when the gold goes there, they go dark with the shelves.
  const byMoonlight = soft(after, when.dims, when.moonlit)*(1-gold), inTheDeep = after >= when.leaves && after < when.swims, window = { corners:theWindow, colour:colours.moon.clone().multiplyScalar(4*silver).add(colours.gold.clone().multiplyScalar(.9*star)), grows:[2.5, 8.5, 1+5*silver/(silver+star+.001)], onPeople:inTheDeep ? 1.1 : mix(1, after < when.leaves ? 3.5 : 2.6, byMoonlight) };
  const burns = colours.wall.clone().multiplyScalar(2*star), end = { corners:theEnd, colour:colours.moon.clone().multiplyScalar(.62), onPeople:mix(22, 3, gold) };
  // Their lamps stay on when the flash comes, but the gold outshines what they light on the shelves. A hand that touches these shelves gets much less of it, or it would burn out. That stays where it was in the last moment before.
  const pool = lamp => ({ corners:poolOf(lamp), colour:colours.lamp.clone().multiplyScalar(1.6*lamp.power*Math.max(0, 1-2*gold)), grows:[.75, 1.3, 5.6] });
  if (after >= when.swims && (after < when.half || after < when.half+1 && gold < .5)) return [end, ...stagedAt(Math.min(after, when.half-.02)).lamps.map(pool)];
  // First the star itself shines on the two through her plate. When they swing back to the mouth of the cleft, the burning shelves stand right beside them.
  if (after >= when.gathers && after < when.crosses) {
    const strip = soft(after, when.gathers+4, when.crosses-.61);
    return [
      end, { corners:besideThem, colour:colours.burning.clone().multiplyScalar(star), onPeople:1.2 },
      { corners:overCarrier, colour:colours.gold.clone().multiplyScalar(3.2*strip) },
    ];
  }
  if (after >= when.crosses && after < when.writes) {
    // The silver light catches their outstretched arms as they rise out of the gold.
    const intoBlue = soft(after, onReturn.sees-.19, when.writes-.55);
    const sources = [{ ...window, onPeople:3.5+7*intoBlue }, { corners:burningAt(rises), colour:burns, onPeople:2.4 }];
    if (after >= onReturn.sees) sources.push(wingLight(after));
    return sources;
  }
  if (after >= when.half && after < when.writes) return [end, beforeTheWall(after) ? { corners:besideThem, colour:colours.burning.clone().multiplyScalar(3.6*star), onPeople:mix(1, 7.5, beforeTheWall(after)) } : { corners:theShelves, colour:burns.multiplyScalar(.45*Math.min(1, Math.max(0, 2*gold-1)/.6)) }];
  // Separate the two small silhouettes against the gas.
  if (after >= when.writes && after < when.home) {
    const reach = soft(after, when.writes+3, when.goes+3);
    return [
      { ...window, onPeople:mix(15, window.onPeople, reach) },
      { corners:burningAt(rises), colour:burns, onPeople:mix(5.2, 2.6, reach) },
      wingLight(after),
    ];
  }
  if (after >= when.home) return [
    { corners:caseLight, colour:new T.Color(1.35, .86, .46) },
    { corners:caseLight.slice().reverse(), colour:new T.Color(.48, .34, .23) },
  ];
  return [window, { corners:burningAt(rises), colour:burns }];
}

/** Beside the wall that burns the two are lit by it alone, as by one great lamp on our left, 0 to 1. */
const beforeTheWall = after => after < when.faces ? soft(after, when.answers-.1, when.answers+.9) : 0;
/** How much of the star's own light our eyes find on the two. In the deep and in the mouth of the cleft their white cloth stands right in it beside the gold wall, and would be white and not golden. */
export const starOnPeople = after => {
  if (after >= when.writes) return .30;
  const behindGlass = soft(after, when.backs-1.35, when.backs+.55)*(1-soft(after, when.answers+.18, when.answers+.98));
  return mix(starBeside(after), .05, beforeTheWall(after))*(1-.42*behindGlass);
};
const starBeside = after => 1-.55*soft(after, when.leaves-.05, when.leaves)*(1-soft(after, when.swims, when.swims+1))-.42*soft(after, when.half, when.half+.3)*(1-.4*soft(after, when.answers, when.answers+1));

/** How much of their lamps' light they get. Between the shelves a lamp hangs right before a hand, which would burn out. */
export const lampsOnPeople = after => after >= when.home ? .80 : after >= when.swims && after < when.writes ? .085 : 1;

/** How much of the light in the lock comes up to the two while the pane of the door goes aside, 0 to 1. */
const fromTheLock = after => after > scenes.door && after < scenes.lock ? doorAt(begins+after).lock ?? 0 : 0;
/** Which light leads the picture, so that its shadows get as soft as they are: 0 the star, 1 her lamp, 2 his, which shines on her in the lock and before that gives its place to the light of the lock itself. */
export function leadsAt(after) {
  const { gold, lamps, place } = stagedAt(after);
  return gold > .02 ? 0 : fromTheLock(after) > 0 || place === 'lock' && lamps[1].power > .1 ? 2 : 1;
}
/** The gold as a light with sharp shadows. `live` sets it for a second, `goldAt` says how much of it there is, and `way` is the way to it in three.js. BOUNCE says where the wall burns and how strongly, for whoever paints a face: a point in its middle. What it throws on everything else comes from `surfacesAt`. LANTERN is the pale room of the lock when they sink out of it. */
export function createStar(scene) {
  const light = new T.SpotLight(colours.gold, 0, 0, Math.atan(spot/farAway), 0, 0), bounce = new T.PointLight(colours.bounce, 0, 0, 2), lantern = new T.PointLight(colours.lamp, 0, 0, 2), way = new T.Vector3();
  light.castShadow = true;
  light.shadow.mapSize.set(4096, 4096);
  Object.assign(light.shadow.camera, { near:farAway-12, far:farAway+60 });
  light.shadow.bias = -.00002;
  light.shadow.normalBias = .012;
  light.shadow.radius = 1.6;
  // Its shadows are drawn only while it shines, and once at the beginning, because whatever takes shadows needs a map of them.
  light.shadow.autoUpdate = false;
  lantern.userData.noHaze = true;
  lantern.position.set(0, -.70, 0);
  // BOUNCE only tells a place and a strength, so it is not in the scene. How many lights there are never changes: every material would have to be built anew for another number.
  scene.add(light, light.target, lantern);
  scene.userData.sun = light;
  return {
    light, bounce, lantern, way, goldAt:after => stagedAt(after).gold, eyesAt,
    live(after) {
      const { gold, rises } = stagedAt(after);
      way.copy(there(toStar(rises)));
      light.position.copy(way).multiplyScalar(farAway);
      light.intensity = 27*gold*eyesAt(after).star;
      light.shadow.needsUpdate = gold > 0 || !light.shadow.map;
      bounce.position.copy(there(patchAt(rises))).multiplyScalar(.97);
      bounce.intensity = 50*gold*eyesAt(after).star;
      lantern.position.set(0, -.70, 0);
      lantern.color.copy(colours.lamp);
      lantern.intensity = after >= when.dark && after < when.light ? 5.5*(1-soft(after, when.lampsDown-.3, when.lampsDown+.3)) : 0;
    },
  };
}

/** While the pane of the door goes aside, his lamp is off. So its LIGHT stands under them in the lock, white, as strong as it RISES, and the edge of the pane draws its shadow over both of them. */
function shineUp(light, rises) {
  light.position.set(.18, -1.30, .52);
  light.target.position.set(-.06, .60, -.45);
  Object.assign(light, { angle:40*degrees, penumbra:.8, intensity:74*rises });
  light.color.copy(colours.lock);
}
/** The two lamps in their hands, hers first: narrow, cold, with shadows. */
export function createLamps(scene) {
  const lamps = [0, 1].map(n => {
    const light = new T.SpotLight(colours.lamp, 0, 60, lampWide*degrees, .55, 2), halo = new T.PointLight(colours.lamp, 0, 6, 2);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    Object.assign(light.shadow.camera, { near:.06, far:40 });
    light.shadow.bias = -.0006;
    light.shadow.normalBias = .006;
    // A little of its light goes to all sides.
    scene.add(light, light.target, halo);
    return { light, halo };
  });
  return {
    lamps,
    /** INGAS is the state of the gas, see calmGas, and SHARE how much of it there is. */
    live(after, inGas, share) {
      stagedAt(after).lamps.forEach(({ at, aim, power = 1, inDust = power }, n) => {
        const { light, halo } = lamps[n], beam = inGas.lamps[n];
        beam.at.copy(there(at));
        beam.aim.copy(there(aim)).normalize();
        beam.power = share*inDust;
        light.position.copy(beam.at);
        light.target.position.copy(beam.at).add(beam.aim);
        // While she wipes, her lamp is a hand's length over the dust. There it is wide open and weak, and the lit dust throws its light back on both of them.
        const overDust = after < scenes.door && beam.aim.y < 0;
        // On their straps along the shelves they are turned to wide, so that a weak pool of light runs over the plates beside them.
        const wide = after >= when.swims-.5 && after < when.writes, own = overDust ? .024 : wide ? .22*power : power;
        light.angle = (overDust ? 58 : wide ? 52 : lampWide)*degrees;
        light.penumbra = overDust || wide ? 1 : .55;
        light.intensity = 46*own;
        light.color.copy(colours.lamp);
        const rises = n === 1 ? fromTheLock(after) : 0;
        if (rises > 0) shineUp(light, rises);
        halo.position.copy(beam.at).addScaledVector(beam.aim, overDust ? -beam.at.y/beam.aim.y-.05 : .05);
        // On its strap a lamp hangs right before the chest and must not light that.
        halo.intensity = overDust ? .16 : wide ? .012 : .22*Math.max(power, .45)*Math.min(1, 20*power);
      });
    },
  };
}
/** The night, and over the clear floor the blue light of the monoliths that stand around, low, and stronger from one side. In the hall their light comes through the window, see `surfacesAt`. */
export function createNight(scene) {
  const night = new T.HemisphereLight(colours.night, colours.deep, 0), crater = new T.SpotLight(colours.moon, 0, 0, 52*degrees, 1, 1);
  crater.position.set(-13, 3.1, -9);
  scene.add(night, crater, crater.target);
  return {
    live(after) {
      const { gold, place } = stagedAt(after);
      // Against the gold the two are dark, but their shade is blue, not brown.
      night.intensity = (after >= scenes.lock && after < scenes.dark ? .09 : .55*mix(.30-.25*soft(after, when.lampsDown, when.lampsDown+.4), 1, blueAt(after)))*(1-.6*gold*(1-.9*inShade(after)))*(1+1.9*inShade(after));
      // By moonlight the window alone makes bright and dark sides. What comes from everywhere is only as much as one needs to see that the dark side is there.
      night.intensity *= mix(1, mix(after < when.leaves ? 2.3 : mix(.85, .75, soft(after, when.goes-.4, when.goes+.4)), 1, gold), soft(after, when.dims, when.moonlit)*+(after < when.home));
      // In her cleft the gold comes from one side only. The other one stands in the blue of the glass around.
      night.intensity += (1.3-.8*beforeTheWall(after))*gold*soft(after, when.backs, when.backs+1.5)*+(after < when.writes);
      // When the two are called home the monoliths go dark, and they stand in the light of the case and of her lamp alone.
      const calledHome = .56*(1-afterglow(after));
      night.intensity *= 1-calledHome;
      crater.intensity = place === 'ground' || place === 'case' ? 5*(1-calledHome) : 0;
    },
  };
}
