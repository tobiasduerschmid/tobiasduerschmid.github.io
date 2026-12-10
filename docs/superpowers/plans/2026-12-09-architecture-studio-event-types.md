# Architecture Studio event types (lattice) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let messages carry an event type from a declared generalization hierarchy (several parents allowed), so rules, sends, workloads, measures, the network, the editors, the text, the Code view and the Python run all read one order, while a design that declares no hierarchy runs, prints and generates exactly as today.

**Architecture:** The TypeScript core owns everything new. `js/architecture-studio/event-types.ts` owns the order: is-a, *can occur together*, join, subtypes and resolved payload sizes. `event-validation.ts` holds every new check, plus the event-type compatibility checks that move out of `model.mjs`. `requireModel` in `analysis.ts` calls it. `analysis.ts` exports `EventTypeOrder` (as `eventTypeOrder(model)`), so editor modules use the same code through the bundled `analysis.mjs`. `model.mjs` gains no event-type logic; only `.ts` files call `validateModel`. The simulator gives every in-flight `Invocation` an `event` field (the message's type), sets it at arrival, emission, timers and joins, and copies it on every other move. A new `event-flow.ts` computes which types can reach each input, for run-blocking coverage and ambiguity checks. Editing, text, results, the Code view, the Python platform, ThinkMate and docs then follow the same rules.

**Tech Stack:** TypeScript engine bundled by esbuild into `analysis.mjs` (`npm run build:architecture-studio`, `npm run check:architecture-studio`); plain ES modules for the editor; Python 3.12 platform for Write and run; Node's test runner for unit tests; Playwright for browser tests.

**Spec:** [docs/superpowers/specs/2026-12-09-architecture-studio-event-types-design.md](../specs/2026-12-09-architecture-studio-event-types-design.md)

## Global Constraints

- Backward compatibility: every design that declares no event type and uses none of the new fields keeps identical results (including random draws, traces and execution samples), text, generated design code, validation and messages.
- New model fields are optional, omitted when unused, and never written for a design that does not use them: `eventTypes?: { id: string; parents: string[] }[]`, `Handler.event?: string`, `Outcome.emitAs?: Record<string, string>`, `Workload.mix?: { event: string; share: number }[]`, `Workload.completionEvent?: string`, `WorkloadObservation.event?: string`. `eventSizes` keeps its shape; its keys may be any event type.
- Limits: at most 128 `eventTypes` declarations, 8 parents per type, 16 `mix` entries.
- Monitoring event types `Ping`, `Echo`, `Heartbeat` take no part in the hierarchy. `Event` is an ordinary name. There is no named top type.
- Arrival mixes draw on the replication stream `workload-mix:<workload id>`, one draw per arrival, only when the mix has two or more entries.
- Text syntax: `Event X;`, `Event X Is A, B;`, `Is T;` (rule guard), `Emit o As T;`, `Mix T n %;` (repeated), `Completion e.o Is T;`, `Observe m At e.o Is T`. Tests read *is*, sends read *as*.
- Determinism: the same seed gives the same results.
- WCAG 2.2 AA on every page; readable text at paragraph size (no `rem` font sizes; `font: inherit` on controls); presentation in CSS modules under `css/`, coherent in light, dark and print.
- Empty-field hints define the field, never an example value: every new Studio form field gets its definition in `js/architecture-studio/field-definitions.mjs` (checked by `scripts/tests/field-hints.test.js`).
- No new browser storage and no new keyboard shortcuts.
- The engine is edited in its `.ts` sources and shared `.mjs` modules. After engine edits run `npm run build:architecture-studio`, and `npm run check:architecture-studio` must pass.
- Workers do not commit. The orchestrator offers one commit for the finished change.
- Tests follow `.agents/skills/test-design/SKILL.md`: each new test fails on the code before the change, asserts the spec (not the implementation), and browser tests use role and name locators with web-first assertions.

## Review Focus

1. A design without any hierarchy must be unchanged in every observable way: numbers, `stochastic`, trace strings, execution samples, printed text, generated code, validation messages. Expect a reasonable person to see no difference at all.
2. Renaming an event type or a port must carry every reference along: parents, `eventSizes` keys, connector roles, rule guards, `emitAs` keys and values, mixes, completion and milestone filters. A stale reference would silently change behavior.
3. Diamonds (a type with two parents): the join falls back to the delivering role's type when not unique, ambiguity is reported only for types that can actually reach an input, and parents with different sizes force an own size.
4. The canonical scenario: a callee replies with a specific failure type, and the caller's rule for the general failure type handles it. This must work through call–return connectors, assemblies and dispatch.
5. Editor compatibility is direction-aware: dragging from an input toward an output, reconnecting either end, and attaching to connector roles all accept a more specific output and refuse a more general one.

---

## Shared test commands

- Unit (all Studio): `cd <worktree> && LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/architecture-studio-*.test.js`
- One unit file: `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/<file>.test.js`
- Engine build and check: `npm run build:architecture-studio && npm run check:architecture-studio`
- Browser (the orchestrator keeps a server running on port 4660 that serves a built snapshot with `js/architecture-studio/**` and `css/architecture-studio*.css` read live from the worktree): `JEKYLL_PORT=4660 npx playwright test --project=chromium tests/<spec>.spec.js`. Include markup (`_includes/`) is not live; a task that changes an include tells the orchestrator, who rebuilds the snapshot.
- Accessibility checkpoints: prefix with `A11Y_INTERACTIVE_CHECKS=1 A11Y_INTERACTIVE_FEATURES=architecture-studio`; the full page audit is `WCAG_AUDIT_URL_FILTER='/SEBook/tools/architecture-studio' JEKYLL_PORT=4660 npx playwright test --project=chromium tests/wcag22-complete-audit.spec.js`.

---

### Task 1: Event type order, model fields and edit-time validation

**Files:**
- Create: `js/architecture-studio/event-types.ts`, `js/architecture-studio/event-validation.ts`
- Modify: `js/architecture-studio/contracts.ts` (model fields), `js/architecture-studio/model.mjs` (only to remove the connection event-equality check, which moves to `event-validation.ts`; the guard-uniqueness key moves with the other handler checks), `js/architecture-studio/assembly-validation.ts`, `js/architecture-studio/named-connectors.ts`, `js/architecture-studio/network.ts`, `js/architecture-studio/analysis.ts`, and the assembly/tactic elaboration if it drops unknown top-level fields (the flat model must keep `eventTypes`)
- Test: `scripts/tests/architecture-studio-event-types.test.js` (create)

**Interfaces:**
- Produces (in `event-types.ts`, exported from `analysis.ts` as `eventTypeOrder(model)`, `resolvedEventSizes`, `monitoringEventTypes`):
  - `EventTypeOrder.of(model) → EventTypeOrder`. It reads port events of `model.types`, assembly library boundaries, connector type and instance roles, `eventTypes` ids and parents, and `eventSizes` keys.
  - Methods:
    - `declared: boolean`: true when `model.eventTypes` has an entry.
    - `has(type)`.
    - `parents(type) → string[]`.
    - `isA(type, general) → boolean`: reflexive and transitive.
    - `canOccurTogether(a, b) → boolean`: some known type is both.
    - `join(types: Iterable<string>) → string | null`.
    - `subtypes(type) → string[]`: proper descendants in declaration order.
    - `conforms(from, to) → boolean`: is-a used for every compatibility test.
  - `eventTypeIssues(model) → ModelIssue[]` checks:
    - ids, and parents as valid identifiers;
    - duplicate declarations;
    - limits of 128 declarations and 8 parents;
    - no cycles;
    - no monitoring type as a declaration, a parent or a child.
  - `resolvedEventSizes(model, order) → { sizes: Record<string, number>, conflicts: { type: string, inherited: { from: string, bytes: number }[] }[] }`. A type's size is its own size, else the one size its parents resolve to, else absent (the network default). Parents that resolve to different sizes produce a conflict.
  - `monitoringEventTypes` (a `Set` of `Ping`, `Echo`, `Heartbeat`).
  - `eventIssues(model) → ModelIssue[]` (in `event-validation.ts`) runs every edit-blocking check below; `requireModel` calls it next to `validateModel`, and the existing issue-path mapping applies.
- Produces in `contracts.ts`: the six optional model fields from the Global Constraints.

- [ ] **Step 1: Write the failing tests** in `architecture-studio-event-types.test.js`, each asserting the spec:
  - **Order:**
    - `order: a type is its own ancestor and inherits through several parents` checks that `TimedOut ≤ Failed ≤ Reply` and that `LargeFailure ≤ Large` and `LargeFailure ≤ Failed`.
    - `order: unrelated roots are not related` checks that `Frame` is not a `Reply`.
    - `order: can occur together needs a shared subtype` checks that `Large` and `Reply` can occur together only once `LargeFailure Is Large, Failed` is declared.
    - `order: join is the unique most specific common ancestor` covers `Stored` with `TimedOut` (gives `Reply`), `TimedOut` with `TimedOut` (gives `TimedOut`), and two diamonds whose common ancestors have two minimal elements (gives `null`).
  - **Declarations:** `declarations: invalid id, duplicate, nine parents, 129 declarations, a cycle, and Ping in the hierarchy are each reported`, with path and message per case.
  - **Rule guards:** `rule guard: an unknown or impossible type is refused; guards are unique by input, state, type and class`.
  - **Sends:** `send type: emitAs names an emitted output and a subtype of its type`.
  - **Mix:** `mix: types are subtypes of the target's type, distinct, positive, sum to 1, at most 16`.
  - **Filters:** `filters: completionEvent and an observation's event must be able to occur at the output`.
  - **Compatibility:** `compatibility: a TimedOut output connects to a Failed input; a Reply output cannot connect to a Failed input`. This test also covers named connector attachments in both directions, connector type phases, and assembly boundaries.
  - **Messages:** `messages: without declarations the refusal still reads "Both ports must have the same event type."`.
  - **Sizes:**
    - `sizes: a subtype inherits its parent's size; parents with different sizes are a conflict` uses `resolvedEventSizes`.
    - `sizes: a conflict blocks a run but not an edit`, where `validateArchitecture(model)` gives `[]` and `validateArchitecture(model, { forRun: true })` reports `eventSizes.LargeFailure`.
  - **Backward compatibility:** `backward compatibility: every example validates with no issues and has no hierarchy`.
- [ ] **Step 2: Run them and watch them fail**: `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/architecture-studio-event-types.test.js`. Every case should fail because a function or field is missing, or because the validation is absent.
- [ ] **Step 3: Implement**:
  - `event-types.ts`.
  - Checks in `event-validation.ts`:
    - declarations;
    - `Handler.event` (`canOccurTogether` with the input's type);
    - the guard key `[input, state, event, requestClass]`;
    - `emitAs`: object, keys in `emit`, values that `conforms` to the output's type;
    - `mix`: types resolved through the target endpoint's instance and type;
    - `completionEvent` and observation `event`.
  - Replace every equality compatibility test with `order.conforms(from, to)` in the right direction: connections (moved from `model.mjs` to `event-validation.ts`, same path and same wording without declarations), boundaries and inner connections in `assembly-validation.ts`, and phases and attachments in `named-connectors.ts`.
  - Wording: without declarations, keep today's wording. With declarations, name the rule: "The output's event type must be the input's type or one of its subtypes."
  - Resolve sizes in `PhysicalNetwork.forModel`. Size conflicts become a `forRun` issue in `analysis.ts`, at path `eventSizes.<type>`, with the message `"<Type> inherits <a> B from <A> and <b> B from <B>. Give <Type> its own payload size."`. Format numbers as the Studio does elsewhere.
  - Rebuild `analysis.mjs`.
- [ ] **Step 4: Run the new tests, then all Studio unit tests, then the engine check.** Expect all to pass. Existing tests must pass unchanged.
- [ ] **Step 5: Report** to the report file. Do not commit.

### Task 2: Simulation semantics, results data and definitions

**Files:**
- Modify:
  - `js/architecture-studio/simulator.ts`
  - `js/architecture-studio/connector-runtime.ts` and `js/architecture-studio/connector-join.ts` (the join keeps branch types)
  - `js/architecture-studio/observation-measurements.ts`
  - `js/architecture-studio/statistics.ts`
  - `js/architecture-studio/execution-sequences.ts`
  - `js/architecture-studio/network.ts` (bytes by message type)
  - `js/architecture-studio/definitions.ts`
  - `js/architecture-studio/contracts.ts` (result fields)
- Test: `scripts/tests/architecture-studio-event-simulation.test.js` (create)

**Interfaces:**
- Consumes: `EventTypeOrder`, `resolvedEventSizes` (Task 1).
- Produces (in `contracts.ts`):
  - `SimulatedWorkload.byEvent?: { event: string; arrivals: number; observed: number; lost: number; pending: number; eligible: number; onTime: number; deadlineProbability: MeanEstimate; latency: ObservedDuration }[]`. Present when a mix has two or more entries, with rows in mix order.
  - `SimulatedWorkload.excludedCompletions?: { event: string; requests: number }[]`. Present when `completionEvent` is set and some requests ended after emitting only excluded types at the completion output. Each request counts under the type of its first excluded emission. Order: descending count, then name.
  - `SimulatedObservation.event?: string`.
  - `ExactHandler.event?: string`.
  - `ExecutionMessage.sentAs?: string`. Present only when the message's type differs from the port's `event`.
- Engine rules (from the spec, normative):
  - **Invocation type.** Every `Invocation` carries `event: string`, the message's type.
  - **Arrival** sets it from the mix: cumulative shares in mix order, against one uniform draw from `randomFor('workload-mix:<id>')`, created only for mixes with two or more entries. A one-entry mix gives its type. No mix gives the target port's type.
  - **Emission** on output `o`: `emitAs[o]`, else the handled type when `conforms(handled, type(o))`, else `type(o)`. Every message leaving `o` carries it, through direct links, dispatch, named connector departures and calls. The job's own invocation keeps the handled type.
  - **Timers:** the handled type when it conforms to the timer input's type, else that input's type.
  - **Join:** the continuation's type is `order.join(branch types)`, else the type of the role that delivers it.
  - **Other moves** (`derive`, dispatch copies, network) copy the parent's type. Pings carry their port's type.
  - **Rule choice:** the five steps of the spec's *Rule choice*. Without event guards, the result must equal today's sorted `find`.
  - **Network bytes:** the resolved size of the message's type, for transfers and the `Network hop` detail. Control frames stay at 0 bytes.
  - **Completion filter:** an emission at the completion output is a completion only when its type `isA(completionEvent)`. Assertions are unchanged. Milestones with `event` observe only matching emissions.
  - **Text:** `Output` reads "Event emitted as <T>" only when T differs from the port's type. The no-rule rejection names the type only when the input has an event guard. All other strings are unchanged.
  - **Definitions:** the `state` axiom reads "Prefer a rule guarded by state, then the most specific event type, then request class, then the default." Add axiom `event-order`, titled "Event type order", which states is-a matching, the arrival, emission, timer and join rules, and that every other move keeps the type. Link `component:<type>` nodes to it.

- [ ] **Step 1: Write the failing tests** in `architecture-studio-event-simulation.test.js`:
  - **Arrivals:**
    - `arrival mix: about 20 % of 2,000 arrivals are LargeUpload under seed 7, and the same seed repeats the sequence`.
    - `arrival mix: a one-entry mix draws nothing and leaves stochastic false`.
  - **Emissions and timers:**
    - `emission: emitAs sets the sent type; a matching handled type passes through; otherwise the port's type`. It reads `executionSequences` messages and their `sentAs`.
    - `timer: the handled type passes to a timer input that accepts it`.
  - **Moves that keep the type:**
    - `moves keep the type: queue, dispatch, publish–subscribe, broadcast, pipe and a call–return reply set by the callee's outcome`.
    - `canonical: a caller's rule for Failed handles a TimedOut reply from the callee, and a rule for Stored handles the rest`.
  - **Joins:** `join: Stored with Stored delivers Stored; Stored with TimedOut delivers Reply; a non-unique join delivers the role's type`.
  - **Rule choice:**
    - `rule choice: state, then the most specific type, then request class, then authoring order`.
    - `rule choice: without event guards every existing example chooses as before`. It checks that the results are deep-equal to the results with `eventTypes` absent.
  - **Correlation:** `correlation: a 50/50 mix where Large takes 100 ms at two stages and Small 10 ms gives latencies of exactly 20 or 200 ms, never 110`.
  - **Network:** `network: a LargeUpload transfer serializes its own size and a subtype without a size uses its parent's`.
  - **Completion filters:**
    - `completion filter: only Stored completes; TimedOut-only requests end lost and appear in excludedCompletions`.
    - `milestone filter: an observation with event Failed counts only failures`.
  - **Result fields:**
    - `byEvent: rows in mix order with counts that add up to the workload's`.
    - `exact handlers carry their event guard`.
  - **Trace and definitions:**
    - `trace: "Event emitted as TimedOut" appears only for a type that differs from the port's`.
    - `definitions: the event-order axiom exists and the state axiom names event types`.
  - **Parity:**
    - `parity: declaring unused event types changes no result`. It deep-compares results for every example with and without an extra unused declaration.
- [ ] **Step 2: Run them and watch them fail.**
- [ ] **Step 3: Implement** the rules above, then rebuild `analysis.mjs`.
- [ ] **Step 4: Run the tests.**
  - Run the new tests, all Studio unit tests, and the engine check.
  - Spot-check two browser specs that pin numbers: `JEKYLL_PORT=4660 npx playwright test --project=chromium tests/architecture-studio-lesson.spec.js tests/architecture-studio-outcomes.spec.js`.
- [ ] **Step 5: Report.** Do not commit.

### Task 3: Reachable types, coverage and ambiguity

**Files:**
- Create: `js/architecture-studio/event-flow.ts`
- Modify:
  - `js/architecture-studio/analysis.ts` (`requireModel`, `forRun` only, and only when `order.declared`)
  - `js/architecture-studio/event-validation.ts` (issue constructors)
  - `js/architecture-studio/design-path.mjs` (step mapping)
  - `js/architecture-studio/diagram-issues.mjs` (Problems locations and actions)
- Test: `scripts/tests/architecture-studio-event-flow.test.js` (create)

**Interfaces:**
- Produces: `reachableEventTypes(model, namedConnectors, order) → Map<string /*instance.input*/, Set<string>>`. It is a sound fixed point:
  - **Sources:** workload targets, from their mix or target type.
  - **Rules:** for each reached input, each type in its set, each state the component can be in (or none) and each request class a guard of that input names plus any other class, the rule that rule choice (spec steps 1–5) selects. Each outcome with positive probability sends on its outputs by the emission rule, and its timers deliver by the timer rule.
  - **Moves:** connections and every named connector leg pass the sets on. A call–return reply leg goes from the callee's reply output to the caller's return input.
  - **Joins:** the join of every combination of branch types, else the role type. Above 256 combinations, the role type and every common ancestor of the branches' sets.
- Produces (issue constructors in `event-validation.ts`):
  - `missingRuleIssue(path, endpoint, typeId, portId, event)` → `{ path, message, missingRule: { endpoint, typeId, portId, event } }`.
  - `ambiguousRuleIssue(path, endpoint, typeId, portId, event, handlers: [number, number])` → `{ path, message, ambiguousRule: {...} }`.
  - Paths are `types[<typeIndex>].handlers`. Endpoints are mapped to the authored occurrence the way `authoredModelIssue` maps `missingHandler`.
- Messages:
  - Coverage: "A <T> can reach <endpoint>, but no rule of <Type> for <port> handles a <T>. Add a rule for <T> or for one of its supertypes."
  - Ambiguity: "A <T> at <endpoint> matches the rules for <A> and for <B> equally. Add a rule for <T>, so it is clear which applies."
- Scope: coverage applies only to inputs that a connection, connector or workload delivers to. Ambiguity is checked for every reached type, for each declared state (or none), and for each request class a guard of that input names, plus any other class.

- [ ] **Step 1: Write the failing tests:**
  - **Reachable sets:**
    - `reachable types: from a mix through a rule, a connection and a timer`.
    - `reachable types: a call–return reply reaches the caller's return input with the callee's sent types`.
    - `reachable types: a join reaches its receiver with the join of its branches`.
    - `reachable types: through an assembly boundary and a dispatch`.
  - **Coverage:**
    - `coverage: a TimedOut reaching an input whose only rule is for Stored blocks a run, names the type, and points at the authored occurrence`.
    - `coverage: rules for Stored and Failed cover an input that only Stored and TimedOut reach`. A plain `Reply` never arrives there, so there is no issue.
  - **Ambiguity:**
    - `ambiguity: a LargeFailure meeting rules for Large and for Failed is reported only when LargeFailure can reach the input, and a rule for LargeFailure resolves it`.
    - `ambiguity: a state guard decides before types, so a state-guarded rule and a type-guarded rule are not ambiguous`.
  - **Mapping and compatibility:**
    - `design path: the new issues map to Component types`.
    - `designs without a hierarchy: no example gets a new issue` (forRun).
- [ ] **Step 2: Run them and watch them fail.**
- [ ] **Step 3: Implement**, then rebuild `analysis.mjs`.
- [ ] **Step 4: Run** the new tests, all Studio unit tests, and the engine check.
- [ ] **Step 5: Report.** Do not commit.

### Task 4: Text dialect

**Files:**
- Modify:
  - `js/architecture-studio/studio-dsl-views.mjs`: Library `Event` declarations printed before `ComponentType`; Workload `Mix`, `Completion … Is`, `Observe … Is`.
  - `js/architecture-studio/studio-dsl-behavior.mjs`: `Is` in `On`; `Emit … As`.
  - `js/architecture-studio/studio-dsl-schema.mjs`: custom argument types for an optional `As`/`Is` suffix and for a comma list after `Is`, following the peek pattern of `measured` and `nullable`.
  - `js/architecture-studio/studio-dsl-codec.mjs`: apply `eventTypes`, and `locations.copyPrefix` paths, so errors land on the right line.
  - `js/architecture-studio/studio-dsl-symbols.mjs`: an `eventType` domain whose completions are the types valid at the position. `Emit o As` offers subtypes of `o`'s type, `Is` in `On` offers types that can occur together with the input's type, `Mix` offers subtypes of the target's type, and `Completion`/`Observe … Is` offers types that can occur at the output.
  - `js/architecture-studio/studio-dsl-reference.mjs`: reference prose for the new statements.
- Test: `scripts/tests/architecture-studio-dsl.test.js` (extend)

**Interfaces:**
- Consumes: the model fields and `EventTypeOrder` (Task 1).
- Produces: `printDesignDsl` and `parseDesignDsl` round-trip the new fields. Print order:
  - in `On`: `InState`, `Is`, `RequestClass`, then the outcomes;
  - in `Outcome`: `Emit o As T` in place of `Emit o`;
  - in `Workload`: `RequestClass`, then the `Mix` lines, then `Start`;
  - `Completion e.o Is T` on the `Completion` line;
  - in `Library`: `Event` lines first, in array order.

- [ ] **Step 1: Write the failing tests:**
  - `text: event types, guards, sends, mixes and filters round-trip` uses the spec's text example.
  - `text: every existing example prints exactly as before` compares against `printDesignDsl` output captured from `git show HEAD:js/architecture-studio/analysis.mjs`, or against inline expectations already in the file.
  - `text: an undeclared or impossible type is an error on its line and column`.
  - `text: Suggest after "Emit reply As " lists Reply's subtypes`.
  - `text: "Event X Is A, B;" keeps the parents' order`.
- [ ] **Step 2: Run them and watch them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the DSL tests and then all Studio unit tests.
- [ ] **Step 5: Report.** Do not commit.

### Task 5: Editor compatibility, rules by type, sends as a type, activity diagram

**Files:**
- Modify (compatibility):
  - `diagram-port-contract.mjs`: a direction-aware `portMismatch(from, to, order)`. Whichever end the gesture starts at, the output end is the `from`.
  - `diagram-surface.mjs` (`connectionBetween`).
  - `diagram-commands.mjs`: `topologyWrite`, and the handler guard comparisons around `:148`, `:392`, `:410`, which gain `event`.
  - `diagram-reconnect.mjs`.
  - `diagram-connectors.mjs` (`requireConnectorMember`).
  - `connector-catalog.mjs` (`carries`).
  - `diagram-attachment.mjs` (candidate ports).
  - `editor-forms.mjs` and `diagram-properties-structure.mjs` (connection choices).
  - `diagram-properties-connectors.mjs` (endpoint list).
  - `diagram-component-actions.mjs`: change type is allowed when every connection still conforms.
- Modify (rules):
  - `type-rules.mjs`: rules expose `event`. Sends expose `as` (the explicit type) and `sentAs` (the resulting default label). `guardText` adds `is <T>`.
  - `type-rule-edits.mjs`: `setRuleEvent`, `addRuleForType`, `setSendType`.
  - `diagram-properties-rules.mjs`, `diagram-edits.mjs`, `diagram-references.mjs`. `emitAs` follows its output on rename, and leaves with its output when the output is removed from `emit`.
  - `field-definitions.mjs`.
- Modify (diagram): `diagram-projection.mjs`
  - the trigger guard reads `is T`;
  - an emission edge reads "Emits as T" when `emitAs` is set;
  - state-machine transitions read `emit o as T`;
  - `guardPriority` mirrors the new rule order.
- Test:
  - unit: `scripts/tests/architecture-studio-type-rules.test.js`, `-type-rule-edits.test.js`, `-diagram.test.js` (extend);
  - browser: `tests/architecture-studio-event-types.spec.js` (create).

**Interfaces:**
- Consumes: `eventTypeOrder(model)` from `analysis.mjs` (Task 1); the engine rules (Task 2) for the default send label.
- Produces:
  - `setRuleEvent(model, typeId, handlerIndex, event | undefined)` and `addRuleForType(model, typeId, handlerIndex)`. The second adds, after the given rule, a rule for the same input guarded by the first subtype (in declaration order) without its own rule, with a copy of the outcomes.
  - `setSendType(model, typeId, handlerIndex, outcomeIndex, output, event | undefined)`.
  - Each edit is one Undo step and validated through `checked()`.
- UI rules (the spec's *Rules* section):
  - The type choice appears only when the input's type has a subtype, or a type that can occur together with it.
  - The default send option reads "as received" when every type the rule handles conforms to the output's type, otherwise "as <output type>".
  - Focus keys follow `rule:H:…` patterns.

- [ ] **Step 1: Write the failing tests.**
  - Unit tests: the three edits; `guardText`; rename of a port carries its `emitAs`; removing an output from `emit` drops its `emitAs`; `portMismatch` in both drag directions; change type refused when a connection would no longer conform.
  - Browser tests:
    - `a rule handles Failed separately: choose the type, add a rule for a type, see the general rule read any other`;
    - `a send as TimedOut: choose the type and see the activity diagram label Emits as TimedOut`;
    - `connect a TimedOut output to a Failed input, and be refused the other way with the rule's wording`;
    - `keyboard: the type choice applies on Enter and Escape restores it`;
    - accessibility checkpoints on each new control.
- [ ] **Step 2: Run them and watch them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the unit tests, the new spec, and these existing specs: `tests/architecture-studio-rules.spec.js`, `-visual-build.spec.js`, `-nested-visual.spec.js`, `-named-connectors.spec.js`, `-diagram.spec.js`, `-behavior-shortcuts.spec.js`.
- [ ] **Step 5: Report** with screenshots of the rule sentence and activity diagram in light and dark. Do not commit.

### Task 6: Event types in the Components view

**Files:**
- Modify:
  - `diagram-projection.mjs` (`library()`):
    - event type nodes with stereotype «signal», for types that are declared or have a declared child;
    - a payload line;
    - generalization edges from child to parent, using `editOnly` ports.
  - `diagram-surface-markup.mjs`: edge notation `generalization`, with a hollow triangle marker.
  - `diagram-surface-layout.mjs`: event types in a band of their own, parents above children, layered by depth, with each layer ordered by the mean position of its parents to avoid crossings.
  - `css/architecture-studio-diagram.css`: the marker, edge and card styles in light, dark and print.
  - `diagram-commands.mjs`: `diagramAdd(…, 'event-type')` with the next free name `Event1`, `Event2`, … that is not already a type.
  - `diagram-edits.mjs` and `diagram-references.mjs`:
    - `renameEventType` everywhere (ports, roles, `eventSizes`, parents, guards, `emitAs` keys and values, mixes, filters);
    - `setEventTypeParents`;
    - `removeEventType`, refused with the users named.
  - Create `diagram-properties-event-type.mjs`: *Event type ID*, *Is a* chips with **Add parent**, *Payload size* with the inherited description, *Used by*, and **Remove event type**.
  - `diagram-properties.mjs`.
  - `diagram-properties-behavior.mjs`: a port's *Event type* offers the known types and shows its inherited size.
  - `diagram-properties-network.mjs`: declared types, with inherited sizes shown as descriptions.
  - The palette entry after *Component type*.
  - Find.
  - The selection toolbar and context menu: Remove, Code.
  - `field-definitions.mjs`.
- Test:
  - unit: `scripts/tests/architecture-studio-event-type-edits.test.js` (create), `-diagram.test.js` (extend);
  - browser: `tests/architecture-studio-event-types.spec.js` (extend).

**Interfaces:**
- Consumes: `EventTypeOrder`, `resolvedEventSizes` (Task 1).
- Produces:
  - `renameEventType(model, from, to)`, `setEventTypeParents(model, type, parents)`, `removeEventType(model, type)` (throws with the users).
  - Node ids `event-type:<id>`; edge ids `generalization:<child>:<parent>`.

- [ ] **Step 1: Write the failing tests:**
  - unit tests:
    - rename everywhere (assert every reference in a fixture that uses all of them);
    - remove refused with the named users;
    - no cycle offered;
    - a sample four-layer lattice laid out with parents above children and no crossing;
  - browser tests:
    - `add an event type, give it a parent, see the generalization, rename it and see the rule guard follow`;
    - `removing a used event type is refused and names what uses it`;
    - `an existing example's Components view shows no event type`;
    - `the card's description names its parents, size and users`;
    - accessibility checkpoints, dark mode, and print.
- [ ] **Step 2: Run them and watch them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the unit tests, the spec, and these existing specs: `tests/architecture-studio-library*.spec.js`, `-components*.spec.js`, `-grid.spec.js`, `-print*.spec.js`, plus the full page audit.
- [ ] **Step 5: Report** with screenshots (light, dark, print). Do not commit.

### Task 7: Workloads, results and versions

**Files:**
- Modify:
  - `diagram-properties-workload.mjs`:
    - *Event types of arrivals* rows (type and share %), shown when the target's type has a subtype. The rows follow the spreading rules of outcome shares, with **Add type** and **Remove type**.
    - *Completes at* "of type".
    - A milestone "of type".
  - `workload-summary.mjs`: the scenario sentence adds the mix and the completion type.
  - `editor-results-summary.mjs`: a *By event type* table on the outcome card, and an excluded completions line.
  - `editor-results.mjs`: *All measurements* tables; the trace names types.
  - `editor-sequences.mjs`: the arrow label uses `sentAs`.
  - `result-findings.mjs`: a risk when the workload meets its target overall but an arriving type's on-time share is below the target. Wording: "<T> requests miss the <deadline> deadline: <share> on time, while the workload meets its target overall."
  - `version-comparison.mjs`: `workloadFields` gains "arrival mix" and "completion type".
  - `design-differences.mjs`:
    - event types are an element kind, "Event type";
    - `pathText` reads `handlers.N.event`, `outcomes.M.emitAs.o`, `mix` and `completionEvent`.
  - `field-definitions.mjs`.
- Test:
  - unit: `scripts/tests/architecture-studio-findings.test.js`, `-workload-summary.test.js`, `-version-comparison.test.js` (extend);
  - browser: `tests/architecture-studio-event-results.spec.js` (create).

**Interfaces:**
- Consumes: the result fields (Task 2); `EventTypeOrder` (Task 1).

- [ ] **Step 1: Write the failing tests:**
  - unit tests:
    - the finding, with exact text;
    - the sentence;
    - the difference texts;
  - browser tests:
    - `set an 80/20 mix and see shares stay at 100 %`;
    - `run and read the By event type table and the risk`;
    - `the sequence arrow reads the sent type`;
    - `completion of type Stored shows excluded completions`;
    - accessibility checkpoints.
- [ ] **Step 2: Run them and watch them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the unit tests, the spec, and these existing specs: `tests/architecture-studio-outcomes.spec.js`, `-results*.spec.js`, `-sequences*.spec.js`, `-workloads*.spec.js`, `-versions*.spec.js`.
- [ ] **Step 5: Report** with screenshots. Do not commit.

### Task 8: The example, the Code view and Write and run

**Files:**
- Create: the example **Photo uploads · event types**, id `uploads`, in a new `js/architecture-studio/event-type-examples.mjs`, spread into `studioExamples`. The numbers are the builder's choice, within these behaviors:
  - an 80/20 Small/Large mix with different sizes;
  - a resizer and a store slower on `LargeUpload`;
  - the store replies `Stored` or `TimedOut`, the latter more often for large uploads;
  - no retry: a reply carries only its own type (spec, calls after the builder review);
  - completion `Is Stored`, with a milestone for `Failed`.
- Modify:
  - `code-model.mjs`: event hierarchy facts; guard specificity and `sameGuard` mirror the new order.
  - `code-printers/naming.mjs`: names avoid language clashes such as `Error`.
  - `python.mjs`, `typescript.mjs`, `java.mjs`, `cpp.mjs` and `printer-parts.mjs`: hierarchy declarations, subtype guards, and constructing sends.
  - `python-program.mjs`:
    - `events.py` declares classes in one global parent order;
    - `_Event.of` carries the type;
    - `printEffects` follows `emitAs` and the pass-through rule.
  - `code-comments.mjs` and `code-specification.mjs` ("sends reply as TimedOut", "only for Failed").
  - `code-run-checks.mjs` and `code-frameworks/python/studio_checks.py`: deliver the guard's type, and compare sent types.
  - `code-frameworks/python/studio_platform.py`: the mix draw on its own stream, sizes by resolved type, the join type, and completion and milestone filters.
  - The Join in `studio_framework.py` and in the TypeScript, Java and C++ frameworks: the join type, with one contract test each.
  - `code-run-tutorial.mjs`: `codeKeys` and the runtime literal include `eventTypes`.
  - The Code view for an event type element: its declaration.
- Test (extend):
  - `scripts/tests/architecture-studio-code-printers.test.js`, `-code-program.test.js`, `-code-run-checks.test.js`;
  - the Java, TypeScript and C++ code tests;
  - `-code-run-agreement.test.js`, covering the new example;
  - `-examples.test.js`, `-dsl.test.js` (every example round-trips).

**Interfaces:**
- Consumes: the model fields, the engine rules and the text dialect (Tasks 1–4).

- [ ] **Step 1: Write the failing tests:**
  - exact generated lines for a guard, a send as a type, and a pass-through in each language;
  - `events.py` for a diamond imports and has a method resolution order;
  - a check delivers a `Failed` for a rule guarded by `Failed`, and fails with "Sent a Reply; the specification sends a TimedOut";
  - the new example's Python run matches the simulator;
  - every existing example generates byte-identical design code.
- [ ] **Step 2: Run them and watch them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** all Studio unit tests, `npm run check:architecture-studio-code` (Python 3.12, Java 17, C++20 toolchains), and `tests/architecture-studio-code*.spec.js` and `tests/architecture-studio-run*.spec.js`. The code frameworks are served live from the worktree.
- [ ] **Step 5: Report.** Do not commit.

### Task 9: ThinkMate and docs

**Files:**
- Modify:
  - `js/architecture-studio/skills/dsl/SKILL.md` and its references;
  - `js/architecture-studio/skills/simulation/SKILL.md` and `references/metrics.md`;
  - `assistant-experiments.mjs`: canonicalize an observation's `event`, and a workload's `mix` and `completionEvent`.
  - `docs/architecture-studio.md`:
    - a new section *Model kinds of messages with event types*;
    - updates to *Define component types*, *Define behavior*, *Define a workload as a scenario*, *Edit as text*, *Model the network*, *Interpret a result*, *Read a design as code*, *Write and run a design* and *Keep versions of a design*.
- Test:
  - `scripts/tests/architecture-studio-assistant-skills.test.js` and any docs consistency test;
  - a new unit test: `docs: every syntax line in the new section parses`.

- [ ] **Step 1: Write the failing docs test.**
- [ ] **Step 2: Run it and watch it fail.**
- [ ] **Step 3: Write the guides and the docs.**
- [ ] **Step 4: Run** all Studio unit tests.
- [ ] **Step 5: Report.** Do not commit.

### Task 10: Verification (orchestrator)

- [ ] **Parity:** for every example that existed before this change, the result of the pre-change bundle (`git show origin/master:js/architecture-studio/analysis.mjs`) is deep-equal to the new one under the same options.
- [ ] **Suites:**
  - all unit tests (`npm run test:unit` with a UTF-8 locale);
  - `npm run check:architecture-studio` and `npm run check:architecture-studio-code`;
  - the full Studio browser suite with accessibility checkpoints;
  - the full page audit;
  - the print audit.
- [ ] **Screens:** the new example's Components hierarchy, rules, workload mix, results table and Code view, in light, dark and print, at 1280 and 390 px.
- [ ] **Whole-branch review** on the most capable model, then one fix wave.
- [ ] **Commit:** offer one commit with explicit paths.
