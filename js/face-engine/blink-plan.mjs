// When a speaker blinks. Many blinks come after two or three seconds and a
// few much later. They like to go with a change of gaze or fall into a rest,
// and they stay away from the words that matter. All times are in seconds.

import { hash } from './draw.mjs';

const clamp = (x,low,high) => Math.max(low,Math.min(high,x));

const soonest = .9, longestWait = 6.5; // open eyes begin to sting
const settleIn = .6; // a face that has just appeared looks at us first
const shortTake = 1.5;
const apart = .85; // two blinks closer than this are one flutter
const alone = 1.5; // a look away takes one blink along, not two
const crowd = 4; // no more than three blinks in this time
const uneven = 1.5; // three waits this much alike sound like a clock
const lead = .03; // the lids set off just before the eyes do
// The eyes stay open from this long before a stressed word.
export const beforeStress = .31;
const grip = .4; // the last share of a stretch somebody watches without a blink
const ending = .25; // the room a last blink needs

// A normally distributed value for a number.
const normal = n => Math.sqrt(-2*Math.log(1-.9999*hash(n)))*Math.cos(2*Math.PI*hash(n+.5));
const inside = (stretches,time) => stretches.some(([from,to]) => time>=from && time<to);

/**
 * Plan the blinks of one take: `[{ at, closing, shut, opening, depth }]`, in order. The lids are
 * down at `at`. `depth` is how far they close, 1 for a full blink.
 *
 *   start, end  the take
 *   appears     when the face comes into the picture
 *   rests       moments in a pause
 *   looks       the moments at which the eyes leap to another place
 *   stresses    the stressed words
 *   hold        how long the eyes stay open after a stressed word
 *   recorded    the blinks of the recording, as `{ at, closing, opening }`
 *   absorbed    the [from,to] stretches in which this person watches something: fewer blinks,
 *               and none towards the end
 *   met         the [from,to] stretches in which this person has just met somebody's eyes: no blink
 */
export function planBlinks({ start, end, appears=start, rests=[], looks=[], stresses=[], hold=beforeStress,
  recorded=[], seed, absorbed=[], met=[] }) {
  const gripped=absorbed.map(([from,to])=>[to-grip*(to-from),to]);
  const clear=time=>time>start && time<end-ending && !inside(gripped,time) && !inside(met,time)
    && !stresses.some(stress=>time>stress-beforeStress && time<stress+hold);
  const short=end-start<shortTake;
  // A blink on a look may come at any time. Any other waits until the
  // viewer has met the eyes, and a very short line has none.
  const free=time=>clear(time) && !short && time>=appears+settleIn;
  const onLook=looks.map(at=>at-lead).filter(clear);

  const freeRests=rests.filter(free);
  const freeRecorded=recorded.filter(({ at })=>free(at));
  // Every other large look takes a blink along even if none was due.
  const eager=onLook.filter((at,i)=>hash(seed+6.7*i)<.5);

  const blinks=[];
  const lastAt=i=>blinks.at(i)?.at ?? -Infinity;

  // Whether a blink at this time leaves room to the ones before it.
  const spaced=time=>time>=lastAt(-1)+(blinks.at(-1)?.look ? alone : apart) && time>lastAt(-3)+crowd;
  // Whether it would be the fourth at the same pace.
  function ticks(time) {
    if (blinks.length<3) return false;
    const waits=[lastAt(-2)-lastAt(-3),lastAt(-1)-lastAt(-2),time-lastAt(-1)];
    return Math.max(...waits)<uneven*Math.min(...waits);
  }
  const fits=time=>spaced(time) && !ticks(time);

  const nearest=(times,wanted,reach)=>times
    .filter(time=>Math.abs(time-wanted)<=reach && fits(time))
    .sort((a,b)=>Math.abs(a-wanted)-Math.abs(b-wanted))[0];

  // The first moment from `wanted` to `latest` at which a blink may fall,
  // else the last one before.
  function opening(wanted,latest,may) {
    for (let time=wanted; time<=latest; time+=.05) if (free(time) && may(time)) return time;
    for (let time=Math.min(wanted,latest); time>last; time-=.05) if (free(time) && may(time)) return time;
  }

  function blink(at,n,{ look=false, take }={}) {
    const variation=hash(seed+2.2*n)-.5;
    const depth=!look && hash(seed+3.3*n)<.2 ? .6+.2*hash(seed+5.1*n) : 1;
    blinks.push({ at, closing:take?.closing ?? .083+.02*variation, shut:depth<1 ? .012 : .032,
      opening:take?.opening ?? .165+.04*variation, depth, look });
  }

  // Whoever was there before is in the middle of a wait.
  let last=start-hash(seed+.7)*clamp(start-appears,0,soonest);
  for (let n=1; ; n++) {
    const pace=inside(absorbed,last) ? 1.8 : 1;
    const wait=pace*clamp(2.7*Math.exp(.62*normal(seed*.37+1.71*n)),soonest,longestWait);
    const wanted=last+wait;
    // Also ends for a take without an end.
    if (!(wanted<=end+1)) break;
    // Somebody who watches may wait longer than anybody who talks to us.
    const latest=last+Math.max(longestWait,wait);
    const near=(times,reach)=>nearest(times.filter(time=>time<=latest),wanted,reach);
    const look=eager.find(at=>at<wanted-apart && fits(at)) ?? near(onLook,.8);
    const take=look===undefined ? near(freeRecorded.map(({ at })=>at),.6) : undefined;
    const rest=look ?? take ?? near(freeRests,.7);
    let at=rest ?? opening(wanted,latest,fits);
    // Better a steady pace than eyes that sting, and better late than never.
    if (at===undefined && latest<end) at=opening(wanted,latest,spaced) ?? opening(latest,end,spaced);
    if (at===undefined) break;
    const lonely=at>=lastAt(-1)+alone;
    blink(at,n,{ look:look!==undefined, take:freeRecorded.find(({ at:time })=>time===take) });
    last=at;
    // Now and then a second one follows at once, if no other is near. Whoever has
    // just looked at something new keeps the eyes open for it.
    const again=at+.36+.2*hash(seed+6.6*n);
    // It would shut the eyes for the whole of a short look.
    const brief=looks.some(moment=>moment>at+.1 && moment<again+.3);
    if (rest!==undefined && look===undefined && take===undefined && lonely && !brief && hash(seed+4.4*n)<1/8
        && free(again) && again>lastAt(-3)+crowd) {
      // The next one keeps its distance from this pair as from a look.
      blinks.push({ at:again, closing:.075, shut:.025, opening:.15, depth:1, look:true });
      last=again;
    }
  }
  return blinks.map(({ look, ...lids })=>lids);
}
