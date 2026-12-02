# Architecture Studio Usability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the method of modeling, evaluating, analyzing, and improving an architecture visible in the Studio's editor, without changing what a simulation computes.

**Architecture:** New behavior is split into pure modules (model and result in, plain data out, unit-tested in Node) and thin DOM modules that render that data. Existing projection, command, and surface modules gain small extension points (palette groups, node stereotypes and annotations, a link attribute). The simulator gains measurements only.

**Tech Stack:** ES modules in `js/architecture-studio/` (no framework), TypeScript engine bundled by esbuild into `analysis.mjs`, CSS modules under `css/`, Node's test runner for units, Playwright for the browser.

**Spec:** `docs/superpowers/specs/2026-12-01-architecture-studio-usability-design.md`

## Global Constraints

- Work in the worktree `.claude/worktrees/studio-usability` on branch `feature/architecture-studio-usability`. No commits until the user asks; replace every "commit" step with the checkpoint commands below.
- The version 1 document, the DSL grammar, and every simulated event stay as they are. After editing a `.ts` file run `npm run build:architecture-studio` and `npm run check:architecture-studio`.
- No new browser storage. New view state (overlays, baseline, disclosure state, draw type) lives in module variables.
- WCAG 2.2 AA in light, dark, and print. Native controls. Color never the only signal: every state has a word. Targets at least 24 by 24 CSS pixels. No horizontal scroll at 320 px.
- Text at paragraph size: inherit, or `em` no smaller than `0.9em` for secondary text and `0.85em` for short labels. Never `rem`.
- Presentation only in CSS modules, using the `--studio-*` custom properties so `html.dark-mode` follows. New colors get a dark value and an `@media print` check.
- Keep existing `data-studio-*` hooks and accessible names unless a task below renames them.
- Tests select by role and accessible name, wait on conditions, and assert spec values only.
- Checkpoint after every task: `LANG=en_US.UTF-8 node --test scripts/tests/architecture-studio-*.test.js` and `JEKYLL_PORT=4630 npx playwright test --project=chromium tests/architecture-studio*.spec.js --reporter=line` (the overlay server on 4630 serves the worktree).

## Review Focus

1. A result with nothing measured (zero arrivals, zero eligible, a host with no utilization sample, a component that never ran). The summary must print "Unavailable" or an explanatory sentence, never `NaN`, and still render. Pinned in Tasks 5 and 6.
2. Designs with nested assemblies and tactic-made replicas. Findings and the time table must name the authored element and add replicas together. Pinned in Task 5.
3. A 320 px viewport. The design path, grouped palette, and summary must reflow with no horizontal scroll. Pinned in Tasks 2, 3, and 6.
4. Replacing the design (New design, Load example, Open JSON, Undo across a run) while a baseline or the Results overlay is held. Both must clear rather than describe another design. Pinned in Tasks 6 and 9.
5. A conversion the new type cannot hold, attempted from the keyboard. The refusal must leave the document unchanged, name the limit, and keep focus on the field. Pinned in Task 8.

---

## File map

| File | Responsibility |
| --- | --- |
| `js/architecture-studio/design-path.mjs` (new) | Step states and next action from model, issues, run state |
| `js/architecture-studio/editor-guide.mjs` (new) | Renders the design path strip and the start card |
| `js/architecture-studio/workload-summary.mjs` (new) | Rate, interval, card line, scenario sentence |
| `js/architecture-studio/result-findings.mjs` (new) | Outcome, time table rows, findings, baseline comparison |
| `js/architecture-studio/editor-results-summary.mjs` (new) | Renders the result summary |
| `js/architecture-studio/connector-catalog.mjs` (new) | Catalog, placement, event adaptation, choices, conversion |
| `js/architecture-studio/diagram-overlays.mjs` (new) | Overlay state and per-node annotation rows |
| `js/architecture-studio/style-guidance.mjs` (new) | Rule sentences, qualities, role suggestion, role labels, status |
| `js/architecture-studio/tactic-catalog.mjs` (new) | Catalog cards, tactics for a selection, prefill, applied tags |
| `js/architecture-studio/component-kinds.mjs` (new) | Component starting points |
| `css/architecture-studio-guide.css` (new) | Design path, start card, palette groups, overlay control and rows |
| `css/architecture-studio-results.css` (new) | Summary cards, bars, findings, measurement disclosure |
| `tests/helpers/architecture-studio.js` (new) | `openStudio`, `newDesign`, `loadExample`, `showAllMeasurements` |

---

### Task 1: Engine measurements

**Files:**
- Modify: `js/architecture-studio/contracts.ts`, `simulator.ts`, `connector-buffer.ts`; regenerate `analysis.mjs`
- Modify: `js/architecture-studio/editor-results.mjs` (three added tables)
- Test: `scripts/tests/architecture-studio-measurements.test.js` (new)

**Interfaces:**
- Produces, on `AnalysisResult.simulated`:
  - `instances[i].waiting: ObservedDuration` (admission to service start, jobs that started)
  - `instances[i].rejectedBy: { queueFull: number; hostDown: number; noHandler: number }` (sums to `rejected`)
  - `connectors: { id: string; delivered: number; dropped: number; transit?: ObservedDuration }[]`, one per named connector occurrence, `id` is its scoped reference; `transit` (offer to delivery) only for pipe, message queue, and competing-consumer queue

- [ ] **Step 1: Write the failing tests.** One model helper builds a type `Work` (`take` in, `done` out, one outcome of the given duration) on one host.

```js
test('the second of two simultaneous requests waits for the first on one lane', ...)
// two once-workloads at 0 ms into worker.take, 10 ms service, 1 lane, queue 4, 1 replication, horizon 100
// worker.waiting: n 2, minMs 0, maxMs 10, meanMs 5; worker.execution.meanMs 10

test('rejections are counted by cause and add up to the total', ...)
// queue 0 with two simultaneous arrivals -> rejectedBy { queueFull: 1, hostDown: 0, noHandler: 0 }, rejected 1
// only handler guarded by requestClass 'vip', workload without a class -> rejectedBy.noHandler 1
// host mttfMs 1e-6, mttrMs 1e9, arrival at 5 ms -> rejectedBy.hostDown 1

test('a message queue reports deliveries, time in the connector and drops', ...)
// source emits at 0 and 1 ms into a message-queue connector with delay 5 ms; consumer queue 4, 0 ms service
// capacity 1: delivered 2, dropped 0, transit { n 2, minMs 5, maxMs 9, meanMs 7 }
// capacity 0: delivered 1, dropped 1, transit { n 1, meanMs 5 }

test('a broadcast connector counts deliveries and has no transit time', ...)
// one sender, two receivers, one event: delivered 2, dropped 0, transit undefined
```

- [ ] **Step 2: Run** `node --test scripts/tests/architecture-studio-measurements.test.js`. Expected: FAIL, `waiting` undefined.
- [ ] **Step 3: Implement.** `Job` gains `admittedAtMs`. `Measurements.instances` gains `waiting` and `rejectedBy`; `reject()` takes a cause. `Measurements.connectors` is keyed by `connector.reference`, counted in `deliverConnector` and `rejectConnector` (both gain the connector argument). `ConnectorBuffer` stamps each offer through a new `now()` operation and reports `delivered(envelope, waitedMs)`.
- [ ] **Step 4: Rebuild and run** the new file plus `scripts/tests/architecture-studio-simulator.test.js`. Expected: PASS, and no existing oracle changes.
- [ ] **Step 5: Add tables** inside the simulated section of `editor-results.mjs`: `Simulated instance waiting` (Instance, Jobs started, then the six duration columns), `Rejected arrivals by cause` (Instance, Queue full, Host down, No matching handler), `Simulated connectors` (Connector, Delivered, Dropped, Mean time in connector (ms)); the last only when `connectors` is non-empty.
- [ ] **Step 6: Checkpoint.**

### Task 2: Design path and start card

**Files:**
- Create: `js/architecture-studio/design-path.mjs`, `js/architecture-studio/editor-guide.mjs`, `css/architecture-studio-guide.css`
- Modify: `_includes/architecture-studio.html`, `_includes/head.html`, `js/architecture-studio/editor.mjs`, `js/architecture-studio/diagram-editor.mjs`
- Test: `scripts/tests/architecture-studio-design-path.test.js`, `tests/architecture-studio-guide.spec.js`, `tests/helpers/architecture-studio.js`

**Interfaces:**
- Produces `designPath(model, { issues, run }) -> { steps, next }` where `run` is `'none' | 'current' | 'stale'`, `next` is a step id, and each step is `{ id, label, state, status, advice, action }`. Ids in order: `components, connectors, behavior, deployment, workload, simulate, improve`. States: `todo, attention, defaults, done, locked, open`. `action` is `{ label, kind: 'add' | 'view' | 'locate' | 'run', view?, tool?, target? }`.
- Produces `isStarterBehavior(type)` and `isStarterHost(host)` (exported for Task 12).
- Produces on the diagram editor: `addTool(viewKey, toolId)`, which opens the view and adds the tool as a palette click would.
- Produces `mountStudioGuide(root, host) -> update({ model, issues, run, emptyCanvas })` with `host = { act(action), openProject() }`.

State rules:
- `components`: `todo` with no instance and no assembly, else `done`.
- `connectors`: `done` with fewer than two members or at least one connection or attachment; `attention` when an issue path starts with `connections` or `connectorInstances`; else `todo`.
- `behavior`: `attention` when an issue has `missingHandler`; `defaults` when a type in use satisfies `isStarterBehavior` (ports `receive` and `send` of `Event`, one handler, one outcome of 10 ms emitting `send`); else `done`; `todo` while there is no component.
- `deployment`: `attention` when an issue has `networkRoute` or its path starts with `hosts` or `networkLinks`; `defaults` when there is exactly one host and it satisfies `isStarterHost` (1 lane, no failure, 0 W); else `done`; `todo` while there is no host.
- `workload`: `todo` with none; `attention` when an issue path starts with `workloads` or `experiment`; else `done`.
- `simulate`: `done` when `run` is `current`, `attention` when `stale`, else `todo`.
- `improve`: `locked` when `run` is `none`, else `open`.
- `next`: the first step in order that is `todo` or `attention`; otherwise the first `defaults` step; otherwise `improve`.

Copy:
- State words: Not started, Needs attention, Uses defaults, Done, After the first run, Open.
- Step button name: `{Label}: {state word}, {status}`; status examples `8 components of 5 types`, `10 connectors`, `1 workload`, `Results are current`.
- Advice and action per step and state are in `design-path.mjs` as one table. The fixed ones: components todo "Start with the runtime components of your system. Each component is an instance of a component type." (*Add component*); workload todo "No workload yet. A workload says how the system is used and what response you need." (*Add workload*); simulate todo "Run the workloads against this design." and stale "The design changed after the last run." (*Run simulation*); behavior defaults "{Types} still use the starter behavior: 10 ms of processing, then one event out. Set the processing times your design assumes." (*Open {Type} behavior*); deployment defaults "Every component runs on one automatic host with a single processing lane. Add hosts and lanes to model your hardware." (*Open Deployment*); improve open "Read the risks in Results, change one thing, and compare with your baseline." (*Open styles and tactics*).

Markup: `nav.studio-guide[data-studio-guide][aria-label="Design path"]` holding `details[open] > summary "Design path"`, an `ol` of step buttons (`data-studio-guide-step`, the next one `aria-current="step"`), a paragraph for the advice, and one action button `data-studio-guide-action`. The start card is `div.studio-start-card[data-studio-start]` inside `.studio-diagram-board` and outside the `Diagram canvas` region: heading "Start your architecture", buttons *Add first component* and *Open an example*, link *Watch the tutorial*.

- [ ] **Step 1: Unit tests** in `architecture-studio-design-path.test.js`:

```js
test('a blank design starts at Components and locks Improve', ...)      // next 'components'; improve.state 'locked'
test('one starter component is runnable but marks Behavior and Deployment as defaults', ...)
// after diagramAdd(blank, topology, 'component'): components done, connectors done, behavior defaults, deployment defaults, next 'workload'
test('a workload makes Simulate next, and a current run moves next to the first defaults step', ...)   // next 'simulate', then 'behavior'
test('the relay example with current results points at Improve', ...)  // every model step done, next 'improve'
test('a connected input without a handler needs attention at Behavior and locates the port', ...)
test('a stale run needs attention at Simulate', ...)
```

- [ ] **Step 2: Run to fail**, implement `design-path.mjs`, run to pass.
- [ ] **Step 3: Browser tests** in `tests/architecture-studio-guide.spec.js`:

```js
test('the design path takes a blank design to its first result in three actions', ...)
// New design -> start card visible, canvas has 0 buttons -> 'Add first component'
// -> step button /^Workload: Not started/ has aria-current 'step' -> action 'Add workload' -> action 'Run simulation'
// -> region 'Workload outcomes' contains '8 of 8 observed'; step /^Behavior: Uses defaults/ is current
test('a step opens its view and the path can be collapsed', ...)
test('the design path reflows at 320 px without horizontal scroll', ...)   // documentElement.scrollWidth <= clientWidth
```

- [ ] **Step 4: Implement** `editor-guide.mjs`, the markup, the stylesheet (add its `<link>` to `head.html` after `architecture-studio-hints.css`), `addTool`, and the `editor.mjs` wiring (`run` is `current` after a result, `stale` once `clearResults(true)` runs, `none` after `resetProject`).
- [ ] **Step 5: Checkpoint**, with `A11Y_INTERACTIVE_CHECKS=1 A11Y_INTERACTIVE_FEATURES=architecture-studio` for the new spec.

### Task 3: Grouped palette

**Files:**
- Modify: `js/architecture-studio/diagram-projection.mjs`, `diagram-surface.mjs`, `diagram-editor.mjs`, `css/architecture-studio-guide.css`
- Test: `scripts/tests/architecture-studio-diagram.test.js`, `tests/architecture-studio-guide.spec.js`

**Interfaces:**
- Produces: palette tools may carry `group: string`. The Architecture palette uses `New`, `Reuse a type`, `Connectors`, and in an assembly `Public ports`. `renderPalette` wraps each run of equal groups in `div.studio-palette-group[role="group"][aria-label]` with a visible label.

- [ ] **Step 1: Tests.** Unit: the relay topology palette has `component` in `New` and `type:Decoder` in `Reuse a type`. Browser: `getByRole('group', { name: 'Reuse a type' })` contains button `Add Decoder`; the palette at 320 px keeps every tool reachable behind the *Add elements* toggle.
- [ ] **Step 2: Implement.** `focusPaletteTool` must find the first tool button, not `palette.firstElementChild`.
- [ ] **Step 3: Checkpoint.**

### Task 4: Workloads as scenarios

**Files:**
- Create: `js/architecture-studio/workload-summary.mjs`
- Modify: `diagram-projection.mjs` (`workload`), `diagram-surface-markup.mjs`, `diagram-properties-workload.mjs`, `diagram-commands.mjs`, `diagram-issues.mjs`, `editor-hints.mjs`, `css/architecture-studio-uml.css`
- Test: `scripts/tests/architecture-studio-workload-summary.test.js`, `tests/architecture-studio-workload-scenario.spec.js`; update the specs that use the old labels

**Interfaces:**
- Produces `ratePerSecond(intervalMs) -> number | null`, `intervalFromRate(perSecond) -> number | null`, `arrivalLine(workload) -> string`, `workloadSentence(workload, eventOf) -> string` where `eventOf(address)` returns the event type or `undefined`.

Copy:
- `arrivalLine`: `one request at 0 ms`; `every 250 ms (4 requests/s)`; `at random, about every 250 ms (4 requests/s)`.
- `workloadSentence`: "One Frame arrives at receiver.receive at 0 ms. It must reach archive.written within 1,200 ms." / "One Frame arrives at receiver.receive every 250 ms (4 per second). Each must reach archive.written within 1,200 ms." / "Frames arrive at receiver.receive at random, on average every 250 ms (4 per second). Each must reach archive.written within 1,200 ms." A window adds " Arrivals start at 100 ms and stop before 900 ms." A class adds " Requests carry the class stage."
- Card: stereotype `«workload»`, detail `{arrivalLine} · within {deadline} ms`. Handles: `Arrives at`, `Completes at`, `Also check`. Edge labels: `Arrives`, `Completes`. Palette tool: `Workload`. Experiment card detail: `23,000 ms simulated · 8 runs`.
- Form: fieldsets `Stimulus`, `Artifact`, `Response`, `Response measure`. Fields: `Workload ID`; `Arrival pattern` with options `Single event`, `Periodic (steady rate)`, `Stochastic (random arrivals)` over the unchanged values; `Rate (requests/s)` and `Interval (ms)` linked and hidden for a single event; `Arrives at`; `Completes at`; `Completion deadline (ms)`. Disclosure `Arrival window and request class` holds `Start time (ms)`, `Stop before (ms)`, `Request class`. The sentence is `p[data-studio-scenario-sentence]` above the fieldsets and follows the fields as they change. Below it: "Source and environment belong to the scenario record." with button *Open Architecture review*.
- Experiment help lines: "Simulated time: how long the modeled system runs.", "Runs: independent repetitions; more runs narrow the estimates.", "Seed: the same seed repeats the same random arrivals."

Context wiring: the Workloads projection adds one read-only edge per connection and one per sender-receiver pair of each connector (kind `context`, `readOnly`, empty label, `presentation: 'context'`) and takes member columns from `setTopologyColumns` shifted by one. No connector boxes are drawn there.

- [ ] **Step 1: Unit tests** for the four functions with the copy above, plus `ratePerSecond(0) === null`, `intervalFromRate(4) === 250`, and a round trip for 3 requests/s within 1e-9.
- [ ] **Step 2: Projection unit test** in `architecture-studio-diagram.test.js`: the relay Workloads snapshot has 10 `context` edges, its `workload:contact` node detail is `every 250 ms (4 requests/s) · within 1,200 ms`, and `receiver` is in a lower column than `decoder1`.
- [ ] **Step 3: Browser tests:**

```js
test('a workload is defined as a scenario by rate, artifact, response and response measure', ...)
// Workloads -> 'Add Workload' -> pattern 'Periodic (steady rate)' -> 'Rate (requests/s)' 4
// -> 'Interval (ms)' has value 250 -> sentence contains 'every 250 ms (4 per second)'
// -> reload -> card contains 'every 250 ms (4 requests/s)'
test('typing an interval updates the rate and a single event hides both', ...)
test('the Workloads view shows the path from the entry port to the completion port', ...)
```

- [ ] **Step 4: Implement**, then update existing specs: `Arrival stream` to `Workload`, `Inject at input` to `Arrives at`, `Observe output` to `Completes at`, `Arrival schedule` to `Arrival pattern`, `Arrival timing and request class` to `Arrival window and request class`, and the advisory text in `diagram-issues.mjs`.
- [ ] **Step 5: Checkpoint.**

### Task 5: Findings

**Files:**
- Create: `js/architecture-studio/result-findings.mjs`
- Test: `scripts/tests/architecture-studio-findings.test.js`

**Interfaces:**
- Consumes Task 1's measurements.
- Produces:
  - `workloadOutcome(simulated, definition) -> { id, level: 'met' | 'missed' | 'unknown', headline, onTimeShare, latency: { typicalMs, withinMs, worstMs, deadlineMs }, offeredPerSecond, completedPerSecond }` (`withinMs` is the 95th percentile)
  - `timeRows(result, inspection) -> { kind: 'component' | 'connector' | 'link', id, completed, waitingMs, processingMs, rejected, rejectedBy, replicas }[]`, sorted by `waitingMs` descending; `id` is the authored reference and replicas of one component are added together with `replicas` counting them
  - `hostRows(result) -> { id, utilization, availability }[]`
  - `resultFindings(model, inspection, result) -> { id, kind: 'risk' | 'sensitivity' | 'nonrisk' | 'note', text, why, target?, remedy? }[]`, risks first; `target` is a diagram location; `remedy` is `{ label, kind: 'tactic' | 'property', tactic?, target? }`
  - `baselineDeltas(current, baseline) -> { id, onTimeShare, typicalMs, withinMs, completedPerSecond }[]` for workload ids in both, each value `{ before, after }`

Headlines: "All 640 requests finished within 1,200 ms." (one request: "The request finished within 5 ms.") / "228 of 640 requests missed the 1,200 ms deadline (64% on time)." / "No request had its full deadline window. Lengthen the simulated time." / "No request arrived during the run."

Finding rules, in rank order (revised for soundness: a utilization threshold alone is never a risk, because with deterministic arrivals and service nothing queues below 100%).

A *risk* is an observed violation of a response measure or an observed loss. A *sensitivity point* is a property on which a response depends with little headroom. A *nonrisk* is a response measure met, stated with the workload and run count it was tested under.

1. `deadline-missed` (risk), per workload with late requests.
2. `overload` (risk), per host whose offered load reaches its capacity and per component whose offered load reaches 1. Offered load of a component is its arrivals per second (`admitted + rejected`, over runs times simulated seconds) times its mean `occupied` time; of a host, the sum over its components of arrivals per second times mean `execution` time, divided by lanes. Text: "Work arrives at decoder1 faster than it can finish it (offered load 131% of capacity). Its queue grows for as long as this load lasts, so latency has no steady value." Source of the rule: the stability condition of a queue, utilization below 1.
3. `queue-full` (risk), per component with `rejectedBy.queueFull > 0`; remedy tactic `increase-waiting-capacity`.
4. `connector-dropped` (risk), per connector with `dropped > 0`; remedy property on the connector.
5. `host-down` (risk), per component with `rejectedBy.hostDown > 0`, and `host-downtime` per host with observed availability below 1.
6. `no-handler` (risk), per component with `rejectedBy.noHandler > 0`.
7. `unrouted` (risk) when `rejectedDispatches > 0`.
8. `unreachable` (risk) per entry of `result.unreachableOutputs`.
9. `longest-wait` (sensitivity; risk when any workload missed its deadline), for the `timeRows` row with the largest positive waiting. It names the cause from the measurements: "Requests wait 590 ms on average at decoder1 before processing starts. decoder1 is occupied 97% of the time (processing 40%, blocked or handing off 57%)" when the component's occupancy is at least 0.5, otherwise "…Its host Compute has all 4 lanes busy 97% of the time."
10. `little-headroom` (sensitivity), per host with utilization at least 0.5 and per component with occupancy at least 0.5 that is not already under rule 2: "Compute is busy 71% of the time. It saturates when arrivals grow by a factor of 1.41." (factor = 1 / utilization, from the utilization law). When any workload has stochastic arrivals the sentence adds: "With random arrivals, waiting already grows roughly with u/(1-u) as load rises." Remedies: tactic `replicate-and-distribute` on its busiest component, and property `Processing lanes`.
11. `link-busy` (sensitivity) per network link with utilization at least 0.5, same wording as rule 10.
12. `met-with-headroom` (nonrisk) per workload with level `met`: "contact met its deadline in all 8 runs: the slowest request took 851 ms of 1,200 ms, under every 250 ms (4 requests/s). This holds for the tested workload."
13. `single-request` (note) when every workload is a single event.

Every finding's `why` is one sentence of mechanism. No finding claims more than the run shows: findings from fewer than two runs or from a stochastic run say "estimate from {n} runs".

- [ ] **Step 1: Tests.** Each rule gets one model that triggers it and the relay example that does not. Plus:

```js
test('the relay example reports Compute as a sensitivity point and its deadline as a nonrisk', ...)
// analyzeArchitecture(relay): finding 'little-headroom' for host:Compute with kind 'sensitivity' (71% busy, factor 1.41); 'met-with-headroom' for contact; no risk
test('a deterministic host at 90% utilization with no waiting is a sensitivity point and not a risk', ...)
// periodic every 10 ms, 9 ms service, 1 lane: waiting 0, no risk finding, 'little-headroom' with factor 1.11
test('arrivals faster than service are reported as overload with the offered load', ...)
// periodic every 8 ms, 10 ms service, 1 lane, queue 10000: 'overload' on the component with offered load 1.25
test('replicas made by a tactic are added onto the component they copy', ...)
// relay + replicate-and-distribute of decoder1 by two replicas -> one row 'decoder1' with replicas 3
test('a nested occurrence is named by its authored path and targeted at its top-level assembly', ...)   // 'nested' example
test('a run with no arrivals and no utilization sample yields sentences and nulls, never NaN', ...)
// horizon shorter than the first arrival: headline 'No request arrived during the run.'; every numeric field null or finite
```

- [ ] **Step 2: Run to fail, implement, run to pass.**
- [ ] **Step 3: Checkpoint.**

### Task 6: Result summary

**Files:**
- Create: `js/architecture-studio/editor-results-summary.mjs`, `css/architecture-studio-results.css`
- Modify: `js/architecture-studio/editor-results.mjs`, `editor.mjs`, `editor-comparison.mjs`, `_includes/head.html`
- Test: `tests/architecture-studio-results-summary.spec.js`; update every spec that reads a measurement table

**Interfaces:**
- Consumes Task 5.
- Produces `renderResultSummary(result, context) -> HTMLElement[]`. `context` adds `inspection`, `model`, `baseline`, `keepBaseline()`, `clearBaseline()`, `showOnDiagram(target)`, `applyRemedy(remedy)` to the existing fields.
- Produces `showAllMeasurements(studio)` in the test helper: opens the disclosure when it is closed.
- `editor-comparison.mjs` exports `capture(model)` so that *Keep as baseline* and *Capture open design* hold the same design.

Layout of Results, top to bottom: `Workload outcomes` (region name and *View execution* kept; each card gains the headline, a latency bar with `role="img"` and a text label, and, with a baseline, a `Compared with baseline` list); buttons *Keep as baseline* and *Clear baseline*; `Run checks` (existing); `Where the time goes` (a table of `timeRows` and a table of `hostRows` with a text percentage beside each bar); `Risks and nonrisks` (a list; each item starts with its kind as a word: Risk, Sensitivity point, Nonrisk, Note; buttons *Show on diagram* and the remedy label); `Limits of the evidence` (two sentences); `Execution sequences` (existing, open); `details[data-studio-all-measurements] > summary "All measurements"` holding the overview list and every existing table; the trace disclosure. The disclosure's open state survives a rerun within the page.

- [ ] **Step 1: Browser tests:**

```js
test('results open with the outcome, the time table and ranked findings', ...)
// relay -> Run -> 'Workload outcomes' contains 'All 640 requests finished within 1,200 ms.'
// table 'Where the time goes' row decoder1 has mean processing 820; list 'Risks and nonrisks' has an item starting 'Sensitivity point' naming Compute
// table 'Observed workload latency' is hidden until 'All measurements' is opened
test('a finding selects its element on the diagram and opens the matching tactic', ...)
test('a kept baseline shows before and after for the same workload and clears with a new design', ...)
// keep baseline -> set decoder duration 400 -> run -> 'Compared with baseline' contains '851 ms' and the new value
// Load example -> run -> no 'Compared with baseline'
test('a run with no arrivals explains itself', ...)      // 'No request arrived during the run.' and no 'NaN' anywhere in Results
test('the summary reflows at 320 px without horizontal scroll', ...)
```

- [ ] **Step 2: Implement.** Print must show the summary and the measurements: add `@media print` rules that open the disclosure's content.
- [ ] **Step 3: Update existing specs** to call `showAllMeasurements(studio)` after each run that reads a table or the overview list.
- [ ] **Step 4: Checkpoint** with the accessibility flags.

### Task 7: Connector catalog

**Files:**
- Create: `js/architecture-studio/connector-catalog.mjs`
- Modify: `diagram-projection.mjs`, `diagram-commands.mjs`, `diagram-connectors.mjs`, `diagram-attachment.mjs`, `diagram-surface.mjs` (palette notation for `connector-kind`)
- Test: `scripts/tests/architecture-studio-connector-catalog.test.js`, `tests/architecture-studio-connector-types.spec.js`

**Interfaces:**
- Produces:
  - `typedConnectorKinds`: `pipe, message-queue, competing-queue, publish-subscribe, broadcast, call-return, correlated-join`, with labels Pipe, Message queue, Competing consumers, Publish–subscribe, Broadcast, Call–return, Join and base type names `Pipe, MessageQueue, CompetingQueue, PublishSubscribe, Broadcast, CallReturn, Join`
  - `connectorTypeFor(model, kind, event) -> ConnectorType`: finds a library type of that kind whose non-reply roles carry `event`, or creates one named `{event}{Base}` (`{Base}` when the event is `Event`), unique within the library
  - `placeCatalogConnector(model, scope, kind) -> { select }`
  - `adaptConnectorEvent(model, instance, role, event) -> role`: when the instance has no attachment in the role's phase, switches it to `connectorTypeFor(model, kind, event)` and removes the placeholder type it left if that type is unused and still equal to the catalog default; otherwise returns the role unchanged
- Palette: tools `connector-kind:{kind}` in group `Connectors`, before the library connector types. Tool names: *Add Pipe*, and so on.

- [ ] **Step 1: Unit tests:**

```js
test('placing Pipe on a design without connector types creates the type and an unattached instance', ...)
test('the first attachment gives the connector the port type and leaves no placeholder type', ...)
// relay: place pipe, attach receiver.dispatch -> instance type 'FramePipe', roles carry Frame, no type 'Pipe'
test('a second pipe for another event gets its own type and the first keeps its attachments', ...)
test('a shared type is copied rather than retyped', ...)
test('a port that mismatches an already attached phase is still rejected with both event types', ...)
```

- [ ] **Step 2: Browser test:** from the relay example, *Add Publish–subscribe*, attach `forwarder.alert` to its input role and `alerts.notify` to its output role from the keyboard, run, and see `alerts` deliveries in `Simulated connectors`. The Library then shows one connector type named `AlertPublishSubscribe`.
- [ ] **Step 3: Implement.** `attachConnector` calls `adaptConnectorEvent` before `requireConnectorMember`. `candidateTools` in `diagram-attachment.mjs` offers `connector-kind:*` for a component port.
- [ ] **Step 4: Checkpoint.**

### Task 8: Connector types on every connector

**Files:**
- Modify: `js/architecture-studio/connector-catalog.mjs`, `diagram-commands.mjs`, `diagram-edits.mjs`, `diagram-properties-structure.mjs`, `diagram-properties-connectors.mjs`, `diagram-editor.mjs`, `diagram-surface.mjs`, `diagram-surface-markup.mjs`, `diagram-projection.mjs`, `css/architecture-studio-uml.css`
- Test: `scripts/tests/architecture-studio-connector-catalog.test.js`, `tests/architecture-studio-connector-types.spec.js`

**Interfaces:**
- Produces:
  - `connectorChoices(model, view, item) -> { value, label, group: 'Lines' | 'Connector elements' | 'Library types' }[]`; values are `direct:queue|call|dispatch`, `kind:{kind}`, or a library type id
  - `connectorMeaning(value, model) -> string`, one sentence per choice
  - `convertConnector(model, view, item, value) -> { model, select }`, throwing `Error` with the refusal text
  - `diagramConnect(model, view, from, to, { connector } = {})`, where `connector` is a choice value and defaults to `direct:queue`
- Properties: the wire field `Connection mode` becomes `Connector type`; the connector instance keeps `Connector type` and gains the two other groups. The meaning sentence sits under the field in `p[data-studio-connector-meaning]`. Heading for a wire: `Connector {id}`; fields `Connector ID`, `Source role attached to`, `Destination role attached to`, `Transfer delay (ms)`.
- Palette: `select[aria-label="New connectors"]` in the `Connectors` group, holding all ten choices in the groups `Lines` and `Connector elements`.
- Notation: connection captions are drawn inside guillemets by CSS; `edge.tags` (for example `delay = 3 ms`) render in a second span and are added to `aria-description`; the selected wire's grips show `source` and `destination`.

Conversion rules (each is one unit test):
1. A wire group (all connections of one output) to a typed kind becomes one connector instance: the output on the input role, each destination on the output role, delay kept, the instance takes the selected wire's id.
2. To Call–return or Join the connector is created with the attachments that fit; `validateArchitecture(model, { forRun: true })` then names the missing ones.
3. More attachments than the kind's `maximum` is refused: "A Pipe connects one writer to one reader. This output has 3 receivers. Choose Broadcast or Publish–subscribe, or remove receivers first."
4. A typed connector to a direct mode becomes one connection per sender and receiver; to Blocking call only with one receiver per sender.
5. Subscription filters refuse a conversion away from Publish–subscribe ("Remove the 2 subscription filters first. They decide which subscriber receives an event."); dispatch weights refuse a conversion away from Dispatch.
6. Typed to typed switches the instance to `connectorTypeFor` of the new kind and maps roles by direction and phase; Call–return to or from a one-phase kind with reply attachments is refused, naming the reply attachments.
7. A connection referenced by an applied tactic is refused with the tactic's id.
8. Drawing from an output that already feeds a connector attaches the new destination to that connector's output role.
9. A refusal leaves the document unchanged.

- [ ] **Step 1: Unit tests** for the nine rules and for `connectorChoices` on a wire and on an instance.
- [ ] **Step 2: Browser tests:**

```js
test('changing a wire to Publish–subscribe keeps both ends and the style check accepts it', ...)
// relay: select wire live-alert -> 'Connector type' 'Publish–subscribe' -> canvas has a «connector» box 'live-alert' with 2 attachments
// -> Undo restores the wire -> meaning sentence is visible for the chosen type
test('a conversion the type cannot hold is refused by keyboard, leaves the wire, and keeps focus on the field', ...)
// select dispatch1 (4 receivers) -> choose Pipe -> alert names the limit; wire count unchanged; the field is focused and shows Dispatch again
test('New connectors draws the chosen type, and a second receiver joins the same connector', ...)
```

- [ ] **Step 3: Implement**, with `diagramUpdate` routing a `connectorType` patch to `convertConnector`.
- [ ] **Step 4: Checkpoint.**

### Task 9: Overlays

**Files:**
- Create: `js/architecture-studio/diagram-overlays.mjs`
- Modify: `_includes/architecture-studio.html`, `diagram-editor.mjs`, `diagram-surface.mjs`, `diagram-surface-markup.mjs`, `editor.mjs`, `css/architecture-studio-guide.css`
- Test: `scripts/tests/architecture-studio-overlays.test.js`, `tests/architecture-studio-overlays.spec.js`

**Interfaces:**
- Consumes `timeRows` and `hostRows` from Task 5.
- Produces `overlayRows(graph, view, { model, inspection, result, active }) -> Map<nodeId, { kind, text, target? }[]>` and `mountStudioOverlays(root, host) -> { update(state), show(kind), clearResults() }`.
- Surface: `update(graph, { ..., rows })` renders rows in `div.studio-diagram-overlay` at the end of each card; a row with a target is a button carrying `data-diagram-link`, and the surface calls `callbacks.follow(target)`.
- Control: `details.studio-popover[data-studio-overlays] > summary "Overlays"` with checkboxes `Allocation`, `Workloads`, `Results`, shown for Architecture and Deployment. `Results` is disabled with the reason "Run the design to see results here." until results are current.

Row text: allocation `{host = Compute}`; workload `contact arrives at receive` and `contact completes at written`; results on a component `640 served · wait 0 ms · work 820 ms` plus `12 rejected` when positive and `3 replicas` when above one; results on a host `71% busy`.

- [ ] **Step 1: Unit tests** for the row text above and for no rows with an empty `active`.
- [ ] **Step 2: Browser tests:** the Architecture diagram has no `{host = ...}` text until *Allocation* is checked, and the row opens the component in Deployment; *Show on diagram* from a finding checks *Results* and selects the element; editing the design or loading an example clears the rows and unchecks *Results*.
- [ ] **Step 3: Implement. Checkpoint.**

### Task 10: Styles on the canvas

**Files:**
- Create: `js/architecture-studio/style-guidance.mjs`
- Modify: `diagram-projection.mjs`, `diagram-surface-markup.mjs`, `editor-tools.mjs`, `_includes/architecture-studio.html`, `diagram-editor.mjs`, `connector-catalog.mjs`, `css/architecture-studio-uml.css`, `css/architecture-studio-tools.css`
- Test: `scripts/tests/architecture-studio-style-guidance.test.js`, `tests/architecture-studio-improve.spec.js`

**Interfaces:**
- Produces:
  - `styleRequirements(profile) -> string[]`, one sentence per rule
  - `styleQualities[profileId] -> { promotes, costs, source }` for `pipes-and-filters, batch-sequential, client-server, call-return, peer-to-peer, service-oriented, publish-subscribe, repository, blackboard, n-tier, physical-tiers, broker`
  - `suggestStyleRoles(model, profileId) -> Record<string, string[]> | null`, defined for `pipes-and-filters, publish-subscribe, brokered-worker, call-return, client-server, asynchronous-messaging`
  - `styleRoleLabels(model) -> Map<memberId, string[]>` from top-level saved claims
  - `styleStatus(model) -> { label, violations } | null` for the first top-level claim
  - `styleConnectorChoices(model) -> Set<string>` of choice values allowed by saved top-level claims
- Projection: member and connector nodes carry `stereotypes: string[]`; markup renders `«filter»` above the name.
- Toolbar: `button[data-studio-style-status]` in the diagram header, shown in Architecture: `Style: none declared`, `Style: Pipes and filters, conforms`, `Style: Pipes and filters, 2 violations`. It opens Styles and tactics.
- Style form: `ul[data-studio-style-requirements]`, `p[data-studio-style-qualities]` ("Promotes … Costs …"), button *Suggest roles*, and per violation *Show in Architecture*.
- Palette: tools and `New connectors` options allowed by a declared style come first; a tool gets `inStyle: true` and the description "Allowed by Pipes and filters".

Requirement sentences: allow-routes "Allowed connectors: source to filter by Queued or Pipe; filter to filter by Queued or Pipe; filter to sink by Queued or Pipe."; require-binding "Every {role} needs a connector from {from} to {to}."; require-path "A path must lead from {from} to {to}."; acyclic "No cycles: events never flow back to an earlier stage."; host-placement "{roles} run on the same host." or "{roles} run on separate hosts."; distinct-types "At least {n} different component types play {role}."; handler-pair uses the rule's own explanation.

- [ ] **Step 1: Unit tests:** the three sentences for pipes and filters; `suggestStyleRoles(pipeline example, 'pipes-and-filters')` passes `evaluateStyleClaim` with no diagnostics; suggestion for `notifications` binds the channel, one publisher, and three subscribers; `suggestStyleRoles(model, 'blackboard') === null`; `styleRoleLabels` after saving the suggestion maps each member to its role.
- [ ] **Step 2: Browser test:**

```js
test('a declared style shows on the canvas, explains itself, and leads to its violation', ...)
// pipeline example -> Styles and tactics -> profile 'Pipes and filters' -> requirements list has 3 sentences -> 'Suggest roles' -> 'Save style claim'
// -> Architecture: a component shows «filter»; toolbar reads 'Style: Pipes and filters, conforms'
// -> change one wire to Blocking call -> toolbar reads '1 violation' -> open -> 'Check style' -> 'Show in Architecture' selects that wire
```

- [ ] **Step 3: Implement. Checkpoint.**

### Task 11: Tactics from the element

**Files:**
- Create: `js/architecture-studio/tactic-catalog.mjs`
- Modify: `editor-experiments.mjs`, `editor-tools.mjs`, `diagram-properties.mjs`, `diagram-properties-structure.mjs`, `diagram-context-menu.mjs`, `diagram-editor.mjs`, `diagram-overlays.mjs`, `_includes/architecture-studio.html`, `css/architecture-studio-tools.css`
- Test: `scripts/tests/architecture-studio-tactic-catalog.test.js`, `tests/architecture-studio-improve.spec.js`

**Interfaces:**
- Produces:
  - `tacticCatalog: { id, name, quality: 'Performance' | 'Availability', category, approach, promotes, inhibits, studio: { kind: 'rewrite', tactic } | { kind: 'property', element: 'host' | 'component' | 'connector' | 'workload' | 'behavior', field } | { kind: 'none', reason } }[]`
  - `tacticsFor(item, view, model) -> { tactic, label }[]`: a component offers `replicate-and-distribute` when it has an ingress connection and `increase-waiting-capacity`; a Blocking call wire offers `decouple-blocking`
  - `tacticRequestFor(tactic, item, inspection) -> { id, request }`, a valid request for `planTactic` with the target filled in
  - `appliedTacticRows(inspection) -> Map<nodeOrEdgeId, { applicationId, text, effective? }[]>` for root elements
- `mountTacticExperiment` returns `{ refresh, prefill({ id, request }), edit(applicationId) }`.
- Properties: fieldset `Tactics` with buttons *Replicate and distribute…*, *Increase waiting capacity…*, *Decouple (introduce concurrency)…*, and the line "Changing the connector type edits the design. A tactic records the change as a named decision you can compare and remove." on a Blocking call wire. Context menu: *Apply tactic* with the same entries.
- Tactic form: `details[data-studio-tactic-catalog] > summary "Tactic catalog"`, grouped by quality and category; each card lists Approach, Promotes, Inhibits, In the Studio, and one button (*Use this tactic* or *Show where to change it*).
- Canvas: always-on rows from `appliedTacticRows`, text `tactic tunedQueue`, opening that application for editing. Properties show "Effective with tunedQueue: 32" beside `Waiting capacity`, and "Effective with {id}: Queued" beside a decoupled wire's `Connector type`.

Catalog rows (name, category, Studio expression):
- Performance, control resource demand: Manage sampling rate (property: workload rate); Limit event response (property: connector capacity and overflow); Prioritize events (none: "The Studio schedules first come, first served."); Reduce overhead (property: component host, to co-locate); Bound execution times (property: handler processing time); Increase resource efficiency (property: handler processing time).
- Performance, manage resources: Increase resources (property: host processing lanes); Introduce concurrency (rewrite `decouple-blocking`); Maintain multiple copies of computations (rewrite `replicate-and-distribute`); Maintain multiple copies of data (none); Bound queue sizes (rewrite `increase-waiting-capacity`); Schedule resources (property: routing policy of a dispatch output).
- Availability, detect faults: Exception detection by timeout (property: Call–return reply timeout); Ping/echo, Heartbeat, Monitor (none: "Hosts fail and repair by their rates; no component observes another.").
- Availability, recover from faults: Active redundancy (rewrite `replicate-and-distribute` on distinct hosts); Passive redundancy, Spare, Retry, Degradation (none).
- Availability, prevent faults: Removal from service (none).

Approach, promotes, and inhibits text paraphrase *Software Architecture in Practice* §5.2 and §8.2, one sentence each.

Rows and saved positions: the overlay rows of Task 9 and the always-on tactic rows make a card taller. In a diagram with saved positions a taller card can cover the card placed below it. The surface must keep cards apart: when a card with rows would overlap a card below it, the cards below shift down for display by the overlap plus the normal gap, without changing the saved positions. Unit test for the shift on two cards saved 20 px apart; browser test that no two cards overlap on a hand-arranged relay with all overlays on and one tactic applied.

- [ ] **Step 1: Unit tests:** every `rewrite` entry names a key of `tacticDefinitions`; `tacticsFor(decoder1)` on relay returns both component tactics; `planTactic(model, tacticRequestFor('increase-waiting-capacity', decoder1, inspection).request)` succeeds; `appliedTacticRows` on a design with `tunedQueue` applied to `left/inner/work` puts the row on `assembly:left`.
- [ ] **Step 2: Browser tests:** select `decoder1`, *Increase waiting capacity…*, the form opens with `Target instance` `decoder1`, *Preview tactic*, *Apply tactic*, the canvas shows `tactic tactic-1` on `decoder1`, and its properties show the effective capacity; the catalog entry *Increase resources* with `Compute` selected opens Deployment with `Processing lanes` focused.
- [ ] **Step 3: Implement. Checkpoint.**

### Task 12: Behavior shortcuts

**Files:**
- Create: `js/architecture-studio/component-kinds.mjs`
- Modify: `diagram-commands.mjs`, `diagram-projection.mjs`, `diagram-edits.mjs`, `diagram-properties.mjs`, `diagram-properties-structure.mjs`, `diagram-surface.mjs`, `diagram-editor.mjs`, `_includes/architecture-studio.html`
- Test: `scripts/tests/architecture-studio-component-kinds.test.js`, `scripts/tests/architecture-studio-diagram.test.js`, `tests/architecture-studio-behavior-shortcuts.spec.js`; update `tests/architecture-studio-visual-build.spec.js` and any other spec that adds a handler after a port

**Interfaces:**
- Produces `componentKinds: { id, label, describe }[]` (`processor, sink, splitter, router, service, balancer`) and `createComponentKind(model, kindId) -> ComponentType`, which appends the type. Type ids: `Component1`, `Sink1`, `Splitter1`, `Router1`, `Service1`, `Balancer1`.
- Tool ids `component-kind:{id}` in the Architecture and Library palettes, behind `button[data-studio-kinds]` *More component kinds* that opens a menu.
- `diagramUpdate` accepts `{ processing: { [handlerIndex]: ms } }` on an instance and `{ duplicate: true }` on a Library type.

Behavior:
- In the behavior view, *Input port* also adds a handler for the new port with one 10 ms outcome; the port stays selected. *Output port* with an outcome selected, or with a handler that has one outcome selected, adds the port to that outcome's emissions.
- Kinds: sink (`receive`, no output, 10 ms); splitter (`receive` to `first` and `second` in one outcome); router (two outcomes of probability 0.5, one output each); service (`request` of `Request`, `reply` of `Reply`); balancer (`createLoadBalancerType` with `round-robin`).
- *Duplicate type* in a Library type's properties creates `{id}Copy`, made unique.
- A component's properties gain fieldset `Behavior of {Type}`: per single-outcome handler a field `Processing time for {input} (ms)`; per other handler the text "{n} outcomes, mean {x} ms"; and "Shared by {n} components of type {Type}."
- A palette click passes no position when the open diagram has no saved positions.

- [ ] **Step 1: Unit tests:** each kind validates and, wired from a starter component, runs; adding an input port in a behavior view yields a handler for it; adding an output with `outcome:0:0` selected emits it; `duplicate` copies handlers and leaves instances on the original; `processing` changes every instance's simulated service time.
- [ ] **Step 2: Browser tests:** build a two-stage design from blank using only the palette and Properties and count the actions (New component twice, one drag, `Processing time for receive (ms)`, Add workload, Run) with no behavior view opened; adding three elements by palette click in a behavior view leaves no two cards overlapping.
- [ ] **Step 3: Implement**, then update the specs whose helpers add a handler after creating a port.
- [ ] **Step 4: Checkpoint.**

### Task 13: Documentation and the final pass

**Files:**
- Modify: `docs/architecture-studio.md`, `js/architecture-studio/editor-hints.mjs`, any stylesheet the pass corrects
- Test: the whole Studio suite

- [ ] **Step 1: Rewrite** the sections of `docs/architecture-studio.md` that describe building a design, workloads, results, styles and tactics, and connectors, in the new vocabulary, and add the new measurements to "Interpret a result".
- [ ] **Step 2: Run** the full unit suite, the Studio specs with the accessibility flags, `WCAG_AUDIT_URL_FILTER='/SEBook/tools/architecture-studio' npx playwright test tests/wcag22-complete-audit.spec.js`, and `tests/wcag22-print-audit.spec.js` and `tests/print-light-theme.spec.js` filtered to the Studio.
- [ ] **Step 3: Inspect by eye** in light and dark at 1440, 768, and 320 px: Architecture with every overlay, Workloads, Results after a run with a missed deadline, Styles and tactics with the catalog open, and print preview of Results.
- [ ] **Step 4: Run** `npm run check:architecture-studio` and the site's unit suite `npm run test:unit`.

Polish found while reviewing finished tasks (fix in this pass, each with a look at the screen in light and dark):
- The workload card is too narrow: its detail wraps to three lines and the handle labels *Completes at* and *Also check* break in two. Widen the card so the detail fits in two lines and no handle label wraps.
- In the workload form the fieldset legends (*Stimulus* and the others) render larger than the element heading above them. A legend is a sub-heading of the element: larger than body text, smaller than the heading.
- In Results, *Where the time goes* appears twice in a row, as the section heading and again as the table caption. Give the table its own caption (*Components and connectors*).
- *More component kinds* opens in the flow of the palette, so the canvas jumps down by the height of the list and the *Add* label moves to the vertical middle. Open it as a panel over the canvas, keep *Add* at the top, and close it with Escape, returning focus to the button.
- In a component's properties the fieldset *Behavior of {Type}* is below the fold. Move it directly under *Component type*, since processing time is the property a student changes most.
- The tactic catalog is one column of 22 cards, about nine screens tall. Make each category (*Control resource demand*, *Manage resources*, *Detect faults*, *Recover from faults*, *Prevent faults*) a disclosure, open the one that fits the selected element or the finding the student came from, and lay the cards out in a grid that uses the width.
- A connector type with more than about six columns opens wider than the canvas at 100% zoom, with its first role cut off. Open the connector view fitted to the canvas width.
- Contract sentences print durations without a thousands separator ("within 1000 ms") while the rest of the Studio writes "1,200 ms". Format numbers in `describeElements` the same way.
- A problem in a type's element list is reported as text only. Mark the element card it concerns, as other views mark the element a problem points to.
- In the relay example one `«queued»` caption touches the `+` handle of the port next to it. Captions keep the same clearance from handles as from cards.
- Dark mode is the `html.dark-mode` class, not the browser's color scheme. Toggle the class when checking; a screenshot taken with an emulated dark color scheme shows the light theme.

---

### Task 1b: Formally correct connectors (added after the connector audit; runs with Task 1)

The audit compared each connector kind with its contract in the literature and found eight deviations. The user asked for all eight to be fixed. These change simulated behavior on purpose.

**Files:**
- Modify: `js/architecture-studio/simulator.ts`, `connector-buffer.ts`, `connector-join.ts`, `named-connectors.ts`, `model.mjs` (validation), `contracts.ts`, examples whose settings become invalid; regenerate `analysis.mjs`
- Create: `js/architecture-studio/connector-contracts.mjs` (the contract table as data: per kind `synchronization`, `buffer`, `recipients`, `order`, `loss`, `failure`, `meaning`, `sources`)
- Test: `scripts/tests/architecture-studio-connector-contracts.test.js` (new); update existing oracles whose values change
- Docs: `docs/architecture-studio.md`, a "Connector semantics" table generated from the same wording

**Contracts after the fix** (source in brackets):
1. **D1, reply delivery** [Birrell & Nelson 1984]: a matched reply resumes the suspended caller as a continuation. It never passes through the caller's waiting-capacity check and runs before queued arrivals of that component. Every call-return request ends in exactly one of: reply delivered, failure, timeout.
2. **D2, competing consumers** [Hohpe & Woolf, Competing Consumers]: an item is bound to a consumer only when that consumer admits it. If the chosen consumer cannot admit on arrival (down or full), the item returns to the head and the next ready consumer is tried. No ready consumer idles while an item waits longer than one retry interval plus transfer.
3. **D3, call failure** [Birrell & Nelson 1984, exception on failure]: when a blocking call (direct or call-return) fails or times out, the caller's handler stops: it emits nothing further, its invocation ends with status `failed`, and trace event `Call failed` names the caller. A nonblocking call-return that fails or times out delivers no continuation.
4. **D4, delay** [Eugster et al. 2003; EIP "send and forget"]: `delayMs` is transfer latency on the connector, never sender time. Every asynchronous connector (queued, dispatch, broadcast, publish-subscribe, join) releases the sender at emission. A buffered connector releases the sender when the buffer accepts the item (at once unless full under block). Transfers of different items overlap; constant delay keeps FIFO order.
5. **D5, capacity** [Arbab 2004, FIFOn]: a buffered connector holds at most `capacity` items, counting the one in transfer. Minimum capacity is 1; the validator rejects 0 with "A buffered connector holds at least one item."
6. **D6, pipe** [Allen & Garlan 1997]: a pipe never loses a write. `overflow` is not a pipe setting; a document that sets `overflow: drop` on a pipe is rejected with "A pipe blocks its writer when full. Use a message queue to drop." End-of-data is not modeled, and the docs say so.
7. **D7, join** [EIP Aggregator, completeness condition]: join gains `timeoutMs` (default 1000). A request whose branches are incomplete at the timeout produces trace event `Join timed out` naming the missing branches and counts as dropped by the connector. A released join that the receiver cannot admit is counted as dropped.
8. **D8, blocking call** : the settlement of a direct blocking call returns over the same `delayMs` as the request.

- [ ] **Step 1: Contract tests first.** One test per fix reproducing the audit's case (the audit's models are in `/private/tmp/claude-501/-Users-tobiasduerschmid-Projects-tobiasduerschmid-github-io/ce34cde2-5db0-40c9-802e-b5865340ad88/scratchpad/audit-connectors/`): D1 the "Matched reply rejected" model must observe 1 of 1; D2 with one consumer host down the other consumer receives the item within retry plus transfer; D3 a rejected callee leaves the caller's later output unemitted and the workload unobserved; D4 four arrivals at 0–3 ms over a 10 ms queued connector are delivered at 10–13 ms with no sender rejection at sender capacity 0; D5 capacity 2 never holds three; D6 the pipe document is rejected; D7 a lost branch yields `Join timed out` at 1000 ms; D8 a 5 ms blocking call to a 0 ms callee returns at 10 ms.
- [ ] **Step 2: Invariant tests** over seeded random models (plain seeded generator, no new dependency), 200 models per family: conservation (offered = delivered + dropped + in flight at the horizon), FIFO order and the capacity bound for buffered kinds, no loss for pipes, exactly one consumer per item, exact audiences for broadcast and publish-subscribe, no caller job starts while blocked, exactly one settlement per call, one release per joined request.
- [ ] **Step 3: Implement the fixes**, rebuild, run the engine suites.
- [ ] **Step 4: Re-derive every existing oracle that changes** by hand, update it with the derivation in a comment, and list each in the report with old and new value. The two concert examples (`show-cue-call`, `show-cue-events`) carry numbers spoken in a recorded narration (`assets/narration/studio-show-cues.txt`, pinned by `tests/architecture-studio-lesson.spec.js`): keep their milestone times unchanged by adjusting the examples' connector settings if the fixes move them, and say what you adjusted. If a narrated number cannot be kept, stop and report instead of changing the narration.
- [ ] **Step 5: Checkpoint**, including the full browser suite.

---

### Task 14: Site-based network (added at the user's request; run after Task 12 and before Task 13)

**Files:**
- Modify: `js/architecture-studio/network.ts`, `network-bindings.ts`, `contracts.ts`, `model.mjs` (validation, `blankModel`), `analysis.ts`; regenerate `analysis.mjs`
- Modify: `diagram-projection.mjs` (`deployment`), `diagram-commands.mjs`, `diagram-edits.mjs`, `diagram-network.mjs`, `diagram-properties-network.mjs`, `diagram-properties-structure.mjs`, `diagram-properties-behavior.mjs` (port size class), `diagram-surface-containment.mjs`, `studio-dsl-structure.mjs` and `studio-dsl-schema.mjs`, `editor-results.mjs`, `result-findings.mjs`, `css/architecture-studio-uml.css`
- Create: `js/architecture-studio/network-profiles.mjs` (profiles and size classes as data, with `profileFor(latencyMs, bandwidthMbps)` and `sizeClassFor(bytes)` returning an id or `'custom'`)
- Test: `scripts/tests/architecture-studio-network-sites.test.js`, `tests/architecture-studio-network-sites.spec.js`; update `tests/architecture-studio-network.spec.js` and `tests/architecture-studio-visual-build.spec.js` where a blank design used to need a drawn link

**Interfaces (optional document fields):**
- `sites?: { id: string; latencyMs: number; bandwidthMbps: number }[]`
- `hosts[i].site?: string`
- `siteLinks?: { id: string; from: string; to: string; latencyMs: number; bandwidthMbps: number }[]`, each usable in both directions with an independent lane per direction
- Mode rule: a document with a `networkLinks` key (even an empty list) uses explicit links exactly as today. A document without it uses sites. In site mode a host without `site` belongs to the implicit site `Local` with the LAN profile, and `blankModel()` has no `networkLinks` key.
- Results: `simulated.network.links` gains one entry per used outgoing lane (`id` `egress:{host}`) and per used connection direction (`id` `{siteLink}:{from}>{to}`), in the existing `NetworkDirectionResult` shape.

**Values:** profiles LAN (1000 Mbps, 0.2 ms), Wi-Fi (100, 2), Internet (50, 40), Mobile (10, 80), Satellite (2, 600). Size classes Signal 128 B, Record 1024 B, Document 102400 B, Media 10485760 B.

**Semantics:** same host: no network. Same site: the sender's outgoing lane is busy for `bytes * 8 / (1000 * bandwidthMbps)` ms, then the site's `latencyMs`. Different sites: that hop, then each connection on the shortest chain (fewest milliseconds for that payload) with its own lane and delay. Lanes are FIFO. Two sites with no chain of connections give a run-readiness problem "No connection joins site {A} to site {B}." that opens Deployment.

**Editor:**
- Deployment draws each site as a UML node frame labeled `«site» {id}` around its devices, and each site link as a communication path between two frames with the caption `{latency} ms · {bandwidth} Mbps`. In site mode, the device-to-device network handles are hidden.
- Palette: *Site*. Host properties: `Site` (select). Site and site-link properties: `Profile` (select with *Custom*), `Delay (ms)`, `Bandwidth (Mbps)`. Port properties in a behavior view: `Payload size` (select with *Custom*) and `Bytes`.
- *Network settings* gains a choice `Network model`: *Sites* or *Explicit links*, with the sentence "Whole messages are forwarded: no packets, protocol overhead, loss, or congestion control." Switching to explicit links adds an empty `networkLinks` list; switching back removes it after confirmation when links exist.
- A connector whose ends run on different hosts shows the tagged value `{crosses A to B}` when the Allocation overlay is on, and its properties show the computed time for one message.
- DSL: `Site {id} { Latency 2 ms; Bandwidth 100 Mbps; }`, `Site {id};` inside `Host`, and `SiteLink {id} { From A; To B; Latency 40 ms; Bandwidth 50 Mbps; }`, round-tripping.

- [ ] **Step 1: Engine tests.**

```js
test('a new design with two hosts runs with no network input', ...)            // blank + two components on two hosts: no run issue
test('one site: a 1,000-byte event at 1 Mbps and 5 ms arrives after 13 ms', ...)
test('a second message waits for the sender\'s outgoing lane', ...)             // emitted at 0 and 1 ms: arrivals at 13 and 21 ms
test('two sites add the connection\'s serialization and delay', ...)            // LAN site then 1 Mbps, 40 ms connection: 0.208 + 8 + 40 ms after emission for 1,000 bytes
test('unconnected sites are a run-readiness problem that names both sites', ...)
test('link utilization follows arrival rate times size over bandwidth', ...)   // periodic 50/s of 1,000 B over 1 Mbps: 0.4
test('Poisson arrivals on one lane wait as M/D/1 predicts', ...)               // mean wait rho*S/(2*(1-rho)) within the interval of 100 replications
test('a document with networkLinks keeps explicit routing and its missing-route issue', ...)
```

- [ ] **Step 2: Implement the engine**, rebuild, run engine suites.
- [ ] **Step 3: Browser tests:** a blank design with two hosts runs without touching the network; setting the site profile to *Mobile* raises the simulated latency by the computed amount and the profile reads *Custom* after editing the delay; a second site and a site link by keyboard; the size class *Document* on a port changes the link's busy share; *Explicit links* restores today's drawing of links.
- [ ] **Step 4: Implement the editor and DSL**, update the specs that assumed a blank design needs a drawn link, checkpoint with the accessibility flags.

---

### Task 7b: Connector elements in the engine (added at the user's request; run BEFORE Task 7)

Spec: section 6, "Connectors built from elements".

**Files:**
- Modify: `js/architecture-studio/named-connectors.ts`, `simulator.ts`, `connector-buffer.ts`, `connector-join.ts`, `contracts.ts`, `design-rules-styles.ts` (classification), `connector-contracts.mjs`, `studio-dsl-connectors.mjs`, `docs/architecture-studio.md`; regenerate `analysis.mjs`
- Test: `scripts/tests/architecture-studio-connector-elements.test.js` (new); the existing `architecture-studio-connector-contracts.test.js` must pass unchanged

**Interfaces:**

```ts
export type ConnectorElement =
  | { element: 'join'; timeoutMs: number }
  | { element: 'buffer'; scope: 'shared' | 'receiver'; capacity: number; whenFull: 'block' | 'drop-newest' | 'drop-oldest' }
  | { element: 'distribute'; to: 'all' | 'matching' | 'one-ready' }
  | { element: 'transfer'; delayMs: number }
  | { element: 'deliver'; whenBusy: 'reject' | 'wait' | 'poll'; retryMs?: number }
  | { element: 'reply'; timeoutMs: number; replyDelayMs: number; callerWaits: boolean };
// ConnectorType gains: elements?: ConnectorElement[]
export function presetElements(kind: NamedConnectorKind): ConnectorElement[];
export function connectorElements(type: ConnectorType, overrides?: ConnectorSettings): ConnectorElement[];  // type.elements ?? preset, then type and instance settings applied
export function classifyElements(elements: readonly ConnectorElement[]): NamedConnectorKind;
```

- Canonical order: `join`, `buffer` shared, `distribute`, `buffer` receiver, `transfer`, `deliver`, `reply`. Exactly one each of `distribute`, `transfer`, `deliver`; at most one of each other; any other order is a validation issue naming the misplaced element.
- Composition rules (validation issues with these texts): "Wait and poll need a buffer to hold the item." and "With only a shared buffer, waiting needs Distribute to one ready receiver."
- `reply` needs the four request and reply roles; `join` needs at least two input attachments to run. A type with `elements` keeps its `kind` as the base that fixes role structure and attachment limits.
- Settings map onto elements in one function: `delayMs` to transfer, `capacity` and `overflow` to the shared buffer (`drop` means `drop-newest`), `retryMs` to deliver, `timeoutMs` to reply or join, `replyDelayMs` and `blocking` to reply. Instance overrides keep working for presets and for custom types.
- Presets: broadcast `[distribute all, transfer 0, deliver reject]`; publish-subscribe the same with `matching`; pipe `[buffer shared 8 block, distribute one-ready, transfer 0, deliver wait]`; message-queue `[buffer shared 8 drop-newest, distribute one-ready, transfer 0, deliver poll 1]`; competing-queue the same as message-queue; correlated-join `[join 1000, distribute all, transfer 0, deliver reject]`; call-return `[distribute all, transfer 0, deliver reject, reply 1000 0 true]`.
- `classifyElements`: reply gives `call-return`; join gives `correlated-join`; `matching` gives `publish-subscribe`; a shared buffer gives `pipe` when it blocks and waits, otherwise `message-queue`, or `competing-queue` when the type's base kind allows several receivers; otherwise `broadcast`. The style check uses it instead of `kind`.
- The simulator executes the element list. It no longer branches on `kind` or on the old `operations` list; `ResolvedConnector.operations` is replaced by `elements`.
- New behavior the presets do not have: a receiver buffer holds items per receiving attachment with its own bound and its own deliver policy; `drop-oldest` discards the head to admit the new item and counts it as dropped.
- `connector-contracts.mjs` gains the element contract table (one row per element with `does`, `parameters`, `counterpart`, `source`) and `describeElements(elements) -> string`, the meaning sentence composed from element phrases. The per-kind rows are derived from `presetElements`. The documentation table is generated from the same data and a test keeps them identical.
- DSL inside `ConnectorType`: `Element buffer shared { Capacity 8; WhenFull block; }`, `Element distribute { To matching; }`, `Element transfer { Delay 3 ms; }`, `Element deliver { WhenBusy poll; Retry 1 ms; }`, `Element reply { Timeout 1000 ms; ReplyDelay 0 ms; CallerWaits true; }`, `Element join { Timeout 1000 ms; }`, round-tripping; a type without `Element` lines prints none.

- [ ] **Step 1: Regression first.** Run the contract and invariant tests; they are the oracle that the presets do not change.
- [ ] **Step 2: Element tests.**

```js
test('every preset equals its composition: the same model with explicit elements produces the same trace', ...)   // all seven kinds
test('a durable subscription keeps an event for a subscriber whose queue is full', ...)
// publish-subscribe + buffer receiver 4 block + deliver wait: subscriber busy 10 ms, queue 0, three events at 0, 1, 2 ms -> all three delivered, in order; without the receiver buffer two are rejected
test('drop-oldest keeps the newest items', ...)        // capacity 2, five items while the receiver is busy: items 4 and 5 delivered, 3 dropped by the connector
test('a callback connector lets the caller continue and still delivers the correlated reply', ...)
test('wait without a buffer, and shared-buffer wait with Distribute all, are rejected with the rule text', ...)
test('an element out of order is rejected and named', ...)
test('classification follows the elements, so a buffered publish-subscribe still satisfies the publish-subscribe style', ...)
test('seeded random compositions keep conservation, order per receiver, and the capacity bound', ...)   // 300 valid random element lists
```

- [ ] **Step 3: Implement**, rebuild, run every engine suite and the browser suite.
- [ ] **Step 4: Checkpoint.** Report any preset whose trace changed, which would be a defect in the refactor.

### Task 8b: Opening and customizing a connector (run after Task 8)

**Files:**
- Modify: `js/architecture-studio/diagram-projection.mjs` (new view kind `connector`), `diagram-commands.mjs`, `diagram-edits.mjs`, `diagram-editor.mjs`, `diagram-properties-connectors.mjs`, `diagram-surface-markup.mjs`, `connector-catalog.mjs`, `css/architecture-studio-uml.css`
- Test: `scripts/tests/architecture-studio-diagram.test.js`, `tests/architecture-studio-connector-elements.spec.js`

**Behavior:**
- A connector type in the Library has *Open*, like a component type. The view `{ kind: 'connector', typeId }` is titled `{id} connector` and shows, left to right, the input roles, each element in canonical order as a node labeled with its name and parameters (`Buffer · shared · 8 · block`), and the output roles, joined by read-only flow edges. With Reply, the reply roles and the Reply element form a second row in the return direction.
- Under the title, `p[data-studio-connector-contract]` shows `describeElements` for the current elements.
- Palette: `Join`, `Shared buffer`, `Receiver buffer`, `Reply`, each disabled with a reason when present or not allowed. Removing works on those four only. Selecting an element opens its parameters in Properties (labels: `Capacity`, `When full`, `Distribute to`, `Delay (ms)`, `When the receiver is busy`, `Retry every (ms)`, `Timeout (ms)`, `Reply delay (ms)`, `Caller`). A change the composition rules reject is refused with the rule text.
- A preset type shows its elements read-only with the line "This is the catalog's {Label}. Customize it to change its elements." and the button *Customize*, which stores `elements` on the type. A placed connector's properties offer *Customize a copy*, which duplicates the type as `{id}Custom`, switches the instance to it, and opens it.
- `connectorMeaning` (Task 8) uses `describeElements` for typed connectors.

- [ ] **Step 1: Unit tests:** the projection of each preset lists its elements in order; adding a receiver buffer to publish-subscribe and setting Deliver to wait validates; setting Deliver to wait without a buffer throws the rule text and leaves the model unchanged.
- [ ] **Step 2: Browser test:** from the notification example, open the connector type, *Customize*, add *Receiver buffer*, set *When the receiver is busy* to *Wait*, read the changed contract sentence, run, and see fewer rejected arrivals at the subscriber than before; all by keyboard.
- [ ] **Step 3: Implement. Checkpoint** with the accessibility flags.

### Task 1c: Engine soundness (added after the queueing audit; run after Tasks 4–6, before Task 7b)

Spec: section 3, "Soundness of the engine". The audit's report, its scripts, and its oracle models are in the session scratchpad under `audit-queueing/` (`report.md`, `oracles/oracle-models.compact.jsonl`, `oracles/lib.mjs`, `oracles/bundle.mjs`).

**Files:**
- Modify: `js/architecture-studio/event-queue.ts`, `simulator.ts`, `statistics.ts`, `contracts.ts`, `definitions.ts`, `connector-buffer.ts`, `connector-join.ts`, `network.ts`, the workload part of the DSL (`studio-dsl*.mjs`), `docs/architecture-studio.md`; regenerate `analysis.mjs`
- Create: `scripts/tests/architecture-studio-queueing-oracles.test.js`, `scripts/tests/fixtures/architecture-studio-queueing-oracles.jsonl`

**Interfaces (produced, consumed by Task 5b):**

```ts
interface Workload { onTimeTarget?: number }        // fraction in (0, 1]; omitted means 1; validation message "Enter a share above 0% and at most 100%."
interface AnalysisResult { stochastic: boolean }    // true when any replication drew a random number
interface SimulatedInstance {
  blocked: ObservedDuration;                         // per job: occupied minus execution
  blockedBy: { id: string; n: number; meanMs: number }[];   // callee instance, or connector reference for a blocked write; largest total first
  waitingAtEnd: MeanEstimate;                        // jobs waiting at the horizon, one sample per replication
}
interface SimulatedWorkload { pending: number }      // requests with work still in the system at the horizon, summed over replications
```

DSL: `OnTime 95 %;` inside a workload, printed only when below 100.

**Rules:**
1. **Integer time.** The calendar, `now`, and every duration are whole nanoseconds (`Math.round(ms * 1e6)`), converted once where model values and random draws enter the engine and converted back where results leave it. Validation refuses a horizon above 8e9 ms. The floating-point tolerance in `atOrBefore` goes away when no caller needs it.
2. **A hand-off precedes the next start.** A zero-delay hand-off from a finishing job is offered to its receiver before any waiting job starts on the lane that the finish released. A positive delay keeps today's behavior: the sender is released at emission. Document it with the other tie rules.
3. **Windowed measurements.** `admitted`, `waiting`, `execution`, `occupied`, `blocked`, `rejected`, `rejectedBy`, `aborted` of an instance and `delivered`, `dropped`, `transit` of a connector count a job by the same rule the workload counters use for a request, so that model X3 reconciles.
4. **Bounds when every run agrees.** With `stochastic` true, a probability estimate whose replications are all 1 gets `low = 0.05 ** (1 / n)`, `high = 1`; all 0 gets `low = 0`, `high = 1 - 0.05 ** (1 / n)`; `n` is the number of replications with a sample. With `stochastic` false, `low = high = mean`.
5. **Random streams.** `randomStream` becomes xoshiro128** with its four state words taken from a 128-bit hash of seed, replication, and identity. The draw stays `(word + 0.5) / 2 ** 32`.
6. **Conservation.** For every workload: `arrivals` equals completed plus lost plus `pending`. The oracle test asserts it on every model.

**Fixture.** Copy the audit's bundle and change these lines: D7 to the released sender (every sender wait 0, front utilization 0.25, latency exactly 10 ms, every eligible request on time); D8 replaced by D8b from `report.md`; S10 with kind `message-queue`, drop fraction 0.1509 (Erlang B with 2 places and offered load 0.8) and mean transit 10 ms; X4 removed (it is not an engine defect; Task 5b states the empty start). The `expect` rows are `[measure, engine value at audit time, analytical value, tolerance]`. The test compares the engine with the analytical value and the tolerance and ignores the second column.

- [ ] **Step 1: Failing tests.**

```js
test('every oracle model matches its analytical value', ...)                 // one subtest per fixture line
test('X1: equal period and service time of 0.1 ms rejects nothing', ...)     // 0 rejected, 20 on time; also 0.3, 0.7, 1.1, 3.3 ms
test('X2: five 0.1 ms stages meet a 0.5 ms deadline every time', ...)        // 100 of 100
test('X3: component counters reconcile with the workload inside the window', ...)   // rejected 67, services 33
test('X5: a share every run agrees on has a one-sided bound', ...)           // low = 0.05 ** (1 / 10), high = 1
test('S6: a router sharing two lanes with its replicas rejects nothing', ...) // mean wait 1.767 within 0.13, 0 rejected
test('D7 stays fixed: a connection delay does not hold its sender', ...)
test('two streams of one analysis never run through the same numbers', ...)  // the audit's pair: (2026, 57, 'instance:job') from draw 118 and (2026, 174, 'host:cpu') from draw 1
test('a blocking chain reports the callee as what blocks the caller', ...)   // S7: caller blocked mean 7 ms, blockedBy[0].id 'callee'
test('an overloaded queue reports its length at the end and its pending requests', ...)   // D3
test('a deterministic analysis is labeled so and has exact bounds', ...)     // D1: stochastic false, low === high
test('OnTime round-trips through the DSL and rejects 0 and 101', ...)
```

- [ ] **Step 2: Implement** rule by rule, rebuilding and running the whole engine suite after each one.
- [ ] **Step 3: Pinned values.** The new streams change every seeded stochastic number. Where a test pins one and an analytical value exists, replace it with the analytical value and a tolerance. Where a number is shown to a reader (examples, the lesson), update it and list each change in the report.
- [ ] **Step 4: Checkpoint.** `npm run check:architecture-studio`, the engine suite, the browser suite. Report every oracle that moved and why.

### Task 5b: Findings on sound rules (run after Task 1c)

Spec: section 3, the revised findings, and section 2, the on-time share.

**Files:**
- Modify: `js/architecture-studio/result-findings.mjs`, `editor-results-summary.mjs`, `workload-summary.mjs`, `diagram-properties-workload.mjs`, `diagram-projection.mjs`, `css/architecture-studio-results.css`, `docs/architecture-studio.md`
- Test: `scripts/tests/architecture-studio-findings.test.js`, `scripts/tests/architecture-studio-workload-summary.test.js`, `tests/architecture-studio-results-summary.spec.js`, `tests/architecture-studio-workload-scenario.spec.js`

**Interfaces:**
- `workloadOutcome(...)` gains `level: 'met' | 'missed' | 'undecided' | 'unknown'`, `target`, `interval: { low, high } | null`, `runs`, `pending`; `latency.withinMs` is `null` below 20 completed requests.
- `timeRows` rows gain `blockedMs`.
- Findings gain kind `'tradeoff'` and the optional field `tradeoff: string`.
- `stressedModel(model, factor = 1.2) -> model`: a copy whose periodic and stochastic workloads have their interval divided by `factor`.

**Rules that change:**
1. **Outcome.** Without randomness: today's headlines, compared with the target ("608 of 640 requests finished within 1,200 ms (95%, target 95%)."), plus " 12 requests were still in the system when the run ended." when `pending > 0`. With randomness: "97.2% of 12,800 requests finished within 1,200 ms (95% confidence 96.1% to 98.3%, 8 runs)." The level is `met` when `interval.low >= target`, `missed` when `interval.high < target` or a miss was observed against a target of 100%, and `undecided` otherwise.
2. `deadline-missed` (risk) follows level `missed`. `target-undecided` (note) follows `undecided`: "The runs do not settle whether contact meets its 95% target. Add runs or simulated time." With a target of 100% and randomness it reads: "No request missed in 8 runs, which bounds the miss rate below about 31% at 95% confidence. With random arrivals some request is late eventually in any design, so state the share that must be on time."
3. `overload` adds the queue: "Its queue held 96 jobs when the run ended."
4. `queue-full` and `connector-dropped` carry `tradeoff`: "Tradeoff point: a larger waiting capacity loses fewer requests and makes the admitted ones wait longer."
5. `longest-wait` follows the cause. Starting at the row with the largest waiting, while `blocked.meanMs > execution.meanMs` and `blockedBy` is not empty, move to `blockedBy[0]`; stop after 8 moves or at a repeat. Text for one move: "Requests wait 87 ms on average at checkout. checkout is held 31 of its 71 ms per request by its call to payments, and payments is occupied 97% of the time, so the wait starts at payments." The target and the remedy are the last element.
6. `least-headroom` (sensitivity) replaces `little-headroom` and `link-busy`: one finding for the component, host, or link with the largest of occupancy and utilization, when nothing is overloaded and that value is above 0. "Compute has the least headroom: it saturates when arrivals grow by a factor of 1.41. Arrival rate, its 4 processing lanes, and the handler times of its components are the sensitivity points." With `stochastic` true it adds: "With random arrivals or variable processing time, waiting grows roughly with u/(1-u), so it rises steeply well before saturation."
7. `met-with-headroom` states the whole scope: "contact met its deadline: all 640 requests in 8 runs of 23 s, starting empty, at 4 requests/s, with none left in the system. This holds for the tested rate only." With randomness it gives the bound from rule 1. It is not produced when `pending > 0`.
8. **Test sensitivity.** A button under the findings runs `stressedModel(model)` through the same analysis and shows `baselineDeltas` under the heading "With 20% more arrivals". Nothing is saved, and the comparison clears when results go stale.
9. **Time table.** A column "Blocked in calls". The sentence above it: "A request's latency is waiting, processing, time blocked in calls, time in connectors, and time on the network."
10. **Labels.** An exact availability reads "Long-run availability" next to "In this run". The latency line omits "95% of requests within" below 20 completed requests. Limits of the evidence gains: "The measurements cover the simulated time from an empty start, so they are not long-run averages."
11. **Workload form.** *Response measure* gains `On time at least (%)`, 100 by default and stored only when lower. Sentence: "At least 95% must reach archive.written within 1,200 ms." Card: `95% within 1,200 ms`.
12. **One name for one thing.** The Scalability sweep's select *Arrival schedule* with *Poisson arrivals* and *Periodic arrivals* (`_includes/architecture-studio.html`, pinned by `tests/architecture-studio.spec.js`) takes the workload form's words: *Arrival pattern*, *Stochastic (random arrivals)*, *Periodic (steady rate)*. The values stay.

Correction after reviewing the screens (2026-12-02): rule 2 made the relay example read "Undecided" although every request took 841 ms. A run with randomness, a 100% target, and no miss observed gets its own level `no-miss`: the card says "No miss observed", the headline states the observation ("All 640 requests finished within 1,200 ms in 8 runs."), a second line gives the bound, and the finding is a nonrisk that carries the bound and the advice to add runs or state a share. `undecided` is kept for a target below 100% whose interval contains the target; with no miss observed its remedy sets the runs to ceil(ln(0.05) / ln(target)). `longest-wait` always states how the holding time splits into processing and blocked time and names the callee, also when it does not move to the callee.

- [ ] **Step 1: Unit tests**, one per rule, each failing first:

```js
test('a deterministic host at 90% utilization is the least-headroom sensitivity point and no risk', ...)        // factor 1.11
test('variable service at 30% utilization that misses its target is a risk although nothing is near saturation', ...)
// one lane, service 1 ms (0.97) or 100 ms (0.03), Poisson, target 95%: level 'missed'
test('a random-arrival run with no miss is undecided at a 100% target and met at a 95% target', ...)
test('the longest wait is traced from the caller to the saturated callee', ...)                                   // checkout example: target payments
test('a full waiting queue is reported as a risk and names the tradeoff', ...)
test('a nonrisk is withheld while requests are still in the system', ...)
test('stressedModel shortens intervals by the factor and leaves single events and the document unchanged', ...)
test('fewer than 20 completed requests give no 95% value', ...)
```

- [ ] **Step 2: Browser tests:** set *On time at least* to 95 and read it in the sentence, on the card, and in the outcome headline; *Test sensitivity* on the relay example shows "With 20% more arrivals" with before and after and leaves the document's interval at 250 ms; the time table has the column "Blocked in calls".
- [ ] **Step 3: Implement. Checkpoint** with the accessibility flags.

### Amendment to Tasks 7, 7b, 8 and 8b: synchronous and asynchronous call–return

Spec: section 6, "Synchronous and asynchronous call–return".

- **Task 7.** The catalog has eight typed entries. An entry is `{ id, kind, label, base, settings }`. Seven have `id === kind` and no settings. Call–return has two: `call-return` (label *Synchronous call–return*, base `CallReturn`) and `call-return-async` (label *Asynchronous call–return*, base `AsyncCallReturn`, settings `{ blocking: false }`). `typedConnectorKinds` lists entries, `connectorTypeFor(model, entryId, event)` matches kind, event, and the `blocking` setting, and palette tools are `connector-kind:{entryId}`. Unit test: placing both entries on one design gives two library types that differ only in `blocking`.
- **Task 7b.** Preset for the asynchronous entry: `[distribute all, transfer 0, deliver reject, reply 1000 0 false]`. `classifyElements` gives `call-return` for both. The callback test in step 2 uses this preset.
- **Task 8.** Choice values `kind:call-return` and `kind:call-return-async`. Meanings: "The caller waits for the matched reply and holds its place until it arrives or the call times out." and "The caller continues at once. Each matched reply arrives later at a continuation input on the caller; a failed or timed-out call delivers nothing." Conversion rule 10: between the two entries only the setting changes and all attachments stay. The connector caption carries the tag `{caller = waits}` or `{caller = continues}`.
- **Task 8b.** The Reply element's `Caller` field has the options *Waits for the reply (synchronous)* and *Continues (asynchronous)*.
- Browser test (Task 8): from the checkout example, change the synchronous call–return to asynchronous, run, and see the caller's "Blocked in calls" fall to 0 in the time table while the workload still completes.
