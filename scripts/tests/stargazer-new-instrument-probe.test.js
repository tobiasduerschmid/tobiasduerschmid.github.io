// "Buoy" became "probe" (Tobias, 24 December): no text of exercise 2 that a player hears or reads says "buoy". The word
// may stay only in names no player sees: the ledger's fact ids and the scenario card's id.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const CODE_NAMES = /\bbuoy-recording\b|\bbuoy-cameras\b|card: 'buoy'|id: 'buoy'|\bsurveyBuoy\b|\bbuoy(Frame|Lamp)\b/g;

test('no player-facing text of exercise 2 says "buoy": its modules, its concept pictures and its readable script', () => {
  const dir = path.join(ROOT, 'js/voidbound/exercises');
  const sources = fs.readdirSync(dir).filter(name => name.startsWith('new-instrument')).map(name => path.join(dir, name));
  const found = [];
  for (const file of [...sources, path.join(ROOT, 'docs/stargazer-exercise-2-script.md')]) {
    fs.readFileSync(file, 'utf8').split('\n').forEach((line, index) => {
      if (/buoy/i.test(line.replace(CODE_NAMES, ''))) found.push(`${path.relative(ROOT, file)}:${index + 1}`);
    });
  }
  assert.deepEqual(found, []);
});

test('the concept pictures of exercise 2 say "probe", not "buoy"', () => {
  const text = fs.readFileSync(path.join(ROOT, '_data/stargazer_concepts.yml'), 'utf8');
  assert.ok(!/buoy/i.test(text), 'a concept picture says "buoy"');
});
