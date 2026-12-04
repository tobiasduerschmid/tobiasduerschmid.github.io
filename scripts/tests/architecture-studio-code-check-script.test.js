// The check script of the Code view's frameworks (`npm run check:architecture-studio-code`): a tool that is only a
// stub saying it is missing counts as not installed, and every step has a time limit that names the step it stopped.
// Each test puts a fake `java` first on the PATH and checks Java alone.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { spawnSync } = require('node:child_process');

const script = path.resolve(__dirname, '../check-architecture-studio-code-frameworks.mjs');

/** Runs the check script for Java with `java` being the shell script `body`; the folder is removed afterwards. */
function checkJavaWith(body, ...options) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-check-script-'));
  try {
    const java = path.join(folder, 'java');
    fs.writeFileSync(java, `#!/bin/sh\n${body}\n`);
    fs.chmodSync(java, 0o755);
    const started = Date.now();
    const run = spawnSync(process.execPath, [script, '--only=Java', ...options], {
      encoding: 'utf8', env: { ...process.env, PATH: `${folder}:/bin:/usr/bin` }, timeout: 60000,
    });
    return { ...run, seconds: (Date.now() - started) / 1000 };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/** What macOS's /usr/bin/java does when no JDK is installed. */
const missingJdk = 'echo "The operation couldn\'t be completed. Unable to locate a Java Runtime." >&2\nexit 1';

test('a java that only says no Java runtime is installed is skipped with the notice', () => {
  const run = checkJavaWith(missingJdk);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /^Java: java is not installed, so its framework was not checked\.$/m);
  assert.doesNotMatch(run.stderr, /needs a JDK/);
});

test('with --require-all the missing JDK fails the check', () => {
  const run = checkJavaWith(missingJdk, '--require-all');
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stdout, /Java: java is not installed/);
});

test('a step that hangs is stopped at its time limit and named in the failure', () => {
  // Answers the version probes at once and hangs in every real step.
  const hanging = 'case "$*" in *-version*) exit 0;; esac\nsleep 120';
  const run = checkJavaWith(hanging, '--step-timeout=500');
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr,
    /Java: the step "compile the framework and its contract tests" did not finish within 0\.5 s and was stopped\./);
  assert.ok(run.seconds < 30, `the check ended after ${run.seconds} s`);
});
