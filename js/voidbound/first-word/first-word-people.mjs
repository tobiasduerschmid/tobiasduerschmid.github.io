// The crew in clip 3, drawn into the picture: where somebody's portrait stands, how large it is, and in what light. What they do is in first-word-acting.mjs.
import { createLightWrap } from '../light-wrap.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { layout } from '../film-stage.mjs';
import { hasLooseHair } from '../loose-hair.mjs';
import { takeOf } from './first-word-acting.mjs';
import { edgeLight, focusPeople, showFace, showsFaces } from './first-word-faces-shown.mjs';

const { width:W, height:H } = layout, scaled = (list, by) => list.map(v => v*by);
/** The same light with only a SHARE of its strength. What the eyes mirror gets weaker with it. */
export function dimmed(light, share) {
  const { direction, modelled, mirrors, ...colours } = light, weaker = Object.fromEntries(Object.entries(colours).map(([name, colour]) => [name, scaled(colour, share)]));
  return { ...weaker, direction, ...(modelled === undefined ? {} : { modelled }), ...(mirrors ? { mirrors:{ ...mirrors, colour:scaled(mirrors.colour, share), world:mirrors.world.map((v, i) => i < 3 ? v*share : v) } } : {}) };
}
const mix = (a, b, way) => a+(b-a)*way, mixed = (a, b, way) => a.map((v, i) => mix(v, b[i], way)), dark = [0, 0, 0];
/** From one light to another, WAY from 0 to 1. */
export function blended(a, b, way) {
  if (way <= 0) return a;
  if (way >= 1) return b;
  const names = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(name => name !== 'modelled' && name !== 'mirrors');
  return { ...Object.fromEntries(names.map(name => [name, mixed(a[name] ?? dark, b[name] ?? dark, way)])), modelled:mix(a.modelled ?? 0, b.modelled ?? 0, way), mirrors:Object.fromEntries(['at', 'look', 'colour', 'world'].map(name => [name, mixed(a.mirrors[name], b.mirrors[name], way)])) };
}

const same = where => where, lightWrap = createLightWrap();
/**
 * The portrait of a TAKE at a TIME. AT is the middle of its square on the layout and SIZE how wide that is. Everybody was painted looking to the right; whoever is MIRRORED looks to the left. LAMP is how much
 * of the LIGHT falls on them and SEEN how solid they are. CUT is how much of the square is shown from above. Light from the picture BEHIND spills over their edge. FINE is how many pixels one unit of the layout gets.
 * PIXELS is how many it gets in all, if that is not only up to its own size, see `samePixels`.
 * SHOWN tells where the face stands if the browser is better at showing its own canvas, see first-word-faces-shown.mjs: { stage, which, blur, place }, PLACE makes its place on the layout out of that on the sheet.
 * Nobody else may be drawn on the same canvas after that in the same picture. STILL says for how many milliseconds the light on their edge can stay as it is. Returns whether their own canvas is shown.
 */
export function drawPortrait(pen, faces, fine, take, time, { at:[x, y], size, mirrored = false, light, lamp = 1, seen = 1, cut = .985, pixels = fine*size, behind, shown, still = 0 }) {
  if (seen <= 0 || x+.36*size < 0 || x-.36*size > W) return;
  const left = x-size/2, top = y-size/2, share = Math.min(cut, (H-top)/size);
  if (share <= 0) return;
  const pose = take.pose(time), loose = hasLooseHair(take.who) ? { ...pose, hairLag:take.hairLag(time), clock:time } : pose, face = faces.draw(take.who, loose, pixels, lamp < 1 ? dimmed(light, lamp) : light, share);
  if (!face) return;
  if (showsFaces && shown && (!behind || still)) {
    const { place = same, ...where } = shown, edge = behind && edgeLight(size, still, own => { own.translate(-left, -top); own.globalAlpha = lamp; lightWrap(own, face, share, behind, W, { left, top, size, mirrored, strong:.52 }); });
    showFace(shown.stage, shown.which, face, { ...where, ...place({ left, top, size }), share, mirrored, seen, edge });
    return true;
  }
  pen.save();
  pen.globalAlpha = seen;
  if (mirrored) { pen.translate(2*x, 0); pen.scale(-1, 1); }
  pen.drawImage(face, 0, 0, face.width, face.height*share, left, top, size, size*share);
  pen.restore();
  if (!behind) return;
  pen.save();
  pen.globalAlpha = seen*lamp;
  lightWrap(pen, face, share, behind, W, { left, top, size, mirrored, strong:.52 });
  pen.restore();
}

/**
 * Somebody steps into the picture at FROM and leaves it again after TO. A face that one can see through would be a ghost, and a black one a hole in the picture, so they are solid all the time: AWAY says how far
 * they still are beside the picture, from 0 to 1, and LAMP how much light they have on the way.
 */
export function comesAndGoes(time, from, to, { into = .40, out = .36, least = .30 } = {}) {
  const missing = into ? 1-Math.min(1, Math.max(0, (time-from)/into)) : 0, gone = out ? Math.min(1, Math.max(0, (time-to)/out)) : 0, away = Math.max(missing**2.4, gone**2.4);
  return { lamp:mix(1, least, Math.max(soft(missing, .2, 1), soft(gone, 0, .7))), away, there:time >= from && time < to+out };
}

/**
 * People who stand in a room, seen by a camera that moves. Places are [to the right, down, away] in portraits of the size that somebody has who stands one unit away, and the CAMERA has such a place, too.
 * `portrait` says where their portrait lies on the layout.
 */
export function standsAt([x, y, z], camera = [0, 0, 0], sizeAtOne = 1000) {
  const size = sizeAtOne/(z-camera[2]);
  return { at:[W/2+(x-camera[0])*size, H/2+(y-camera[1])*size], size };
}

/** A portrait ends at the chest. Of somebody who stands farther away one would see more, so what is below lies in the dark. */
function darkBody(pen, [x, y], size, seen = 1) {
  const shoulders = y+.30*size, shade = pen.createLinearGradient(0, shoulders, 0, y+.47*size);
  for (const [at, share] of [[0, 0], [.45, .75], [1, 1]]) shade.addColorStop(at, `rgba(4,4,7,${share})`);
  pen.save();
  pen.globalAlpha = seen;
  pen.fillStyle = shade;
  pen.beginPath();
  pen.moveTo(x-.47*size, 920);
  pen.lineTo(x-.45*size, y+.42*size);
  pen.quadraticCurveTo(x-.36*size, shoulders, x, shoulders);
  pen.quadraticCurveTo(x+.36*size, shoulders, x+.45*size, y+.42*size);
  pen.lineTo(x+.47*size, 920);
  pen.fill();
  pen.restore();
}
// How far hair and beard of each portrait reach to the left and to the right of its middle, as shares of its size. Farther below are the shoulders, which are nearly as wide as the picture.
const reaches = { captain:[.366, .285], hana:[.315, .256], pilot:[.257, .296], engineer:[.416, .378] }, shoulders = .80, moves = .03;
/** Whether anything of somebody can be in the picture. A portrait is much larger than what one sees of it. */
function isSeen(who, x, y, size, mirrored, blur) {
  const [left, right] = (H-y)/size+.5 > shoulders ? [.5, .5] : mirrored ? reaches[who].toReversed() : reaches[who], more = moves*size+3*blur;
  return x+right*size+more > 0 && x-left*size-more < W;
}
/** Whoever is out of focus needs no more pixels than the blur leaves over. */
const finenessOf = blur => blur > 7 ? .4 : blur > 3 ? .6 : 1, wider = blur => 1+.004*blur;
/**
 * How many pixels each of several PEOPLE gets, [name of the take, place, how far out of focus], who are in one picture as the CAMERA sees it, mirrored. Everybody but Sophia is drawn on the same canvas, and
 * two sizes in one picture would make the browser build that canvas anew twice for every picture: 20 milliseconds. So all get as many as the one who needs most.
 */
export function samePixels(stage, camera, people) {
  const needs = people.filter(([, place]) => place[2]-camera[2] >= .2).map(([name, place, blur]) => { const { at:[x, y], size } = standsAt(place, camera); return isSeen(takeOf(name).who, x, y, size, true, blur) ? stage.fineness*finenessOf(blur)*size/wider(blur) : 0; });
  return Math.max(0, ...needs) || undefined;
}
/**
 * Somebody in a room, on a SHEET of their own, at a PLACE as in standsAt, BLUR units out of focus. LAST says that
 * nobody of the crew is drawn after them in the same picture. */
export function personAt(stage, time, name, sheet, place, camera, blur, { body = false, seen = 1, last = false, ...more } = {}) {
  const far = place[2]-camera[2];
  if (far < .2) return;
  // Right before the lens somebody is a dark shape, but nobody is ever made of glass.
  const { light, ...rest } = more, lamp = mix(.12, 1, soft(far, .34, .74));
  const { at:[x, y], size } = standsAt(place, camera), larger = wider(blur), centre = [W/2, H/2];
  if (!isSeen(takeOf(name).who, x, y, size, more.mirrored, blur)) return;
  const at = [x, y].map((v, i) => centre[i]+(v-centre[i])/larger), pen = stage.foreground(sheet);
  if (body) darkBody(pen, at, size/larger, seen);
  const unscaled = ({ left, top, size:one }) => ({ left:centre[0]+(left-centre[0])*larger, top:centre[1]+(top-centre[1])*larger, size:one*larger }), shown = last && !body && { stage, which:sheet, blur:blur > .6 ? blur : 0, place:blur > .6 ? unscaled : undefined };
  const own = drawPortrait(pen, stage.faces, stage.fineness*finenessOf(blur), takeOf(name), time, { at, size:size/larger, seen, shown, light:lamp < 1 ? dimmed(light, lamp) : light, ...rest });
  if (!own) focusPeople(stage, sheet, blur > .6 ? blur : 0, 1, blur > .6 ? larger : 1);
}
