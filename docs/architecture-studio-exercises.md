# Write an Architecture Studio exercise

An exercise opens the Studio with an architecture that does not give its stakeholders what they need. Its component
types, its hardware and its workloads are given. The student finds out what is wrong from a simulation run, works out
the cause, repairs the design within what the exercise leaves open, and runs tests that say *Passed* or *Not yet*. The
exercise is one YAML file. This page describes the file as the code reads it. The design behind it is in
[`superpowers/specs/2026-12-13-architecture-studio-exercises-design.md`](superpowers/specs/2026-12-13-architecture-studio-exercises-design.md).

The first exercise is [`_data/studio_exercises/autograder-deadline.yml`](../_data/studio_exercises/autograder-deadline.yml),
on `/SEBook/architecture/autograder-exercise`. Read it next to this page.

## The parts

| Part | File | What it does |
| --- | --- | --- |
| Exercise file | `_data/studio_exercises/<id>.yml` | The exercise. Nothing else knows the example |
| Pages | `SEBook/<section>/<slug>-exercise.md`, `…-exercise/print.md` | A Studio page and a print page whose front matter names the file |
| Panel and data | `_includes/architecture-studio-exercise.html` | The panel's markup, the file as inline JSON, and every Markdown field rendered into a template |
| File rules | `js/architecture-studio/exercise-spec.mjs` | Pure: checks a file, fills its defaults, and gives the public form a panel renders from |
| Given parts | `js/architecture-studio/exercise-given.mjs` | Pure: which paths of the design must stay as given, and the name of one that was changed |
| Offered features | `js/architecture-studio/exercise-offer.mjs` | Pure: what the `studio` block switches off, in parts boxes, choice lists and applied text |
| Tests | `js/architecture-studio/exercise-tests.mjs` | Builds the copy of a design each workload set runs on, judges the runs, lists hints, sums up |
| Progress | `js/architecture-studio/exercise-progress.mjs`, `exercise-storage.mjs` | Pure: what is done and what that opens; the browser entry |
| Engine adapter | `js/architecture-studio/exercise-engine.mjs` | The four engine operations the rules use, shared by the page and the unit tests |
| Runner | `js/architecture-studio/exercise-runner.mjs` | Runs the tests' designs in a worker of its own |
| Host | `js/architecture-studio/exercise-host.mjs` | Joins the rules to the editor: the page's exercise, its saved session, the panel's host |
| Panel | `js/architecture-studio/editor-exercise.mjs`, `editor-exercise-elements.mjs` | The panel, and the prediction, written answer, tests and knowledge check of a step |
| Given marks | `js/architecture-studio/diagram-properties-given.mjs` | The note and the unavailable controls in Properties |
| Styles | `css/architecture-studio-exercise.css` | The docked panel, its rail and the marks, in light, dark and print |
| Print view | `_layouts/print-studio-exercise.html`, `_includes/studio-exercise-print.html`, `css/studio-exercise-print.css` | The print page |
| Replay test | `scripts/tests/architecture-studio-exercises.test.js`, `scripts/tests/fixtures/studio-exercises/<id>/repairs.mjs` | Replays every file against the simulator |

The editor (`js/architecture-studio/editor.mjs`) knows three kinds of session: the Studio's saved draft, a tour's
unsaved design, and an exercise's saved entry. It refuses an edit an exercise does not allow at its one commit step, so
the rule holds for the canvas, Properties, the forms, applied text, tactics, undo and redo alike.

## Add an exercise

1. Write the file as `_data/studio_exercises/<id>.yml`. Its `id` must equal the file name.
2. Add the page pair. The first exercise's pages are the model:

   ```markdown
   ---
   title: "Exercise: <title>"
   layout: sebook
   permalink: /SEBook/<section>/<slug>-exercise
   description: <one sentence for search results>
   architecture_studio: true
   studio_exercise: <id>
   ---

   {% include architecture-studio.html %}

   <script type="module" src="{{ '/js/architecture-studio/editor.mjs' | relative_url }}?v={{ site.asset_version }}"></script>
   ```

   ```markdown
   ---
   layout: print-studio-exercise
   title: "Exercise: <title> — Print View"
   studio_exercise: <id>
   permalink: /SEBook/<section>/<slug>-exercise/print
   ---
   ```

3. Write the fixtures, `scripts/tests/fixtures/studio-exercises/<id>/repairs.mjs` (see [Check an exercise](#check-an-exercise)).
4. Run `node --test scripts/tests/architecture-studio-exercises.test.js`.

Nothing else needs an edit: the Studio's Help menu, `/SEBook/tutorials` and the storage inventory at `/cookies/` list
every exercise file that has a page.

A page that embeds the Studio in a frame can narrow it the same way without an exercise file: its mission's `given` key has the meaning it has here, and its `show` key lists the component kinds, connectors and tactics with the ids of this file's `studio` block (see *Embed the Studio in a page* in docs/architecture-studio.md).

## The file

```yaml
version: 1                    # raise it when a change makes saved answers or passed tests wrong (see Saving)
id: autograder-deadline
title: "Deadline Night at the Autograder"
description: "…"
estimated_minutes: 50
learning_objectives: [ … ]    # 4 to 8, each beginning with a verb of what the student will do
interview:                    # optional: an id in _data/stakeholder_interviews; the panel links to it
require_tests: true           # default true
require_quiz: true            # default true

studio: { … }                 # what the Studio offers
start: { view, design }       # the given design
given: [ { path, name } ]     # its read-only parts
workloads: { name: text }     # workloads of scenarios that are not in the viewer
steps: [ … ]
```

Markdown fields are a step's `instructions`; a prediction's `question`, option `text` and `resolved`; a written
answer's `prompt`, `expert` and `self_check` lines; a test's `description` and its hints' `text`; a solution's
`explanation`; and everything in a `quiz`. Jekyll renders them, so the page loads no Markdown library.

Student text follows the tutorial rules ([tutorial-authoring](../.agents/skills/tutorial-authoring/SKILL.md)): no
names of teaching techniques, no research claims, and hints that do not state the answer. Above each step, a
`# Pedagogy:` comment says what the step is for.

### `studio`: what the Studio offers

| Key | Values | Left out | What it governs |
| --- | --- | --- | --- |
| `assistant` | `true`, `false` | `false` | The AI assistant |
| `component_kinds` | `all`, `none`, or a list of `processor`, `sink`, `splitter`, `router`, `service`, `balancer`, `ping-echo-watchdog`, `heartbeat-watchdog` | `all` | *New component*, the kinds in the parts box, Assembly, and watching a component with a watchdog |
| `connectors` | `all`, or a list of `queue`, `call`, `dispatch` and the catalog ids `pipe`, `message-queue`, `competing-queue`, `publish-subscribe`, `broadcast`, `call-return`, `call-return-async`, `correlated-join` | `all` | *New connectors*, the connector catalog, and the *Connector type* field |
| `tactics` | `all`, `none`, or a list of `replicate-and-distribute`, `increase-waiting-capacity`, `decouple-blocking` | `all` | The tactic menus, the Tactics group in Properties, the tactic form, *Use this tactic*, and a finding's remedy that is a tactic |

What is off is in no parts box, choice list or menu. A design also cannot gain it through applied text: the edit is
refused with *Not part of this exercise: {name}.* What the given design already contains stays.

Offer what the exercise's decisions are about. One limit to know: a message queue or a competing-consumers queue asks
a busy receiver again every millisecond, so with heavy workloads a run can reach the simulator's limit of 500,000
events and a test reads *Could not run*.

On an exercise page the Studio never offers *New design*, *Load example*, *Open DSL design*, *Add example as version*
or pop-out views, and it shows no design path.

### `start` and `given`

`start.design` is the given design in the Studio's text syntax, with its workloads, its experiment and the scenarios
of its Requirements view. `start.view` is the view the page opens (`architecture` unless stated).

`given` lists the parts a student cannot change. A `path` steps into the design by its own keys: a list (`hosts`,
`types`, `instances`, `connections`, `workloads`, …), a record's `id`, a field, or `*` for every record the given
design has at that place. `name` is what a refusal calls the part; `{id}` in it is the record a `*` stood for.

| Path | Gives |
| --- | --- |
| `hosts` | The whole list: no host is added, removed, renamed or changed |
| `types` and `types.*` | The set of types, and each type with its behavior |
| `instances.*.type` | Every given component and its type. Components may be added |
| `instances.portal.host` | Where one component runs |
| `workloads.*` | Every given workload. A student may add workloads of their own |
| `experiment` | The experiment |
| `review.scenarios.*` | Every given scenario. A student may add scenarios of their own |

A design keeps a path when the value the path selects in the given design is still there and equal. An edit that
breaks a path changes nothing and reports *Given by the exercise: {name} cannot be changed here.* When an edit breaks
several paths, the most specific one names the refusal. A path of two or more segments is also checked in the design
as the simulator runs it, so a recorded tactic cannot set a given value either.

Properties marks what it can: a note that names the given parts of the selected element, the controls of given
fields unavailable, a given type's rules as text with the tag *given*, and Remove unavailable for a record the
exercise keeps. The canvas carries no mark, so the first step should say what is given.

### Steps

```yaml
  # Pedagogy: …
  - key: lanes                # stable and unique; the address and the saved progress use it
    title: "One Grader, Four Lanes"
    estimated_minutes: 8
    views: [results, deployment]   # the views the step works in: buttons in the panel, in this order
    instructions: |           # opens with "### Why this matters" and "### 🎯 You will learn to"
    predict: { question, options: [ { text, resolved } ] }
    written: { prompt, min_words, expert, self_check: [ … ] }
    tests: [ … ]
    quiz: { title: "Step 4 — Knowledge Check", min_score: 0.8, questions: [ … ] }
    solution: { explanation, design }
```

| Element | What the student does | Done when |
| --- | --- | --- |
| `predict` | Chooses one of two to four options and locks it in. Nothing is marked right or wrong. Once the design has run after that, the panel shows the chosen option's `resolved` text | Locked in |
| `written` | Writes an answer of at least `min_words` words (15 unless stated), then compares it with `expert` and ticks the `self_check` list. Nothing is scored | Compared |
| `tests` | Presses **Test my work** | Every test of the step passed in one run |
| `quiz` | Answers a knowledge check in the [quiz format](../.agents/skills/quiz-format/SKILL.md) | The score reaches `min_score` |
| `solution` | Shown in instructor mode only | |

The next step opens when the step's prediction and written answer are done, its tests with `require_tests`, and its
knowledge check with `require_quiz`. With both flags `false`, every step is open from the start. Without
`require_quiz` a knowledge check says that passing is optional and offers **Skip Knowledge Check**.

### Tests

A test is a quality attribute scenario, run in the simulator and judged as the Requirements view judges it.

```yaml
    tests:
      - scenario: status-page            # a scenario the given design models
        hints: [ … ]
      - id: rush-graded                  # a further scenario, not in the viewer
        description: "The last minute: every submission that arrives is graded in time"
        workloads: rush                  # an entry of the file's workloads; the given design's own if left out
        measure: { metric: on-time, workload: rush, threshold: 100 }
        show: verdict                    # measure | verdict | hidden
        expect: [ { value: run.workloads.rush.lost, equals: 0 } ]
        hints:
          - title: "Where a submission is while it waits"
            when: { value: run.workloads.rush.lost, at_least: 1 }
            text: "…"
```

- **A scenario of the given design** is tested as the given design defines it, with the given workloads and
  experiment, whatever the student's copy says. Its row is named by the scenario's title and shows the target and
  what was measured (`show: measure`).
- **A further scenario** has a `measure` with the fields of a Studio scenario: `metric` (`on-time`, `mean-latency`,
  `p95-latency`, `throughput`, `readiness`, `recovery`, `energy`), `workload`, an optional `milestone` and
  `deadline_ms`, and `threshold`. An on-time measure without `deadline_ms` uses its milestone's deadline, or else its
  workload's. Its row shows only the verdict unless `show` says otherwise. Its id is unique in the file.
- **`show: hidden`** gives no row. The summary counts the test without naming it, and its hints are not shown.
  In instructor mode it has a row like every other test.
- **`expect`** adds facts in the tour's `expect` language over `design.` and `run.` paths (`equals`, `about` with
  `within`, `at_least`, `at_most` or both for a range, `exists`). Use it for what no measure can say; a `design.` path reads the design
  as the student wrote it, so it does not see what a recorded tactic sets.
- **Hints** are listed for tests that failed. A hint with `when` shows only when that fact holds in the test's own
  run. A hint that several failed tests share is listed once, so one ladder can serve several tests (a YAML anchor
  keeps it in one place).

A test passes when the design keeps every given part and holds nothing that is off, its copy can run, its scenario is
*Met* (not *Insufficient evidence*), and every fact holds. The rows read *Passed*, *Not yet* or *Could not run*.

`workloads` holds the workload sets of further scenarios: each a `Workloads { … }` block in the Studio's text syntax,
with its `Experiment`. They name ports of given components, so they apply to any design that keeps the given parts.
They are never shown.

Three rules for further scenarios:

- Each guards something the stakeholders need. None is a trap for its own sake.
- Keep its workloads small: every design you accept should finish below 300,000 events.
- Leave a clear margin, and let the experiment run often enough (the first exercise's rush runs 20 times), so that
  no reasonable design passes or fails by the luck of the seed.

## Saving, resets, instructor mode

- Each exercise has one browser entry, `architecture-studio-exercise-<id>`: the student's project (every version of
  their design) and their progress. The student's own Studio draft is neither read nor changed.
- A saved design that no longer keeps the given parts, or an entry that cannot be read, is not opened: the given
  design opens, the panel says so, and the earlier design can be downloaded. The answers are kept.
- An entry saved under another `version` of the file is not continued: the exercise starts again from the given
  design and its first step, the status line says so, and the earlier design can be downloaded. Raise `version`
  when steps or tests change so that earlier answers or passed tests would be wrong. A change of the given parts
  alone needs no new version, because a saved design that breaks them is not opened anyway.
- **Put the given design back** restores the design and keeps the answers. **Start the exercise over** clears both.
- The panel is docked at the Studio's left edge (above the workspace on a phone). **Hide** collapses it to a rail
  with the step's number and, where the step has tests, **Test my work** and one line that says how the tests went.
- A step's `views` (any of `requirements`, `components`, `architecture`, `availability`, `deployment`, `workloads`,
  `results`) become the panel's **Views for this step**: one press opens each, and the open one is pressed. List them
  in the order the step's text sends the student there.
- The print view lists a step's tests as the panel does: a scenario of the given design by its title, a further
  scenario by its description, and hidden tests only counted.
- `?instructor-mode=true` on the page opens every step, lists every test with its measure, shows each step's
  solution with **Show solution as a version**, and saves nothing. On the print page it adds what is given and
  offered, the further workloads, every test with its measure, the expert answers and the solutions.

## Check an exercise

The replay test reads every exercise file and replays its fixtures in the simulator:

```js
// scripts/tests/fixtures/studio-exercises/<id>/repairs.mjs
export const given = { fails: [/* test ids the given design must fail */] };
export const repairs = [{ name, build, unsettled }];          // must pass every test
export const mistakes = [{ name, build, fails, unsettled }];   // must fail exactly `fails`
export const refused = [{ name, build, reason }];              // no test may run them
```

`build(design, tools)` returns the design a student would have made from the given one; `tools` edits a design as the
Studio's actions do (`move`, `places`, `replicate`, `capacity`, `edit`). The test checks that:

- the file is valid, its id is its file name, and its steps follow the tutorial conventions;
- Results judges each workload by the share its scenario asks for: a scenario on a workload's own deadline needs
  the workload's `OnTime` to be its threshold (100% when left out), or Results and Requirements disagree;
- the given design fails the tests the fixtures name, and each step's solution passes its step's tests;
- every repair passes every test below 300,000 events, and every mistake fails exactly the tests it names;
- every refused design gets its sentence in every row;
- the verdicts hold under seeds 1 to 10 as well (`unsettled` names a test whose verdict depends on the seed);
- every conditional hint shows for the given design or for a mistake;
- no student text states a number that only a further scenario holds.

Write a mistake for every wrong repair a student could reasonably try, including each remedy the Studio's Results
offer for the given design, and a design that takes a part out of the system. A mistake's `fails` also says which
steps it would open: a step none of whose tests it fails. Where that step should stay closed, the step needs one
more test. In the first exercise a design without the line from the portal to the grader met both scenarios of
step 3, so that step also tests that *Submissions are still graded*.

Before settling the workloads, replay the designs near each boundary under 20 or more seeds, and move the rates
until each one passes or fails for nearly all of them.

```bash
node --test scripts/tests/architecture-studio-exercises.test.js
```

The browser tests are in `tests/architecture-studio-exercise.spec.js`.
