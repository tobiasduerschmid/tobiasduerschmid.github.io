// Take 2 of clip 3: one move through the dark hall of the bridge, from the Captain's question to the reading wall and back to him and his daughter. The rows of the library hang in the hall as light, and
// nothing in them moves: what moves is the camera, and the light that goes from row to row. All seven shots ask the same path, so at a border between two of them there is nothing to see.
// Places are [to the right, down, away] as in first-word-crew-shelves.mjs. Everybody looks to the right, and that is where the camera goes.
import { glassOutline } from '../bridge-glass.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { isRehearsal } from '../first-draws.mjs';
import { goldFor, goldenStone, lastBlue } from './first-word-crew-light.mjs';
import { going, lazily, mix, places } from './first-word-crew-moves.mjs';
import { blurAt, finenessFor, keptBy } from './first-word-crew-shelves.mjs';
import { shots as libraryShots, views } from './first-word-library-shots.mjs';
import { blended, dimmed, personAt } from './first-word-people.mjs';
import { ticks } from './first-word-ticks.mjs';
import { said, shot } from './first-word-times.mjs';
import { fiveRows, shelfRows } from './library-rows.mjs';
import { face } from './library-valley-places.mjs';


// --- Where everything is -------------------------------------------------------------------------------------------------------
const long = 7.2, tall = long*.205*9/16, rowsAt = [7, 0, 7.4], pitch = .888;
const him = [-.36, .03, 1], her = [2.0, .125, 2.02], herAgain = [5.95, .14, 2.9];
/** The two of them at the end, before the stone: from where the camera stands then. */
const both = { hers:[-.455, .150, 1.015], his:[.476, .045, 1.183] };
/** Neighbours are never quite in line and never quite equally bright. Always the same. */
const own = (...numbers) => { const x = Math.sin(numbers.reduce((sum, n, i) => sum+n*[12.9898, 78.233, 37.719][i], 1.7))*43758.5453; return x-Math.floor(x); };
const shelfLayer = n => fiveRows.length+n%shelfRows.length;
// Shelves on both sides of a lane that goes back to the window. On the right the near ones are missing: there hang the five rows.
const shelves = Array.from({ length:10 }, (_, rank) => rank).flatMap(rank => [-3, -2, -1, 0, 1, 2].flatMap(level => [-2, -1, ...rank > 6 ? [1, 2] : []].map(side => {
  const wanders = own(rank, level, side)-.5;
  return { rank, layer:shelfLayer(Math.floor(97*own(side, rank, level))), strong:.6+.4*own(level, side, rank), at:[2.3+Math.sign(side)*(1.05+long/2+(Math.abs(side)-1)*(long+.4))+.10*wanders, level*1.02+.12, 3.4+1.35*rank], size:[long, tall] };
}))).filter(({ at:[, y] }) => y < 2.3);
// The rows that Kite looks through, one for every tick, around the way of the camera. The last one hangs right in it, with a wide gap between two of its stones.
const gap = { layer:2, at:.300 }, searched = lazily(() => ticks.map((tick, n) => {
  const last = n === ticks.length-1, side = n%2 ? 1 : -1, up = [-.98, .92, -1.55, 1.38][n%4];
  return { tick:last ? ticks.at(-9) : tick, layer:last ? gap.layer : shelfLayer(n*7+3), at:last ? [rowsAt[0]+long*(.5-gap.at), .08, 21] : [rowsAt[0]+side*(.5+1.5*own(n, 4)), up, 9+11*(n/ticks.length)**.55], size:[long, tall] };
}));
/** The picture of the far window is so much wider than the painted bridge of the game, because one sees past its right end. */
const further = 1922/1672, window_ = { at:[2.9+22.5*(further-1), -.55, 30], size:[45*further, 25.3] }, deck = 2.86;
const lamps = [[-3.1, 'amber'], [-1.7, 'teal'], [.9, 'teal'], [1.5, 'amber'], [4.4, 'teal'], [5.2, 'amber'], [8.8, 'teal'], [10.6, 'amber'], [13.4, 'teal']].map(([x, colour], n) => ({ at:[x, 2.05+.3*own(n, 1), 12+5*own(n, 2)], size:.055, colour:{ amber:[1, .46, .11], teal:[.10, .62, .78] }[colour], light:.55 }));

// --- Where the camera goes, and what is sharp ----------------------------------------------------------------------------------------
const wallAt = [rowsAt[0], 0, 2.9], backAt = [6.45, 0, 1.9];
const moves = lazily(() => {
  const looksAtHer = said('anyone down there'), place = said('a place to start'), turns = said('later each time'), orders = said('Kite, look through'), waits = said('waiting for the little one');
  const [first] = ticks, last = ticks.at(-1);
  return {
    // Before the five rows it stands a little higher and farther back, so that the captions have room over them.
    way:going([-.10, 0, -.03], [[shot('02-why-somebody').from-5, looksAtHer+3, [.12, 0, .03]], [looksAtHer+.45, said('They built it')+.1, [2.3, 0, 1]], [place+.05, said('flash we get')+.25, [rowsAt[0], -.17, 1.75]], [turns-.2, said('Architect, your')+1.0, [6.33, 0, 1.9]], [orders-1.25, orders+.75, [rowsAt[0], 0, 2.9]]], places),
    // Then it flies through the depth of the hall, slowly at first, and it is through the last row when the last tick has been heard.
    flies:time => Math.min(1, Math.max(0, (time-first+.3)/(last-first+.3)))**2.6,
    back:time => soft(time, waits+.55, waits+3.0),
    // The lens is turned evenly, so what counts is one over the distance. These are places in the hall.
    sharp:going(1/him[2], [[looksAtHer+.6, looksAtHer+1.7, 1/7], [looksAtHer+1.9, said('They built it')+.2, 1/her[2]], [place+.1, said('flash we get')-.2, 1/rowsAt[2]], [turns+.1, said('Architect, your')+.7, 1/herAgain[2]], [orders-1.1, orders+.1, 1/rowsAt[2]]], mix),
    ahead:time => 1/mix(1/rowsAt[2], 1/21, soft(time, first-.3, first+1.2)),
  };
});
const goldOf = lazily(() => ({ wave:said('Then let’s find')-.08, dims:said('flash we get')-.9, quite:said('Not quite'), shape:said('This shape'), each:said('And each time'), same:said('the same thing'), orders:said('Kite, look through'), rows:said('with every flash')+.1 }));
/** How bright the shelves are: they come alight rank after rank, from near to far, and step back when the five rows are looked at. */
const shelfLight = (time, rank) => { const { wave, dims, quite, same } = goldOf(); return soft(time, wave+.115*rank, wave+.115*rank+.5)*mix(1, .17, soft(time, dims-.3, dims+1.6))*mix(1, .15, soft(time, quite, quite+1.2))*(1-soft(time, same, same+2)); };
/** A row that Kite looks at is lit at its tick, and then its light goes out slowly. */
const lookedAt = (time, tick) => time < tick-.02 ? 0 : soft(time, tick-.02, tick+.05)*(.10+.90*Math.exp(-(time-tick)/.42));

// --- What hangs there ------------------------------------------------------------------------------------------------------------------
/** The five rows: they light up one after the other, sink into the shade but for the one shape, and slide over each other. */
function theFive(time) {
  const { rows, quite, shape, each, same, orders } = goldOf(), shade = soft(time, quite, quite+1.1), together = soft(time, same-.1, same+2.9), gone = soft(time, orders+.55, orders+1.15);
  const list = fiveRows.map((_, n) => {
    const on = soft(time, rows+.42*n, rows+.42*n+.45), found = soft(time, shape+.40*n, shape+.40*n+.45), beat = time-(each+.43*n), again = .35*soft(beat, 0, .25)*(1-soft(beat, .35, 1.1));
    return { layer:n, size:[long, tall], at:[rowsAt[0], rowsAt[1]+(n-2)*pitch*(1-together), rowsAt[2]-.002*n], light:on*(1-gone), shade, found:found*(1.05+again)*(1-gone), on:on*(1-gone) };
  });
  // Lying over each other they are like drawings on one sheet: of each landscape a fifth is left, and every shape stays whole.
  return [...list.map(({ found, on, ...row }, n) => ({ ...row, light:row.light*mix(1, 1/(n+1), together), solid:on*mix(.96, 1/(n+1), together), edge:.45*on*(1-.85*together) })), ...list.filter(({ found }) => found > .003).map(({ found, on, ...row }) => ({ ...row, at:[row.at[0], row.at[1], row.at[2]-.02], shape:found, light:0, solid:0, edge:0, only:true }))];
}
function hanging(time) {
  const lit = light => ({ light, solid:.94*Math.min(1, 7*light), edge:.5*light }), all = theFive(time), { wave, orders } = goldOf();
  if (time > wave && time < orders) for (const { rank, strong, ...row } of shelves) { const light = strong*shelfLight(time, rank)*Math.exp(-.045*rank); if (light > .004) all.push({ ...row, ...lit(light) }); }
  if (time > orders) for (const { tick, ...row } of searched()) { const light = 1.1*lookedAt(time, tick); if (light > .004) all.push({ ...row, ...lit(light) }); }
  return all;
}

// --- Pictures that are taken once ---------------------------------------------------------------------------------------------------------
const kinds = [...fiveRows, ...shelfRows];
/** Has the rows painted by the painter of the library, one with every picture of the film. True once all are there. */
function rowsAreThere(stage) {
  const layer = kinds.findIndex((_, n) => !keptBy(stage).has(n));
  if (layer < 0) return true;
  const { now, bare, region, shape } = kinds[layer], wide = stage.scenery.width, taken = (name, moment) => stage.paint('valley', 0, moment, { glow:false }) && stage.photograph(name, wide);
  const picture = taken('one row', now), without = bare && picture && taken('one row without', bare);
  if (!picture || bare && !without) return false;
  stage.paint('shelves', 0, { keep:{ layer, picture, region, bare:without, shape } }, { glow:false });
  // Somebody who only goes through the shot beforehand keeps nothing, and has to see the rest of it all the same.
  return keptBy(stage).has(kinds.length-1) || isRehearsal(stage.scenery.getContext('webgl2'));
}
/** Takes one more of these photographs, if one is missing. The shot before the hall calls this with each picture and before painting it, because in the hall itself one would see the bare rows for a moment. */
export const takeARow = stage => { if (!isRehearsal(stage.scenery.getContext('webgl2')) && stage.ready(needs)) rowsAreThere(stage); };
const picture = name => new URL(`../../../assets/voidbound/film/first-word-hall-${name}.webp`, import.meta.url).href, plates = picture('deck'), aroundTheWindow = picture('window');
/** The window of the bridge at the end of the hall, and in it the crater with the last blue in its stones. */
function farWindow(stage) {
  return stage.once('far window', () => {
    if (!stage.paint('valley', 0, views['13d-the-whole-crater']().moment(shot('13d-the-whole-crater').to-.5), { glow:false })) return;
    const wide = 1672, high = 941, canvas = Object.assign(document.createElement('canvas'), { width:wide*further, height:high }), pen = canvas.getContext('2d'), { scenery } = stage;
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, wide*further, high);
    pen.save();
    // The Captain's chair stands before the painted window. Here nobody has pushed it there.
    pen.clip(new Path2D(glassOutline+'M735,480 H925 V597 H735 Z'));
    // One sees the lower left part of that picture, the same part on every screen.
    const part = 1024/1920, w = part*scenery.width, h = part*scenery.height;
    pen.drawImage(scenery, 0, scenery.height-h, w, h, 0, 0, wide, high*400/576);
    pen.restore();
    pen.drawImage(stage.drawing(aroundTheWindow), 0, 0, wide*further, high);
    return stage.hand('far window', canvas);
  });
}
/** The light that the five rows throw down on the deck: as much as they shine themselves. */
const onTheDeck = time => {
  const list = theFive(time), shines = list.reduce((sum, { light, shade = 0, shape = 0, only }) => sum+(only ? .8*shape : light*mix(1, .22, shade)), 0)/fiveRows.length;
  return { at:rowsAt, half:long/2, colour:[1, .66, .27].map(v => .8*shines*v) };
};

// --- One moment of the hall -----------------------------------------------------------------------------------------------------------------
const breathes = (time, late = 0) => 1+.05*Math.sin(.9*(time-late)+.4)+.03*Math.sin(1.7*(time-late)+2);
function people(stage, time, camera, sharp) {
  const { wave, orders } = goldOf(), at = (name, sheet, place, light, more) => personAt(stage, time, name, sheet, place, camera, blurAt(place[2]-camera[2], sharp), { light, ...more });
  const { from } = shot('02-why-somebody');
  if (time < wave+1.6) at('the Captain in the dark', 0, him, blended(dimmed(lastBlue, soft(time, from, from+1.4)), dimmed(goldenStone, .55), .7*soft(time, wave, wave+.6)), { seen:soft(time, from, from+.9), last:true });
  // Until the camera goes to her Sophia stands beside the picture. Then she takes a small step into it.
  const comes = wave-1.1, hers = [her[0]+.24*(1-soft(time, comes, wave+.1)), her[1], her[2]];
  if (time > comes && time < said('flash we get')) at('Sophia in the hall', 1, hers, blended(dimmed(lastBlue, .5), goldFor('hana', dimmed(goldenStone, breathes(time))), soft(time, wave+.05, wave+1.0)), { body:true });
  if (time > said('just a moment later') && time < ticks.at(-1)) at('Sophia asks the Architect', 1, herAgain, goldFor('hana', dimmed(goldenStone, .82*breathes(time)*(1-.7*soft(time, orders, orders+.8)))), { last:true });
}
function inTheHall(stage, time) {
  if (!rowsAreThere(stage)) return false;
  const view = farWindow(stage);
  if (!view) return false;
  // The last picture of the avenue goes out like the light in it, and out of the same dark comes his face.
  const begins = shot('02-why-somebody').from, leaves = 1-soft(time, begins, begins+.9), avenue = leaves > 0 && stage.once('the avenue', () => stage.paint('valley', begins, views['09b-no-two-alike']().moment(begins-.02), { glow:false }) && stage.photograph('the avenue', stage.scenery.width));
  const { way, flies, sharp:sharpAt, ahead } = moves(), flight = flies(time), camera = places(way(time), [rowsAt[0], .08, 20.7], flight), sharp = Math.max(.7, (flight > 0 ? ahead(time) : 1/sharpAt(time))-camera[2]), glow = mix(.50, .24, soft(time, goldOf().wave, goldOf().wave+2));
  const black = soft(time, ticks.at(-1)-.02, ticks.at(-1)+.10);
  if (!stage.paint('shelves', time, { hall:{ camera, sharp, rows:hanging(time), lamps, pictures:[{ ...window_, picture:view, light:glow*(1-leaves), edge:0, solid:0, mirrored:1.9 }, ...avenue ? [{ at:[camera[0], camera[1], camera[2]+50], size:[80, 45], picture:avenue, light:leaves, solid:0, edge:0, blur:0, front:true, flat:true }] : []], deck:{ down:deck, mirrors:.42, plates:stage.texture(plates), over:onTheDeck(time) } } }, { glow:false })) return false;
  people(stage, time, camera, sharp);
  if (black > 0) darken(stage, black);
  return true;
}
function darken(stage, share) {
  const pen = stage.foreground(1);
  pen.save();
  pen.globalAlpha = share;
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, 1600, 900);
  pen.restore();
}

// --- Before the reading wall ----------------------------------------------------------------------------------------------------------------
const out = ticks.at(-1)+.12;
/** So many kilometres the view of the wall goes back while the two come into the picture, and so many it rises. */
const goesBack = 2.4, rises = .16;
/** The wall as one sees it BACK of the way back, painted as finely as it needs to be when it is out of focus by HAZY. */
function wallFromAfar(stage, time, back, hazy) {
  // Out of focus it needs only half as many pixels.
  const now = views['04-it-moves']().moment(time), { eye, look } = now.camera, fineness = finenessFor(hazy);
  const from = eye.map((v, i) => v+goesBack*back*look[6+i]+(i === 1 ? rises*back : 0));
  return stage.paint('valley', time, { ...now, camera:{ ...now.camera, eye:from }, fineness }, { glow:false }) && stage.photograph('the wall behind them', Math.round(fineness*stage.scenery.width));
}
/** How far the picture of the wall moves to the right from one second to another, in units of the layout, because the camera before it moves to the left. */
function driftSince(from, to) {
  const [a, b] = [from, to].map(time => views['04-it-moves']().moment(time).camera), aside = b.eye.reduce((sum, v, i) => sum+(v-a.eye[i])*a.look[i], 0);
  return -a.focal*aside/(goesBack+a.eye[0]-face.x);
}
/** The wall fills the picture. Then we go back from it and from the two who look at it, both at once, and behind them its stones go on to both sides into the dark. */
function atTheWall(stage, time) {
  const { back:goes } = moves(), back = goes(time);
  if (back <= 0) {
    if (!libraryShots['04-it-moves'].draw(stage, time)) return false;
    const dark = 1-soft(time, out, out+.7);
    if (dark > 0) darken(stage, dark);
    return true;
  }
  const camera = places(wallAt, backAt, back), sharp = mix(rowsAt[2]-camera[2], both.hers[2], soft(back, .25, .85));
  // Once we have arrived, only the drift of the camera is left, and that is a shift of the picture. So the wall is painted for the last time.
  const arrives = said('waiting for the little one')+3.0, hazy = blurAt(rowsAt[2]-camera[2], sharp), picture = back < 1 ? wallFromAfar(stage, time, back, hazy) : stage.once('the wall for the last time', () => wallFromAfar(stage, arrives, 1, hazy));
  if (!picture) return false;
  const drift = back < 1 ? 0 : driftSince(arrives, time);
  // Something that is 50 away shows 20 units of the layout for each of its own.
  if (!stage.paint('shelves', time, { hall:{ camera, sharp, pictures:[{ at:[camera[0]+drift/20, camera[1], camera[2]+50], size:[80, 45], picture, light:mix(1, .80, back), edge:0, fades:.60*back, blur:hazy, solid:1 }], lamps, deck:{ down:deck, mirrors:.35*back, plates:stage.texture(plates) } } }, { glow:false })) return false;
  const stands = ([x, y, z]) => [backAt[0]+x, y, backAt[2]+z], person = (name, sheet, place, light, more) => personAt(stage, time, name, sheet, place, camera, blurAt(place[2]-camera[2], sharp), { light, ...more });
  // He comes up beside her while we go back from the stone.
  person('the Captain looks at her', 0, stands([both.his[0]+.55*(1-soft(back, .35, 1)), both.his[1], both.his[2]]), dimmed(goldenStone, .80*breathes(time, .35)), { mirrored:true, behind:stage.scenery, still:time > arrives+.2 ? Infinity : 200, last:true });
  person('Sophia watches', 1, stands(both.hers), goldFor('hana', dimmed(goldenStone, breathes(time))), { last:true });
  return true;
}

export const painters = { shelves:{ load:() => import('./first-word-crew-shelves.mjs'), make:module => module.createShelves } };
const needs = { painters:['valley', 'shelves'], pictures:[plates], drawings:[aroundTheWindow] }, hall = { needs, draw:inTheHall };
export const shots = {
  '02-why-somebody':hall, '02b-all-the-rows':hall, '03-every-row-differs':hall, '03b-one-shape':hall, '03c-faster-and-faster':hall,
  '04-it-moves':{ needs, draw:(stage, time) => time < out ? inTheHall(stage, time) : atTheWall(stage, time) }, '05-he-looks-at-her':{ needs, draw:atTheWall },
};
