const assert = require('node:assert/strict');
const test = require('node:test');

const storage = import('../../js/architecture-studio/exercise-storage.mjs');

const entry = { version: 3, project: 'Project { Version main { System "Grading" { } } }', progress: { step: 2, quizzes: ['repair'] } };

test('each exercise has a storage key of its own', async () => {
  const { exerciseKey } = await storage;

  assert.equal(exerciseKey('autograder-deadline'), 'architecture-studio-exercise-autograder-deadline');
});

test('an entry survives a round trip', async () => {
  const { encodeEntry, decodeEntry } = await storage;

  assert.deepEqual(decodeEntry(encodeEntry(entry)), entry);
});

test('what is not an exercise entry reads as nothing', async () => {
  const { encodeEntry, decodeEntry } = await storage;
  const written = JSON.parse(encodeEntry(entry));

  for (const text of [null, '', entry.project, '{"broken"', '[1, 2]', '"text"', '{}',
    JSON.stringify({ ...written, v: 2 }), JSON.stringify({ ...written, project: 7 }),
    JSON.stringify({ ...written, version: 'three' }), JSON.stringify({ ...written, progress: 'far' })]) {
    assert.equal(decodeEntry(text), null, `decoded ${text}`);
  }
});
