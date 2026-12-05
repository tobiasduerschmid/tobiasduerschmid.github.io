# Architecture Studio: write and run a design's behavior

Design for turning the design open in Architecture Studio into a generated Python tutorial, in which a student writes every handler from its Behavior specification and runs the whole system in the browser, on a simulated clock, next to the simulator's results. Written 2026-12-05. It builds on the Code view ([design](2026-12-02-architecture-studio-code-skeleton-design.md), section 8 "Prepared for running later") and on the tutorial runtime (`js/tutorial-code.js`, documented in `.agents/skills/tutorial-authoring/SKILL.md`).

**Status: built 2026-12-05** on branch `claude/studio-write-and-run`. Where the build departs from this design, the section [As built](#as-built) says how and why; the user documentation is `docs/architecture-studio.md`, section "Write and run a design".

Lines marked *(author's call)* were filled in by the author and not decided by the user. Everything else was decided by the user in the brainstorming conversation of 2026-12-05.

## Why

Students should come away with two things:

1. **Their code and the model are the same system.** The architecture they drew, simulated and improved is a program whose run behaves like the simulator's run.
2. **The skill of turning a behavior specification into working code.** The Behavior view states what each handler does; writing it as code, with the guards, sends, state changes, timers and processing times, is the exercise.

The Code view shows a design as code for reading. It leaves out what handlers do, and nothing runs. This feature closes that gap.

## What a student meets today

- The Code view prints each input port as a method whose body is a comment derived from the design, plus the sends every alternative shares. It cannot be edited or run.
- The four frameworks (`js/architecture-studio/code-frameworks/`) are real code. The Python one passes its connector and watchdog contract tests, and the printed wiring of every example is executed in tests against a stub platform (`scripts/tests/architecture-studio-code-runners/python.js`).
- The platform the frameworks name (`Platform`, `Host`, `Clock`, `Restart` in `studio_framework.py`) is not written out.
- The tutorial runtime can already build a tutorial in the browser from generated code: `uml-python-workspace.html` receives Python from the UML editor by `postMessage`, keeps it for a reload in `sessionStorage` and `window.name`, and calls `new TutorialCode(container, config)` with steps that carry `instructionsHTML`.

## Goals

1. From the open design, one action opens a generated Python tutorial for it.
2. The tutorial asks the student to write every handler of every component type, each from its Behavior specification.
3. A handler the student has not written raises an exception, so a run stops with a clear message at the first unwritten handler.
4. Each handler is checked exactly against its specification.
5. Running the whole system uses the design's experiment on a simulated clock and shows its results next to the simulator's, judged as matching within a stated tolerance.
6. Everything generated (stubs, specification comments, checks, expected results) is derived from the design document and the engine, never stated separately.

## Non-goals

- **No round trip.** Code never changes the design. The Code view's anti-goal "no way back from code to the design other than navigation" stands. *(User: Plan A without round-trip engineering.)*
- **Python only.** TypeScript, Java and C++ are not offered. The browser Java backend is Java 8 and the C++ backend is C++17, below what those frameworks need; TypeScript would need the WebContainer backend.
- **No identical numbers.** The run matches the simulator within a tolerance, not to the millisecond. *(User: "Same behaviour, close numbers".)* Nothing in what the student writes may need to change if a later version reproduces the engine exactly.
- **No data in events.** Event types are names only (the design has no fields), so a handler computes nothing beyond its specified behavior.
- **No editing of the design inside the tutorial**, and no tutorial authored by hand per design.

## Anti-goals

- It must not accept a handler that disagrees with its specification because the full run happened to land within the tolerance. The per-handler checks are exact.
- It must not present a comparison as matching when the run left out something the simulator modeled. A metric that depends on an unmodeled feature is shown as not compared, with the reason.
- It must not lose a student's code silently.

## Constraints

- WCAG 2.2 AA on every surface, in light, dark and print. The new page has its own `<head>`, so it includes `ai-training-opt-out-meta.html` and `print-light-controller.html` and loads `css/print-light.css` last, as `uml-python-workspace.html` does.
- Presentation in CSS modules, no inline styles, no `rem` font sizes.
- Any new browser storage key is listed on `/cookies/` in the same change. Any new keyboard shortcut is listed on `/shortcuts/`.
- The tutorial runtime's skill (`.agents/skills/tutorial-authoring/SKILL.md`) is updated in the same change for any runtime feature added.
- The Studio's unit and browser tests pass before and after.
- **No side effects on existing Pyodide tutorials.** Any change to how the tutorial runtime or `js/pyodide-worker.js` runs code is opt-in: it applies only when a tutorial's config asks for it, which only the generated tutorials do. Every existing Pyodide tutorial runs exactly as before, and their tests prove it. *(User.)*

## Approaches

| Approach | What it is | Trade-off |
| --- | --- | --- |
| **A. A generated-tutorial page opened from the Studio (chosen)** | A new page receives the design, generates a tutorial config in the browser and starts the existing tutorial runtime | Reuses the whole runtime (Monaco, files, Run, output, Test my work, hints, pop-outs, debugger) and follows a working precedent. Needs a handover between tabs and per-design saving |
| B. The tutorial runtime inside the Studio page | Mount the runtime in place of the canvas, as the Code view is | No handover, and the only option that makes a round trip cheap. Loads Monaco and Pyodide into the Studio and puts the tutorial's full-page layout, pop-outs and print view inside the Studio's own |
| C. Build-time tutorials for the built-in examples | A script writes `_data/tutorials/*.yml` from each example | No runtime changes, but it never works for a design the student drew |

The user first asked whether B could support round-trip engineering (code inferred back into the Behavior model). A review found that behavior could round-trip if handlers follow a fixed idiom, which tilted the choice toward B. The user then chose **A without round-trip engineering**. C remains useful inside A as a test fixture: every example design is generated and run in the verification.

## Design

### 1. Opening it

- **Entry.** The Code view's header gains **Write and run in Python** *(author's call: the Code view is where the design already reads as code; the action is about the whole design, so it does not depend on the element shown)*. It opens the new page in a new tab with `?dark=0|1` from the Studio's theme.
- **When it is offered.** Only for a design the engine accepts for a run (`validateArchitecture(model, { forRun: true })` reports no errors). Otherwise the button is disabled with a visible reason, such as "Fix the model problems before writing and running it."
- **Handover.** The page at `/SEBook/tools/architecture-studio-run` announces it is ready to its opener, receives the design document by `postMessage` (same origin only), and keeps it for a reload in `sessionStorage` and `window.name`, cleared after use, exactly as `uml-python-workspace.html` does *(author's call)*. Only the design document and its name travel; the page generates everything itself.
- **Opened directly or after the payload is gone**, the page says so and links back to the Studio.

### 2. The generated tutorial

The generator is a pure module under `js/architecture-studio/` (no DOM), so it can be unit-tested and reused. It builds the `TutorialCode` config from the design and the engine's results. The page module only hosts it.

**Files**, all under `/tutorial/`:

| File | Editable | Content |
| --- | --- | --- |
| One file per component type (`decoder.py`, named as in the Code view's Files) | Yes | The class as the Code view prints it, with each input method a stub (section 3) |
| `events.py` | No | One dataclass per event type, with the request class and the request identity the platform needs |
| `system.py`, assembly and customized connector type files | No | The wiring and classes, as the Code view prints them, with imports |
| `studio_framework.py` | No | The existing framework file, unchanged |
| `studio_platform.py` | No | The runnable platform of section 4 |
| `expected_results.json` | No | The simulator's results for the design's experiment (section 5) |
| `main.py` | No | Builds the system on the platform, runs the experiment, prints the results and the comparison. The Run button runs it |

The Code view's printers gain a whole-program mode that writes these files with their imports (the Code view spec anticipated "a whole-program printer is an addition, not a new model").

**Steps** *(author's call)*: one step per component type that has handlers, in the order of the design, each with its own file and the checks of its handlers; then a final step **Run the system**, whose checks compare the run with the simulator. Every step's instructions are generated HTML: what the component's ports and states are, its handlers as a checklist of specifications, and, on the first step, a short explanation of the idiom of section 3 with one example. The overall instruction is the user's: fill in all the behaviors the design needs.

**Settings** *(author's call)*: backend `pyodide`, `requireTests` true (a step's Next unlocks when its checks pass), the debugger on as in the precedent, the linter on, the quiz off. The instructor solution (section 5) is shown only in instructor mode.

### 3. What the student writes

A stub keeps its method signature, states its specification in a comment derived from the design, and raises:

```python
async def on_decode(self, frame: Frame) -> None:
    # In READY with a Priority request: works 820 ms, sends on decoded, moves to BUSY.
    # Otherwise: works 820 ms; 70 %: sends on decoded; 30 %: sends on retry and starts timer recheck in 500 ms.
    raise NotImplementedError("Decoder.on_decode is not written yet")
```

The student replaces the body with the whole handler: guards on state and request class in the engine's trying order, the processing time, the sends, the state change and the timers. Several handlers of one input stay branches of one method, as in the Code view. The Python framework's `Component` gains a small vocabulary *(author's call; the names may change in the plan, the roles may not)*. Only the Python framework gains it, since only Python runs; the other three frameworks, the Code view's printed classes and the existing contract tests stay as they are, and the file table's "unchanged" means unchanged apart from these members:

- `await self.work(820)`: the processing time of an outcome, on the simulated clock.
- `match self.pick(0.7, 0.3):` with `case 0:` and `case 1:`: a weighted choice among outcomes, drawn by the platform. A handler with one outcome draws nothing, as the engine does.
- `await self.decoded.send(frame)`: a send on an output, as the Code view already prints it.
- `self.state = DecoderState.BUSY`: a state change.
- `self.after(500, self.on_recheck)`: a timer that delivers to an input.

What happens to an event that no handler matches follows the engine, and the generated specification comment says what that is.

### 4. The runnable platform

`studio_platform.py` writes out what the framework only names: `Platform`, `Host`, `Clock` and `Restart`, plus a workload driver and metrics. It runs entirely on a **simulated clock**: `work`, timers, transfer delays and the Clock's `after` and `timeout` advance simulated time, never wall time, so a run of the whole experiment finishes in seconds and repeats for the same seed.

**Modeled in this version**: the experiment's horizon, runs and seed; workloads with their arrival processes and request classes; one handler at a time per component with its host's waiting places (`queue=`) and rejections when full; every framework connector and built-in routing policy; states and timers; a host's shared processor lanes (`slots`), which every component on that host shares as in the engine; network latency and transfer time from the design's network links and event sizes *(author's call for these)*; and failures and repairs, below *(user)*.

**Failures and repairs** are modeled probabilistically in the framework's own classes, configured by parameters, as the engine models them (`simulator.ts`, `contracts.ts`) *(user: "accurately model component failures and repairs using probabilistic behavior in the component superclasses, configured by the component parameter, and the host also")*:

- **A component** takes `mttf_ms` (absent: it never crashes) and `startup_ms` (absent: 0) as parameters of the framework's `Component`, passed at its creation, such as `Worker(mttf_ms=20_000, startup_ms=1_000)`. Each time it begins serving, it draws an exponential serving time of mean `mttf_ms` from its own seeded random stream; when that time ends it crashes, stops the job it was serving, and stays unavailable until it is restarted. A restart (by a watchdog through the platform's `Restart`, which returns the startup time) makes it serve again after `startup_ms`.
- **A host** takes `mttf_ms` and `mttr_ms` (absent: it never fails) as parameters of the framework's `Host`, given where the platform declares the design's hosts. It alternates between up and down with exponential times of those means. When it fails, every component on it stops; when it is repaired, they start again, each after its startup time.
- Only the Python framework gains these parameters, like the handler vocabulary. The Code view keeps printing them as the comment it prints today (`# mean time to failure 20,000 ms, startup time 1,000 ms`), since the Code view states model assumptions as comments; the whole-program mode prints them as the arguments above *(author's call)*.
- With failures, restarts and repairs modeled, watchdog restarts are modeled too: the framework's `PingEchoWatchdog` and `HeartbeatWatchdog` already restart through the platform.

**Not modeled in this version**: energy, inline routing policies, and sweeps. Energy is not among the compared metrics. A design with an inline routing policy opens and runs with the policy as a stub that raises, like an unwritten handler, and gets no full-run comparison: the page says so, and its final step passes on the handler checks alone *(author's call)*. Sweeps are a Studio analysis, not part of an experiment run.

**An unwritten handler** stops the run at its first call with: "Decoder.on_decode is not written yet. Write it in decoder.py (step 2)." Any other exception stops the run with its traceback, as in any tutorial.

**Technical risk to settle first.** The framework uses `asyncio` (`Condition`, tasks). A simulated clock needs an event loop whose time jumps to the next scheduled action when every task is waiting, and it must run under Pyodide 0.27, whose default loop is the browser's. The contract tests already run the watchdogs on a manual clock. The plan starts with a spike that runs one example's wiring on such a loop in Pyodide.

**If the spike shows it cannot run as tutorial code is run today**, the tutorial runtime changes how it runs `main.py` and the checks for generated tutorials, for example by having the Pyodide worker drive the platform's own event loop to completion. This is opt-in per tutorial and leaves every existing Pyodide tutorial unchanged (Constraints). The handler idiom with `async def` and `await` does not change *(user)*.

### 5. Checks and the comparison

- **Per handler, exact.** For each handler and each of its alternatives, one check row, such as "on_decode in READY with a Priority request: works 820 ms, sends on decoded, moves to BUSY". A generated harness builds the component alone on a recording platform, sets its state, forces the alternative through `pick`, delivers one event and compares the recorded processing time, sends (in the design's order), state and timers with the specification. A failed check names what differed: "sent on retry; the specification sends on decoded."
- **Full run, within tolerance.** The page computes the simulator's results for the design's experiment with the engine (`analyzeArchitecture`, in a worker as the Studio does) and writes them to `expected_results.json`. `main.py` prints, per workload and per component, the Python run's numbers beside the simulator's: completed requests, throughput, mean latency, lost requests, each component's handled events, and, where something can fail, each component's availability, crashes and restarts. The final step's checks pass when every compared metric matches. *(Author's call: a metric matches when the Python estimate lies within the simulator's 95 % interval or within 10 % of its mean, whichever is wider; the tolerance is printed with the table.)*
- **Instructor solution.** Since a handler's code is determined by its specification, the generator also writes the reference solution of every handler. It is shown only in instructor mode and is what the verification runs.

### 6. Saving work

- The tutorial runtime autosaves under `tutorial-progress-<id>`. The id is `architecture-studio-run-` followed by a hash of what the generated code depends on: component types, their ports, states and handlers, event types, connector types and the wiring *(author's call)*. Moving a box, renaming the design, or changing the experiment does not change it.
- When the hash changes, the page looks for the student's most recent earlier tutorial of the same design name and carries over the file of every component type whose ports, states and handlers did not change; other files start from new stubs, and the page lists which files were carried over and which were regenerated. The earlier work stays saved under its earlier key *(author's call)*.
- New storage: the handover key in `sessionStorage` (and `window.name`). Both are listed on `/cookies/`, and the description of `tutorial-progress-<id>` mentions the generated tutorials.

### 7. Accessibility, theme and print

- The page has a skip link, one `h1`, a status region that announces loading, readiness and handover errors, and the tutorial runtime's own accessible workspace.
- The comparison table is a real table with headers; "matches", "differs" and "not compared" are words, not colors alone.
- The page follows the Studio's theme through `?dark=`, and prints in the light palette with the instructions, the student's files and the last results.

## Verification

- **Generator unit tests:** for every example design, the generated files, steps and checks; a renamed port renames its stub and its checks; a changed outcome changes the specification comment and the expected check.
- **Platform contract tests** in CPython, in the existing `check:architecture-studio-code` job: the simulated clock, queues and rejections, workloads, network delay, the unwritten-handler message.
- **Failure and repair tests:** over many seeded draws, a component's serving times until a crash and a host's up and down times have the configured means (within a statistical bound); a crashed component serves again only after a restart and its startup time; a failed host stops its components and restarts them on repair; a component without `mttf_ms` never crashes.
- **Existing Pyodide tutorials are unaffected:** the Pyodide worker's unit tests and the existing Pyodide tutorial browser tests pass unchanged; a test fails if a tutorial without the opt-in reaches the new run path.
- **Agreement with the simulator:** for every example design with the generated reference solution, including the availability examples with failures, repairs and watchdogs, the Python run matches the simulator within the tolerance on every compared metric (availability included). Designs with an inline routing policy are the only exception. This is the test that keeps the platform from drifting from the engine.
- **Checks catch wrong handlers:** for each example, mutated solutions (wrong output, wrong state, wrong time, wrong weight, missing branch) fail at least one per-handler check.
- **Browser tests** by role and accessible name: Write and run opens the page, the first step shows a stub, Run stops at the unwritten handler with its message, a correct handler passes its checks, the final step shows the comparison table; reload keeps the work.
- Accessibility checkpoints, the complete WCAG audit and the print audit on the new page; by eye in light and dark, at 320 px, and in print.

## Left to the builder

- Module and file names, the exact wording of instructions, specification comments, check rows and messages.
- How the simulated-clock event loop is built, within section 4 and the spike's result.
- The recording harness for per-handler checks, and how check rows map to the runtime's `tests`.
- How `main.py` formats the results and the comparison.
- Caching the simulator's results and the generated config during a session.
- Whether the Code view's whole-program mode shares code with its unit printers or wraps them.

## As built

Built 2026-12-05. The design above holds except for these deviations, each ruled during the build:

- **Python 3.12.** The platform needs tasks that start at once (`eager_start`) to order the events of one instant as the simulator does. The framework alone still runs on 3.11; `check:architecture-studio-code` now requires 3.12. Pyodide 0.27 and the CI job are already 3.12.
- **Time in whole microseconds**, not milliseconds. The network's sub-millisecond transfers need it to order events as the simulator does.
- **Path 1 of section 4.** The spike showed that the run works as tutorial code is run today: `main.py` drives its own simulated-clock loop nested inside Pyodide's. The runtime still gained four opt-in options, set only by the generated config, each with a test that a tutorial without it keeps the old path:
  - `syncFilesOnRun`: Run writes every editor file first, so a fresh edit is not run stale.
  - `testDetails`: a failed check shows its message (section 5's "names what differed").
  - `interruptibleRuns`: Stop interrupts the run and names the handler that was running, instead of restarting the worker.
  - `onRunComplete`: a callback after each Run, with which the page reads `comparison.json` and shows the comparison as an HTML table (section 7).
- **Handover storage.** The design stays in the tab's `sessionStorage` after use, so a reload can rebuild the tutorial (verification: "reload keeps the work"); `window.name` is cleared as soon as it is read. The page reads its `sessionStorage` copy only on a reload (the reader's, or the isolation reload, whose URL carries `sebook-coi`), since a tab opened with `window.open` starts with a copy of the opener's `sessionStorage`, which may hold an older design. Carry-over (section 6) needs each earlier tutorial's design name and per-type signatures, which `tutorial-progress-<id>` cannot hold, so a new `localStorage` key, `architecture-studio-run-designs`, keeps the 20 most recent. Both are on `/cookies/`.
- **Restarts are shown, not compared.** The simulator has no plain restart count; crashes are compared with the simulator's failures, host-caused ones included on both sides.
- **Sampled telemetry is not modeled.** A design that routes by sampled telemetry gets no comparison, with that reason, like an inline routing policy. Live and blind telemetry, capacity-aware load, route via-hosts, and policy feedback are modeled.
- **The Code view prints a dispatch connection's own weight** in all four languages. It printed only the routing attachment's weight before. No example design was affected.
- **The Python framework's classes gained platform-facing members** besides the handler vocabulary and life-cycle parameters, such as `admission_order`, `next_admission`, `queued`, `hears_settled`, `reset`, and the class `Observed` beside `RoutingPolicy`. They show in the Code view's Python framework blocks. The other three frameworks are unchanged.
- **Inline routing policy.** The run stops at the policy's stub with its own message, and the final step's checks are all the design's handler checks.
- **The final step checks every handler again.** Every step lists every type file, so a handler can change after its own step passed. The final step's checks are all the design's handler checks, then the full-run comparison, so a handler that breaks its specification cannot pass on a run within tolerance.
- **Steps** are titled *Write {Class}* without a number, since the runtime numbers steps.
- **Tutorial id.** The fingerprint covers types, instances, connections, connector types and instances, assemblies, style claims, and tactics. Workloads and hosts are left out, since only comments and read-only files depend on them.

## Sources

- `docs/superpowers/specs/2026-12-02-architecture-studio-code-skeleton-design.md`, sections 4–8: the framework, the idioms, the code model, and what was prepared for running.
- `docs/architecture-studio.md`: connector semantics and the simulator's measures.
- `uml-python-workspace.html`: the precedent for a tutorial generated in the browser.
- `.agents/skills/tutorial-authoring/SKILL.md`: the runtime's config, tests, autosave and print.
