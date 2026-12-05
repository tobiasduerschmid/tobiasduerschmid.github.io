// Runs the Python framework and the design's Python code with python3 (3.11 or later). No bytecode is written.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { eventsOf, printedDesign } = require('./printing.js');

const frameworkFolder = path.resolve(__dirname, '../../../js/architecture-studio/code-frameworks/python');

function python(script, input) {
  const run = spawnSync('python3', ['-c', script, frameworkFolder], {
    input, encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }, maxBuffer: 1 << 26,
  });
  if (run.status !== 0) throw new Error(run.stderr);
  return JSON.parse(run.stdout);
}

function missing() {
  const run = spawnSync('python3', ['-c', 'import sys; sys.exit(sys.version_info < (3, 11))']);
  return !run.error && run.status === 0 ? null : 'python3 3.11 or later is not installed';
}

/** The same for a program that runs on the platform, whose tasks start eagerly: it needs Python 3.12 or later. */
function missingPlatform() {
  const run = spawnSync('python3', ['-c', 'import sys; sys.exit(sys.version_info < (3, 12))']);
  return !run.error && run.status === 0 ? null : 'python3 3.12 or later is not installed';
}

/** Per case `{ className, settings }` (document names), the pipeline the connector class builds. */
function pipelines(cases) {
  return python(`
import asyncio, json, re, sys
sys.path.insert(0, sys.argv[1])
import studio_framework as framework

parameters = {"Join": ["timeout_ms"], "Buffer": ["slot", "capacity", "when_full"], "Distribute": ["to"],
    "Transfer": ["delay_ms"], "Deliver": ["when_busy", "retry_ms"], "Reply": ["timeout_ms", "reply_delay_ms", "caller_waits"]}
document = {"slot": "scope"}
slots = ["_join", "_shared", "_distribute", "_receiver", "_transfer", "_deliver", "_reply"]

def camel(name):
    head, *rest = document.get(name, name).split("_")
    return head + "".join(word.title() for word in rest)

def snake(name):
    return re.sub(r"([A-Z])", lambda match: "_" + match.group(1).lower(), name)

def described(element):
    values = {camel(name): getattr(element, name) for name in parameters[type(element).__name__]}
    if not isinstance(values.get("to", ""), str):
        values["to"] = "routing"
    return {"element": type(element).__name__.lower(), **{k: v for k, v in values.items() if v is not None or k == "timeoutMs"}}

async def main(cases):
    built = [getattr(framework, case["className"])(**{snake(k): v for k, v in case["settings"].items()}) for case in cases]
    return [[described(getattr(connector, slot)) for slot in slots if getattr(connector, slot) is not None] for connector in built]

print(json.dumps(asyncio.run(main(json.load(sys.stdin)))))
`, JSON.stringify(cases));
}

/** Per role class: the framework classes its outputs may bind over, whether a call must wait, and its direct base class. */
function roleClasses(classNames) {
  return python(`
import json, sys
sys.path.insert(0, sys.argv[1])
import studio_framework as framework
def described(name):
    found = getattr(framework, name)
    return {"over": sorted(each.__name__ for each in found.sends_over), "waits": found.waits, "base": found.__bases__[0].__name__}
print(json.dumps({name: described(name) for name in json.load(sys.stdin)}))
`, JSON.stringify(classNames));
}

/**
 * The design's code as one module: the framework's names imported, and the framework module as `studio` for a class
 * a design name takes; each event type the code names, as an empty class (the Code view declares none); then every
 * unit in the code model's order.
 */
async function programOf(model) {
  const { code, names, printed } = await printedDesign('python', model);
  const events = eventsOf(code, names).map(name => `class ${name}:\n    def __init__(self, *_: object) -> None:\n        pass`);
  return ['from __future__ import annotations', 'from enum import Enum', 'from studio_framework import *',
    'import studio_framework as studio', '', ...events, ...printed.map(unit => unit.text)].join('\n\n');
}

/** Builds each design's system on a fake platform; `{ name: error }` for those that raised. */
async function build(designs) {
  const programs = [];
  for (const { name, model } of designs) programs.push({ name, source: await programOf(model) });
  return python(`
import json, sys, traceback
sys.path.insert(0, sys.argv[1])
import studio_framework

class Host:
    def run(self, component, queue=0):
        component.waiting_places = queue
        return component

class Platform:
    restart = clock = None

    def host(self, name):
        return Host()

failures = {}
for program in json.load(sys.stdin):
    try:
        scope = {}
        exec(compile(program["source"], program["name"], "exec"), scope)
        scope["build_system"](Platform())
    except Exception:
        failures[program["name"]] = traceback.format_exc(limit=3)
print(json.dumps(failures))
`, JSON.stringify(programs));
}

/** The read-only files a runnable program gets from the framework folder: the framework, the platform and the checks. */
const injected = ['studio_framework.py', 'studio_platform.py', 'studio_checks.py'];

/**
 * Writes a program's files into a new folder, with the framework, the platform and the checks harness from the
 * framework folder, and `extra` files (`{ path: content }`) beside them. Returns the folder; the caller removes it.
 */
function writeProgram(files, extra = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-program-'));
  for (const file of files) {
    if (!file.injected) fs.writeFileSync(path.join(folder, file.path), file.content);
  }
  for (const name of injected) fs.copyFileSync(path.join(frameworkFolder, name), path.join(folder, name));
  for (const [name, content] of Object.entries(extra)) fs.writeFileSync(path.join(folder, name), content);
  return folder;
}

/** Runs the Python `script` with `folder` as its working directory and first import path, without blocking. */
function runIn(folder, script, input = '') {
  return new Promise((resolve, reject) => {
    const run = spawn('python3', ['-c', script], { cwd: folder, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
    let stdout = '';
    let stderr = '';
    run.stdout.on('data', chunk => { stdout += chunk; });
    run.stderr.on('data', chunk => { stderr += chunk; });
    run.on('error', reject);
    run.on('close', status => resolve({ status, stdout, stderr }));
    run.stdin.end(input);
  });
}

/**
 * Runs each check command (`{ description, command }`) in the program folder, each in a namespace of its own, and
 * resolves `[{ description, passed, message }]`: `message` is the AssertionError's text, or another error's last line.
 */
async function runChecks(folder, checks) {
  const run = await runIn(folder, `
import json, sys, traceback
results = []
for check in json.load(sys.stdin):
    try:
        exec(compile(check["command"], check["description"], "exec"), {"__name__": "__check__"})
        results.append({"description": check["description"], "passed": True, "message": ""})
    except AssertionError as error:
        results.append({"description": check["description"], "passed": False, "message": str(error)})
    except Exception:
        results.append({"description": check["description"], "passed": False,
                        "message": traceback.format_exc().strip().splitlines()[-1]})
print(json.dumps(results))
`, JSON.stringify(checks));
  if (run.status !== 0) throw new Error(run.stderr);
  return JSON.parse(run.stdout);
}

/** Runs `work` on each of `items`, at most `limit` at a time, and resolves their results in order. */
async function inParallel(items, work, limit = Math.max(2, os.availableParallelism?.() ?? os.cpus().length)) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

module.exports = { build, inParallel, missing, missingPlatform, pipelines, roleClasses, runChecks, runIn, writeProgram };
