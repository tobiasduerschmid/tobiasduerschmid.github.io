# Stargazer engine implementation plan

Use Superpowers executing-plans or subagent-driven-development to work through the tasks in order.

**Goal** Make voyage and board rules testable without rendering a screen.

**Architecture** Keep the existing browser entry points. Use small, named JavaScript modules in `js/voidbound/`, with browser adapters calling session and board policy. Keep the simulation behind the existing lazy entry boundary.

**Tech stack** ES modules, Jekyll, Node test runner, Playwright, pytest.

**Spec** [Game engine boundaries](../specs/2026-12-27-stargazer-engine-design.md)

## Global constraints

Preserve exercise and film content, accessible controls, save version 2 and version 1 migration, URL and history behavior, load boundaries, timing and the shared Studio API. Preserve concurrent edits. Keep verification artifacts outside the repository.

## Review focus

1. A direct film visit must leave the player's saved exercise intact.
2. Completion writes each check-in once. A restored log follows registry order.
3. A run from a previous phase must never complete the current action.
4. Reopening a view retains a deliberate selection until progress changes.
5. Revisiting a stop restores only evidence the student has earned there.

## Tasks

### Task 1 — Session and workspace lifecycle

- [x] Add Node coverage for direct visits, reset and repeated completion. Extract the session from `exercise-flow.mjs`. Keep save calls and workspace disposal in the flow. Share handbook, sheet and picture setup across both workspaces. Check with the shared, address and exercise suites.

### Task 2 — Game and bridge

- [x] Cover scene, restored log and passage selection in Node. Isolate these rules from `game.mjs`, separate the bridge, ship log, interview and film transitions, then exercise the console, playback and navigation specs. Keep the recording inventory in sync.

### Task 3 — Board engine

- [x] Add tests for replay eligibility, stimulus isolation and stale work. Separate run preparation, evidence and built-in acts from `board-view.mjs`. Use one calling convention for built-in and exercise acts. Verify board navigation, replay and measurement specs.

### Task 4 — Stage and controls

- [x] Separate the stage, its view selection and resource cleanup from the deck, gauge and dialog controls. Exercise both embedded Studio and the alternate stage, including keyboard, selection, remount and narrow screens.

### Task 5 — Handoff

- [x] Document execution paths, invariants, extension points and verification commands in the [Stargazer architecture guide](../../stargazer-architecture.md). Check the import graph.
- [x] Obtain independent review, rerun the complete Stargazer suites and address reproducible failures without weakening the checks.
