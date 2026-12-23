import { createBodyTrack } from '../face-engine/body-track.mjs';
import { closeUpStart } from './discovery.mjs';
import { settled } from './ridge-acting.mjs';

// What young Sophia's body does by itself while she watches the star. The
// authored acting in ridge-acting.mjs comes on top. Seconds are recording time,
// so a seek and a replay agree.
//
// The authored breath stays her only breath. A second rhythm would beat
// against its long inhalation. With this seed her small movements fill the
// pauses of the authored ones and go their way. Whoever changes the seed or the
// authored times has to keep what makes the sum human, as the tests do: the
// head never speeds up by more than 10 degrees and the hips by more than 11
// pixels per second squared, the head waits for the eyes until 9.4 s, and the
// shoulders do not start before the head.
const body = createBodyTrack({ seed:36485, period:3.6, energy:.8 });

// Both cameras were framed for the cut between them. Measure every movement
// from that moment, so that the cut keeps its two pictures.
const framed = body(closeUpStart);

// Angles are in radians, as the body track gives them: positive pitch
// lowers the chin. The sway of the hips is in pixels of the painting.
export function observerLife(story) {
  const { pitch,yaw,roll,lean } = body(settled(story));
  return {
    pitch:pitch-framed.pitch,
    yaw:yaw-framed.yaw,
    // The weight moves from leg to leg now and then. In between, a standing
    // body still sways a little about its feet.
    sway:25*(lean-framed.lean)+115*(roll-framed.roll),
  };
}
