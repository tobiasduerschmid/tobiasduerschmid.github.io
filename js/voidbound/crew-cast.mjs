// Script names select the recording. Both of Sophia's names refer to
// the same fitted head, portrait and performance style.
export function actorKey(person) {
  return person === 'sophia' ? 'hana' : person;
}

export const cast = {
  engineer: { phase:.53, tempo:.93, tilt:-.07, brow:-.11, smile:-.04 },
  captain: { phase:2.32, tempo:.86, tilt:.04, brow:-.18, smile:-.11 },
  pilot: { phase:1.41, tempo:1.08, tilt:.09, brow:.09, smile:.025 },
  hana: { sheet:'hana', phase:.84, tempo:1, tilt:0, brow:0, smile:0 },
};
