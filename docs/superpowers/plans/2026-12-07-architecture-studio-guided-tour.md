# Architecture Studio Guided Tour Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A guided tour that runs inside the live Architecture Studio from one YAML script, with a tour panel, highlights, end-of-step pauses, and a first nine-step tour on a bookshop checkout.

**Architecture:** Pure modules check a script, apply its design changes as data and compute the scene at every cue (`tour-spec.mjs`, `tour-text-edits.mjs`), and run the timeline against a host, a clock and a speaker (`tour-player.mjs`). The editor gets a small seam (an unsaved session and a host object) and mounts the tour UI (`editor-tour.mjs`) only on a tour page. The script reaches the browser as inline JSON.

**Tech Stack:** Plain ES modules under `js/architecture-studio/`, Jekyll include and data file, CSS module, `node:test` unit tests, Playwright browser tests. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-07-architecture-studio-guided-tour-design.md`. Read it with every task; it is the authority where this plan is silent or wrong.

## Global Constraints

- Work in `/Users/tobiasduerschmid/Projects/tobiasduerschmid.github.io/.claude/worktrees/studio-tour` only. Do not commit, stage, stash, push or switch branches. The controller snapshots the tree after each task.
- Do not change the engine: `js/architecture-studio/*.ts` and `analysis.mjs` stay as they are.
- No new browser storage. A tour page writes no stored data, and does not read the stored draft, overlay choice or Auto-run choice. The assistant (ThinkMate) is off on a tour page, so none of its stored data is read or written.
- The tour never moves keyboard focus by itself: showing a scene, opening a view, selecting an element and highlighting leave focus where it is.
- Nothing is put on `window`.
- Nothing plays before the student presses **Start tour**. Everything that moves can be paused.
- WCAG 2.2 AA on every page. Read `.agents/skills/wcag-aa-compliance/SKILL.md` before any browser-facing change.
- Text sizes: inherit, or `em`. Never `rem` for text (the root is 62.5%), and nothing a student reads below `0.9em`.
- Presentation lives in `css/architecture-studio-tour.css` only: no `<style>` block, no `style="…"` attribute. Values computed at run time (the highlight's position and size) may be set from JavaScript. Every rule has its `html.dark-mode` counterpart where a color is involved, and the tour panel and highlight are hidden in `@media print`. Read `.agents/skills/light-dark-mode/SKILL.md` and `.agents/skills/print-light-mode/SKILL.md`.
- Read `.agents/skills/maintainable-code/SKILL.md` and `.agents/skills/test-design/SKILL.md` before writing code or tests. Every new test must be seen failing before the code that makes it pass. Browser tests find elements by role and accessible name and never use `waitForTimeout`.
- No test-only switch in product code.
- User-visible wording that the spec fixes is used verbatim: *Guided tour*, *Start tour*, *Pause*, *Play*, *Continue*, *Previous step*, *Replay step*, *Steps*, *Speed*, *Transcript*, *Exit tour*, *Hide tour panel*, *Your turn*, *The tour's design is back.*, *Paused, because you changed something. Continue puts the tour's design back.*, *The tour's design is not saved in this browser.*, *This step of the tour could not be shown.*, *Open the Studio*, *Start again*, *Take the guided tour*, *Skip to tour*.
- Unit tests: `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test <files>` from the worktree root.
- Browser tests: `JEKYLL_PORT=4670 npx playwright test --project=chromium <files>` from the worktree root. An overlay server on port 4670 serves the worktree's Studio files live; the controller's dispatch says how to restart it and which Liquid it understands.

## Review Focus

1. A script with a typo in an action name or a view name: `checkTour` must name the place (`steps[2].cues[0].do[1]`), and the browser must show *This step of the tour could not be shown.* instead of stopping silently. Tests in Task 1 and Task 3.
2. The student edits the design while a cue waits for simulation results: the tour pauses, and Continue restores the cue's scene and plays the cue again without a second, stale run finishing later and advancing the tour. Test in Task 2.
3. A highlight target that is not on screen (a folded view bar, a closed Properties card, a phone): no ring, no error, the tour goes on. Tests in Task 2 and Task 4.
4. Reload or open with `#step=<unknown>`: the tour opens at its first step. Test in Task 4.
5. A student's stored draft, overlay choice and Auto-run choice are byte-identical before and after a whole visit to the tour page, including Continue after an edit. Test in Task 3.

---

### Task 1: Script rules

**Files:**
- Create: `js/architecture-studio/tour-text-edits.mjs`
- Create: `js/architecture-studio/tour-spec.mjs`
- Test: `scripts/tests/architecture-studio-tour-text-edits.test.js`
- Test: `scripts/tests/architecture-studio-tour-spec.test.js`

**Interfaces:**
- Consumes: `parseDslSyntax(source)` from `studio-dsl-syntax.mjs` (statements `{ name, args: token[], body? }`; a token is `{ kind: 'word'|'string'|'number'|'symbol'|'list', value }`); `projectOf(design)`, `openEntry(project)`, `withOpenDesign(project, design)`, `branchVersion(project, { name })`, `switchVersion(project, name)` from `project-versions.mjs`.
- Produces:

```js
// tour-text-edits.mjs
/** Apply one text edit to a design's source text and return the new source. Throws an Error whose message names the block or text it could not find. */
export function applyTextEdit(source, edit)
// edit is exactly one of:
//   { add: string, to: string }        { set: string, in: string }
//   { remove: string, in: string }     { replace: string, with: string }

// tour-spec.mjs
export class TourError extends Error { where; }   // where: e.g. 'steps[2].cues[0].do[1]'
export const tourViews = ['requirements', 'types', 'architecture', 'availability', 'deployment', 'workloads', 'results', 'comparison'];
export const tourOverlays = ['allocation', 'workloads', 'results'];
export const tourPanels = ['menu', 'views', 'run', 'build', 'properties', 'path', 'status', 'canvas'];
export const defaultPauseAfter = 0.55;
/** Check a script and fill its defaults. Returns a new object; throws TourError that names the place. */
export function checkTour(spec)
/** Seconds a cue's narration lasts without audio: words / (2.6 × speed), at least 1.5. */
export function narrationSeconds(say, speed = 1)
/** Seconds from the start of the narration at which `phrase` is reached, searching from character offset `from`; undefined when it does not occur. Returns { time, offset } so the next anchor continues after it. */
export function anchorTime(say, phrase, duration, from = 0)
/** The sentences of a cue with the time each starts: [{ text, start }]. */
export function subtitleSentences(say, duration)
/** Apply a `change` (one edit or a list) to a design and return the new design. */
export function changeDesign(design, change, studio)
/** The scene at the start of every cue and at the end of every step. */
export function tourScenes(tour, studio)   // → [{ id, scenes: Scene[], end: Scene }] in step order
/** Check a step's `expect` list; returns [{ ok, message }]. */
export function checkExpectations(expect, { design, run, scenarioStatus })
```

`studio` is the set of Studio functions the rules need, injected so the module stays pure:
`{ parseDesign(text), printDesign(design), blankDesign(), watch(design, { component, with }), convert(design, { connector, to }) }`.

A `Scene` is `{ project, view, scope, selection, overlays, highlight, ran }`: `project` in the shape of `project-versions.mjs`; `view` one of `tourViews`; `scope` `null`, `{ behavior }` or `{ connector }`; `selection` an element or `null`; `overlays` a sorted array from `tourOverlays`; `highlight` `{ target, label }` or `null`; `ran` true once a `run: simulation` came before.

- [ ] **Step 1: Write the failing tests for text edits** in `scripts/tests/architecture-studio-tour-text-edits.test.js`. Use this fixture and parse every result with `parseDesignDsl` from `js/architecture-studio/studio-dsl.mjs` to prove it is still a design:

```js
const base = `System "Shop" {
  Component mailer : Mailer { WaitingCapacity 32; }
  Connector send-mail { Role source; Role destination; Mode call; Delay 0 ms;
    Attachment orders.mail To send-mail.source; Attachment mailer.send To send-mail.destination; }
  Component orders : Orders { WaitingCapacity 32; }
  Library {
    ComponentType Orders { Port place Input Order; Port mail Output Order; Port confirmed Output Order;
      On place { Outcome { Probability 1; Duration 50 ms; Emit mail; Emit confirmed; } } }
    ComponentType Mailer { Port send Input Order; Port sent Output Order;
      On send { Outcome { Probability 1; Duration 600 ms; Emit sent; } } }
  }
  Deployment { Host Server { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }
    Allocate orders To Server; Allocate mailer To Server; }
  Workloads { Experiment { Horizon 1000 ms; Replications 1; Seed 1; } }
}`;
```

Tests (one behavior each):
  - `add appends declarations to a named block`: `{ add: 'Host Mail { Lanes 2; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }', to: 'Deployment' }` → parsed design has hosts `['Server', 'Mail']`.
  - `add to System adds a top-level declaration`: adding `Component backup : Mailer { WaitingCapacity 8; }` with `to: 'System'`, followed by a second edit that adds `Allocate backup To Server;` to `Deployment` (a component needs a host to parse) → instance ids `['mailer', 'orders', 'backup']` in any order (assert as a set).
  - `add creates Review when the design has none`: `{ add: 'Requirement FR-1 { Title "Place an order"; }', to: 'Review' }` → `design.review.requirements[0].id === 'FR-1'`.
  - `set replaces the statement with the same keyword`: `{ set: 'Mode queue;', in: 'Connector send-mail' }` → the connection `send-mail` has `mode === 'queue'`.
  - `set reaches a nested block and adds a missing statement`: `{ set: 'Duration 150 ms;', in: 'ComponentType Mailer / On send / Outcome' }` → 150; `{ set: 'MeanFailure 20000 ms; Startup 2000 ms;', in: 'Component mailer : Mailer' }` → `mttfMs === 20000` and `startupMs === 2000`.
  - `set refuses a keyword that occurs more than once`: `{ set: 'Port x Input Order;', in: 'ComponentType Mailer' }` throws `/occurs more than once/`.
  - `remove takes out one statement or block`: `{ remove: 'Emit mail', in: 'ComponentType Orders / On place / Outcome' }` → emit `['confirmed']`; `{ remove: 'Connector send-mail', in: 'System' }` → no connection.
  - `replace swaps text that occurs once, whatever its white space`: `{ replace: 'Duration   600 ms;', with: 'Duration 300 ms;' }` → 300; a text that occurs twice (`'Probability 1;'`) throws `/occurs 2 times/`; a text that does not occur throws `/does not occur/`.
  - `an unknown block is named in the error`: `{ set: 'Lanes 2;', in: 'Deployment / Host Nowhere' }` throws `/No block "Host Nowhere" in "Deployment"/`.
  - `#n picks one of several blocks with the same header`: on a fixture whose `On send` has two `Outcome` blocks (probabilities 0.7 and 0.3), `{ set: 'Duration 900 ms;', in: 'ComponentType Mailer / On send / Outcome #2' }` changes only the second; the same path without `#2` throws `/More than one block "Outcome"/`; `Outcome #3` throws `/No block "Outcome #3"/`.
  - `an edit with two forms or none is refused`: `{ add: 'X;', set: 'Y;' }` and `{}` throw `/exactly one of add, set, remove, replace/`.

- [ ] **Step 2: Run them and see them fail**

Run: `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/architecture-studio-tour-text-edits.test.js`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `applyTextEdit`** on the syntax tree: parse with `parseDslSyntax`, change the tree, print it with a small printer of this module (word as is, string with `JSON.stringify`, number with `String`, symbol as is, list as `[a, b]`). Rules:
  - A block path is split at ` / `. The first segment `System` means the root statement; any other first segment is looked up among the root's children and, when it is not found there, among the children of the root's blocks (so `ComponentType Mailer` is found inside `Library` and `Host Server` inside `Deployment`). A segment matches a child that has a body and whose header (keyword and arguments joined by single spaces, strings quoted) equals the segment after collapsing white space.
  - A segment may end with ` #n` (n from 1) to pick the n-th child with that header.
  - No match for the one-segment path `Review` creates that block at the end of the root. Any other miss throws `No block "<segment>" in "<parent header>".` Two or more matches without ` #n` throw `More than one block "<segment>" in "<parent header>".`
  - `add`: parse the text as statements and append them to the block.
  - `set`: parse the text as statements; each replaces the one child with the same keyword or is appended; two or more children with that keyword throw `"<keyword>" occurs more than once in "<block>". Use replace.`
  - `remove`: exactly one child whose header equals the text or starts with it followed by a space; otherwise throw `"<text>" matches <n> statements in "<block>".`
  - `replace`: on the source text, with every run of white space in the needle matching any white space; throw `"<text>" does not occur.` or `"<text>" occurs <n> times.`

- [ ] **Step 4: Run the text-edit tests and see them pass.**

- [ ] **Step 5: Write the failing tests for the script rules** in `scripts/tests/architecture-studio-tour-spec.test.js`. Build `studio` from the real modules: `parseDesignDsl`, `printDesignDsl` (`studio-dsl.mjs`), a `blankDesign` taken from `parseDesignDsl('System "Untitled" { Library {} Deployment {} Workloads { Experiment { Horizon 1000 ms; Replications 1; Seed 1; } } }')`, `watch` through `diagramWatchWith(design, { kind: 'topology', concern: 'availability' }, { componentId, choice: 'new:' + with }).model` (`diagram-model.mjs`), and `convert` through `convertConnector` (`connector-conversion.mjs`) with the value `'direct:' + to` for `queue`, `call`, `dispatch` and `'kind:' + to` otherwise. Put that factory in `scripts/tests/helpers/architecture-studio-tour-studio.js` as `tourStudio()`; Tasks 2 and 5 reuse it.

Tests:
  - `a valid script gets its defaults`: a two-step script without `pause_after`, `do`, `start.view`, `start.overlays` → `checkTour` returns cues with `pause_after === 0.55`, `do` `[]`, `start.view === 'architecture'`, `start.overlays` `[]`.
  - `each fault names its place` (table-driven): unknown action `{ jump: 1 }` → where `steps[0].cues[0].do[0]`, message `/Unknown action "jump"/`; two actions in one entry; `view: library` → `/Unknown view "library"/`; `overlay: { heat: on }`; `highlight: { panel: sidebar }`; a duplicate step id → where `steps[1].id`; a duplicate cue id; an `at` phrase that is not in `say` → `/"sixty" does not occur in this cue's narration/`; a second `at` that occurs only before the first; empty `say`; a step without cues; a step without `try`; `version: 2`; ids that are not lowercase letters, digits and hyphens.
  - `narration lasts as long as its words take`: `narrationSeconds('one two three four five six seven eight nine ten eleven twelve thirteen')` equals `5` (13 / 2.6); with `speed = 2` equals `2.5`; `'Hi.'` equals `1.5`.
  - `an anchor falls where its words start`: for `say = 'aaaa bbbb cccc dddd'` and `duration = 4`, `anchorTime(say, 'cccc', 4).time` equals `2`; a phrase that does not occur → `undefined`; `anchorTime(say, 'aaaa', 4, 5)` → `undefined`.
  - `subtitles are the cue's sentences in order`: `'First one. Second one? Third.'` with duration 6 → three entries, texts as written, `start` of the first `0`, strictly increasing.
  - `changeDesign applies a list as one change and a command through the Studio`: from the Task-1 fixture design, `[{ set: 'Mode queue;', in: 'Connector send-mail' }, { set: 'Duration 150 ms;', in: 'ComponentType Mailer / On send / Outcome' }]` → both hold; `{ convert: { connector: 'send-mail', to: 'message-queue' } }` → no connection `send-mail`, a connector instance `send-mail`; `{ watch: { component: 'mailer', with: 'heartbeat' } }` → one more instance whose type has `watch.method === 'heartbeat'`.
  - `a change that does not parse names the step`: `tourScenes` on a script whose second cue sets `Duration many;` throws `TourError` with where `steps[0].cues[1].do[0]`.
  - `scenes carry what came before`: a script with `view: types`, `open: { behavior: Orders }`, `select: { type: Orders }`, `overlay: { results: on }`, `highlight: { panel: properties }`, `run: simulation`, `version: { new: queued }` spread over three cues and two steps → the scene of each cue shows exactly the actions before it (assert `view`, `scope`, `selection`, `overlays`, `highlight`, `ran`, `openEntry(scene.project)` name); a `view` action clears `scope` and `selection`; the highlight is `null` at the first scene of the next step; `end` of the last step has every change applied.
  - `expectations read the design, the run and the scenarios`: `{ value: 'design.types.length', equals: 2 }` ok; `{ value: 'run.workloads.checkout.onTime', equals: 76 }` against `{ workloads: [{ id: 'checkout', onTime: 76 }] }` ok and against 75 not ok with a message that states both numbers; `{ value: 'run.instances.mailer.availability.uptime.mean', about: 0.87, within: 0.005 }` ok for 0.873 and not ok for 0.86; `{ scenario: 'QS-1', is: 'Met' }` with `scenarioStatus = id => 'Missed'` not ok; a path that leads nowhere is not ok and says `nothing at "run.workloads.none"`.

- [ ] **Step 6: Run them and see them fail.** Run: `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/architecture-studio-tour-spec.test.js`

- [ ] **Step 7: Implement `tour-spec.mjs`.**
  - `checkTour`: `version` must be `1`; `id`, `title`, `summary` are non-empty strings; `speech` and `media` pass through unchanged; `given` is an optional list of numbers (the example's givens, which the replay test exempts from its narration check); `expect` is allowed on a step (checked against the step's end design) and on a cue (checked against the design after that cue's actions), with the entry shapes `checkExpectations` reads; `start.design` a string or absent; `start.view` from `tourViews` (default `architecture`); `start.overlays` from `tourOverlays`. A `do` entry has exactly one of `view`, `open`, `select`, `highlight`, `change`, `overlay`, `run`, `wait`, `version`, plus optional `at` (string) and `label` (string, only with `highlight`). Element keys: `type`, `component`, `port` (`component.port`), `connector`, `host`, `workload`. Target keys: the element keys and `view`, `control`, `field`, `region`, `panel`. `run` accepts only `simulation`; `wait` accepts `results` or a positive number; `version` accepts `{ new }` or `{ open }`.
  - `anchorTime` and `subtitleSentences` spread time over the letters of `say` (white space does not count): the time of a character offset is `duration × (non-space characters before it) / (non-space characters in say)`. `anchorTime` returns `{ time, offset }` with `offset` just after the phrase.
  - `overlay` values may be `on`/`off` or `true`/`false`: Jekyll's YAML reader turns `on` and `off` into booleans. `open` also makes `types` the scene's view.
  - `tourScenes`: start from `projectOf(studio.parseDesign(start.design) ?? studio.blankDesign())`; `change` goes through `changeDesign` on the open version's design and `withOpenDesign`; `version: { new }` is `branchVersion` then the new version is open; `version: { open }` is `switchVersion`. Wrap any error of an action in `TourError` with its place.
  - `checkExpectations`: a path is split at `.`; on an array a segment selects the record whose `id` equals it, or the array's `length`; `scenarioStatus(id)` supplies the status for `{ scenario, is }`.

- [ ] **Step 8: Run both test files and see them pass.**

Run: `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/architecture-studio-tour-text-edits.test.js scripts/tests/architecture-studio-tour-spec.test.js`
Expected: all pass, no warnings.

---

### Task 2: Player

**Files:**
- Create: `js/architecture-studio/tour-player.mjs`
- Create: `js/architecture-studio/tour-speech.mjs`
- Test: `scripts/tests/architecture-studio-tour-player.test.js`

**Interfaces:**
- Consumes from Task 1: `checkTour`, `tourScenes`, `changeDesign`, `narrationSeconds`, `anchorTime`, `subtitleSentences`, `Scene`, and the test helper `tourStudio()`.
- Produces:

```js
// tour-speech.mjs
/** A speaker that only keeps time. `clock` is { now(): ms, after(ms, fn): cancel }. */
export function silentSpeaker(clock)
// speaker.speak(cue, { speed }) → { duration /* seconds at speed 1 */, done: Promise<void>, pause(), resume(), stop() }

// tour-player.mjs
export function createTourPlayer({ tour, scenes, studio, host, speaker, clock, onChange })
// returns {
//   state(),            // { status, stepIndex, cueIndex, subtitle, progress, speed, message }
//   play(),             // Start tour, Play, and Continue: what the one main button does in the current status
//   pause(),
//   replayStep(), previousStep(), goToStep(id),
//   setSpeed(rate),     // 0.75, 1, 1.25 or 1.5
//   studentChanged(),   // the editor reports an edit or view change the tour did not make
//   dispose(),
// }
```

`status` is one of `ready` (before Start), `playing`, `paused`, `took-over` (paused because the student changed something), `your-turn` (end of a step), `finished` (end of the last step), `failed` (a step could not be shown). `progress` is the played share of the step's cues, 0 to 1. `message` is the text for the panel's status line.

`host` is the editor seam of Task 3; the player uses `show(scene)` (Promise), `apply(design)` (boolean), `design()`, `openView(name)`, `openScope(scope)`, `select(element)`, `setOverlay(kind, on)`, `run()` (Promise), `results()` (Promise), `newVersion(name)`, `openVersion(name)`, `highlight(target, label)`, `pulse()`.

- [ ] **Step 1: Write the failing tests** with a fake clock (`now`, `after`, and a test-side `advance(ms)` that fires due timers in order and awaits microtasks), a recording fake host (every call appended to `calls`; `run()` and `results()` return promises the test resolves or rejects) and `silentSpeaker(clock)`. Scripts are small literals checked with `checkTour` and `tourScenes(tour, tourStudio())`.
  - `nothing happens before the first play`: after creation `status === 'ready'`, `host.calls` is empty.
  - `play shows the first scene and speaks the first cue`: `play()` → first call is `show` with `scenes[0].scenes[0]`; `status === 'playing'`; `subtitle` is the first sentence of the cue.
  - `actions run in order and an anchored action waits for its words`: a cue `say: 'aaaa bbbb cccc dddd'` (1.54 s; use a `speed` that makes it 4 s or assert against `narrationSeconds`) with `do: [{ view: types }, { highlight: { panel: properties }, at: 'cccc' }]` → `openView('types')` is called at once, `highlight` only after half the narration time has been advanced.
  - `a change is applied through the host`: a `change` action → `host.apply` receives a design in which the change holds; `host.pulse` is called when a highlight is set, and not otherwise.
  - `a cue ends after its narration, its actions and its pause`: with `pause_after: 1`, the second cue's first action is not called until narration time + 1 s have been advanced.
  - `a cue that runs the simulation waits for the results`: `run: simulation` → `host.run` called; advancing the clock far beyond the narration does not start the next cue; resolving the promise does.
  - `the end of a step is the student's turn`: after the last cue `status === 'your-turn'`, `message` is `Your turn. ` followed by the step's `try`; the clock holds no pending timer.
  - `play at the end of a step continues with the next step's scene`: `play()` → `show` is called with the next step's first scene and `status === 'playing'`.
  - `the last step ends the tour`: `status === 'finished'`; `play()` restarts at the first step (Start again).
  - `pause holds the narration and play resumes it`: `pause()` then advancing the clock changes nothing; `play()` continues the same cue; the remaining actions run once.
  - `a student change pauses the tour and play restores the cue's scene`: `studentChanged()` while playing → `status === 'took-over'`, `message === 'Paused, because you changed something. Continue puts the tour's design back.'`; `play()` → `show` with the current cue's scene, then the cue's actions run again from its first.
  - `a student change while a run is awaited does not advance the tour later`: `studentChanged()` during an awaited `run()`, then resolve the stale promise → no further host call; `play()` → the cue starts again and calls `run` once more.
  - `a student change during the student's turn does nothing`: `studentChanged()` in `your-turn` leaves the status; the next `play()` still shows the next step's scene and sets `message` to `The tour's design is back.`
  - `replayStep, previousStep and goToStep show a step's first scene and play it`; `goToStep('nope')` does nothing.
  - `setSpeed shortens narration but not a simulation run`: at 1.5 a 3 s narration ends after 2 s of clock; an awaited run still waits for its promise; `setSpeed(3)` is ignored.
  - `a failed run or a refused change fails the step`: `host.run` rejects, or `host.apply` returns `false` → `status === 'failed'`, `message === 'This step of the tour could not be shown.'`; `play()` goes to the next step.
  - `onChange is called whenever the state changes`, with the new state.
  - `dispose stops timers and narration`: after `dispose()` advancing the clock makes no host call.

- [ ] **Step 2: Run and see them fail.** Run: `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/architecture-studio-tour-player.test.js`

- [ ] **Step 3: Implement `silentSpeaker` and `createTourPlayer`.** Keep one "run token" per started cue; every asynchronous continuation (a timer, a resolved `run()`, a finished narration) checks that its token is still current before it acts, so a paused, replayed or abandoned cue can never continue. Host actions map one to one: `view` → `openView`, `open` → `openScope`, `select` → `select` (`none` → `null`), `highlight` → `highlight(target, label)` (`none` → `highlight(null)`), `change` → `apply(changeDesign(host.design(), change, studio))`, `overlay` → `setOverlay`, `run` → `run()`, `wait: results` → `results()`, `wait: n` → the clock, `version` → `newVersion` / `openVersion`. The highlight is cleared at the end of a step.

- [ ] **Step 4: Run the tests and see them pass**, output without warnings.

---

### Task 3: The editor seam, the tour page and a playing tour

Runs after the type-first flow plan is complete.

**Files:**
- Modify: `js/architecture-studio/editor.mjs` (the unsaved session, the host, mounting the tour)
- Modify: `js/architecture-studio/diagram-overlays.mjs`, `js/architecture-studio/editor-auto-run.mjs` (no stored preference in an unsaved session; switching an overlay from code)
- Modify: `js/architecture-studio/diagram-editor.mjs` (opening a scope and selecting an element without moving focus, and finding an element's DOM node, by a tour element reference)
- Modify: the assistant's mount in `editor.mjs` and `_includes/architecture-studio.html` (no assistant on a tour page)
- Create: `js/architecture-studio/tour-host.mjs` (builds the host object from the editor's functions; the mapping from tour view names to Studio view keys lives here)
- Create: `js/architecture-studio/editor-tour.mjs` (`mountStudioTour(root, host)`)
- Create: `_includes/architecture-studio-tour.html`
- Modify: `_includes/architecture-studio.html`
- Create: `SEBook/tools/architecture-studio-tour.md`
- Create: `_data/studio_tours/first-design.yml` (a two-step draft; Task 5 writes the full tour)
- Create: `css/architecture-studio-tour.css`; Modify: `_includes/head.html` (one more Studio stylesheet line)
- Test: `tests/architecture-studio-tour.spec.js`; Modify: `tests/helpers/architecture-studio.js` (an `openTour(page)` helper)

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces: the host object of the spec's section *The editor seam*:

```js
// tour-host.mjs
/** The functions a tour may call. `editor` is what mountStudio passes in; see the list below. */
export function createTourHost(editor)
// → { show(scene), apply(design), design(), project(), openView(name), openScope(scope), select(element),
//     setOverlay(kind, on), run(), results(), newVersion(name), openVersion(name), elementFor(element),
//     onStudentChange(listener), studio }
// `studio` is the object Task 1 calls `studio` (parseDesign, printDesign, blankDesign, watch, convert), built from the real modules.
export const studioViewOf = { requirements: 'requirements', types: 'library', architecture: 'topology', availability: 'availability',
  deployment: 'deployment-diagram', workloads: 'workload-diagram', results: 'results', comparison: 'comparison' };

// editor-tour.mjs
export function mountStudioTour(root, host)
```

The Liquid in the two includes is limited to these forms, because the test server renders them without Jekyll:
`{% if page.studio_tour %}…{% endif %}`, `{% unless page.studio_tour %}…{% endunless %}` (neither nested in the other), `{{ page.studio_tour }}`, `{% include architecture-studio-tour.html %}` and, once, `{{ site.data.studio_tours[page.studio_tour] | jsonify | replace: '</', '<\/' }}`.

- [ ] **Step 1: The page and the data.** `SEBook/tools/architecture-studio-tour.md` with front matter `title: "Architecture Studio tour: your first design"`, `layout: sebook`, `permalink: /SEBook/tools/architecture-studio-tour`, a `description`, `architecture_studio: true`, `studio_tour: first-design`, and the same body as `SEBook/tools/architecture-studio.md`. In `_includes/architecture-studio.html` the root `<section>` gets ` data-studio-tour="{{ page.studio_tour }}"` inside `{% if page.studio_tour %}`; a second skip link *Skip to tour* follows *Skip to canvas* inside the same condition; the tour include is included, inside the same condition, just before the status panel (`data-studio-float="status"`), so the panel's place in the DOM is its place on screen; and the assistant's include is wrapped in `{% unless page.studio_tour %}`. `_includes/architecture-studio-tour.html` holds the panel's static markup (a `<section>` named *Guided tour* with the step line, the subtitle paragraph, a status paragraph with `role="status"`, the *Your turn* block and the controls) and `<script type="application/json" data-studio-tour-spec>` with the one `jsonify` expression. The draft script starts from `System "Bookshop checkout" { Library { } Deployment { } Workloads { Experiment { Horizon 70000 ms; Replications 8; Seed 17; } } }` and has two steps with two cues each on the bookshop: step `requirements` (adds FR-1 and QS-1 with `change`, `view: requirements`) and step `types` (adds the type `Orders`, `view: types`, `select: { type: Orders }`, `highlight: { panel: properties }`), each with a `try`.

- [ ] **Step 2: Write the failing browser tests** in `tests/architecture-studio-tour.spec.js` (`openTour(page)` goes to `/SEBook/tools/architecture-studio-tour` and waits for the region *Guided tour*):
  - `the tour page opens paused with its title and a Start button`: the region shows the script's title and `2 steps`, the button *Start tour* is visible, the subtitle is empty.
  - `a visit leaves the student's stored work as it was`: before loading, set `localStorage` keys `architecture-studio-draft`, `architecture-studio-overlays` and `architecture-studio-auto-run` to known values with `addInitScript` (a small valid project text from `tests/helpers/architecture-studio-files.js`, `'["allocation"]'`, `'0'`) and `architecture-studio-spending` to `'{"marker":true}'`; start the tour, let step 1 reach *Your turn*, add a requirement by hand, press *Continue*; then compare `JSON.stringify(Object.entries(localStorage).sort())`, `document.cookie` and the list of IndexedDB database names with their values before the visit: all equal. The Studio's save status reads *The tour's design is not saved in this browser.*
  - `the assistant is off on the tour page`: no button or region named for ThinkMate is present (use the name the Studio page gives its assistant button).
  - `the tour never takes focus`: press *Start tour* with the keyboard and let step 1 play to *Your turn*; `document.activeElement` is the same main button throughout (its name is now *Continue*).
  - `a step plays its cues and hands over`: after *Start tour* the subtitle shows the first cue's first sentence; the Requirements sheet lists `FR-1`; the region reaches the heading *Your turn* with the step's `try` text and a button *Continue*.
  - `Continue puts the tour's design back`: in *Your turn* delete `FR-1` by hand; *Continue*; the status says *The tour's design is back.* and the Types view shows the type `Orders` (step 2 playing).
  - `an edit while the tour plays pauses it`: during step 1's first cue, change the design name; the status says *Paused, because you changed something. Continue puts the tour's design back.*; the main button reads *Continue*; pressing it plays the cue again.
  - `Pause stops the tour and Play resumes it`.
  - `the Studio page has no tour`: on `/SEBook/tools/architecture-studio` there is no region *Guided tour*.
  Use the Studio specs' existing accessibility checkpoint helper on the tour page in the first test.

- [ ] **Step 3: Run them and see them fail.** Run: `JEKYLL_PORT=4670 npx playwright test --project=chromium tests/architecture-studio-tour.spec.js`

- [ ] **Step 4: The unsaved session.** In `mountStudio`, `const unsaved = root.hasAttribute('data-studio-tour')`. When unsaved: the first project is `projectOf(blankModel())` instead of `readDraft(…)`; `saveDraft` writes nothing, and the save status is set once to *The tour's design is not saved in this browser.*; `mountStudioAutoRun` and `mountStudioOverlays` are told not to read or write their stored value (an option; Auto-run is on, no overlay is on); the assistant is not mounted, and the editor's calls to it (`reset`, `changed`, `replaceSpendingProject` and the others `mountStudio` makes) go to an object that does nothing. Check against `.agents/skills/cookie-storage-tracker/SKILL.md` and `cookies.html` that no Studio key is left that a tour visit reads or writes; `cookies.html` gains one sentence in the Studio section saying that the tour page stores nothing.

- [ ] **Step 5: The host.** Add to `mountStudio` only what `createTourHost` needs and cannot be built outside: a promise for "results are current" (resolved where `showRun` marks the results ready; rejected when a run fails or is cancelled), an overlay setter, `show(scene)`, and a notification for commits and view changes that did not come from the tour (the host sets a flag around its own calls). The host also gets `compare()` for the script action `compare: versions`: it opens Compare versions, starts the comparison the way *Run and compare* does, and resolves when the table is shown. `show(scene)` replaces the project without a confirmation and without moving focus: it does what `adoptProjectReplacement` does (`commit(…, { resetProject: true, replacement })` and the clearing of the other versions' histories, the latest run, the comparison choice and the view history) but not `replaceProject`'s confirmation and not its `openView('topology', { focus: true })`; then it opens the scene's view and scope, sets selection and overlays, and starts a background run when `scene.fresh`. It does not draw the scene's highlight; the player does. `select` and `openScope` must not call the focusing path of `diagram.revealProblem`; add a way to select and reveal without focus. Mount with `if (unsaved) mountStudioTour(root, createTourHost({ … }))`.

- [ ] **Step 6: `mountStudioTour`.** Read and `checkTour` the inline script, compute `tourScenes`, create the player with `silentSpeaker`, a real clock (`performance.now`, `setTimeout`) and the host `{ ...host, highlight, pulse }` (the two UI functions belong to this module), render the player's state into the panel (step line *Step N of M · title*, subtitle, status, *Your turn* block, the main button's name by status: *Start tour*, *Pause*, *Play*, *Continue*, *Start again*), and wire the main button, `host.onStudentChange → player.studentChanged`. A script that fails `checkTour` shows *This step of the tour could not be shown.* with the error's place in the console. In this task `host.highlight` and `host.pulse` do nothing; Task 4 fills them.

- [ ] **Step 7: Styles.** The panel floats at the bottom centre above the status line, like the Studio's other floating panels (`css/architecture-studio-workspace.css` is the model: same surface, border, radius and shadow tokens), in light and dark; hidden in print. The subtitle is the largest text in the panel.

- [ ] **Step 8: Run the tour spec, then the whole Studio suite**

Run: `JEKYLL_PORT=4670 npx playwright test --project=chromium tests/architecture-studio-tour.spec.js` — all pass.
Run: `JEKYLL_PORT=4670 npx playwright test --project=chromium tests/architecture-studio*.spec.js` and `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/architecture-studio-*.test.js` — no new failure against the baseline the dispatch names.

---

### Task 4: The complete panel, the highlight and the keys

**Files:**
- Create: `js/architecture-studio/tour-targets.mjs`
- Modify: `js/architecture-studio/editor-tour.mjs`, `_includes/architecture-studio-tour.html`, `css/architecture-studio-tour.css`
- Modify: the module that measures the workspace's panels for *Keep the diagram in view* and the one behind *Hide panels* (find them from `workspace-insets.mjs`'s callers and `editor-panels.mjs`)
- Modify: `_includes/architecture-studio.html` (Help menu entry, start card link), `shortcuts.html`
- Test: `tests/architecture-studio-tour.spec.js`, `scripts/tests/architecture-studio-tour-targets.test.js` if a pure part exists; Modify: `tests/architecture-studio-guide.spec.js` (the start card link)

**Interfaces:**
- Produces:

```js
// tour-targets.mjs
/** The element a target names inside the Studio root, or null when it is not on screen. `elementFor` resolves diagram elements. */
export function findTourTarget(root, target, elementFor)
```

- [ ] **Step 1: Write the failing browser tests** (add to the tour spec; extend the draft script as needed so each has something to show):
  - `a highlight rings its target and shows its label`: in step 2 an element with the test id-free locator `region 'Guided tour highlight'`… use the highlight's own accessible structure: the ring is decorative (`aria-hidden`), its label is visible text; assert the label text is visible and the ring's box encloses the Properties panel's box within 8 px on each side (compare `boundingBox()` values).
  - `a highlight follows its target when the window changes size`.
  - `a target that is not on screen gets no highlight and the tour goes on`: a `highlight: { control: "No such control" }` in the draft; the step still reaches *Your turn*; no label is visible.
  - `targets are found by role and name`: `{ view: types }` rings the *Types* view button; `{ control: "Run simulation" }` the Run button; `{ component: … }` the component's card on the canvas.
  - `the Steps list shows every step and jumps to one`: opening *Steps* lists both titles with the current one marked (`aria-current="step"`); choosing the second plays it from its first scene.
  - `Previous step and Replay step`.
  - `Speed offers four rates and Transcript shows the step's whole text`.
  - `the address names the step and a reload opens it paused`: after step 2 starts, the URL ends with `#step=types`; reload → the panel shows *Step 2 of 2*, the main button reads *Play*, the Types view is open; `#step=nope` opens step 1.
  - `Hide tour panel leaves a chip with Play / Pause`; *Hide panels* (Ctrl+\) leaves that chip on screen.
  - `Space and K toggle Play / Pause only while focus is in the tour panel`: with focus on the canvas, pressing K does not pause.
  - `Escape never ends the tour`.
  - `the subtitle is announced while no audio plays`: the subtitle element has `aria-live="polite"`; the status element announces *Step 2 of 2: …* on a step change.
  - `a selected element stays clear of the tour panel`: select a component near the bottom of the canvas by keyboard; its box does not intersect the tour panel's box.
  - `in a short window the tour panel stays in view and hides no focused control` (viewport 1000×500): the panel is inside the viewport after scrolling the workspace to its top and to its bottom; after tabbing through the workspace's controls, no focused control's box intersects the panel's box.
  - `Skip to tour moves focus to the tour's main button`.
  - `the tour page reflows at 320 CSS pixels`: no horizontal scroll (`scrollWidth <= clientWidth` on the document element); *Start tour* is visible.
  - `dark mode`: the panel's subtitle has at least 4.5:1 contrast and the ring at least 3:1 against the canvas (use the project's existing contrast helper if the Studio specs have one; otherwise the accessibility checkpoint).
  - `print hides the tour`: with `page.emulateMedia({ media: 'print' })` the panel and the highlight are not visible.
  - `the Studio links to the tour`: the Help menu has the link *Take the guided tour* above *Watch the Studio tutorial*; the start card on a new design has it.

- [ ] **Step 2: Run them and see them fail.**

- [ ] **Step 3: Implement targets and the highlight.** `findTourTarget`: `view` → the visible `[data-studio-view]` button for `studioViewOf[name]`, else the folded *View* button; `control` → the first visible `button`, `a[href]`, `[role=switch]`, `[role=checkbox]`, `input[type=checkbox]`, `summary` whose accessible name (its `aria-label`, else its text content, else its `title`, trimmed and with white space collapsed) equals the text or starts with it; `field` → the visible form control whose `<label>` text or `aria-label` equals the text or starts with it; `region` → the visible `[role=region]`, `[role=group]`, `section`, `fieldset` with that `aria-label` or labelled-by text; `panel` → `[data-studio-float="<name>"]` (use the include's own names for each of `tourPanels`; map where they differ); an element → `elementFor`. "Visible" means it has client rects and is not inside a `hidden` or `inert` ancestor. The highlight is one absolutely positioned box inside the workspace with `pointer-events: none`, placed from the target's rect relative to the workspace, re-measured on `resize`, on scroll of the canvas, with a `ResizeObserver` on the target and the workspace, and after each host action. An element target is first revealed the way a selection is. `pulse()` adds a class for one animation; under `prefers-reduced-motion: reduce` there is no animation.

- [ ] **Step 4: Implement the rest of the panel**: *Previous step*, *Replay step*, *Steps* (a popover list; Escape closes it first, in the Studio's escape order via `escape-order.mjs`), *Speed* (a `<select>` named *Speed* with `0.75×`, `1×`, `1.25×`, `1.5×`), *Transcript* (a `<details>`), *Exit tour* (a link to `/SEBook/tools/architecture-studio`), *Hide tour panel* and the chip, the step progress line (decorative), `#step=<id>` with `history.replaceState`, the keys, the live subtitle. The end of the tour shows **Open the Studio** and **Start again**.

- [ ] **Step 5: Workspace integration.** The tour panel counts as a panel for the free canvas area and for bringing a focused or selected element into view; *Hide panels* keeps the tour chip; where the Studio's panels stop floating, the tour panel keeps its place in the order and stays in view at the bottom of the window (`position: sticky`), with scroll padding so that a focused control is never behind it.

- [ ] **Step 6: Links and keys page.** Help menu and start card as in the spec; `tests/architecture-studio-guide.spec.js` updated for the start card link. Add the tour's keys to `shortcuts.html` in the Architecture Studio section, following `.agents/skills/keyboard-glossary-tracker/SKILL.md`.

- [ ] **Step 7: Run the tour spec, the guide spec, then the whole Studio suite and unit tests** as in Task 3, Step 8.

---

### Task 5: The first tour and its checks

**Files:**
- Modify: `_data/studio_tours/first-design.yml` (the full nine-step tour)
- Create: `scripts/tests/architecture-studio-tours.test.js`
- Modify: `tests/architecture-studio-tour.spec.js` (tests that named the two-step draft)
- Create: `docs/architecture-studio-tours.md` (how to write a tour: the script reference)
- Modify: `docs/architecture-studio.md` (a section *Take the guided tour* and the Help menu entry)

**Interfaces:**
- Consumes: everything above; `analyzeArchitecture`, `validateArchitecture` from `analysis.mjs`; `scenarioChecks` from `scenario-checks.mjs`; `js-yaml` (already a dev dependency) to read the YAML in the test.

- [ ] **Step 1: Write the replay test** `scripts/tests/architecture-studio-tours.test.js`, one `test` per file in `_data/studio_tours/*.yml` and per property:
  - `<id>: the script is valid` (`checkTour`).
  - `<id>: every change applies and every design is valid`: `tourScenes` does not throw; for every scene, `validateArchitecture(design)` of every version is empty.
  - `<id>: the design can run wherever the script runs`: at each `run: simulation` or `wait: results`, `validateArchitecture(design, { forRun: true })` is empty.
  - `<id>: every step's and cue's expectations hold`: for each step or cue with `expect`, run `analyzeArchitecture` on the design it is checked against (the step's end design; for a cue, the design after its actions, which is the next scene's design) when an entry reads `run.` or a scenario, and assert every `checkExpectations` row is ok, printing the failing messages.
  - `<id>: every number the narration states is expected`: for each step, every number in its `say` texts that is followed by `of`, `milliseconds`, `seconds`, `percent` or `%`, or is the second number of `N of M`, appears as an `equals` or `about` value (or its percentage as a fraction) in that step's `expect`. Numbers that are part of the example's givens are listed once in the script under `given:` (a list of numbers at the top level, accepted by `checkTour`) and are exempt.
  - `first-design: the narration takes five to ten minutes`: the sum of `narrationSeconds` and `pause_after` over all cues is between 300 and 600.
  - `first-design: nine steps in the order of the design`: step ids are `requirements`, `types`, `architecture`, `deployment`, `workload`, `run`, `improve`, `availability`, `next`.

- [ ] **Step 2: Run it and see it fail** on the two-step draft (nine steps, the duration).

- [ ] **Step 3: Write the tour.** Read `.agents/skills/narration-authoring/SKILL.md` (speech text), `.agents/skills/cs-tutorial-design/SKILL.md` and `.agents/skills/pedagogical-advisor/SKILL.md` first, and the memory notes the dispatch names. Follow the spec's section *The first tour* exactly for the steps, what each does, the numbers and the *Your turn* tasks. Design text, verified against the engine on 2026-12-07:
  - Types: `Orders` (`place` in; `charge`, `mail`, `confirmed` out; one rule: 50 ms, emits `charge`, `mail`, `confirmed` in that order), `Payment` (`charge` in, `charged` out, 250 ms), `Mailer` (`send` in, `sent` out, 600 ms); every port carries the event type `Order`.
  - Components `orders : Orders`, `payment : Payment`, `mailer : Mailer`, each `WaitingCapacity 32`. The text form needs a host for every component, so the `architecture` step's change also adds `Host Host1` (the Studio's automatic host: `Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W;`) and `Allocate <component> To Host1;` for each. The narration says that the Studio put all three on one automatic host.
  - Connectors `charge-card` (`orders.charge` → `payment.charge`) and `send-mail` (`orders.mail` → `mailer.send`), both `Mode call; Delay 0 ms;` with roles `source` and `destination`.
  - The `deployment` step replaces `Host1`, in one change list, by the hosts `ShopServer`, `PaymentServer`, `MailServer`, each `Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W;`, with one component on each.
  - Workload `checkout`: `Target orders.place; Completion orders.confirmed; Schedule poisson; Start 0 ms; Interval 1000 ms; Until 60000 ms; Deadline 1000 ms;` with `Observe mailed At mailer.sent { Deadline 5000 ms; }`. Experiment `Horizon 70000 ms; Replications 8; Seed 17;`.
  - Requirement `FR-1` (*A customer can place an order and receives a confirmation mail*) and scenario `QS-1` (`Quality Performance`, source *A customer*, stimulus *places an order*, environment *at one order per second*, artifact *Checkout*, response *confirms the order*, measure *95% within one second*, `Workload checkout; Metric on-time; Threshold 95; DeadlineMs 1000;`).
  - Step `improve`: `version: { new: queued }`, then `change: { set: "Mode queue;", in: "Connector send-mail" }`, then `view: comparison`. The first version keeps its name `main`; the narration calls the two designs by what their mail connector does.
  - Step `availability`: `change: { set: "MeanFailure 20000 ms; Startup 2000 ms;", in: "Component mailer : Mailer" }`, a run, then `change: { watch: { component: mailer, with: heartbeat } }`, a run, then `view: deployment`.
  - Expected values, each under `expect` in its step: `run` step: `run.workloads.checkout.onTime` 76, `run.workloads.checkout.eligible` 495, scenario `QS-1` `Missed`, `run.instances.orders.occupied.meanMs` about 900 within 2, `run.instances.orders.blocked.meanMs` about 850 within 2. `improve` step: `onTime` 495, `QS-1` `Met`, `run.workloads.checkout.latency.meanMs` about 371 within 1. `availability` step (end design, with the watchdog): `run.instances.mailer.availability.uptime.mean` about 0.873 within 0.002, `run.instances.mailer.availability.repair.meanMs` about 3533 within 5, and the observation `mailed` sent 418 of 495 (`onTime + late`; add both as `equals`). The figures without a watchdog (uptime 44.9%, 219 mails) are stated in the narration of that step's first run: put them in the `expect` of the cue that runs it (`run.instances.mailer.availability.uptime.mean` about 0.449 within 0.002, and 219 mails sent), which the replay test checks against the design after that cue.
  - Narration: plain spoken English, one idea per cue, two to four cues per step, numbers as digits with the unit spelled out. Each step's first cue says what the step is for. The `run` step asks for a prediction and then has `pause_after: 4`. Total narration between six and eight minutes.
  - Highlights: at least one per step, on the control a student would use for what the cue shows (the view button, the build bar, the Properties panel or a field in it, the Run button, the Overlays control, the result region). Use the labels as they are on screen after the type-first change.
  - Overlays: `allocation` on and off in `deployment`; `results` on in `run`; `workloads` on and off in `workload`.

- [ ] **Step 4: Run the replay test and see it pass.** Run: `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/architecture-studio-tours.test.js`

- [ ] **Step 5: Browser tests on the real tour.** Update the tests that named the draft's steps, and add:
  - `every highlight of the first tour finds its target`: at 1440×900, go through every step with the *Steps* list and let each play with the browser's clock sped up (Playwright's `page.clock`), collecting console warnings; none says a target was not found.
  - `the first tour reaches its last step and offers the Studio`: the last step's *Your turn* shows the link *Open the Studio* and the button *Start again*.
  - `the first run shows what the narration says`: after the `run` step, the Results sheet shows `76 of 495` and the scenario `QS-1` reads *Missed*.

- [ ] **Step 6: Documentation.** `docs/architecture-studio-tours.md`: the script reference (every key, action, target, edit form, timing rule, `expect`, how to add a second tour page, how audio is added later), written from the spec and the code as built. `docs/architecture-studio.md`: the section *Take the guided tour* (what it is, how to start, pause, continue, that the tour's design is not saved and the student's draft is untouched) and the Help menu line.

- [ ] **Step 7: Run everything.** The three tour unit test files, the tour spec, the whole Studio suite and the Studio unit tests, as in Task 3, Step 8.
