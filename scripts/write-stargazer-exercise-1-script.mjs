// Writes docs/stargazer-exercise-1-script.md from the script data in js/voidbound/exercises/dead-air-board-phases.mjs,
// so the readable script never drifts from what the game says. scripts/tests/stargazer-dead-air-phases.test.js fails
// when the two differ.
import { writeFileSync } from 'node:fs';
import { scriptMarkdown } from '../js/voidbound/exercises/dead-air-board-phases.mjs';

writeFileSync(new URL('../docs/stargazer-exercise-1-script.md', import.meta.url), scriptMarkdown());
