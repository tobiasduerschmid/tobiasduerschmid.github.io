# Architecture Studio: scheduling, outages at a set time, warm spares, mission mode

**Goal.** Let Architecture Studio express a host's scheduling policy, a host outage at a set time and a warm spare, and let a parent page embed the Studio with an exercise's restrictions, so that Stargazer can drop its three stand-in functions and its coach-panel controls.

**Approach.** Each feature is a general Studio feature, shipped alone in this order: model and validation, text form, simulator, results, forms, catalog, manual and SE Book sentences. Every new field is optional and its absence is today's behaviour, proven by a before-and-after comparison of every shipped design. Mission mode reuses the exercise page's offer and given-part machinery (`studioOffer`, `exerciseRulesFor`, `designRefusal`) for an exercise-shaped object built from the host object; it adds no second rule set.

**Implements.** `docs/superpowers/specs/2026-12-20-stargazer-exercises-design.md` §7, §10, §18 stage 5, §19; `docs/stargazer-exercises.md` "What this needs from Architecture Studio".

## Global constraints

- Worktree `/Users/tobiasduerschmid/Projects/tobiasduerschmid.github.io/.claude/worktrees/studio-mission`, branch `feature/studio-mission-features`, from `master` (831d4456 or newer). `MAIN` below is the main checkout, `WT` the worktree, `S` your session scratchpad.
- No commit, staging, push or branch switch in `MAIN`. No commit in `WT` until Tobias asks (last task).
- Never edit `MAIN`'s five uncommitted files (`diagram-overlays.mjs`, `editor-auto-run.mjs`, `editor-review.mjs`, `editor-top-row.mjs`, `editor.mjs`); edit their copies in `WT` only.
- After any `.ts` edit: `npm run build:architecture-studio && npm run check:architecture-studio` in `WT`.
- Every new field absent ⇒ results byte-identical to master for every shipped design (Task 0 script `--compare`).
- No `rem` font sizes; new CSS uses inherited sizes or `em`; base, `html.dark-mode` and `@media print` stay coherent; no inline `style` except computed custom properties as today.
- No new free-text field, so `js/architecture-studio/field-definitions.mjs` gains no entry; new number fields have no placeholder; what a blank field means goes in the `studio-help` sentence beside it.
- Unit tests: `cd $WT && LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 NODE_PATH=$MAIN/node_modules node --test scripts/tests/architecture-studio-*.test.js scripts/tests/field-hints.test.js`.
- Browser tests: `cd $WT && JEKYLL_PORT=46420 PLAYWRIGHT_SERVE_BUILT_SITE=1 A11Y_INTERACTIVE_CHECKS=1 A11Y_INTERACTIVE_FEATURES=architecture-studio npx playwright test --project=chromium <specs>` against the overlay server of Task 0. Never port 4000.
- Skills every implementer reads before starting a task: `maintainable-code`, `test-design` (and its `references/playwright.md` for specs). Further skills are named per task.

## Review focus

Each is pinned by a test in the task named.

1. **A warm spare on the same host as the replica it stands in for** (Kite's patch): an outage of that host takes both down; no takeover happens and the pool reports one missed takeover. Pinned in Task 3.4.
2. **Monitoring work under a non-default policy on a loaded host**: pings rank ahead of workload jobs, so a backlog causes no wrong suspicions; under first come, first served the same backlog does. Pinned in Task 1.2.
3. **An outage at a set time on a host that also fails at random**: the random draws are unchanged, and the host is up only when both have ended. Pinned in Task 2.2.
4. **A mission that gives a whole host record**: changing only a new field of it (scheduling, an outage) is refused, although no given path names that field. Pinned in Task 4.1.
5. **Saving a host or workload in the older Model forms** (Deployment forms, Workload forms) keeps `scheduling`, `outages` and `priority`, which `readFields` would otherwise drop. Pinned in Tasks 1.4 and 2.4.

## Likely conflicts with the uncommitted changes in MAIN

The embedded host object itself (`embeddedHost`, `embeddedState`, `publish`, `connect`) exists only as an uncommitted change in `MAIN`'s `editor.mjs`. A worktree from `master` does not have it.

| File | Uncommitted hunks (MAIN) | This plan touches | Risk |
|---|---|---|---|
| `editor.mjs` | 127–135, 175–181, 579–616, 1299, 1565–1584 | Task 4.2 only: lines next to 166–177, 1509, and the `connect` call | High; Task 4.0 gates it |
| `diagram-overlays.mjs` | 194–225 (storage) | `componentResultText`/`availabilityResultText`/`hostResultText` (lines 28–66) in Tasks 1.4, 3.6 | Low: separate hunks |
| `editor-auto-run.mjs`, `editor-review.mjs`, `editor-top-row.mjs` | storage, review fields, resize | Nothing | None |

Features 1–3 never touch `editor.mjs`.

---

## Task 0: Worktree, baseline and test harness

No source change. Skills: `superpowers:using-git-worktrees`.

- [ ] Create the worktree: `git -C $MAIN worktree add .claude/worktrees/studio-mission -b feature/studio-mission-features master`.
- [ ] ArchUML: `sha=$(git -C $MAIN ls-tree HEAD js/ArchUML | awk '{print $3}')`; if `git -C $MAIN/js/ArchUML cat-file -e $sha` fails, `GIT_TERMINAL_PROMPT=0 git -C $MAIN/js/ArchUML fetch origin $sha`; then `git -C $MAIN/js/ArchUML archive $sha | tar -x -C $WT/js/ArchUML`.
- [ ] Write `$S/studio-baseline.mjs` (outside the repository): imports `$WT/js/architecture-studio/analysis.mjs`, `examples.mjs` (`studioExamples`), `availability-examples.mjs` (`availabilityExamples`), and the `start.design` text of every `_data/studio_exercises/*.yml` and every design text in `_data/studio_tours/*.yml` (parsed with `parseDesignDsl`); for each design writes `JSON.stringify(analyzeArchitecture(model))` and `printDesignDsl(model)`. `--write <file>` saves, `--compare <file>` exits 1 naming each design whose result or text differs.
- [ ] Run `node $S/studio-baseline.mjs --write $S/baseline.json` now, before any change.
- [ ] Run the unit tests (global constraints); record failures in `$S/baseline-failures.txt`.
- [ ] Build the site from the working tree: `rsync -a --exclude .git --exclude _site --exclude node_modules $WT/ $S/build-src/`, archive ArchUML into it as above, `cd $S/build-src && LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 NODE_PATH=$MAIN/node_modules bundle exec jekyll build -d $S/site` (3–6 min). Rebuild after any change to `_includes/`, `_layouts/` or `head.html`.
- [ ] Write `$S/overlay-server.mjs`: a Node `http` server on `127.0.0.1:46420` serving `$S/site`, except `/js/architecture-studio/**` and `/css/architecture-studio*.css`, which it reads live from `$WT`; resolves `foo` → `foo.html` → `foo/index.html`. Check the port first: `lsof -nP -iTCP:46420 -sTCP:LISTEN`.
- [ ] `ln -s $S/site $WT/_site` (for `tests/wcag22-complete-audit.spec.js`; never stage it).
- [ ] Run every `tests/architecture-studio*.spec.js`; record failures. A lone `nested-visual.spec.js:213` detach flake or a `newPage` timeout under load is not a regression.

**Proof that existing designs are unchanged**, used by every later task: `node $S/studio-baseline.mjs --compare $S/baseline.json` exits 0, and these existing tests stay green: `architecture-studio-queueing-oracles`, `-watchdog-oracles`, `-simulator`, `-examples`, `-watch-replication`, `-exercises`, and `-dsl` ("every shipped design can be reopened from standalone DSL").

---

## Feature 1: A host's scheduling policy

Decisions: the policy is a host property `scheduling`: `'arrival'` (default, absent), `'priority'`, `'deadline'`. Priority is a workload property `priority`, a whole number 0–9, higher served first, absent = 0; every job a request causes carries its workload's priority. The deadline is the request's absolute completion deadline (arrival + the workload's `deadlineMs`), which every job of the request carries; milestone deadlines do not count. Non-preemptive: the choice is made only when a lane is free. Rank, first key first: a reply resuming its caller (continuation); monitoring work (pings); then priority (higher first) or deadline (earlier first); ties by admission order. Under `'arrival'` the code path stays exactly today's (`queue[0]`, oldest across instances).

Labels: field **Scheduling** with options **First come, first served** / **Fixed priority** / **Earliest deadline first**; workload field **Priority**; DSL `Scheduling arrival|priority|deadline;` in a `Host` block and `Priority <n>;` in a `Workload` block; results column **Scheduling** and **Started ahead of an earlier arrival** in *Simulated host metrics*, shown only when a host's policy is not first come, first served.

### Task 1.1: Model and validation

Files: modify `js/architecture-studio/contracts.ts`, `js/architecture-studio/model.mjs`; test `scripts/tests/architecture-studio-model.test.js`.

Produces: `export type SchedulingPolicy = 'arrival' | 'priority' | 'deadline'`; `Host.scheduling?: SchedulingPolicy`; `Workload.priority?: number`; `SimulatedHost.scheduling?: Exclude<SchedulingPolicy, 'arrival'>`, `SimulatedHost.reordered?: number`.

- [ ] Failing test `'a host's scheduling and a workload's priority are checked'`: `validateModel` of a valid design with `hosts[0].scheduling = 'fifo'` returns `[{ path: 'hosts[0].scheduling', message: 'Choose first come, first served, fixed priority or earliest deadline first.' }]`; `workloads[0].priority = 10` and `= 1.5` each return path `workloads[0].priority`, message `'Enter a whole number from 0 to 9.'`; `scheduling: 'deadline'` with `priority: 9` returns `[]`.
- [ ] Run, see it fail. Implement in `checkHosts` and `checkWorkloads` (`checkInteger(priority, 0, 9, …)` when defined). Run, see it pass; run the Task 0 compare.

### Task 1.2: Simulator

Files: create `js/architecture-studio/lane-scheduling.ts`; modify `simulator.ts` (`startAvailable`, `startService`, `HostRuntime`, `Measurements`), regenerate `analysis.mjs`; create `scripts/tests/architecture-studio-scheduling.test.js`.

Consumes: `Job` (`order`, `continuation`, `invocation.packet.{workload, deadline}`), `isSystemWork`.
Produces:
```ts
export type Waiting = { order: number; continuation: boolean; system: boolean; priority: number; deadline: Ticks };
/** Negative when `a` goes first. Total order; ties by `order`. */
export function compareWaiting(policy: Exclude<SchedulingPolicy, 'arrival'>, a: Waiting, b: Waiting): number;
/** Index in `queue` of the job the instance offers next; 0 under 'arrival'. */
export function offeredIndex(policy: SchedulingPolicy, queue: readonly Waiting[]): number;
```
`startService(job, index)` removes `queue[index]` (`splice`) instead of `shift()`. `reordered` counts starts, of jobs whose request arrived in the window, where a job with a lower `order` was offered by another instance or waited in the same queue.

- [ ] Failing test `'each policy picks the next job by its own rule'`: host `cpu` (1 lane), instance `worker` (queue 8, one handler of 10 ms emitting `done`), four `once` workloads to `worker.start`/`worker.done`: A start 0 deadline 100; B start 1 deadline 25; C start 2 deadline 100 priority 5; D start 3 deadline 20; horizon 100, 1 replication. Assert mean latencies `{A,B,C,D}`: arrival `{10,19,28,37}`; priority `{10,29,18,37}`; deadline `{10,29,38,17}`. Host result: arrival has no `scheduling` or `reordered` key; priority `{ scheduling: 'priority', reordered: 1 }`; deadline `{ scheduling: 'deadline', reordered: 1 }`.
- [ ] Failing test `'equal ranks keep arrival order'`: two workloads, same priority 3, starts 1 and 2, both queued behind a job started at 0; finish order under `'priority'` is start 1 then start 2.
- [ ] Failing test `'monitoring work goes first under a policy'` (Review focus 2): `watchedDesign({ method: 'ping-echo', onFailure: 'report', workload: true, horizonMs: 3000 })` from `helpers/architecture-studio-watch-models.js`, then set worker queue 64 and the workload `jobs` to periodic every 2 ms from 0 until 1000 (10 ms of work each, so the backlog exceeds the 200 ms timeout); under `scheduling: 'arrival'` the watch of `worker` has `wrongSuspicions > 0`; under `'deadline'` and under `'priority'`, `wrongSuspicions === 0`.
- [ ] Run, see them fail. Implement. Build, run, see them pass; Task 0 compare exits 0.

### Task 1.3: Text form

Files: modify `studio-dsl-views.mjs` (`host` and `workload` records), `studio-dsl-reference.mjs` (one sentence each); test `scripts/tests/architecture-studio-dsl.test.js`.

- [ ] Failing test `'a host's scheduling and a workload's priority round-trip as text'`: a design with `scheduling: 'deadline'` and `priority: 4` prints a `Host` block containing `Scheduling deadline;` and a `Workload` block containing `Priority 4;`; `parseDesignDsl(printDesignDsl(design))` deep-equals the design; a design without them prints neither keyword; `Scheduling fifo;` fails with a message naming `arrival, priority, deadline`.
- [ ] Implement with `property('Scheduling', 'scheduling', alternatives('arrival', 'priority', 'deadline'))` and `property('Priority', 'priority', number)`; print nothing for an absent field. Run; Task 0 compare (DSL text) exits 0.

### Task 1.4: Forms, results, overlay, catalog, browser test

Skills: `wcag-aa-compliance`, `light-dark-mode`.

Files: modify `diagram-properties-structure.mjs` (`hostProperties`: select `scheduling` in `main`), `diagram-properties-workload.mjs` (`stimulusFields`: number `priority`, `{ optional: true, integer: true, max: 9 }`), `editor-forms.mjs` (`hostFields`, `workloadFields`: same fields), `editor-results.mjs` (*Simulated host metrics* columns), `result-findings.mjs` (`hostRows` carries `scheduling`, `reordered`), `diagram-overlays.mjs` (`hostResultText`: append ` · N ahead of earlier arrivals` when `reordered > 0`), `concepts.mjs` (`scheduling` with `choices` for the three option labels, `priority`), `proposal-display.mjs` (`scheduling: 'Scheduling'`, `priority: 'Priority'`), `tactic-catalog.mjs`; tests `architecture-studio-concepts.test.js` (add `['scheduling', schedulingLabels]` to the choice lists), `architecture-studio-tactic-catalog.test.js`, `architecture-studio-overlays.test.js`, new `tests/architecture-studio-scheduling.spec.js`.

Produces: new `js/architecture-studio/scheduling-labels.mjs` exporting `schedulingLabels = { arrival: 'First come, first served', priority: 'Fixed priority', deadline: 'Earliest deadline first' }`, read by both forms, the results table and the concepts test. Choosing *First come, first served* removes the field from the record; an empty Priority removes `priority`.

Catalog: *Schedule resources* → `inStudio: 'A host’s scheduling policy chooses which waiting job a free lane takes next; a dispatch output’s routing policy chooses which target takes each request.'`, `studio: property('host', 'scheduling')`. *Prioritize events* → `inStudio: 'A workload’s priority decides which of its requests a host that schedules by fixed priority serves first.'`, `studio: property('workload', 'priority')`.

- [ ] Failing unit assertions: `studio('Prioritize events')` deep-equals `{ kind: 'property', element: 'workload', field: 'priority' }` (replaces the old reason assertion); `studio('Schedule resources')` deep-equals `{ kind: 'property', element: 'host', field: 'scheduling' }`; `hostResultText({ utilization: 0.5, reordered: 3 })` is `'50% busy · 3 ahead of earlier arrivals'`.
- [ ] Failing spec `'a host schedules by earliest deadline and the results say so'`: open Deployment, select a host, choose *Earliest deadline first* under **Scheduling** by `getByLabel`, run; the *Simulated host metrics* table has a **Scheduling** cell `Earliest deadline first`. Then Menu → *Deployment forms*, save the same host unchanged; the DSL view (Menu → *Model DSL*) still contains `Scheduling deadline;` (Review focus 5). Same for a workload's Priority through *Workload forms*.
- [ ] Spec `'Show where to change it for Schedule resources focuses Scheduling'`.
- [ ] Implement; run unit and spec; run `tests/architecture-studio-overlays.spec.js`, `-results-summary.spec.js`, `-workload-scenario.spec.js`; `WCAG_AUDIT_URL_FILTER='/SEBook/tools/architecture-studio' … tests/wcag22-complete-audit.spec.js`; check the host form in light and dark mode in the browser.

### Task 1.5: Manual and SE Book

Skills: `sebook-authoring`.

Files: `docs/architecture-studio.md` (new subsection "Schedule a host's lanes" under "Deploy the components": the three policies, the rank order, ties, non-preemption, the results columns; change the example in "Apply a tactic" from *Prioritize events* to *Spare*; under "Time, ties, and estimates" add the rank to "A hand-off precedes the next start"); `SEBook/architectural_tactics.md` lines 210, 220 (table cells: "A workload's priority, on a host that schedules by fixed priority"; "A host's scheduling policy, and the routing policy of a dispatch output"), 249 (replace the sentence with how the Studio expresses it and that starvation shows in the low-priority workload's on-time share), 343 (add the host policy). No heading changes.

- [ ] `grep -n "first come, first served" docs/architecture-studio.md SEBook/architectural_tactics.md` returns only sentences that describe the default. Run `architecture-studio-concepts.test.js` (chapter links).

---

## Feature 2: An outage at a set time

Decisions: a host property `outages: { atMs, forMs }[]` (absent = none), at most 16, `atMs ≥ 0`, `forMs > 0`, no two overlapping on one host (touching is allowed). The host is up when its random process is up **and** it is in no outage; the random process keeps running and drawing during an outage, so draws are unchanged. Outage events use `EventPriority.HostState`. Trace: `Host failed` / `Host repaired` with detail `An outage at a set time begins` / `An outage at a set time ends`. Instances on a host with outages report availability as on a host with a failure rate. Exact laws leave outages out and the results say so.

Labels: in the host's **Failure and repair** disclosure, rows **Outage at a set time** with fields **Starts at (ms)** and **Lasts (ms)**; DSL `Outage At 3000 ms For 1000 ms;` in a `Host` block; timeline sentence *Outage of {host} from {from} ms to {to} ms.*; exact-law note *The exact laws leave out outages at a set time; the simulated results include them.*

### Task 2.1: Model and validation

Files: `contracts.ts` (`HostOutage { atMs: number; forMs: number }`, `Host.outages?: HostOutage[]`, `AvailabilityTimeline.outages?: { host: string; fromMs: number; toMs: number }[]`), `model.mjs`; test `architecture-studio-model.test.js`.

- [ ] Failing test `'a host's outages are checked'`: `outages: [{ atMs: -1, forMs: 5 }]` → path `hosts[0].outages[0].atMs`; `forMs: 0` → `hosts[0].outages[0].forMs`; `[{ atMs: 0, forMs: 10 }, { atMs: 5, forMs: 10 }]` → path `hosts[0].outages[1]`, message `'Outages of one host must not overlap.'`; 17 rows → `'Enter a list with at most 16 items.'`; `[{ atMs: 0, forMs: 10 }, { atMs: 10, forMs: 5 }]` → `[]`.
- [ ] Implement (`rows(host.outages, …, 16)`, `checkQuantity`, overlap after sorting by `atMs`). Pass; compare.

### Task 2.2: Simulator and timeline data

Files: `simulator.ts` (`HostRuntime.randomUp`, `HostRuntime.plannedDown`; `scheduleHostTransition` reads `randomUp`; new `scheduleOutages(host)` called from `run()`; `changeHostState` split into `setHostUp(host: HostRuntime, cause: 'random' | 'outage-begins' | 'outage-ends')` that acts only when the effective state changes; `Measurements` counts hosts with outages as failing; `availabilityTimeline()` adds `outages`), regenerate; create `scripts/tests/architecture-studio-outages.test.js`.

- [ ] Failing test `'an outage at a set time takes the host down for exactly its duration'`: host `cpu` with `outages: [{ atMs: 20, forMs: 30 }]`, worker 10 ms, periodic workload every 10 ms from 0 until 100, deadline 100, horizon 100. Assert: host availability mean `0.7`; `result.stochastic === false`; worker availability `failures === 1`, `repair.meanMs === 30`; worker timeline intervals `[{serving,0,20},{host-down,20,50},{serving,50,100}]`; `availabilityTimeline.outages` deep-equals `[{ host: 'cpu', fromMs: 20, toMs: 50 }]`; workload `arrivals 10`, `observed 6`, `lost 4`.
- [ ] Failing test `'an outage leaves the random draws alone'` (Review focus 3): host with `mttfMs: 50, mttrMs: 50`, horizon 1000; (a) with `outages: [{ atMs: 2000, forMs: 10 }]` the result deep-equals the result without outages; (b) for seeds 1–20 with `outages: [{ atMs: 100, forMs: 100 }]`, every worker interval overlapping [100, 200] is `host-down`, and at 200 the worker serves exactly when it serves at 200 in the same seed without the outage.
- [ ] Implement; pass; Task 0 compare.

### Task 2.3: Text form

Files: `studio-dsl-views.mjs` (`host` gains `slot('Outage', 'outages', outage, repeat('Outages'))` with `outage = record(['At', ['atMs', milliseconds], 'For', ['forMs', milliseconds]])`), `studio-dsl-reference.mjs`; test `architecture-studio-dsl.test.js`.

- [ ] Failing test `'outages at a set time round-trip as text'`: two outages print as `Outage At 3000 ms For 1000 ms;` and `Outage At 9000 ms For 500 ms;` in that order and parse back deep-equal; a host without outages prints no `Outage`.
- [ ] Implement; pass; compare.

### Task 2.4: Forms, results, timeline rendering, catalog, browser test

Skills: `wcag-aa-compliance`, `light-dark-mode`, `print-light-mode`.

Files: `diagram-properties-structure.mjs` (`hostProperties`: `editRows` inside the *Failure and repair* disclosure, label `outage at a set time`, rows of two `numberField`s, help sentence *An outage at a set time is the same in every run.*), `editor-forms.mjs` (`hostFields` keeps `outages` unchanged: read returns `{ ...record, ...readFields(fields) }`), `editor-availability.mjs` (one `<p>` per outage before the bands, from `timeline.outages`), `editor-results.mjs` (exact-law note under *Exact host reliability* when any host has outages), `concepts.mjs` (`outage-at-a-set-time`), `proposal-display.mjs` (`outages: 'Outages at a set time'`), `tactic-catalog.mjs` (*Removal from service* reason becomes `'An outage at a set time takes a host out of service, but the Studio has no latent faults for it to clear.'`; still `none`); tests: new `tests/architecture-studio-outages.spec.js`, `architecture-studio-tactic-catalog.test.js`.

- [ ] Failing spec `'an outage at a set time shows in the availability results'`: in Deployment, open the host's *Failure and repair*, add an outage at 2000 ms lasting 1000 ms, run; Results show the sentence `Outage of <host> from 2,000 ms to 3,000 ms.`, the worker's band contains a *Host down* interval from 2,000 to 3,000 ms in the interval table, and the *Availability* table row has `Failures` 1. Save the host through *Deployment forms*; *Model DSL* still shows `Outage At 2000 ms For 1000 ms;` (Review focus 5). Keyboard only: add and remove an outage row.
- [ ] Implement; pass; run `architecture-studio-availability.spec.js`, `-watchdogs.spec.js`, `-tour-plan-for-failure.spec.js`; scoped WCAG audit; print preview of Results is light.

### Task 2.5: Manual and SE Book

Skills: `sebook-authoring`. Files: `docs/architecture-studio.md` ("A component's life cycle": a host goes down by its failure rate or an outage at a set time; new paragraph "Take a host down at a set time" in "Deploy the components"; "Time, ties, and estimates" item 1 adds outages). `SEBook/architectural_tactics.md`: no sentence changes (no limit sentence concerns outages); the Removal from service row stays "Not expressible".

---

## Feature 3: A warm spare (passive redundancy)

Decisions:
- **Expressed through "Replicate and distribute".** A replica placement may say `standby: true`; the copy it makes is an instance with `standby: true`. The tactic catalog's *Passive redundancy* card becomes `rewrite('replicate-and-distribute')`. An authored instance cannot be a spare.
- **Applicability.** A placement with `standby: true` needs the template to be watched by at least one watchdog (new predicate `watched-template`). Message: `'A warm spare takes over when a watchdog suspects the replica it stands in for. Watch the component with a watchdog first.'`
- **Duty.** Every member of a pool is on duty or off duty. At time 0 the non-standby members are on duty and serve; spares are off duty and **standing by**: not serving, not crashing (their crash clock starts when they serve), drawing only their host's power, never eligible for dispatch whatever the routing telemetry, and not checked by any watchdog while standing by.
- **Takeover.** When any watchdog suspects an on-duty member, the first member in model order that is standing by on an up host goes on duty and starts: it serves after its startup time. The suspected member goes off duty; if it was still serving (a wrong suspicion) it stops at once, its jobs aborted. If no member stands by, nothing changes and the pool counts one **missed takeover** for that outage.
- **Return.** A member off duty that returns (host repaired, restarted, startup finished) stands by. No automatic switch back: the roles have swapped.
- **Takeover gap**: from the replaced member's last moment of serving to the new member's first, sampled per completed takeover that began in the window.
- **Cold spare** does not fall out: a host cannot be off until needed, so a cold spare's power saving is not expressible; only its slow takeover is (a long startup time). Not planned. The *Spare* card stays `none`, reason `'A host cannot stay off until it is needed; a warm spare with a long startup time comes closest.'`

Labels: replica row checkbox **Warm spare**; DSL `Replica spare On hostB { Standby true; }`; card stereotype `«warm spare»` in Availability; timeline state **Standing by**, mark **Takeover**; table **Warm spares** with columns **Replicas**, **Takeovers**, **Takeover gap (ms)**, **Missed takeovers**; component name in the Availability table `worker (2 replicas, 1 warm spare)`; overlay `takeover in N ms`; exact status **Unavailable: exact laws do not cover a warm spare's takeover**.

### Task 3.1: Tactic request, model and validation

Files: `design-rules-tactics.ts` (`ReplicaPlacement.standby?: boolean`; `copy-instances` copies `standby: true` onto the instance; predicate `{ kind: 'watched-template'; instance: InstanceReference; placements: 'replicas' }` in `replicate-and-distribute.applicability`), `tactic-applications.ts` (`resolveReplicas` keeps `standby`), `contracts.ts` (`ComponentInstance.standby?: true`), `model.mjs` (`standby` is `true` or absent), `analysis.ts` (`validateArchitecture` after elaboration: an instance with `standby` must be a generated copy whose group has a member without it); tests `architecture-studio-design-rules.test.js`, `architecture-studio-watch-replication.test.js`.

- [ ] Failing tests: `planTactic` with a standby placement on an unwatched template throws `TacticApplicationError` with path `instanceId` and the message above; on a watched template, `plan.after` elaborated holds the copy with `standby: true` and the copy's monitoring attachments; `validateArchitecture` of an authored instance with `standby: true` returns path `instances[1].standby`, message `'Only a replica that Replicate and distribute adds can be a warm spare.'`.
- [ ] Implement; build; pass; compare.

### Task 3.2: Life cycle

Files: `component-lifecycle.ts`; test `architecture-studio-lifecycle.test.js`.

Produces: `Phase` adds `'standby'`; timeline `state` adds `'standby'`; `ComponentLifecycle` constructor option `standby: boolean` (start phase); `duty: 'on' | 'off'`; `standBy(time)`; `takeOver(time, startup)`; `servingEndedAt: Ticks | null`; entering `'serving'` while off duty enters `'standby'`. `hostFailed` on a standing-by member begins no outage; standing by adds to no outage part and to no uptime. `PoolServing` counts only serving members.

- [ ] Failing tests: a lifecycle started with `standby: true` shows `[{ standby, 0, 100 }]` at `finish(100)` with uptime 0 and `failures 0`; `takeOver(40, 10)` gives `[{standby,0,40},{starting,40,50},{serving,50,100}]`; an off-duty member whose host is repaired with startup 0 enters `standby`; `restart` of a standing-by member returns `'ignored'`.
- [ ] Implement; pass.

### Task 3.3: Watchdogs skip a member standing by and hear suspicions

Files: `watchdog-runtime.ts`; test `architecture-studio-watchdog-oracles.test.js`.

Produces: `WatchedCondition` adds `{ state: 'standing-by' }`; `WatchdogEnvironment.suspected(instance: string): void`, called in `suspect()` before the restart; `WatchdogRuntime.tookOver(instance: string): void` sets the grace period (ping/echo) or the timer to now + startup + T (heartbeat) for every watch of `instance`. A round sends no ping to a standing-by component; a heartbeat timer that expires on one is set again to T without a check or a suspicion.

- [ ] Failing test with a fake environment: a standing-by component under a heartbeat watchdog for 10 intervals gets `checksMissed 0`, `wrongSuspicions 0`, and `suspected` is never called; after `tookOver`, no suspicion before startup + T.
- [ ] Implement; pass; existing watchdog oracles green.

### Task 3.4: Simulator takeover, routing, results

Files: create `js/architecture-studio/standby-pool.ts` (`class StandbyPool { constructor(members: readonly InstanceRuntimeLike[]); suspected(id: string, now: Ticks): string | null /* the member that takes over */; summary(sampling): SimulatedPool['spares'] }`), modify `simulator.ts` (pools from `replicaGroups` with a standby member; `watchdogEnvironment().suspected`; `ControllerRuntime.targets` reports a standing-by target `{ eligible: false, queueLength: null, observation: { kind: 'standing-by' } }`; takeover marks), `router-policy.ts` (observation kind `'standing-by'`), `contracts.ts` (`SimulatedPool.spares?: { takeovers: number; gap: ObservedDuration; missed: number }`; mark kind `'takeover'`; `ExactService.status` adds `'warm-spare'`), `reliability.ts` (a workload whose path reaches a pool with a spare gets `'warm-spare'`); create `scripts/tests/architecture-studio-warm-spare.test.js`.

Fixture: `gatedDesign({ method: 'heartbeat', intervalMs: 1000, timeoutMs: 2000, mttfMs: null, startupMs: 300, horizonMs: 20000, monitorHost: { mttfMs: null, mttrMs: null } })` as in `architecture-studio-watch-replication.test.js` (the watchdog must not run on `Machine`, which fails), plus a steady host `Spare` with 0-latency, 1000 Mbps links to `Machine` and `Monitor`; tactic `{ id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'handoff', replicas: [{ id: 'spare', host: 'Spare', standby: true }] }` (the copy inherits the 300 ms startup); host `Machine` outage `{ atMs: 5000, forMs: 100000 }`. The heartbeat sent at 4000 arrives at 4010 plus one link transit (under 0.01 ms), so the timer runs out at about 6010 and the spare serves at about 6310. Compare times to 0.01 ms.

- [ ] Failing test `'a warm spare takes over after the heartbeat timeout and its startup'`: pool `spares` has `takeovers 1`, `missed 0`, `gap.n 1`, `gap.meanMs` ≈ 1310; spare timeline ≈ `[{standby,0,6010},{starting,6010,6310},{serving,6310,20000}]`; one mark with `component: 'spare'`, `kind: 'takeover'` at ≈ 6010; `anyServing.mean` ≈ `(20000 - 1310) / 20000`.
- [ ] Failing test `'the replica that returns stands by'`: outage `forMs: 3000`; worker timeline `[{serving,0,5000},{host-down,5000,8000},{standby,8000,20000}]`; spare serving from ≈ 6310 to 20000.
- [ ] Failing test `'a spare on the same host cannot take over'` (Review focus 1): replica host `Machine`, `requireDistinctHosts: false`; `spares` `{ takeovers: 0, missed: 1 }`; `anyServing.mean === 0.25`.
- [ ] Failing test `'a spare standing by takes no work and draws its host's idle power'`: outage beyond the horizon, `Spare.idleW = 2`; spare `admitted === 0`, workload `rejected === 0`, host `Spare` energy mean 40 J; spare watch `checksMissed 0`, `wrongSuspicions 0`, `unnecessaryRestarts 0`.
- [ ] Implement; build; pass; Task 0 compare; `-watch-replication`, `-router`, `-availability` unit tests green.

### Task 3.5: Text form

Files: `studio-dsl-structure.mjs` (`replica = record([id(), 'On', id('host', 'physicalHost')], [property('Standby', 'standby', alternatives(true))], { optionalBody: true })`), `studio-dsl-reference.mjs`; test `architecture-studio-dsl.test.js`.

- [ ] Failing test: the fixture's tactic prints `Replica spare On Spare {` … `Standby true;` and parses back deep-equal; a replica without `standby` prints `Replica worker2 On Machine;` exactly as today.
- [ ] Implement; pass; compare.

### Task 3.6: Form, rendering, catalog, browser test

Skills: `wcag-aa-compliance`, `light-dark-mode`, `print-light-mode`.

Files: `tactic-controls.mjs` (row checkbox **Warm spare** via `wrapField`, read as `standby: true` or omitted), `diagram-projection.mjs` (`«warm spare»` stereotype on a standing-by copy's card in Availability, beside `watchdogStereotype`), `availability-results.mjs` (`availabilityRows` adds `spares` and `spareCount`), `editor-availability.mjs` (state word `standby: 'Standing by'`, mark word `takeover: 'Takeover'`, *Warm spares* table, component name), `css/architecture-studio-results.css` (`.is-standby` fill: a dotted outline pattern over `var(--studio-surface)` from existing tokens, distinct from the other three without colour; `.is-takeover` mark; print block unchanged unless a token is new), `diagram-overlays.mjs` (`availabilityResultText` appends `takeover in N ms` when `row.spares?.gap.meanMs` is a number), `editor-results.mjs` (status label for `'warm-spare'`), `concepts.mjs` (`warm-spare`), `proposal-display.mjs` (`standby: 'Warm spare'`), `tactic-catalog.mjs` (*Passive redundancy*: `inStudio: 'A recorded tactic adds a replica that stands by as a warm spare and takes over when a watchdog suspects the replica it stands in for.'`, `studio: rewrite('replicate-and-distribute')`; *Spare* reason as decided); tests `architecture-studio-tactic-catalog.test.js`, `architecture-studio-availability.test.js`, new `tests/architecture-studio-warm-spare.spec.js`.

- [ ] Failing unit: `studio('Passive redundancy')` deep-equals `{ kind: 'rewrite', tactic: 'replicate-and-distribute' }`; the Spare reason equals the decided sentence.
- [ ] Failing spec `'a warm spare is added, stands by and takes over'`: load *Watched worker · ping/echo and restart*, set the worker host's outage, open Styles and tactics → *Passive redundancy* → *Use this tactic*, add a replica on another host with **Warm spare** checked, apply, run; the legend lists *Standing by* and *Takeover*; the *Warm spares* table has one row with Takeovers `1`; the spare's band has a mark named `Takeover of spare by monitor at … ms`. Repeat the band check in dark mode; contrast of the new pattern against its background ≥ 3:1 (WCAG 1.4.11).
- [ ] Implement; pass; run `architecture-studio-availability.spec.js`, `-watchdogs.spec.js`, `-overlays.spec.js`; scoped WCAG audit.

### Task 3.7: Manual and SE Book

Skills: `sebook-authoring`. Files: `docs/architecture-studio.md` (new subsection "Stand by with a warm spare" in "Watch components with a watchdog": duty, takeover, return, gap, what dispatch does; the life-cycle state table gains *Standing by*; "Limits of the model": replace the "Other recovery tactics" bullet with "Spares, moving a component to another host, retry and degradation are not expressible", and "No routing by watchdog belief" gains "except that a spare standing by is never a dispatch target"); `SEBook/architectural_tactics.md` line 44 (Recover row: "Active and passive redundancy through the recorded tactic "Replicate and distribute"; the others are not expressible"), line 162 (replace the sentence: in the Studio a replica added by "Replicate and distribute" as a warm spare stands by and takes over when a watchdog suspects the primary; the run reports the takeover gap), line 172 (the Spare reason). `SEBook/architectural_styles/catalog.md`: `grep -n -i "spare\|standby\|first come\|not expressible" ` finds no limit sentence today; leave it unchanged.

---

## Feature 4: Mission mode for the embedding

Decisions: the parent page adds `mission` to today's host object: `frame.studioExercise = { dark, project, update, report, connect, mission?, fault? }`. `mission` is `{ studio?: <an exercise file's studio block>, given?: [{ path, name }] }`; `given` paths are read against the open version's design at mount. With a mission the Studio: offers only what `studio` offers (parts box, choice lists, menus, applied text); refuses an edit to a given part with *Given by the exercise: {name} cannot be changed here.*; marks given parts in Properties; hides **New design**, **Open DSL design**, **Pop out current view**, the assistant switch and options (unless `studio.assistant` is `true`), and the Help menu's tour and exercise links; keeps every view and **Download DSL**. A faulty mission is not applied: the Studio calls `fault(sentence)` if given, shows the sentence in the save status, and does not call `connect`. `connect`'s handle gains `run(): Promise<{ model, result, busy, unapplied }>`: it starts a run as Run does without opening Results, and resolves with the state once the results are current (rejects with the Studio's sentence when it cannot run). Exercise and tour pages keep ignoring a host object.

### Task 4.0: Precondition

- [ ] `git -C $MAIN log master --oneline -S embeddedHost -- js/architecture-studio/editor.mjs` lists a commit. If it lists none, stop and ask Tobias to have the embedding change committed to `master`; then `git -C $WT merge master` (only after he agrees). Features 1–3 do not wait for this.

### Task 4.1: The mission, pure

Files: create `js/architecture-studio/embedding-mission.mjs`; create `scripts/tests/architecture-studio-embedding-mission.test.js`.

Consumes: `studioOffer` (exercise-offer.mjs), `givenFaults` (exercise-given.mjs), `ExerciseError`/`ensure` (exercise-error.mjs), `exerciseRulesFor`, `exerciseRefusalFor` (exercise-host.mjs).
Produces:
```js
/** null without a mission; else an exercise-shaped `{ offer, given, start: { design } }`. Throws ExerciseError. */
export function readMission(raw, design)
```
- [ ] Failing tests: `readMission(undefined, d)` is `null`; `readMission({ studio: { tactics: ['nope'] } }, d)` throws with message starting `Unknown "nope"`; `readMission({ given: [{ path: 'hosts.none', name: 'X' }] }, d)` throws `The given path "hosts.none" selects nothing in the given design.`; `readMission({ extra: 1 }, d)` throws `Unknown key "extra"; use studio, given.`; for `m = readMission({ given: [{ path: 'hosts.railA', name: 'Rail A' }] }, d)`, `exerciseRefusalFor(m)` of `d` with `railA.scheduling = 'deadline'` added returns `'Given by the exercise: Rail A cannot be changed here.'` and the same for an added outage (Review focus 4); of `d` with a new host added returns `''`.
- [ ] Implement; pass.

### Task 4.2: Editor wiring and browser test

Skills: `wcag-aa-compliance`, `keyboard-glossary-tracker` (confirm no shortcut changes).

Files: modify `editor.mjs` (where `exercise`, `exerciseRefusal`, `exerciseRules`, `withoutAssistant` are set: `const mission = embeddedHost ? readMission(...) : null` inside a `try` that routes a fault as decided; `exerciseRules`/`exerciseRefusal` fall back to the mission; pop-out refusal `'A view cannot be popped out in this exercise.'`; the `connect` handle gains `run`), create `js/architecture-studio/editor-mission-chrome.mjs` (`export function reduceMissionChrome(root, { assistant })`: sets `hidden` on the controls listed above), `_includes/architecture-studio.html` (add `data-studio-help-tour` and `data-studio-help-exercise` to the Help links; rebuild the snapshot); create `tests/architecture-studio-embedding.spec.js`.

Fixture: `page.route('**/studio-embed-fixture.html', …)` fulfils a same-origin page whose script creates the iframe, sets `iframe.studioExercise = { project, mission, update, report, connect, fault }` (recording calls on `window`), then sets `src` to `/SEBook/tools/architecture-studio` and appends it.

- [ ] Failing specs: (1) with `mission: { studio: { component_kinds: ['processor'] }, given: [{ path: 'hosts.railA', name: 'Rail A' }] }`: *New design*, *Open DSL design*, *Pop out current view* and the assistant switch are hidden; *Results*, *Deployment forms* and *Styles and tactics* are visible; the parts box offers no watchdog kind; changing railA's Processing lanes shows `Given by the exercise: Rail A cannot be changed here.` and the DSL is unchanged. (2) `await handle.run()` from the parent resolves with a non-null `result` and the last `update` call has the same `result`. (3) `mission: { studio: { tactics: ['nope'] } }`: `fault` was called once with a sentence starting `Unknown "nope"`, `connect` never. (4) Without `mission`, the menus are as today. (5) The exercise page `/SEBook/architecture/autograder-exercise` in the same fixture never calls `connect`.
- [ ] Implement; rebuild snapshot; pass; run `architecture-studio-exercise.spec.js`, `-tour.spec.js`, `-workspace.spec.js`; scoped WCAG audit of the Studio page; focus never lands on a hidden control (tab through the menu).

### Task 4.3: Manual

Files: `docs/architecture-studio.md` (new section "Embed the Studio in a page" before "Reuse the analysis": the host object's fields, `mission`, the handle's `openView`, `snapshot`, `apply`, `run`, what is hidden and kept, and that exercise and tour pages refuse a host), `docs/architecture-studio-exercises.md` (one paragraph: a mission uses the `studio` and `given` keys with the same meaning).

---

## Task 5: Final verification

- [ ] `npm run check:architecture-studio`; unit tests; `node $S/studio-baseline.mjs --compare $S/baseline.json` exits 0.
- [ ] Full Studio Playwright suite and the scoped WCAG audit against a fresh snapshot build; compare failures with `$S/baseline-failures.txt`.
- [ ] Full `jekyll build` of the working tree; open `SEBook/architectural_tactics` and the Studio in the browser preview in light and dark mode and in print preview; read the new text at normal zoom.
- [ ] `git -C $WT status --short` lists only intended source, docs and tests (no `_site`, no `js/ArchUML` contents, nothing from `$S`). Report to Tobias: four features, the precondition of Task 4.0, and that no commit was made.
- [ ] **Only when Tobias asks:** stage the listed files by explicit path, check `git diff --cached --name-only` and `git diff --cached --check`, and make one commit on `feature/studio-mission-features` ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
