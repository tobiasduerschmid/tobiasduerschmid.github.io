/**
 * Writes docs/stargazer-exercise-2-script.md from exercise 2's script data (new-instrument-board-script.mjs).
 *
 *   node scripts/write-stargazer-exercise-2-script.mjs
 */
import { writeFileSync } from 'node:fs';

const { scriptMarkdown } = await import(new URL('../js/voidbound/exercises/new-instrument-board-markdown.mjs', import.meta.url));
const file = new URL('../docs/stargazer-exercise-2-script.md', import.meta.url);
writeFileSync(file, scriptMarkdown());
console.log('Wrote docs/stargazer-exercise-2-script.md');
