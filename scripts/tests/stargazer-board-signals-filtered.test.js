// A run of stargazer-board-signals.test.js filtered to its pure tests must exit by itself: its page server and
// Chromium start only when a test opens a page, and close after it. Hung runs with a headless browser left open
// came from a root-level before() that started them for every run.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');

test('a run filtered to the signals’ pure tests exits on its own, without starting a browser', () => {
  const file = path.join(__dirname, 'stargazer-board-signals.test.js');
  // Without the parent runner's context, so the child reports in TAP as a run from the shell would; and with a
  // Chromium that cannot start, so a run that launches one anyway fails instead of passing by luck.
  const { NODE_TEST_CONTEXT, ...rest } = process.env;
  const env = { ...rest, PLAYWRIGHT_CHROME_EXECUTABLE: path.join(__dirname, 'no-such-chromium') };
  const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', '--test-name-pattern=names five signals', file], { encoding: 'utf8', timeout: 60_000, env });
  assert.equal(run.error?.code, undefined, 'the filtered run did not exit within a minute');
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /# pass 1\b/);
});
