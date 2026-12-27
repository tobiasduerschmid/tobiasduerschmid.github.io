/**
 * The student's own lines on a board (design section 43): which recording says the words of a key, and the voice it is
 * said in. The voice is the preference of every interview of the site (stakeholder-interview/student-voice.mjs: the
 * cookie `sebook-interview-student-voice`), read here and changed here; there is no second one. Playing the line, in
 * turn with the crew and Kite, is board-crew-voice.mjs `ask`.
 *
 * - `studentLine(words)`: the student line a key says, its full stop left off or not, or undefined.
 * - `studentClip(words, voice)`: its recording in `voice` (a preference value), or null.
 * - `voiceControl()`: the one labelled select of the page, to stand where a conversation begins; `chosenVoice()` its value.
 */
import { bindStudentVoice } from '../stakeholder-interview/student-voice.mjs';
import { element } from './board-dom.mjs';
import { studentVoices } from './interviewer.mjs';
import { boardStudentLines, exerciseStudentLines } from './student-clips.mjs';

/** As _data/interview_student_voices.yml has them for the interviews' own select. */
export const voiceChoices = Object.entries(studentVoices).map(([name, id]) => ({ id, label: name[0].toUpperCase() + name.slice(1) }));

const plain = words => (words ?? '').trim().replace(/\.$/, '');
// Every board's student lines: exercise 1's and each later exercise's (exercise 2's talks were silent without them).
const lines = new Map([...boardStudentLines, ...Object.values(exerciseStudentLines).flat()].map(line => [plain(line.text), line]));

export const studentLine = words => lines.get(plain(words));

export function studentClip(words, voice) {
  const name = Object.keys(studentVoices).find(key => studentVoices[key] === voice);
  return studentLine(words)?.[name]?.clip ?? null;
}

// One select for the page: the preference listens to the window for as long as its select lives.
let control = null;
export function voiceControl() {
  if (!control) {
    const select = document.createElement('select');
    for (const { id, label } of voiceChoices) select.add(new Option(label, id));
    bindStudentVoice(select);
    const label = element('label', 'Your voice ', 'board-your-voice');
    label.append(select);
    control = { label, select };
  }
  return control.label;
}
export function chosenVoice() {
  voiceControl();
  return control.select.value;
}
