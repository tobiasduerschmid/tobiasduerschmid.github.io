// The star counts: two, three, five, seven … pulses, one beat apart, and a longer rest before the next prime.
// Under water one sees no star, only its blurred light, and that sinks and swells softly. Each pulse is darkest on an
// orchestral accent of the evening shot, as far as that has some. From there the count goes on through the last meal,
// whether anybody looks up or not.
const firstPulse=475.59, beat=.8, rest=2, primes=[2,3,5,7,11,13,17,19];
// Before the evening the same light stands over the flower that nobody taught to count: one group of two.
const overTheFlower=[454.06,454.86];

const pulses=[...overTheFlower];
for(let at=firstPulse,group=0;group<primes.length;at+=(primes[group++]-1)*beat+rest)
  for(let i=0;i<primes[group];i++)pulses.push(at+i*beat);

// ?flicker=reduced keeps the count but takes only a fifth of the light away each time.
const depth=new URLSearchParams(globalThis.location?.search).get('flicker')==='reduced' ? .2 : .66;
const darkest=.07;   // seconds after the accent

/** How much of the star's light comes down at this second of the film, from 1-DEPTH to 1. One pulse runs into the next. */
export function starOpen(time){
  const near=pulses.reduce((least,at)=>Math.min(least,Math.abs(time-at-darkest)),Infinity);
  return near<beat/2 ? 1-depth*(.5+.5*Math.cos(2*Math.PI*near/beat)) : 1;
}
