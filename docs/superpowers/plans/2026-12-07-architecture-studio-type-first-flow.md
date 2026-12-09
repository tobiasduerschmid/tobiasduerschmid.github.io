# Architecture Studio Type-First Flow Implementation Plan

> **Note (2026-12-08).** As built, the view is named *Components* on screen (internal key `library`; this document's
> "Types view" is that view). Component types carry `Purpose` and `Responsibility` statements in the model and in the
> text form. The keyboard shortcuts page (`/shortcuts/`) gained rows for the sentence form's keys. The body below is the
> design as approved and is not rewritten.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Studio's views and design path put component types second, and a type's behavior can be read and edited as sentences without opening a diagram.

**Architecture:** The view order and the path are data changes in the include and in `design-path.mjs`. A pure module turns a type's handlers into rules and rule lines (`type-rules.mjs`), a second pure module holds the rule edits as model-to-model functions (`type-rule-edits.mjs`), and a Properties module renders the sentence form on top of both (`diagram-properties-rules.mjs`). The Types view's cards read the same rule lines. The document model, the engine and the text form do not change.

**Tech Stack:** Plain ES modules under `js/architecture-studio/`, the Jekyll include, CSS modules, `node:test` unit tests, Playwright browser tests.

**Spec:** `docs/superpowers/specs/2026-12-07-architecture-studio-type-first-flow-design.md`. Read it with every task; it is the authority where this plan is silent or wrong.

## Global Constraints

- Work in `/Users/tobiasduerschmid/Projects/tobiasduerschmid.github.io/.claude/worktrees/studio-tour` only. Do not commit, stage, stash, push or switch branches. The controller snapshots the tree after each task.
- Do not change the engine or the model: `js/architecture-studio/*.ts`, `analysis.mjs`, `model.mjs` and the text form (`studio-dsl*.mjs`) stay as they are. Saved designs must open unchanged.
- Internal names stay: the view key `library`, `{ kind: 'library' }`, `data-studio-view="library"`, the `Library` block. Only what a student reads changes.
- Do not touch the tour's files: `js/architecture-studio/tour-*.mjs`, `scripts/tests/architecture-studio-tour*.test.js`, `scripts/tests/helpers/architecture-studio-tour-studio.js`. Another worker writes them at the same time.
- WCAG 2.2 AA on every page. Read `.agents/skills/wcag-aa-compliance/SKILL.md` before any browser-facing change. Every control has a visible label and an accessible name that contains it; targets are at least 24 by 24 CSS pixels; nothing relies on color alone.
- Text sizes: inherit, or `em`. Never `rem` for text (the root is 62.5%), and nothing a student reads below `0.9em`.
- Presentation lives in CSS modules under `css/`: no `<style>` block, no `style="…"` attribute. Every color rule has its `html.dark-mode` counterpart, and print stays light. Read `.agents/skills/light-dark-mode/SKILL.md` and `.agents/skills/print-light-mode/SKILL.md`.
- Read `.agents/skills/maintainable-code/SKILL.md` and `.agents/skills/test-design/SKILL.md` before writing code or tests. Every new test must be seen failing before the code that makes it pass. Browser tests find elements by role and accessible name and never use `waitForTimeout`.
- No new browser storage, no new keyboard shortcut.
- A test that the change makes wrong is rewritten to the new behavior, never deleted without a replacement that covers what it covered.
- Unit tests: `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test <files>` from the worktree root.
- Browser tests: `JEKYLL_PORT=4670 npx playwright test --project=chromium <files>` from the worktree root. An overlay server on port 4670 serves the worktree's Studio files live; the controller's dispatch says how to restart it.
- Wording fixed by the spec is used verbatim. The lists are in the tasks.

## Review Focus

1. A type with a guard, a timer, a state change or routing: the sentence form must show each as a clause and must not lose it when another field of the same rule is edited. Tests in Tasks 2 and 4.
2. *Remove rule* on an input that a connector uses: the design is unchanged and the message names the connector. Tests in Tasks 2 and 4.
3. A design saved before this change (every example in `examples.mjs`) opens, shows a path with eight steps, and runs to the same result. Test in Task 1.
4. A watched component's type: its monitoring rule and Heartbeat routine are listed read-only, and editing another rule of that type keeps the monitoring intact. Tests in Tasks 2 and 4.
5. Shares of several outcomes after add, remove and edit always add to exactly 1 in the model (no drift such as 0.9999), and the form shows whole or short decimal percentages. Test in Task 2.

---

### Task 1: View order, names and the design path

**Files:**
- Modify: `_includes/architecture-studio.html` (the view bar; any other list of views in the include)
- Modify: `js/architecture-studio/design-path.mjs`, `js/architecture-studio/editor-guide.mjs`, `js/architecture-studio/editor.mjs` (guide actions only), `js/architecture-studio/diagram-commands.mjs` (`addLibrary`: what the Types view's *Component type* tool creates)
- Modify: `js/architecture-studio/diagram-projection.mjs` (the Library view's title and description), and the modules that show the view's name to a student: `editor-find.mjs`, `assistant-activities.mjs`, `diagram-context-menu.mjs`, `connector-catalog.mjs`, `editor-forms.mjs`, `editor-inspector.mjs`, `_includes/architecture-studio-proposal-diagram.html`, and whichever of `editor-top-row.mjs`, `editor-phone-layout.mjs`, `editor-windows.mjs`, `editor-menu.mjs` list views
- Test: `scripts/tests/architecture-studio-design-path.test.js`, `tests/architecture-studio-guide.spec.js`, and every Studio test that names the Library view or a path step

**Interfaces:**
- Produces: `designPath(model, { issues, run })` keeps its shape `{ steps: [{ id, label, state, status, advice, action }], next }`. The step ids are now `requirements`, `types`, `architecture`, `availability`, `deployment`, `workload`, `simulate`, `improve`, with the labels *Requirements*, *Component types*, *Architecture*, *Availability*, *Deployment*, *Workload*, *Simulate*, *Improve*. `isStarterBehavior` and `isStarterHost` stay exported.
- Action shapes are unchanged (`add`, `view`, `locate`, `run`). New uses: `add('Define a component type', 'library', 'component')`; `locate('Edit <type>', { view: { kind: 'library' }, kind: 'node', id: 'type:<type>' })`; `add('Place a component', 'topology', 'type:<first component type>')`; `open('Open Availability', 'availability')`; `open('Open Types', 'library')`.

- [ ] **Step 1: Rewrite the path's unit tests first.** In `scripts/tests/architecture-studio-design-path.test.js`, replace the cases for `components`, `connectors` and `behavior` by cases for the new steps, and keep every case for the unchanged steps. Build models with the helpers the file already uses. Required cases, each asserting `state`, `status`, `advice` and `action`:
  - `types` is `todo` on a design without component types: status `no component types yet`; advice `Say which kinds of parts the system has. A component type states what it receives, how long it works, and what it sends.`; action label `Define a component type`, kind `add`, view `library`, tool `component`.
  - `types` is `defaults` while a type has the starter behavior, placed or not: status `1 type on the starter behavior`; advice as today (`Component1 still uses the starter behavior: 10 ms of processing, then one event out. Set the processing times your design assumes.`); action label `Edit Component1`, kind `locate`, target `{ view: { kind: 'library' }, kind: 'node', id: 'type:Component1' }`.
  - `types` is `defaults` for a type without any handler: status `1 type without a rule`; advice `Empty receives nothing yet. Say what it receives, how long it works, and what it sends.`; action `Edit Empty`. A type without a rule comes before a starter type when both exist.
  - a watchdog type (one with `watch`) never makes `types` read `defaults`.
  - `types` is `attention` when an attached input has no handler, with that problem's message and action.
  - `types` is `done` otherwise: status `3 component types`; advice `Each component type sets how its components process what they receive.`; action `Open Types`, view `library`.
  - `architecture` is `todo` without components: status `no components yet`; advice `Place a component of each type the system needs.`; action label `Place a component`, kind `add`, view `topology`, tool `type:<id of the first component type>`. Without any component type the action is the `Define a component type` action.
  - `architecture` is `todo` with two components and no connector: status, advice and action of today's `connectors.todo`.
  - `architecture` is `attention` for a connector problem, and `done` with status `3 components, 2 connectors`, advice `Components are instances of your types. Connectors carry events from an output port to the input ports that accept them.`, action `Open Architecture`.
  - `availability` is `defaults` when no component in any scope and no host has a mean time to failure and no watchdog exists: status `nothing can fail`; advice `No component or host fails in this design. Give one a mean time to failure to see how the design copes.`; action `Open Availability`, view `availability`.
  - `availability` is `done` with status `2 failure times, 1 watchdog` and advice `Failure times and watchdogs decide how long the system is up.` (one component and one host with a mean time to failure, one watchdog; use the `watched-worker` example from `availability-examples.mjs` plus a host failure time).
  - `availability` is `attention` for a run-blocking issue whose path matches `/^types\[\d+\]\.(watch|heartbeats)/` and for a connector issue on a monitoring connector; such an issue does not make `architecture` read `attention`. Produce the first with a ping/echo watchdog whose timeout is not shorter than its interval.
  - `next`: on a blank design `requirements`; with a requirement `types`; with a defined type `architecture`; with a placed component `workload`; after a run with a starter type `types`; after a run with everything defined and nothing failing `availability`; then `deployment` for the automatic host.
  - `every example still has a path of eight steps and a next step`: loop over `studioExamples`.
  - in `scripts/tests/architecture-studio-diagram.test.js`: `the Types view's Component type tool adds a starter type and stays in the view`: `diagramAdd(model, { kind: 'library' }, 'component')` → the new type passes `isStarterBehavior`, the result selects `type:<id>` and has no `open`.

- [ ] **Step 2: Run and see the new cases fail.** Run: `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/architecture-studio-design-path.test.js`

- [ ] **Step 3: Implement the path.** In `design-path.mjs`: the new `stepLabels`, `guidance` and `stateRules`; facts for every component type (`model.types` without `watch`), for failure times (`mttfMs` not null on instances of the model and of every `assemblyLibrary` scope, and on hosts) and for watchdogs (instances whose type has `watch`, in every scope); `issueStep` sends `missingHandler` to `types`, a path matching `/^types\[\d+\]\.(watch|heartbeats)/` to `availability`, a connection or connector-instance issue whose located target is a monitoring element (`isMonitoringElement` in `monitoring-filter.mjs`) to `availability`, other connector issues to `architecture`, and the rest as today. `nextStep` is unchanged. In `diagram-commands.mjs`, `addLibrary` for the tool `component` creates the starter type (`createComponentKind(model, 'processor')`, as *New component* does) and no longer opens the type's diagram. In `editor.mjs`, `performGuideAction` needs no new kind; check that `add` with view `library` opens Types and adds the type, and that `locate` on `type:<id>` opens Types with the type selected.

- [ ] **Step 4: Run the path tests and see them pass.**

- [ ] **Step 5: Browser tests for order and names.** In `tests/architecture-studio-guide.spec.js` and a new block in `tests/architecture-studio-workspace.spec.js` (or the spec that already checks the view bar):
  - `the views read Requirements, Types, Architecture, Availability, Deployment, Workloads, Results`: the texts of the buttons in the group *Studio views*, in order. The same order in the folded *View* list (narrow window) and in the phone *View* list.
  - `the Types view is titled Types and its diagrams lead back to it`: open *Types*; the diagram title reads `Types`; open a type's behavior; the breadcrumb button reads `Back to Types`.
  - `the design path has eight steps from Requirements to Improve`: open the chip; the step names in order are the eight labels.
  - `a blank design is led from requirements to a first result`: *New design* → chip `Step 1 of 8: Requirements`, action *Define requirements*; save one functional requirement → `Step 2 of 8: Component types`, action **Define a component type**; press it → the Types view is open with one type `Component1` selected; the chip reads `Step 3 of 8: Architecture` and its action **Place a component**; press it → Architecture shows one component of type `Component1`; chip `Step 6 of 8: Workload`; *Add workload*, then *Run simulation* → Results reports 8 of 8 requests within 1,000 ms; the chip then reads `Step 2 of 8: Component types` with the action **Edit Component1**.
  Rewrite the existing guide tests that assert the old labels (`Step 2 of 8: Components`, `Step 4 of 8: Behavior`, and the ones the old order made true).

- [ ] **Step 6: Implement order and names.** The view bar's buttons in the new order with the label `Types`; every other student-facing list of views in that order. `Library` → `Types` wherever the string names the view or what it holds: the projection's `title` and description, *Back to Types*, Find, the assistant's activity label, *Open Types*, `Create a type in Types first.`, the group `Types of this design` in the *Connector type* field (today `Library types`), `Component types` and `Assemblies` as headings of the two model forms (today `Component library`, `Assembly library`), the proposal diagram's label. Keep `Library` where it names the block of the text form (`studio-dsl-*.mjs`, the Model DSL help, parser messages).

- [ ] **Step 7: Find and update every test that the renames and the path change.** Run: `grep -rln -E "Library|Back to Library|of 8: (Components|Connectors|Behavior)|Reuse a type" tests/architecture-studio*.spec.js tests/helpers scripts/tests/architecture-studio-*.test.js` and fix each use that names the view, a path step or a renamed string. Leave uses that name the text form's block.

- [ ] **Step 8: Run everything.** `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/architecture-studio-*.test.js` and `JEKYLL_PORT=4670 npx playwright test --project=chromium tests/architecture-studio*.spec.js`: no new failure against the baseline the dispatch names.

---

### Task 2: Rules of a type

**Files:**
- Create: `js/architecture-studio/type-rules.mjs`
- Create: `js/architecture-studio/type-rule-edits.mjs`
- Test: `scripts/tests/architecture-studio-type-rules.test.js`
- Test: `scripts/tests/architecture-studio-type-rule-edits.test.js`

**Interfaces:**
- Consumes: `diagramUpdate`, `diagramRemove`, `diagramAdd`, `diagramConnect` from `diagram-model.mjs` with the view `{ kind: 'behavior', typeId }` (selection ids `handler:<h>`, `outcome:<h>:<o>`, `emission:<h>:<o>:<e>`, `input:<port>`, `output:<port>`); `normalizeOutcomeMass` from `diagram-edit-utils.mjs`; the monitoring-port test of `monitoring-filter.mjs` / `watch-edits.mjs` (`isWatchPort`); `validateArchitecture` from `analysis.mjs`.
- Produces:

```js
// type-rules.mjs — pure, reads only
/** One rule per handler of the type, in handler order. */
export function typeRules(model, type)
// → [{ handler /* index */, input /* port id */, event, guard /* '' or 'state = Open, request class = stage' */,
//      monitoring /* boolean */,
//      outcomes: [{ index, share /* 0..1 */, durationMs, sends /* port ids */, nextState, timers /* [{ input, delayMs }] */ }],
//      routed /* [{ output, policy }] for outputs it sends that have a routing attachment */ }]
/** A rule as one line: 'charge → 250 ms → charged'. */
export function ruleLine(rule)
/** The lines of a type's card: rule lines, the Watch line of a watchdog type, Heartbeat routines; at most `limit`, then '+ N more'. */
export function ruleLines(model, type, limit = 4)
export function typeUseCount(model, typeId)          // components of the type in every scope
export function typeUseText(model, typeId)           // 'Used by 3 components' | 'Used by 1 component' | 'Not placed yet'

// type-rule-edits.mjs — pure; each returns a new model for one action of the student and never mutates its argument.
// A refused edit throws an Error whose message can be shown to the student.
export function setRuleTime(model, typeId, handler, outcome, durationMs)
export function setRuleInput(model, typeId, handler, input)             // an existing input port id
export function addRuleOutput(model, typeId, handler, outcome, output)  // an existing output port id, or { id, event } for a new port
export function removeRuleOutput(model, typeId, handler, outcome, position)
export function addRuleOutcome(model, typeId, handler)
export function removeRuleOutcome(model, typeId, handler, outcome)
export function setRuleShare(model, typeId, handler, outcome, share)    // 0..1
export function addRule(model, typeId, input)                           // { id, event } for a new input port
export function removeRule(model, typeId, handler)
export function renameTypePort(model, typeId, portId, { id, event })
export function removeTypePort(model, typeId, portId)
```

- [ ] **Step 1: Write the failing tests for reading rules** in `scripts/tests/architecture-studio-type-rules.test.js`. Build small models as literals (a `types` entry with `inputs`, `outputs`, `handlers`) or parse text with `parseDesignDsl`. Cases:
  - `a rule with one outcome reads input, time and outputs`: `ruleLine` gives `charge → 250 ms → charged`; several outputs `place → 50 ms → charge, mail, confirmed`; no output `log → 5 ms → nothing`; a time of `0.5` reads `0.5 ms`, `1200` reads `1,200 ms`.
  - `several outcomes read as a count and a mean`: outcomes 0.7 × 100 ms and 0.3 × 300 ms → `notify → 2 outcomes, mean 160 ms`.
  - `a guard leads the line`: `[state = Open] place → 50 ms → charge`; a request class `[request class = stage] offer → 0 ms → show`; both `[state = Open, request class = stage] …`.
  - `typeRules reports what the sentence form shows but does not edit`: a handler with `state`, an outcome with `nextState: 'Closed'`, `timers: [{ input: 'retry', delayMs: 500 }]`, and a route on an emitted output → `guard`, `outcomes[0].nextState`, `outcomes[0].timers`, `routed` as specified.
  - `monitoring rules are marked`: from the `watched-worker` example, the `Worker` type's rule on `ping` has `monitoring: true` and its rule on `receive` has `monitoring: false`; `ruleLines` writes the monitoring rule as `ping → 0 ms → echo (monitoring)`.
  - `a watchdog type shows its Watch line`: `ruleLines` of the watchdog type has one line that starts with `Watch · ` and ends with the text the Watch element shows in the type's diagram today.
  - `a Heartbeat routine is a line`: for a type with `heartbeats: [{ output: 'heartbeat' }]`, a line `Heartbeat on heartbeat (monitoring)`.
  - `a card shows at most four lines`: six rules → four rule lines and `+ 2 more`.
  - `use is counted in every scope`: `Not placed yet`; `Used by 1 component`; with a second instance inside an `assemblyLibrary` scope `Used by 2 components`.

- [ ] **Step 2: Run and see them fail.** Then implement `type-rules.mjs` and see them pass. Numbers use `new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })`.

- [ ] **Step 3: Write the failing tests for rule edits** in `scripts/tests/architecture-studio-type-rule-edits.test.js`. Start each from this design (parse with `parseDesignDsl`), and assert on the returned model and, where stated, that `validateArchitecture(result)` is empty and that the argument is deeply equal to a clone taken before the call:

```
System "Shop" {
  Component orders : Orders { WaitingCapacity 8; }
  Component mailer : Mailer { WaitingCapacity 8; }
  Connector send-mail { Role source; Role destination; Mode queue; Delay 0 ms;
    Attachment orders.mail To send-mail.source; Attachment mailer.send To send-mail.destination; }
  Library {
    ComponentType Orders { Port place Input Order; Port mail Output Order; Port confirmed Output Order;
      On place { Outcome { Probability 1; Duration 50 ms; Emit mail; Emit confirmed; } } }
    ComponentType Mailer { Port send Input Order; Port sent Output Order; Port failed Output Order;
      On send { Outcome { Probability 1; Duration 600 ms; Emit sent; } } }
  }
  Deployment { Host Server { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }
    Allocate orders To Server; Allocate mailer To Server; }
  Workloads { Experiment { Horizon 1000 ms; Replications 1; Seed 1; } }
}
```

  - `setRuleTime changes one outcome's time`: `setRuleTime(model, 'Mailer', 0, 0, 150)` → 150; a negative time throws.
  - `addRuleOutput adds an existing output after the others`: `addRuleOutput(model, 'Mailer', 0, 0, 'failed')` → emit `['sent', 'failed']`; adding `sent` again throws `/already sends sent/`.
  - `addRuleOutput can create the port`: `addRuleOutput(model, 'Mailer', 0, 0, { id: 'logged', event: 'Log' })` → the type has the output `logged` of event `Log` and the outcome emits it; an id that a port of the type already has throws.
  - `removeRuleOutput stops sending but keeps the port`: `removeRuleOutput(model, 'Orders', 0, 0, 0)` → emit `['confirmed']`, the port `mail` still exists and the connector `send-mail` is still attached.
  - `addRuleOutcome gives the new outcome an equal share`: one outcome → shares `[0.5, 0.5]`; again → each `1/3` within 1e-9 and their sum exactly 1; the new outcome has the first outcome's time and sends nothing.
  - `removeRuleOutcome returns its share to the others in proportion`: shares `[0.5, 0.3, 0.2]`, remove the first → `[0.6, 0.4]` within 1e-9, sum exactly 1; removing the only outcome throws `/needs at least one outcome/`.
  - `setRuleShare keeps the others' proportions`: `[0.5, 0.3, 0.2]`, set the first to `0.8` → `[0.8, 0.12, 0.08]` within 1e-9, sum exactly 1; a share above 1 or below 0 throws.
  - `shares always add to exactly one`: 50 random sequences of add, remove and set (a seeded generator in the test) → after each step the sum of `probability` over the outcomes is `=== 1`.
  - `addRule adds an input port with its rule`: `addRule(model, 'Mailer', { id: 'resend', event: 'Order' })` → a new input `resend` and a handler on it with one outcome of 10 ms that sends nothing; valid.
  - `removeRule removes the handler and its unused port`: on a copy without the connector, `removeRule(model, 'Mailer', 0)` → no handler and no port `send`.
  - `removeRule is refused while a connector uses the port`: on the fixture, `removeRule(model, 'Mailer', 0)` throws; the message names `send-mail`; the model is unchanged.
  - `removeRule keeps a port that another rule uses`: a type with two guarded handlers on one input → removing one keeps the port.
  - `renameTypePort renames the port everywhere`: `renameTypePort(model, 'Orders', 'mail', { id: 'notify', event: 'Order' })` → the outcome emits `notify`, the connector's source is `orders.notify`; valid.
  - `removeTypePort is refused while the port is used`, with today's message.
  - `an edit keeps what the sentence form does not edit`: on a type with a guarded handler, an outcome with `nextState` and a timer, and a route, `setRuleTime` and `addRuleOutput` leave `state`, `requestClass`, `nextState`, `timers` and `routes` as they were.
  - `a monitoring rule cannot be edited`: on the `watched-worker` example, `setRuleTime` on the `ping` rule throws `Managed by its watchdog. Edit it in Availability.`; `setRuleTime` on the `receive` rule works and leaves the monitoring connector and the `ping` rule intact.

- [ ] **Step 4: Run and see them fail.** Then implement `type-rule-edits.mjs`: use the diagram's edit functions where one call does the whole job (an outcome's time, removing an emission, a share through `normalizeOutcomeMass`, renaming or removing a port); compose the rest on a `structuredClone` and finish with `validateArchitecture`, throwing its first message. After every change of shares, set the last outcome's share to `1 − (sum of the others)` so the sum is exactly 1.

- [ ] **Step 5: Run both test files and see them pass**, output without warnings. Run the whole Studio unit suite once: no new failure.

---

### Task 3: The Types view

**Files:**
- Modify: `js/architecture-studio/diagram-projection.mjs` (`library`), `js/architecture-studio/diagram-commands.mjs` (`addLibrary`), `js/architecture-studio/diagram-surface-markup.mjs` and the surface modules that draw a node card, `css/architecture-studio-diagram.css` or `css/architecture-studio-uml.css` (where component cards are styled)
- Test: `scripts/tests/architecture-studio-diagram.test.js` (the library projection), `tests/architecture-studio-types.spec.js` (new)

**Interfaces:**
- Consumes: `ruleLines`, `typeUseText` from Task 2.
- Produces: a Library node of kind `type` carries `ports` (inputs and outputs as display-only ports), `rules` (the strings of `ruleLines`) and `use` (the string of `typeUseText`). The Library palette's first tool stays `tool('component', 'Component type')`.

- [ ] **Step 1: Failing unit tests** for the projection of the Library view: a type node has `rules` equal to `ruleLines(model, type)`, `use` equal to `typeUseText(model, type.id)`, and its ports listed with their event types; assemblies and connector types are unchanged. (Task 1 already made the *Component type* tool create a starter type without opening its diagram.)

- [ ] **Step 2: Failing browser tests** in `tests/architecture-studio-types.spec.js` (load the relay example unless stated):
  - `a type card shows its ports, its rules and its use`: in Types, the card `Decoder` shows `decode : Frame`, `decoded : Frame`, the line `decode → 820 ms → decoded` and `Used by 4 components`.
  - `a card's description reads its ports and rules`: the card's accessible description contains `Receives decode (Frame)`, `Sends decoded (Frame)` and the rule line.
  - `ports on a type card cannot be connected`: the card has no button whose name starts with `Connect`.
  - `Component type adds a starter type, selects it and puts focus in its name`: activate *Component type* in the Types build bar → a card `Component1` with `receive : Event`, `send : Event`, `receive → 10 ms → send`, `Not placed yet`; Properties is open and the focused field is *Component type ID*; the view is still Types (no diagram was opened).
  - `a watchdog type shows its Watch line`: load `watched-worker`; the card `PingEchoWatchdog` has a line starting `Watch · `.
  - `long cards stay readable`: a type with six rules (upload a design) shows four rule lines and `+ 2 more`.
  - the Studio specs' accessibility checkpoint on the Types view in light and dark mode.

- [ ] **Step 3: See both fail, then implement.** The card keeps the component notation of Architecture (title row with the *Open* control, ports left and right) and adds a divider, the rule lines and the use line. The text is paragraph size like other card text; lines wrap inside the card, and the card grows instead of clipping. The accessible description is built from text, not from the drawing: `Receives <id> (<Event>), …. Sends …. <rule line>. … <use>.`

- [ ] **Step 4: Run the new tests, the diagram unit tests, then the whole Studio suite**: no new failure against the baseline.

---

### Task 4: Behavior as sentences in Properties

**Files:**
- Create: `js/architecture-studio/diagram-properties-rules.mjs`
- Modify: `js/architecture-studio/diagram-properties.mjs`, `js/architecture-studio/diagram-properties-structure.mjs` (the fieldset *Behavior of {type}*), `js/architecture-studio/diagram-properties-behavior.mjs` (`componentTypeProperties`), `js/architecture-studio/diagram-edits.mjs` (the `setProcessingTimes` path goes), `js/architecture-studio/diagram-editor.mjs` (what the rule list needs from the editor: commit, open the diagram on an element, place a component)
- Create or modify: a CSS module for the rule list (`css/architecture-studio-rules.css`, added to `_includes/head.html`'s Studio stylesheet list)
- Test: `tests/architecture-studio-types.spec.js`, and the existing tests of the processing-time fields, rewritten

**Interfaces:**
- Consumes: Task 2's `typeRules` and every function of `type-rule-edits.mjs`.
- Produces:

```js
// diagram-properties-rules.mjs
/**
 * Render the sentence form of a type's behavior into `container`.
 * host: { commit(nextModel, notice?), report(message), openInDiagram(typeId, selection?), place(typeId), duplicate(typeId) }
 * options: { actions: boolean }  // the three type actions; false in a component's Properties
 */
export function ruleList(container, model, type, host, options)
```

Wording, verbatim: legend `Behavior of <type>`; each rule a group named `Rule for <input>` (with a guard: `Rule for <input>, <guard>`); the labels `When`, `arrives`, `it works for`, `ms`, `then sends`; with several outcomes `In`, `% of cases it works for`, `ms, then sends`; buttons `Add output`, `Add another possible outcome`, `Remove outcome`, `Remove rule`, `Add what it receives`, `Edit in diagram`, `Open as diagram`, `Place in Architecture`, `Duplicate type`; options `New input…`, `New output…`; fields `Port ID`, `Event type`; the disclosure `Ports (<n>)`; clauses `only in state <state>`, `only for request class <class>`, `then becomes <state>`, `then schedules <input> after <n> ms`, `<output> is routed by <policy>`; the tag `monitoring` with `Managed by its watchdog. Edit it in Availability.`; `This type receives nothing yet.`; the sharing sentence of today (`Only this component uses type X.` / `Shared by N components of type X.`).

- [ ] **Step 1: Failing browser tests** (in `tests/architecture-studio-types.spec.js`):
  - `a type's behavior reads as a sentence`: relay example, Types, select `Decoder` → Properties has the group *Rule for decode* with `When` = `decode : Frame`, `it works for` = `820`, and the chip `decoded`.
  - `changing the time changes the card and the results`: set `it works for` to `400`, press Enter → the card line reads `decode → 400 ms → decoded`; Undo restores `820` in one step.
  - `an output can be added and removed`: on a type with a second output, *Add output* → choose it → a second chip and the card line lists both; its *Remove …* button removes the chip; the port still exists under *Ports*.
  - `New output… creates the port`: choose `New output…`, enter `logged` and `Log`, confirm → chip `logged`; *Ports* lists `logged`.
  - `a rule can get a second outcome and lose it again`: *Add another possible outcome* → two outcome rows with `50` %; set the first to `70` → the second reads `30`; *Remove outcome* on the second → the single form again.
  - `Add what it receives adds a port and its rule in one step`: → a group *Rule for …* with focus in its *Port ID* field; one Undo removes both.
  - `Remove rule is refused while a connector uses its port`: on `Decoder` → the status names the connector, and the rule is still there. On an unplaced type the rule and its port go.
  - `what the sentence form cannot edit is still shown`: upload a design with a guarded handler, a state change, a timer and a route → the clauses read as specified, each with *Edit in diagram*, which opens the type's diagram with that element selected.
  - `a monitoring rule is read-only`: `watched-worker`, Types, select `Worker` → the rule for `ping` has the tag `monitoring`, the note, and no editable control; the rule for `receive` is editable.
  - `the sentence form and the diagram are one model`: change the time in Properties, *Open as diagram* → the outcome node reads the new time; change the outcome's time in the diagram's Properties, *Back to Types*, select the type → the sentence shows it.
  - `Place in Architecture adds a component of the type and shows it`: → the Architecture view is open with a new component of that type selected.
  - `a component's Properties show the same rules`: in Architecture select `decoder1` → the fieldset *Behavior of Decoder* has the group *Rule for decode* and `Shared by 4 components of type Decoder.`; there is no field named *Processing time for decode (ms)*; changing the time there changes all four decoders' cards in Types.
  - `the rule list works in the phone Properties sheet at 320 CSS pixels`: no horizontal scroll inside the sheet; every control's box is at least 24 by 24.
  - the accessibility checkpoint with a type selected, in light and dark mode.
  Rewrite the existing tests that used *Processing time for … (ms)* to use the rule's `it works for` field.

- [ ] **Step 2: See them fail, then implement `ruleList`** and mount it under *Component type ID* for a selected type in Types, and in place of the fieldset's processing-time fields for a selected component. Each action calls one function of `type-rule-edits.mjs` and commits its result; a thrown error goes to the status line through `host.report` and changes nothing. A field commits on Enter and on blur when its value changed. After a commit the list is rendered again and focus returns to the control that was used, or to the new rule's *Port ID* field after *Add what it receives*. Remove `setProcessingTimes` and the message *Edit a handler with several outcomes in its behavior view.* with it.

- [ ] **Step 3: Styles.** The sentence wraps; controls are inline with their words; chips and buttons keep 24 px targets; light, dark and print. No font size below the surrounding Properties text.

- [ ] **Step 4: Run the Types spec, the Properties-related Studio specs, then the whole Studio suite and unit tests**: no new failure against the baseline.

---

### Task 5: Adding components in Architecture, the start card, and the documentation

**Files:**
- Modify: `js/architecture-studio/diagram-projection.mjs` (`topologyPalette`), `js/architecture-studio/parts-hierarchy.mjs`, `js/architecture-studio/diagram-parts.mjs` (category icons, the empty note), `js/architecture-studio/diagram-commands.mjs` (the notice), `js/architecture-studio/diagram-empty-canvas.mjs`, `_includes/architecture-studio.html` (the start card)
- Modify: `docs/architecture-studio.md`, `js/architecture-studio/skills/**` (the assistant's knowledge of views and the path)
- Test: `scripts/tests/architecture-studio-parts-hierarchy.test.js`, `scripts/tests/architecture-studio-diagram.test.js`, `tests/architecture-studio-types.spec.js`, the build-bar tests in the existing Studio specs and `tests/helpers/architecture-studio.js`

**Interfaces:**
- Produces: the Architecture palette's groups are `Components` and `Connectors` (and `Public ports` inside an assembly, unchanged). `Components` holds one tool per component type that is not a watchdog type and per assembly (ids `type:<id>`, `assembly:<id>` as today), then the tools `component` (*New component*) and the five work kinds under the nested menu `New component type`.

- [ ] **Step 1: Failing unit tests**: the topology palette of the relay example has the groups in the order `Components`, `Connectors`; `Components` lists the five relay types, then the nested menu `New component type` with *New component*, *Sink*, *Splitter*, *Router*, *Request–reply service*, *Load balancer*; `partsHierarchy` gives the category id `components` with the bar label `Components`; a blank design's `Components` category has only the nested menu.

- [ ] **Step 2: Failing browser tests**:
  - `the Architecture build bar offers the design's types first`: the bar *Add to Architecture* has the buttons *Components*, *Connectors*, *Search*, *Text*; the Components box lists the relay's types and the row *New component type*; activating `Decoder` places `decoder5 : Decoder`.
  - `New component still creates a type and a component, and says so`: *Components* → *New component type* → *New component* → the status line reads `Created type Component1 and placed <id>.`, where `<id>` is the new component's id as the canvas shows it.
  - `a design without types says so`: new design, *Components* → the box shows `No component types yet.` above *New component type*.
  - `the start card leads to a first type`: new design → the card's buttons are *Define requirements*, **Define a component type**, *Open an example*; the second opens Types with a new type selected. After that, back in Architecture, the card's second button reads **Place a component** and opens the Components box.
  - `Search still finds every part`: searching `sink` finds *Sink*.
  Rewrite the existing tests and helpers that open the *New* or *Types* group.

- [ ] **Step 3: See them fail, then implement.**

- [ ] **Step 4: Documentation.** In `docs/architecture-studio.md`: the opening paragraph and the workspace table (the seven views in the new order, *Types*); *Follow the design path* (the eight steps, the states, *Uses defaults* for starter behavior, nothing failing and the automatic host, the new walk from a blank design: *Define requirements* → *Define a component type* → *Place a component* → *Add workload* → *Run simulation*); a new section **Define component types** before *Add components and connectors* (the Types view, the card, the sentence form, several outcomes, what is shown but edited in the diagram, monitoring rules, *Place in Architecture*); *Add components and connectors* (the Components and Connectors groups); *Define behavior* (the diagram as the full notation); every other mention of the Library view. Keep *Library* where the text form's block is meant. Follow the project's writing rules in the file's existing style. In `js/architecture-studio/skills/**`: every mention of the Library view and of the path's order.

- [ ] **Step 5: Run everything**: the Studio unit tests, the whole Studio browser suite, and `WCAG_AUDIT_URL_FILTER='/SEBook/tools/architecture-studio' JEKYLL_PORT=4670 npx playwright test --project=chromium tests/wcag22-complete-audit.spec.js`. No new failure against the baseline.
