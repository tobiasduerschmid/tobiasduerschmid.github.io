/**
 * A conversation with the crew on the board (design section 36): whoever speaks stands beside the diagram as a hologram,
 * in the place of Kite's column and out over the stage's edge, their words and what the student can say over its foot. The
 * line is heard (board-crew-voice.mjs) and the face acts it (board-crew-face.mjs); the look is css/voidbound-board.css.
 *
 * mountBoardCrew(container, { services, content, voice }) → { say(line), offer(choices), speaker(), leave(), dispose() }
 * - `services`: { session(), getState(), change(mutate) } from the exercise flow (the crew interview and the voyage).
 * - `say(line)`: `{ id, speaker, text }`, speaker 'Captain', 'Mara' or 'Malik' as the script names them.
 * - `offer([{ label, act }])`: the student's replies or questions, as buttons under the words; [] clears them.
 * Every line is also written to a status line, so it is announced and readable without the frame. A reply that is a line
 * of the student's (board-student-voice.mjs) is said first, its words over the answer, which comes once it is over;
 * until then "Skip" stands where the next replies will be. The student's voice is chosen beside the title, and under it
 * stands the hero they made of themselves in the SE Gym, if they made one (hero/hero-view.mjs).
 */
import { element, button } from './board-dom.mjs';
import { mountCrewFace } from './board-crew-face.mjs';
import { voiceControl } from './board-student-voice.mjs';
import { createHeroView } from './hero/hero-view.mjs';

/** The script's speakers as the crew interview knows them. */
export const CREW = Object.freeze({
  Captain: { id: 'captain', name: 'Captain Minho Ko', scene: 'bridge' },
  Mara: { id: 'engineer', name: 'Mara Chawla', scene: 'blackout' },
  Malik: { id: 'pilot', name: 'Malik Wright', scene: 'bridge' },
});

export function mountBoardCrew(container, { services, content, voice }) {
  const root = element('section', '', 'board-crew');
  root.setAttribute('aria-label', 'Crew');
  const face = element('div', '', 'board-crew-face');
  const who = element('p', '', 'board-crew-name');
  const you = element('p', '', 'board-crew-asked');
  you.hidden = true;
  const said = element('p', '', 'board-crew-said');
  said.setAttribute('role', 'status');
  const replies = element('div', '', 'board-crew-replies');
  const words = element('div', '', 'board-crew-words');
  words.append(you, said, replies);
  // Seen while the face comes up; the words are there already, so it is not read out.
  const connecting = element('p', 'Connecting…', 'board-crew-connecting');
  connecting.setAttribute('aria-hidden', 'true');
  const hero = createHeroView({ student: voice.student, crew: voice.audio });
  root.append(element('h3', 'Comms', 'board-panel-title board-crew-title'), who, voiceControl(), hero.root, face, connecting, words);
  container.append(root);

  let live = null;
  let current = null;
  // While the student speaks: the replies that will stand under the answer.
  let waiting = null;

  function show(choices) {
    replies.replaceChildren(...choices.map(choice => button(choice.label, () => {
      live?.hear();
      choice.act();
    }, 'board-crew-reply')));
    replies.querySelector('button')?.focus({ preventScroll: true });
  }

  function leave() {
    waiting = null;
    voice.hush();
    voice.stop();
    you.hidden = true;
    live?.dispose();
    live = null;
    current = null;
    who.textContent = '';
    said.textContent = '';
    replies.replaceChildren();
    root.hidden = true;
  }

  return {
    say(line) {
      const person = CREW[line.speaker];
      if (!person) return;
      root.hidden = false;
      who.textContent = person.name;
      root.dataset.speaker = person.id;
      if (current !== person.id) {
        current = person.id;
        live?.dispose();
        live = mountCrewFace(face, { person, services, content, voice, calls: true });
      }
      const speak = () => {
        said.textContent = line.text;
        voice.say(line, { ready: live.ready });
      };
      const asked = voice.asked();
      if (asked) {
        you.replaceChildren(element('span', 'You: ', 'board-crew-you'), asked.words);
        you.hidden = false;
      }
      if (!asked?.done) return speak();
      const mine = waiting = { choices: [] };
      said.textContent = '';
      asked.done.then(() => {
        if (waiting !== mine) return;
        waiting = null;
        speak();
        show(mine.choices);
      });
    },
    /** The replies offered; focus moves to the first, as a talk opens and after each turn. */
    offer(choices) {
      if (!waiting) return show(choices);
      waiting.choices = choices;
      // Any press ends the student's line (board-view.mjs), this one does nothing else.
      show([{ label: 'Skip', act: () => {} }]);
    },
    speaker: () => current,
    /** Nobody speaks: the portrait goes until the next crew line. */
    leave,
    dispose() {
      leave();
      hero.dispose();
      root.remove();
    },
  };
}
