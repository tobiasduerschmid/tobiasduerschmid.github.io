// Takes 4 and 7 of clip 3: the camera goes back from the shining crater, and the window of the bridge, through which we have looked, passes by. Inside stand the people who have just read, before the blue that
// comes from below. Places are [to the right, down, away] as in first-word-crew-shelves.mjs. What is outside is so far away that it stands still while we travel.
import { soft } from '../cold-plates-cameras.mjs';
import { ground } from '../crater-shape.mjs';
import { crest, crestAlone } from './first-word-crew-hangar.mjs';
import { inPicture, looking } from './library-cameras.mjs';
import { emptyPart } from './library-valley-places.mjs';
import { craterLight, craterOnSophia, firstGold, goldOnSophia } from './first-word-crew-light.mjs';
import { drawRadio, radioDrawings } from './first-word-crew-radio.mjs';
import { going, lazily, mix, onceForAll, places, restlessFor } from './first-word-crew-moves.mjs';
import { glassAt } from './first-word-crew-frame.mjs';
import { blurAt, finenessFor } from './first-word-crew-shelves.mjs';
import { fromAboard, views } from './first-word-library-shots.mjs';
import { pressesTheKey } from './first-word-acting.mjs';
import { blended, dimmed, personAt, samePixels } from './first-word-people.mjs';
import { ends, said, shot } from './first-word-times.mjs';
import { drawLookedUp, photograph } from './reading-cards.mjs';
import { drawManual } from './reading-manual.mjs';


// --- The window ----------------------------------------------------------------------------------------------------------------
/** From so near to the glass one sees nothing of the window around it. */
const nearest = .75, near = glassAt-nearest;
/** How far the lens is open before the window: the faces are sharp, and one still sees what the frame and the switches behind them are. */
const open = 8;
const canvas = (width, height) => { const made = Object.assign(document.createElement('canvas'), { width, height }); return [made, made.getContext('2d')]; };
/** Something that the ship's screen shows on the glass, drawn on the layout of the film, as a picture for the painter. */
function onTheGlass(stage, name, draw, fine = 1) {
  const made = pages[name] ??= canvas(1600*fine, 900*fine), [sheet, pen] = made;
  pen.reset();
  pen.scale(fine, fine);
  draw(pen);
  return stage.hand(name, sheet);
}
const pages = {};

// --- One moment ------------------------------------------------------------------------------------------------------------------
/** What one sees through the glass: the last moment of the shot before, painted once for all shots at the window. CHANGED makes something else of that moment. */
const outside = (stage, name, shotName, time, changed = moment => moment) => onceForAll(stage, `${name} ${shotName}`, () => { const { lamps, ...now } = views[shotName]().moment(time); return stage.paint('valley', time, changed(now), { glow:false }) && (!lamps || stage.paint('lamps', time, { lamps }, { glow:false })) && stage.photograph(`${name} ${shotName}`, stage.scenery.width); });
/** The next count begins, and the star reaches the far crest: the same golden mountains that one sees out of the shuttle bay a moment later. This strip of their picture stands on the horizon: left, top, wide, high. */
const goldenCrest = { part:[0, .27, 1, .26], at:[-.02, .145, 1.04, .27], fades:.10 };
/** The middle of the place where nothing stands, on the ground. */
const place = [emptyPart[0], ground(emptyPart[0], emptyPart[1]), emptyPart[1]];
/** The camera of the last picture, WAY nearer to the empty place and higher over it, from 0 to 1. */
function nearerTo(camera, way) {
  if (!way) return camera;
  const eye = places(camera.eye, [place[0]-13.5, place[1]+12.5, place[2]+7.2], way), ahead = camera.look.slice(6).map(v => -v), to = [place[0], place[1]+.9, place[2]].map((v, i) => v-eye[i]), long = Math.hypot(...to);
  return looking(eye, places(ahead, to.map(v => v/long), way), camera.focal);
}
/** Where the drawing lies on the empty place: its ground goes across the middle of what one sees of it, and its plate ends before the stones that stand in front. */
const inThePlace = camera => [[.75, -.80], [.75, .80], [-1.55, -.80]].map(([ahead, side]) => inPicture(camera, [place[0]+ahead, place[1], place[2]+side*emptyPart[3]]));
const far = 50, wider = 1.05, lies = [(1-wider)/2, (1-wider)/2, wider, wider], everything = { part:lies, at:lies };
/** Right at the glass one looks through it and sees nothing of it, like in the shots before and after. It shows while the CAMERA steps back. */
const paneSeen = camera => 1-soft(camera[2], .25, nearest-.02);
/** The window with everything before and behind it. SEEN are the pictures of what is outside, each with its share of the light and, if it is only a part of the view, where that lies, SCREEN is a picture on the glass, SHINES how bright the crater still is, GOLD how far the first sun has come, and PANE how much one may see of the glass itself: nothing while somebody reads what stands on it. */
function drawWindow(stage, time, { camera, sharp, wide, seen, shines, screen, screenLight = 1, gold = 0, pane = 1 }) {
  // Something that is so far away stands still while we travel.
  const pictures = seen.filter(([, share]) => share > 0).map(([picture, share, { part, at:[x, y, w, h], fades } = everything]) => ({ at:[camera[0]+(x+w/2-.5)*1.6*far, camera[1]+(y+h/2-.5)*.9*far, camera[2]+far], size:[1.6*far*w, .9*far*h], part, fades, picture, light:shines*share, solid:0, edge:0 }));
  if (screen) pictures.push({ at:[0, 0, glassAt+.002], size:[1.6*near, .9*near], picture:screen, light:screenLight, solid:screenLight, edge:0 });
  return stage.paint('shelves', time, { hall:{ camera, sharp, wide, pictures } }, { glow:false }) && stage.paint('window frame', time, { camera, sharp, wide, blue:.8*shines, gold:.7*gold, lamps:1, glass:pane*paneSeen(camera), scratched:[.05*shines+.22*gold, .20*shines+.13*gold, .60*shines+.05*gold] }, { glow:false });
}
const speaks = (time, ...parts) => Math.max(...parts.map(part => soft(time, said(part)-.45, said(part)+.1)*(1-soft(time, ends(part)+.2, ends(part)+1.0))));

// --- Take 4: three meanings ------------------------------------------------------------------------------------------------------------
const malik = [1.78, .10, 1.10], captain = [.43, .035, 1.05], sophia = [-.50, .15, 1.0];
/** Behind this place of the camera Malik is no longer in the picture, and Sophia not yet. */
const between = .56;
const meanings = lazily(() => {
  const { from } = shot('14-one-count'), pilot = 'Then the little one left', first = 'Or it hasn’t', us = 'Or the little one is us', worries = 'That’s what worries me', decoded = 'Captain, I’ve decoded', under = 'Under the surface', order = 'Well, a spider', count = said('The next count');
  return {
    // Father and daughter stand side by side, and both are whole in the picture. Whoever speaks has the light and the lens.
    camera:going([0, 0, nearest], [[from, from+2.6, [1.48, 0, 0]], [said(first)-1.1, said(first)+1.3, [.03, 0, .02]], [ends(first)-.4, said(us)+.6, [-.07, 0, .06]], [ends(us)-.1, said(worries)+.9, [.02, 0, .05]], [said(decoded)-.1, said(decoded)+2.0, [0, 0, .52]], [said(under)-.8, said(under)+.8, [0, 0, nearest]], [ends(under)+.55, said(order)+1.6, [0, 0, 0]], [said(order)+1.6, shot('14c-go-down').to, [.02, 0, .06]]], places),
    // One over the place in the room at which the lens is sharp.
    sharp:going(1/60, [[from+.6, from+2.0, 1/malik[2]], [said(first)-.7, said(first)+.4, 1/captain[2]], [ends(first)+.3, said(us)-.1, 1/sophia[2]], [ends(us), said(worries)+.2, 1/captain[2]], [said(decoded)+.1, said(decoded)+1.4, 1/glassAt], [said('Where they left one')-.3, said('Where they left one')+.5, 1/60], [ends(under)+.8, said(order)+1.0, 1/captain[2]]], mix),
    /** The two are beside the picture as long as the drawing stands on the glass, and the lens is nearly shut, so that drawing and crater are both sharp. */
    aside:time => soft(time, said(decoded)-.1, said(decoded)+1.8)*(1-soft(time, ends(under)+.7, said(order)+1.5)),
    /** At first the Captain stands farther to the right. So we go past him, and nobody is there out of nothing. */
    comes:time => .16*(1-soft(time, from+.4, from+2.6)),
    /** Kite says where the plates lie, and the whole crater comes nearer, until the empty place is the clearest thing in the picture. */
    nearer:time => soft(time, said(under)+.4, said('Where they left one')+.9)*(1-soft(time, ends(under)+.6, said(order)+2.6)),
    shines:time => mix(1, .55, soft(time, said(order), said('half an hour')+1)), cards:time => 1-soft(time, from+.7, from+2.2),
    /** He pulls the intercom up to him when he sends her, and with his word the channel to the pods is open. */
    comesUp:time => soft(time, said('Go down, Sophia')-.55, said('Go down, Sophia')+.45), channel:time => soft(time, said('your pods')+.05, said('your pods')+.2),
    /** The first light of the next count, on the rim of the crater and on both of them. */
    gold:time => soft(time, count-.2, count+2.2),
    // At first everything outside is sharp, as in the picture before.
    opens:time => soft(time, from+.1, from+2.0),
  };
});
/** So long after its beginning the drawing of the manual stands still, and nobody sees it if the film stops for a moment. */
const standsStill = 3.2;
/** Draws right on the upper sheet what stands on the glass, as the CAMERA sees it: that needs no picture for the graphics card, and it is as fine as the screen. */
function straightOnTheGlass(stage, camera, draw) {
  const pen = stage.foreground(1), size = near/(glassAt-camera[2]);
  pen.save();
  pen.translate(800-1000*camera[0]/(glassAt-camera[2]), 450);
  pen.scale(size, size);
  pen.translate(-800, -450);
  draw(pen);
  pen.restore();
}
function threeMeanings(stage, time) {
  const calmAt = shot('14b-the-manual').from+standsStill;
  // What comes next is large, and the film asks for it when the manual begins, just while we go up to the glass.
  restlessFor(time > calmAt-standsStill-.1 ? Math.max(0, calmAt-time) : 0);
  if (time > calmAt+.5) crestAlone(stage);
  if (time > calmAt+1) crest(stage);
  const { from } = shot('14-one-count'), last = from-.02, now = meanings(), gold = now.gold(time), leaves = 1-soft(time, from+.2, from+1.2);
  // Whoever jumps right to this shot has no photographs for the cards yet.
  photograph(stage, last);
  const seen = [[leaves > 0 && outside(stage, 'outside', '13c-looked-up', last), leaves], [leaves < 1 && outside(stage, 'outside alone', '13c-looked-up', last, fromAboard), 1-leaves], [gold > 0 && crestAlone(stage), 1.6*gold/Math.max(.2, now.shines(time)), goldenCrest]];
  const nearer = now.nearer(time), outThere = views['13c-looked-up']().moment(last), eye = nearerTo(outThere.camera, nearer);
  if (seen.some(([picture, share]) => share > 0 && !picture)) return false;
  const camera = now.camera(time), sharp = Math.max(.5, 1/now.sharp(time)-camera[2]), aside = now.aside(time), wide = mix(mix(1, open, now.opens(time)), 3, aside), shines = now.shines(time), cards = now.cards(time), untouched = time < from+.3;
  const screen = !untouched && cards > 0 && stage.once('cards', () => onTheGlass(stage, 'cards on the glass', pen => drawLookedUp({ ...stage, scenery:stage.scenery, foreground:() => pen }, last, views['13c-looked-up']().moment(last).camera), 2));
  // Right at the glass one sees nothing of the window, and the crater fills the picture.
  const atTheGlass = nearer > 0 && camera[2] > nearest-.001, fineness = atTheGlass ? 1 : finenessFor(blurAt(far, sharp, wide)), crater = () => stage.paint('valley', time, { ...fromAboard(outThere), camera:eye, fineness }, { glow:false });
  if (nearer > 0 && !atTheGlass) seen[1][0] = crater() && stage.photograph('the crater from nearer', Math.round(fineness*stage.scenery.width));
  if (!(atTheGlass ? crater() : drawWindow(stage, time, { camera, sharp, wide, seen, shines, screen, screenLight:cards > 0 ? cards : 1, gold, pane:1-aside }))) return false;
  // For the first moment the cards are drawn just as in the shot before, only on a glass that goes away from us. So nobody sees where this shot begins.
  if (untouched) straightOnTheGlass(stage, camera, () => drawLookedUp(stage, last, outThere.camera));
  const lit = (share, light = craterLight) => dimmed(light, shines*mix(.30, 1, share)*(1-.6*aside)), hazeOf = place => blurAt(place[2]-camera[2], sharp, wide), withMalik = time < said('Or it hasn’t') || camera[0] > between, he = [captain[0]+.36*aside+now.comes(time), ...captain.slice(1)];
  const pixels = withMalik ? samePixels(stage, camera, [['Malik is glad', malik, hazeOf(malik)], ['the Captain hears a call', he, hazeOf(he)]]) : undefined;
  const person = (name, sheet, place, light, more) => personAt(stage, time, name, sheet, place, camera, hazeOf(place), { light, mirrored:true, ...more });
  if (withMalik) person('Malik is glad', 1, malik, lit(speaks(time, 'Then the little one left')), { pixels });
  else person('Sophia understands', aside > 0 ? 0 : 1, [sophia[0]-.30*aside, ...sophia.slice(1)], blended(lit(Math.max(.25, speaks(time, 'Or the little one is us')), craterOnSophia), dimmed(goldOnSophia, .8), .6*gold), { mirrored:false, last:true });
  person('the Captain hears a call', 0, he, blended(lit(Math.max(.2, speaks(time, 'Or it hasn’t', 'That’s what worries me', 'Well, a spider'))), firstGold, .85*gold), { pixels, last:true });
  drawRadio(stage, 0, { camera, blur:hazeOf(captain), shines:shines*(1-.6*aside), below:.5*(1-now.comesUp(time)), open:now.channel(time) });
  // Now the upper sheet belongs to the drawing.
  if (aside > 0) straightOnTheGlass(stage, camera, pen => drawManual(pen, time, inThePlace(eye)));
  return true;
}

// --- Take 7: he turns to us --------------------------------------------------------------------------------------------------------------
const alone = [.44, .040, 1.05];
const lastMove = lazily(() => { const { from } = shot('19-architect'), turns = said('Architect, I promised'); return { camera:going([-.17, 0, nearest], [[from, said('Sophia, say again?')+1.3, [.40, 0, .02]], [turns-.5, shot('19-architect').to+1, [.42, .005, .13]]], places), sharp:going(1/60, [[from+.3, from+1.4, 1/alone[2]]], mix), opens:time => soft(time, from+.1, from+1.4) }; });
function heTurnsToUs(stage, time) {
  const { from, to } = shot('19-architect'), leaves = 1-soft(time, from+.15, from+.75), seen = [[leaves > 0 && outside(stage, 'outside', '18-the-last-burst', from-.02), leaves], [leaves < 1 && outside(stage, 'outside alone', '18-the-last-burst', from-.02, fromAboard), 1-leaves]];
  if (seen.some(([picture, share]) => share > 0 && !picture)) return false;
  const { camera:goes, sharp:sharpAt, opens } = lastMove(), camera = goes(time), sharp = Math.max(.5, 1/sharpAt(time)-camera[2]), black = soft(time, to-1.5, to-.25);
  if (!drawWindow(stage, time, { camera, sharp, wide:mix(1, open, opens(time)), seen, shines:1 })) return false;
  personAt(stage, time, 'the Captain alone', 0, alone, camera, blurAt(alone[2]-camera[2], sharp, open), { light:{ ...craterLight, eyes:[.22, .36, .56], mirrors:{ ...craterLight.mirrors, colour:craterLight.mirrors.colour.map(v => .35*v) } }, mirrored:true, last:true });
  // The channel to the pods is dead, and it stays dead when he holds the key.
  drawRadio(stage, 0, { camera, blur:blurAt(alone[2]-camera[2], sharp, open), open:0, key:Math.max(...pressesTheKey().map(([pressed, free]) => soft(time, pressed, pressed+.07)*(1-soft(time, free, free+.09)))) });
  if (black > 0) {
    const pen = stage.foreground(1);
    pen.globalAlpha = black;
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, 1600, 900);
  }
  return true;
}

/** The painter of the window, by name. */
export const painters = { 'window frame':{ load:() => import('./first-word-crew-frame.mjs'), make:module => module.createWindowFrame } };
const needs = { painters:['valley', 'shelves', 'window frame'], drawings:radioDrawings }, meaning = { needs, draw:threeMeanings };
export const shots = { '14-one-count':meaning, '14b-the-manual':meaning, '14c-go-down':meaning, '19-architect':{ needs:{ ...needs, painters:[...needs.painters, 'lamps'] }, draw:heTurnsToUs } };
