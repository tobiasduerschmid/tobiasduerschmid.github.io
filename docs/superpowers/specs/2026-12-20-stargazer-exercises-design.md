# Stargazer exercises: design

Date: 2026-12-20. Status: **approved in content, technical design under review.** Tobias approved the five exercises ("Build these") and then asked for the ship's library to be made "more pedagogical and educational and directly integrated into the exercises so that the gameflow for students is easier to find".

Read with:

- `docs/stargazer-exercises.md`: the approved exercises. It is the reference for learning outcomes, problems, solution ideas, numbers and quality impact tables. Where this document and that one differ on content, that one wins.
- `docs/superpowers/specs/2026-12-20-stargazer-missions-design.md`, sections 6, 11 and 12: the science of the shell, what Architecture Studio can do today (with file references), and the physics of the mirror petals.
- `docs/stargazer-missions-script.md`: the story text. It predates this design and will be revised (section 14).

## 1. Intent

Stargazer teaches software architecture by having students make five decisions about a ship's software and see what each one does to the system's qualities. Today the missions can be finished with a few choice buttons, costs are sentences, and the vocabulary sits in an optional library. After this change, every exercise has a style, named tactics and a visible quality impact, students work in Architecture Studio with support that fades, and the library is part of the path.

## 2. Goals, non-goals, anti-goals

Goals:

- Each exercise runs the SE Book's five steps for choosing a tactic: Listen, Diagnose, Design, Decide, Guard.
- Every decision shows its effect on several qualities, and says what kind of evidence each effect rests on.
- Students use the real Architecture Studio, introduced one skill per exercise.
- An instrument reacts within a second of every change to the design.
- The library's content arrives at the step where it is needed.
- A student always sees the one next thing to do.

Non-goals:

- No change to the opening film.
- No grading inside the game. It produces evidence an instructor can read.
- No new art by this work. Pictures and faces belong to ASTRA; this design only writes notes for them.

Anti-goals (these would make it a failure even if it works):

- A single quality score, or any total that averages qualities together.
- A design that can be found by clicking until a gauge turns green.
- A mission that becomes unwinnable because of an earlier choice.
- An instrument that shows something physically false, such as suffocation within seconds.
- A second copy of definitions that drifts from the SE Book and the Studio.

## 3. Constraints

- The game is untracked in the main checkout (`js/voidbound/`, `games/stargazer/`, `css/voidbound*.css`). Other agents edit that checkout live: ASTRA owns faces and pictures, and a worker is re-recording Sophia. Check a file's modification time before writing; stay out of the crew face files.
- Architecture Studio is shared and tracked, and five of its files have uncommitted changes from another session. This design needs **no Studio change for stages 1 to 4**. Studio changes are a separate stage that waits for Tobias (section 19).
- No commits, staging or branch switches unless Tobias asks.
- Project rules apply to everything that reaches the browser: WCAG 2.2 AA, light and dark mode, print in the light palette, no inline styles, paragraph-size text (no `rem` sizes), field hints that define the field, storage and shortcut inventories kept in step.
- A run triggered by a change must finish in under 50 ms on a laptop. Today a mission run takes 1 to 6 ms.
- Spoken lines are recorded on the GPU host and need Tobias's approval of the words first. On-screen teaching text does not.

## 4. Approaches considered

1. **Each mission is a Studio exercise page shown in the game's frame.** Reuses the Studio's exercise runner (steps, predictions, tests, locked parts). It needs the runner to accept a host page, which it refuses today, and it would put a second step list inside the game's own.
2. **The game runs the loop around the embedded Studio (chosen).** The Studio opens in the frame as it does today. The game reads the design the Studio reports after each change, measures it, and checks tasks with small predicates. Style and module checks come from the Studio's own modules, imported by the game as it already imports the analysis. Needs no Studio change. Its cost is a coach panel in the game that overlaps in purpose with the Studio's exercise panel.
3. **Choice buttons only, with instruments.** Cheapest, and students would never meet the Studio.

Approach 2 can move to approach 1 later without changing the exercise content, because content is data (section 6).

## 5. The loop

- Five steps per exercise. One is open; finished steps can be reviewed; a step opens when the product of the step before exists.

| Step | Product that opens the next step |
|---|---|
| Listen | Every scenario card complete: stimulus, artifact, response, response measure, and the quality named |
| Diagnose | A prediction made, the broken design run once, the blocker chosen |
| Design | A design whose run meets every card |
| Decide | The quality impact table read (from exercise 2: predicted cells filled) and the decision record complete |
| Guard | The broken line of the record named and the right check chosen |

- Products are saved data: cards, predictions and whether they were right, the design, the measurement, the table with the student's predicted cells, the record, the guard result and whether it took more than one try.
- The old four-step flow, and finishing a mission with Quick setup alone, go away. Progress saved by the old version is discarded with a version number in the saved state; the game is unpublished.

## 6. Exercise content as data

One module per exercise holds its content as data and small pure functions, so that text, numbers and rules can be reviewed in one place and tested without a browser:

- scenario cards: the parts, which crew quotes fill them, the quality, the smell each incomplete state shows;
- predictions with feedback for each choice;
- the style (the Studio profile and its roles) and the tactics on offer;
- named design options, each as a function that turns the starting design into that design;
- stimuli: the main one, further ones, and the change request where there is one;
- the quality impact table: columns with their evidence kind and how each cell is computed;
- Kite's patch as a function from the student's design to the design as built, with the checks offered;
- what is called in later, and the handbook cards and checks that belong to the exercise;
- the coach's tasks for the Studio as predicates over a design.

## 7. Measuring a design: one adapter

All measuring goes through one module with one job: given an exercise, a design and a stimulus, return a measurement. It is pure and deterministic (fixed seed, one replication).

- What the Studio can express is simulated by the Studio's `analyzeArchitecture`: structure, connectors, service times, energy per host, on-time share, availability.
- Three behaviours the Studio cannot express are computed by the adapter, each in one function named after the Studio feature that would replace it:
  1. **A fault at a set time.** The design is measured before and after the fault and the two are joined at the fault's tick.
  2. **A warm spare.** If the serving controller's rail fails and a spare runs on another rail, the gap is the heartbeat timeout plus the takeover time; otherwise there is none or the service stays down.
  3. **The order a host takes work in.** Arrival order or most urgent first, by ordering releases as the game does today.
- **Continuous.** Each exercise's main stimulus repeats: work arrives at a fixed rate and the fault recurs. The measurement reports shares and worst cases over the horizon, plus the first period as a timeline for the instrument. Further stimuli (the other rail, an early second pulse, a late repeat) are separate measurements.
- A measurement carries what instruments and tables need and nothing about how it was obtained, so that Studio features can replace the three functions later without touching exercises.

## 8. Quality impact tables and the ship's quality sheet

- A table has one row per named design option and marks the student's own design. A column names a quality and a scenario, has an evidence kind (measured, counted, comes due, argued) and a function that produces the cell.
- **Counted** cells are computed, not written by hand: the parts a named change touches is the size of the difference between a design and the same design with the change applied; rules broken come from the Studio's style and module checks.
- **Argued** cells are fixed text taken from the SE Book's "promotes and costs". The evidence kind is always shown beside the value.
- From exercise 2 the student predicts the cells marked for prediction, by choosing among two or three values, before the table reveals them.
- The quality sheet is an append-only list: quality, scenario, value, evidence kind, exercise, decision. It stays reachable from every step, has no total, and prints.

## 9. Instruments

- An instrument is a pure function from a measurement to what is shown (numbers, a short series, one sentence) and a renderer.
- The sentence is the text alternative and is announced politely, at most once per change.
- No meaning by colour alone. With "Reduce motion" the instrument shows the final state without animation. Nothing flashes.
- Each has a disclosure "What this assumes" with its physical basis from the exercises document (fans coast ten ticks; carbon dioxide rises about 0.9 mmHg an hour with 20 m³ of air per person).

## 10. Working in Architecture Studio

- The Studio opens in the game's frame through today's host object, which reports the design and the result after every change and lets the game open a view or apply a design.
- A coach panel beside the frame lists the tasks of the open step. Each task is a predicate over the reported design ("Controller B runs on rail B") and shows Done or Open as the student works. Exercise 1's tasks are click by click; later exercises state goals.
- The three behaviours of section 7 are controls in the coach panel, labelled with the tactic's name from the book, because the Studio has no place for them yet.
- **Simple controls** for narrow screens offer the named design options as buttons, with the same instruments, tables and steps.
- **Mission mode** (only the needed views, given parts locked, menus reduced) needs a change to the Studio's embedding and is part of the Studio stage. Until then the full Studio shows, and the coach panel tells the student which view to open.

## 11. Decision record, Guard, and decisions called in

- **Record.** Fields: the scenario it serves; the design option; its costs, filled from the table cells where the chosen design is worse; "revisit if", chosen from the stimuli the design does not survive; and one sentence in the student's words (required). It is saved in the game and written into the Studio project's Architecture review as a decision with its tradeoffs.
- **Guard.** Kite's patch is the student's design with one change (section 6). The student sees it as built, names the line of their record it breaks, and chooses a check. The chosen check runs against the patch on the instrument. A weak check passes, the game then replays the stimulus it missed, and the student chooses again. The right check fails on the patch and Kite repairs it. In exercises 2 to 4 the right check is the Studio's style or module check.
- **Called in.** At the start of exercise 4, each earlier design is measured against a stimulus its tests did not contain (exercise 1: rail B fails; 2: an early second pulse and a new listener; 3: the radio replaced and a repeated docking command). Each gives one sentence, a replay and a quality sheet entry marked "came due". It never changes which designs pass.

## 12. The handbook: the ship's library, rebuilt into the path

What exists (read on 2026-12-20): seven lessons in `library-lessons.mjs`, each with an answer, an example from another ship system, a cost, a hint and one check with feedback for every choice; 27 concept entries in `library-concepts.mjs`; a question box matched by keyword; a coach that knows the current step (`library-coaching.mjs`); four practice boards in `drills.mjs`. The writing is good and the checks ask for a trace in a new context. Three things hold it back: nothing in a mission sends the student there at a useful moment, its terms differ from the book's and from the exercises ("failover", "idempotence", "load shedding" for what the book calls passive redundancy, safe to repeat, degradation), and a check is never met again.

The change, by where the student meets it:

1. **After Diagnose: the name for what they just saw.** The student has predicted and watched the design fail. The handbook then opens one card with the book's term, the lesson's example from another system and its cost. Vocabulary comes after the experience it names.
2. **In Design: the tactic and style cards are the options.** Each option shows what it promotes and what it costs.
3. **After a passing run: one question about their own design** ("Why does this survive a rail failure?"), to make them say the reason.
4. **Any term in a step's text opens its card** in place, at its first use in that step.
5. **When stuck:** after a failed run, the coach offers the lesson's hint, then the card, then "Show me" for that task.
6. **Crew check-ins before exercises 2 to 5 and in the debrief:** one or two of the existing checks, asked by a crew member about an earlier exercise in a new context. A missed check returns at the next check-in.
7. **The handbook fills as they play.** A card is added when first met and shows where the student used it, with their own numbers from the quality sheet, and a link to the book section. At the end the handbook, the quality sheet and the decision records print as one study sheet.

Content rules:

- Cards use the SE Book's terms and definitions. A common other name is listed as "also called".
- New cards: process control, peer-to-peer, call-return, the three views used, active and passive redundancy, schedule resources, prioritize events, bound queue sizes, introduce concurrency, manage sampling rate, trade-off, erosion of a design. Caching leaves the path and stays searchable.
- At most four cards per exercise are needed to finish it. The rest are for looking up.
- Where the Studio already holds a tactic's or style's "promotes and costs", the card reads it from there.
- The four practice boards move behind their exercise's handbook page as "Try a variation" with changed numbers.
- The question box and reading aloud stay, and answer from the current exercise first.

Where the existing lessons go:

| Existing lesson | New place |
|---|---|
| Fault isolation | Exercise 1, after Diagnose; its check opens exercise 2 |
| Architectural tactics | Exercise 1, Design; its check opens exercise 2 |
| Design tradeoffs | Exercise 1, Decide, as the worked record; its check is in the debrief |
| Message queues | Exercise 2, after Diagnose; its check opens exercise 3 |
| Safe retries | Exercise 3, after Diagnose; its check opens exercise 4 |
| Graceful degradation | Exercise 4, after Diagnose; its check opens exercise 5 |
| Architectural styles | Split by style across exercises 2, 3 and 4; its check opens exercise 5 |

Evidence behind these choices, as editorial grades for this audience: retrieval practice and spacing improve retention (A); worked examples that fade help novices (A to B); explaining after a contrasting experience helps more than before it (B); help that is offered at the moment of need is used more than help that must be sought (B to C); showing a card with the student's own decision is a design idea of ours with no direct evidence.

Cost in time: check-ins and the question after each passing run add about six minutes. The cards replace explanation the steps would otherwise carry.

## 13. Finding the way

- One "Now" line at the top of the mission panel: the step, the single next action and where it is ("Next: ask the captain what must still work if a rail fails").
- The five steps as a rail that is always visible, each done, open or locked.
- One primary button, Continue, on the bridge and after every step.
- On return the game opens where the student left: exercise and step.
- The handbook button shows when a card has arrived and opens at the current exercise.

## 14. Story, script and recordings

- The mechanics are built with on-screen text first. Spoken lines change later, in one pass, after Tobias approves a third version of `docs/stargazer-missions-script.md` with: the mirror petals, the two crew members who argue in each exercise, Sophia's prime counter, the radio replaced by a pod's, the check-in questions, and the closing scene.
- Notes for ASTRA, not built here: twelve-petal mirrors up close, an optional ring of glints as the shell closes, an optional spark where the light goes.

## 15. Evidence of learning, guide and time

- Each step leaves evidence: the cards, the predictions, the design and its measurements, the table with predicted cells, the record, the guard result, the check-ins.
- The debrief shows the quality sheet, the five records, the check-in results and the handbook, and prints.
- The Instructor Guide is rewritten for five exercises and two sittings. The game takes about 80 minutes: the film 4, five exercises of about 13, check-ins and questions 6, the debrief 5.

## 16. Accessibility, themes, print and storage

- Tables are real tables with header cells. Instruments have text. Popovers for cards are reachable and dismissible by keyboard and do not trap focus.
- New styles go in the `css/voidbound-*.css` modules with dark-mode and print rules.
- The saved state grows (cards, tables, sheet, handbook, check-ins). The storage inventory at `/cookies/` and the note at `/settings/` are updated in the same change, and "Reset voyage" clears all of it.
- Any new key binding is added to `/shortcuts/`.

## 17. Tests

- Without a browser: for every exercise, each named passing design meets every card, each named failing design fails the card it should, and Kite's patch fails the right check and passes the weak one. The adapter's three functions, the counted cells, the quality sheet and the record have their own tests.
- In a browser: one student path through each exercise by keyboard, the instrument's sentence changing after a change to the design, reduced motion, a narrow screen with simple controls, light and dark, print of the debrief, and the scoped WCAG audit.
- Existing tests that describe the old four-step flow are replaced, not kept green by exception.

## 18. Stages

1. **Foundation and exercise 1, playable end to end:** the loop, content as data, the adapter, scenario cards, the air instrument, the table, the quality sheet, the record, Guard, the handbook's cards with exercise 1's lessons, and the wayfinding. Tobias plays it before the rest is built.
2. **Exercises 2 to 4**, the check-ins, and the decisions called in.
3. **Exercise 5**, the debrief, the printed study sheet and the Instructor Guide.
4. **Script, recordings and timing**, after Tobias approves the words; notes to ASTRA.
5. **Architecture Studio (approved, in parallel, on its own branch):** mission mode in the embedding, and the three simulator features (a fault at a set time, a warm spare, a host's scheduling policy) with their documentation and the tactics chapter's sentences. Then the adapter's three functions and the coach panel's three controls are removed.

## 19. Decisions

Mine, for Tobias to check:

- Approach 2 of section 4.
- Five visible steps instead of four.
- The three behaviours as coach-panel controls until the Studio has them.
- The library becomes a handbook met in the path; its seven lessons are kept and moved (section 12).
- Old saved progress is discarded.
- About 80 minutes, in two sittings.

Tobias's:

- **Decided 2026-12-20, 19:55:** Architecture Studio may be changed for this, on its own branch ("Yes, change it", in answer to "May I change Architecture Studio for the exercises, on its own branch?"). Stage 5 therefore runs in parallel with stages 1 to 4, in a separate worktree, with no commit until Tobias asks for one. The game keeps the adapter of section 7 until that branch is merged into the main checkout.
- The words of every spoken line (stage 4).
- The mirror petals are assumed; he has not objected.

## 20. Left to the builder

File and module names, how state is stored, the look of the coach panel, cards and instruments within the game's existing visual language, how the Studio's style and module checks are called, and the order of work inside a stage.

## 21. Answers to the reader's check (2026-12-20)

A fresh reader tested this design against the code. These corrections and decisions are part of the design; where an earlier section says otherwise, this one holds.

- **The embedding is not on master.** The host object (`frame.studioExercise`) and the `reviewFields` export exist only as uncommitted changes in five Studio files in the main checkout: `editor.mjs`, `editor-review.mjs`, `editor-top-row.mjs`, `editor-auto-run.mjs`, `diagram-overlays.mjs` (also kept in stash 0, "Preserve local Voidbound integrations"). They are part of the game, not someone else's work. "No Studio change for stages 1 to 4" means none beyond those. The Studio branch takes those five files' changes over, uncommitted, before mission mode is built on them.
- **What the student may change.** The game does not measure arbitrary designs. Each exercise lists its named options, right and wrong, as predicates over the reported design, the way `mission-checks.mjs` infers a plan today. A design that matches none, because a given part was changed, gets one sentence naming what the exercise holds fixed and a button that restores the last recognised design. Given parts are stated per exercise: hosts and their lanes, service times, workloads.
- **Two sets of numbers.** The Studio's Results stay as the Studio computes them. The game writes its verdict into the Results sheet as it does today, with one line saying what the ship's instruments add that the Studio cannot simulate yet. The instrument and the table are the exercise's authority. Where a coach-panel control can be shown as a design the Studio simulates, the game applies that design to the frame.
- **What the game can observe.** The Studio reports the open version's design and its runs. Which view is open, an unsaved style check, a tactic preview, a version comparison and an execution sequence are not reported. A task about one of those is confirmed by a question the student answers from what they see. A saved style claim and an applied tactic are in the design and can be tasks.
- **Stand-ins.** Retry is a repeated delivery in the stimulus. Degradation is a shorter service time in the design. The Studio lists both tactics as not expressible, and the exercise text says how each is modelled.
- **The order a host takes work in** cannot be imitated by ordering releases once a second pulse arrives, because the simulator starts the oldest admitted job. The adapter has its own small scheduler for one lane without preemption, used in exercises 2 and 4 until the Studio's scheduling policy is merged.
- **Availability numbers** exist in a run only under random failures. With a fault at a set time, the gap is the adapter's arithmetic.
- **Exercise 3 in the Studio is reading, not editing.** The four layers are module records (layer and allowed uses) in Architecture review, supplied by the game for the student's design and for Kite's patch, and checked by the Studio's module check. The runtime layering profile with its three fixed roles is not used. Which layer remembers, by which key and for how long are choices in the coach panel, and the game applies the resulting design to the frame.
- **Exercise 1's card says any rail.** Its check cuts each rail in turn, so two controllers on rail B fail the card itself. What is called in during exercise 4 is the cost the student accepted being paid, the gap or the power, when rail B fails for real.
- **The decision record** also carries "alternatives considered", which the Studio's review requires, filled from the table's other rows. The frame does not save its project, so the game keeps the design and applies it when the frame opens.
- **Until an exercise is rebuilt, it keeps its old flow.** Stage 1 rebuilds exercise 1; missions 2 to 4 stay playable in their present form behind the same bridge until stage 2.

- **Pilot renamed (2026-12-20, 21:10):** Idris Bell is now Malik Wright (Tobias: "Also rename Idris to Malik Wright"). Internal ids and the voice folder keep the word pilot.
- **Listen needs one pinned quote, not four (2026-12-20, about 22:10).** Tobias: "I don't like that the game requires me to pin the exact quotes to continue", then "require just at least one pin maybe". The change was made by the check-in session at his request (`card.quotesNeeded: 1` in `exercises/dead-air.mjs`). After the first quote every card part shows its text; a part without a quote says that no crew quote backs it yet and who to ask. The stimulus and quality questions appear after the first quote. This replaces the rule in section 5 that every part needs a quote, and exercises 2 to 4 follow it: quotes are evidence for the card, and one is enough to go on.
