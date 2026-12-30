// Take 5 of clip 3, one picture in depth: out of the open hatch of a pod one sees the shuttle bay. Far away, before the window with the golden crest, stands the Captain. Then the lens finds the inner side of the door,
// and on it the word that somebody has written there with chalk: the little one comes back to the light. Sophia lays her glove on it, and with the same hand she sets the door in motion. It rolls on by itself, the
// sign goes with it to the place where the light still comes in, and is the last thing that this light touches. Then only a gap is left, upright and golden, until the cut.
import { focusPeople, showsFaces, smallSheet } from './first-word-faces-shown.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { bayBehind, blurOf, door, signAway } from './first-word-crew-bay.mjs';
import { cabinLamp } from './first-word-crew-light.mjs';
import { calm, lazily, mix, onceForAll } from './first-word-crew-moves.mjs';
import { drawPortrait } from './first-word-people.mjs';
import { atTheDoor, takeOf } from './first-word-acting.mjs';
import { ends, shot } from './first-word-times.mjs';
import { standing } from './library-cameras.mjs';

/** How far everything is from the camera, in metres. */
const away = { crest:4000, window:15.3, bay:10.5, captain:8.0, bayFocus:10.5, wall:2.3, sophia:1.45 };
/** The lens leaves the Captain with his last word. What Sophia does is in first-word-acting.mjs. */
const cues = lazily(() => ({ from:shot('15-the-line').from, to:shot('16-the-first-word-we-use').to, turns:ends('I’ll keep the channel open')-.05, ...atTheDoor() }));
/** Whatever has been pushed and rolls on by itself: quick at first, then slower and slower until it stands. WAY goes from 0 to 1, and so does what comes back. */
const rolls = way => 1-(1-Math.min(1, Math.max(0, way)))**2.5*(1+2.5*Math.min(1, Math.max(0, way)));
/** Where the edge of the door stands when a gap is left of which the camera sees AJAR. */
const ajar = .339;

const crestCamera = standing({ x:-10.9, y:3.75, z:6, heading:172, rises:5.6, focal:2000 });
const goldenCrest = (stage, name, stars) => onceForAll(stage, name, () => stage.paint('valley', 0, { camera:crestCamera, night:.55, star:.45, stars, shines:.34, falls:.5 }, { glow:false }) && stage.photograph(name, stage.scenery.width));
/** The golden crest of the crater as the ship sees it, in the light of the star. */
export const crest = stage => goldenCrest(stage, 'crest', 1);
/** The same mountains without the sky. The window of the bridge lays them over its own view, which has a sky already, see first-word-crew-window.mjs. */
export const crestAlone = stage => goldenCrest(stage, 'crest alone', 0);

/** The part of the crest's picture that one can see through the window, with a rim: left, top, wide and high, as shares. Nothing else of it is drawn. */
const throughTheWindow = [.12, .22, .57, .48], panel = [82, 46.125];
const crestPanel = { at:[(throughTheWindow[0]+throughTheWindow[2]/2-.5)*panel[0], (throughTheWindow[1]+throughTheWindow[3]/2-.5)*panel[1], 50], size:[throughTheWindow[2]*panel[0], throughTheWindow[3]*panel[1]], part:throughTheWindow, solid:0, edge:0 };

// Where her portrait stands, and the front of the ring of her suit, behind which her neck disappears. On the layout of the film, from figures.py.
const head = { at:[1036, 446], size:300 }, ring = { at:[1046, 548], half:[74, 15] };
/** The part of the layout in which her head is, also when it is out of focus. */
const around = [780, 200, 500, 440];
// The arm hangs from this point of the picture, behind her chest. At rest it is turned so far down, in radians.
const shoulder = [1321/1920, 1-723/1080], lowered = 1.60;
/** So many metres her hand goes with the door that it pushes. Then she lets go: it comes to rest softly, and sinks to her side. By then it is behind her chest. */
const pushesFor = .27, takenAlong = far => far < pushesFor ? far : pushesFor+.14*(1-Math.exp(-(far-pushesFor)/.14)), sinks = far => soft(far, pushesFor, pushesFor+.55);
function her(stage, time, moved, blur, light) {
  // The painter of the bay makes a disc of a point, and the browser a soft hill, which looks just as much out of focus when it is half as wide.
  const haze = .5*blur*1600, pen = showsFaces ? smallSheet(stage, 1, around, haze) : stage.foreground(1), [dx, dy, k] = moved;
  pen.save();
  pen.translate(800+dx, 450+dy);
  pen.scale(k, k);
  pen.translate(-800, -450);
  pen.beginPath();
  pen.moveTo(0, -200);
  pen.lineTo(1800, -200);
  pen.lineTo(1800, ring.at[1]);
  pen.ellipse(...ring.at, ...ring.half, 0, 0, Math.PI);
  pen.lineTo(0, ring.at[1]);
  pen.clip();
  drawPortrait(pen, stage.faces, stage.fineness*(1600*blur > 14 ? .4 : 1600*blur > 7 ? .6 : 1), takeOf('Sophia reads the door'), time, { at:head.at, size:head.size, light });
  pen.restore();
  if (!showsFaces) focusPeople(stage, 1, haze);
}
function theWordOnTheDoor(stage, time) {
  const view = crest(stage);
  if (!view) return false;
  const { from, to, turns, reaches, lies, pushes, shut } = cues(), way = (time-from)/(to-from), eye = [.045*way, .11*way, 0];
  // The door, and how much of its way it has gone.
  const rolled = rolls((time-pushes)/(shut-pushes)), slid = mix(door.open, ajar, rolled);
  // The lens finds the sign, and then it goes with the sign.
  const sharp = 1/mix(mix(1/away.bayFocus, 1/1.55, soft(time, turns, turns+1.0)), 1/signAway(slid, eye), soft(rolled, .04, .45)), blur = far => blurOf(far, sharp), layer = (of, far, more = {}) => ({ of, away:far, blur:blur(far), ...more });
  // The gold of the bay falls past the edge of the door on her until that edge stands between her and the window. The lamps in the pod go down with the door, as the light in a car does.
  const gold = soft(slid, .95, 1.90), lamp = 1-soft(rolled, .54, .90), onTheWall = lamp*mix(1, .25, rolled);
  // In the dark the eye opens, so the gap gets brighter, and what comes in through it lies on the door beside it, as far as REACH. While the gap closes this light goes back to the edge, from the bend of the sign to its dot,
  // and the metal is dark a moment before the chalk.
  const dark = soft(rolled, .78, 1), opens = mix(1, 14, dark**2), golden = [1, mix(1, .72, dark), mix(1, .36, dark)], glows = soft(rolled, .58, .88), reach = mix(.95, .16, soft(time, shut-.70, shut+.04));
  // Every part of the door is as sharp as its own distance allows, which the painter knows. Here is only how far its softest edge can reach.
  const onTheDoor = { slid, blur:Math.max(blur(1.2), blur(2.5)) };
  if (!stage.paint('shelves', 0, { hall:{ camera:[0, 0, 0], sharp:1, pictures:[{ ...crestPanel, picture:view, light:opens, blur:1600*blur(away.crest) }] } }, { glow:false })) return false;
  const { hatch, window:small } = bayBehind(slid, eye, onTheDoor.blur), raised = soft(time, reaches, lies), pushed = door.open-slid, along = takenAlong(pushed);
  // The small window in the door gets dark with the lamps, so that only the gap is left.
  const outThere = [{ ends:hatch, strong:[opens], tint:golden }, ...small ? [{ begins:Math.max(hatch, small[0]), ends:small[1], strong:[lamp] }] : []];
  if (!stage.paint('bay', time, { eye, sharp, layers:[
    ...outThere.flatMap(seen => [layer(['glass'], away.window, seen), layer(['outside'], away.bay, seen), layer(['captain'], away.captain, seen)]), layer(['cabin-gold', 'cabin-lamps'], away.wall, { ends:hatch, strong:[Math.min(opens, 3), onTheWall], tint:golden }), layer(['cabin-gold', 'cabin-lamps'], away.wall, { begins:hatch, strong:[lamp, onTheWall] }),
    layer(['door-shut', 'door-lamps'], 1.75, { ...onTheDoor, strong:[rolled*lamp, (1-rolled)*lamp], instead:true }), layer(['door-last'], 1.75, { ...onTheDoor, seen:glows*(1-soft(time, shut-.46, shut-.06)), reach:[.25*reach, reach], tint:[1, .88, .62], adds:true }),
    layer(['sign-shut', 'sign'], 1.7, { ...onTheDoor, strong:[rolled*lamp, (1-rolled)*lamp], instead:true }), layer(['sign-last'], 1.7, { ...onTheDoor, seen:glows*(1-soft(time, shut-.12, shut+.06)), reach:[.45*reach, reach], tint:[1, .84, .52], adds:true }),
    layer(['touch'], 1.7, { ...onTheDoor, seen:soft(time, lies-.16, lies+.02)*(1-soft(pushed, .8*pushesFor, 1.5*pushesFor)) }),
    layer(['arm-gold', 'arm-lamps'], away.sophia, { strong:[gold, lamp], turned:[...shoulder, -lowered*(1-raised)-1.1*sinks(pushed)], moved:[-door.along[0]*along, -door.along[1]*along, 0], begins:shoulder[0]-.03-.12*sinks(pushed) }),
    layer(['suit-gold', 'suit-lamps'], away.sophia, { strong:[gold, lamp] }),
  ] }, { glow:false })) return false;
  const k = away.sophia/(away.sophia-eye[1]), px = 1280/1920*1600/(away.sophia-eye[1]);
  her(stage, time, [-eye[0]*px, 0, k], blur(away.sophia), cabinLamp(gold, lamp));
  return true;
}
export const painters = { bay:{ load:() => calm().then(() => import('./first-word-crew-bay.mjs')), make:module => module.createBay } };
// The pods come two shots later, and their programs take the card long. The film gets a shot ready while the last but one is on, so asked for here they are made while the drawing of the manual stands still, and not while the two come back into
// the picture. The archive of glass makes itself ready, see archive-in-film.mjs.
const one = { needs:{ painters:['valley', 'shelves', 'bay', 'pod', 'lamps'] }, draw:theWordOnTheDoor };
export const shots = { '15-the-line':one, '16-the-first-word-we-use':one };
