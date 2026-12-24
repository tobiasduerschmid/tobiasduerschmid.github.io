// The breath and the small head and chest movements of one person. The
// phrases and stressed words of a speaker drive the head. Somebody silent
// sways and changes place now and then. A pose depends only on the time
// asked for, so a replayed line looks the same as the first time.

import { hash } from './draw.mjs';
import { stroke, strokeLead } from './soft-move.mjs';

const TAU = 2*Math.PI;
const radiansPerDegree = Math.PI/180;
const clamp01 = x => Math.max(0,Math.min(1,x));
const signed = n => 2*hash(n)-1;
const ease = x => { const u=clamp01(x); return u*u*(3-2*u); };
const settle = x => { const u=clamp01(x); return u*u*u*(u*(6*u-15)+10); };

// How much this person is talking, 0..1.
function talkingWeight(phrases) {
  return t => phrases.reduce((most,[from,to])=>
    Math.max(most,ease((t-from+.3)/.3)*ease((to+.3-t)/.3)),0);
}

// Resting places. Angles are in degrees up to the end of `sample`.
const upright = Object.freeze({ pitch:0, yaw:0, roll:0, lean:0 });

function restingPlace(seed,i,reach) {
  const k=seed*13.1+4*i;
  return {
    pitch:reach*.9*signed(k+1),
    yaw:reach*1.35*signed(k+2),
    roll:reach*.75*signed(k+3),
    lean:.16*signed(k+4),
  };
}

const moveSeconds = (seed,i) => .75+.5*hash(seed+.7*i);

function between(a,b,u) {
  return {
    pitch:a.pitch+(b.pitch-a.pitch)*u,
    yaw:a.yaw+(b.yaw-a.yaw)*u,
    roll:a.roll+(b.roll-a.roll)*u,
    lean:a.lean+(b.lean-a.lean)*u,
  };
}

// The head goes where the eyes go, and leans there, never the other way.
// `turns` are the leaps of the eyes, as { at, side }.
function withTheEyes(place,before,start,turns) {
  // A move takes about a second, so it also meets the leaps soon after it begins.
  const sides=turns.filter(({ at })=>at>start-.6 && at<start+1).map(({ side })=>side);
  if (!sides.length) return place;
  // Eyes that leave and return at once do not take the head along.
  if (sides.some(side=>side!==sides[0])) return { ...place, yaw:before.yaw };
  return { ...place, yaw:sides[0]*Math.max(Math.abs(place.yaw),sides[0]*before.yaw), roll:sides[0]*Math.abs(place.roll) };
}

// A speaker takes a new place with a phrase, unless the last move began
// only a moment ago.
function speakerMoves(seed,phrases,turns) {
  const moves=[];
  phrases.forEach(([from],i)=>{
    const start=from-.18;
    if (moves.length && start-moves.at(-1).start<1.1) return;
    const place=withTheEyes(restingPlace(seed,i,1),moves.at(-1)?.place ?? upright,start,turns);
    moves.push({ start, seconds:moveSeconds(seed,i), place });
  });
  return moves;
}

// A move can begin before the last one has quite ended. Each one starts
// from wherever the body is, so the head never jumps.
function speakerPlace(seed,phrases,turns) {
  const moves=speakerMoves(seed,phrases,turns);
  return t => {
    let place=upright;
    for (const move of moves) {
      if (t<=move.start) break;
      place=between(place,move.place,settle((t-move.start)/move.seconds));
    }
    return place;
  };
}

// Somebody silent changes place every few seconds for as long as anyone
// looks. The moves are too far apart to overlap.
function silentPlace(seed) {
  const start=n=>4.4*n+1.8*hash(seed+1.9*n);
  return t => {
    const slot=Math.floor(t/4.4);
    const n=t<start(slot) ? slot-1 : slot;
    return between(restingPlace(seed,n-1,.75),restingPlace(seed,n,.75),
      settle((t-start(n))/moveSeconds(seed,n)));
  };
}

// Three slow waves that never line up, one set for each axis.
function swayNoise(seed,k) {
  const [h0,h1,h2]=[0,1,2].map(j=>hash(seed*13.1+7.3*k+j));
  return t => .5*Math.sin(TAU*(.13*t+h0))+.3*Math.sin(TAU*(.31*t+h1))+.2*Math.sin(TAU*(.71*t+h2));
}

function swaying(seed) {
  const [pitch,yaw,roll]=[1,2,3].map(k=>swayNoise(seed,k));
  return (t,talk) => {
    const a=.56+.04*talk;
    return { pitch:a*pitch(t), yaw:1.15*a*yaw(t), roll:.6*a*roll(t) };
  };
}

// What the head and the brows do at the height of a stressed word, per unit
// of size. `share` is the chance of a kind in the first draw. The brows can
// mark a word while the head hardly moves.
const gestures = {
  dip:{ share:.44, pitch:1.6, yaw:.35, roll:.3, brow:.06 },
  lift:{ share:.14, pitch:-1.1, yaw:.3, roll:0, brow:.1 },
  turn:{ share:.16, pitch:.4, yaw:1, roll:.7, brow:.05 },
  brow:{ share:.26, pitch:.3, yaw:0, roll:.2, brow:.32 },
};
const kinds = Object.keys(gestures);

function drawnKind(h) {
  let sum=0;
  return kinds.find(kind => h<(sum+=gestures[kind].share)) ?? kinds.at(-1);
}

// The same gesture twice running reads as a stamp. Whoever would repeat
// one takes a gesture that the last two words did not have.
function nextKind(seed,i,last,older) {
  const kind=drawnKind(hash(seed*3.7+2.3*i));
  if (kind!==last) return kind;
  const others=kinds.filter(other => other!==last && other!==older);
  return others[Math.floor(others.length*hash(seed*1.9+i))];
}

// Nobody marks every weaker word.
const passesOver = (seed,size,i) => size<.75 && hash(seed*5.1+4.9*i)<.35;

// Which way a gesture leans or turns: after the eyes, if they have just left.
function sideOf(seed,i,at,turns) {
  const near=turns.filter(turn=>Math.abs(turn.at-at)<.4);
  return near.at(-1)?.side ?? (signed(seed*13.1+5*i+97)<0 ? -1 : 1);
}

// A beat can bring its own `draw`, the number that decides everything left to
// chance, and its `gesture`, or 'none'. Then no other word has a say in its stroke. A beat
// without them is drawn by its place in the row.
function markedWords(seed,beats,turns) {
  const words=[];
  let kind, last;
  beats.forEach(({at,size,brows=1,draw,gesture},place)=>{
    const i=draw ?? place;
    if (gesture==='none' || passesOver(seed,size,i)) return;
    [kind,last]=[gesture ?? nextKind(seed,i,kind,last),kind];
    const { pitch, yaw, roll, brow }=gestures[kind];
    const big=size*(.3+.7*hash(seed+3.1*i));
    const side=sideOf(seed,i,at,turns);
    // A bigger stroke takes longer.
    const rise=.055+.045*big+.02*hash(seed*2.3+1.7*i);
    words.push({
      place, draw:i, gesture:kind,
      at:at+.06*signed(seed*4.3+3.3*i), rise, fall:rise*(1.7+.9*hash(seed*6.1+i)),
      pitch:big*pitch, yaw:big*side*yaw, roll:big*side*roll, brow:big*brow*brows,
    });
  });
  return words;
}

function stressing(words,brows) {
  return t => {
    const sum={ pitch:0, yaw:0, roll:0, brow:0 };
    for (const word of words) {
      const u=t-word.at;
      if (u<=-strokeLead*word.rise || u>=12*word.fall) continue;
      const strike=stroke(u,word.rise,word.fall);
      sum.pitch+=word.pitch*strike;
      sum.yaw+=word.yaw*strike;
      sum.roll+=word.roll*strike;
      sum.brow+=brows*word.brow*strike;
    }
    return sum;
  };
}

// The visible breath in a pause before a phrase, 0..1. People speak while
// they breathe out, so a full breath also comes before the first phrase.
// Under strain it is snatched. Few words use little air, so little comes back
// before the next phrase.
const airFor = 1.6; // seconds of speech that use up a breath
function inhaling(phrases,tension) {
  let spoken=0; // seconds since the last full breath
  const intakes=phrases
    .map(([to],i)=>({ from:i ? phrases[i-1][1] : -Infinity, to, said:i ? phrases[i-1][1]-phrases[i-1][0] : airFor }))
    .map(({ from, to, said })=>{
      spoken+=said;
      const pause=ease((to-from-.14)/.16), depth=pause*ease(spoken/airFor);
      if (to-from>.18) spoken*=1-pause;
      return { on:Math.max(from-.04,to-.43+.15*tension), to, depth, pause:to-from };
    })
    .filter(({ pause })=>pause>.18);
  // The larger of two breaths counts. With this power one takes over from the
  // other softly, where the plain maximum would change its speed at once.
  return t => Math.sqrt(Math.sqrt(intakes.reduce((sum,{on,to,depth})=>
    sum+(ease((t-on)/(to-on))*(1-ease((t-to)/1.12))*depth)**4,0)));
}

// Under strain the breath is quicker and shallower, and stays high in the
// chest, even more so while somebody speaks and never quite breathes out.
function breathing(seed,period,tension) {
  const phase=hash(seed), length=period*(1-.3*tension);
  const level=.5+.08*tension, depth=.16*(1-.3*tension), intake=.36*(1-.15*tension);
  return (t,talk,inhale) => {
    const theta=TAU*(t/length+phase);
    const rest=Math.sin(theta+.35*Math.sin(theta));
    return clamp01(level+.05*tension*talk+depth*rest*(1-.5*talk)+intake*inhale);
  };
}

// The stretches in which somebody holds the breath. It comes to a stop, and is
// let go afterwards.
const holdIn = .3, holdOut = .4; // seconds
function holding(holds,breathAt) {
  const kept=holds.map(([from,to])=>({ from, to, breath:breathAt(from) }));
  return t => {
    let breath=breathAt(t);
    for (const { from, to, breath:still } of kept) {
      const share=ease((t-from+holdIn)/holdIn)*(1-ease((t-to)/holdOut));
      breath+=share*(still-breath);
    }
    return breath;
  };
}

// A listener's head goes half the way with the speaker's, a little later.
function following(follow) {
  if (!follow) return () => upright;
  return t => {
    const { pitch, yaw }=follow(t-.6);
    return { pitch:.5*pitch/radiansPerDegree, yaw:.5*yaw/radiansPerDegree };
  };
}

// Seconds from the end of a phrase to the start of the nod that answers it.
export const nodDelay = .25;
const nodRest = 3; // seconds between two nods

// The nods of a listener: after some of the phrases the other person ends,
// one soft dip, now and then with a smaller one behind it. `ends` are in
// order. `begins` is when the chin sets off, `lowest` when it turns back up.
export function answeringNods(seed,ends) {
  const nods=[];
  let last=-Infinity;
  for (const end of ends) {
    if (hash(seed+3.7*end)>=.6 || end-last<nodRest) continue;
    last=end;
    const rise=.06+.025*hash(seed+2.9*end);
    const begins=end+nodDelay, at=begins+strokeLead*rise;
    nods.push({ begins, at, rise, lowest:at+1.45*rise,
      degrees:1+1.2*hash(seed+1.3*end),
      again:hash(seed+5.3*end)<1/3 ? .3+.2*hash(seed+7.1*end) : 0 });
  }
  return nods;
}

function nodding(seed,ends) {
  const nods=answeringNods(seed,ends);
  return t => {
    const sum={ pitch:0, brow:0 };
    for (const { at,rise,degrees,again } of nods) {
      const u=t-at;
      if (u<=-strokeLead*rise || u>=3) continue;
      // The second dip begins after the first has turned back. Any sooner
      // and the two become a single deep one.
      const dip=stroke(u,rise,2.3*rise)+again*stroke(u-.5-2*rise,.9*rise,2*rise);
      sum.pitch+=degrees*dip;
      sum.brow+=.06*dip;
    }
    return sum;
  };
}

// Somebody who speaks tilts their head to the side by a degree and a half at most,
// however its place, its sway and its strokes add up. The last fifth is harder, as
// at the end of any movement of a neck.
const furthest=1.5, freely=1.2;
function tilted(angle) {
  const beyond=Math.abs(angle)-freely, rest=furthest-freely;
  return beyond<=0 ? angle : Math.sign(angle)*(freely+rest*Math.tanh(beyond/rest));
}

// Compile once per person and take. Times are in seconds. `phrases` are
// the [from,to] stretches this person speaks, in order; `beats` are their
// stressed words. A listener gets the speaker's sampler as `follow` and
// the ends of the speaker's phrases as `nods`. Two people cannot follow
// each other. `brows` is how far the brows go to mark a word, 1 for a face
// on which they show easily. A beat can say with its own `brows` which way
// they go, 1 up and negative down. With its own `draw` and `gesture`, as an
// earlier track lists them in `strokes`, it keeps its stroke whatever happens to
// the words around it. `breathSeed` sets where in a breath the take
// begins, for a breath that was fitted to the lines. `turns` are the moments
// at which the eyes of a speaker leave for something, as { at, side }, side
// 1 for a positive yaw. `tension` is how strained the breath is, from 0 to 1.
// `holds` are the [from,to] stretches in which the breath stands still.
// The angles come back in radians, positive pitch
// lowers the chin; `lean` and `brow` are in pose units.
export function createBodyTrack({ seed, period=4.2, phrases=[], beats=[], follow=null, nods=[],
  energy=1, brows=1, breathSeed=seed, turns=[], tension=0, holds=[] }) {
  const talkAt=talkingWeight(phrases);
  const placeAt=phrases.length ? speakerPlace(seed,phrases,turns) : silentPlace(seed);
  const swayAt=swaying(seed);
  const words=markedWords(seed,beats,turns);
  const stressAt=stressing(words,brows);
  const inhaleAt=inhaling(phrases,tension);
  const breathe=breathing(breathSeed,period,tension);
  const breathAt=holding(holds,t=>breathe(t,talkAt(t),inhaleAt(t)));
  const followAt=following(follow);
  const nodAt=nodding(seed,nods);
  const scale=energy*radiansPerDegree;

  function sample(seconds) {
    const talk=talkAt(seconds);
    const inhale=inhaleAt(seconds);
    const place=placeAt(seconds);
    const sway=swayAt(seconds,talk);
    const stress=stressAt(seconds);
    const heard=followAt(seconds);
    const nod=nodAt(seconds);
    return {
      breath:breathAt(seconds),
      inhale,
      pitch:scale*(place.pitch+sway.pitch+stress.pitch-.44*inhale+heard.pitch+nod.pitch),
      yaw:scale*(place.yaw+sway.yaw+stress.yaw+heard.yaw),
      roll:radiansPerDegree*tilted(energy*(place.roll+sway.roll+stress.roll)),
      lean:place.lean,
      brow:stress.brow+.04*inhale+nod.brow,
    };
  }
  // Which beats got a stroke, by their place in `beats`, and which one.
  sample.strokes=words.map(({ place, draw, gesture })=>({ place, draw, gesture }));
  return sample;
}
