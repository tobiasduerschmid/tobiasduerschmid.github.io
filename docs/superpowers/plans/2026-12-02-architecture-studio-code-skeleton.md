# Architecture Studio Code View Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Code button on every selectable Architecture Studio element opens a Code view that shows that element as a partial code skeleton in Python, TypeScript, Java or C++, with links between elements and a small readable framework per language.

**Architecture:** A pure module turns the authored design and its inspection into language-neutral *units* (classes and wiring blocks) whose members are tagged with a model element and an origin. One printer per language turns units into idiomatic text with a line map. Hand-written framework sources per language are cut into classes by region markers. A view module renders text, line map and links and knows no element kind.

**Tech Stack:** Plain ES modules (`.mjs`) in `js/architecture-studio/`, `node --test` unit tests in `scripts/tests/`, Playwright specs in `tests/`, CSS modules in `css/`, Jekyll include. No new npm dependency.

**Spec:** `docs/superpowers/specs/2026-12-02-architecture-studio-code-skeleton-design.md`. Read it in full before any task. Also read `CLAUDE.md` and the skills it names for your task: `maintainable-code` and `test-design` always; `wcag-aa-compliance`, `light-dark-mode` and `print-light-mode` for Tasks 3 and 10.

## Global Constraints

- **Do not commit.** The user commits once, when the whole change is done. Leave work in the tree; never `git add -A`.
- No change to the design document format, the DSL, `analysis.ts` or any engine result. `npm run check:architecture-studio` must stay green.
- No new browser storage. The language choice is a module variable for the page session, starting at `python`.
- WCAG 2.2 AA in light, dark and print. No inline styles, no `<style>` blocks. Font sizes inherit or use `em`; never `rem` (1rem is 10 px on this site).
- Nothing by color alone: the focused lines and every origin mark are also text.
- Framework class names are fixed by the spec, section 4: elements `Join`, `Buffer`, `Distribute`, `Transfer`, `Deliver`, `Reply`; lines `Queued`, `BlockingCall`, `Dispatch`; connectors `Pipe`, `MessageQueue`, `CompetingQueue`, `PublishSubscribe`, `Broadcast`, `CallReturn`, `AsyncCallReturn`, `CorrelatedJoin`; base `Component`.
- Header sentence, identical in every Code view: "This code is a sketch for reading. It leaves out what handlers compute and everything the simulator assumes (times, probabilities, failures, the network), and it is not a complete program."
- Origin mark texts: `added by {tactic id}`, `changed inside by {tactic id}`, `role {role} in {style label}`, `crosses {host} to {host}`.
- Existing tests are the regression net: `node --test scripts/tests/architecture-studio-*.test.js` and the `tests/architecture-studio*.spec.js` specs pass before and after every task. In a fresh worktree set `LANG=en_US.UTF-8` and `NODE_PATH=<main checkout>/node_modules`; run Playwright with `PLAYWRIGHT_SERVE_BUILT_SITE=1` and its own `JEKYLL_PORT`.

## Review Focus

1. A design with no elements, or an element deleted while its Code view is on the Back stack: the view says the element no longer exists and offers Back; it never throws. (Task 3)
2. Names that are keywords or collide after case conversion (`class`, `in`, two ports `done` and `Done`): each language still prints distinct, legal identifiers. (Task 2, repeated in 7–9)
3. A component type with no occurrence, a connector instance with no attachment, a handler with no outcome: each still has a Code view with its class or line. (Tasks 1, 4)
4. A customized connector type (its own `elements`): the design's code composes exactly those elements with their parameters, not the catalog preset. (Task 5)
5. A very long class at 320 px: the code scrolls inside its container, the page does not scroll sideways, and links stay reachable by keyboard. (Task 3)

## File Structure

| File | Responsibility |
| --- | --- |
| `js/architecture-studio/code-targets.mjs` | What a Code view can be opened for: target identity, label, mapping from a diagram item and back to a diagram location |
| `js/architecture-studio/code-model.mjs` | Design to units; focus and context per target |
| `js/architecture-studio/code-comments.mjs` | Derived comment texts (outcomes, workloads, origins) |
| `js/architecture-studio/code-printers/{python,typescript,java,cpp}.mjs` | Units to text and line map, one idiom each |
| `js/architecture-studio/code-printers/index.mjs` | `codeLanguages`, `printUnit` dispatch |
| `js/architecture-studio/code-framework.mjs` | Parse framework sources by region markers; concept ids |
| `js/architecture-studio/code-frameworks/{python/studio_framework.py,typescript/studio-framework.ts,java/StudioFramework.java,cpp/studio_framework.hpp}` | The frameworks |
| `js/architecture-studio/editor-code-view.mjs` | The view: header, language, copy, links, Back |
| `css/architecture-studio-code.css` | Presentation, with dark and print |
| `scripts/check-architecture-studio-code-frameworks.mjs` | Compile or type-check the four frameworks; run the Python contract tests |

---

### Task 1: Code targets and the code model for component types

**Files:**
- Create: `js/architecture-studio/code-targets.mjs`, `js/architecture-studio/code-model.mjs`, `js/architecture-studio/code-comments.mjs`
- Test: `scripts/tests/architecture-studio-code-model.test.js`

**Interfaces (produces):**
- Target: `{ kind, id, scope? }`. Kinds in this task: `type`, `input`, `output`, `handler`, `outcome`, `state`, `timer`. `id` forms: type `Decoder`; port `Decoder.decode`; handler `Decoder#0`; outcome `Decoder#0/1`; state `Echo:Ready`; timer `Decoder#0/1/t0`.
- `codeTargetKey(target): string` — stable string identity.
- `codeTargetLabel(target, model): string` — e.g. `port Decoder.decode`.
- `buildCodeModel(model, inspection): { units: Unit[] }`.
- `Unit = { id, kind: 'component-class'|'assembly-class'|'wiring'|'connector-class'|'policy-class', name, base: { concept }|null, target, origin, members: Member[] }`.
- `Member = { id, kind: 'handler'|'output'|'state'|'comment'|'creation'|'binding'|'compose'|'periodic', target, origin, refs: Target[], data }`. `data` holds only model facts (port id, event, guard, sends, next state, timers, durations); no syntax.
- `Origin = { kind: 'authored' } | { kind: 'tactic', id, change: 'added'|'changed'|'inside' } | { kind: 'style', claim, role, label } | { kind: 'crossing', from, to } | { kind: 'watchdog', id }`. The `watchdog` kind and member kind `periodic` are declared and unused (spec section 7).
- `codeFocus(codeModel, target): { unit, members: string[], context: 'unit' } | null`.
- `outcomeComment(outcome): string` in `code-comments.mjs`: `works 820 ms, then emits decoded`; several sends joined with "and"; no send: `works 10 ms and ends the path`; `nextState` appends `, then moves to {state}`; a timer appends `, and sets a timer for {input} after {n} ms`.

- [ ] **Step 1: Write failing tests** on the relay example (`studioExamples` in `examples.mjs`) and the stateful `Echo` behavior of `docs/architecture-studio.md`:

```js
test('a component type becomes one class with a handler per input and an output per output port', () => {
  const { units } = buildCodeModel(relay, inspectArchitecture(relay));
  const forwarder = units.find(unit => unit.kind === 'component-class' && unit.name === 'Forwarder');
  assert.deepEqual(forwarder.members.filter(m => m.kind === 'handler').map(m => m.data.input), ['forward']);
  assert.deepEqual(forwarder.members.filter(m => m.kind === 'output').map(m => m.data.port), ['save', 'alert']);
  assert.equal(forwarder.base.concept, 'component');
});
test('weighted outcomes are alternatives in one comment, never a branch', () => {
  assert.deepEqual(handler('Forwarder', 0).data.alternatives.map(a => a.comment),
    ['80%: works 0 ms, then emits save', '20%: works 0 ms, then emits alert and save']);
});
test('a port focuses its handler inside its class', () => {
  const focus = codeFocus(codeModel, { kind: 'input', id: 'Decoder.decode' });
  assert.equal(focus.unit.name, 'Decoder');
  assert.deepEqual(focus.members, ['handler:Decoder#0']);
});
test('a type nobody uses and a handler with no outcome still have a focus', …);
test('a guarded handler carries its state and request class', …); // Echo: InState Ready, RequestClass Priority
```

- [ ] **Step 2: Run** `node --test scripts/tests/architecture-studio-code-model.test.js`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the three modules. `buildCodeModel` reads `model.types` here; later tasks add units. Keep one function per target kind in a lookup table for `codeFocus`.
- [ ] **Step 4: Run** the test file. Expected: PASS. Run the whole Studio unit suite. Expected: PASS.

### Task 2: The Python printer

**Files:**
- Create: `js/architecture-studio/code-printers/python.mjs`, `js/architecture-studio/code-printers/index.mjs`, `js/architecture-studio/code-printers/naming.mjs`
- Test: `scripts/tests/architecture-studio-code-printers.test.js`

**Interfaces:**
- Consumes: `Unit`, `Member`, `Origin` from Task 1.
- Produces: `codeLanguages = [{ id: 'python', label: 'Python' }, …]` (this task: python only; Tasks 7–9 append `typescript`, `java`, `cpp` in that order).
- `printUnit(language, unit, { conceptName }): Printed`, where `Printed = { text, lines: Line[] }` and `Line = { member: string|null, origin: Origin, links: { start, end, target?: Target, concept?: string }[] }`, one entry per line of `text`. `conceptName(concept)` returns the framework class name.
- `names(language)`: `{ typeName(id), memberName(id), handlerName(portId), unique(scopeNames) }` in `naming.mjs`. Rule: convert to the language's convention; append `_` to a keyword; on collision append `2`, `3`, … in declaration order.
- Python idiom (spec section 5): `class Decoder(Component):`, `async def on_decode(self, frame: Frame) -> None:`, outputs as `self.decoded: Output[Frame]` declared in `__init__`, send as `await self.decoded.send(frame)`, state as an `Enum` and a guard `if self.state is not State.READY: return`, timers as `self.after(ms, self.on_x)`. Stub body is the derived comment followed by the sends; origin marks are trailing comments.

- [ ] **Step 1: Write failing tests:** every member of every unit of every example has at least one line; every `links` range lies inside its line and covers the printed name; `Printed.text.split('\n').length === lines.length`; keyword and collision cases (`class`, `in`, `done`/`Done`) print distinct legal names; an origin `{kind:'tactic', id:'tactic-1', change:'added'}` line ends with `# added by tactic-1`; the Decoder class text equals a fixed expected string written out in the test.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Printers build lines through one small line-writer that records member, origin and link ranges as it appends, so the line map cannot drift from the text.
- [ ] **Step 4: Run.** Expected: PASS.

### Task 3: The Code view and its entry points

**Files:**
- Create: `js/architecture-studio/editor-code-view.mjs`, `css/architecture-studio-code.css`, `tests/architecture-studio-code-view.spec.js`
- Modify: `_includes/architecture-studio.html` (a hidden `<section data-studio-code>` beside the diagram pane), `_includes/head.html` (stylesheet list, after the other Studio sheets and before `print-light.css`), `js/architecture-studio/code-targets.mjs`, `js/architecture-studio/diagram-properties.mjs` (`openActions`), `js/architecture-studio/diagram-context-menu.mjs`, `js/architecture-studio/diagram-editor.mjs` and `js/architecture-studio/editor.mjs` (host wiring)

**Interfaces:**
- Consumes: `buildCodeModel`, `codeFocus`, `codeTargetLabel`, `printUnit`, `codeLanguages`.
- Produces: `codeTargetOf(item, view): Target|null` and `diagramLocationOf(target, model): { view, id }|null` in `code-targets.mjs`; `mountCodeView(root, host): { open(target), close(), isOpen() }` where `host = { getModel, getInspection, showInDiagram(location), restoreFocus() }`; host method `host.showCode(target)` available to Properties and the context menu.

Behavior, from spec sections 1, 2 and 9:
- Button text `Code`, accessible name `Show {label} as code`, in Properties next to Open behavior and in the Actions menu, for every item where `codeTargetOf` is not null.
- The section replaces the diagram pane while open. Header: `<h3 tabindex="-1">Code for {label}</h3>`, a labeled `<select>` Language, buttons `Copy`, `Show in diagram`, `Back`. Focus moves to the heading on open and back to the invoking Code button on Back from the first step.
- Under the header, the fixed sentence of Global Constraints.
- Blocks with headings `Your design` and, from Task 5, `Framework: {class}`. Each block is a labeled region with a `<pre>`; each line is a `<span>`; focused lines carry class `is-focus`, and visually hidden text "selected element starts" and "selected element ends" surrounds the run.
- A link range with a target renders `<a href="#">` with accessible name `Code for {label}`; activating it pushes the current target on a Back stack and opens the linked one. A "Skip code" link precedes a block of more than 30 lines.
- `Copy` writes the visible blocks as plain text and announces "Code copied." in the existing status region.
- Undo or redo while open recomputes; a target that no longer resolves shows "This element is no longer in the design." with Back.
- The language select re-prints the same target.

- [ ] **Step 1: Write the failing Playwright spec** by role and name: load the relay example, select `decoder1`, press `Show component decoder1 as code` (until Task 4 this resolves to the type's class; assert heading `Code for …` contains `Decoder`); the region `Your design` contains `class Decoder`; `Back` returns with `decoder1` selected and focus on the Code button; `Show in diagram` selects the element; Copy announces; at 320 px `document.documentElement.scrollWidth <= clientWidth`; deleting the type through undo while its code is on the Back stack shows the "no longer in the design" text. Add the Code view to the Studio's interactive accessibility checkpoints in the same way sibling specs register theirs.
- [ ] **Step 2: Run** the spec. Expected: FAIL.
- [ ] **Step 3: Implement.** `codeTargetOf` maps the item kinds the diagram model already uses (`instance`, `type`, `assembly`, `connection`, `connector-instance`, `connector-type`, `connector-element`, `connector-role`, `connector-attachment`, `host`, `site`, `site-link`, `network-link`, `workload`, `experiment`, `route`, and the behavior view's port, handler, outcome and state items); kinds without a model unit yet return a target whose focus Task 4–6 supply, and the button is hidden while `codeFocus` returns null.
- [ ] **Step 4: Run** the spec, the Studio specs it shares files with (`architecture-studio-component-actions`, `-navigation`, `-live-properties`), and view the page in light, dark and print preview. Expected: PASS, code text at paragraph size.

### Task 4: Wiring

**Files:**
- Modify: `js/architecture-studio/code-model.mjs`, `code-targets.mjs`, `code-comments.mjs`, `code-printers/python.mjs`
- Test: `scripts/tests/architecture-studio-code-model.test.js`, `-code-printers.test.js`

**Interfaces (produces):** target kinds `instance`, `connection`, `connector-instance`, `attachment`, `host`, `site`, `site-link`, `network-link`, `assembly-definition`, `assembly`, `workload`, `experiment`; one unit `wiring:` for the top level and one `assembly-class` unit per `assemblyLibrary` entry; `codeFocus(…)` gains optional `filter: { host }` in its result for a host target; `workloadComment(workload)` → `contact arrives here every 250 ms` / `contact completes here within 1,200 ms`.

Rules, from spec section 3: one creation member per occurrence with `data.host` (or host role); one binding member per connection and per attachment, living only in the wiring of the scope that declares it; a binding whose ends are on different hosts has origin `crossing`; a host target focuses the top-level wiring filtered to that host's creation and binding lines; sites and links are comment members on the bindings they carry; a workload is a comment member on the handler and output it names.

- [ ] **Step 1: Failing tests:** relay has 8 creation members and 10 binding members in `wiring:`; the `ground` bindings from `receiver` to `decoder1` carry `crossing` Antenna→Compute; host `Compute` focuses exactly the 4 decoder creations and the bindings with an end on Compute; in the nested example `Link` is an assembly class with one creation, one nested assembly creation and one binding, and no member of it appears in `wiring:`; every binding member id is unique across all units; a connector instance with no attachments still focuses its creation line.
- [ ] **Step 2: Run.** FAIL. **Step 3: Implement.** **Step 4: Run** unit tests and the Task 3 spec (now assert the heading for `decoder1` reads `Code for component decoder1` and the focused line creates it). PASS.

### Task 5: Framework reader and the Python framework

**Files:**
- Create: `js/architecture-studio/code-framework.mjs`, `js/architecture-studio/code-frameworks/python/studio_framework.py`, `scripts/tests/architecture-studio-code-framework.test.js`, `scripts/tests/architecture-studio-code-framework/test_connectors.py`, `scripts/check-architecture-studio-code-frameworks.mjs`
- Modify: `code-model.mjs` (connector-class units for customized types, `compose` members), `editor-code-view.mjs` (framework blocks, links by concept), `package.json` (script `check:architecture-studio-code`)

**Interfaces (produces):**
- Concept ids: `component`, `input-port`, `output-port`, `element:{join|buffer|distribute|transfer|deliver|reply}`, `line:{queue|call|dispatch}`, `connector:{catalog entry id}` (`pipe`, `message-queue`, `competing-queue`, `publish-subscribe`, `broadcast`, `call-return`, `call-return-async`, `correlated-join`), `policy:{routing library id}`, `policy-interface`, `role:{profile}/{role}`, `platform:remote`, `platform:restart`.
- Markers: a line `region studio:{concept} {ClassName}` and a line `endregion` inside the language's line comment (`#` or `//`). Marker lines are not shown.
- `parseFramework(source): Map<concept, { name, text, compose: string[] }>`; `compose` lists the element concepts a connector region instantiates, read from lines marked `studio:uses {concept}` in a trailing comment.
- `frameworkUrl(language): URL` relative to `import.meta.url`; `loadFramework(language, read = fetchText): Promise<Map>` cached per language.
- `frameworkConcepts(model): string[]` — every concept the catalogs require: all six elements, three lines, eight connectors, every `routingLibrary` id.

- [ ] **Step 1: Failing unit tests:** `parseFramework` of the Python file has every id of `frameworkConcepts`; for each line mode and catalog entry, `compose` equals the element names of `presetElements(kind)` (line modes per the table in `docs/architecture-studio.md`, "The direct connectors"), in pipeline order; a customized type (the test adds a receiver Buffer and Deliver wait to publish–subscribe) yields a `connector-class` unit whose `compose` members carry exactly `connectorElements(type)` with their parameters; a connector element target focuses the framework region with the design's parameter values listed.
- [ ] **Step 2: Failing contract tests** in `test_connectors.py` (plain `unittest`, `asyncio`): a full `Pipe(capacity=1)` blocks its writer until a read; `MessageQueue` with drop-newest drops the item offered while full; `PublishSubscribe` delivers to matching subscribers and to subscribers without a match filter only; `Broadcast` delivers to all; `CompetingQueue` gives each item to exactly one consumer; `CallReturn` returns the reply only to its caller and raises after its timeout; `CorrelatedJoin` releases once after every branch arrived.
- [ ] **Step 3: Run both.** FAIL.
- [ ] **Step 4: Write the framework.** Idiom per spec section 5. Each class as short as the mechanism allows; executable. Constructor arguments are the element parameters by their document names in snake case.
- [ ] **Step 5: Implement** the reader, the model additions, the view's `Framework: {class}` block, and the check script: `python3 -m py_compile` then `python3 -m unittest` on the contract tests; it skips a language whose tool is missing with a printed notice and exit code 0 unless `--require-all` is passed.
- [ ] **Step 6: Run** unit tests, `npm run check:architecture-studio-code`, and extend the Playwright spec: from port `publisher.sent` in the Notification channel example follow the link to connector `notifications`, then to `PublishSubscribe`, then to `Distribute`. PASS.

### Task 6: Routing, styles and tactics

**Files:**
- Modify: `code-model.mjs`, `code-targets.mjs`, `code-printers/python.mjs`, `code-frameworks/python/studio_framework.py`, `editor-code-view.mjs`, `js/architecture-studio/editor-tools.mjs` (Code buttons on a saved style claim and an applied tactic)
- Test: the three unit test files, the Playwright spec

**Interfaces (produces):** target kinds `route`, `style-claim`, `tactic`; `enforcingRoles(): { profile, role, concept }[]` in `code-model.mjs`, computed from `styleProfiles`: a role enforces when some `allow-routes` rule names it as `from` or `to`; `codeFocus` for `tactic` returns `{ before: Printed-input, after: Printed-input }` unit pairs, built from `inspection.applications[i]` and its `edits`.

Rules, from spec section 3: built-in policy → output member with `refs` to `policy:{id}`; inline policy → a `policy-class` unit, stub with steps, telemetry and updates as comments. A class's base is `role:{profile}/{role}` only when every occurrence of the type with a role in a top-level claim has that one role and the role is enforcing; otherwise `component` and each creation member carries a `style` origin. Two claims: first claim's base, others as comments. Tactic edits become members with `tactic` origin in the wiring of the target's scope; a target inside an assembly occurrence marks that occurrence's creation `inside`. No `ReplicaPool`.

- [ ] **Step 1: Failing tests:** Inspection pipeline with suggested Pipes-and-filters roles saved → class `Stage` has base `role:pipes-and-filters/filter`; relay with `replicate-and-distribute` planned on `alerts` (`planTactic`, save `plan.after`) → the wiring gains one creation and its bindings with origin `tactic`/`added`, and removing the application removes them; `increase-waiting-capacity` → the creation member of the target has origin `tactic`/`changed`; a type whose two occurrences play different roles keeps base `component`; every role returned by `enforcingRoles()` has a framework region and no region exists for a non-enforcing role; the style-claim focus lists each rule with `holds in the code because…` or `checked by the Studio`.
- [ ] **Step 2: Run.** FAIL. **Step 3: Implement,** adding the role base classes and policy classes to the Python framework. **Step 4: Run** all code tests and extend the Playwright spec: open code from an applied tactic and see before and after with `added by tactic-1`. PASS.

### Tasks 7, 8, 9: TypeScript, Java and C++

These three are independent of each other and may run side by side. Each follows the same shape.

**Files (per language):**
- Create: `js/architecture-studio/code-printers/{typescript|java|cpp}.mjs`; `js/architecture-studio/code-frameworks/typescript/studio-framework.ts` | `java/StudioFramework.java` | `cpp/studio_framework.hpp`
- Modify: `code-printers/index.mjs` (append the language), `code-printers/naming.mjs` (its convention and keywords), `scripts/check-architecture-studio-code-frameworks.mjs`
- Test: `scripts/tests/architecture-studio-code-printers.test.js`, `-code-framework.test.js` (both iterate `codeLanguages`; make the Task 2 and Task 5 assertions loop over languages if they do not yet)

**Interfaces:** consumes `Unit`, `printUnit` contract, concept ids and markers exactly as Tasks 2 and 5 define them. Idiom per spec section 5, row of the language.

- [ ] **Step 1:** Add the language to `codeLanguages`; the looped tests now fail for it. Add one fixed expected string for the Decoder class in that language.
- [ ] **Step 2:** Write the printer and the framework.
- [ ] **Step 3:** Extend the check script: TypeScript `npx tsc --noEmit --strict --target es2022` on the framework file; Java `javac -d <tmp>`; C++ `c++ -std=c++20 -fsyntax-only`.
- [ ] **Step 4:** Run the unit tests and the check script. PASS (or the printed skip notice where the tool is missing; say so in your report).

### Task 10: Coverage, CI, documentation, accessibility pass

**Files:**
- Create: `scripts/tests/architecture-studio-code-coverage.test.js`
- Modify: `.github/workflows/jekyll.yml` (setup steps for Python and a JDK; the runner image already has a C++ compiler; one step `node scripts/check-architecture-studio-code-frameworks.mjs --require-all`), `docs/architecture-studio.md` (new section "Read a design as code" after "Edit as text"), `tests/architecture-studio-code-view.spec.js`

- [ ] **Step 1: Coverage test:** for every example in `studioExamples`, take every item of `diagramSnapshot` in every view the editor can open; each item with a non-null `codeTargetOf` has a non-null `codeFocus`; every member kind prints at least one line in every language; a table in the test lists the item kinds that deliberately have no code (none expected; a new kind must be added to the code model or to this table with a reason).
- [ ] **Step 2: Browser:** switching language keeps the heading and the focused element; run the complete WCAG audit and the print audit on the Studio page with the Code view open; check light, dark, 320 px and print by eye.
- [ ] **Step 3: Documentation,** with one worked walk through the Notification channel example, the header sentence, what is left out, and the framework layers.
- [ ] **Step 4: Run everything:** all Studio unit tests, all Studio specs, `npm run check:architecture-studio`, `npm run check:architecture-studio-code`. PASS.
