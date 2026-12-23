// Somebody who follows a series of events without a word, a signal they count
// for instance. Now and then an event gets a small answer. Towards the end the
// face draws together, the breath stops, and the lips part when it is over.
// A pose depends only on the time asked for.

import { hash } from './draw.mjs';
import { stroke, strokeLead } from './soft-move.mjs';

const ease = x => { const u = Math.max(0,Math.min(1,x)); return u*u*(3-2*u); };
const radiansPerDegree = Math.PI/180;

// All times are in seconds.
// Whoever has seen the last event lets go within this time.
const letGo = .6;
// The lips take shorter, because they are about to part.
const lipsApart = { after:.1, within:.2, jaw:.09 };
const lipsLoose = .45;
// The breath stops with the last event but one. It goes on this long after the last.
const breathOn = .12;

// Up and down again, 1 at the height.
const swell = (age,up,down) => ease(age/up)*(1-ease((age-up)/down));

// The answers to one event, by its age. The lower lids tighten, the lips begin to
// form the number, or the chin dips. `big` runs from 0 to 1.
const nodRise = .05;
const answers = {
  squint:age => .15*swell(age,.22,.3),
  jaw:age => .24*swell(age,.21,.24),
  pitch:(age,big) => (1+.3*big)*radiansPerDegree*stroke(age-strokeLead*nodRise,nodRise,2*nodRise),
};
const kinds = Object.keys(answers);
const longestAnswer = 1.6;

// Which events get which answer: about two of three, and never the same answer
// twice in a row. The lips answer most often. They show best that somebody counts.
const lipsShare = .7;
function drawnAnswers(beats, seed) {
  const chance = (i,k) => hash(seed*3.1+7.7*i+k);
  const count = Math.round(beats.length*(.62+.09*hash(seed+.3)));
  const chosen = new Set(beats.map((_,i) => i).sort((a,b) => chance(a,.1)-chance(b,.1)).slice(0,count));
  const drawn = [];
  beats.forEach((at,i) => {
    if (!chosen.has(i)) return;
    // After the last event only the lids answer in time for the first word.
    const possible = i === beats.length-1 ? ['squint'] : kinds;
    const others = possible.filter(kind => kind !== drawn.at(-1)?.kind);
    if (!others.length) return;
    const kind = others.includes('jaw') && chance(i,.6) < lipsShare ? 'jaw' : others[Math.floor(others.length*chance(i,.4))];
    drawn.push({ at, kind, big:chance(i,.8) });
  });
  return drawn;
}

/** The stretch [from,to] in which the breath stops, for `holds` of createBodyTrack. */
export function heldBreath(beats) {
  return [beats.at(-2) ?? beats[0],beats.at(-1)+breathOn];
}

/**
 * What the face of a silent observer adds to its pose. `beats` are the moments of the events, in
 * seconds and in order. Tension builds over the last share `build` of the series.
 *
 * Returns (seconds) => {squint,press,brow,inner,pitch,jaw}: `pitch` in radians, positive lowers the
 * chin, the rest in pose units. The lips stay apart after the end, until the caller lets them speak.
 */
export function watchBeats({ beats, seed, build = 1/3 }) {
  const drawn = drawnAnswers(beats,seed);
  const first = beats[0] ?? Infinity, last = beats.at(-1) ?? Infinity;
  const building = build*(last-first);
  return seconds => {
    const face = { squint:0, press:0, brow:0, inner:0, pitch:0, jaw:0 };
    if (!(seconds > first)) return face;
    if (seconds < last+longestAnswer) {
      for (const { at, kind, big } of drawn) {
        const age = seconds-at;
        if (age > 0 && age < longestAnswer) face[kind] += answers[kind](age,big);
      }
    }
    const over = seconds-last;
    const tense = building > 0 ? ease(1+over/building) : 0;
    const held = tense*(1-ease(over/letGo));
    face.brow = -.3*held;
    face.inner = -.15*held;
    face.squint += .16*held;
    // The lips form the numbers less and less, and close.
    const closed = tense*(1-ease(over/lipsLoose));
    face.press = .33*closed;
    face.jaw = face.jaw*(1-closed)+lipsApart.jaw*ease((over-lipsApart.after)/lipsApart.within);
    return face;
  };
}
