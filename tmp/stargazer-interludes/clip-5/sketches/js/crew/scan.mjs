// Where the eyes rest from moment to moment, around the thing or person they are turned to. Eyes are never still:
// they rest, leap a little and rest again, at uneven times. A pure function of film time, in any order of seconds.
// Sizes and durations after Lee, Badler and Badler 2002, "Eyes alive": many small leaps and few large ones, a leap that
// lasts longer the farther it goes, and shorter rests for somebody who talks than for somebody who listens.
import {hash} from '/js/face-engine/draw.mjs';
import {leastJerk} from '/js/voidbound/head-turn.mjs';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const stretch=12; // seconds planned at a time
// Seconds of rest: the least, the mean of what comes on top, the most.
const rest={talk:[.32,.85,2.4],listen:[.45,1.25,3.1]};
// Degrees of a leap that has no other aim: the mean and the most.
const usual=.55,largest=1.7;
// How often a leap goes to the right, up right, up, … Eyes go sideways, up and down more easily than aslant.
const ways=[.155,.065,.177,.074,.168,.079,.204,.078];
// On a face, in metres from the point between its eyes: its two eyes and its mouth. Whoever listens watches the mouth more.
const places=[[-.0315,0],[.0315,0],[.004,.066]];
const pull={talk:[.44,.38,.18],listen:[.35,.33,.32]};

const drawn=(shares,x)=>{let i=0;for(let sum=shares[0];x>sum&&i<shares.length-1;sum+=shares[i])i++;return i;};

/**
 * `spoken` are the [from,to] stretches in which this person talks; `leaps` the moments at which the eyes leave for
 * another target: a small leap near one of them goes along with it. Returns (seconds) => {across,down,x,y}: the place on a
 * face in metres, and an aim of no importance in degrees (right and down positive).
 */
export function scanner({seed=1,spoken=[],leaps=[]}={}){
  const talks=t=>spoken.some(([from,to])=>t>=from-.3&&t<to);
  const chunks=new Map();
  function planned(c){
    if(chunks.has(c))return chunks.get(c);
    const events=[],chance=k=>hash(seed*7.13+c*31.71+k*1.37);
    let at=c*stretch+.12+.5*chance(0),place=-1;
    for(let k=1;at<(c+1)*stretch-.15;k+=7){
      const kind=talks(at)?'talk':'listen';
      const weights=pull[kind].map((w,i)=>i===place?0:w),sum=weights.reduce((a,b)=>a+b);
      place=drawn(weights.map(w=>w/sum),chance(k));
      const size=Math.min(largest,-usual*Math.log(1-.97*chance(k+1)));
      const way=(drawn(ways,chance(k+2))+.7*(chance(k+3)-.5))*Math.PI/4;
      const near=leaps.find(leap=>at>leap-.25&&at<leap+.4);
      const when=near??at;
      if(!events.length||when-events.at(-1).at>.12)events.push({at:when,across:places[place][0],down:places[place][1],x:size*Math.cos(way),y:-size*Math.sin(way)});
      const [least,mean,most]=rest[kind];
      at=Math.max(at,when)+clamp(least-mean*Math.log(1-.97*chance(k+4)),least,most);
    }
    chunks.set(c,events);
    return events;
  }
  return t=>{
    const c=Math.floor(t/stretch);
    const near=[...planned(c-1).slice(-1),...planned(c),...planned(c+1).slice(0,1)];
    let i=near.length-1;
    while(i>0&&near[i].at>t)i--;
    const to=near[i],from=near[i-1]??to;
    // On a face about a metre away three centimetres are a degree and a half.
    const far=Math.hypot(48*(to.across-from.across)+to.x-from.x,48*(to.down-from.down)+to.y-from.y);
    const u=leastJerk((t-to.at)/(.025+.0024*far));
    const mix=key=>from[key]+(to[key]-from[key])*u;
    return {across:mix('across'),down:mix('down'),x:mix('x'),y:mix('y')};
  };
}
