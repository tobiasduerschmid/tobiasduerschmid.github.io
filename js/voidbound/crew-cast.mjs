// Script names select the recording. Both of Sophia's names refer to
// the same fitted head, portrait and performance style.
export function actorKey(person) {
  return person === 'sophia' ? 'hana' : person;
}

// `period` is the length of one quiet breath in seconds. `energy` is how
// much the head of somebody's large figure moves between authored cues.
// `brows` evens out the portraits: the brows of some move less for the same pose.
// `tilt`, `brow`, `smile` and `squint` are the face at rest in a conversation,
// a negative squint for wider eyes.
// `glances` are the directions in which somebody looks away to think, as
// [look, down] from the listener in units of gaze.
const aside = [[.4,-.12],[-.3,.25],[.36,.2]];
export const cast = {
  engineer: { phase:.53, period:3.9, energy:.5, tilt:-.07, brow:-.03, smile:-.04, squint:-.06, glances:aside },
  captain: { phase:2.32, period:5.1, energy:.7, tilt:.04, brow:-.1, smile:-.11, squint:-.05, glances:aside },
  pilot: { phase:1.41, period:3.5, brows:2, tilt:.09, brow:.15, smile:.025, squint:-.08, glances:aside },
  hana: { sheet:'hana', phase:.84, period:4.3, brows:1.9, tilt:0, brow:.06, smile:0, squint:-.1,
    glances:[[.5,-.3],[.42,.05],[.3,-.45]] },
};
