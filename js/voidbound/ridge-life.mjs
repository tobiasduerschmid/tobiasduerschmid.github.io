import { createBodyTrack } from '../face-engine/body-track.mjs';
import { closeUpStart, memoryEnd } from './discovery.mjs';

// What young Sophia's body does by itself while she watches the star. The
// authored acting in the shaders comes on top. Seconds are recording time,
// so a seek and a replay agree.
//
// The authored breath stays her only breath. A second rhythm would beat
// against its long inhalation. With this seed her small movements fill the
// pauses of the authored ones, go their way, and keep the order in which a
// person looks up: eyes, head, shoulders.
const body = createBodyTrack({ seed:36485, period:3.6, energy:.8 });

// Both cameras were framed for the cut between them. Measure every movement
// from that moment, so that the cut keeps its two pictures.
const framed = body(closeUpStart);
// The dissolve lays the star of the next view on the light in her eye. She
// comes to rest there in time.
const comesToRest = t => 1-ease(memoryEnd-2.6,memoryEnd-.6,t);

const ease = (from,to,t) => {
  const u = Math.max(0,Math.min(1,(t-from)/(to-from)));
  return u*u*(3-2*u);
};
const fract = x => x-Math.floor(x);
const hash = n => fract(Math.sin(n*12.9898)*43758.5453);

// She blinks as her smile lands, with the lid speed of the authored blink.
const blinkAt = 12.62;
const lids = t => ease(blinkAt,blinkAt+.075,t)-ease(blinkAt+.112,blinkAt+.277,t);

// No eye rests on one spot for seconds, not even on a star. It jumps to a
// place close by and rests again. This seed makes the first jump as her lids
// open again, just before her head rises.
const jumpSeconds = .04;
const glanceSeed = 200;
const looks = [{ at:closeUpStart, place:[0,0] }];
for (let i = 1, at = closeUpStart; at < memoryEnd; i++) {
  at += .8+1.6*hash(glanceSeed+i+.3);
  const reach = .6+.6*hash(glanceSeed+i+7.1), way = 2*Math.PI*hash(glanceSeed+i+3.7);
  looks.push({ at, place:[reach*Math.cos(way),.6*reach*Math.sin(way)] });
}

function glanceAt(t) {
  const next = looks.findIndex(({ at }) => at > t);
  const i = next < 0 ? looks.length-1 : Math.max(0,next-1);
  const from = looks[Math.max(0,i-1)].place, to = looks[i].place;
  const u = ease(0,jumpSeconds,t-looks[i].at);
  return from.map((v,k) => v+(to[k]-v)*u);
}

// Angles are in radians, as the body track gives them: positive pitch
// lowers the chin. The sway of the hips and the glance are in pixels of
// the painting. `blink` is 1 when the lids meet.
export function observerLife(story) {
  const { pitch,yaw,roll,lean } = body(story);
  const free = comesToRest(story);
  return {
    pitch:free*(pitch-framed.pitch),
    yaw:free*(yaw-framed.yaw),
    // The weight moves from leg to leg now and then. In between, a standing
    // body still sways a little about its feet.
    sway:free*(25*(lean-framed.lean)+115*(roll-framed.roll)),
    blink:lids(story),
    glance:glanceAt(story).map(v => free*v),
  };
}
