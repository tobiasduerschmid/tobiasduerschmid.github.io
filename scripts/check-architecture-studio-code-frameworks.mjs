#!/usr/bin/env node
// Checks the frameworks of Architecture Studio's Code view: each language's own tool reads its framework source, and
// each framework runs its connector contract tests. A language whose tool is not installed (missing, or a stub that
// only says it is missing, as macOS's /usr/bin/java without a JDK) is skipped with a notice; with --require-all a
// missing tool fails the check instead. Every step has a time limit (--step-timeout=<ms>, 5 minutes by default): a
// step that runs longer is stopped, with its whole process group, and fails the check naming the step.
// --only=<Language> checks one language. C++ uses $CXX when it is set, else `c++`. Compiled output goes to a temporary
// folder.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cppWarnings from './lib/cpp-warnings.cjs';
import { javaSourceFiles } from './lib/java-sources.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const option = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const requireAll = process.argv.includes('--require-all');
const only = option('only');
const stepTimeoutMs = Number(option('step-timeout') ?? 5 * 60 * 1000);
/** How long `tool --version` may take to say whether the tool is there. */
const probeTimeoutMs = 30 * 1000;
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-code-frameworks-'));

/** The typescript package's compiler, wherever Node resolves it from here (NODE_PATH included). */
function typescriptCompiler() {
  try {
    return createRequire(import.meta.url).resolve('typescript/bin/tsc');
  } catch {
    return 'typescript/bin/tsc';
  }
}

/** The TypeScript contract test files, listed here because `node --test` reads a glob only from Node 21 on. */
function typescriptContractTests() {
  const folder = 'scripts/tests/architecture-studio-code-framework-typescript';
  return fs.readdirSync(path.join(root, folder)).filter(name => name.endsWith('.test.mjs')).sort()
    .map(name => path.join(folder, name));
}

/** The Java framework cut into one file per public class, as javac wants it, in the scratch folder. */
function javaFrameworkFiles() {
  const folder = path.join(scratch, 'java-src', 'studio');
  fs.mkdirSync(folder, { recursive: true });
  const source = fs.readFileSync(path.join(root, 'js/architecture-studio/code-frameworks/java/StudioFramework.java'), 'utf8');
  return javaSourceFiles(source).map(({ name, text }) => {
    const file = path.join(folder, `${name}.java`);
    fs.writeFileSync(file, text);
    return file;
  });
}

/**
 * Per language: the tool, the version it must have (`supported` exits 0 when it does), and the steps that must
 * succeed, in order, each with a label: a run of the tool (`args`), or of a program it built (`command`).
 */
const checks = [
  {
    language: 'Python',
    tool: 'python3',
    env: { PYTHONPYCACHEPREFIX: scratch, PYTHONDONTWRITEBYTECODE: '1' },
    // From 3.11, asyncio.wait_for raises the builtin TimeoutError that the framework and its tests catch; from 3.12,
    // tasks start eagerly, which the platform needs to order the events of an instant as the simulator does.
    supported: { args: ['-c', 'import sys; sys.exit(sys.version_info < (3, 12))'], needs: 'Python 3.12 or later' },
    steps: () => [
      { label: 'byte-compile the framework', args: ['-m', 'py_compile', 'js/architecture-studio/code-frameworks/python/studio_framework.py'] },
      { label: 'run the contract tests', args: ['-m', 'unittest', 'discover', '-s', 'scripts/tests/architecture-studio-code-framework',
        '-t', 'scripts/tests/architecture-studio-code-framework'] },
      // Only Python runs a design: its platform runs a whole experiment on a simulated clock.
      { label: 'byte-compile the platform', args: ['-m', 'py_compile', 'js/architecture-studio/code-frameworks/python/studio_platform.py'] },
      { label: 'byte-compile the checks', args: ['-m', 'py_compile', 'js/architecture-studio/code-frameworks/python/studio_checks.py'] },
      { label: 'run the platform tests', args: ['-m', 'unittest', 'discover', '-s', 'scripts/tests/architecture-studio-code-platform',
        '-t', 'scripts/tests/architecture-studio-code-platform'] },
    ],
  },
  {
    language: 'TypeScript',
    tool: 'node',
    // The repository's own typescript package checks the framework's types (as `npx tsc` would); Node then runs the
    // contract tests on the framework with its types stripped, each test with a time limit of its own, so that a test
    // that hangs is named.
    supported: { args: ['-e', 'require.resolve("typescript/bin/tsc")'], needs: 'the typescript package of package.json' },
    steps: () => [
      { label: 'type-check the framework', args: [typescriptCompiler(), '--noEmit', '--strict', '--target', 'es2022',
        'js/architecture-studio/code-frameworks/typescript/studio-framework.ts'] },
      { label: 'run the contract tests', args: ['--test', '--test-timeout=60000', ...typescriptContractTests()] },
    ],
  },
  {
    language: 'Java',
    tool: 'java',
    // javac runs as the JDK's compiler module, so that one tool both compiles and runs; `--release 17` fails on a JDK
    // older than the framework needs. Sources and classes go to the scratch folder, never into the repository.
    supported: { args: ['-m', 'jdk.compiler/com.sun.tools.javac.Main', '--release', '17', '-version'],
      needs: 'a JDK 17 or later (javac with --release 17)' },
    steps: () => [
      { label: 'compile the framework and its contract tests', args: ['-m', 'jdk.compiler/com.sun.tools.javac.Main', '--release', '17',
        '-d', path.join(scratch, 'java'), ...javaFrameworkFiles(),
        'scripts/tests/architecture-studio-code-framework-java/StudioFrameworkContract.java'] },
      { label: 'run the contract tests', args: ['-cp', path.join(scratch, 'java'), 'studio.StudioFrameworkContract'] },
    ],
  },
  {
    language: 'C++',
    // The compiler the design's code is also built with in the tests (architecture-studio-code-runners/cpp.js).
    tool: process.env.CXX || 'c++',
    // C++20 for std::jthread, std::stop_token and designated initializers; a warning fails the check
    // (scripts/lib/cpp-warnings.cjs). The header is read on its own, then the contract program (one translation unit,
    // the standard library only) is built into the scratch folder and run.
    supported: { args: ['-std=c++20', '-fsyntax-only', '-x', 'c++', '/dev/null'], needs: 'a compiler for C++20' },
    steps: () => [
      { label: 'read the header', args: ['-std=c++20', ...cppWarnings, '-fsyntax-only',
        'js/architecture-studio/code-frameworks/cpp/studio_framework.hpp'] },
      { label: 'build the contract tests', args: ['-std=c++20', ...cppWarnings, '-pthread', '-I',
        'js/architecture-studio/code-frameworks/cpp', 'scripts/tests/architecture-studio-code-framework-cpp/contract_test.cpp',
        '-o', path.join(scratch, 'cpp-contract')] },
      { label: 'run the contract tests', command: path.join(scratch, 'cpp-contract'), args: [] },
    ],
  },
];

/** Whether `tool` is there: it runs and answers `--version`. A stub that only reports the tool missing does not. */
function installed(tool) {
  const probe = spawnSync(tool, ['--version'], { stdio: 'ignore', timeout: probeTimeoutMs });
  return !probe.error && probe.status === 0;
}

const versionOf = tool => spawnSync(tool, ['--version'], { encoding: 'utf8', timeout: probeTimeoutMs }).stdout?.trim();

/**
 * Runs one command in a process group of its own and stops the whole group when it outlasts the step's time limit.
 * @returns {Promise<{ status: number|null, timedOut: boolean }>}
 */
function run(command, args, env) {
  return new Promise(resolve => {
    const child = spawn(command, args, { cwd: root, stdio: 'inherit', env, detached: true });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {
        child.kill('SIGKILL');
      }
    }, stepTimeoutMs);
    child.on('error', () => {
      clearTimeout(timer);
      resolve({ status: null, timedOut });
    });
    child.on('exit', status => {
      clearTimeout(timer);
      resolve({ status, timedOut });
    });
  });
}

/** Runs one language's checks; true when they all pass. */
async function checked({ language, tool, env, supported, steps }) {
  const probe = supported && spawnSync(tool, supported.args, { stdio: 'ignore', timeout: probeTimeoutMs });
  if (probe && probe.status !== 0) {
    console.error(`${language}: the framework needs ${supported.needs}; ${tool} is ${versionOf(tool)}.`);
    return false;
  }
  for (const step of steps()) {
    const [command, args] = step.command ? [step.command, step.args] : [tool, step.args];
    const { status, timedOut } = await run(command, args, { ...process.env, ...env });
    if (timedOut) {
      console.error(`${language}: the step "${step.label}" did not finish within ${stepTimeoutMs / 1000} s and was stopped.`);
      return false;
    }
    if (status !== 0) {
      console.error(`${language}: the step "${step.label}" failed (${path.basename(command)}).`);
      return false;
    }
  }
  console.log(`${language}: the framework compiles and passes its checks.`);
  return true;
}

let failed = false;
try {
  for (const check of checks.filter(item => !only || item.language === only)) {
    if (!installed(check.tool)) {
      console.log(`${check.language}: ${check.tool} is not installed, so its framework was not checked.`);
      failed ||= requireAll;
      continue;
    }
    if (!await checked(check)) failed = true;
  }
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
