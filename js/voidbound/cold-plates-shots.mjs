// Every shot of clip 2, "Cold plates": when it plays, what it needs, and how its picture is put together at any moment of the film.
import { actingAt } from './cold-plates-acting.mjs';
import { glassOutline } from './bridge-glass.mjs';
import * as cameras from './cold-plates-cameras.mjs';
import { bursts, closes, countAt, phrases, shutAt } from './cold-plates-clock.mjs';
import { drawPerson, ends, faceLight, line, lit } from './cold-plates-people.mjs';
import { layout } from './film-stage.mjs';
import * as inEyes from './seen-in-eyes.mjs';
import { loudnessAt } from './log-loudness.mjs';
import { laidAs } from './dive-rush.mjs';
import { moonFromHere, zoomAt, zooms } from './ship-telescope-path.mjs';
import { crestAt, viewAt } from './library-telescope-places.mjs';
import { moonRadius } from './crater-shape.mjs';
import { insideAt } from './dome-inside.mjs';
import { outsideAt } from './dome-outside.mjs';
import { ballAt, nearerAt, shutOver, webUnder } from './two-skies-path.mjs';

const { lightStands, soft } = cameras, mix = (a, b, t) => a+(b-a)*t, { width:W, height:H } = layout;
const { captain, console:oneConsole, dawn, mirrors, shell, doubt, plot, outside, moon, rests, waits, looks, bridge:screens, sweeps, sophia, reads, decision, together, order, setsOut, architect } = phrases;

/** The painters by name. A module is only loaded when its first shot comes near. */
export const painters = {
  pictures:{ load:() => import('./film-pictures.mjs'), make:module => module.createFilmPictures },
  voyage:{ load:() => import('./night-voyage.mjs'), make:module => module.createNightVoyage },
  watch:{ load:() => import('./night-watch.mjs'), make:module => module.createCaptainsWatch },
  'dark bridge':{ load:() => import('./night-watch.mjs'), make:module => module.createDarkBridge },
  rooms:{ load:() => import('./face-rooms.mjs'), make:module => module.createFaceRooms },
  rush:{ load:() => import('./dive-rush.mjs'), make:module => module.createRush },
  cathedral:{ load:() => import('./cathedral.mjs'), make:module => module.createCathedral },
  edge:{ load:() => import('./dome-edge.mjs'), make:module => module.createEdge },
  probe:{ load:() => import('./probe-over.mjs'), make:module => module.createProbeOver },
  hall:{ edges:true, load:() => import('./light-hall.mjs'), make:module => module.createLightHall },
  telescope:{ load:() => import('./ship-telescope.mjs'), make:module => module.createShipTelescope },
  crater:{ load:() => import('./crater-moon.mjs'), make:module => module.createCraterMoon },
  desk:{ load:() => import('./night-desk.mjs'), make:module => module.createNightDesk },
  screen:{ load:() => import('./main-screen.mjs'), make:module => module.createMainScreen },
  library:{ load:() => import('./library-telescope.mjs'), make:module => module.createLibraryTelescope },
  'ring flight':{ load:() => import('./ring-flight.mjs'), make:module => module.createRingFlight },
  'shadow window':{ edges:true, load:() => import('./ring-shadow.mjs'), make:module => module.createRingShadow },
};

// --- What several shots share -----------------------------------------------------------------------------------------
const dark = (pen, share) => {
  if (share <= 0) return;
  pen.save();
  pen.globalAlpha = Math.min(1, share);
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, W, H);
  pen.restore();
};
const onlyEngine = (stage, view) => {
  const picture = stage.engine('film', view);
  return picture && stage.paint('pictures', 0, { layers:[{ picture }] });
};
/** The bridge with its window, from the engine. The plates of the star are dark panels in it until Sophia finds out that they are mirrors. */
const bridgeView = (stage, time, seconds, { most, finer } = {}) => stage.engine('film', { most, finer, scene:'bridge', seconds, window:{ ...cameras.worldAt(time) }, mirrors:time >= phrases.mirrors, ...cameras.lightAt(time) });
/** The star for a painter of the hall: how far its plates are shut, and how much of its light still gets there. */
const starAt = time => ({ shut:countAt(time), starlight:cameras.starlightAt(time) });
/** One picture melts into another, and K says how far it has. Both paint the whole scenery. */
function melting(stage, time, k, first, second) {
  if (k < 1 && !first()) return false;
  if (k <= 0) return true;
  const before = k < 1 && stage.photograph('before');
  // The new picture stands there already, so only the old one has to go over it.
  return second() && (!before || stage.paint('pictures', time, { layers:[{ picture:before, share:1-k }] }, { glow:false }));
}
/** So long the shutter is open, in seconds, as in the cinema. */
const shutter = 1/48;
/** The bridge, lit by its window and a few consoles. */
const bridgeAt = (stage, time, seconds, { finer, ...more }) => {
  const film = bridgeView(stage, time, seconds, { finer });
  return film && stage.paint('dark bridge', time, { film, ...starAt(time), ...more });
};
/** The bridge behind a large face, through a portrait lens. ROOM is one of face-rooms.mjs. */
const behind = (stage, time, room, seconds, moves) => {
  const film = bridgeView(stage, time, seconds, { most:1920 });
  return film && stage.paint('rooms', time, { room, film, ...starAt(time), glow:1, ...moves }, { glow:false });
};
const large = (stage, time, n, options, which = 0, fine = 1) => drawPerson(stage.foreground(which), stage.faces, stage.fineness*fine, time, n, { from:0, to:99999, into:0, whole:true, ...options });
const faceNeeds = { engine:'bridge', painters:['rooms'] }, bridgeNeeds = { engine:'bridge', painters:['dark bridge'] };
// The sky in the Captain's window. Nothing moves in it that one could see in these seconds, so it is a picture (tools/bake-window.mjs).
// The crater of the last picture, full of light, as the painter of the library sees all of it from far away: made by tools/bake-golden-crater.mjs.
const goldenCrater = new URL('../../assets/voidbound/film/cold-plates-golden-crater.webp', import.meta.url).href;
const windowSky = new URL('../../assets/voidbound/film/cold-plates-window.webp', import.meta.url).href;

/** Where a large head stands in the room for the camera, [aside, down, away], in heads. `asSeen` is the way back into the picture. */
const standing = ({ size, x, sink }, side) => [((side === 'right' ? W-x-size/2 : x+size/2)-W/2)/size, (H/2+sink-.485*size)/size, 1/size];
const asSeen = ([aside, down, away], side) => { const size = 1/away, at = W/2+aside*size; return { size, x:side === 'right' ? W-at-size/2 : at-size/2, sink:down*size-H/2+.485*size }; };
const between = (a, b, way) => Array.isArray(a) ? a.map((v, i) => mix(v, b[i], way)) : mix(a, b, way);
const blended = (a, b, way, keys) => ({ ...b, ...Object.fromEntries(keys.map(key => [key, between(a[key] ?? [0, 0, 0], b[key] ?? [0, 0, 0], way)])) });
const mirrorsBetween = (a, b, way) => blended(a, b, way, ['at','look','colour','world']);
const towards = (a, b, way) => ({ ...blended(a, b, way, ['direction','key','fill','eyes']), mirrors:mirrorsBetween(a.mirrors, b.mirrors, way) });
/** A large head where it STANDS for the camera, so far AWAY from what the lens is sharp on, 0 to 1. */
function head(stage, time, n, side, which, [aside, down, far], light, away, { blur = 7, dim = .32 } = {}) {
  // Out of the picture, with all of the hair.
  if ((side === 'right' ? aside-.33 : -aside-.33)/far > W/2+20) return;
  const wider = 1+.03*away;
  // Whoever is out of focus needs no more pixels than the blur leaves over.
  large(stage, time, n, { ...asSeen([aside, down, far*wider], side), side, light }, which, away > .7 ? .34 : away > .35 ? .5 : away > .1 ? .72 : 1);
  stage.focus(which, blur*away, 1-dim*away, wider);
}
const windowLight = time => ({ ...faceLight([.45, -.55], [2.0, 1.45, .92], [.44, .49, .56]), mirrors:inEyes.star([.45, -.55], cameras.starlightAt(time), { below:true }) });
/** Where both stand at the window, and how we come closer: to them a little more than to the room behind them. */
function atTheWindow(time, since, places) {
  const closer = soft(time, since-4, since+13), stands = (place, side) => standing({ ...place, size:place.size*(1+.035*closer) }, side);
  return { room:'window', hers:stands(places.hers, 'left'), his:stands(places.his, 'right'), leans:.012*closer, over:[880, 330] };
}
// Move the focus in the pause. Keep the last consonant in view and
// arrive as the next mouth opens, even on the two short replies.
const reply = (time, from, to) => soft(time, ends(from)-.08, line(to).begins+.10);
/** The two at the window, she nearer to us. Whoever speaks is sharp, the other one is not. */
function theDoubt(stage, time) {
  // Keep drifting past him, gathering speed with the rising figure under
  // “think twice”. The nearer Sophia comes into frame ahead of her reply.
  const way = mix((time-doubt)/(plot-doubt), soft(time, doubt, 108.44), .28);
  const glides = .584*(1-way), hers = [-.216-glides, .142, 1/1200], his = [.510-glides, .037, 1/960];
  if (!behind(stage, time, 'doubt later', 60+time-doubt, { cameFrom:'doubt', way })) return false;
  const she = reply(time,13,14)*(1-reply(time,14,15));
  head(stage, time, 14, 'left', 1, hers, windowLight(time), 1-she);
  head(stage, time, 13, 'right', 0, his, windowLight(time), she);
  return true;
}
/**
 * Father and daughter from the library to the star, in one take. Both stand still, he behind her and to the side, and the camera goes
 * around them from one view to the next: she alone, both before the great screen, he alone, both at the window.
 * A view says where the two are for the camera, in what light, and what is behind them.
 */
const views = {
  // From here he is beyond the edge of the picture.
  her(time) {
    const hers = standing({ size:1090*(1+.005*(time-sophia)), x:190, sink:155 }, 'left'), light = { ...faceLight([.52, -.18], [2.5, 2.25, 1.85], [.60, .62, .64]), eyes:[.16, .15, .13], mirrors:inEyes.slabs([.52, -.18]) };
    // Keep his uniform below the bottom edge as he enters from the right.
    return { room:'screen-her', hers, his:[hers[0]+1.25, hers[1]-.060, hers[2]+.00015], herLight:light, hisLight:light, leans:0, over:[800, 330], blur:6, dim:.22 };
  },
  // Lit by nothing but the great screen. The slabs wander across it, so the light on them is never quite still.
  both(time) {
    const s = time-reads, closer = soft(s, -3, 7), wanders = 1+.09*Math.sin(1.55*s+.4)+.05*Math.sin(2.7*s+2), stands = v => [v[0], v[1], v[2]/(1+.03*closer)];
    const light = { ...faceLight([.34+.08*Math.sin(1.1*s), -.30], [2.70, 2.08, 1.34].map(v => v*wanders), [.38, .43, .51]), eyes:[.20, .175, .135], mirrors:inEyes.slabs([.36, -.30]) }, hers = [-.455, .150, 1/985];
    const his = apart(time).map((gap, i) => gap+hers[i]);
    his[1] += .020;
    return { room:'screen-both', hers:stands(hers), his:stands(his), herLight:light, hisLight:light, leans:.010*closer, over:[800, 330], blur:6, dim:.22 };
  },
  // The big screen lights him. When the star dims, his light sinks a little, more softly than the star itself: he is speaking.
  him(time) {
    const shut = [-.10, -.05, 0, .05, .10].reduce((sum, at) => sum+shutAt(time+at), 0)/5, k = 1-.32*shut, f = 1-.25*shut, his = standing({ size:1100*(1+.003*(time-decision)), x:210, sink:170 }, 'right');
    return { room:'screen-him', hers:his.map((v, i) => v-apart(time)[i]), his, herLight:windowLight(time), hisLight:{ ...faceLight([.7, -.35], [2.6*k, 2.1*k, 1.5*k], [.46*f, .50*f, .56*f]), mirrors:inEyes.star([.7, -.45], cameras.starlightAt(time)) }, leans:0, over:[880, 330], blur:7, dim:.32 };
  },
  window:time => ({ ...atTheWindow(time, together, { hers:{ size:1060, x:-196, sink:215 }, his:{ size:900, x:-92, sink:20 } }), herLight:windowLight(time), hisLight:windowLight(time), blur:7, dim:.32 }),
};
/** From her head to his. */
const apart = time => { const { hers, his } = views.window(time); return his.map((v, i) => v-hers[i]); };
// The lens moves fastest on the accent. The plates close on the decision,
// then the next beat takes us to him, after she has finished “there”.
const glide = (from, to, beat, lasts) => [from, to, beat-lasts/2, beat+lasts/2];
const goesOn = [glide('her','both',reads,1.7), glide('both','him',phrases.toCaptain,1.7), glide('him','window',together,2)];
/** How sharp she is, 0 to 1; the rest of it is his. The lens goes to whoever speaks, and at last to her, who only listens. */
const onHer = time => 1-reply(time,30,31)+reply(time,31,32)-reply(time,32,33)
  +Math.max(soft(time, line(43).begins-.8, line(43).begins+.1)-soft(time, line(44).begins-.80, line(44).begins-.30), soft(time, ends(44), 220.59));
function fatherAndDaughter(stage, time) {
  const [from, to, begins, arrives] = goesOn.find(([,,, arrives]) => time < arrives) ?? goesOn.at(-1), way = soft(time, begins, arrives), a = views[from](time), b = views[to](time);
  if (!behind(stage, time, b.room, 60+time-together, { cameFrom:a.room, way })) return false;
  const now = key => between(a[key], b[key], way), look = { blur:now('blur'), dim:now('dim') }, she = onHer(time);
  stage.place(1+now('leans'), now('over'));
  head(stage, time, time < 212 ? 32 : 43, 'left', 1, now('hers'), towards(a.herLight, b.herLight, way), 1-she, look);
  head(stage, time, 44, 'right', 0, now('his'), towards(a.hisLight, b.hisLight, way), she, look);
  return true;
}
/** The bridge from behind the Captain's chair, and the crater in the telescope's picture large on the main screen before the window. While Malik still counts down we fly over the chair to it, until its picture is all we see, and wait there. */
const toTheScreen = [157.22, 158.7], firstDim = bursts.find(({ at }) => at > looks).at;
function craterOnTheScreen(stage, time, since) {
  const s = time-since, way = soft(time, ...toTheScreen), closer = 1.04+.05*soft(s, -2, 7), hall = { glow:.35, light:.42, ...starAt(time) };
  let picture, flight;
  if (!way) {
    // Across the room nobody sees more pixels than these.
    // Not more pixels than the scenery has: a small one would show only a corner of the picture.
    const wide = Math.min(960, stage.scenery.width);
    if (!crater(stage, time, { wide })) return false;
    picture = stage.photograph('screen', wide);
  } else {
    const { flightInto } = stage.module('screen'), state = craterStands(stage, time), [,, size] = stage.module('crater').discAt(state), ends = crestAt(time), grown = ends.size*moonRadius/size;
    // At the end the crater stands where the library's own picture has it.
    const { at, seen:[left, top, wide] } = flightInto([state.at[0]-ends.at[0]/grown, state.at[1]-ends.at[1]/grown, 1600/grown], way);
    const larger = 1600/wide, pixels = Math.min(1920, stage.scenery.width), last = Math.min(1150, .8*pixels);
    if (!byDay(stage, time, size*larger, [(state.at[0]-left)*larger, (state.at[1]-top)*larger], { unclear:mix(.67, 1, way), cells:mix(Math.min(768, last), last, way), wide:pixels })) return false;
    picture = stage.photograph('close', pixels);
    hall.part = [-left/wide, (top+wide*.5625-450)/(wide*.5625), 1600/wide];
    flight = { at, plainly:soft(way, .62, .98), level:soft(way, .5, 1) };
  }
  const film = bridgeView(stage, time, 30+s);
  if (!film || !stage.paint('screen', time, { film, picture, flight, ...hall })) return false;
  stage.place(1+(closer-1)*(1-way), [800, 300]);
  return true;
}
/** The crater in the telescope's picture, with the disc of its moon SIZE large and the middle of the crater AT a place. */
const byDay = (stage, time, size, at, more) => stage.paint('crater', time, { zoom:stage.module('crater').stateOfDisc([0, 0, size], 0).zoom, at, lean:0, sun:cameras.starlightAt(time), lamp:0, sky:1, ...more }, { glow:false });
/** We wait before the black crater. With the first dim the star's light goes from it, the telescope from then on adds up only what falls in while it is dark, and with every dim the light of the plates comes further in. */
function theFirstLight(stage, time) {
  if (viewAt(time).rests <= 0) return library(stage, time);
  // Everything in it is soft, so few pixels are enough, and the library's picture lays its grain over both.
  const { at, size } = crestAt(time), wide = Math.min(960, stage.scenery.width), sun = time < firstDim+.12 ? cameras.starlightAt(time) : .1;
  return byDay(stage, time, size*moonRadius, at, { sun, unclear:1, cells:1, wide }) && stage.paint('library', time, { before:stage.photograph('day', wide) });
}
const library = (stage, time) => stage.paint('library', time, {});
/** How the crater stands in the telescope's picture. */
function craterStands(stage, time) {
  // One sees the crater when Malik speaks of it. The fall runs out into a slow approach that lasts until the shot has melted away.
  const s = time-moon, fall = soft(s, -3.1, 8.6), wanders = soft(s, -2.1, 8.0), late = Math.max(0, s-7.0), { zoom, at } = stage.module('crater').stateOfDisc([690, 345, 118], 0);
  return { zoom:mix(zoom, 1, fall)*(1+.003*late*late/(late+1.2)), at:[mix(at[0], 800, wanders), mix(at[1], 400, wanders)], lean:0 };
}
/** The telescope turns to the moon, and we follow its look: the point of light becomes the moon of the next shot, which goes on with it at the same pace. */
function telescope(stage, time) {
  const seconds = time-outside, near = nearsMoon(stage, time);
  if (!near) return stage.paint('telescope', seconds);
  // As long as the moon is a point nobody needs its picture.
  if (near.size < 2.6) return stage.paint('telescope', seconds, { next:near });
  return stage.paint('crater', time, near.state, { glow:false }) && stage.paint('telescope', seconds, { next:{ ...near, picture:stage.photograph('moon') } });
}
/** While we go to the moon: how large it is, where it will be with this pace, and how `crater` draws it. A small one is drawn larger and then made smaller. */
function nearsMoon(stage, time) {
  const seconds = time-outside; if (seconds <= zooms[0] || seconds >= zooms[1]) return;
  const { discAt, stateOfDisc } = stage.module('crater'), disc = discAt(craterStands(stage, time)), { to, larger } = zoomAt(seconds, disc), size = moonFromHere*larger, radius = Math.max(6, size);
  return { size, disc, radius, state:{ ...stateOfDisc([...to, radius], 0), lean:0, sun:1, lamp:0, sky:starsAt(time) } };
}
/** How bright the faint stars are around the moon. As long as it is small one sees more of the sky. */
const starsAt = time => 1+1.6*(1-soft(time, outside+zooms[1]-.6, outside+zooms[1]+3));
const crater = (stage, time, { wide } = {}) => stage.paint('crater', time, { ...craterStands(stage, time), ...nearsMoon(stage, time)?.state, sun:1, lamp:0, sky:starsAt(time), wide }, wide ? { glow:false } : {});

/** Low over the mirrors of one frame, behind the probe, then up between the arches, until the whole ball lies under us and counts, and down to her. One flight. */
const behindTheProbe = (stage, time) => { const now = outsideAt(time); return stage.paint('probe', time, { ...now, invites:guest => { now.guest = guest; } }, { glow:false }) && stage.paint('cathedral', time, now, { glow:false }) && stage.paint('probe', time, now, { glow:false }); };

// --- The dive to the net -------------------------------------------------------------------------------------------------
// From the first moment the ball is that of the flight. The engine shows what is around it: the edge of the green world and the sky.
const divesInto = 70.4;
// Then the picture around it stands still and only grows. Nobody sees that in half a second, and the engine rests.
const comesNear = 67.34;
// The edge of the green world at the cut, over which the ball stands: from beyond the left side to beyond the right one. And the place towards which we fall.
const limbAtCut = [[-800, 1131], [2400, 181]], starAtCut = [800, 430], fallsTo = [819, 416.8], meshWide = 9;
/** Where a place of the picture at the cut has come to, once everything has grown TIMES as large. */
const grownTo = (point, times) => {
  const middle = fallsTo.map((v, i) => mix(v, [800, 450][i], soft(Math.log(times), 0, 2.4)));
  return middle.map((v, i) => v+(point[i]-fallsTo[i])*times);
};
function aroundTheBall(stage, name, time) {
  const { times } = nearerAt(time), { view, seconds, ...rest } = cameras.wholeShell(shell), at = grownTo(starAtCut, times);
  return stage.engine(name, { ...rest, seconds:seconds+time-shell, from:{ ...view, ...cameras.aimed([0, 9000, 0], view.star, at, { focal:view.focal*times, roll:-.10 }) }, ...cameras.lightAt(time) });
}
function dive(stage, time) {
  const { times, rate } = nearerAt(time), grown = Math.log(times), limb = limbAtCut.map(point => grownTo(point, times)), disc = ballAt(time);
  // The green world stands before the ball until it has left the picture.
  const [[left, high], [right, low]] = limb, covered = high+(low-high)*(W-left)/(right-left) < 910, free = Math.hypot(Math.max(disc[0], W-disc[0]), Math.max(disc[1], H-disc[1])) > disc[2];
  const rests = Math.min(time, comesNear), then = nearerAt(rests).times;
  const afar = (covered || free) && (time < comesNear ? aroundTheBall(stage, 'film', time) : stage.once('from afar', () => aroundTheBall(stage, 'film', comesNear)));
  if (afar === undefined || !behindTheProbe(stage, time)) return false;
  return stage.paint('rush', time, { at:grownTo(fallsTo, times), rate, grown, plate:meshWide*times, lit:[.10, .13, .20].map(v => 1-(1-v)*shutOver(time)), afar, laid:laidAs(grownTo(starAtCut, then), grownTo(starAtCut, times), times/then), disc, nights:soft(time, 67.84, 67.98), before:[...grownTo(fallsTo, times), 1.10*ballAt(shell)[2]*times], limb:covered && limb });
}

// --- The last scene ------------------------------------------------------------------------------------------------------
/** The one light far ahead, on which everything ends. */
function smallStar(pen, [x, y], strong, wide) {
  if (strong <= 0) return;
  pen.save();
  pen.globalCompositeOperation = 'lighter';
  const glow = pen.createRadialGradient(x, y, 0, x, y, 30*wide);
  for (const [at, tone, share] of [[0, '255,244,214', .95], [.07, '255,232,178', .7], [.2, '255,205,120', .18], [1, '255,180,90', 0]]) glow.addColorStop(at, `rgba(${tone},${share*strong})`);
  pen.fillStyle = glow;
  pen.fillRect(x-30*wide, y-30*wide, 60*wide, 60*wide);
  pen.restore();
}
// The stars around that light: across, down, how large and how bright, for the direction in which it stands in the middle. A fixed series of numbers, so every visit sees the same sky.
const farStars = (() => {
  let state = 90127;
  const roll = () => (state = state*16807%2147483647)/2147483647;
  return Array.from({ length:210 }, () => { const strong = roll()**5; return [-900+3000*roll(), -500+1900*roll(), .62+.85*strong, .20+.80*strong, 200+Math.round(55*roll())]; });
})();
// The ship comes out of the dark towards a small moon. It grows by the same factor in every second, as something does that one flies towards.
const moonComes = time => soft(time, closes+2, closes+4.4), moonSize = time => 13*Math.exp(.54*(time-closes-3));
// In the end the moon and the stars sink back into the dark. What stays a little longer, and is the last that one sees, is the light in its crater.
const moonSinks = time => 1-soft(time, closes+7.5, closes+8.9), lightSinks = time => 1-soft(time, closes+8.7, closes+9.9);
/** What that light lies on, when the eyes are used to the dark: a small moon, black before the stars, with a thin edge of sunlight. The crater at its pole stands at CREST. With each FLASH in it the star is dark, and so is that edge. */
function moonInTheDark(stage, pen, time, crest, flash) {
  const seen = moonComes(time)*moonSinks(time), size = moonSize(time);
  // Without a moon all is black. If nothing were painted, one would see once more what was painted last.
  const nothing = () => dark(pen, 1);
  if (seen <= 0 || !stage.ready({ painters:['crater'] })) return nothing();
  const { zoom } = stage.module('crater').stateOfDisc([0, 0, size], 0);
  if (!stage.paint('crater', time, { zoom, at:crest, lean:0, sun:.52*(1-.9*flash), sky:0, unclear:0 })) return nothing();
  dark(pen, 1-seen);
  // The ship turns, and with it the whole sky goes across the window. The stars are too far away to come any closer.
  const [left, top, radius] = stage.module('crater').discAt({ zoom, at:crest, lean:0 });
  pen.save();
  for (const [across, down, wide, strong, blue] of farStars) {
    const at = [across+crest[0]-800, down+crest[1]-430];
    if (Math.hypot(at[0]-left, at[1]-top) < radius+2) continue;
    pen.fillStyle = `rgba(${440-blue},${215+(blue-200)/4},${blue},${.95*strong*seen})`;
    pen.beginPath();
    pen.arc(...at, wide, 0, 2*Math.PI);
    pen.fill();
  }
  pen.restore();
}
/** The light of the plates in that crater, as STRONG as given, for a moon of this SIZE. PICTURE shows the crater full of it. */
function lightInTheCrater(pen, picture, [x, y], size, strong) {
  if (strong <= 0) return;
  // We see the crater aslant. The middle of its edge in the picture, and how wide and high that edge is there:
  const middle = [223.7, 105.8], edge = [220.9, 104.7], wide = .150*size/edge[0], high = .049*size/edge[1];
  pen.save();
  pen.globalAlpha = Math.min(1, strong);
  pen.drawImage(picture, x-middle[0]*wide, y-middle[1]*high, picture.width*wide, picture.height*high);
  pen.restore();
}
// The bridge was painted on a sheet of this size.
const painting = { width:1672, height:941 };
/** The glass of the bridge's window, white where one looks out. */
function glassSheet() {
  const canvas = Object.assign(document.createElement('canvas'), painting), pen = canvas.getContext('2d');
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = '#fff';
  pen.fill(new Path2D(glassOutline));
  return canvas;
}
/** The moon that they fly to, a small dark disc around its one light. */
function moonAhead() {
  const canvas = Object.assign(document.createElement('canvas'), { width:48, height:48 }), pen = canvas.getContext('2d'), disc = pen.createRadialGradient(18, 18, 0, 24, 24, 21.6);
  for (const [at, tone] of [[0, 'rgb(66,72,86)'], [.8, 'rgb(34,38,48)'], [1, 'rgba(20,24,32,0)']]) disc.addColorStop(at, tone);
  pen.fillStyle = disc;
  pen.fillRect(0, 0, 48, 48);
  return canvas;
}
const moonWide = 14.4/painting.width, moonHigh = 14.4/painting.height, moonPlace = [lightStands[0]/W-moonWide/2, 1-lightStands[1]/H-moonHigh/2, moonWide, moonHigh];
/** ROOM is the engine's bridge, and in its window stands VIEW. */
const behindGlass = (stage, time, room, view, more, wide) => stage.paint('pictures', time, { layers:[{ picture:room }, { picture:view, mask:stage.once('glass', () => stage.hand('glass', glassSheet())) }, ...more] }, { glow:false, wide });
/** The bridge, with the view of the planet behind the glass of its window. Of the engine's room one sees only her small screen, out of focus, so it need not be fine. The view stands behind the painted frame, and its light falls into the hall as the light of the star did. */
function throughTheGlass(stage, time, shut) {
  const under = cameras.underWay(time), room = stage.engine('room', { ...under, most:1728, window:{ ...under.window, calm:true } }), s = time-architect;
  // The lens is on the Captain. What is outside is a little out of focus, and needs no more than a smaller picture.
  const all = stage.scenery.width, wide = Math.min(all, Math.max(1600, Math.round(.68*all)));
  if (!room || !stage.paint('shadow window', s, { dims:shut, plates:countAt(time) }, { glow:false, wide })) return;
  const ahead = { picture:stage.once('moon ahead', () => stage.hand('moon ahead', moonAhead())), share:1-.6*shut, place:moonPlace };
  return behindGlass(stage, s, room, stage.photograph('window', wide), [ahead], wide) && stage.photograph('film', wide);
}
/** The Captain in the planet's shadow. The last chord shuts the star. Then the ship goes deeper into the shadow: first the ring goes, then the hall, then he, and last the small light. */
function lastWords(stage, time) {
  const s = time-architect, shut = shutAt(time), deeper = soft(time, closes+.3, closes+2), hall = soft(time, closes+1.1, closes+3), he = soft(time, closes+.9, closes+2.8);
  const pen = stage.foreground();
  // We come closer until the last chord, to him a little more than to the room behind him.
  const near = soft(s, -2, closes-architect), closer = 1+.028*near, middle = [800, 360];
  if (he < 1) {
    stage.place(closer, middle);
    const film = throughTheGlass(stage, time, shut);
    if (!film || !stage.paint('dark bridge', time, { film, light:.62*(1-.29*deeper)**2.2, ring:1, gone:1 })) return false;
    dark(pen, hall);
    // Red gold from the lit ring in the window, level with his face, and from the other side the weak blue of the consoles.
    // With every dim the ring gives him less light too, but less than half of what it loses itself: he gives his order, and that must not drown in flicker. The last chord takes it all.
    const his = time < closes ? .42*shut : shut, k = 1-.93*his, f = 1-.35*his;
    const size = 840*(1+.05*near), more = size-840, x = -10-.45*more, sink = 70+.45*more;
    // The cut lies in a dim, and he comes out of the dark with the light of the ring.
    large(stage, time, 37, { side:'right', size, x, sink, light:{ ...faceLight([.95, .06], [1.75*k, .86*k, .42*k], [.33*f, .36*f, .44*f]), rim:[.06, .14, .26], eyes:[.46*f, .40*f, .35*f], mirrors:inEyes.planetsRing([.8, -.30], k) } }, 0, 840*1.05/size);
    stage.focus(0, 0, mix(.30, 1, soft(time, architect-.05, architect+.42)));
  }
  if (he < 1) dark(pen, he);
  // It flashes with every dim, and it goes on counting in the dark. When nothing else is left, the ship turns to it.
  // The last of the thirteen stays.
  const flash = time > closes+8.4 ? 1 : countAt(time), turns = soft(time, closes+3.6, closes+8.2), stands = lightStands.map((at, i) => mix(middle[i]+(at-middle[i])*closer, [800, 430][i], turns));
  const size = he < 1 ? 0 : moonSize(time), near_ = soft(size, 14, 70);
  if (size) {
    moonInTheDark(stage, pen, time, stands, flash);
    lightInTheCrater(pen, stage.drawing(goldenCrater), stands, size, moonComes(time)*lightSinks(time)*(.10*moonSinks(time)+.90*flash));
  }
  // From close by it is no star any more, only a glow over the crater.
  smallStar(pen, stands, (.16+.84*flash)*lightSinks(time)*(1-.72*near_), (.7+.3*flash)*(1+1.1*turns)*(1+1.4*near_));
  return true;
}

// --- The shots -----------------------------------------------------------------------------------------------------------
const sophiaCut = 29.47, sunAlone = 9.17, moonNears = 140;
/** In the order of the film. FROM is when a shot begins, MELTS for how long the shot before still shines through. */
export const shots = [
  { name:'night watch', from:0, needs:{ painters:['voyage'] },
    draw(stage, time) {
      dark(stage.foreground(), 1-soft(time, 0, 1.6));
      return stage.paint('voyage', time);
    } },
  // At the end of the voyage only the Sun is left. It stands still, and around it come the sky in the Captain's window, the frame and he himself.
  { name:'captain’s log', from:sunAlone, needs:{ engine:'signal', painters:['watch'], pictures:[windowSky] },
    draw(stage, time) {
      const s = time-captain;
      // The painted Captain says the log himself, with the mouth of his portrait. `reply` is how far he is there to speak.
      const n = time < line(40).begins-.46 ? 1 : 40, reply = soft(time, line(n).begins-.45, line(n).begins-.05)*(1-soft(time, ends(n)+.05, ends(n)+.5));
      dark(stage.foreground(), soft(time, oneConsole-.61, oneConsole-.03));
      // His eyes close as he looks up and open in time for “looking”.
      // Keep the blink on the voice clock while the hand moves at half speed.
      const spoken = time-line(1).begins;
      const receiverBlink = soft(spoken,3.35,3.445)*(1-soft(spoken,3.48,3.66));
      const film = stage.engine('film', { scene:'signal', seconds:8.6+.5*s, speech:{ ...actingAt(n, time), reply, receiverBlink } }), closer = soft(s, 0, 12);
      stage.place(1+.06*closer, [900, 380], [900-12*closer, 380]);
      return film && stage.paint('watch', time, { film, view:stage.texture(windowSky), sun:1, voice:.03+.97*loudnessAt(time), sky:soft(time, sunAlone-.1, sunAlone+1), turn:soft(time, sunAlone, sunAlone+1.6),
        // He looks up for the Sun, and with the end of the entry he lets go of the earpiece.
        gaze:soft(time, line(1).begins+3.4, line(1).begins+4.9)*(1-.35*soft(time, line(40).begins-.3, line(40).begins+1.6)), release:soft(time, ends(1)-.05, ends(1)+.75) });
    } },
  // Across the bridge one console is lit. Somebody else is awake.
  { name:'one console', from:oneConsole, needs:{ ...bridgeNeeds, mirrors:false },
    // The green world lies bright in the window. We go back from her, and before the first dim she lifts her cheek out of her hand and looks up.
    draw(stage, time) {
      dark(stage.foreground(), 1-soft(time, oneConsole, oneConsole+.5));
      return bridgeAt(stage, time, 20+time-dawn, { looks:soft(time, 26.3, 27.3), ...cameras.fromHerConsole(time), opened:cameras.fromHerConsole(time-shutter).cut });
    } },
  // The cut lies in the dark of the second dim, and she comes out of it with the light.
  { name:'Sophia looks up', from:sophiaCut, fine:.5, needs:{ ...faceNeeds, mirrors:false },
    draw(stage, time) {
      const shut = shutAt(time), k = 1-.88*shut, f = 1-.60*shut;
      large(stage, time, 3, { size:1080*(1+.004*(time-sophiaCut)), x:170, sink:150, light:{ ...faceLight([.8, -.4], [2.3*k, 1.65*k, .98*k], [.50*f, .56*f, .62*f]), mirrors:inEyes.star([.7, -.5], cameras.starlightAt(time), { below:true }) } });
      return behind(stage, time, 'console', 20+time-28);
    } },
  // Low over a mirror with the star in it, around the next one and back, until hundreds of them stand around the star.
  { name:'the mirrors', from:mirrors, needs:{ painters:['cathedral','edge'] }, draw:(stage, time) => { const now = insideAt(time); return stage.paint('cathedral', time, now, { glow:false }) && stage.paint('edge', time, now, { glow:false }); } },
  { name:'into the dark', from:shell, needs:{ engine:'shell', painters:['rush','cathedral','probe','pictures'] }, draw:dive },
  { name:'two skies', from:divesInto, needs:{ painters:['cathedral','probe'] }, draw:behindTheProbe },
  { name:'the doubt', from:doubt, fine:.5, needs:faceNeeds, draw:theDoubt },
  { name:'light in the hall', from:plot, needs:{ painters:['hall'] }, draw:(stage, time) => stage.paint('hall', time, {}) },
  { name:'the telescope', from:outside, needs:{ painters:['telescope','crater'] }, draw:telescope },
  { name:'the dark crater', from:moonNears, needs:{ painters:['crater'] }, draw:(stage, time) => crater(stage, time) },
  { name:'waiting', from:rests-.4, melts:.8, needs:{ painters:['desk'] }, draw:(stage, time) => stage.paint('desk', 7+time-rests, { shut:0, light:1 }) },
  { name:'the next count', from:waits, needs:{ engine:'bridge', painters:['crater','screen','library','pictures'] }, draw:(stage, time) => craterOnTheScreen(stage, time, waits) },
  { name:'the first light', from:toTheScreen[1], needs:{ painters:['crater','library'] }, draw:theFirstLight },
  { name:'something is there', from:162.6, needs:{ painters:['library'] }, draw:library },
  { name:'father and daughter', from:sophia, fine:.5, needs:faceNeeds, draw:fatherAndDaughter },
  // Nobody but us stands before the window, and in it the planet to which they will go.
  { name:'the order', from:order, needs:bridgeNeeds, draw:(stage, time) => bridgeAt(stage, time, 8+time-order, { finer:1.3, gone:1, cut:cameras.towardsThePlanet(time) }) },
  { name:'across the rings', from:setsOut, needs:{ painters:['ring flight'] }, draw:(stage, time) => stage.paint('ring flight', time-setsOut, { dims:shutAt(time), plates:countAt(time) }) },
  { name:'architect', from:architect, needs:{ engine:'bridge', painters:['shadow window','pictures','dark bridge','crater'], drawings:[goldenCrater] }, draw:lastWords },
];

// --- The small portraits ---------------------------------------------------------------------------------------------------
/** The golden light that comes up out of the shell on a face, less of it while the plates are shut, and the blue of the sky. SIDE is -1 or 1, where the gold is.
 * PALE is for Sophia, who has the palest skin: in the cool light of the night alone it would look like wax. */
const netLight = (time, side, pale = false) => {
  // Over the shut net there is only the cool light of the night and of the threads in the girders. When it opens gold comes up from below.
  const gold = 1-shutOver(time), over = (dark, bright) => dark.map((v, i) => mix(v, bright[i], gold));
  return { direction:[.62*side, mix(.30, .16, gold)], key:over((pale ? [1.10, .72, .50] : [.98, .78, .66]).map((v, i) => v+webUnder(time)*[.95, .56, .20][i]), [3.7, 2.35, .92]), fill:over(pale ? [.25, .23, .30] : [.24, .32, .52], [.36, .35, .44]), rim:over([.26, .32, .46], [1.05, .66, .28]), through:over(pale ? [.16, .08, .05] : [.06, .05, .04], [.34, .23, .12]), modelled:.8, mirrors:inEyes.goldenNet([.50*side, .20], mix(.35, 1, gold)) };
};
/** The light of the star over a face, inside the shell with all the gold around it. SIDE is -1 or 1, where the star is. */
const starsLight = (time, side) => ({ ...lit(.3*side, -.9, 1.28, [.60,.52,.44]), through:[1.0,.74,.38].map(v => v*cameras.starlightAt(time)), mirrors:inEyes.star([.5*side, -.35], cameras.starlightAt(time), { large:1.3 }) });
/** So close to it one feels that the star is alive: its light on a face swells and sinks by a few hundredths, slowly and never evenly. */
const breathes = time => 1+.030*Math.sin(1.13*time)+.022*Math.sin(2.71*time+1.3)+.012*Math.sin(6.1*time+.4);
/** The same over the mirrors. */
const nearTheStar = (time, side) => ({ ...lit(.3*side, -.8, 1.05*breathes(time), [.66,.58,.50]), through:[.7,.5,.26].map(v => v*cameras.starlightAt(time)*(1+2.2*(breathes(time)-1))), mirrors:inEyes.star([.5*side, -.40], cameras.starlightAt(time), { large:1.2 }) });
// The light from behind that everybody has for whom a light says nothing else, see portrait-pass.mjs.
const usualRim = [.36, .48, .60];
/** Mara's light. She sinks into the dark with us, when we fall into the black plate, and comes back in the light of the net. */
const maraFalls = time => {
  // The ship's own lamps leave her enough for the end of her sentence. Where it is darkest, the light comes round to the other side.
  const gone = 1-.36*soft(time, 67.7, 68)*(1-soft(time, 68.4, 70.4)), later = soft(time, 67.68, 68), star = starsLight(time, 1), net = netLight(time, 1);
  const both = (name, weaker = 1) => star[name].map((v, i) => gone*mix(v, weaker*net[name][i], later));
  return { direction:star.direction.map((v, i) => mix(v, net.direction[i], later)), key:both('key', .62), fill:both('fill'), rim:usualRim.map((v, i) => mix(v, net.rim[i]*gone, later)), through:both('through'), modelled:net.modelled*later, mirrors:mirrorsBetween(star.mirrors, net.mirrors, later) };
};
const dusk = { direction:[.5, -.7], key:[.40, .30, .20], fill:[.34, .36, .40] }, space = lit(.55, -.7, .9, [.58,.58,.64]);
// The console still lights Malik's eyes when the plates close and
// when he studies the crater. The star continues to set the key light.
const atHelm = light => ({
  ...light, fill:light.fill.map((v,i) => v+[.155,.126,.092][i]), eyes:[.13,.116,.10],
});
const darkCrater = atHelm(dusk);
// The golden floor of the crater, on the screen in front of them. It lights the whole face, from a little below.
const golden = { direction:[.46, -.05], key:[2.1, 1.78, 1.30], fill:[.66, .64, .62], rim:[.20, .28, .40], modelled:.6, mirrors:inEyes.slabs([.46, -.22]) };
// Mara stays on the same side as in the hall. Pass the corner to the
// next speaker halfway through each short pause, without layering faces.
const changeSpeaker = n => (ends(n)+line(n+1).begins)/2;
const craterTurns = [25,26,27,28,29].map(n => {
  const fade = .15;
  const entry = n > 26 ? { from:changeSpeaker(n-1), into:fade } : {};
  const exit = n >= 26 && n < 29 ? { to:changeSpeaker(n)-fade, out:fade } : {};
  return [n, 'left', golden, { ...entry, ...exit }];
});
/** Who speaks in a corner of the picture, by the span of the film: [line, side, light, more]. */
const corners = [
  { from:dawn, until:sophiaCut, who:time => [[2, 'right', space]] },
  { from:mirrors, until:doubt, who:time => [[45, 'left', nearTheStar(time, 1)], [6, 'right', nearTheStar(time, -1)], [7, 'left', maraFalls(time), { to:ends(9)+.12 }],
    [8, 'right', starsLight(time, -1), { to:shell, out:0 }], [10, 'right', netLight(time, 1, true)], [11, 'left', netLight(time, 1)], [12, 'right', atHelm(netLight(time, 1))]] },
  // Sophia was painted in a cold light and has the palest skin. For the same gold as beside her on Mara she needs a warmer one.
  { from:plot, until:outside, who(time, stage) {
    const light = stage.module('hall').hallLight(time), falls = { ...light, mirrors:inEyes.hologram(light.direction, Math.min(1, Math.max(...light.key))) };
    return [[16, 'right', falls], [17, 'left', falls, { to:ends(19)+.1 }], [18, 'right', { ...falls, key:falls.key.map((v, i) => v*[1.12, 1.02, .72][i]), fill:falls.fill.map((v, i) => v*[1.15, .92, .56][i]) }], [20, 'right', falls], [21, 'left', falls, { from:line(21).begins-.75, into:.35, to:outside+1 }]];
  } },
  // His order reaches over the cut to the picture that it asks for.
  { from:outside, until:rests+.4, who:() => [[21, 'left', space, { from:outside-1, into:0, to:ends(21)+.05, out:.2 }], [39, 'left', space, { from:Math.max(ends(21)+.2, line(39).begins-.42) }], [22, 'right', darkCrater], [23, 'left', dusk, { to:rests-.1 }]] },
  // He has said it, and sinks into the dark with the star's light.
  { from:waits, until:looks+1, who:() => [[24, 'right', space, { to:firstDim, out:.2 }]] },
  { from:line(25).begins-.7, until:sophia, who:() => craterTurns },
  { from:order, until:setsOut, who:() => [[34, 'right', space], [35, 'left', space, { x:185 }], [36, 'right', space, { from:line(36).begins-.40 }]] },
];
export function drawCorners(stage, time) {
  // Everybody knows when they come and go, see `drawPerson`.
  for (const { from, until, who } of corners) if (time >= from && time < until) for (const [n, side, light, more] of who(time, stage)) {
    drawPerson(stage.foreground(), stage.faces, stage.fineness, time, n, { side, light, behind:stage.scenery, ...more });
  }
}
