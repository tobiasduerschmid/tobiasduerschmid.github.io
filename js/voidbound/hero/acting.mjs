/**
 * What the student's hero does in a conversation: the eyes and the head go to the crew member who speaks, and the mouth
 * follows the student's own recording. Blinks are the portrait's (student-avatar.js `wornMotion`), whose pose this gives.
 *
 * createActing() → `(elapsed, { level, crewSpeaks }) → { look, down, turn, sing, hush }`, called once per picture.
 * - `level`: how loud the student's line is now, 0 to 1; null while they say nothing.
 */
// The picture stands to the right of the crew member's face and above it.
const TO_CREW = { look: -.55, down: .3, turn: -.5 };
const TO_STUDENT = { look: 0, down: 0, turn: 0 };
// While they speak the lips stay parted: any further shut, the hero's own smile would show through the speaking mouth.
const PARTED = .1;
const WIDEST = 1;
// How much narrower the lips are on a soft syllable than on a loud one; at one width every sound is the same grin.
const NARROWED = .45;

export function createActing() {
  const now = { ...TO_STUDENT, sing: 0, hush: 0 };
  return (elapsed, { level, crewSpeaks }) => {
    const toward = (key, target, seconds) => {
      now[key] += (target - now[key]) * (1 - Math.exp(-elapsed / seconds));
      if (Math.abs(target - now[key]) < .002) now[key] = target;
    };
    const mark = crewSpeaks || level !== null ? TO_CREW : TO_STUDENT;
    toward('look', mark.look, .09);
    toward('down', mark.down, .09);
    toward('turn', mark.turn, .3);
    if (level === null) Object.assign(now, { sing: 0, hush: 0 });
    else {
      const opening = PARTED + (WIDEST - PARTED) * level;
      now.sing = Math.max(PARTED, now.sing);
      toward('sing', opening, opening > now.sing ? .03 : .06);
      toward('hush', NARROWED * (1 - level), .06);
    }
    return { ...now };
  };
}
