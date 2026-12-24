/**
 * Which of Kite's lines on Dead Air's board are joined at runtime from recorded pieces, and which pieces they need.
 *
 * A line of the script (dead-air-board-script.mjs) with a number in it is a template. Its rail, part or host names
 * are filled in first: each filling is a variant, with fixed text between its numbers. A variant that the board can
 * reach with more than one set of numbers is joined: its fixed pieces are cut from one recording of the variant,
 * and each number comes from a unit, the number said with the word after it ("24 ticks", "5.99 watts") or alone,
 * in the middle of a sentence or at its end (a falling unit). A variant the board reaches with one set of numbers
 * only is recorded whole, like every line of Kite's without a number.
 *
 *   node scripts/kite-pieces-plan.mjs   # JSON: { variants: [...], units: { kind: [values] } }
 */
import { boardKiteWordings } from './stargazer-kite-board-lines.mjs';
import { unitKindFor } from '../js/voidbound/kite-join.mjs';

const load = file => import(new URL('../js/voidbound/' + file, import.meta.url));
const NUMBER = String.raw`(\d+(?:\.\d+)?)`;
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The unit a number slot needs, from the words after it in the line. */
export function unitKind(after) {
  const word = /^ (ticks|watts)\b/.exec(after)?.[1] ?? '';
  const rest = word ? after.slice(word.length + 1) : after;
  return { word, position: /^[.?!]/.test(rest) ? 'final' : 'mid', kind: `${word || 'bare'}-${/^[.?!]/.test(rest) ? 'final' : 'mid'}` };
}

/** A variant's text cut at its number slots: fixed text and slots, in order. A slot's unit takes the word after it. */
export function segments(text) {
  const out = [];
  let rest = text;
  for (;;) {
    const found = /\{(\w+)\}/.exec(rest);
    if (!found) break;
    const before = rest.slice(0, found.index);
    const after = rest.slice(found.index + found[0].length);
    const unit = unitKind(after);
    if (before) out.push({ fixed: before });
    out.push({ slot: found[1], ...unit });
    rest = unit.word ? after.slice(unit.word.length + 1) : after;
  }
  if (rest) out.push({ fixed: rest });
  return out;
}

/** The pattern that recognises a rendered wording of a variant, one group per number. */
export function variantPattern(text) {
  // "1 tick" is written in the singular (board-units.mjs counted), so a unit's word may lose its s.
  return '^' + segments(text).map(part => (part.fixed !== undefined ? escape(part.fixed) : NUMBER + (part.word ? ' ' + part.word.slice(0, -1) + 's?' : ''))).join('') + '$';
}

export async function piecesPlan() {
  const { scriptLines } = await load('exercises/dead-air-board-phases.mjs');
  const { wordsClip } = await load('kite-clips.mjs');
  const found = await boardKiteWordings();
  const wordings = found.spoken.map(item => item.text).filter(text => /\d/.test(text));
  const numeric = /\{(ticks|coast|limit|worst|timeout|watts|calmWorst|passiveTicks|passiveWatts|activeTicks|activeWatts|shortTimeout|longTimeout)\}/;
  const templates = scriptLines().filter(line => line.speaker === 'Kite' && numeric.test(line.text));
  const variants = [];
  const units = {};
  for (const template of templates) {
    // Every placeholder as a group: a number, or a name that the variant fills in.
    const names = [...template.text.matchAll(/\{(\w+)\}/g)].map(found => found[1]);
    // A placeholder's own word may be singular in the wording ("1 tick"): match it either way.
    const any = new RegExp('^' + template.text.split(/\{\w+\}/).map(escape).join('(.+?)').replace(/\(\.\+\?\) (tick|watt)s/g, '(.+?) $1s?') + '$');
    const byVariant = new Map();
    for (const words of wordings) {
      const match = any.exec(words);
      if (!match) continue;
      const values = Object.fromEntries(names.map((name, i) => [name, match[i + 1]]));
      if (names.some(name => numeric.test(`{${name}}`) && !/^\d+(?:\.\d+)?$/.test(values[name]))) continue;
      let text = template.text;
      for (const name of names) if (!numeric.test(`{${name}}`)) text = text.replace(`{${name}}`, values[name]);
      if (!byVariant.has(text)) byVariant.set(text, []);
      byVariant.get(text).push({ words, values });
    }
    for (const [text, reached] of byVariant) {
      const slots = segments(text).filter(part => part.slot);
      const sets = new Set(reached.map(item => slots.map(slot => item.values[slot.slot]).join('|')));
      if (sets.size < 2) continue;
      const values = Object.fromEntries(slots.map(slot => [slot.slot, [...new Set(reached.map(item => item.values[slot.slot]))]
        .sort((a, b) => Number(a) - Number(b))]));
      // The fixed pieces are cut from the variant said with the reachable wording nearest the middle of each range.
      const carrier = reached[Math.floor(reached.length / 2)].words;
      // Fixed text with no word in it (the ", " between "ticks" and "watts") is no piece: the units meet there.
      const parts = segments(text).map((part, i) => (part.fixed !== undefined ? { ...part, piece: wordsClip('kitep', text + '#' + i) } : part))
        .filter(part => part.fixed === undefined || /[\p{L}\p{N}]/u.test(part.fixed));
      const own = [];
      for (const slot of slots) for (const value of values[slot.slot]) {
        (units[unitKindFor(slot.kind, value)] ??= new Set()).add(value);
        own.push([unitKindFor(slot.kind, value), value]);
      }
      variants.push({ id: template.id, text, pattern: variantPattern(text), carrier, parts, values, units: own, reached: reached.length });
    }
  }
  return {
    // Every reachable wording with a number, so a rebuild can tell which lines would lose their plan.
    wordings,
    variants,
    units: Object.fromEntries(Object.entries(units).map(([kind, values]) => [kind, [...values].sort((a, b) => Number(a) - Number(b))])),
  };
}

/** The name of a number unit's recording. */
export const unitClip = (kind, value) => `kiteu-${kind}-${String(value).replace('.', 'p')}`;

if (import.meta.url === new URL(process.argv[1], 'file:').href) console.log(JSON.stringify(await piecesPlan(), null, 1));
