// Looks away to think. Somebody who talks to one listener for a while lets
// the eyes leave for a moment, mostly in the pause before a new thought, and
// is back before the next word that matters. All times are in seconds.

import { hash } from './draw.mjs';

const settleIn = 1.2; // nobody looks away sooner after they begin
const windUp = .8; // or later before they end
const shortest = .45; // a shorter look away would be a twitch
// The eyes stay with the listener from this long before a stressed word until
// this long after it.
export const beforeWord = .2, afterWord = .25;
const breathing = .2; // a shorter gap between two phrases is no pause
const spacious = 1.2; // two stressed words this far apart leave room for a look
const patience = 9; // the longest wait for the next look

// What is left of [from,to] outside the closed stretches.
function openStretches(from,to,closed) {
  const open=[];
  let start=from;
  for (const [a,b] of [...closed].sort((x,y)=>x[0]-y[0])) {
    if (a>start) open.push([start,Math.min(a,to)]);
    start=Math.max(start,b);
    if (start>=to) return open;
  }
  return [...open,[start,to]];
}

/**
 * Plan the looks away of one take: `[{ from, to, look, down }]`, in order.
 *
 *   phrases     the [from,to] stretches this person speaks, in order
 *   beats       the stressed words
 *   keepClear   the [from,to] stretches in which the eyes have something else to do
 *   directions  where the eyes go, as [look,down] from the listener, one after the other
 *   every       how long the listener has the eyes between two looks, at least and at most
 *   length      how long a look away lasts, at least and at most
 *   from, to    the take. Somebody who speaks for less than four seconds stays with the listener.
 */
export function planGlances({ phrases, beats, keepClear=[], seed, directions, every=[4,7], length=[.5,1.2],
  from=phrases[0]?.[0], to=phrases.at(-1)?.[1] }) {
  if (!(to-from>=4) || !directions.length) return [];
  const words=[...beats].sort((a,b)=>a-b);
  const open=openStretches(from+settleIn,to-windUp,
    [...keepClear,...words.map(at=>[at-beforeWord,at+afterWord])]);
  const pauses=phrases.slice(1)
    .map(([next],i)=>({ start:phrases[i][1], gap:next-phrases[i][1] }))
    .filter(({ gap })=>gap>=breathing)
    .map(({ start,gap })=>start+Math.min(.12,gap/2));
  // Two stressed words close together leave no room for a look between them.
  const roomy=open.filter(([a,b])=>b-a>=spacious-beforeWord-afterWord);

  const within=(stretches,start)=>stretches.find(([a,b])=>start>=a && start+shortest<=b);
  // The first pause in reach, else the first room inside a sentence, else
  // whichever comes first after that.
  function nextStart(earliest,latest) {
    const pause=pauses.find(start=>start>=earliest && within(open,start)) ?? Infinity;
    if (pause<=latest) return pause;
    const room=roomy.find(([,b])=>b-shortest>=earliest);
    return Math.min(pause,room ? Math.max(room[0],earliest) : Infinity);
  }

  const glances=[];
  const soonest=from+settleIn;
  let earliest=soonest+2*hash(seed+.3), latest=earliest+2;
  // A short answer may have one good moment only, before the drawn one.
  if (nextStart(earliest,latest)===Infinity) earliest=soonest;
  for (let i=0; ; i++) {
    const start=nextStart(earliest,latest);
    if (start===Infinity) return glances;
    const wanted=length[0]+(length[1]-length[0])*hash(seed+2.1*i);
    const end=Math.min(start+wanted,within(open,start)[1]);
    const [look,down]=directions[i%directions.length], size=.8+.4*hash(seed+4.7*i);
    glances.push({ from:start, to:end, look:size*look, down:size*down });
    earliest=end+every[0]+(every[1]-every[0])*hash(seed+1.7*i);
    latest=end+patience;
  }
}
