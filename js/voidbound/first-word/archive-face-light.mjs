import { answered, at, inLight, inLock, page, sideTurns, touches } from './archive-face-moments.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { hangs } from './glass-lock-measures.mjs';
import { scenes, begins, gas } from './glass-scenes.mjs';

// What lights the faces of Sophia and Malik behind their visors, for the face engine: only what shines in that second, from where it really is. A light is { direction, key, fill, rim, modelled, eyes, mirrors }, as in portrait-pass.mjs: from where it comes in
// the portrait, how strong it is there, in the shade and along the outline, and what stands in the eyes.

/** The floor of the lock as a height in the hall, and when white light comes up out of it, see live/CONTINUITY.md. */
const floorOfLock = -hangs, opensUp = 356.6;
const mixed = (a, b, share) => a.map((v, i) => v+(b[i]-v)*share), times = (a, k) => a.map(v => v*k);

// --- One light at a time -------------------------------------------------------------------------------------------------------------------
/**
 * The cold light of a lamp that stands on this way from her eyes: so far to the right in our picture, so far down, and so far towards us. STRONG is 1 for a lamp in her own hand. It falls off over her cheek, and it stands in her eyes as a small gleam
 * on the side from which it comes.
 */
function byLamp([right, down, near], strong = 1) {
  const flat = Math.hypot(right, down) || 1, long = .60+.32*flat/Math.hypot(flat, near), direction = [right/flat*long, down/flat*long];
  return {
    direction, key:times([3.0, 3.45, 3.95], strong), fill:times([.060, .085, .145], .5+.5*strong), rim:times([.30, .42, .62], strong), modelled:1, eyes:times([.014, .017, .022], strong),
    mirrors:{ at:[.46*direction[0]/long, .10+.34*direction[1]/long, .085, .085], look:[.35, .7, 0, 0], colour:times([.80, .94, 1.05], Math.min(1, .35+.65*strong)), world:[0, 0, 0, .2] },
  };
}
/**
 * GOLD is how much of the star shines into the hall, 0 to 1. Without it she has the light that her own lamp throws back from her glove, faint and cold, from below. With it the burning wall lights her from one side, with the measures that glassLight in
 * clip 4's sophia.mjs has: hardly any light in the shade, and skin that stays skin. It is painted darker than it is shown, or the strands over her temple would run together into white.
 * The gold itself belongs to the rim. WALL is the way to that wall as it stands in the portrait: it says from which side the light comes, and when we stand between the two, that it comes from the front.
 */
function ofTheHall(gold, wall = [1, 0, 0]) {
  const side = Math.max(-1, Math.min(1, wall[0]/Math.hypot(...wall)/.26));
  return {
    direction:mixed([.34, .58], [.74*side, -.20-.12*(1-Math.abs(side))], gold), key:mixed([1.65, 2.0, 2.4], [2.9, 2.8, 2.7], gold), fill:mixed([.045, .080, .16], [.125, .098, .099], gold), rim:mixed([.14, .26, .48], [2.0, 1.1, .5], gold), modelled:1, eyes:mixed([.010, .013, .018], [.006, .0065, .008], gold),
    mirrors:{ at:mixed([.16, .40, .07, .045], [.44*side, -.26, .12, .085], gold), look:mixed([.5, .4, 0, 0], [.12, .55, -.18, -.10], gold), colour:mixed([.55, .68, .80], [1.3, 1.2, 1.05], gold), world:[0, 0, 0, .2] },
  };
}
/**
 * A large light on this WAY from the eyes, of a COLOUR and so STRONG, on a face that we see from 27 degrees beside the way it looks. What stands before the face lights it, the more so the more it stands before it; what stands behind it only draws its edge. In the shade there is the light
 * that comes from everywhere, ALL_ROUND.
 */
function shining(way, colour, strong, allRound) {
  const length = Math.hypot(...way) || 1, [x, y, near] = way.map(v => v/length), before = soft(.454*x+.891*near, -.42, .72), behind = soft(-near, -.35, .65), flat = Math.hypot(x, y) || 1, long = near > 0 ? .58+.36*flat : .95;
  return {
    direction:[x/flat*long, y/flat*long], key:times(colour, strong*before), fill:allRound, rim:times(colour, strong*(.22+.55*behind)), modelled:1, eyes:times(allRound, .05),
    mirrors:{ at:[.44*x, .02+.34*y, .13, .11], look:[.16, .5, -.18, -.10], colour:times(colour, .34*before+.05), world:[0, 0, 0, .2] },
  };
}
/** The colours of what shines in here, and what comes from everywhere while it does: the hall throws the gold back warm and weak, and the night blue. */
const colours = { gold:[1, .76, .46], pale:[.80, .92, 1.06], blue:[.30, .56, 1.15] }, warmShade = [.150, .118, .092], blueShade = [.060, .088, .150];
/**
 * The window of the vault behind them, with the star in it: a golden edge around hair and cheek. The rest of the face lies in the shade, and what one sees there is the breath of gold that the lit hall throws back.
 */
const againstTheWindow = way => shining(way, colours.gold, 5.2, warmShade);
/** The moonlight that falls into a cleft from the hall, for somebody who looks out: from the front and from above, as strong as on the suits. */
const fromTheFront = way => ({
  direction:byLamp(way).direction, key:[2.6, 3.5, 4.8], fill:[.19, .30, .56], rim:[1.6, 2.3, 3.3], modelled:1, eyes:[.006, .009, .015], mirrors:{ at:[.10, -.34, .07, .055], look:[.25, .6, 0, 0], colour:[.52, .72, 1.0], world:[0, 0, 0, .2] },
});
/**
 * Every helmet has two small lamps in its ring, left and right under the chin, warm and weak, so that the others can see who is in there. Where it is dark around one reads eyes and mouth by them, and beside any other light they are nothing. They come on by themselves when it gets dark. Only when the two want to see
 * whether there is light down there they turn them off, too.
 */
const ringLamps = {
  direction:[.14, .80], key:[.70, .62, .50], fill:[.030, .026, .021], rim:[.14, .12, .09], modelled:1, eyes:[.006, .005, .004], mirrors:{ at:[.15, .27, .035, .030], look:[.3, .7, 0, 0], colour:[.48, .42, .33], world:[0, 0, 0, .2] },
};
/** How much one sees of these small lamps at a second of the clip while there is so much GOLD, 0 to 1. */
export const ringLampsAt = (time, gold) => (1-gold)*(1-soft(time, at.lampsDown-.1, at.lampsDown+.2)*(1-soft(time, at.moonlit-.8, at.moonlit+.4)));
/** Before the first gold there is nothing but thin lines of silver, and one of them runs along her cheek, from the right. Only her eyes hold a spark of it. */
const glimmer = share => ({
  direction:[.96, -.10], key:times([.10, .15, .22], share), fill:times([.0045, .0070, .0125], .35+.65*share), rim:times([.80, 1.16, 1.60], share), modelled:1, eyes:times([.004, .006, .010], share), mirrors:{ at:[.34, -.06, .035, .05], look:[.3, .7, 0, 0], colour:times([.60, .84, 1.10], .75*share), world:[0, 0, 0, .2] },
});
/** Several lights at once, each { of, much }: they add up, and the strongest says from where the light comes and what stands in the eyes. */
function together(...lights) {
  const real = lights.filter(({ much }) => much > .001), weight = ({ of, much }) => much*(of.key[1]+.1), all = real.reduce((sum, one) => sum+weight(one), 0) || 1, most = real.reduce((a, b) => weight(b) > weight(a) ? b : a, real[0] ?? lights[0]), added = name => [0, 1, 2].map(i => real.reduce((sum, { of, much }) => sum+much*of[name][i], 0));
  return { ...most.of, direction:[0, 1].map(i => real.reduce((sum, one) => sum+one.of.direction[i]*weight(one)/all, 0)), key:added('key'), fill:added('fill'), rim:added('rim'), eyes:added('eyes') };
}
/**
 * The moonlight that falls through the window of the vault, above and behind them: a thin silver line along hair and temple, a breath of blue on the face, which the white suits and the walls throw back, and one tiny light in each eye. STRONG is how much of it our eyes see by now, 0 to 1, and
 * WINDOW the way to the window as it stands in the portrait. The light in the hollows of the eyes stays faint however well we see, or dark eyes would look milky.
 */
function moonlit(strong, [right, down]) {
  const flat = Math.hypot(right, down) || 1, [aside, over] = [right/flat, down/flat];
  return {
    direction:[.87*aside, .87*over], key:times([.36, .66, 1.24], strong), fill:times([.036, .076, .185], .25+.75*strong), rim:times([.62, 1.20, 2.00], Math.min(1.4, strong)), modelled:1, eyes:times([.010, .015, .026], Math.min(1, strong)),
    mirrors:{ at:[.30*aside, -.12+.26*over, .055, .045], look:[.25, .6, 0, 0], colour:times([.55, .82, 1.20], .30+.70*Math.min(1.6, strong)), world:[0, 0, 0, .2] },
  };
}
/** Wet eyes: along the lower lid stands a thin line of the light that is around, MUCH of it, 0 to 1. */
const withTears = (light, much) => much > 0 ? { ...light, mirrors:{ ...light.mirrors, world:[...times(light.mirrors.colour, 1.9*much), .44] } } : light;
/** The same light, stronger. */
const brighter = (light, much) => ({ ...light, key:times(light.key, much), fill:times(light.fill, much) });
/** The window stands behind them and lights no brow. But the gas between us and them is full of its light, and the pale ring around it, too: that is what one reads their eyes by, the more of it our eyes have USED themselves to, 0 to 1. */
const fromTheGas = (light, used) => ({ ...light, key:times(light.key, 1-.45*used), fill:times(light.fill, 1+2.1*used), rim:times(light.rim, 1-.25*used) });
/** From one light to another by a SHARE. */
export function blended(one, other, share) {
  const each = (a, b) => Object.fromEntries(Object.keys(a).map(key => [key, Array.isArray(a[key]) ? mixed(a[key], b[key], share) : typeof a[key] === 'object' ? each(a[key], b[key]) : a[key]+(b[key]-a[key])*share]));
  return each(one, other);
}
/**
 * The wall that burns lights somebody who turns to it from where it stands, on this WAY from their eyes: from the front, and from below. In a TIME of a third of a second our eyes get used to it, and before that it is too bright. It stands in both eyes as a small
 * golden window.
 */
function fromTheWall(way, time) {
  const { direction, mirrors:{ at:gleam } } = byLamp(way), length = Math.hypot(...direction), dazzles = 1+.40*(1-soft(time, at.fullAgain+.04, at.fullAgain+.42));
  return {
    ...ofTheHall(1, way), direction:direction.map(v => v/length*Math.min(.55, length)), key:times([4.9, 4.1, 3.0], dazzles), fill:times([.120, .098, .090], dazzles), rim:[1.0, .74, .48],
    mirrors:{ at:[gleam[0], gleam[1], .150, .115], look:[.14, .5, -.18, -.10], colour:[1.9, 1.35, .72], world:[0, 0, 0, .2] },
  };
}

// --- What there is of it at a second ---------------------------------------------------------------------------------------------------------
// live/CONTINUITY.md has a table that says for each second where the light comes from. This is that table for the two faces.

const minus = (a, b) => a.map((v, i) => v-b[i]), unit = v => times(v, 1/(Math.hypot(...v) || 1)), dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0);
/** How much of the beam of a lamp falls on a place, 0 to 1. */
const beamOn = ({ at:from, aim, power = 1 }, place) => power*soft(dot(unit(aim), unit(minus(place, from))), .950, .985);
/** The room in which a beam ends: how high its floor lies and how far away from the middle its wall stands, in metres. Out in the crater there is only the clear floor. */
const rooms = { lock:{ floor:floorOfLock, wall:1.24 }, crater:{ floor:0, wall:9 } };
/** Where the beam of a lamp meets the floor or the wall of a room, and how brightly this spot shines, as something that lights a face in its turn. */
export function spotOf({ at:from, aim, power = 1 }, { floor, wall } = rooms.lock) {
  const way = unit(aim), down = way[1] < -.05 ? (from[1]-floor)/-way[1] : 9, a = way[0]**2+way[2]**2 || 1e-6, b = from[0]*way[0]+from[2]*way[2], c = from[0]**2+from[2]**2-wall**2, far = Math.min(down, (Math.sqrt(Math.max(b*b-a*c, 0))-b)/a);
  return { at:from.map((v, i) => v+far*way[i]), shines:power/(1+far*far) };
}
/** In the small lock both lamps are turned down to a fifth and less, and our eyes are used to that. */
export const turnedDown = ({ power = 1, ...lamp }) => ({ ...lamp, power:Math.min(1, 6*power) });
/** In the lock: what her palm throws back while his beam lies on it, the spots that both beams make on floor and wall, and the lit gas of a beam that goes past close by. White suits and all the glass around them throw a little of it on. */
function inTheLock({ time, lamps:both, palm, seen }) {
  const [hers, his] = both.map(turnedDown), comes = soft(time, gas-.05, gas+.4), lights = [{ of:byLamp(seen(palm), 1.05), much:beamOn(his, palm) }];
  for (const lamp of [hers, his]) { const { at:spot, shines } = spotOf(lamp), way = seen(spot); lights.push({ of:byLamp(way, .45), much:Math.min(1, 1.5*shines*(.25+.75*comes)/(.5+Math.hypot(...way)**2)) }); }
  const past = seen(his.at.map((v, i) => v+.55*his.aim[i]));
  return together(...lights, { of:byLamp(past, .30), much:comes*his.power*1.3/(.6+Math.hypot(...past)**2) }, { of:byLamp([.3, .7, .6], .24), much:.35+.65*comes });
}
/** Out of the lock: its room over them, until its light goes out with their lamps, and then the silver lines. */
function underTheLock({ time, seen }) {
  const way = seen([0, -1.9, 0]), left = 1-soft(time, at.lampsDown-.3, at.lampsDown+.3);
  return together({ of:shining(way, colours.pale, 2.6/(.8+.3*Math.hypot(...way)**2), [.030, .040, .058]), much:left }, { of:glimmer(soft(time, at.glimmer, at.glimmer+1.6)), much:1-left });
}
/**
 * In the shaft. First gold: until she turns to him the wall that burns lies before her and lights her as it did before; then both hang against the window. In the moonlight between the two flashes the same window stands behind them, silver, and our eyes need a moment until they see their faces
 * again, LIFTED by so much. In the second gold it finds first his face. While she speaks it burns before her, low and a little to our right, like a fire: brow, nose and lower lip throw a soft shade upwards. The star behind her draws her edge, and what neither reaches is as blue as the hall.
 */
function inTheShaft(around, lifted) {
  const { time, wall, window, gold, seen } = around, used = soft(time, at.moonlit-.4, at.moonlit+.9), silver = fromTheGas(moonlit(.30+lifted*used, seen(window)), used), night = blended(glimmer(soft(time, at.glimmer, at.glimmer+1.6)), silver, soft(time, at.light, at.full+.1));
  if (gold <= 0) return night;
  const turned = soft(time, sideTurns+.15, sideTurns+2.0), first = blended(ofTheHall(1, seen(wall)), againstTheWindow(seen(window)), turned), second = blended(ofTheHall(1, seen(wall)), againstTheWindow(seen(window)), soft(time, at.drawsBack+.3, at.drawsBack+1.8));
  // Skin shows a colour sooner than a white suit does, so the face would stay blue while the suit is gold. It takes the gold earlier in its rise, and both turn in the same pictures.
  return blended(night, time < at.parts ? first : time < at.speaks ? second : together({ of:shining(seen(wall), colours.gold, 3.5, [.052, .062, .094]), much:1 }, { of:againstTheWindow(seen(window)), much:.8 }), time > at.moonlit ? 1-(1-gold)**2.6 : gold);
}
/**
 * Between the shelves. The silver of the hall comes from the mouth of the cleft. The third gold comes over our shoulder, forty degrees high, straight in to them. When they have seen that the shelves on both sides of the mouth burn, too, these draw a warm edge on either cheek.
 */
function inTheCleft({ time, gold, star, window, seen }) {
  const night = fromTheFront(seen(window));
  if (gold <= 0) return night;
  const burn = soft(time, at.answers+.2, at.answers+1.6);
  const [x, y] = unit(star), front = { ...shining(star, [1, .90, .74], 9.0, [.105, .108, .130]), direction:[x, .76*y] };
  // The outline of a face is hair above and skin below. So much gold along it would turn black hair red.
  const edged = ({ rim, ...light }, much) => ({ ...light, rim:times(mixed(rim, [rim[1], rim[1], rim[1]], .45), much) });
  // As long as one sees both small before the wall that burns, this wall is their lamp, from our left, to which both have turned. Of the star itself only a little gets round to our side.
  const wall = soft(time, inLight.sees+.1, inLight.turns+.7)*(time < at.faces), fromTheWall_ = { ...shining([.80, .06, .60], colours.gold, 6.2, [.050, .060, .100]), rim:[1.5, 1.15, .70] };
  if (wall > 0) return blended(edged(together({ of:front, much:1 }), .30), fromTheWall_, wall);
  return blended(night, edged(together({ of:front, much:1 }, { of:shining([-.93, .05, .12], colours.gold, 3.0, [.022, .016, .010]), much:burn }, { of:shining([.95, .02, .05], colours.gold, 1.7, [.012, .009, .006]), much:burn }), .30), gold);
}
/** Beside the case: her lamp on the ground, the one in the case, which shines up, and the blue of the monoliths all around. */
const besideTheCase = ({ lamps:[hers, his], seen }) => together({ of:byLamp(seen(hers.at), .70), much:1 }, { of:byLamp(seen(his?.at ?? hers.at), .22), much:his ? .6 : 0 }, { of:shining([-.8, .1, .2], colours.blue, .32, blueShade), much:1 });
/**
 * In the crater, before the door is open: her lamp shines on the clear floor before them. She is NEAR to it, 1, and has its light in her face. He kneels behind it, 0, and has only what floor, dust and her white suit throw back from its spot, from below. The monoliths stand blue and low all around. When the door opens,
 * white light comes up out of the lock.
 */
function inTheCrater({ time, lamps:[hers], seen }, near) {
  const { at:spot, shines } = spotOf(hers, rooms.crater), way = seen(spot);
  return together({ of:byLamp(seen(hers.at)), much:near }, { of:byLamp(way, .55), much:(1-near)*Math.min(1, 1.6*shines/(.4+Math.hypot(...way)**2)) }, { of:shining([-.75, .18, .30], colours.blue, .55+.75*(1-near), blueShade), much:1-.7*near }, { of:byLamp([.05, 1, .42], .95), much:soft(time, opensUp, opensUp+.5) });
}

/** Whoever films dark skin and light skin side by side gives the dark one more, so that both can be read. */
const forDarkSkin = 1.6;
/** How much of the star's light comes to somebody through her plate, 0 to 1: to her until she moves it away, and then for a moment to him. Clear glass keeps a sixth of it. */
const throughThePlate = { hana:time => soft(time, page, page+.35)*(1-soft(time, inLight.moves, inLight.letsGo)), pilot:time => soft(time, inLight.onHim-.15, inLight.onHim)*(1-soft(time, inLight.sees-.35, inLight.sees)) };
const inTheStarlight = (who, around) => brighter(inTheCleft(around), 1-.17*throughThePlate[who](around.time));
/** On the way down to the shelves the light of the shaft goes over into that of the cleft. */
const intoTheDeep = (around, light) => around.time < at.leaves+.8 ? light : blended(light, inTheCleft(around), soft(around.time, at.leaves+.8, at.leaves+3.2));
function onHer(around) {
  const { time, gold } = around;
  if (time < begins+scenes.lock) return inTheCrater(around, 1);
  if (time < begins+scenes.dark) return inTheLock(around);
  if (time < at.inTheSky) return underTheLock(around);
  if (time > at.home) return withTears(besideTheCase(around), soft(time, touches+.6, touches+1.5)*(1-soft(time, at.looksUp-.3, at.looksUp+.3)));
  if (time > page) {
    // Her lit gloves, the collar and the white chest throw a trace of the gold back from below, as long as the plate keeps the light itself off her.
    const behind = throughThePlate.hana(time)*gold, light = inTheStarlight('hana', around);
    return { ...light, fill:light.fill.map((v, i) => v+[.30, .25, .18][i]*behind) };
  }
  return withTears(intoTheDeep(around, brighter(inTheShaft(around, 3.0), 1-.38*(1-gold)*soft(time, at.moonlit-.4, at.moonlit+.9))), soft(time, answered+.5, answered+1.5)*(1-soft(time, at.leaves+.2, at.leaves+1)));
}
function onHim(around) {
  const { time, gold, wall, seen } = around;
  // Until the door opens she is between him and her lamp.
  if (time < inLock.from) return brighter(inTheCrater(around, 0), forDarkSkin);
  if (time < inLock.to) return inTheLock(around);
  if (time < at.inTheSky) return underTheLock(around);
  if (time > at.home) return brighter(besideTheCase(around), forDarkSkin);
  if (time > page) return brighter(inTheStarlight('pilot', around), 1+.25*gold);
  const share = gold*soft(time, at.parts, at.again)*(1-soft(time, at.drawsBack+.9, at.drawsBack+2.9))*(time < at.speaks), light = brighter(inTheShaft(around, 2.7), 1.25+.45*gold);
  return intoTheDeep(around, share > 0 ? blended(light, fromTheWall(seen(wall), time), share) : light);
}
/**
 * What lights somebody at a second, for the face engine. LAMPS are the two lamps as { at, aim, power }, hers first, PALM is her open hand, STAR the way to the star as it stands in the portrait, WALL the place on the wall that burns,
 * WINDOW the eye of the vault, GOLD how much of the star shines, and SEEN tells of a place in the archive where it stands in our picture, seen from the eyes: to the right, down, and towards us.
 */
export function lightAt(who, time, around) {
  const his = who === 'pilot';
  return together({ of:(his ? onHim : onHer)({ time, ...around }), much:1 }, { of:ringLamps, much:ringLampsAt(time, around.gold)*(his ? forDarkSkin : 1) });
}
