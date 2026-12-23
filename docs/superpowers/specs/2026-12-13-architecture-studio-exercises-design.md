# Architecture Studio exercises: improve a given architecture

Date: 2026-12-13. Status: approved on 2026-12-14 and built. Where the build decided differently, the text below says so; how to write an exercise is in [`docs/architecture-studio-exercises.md`](../../architecture-studio-exercises.md).

Revised on 2026-12-13 after feedback on the first draft: the first exercise is a different one, an exercise says which Studio features it offers, and tests are quality attribute scenarios run in the simulator. A fresh reader checked the first draft; what it found shaped sections 6.7 and 8.

## 1. Intent

A new kind of exercise that runs in the Architecture Studio itself. The student opens an architecture that works but does not give its stakeholders what they need. Its component types, its hardware and its workloads are given. The student finds out what is wrong, works out the root cause, repairs the design within what the exercise leaves open, and runs test cases that answer *Passed* or *Not yet* without having to show the measure or its threshold.

**Why.** The Studio teaches how to build and measure a design (tours, examples, the narrated lesson). It has no activity in which a student must diagnose a design they did not build, under constraints, against an independent check. The capability to practise is: read the evidence of a run, separate a symptom from the mechanism behind it and from the design decision behind that, and choose an architectural repair (a deployment, a connector, a tactic) instead of tuning numbers. Read-only parts take the given numbers out of reach, and the tests are the stakeholders' scenarios, so a setting changed in an open part does not pass on its own. Scenarios the student cannot see keep attention on what the stakeholders need instead of on a number to reach.

**Later.** The exercise format names a stakeholder interview scenario by its id, so that students can move between gathering requirements and designing for the same scenario. Version 1 reserves the field and shows a link; section 12 says what is left.

## 2. What a student meets

The page `/SEBook/architecture/autograder-exercise` opens the Studio with a course autograder on the canvas and a panel named **Exercise** where a tour's panel would sit. It is deadline night: the status page takes many seconds, receipts arrive late, and submissions disappear. The panel shows *Exercise · Step 1 of 6: The Brief*, the step's text, and its tasks.

1. **The Brief.** What students and staff need, what is given (the three component types, the two servers), and what may change. Before running anything the student locks in a prediction.
2. **What Is Wrong.** The student runs the simulation, reads the three scenarios in Requirements and the Results, and answers questions that can only be answered from the run.
3. **The Wrong Machine.** The student finds what a ten-millisecond status check is waiting for, writes a diagnosis in their own words, compares it with an expert's, and repairs the deployment. A given part answers *Given by the exercise: the devices cannot be changed here.*
4. **One Grader, Four Lanes.** The first repair uncovers the next limit. The student repairs it and tests again.
5. **The Last Minute.** Further scenarios, which are not in the viewer, test a last-minute rush. **Test my work** lists each test:

   ```
   Test my work                                   4 of 6 passed
   Passed    Status page: 95% answered within 300 ms          (100%)
   Passed    Receipt: 95% within 2 s                          (100%)
   Passed    Grading: every submission graded within 60 s     (100%)
   Not yet   The last minute: every submission that arrives is graded
   Passed    The last minute: receipts stay quick
   Passed    The last minute: the status page stays quick
   Hints
   ```
6. **What the Repair Costs.** What a receipt now promises, when waiting places help and when they do not, a knowledge check and a transfer question.

Design and progress are saved in the browser for this exercise. The student's own Studio draft is neither read nor changed.

## 3. Goals, non-goals, anti-goals

**Goals**

- G1. An exercise is one YAML file and a page pair, written like a tutorial: steps, instructions, tests with hints, knowledge checks, a solution.
- G2. It runs in the Studio, and the exercise file says which of the Studio's features it offers: the AI assistant (off unless the file switches it on), the kinds of components and connectors, and the tactics. An exercise offers what its interactions are about and leaves the rest out. What would replace the given design is never offered.
- G3. A given part cannot be changed on any editing surface, and the student is told what is given and why the edit was refused.
- G4. Tests are quality attribute scenarios run in the simulator. First come the scenarios modeled in the given design, which the student sees in the viewer. An author can add further scenarios that are not in the viewer, and decides how much of their result is shown: the measure, the verdict only, or nothing.
- G5. Every defensible repair passes. Each plausible wrong repair fails a test whose description points at what it broke.
- G6. Design and progress are saved per exercise, apart from the student's Studio draft.
- G7. The format names an interview scenario by id.
- G8. One exercise ships with the feature and is checked against the simulator: the given design, accepted repairs and wrong repairs.
- G9. Every page meets WCAG 2.2 AA in both themes and prints in the light palette.

**Non-goals for version 1**

- Holding back the Studio's findings until a diagnosis is committed. Decided on 2026-12-13: Results stays as it is on an exercise page.
- Handing work in for a grade, an export for graders, or a waiting time between test runs.
- Keeping measures secret from someone who reads the page source. *Hidden* means absent from the screen and from print.
- A form for writing exercises. Authors write YAML.
- Interview integration beyond the id and a link.
- Switching whole views off, a detached exercise window, narration, or new simulator features.

**Anti-goals** (failures even if everything works)

- A test whose answer key is a pattern name, such as "uses a message queue".
- A repair that passes because it changed a given part or dropped work the stakeholders need.
- A hint or a test description that states a hidden threshold or names the repair.
- Any change in how the Studio page or a tour page behaves.
- Reading or changing the student's own Studio draft.

## 4. Constraints

- The site is static. Everything runs in the browser.
- The project rules in `CLAUDE.md` hold: WCAG 2.2 AA, paragraph-size text, presentation in CSS modules, field hints that define their field, the AI training opt-out on every page, and the storage, shortcut and glossary inventories.
- The engine is used as it is: `validateArchitecture`, `analyzeArchitecture`, `applyArchitectureDsl`, `checkScenario`. No engine change is needed (section 8).
- The engine stops a run at 500,000 events. A test's workloads must leave every accepted repair well below that (section 6.7).
- Another session is editing the stakeholder interview files in this checkout. This work does not touch them and is built in a separate worktree.

## 5. Approaches considered

| Approach | What it is | Why chosen or not |
| --- | --- | --- |
| **A. Exercise page: the Studio plus an Exercise panel** (chosen) | A page with `studio_exercise: <id>`; the Studio include adds a panel in the tour panel's place; the exercise is a YAML file in `_data/studio_exercises/`. | It is the existing Studio UI, as asked. Tour pages already prove the shape: a page of its own, a panel that coexists with every view and sheet, a script in `_data/`. New work is confined to the panel, the given-parts rule, the offered-features rule and the test runner. |
| B. A tutorial backend | `backend: architecture-studio` in the tutorial layout, the Studio as the right-hand pane. | It would reuse steps, hints, quizzes, progress and print. But the Studio is built for the whole window (floating panels, a top row that measures its room, sheets, full screen), and the tutorial runtime is built around files and editors. Two frames would compete, and the request was for the Studio's own UI. |
| C. A tour with graded turns | Extend tour scripts so that a turn's checks gate progress. | Tours already have tasks, checks and questions. But a tour is a narrated timeline whose design belongs to the script: student changes are laid over each scene, the session is not saved, and nothing can be read-only. An exercise is driven by the student and owns a saved design. Bending the player would complicate both. |

Approach A reuses from the tour: the panel's place and placement rules, the page front matter pattern, the prediction question, and the `expect` language (`tour-expect.mjs`). It reuses from tutorials: the step conventions, the quiz schema and engine (`js/tutorial-quiz.js`, `css/sebook-quiz.css`, the `with_quiz_markdown` filter), the hint rules, instructor mode, and the page pair with a print view. It reuses from the Studio: its scenario records and their check (`scenario-checks.mjs`).

## 6. Design

### 6.1 Files and pages

| Part | Where |
| --- | --- |
| Exercise file | `_data/studio_exercises/<id>.yml`; `id` equals the file name, lowercase with hyphens. |
| Live page | `SEBook/<section>/<slug>-exercise.md` with `layout: sebook`, `architecture_studio: true`, `studio_exercise: <id>` and a permalink `/SEBook/<section>/<slug>-exercise`. Its body is the Studio include and the editor module, as on the Studio page. |
| Print page | `SEBook/<section>/<slug>-exercise/print.md` with `layout: print-studio-exercise`, `studio_exercise: <id>`. |

The Studio include sets `data-studio-exercise="<id>"` on the Studio root and adds the Exercise panel, a *Skip to exercise* link, and the exercise as inline JSON. A page is a tour or an exercise, never both.

Markdown fields are: a step's `instructions`; a prediction's `question`, option `text` and `resolved`; a written answer's `prompt`, `expert` and `self_check` lines; a test's `description` and its hints' `text`; a solution's `explanation`; and everything in a `quiz`. Jekyll renders them into inert templates keyed by field (the diagram challenge's pattern), and quiz Markdown through the existing `with_quiz_markdown` filter, so the page loads no Markdown library. What the tests grade with (further workloads, measures, facts, hint conditions, the solution) sits in a JSON block of its own that the panel never renders from.

**The editor's session.** Today the editor has two kinds of session, chosen by the root's attributes: the Studio's saved draft, and a tour's unsaved one (`unsaved` in `editor.mjs`). An exercise is a third kind: saved, under its own entry, starting from the given design (section 6.8). The panel talks to the editor through the seam the tour uses (`tourSeam`): the open design, change notices, the run state and its results, opening a view. It adds what a tour never needed: the two rules at the commit step (sections 6.3 and 6.4).

### 6.2 The exercise file

```yaml
version: 1
id: autograder-deadline
title: "Deadline Night at the Autograder"
description: "Find out why a course autograder fails on deadline night although its servers are mostly idle, and repair it without touching the servers or the code."
estimated_minutes: 50
learning_objectives: [ ... ]        # 4 to 8, Bloom verbs, as in tutorials
interview:                           # optional: an id in _data/stakeholder_interviews
require_tests: true                  # as in tutorials; default true
require_quiz: true                   # as in tutorials; default true

studio:                              # what the Studio offers in this exercise, section 6.4
  assistant: false
  component_kinds: none
  connectors: [queue, dispatch]
  tactics: [replicate-and-distribute, increase-waiting-capacity]

start:
  view: architecture                 # the view the page opens
  design: |                          # the given design, in the Studio's text syntax,
    System "Autograder" { ... }      # with its workloads and the scenarios of its Requirements view

given:                               # read-only parts, section 6.3
  - path: types                      # the whole list: no type is added or removed
    name: "the set of component types"
  - path: types.*                    # each given type; names the refusal for an edit inside one
    name: "the type {id} and its behavior"
  - path: hosts
    name: "the devices"
  - path: instances.*.type
    name: "the type of {id}"
  - path: instances.portal.host
    name: "where the portal runs"
  - path: workloads.*                # each given workload; a student may add workloads of their own
    name: "the workload {id}"
  - path: experiment
    name: "the experiment"
  - path: review.scenarios
    name: "the scenarios"

workloads:                           # workloads for scenarios that are not in the viewer; never shown
  rush: |
    Workloads { ... Experiment { ... } }

steps:
  # Pedagogy: generation; a prediction before the first run
  - key: brief
    title: "The Brief"
    estimated_minutes: 5
    instructions: |                  # Markdown; opens with "### Why this matters" and "### 🎯 You will learn to"
    predict:                         # the tour's prediction question
      question: "..."
      options:
        - { text: "...", resolved: "..." }   # resolved: shown for the chosen option once the design has run
  - key: last-minute
    title: "The Last Minute"
    instructions: |
    tests:
      - scenario: status-page        # a scenario modeled in the given design
      - scenario: receipt
      - scenario: graded
      - id: rush-graded              # a further scenario, not in the viewer
        description: "The last minute: every submission that arrives is graded"
        workloads: rush
        measure: { metric: on-time, workload: rush, threshold: 100 }
        show: verdict                # measure | verdict | hidden
        hints:
          - title: "Where a submission waits"
            text: "..."
            when: { value: run.workloads.rush.lost, at_least: 1 }
    quiz: { title: "Step 5 — Knowledge Check", min_score: 0.8, questions: [ ... ] }
    solution:
      design: |                      # one accepted repair, for instructor mode
      explanation: |
```

A step has `key` (stable, unique), `title` (a Title-Cased noun phrase), `instructions`, and any of `predict`, `written`, `tests`, `quiz`, `solution`. Above each step the author writes a `# Pedagogy:` comment, as in tutorials. Student-facing text follows the tutorial rules: no technique names, no research claims, hints that never state the answer.

### 6.3 Given parts

**Declaring them.** `given` lists entries with a `path` into the design document and a `name` for messages. A path's segments are the document's own keys (`types`, `instances`, `hosts`, `connections`, `connectorTypes`, `connectorInstances`, `networkLinks`, `sites`, `siteLinks`, `eventSizes`, `workloads`, `experiment`, `review`, `assemblyLibrary`, `assemblies`, `tacticApplications`, `styleClaims`), a record's `id`, a field, or `*`. `*` stands for every record the *given design* has at that place, and `{id}` in `name` is that record's id.

**The rule.** A design keeps a given path when the value the path selects in the given design is still there and equal. So:

- `hosts` gives the whole list: no device is added, removed, renamed or changed.
- `types.*.handlers` gives the behavior of every given type; a type the student adds is free.
- `instances.*.type` keeps every given component and its type; the student may add components.
- `workloads.*` keeps every given workload; the student may add workloads of their own to try something out. Tests never run them (section 6.7).

`diagramLayout` is never given. Renaming a record that a given path names breaks that path, so it is refused. When an edit breaks several given paths, the message names the most specific one: an edit inside the type Grader names *the type Grader and its behavior*, and adding a type names *the set of component types*.

**Where it is enforced.** At the editor's one commit step (`commit` in `editor.mjs`), after validation and before the design becomes current. An edit that breaks a given path changes nothing and reports *Given by the exercise: {name} cannot be changed here.* through the path that reports an invalid edit today. This covers the canvas, Properties, the model forms, applied text, tactics, style claims, the assistant's applied changes, and undo and redo. Version operations do not pass the commit step, and need no check: a version is a copy of a design that already keeps the given parts.

A recorded tactic can change what runs without changing what is authored: *Increase waiting capacity* sets an effective value. So a given path that ends in a field must hold twice: in the design as authored, and in the design as the simulator runs it, which `elaborateArchitecture(…).model` returns with the same record shapes and the tactics' values in effect. A path that gives a whole list is checked on the authored design only, because a tactic adds generated records (replicas and their connections) that the student did not author. A tactic that would break a given path is refused with the same sentence.

**What replaces the design is unavailable.** On an exercise page *New design*, *Load example*, *Open DSL design* and *Add example as version* are not offered. *Download DSL* stays. Two reset actions are added (section 6.8).

**How it looks.** The Properties of an element with given parts begin with a note, *Given by the exercise: {names}. They cannot be changed here.* The controls of given fields are unavailable, exposed as disabled, with that note as their description. A given type's rules are listed read-only with the tag *given*, as rules managed by a watchdog are listed today. Delete, Rename and Remove actions that could only be refused are unavailable with the same reason. Anything not marked is still refused at the commit step. The canvas itself carries no mark in version 1; the brief lists what is given.

**Locks are a convenience.** Every test first checks that the design keeps every given path (section 6.7). A lock that someone gets around cannot produce a pass.

### 6.4 What an exercise offers

`studio` says which of the Studio's features this exercise offers. A key left out keeps the Studio's own behavior, except for the assistant.

| Key | Values | Left out | What it governs |
| --- | --- | --- | --- |
| `assistant` | `true`, `false` | `false` | The AI assistant: its switch under Menu → Project, its options, and the chat. |
| `component_kinds` | `all`, `none`, or a list of `processor`, `sink`, `splitter`, `router`, `service`, `balancer`, `ping-echo-watchdog`, `heartbeat-watchdog` | `all` | *New component type* and its kinds in the build bar, and the watchdog kinds in Availability. |
| `connectors` | `all`, or a list of `queue`, `call`, `dispatch` (the lines) and `pipe`, `message-queue`, `competing-queue`, `publish-subscribe`, `broadcast`, `call-return`, `call-return-async`, `correlated-join` | `all` | *New connectors*, the connector catalog, and the *Connector type* field. |
| `tactics` | `all`, `none`, or a list of `replicate-and-distribute`, `increase-waiting-capacity`, `decouple-blocking` | `all` | The tactic menus, the Tactics group in Properties, *Use this tactic* in the tactic catalog, and a finding's remedy that leads to a tactic. |

These are the ids the Studio and the tour scripts already use.

**Not offered means absent everywhere.** A kind that is off is in no parts box, no choice list and no menu, so the student does not meet a control that can only refuse. Where the Studio itself points to something that is off (a finding's remedy), the remedy is left out and the finding stays.

**The design cannot gain what is off.** Applied text could still write a connector of a kind that is off. So the commit step also refuses a design that has more connectors of such a kind than the given design, or a tactic application that is off, with *Not part of this exercise: {name}.* A component kind is only a way to create a type, so it governs the build bar; whether a type may be added at all is a matter of `given` (`types`).

**The assistant, when on,** is the Studio's assistant, unchanged. What it proposes passes the same commit step, so a proposal that breaks a given part or uses something that is off is refused with the sentences above. It reads the design, and the design holds no further workload and no measure of a scenario that is not in the viewer. The Exercise panel keeps clear of the chat window as it keeps clear of Properties. Telling the assistant what is given, so that it proposes fewer changes that are refused, is left for later.

### 6.5 The Exercise panel

**Place.** As built after the user's review (2026-12-14), the panel is docked at the Studio's left edge as a column beside the workspace, collapsible to a rail, and a step may name the views it works in (`views`), which the panel opens with one press; on a phone it sits above the workspace. The text that follows describes the first, floating placement. The panel takes the tour panel's place: above the bottom row, centred in the room left of Properties, clear of sheets, with the tour panel's behavior where the panels stop floating and on a phone. The placement rules the two panels share move to a stylesheet that tour and exercise pages both load, keyed on an attribute both set; tour-only styles stay where they are. The panel's body scrolls and can take focus when it does. Its height is limited so that the canvas stays usable at 1280 × 720. On a phone it keeps the step line and the step's main action in view, with **More** for the rest, and its body is capped as a tour's turn is. The panel is inside the Studio's root, so it stays in Full screen; the page does not enter Full screen on its own.

**Parts.**

- Head: the step line (*Exercise · Step 5 of 6: The Last Minute*), **Steps** (every step with its state: done, current, locked, and its estimated minutes), the interview link when `interview` is set, **Print the exercise**, and **Hide exercise panel**, which leaves a chip with the step line, **Test my work** where the step has tests, and **Show exercise panel**. (As built, the chip also says in one line how the last test went, since its rows are hidden.)
- Body: the step's instructions, then its elements in the order prediction, written answer, tests, knowledge check, then **Previous step** and **Next step**. A locked Next shows its reason as text beside it, for example *Pass the tests to continue.*
- A status region that screen readers hear: *4 of 6 tests passed.*, *Prediction locked in.*

**Moving between steps.** **Steps**, **Previous step** and **Next step** open any unlocked step; a step once done stays open to revisit, with its answers shown. The address names the current step, as `#step=last-minute`, as a tour's does; a link to a locked step opens the furthest unlocked one. On the last step, Next reads **Finish**; the panel then says the exercise is finished and links to its print view and to the other exercises.

**Other panels.** The Design path chip is not shown on an exercise page; the exercise's steps lead. *Hide panels* leaves the exercise chip on screen. The Menu's Help group lists the exercises, as it lists the tours.

**Keys.** No new shortcut. The panel is a region named *Exercise*, reached by *Skip to exercise* and by Tab in reading order. Escape keeps its Studio meaning.

### 6.6 Step elements

| Element | What the student does | When it counts as done |
| --- | --- | --- |
| `instructions` | Reads. | Always. |
| `predict` | Chooses one option and presses **Lock in prediction**. The choice cannot be changed, and nothing is marked right or wrong. The panel shows *You predicted: …*. Once the design has run, it adds the chosen option's `resolved` text, which sets the prediction beside what the run showed. This is the form and the rule of a tour's prediction question (`kind: prediction` in `tour-turns.mjs`). | Locked in. |
| `written` | Writes an answer in their own words (`prompt`, `min_words`, default 15) and presses **Compare with an expert's answer**, which shows `expert` and an unscored self-check list (`self_check`). The answer stays editable. | Compared. |
| `tests` | Presses **Test my work** (section 6.7). | Every test of the step passed in one run. |
| `quiz` | Answers a knowledge check in the tutorial quiz schema, drawn by the shared quiz engine. | Score at least `min_score` (0.8). |
| `solution` | Instructor mode only. | Not applicable. |

With `require_tests` and `require_quiz` (both default true) the next step unlocks when every element of the current step is done. Credit, once earned, stays.

The exercise never blocks the Studio: **Run simulation** works before a prediction is locked in, as a tutorial's prediction is the student's own to keep honest. "The design has run" means the open version has had results since the prediction was locked in; the panel records it, so the `resolved` text survives a reload. Knowledge checks are not recorded in the SE Gym in version 1.

### 6.7 Tests

**A test is a quality attribute scenario, run in the simulator.** There are two kinds.

| | A scenario modeled in the viewer | A further scenario |
| --- | --- | --- |
| Written as | `scenario: <id>`, the id of a scenario in the given design | `id`, `description`, `workloads`, `measure` |
| The student sees it | In Requirements, with its six parts, its target and, after a run, its status; its workload is in Workloads | Only as a row of **Test my work** |
| Runs under | The given design's own workloads and experiment | The named entry of `workloads`: a `Workloads { … }` block in the Studio's text syntax, with its `Experiment` |
| Measure | The given scenario's own | `metric` (`on-time`, `mean-latency`, `p95-latency`, `throughput`, `readiness`, `recovery`, `energy`), `workload`, optional `milestone` and `deadline_ms`, and `threshold`: the fields of a Studio scenario |
| Shown, unless `show` says otherwise | `measure` | `verdict` |

Both kinds are read by the Studio's own `checkScenario`, so a test and the Requirements view cannot disagree about a scenario. A test of the first kind always uses the scenario and the workloads of the *given* design, whatever the student's copy says. Because workloads name ports of given components, a workload block applies to any design that keeps the given parts.

**How much a row shows** is the test's `show`:

- `measure`: the description, the verdict, the target and what was measured, in the words the Requirements view uses (`scenarioTarget`, and the `detail` of `checkScenario`).
- `verdict`: the description and the verdict.
- `hidden`: no row. The summary counts it without naming it: *4 of 5 listed tests passed. 1 more scenario is checked without being listed: not yet.* Its hints are not shown either.

A row of the first kind names its scenario as Requirements does, and its name opens Requirements, at that scenario where the view can show one.

**A test passes** when all of these hold:

1. The design keeps every given path and contains nothing that is off.
2. The design, with the test's workloads applied to a copy (`applyArchitectureDsl` with the workload view), can run (`validateArchitecture(…, { forRun: true })`).
3. The measure is met. *Insufficient evidence* does not pass.
4. Every entry of the optional `expect` holds. An entry is a fact in the tour's `expect` language over `design.` and `run.` paths: `equals`, `about` with `within`, `exists`, and the new `at_least` and `at_most`. Facts are for what no measure can say; a test's scenario comes first.

**Running.** **Test my work** flushes pending Properties edits, takes the open version's design, builds one variant per workload set the step's tests use, and runs each once in a worker of its own. The Studio's own run, Results and Auto-run are not touched, and no sheet opens. If the design changes while the tests run, the results are discarded with *The design changed while it was being tested. Test again.*

**Showing.** One row per listed test: *Passed*, *Not yet* or *Could not run* as words, then what its `show` allows. Under the rows: *A passed test holds for its tested workload only.* When the design cannot run, the rows read *Could not run* and one line says *Fix the problems under Run readiness first.* When a run reaches the engine's limit of 500,000 events, the row reads *Could not run* with the engine's own sentence. After an edit that changes a run, the rows are marked *From an earlier design*.

**Hints.** A test lists `hints` with `text`, an optional `title`, and an optional `when`: one measure or fact, read on that test's own run. **Hints** is a closed disclosure that shows the hints of failed, listed tests whose `when` holds, or that have none. A hint body shared by several failed tests shows once. The tutorial rules apply: the first hint orients, later ones diagnose from what the student's design shows, none names the repair or a hidden number.

**Writing further scenarios.** Three rules from the checks in section 8:

- A further scenario guards something the stakeholders need. It is never a trap for its own sake.
- Its workloads stay small: every accepted repair must finish below 60% of the engine's event limit, because a queue that asks a busy receiver again every millisecond multiplies events while work waits.
- Its target leaves a clear margin, so that an accepted repair does not pass or fail by the luck of the seed.

### 6.8 Saving, progress, reset

- One browser entry per exercise, `architecture-studio-exercise-<id>`: the project as the Studio's project text (all versions) and the progress (current step, steps done and unlocked, the prediction, written answers with their self-check, quizzes passed, the last test results). It is listed on the cookies page in the Architecture Studio table with its own Delete. No setting is added.
- Saving follows the draft's rules, including the notice when another tab changed the entry. The status line says *Exercise saved in this browser.*
- Auto-run and the overlay choices are the student's own, as on the Studio page.
- **Put the given design back** restores the design and keeps the answers. **Start the exercise over** clears both. Each asks first and says what is lost.
- The entry records the exercise file's `version`. When a saved design no longer keeps the given parts of the current file, the page starts from the given design and says so. It never loads a design that breaks a given part and never discards one silently: the earlier design is offered as a download first. As built, an entry of another `version` is not continued at all: the exercise starts again from the given design and its first step, and the earlier design is offered as a download.

### 6.9 Print view and instructor mode

- The print page shows the title, description and objectives, then per step the instructions, the prediction, the written prompt with room to write, each listed test's description, and the knowledge check in the tutorial print view's form. Further workloads, measures that are not shown, and tests with `show: hidden` do not print.
- `?instructor-mode=true`, as in tutorials, adds on the print page the given list, what the exercise offers, the further workloads, every test with its measure and threshold, the expert answers and the solution. On the live page nothing locks, every test is listed with its measure, **Show solution** adds the solution design as a version named *solution* (so *Compare versions* compares it with the student's), and nothing is saved.

### 6.10 Finding an exercise

- The Studio's Menu, under Help, lists every exercise page.
- `/SEBook/tutorials` gains a section *Architecture Studio exercises*, generated from the exercise files joined to their pages.
- The tools index and the chapter the exercise practises link to it.
- With `interview` set and that scenario present, the panel shows a link to `/SEBook/interviews/<id>/`, labelled with the interview's title. No interview file changes.

### 6.11 Accessibility, themes, print

The panel, the notes and the test rows are text at paragraph size or `em` sizes relative to it. States are words (*Passed*, *Not yet*, *given*), never color alone. Every control has a 24 px target and a visible focus ring in both themes. An unavailable control keeps its reason visible. The status region announces results without moving focus. The live page hides the panel in print; the print page uses the print-light rules and the AI training opt-out include. New styles live in a CSS module with base, dark-mode and print rules.

## 7. The first exercise: Deadline Night at the Autograder

It assumes the guided tour *Your first design* (building and running a design, reading Results) and the architectural tactics chapter; the brief links both. It has no interview yet.

**The situation.** A course autograder has three parts. The *portal* takes submissions, sends each one on to be graded and hands the student a receipt; it also answers status checks. The *grader* runs the tests, which takes 2 s for most submissions and 6 s for some. The *gradebook* records each grade. The department gave the course two servers: a web VM with one processor lane and a grading box with four. In the given design all three run on the web VM, where the code was first deployed, and the grading box holds nothing.

On deadline night about 40 submissions and 240 status checks arrive per minute. Students wait many seconds for the status page, receipts come late, and almost half the submissions are never graded. The web VM is busy and the grading box is idle.

**Why this example.** Every student has been on the other side of it. The symptom (a ten-millisecond page that takes ten seconds) is far from its cause (where a component runs). Nothing is short of hardware in total, so "add a server" is not an answer, and the given hardware makes that a rule. The diagnosis has three layers, each with its own evidence, and the remedies the Studio suggests include wrong ones at every layer.

**Learning objectives.**

1. Analyze a run to find where requests wait and what they are waiting for: a component, a processor lane, a full queue.
2. Distinguish a symptom, the mechanism that produces it, and the design decision behind it.
3. Evaluate the remedies a tool suggests against the given constraints and the stakeholders' scenarios.
4. Apply allocation and replication to use the hardware that is given.
5. Evaluate when more waiting places help (a burst) and when they do not (a lasting shortage).
6. Evaluate what a receipt promises once accepting a submission and grading it are separate.

**Given:** the three component types with their behavior, and the set of types itself; both servers; the portal's place on the web VM; the given workloads, the experiment and the three scenarios. **Open:** where graders and the gradebook run; added graders; the connectors between the parts, as queued and dispatch lines; waiting capacities; the tactics *Replicate and distribute* and *Increase waiting capacity*; workloads of the student's own; versions. **Off:** the assistant, new component kinds, and the other connectors and tactics.

**Scenarios modeled in the viewer** (the deadline hour):

| Scenario | Response measure |
| --- | --- |
| Status page | 95% of status checks are answered within 300 ms. |
| Receipt | 95% of submissions get their receipt within 2 s. |
| Grading | Every submission is graded within 60 s. |

**Further scenarios, not in the viewer** (the last minute: one normal minute, then one minute in which submissions arrive four times as fast):

| Test | Passes when | Shown |
| --- | --- | --- |
| The last minute: every submission that arrives is graded in time | 100% of the rush's submissions are graded within 180 s. | verdict |
| The last minute: receipts stay quick | 95% of the rush's submissions get their receipt within 2 s. | verdict |
| The last minute: the status page stays quick | 95% of status checks are answered within 300 ms. | verdict |

**Steps.**

| Step | Work | Tests |
| --- | --- | --- |
| 1. The Brief | Read what students and staff need and what is given, and find the parts in the views. | None. |
| 2. What Is Wrong | Predict what limits the status page (the tempting option: the web VM cannot serve that many status checks), then run. Read the three scenarios in Requirements and the Results: 3% of status checks in time, 292 of 626 submissions lost. Compare the two servers: one busy, one idle. The build moved the prediction here from step 1, so that the run's answer appears beside it. | A knowledge check answerable only from the run. |
| 3. The Wrong Machine | Find what a status check waits for: the one lane that a grading job holds for seconds. Judge the Studio's three remedies: more waiting places at the portal, a second portal, more lanes on the web VM (given). Write the diagnosis, compare it with an expert's, then move the grader. | Status page, Receipt, and a further test, *Submissions are still graded* (added by the build's last check, below). |
| 4. One Grader, Four Lanes | Run again. The status page is fine, and 263 students now hold a receipt for a submission that was never graded. The Studio suggests more waiting places at the grader or more graders. Predict which one helps, then repair. | Status page, Receipt, Grading. |
| 5. The Last Minute | The three scenarios pass, and a further one does not. Work out what happens to a submission that arrives when every grader is busy and every waiting place is taken. The student may add a workload of their own to see it. | All six. |
| 6. What the Repair Costs | More waiting places were the wrong remedy in step 4 and the right one in step 5: why? What does a receipt promise now, and what would a queue that makes the sender wait do to the portal? | A knowledge check and a transfer question on another system. |

## 8. What was checked before writing

All of this ran on the current engine in Node, with the component types and the servers untouched. *Rush* is the further workload: 2 runs, a normal minute and a minute at four times the rate. This table is the first tuning (submissions every 1,600 ms, a rush every 400 ms, 150 s to grade the rush). The built exercise uses 1,500 ms, 375 ms and 180 s, and runs the rush 20 times; its verdicts are in `scripts/tests/fixtures/studio-exercises/autograder-deadline/repairs.mjs`.

| Design | Status page | Receipt | Grading | Rush: all graded | Rush: receipts | Rush: status page |
| --- | --- | --- | --- | --- | --- | --- |
| Given | 4% | 6% | 54%, 266 lost | no | no | no |
| More waiting places at the portal (a remedy the Studio suggests) | 3% | 4% | 47% | no | no | no |
| Three more graders on the grading box, the first left on the web VM | 4% | 6% | 54% | no | no | no |
| Grader moved to the grading box, nothing else | pass | pass | 61%, 225 lost | no | pass | pass |
| Moved, 256 waiting places at the grader (a remedy the Studio suggests) | pass | pass | 50%, none lost, late | no | pass | pass |
| Moved, 2 graders | pass | pass | pass | 36%, 179 lost | pass | pass |
| Moved, 4 graders, 8 waiting places each | pass | pass | pass | 76%, 66 lost | pass | pass |
| Moved, 4 graders, 32 waiting places each | pass | pass | pass | pass | pass | pass |
| Moved, 3 graders, 64 waiting places each | pass | pass | pass | pass | pass | pass |
| Moved, 2 graders, 128 waiting places each | pass | pass | pass | 88%, none lost, late | pass | pass |
| Moved, 4 graders on the grading box and a fifth on the web VM | 87% | 92% | 2 lost | no | no | no |
| Moved, one shared queue of 8 places, 4 graders | pass | pass | pass | 60%, 111 lost | pass | pass |
| Moved, one shared queue of 128 places, 4 graders | pass | pass | pass | pass | pass | pass |

- **Three layers, three kinds of evidence.** The given design fails all three scenarios. Moving the grader passes two and exposes the third. Using the idle lanes passes all three. Only the rush shows that a receipt can still be a broken promise.
- **The Studio's remedies are not the repair.** For the given design Results offers *Increase waiting capacity of portal*, *Replicate portal* and *Set processing lanes on WebVM*. The first makes waiting longer, the second cannot be applied because no connection leads into the portal, and the third is given. After the move it offers *Replicate grader*, which is right, and *Increase waiting capacity of grader*, which loses nothing and grades half the submissions too late.
- **The same change is wrong once and right once.** More waiting places do not help a grader that is short of capacity for the whole hour. They are what carries a one-minute rush.
- **Several repairs pass:** replicas behind a dispatch line with enough waiting places, three or four graders, or one shared queue with enough places.
- **Robust across seeds.** With 4 graders, 8 or 16 waiting places each lose submissions in the rush for every one of five seeds (66 to 92, and 15 to 30). 24, 32 and 64 places lose none. 20 places lose some for one seed in five, so the exercise's own seed is chosen with the replay test.
- **The engine's limit.** A shared queue asks its busy graders again every millisecond. With 3 runs of the rush it used 369,000 of 500,000 events, and with 8 runs it exceeded the limit. With 2 runs it uses 238,000. This is where the rules for further scenarios in section 6.7 come from.
- **A first draft used another example** (a concert cue desk). Its review found that changing one timeout passed every test, and that a student-made relay could fake a confirmation. Both lessons are kept: a test for each thing the stakeholders need, and a closed set of component types where a new type could fake required work.
- Simulating the given design took 20 ms, so a test run of two workload sets is immediate.

**A second check of this exercise's tests (2026-12-14)** tried sixty designs and changed three things. The table above is from before these changes; the replay test (section 10) holds the final numbers.

- *Only queued and dispatch lines are offered.* A message queue or a competing-consumers queue asks a busy receiver again every millisecond. Placed before one grader, a default message queue exceeded the engine's 500,000 events in the given workloads, so a reasonable repair could not run. Deployment, replication and waiting places are what this exercise is about; a shared queue stays a question in the last step.
- *The gradebook is given on the web VM.* With eight graders on the grading box's four lanes, the gradebook starved there and dropped finished grades, which reads only as "5 lost". On the web VM, over-replication fails on its merits, and the grading box is completely idle in the given design.
- *No repair passes by luck.* Four graders with 20 waiting places each passed with the exercise's seed and failed for 58 of 100 seeds; two graders passed the grading scenario for 20 of 100 seeds. The rush therefore runs 20 times, the deadline hour is tuned so that two graders fail and three pass for nearly every seed, and the replay test checks repairs and mistakes under several seeds.

One design it found is accepted: a second portal on the grading box used as a holding stage. Every submission is graded and receipts are in time.

**A last check before hand-over (2026-12-14)** judged designs step by step instead of against all six scenarios at once, and found one that passed a step it should not: without the line from the portal to the grader nothing holds the web VM's lane, so the status page and the receipts met their scenarios and step 3 opened step 4, although no submission was graded. Step 3 therefore has a third test, *Submissions are still graded* (verdict only), which fails when next to no submission is graded in time. The given design passes it. Wiring the portal straight to the gradebook, which would pass every test, is refused by the Studio itself: the two ports carry different event types.

## 9. Decisions

**Yours**

- The exercise runs in the existing Studio UI and is structured like a tutorial.
- The architecture is given and underperforms; students identify what is wrong, the root cause and the repair.
- Some aspects are read-only, such as component behavior, the hardware and its processing lanes.
- Tests report without necessarily exposing measure and threshold.
- The Studio's findings stay visible on exercise pages.
- The format will name an interview scenario by id.
- Not the concert cue example.
- The exercise file can switch Studio features off, such as the assistant (which another exercise may switch on) and some kinds of components and connectors.
- Tests are primarily simulation scenarios; further scenarios beyond those in the viewer are possible, and their results may be hidden.

**Mine, for you to check**

- Approach A: a page of its own, the Studio plus an Exercise panel in the tour panel's place.
- The autograder on deadline night as the first exercise, in six steps.
- What can be switched: the assistant, component kinds, connector types and tactics. Whole views cannot, in version 1.
- Three levels of showing a test: measure, verdict, hidden. A hidden test still counts in the summary, so a student knows the work is not finished.
- A scenario modeled in the viewer is always tested as the given design defines it.
- Step elements `predict` and `written` beside tests and knowledge checks.
- Given parts as paths with `*`, enforced at the commit step and rechecked by every test. A student may add workloads of their own.
- No waiting time between test runs; the Design path chip hidden on exercise pages.
- One saved entry per exercise; two reset actions.
- No canvas mark for given parts in version 1.

## 10. Verification the build must include

**Unit tests (`node --test`).**

- The exercise file: required fields, unique step keys and test ids, every given path selects something in the given design, every `scenario` names a scenario of the given design, every workload block applies, every measure names a workload and milestone of its workloads, every `studio` value is a known id.
- The given-parts rule: equal, changed, added, removed and renamed records; `*`; a tactic that sets a given value; the most specific name.
- The offered-features rule: a connector kind that is off, a tactic that is off, what the given design already holds.
- Test evaluation: both kinds of scenario, facts, `at_least` and `at_most`, a design that cannot run, the event limit, the three levels of `show`, hints and their `when`.
- Progress: what each element needs to count as done; locked and unlocked steps; credit kept after later edits.
- **A replay test for every exercise file**, with fixtures under `scripts/tests/fixtures/studio-exercises/<id>/`: the given design fails the tests it must; the solution and at least two other accepted repairs pass every test; each wrong repair fails exactly the tests its fixture names; every accepted repair stays below 60% of the event limit in every workload set; every conditional hint shows for at least one failing fixture; no hint or description contains a hidden threshold. For the first exercise the fixtures include every row of section 8's table and the findings of the second check.
- Step conventions, as the tutorial content tests check them: openers, quiz titles, `min_score`.

**Browser tests (Playwright).** The given design on first visit; the student's stored Studio draft unchanged after a visit; given controls unavailable and applied text refused with the sentence; a connector kind that is off absent from the build bar and the *Connector type* field, and refused in applied text; the assistant absent, and present on a fixture exercise that switches it on; **Test my work** rows before and after a repair, at each level of `show`; gating and its reason text; reload restores design and progress; both reset actions; the phone layout; a keyboard-only pass; the print page with and without instructor mode; axe checks in both themes. The existing tour and Studio suites stay green, since the shared placement rules move.

**By hand.** Read the panel at normal zoom in both themes at 1280 × 720 and at 200% zoom.

**Documents.** `docs/architecture-studio-exercises.md` (how to write and check an exercise), a section in `docs/architecture-studio.md`, the cookies page, and a pointer in the tutorial-authoring skill.

## 11. Left to the builder

- Module names and boundaries, keeping the rules pure and apart from the DOM, as the tour modules do.
- The panel's exact size, its Steps list, and how Properties marks given fields, within sections 6.3 and 6.5.
- Whether a refusal can be shown in a pop-out window; if it cannot be shown cleanly, pop-out views are unavailable on exercise pages in version 1.
- The first exercise's exact rates, targets and seed, within the verdicts of section 8's table.
- The wording of minor messages, in the Studio's voice.
- How the print page shares the tutorial print view's frame and quiz markup without changing tutorial output.

## 12. Later

- **Interviews.** An interview's handoff leads to its exercise and the exercise back, each keeping its place. The measures of scenarios can then come from what the stakeholders say instead of from the brief, and the notebook can sit beside the Studio. The autograder has no interview yet; a student, a teaching assistant and the system administrator would be its cast. An exercise set at the relay station of the Earth–Mars interview is the other candidate.
- Switching whole views off; telling the assistant what an exercise gives; a waiting time between test runs; an export for graders; a canvas overlay that marks given parts; more exercises (a failure to plan for, a network that is the limit).
