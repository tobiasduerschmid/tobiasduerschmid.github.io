/**
 * Kite's lines in an exercise's Guard step are composed from the student's
 * design, so each wording is its own recording, named by its words. A changed
 * wording names a new recording, which the recordings test then finds missing.
 */
import { kitePatch, options, startingDesign } from './exercises/dead-air-design.mjs';
import { measureAll, meetsCard } from './measure.mjs';

// FNV-1a: a short, stable name for a wording, the same in the browser and in Node.
function digest(text) {
  let hash = 0x811c9dc5;
  for (const char of text) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** The recording that speaks `text` in Kite's voice. */
export function kiteClip(text) {
  return 'kite-' + digest(text);
}

// Every design that can reach Guard: a named option that meets the card, with
// its controllers on either pair of rails.
function guardedDesigns() {
  const designs = [];
  for (const option of options) {
    for (const swapped of [false, true]) {
      const design = option.build(startingDesign());
      if (swapped) {
        const [primary, spare] = ['primary', 'spare'].map(id => design.instances.find(item => item.id === id));
        [primary.host, spare.host] = [spare.host, primary.host];
      }
      if (meetsCard(measureAll(design, { readiness: option.readiness }))) designs.push({ design, readiness: option.readiness });
    }
  }
  return designs;
}

/** Each distinct wording Kite can say in `guard`: `{ kind: 'patch' | 'question' | 'correction', words }`. */
export function guardLines(guard) {
  const lines = new Map([[guard.checkQuestion, { kind: 'question', words: guard.checkQuestion }]]);
  for (const { design, readiness } of guardedDesigns()) {
    const patch = kitePatch(design);
    const gap = Math.max(...Object.values(measureAll(design, { readiness })).map(item => item.commandDelayTicks));
    const patchWords = guard.patchText({ ...patch, readiness });
    const correctionWords = guard.correction({ otherRail: patch.otherRail, gap, readiness });
    lines.set(patchWords, { kind: 'patch', words: patchWords });
    lines.set(correctionWords, { kind: 'correction', words: correctionWords });
  }
  return [...lines.values()];
}
