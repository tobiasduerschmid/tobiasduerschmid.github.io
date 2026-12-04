// The design's code runs, in every language: for every example, as authored and after each tactic the Studio offers
// on it, and for the designs built for one printing rule each (scripts/tests/architecture-studio-code-runners/
// designs.js), every unit is printed, put together with the framework, compiled or type-checked where the language
// does that, and its wiring is executed against a small fake platform. Building the system (and every assembly class
// it creates) fails in no language. A language whose tool is not installed is skipped with a notice.
const assert = require('node:assert/strict');
const test = require('node:test');

const printers = import('../../js/architecture-studio/code-printers/index.mjs');
const runners = require('./architecture-studio-code-runners/index.js');
const { designsToRun } = require('./architecture-studio-code-runners/designs.js');

test('the wiring of every example, with and without each offered tactic, builds in every language', async t => {
  const { codeLanguages } = await printers;
  const designs = await designsToRun();
  assert.ok(designs.length > 27, 'tactics were planned for the examples');
  for (const { id } of codeLanguages) {
    await t.test(id, async language => {
      const missing = runners[id].missing();
      // Skipped, not passed: the run shows the language as skipped, with why.
      if (missing) {
        language.skip(`${id}: ${missing}, so the design's code was not run`);
        return;
      }
      assert.deepEqual(await runners[id].build(designs), {});
    });
  }
});
