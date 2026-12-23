/**
 * A crew member on the board (design section 25): the crew's small live portrait at the bottom left, as a place's talk
 * shows it (place-crew-talk.mjs, interview-place.mjs): the person's face with their line as a caption beside it. A
 * line without a recording is the caption while the face listens. Under the portrait, what the student can say now.
 *
 * mountBoardCrew(container, { services, content, onSpeaker? }) → { say(line), offer(choices), speaker(), speakerName(), leave(),
 *   dispose() }
 * - `services`: { session(), getState(), change(mutate) } from the exercise flow (the crew interview and the voyage).
 * - `say(line)`: `{ id, speaker, text, recorded? }`, speaker 'Captain', 'Mara' or 'Malik' as the script names them.
 * - `offer([{ label, act }])`: the student's replies or questions, as buttons under the portrait; [] clears them.
 * - `speakerName()`: the short name of whoever speaks now, as the script names them ('Captain', 'Mara'; '' when
 *   nobody does); `onSpeaker()` hears it change.
 * Every line is also written to a status line, so it is announced and readable without the frame.
 */
import { element, button } from './board-dom.mjs';

/** The script's speakers as the crew interview knows them. */
export const CREW = Object.freeze({
  Captain: { id: 'captain', name: 'Captain Minho Ko', scene: 'bridge' },
  Mara: { id: 'engineer', name: 'Mara Chawla', scene: 'blackout' },
  Malik: { id: 'pilot', name: 'Malik Wright', scene: 'bridge' },
});

// The interview frame shows the face, a caption strip and its controls; on the board the caption and the replies are
// the board's own, so the frame keeps the face alone, out of the reading and tab order.
const FACE_ONLY = `body * { visibility: hidden !important; }
.interview-stage__scene, .interview-stage__scene * { visibility: visible !important; }
.interview-stage__scene { position: fixed !important; inset: 0 !important; inline-size: 100vw !important; block-size: 100vh !important;
  max-inline-size: none !important; margin: 0 !important; border: 0 !important; }
html, body { overflow: hidden !important; }`;

/** A crew member's still portrait, for a remark and for whoever the crew interview does not cast. */
export const stillPortrait = id => new URL(`../../assets/voidbound/portraits/calls/${id}.webp`, import.meta.url).href;

function faceOnly(frame) {
  if (!frame) return;
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  const inject = () => {
    const doc = frame.contentDocument;
    if (!doc?.head || doc.getElementById('board-face-only')) return Boolean(doc?.getElementById('board-face-only'));
    const style = doc.createElement('style');
    style.id = 'board-face-only';
    style.textContent = FACE_ONLY;
    doc.head.append(style);
    return true;
  };
  frame.addEventListener('load', inject);
  const timer = setInterval(() => { if (!frame.isConnected || inject()) clearInterval(timer); }, 100);
}

export function mountBoardCrew(container, { services, content, onSpeaker = () => {} }) {
  const root = element('section', '', 'board-crew');
  root.setAttribute('aria-label', 'Crew');
  const face = element('div', '', 'board-crew-face');
  const who = element('p', '', 'board-crew-name');
  const said = element('p', '', 'board-crew-said');
  said.setAttribute('role', 'status');
  const replies = element('div', '', 'board-crew-replies');
  root.append(element('h3', 'Comms', 'board-panel-title board-crew-title'), face, who, said, replies);
  container.append(root);

  let talk = null;
  let current = null;
  let lines = [];

  async function call(person, first) {
    talk?.dispose();
    talk = null;
    face.replaceChildren();
    // Someone the crew interview of this exercise does not cast (Malik in Dead Air) is shown by their still portrait.
    if (!services.session?.()?.scenario?.stakeholders?.some(item => item.id === person.id)) {
      const still = element('img', '', 'board-crew-still');
      still.alt = '';
      still.src = stillPortrait(person.id);
      face.append(still);
      return;
    }
    const { mountCrewTalk } = await import('./place-crew-talk.mjs');
    if (!root.isConnected) return;
    lines = [first];
    const ctx = {
      exercise: content, session: services.session(), getState: services.getState, change: services.change,
      refresh: () => {}, talked: () => {},
    };
    const place = { name: 'the board', talkBack: 'Back to the board', backdrop: { scene: person.scene } };
    talk = mountCrewTalk(face, { ctx, place, onClose: () => {} });
    talk.show({ speaker: person.id, script: lines }, { id: 'crew-' + person.id, label: person.name });
    faceOnly(face.querySelector('iframe'));
  }

  return {
    say(line) {
      const person = CREW[line.speaker];
      if (!person) return;
      root.hidden = false;
      who.textContent = person.name;
      said.textContent = line.text;
      root.dataset.speaker = person.id;
      const entry = { id: line.id, speaker: person.id, text: line.text, recorded: Boolean(line.recorded), unrecorded: !line.recorded };
      if (current !== person.id) {
        current = person.id;
        onSpeaker();
        call(person, entry);
        return;
      }
      lines.push(entry);
      talk?.update();
    },
    offer(choices) {
      replies.replaceChildren(...choices.map(choice => button(choice.label, choice.act, 'board-crew-reply')));
    },
    speaker: () => current,
    speakerName: () => Object.keys(CREW).find(name => CREW[name].id === current) ?? '',
    /** Nobody speaks: the portrait goes until the next crew line. */
    leave() {
      talk?.dispose();
      talk = null;
      current = null;
      face.replaceChildren();
      who.textContent = '';
      said.textContent = '';
      replies.replaceChildren();
      root.hidden = true;
      onSpeaker();
    },
    dispose() {
      talk?.dispose();
      root.remove();
    },
  };
}
