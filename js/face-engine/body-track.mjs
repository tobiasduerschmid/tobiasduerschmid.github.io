// The breath and the small head and chest movements of one person. The
// phrases and stressed words of a speaker drive the head. Somebody silent
// sways and changes place now and then. A pose depends only on the time
// asked for, so a replayed line looks the same as the first time.

import { stroke } from './soft-move.mjs';

const TAU = 2*Math.PI;
const radiansPerDegree = Math.PI/180;
const clamp01 = x => Math.max(0,Math.min(1,x));
const fract = x => x-Math.floor(x);
const hash = n => fract(Math.sin(n*12.9898)*43758.5453);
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

// A speaker takes a new place with a phrase, unless the last move began
// only a moment ago.
function speakerMoves(seed,phrases) {
  const moves=[];
  phrases.forEach(([from],i)=>{
    const start=from-.18;
    if (moves.length && start-moves.at(-1).start<1.1) return;
    moves.push({ start, seconds:moveSeconds(seed,i), place:restingPlace(seed,i,1) });
  });
  return moves;
}

// A move can begin before the last one has quite ended. Each one starts
// from wherever the body is, so the head never jumps.
function speakerPlace(seed,phrases) {
  const moves=speakerMoves(seed,phrases);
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
// of size, and how large a share of the words each kind marks. A brow can
// mark a word while the head hardly moves.
const gestures = {
  dip:{ share:.44, pitch:1.6, yaw:.35, roll:.3, brow:.06 },
  lift:{ share:.14, pitch:-1.1, yaw:.3, roll:0, brow:.1 },
  turn:{ share:.16, pitch:.4, yaw:1, roll:.7, brow:.05 },
  brow:{ share:.26, pitch:.3, yaw:0, roll:.2, brow:.12 },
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

// Which way a gesture leans or turns.
const sideOf = (seed,i) => signed(seed*13.1+5*i+97)<0 ? -1 : 1;

function markedWords(seed,beats) {
  const words=[];
  let kind, last;
  beats.forEach(({at,size},i)=>{
    if (passesOver(seed,size,i)) return;
    [kind,last]=[nextKind(seed,i,kind,last),kind];
    const { pitch, yaw, roll, brow }=gestures[kind];
    const big=size*(.3+.7*hash(seed+3.1*i));
    const side=sideOf(seed,i);
    // A bigger stroke takes longer.
    const rise=.055+.045*big+.02*hash(seed*2.3+1.7*i);
    words.push({
      at:at+.06*signed(seed*4.3+3.3*i), rise, fall:rise*(1.7+.9*hash(seed*6.1+i)),
      pitch:big*pitch, yaw:big*side*yaw, roll:big*side*roll, brow:big*brow,
    });
  });
  return words;
}

function stressing(seed,beats) {
  const words=markedWords(seed,beats);
  return t => {
    const sum={ pitch:0, yaw:0, roll:0, brow:0 };
    for (const word of words) {
      const u=t-word.at;
      if (u<=-6*word.rise || u>=12*word.fall) continue;
      const strike=stroke(u,word.rise,word.fall);
      sum.pitch+=word.pitch*strike;
      sum.yaw+=word.yaw*strike;
      sum.roll+=word.roll*strike;
      sum.brow+=word.brow*strike;
    }
    return sum;
  };
}

// The visible breath in a pause before a phrase, 0..1. People speak while
// they breathe out, so a full breath also comes before the first phrase.
function inhaling(phrases) {
  const intakes=phrases
    .map(([to],i)=>({ from:i ? phrases[i-1][1] : -Infinity, to }))
    .filter(({from,to})=>to-from>.18)
    .map(({from,to})=>({ on:Math.max(from-.04,to-.43), to, depth:ease((to-from-.14)/.16) }));
  return t => intakes.reduce((most,{on,to,depth})=>
    Math.max(most,ease((t-on)/(to-on))*(1-ease((t-to)/1.12))*depth),0);
}

function breathing(seed,period) {
  const phase=hash(seed);
  return (t,talk,inhale) => {
    const theta=TAU*(t/period+phase);
    const rest=Math.sin(theta+.35*Math.sin(theta));
    return clamp01(.5+.16*rest*(1-.5*talk)+.36*inhale);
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
    const begins=end+nodDelay, at=begins+6*rise;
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
      if (u<=-6*rise || u>=3) continue;
      // The second dip begins after the first has turned back. Any sooner
      // and the two become a single deep one.
      const dip=stroke(u,rise,2.3*rise)+again*stroke(u-.5-2*rise,.9*rise,2*rise);
      sum.pitch+=degrees*dip;
      sum.brow+=.06*dip;
    }
    return sum;
  };
}

// Compile once per person and take. Times are in seconds. `phrases` are
// the [from,to] stretches this person speaks, in order; `beats` are their
// stressed words. A listener gets the speaker's sampler as `follow` and
// the ends of the speaker's phrases as `nods`. Two people cannot follow
// each other. The angles come back in radians, positive pitch lowers the
// chin; `lean` and `brow` are in pose units.
export function createBodyTrack({ seed, period=4.2, phrases=[], beats=[], follow=null, nods=[], energy=1 }) {
  const talkAt=talkingWeight(phrases);
  const placeAt=phrases.length ? speakerPlace(seed,phrases) : silentPlace(seed);
  const swayAt=swaying(seed);
  const stressAt=stressing(seed,beats);
  const inhaleAt=inhaling(phrases);
  const breathAt=breathing(seed,period);
  const followAt=following(follow);
  const nodAt=nodding(seed,nods);
  const scale=energy*radiansPerDegree;

  return function sample(seconds) {
    const talk=talkAt(seconds);
    const inhale=inhaleAt(seconds);
    const place=placeAt(seconds);
    const sway=swayAt(seconds,talk);
    const stress=stressAt(seconds);
    const heard=followAt(seconds);
    const nod=nodAt(seconds);
    return {
      breath:breathAt(seconds,talk,inhale),
      inhale,
      pitch:scale*(place.pitch+sway.pitch+stress.pitch-.44*inhale+heard.pitch+nod.pitch),
      yaw:scale*(place.yaw+sway.yaw+stress.yaw+heard.yaw),
      roll:scale*(place.roll+sway.roll+stress.roll),
      lean:place.lean,
      brow:stress.brow+.04*inhale+nod.brow,
    };
  };
}
