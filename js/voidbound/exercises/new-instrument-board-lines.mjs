// Exercise 2 on one board: how the phases hand their lines to the board. A reply is a list of blocks, each
// { lines, act }: the lines said in order, then the act that ends the block, which is what the student does next.
// A block of more than 40 spoken words is shown as pages, each but the last ended by "Go on" (the script's rule).
import { CONCEPTS, lineOf } from './new-instrument-board-script.mjs';

/** The most words said before the student acts. */
export const WORDS_BEFORE_ACT = 40;
/** The most words in one spoken line. */
export const WORDS_PER_LINE = 25;
/** Lines that are read, not said by the crew or Kite: they do not count against the 40 words. */
const READ = new Set(['Student', 'Card', 'Screen', 'Record']);
export const isSpoken = item => !READ.has(item.speaker);
export const wordsIn = text => text.split(/\s+/).filter(Boolean).length;
const spokenWords = lines => lines.filter(isSpoken).reduce((sum, item) => sum + wordsIn(item.text), 0);

/** Fill `{name}` from `values`; a placeholder without a value is an error, so no line says an empty or borrowed number. */
export function fill(text, values = {}) {
  return text.replace(/\{(\w+)\}/g, (_, key) => {
    const value = values[key];
    if (value === undefined || value === null || value === '') throw new Error(`No value for {${key}} in “${text}”`);
    return String(value);
  });
}
/** The script's line `id`, filled from `values`. */
export const said = (id, values = {}) => { const item = lineOf(id); return { ...item, text: fill(item.text, values) }; };
/** Several lines, each filled from the same values. */
export const saidAll = (ids, values = {}) => ids.map(id => said(id, values));

export const block = (lines, act) => ({ lines, act });
export const GO_ON = Object.freeze({ kind: 'next', label: 'Go on' });

/** `lines` as pages of at most 40 spoken words, in order. */
export function inPages(lines) {
  const out = [];
  for (const item of lines) {
    const page = out.at(-1);
    if (page && spokenWords([...page, item]) <= WORDS_BEFORE_ACT) page.push(item);
    else out.push([item]);
  }
  return out;
}
/** A block as its pages: each page but the last ends with "Go on". */
export function paged(item) {
  const split = inPages(item.lines);
  if (split.length < 2) return [item];
  return split.map((lines, index) => block(lines, index < split.length - 1 ? GO_ON : item.act));
}
/** Blocks with every long one paged. */
export const pagedAll = blocks => blocks.flatMap(paged);

/** Ask: a concept's two lines, said in order with its picture, then back to what the student was doing. */
export const conceptBlocks = id => [block(CONCEPTS[id].lines.map(line => ({ ...lineOf(line), picture: id })), { kind: 'back' })];
/** Skip: Kite's one line. */
export const skipBlocks = () => [block([lineOf('skip')], { kind: 'back' })];
