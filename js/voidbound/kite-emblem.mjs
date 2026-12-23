// Kite's face on his display (design section 26): a kite in his gold with two eyes, in four faces, and a voice mark
// beside it while he speaks, whatever the face.
//
//   const emblem = mountKiteEmblem(container);
//   emblem.setState('pleased');                  // returns to 'idle' about 4 s after it is set, or after his last word
//   emblem.setState('concerned', { hold: 6000 }); // a longer wait, in ms; Infinity keeps it
//   emblem.setSpeaking(true);                    // while his voice plays; a passing face holds until he stops
//
// The emblem is decorative for assistive technology: his words carry everything. The face is `data-state` on the
// root, and `data-speaking` is there while he speaks; what each shows, and the only animation (the dots while
// working), are CSS in css/voidbound-console.css, so under the still setting or reduced motion it changes without
// animating.
import { element } from './board-dom.mjs';

export const KITE_STATES = Object.freeze(['idle', 'working', 'pleased', 'concerned']);
const PASSING = new Set(['pleased', 'concerned']);
const PASSING_MS = 4000;

// A 72 by 76 drawing: the kite's body (a rhombus, wider above its middle) with its spine, its tail, round eyes, the upturned
// arcs of a pleased look, a worried brow, three working dots inside the body and a voice mark toward his words.
// Each `data-part` is a mark the stylesheet shows in the states that use it.
const DRAWING = `
  <path data-part="tail" d="M33 62 q-5 4 0 6 q5 2 0 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  <path data-part="body" d="M33 4 L57 26 L33 62 L9 26 Z"/>
  <path data-part="spar" d="M33 7 V59" fill="none" stroke-width="1.5"/>
  <g data-part="eyes">
    <ellipse cx="25" cy="27" rx="3.6" ry="4.6"/>
    <ellipse cx="41" cy="27" rx="3.6" ry="4.6"/>
  </g>
  <g data-part="smile" fill="none" stroke-width="2.6" stroke-linecap="round">
    <path d="M21 29 q4 -6 8 0"/>
    <path d="M37 29 q4 -6 8 0"/>
  </g>
  <g data-part="brow" fill="none" stroke-width="2.4" stroke-linecap="round">
    <path d="M20 21 L29 18"/>
    <path d="M37 18 L46 21"/>
  </g>
  <g data-part="dots">
    <circle cx="27" cy="41" r="2.2"/>
    <circle cx="33" cy="41" r="2.2"/>
    <circle cx="39" cy="41" r="2.2"/>
  </g>
  <g data-part="voice" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
    <path d="M62 21 q3 5 0 10"/>
    <path d="M66 18 q5 8 0 16"/>
  </g>`;

export function mountKiteEmblem(container) {
  const root = element('div', '', 'kite-emblem');
  root.innerHTML = `<svg viewBox="0 0 72 76" aria-hidden="true" focusable="false">${DRAWING}</svg>`;
  container.append(root);
  let current = 'idle';
  let hold = PASSING_MS;
  let speaking = false;
  let timer = null;

  const show = state => {
    current = state;
    root.dataset.state = state;
  };
  // A passing face waits its hold out only while he is silent: each start of that wait begins it anew.
  const waitToGoIdle = () => {
    clearTimeout(timer);
    timer = null;
    if (!PASSING.has(current) || speaking || !Number.isFinite(hold)) return;
    timer = setTimeout(() => { timer = null; show('idle'); }, hold);
  };
  show('idle');

  return {
    element: root,
    state: () => current,
    speaking: () => speaking,
    setState(state, { hold: wait = PASSING_MS } = {}) {
      if (!KITE_STATES.includes(state)) throw new Error(`Kite has no state "${state}"`);
      show(state);
      hold = wait;
      waitToGoIdle();
    },
    setSpeaking(on) {
      if (Boolean(on) === speaking) return;
      speaking = Boolean(on);
      root.toggleAttribute('data-speaking', speaking);
      waitToGoIdle();
    },
    dispose() {
      clearTimeout(timer);
      root.remove();
    },
  };
}
