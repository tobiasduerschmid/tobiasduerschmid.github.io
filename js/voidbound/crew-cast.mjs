// Script names select the recording. Both of Sophia's names refer to
// the same fitted head, portrait and performance style.
export function actorKey(person) {
  return person === 'sophia' ? 'hana' : person;
}

// `period` is the length of one quiet breath in seconds. `energy` is how
// much the head of somebody's large figure moves between authored cues.
export const cast = {
  engineer: { phase:.53, period:3.9, energy:.5, tilt:-.07, brow:-.11, smile:-.04 },
  captain: { phase:2.32, period:5.1, energy:.7, tilt:.04, brow:-.18, smile:-.11 },
  pilot: { phase:1.41, period:3.5, tilt:.09, brow:.09, smile:.025 },
  hana: { sheet:'hana', phase:.84, period:4.3, tilt:0, brow:0, smile:0 },
};
