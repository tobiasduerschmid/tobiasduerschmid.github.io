const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const test = require('node:test');
const diff = require('../../js/vendor/jsdiff/8.0.4/diff.min.js');

const workerSource = readFileSync(join(__dirname, '../../js/architecture-studio/proposal-patch-worker.js'), 'utf8');
function patchFor(before, after, engine = diff) {
  let result;
  const self = { postMessage(patch) { result = patch; } };
  runInNewContext(workerSource, { self, importScripts() {}, Diff: engine });
  self.onmessage({ data: { before, after } });
  return result;
}

test('applying the displayed patch reproduces the selected DSL, including indentation and repeated lines', () => {
  const before = 'System "Current" {\n  Component first;\n  Component second;\n  Component third;\n}\n';
  const after = 'System "Current" {\n  Component second;\n  Component fourth;\n  Component third;\n}\n';
  const patch = patchFor(before, after);
  assert.match(patch, /^--- a\/design\.arch\n\+\+\+ b\/design\.arch\n@@/);
  assert.match(patch, /^-  Component first;$/m);
  assert.match(patch, /^\+  Component fourth;$/m);
  assert.equal(diff.applyPatch(before, patch), after);
});

test('a large replacement still yields an applicable patch when the diff search times out', () => {
  const timedOut = { ...diff, createTwoFilesPatch: () => undefined };
  for (const [before, after] of [['', 'added'], ['removed\n', ''], ['a\nb\n', 'x\n  '], ['a', 'x\n\n']]) {
    assert.equal(diff.applyPatch(before, patchFor(before, after, timedOut)), after);
  }
});
