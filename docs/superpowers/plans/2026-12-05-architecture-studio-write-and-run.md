# Architecture Studio Write and Run Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From the design open in Architecture Studio, open a generated Python tutorial in which the student writes every handler from its Behavior specification and runs the whole system on a simulated clock next to the simulator's results.

**Architecture:** Pure JavaScript modules under `js/architecture-studio/` turn a design into a whole Python program (stubs or reference solutions), per-handler checks, expected results and a `TutorialCode` config. A new page hosts the existing tutorial runtime with that config, as `uml-python-workspace.html` does. A new read-only Python platform (`studio_platform.py`) runs the framework on a simulated-time event loop with workloads, queues, slots, network delay, and probabilistic component and host failures.

**Tech Stack:** Python 3.11 (CPython for contract tests, Pyodide 0.27 in the browser), `asyncio`; ES modules; the tutorial runtime `js/tutorial-code.js`; Node test runner; Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-architecture-studio-write-and-run-design.md` (read it first; this plan argues from it).

## Global Constraints

- Work on a new branch `claude/studio-write-and-run` cut from `origin/master`. **No commits per task**: the user commits once for the finished change (memory: one commit, on a feature branch). Stage explicit paths only; never stage `js/ArchUML`.
- Every test is written first and seen failing (project memory: each test must fail on the unfixed code first).
- WCAG 2.2 AA in light, dark and print; no inline styles; no `rem` font sizes; presentation in `css/` modules.
- The new page has its own `<head>`: include `ai-training-opt-out-meta.html` and `print-light-controller.html`, load `css/print-light.css` last.
- New storage keys are listed on `/cookies/` (`cookies.html`); no new keyboard shortcuts.
- Python only. `work`, `pick`, `mttf_ms`, `startup_ms` (and `Host` `mttf_ms`, `mttr_ms`) go into the **Python framework only**; the TypeScript, Java and C++ frameworks, the Code view's printed classes and output, and the existing contract tests stay as they are.
- No side effects on existing Pyodide tutorials: any runtime or `js/pyodide-worker.js` change is opt-in by a config field that only generated tutorials set.
- Tolerance: a metric matches when the Python estimate lies within the simulator's 95 % interval (`MeanEstimate.low`..`high`) or within 10 % of its mean, whichever is wider.
- Checks: `LANG=en_US.UTF-8 NODE_PATH=<main checkout>/node_modules node --test scripts/tests/architecture-studio-*.test.js`, `npm run check:architecture-studio`, `npm run check:architecture-studio-code -- --require-all`, Studio Playwright specs via the overlay server described in memory `architecture-studio-fast-test-loop` (files in subfolders of `js/architecture-studio/` must be served live too).
- Load the project skills `CLAUDE.md` names for each task (maintainable-code, test-design always; wcag-aa-compliance, light-dark-mode, print-light-mode, cookie-storage-tracker, tutorial-authoring where the task touches them).

## Review Focus

1. A design with a component type that has no handlers, or a design with no handlers at all: no step for that type; the final step still runs and compares.
2. Two type names that map to the same file name (`Decoder` and `decoder`), or names that are Python keywords: files and classes stay distinct (naming table + file-name uniquing).
3. A long experiment (large horizon, many runs, short intervals): the run stays bounded in the browser and says when it stopped early, instead of freezing the tab.
4. A student handler that loops forever or raises an unexpected exception: Stop works, the message names the handler, and the tab stays usable.
5. The page opened directly, reloaded, or opened twice for the same design: a clear message or restored work; never an empty workspace without explanation.

Each line has its test in the owning task (marked **RF1**–**RF5**).

---

### Task 0: Spike — a simulated-clock event loop under Pyodide (throwaway)

**Files:** scratchpad only; nothing in the repository.

- [ ] **Step 1:** In the scratchpad, write a minimal `VirtualTimeLoop(asyncio.BaseEventLoop)` (or a `asyncio.AbstractEventLoop` with a no-I/O selector) whose `time()` jumps to the next scheduled handle when no handle is ready, and drive `studio_framework.Pipe` with one producer and one slow consumer to completion with `loop.run_until_complete(main())`.
- [ ] **Step 2:** Run it in CPython: it finishes instantly and reports simulated time equal to the scheduled work.
- [ ] **Step 3:** Run the same code through the tutorial's path: `js/pyodide-worker.js` `runCode` (top-level code via `eval_code_async`) in a headless Playwright page on the overlay server.
- [ ] **Step 4:** Record the result in `/Users/tobiasduerschmid/Library/Application Support/Claude/side-session-notes/local_bb882cb4-4c52-4731-8e5d-202686090a63/write-and-run-spike.md`: **path 1** (runs unchanged: Task 7 only adds the guard test) or **path 2** (needs the worker to drive the loop: Task 7 builds the opt-in). Delete the scratch files after recording.

### Task 1: Python framework vocabulary and failure parameters

**Files:**
- Modify: `js/architecture-studio/code-frameworks/python/studio_framework.py` (`Component`, `Platform`/`Host` protocols)
- Test: `scripts/tests/architecture-studio-code-framework/test_runtime.py` (new); register its cases as Python-only in the contract parity test (`casesOfSomeLanguages` in the framework parity test, as task 11 did for a C++-only case)

**Interfaces:**
- Produces: `Component.__init__(self, *, mttf_ms: float | None = None, startup_ms: float = 0)`; `async Component.work(self, ms: float) -> None` (awaits `self.platform.clock` simulated time; holds the host slot); `Component.pick(self, *weights: float) -> int` (draws from `self.platform.random_for(self)`; with one weight returns 0 and draws nothing); `Component.mttf_ms`, `Component.startup_ms` attributes. `Host` protocol gains `mttf_ms: float | None`, `mttr_ms: float | None`. `Platform` protocol gains `random_for(component) -> Callable[[], float]`.

- [ ] **Step 1: Write failing tests** in `test_runtime.py` on a manual clock and seeded random (as `test_watchdogs.py` does): `test_work_advances_simulated_time` (`await c.work(820)` → `clock.now() == 820`); `test_pick_with_one_weight_draws_nothing` (random source records 0 calls); `test_pick_follows_weights` (10 000 draws of `pick(0.7, 0.3)` give share of 0 in 0.68..0.72); `test_component_takes_failure_parameters` (`Worker(mttf_ms=20_000, startup_ms=1_000)` keeps both; default `None` and `0`).
- [ ] **Step 2:** Run `npm run check:architecture-studio-code -- --require-all`; expected: the four new Python cases FAIL, the parity test passes with them listed as Python-only.
- [ ] **Step 3:** Implement in `studio_framework.py` inside the `component` region; keep the other regions unchanged.
- [ ] **Step 4:** Rerun; expected: all pass (Python 62, TypeScript 58, Java 59, C++ 61). Also run `node --test scripts/tests/architecture-studio-code-framework.test.js` (region parsing and concept names unchanged).

### Task 2: The simulated platform — clock, hosts, queues, workloads, metrics

**Files:**
- Create: `js/architecture-studio/code-frameworks/python/studio_platform.py`
- Test: `scripts/tests/architecture-studio-code-platform/test_platform.py` (new folder), run by the code check script (add a step in `scripts/check-architecture-studio-code.mjs` or the script the npm alias names, with its timeout)

**Interfaces:**
- Consumes: Task 1, and Task 0's loop shape.
- Produces:
  - `class SimulatedLoop` (event loop with jumping time) and `class SimulatedClock` implementing `Clock` (`now()`, `after(ms, action)`, `timeout(ms, action)`; `timeout` runs after every other action due at the same instant).
  - `class SimulatedHost` implementing `Host`: `__init__(self, name, *, slots=1, mttf_ms=None, mttr_ms=None)`, `run(component, queue=0) -> component` (rejects when the queue is full; `slots` jobs of all its components run at once).
  - `class SimulatedPlatform` implementing `Platform`: `__init__(self, hosts: dict[str, dict], *, seed: int, run: int, network: list[dict], event_sizes: dict)`, `host(name)`, `restart`, `clock`, `random_for(component)` (one stream per component and run, seeded from `seed`, `run` and the occurrence name).
  - `class NotWritten(Exception)` raised by the platform when a handler raises `NotImplementedError`, with message `"{Class}.{method} is not written yet. Write it in {file} (step {n})."`; the platform stops the run on it.
  - `def run_experiment(build_system, design: dict, *, max_events: int = 2_000_000) -> dict` running `design["experiment"]["replications"]` runs to `horizonMs`, driving `design["workloads"]` (`once`, `periodic`, `poisson`; `startMs`, `intervalMs`, `untilMs`, `requestClass`, `target` as `"occurrence.port"`, completion at `completion` output), returning metrics keyed exactly as Task 4's `expectedResults` (`workloads[id].completed|throughputPerSecond|meanLatencyMs|lost`, `instances[id].admitted`), plus `"stoppedEarly": bool`.

- [ ] **Step 1: Write failing tests:** `test_clock_jumps_and_orders_timeouts_last`; `test_queue_rejects_when_full` (queue 1, two arrivals during work → 1 rejected); `test_slots_shared_by_components_on_one_host` (slots 1, two components → serial; slots 2 → parallel); `test_periodic_workload_arrivals` (startMs 0, intervalMs 100, horizon 1000 → 10 arrivals); `test_poisson_workload_mean` (many runs, mean interval within 5 %); `test_network_delay_between_hosts` (latency 2 ms + size/bandwidth); `test_unwritten_handler_stops_with_message` (exact message above); **RF3** `test_run_stops_at_event_budget` (`max_events=1000` on a busy design → `stoppedEarly` True and results so far).
- [ ] **Step 2:** Run the check script; expected: these FAIL (module missing).
- [ ] **Step 3:** Implement `studio_platform.py`, with markers `region studio:{concept}` only if the Code view should link to it (it should not in this version).
- [ ] **Step 4:** Rerun; expected: PASS.

### Task 3: Failures and repairs in the platform

**Files:** Modify `studio_platform.py`; Test `scripts/tests/architecture-studio-code-platform/test_failures.py`

**Interfaces:**
- Consumes: Task 1 parameters, Task 2 classes.
- Produces: component crash after an exponential serving time of mean `mttf_ms` drawn each time it begins serving; crash stops its job and leaves it unavailable until `platform.restart(component)` (returns `startup_ms`), after which it serves after `startup_ms`; host up/down alternation with exponential `mttf_ms`/`mttr_ms`, stopping and restarting its components (each after its startup time); metrics `instances[id].availability|crashes|restarts`, `workloads[id].availability` keyed as Task 4.

- [ ] **Step 1: Write failing tests** (seeded, statistical bounds): `test_component_serving_time_mean` (mean within 5 % over 5 000 crashes); `test_crashed_component_waits_for_restart` (no service until restart, then after startup); `test_host_up_down_means`; `test_failed_host_stops_and_restarts_components`; `test_component_without_mttf_never_crashes`; `test_watchdog_restarts_through_platform` (the framework's `PingEchoWatchdog` on the simulated platform restarts a crashed worker).
- [ ] **Step 2:** Run; expected FAIL. **Step 3:** Implement following `simulator.ts` (`crash`, `changeHostState`, `exponential`). **Step 4:** Rerun; expected PASS.

### Task 4: Expected results and the comparison

**Files:**
- Create: `js/architecture-studio/code-run-results.mjs` (pure)
- Modify: `studio_platform.py` (add `compare`)
- Test: `scripts/tests/architecture-studio-code-run-results.test.js`; `test_platform.py` (`compare` cases)

**Interfaces:**
- Produces (JS): `expectedResults(model, analysis: AnalysisResult) -> { tolerance: { relative: 0.1, interval: 0.95 }, workloads: { [id]: { completed, throughputPerSecond, meanLatencyMs, lost, availability? } }, instances: { [id]: { admitted, availability?, crashes?, restarts? } }, notCompared: [{ metric, reason }] }`, each metric a `{ mean, low, high }`; `notCompared` lists every metric when the design has an inline routing policy (`reason: "The design has an inline routing policy, which this run does not model."`).
- Produces (Python): `compare(expected: dict, actual: dict) -> list[dict]` rows `{ "metric", "expected", "actual", "verdict": "matches"|"differs"|"not compared", "reason" }` using the tolerance rule in Global Constraints.

- [ ] **Step 1: Write failing tests:** JS: for `relay`, every workload and instance metric present with `mean/low/high` from the engine's `SimulatedWorkload`/`SimulatedInstance`; a design with an inline routing policy → all metrics in `notCompared` with the reason above. Python: `compare` boundary cases — inside the interval but beyond 10 % → matches; outside the interval but within 10 % → matches; outside both → differs; metric in `notCompared` → `not compared` with its reason.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement. **Step 4:** Rerun; PASS.

### Task 5: The whole-program printer (stubs and solutions)

**Files:**
- Create: `js/architecture-studio/code-printers/python-program.mjs`
- Modify: `js/architecture-studio/code-printers/python.mjs` only where the program mode needs a hook (creation arguments); the Code view's output must not change
- Test: `scripts/tests/architecture-studio-code-program.test.js`

**Interfaces:**
- Consumes: `buildCodeModel`, `codeNames`, `codeFileName` (exported from `code-printers/index.mjs`), the code-files tree's naming of files.
- Produces: `printPythonProgram(codeModel, naming, model, { bodies: 'stub'|'solution' }) -> { files: { path: string, content: string, readonly: boolean, typeId?: string }[] }` with `events.py`, one file per component type (`typeId` set; editable), `system.py`, assembly / connector-type files, `studio_framework.py` and `studio_platform.py` contents injected by the caller (paths only here), `main.py` (declares `HOSTS` with `slots`, `mttf_ms`, `mttr_ms`; calls `run_experiment`; prints a results table and `compare` rows); `specificationComment(type, input) -> string[]` (the spec lines of section 3 of the spec, e.g. `In READY with a Priority request: works 820 ms, sends on decoded, moves to BUSY.`). Stub body: the spec comment, then `raise NotImplementedError("{Class}.{method} is not written yet")`. Solution body: guards in `tryingOrder`, `match self.pick(...)` for several outcomes, `await self.work(ms)`, sends in the design's emit order, state change, `self.after(ms, self.on_x)`. Creation lines pass `mttf_ms=` / `startup_ms=` when set.

- [ ] **Step 1: Write failing tests:** stub for `relay` Decoder equals the expected text (signature, comment, raise); solution for a two-outcome handler uses `match self.pick(0.8, 0.2):`; a renamed port renames stub and file contents; `watched-worker` creation line passes `mttf_ms=20_000, startup_ms=1_000`; the Code view's printed Python for every example is byte-identical before and after (snapshot from `printUnit` taken in the test); **RF2** two types `Decoder` and `decoder` get distinct file names and classes; a design with no handlers produces no editable files.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement. **Step 4:** Rerun; PASS.

### Task 6: Per-handler checks and agreement with the simulator

**Files:**
- Create: `js/architecture-studio/code-frameworks/python/studio_checks.py` (read-only harness: `RecordingPlatform`, `check_handler(cls, method, *, state, request_class, alternative, expected) -> None` raising `AssertionError` with a message naming the difference, e.g. `"sent on retry; the specification sends on decoded"`)
- Create: `js/architecture-studio/code-run-checks.mjs`: `handlerChecks(codeModel, naming, model) -> { typeId, description, command }[]` (one per handler alternative; `command` is Python calling `check_handler`)
- Extend: `scripts/tests/architecture-studio-code-runners/python.js` and a new `scripts/tests/architecture-studio-code-run-agreement.test.js`
- Test: `scripts/tests/architecture-studio-code-run-checks.test.js`

- [ ] **Step 1: Write failing tests:** every example's solution passes every generated check (CPython); for each example, mutants of the solution (wrong output, wrong next state, wrong time, swapped weights, missing branch) fail at least one check; stubs fail every check of their type with the not-written message; agreement: for every example (availability examples included) the solution program's `run_experiment` results `compare` as `matches` on every compared metric against `expectedResults` from `analyzeArchitecture`; designs with an inline routing policy only check that the run completes.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement. Tune nothing in the tolerance; a disagreement is a platform bug to fix in Tasks 2–3. **Step 4:** Rerun; PASS. Run the agreement test three times (no flakiness: fixed seeds).

### Task 7: Runtime opt-in (only on Task 0 path 2) and the isolation guard (always)

**Files:**
- Modify (path 2 only): `js/pyodide-worker.js`, `js/tutorial-code.js` — a config field `pythonRunner: 'studio-simulation'` that, when set, runs `main.py` and the checks by driving the platform's loop to completion; absent, nothing changes.
- Modify: `.agents/skills/tutorial-authoring/SKILL.md` (document the field, and the runtime-generated Studio tutorial page)
- Test: `scripts/tests/pyodide-worker.test.js` (extend)

- [ ] **Step 1: Write failing test** `a tutorial without pythonRunner never reaches the studio-simulation path` (spy on the new path's entry; run an ordinary script and an ordinary test) and, on path 2, `studio-simulation runs main.py to completion on the simulated loop`.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement. **Step 4:** Rerun `node --test scripts/tests/pyodide-worker.test.js` and the existing Pyodide tutorial Playwright specs (`npx playwright test tests/*tutorial*.spec.js --project=chromium` filtered to pyodide tutorials); expected: all pass unchanged.

### Task 8: Tutorial config, the run page, and the Studio entry

**Files:**
- Create: `js/architecture-studio/code-run-tutorial.mjs` (pure): `runTutorialId(model) -> string` (`"architecture-studio-run-" + hash` over types, ports, states, handlers, event types, connector types, wiring; not layout, title, experiment); `buildRunTutorial(model, analysis, { frameworkSource, platformSource, checksSource }) -> TutorialCodeConfig` (steps per type with `instructionsHTML`, files with `readonly`, `tests`, final step "Run the system", `requireTests: true`, `backend: 'pyodide'`, `debugger: true`, `linter: true`, `disableQuiz: true`, solution files for instructor mode); `carriedFiles(previous: {files}, model) -> { files, carried: string[], regenerated: string[] }`.
- Create: `SEBook/tools/architecture-studio-run.html` (front matter, own head per Global Constraints, skip link, `h1`, status region, workspace container), `js/architecture-studio/run-page.mjs` (handshake by `postMessage` same origin, keep payload in `sessionStorage` key `architecture-studio-run-payload` and `window.name` prefix `architecture-studio-run-payload:`, cleared after use; compute analysis in the Studio's worker; fetch the three Python sources; build and start `TutorialCode`; carry-over notice; direct-open message with a link to the Studio), `css/architecture-studio-run.css`.
- Modify: `_includes/architecture-studio.html` and `js/architecture-studio/editor-code-view.mjs` (header button **Write and run in Python**, disabled with the visible reason `Fix the model problems before writing and running it.` when `validateArchitecture(model, { forRun: true })` has errors); `cookies.html` (the payload key and the generated `tutorial-progress-architecture-studio-run-*` entries).
- Test: `scripts/tests/architecture-studio-code-run-tutorial.test.js`; `tests/architecture-studio-run.spec.js`

- [ ] **Step 1: Write failing unit tests:** steps = one per type with handlers + final step; every check row in its type's step; `runTutorialId` unchanged by moving a box, renaming the design or changing the seed, changed by a port rename; `carriedFiles` keeps a file whose type is unchanged and regenerates a changed one, listing both; **RF1** a design with a handler-less type has no step for it and still a final step.
- [ ] **Step 2: Write failing browser tests** (by role and accessible name): Write and run opens the page and the first step shows `decoder.py` with the stub; Run reports `Decoder.on_decode is not written yet. Write it in decoder.py (step 2).`; pasting the generated solution for one type passes that step's checks; the final step shows the comparison table with "matches"; reload keeps the work; **RF5** the page opened directly says how to open it from the Studio, with a link; **RF4** a handler with `while True: pass` is stopped by Stop with a message naming the handler and the page stays usable (if the worker cannot be interrupted, the runtime's existing terminate-and-restart path is used); a11y checkpoint; disabled button with its reason on an invalid design.
- [ ] **Step 3:** Run both; FAIL. **Step 4:** Implement. **Step 5:** Rerun; PASS. Then the complete WCAG audit and the print audit filtered to `/SEBook/tools/architecture-studio-run` and `/SEBook/tools/architecture-studio`; by eye in light, dark, 320 px and print.

### Task 9: Documentation and the full regression run

**Files:** Modify `docs/architecture-studio.md` (a section "Write and run a design" after "Read a design as code"); `docs/superpowers/specs/2026-12-05-architecture-studio-write-and-run-design.md` (mark what was built and any deviation).

- [ ] **Step 1:** Write the docs section: the button, the steps, the handler vocabulary, what the run models, the tolerance, saving per design.
- [ ] **Step 2:** Run every check in Global Constraints plus the full Studio Playwright suite and the existing Pyodide tutorial specs; expected: all green.
- [ ] **Step 3:** `git status`, stage the explicit paths of Tasks 1–9 (never `js/ArchUML`, no scratch files), `git diff --cached --check`, and offer the user one commit.
