// Who appears in a corner of the picture while the film shows the library: whoever speaks, and sometimes somebody whose face tells something while they listen. In the shots that show the crew themselves nobody stands in a corner.
import { cornerLight } from './first-word-crew-light.mjs';
import { endPicture } from './first-word-faces-shown.mjs';
import { comesAndGoes, drawPortrait } from './first-word-people.mjs';
import { takeOf, takeWith } from './first-word-acting.mjs';
import { ends, line, plan, said, shot, spoken } from './first-word-times.mjs';
import { layout } from '../film-stage.mjs';

/** Shots whose picture is the crew, or in which nobody must be seen. */
const without = new Set(['01-rim', '09-library-at-dawn', '09b-no-two-alike', '02-why-somebody', '02b-all-the-rows', '03c-faster-and-faster', '05-he-looks-at-her', '13d-the-whole-crater', '13c-looked-up', '14-one-count', '14b-the-manual', '14c-go-down', '15-the-line', '16-the-first-word-we-use', '17-down', '17b-under-the-floor', '17c-the-door', '17d-the-lock', '17e-into-the-dark', '17f-the-light-comes', '17g-a-plate', '17h-half-an-hour', '18-the-last-burst', '19-architect']);
/** How a portrait stands in its corner. The middle third of the picture stays free, and so does everything over the lower two fifths. */
const portrait = { size:470, aside:214, cut:.82 };
/** Where everybody looks closely at the stones, the portraits are smaller and stand where nothing is carved that somebody reads. */
const beside = { ...portrait, size:310, aside:138 }, closeLooks = new Set(['10-it-teaches-it-to-count', '07b-what-changes', '07c-where-else']);
const usualSide = { captain:'right', pilot:'right', engineer:'left', hana:'left' };

// Kite is only heard. Everybody else who is not named here appears for their own words, on their usual side. FROM and TO are when somebody is there; without them it is a moment before the words and a moment after.
const left = (part, more = {}) => ({ part, side:'left', ...more }), right = (part, more = {}) => ({ part, side:'right', ...more });
const staged = {
  // The five rows need the whole picture. Mara is there when she has understood them.
  '03b-one-shape':() => [right('Then it’s the same thing')],
  '04-it-moves':() => [right('They’re swimming!', { to:said('They’ve carved a whole') }), left('They’ve carved a whole story'), left('Is that them?', { from:said('Is that them?')-.30 })],
  // The big one is on the right, so both come where the little one's stone ends.
  '10-it-teaches-it-to-count':() => [left('It’s teaching', { to:ends('It’s teaching')+.02, out:.2 }), left('And us!', { from:said('And us!')-.22 })],
  // Both rows of signs are read here. Only the dark on the right is free, and there they come one after the other.
  '07b-what-changes':() => ['Here! The big one', 'It’s the same sign, only', 'Then what’s this?', 'Easy! It’s turning', 'Or it’s waiting', 'Then we need a second'].map(part => right(part, { from:said(part)-.26, to:ends(part)+.04, out:.22 })),
  // On the right stands the sign that it is all about, so Malik comes where Mara has been. One sees that he has the idea before he says it.
  '07c-where-else':() => [left('A light can’t turn', { to:ends('A light can’t turn')-.1, out:.24 }), left('No. But it comes back!', { from:ends('A light can’t turn')+.18, to:shot('07c-where-else').to-.4 })],
  // The climb round the corner of the wall belongs to the wall.
  '07-the-first-word':() => [right('That’s a nice guess.', { to:ends('It fits the pictures')+.2 })],
  '08-the-back-of-the-slab':() => [right('I only see one.'), left('Give me a moment.'), right('There it is!'), left('Kite, you can read!')],
  // Nobody answers her, and she stays with the little one for a while.
  '11-it-does-not-come-back':() => [right('It’ll come back.', { to:ends('It’ll come back.')+1.4, out:.9 })],
  // It is dark. One sees them only when the stone begins to shine.
  '13-what-the-stone-keeps':() => [right('Mara, your lamp', { to:said('giving the light')+.9 }), left('No, it isn’t. The stone', { to:ends('No, it isn’t. The stone')+.1 }), right('Then there has to be a list')],
};
/** Lines of which one only hears the voice, because the picture has to be free or the speaker stands in it anyway. */
const unseen = ['But with every flash', 'Not quite.', 'The sea goes on', 'It’s a dictionary', 'The big one’s waiting', 'Architect, your software'];

/** Everybody in the corners of a shot: { who, words, side, from, to, into, out }. */
function castOf({ name, lines }) {
  const own = staged[name]?.() ?? [], done = new Set(own.map(({ part }) => takeWith(part)));
  // A line that nobody has staged yet, because it is new, appears all the same.
  const others = lines.map(n => spoken.find(one => one.n === n)).filter(({ who, words }) => who !== 'kite' && !done.has(takeWith(words)) && !unseen.some(begin => words.startsWith(begin))).map(({ words, who }) => ({ part:words, side:usualSide[who] }));
  return [...own, ...others].map(({ part, ...one }) => { const { who, words, begins, lasts } = line(part); return { to:begins+lasts+.12, ...one, from:Math.max(shot(name).from, one.from ?? begins-.42), who, words }; });
}
const casts = new Map();
function castAt(place) {
  if (!casts.has(place.name)) {
    let cast = [];
    // The script can change under this table. Then the shot plays with the usual sides, and the console says what is missing.
    try { cast = castOf(place); } catch (error) { console.warn(`The corners of ${place.name} are out of date: ${error.message}`); delete staged[place.name]; cast = castOf(place); }
    casts.set(place.name, cast);
  }
  return casts.get(place.name);
}

export function drawCorners(stage, time) {
  endPicture(stage);
  const place = plan.findLast(({ from }) => time >= from) ?? plan[0], before = plan[plan.indexOf(place)-1];
  if (without.has(place.name)) return;
  // A voice can go on over the cut, and then its portrait does, too.
  for (const { name, cast } of [before && !without.has(before.name) && { name:before.name, cast:castAt(before).filter(({ to }) => to+.5 > place.from) }, { name:place.name, cast:castAt(place) }].filter(Boolean)) for (const { who, words, side, from, to, into, out } of cast) {
    if (time < from || time > to+.5) continue;
    const pen = stage.foreground(), { lamp, away, there } = comesAndGoes(time, from, to, { into, out }), onRight = side === 'right', { size, aside, cut } = closeLooks.has(name) ? beside : portrait;
    if (!there) continue;
    const outwards = (aside+.40*size)*away;
    drawPortrait(pen, stage.faces, stage.fineness, takeOf(takeWith(words)), time, { at:[onRight ? layout.width-aside+outwards : aside-outwards, layout.height+(.5-cut)*size], size, cut, mirrored:onRight, light:cornerLight(name, time, who), lamp, behind:stage.scenery });
  }
}
