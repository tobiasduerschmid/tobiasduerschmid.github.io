# Architecture Studio Watchdogs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Ping/echo and Heartbeat executable in Architecture Studio: components that crash and start, watchdog components that restart them, and results that show uptime and time to repair.

**Architecture:** The document gains optional fields and two connector kinds. The engine gets a per-component life cycle in the simulator and a watchdog protocol in its own module behind an environment interface, the way `connector-runtime.ts` sits behind `ConnectorEnvironment`. Monitoring messages are system work and never touch a workload's counts. The editor gets pure modules (the watch edit, availability rows and findings, timeline bands) with thin rendering on the existing surface, properties and results code.

**Tech Stack:** ES modules in `js/architecture-studio/` (no framework), TypeScript engine bundled by esbuild into the checked-in `analysis.mjs`, CSS modules under `css/`, Node's test runner for units, Playwright for the browser.

**Spec:** `docs/superpowers/specs/2026-12-02-architecture-studio-watchdogs-design.md`. Read it before any task. Section numbers below refer to it.

## Global Constraints

- Work in the worktree `.claude/worktrees/studio-watchdogs` on branch `feature/studio-watchdogs`, cut from `origin/master`. No commits until the user asks. Every task ends with the checkpoint commands instead of a commit.
- Two workers run side by side. The **engine worker** owns `js/architecture-studio/*.ts`, `model.mjs`, `studio-dsl-*.mjs` and the unit tests of Tasks 1 to 4, and is the only one who runs `npm run build:architecture-studio`. The **editor worker** owns every other `*.mjs`, the include, the CSS, the browser tests and the docs. Neither edits the other's files; a needed change goes into the shared notes folder as a request.
- **Existing designs must not change.** With `mttfMs` and `startupMs` absent, every existing unit, oracle and browser test passes with its expected numbers untouched. Only tests that list `rejectedBy` keys, connector kinds or catalog entries may gain the new names.
- Interval and timeout are stored only in `ComponentType.watch`. Nothing else keeps a copy.
- The version 1 document only gains optional fields. Each has a declaration in the text syntax and round-trips through it.
- Engine rules: whole-nanosecond time (`simulation-time.ts`); crash times come only from `randomFor('crash:' + randomOrigin(instance))`; at one instant a crash or a start runs at `EventPriority.HostState`, a round at `Delivery`, and judging a ping or the expiry of a heartbeat timer at `Timeout`; a crash, an outage or a check is counted when it begins inside the observation window; `arrivals = observed + lost + pending` holds for every workload.
- WCAG 2.2 AA in light, dark and print. Native controls. Color never the only signal. Targets at least 24 by 24 CSS pixels. No horizontal page scroll at 320 px.
- Text at paragraph size: inherit, or `em` no smaller than `0.9em`. Never `rem`. Presentation only in CSS modules with the `--studio-*` custom properties, with a dark value and a print check for every new color.
- No new browser storage.
- Interface words: watchdog, watched component, ping, echo, heartbeat, interval, timeout, startup time, mean time to failure, mean time to repair, unnecessary restart, wrong suspicion. Write them out. No new abbreviation, so `_data/glossary.yml` stays as it is.
- Tagged values use the existing form `name = value unit`, as `delay = 3 ms` does.
- Tests select by role and accessible name, wait on conditions, and assert the spec's values only.
- Checkpoint after every task: `npm run check:architecture-studio` (engine tasks), `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/architecture-studio-*.test.js`, and for editor tasks `A11Y_INTERACTIVE_CHECKS=1 A11Y_INTERACTIVE_FEATURES=architecture-studio JEKYLL_PORT=4634 LANG=en_US.UTF-8 npx playwright test --project=chromium tests/architecture-studio*.spec.js --reporter=dot` (the overlay server on 4634 serves this worktree).

## Review Focus

1. **A watchdog that is itself down** (its host fails, or it crashes) while a watched component fails. When the watchdog serves again it must trust everything, detect the failure within interval plus timeout, and the component's outage must be counted once. Pinned in Task 3.
2. **A timeout no check can meet**, such as ping/echo with a 200 ms timeout over a link with 600 ms latency. The run must finish inside the event budget, the results must render the finding, and the band must cut off legibly. Pinned in Tasks 3 and 7.
3. **Nothing to measure**: a run shorter than the first interval, a component that can crash and never does, a watchdog that watches nothing. Tables read 0 or *Unavailable*, never `NaN`, and overlay rows are absent. Pinned in Task 7.
4. **Removing things under a watchdog**: delete a watched component, delete the watchdog, undo and redo across both. The document validates after every step and no attachment dangles. Pinned in Task 5.
5. **Saved designs**: a design from before this change opens and runs unchanged, and a design with a replicated watched component round-trips through the text syntax and the file with every replica still watched. Pinned in Tasks 1 and 4.

---

## File map

| File | Responsibility |
| --- | --- |
| `js/architecture-studio/watch.ts` (new) | Monitoring kinds, `detectionBounds`, `watchExpectations` |
| `js/architecture-studio/component-lifecycle.ts` (new) | A component's phases, outage bookkeeping, availability summary, timeline rows |
| `js/architecture-studio/watchdog-runtime.ts` (new) | Rounds, judging, heartbeat timers, grace, restart decisions, watch counts |
| `js/architecture-studio/watch-edits.mjs` (new) | The edit that connects a watchdog, and its inverses |
| `js/architecture-studio/watch-summary.mjs` (new) | Tagged values and derived sentences |
| `js/architecture-studio/diagram-properties-watch.mjs` (new) | Editor for the Watch element |
| `js/architecture-studio/availability-results.mjs` (new) | Availability rows, watchdog rows, findings |
| `js/architecture-studio/availability-timeline.mjs` (new) | Band segments and marks from the timeline |
| `js/architecture-studio/editor-availability.mjs` (new) | Renders the availability section |
| `scripts/tests/helpers/architecture-studio-watch-models.js` (new) | `watchedDesign(options)` for the unit tests |

---

### Task 1: Document, connector kinds, validation, text syntax and result types

Engine worker. This task fixes every name the editor worker depends on, so it finishes before Tasks 5 to 8 start.

**Files:**
- Create: `js/architecture-studio/watch.ts`, `scripts/tests/architecture-studio-watch-document.test.js`, `scripts/tests/helpers/architecture-studio-watch-models.js`
- Modify: `contracts.ts`, `named-connectors.ts` (protocols at :73, `checkedCounts` :316, `checkCallPairing` :328), `connector-elements.ts` (`presets` :59, `classifyElements` :135, `elementIssues`), `model.mjs` (`indexPorts` :149, `checkTypes` :106), `studio-dsl-structure.mjs:12`, `studio-dsl-behavior.mjs:105`, `analysis.ts` (exports); rebuild `analysis.mjs`

**Interfaces:**
- Produces, in `contracts.ts`:

```ts
export interface ComponentInstance { /* existing */ mttfMs?: number | null; startupMs?: number }
export type WatchMethod = 'ping-echo' | 'heartbeat';
export interface Watch {
  method: WatchMethod; intervalMs: number; timeoutMs: number; onFailure: 'restart' | 'report';
  /** Ping/echo: the output that sends pings. */ output?: string;
  /** Ping/echo: the input that takes echoes. Heartbeat: the input that takes heartbeats. */ input: string;
}
export interface ComponentType { /* existing */ watch?: Watch; heartbeats?: { output: string }[] }

// SimulatedInstance: rejectedBy gains componentDown; two optional members
export interface InstanceAvailability {
  uptime: MeanEstimate; failures: number; repair: ObservedDuration;
  /** Per closed outage, one sample each (0 when the part did not occur); the three add up to its repair time:
   *  failed on an up host, host down, starting. */
  detect: ObservedDuration; hostWait: ObservedDuration; startup: ObservedDuration;
  openOutages: number; unnecessaryRestarts: number; lostServingMs: number;
}
// availability?: InstanceAvailability   present when the instance or its host can fail
// monitoring?: { pingsAnswered: number; share: MeanEstimate }   present when it answered a ping
export interface SimulatedWatch {
  watchdog: string; component: string; method: WatchMethod;
  checksSent: number; checksAnswered: number; checksMissed: number;
  detected: number; detection: ObservedDuration;
  wrongSuspicions: number; wrongSuspicionMs: number; unnecessaryRestarts: number; undetectedAtEnd: number;
  expected: { minMs: number; maxMs: number };
}
export interface SimulatedWatchdog {
  id: string; messagesPerSecond: MeanEstimate; bytesPerSecond: MeanEstimate;
  busiestLink: { id: string; share: number } | null; watches: SimulatedWatch[];
}
export interface SimulatedPool { members: string[]; anyServing: MeanEstimate }
export interface AvailabilityTimeline {
  horizonMs: number;
  rows: { id: string; role: 'component' | 'watchdog';
    intervals: { state: 'serving' | 'failed' | 'starting' | 'host-down'; fromMs: number; toMs: number }[] }[];
  marks: { timeMs: number; watchdog: string; component: string; kind: 'restart' | 'unnecessary-restart' | 'suspect' }[];
  /** Intervals and marks beyond the budget of 400 per row and 400 marks. */
  omitted: number;
}
// AnalysisResult.simulated gains watchdogs?: SimulatedWatchdog[] and pools?: SimulatedPool[]
// AnalysisResult gains availabilityTimeline?: AvailabilityTimeline (first run only)
// ExactService.status gains 'covers-host-failures-only'
```

- Produces, in `named-connectors.ts`: kinds `'ping-echo'` (label `Ping/echo`; roles `watchdog` input Ping request, `monitored` output Ping request, `answer` input Echo reply, `report` output Echo reply; defaults `{ delayMs: 0, replyDelayMs: 0 }`) and `'heartbeat'` (label `Heartbeat`; roles `monitored` input Heartbeat, `watchdog` output Heartbeat; defaults `{ delayMs: 0 }`). Presets in `connector-elements.ts`: ping-echo is the call–return preset with `callerWaits: false`, heartbeat is `fanout('all')`. `classifyElements` returns the base for these two kinds. A resolved Ping/echo connector's Reply element carries the attached watchdog's `timeoutMs`.
- Produces, in `watch.ts`, exported from `analysis.ts`:
  - `isMonitoringKind(kind: string): boolean`
  - `detectionBounds(watch: Pick<Watch, 'method' | 'intervalMs' | 'timeoutMs'>, travelMs: number, answerMs = 0): { minMs: number; maxMs: number }`. Ping/echo: `max(0, T − t − a)` and `P + T`. Heartbeat: `T + t − P` and `T + t`.
  - `watchExpectations(model: ArchitectureModel): { watchdog: string; component: string; method: WatchMethod; travelMs: number; answerMs: number; minMs: number; maxMs: number }[]`, on the elaborated model. `travelMs` is the connector's transfer delay plus the uncongested network time of one monitoring message between the two hosts. `answerMs` is the longest outcome of the watched component's ping handler.
- Produces, validation messages (path, then sentence):

| Path | Message |
| --- | --- |
| `instances[i].mttfMs` | Enter a mean time to failure above 0 ms, or leave it empty for a component that never crashes. |
| `instances[i].startupMs` | Enter a startup time of 0 ms or more. |
| `types[i].watch.intervalMs`, `.timeoutMs` | Enter a time above 0 ms. |
| `types[i].watch.timeoutMs` | For ping/echo, enter a timeout shorter than the interval. |
| `types[i].watch.timeoutMs` | For heartbeat, enter a timeout longer than the interval. |
| `types[i].watch.output` | Choose an output with event Ping. |
| `types[i].watch.input` | Choose an input with event Echo. / Choose an input with event Heartbeat. |
| `types[i].heartbeats[j].output` | Choose an output with event Heartbeat. |
| `{connector}.attachments` | A monitoring connector has one watchdog. |
| `{connector}.attachments` | Attach the watchdog's Watch ports to the watchdog roles. |
| `{connector}.attachments` | Attach both the ping and the echo port of each watched component. |
| `{connector}.attachments` | A watchdog cannot watch itself. |
| `{connector}.attachments` | Attach a heartbeat output that has a Heartbeat routine. |
| `connectorTypes[i].elements` | A monitoring connector's elements are fixed. |

- Produces, text syntax: Component block `MeanFailure <time | never>;` and `Startup <time>;`. Component type `Watch { Method pingEcho | heartbeat; Interval <time>; Timeout <time>; OnFailure restart | report; Output <port>; Input <port>; }` and repeatable `Heartbeat <output>;`.
- Produces, test helper: `watchedDesign({ method = 'ping-echo', intervalMs = 1000, timeoutMs, onFailure = 'restart', delayMs = 10, replyDelayMs = 10, echoMs = 5, mttfMs = null, startupMs = 0, horizonMs = 10500, replications = 1, seed = 1, workload = false, monitorHost = null, link = null } = {})`. It returns a valid design with one host `Machine` that never fails, a watchdog `monitor`, a component `worker` (type `Worker`: input `receive`, output `send`, 10 ms of work, plus the monitoring ports), and the monitoring connector `watch`. `timeoutMs` defaults to 200 for ping/echo and 2000 for heartbeat. With `workload: true` it adds a periodic workload `jobs` every 100 ms from 50 ms. With `monitorHost: { mttfMs, mttrMs }` or `link: { latencyMs }` it puts `monitor` on a second host `Monitor`, joined to `Machine` by an explicit 1000 Mbps link with that latency (0 when only `monitorHost` is given).

- [ ] **Step 1: Write the failing tests** in `architecture-studio-watch-document.test.js`:
  - `a watched design validates for a run`: `validateArchitecture(watchedDesign(), { forRun: true })` equals `[]`, for both methods.
  - `validation names each mistake`: one case per row of the table above, each asserting that the issues include that path and sentence. Ping/echo with `timeoutMs: 1000, intervalMs: 1000` is one of the cases.
  - `the text syntax round-trips the new fields`: print and apply the Library and Architecture text of `watchedDesign({ mttfMs: 60000, startupMs: 1000 })`, as the existing text-syntax tests do, and compare with `deepEqual`.
  - `the Reply element of a Ping/echo connector carries the watchdog's timeout`: the resolved connector's Reply `timeoutMs` is 200, and 350 after the watch's timeout is set to 350.
  - `detection bounds`: `detectionBounds({ method: 'ping-echo', intervalMs: 1000, timeoutMs: 200 }, 10, 5)` equals `{ minMs: 185, maxMs: 1200 }`; `detectionBounds({ method: 'heartbeat', intervalMs: 1000, timeoutMs: 2000 }, 10)` equals `{ minMs: 1010, maxMs: 2010 }`.
  - `watch expectations`: for `watchedDesign()` the one entry has `travelMs: 10`, `answerMs: 5`, `minMs: 185`, `maxMs: 1200`.
  - `a design without the new fields is untouched` (Review Focus 5): every fixture model of `fixtures/architecture-studio-queueing-oracles.jsonl` validates and prints the same text as before the change.
- [ ] **Step 2: Run them.** Expected: FAIL, the helper's design is refused as an unknown connector kind.
- [ ] **Step 3: Implement** the types, kinds, presets, validation, text syntax and `watch.ts`. Monitoring kinds lift the one-callee rule for themselves only.
- [ ] **Step 4: Build and run.** `npm run build:architecture-studio`, then the checkpoint. Expected: PASS, and every earlier test unchanged.

### Task 2: A component's life cycle in the simulator

Engine worker. Spec section 1.

**Files:**
- Create: `js/architecture-studio/component-lifecycle.ts`, `scripts/tests/architecture-studio-lifecycle.test.js`
- Modify: `simulator.ts` (the host-only checks: `canAccept` :185, `observeTarget` :202, `scheduleHostTransition` :727, `scheduleTelemetry` :737, `changeHostState` :752, `abortHostJobs` :774, `admit` :866, `startAvailable` :896, `scheduleTimers` :960, `callerHandle` :1096, `hostOf` :1118, `routeSettlement` :1210), `reachability.ts:19`, `reliability.ts:85`, `analysis.ts`; rebuild `analysis.mjs`

**Interfaces:**
- Consumes: Task 1's types.
- Produces: `InstanceRuntime` knows its phase (`'serving' | 'failed' | 'starting'`) and has its own epoch; `restartInstance(instance): 'restarted' | 'unnecessary' | 'ignored'` on the run, for Task 3; the function `compileReachability` returns takes a fifth argument `isServing: (instance: string) => boolean`, default always true; `SimulatedInstance.availability`, `rejectedBy.componentDown`, the timeline's rows, and the exact status `'covers-host-failures-only'`.

- [ ] **Step 1: Write the failing tests** (`simulated(document)` as in `architecture-studio-measurements.test.js`):
  - `absent and default values give the same result`: for each oracle fixture, the result with `mttfMs: null, startupMs: 0` on every instance `deepEqual`s the result without them.
  - `a crashed component that nobody watches never serves again`: one component with `mttfMs: 1000` on a host that never fails, a periodic workload every 100 ms, horizon 60000 ms, 4 runs. Assert `availability.failures === 4`, `openOutages === 4`, `repair.n === 0`, `uptime.mean < 1`, `rejectedBy.componentDown > 0`, and conservation for the workload.
  - `a repaired host's components need their startup time`: host with `mttfMs: 5000, mttrMs: 500`, component with `startupMs: 300`, horizon 600000 ms. Assert `availability.startup.minMs === 300`, `detect.maxMs === 0`, and `repair.meanMs` equals `hostWait.meanMs + startup.meanMs` within 1e-6.
  - `a live dispatch does not send to a crashed target`: a round-robin balancer with live reports over two workers, one with `mttfMs: 2000`. Assert that worker's `rejectedBy.componentDown === 0` and the workload still completes requests after the crash.
  - `a blocking call to a crashed callee fails the caller`: a caller with a blocking call to a callee with `mttfMs: 1000`. Assert the caller's calls after the crash end as failed, as they do for a callee on a down host.
  - `readiness needs serving components`: a single path through a component with `mttfMs: 1000`. Assert the workload's `availability.mean < 1` and `firstFailures > 0`.
  - `exact laws cover host failures only`: with a crashing component on the workload's path, `exact.services[0].status === 'covers-host-failures-only'` and its `availability === null`; with the crashing component off every path of that workload, the status is `'calculated'`.
  - `the timeline covers the run`: for the second test, `availabilityTimeline.rows` has the component, its intervals are contiguous from 0 to the horizon, and the last one is `failed`.
  - `only a crash time makes a run stochastic`: `stochastic` is `true` with `mttfMs: 1000` and `false` for the same design without it.
- [ ] **Step 2: Run them.** Expected: FAIL on the missing `availability`.
- [ ] **Step 3: Implement.** Keep the phases, the outage bookkeeping and the timeline rows in `component-lifecycle.ts`; `simulator.ts` calls it at crash, restart, host failure, host repair and start. With startup time 0 a component of a repaired host serves inside `changeHostState`, before `transport.deviceRepaired`, so that the order of events for existing designs does not change. Readiness is re-evaluated on every phase change.
- [ ] **Step 4: Build and run** the checkpoint. Expected: PASS, earlier tests unchanged.

### Task 3: The watchdog runtime

Engine worker. Spec sections 2, 4 and 5.

**Files:**
- Create: `js/architecture-studio/watchdog-runtime.ts`, `scripts/tests/architecture-studio-watchdog-oracles.test.js`
- Modify: `simulator.ts`, `watch.ts`, `connector-runtime.ts` only where monitoring kinds must be skipped; rebuild `analysis.mjs`

**Interfaces:**
- Consumes: `restartInstance` and the phases of Task 2; the kinds and `watchExpectations` of Task 1.
- Produces: `simulated.watchdogs`, `SimulatedInstance.monitoring`, the timeline's marks.

How it fits the engine: a monitoring connector is not mounted with `mountConnector`. `watchdog-runtime.ts` reads the resolved connector's Transfer delay and reply delay and uses the simulator's transport through an environment interface of its own. A ping is system work: it is admitted to the watched component's queue and runs the component's ordinary ping handler, but it belongs to no workload, is never counted in a workload, and is measured under `monitoring`. The Watch element takes in echoes and heartbeats itself, with no handler and no queue place. A rejected ping reports nothing to the watchdog.

- [ ] **Step 1: Write the failing tests.** All use `watchedDesign`; "the watch" is `simulated.watchdogs[0].watches[0]`.
  - `ping/echo detects inside its bounds`: `{ mttfMs: 5000, startupMs: 300, horizonMs: 600000, replications: 4 }`. Assert `expected` equals `{ minMs: 185, maxMs: 1200 }`, `detection.n >= 300`, `detection.minMs > 185`, `detection.maxMs <= 1200`, `unnecessaryRestarts === 0`, `wrongSuspicions === 0`.
  - `heartbeat detects inside its bounds`: the same with `method: 'heartbeat'`. Assert `expected` equals `{ minMs: 1010, maxMs: 2010 }`, `detection.minMs > 1010`, `detection.maxMs <= 2010`, no unnecessary restart.
  - `time to repair is detection plus startup`: in both runs above, the worker's `availability.repair.meanMs` equals `detect.meanMs + startup.meanMs` within 1e-6, `startup.minMs === 300`, `startup.maxMs === 300`, `hostWait.maxMs === 0` and `openOutages <= replications`.
  - `uptime follows the renewal formula`: the worker's `uptime.mean` differs from `5000 / (5000 + repair.meanMs)` by less than 0.03.
  - `a timeout shorter than the round trip misses every check`: `{ delayMs: 150, replyDelayMs: 150 }` with timeout 200. Assert `checksAnswered === 0`, `checksMissed === checksSent`, `unnecessaryRestarts > 0`.
  - `an echo that arrives exactly at the timeout is in time`: `{ delayMs: 100, replyDelayMs: 95, echoMs: 5 }`. Assert `checksMissed === 0`.
  - `heartbeats are counted`: `{ method: 'heartbeat', horizonMs: 10500 }`. Assert `checksSent === 11`, `checksAnswered === 11` and `simulated.watchdogs[0].messagesPerSecond.mean` within 1e-9 of `11 / 10.5`.
  - `report only never restarts`: `{ onFailure: 'report', mttfMs: 5000, horizonMs: 60000 }`. Assert `detected >= 1`, the worker's `openOutages === 1` and `repair.n === 0`.
  - `report only counts wrong suspicions`: `{ onFailure: 'report', delayMs: 150, replyDelayMs: 150 }`. Assert `wrongSuspicions > 0` and `unnecessaryRestarts === 0`.
  - `no check during the grace period`: `{ mttfMs: 5000, startupMs: 5000, horizonMs: 600000 }`. Assert `unnecessaryRestarts === 0`.
  - `a watchdog that was down detects on its return` (Review Focus 1): put `monitor` on a second host with `mttfMs: 20000, mttrMs: 5000`, the worker with `mttfMs: 8000, startupMs: 300`. `watchedDesign({ monitorHost: { mttfMs: 20000, mttrMs: 5000 }, mttfMs: 8000, startupMs: 300, horizonMs: 600000 })`. Assert the worker's `repair.n + openOutages === failures`, and for every `restart` mark of the first run: the worker's `failed` interval that it ends began at most 1200 ms earlier, or `monitor`'s row was not `serving` at some time inside that interval and the mark is at most 1200 ms after `monitor` served again.
  - `a restart cannot revive a component on a down host`: give `Machine` `mttfMs: 20000, mttrMs: 3000` and put `monitor` on a second host with `monitorHost: { mttfMs: null, mttrMs: null }`. Assert the worker's `hostWait.maxMs > 0`, that no outage is shorter than its `hostWait`, and that the watch's restarts during a host outage are not counted as unnecessary.
  - `monitoring leaves workloads alone`: `{ workload: true }` with and without the watchdog and its connector gives `deepEqual` workload results, and `arrivals === observed + lost + pending`.
  - `pings are measured apart from requests`: `{ workload: true }`. Assert `monitoring.pingsAnswered === checksAnswered` for the worker and that its `execution.n` equals the workload's arrivals served, with no ping in it. Without a workload and with `echoMs: 5`, the worker's `occupancy.mean` is above 0, because answering pings occupies it.
  - `a hopeless timeout still finishes` (Review Focus 2): `watchedDesign({ link: { latencyMs: 600 }, horizonMs: 600000 })`, timeout 200. Assert the analysis returns, `checksAnswered === 0`, and `availabilityTimeline.omitted > 0`.
- [ ] **Step 2: Run them.** Expected: FAIL, `simulated.watchdogs` is undefined.
- [ ] **Step 3: Implement** the runtime: rounds from the moment the watchdog serves, one judgment per ping at its timeout, one timer per component for heartbeat, the grace period after a restart, *Report only*, and forgetting everything while the watchdog does not serve. Fill `busiestLink` from the bytes the watchdog's messages put on each link.
- [ ] **Step 4: Build and run** the checkpoint. Expected: PASS, earlier tests unchanged.

### Task 4: Watched components and the replication tactic

Engine worker. Spec section 3a.

**Files:**
- Create: `scripts/tests/architecture-studio-watch-replication.test.js`
- Modify: `design-rules-tactics.ts` (`point-bindings-only` :217), `tactic-applications.ts` (`planWithBindings` :155), `named-connectors.ts` (`expandConnectors` :408), `analysis.ts` and `simulator.ts` for `simulated.pools`; rebuild `analysis.mjs`

**Interfaces:**
- Produces: `simulated.pools`, one entry per replicated component that can fail, with `anyServing` as the share of the window in which at least one member served.

- [ ] **Step 1: Write the failing tests:**
  - `replicating a watched component watches every replica`: apply *Replicate and distribute* with two replicas to the `worker` of `watchedDesign({ mttfMs: 5000, startupMs: 300, workload: true })`. Assert three watches for `monitor`, each with `detected >= 1` over a 600000 ms run, and no open outage beyond one per run and member.
  - `a watchdog added later watches the replicas` (Review Focus 5): start from a replicated worker without a watchdog, add the watchdog and its connector to the authored design, and assert the same three watches. The design also round-trips through the Architecture text.
  - `the pool serves while one copy does`: `pools[0].members.length === 3` and `anyServing.mean` is at least every member's `uptime.mean`.
  - `other typed connectors still refuse replication`: the existing message "The named connector … attaches to this instance" for a component on a publish–subscribe connector.
  - `a watchdog cannot be replicated`: the same refusal for `monitor`.
- [ ] **Step 2: Run them.** Expected: FAIL with the refusal for the watched worker.
- [ ] **Step 3: Implement.** The bindings map ignores a component's attachments to monitoring kinds in the watched roles, and `expandConnectors` adds one pair of attachments per generated copy of a watched member.
- [ ] **Step 4: Build and run** the checkpoint. Expected: PASS.

### Task 5: Watchdog kinds and connecting

Editor worker. Starts when Task 1 is checked in to the worktree. Spec sections 2 and 3.

**Files:**
- Create: `js/architecture-studio/watch-edits.mjs`, `scripts/tests/architecture-studio-watch-edits.test.js`, `tests/architecture-studio-watchdogs.spec.js`
- Modify: `component-kinds.mjs:13`, `diagram-commands.mjs` (`diagramConnect` :419), `diagram-edits.mjs` (`diagramUpdate` :436, `diagramRemove` :447), `diagram-surface.mjs` (`finishConnection` :719, the card branch at :733), `diagram-editor.mjs:106`, `connector-catalog.mjs` (`typedConnectorKinds` :22, `drawChoices` :207, `connectorChoices` :231), `connector-conversion.mjs:225`, `diagram-projection.mjs` (`catalogTools` :32), `diagram-properties.mjs:65`, `diagram-properties-structure.mjs` (`instanceProperties` :63, for the group *Watched components*)

**Interfaces:**
- Consumes: Task 1's fields, kinds and `isMonitoringKind`.
- Produces, in `watch-edits.mjs` (each edit mutates a draft, as the functions of `diagram-connectors.mjs` do):

```js
export function watchdogMethod(model, instance)                 // 'ping-echo' | 'heartbeat' | null
export function monitoringConnector(model, scope, watchdogId)   // the watchdog's connector instance, or undefined
export function watchedComponents(model, scope, watchdogId)     // instance ids in attachment order
export function watchdogsOf(model, scope, componentId)          // watchdog instance ids
export function watchIssue(model, scope, watchdogId, targetNode) // null, or the sentence that refuses
export function watchComponent(model, scope, watchdogId, componentId) // returns { select, notice }
export function unwatchComponent(model, scope, watchdogId, componentId)
export function removeWatchdogConnector(model, scope, watchdogId)
```

- Kinds: `{ id: 'ping-echo-watchdog', label: 'Ping/echo watchdog', prefix: 'PingEchoWatchdog' }` with ports `ping` and `echo` and `watch: { method: 'ping-echo', intervalMs: 1000, timeoutMs: 200, onFailure: 'restart', output: 'ping', input: 'echo' }`; `{ id: 'heartbeat-watchdog', label: 'Heartbeat watchdog', prefix: 'HeartbeatWatchdog' }` with port `heartbeat` and `watch: { method: 'heartbeat', intervalMs: 1000, timeoutMs: 2000, onFailure: 'restart', input: 'heartbeat' }`. Descriptions: "Pings the components it watches every interval and restarts one that does not answer in time." and "Expects a heartbeat from every component it watches and restarts one that stays silent too long."
- `watchComponent` creates, when missing: the Library type `PingEcho` or `Heartbeat`, the watchdog's connector instance, the ports `ping` and `echo` with a 0 ms handler or the port `heartbeat` with a Heartbeat routine (the next free name when one is taken), the attachments, and `eventSizes` of 128 for Ping, Echo and Heartbeat. Its notice is "{watchdog} now watches {component}."
- A watchdog's Properties show a group *Watched components* with the field *Component to watch*, the button *Watch*, and per row the button *Stop watching {id}*.
- Refusals: "Open the assembly and watch its parts. A watchdog watches components, not assemblies." · "A watchdog cannot watch itself." · "{watchdog} already watches {component}." · for the *Connector type* field, both ways: "A monitoring connector belongs to its watchdog. Connect or disconnect the watchdog instead."
- The catalog lists Ping/echo and Heartbeat as disabled tools with the reason "Created by connecting a watchdog." *New connectors* and the *Connector type* choices leave them out. *Customize a copy* is not offered for them.

- [ ] **Step 1: Write the failing unit tests:**
  - `watching creates the connector, the ports and the attachments`: after `watchComponent` on a new design with one processor, the design validates for a run, the worker's type has `ping`, `echo` and a handler with duration 0, and `watchedComponents` returns `['Component1']`.
  - `a second component joins the same connector`; `a shared type gains its ports once`; `a taken port name gets the next free one`; `a second watchdog on the same component gets ports of its own`; `a watchdog can watch another watchdog`.
  - `unwatching removes the attachments and keeps the ports`; `removing the watchdog removes its connector`; `removing a watched component leaves a valid design` (Review Focus 4, each followed by `validateArchitecture(...)` equal to `[]`).
  - `each refusal has its sentence`.
  - `the catalog offers no monitoring connector to draw or convert to`.
- [ ] **Step 2: Run them.** Expected: FAIL, the module does not exist.
- [ ] **Step 3: Implement** `watch-edits.mjs`, the two kinds, and the catalog exclusions.
- [ ] **Step 4: Write the failing browser tests** in `architecture-studio-watchdogs.spec.js`, each with an accessibility checkpoint:
  - add *Ping/echo watchdog* from *More component kinds*; drag from its `ping` port onto a component card; the status reads "… now watches …" and the card shows `ping` and `echo` ports;
  - connect a second component under *Watched components* in Properties with the keyboard only;
  - **Undo** removes the connection in one step and **Redo** restores it; deleting the watchdog and undoing restores a valid design (Review Focus 4);
  - the *Connector type* field of the monitoring connector refuses a change with the sentence above and keeps its value;
  - a drop on an assembly is refused with its sentence.
- [ ] **Step 5: Implement** the surface callback (the card branch of `finishConnection` asks the editor first when the dragged port belongs to a Watch element), the `watched` patch in `diagramUpdate`, and the removal in `diagramRemove`.
- [ ] **Step 6: Run** the checkpoint. Expected: PASS.

### Task 6: Properties and notation

Editor worker. Spec sections 2, 3 and 6.

**Files:**
- Create: `js/architecture-studio/watch-summary.mjs`, `js/architecture-studio/diagram-properties-watch.mjs`, `scripts/tests/architecture-studio-watch-summary.test.js`
- Modify: `diagram-properties-structure.mjs` (`instanceProperties` :63), `diagram-properties-behavior.mjs:123`, `diagram-projection.mjs` (`memberNode` :85, `behavior` :402), `diagram-surface-markup.mjs` (`diagramNode` :218), `diagram-edits.mjs` (`updateNode` :298, `removeEntry` :408), `diagram-properties-connector-elements.mjs:86`, `connector-contracts.mjs`, `css/architecture-studio-uml.css`; extend `tests/architecture-studio-watchdogs.spec.js`

**Interfaces:**
- Consumes: `watch-edits.mjs`; `watchExpectations` from `analysis.mjs`.
- Produces, in `watch-summary.mjs`:

```js
export function watchdogTags(watch)      // ['interval = 1000 ms', 'timeout = 200 ms']
export function lifecycleTags(instance)  // [] by default; 'mean failure = 60000 ms' and 'startup = 1000 ms' for the values that are set
export function watchSentence(model, expectations, watchdogId)
```

- `watchSentence` returns one of: "{id} pings {n} components every {P} ms. A crash is detected at most {max} ms after it happens." · "{id} expects a heartbeat from {n} components every {P} ms. A crash is detected at most {max} ms after it happens." · "{id} watches no component yet. Drag from its port onto a component, or add one under Watched components." With *Report only* it appends " It reports failures and does not restart." `{max}` is the largest `maxMs` among the watchdog's expectations; "1 component" is singular.
- Field labels: *Mean time to failure (ms)* (empty means never) and *Startup time (ms)* in a group *Failure and startup* on every component; *Interval (ms)*, *Timeout (ms)* and *On failure* (*Restart the component*, *Report only*) in a group *Watch* on a watchdog, with the sentence under them.
- Canvas: a watchdog card shows `«watchdog»` and `watchdogTags`; any component card shows `lifecycleTags`. `diagramNode` renders `node.tags` for component cards as it does for typed connectors. The Behavior view shows the Watch element as a node *Watch* (not removable) and each Heartbeat routine as a node *Heartbeat routine* (removable while its port is unattached).
- The Reply element of a monitoring connector reads "Timeout: {T} ms, set by watchdog {id}." The connector's sentence is "The watchdog continues without waiting. Each watched component answers on its own, and an answer that is later than the watchdog's timeout counts as missed." for Ping/echo and "Each watched component sends on its own, and the watchdog does not answer." for Heartbeat.

- [ ] **Step 1: Write the failing unit tests** for the three functions with the values above, including the singular, the empty watchdog and *Report only*.
- [ ] **Step 2: Run them.** Expected: FAIL, the module does not exist.
- [ ] **Step 3: Implement** `watch-summary.mjs`.
- [ ] **Step 4: Write the failing browser tests:** setting *Timeout (ms)* to 350 changes the card's tag to `timeout = 350 ms`, the sentence to "at most 1350 ms", and the Reply element's line; a ping/echo timeout of 1000 with interval 1000 is refused with Task 1's sentence and the field keeps the attempted value; *Startup time (ms)* 1000 on a component shows `startup = 1000 ms`; the Behavior view of a heartbeat-watched type shows *Heartbeat routine*. Checkpoints in light and dark, and one at 320 px.
- [ ] **Step 5: Implement** the fields, the editor for Watch, the nodes and the tags.
- [ ] **Step 6: Run** the checkpoint. Expected: PASS.

### Task 6b: The Availability view

Editor worker. After Task 6. Spec section 6, "The Availability view". Tasks 5 and 6 put the watchdog kinds, the connecting, the tags and the Properties groups into the Architecture view; this task moves them into a view of their own and makes Architecture hide monitoring.

**Files:**
- Create: `js/architecture-studio/monitoring-filter.mjs`, `scripts/tests/architecture-studio-monitoring-filter.test.js`
- Modify: `_includes/architecture-studio.html` (the view switcher), `editor.mjs` (`openView`, `showDiagramLocation`), `diagram-projection.mjs` (`topology`, `kindTools`, `memberNode`), `diagram-editor.mjs`, `diagram-properties-structure.mjs` and `diagram-properties-watch.mjs` (the three groups), `diagram-edits.mjs` (the removal notice), `editor-hints.mjs`, `css/architecture-studio.css`; rewrite `tests/architecture-studio-watchdogs.spec.js` to work in the new view

**Interfaces:**
- Consumes: `watch-edits.mjs`, `isMonitoringKind`.
- Produces: the view `{ kind: 'topology', concern: 'availability' }` (with `assembly` as for Architecture), and in `monitoring-filter.mjs` (pure):

```js
export function isAvailabilityView(view)           // topology with concern 'availability'
export function availabilityViewOf(view)           // the Availability view of the same scope
export function hasMonitoring(model, scope)        // the scope has a watchdog or a monitoring connector
export function withoutMonitoring(graph, model)    // a copy of a topology graph without watchdog cards, monitoring connectors, their edges and the monitoring ports
export function isMonitoringElement(model, scope, target) // a diagram location the Architecture view does not show
```

- Both views use the Architecture view's saved positions for a scope, so an element sits at the same place in both.
- Architecture: the graph passes through `withoutMonitoring`; `kindTools` leaves out the watchdog kinds; cards carry no life-cycle tags; Properties show none of *Failure and startup*, *Watch*, *Watched components*.
- Availability: the unfiltered graph; a palette group *Watchdogs* with *Ping/echo watchdog* and *Heartbeat watchdog* and no other creation tool; the tags and the three Properties groups.
- The switcher button reads *Availability*. The view's hint: "Availability shows the Architecture diagram with what concerns availability: failure and startup times, watchdogs, and their Ping/echo or Heartbeat connectors. Add a watchdog from the palette, then drag from its port onto a component."
- `showDiagramLocation` opens the Availability view when `isMonitoringElement` says the target is not in Architecture.
- Removing a watched component in Architecture gives the notice "Removed {id} and its monitoring by {watchdog}." ("by {a} and {b}" for several).

- [ ] **Step 1: Write the failing unit tests:** `the filter removes watchdogs, monitoring connectors, their lines and the monitoring ports`; `everything else is untouched` (the rest of the graph `deepEqual`s the unfiltered one); `a diagram without monitoring is returned as it is`; `a replica of a watched component loses its monitoring ports too`; `a monitoring element is recognized by its location`.
- [ ] **Step 2: Run them.** Expected: FAIL, the module does not exist.
- [ ] **Step 3: Implement** the pure module.
- [ ] **Step 4: Write the failing browser tests**, each with an accessibility checkpoint: `Architecture shows a watched design without its monitoring` (no card named for the watchdog, no monitoring connector, no `ping` or `echo` port, no watchdog kind under *More component kinds*, no *Failure and startup* group); `Availability shows it and is where it is edited` (the existing tests of Tasks 5 and 6, run in this view); `an element sits at the same place in both views` (move a component in Availability and compare its place in Architecture); `a finding that names a watchdog opens Availability`; `removing a watched component in Architecture says what else went` and leaves a valid design; `an assembly's two diagrams follow the same rule`; `Deployment always shows a watchdog on its host` (with monitoring absent from Architecture, the Deployment view lists the watchdog under its host, and moving it to another host there is saved); no horizontal page scroll at 320 px in the new view.
- [ ] **Step 5: Implement** the view, the filter's use and the routing.
- [ ] **Step 6: Run** the checkpoint and the WCAG audit of Task 6. Expected: PASS.

### Task 7: Results, timeline, overlays and findings

Editor worker. The pure parts are written against hand-made results in Task 1's shapes; the browser tests need Task 3. Spec sections 5 and 6.

**Files:**
- Create: `js/architecture-studio/availability-results.mjs`, `js/architecture-studio/availability-timeline.mjs`, `js/architecture-studio/editor-availability.mjs`, `scripts/tests/architecture-studio-availability.test.js`, `tests/architecture-studio-availability.spec.js`
- Modify: `result-findings.mjs` (`resultFindings` :697, the cause sums at :110 and :434), `editor-results-summary.mjs` (`renderResultSummary` :319, `causeWords` :19), `editor-results.mjs` (`statuses` :106, the cause words at :159), `diagram-overlays.mjs` (`resultRows` :89), `editor.mjs` (`applyRemedy` :513), `css/architecture-studio-results.css`

**Interfaces:**
- Produces:

```js
// availability-results.mjs
export function availabilityRows(result, inspection) // [{ id, replicas, uptime, anyServing, failures, repairMs, detectMs, startupMs, hostWaitMs, openOutages, unnecessaryRestarts, rejectedDown, watchdogs }]
export function watchRows(result, inspection)        // [{ watchdog, component, method, detected, detection: { mean, min, max }, expected, checksSent, checksMissed, wrongSuspicions, undetectedAtEnd }]
export function availabilityFindings(facts)          // findings in the shape resultFindings returns
// availability-timeline.mjs
export function timelineBands(timeline, limit = 60)  // { rows: [{ id, role, segments: [{ state, start, width, fromMs, toMs }], marks: [{ at, kind, watchdog, timeMs }] }], omitted }
```

- Rows name the authored component and add its replicas together, as `timeRows` does; `uptime` is the mean over the copies and `anyServing` comes from `simulated.pools`. `start`, `width` and `at` are shares of the horizon from 0 to 1.
- Tables: **Availability** with columns Component, Uptime, Failures, Mean time to repair (ms), To detect (ms), To start (ms), Waiting for host (ms), Unnecessary restarts, Watched by. **Watchdogs** with columns Watchdog and component, Failures detected, Detection time (ms), Computed range (ms), Checks sent, Checks missed, Wrong suspicions, Undetected at end. The section sits after *Where the time goes* and is absent when no component can fail and there is no watchdog.
- The band: heading "Availability over time, first run", one row per timeline row, the legend words *Serving*, *Failed, not yet detected*, *Starting*, *Host down*, each state with its own pattern and color, marks for a restart and an unnecessary restart with text alternatives, and under it the table "Availability intervals, first run" with columns Element, State, From (ms), To (ms). When `omitted` plus the segments beyond `limit` is above 0, a line reads "{n} later intervals are not shown."
- Findings (ids, kinds and sentences; numbers formatted as the other findings format them):

| Id | Kind | Sentence | Remedy |
| --- | --- | --- | --- |
| `unwatched-crash:component:{id}` | risk | "{id} crashed and stayed down in {n} of {runs} runs, because no watchdog watches it." | `{ label: 'Watch with a watchdog…', kind: 'watch', target }` |
| `unrepaired:component:{id}` | risk | "{id} crashed and stayed down: {watchdog} reports failures and does not restart." | property `onFailure` on the watchdog |
| `repair-time:component:{id}` | sensitivity | "{id} takes {repair} ms to repair: {detect} ms to detect and {startup} ms to start. Detection depends on {watchdog}'s interval and timeout." | property `intervalMs` on the watchdog |
| `unnecessary-restarts:watch:{watchdog}:{id}` | risk | "{watchdog} restarted {id} {n} times while it was serving. Its timeout is {T} ms." | property `timeoutMs` on the watchdog |
| `monitoring-load:component:{id}` | tradeoff | "Answering pings takes {share}% of {id}'s time. A longer interval lowers this and lengthens the time to repair." | property `intervalMs` |
| `monitoring-load:link:{link}` | tradeoff | "{watchdog}'s monitoring messages use {share}% of {link}. A longer interval lowers this and lengthens the time to repair." | property `intervalMs` |
| `detected:watch:{watchdog}:{id}` | nonrisk | "{watchdog} detected all {n} failures of {id} within {max} ms." | |

  The tradeoff findings appear at a share of 10% or more. The nonrisk needs every failure detected and repaired, no unnecessary restart, and a largest detection time inside the computed range.
- Words for the new rejection cause: "component down". The new exact status reads "Unavailable: exact laws cover host failures only".
- Targets of the availability findings and their remedies are locations in the Availability view (Task 6b), and the overlay rows below appear in that view only.
- Overlay rows: a component that can fail adds " · up {uptime}% · repaired in {repair} ms" to its results row; a watchdog's row reads "{detected} detected · {n} unnecessary restarts".

- [ ] **Step 1: Write the failing unit tests** on hand-made results:
  - rows for one watched component, for a replicated one, and for a component whose only failures are its host's;
  - one test per finding, with its sentence and remedy, and one showing that a tradeoff finding is absent at 9%;
  - `nothing measured reads as nothing` (Review Focus 3): zero failures, zero checks and a watchdog that watches nothing give rows without `NaN`, no finding, and no overlay text;
  - `the band is cut off legibly` (Review Focus 2): 500 intervals with `limit` 60 give 60 segments and `omitted` of 440 plus the timeline's own.
- [ ] **Step 2: Run them.** Expected: FAIL, the modules do not exist.
- [ ] **Step 3: Implement** the two pure modules and hook the findings into `resultFindings`.
- [ ] **Step 4: Write the failing browser tests** with the example of Task 8 or an opened design from `watchedDesign`: the two tables show the engine's values for a named cell each; the band has one row per component that can fail and its table lists the same intervals; a finding's *Show in diagram* selects the watchdog and its remedy focuses *Interval (ms)*; the results overlay shows the uptime row; the section prints in the light palette (the print spec's pattern) and has no horizontal page scroll at 320 px. Checkpoints in light and dark.
- [ ] **Step 5: Implement** the rendering and CSS. Patterns distinguish the states without color, and print keeps them with `print-color-adjust: exact`.
- [ ] **Step 6: Run** the checkpoint. Expected: PASS.

### Task 8: Catalog cards, offers, example and documentation

Editor worker. Spec section 6.

**Files:**
- Modify: `tactic-catalog.mjs` (:11, :91–105, `tacticsFor` :163, `tacticCategoryFor`), `editor-tactic-catalog.mjs` (`card`), `editor-tools.mjs:352`, `editor.mjs`, `diagram-properties.mjs` (`appendTactics` :137), `diagram-context-menu.mjs:96`, the example group files spread into `examples.mjs:214`, `docs/architecture-studio.md`, `scripts/tests/architecture-studio-tactic-catalog.test.js`; extend `tests/architecture-studio-watchdogs.spec.js`

**Interfaces:**
- Consumes: `watchComponent` and the kinds of Task 5.
- Produces: a fourth catalog action, `watchdog(method)` giving `{ kind: 'watchdog', method }`, where `method` is `'ping-echo'`, `'heartbeat'` or absent for both.

- Catalog texts. Ping/echo: "A ping/echo watchdog pings the components it watches and restarts one that does not answer in time." Heartbeat: "A heartbeat watchdog expects a heartbeat from every component it watches and restarts one that stays silent." Monitor: "A watchdog is the Studio's monitor: a component that watches others." The constant `noObserver` goes away. Buttons: *Add a ping/echo watchdog* and *Add a heartbeat watchdog*; the Monitor card has both. The action adds a watchdog of that kind on the selected component's host and watches that component, or adds an unconnected watchdog when no component is selected. It opens the Availability view (Task 6b), where the new watchdog is shown.
- A component's Properties gain, under its tactics, the field *Watch with a watchdog* (the existing watchdogs, then *New ping/echo watchdog* and *New heartbeat watchdog*) and the button *Watch*. The context menu gains *Watch with a watchdog…*, which opens Properties on that field. The remedy kind `'watch'` of Task 7 does the same.
- Example `watched-worker`, titled "Watched worker · ping/echo and restart": a workload into `worker` (`mttfMs: 20000`, `startupMs: 1000`), a ping/echo watchdog `monitor` on a second host with the default interval and timeout, horizon 120000 ms.
- Documentation: a section "Watch components with a watchdog" after "Apply a tactic" with the life cycle, the two methods as section 4 states them, the bounds table, the modeled effects and the limits (crash failures only, restart at once, no routing by watchdog belief); the new fields in the text-syntax section; the two connectors in "Connector semantics"; the Availability section in "Read the result summary". The watchdog section also describes the Availability view of Task 6b, and the list of views at the top of the documentation gains it.

- [ ] **Step 1: Write the failing tests:** the catalog test asserts the three entries' `studio` and texts and that no entry uses the removed reason; the browser test uses *Add a ping/echo watchdog* from the card with a component selected and finds the watchdog watching it, then loads the example, runs it and reads a nonzero *Failures detected*.
- [ ] **Step 2: Run them.** Expected: FAIL on the `none` action.
- [ ] **Step 3: Implement** the action, the offers, the example and the documentation.
- [ ] **Step 4: Run** the checkpoint. Expected: PASS.

### Task 9: Final verification

Whoever finishes last, then the orchestrating session repeats it.

- [ ] Run `npm run check:architecture-studio`, the Studio unit tests and `NODE_PATH=<main checkout>/node_modules npm run test:unit`. Expected: all pass.
- [ ] Build the site into a scratch folder (`LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec jekyll build -d <scratch>`), serve it, and run the Studio browser tests with the accessibility checkpoints against it. Expected: all pass.
- [ ] Run `tests/wcag22-complete-audit.spec.js` with `WCAG_AUDIT_URL_FILTER='/SEBook/tools/architecture-studio'`, `tests/wcag22-print-audit.spec.js`, `tests/print-light-theme.spec.js` and `tests/ai-training-opt-out.spec.js`. Expected: all pass.
- [ ] Look at the canvas with a watchdog, its Properties, the Availability section and the band in light and dark, at 320 px, and in a printed PDF.
- [ ] `git diff --check` and a look at `git status` for stray files. Report what was not verified.

## Order and parallel work

Engine worker: Tasks 1, 2, 3, 4 in order. Editor worker: Tasks 5 and 6 once Task 1 is in the worktree, then Task 6b, the pure half of Task 7 in parallel with Tasks 2 and 3, its browser half after Task 3, then Task 8. Task 9 last.
