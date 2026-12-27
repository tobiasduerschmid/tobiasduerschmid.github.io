// The ship's signals on a console's signal strip (design section 26). Fed with data, so each exercise names its own:
//
//   const strip = mountSignals(container, { signals: [{ id, label, quiet? }] });
//   strip.reveal(['cabin-air']);                                    // shows these signals; the others stay as they are
//   strip.update({ 'cabin-air': { tone: 'warn', words: 'Reserve air' } });
//
// A signal with `gauge: true` shows a small meter instead of a lamp: `update` gives it a `level` (a share; above 1 the
// meter is full and marked over). Its words still carry the state ("114 %, late"), never the meter alone.
//
// Each signal is a lamp (decorative), its label and its state in words; the words carry the state, the tone only
// colours the lamp. A signal with `quiet: tone` shows its words only when it is not in that tone: a lit power lamp
// needs no "On" beside it on screen, so there the words are for a screen reader alone (a dark one says "Off"). Every signal is hidden until revealed. There is no live region: the board announces runs itself.
// The look, and the short fade of a changing lamp, are css/voidbound-console.css.
import { element } from './board-dom.mjs';

const SVG = 'http://www.w3.org/2000/svg';
const TONES = Object.freeze(['ok', 'warn', 'off']);

function lamp() {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'ship-signal-lamp');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const shape = document.createElementNS(SVG, 'circle');
  shape.setAttribute('class', 'ship-signal-lamp-shape');
  shape.setAttribute('cx', '8');
  shape.setAttribute('cy', '8');
  shape.setAttribute('r', '6');
  svg.append(shape);
  return svg;
}

/** A small horizontal meter: a frame, its fill (`--level`, 0 to 1) and a notch at full. Decorative, as the lamp. */
function meter() {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'ship-signal-meter');
  svg.setAttribute('viewBox', '0 0 40 12');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const frame = document.createElementNS(SVG, 'rect');
  frame.setAttribute('class', 'ship-signal-meter-frame');
  for (const [key, value] of Object.entries({ x: 1, y: 1, width: 38, height: 10, rx: 2 })) frame.setAttribute(key, value);
  const fill = document.createElementNS(SVG, 'rect');
  fill.setAttribute('class', 'ship-signal-meter-fill');
  for (const [key, value] of Object.entries({ x: 2.5, y: 2.5, width: 0, height: 7, rx: 1 })) fill.setAttribute(key, value);
  svg.append(frame, fill);
  return { svg, fill };
}

export function mountSignals(container, { signals }) {
  const list = element('ul', '', 'ship-signals');
  list.setAttribute('aria-label', 'Ship signals');
  list.hidden = true;
  const items = new Map();
  for (const { id, label, short, quiet, gauge } of signals) {
    const item = element('li', '', 'ship-signal');
    item.dataset.signal = id;
    if (quiet) item.dataset.quiet = quiet;
    item.dataset.tone = 'off';
    item.hidden = true;
    const state = element('span', '', 'ship-signal-state');
    // The colon is for a screen reader, so "Fans: Coasting" is not read as one name.
    const shown = gauge ? meter() : null;
    if (gauge) item.dataset.gauge = '';
    // A label too long for the rail is shown short (`short`, "Proc. 1"); a screen reader hears the full words.
    const name = element('span', short ?? label, 'ship-signal-label');
    if (short) { name.setAttribute('aria-hidden', 'true'); name.title = label; }
    item.append(shown?.svg ?? lamp(), name, ...(short ? [element('span', label, 'sr-only')] : []), element('span', ': ', 'ship-signal-sep'), state);
    list.append(item);
    items.set(id, { item, state, fill: shown?.fill });
  }
  container.append(list);

  const known = id => {
    const entry = items.get(id);
    if (!entry) throw new Error(`No ship signal "${id}"`);
    return entry;
  };

  return {
    element: list,
    reveal(ids) {
      for (const id of ids) known(id).item.hidden = false;
      list.hidden = [...items.values()].every(entry => entry.item.hidden);
    },
    update(states) {
      // Every state is checked before any is drawn, so a refused update leaves the strip as it was.
      const changes = Object.entries(states).map(([id, { tone, words, level }]) => {
        if (!TONES.includes(tone)) throw new Error(`Ship signal "${id}" has no tone "${tone}"`);
        return { ...known(id), tone, words, level };
      });
      for (const { item, state, tone, words, level, fill } of changes) {
        item.dataset.tone = tone;
        state.textContent = words;
        if (fill) {
          fill.setAttribute('width', String(35 * Math.max(0, Math.min(1, level ?? 0))));
          item.dataset.over = String((level ?? 0) > 1);
        }
        state.classList.toggle('is-quiet', item.dataset.quiet === tone);
      }
    },
    dispose() { list.remove(); },
  };
}
