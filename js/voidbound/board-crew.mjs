/**
 * A conversation with the crew on the board (design section 36): whoever speaks stands beside the diagram as a hologram,
 * in the place of Kite's column and out over the stage's edge, their words and what the student can say over its foot. The
 * line is heard (board-crew-voice.mjs) and the face acts it (board-crew-face.mjs); the look is css/voidbound-board.css.
 *
 * mountBoardCrew(container, { services, content, voice }) → { say(line), offer(choices), speaker(), leave(), dispose() }
 * - `services`: { session(), getState(), change(mutate) } from the exercise flow (the crew interview and the voyage).
 * - `say(line)`: `{ id, speaker, text }`, speaker 'Captain', 'Mara', 'Malik' or 'Sophia' as the script names them.
 * - `offer([{ label, act }])`: the student's replies or questions, as buttons under the words; [] clears them. A choice
 *   `{ node }` stands there as it is: a control of its own, such as a picture whose pipes are pressed.
 * - `task(text)`: the highlighted task under the words, as Kite's column shows one ('' takes it away).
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
  // Exercise 2's astrophysicist: no crew interview casts her yet, so her still portrait stands for her face.
  Sophia: { id: 'sophia', name: 'Sophia Ko', scene: 'bridge' },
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
  const todo = element('p', '', 'board-kite-todo board-crew-task');
  todo.hidden = true;
  const words = element('div', '', 'board-crew-words');
  // The replies scroll by themselves under the words: while more of them are below, the list says so at its foot, a
  // line held there as it scrolls (css/voidbound-board.css), until it is scrolled to the end.
  const more = element('p', 'More below: scroll', 'board-crew-more');
  more.setAttribute('aria-hidden', 'true');
  more.hidden = true;
  // What lies below the list's foot, not counting the cue itself: shown, it takes a line in the list, and counted, it
  // would hold itself up once the list had grown to fit (the coordinator's run: 39 px, the cue's own, "scrolled away").
  const hiddenBelow = () => replies.scrollHeight - replies.clientHeight - replies.scrollTop - (more.hidden ? 0 : more.offsetHeight);
  const checkMore = () => { more.hidden = !(hiddenBelow() > 4); };
  replies.addEventListener('scroll', checkMore, { passive: true });
  // Whenever the list or the words change size (a line said, keys laid out, the panel growing), the panel is fitted
  // again first: a fit taken once, while the panel was still growing or a key not yet laid out, left a few pixels of
  // the last question below the foot, and the cue that said so took a line of its own.
  // (In the next frame: a size changed inside the observer's own callback would be a loop the browser reports.)
  const watchMore = new ResizeObserver(() => requestAnimationFrame(() => { fitWords(); checkMore(); }));
  // The words' panel is as tall as what it holds needs, so every question is in view at once (play-through 4, item
  // 16), and the face over it as much smaller as that takes, so the panel still begins under the chin; the stylesheet
  // bounds both (`--crew-words`, css/voidbound-board.css). It only grows during a talk, so the face changes size at most
  // when a longer list arrives, never back and forth between turns.
  let wordsNeed = 0;
  function fitWords() {
    if (root.hidden) return;
    const shownReplies = replies.getClientRects().length ? Math.max(0, hiddenBelow() + replies.scrollTop) : 0;
    const need = Math.ceil(words.offsetHeight + shownReplies + Math.max(0, words.scrollHeight - words.clientHeight));
    if (need <= wordsNeed) return;
    wordsNeed = need;
    root.style.setProperty('--crew-words', need + 'px');
  }
  function unfit() {
    wordsNeed = 0;
    root.style.removeProperty('--crew-words');
  }
  watchMore.observe(replies);
  watchMore.observe(said);
  words.append(you, said, todo, replies);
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
    // A choice may be a whole control of its own (`node`: a picture whose parts are pressed), not a line to say.
    const keys = choices.map(choice => choice.node ?? button(choice.label, () => {
      live?.hear();
      choice.act();
    }, 'board-crew-reply'));
    replies.replaceChildren(...keys, ...(keys.length ? [more] : []));
    replies.querySelector('button')?.focus({ preventScroll: true });
    replies.scrollTop = 0;
    requestAnimationFrame(() => { fitWords(); checkMore(); });
  }

  function leave() {
    waiting = null;
    delete root.dataset.speaking;
    voice.hush();
    voice.stop();
    you.hidden = true;
    live?.dispose();
    live = null;
    current = null;
    who.textContent = '';
    said.textContent = '';
    replies.replaceChildren();
    more.hidden = true;
    root.hidden = true;
    unfit();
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
        unfit();
        live?.dispose();
        live = mountCrewFace(face, { person, services, content, voice, calls: true });
      }
      const speak = () => {
        said.textContent = line.text;
        // Whatever follows the crew's words (a fact pinned as it is said) hears that the line has begun.
        root.dispatchEvent(new CustomEvent('crew-line-start', { bubbles: true, detail: { id: line.id } }));
        // The student's own words stand while they say them, as a subtitle does; the crew's line takes their place
        // (play-through 4, item 27: "You:" stayed over a goodbye to a question asked before).
        you.hidden = true;
        requestAnimationFrame(fitWords);
        // While the line is on its way (the face coming up) or heard, the panel says so (`data-speaking`), so whatever
        // waits for the crew to finish can see it.
        root.dataset.speaking = '';
        const mine = line;
        Promise.resolve(voice.say(line, { ready: live.ready })).finally(() => { if (current && said.textContent === mine.text) delete root.dataset.speaking; });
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
    task(text) {
      todo.textContent = text ?? '';
      todo.hidden = !text;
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
      watchMore.disconnect();
      hero.dispose();
      root.remove();
    },
  };
}
