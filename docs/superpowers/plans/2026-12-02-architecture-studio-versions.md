# Architecture Studio Versions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep named versions of one design in Architecture Studio, switch and branch between them, and compare their quality attributes in a view that replaces *Compare designs* and *Keep as baseline*.

**Architecture:** Pure modules own the project of versions, the comparison rows, the differences between two documents, and the cache of comparison runs. `editor.mjs` holds a project instead of a lone model and keeps history and results per version; the Version panel, the Compare versions view and *Compare with* are thin renderers in new modules. The engine is untouched: the worker runs one design at a time, and a comparison runs the versions one after another.

**Tech Stack:** ES modules in `js/architecture-studio/`, Node's test runner, Playwright, CSS modules under `css/`.

**Spec:** `docs/superpowers/specs/2026-12-02-architecture-studio-versions-design.md`. Read it before any task.

## Global Constraints

- Worktree `.claude/worktrees/studio-versions`, branch `feature/studio-versions` from `origin/master`. No commits until the user asks; every task ends with the checkpoint. Opus workers at medium effort.
- **Two stages.** Tasks 1 to 3 add new files only (plus `levelWords` in `workload-summary.mjs`) and start at once. Tasks 4 to 7b start only after the watchdog change is on `master`: the worktree is then fast-forwarded to the new `master`, which the new files do not collide with, and the tasks are written on top of the watchdog code. Line numbers in this plan are those of `master` at `0fd0b58b`; after the fast-forward, find each place by its function or selector name.
- Checkpoint: `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/architecture-studio-*.test.js`, and from Task 4 on `A11Y_INTERACTIVE_CHECKS=1 A11Y_INTERACTIVE_FEATURES=architecture-studio JEKYLL_PORT=4636 LANG=en_US.UTF-8 npx playwright test --project=chromium tests/architecture-studio*.spec.js --reporter=dot` (the overlay server on 4636 serves this worktree).
- The version 1 document does not change. The engine (`*.ts`, `analysis.mjs`) changes in Task 7b only, by one optional result field. `result-findings.mjs`, `editor-results.mjs` and `diagram-overlays.mjs` are not edited.
- **Files the watchdog change also edits**: `editor.mjs` (`applyRemedy` and a host callback), `editor-results-summary.mjs` (a section after the time section, `causeWords`), `result-findings.mjs`, `editor-results.mjs`, `diagram-overlays.mjs`, `docs/architecture-studio.md`. Tasks 4 to 7 keep their edits to those files small and local and leave the watchdog code in place: in `editor.mjs` the run callback becomes `showRun(result)` with the watchdog's `applyRemedy` branch kept inside it.
- New logic goes into new modules. `editor-comparison.mjs` is deleted.
- No new storage key. `architecture-studio-draft` keeps its name; `cookies.html` changes the row's text only.
- A project whose one version is named `main` and has no note is stored and downloaded as that plain design, byte for byte as today; any other project as `{ "project": 1, "open", "versions": [{ "name", "from"?, "note"?, "design" }] }`. A renamed or annotated sole version keeps the wrapper, so a reload never loses its name. Files up to 2 MB, each design up to 512 KB.
- WCAG 2.2 AA in light, dark and print; native controls; better and worse as words and marks, never color alone; targets at least 24 px; no horizontal page scroll at 320 px.
- Text at paragraph size: inherit, or `em` of at least `0.9em`, never `rem`. Presentation only in CSS modules with `--studio-*` properties and a dark value for every new color.
- No new keyboard shortcut or abbreviation.
- Tests select by role and accessible name, wait on conditions, and assert the spec's values. Unit tests build their designs and results by hand.

## Review Focus

1. **The browser cannot store the project** (quota reached, storage blocked): every version stays in memory, the status says so, *Download JSON* writes them all. Pinned in Task 4.
2. **An older tab saves over a newer project**: the existing other-tab rule must hold for projects. Pinned in Task 4.
3. **Work in flight at a switch** (an uncommitted Properties value, unapplied text, a running simulation): the edit lands in its own version, text is not discarded without asking, a result never shows in another version. Pinned in Task 5.
4. **The design changes during a comparison run** (an edit, a switch, Cancel): no result of a superseded design is shown or kept for the new one. Pinned in Task 6.
5. **Renaming or deleting a version something points at** (a `from`, the reference, the *Compare with* choice, kept runs): each follows a rename; a delete falls back to a stated default. Pinned in Tasks 1 and 7.

---

## File map

| File | Responsibility |
| --- | --- |
| `js/architecture-studio/project-versions.mjs` (new) | Both file forms, validation, version operations |
| `js/architecture-studio/version-comparison.mjs` (new) | Rows, differences from the reference, the rule for clear differences, sentences |
| `js/architecture-studio/design-differences.mjs` (new) | What differs between two documents |
| `js/architecture-studio/comparison-runs.mjs` (new) | Run key, trimmed result, cache of comparison runs |
| `js/architecture-studio/editor-download.mjs` (new) | Writing a JSON download |
| `js/architecture-studio/editor-versions.mjs` (new) | The Version panel |
| `js/architecture-studio/editor-version-comparison.mjs` (new) | The Compare versions view |
| `js/architecture-studio/editor-compare-with.mjs` (new) | *Compare with* in Results |
| `css/architecture-studio-versions.css` (new) | Panel, comparison table, marks, print |
| `tests/architecture-studio-versions.spec.js` (new) | Browser tests of versions and comparison |

---

### Task 1: The project of versions

Pure, unit tests only. Spec sections 1 and 2. Parallel with Tasks 2 and 3.

**Files:** Create `js/architecture-studio/project-versions.mjs`, `scripts/tests/architecture-studio-project-versions.test.js`.

**Interfaces:**
- Consumes: `validateArchitecture` from `analysis.mjs`.
- Produces (a project is `{ project: 1, open, versions: [{ name, from?, note?, design }] }`; nothing mutates its argument):

```js
export const MAXIMUM_VERSIONS = 12;
export const MAXIMUM_PROJECT_BYTES = 2 * 1024 * 1024;
export function projectOf(design)                    // one version 'main'
export function parseProject(text)                   // project, or throws Error(sentence)
export function projectDocument(project)             // plain design or wrapper, per Global Constraints
export function openEntry(project)
export function nameIssue(project, name, except)     // null or sentence; `except` is the name being renamed
export function noteIssue(note)                      // null or sentence
export function suggestName(project, base)           // base, else 'base 2', 'base 3', …, at most 40 characters
export function withOpenDesign(project, design)
export function switchVersion(project, name)         // throws for an unknown name
export function branchVersion(project, { name, note })    // { project } | { issue }: copy of open, from = open, opened
export function addVersion(project, { name, design })     // { project } | { issue }: no from, opened
export function renameVersion(project, oldName, newName)  // { project } | { issue }: updates open and every from
export function setNote(project, name, note)              // { project } | { issue }: '' removes it
export function deleteVersion(project, name)              // { project } | { issue }
```

- Names are trimmed, 1–40 characters of `/^[\p{L}\p{N} _.-]+$/u`, unique ignoring case. A note is trimmed, one line, at most 200 characters. Deleting clears the `from` of versions made from it; deleting the open version opens its `from`, else the first remaining one.

| Case | Sentence |
| --- | --- |
| Name empty or over 40 | Enter a version name of 1 to 40 characters. |
| Other character | Use only letters, digits, spaces, hyphens, underscores and periods in a version name. |
| Name taken | A version named “{name}” already exists. |
| Thirteenth version | A project holds at most 12 versions. Delete one to make another. |
| Note | Enter a note of one line and at most 200 characters. |
| Last version | The last version cannot be deleted. |
| Not JSON / too large | This file is not valid JSON. / Choose a JSON design smaller than 2 MB. |
| `project` is not 1 | This project file has a format this Studio cannot open. |
| `versions` | A project file lists 1 to 12 versions. |
| Repeated name | Version names in a project must be unique: “{name}” appears twice. |
| Unlisted `open` | The project opens version “{name}”, which it does not list. |
| Unlisted `from` | Version “{name}” is made from “{from}”, which the project does not list. |
| Design over 512 KB | Version “{name}” is larger than 512 KB. |
| Invalid name or design | Version “{name}”: {name sentence, or the first issue's path: message} |

- [ ] **Step 1: Write the failing tests:** `a plain design opens as the version main`; `one unchanged version is written as the plain design` (`JSON.stringify(projectDocument(projectOf(d))) === JSON.stringify(d)`); `a renamed or annotated sole version keeps the wrapper`; `a project round-trips` (three versions, `from`, a note, the second open: `deepEqual` after `parseProject(JSON.stringify(projectDocument(p)))`); `every file problem names its version` (one case per file row, exact message); `names are checked` (`''`, 41 characters, `'a/b'`, `'Main'` beside `main` refused; 40 characters, `'v1.2 fast_path-b'`, `'Ärger'` accepted); `branching copies the open design and opens the copy` (`from: 'main'`, a distinct object, main unchanged after `withOpenDesign`); `the twelfth version is the last one`; `renaming follows every from` (Review Focus 5); `deleting clears from and picks the open version`; `suggestions are free names` (`'main 2'`, then `'main 3'`, at most 40 characters).
- [ ] **Step 2: Run them.** Expected: FAIL, no module.
- [ ] **Step 3: Implement.** `parseProject` parses once, detects the wrapper by its `project` key, and validates each design with `validateArchitecture`.
- [ ] **Step 4: Run** the checkpoint. Expected: PASS.

### Task 2: Comparison rows and kept runs

Pure. Spec section 3. Parallel with Tasks 1 and 3.

**Files:** Create `js/architecture-studio/version-comparison.mjs`, `js/architecture-studio/comparison-runs.mjs`, `scripts/tests/architecture-studio-version-comparison.test.js`. Modify `workload-summary.mjs` (gains `levelWords`, a copy of the constant at `editor-results-summary.mjs:17`; Task 7 replaces that original with an import).

**Interfaces:**
- Consumes: `workloadOutcome`, `hostRows` from `result-findings.mjs`.
- Produces:

```js
// version-comparison.mjs
export function comparisonReference(project)        // open version's from if listed, else the first name
export function comparisonModel(design, settings)   // { ...design, experiment: structuredClone(settings) }
export function judgeDifference(reference, candidate, direction)
  // sides { value, low, high, exact }; direction 'higher' | 'lower' | null
  // → 'better' | 'worse' | 'same' | 'unclear' | 'not-judged' | null
export function workloadDifferences(reference, workload)   // e.g. ['arrival rate', 'deadline']
export function comparisonTable(entries)
  // entries [{ name, design, inspection, result }], reference first → { runs, groups: [{ id, label,
  //   notes: (string | null)[], rows: [{ id, label, direction, cells: [{ display, change, judgement }] }] }] }
export function versionSentence(table, index, name)
export function versionOutcomes(result, design)     // the outcomes Results computes, for Compare with
// comparison-runs.mjs
export function comparableResult(result)            // { experiment, stochastic, exact, simulated }
export function runKey(design, settings)            // without diagramLayout and review, settings as experiment
export function createRunCache(limit = 24)          // { get(design, settings), put(design, settings, result) }, oldest dropped
```

- **The rule:** a missing value or no direction gives `null`; two exact sides give `'same'` within 1e-9 relative, else better or worse; otherwise a side without `low` and `high` gives `'not-judged'`, overlapping or touching intervals `'unclear'`, separate ones better or worse. A side is exact when its result is not stochastic or the row is structural.
- **Rows**, in order. Groups: `Performance · {workload}` (reference's workloads first), `Availability`, `Resource use`.

| Row | Value (interval) | Better |
| --- | --- | --- |
| Verdict | `levelWords[outcome.level]` | none |
| On-time share | `onTimeShare` (`deadlineProbability`) | higher |
| On time at {milestone} | `onTime / eligible` per output milestone (its `deadlineProbability`) | higher |
| Mean latency | `latency.meanMs`, with the interval of `meanLatency` when the result has that per-run estimate (Task 7b), else none | lower |
| 95% finish within | `p95Ms` from 20 completions (none) | lower |
| Completed per second | `throughputPerSecond` | higher |
| Requests lost | `lost` (none) | lower |
| Readiness of {workload} | `availability` | higher |
| Arrivals rejected because a host or component was down | Σ `rejectedBy.hostDown + (rejectedBy.componentDown ?? 0)` (none) | lower |
| Lowest component uptime | lowest `availability.uptime`, display adds `(id)`; only when some result has it | higher |
| Longest mean time to repair | largest `availability.repair.meanMs` (none); only with the field | lower |
| Hosts / Processing lanes | `inspection.model.hosts` count / Σ `slots` (structural) | lower |
| Component occurrences | `simulated.instances.length` (structural) | lower |
| Mean energy | `simulated.energyJ` | lower |
| Monitoring messages per second | Σ `simulated.watchdogs[].messagesPerSecond.mean` (none); only when above 0 somewhere | lower |
| Utilization of the busiest host | largest `hostRows` utilization (that host's) | lower |

- **Words.** `display`: `71%`, `412 ms`, `1,840 J` (one decimal at most), `12.5 requests/s` (three significant digits), grouped counts, *Unavailable*. `change`: `28 points more`, `316 ms less`, `770 J more`, `2 more`; `less than 1 point more` for a nonzero difference rounding to 0; `null` when equal. Judgements read *better* (✓), *worse* (✗), *the same* (=), *no clear difference in {runs} runs*, *not judged*. A workload missing from a version gives *Not in this version* in every cell and as its note; a redefined one the note "Defined differently: {words joined with commas and 'and'}." Words per field: schedule *arrival pattern*, `intervalMs` *arrival rate*, `startMs` *start time*, `untilMs` *end time*, `target` *entry point*, `completion` *completion output*, `deadlineMs` *deadline*, `onTimeTarget` *on-time target*, `requestClass` *request class*, `assertions` *output checks*, `observations` *output milestones*.
- **Sentence:** "{name}: better on {b} measures, worse on {w}, no clear difference on {u}, the same on {s}, not judged on {n}." Zero parts are left out; the first part says *measure* or *measures* by its count. With a worse row it adds " Worse: {labels in lower case in row order, scoped like 'on-time share for checkout', joined with ', '}." With no judged row: "{name}: no measure to compare."

- [ ] **Step 1: Write the failing tests:**
  - `exact results compare exactly`; `overlapping intervals are no clear difference` (0.60–0.80 against 0.70–0.85 `'unclear'`, against 0.90–0.99 `'better'`, touching bounds `'unclear'`); `a stochastic side without an interval is not judged`.
  - `identical deterministic versions are the same on every row` (spec Verification): every directed cell of the copy is `'same'`, `change === null`.
  - `a host nobody uses makes no clear difference` (spec Verification): a Poisson design with 8 runs and its copy plus an idle host `spare` (`idleW: 0`), same settings. `simulated.workloads` `deepEqual`; every Performance and Availability judgement is `'unclear'` or `'not-judged'`; *Hosts* reads `1 more`, `'worse'`.
  - `the example table`: hand-made deterministic results for main, replicated, watched as in the spec's sketch. *On-time share* `99%`, `28 points more`, `'better'`; *Mean energy* `2,610 J`, `770 J more`, `'worse'`; the sentence for replicated starts "replicated: better on" and ends "Worse: component occurrences, mean energy."
  - `mean latency is judged once it has a per-run estimate`: stochastic sides with `latency.meanMs` 412 and 96 and no `meanLatency` give `'not-judged'`; with `meanLatency` of 380–440 and 90–104 they give `'better'`.
  - `a stochastic count is not judged`: *Requests lost* 4 against 2 gives `2 less`, `'not-judged'`, and "not judged on 1" in the sentence.
  - `missing, redefined and empty workloads read as text` (spec Verification): the notes above, *Unavailable* for no arrivals, and no `NaN` in any display, change or sentence.
  - `watchdog rows appear only with their fields`: absent without `availability` and `watchdogs`; with `availability: { uptime: { n: 4, mean: 0.97, low: 0.95, high: 0.99 }, repair: { meanMs: 1300 } }` on `worker` and `rejectedBy.componentDown: 3`, the rows read `97% (worker)` and `1,300 ms` and the rejection row counts the 3.
  - `output milestones line up by id`; `the reference is the open version's from, else the first`; `kept runs` (`runKey` ignores `diagramLayout` and `review` but not the seed; a cache of 2 drops the oldest of three; no `trace` in `comparableResult`).
- [ ] **Step 2: Run them.** Expected: FAIL, no modules.
- [ ] **Step 3: Implement** both modules and add `levelWords` to `workload-summary.mjs`.
- [ ] **Step 4: Run** the checkpoint. Expected: PASS, the findings tests unchanged.

### Task 3: What differs between two designs

Pure. Parallel with Tasks 1 and 2.

**Files:** Create `js/architecture-studio/design-differences.mjs`, `scripts/tests/architecture-studio-design-differences.test.js`.

**Interfaces:**

```js
export function designDifferences(reference, other)
  // [{ kind, id, change: 'added' | 'removed' | 'changed', properties: [{ path, before, after }] }]
export function differenceText(difference)
```

- Compared by `id`, in this order and words: `types` Component type, `instances` Component, `connections` Connection, `connectorTypes` Connector type, `connectorInstances` Connector, `hosts` Host, `networkLinks` Network link, `sites` Site, `siteLinks` Site link, `workloads` Workload, `assemblyLibrary` Assembly definition, `assemblies` Assembly, `tacticApplications` Tactic, `styleClaims` Style claim. Every other top-level key except `version` and `diagramLayout` is one entry (`experiment` Run settings, `title` Design name, `eventSizes` Event sizes, `review` Architecture review, else the key). Properties are dotted paths.
- Sentences: "Component worker-2 added." · "Host spare removed." · "Component type Decoder changed: handlers.0.outcomes.0.durationMs from 800 to 400." (several joined with '; '; values as JSON, strings unquoted).

- [ ] **Step 1: Write the failing tests:** `elements are listed by kind and change`; `a changed property gives its path and both values`; `diagram positions are not differences` (`[]`); `an applied tactic and a style claim are listed`; `run settings are one entry`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the checkpoint. Expected: PASS.

### Task 4: The project in the editor

After Task 1. Spec section 1. Nothing visible changes for one version.

**Files:** Create `js/architecture-studio/editor-download.mjs`, `tests/architecture-studio-versions.spec.js`. Modify `editor.mjs` (:26–40, :74–94, :206–219, after :305, :313–316, :340–352, :450–484), `_includes/architecture-studio.html:52–55`, `cookies.html` (`architecture-studio-draft` row, about :614), `tests/architecture-studio-storage.spec.js`.

**Interfaces:**
- Produces: `let project` in `editor.mjs`, `model` always `openEntry(project).design`; `commit` sets `project = withOpenDesign(project, next)`; `saveDraft` stores `JSON.stringify(projectDocument(project))`; `replaceProject(next, trigger, notice)` replaces `replaceDesign` and clears Task 5's per-version map. `editor-download.mjs`: `downloadJson(value, filename)` writing `JSON.stringify(value, null, 2) + '\n'`, and `fileName(title, suffix = '')` (`fileName('Checkout', 'replicated')` is `checkout-replicated.json`, an empty slug `architecture-design.json`).
- *Download JSON* writes `projectDocument(project)`. *Download this version*, after it and hidden with one version, writes the open design. *Open JSON design* takes up to `MAXIMUM_PROJECT_BYTES` through `parseProject`.
- With two or more versions, replacing asks: "Replace all {n} versions?" / "Replacing the design removes all {n} versions of this project. Download JSON first if you want a copy." / confirm "Replace design" (the helper's label).
- `cookies.html`: "One draft from Architecture Studio, saved when you change the design, move a diagram element, or create, rename or delete a version. It includes the architecture, experiment inputs, diagram positions, and every saved version with its name and note."

- [ ] **Step 1: Write the failing browser tests:** `a plain design downloads and saves byte for byte as before` (spec Verification: download `JSON.stringify(design, null, 2) + '\n'`, draft `JSON.stringify(design)`); `a project file opens on its open version and round-trips` (download and reload give the same project); `a broken project names the version` ("Version “b”: …", open design unchanged); `replacing several versions asks with their number`; `a full browser store keeps the versions` (Review Focus 1: with `setItem` throwing, a rename shows "This draft could not be saved in your browser. Download JSON to keep a copy." and the download holds both versions); in the storage spec, `an older tab does not overwrite a newer project` (Review Focus 2).
- [ ] **Step 2: Run them.** Expected: FAIL on the project file.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the checkpoint. Expected: PASS, every existing *Download JSON* test unchanged.

### Task 5: The Version panel, switching, history and results per version

Spec section 2.

**Files:** Create `js/architecture-studio/editor-versions.mjs`, `css/architecture-studio-versions.css`. Modify `editor.mjs` (:264, :485–528), `_includes/architecture-studio.html` (after Project, :61), `_includes/head.html:269`, `tests/helpers/architecture-studio.js`; extend the versions spec.

**Interfaces:**
- Produces: `mountVersionPanel(root, host)` → `{ update(project) }`, `host = { getProject(), openVersion(name, trigger), changeProject(next, notice, change), downloadVersion(name), confirm, examples }`, `change` being `{ renamed: [old, new] }`, `{ deleted: name }` or `{}`. In `editor.mjs`: `openVersion(name, trigger)`, a `Map` from name to `{ undo, redo, run }` (`run = { inputs, result }`, the latest own run), and `showRun(result)`. Helpers `newVersion(studio, name, { note } = {})` and `openVersion(studio, name)`.
- The site's shared confirmation dialog is used as it is. It is not changed.
- Changed during the build: the Version control exists only with two or more versions and sits in the header's title row after the design name, so a single design costs no header space; the Project popover holds *New version from this one* for the first branch. The three layout tests in `tests/architecture-studio-diagram.spec.js` stay unchanged.
- Markup: `<details class="studio-popover studio-version" data-studio-version>`, summary "Version: {name}"; fieldset "Versions" with a radio per version, described by "from {from}" and the note; buttons *New version from this one*, *Rename*, *Edit note*, *Delete*; a form for those three with *Version name* (from `suggestName` or the current name) and *Note (optional)*, submit *Create version* / *Rename version* / *Save note*, and *Cancel*; *Example to add* with *Add example as version*; *Compare versions* (`data-studio-view="comparison"`). A refusal shows its Task 1 sentence under the field (`aria-invalid`, `aria-describedby`).
- Statuses through `saveDraft(notice)`: "Opened version {name}." · "Created version {name} from {from}." · "Added the example {label} as version {name}." · "Renamed version {old} to {new}." · "Saved the note of {name}." · "Deleted version {name}." (+ " Opened {other}." when it was open).
- Delete asks "Delete version {name}?" / "This removes {name} and its design from the project and cannot be undone. To keep a copy, cancel and choose Download this version under Project first." / confirm "Delete version". On the last version *Delete* is `aria-disabled` and says its sentence.
- `openVersion` flushes Properties into the current version; with unapplied text asks "Open version {name}?" / "Opening another version discards unapplied text. Apply or copy that text first if you want to keep it." / "Open version"; stops a running job; swaps the undo and redo stacks; increments `revision`; renders the target with a reset diagram; shows its kept run when `run.inputs === simulationInputs(design)`, stale results for an older run, else the empty Results. Version operations are not undo steps.

- [ ] **Step 1: Write the failing browser tests**, each with an accessibility checkpoint: `a new version starts as a copy and is continued separately` (`faster` with a note; its edit leaves main's value; described by "from main" and the note; a reload restores both, `faster` open); `each version keeps its own history` (*Undo* disabled on a fresh `faster`, still undoing main's edit on `main`); `a version shows its own results again` (run `main`; `faster` reads "Run a simulation to see results here."; `main` shows its cards without a run); `rename and note follow through` (`faster` reads "from base"; a taken name and `'a/b'` refused); `delete asks and keeps the others` (the dialog names the version and the download; *Cancel* keeps it; *Delete version* opens `main`); `an example becomes a version`; `work in flight at a switch` (Review Focus 3: a typed Properties value lands in `main`; unapplied text asks and *Cancel* keeps it; a run started on `main` shows nothing in `faster`); `the panel works by keyboard and at 320 px` (arrow keys open versions; no horizontal scroll; light and dark).
- [ ] **Step 2: Run them.** Expected: FAIL, no Version control.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the checkpoint. Expected: PASS.

### Task 6: The Compare versions view

After Tasks 2, 3 and 5. Removes *Compare designs*.

**Files:** Create `js/architecture-studio/editor-version-comparison.mjs`. Delete `editor-comparison.mjs`. Modify `worker.mjs:16–18`, `editor.mjs` (`startJob` :364–420, cancel :531, mounting the view), `editor-tools.mjs` (:4, :371, :384, :393), `_includes/architecture-studio.html` (:67, :422–444), `css/architecture-studio.css:475–482` (keep the `data-studio-comparison-*` hooks), `css/architecture-studio-versions.css`, `scripts/tools/capture-architecture-studio-lesson.js` (`comparison()` :117–137 and :210 go), `docs/studio-show-cue-narration.md` (one sentence: its comparison close-ups come from the retired *Compare designs*), `tests/architecture-studio-outcomes.spec.js:90–146`, `tests/architecture-studio-network.spec.js:107–131`; extend the versions spec.

**Interfaces:**
- Produces: worker action `'compare-run'` → `comparableResult(analyzeArchitecture(payload.model))`; `'compare-designs'` goes. `startJob(action, payload, onResult, onStopped)`: `onStopped()` runs once when a job ends without a result (Cancel, error, edit, switch); for `'compare-run'` the run status is left alone. `mountVersionComparison(root, host)` → `{ update(project) }`, `host = { getProject(), runAux, openVersion, report, runs }`, `runs` the editor's one `createRunCache()`, into which `showRun` also puts each own run.
- Markup: heading "Compare versions" (hint `compare`); fieldset "Versions to compare", a checkbox each, all checked; *Reference version*, starting at `comparisonReference`; submit *Run and compare*. The Analysis button reads *Compare versions*.
- Each checked version without a kept run for `runKey(design, referenceSettings)` runs in turn with `comparisonModel`. A version failing `validateArchitecture(…, { forRun: true })` stops it: the open one shows its diagram problems, another reports "Version “{name}” needs a correction before it can run: {message}".
- Statuses: "Choose at least two versions to compare." · "Check the reference version to compare with it." · "Running {name} ({i} of {n})…" · "Compared {n} versions." · "The comparison stopped before every version ran. Choose Run and compare again." · "A version changed. Choose Run and compare to refresh the comparison." (a compared run key changed; the table clears). With one version the form is replaced by "Save another version to compare: open Project and choose New version from this one."
- Results: h3 "Comparison of {n} versions"; "Every version ran with the run settings of {reference}: {horizon} ms simulated, {runs} runs, seed {seed}, observation window {start} to {end} ms." and, where needed, "{names} have other run settings of their own, which this comparison does not use."; a `.studio-table-scroll` region with caption "Quality attributes by version", headers "Measure", "{reference} (reference)", the names; a `th scope="rowgroup"` row per group with the notes in its version cells; marks in `aria-hidden` spans; the list "Summary by version"; h3 "What differs from {reference}", h4 per version, `differenceText` items or "No difference in the design.", and *Open this version* named "Open version {name}".

- [ ] **Step 1: Rewrite the existing tests:** `two versions of a design are simulated and aligned by milestone` (version `direct` with Transfer delay 0: *On time at display* `0%` and `100%` with `100 points more`, *better*; editing `direct` clears the table with "A version changed…"); `the two concert examples compare …` (`show-cue-call` plus `show-cue-events` as a version: *On time at display* `33%` and `100%`, *On time at confirmed* *Not in this version*); the network spec's comparison (a version without the uplink is reported "Version “…” needs a correction before it can run" and no table shows).
- [ ] **Step 2: Write the failing new tests:** `three versions compare side by side with their differences` (main, `replicated` with a second replica by tactic, `watched`; *Component occurrences* `2 more`, *worse*; two sentences; "Tactic tactic-1 added."; *Open this version* opens it; light, dark, 320 px, and print in the light palette with the form hidden); `the reference's run settings apply to every version` (main 8 runs, replicated 2: the sentence says 8 and names replicated); `a kept run is reused` (no "Running" status the second time); `a comparison stops cleanly` (Review Focus 4: Cancel mid-run gives the stopped status and no table; an edit mid-run gives no table, and the next comparison runs the edited design).
- [ ] **Step 3: Run them.** Expected: FAIL.
- [ ] **Step 4: Implement**, and remove `editor-comparison.mjs` and its wiring.
- [ ] **Step 5: Run** the checkpoint. Expected: PASS.

### Task 7: Compare with, the design path and the documentation

After Task 6 (both edit `editor.mjs`).

**Files:** Create `js/architecture-studio/editor-compare-with.mjs`. Modify `editor-results-summary.mjs` (:17 imports `levelWords` from `workload-summary.mjs`; :109–115, :139, :147–172, :324; export `comparisonList`), `editor.mjs` (`showRun`), `css/architecture-studio-results.css` (:99–113, :226: `.studio-baseline` becomes `.studio-compare-with`), `design-path.mjs:189`, `editor-hints.mjs:5, :16–17`, `docs/architecture-studio.md`, `scripts/tests/architecture-studio-design-path.test.js:103`, `tests/architecture-studio-results-summary.spec.js:86–108, :160`, `tests/architecture-studio-hints.spec.js:59–61`.

**Interfaces:**
- Produces: `compareWithControls(outcomes, context, outcomeNode)`, with `context.compareWith = { choices, chosen, outcomesOf(name), choose(name), run(name, onDone) }`; `outcomesOf` gives the other version's `versionOutcomes` from a kept run under the open version's settings, or `null`. Absent with one version.
- Select *Compare with*: "No other version" and the other names, starting at the open version's `from`. Each card gains "Compared with {name}" and `comparisonList(delta, id, { before: `in ${name}`, after: 'in this version' })` ("Mean latency: 841 ms in main, 421 ms in this version"). Statuses: "Compared with {name}, run with this version's settings." · "{name} has no run with this version's settings yet." with *Run {name} with these settings* · "Running {name}…". A rename follows; a delete falls back to "No other version".
- Advice: "Save a version, change one thing, and compare the versions." Hints: `run` ends "…when you compare changes, and save a version to compare a later design with this one."; `compare` becomes `['comparing versions', 'Save a version before a change, then compare the versions. Every version runs with the reference version’s run settings, so differences come from the designs.']`.
- Documentation: lines 3, 7 and 70 name versions, *Compare versions* and per-version history; 430, 469, 494 and 500 describe *Compare with* and the view instead of the baseline; a section "Keep versions of a design" before "Reuse the analysis" gives the file forms, the panel, the rule for clear differences with the measures not judged, and the limits (no merging, no versions in the text syntax).

- [ ] **Step 1: Write the failing tests:** the design-path advice; `a card compares with another version under this version's settings` (run main; version `slower` with Decoder's service time 400; run; *Compare with* main; *Run main with these settings*; the block reads "Mean latency: 841 ms in main, 421 ms in this version"; checkpoint); `Compare with follows a rename and a delete` (Review Focus 5: renaming main to `base` reads "Compared with base" without a run; deleting it shows "No other version"); *Compare with* hidden in print; the hint "Help with comparing versions".
- [ ] **Step 2: Run them.** Expected: FAIL on *Keep as baseline*.
- [ ] **Step 3: Implement**, removing the baseline code and CSS.
- [ ] **Step 4: Run** the checkpoint. Expected: PASS.

### Task 7b: Mean latency per run

Engine. After the watchdog change is on `master`, in any order with Tasks 4 to 7. The only engine change of this plan: without it the comparison cannot judge mean latency for a design with random arrivals or outcomes.

**Files:** Modify `js/architecture-studio/contracts.ts` (`SimulatedWorkload`), `simulator.ts` (`WorkloadMeasurements.addRun` and `summary`), rebuild `analysis.mjs`; extend `scripts/tests/architecture-studio-measurements.test.js`.

**Interfaces:**
- Produces: `SimulatedWorkload.meanLatency?: MeanEstimate`, the mean latency of each run's completed requests that arrived inside the window, one sample per run with at least one such request. Absent when no run had one. No existing field changes.

- [ ] **Step 1: Write the failing tests:** `a deterministic design's mean latency per run is exact` (`meanLatency.mean`, `.low` and `.high` all equal `latency.meanMs`, `n` equal to the runs); `a stochastic design's estimate spans its runs` (8 runs of a Poisson design: `low < mean < high`, and `mean` within 5% of `latency.meanMs`); `no completion gives no estimate` (the field is absent); every existing expected number in the measurements and oracle tests is unchanged.
- [ ] **Step 2: Run them.** Expected: FAIL, the field is undefined.
- [ ] **Step 3: Implement**, then `npm run build:architecture-studio` and `npm run check:architecture-studio`.
- [ ] **Step 4: Run** the checkpoint. Expected: PASS.

### Task 8: Final verification

- [ ] Studio unit tests and `NODE_PATH=<main checkout>/node_modules npm run test:unit`; a scratch build (`LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec jekyll build -d <scratch>`) served for the Studio browser tests; `tests/wcag22-complete-audit.spec.js` with `WCAG_AUDIT_URL_FILTER='/SEBook/tools/architecture-studio'`, `tests/wcag22-print-audit.spec.js`, `tests/print-light-theme.spec.js`, `tests/ai-training-opt-out.spec.js`. Expected: all pass.
- [ ] By eye: the panel and the comparison in light and dark, at 320 px, and in a printed PDF.
- [ ] `grep -rn "Keep as baseline\|Compare designs\|compare-designs\|captureDesign" js css _includes tests scripts docs/architecture-studio.md` finds nothing; `git diff --check`; `git status` shows no stray files. Report what was not verified.

## Order and parallel work

Tasks 1, 2 and 3 run side by side now; their files are disjoint. Tasks 4 to 7 wait for the watchdog change on `master` and then run in order, since each edits `editor.mjs` or the include. Task 7b is an engine task and can run beside them. Task 8 last.
