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
- **Progressive disclosure (2026-12-21).** Tobias: "the exercises should be somewhat scaffolded in the sense that the work to be done for each is getting more complex and initially students are presented with a slightly simpler problem with less of the elements & features being visible to avoid distractions. So what is not needed should not be shown initially and when it gets scaffolded and added incrementally with Kite explaining how it works similar to the Studio Tour". Consequences: (1) mission mode hides Studio views, sheets, palette entries, property fields, tactics and its own guide, and reveals them while the Studio is open; this replaces "views are not hidden" in section 10 and in the Studio plan. (2) Each exercise declares, as data, what is visible at its start and which named steps add what; a reveal highlights the new part and Kite explains it in a sentence or two, using the tours' highlighting. (3) Problems grow across exercises: exercise 1 starts with the smallest design and the fewest controls, and each later exercise adds elements and Studio features on top of what the student already met. (4) Kite is the voice of the Studio: he explains each newly shown part once, when it is first needed. His explanations are new spoken lines, added as text first.
- **Exercise 1 on the real Studio features (2026-12-21).** Approved by Tobias. Heartbeat every tick, timeout 4, start-up 2 gives the 6-tick gap; the timer runs from the last heartbeat. Active redundancy keeps the queue connection that gives each controller a copy. The warm spare is a replica of the tactic. Yesterday's drill stays computed by the game, because the Studio has no crash of one component at a set time.

## 22. Scaffolding: the design console comes back online (2026-12-21)

Tobias asked that exercises start simpler, with what is not needed hidden, and that parts are added step by step "with Kite explaining how it works similar to the Studio Tour", and that this be "well thought out, pedagogical, fun, and usable". This section is the design for that. It replaces section 10's "mission mode" paragraph.

### The idea, in the story

The Studio is the ship's design console. The jump took most of it offline. Kite brings one panel back at the moment the architect needs it, says in a sentence or two what it is for, and the architect uses it at once. By the last exercise the whole console is back, and the student knows the real Studio.

### Rules

1. **Hidden means absent.** A part that is not needed is not on screen, not in a menu, and not reachable by key. Nothing is greyed out.
2. **Reveal at the moment of need, never before.** Every reveal is followed within seconds by a task that uses the new part. A part with no immediate use is not revealed.
3. **One new part at a time,** at most two in one step of an exercise.
4. **Kite's explanation is two sentences at most:** what the part is, and what to do with it now. It points at the part with the tours' highlight. Acting on the part dismisses it; so does Escape.
5. **What is revealed stays,** in the same place, through the rest of the game, and is saved with the voyage. A returning student is not told again.
6. **Explanations fade.** In exercise 1 every reveal has the highlight and a task spelled out. From exercise 3 a reveal is one line in the coach panel. Exercise 5 reveals everything that is left at once.
7. **The student stays in control.** The handbook has a page "The console" listing every part met so far with "Show me again". The game menu has "Show the whole Studio", for students who know it and for instructors; it can be turned back.
8. **The problem grows with the console.** Each exercise's design has more elements than the last, and uses the parts already met without explaining them again.
9. **It must not get in the way.** No modal, no forced reading, no tour that has to be finished. The layout does not jump when a part appears: it enters where it will stay. With "Reduce motion" it appears without animation. Each reveal is announced to screen readers once.
10. **It is data.** Each exercise lists what is visible at its start and, per named moment, what is added, where the highlight goes and Kite's words. The Studio knows nothing about Stargazer.

### What appears when

| Exercise | Design the student meets | Visible at the start | Revealed during it, in order |
|---|---|---|---|
| 1. Dead Air | Six parts: a sensor, two controllers, a fan drive, two rails | The Deployment view only. No menus, palette, properties or results. | Properties with one field (which rail a part runs on); Run and one result card; the warm spare's row; the Architecture view, where the loop's roles are labelled |
| 2. The Signal | Adds a processor with three jobs and the connections between them | Everything from exercise 1 | A connection's type; the style check for one style; applying a tactic with preview and compare; a host's scheduling; "Where the time goes" |
| 3. Double Echo | Adds four layers and a lossy link | Everything so far | Execution sequences; the module rules check |
| 4. Last Light | Adds four listeners competing for one processor | Everything so far | Publish-subscribe connections; the Requirements view; Compare versions |
| 5. The Builders' Machine | A large design the student did not make | Everything so far | All remaining views and menus at once, read only |

### Why this teaches

- A newcomer to a tool learns faster when only the controls for the task at hand are present, and slower when they must search among controls they cannot yet use. Removing them lowers load that has nothing to do with the architecture.
- An explanation is remembered when it is used immediately. A tour that explains ten things before the first action is mostly forgotten.
- Keeping revealed parts in place lets the student find them again by position.
- Students who already know the Studio are slowed by guidance meant for beginners, so they can switch it off.

### How we will know it works

- A browser test per exercise walks the reveals by keyboard: a hidden part cannot be reached, each reveal is announced, the task that follows it can be done, and "Show the whole Studio" shows everything.
- A walk by someone who has never used the Studio: after each exercise, can they say what each part on screen is for? The check-in session can play that role; Tobias decides.
- Counts kept in the debrief for instructors: how often "Show me again" and "Show me" were used per part.

### What it needs

- Mission mode in the Studio: a list of visible parts, a call to add to it while open, a call to highlight a part with a text, and events when the student opens a view, selects an element, applies a tactic or saves a style claim.
- Kite's explanations, about twenty sentences. They are new spoken lines: on screen as text first, recorded with the story script.
- **Third version of the exercises (2026-12-21).** Tobias brought a brief (same function in two styles under shared scenarios: `Box/UCLA/130/SWA/Stargazer-Architecture-Exercises.md`), said mission mode must work in all exercises, that harder material goes later, and asked for a review from the teaching and the architecture angle. Two independent reviews were run; `docs/stargazer-exercises.md` is rewritten from them and awaits his approval. Sequence: Dead Air; A New Instrument Before Dawn (pipes and filters against a shared repository, a counted change scenario, layers in Kite's patch); Keep Watching the Star (call-and-return against publish-subscribe, one stall, the waiting broker as Kite's patch); Last Light (scheduling separated from style, sampling, the buffer prediction); The Builders' Machine (read, then decide central against delegated control for the crew's own twelve probes, as unscaffolded transfer). Rules that change the design above: a one-line plan is committed before the instrument reacts; the scenario card fades from choosing the measure to writing the whole card; the coach names actions, not answers; predictions only where derivable or counter-intuitive, never for argued cells; every check returns once more in the debrief; a five-criterion rubric. Exercise 1 corrections: the measure counts from the fans' last command (8 ticks with the warm spare, never an air gap); power read from the Studio's energy; assumptions stated (no controller state, fail-silent, queued connection, rail A or B). Studio: keep-newest already exists as a one-slot drop-oldest buffer; proposed and not yet approved: a stall at a set time that keeps waiting work, the longest gap between completions, a link failing at a set time, a crash of one component at a set time. Finding to verify: the scheduling policy may not act on jobs that reach an idle lane at the same instant. Time is about 90 minutes in two sittings.

## 23. Every line makes sense to the student at that moment (2026-12-21)

Tobias: "make sure all dialog and questions always make sense from the perspective of the student at every moment. Reason through the student's mental model at each point", and "It should always feel interesting, educational, insightful, and fun". These hold for every sentence a character says, every question, every coach task, card and feedback line, in every exercise.

**The student's ledger.** Each exercise keeps, as data beside its content, what the student knows at each moment: the terms they have met, the facts the crew has told them, the parts of the console they have seen, and what they have done so far. Every line and question names what it needs from that ledger and what it adds to it.

**Rules checked against the ledger**

1. A line uses no term, name, number or part of the screen the student has not met, unless that line introduces it.
2. A question can be answered from what the student has seen and been told by then. It is never a guess, and never a look-up of something just shown.
3. Nobody tells the student what they are about to find out themselves: not the cause before the diagnosis, not the design before the decision, not the flaw before Guard.
4. A crew member asks only what that person would ask, and answers in their own picture of the ship. Mara knows hardware and power, Malik timing and flying, Sophia the science and her data, the captain the people. A wrong idea a crew member holds fits what they can see from their post.
5. When the student could reasonably hold a different picture at that point, the line meets that picture: feedback starts from what the student probably thought and says where it breaks.
6. Every moment has an obvious next thing to do, and says why it matters to someone aboard.
7. Each step carries one thing worth finding out: a surprise, a consequence, or a number that settles an argument. A step with none is cut or merged.
8. Humour and warmth come from the characters, never at the student's expense, and never in feedback on a wrong answer.

**How it is checked**

- A test walks each exercise's content in order and fails when a line needs something the ledger does not yet hold (rules 1 to 3). It is run on exercise 1 first.
- Before an exercise is called done, one reader plays it as a student who knows only the ledger, and writes down at every line what they think is going on and what they expect next. Wherever that differs from what the line assumes, the line is changed. The walk is kept with the exercise.
- Tobias plays each exercise before the next one is recorded.

## 24. A guided adventure, not a guided worksheet (2026-12-21)

Tobias played exercise 1, said "I feel kinda lost here", asked for Kite as an assistant "explaining me what I'm seeing, what I should do and the background behind the concepts" with "decisions left open but handholding me", and named the model: "an educational game kinda like Historion, Physicus, Ten Hours Left" (Technicus). Shown the interaction approach below, he said: "I like the interaction approaches you described". This section replaces how the five steps look and feel. What is measured, counted, recorded and checked stays as built.

**What is taken from those games:** a problem met before it can be solved, acting on the world, and a reference to go to when stuck. **What is not copied:** learning that sits beside the game, so puzzles fall to trial and error, and open exploration, in which beginners get lost. The one action that is both the fun and the lesson is: change how the ship's software is built and watch the ship respond.

### Rules

1. **Places, not forms.** Each step is a place on the ship with a picture, a few things to act on and Kite beside the student. A card, a table or a form appears only as something in the ship: a panel, a notebook, a conversation.
2. **Act, then name.** The student does something, sees what happens, and only then Kite names the idea, in a sentence or two, with "I know this" and "Ask a follow-up". The handbook is the reference behind it.
3. **Hold the hand, leave the decision.** Kite explains the problem, the screen and the concept. The decisions that are the lesson stay the student's, and Kite says so when one comes up.
4. **At most about 40 words before the student acts,** and under 900 words on screen per exercise outside the handbook and follow-ups.
5. **One objective on screen at all times,** and "Where are we?" always answers in plain words.
6. **No hunting.** Every place lists what can be examined or operated, as real buttons in reading order, so it works by keyboard and screen reader. Nothing is hidden in a picture.
7. **The story's clock, never a real timer.**
8. **A prediction is a bet with a crew member,** not a quiz.
9. **The notebook writes itself.** What the student learns from the crew and from runs is added to a notebook in their own order. The scenario card, the quality sheet and the decision record are pages of it, and it prints as the study sheet. The student's own contributions are the parts that are the lesson.
10. **Each exercise ends with something found out about the star.**

### Exercise 1 as five places

| Place | The student | What stays theirs |
|---|---|---|
| Bridge (Listen) | Talks to Mara and the captain in short turns; clues go into the notebook | Sets the alarm on the life-support panel: after how many ticks without a command, counted from what. This is the response measure. |
| Engineering (Diagnose) | Mara bets the spare takes over; the student pulls rail A's breaker; the fans coast and stop | The bet is the prediction; naming what both controllers share is the diagnosis |
| Software bay (Design) | The design console, which is Architecture Studio in mission mode, comes back part by part with Kite | Where the second controller runs and how ready it is, after one line of plan said to Kite |
| Bridge again (Decide) | The captain asks why and what it costs; the student answers in a short conversation, choosing and citing their own numbers | The answer is the decision record |
| The drill (Guard) | Kite has patched it; Mara's drill passes; the student chooses which breaker to pull | Finding that the patch undid the decision |

### What stays and what changes

- **Stays:** exercise content as data, the measuring through the Studio, the quality table's computation, the quality sheet, the record's fields, Guard's logic, the ledger and its test, check-ins, decisions called in, Kite's guide data (what you see, what to do, the background, skip, follow-up), mission mode, the rubric.
- **Changes:** the step views. Each exercise supplies its places: a backdrop, the things to act on, and the panels. Panels are drawn as SVG with CSS, in both themes, and print as the notebook's pages.
- **Pictures:** exercise 1 reuses the opening film's pictures for the bridge, engineering and the software bay. New backdrops for later exercises are ASTRA's; this work writes the requests.
- **Order:** exercise 1 is rebuilt first and played by Tobias before exercises 2 to 5 change.
- **Recordings:** recording of new lines stops until the wording of the adventure version is approved, since most long lines are cut or reworded.

### Evidence behind the choices (editorial grades)

Learning is stronger when the content is the game's core mechanic than when it sits beside it (B). Guided discovery beats open discovery for beginners (A). Meeting a problem before the explanation helps understanding when the explanation follows promptly (B). Story detail that does not carry the content distracts (B). Choice with visible consequences, progress one can feel and characters one cares about sustain engagement (B to C). The 40-word and 900-word limits are planning numbers of ours.

### Settings the student makes with their own hands (2026-12-21)

Tobias, on the interaction approach: "Like setting thresholds myself etc". Wherever the lesson is a value or a position, the student sets it on something in the ship and the ship answers at once. Nothing of this kind is a multiple choice.

- **Listen:** the alarm on the life-support panel: how many ticks without a command, and counted from which moment. A setting that cannot be measured, or that counts from the wrong moment, is refused by the panel with the reason.
- **Design:** which rail the second controller is plugged into (dragged, or chosen from the list of rails by keyboard); how ready it is kept; and the heartbeat timeout on a dial, with the longest wait for a command redrawn as the dial moves.
- **Decide:** the student picks the numbers that go into the answer to the captain from their own runs.
- **Guard:** which breaker is pulled in the drill.

Rules: every dial, slider and switch has a keyboard equivalent, a visible value with its unit, and a text statement of what changed. A setting shows only consequences that are measured by the Studio run or counted from the design. Where the other side of a trade-off is not measured (what a timeout that is too short would cost, if the simulator has no measure for it), Kite says it is argued, not measured, and the instrument shows nothing for it.

### Kite's explanations have pictures (2026-12-21)

Tobias: "Kite's explanation can also include some nice visualizations like we do in the Video narrations". Each concept's background gets one short animated picture beside its two to four sentences, in the visual language of the SE Book's video narrations (the drafting-room blueprint and its vector kits, js/video-narration/ and js/song-video/).

- **What it shows:** the idea happening, on the ship's own example: a heartbeat passing between two controllers and the wait when it stops; one rail feeding both controllers and both going dark; the six parts of the scenario filling in from what the crew said; the same parts drawn once by where they run and once by who talks to whom. Not decoration: a picture that does not carry the idea is left out.
- **Where the book already draws it,** the picture reuses that drawing (the quality attribute scenario's parts, the styles), so the student recognises it in the narration, and "Watch the lesson" links there.
- **Pacing is the student's:** about 5 to 12 seconds, starts when the background opens, with replay and step controls; nothing else moves while it plays. With "Reduce motion" it is one settled still.
- **Words and picture together:** each label sits on the thing it names; the sentence beside it says what the picture shows as it shows it; no sentence is repeated as text inside the picture.
- **Accessible:** every picture has a text description that says what happens in it, both themes, readable sizes, and prints as its still in the notebook.
- **After the action:** like the words, a picture appears only after the student has seen the thing happen on the ship, and never shows the answer to a decision still open.

Evidence (editorial grades): words with a relevant picture teach better than words alone, and labels placed on what they name better than a legend (A, Mayer's multimedia and contiguity principles); learner-paced segments better than a continuous animation (B); decorative pictures and animation for its own sake hurt (B).

## 25. Exercise 1 in three phases: understand, criteria, design (2026-12-21)

This section replaces section 24's five places for exercise 1. Tobias played the five places and said: "I think the excercises are high extrinisic load and low intrinsic load. You're making students find some minor details ands then entering them in a multiple choice question. That's doesn't feel fun and it also doesn't feel like they are learning something. You need to seriously rethink this", and: "I mean the beginning of the exercise", "I didn't even get to the simulator". Then he set the structure: "Start with Kite explaining the architecture as is and the problem they are seeing, then have me talk to stakeholders to find the criteria by which I judge the fix. So we start in the editor (read-only) and simulator and then talk to stakeholders, then changeable editor in a scaffolded way".

### What was wrong

The Bridge and Engineering places asked for three facts from pre-written answers, copied into rows of options, then a quality picked from four words, a bet from three options, a loop part and a cause picked from four each. None is a design decision, and two places of it stood in front of the simulator, the only part where something is decided. The design part itself was thin as well: two rails by two readiness settings.

### What a student can do afterwards

1. Read two or three views of a small system and trace a failure through them.
2. Turn a stakeholder's concern into a criterion a run can fail, and check that criterion against a failure that is known.
3. Change allocation, redundancy and fault detection so the design meets the criteria, with evidence from runs.
4. Say what the chosen design gives up, in numbers.

Every step of the exercise serves one of these four. A step that serves none is cut.

### One screen

The exercise happens on one board, not in places: Architecture Studio in mission mode as the main stage, the air strip (the ship-level instrument) beside it, the criteria as gauges once they exist, Kite's column, and a crew member's small live portrait at the bottom left while they speak. A strip shows the three phases: Understand, Criteria, Design.

### Phase 1. Understand: the system as it is and the problem (about 3 minutes)

The editor is read-only. Kite explains by voice and points inside the diagram; almost nothing is written on screen. This is a worked example of reading views, kept active by the student running things and pointing.

1. **The loop.** Architecture view. Kite walks sensor, controller, fans in three short stops: what each box is, what each connection carries, who decides.
2. **Watch it work.** The student presses Run. Commands flow, the air strip stays healthy.
3. **How a failure is survived.** Availability view. Two controllers, one kept warm, and a watchdog that listens for the primary's heartbeat and wakes the spare. The student runs yesterday's drill (the primary's program stops) and watches the spare take over.
4. **Last night.** The student runs it: rail A fails, the fans coast and the air stops. Kite: in this view nothing explains it, the spare is right there.
5. **Where things run.** Deployment view. Before the replay, the student clicks the parts they expect to lose power when rail A fails (pointing into the diagram, not choosing among sentences). The replay shows which did. Kite names what they saw: one fault reached both copies, a single point of failure, and it was visible in only one of the views.

### Phase 2. Criteria: what the crew needs, as something a run can fail (about 3 minutes)

The criteria the student ends with are the gauges the design will be judged by. Rules that keep this from being a hunt for details:

- **Crew members speak about concerns, wishes and their own ideas, not about numbers to copy.** The captain: it must never happen again, with any single failure, either rail. Mara: an idea of her own (run both controllers all the time), and a hard limit she owns (the reserve gives life support 5 W).
- **A hard limit is pinned by the person who owns it.** Mara puts her 5 W on the board herself. The student transcribes nothing.
- **The student's work is the captain's wish:** "never again" cannot be tested. The student builds the criterion on the instruments: which failures the drill causes (the breakers), what is measured (the longest time the fans go without a command, bracketed on the air strip), and the limit, which they read off last night's run, where the fans coasted for ten ticks after their last command before the air stopped. Evidence comes from the system, not from a sentence to remember.
- **The check is a run, not a key.** "Try your criteria on last night's ship." If the ship as it was passes them, the student sees the contradiction: by these criteria last night was fine. A drill that only stops the primary's program, or a limit longer than the coast, fails this way.
- **An idea is not a criterion.** Mara's "run both" becomes a suggestion chip on the design board, to be tried in phase 3, where it turns out to break her own limit.
- A student asks by choosing among two or three questions of different kinds per person (what should I build, what must not happen again, how would we know), in any order. Asking for a solution gets an idea; asking for the need or the evidence gets what a criterion is made of. No question is a gate.

### Phase 3. Design: the editor opens up, one capability at a time (about 8 minutes)

The student's own gauges are always visible, and every change can be run at once. Each step unlocks one thing in the editor, Kite explains that part of the interface in two sentences when it appears, as the Studio's tours do, and then steps back. Hints come on request, in three strengths: a nudge, where to look, and show me.

1. **Move a part.** The Deployment view accepts dragging (and a keyboard equivalent). Task: no single rail may take both controllers.
2. **Who wakes the spare, and where does it run?** If the measured design space confirms it (see below), the first fix still fails because the watchdog lost power with the primary. The Availability view unlocks.
3. **How long to wait.** The heartbeat timeout unlocks, with a drill in which heartbeats arrive late. Too short wakes the spare while the primary runs; too long lets the air stop.
4. **How ready.** The choice between a warm spare and both deciding unlocks, with Mara's suggestion chip. Both deciding meets the captain's criterion and breaks Mara's limit.
5. **Free.** Any design that meets both criteria finishes the exercise. A stretch goal from the captain (a much shorter wait) cannot be met within Mara's limit; a student who tries it finds the trade-off and may take the numbers back to the two of them.

### Ending

Kite's debrief, spoken, with the pictures: what the student did, in architecture's words and their own numbers (single point of failure, passive against active redundancy, heartbeat and its timeout as a sensitivity point, the trade-off). The captain reacts in one line. The decision record is drafted from the student's design and runs; the student completes one sentence, what they gave up and why. Section 24's "Bridge again" and "The drill" are not part of exercise 1 for now; the patch returns later as a twist once the core is fun.

### Rules

- No question whose answer was on screen a moment before, and no question that only asks for a label.
- Every check is a run of the simulator on the student's own design or criteria.
- Kite explains by voice with a pointer; before the student acts there are at most 40 words to read.
- "I know this" skips any explanation; "Ask a follow-up", "Why?", the pictures and the three guide settings stay as built.
- A consequence is shown only if the simulator measures it. What phase 3's steps 2 and 3 can show is decided by measuring the design space first; if the simulator does not show an effect, the step is changed, not faked.
- Nothing tells the student what a later step lets them find out.
- Small screens: every action in the diagram has an equivalent outside it.

### What carries over, and what is cut

- **Carries over:** Studio mission mode and its simulator features; Kite's guide engine, voice, pace, pictures and follow-ups; the crew's small live portraits; the air strip; the breaker drills; the measuring.
- **Cut for exercise 1:** the five places, the alarm rows, the quality, loop-part and cause questions, the bet, the one-line plan, the captain's five questions, marking the patch's line. Most of Kite's recorded guide lines change again; new lines are text first and recorded when the wording is settled.

### Evidence behind the choices (editorial grades)

Novices learn more from guided discovery and worked examples that fade than from open discovery (A). Explaining the parts before the task that uses them lowers load (B, pre-training). Spoken words with a pointer beat written words beside a diagram (A, modality and signalling). Attempting a problem before the concept is named helps understanding when the naming follows promptly (B). Feedback that comes from the consequences of the learner's own work is used more than a verdict (B to C). The phase lengths are planning numbers of ours.

### Measured on the simulator, and what it changes (2026-12-21)

All 168 designs were measured against the drills (docs/stargazer-dead-air-design-space.md; model in js/voidbound/exercises/dead-air-board-design.mjs, drills and measuring in dead-air-board-measure.mjs). A design is written primary, spare, watchdog by rail.

**What is real**
- **Where the watchdog runs matters.** A,B,A under a failure of rail A: 24 ticks without a command and no takeover, because the watchdog lost power with the primary. With the watchdog on rail B: 8 ticks, with a takeover.
- **Too long a timeout fails:** 7 or 8 ticks give 12 ticks without a command.
- **Too short a timeout fails, but only under the right drill.** When the data link between the two rail computers stalls for 4 ticks, as after a jump, a timeout of 4 or less is a wrong suspicion: the spare takes over although nothing failed, and the old primary is stopped. The air keeps moving (6 ticks without a command). The cost shows at the next real failure: the ship has used up its spare, so a rail B failure then gives 24 ticks. With a timeout of 5 or 6 there is no wrong suspicion and the same failure gives 2 ticks.
- **Both deciding** gets the wait to 2 ticks and draws 6 W, over Mara's 5 W. **4 ticks or less is impossible within 5 W**: the best warm spare waits 6.

**What is not real, and is not shown:** two controllers commanding the fans at once (the Studio stops the suspected primary first), and a cold spare that saves power.

**Decisions that follow**
1. **The jump is the scenario's environment.** The student's criterion gets a third part, the conditions: a calm ship, or just after a jump, when heartbeats between the rail computers arrive up to 4 ticks late. Last night was just after a jump. The drill "after a jump, then a rail fails" is what makes the timeout matter on both sides, and the window that passes is 5 to 6 ticks.
2. **Mara pins a second hard limit:** nothing more runs on the reserve battery's controller, which is rated for the sensor and the fans only. Without it a watchdog there sidesteps the late heartbeats, because the model stalls only the link between the rail computers. The limit is hers, shown on the board on that host with her reason.
3. **Phase 3's steps, revised:**
   - **Survive either rail.** The Deployment view accepts moving the two controllers and the watchdog between the two rail computers. A student who moves only the spare meets the 24 ticks and finds out who has to stay awake; a student who moves the watchdog too is offered the run they avoided, as a contrast. Nothing is locked to force the failure.
   - **After a jump.** Malik says the ship jumps again within the hour and shows the stalled link in last night's log. The student adds the condition to their own criterion. The timeout becomes visible and changeable.
   - **How ready.** The choice between a warm spare and both deciding becomes visible, with Mara's suggestion as a chip.
   - **Done, and the stretch.** Designs that meet everything: the two controllers on different rails, the watchdog on the spare's rail, a warm spare, a timeout of 5 or 6. The captain's wish for 4 ticks or less cannot be met within 5 W; a student who tries takes both numbers back to him and to Mara and recommends one.
4. **The captain signs the criterion off.** Besides the run on last night's ship, the student shows him the criterion and he reads it back against his concern: a drill that leaves out rail B gets "and if the other rail goes?".

## 26. The board as a ship console, and Kite's presence (2026-12-22)

**Tobias's words.** After playing exercise 1 on the board: "I love where it is at today already." He loved Historion, Physicus and Technicus as a child and wants one element of them here: "Having some of the UI feel like real ship signals / indicators / real ship computers rather than just a web UI." The editor "always stays as a real editor window but might be shown inside a 'computer frame' that is surrounded by indicators from the real ship". "Contextual atmosphere of the scene is welcome as well." "I want this to not feel like just changing things in a homework but like a real game with the look and feel of a spaceship." Then, scoping it: "if we just make the UI look a bit more like a ship console and give Kite a bit more personality visually I think this could work out quite well."

**Approaches.** (A) Skin only: the same board drawn as hardware; quick, nothing on it alive. (B) Ship instruments: what the student already uses becomes ship instruments driven by the simulation. (C) A painted room to look around in; most game-like, but it brings back walking and searching, which section 25 removed. Tobias chose B. This section is its first, modest step: the look, a few live signals and Kite's face. Sound, and a push-in from the bridge picture to the console, wait for his word.

**Goals.** The exercise reads as work at a console of the Stargazer. The three phases, the activities and Kite's words do not change. The editor stays Architecture Studio, as large as today or larger. Everything a press produces is in view.

**Not wanted.** Readouts that show nothing real. Decoration that has to be read. Motion or blinking while the student reads. A smaller editor. Colour as the only carrier of a state.

**The console** (in the bridge picture's language: dark alloy panels, cyan screens, amber keys; the game's one dark palette in both site themes, the light palette in print):

- **Top rail** (today's mission bar): the way back to the bridge, the exercise's plate, the handbook, the quality sheet, music and settings, as console keys.
- **Signal strip** (today's phases row): the three phases as stage lamps (done, now, next, each also in words), then the ship's signals, then the terminal's view keys.
- **Terminal**: Architecture Studio in a screen frame with a small plate. Nothing inside the Studio changes.
- **Deck** (today's bench): each instrument a panel with an engraved title, named as Kite already names it: the air strip, your criterion (the table of needles under the diagram), Mara's pins, and the comms screen while someone talks.
- **Kite's display** (today's column), with the controls under his words as now.

**Signals show real state only.** Five: cabin air, fans, rail A, rail B, reserve battery.
- Cabin air tells the story: "Reserve air" until the finished design passes every drill and both of Mara's pins, then "Moving"; during a replay "Stopped" while the air stands still.
- Fans: driven, coasting, stopped. Rails and battery: power, no power.
- At rest the signals show the ship as it is. During a replay they follow the strip's cursor, from the same run data as the strip.
- A signal appears when Kite's existing words first name its thing: the fans with the first run, the two rails at "one of the ship's two power rails, rail A, failed", the reserve battery at the Deployment stop. No new line is needed.
- A lamp is a shape, a label and its state in words. Nothing blinks faster than twice a second, and nothing moves outside a replay.

**Kite has a face of his own.** An emblem on his display: a kite shape with two eyes, in his gold, drawn simply (the asset-creator skill applies). It has four faces: idle, working (while a run is measured), pleased (a run passes) and concerned (a drill is over the limit). While his voice plays, a voice mark shows beside whatever face he has, and a run's pleased or concerned face holds until a few seconds after his last word. His words sit in a panel attached to it. The emblem is decorative for assistive technology; the words carry everything. Under reduced motion it changes state without animating.

**Atmosphere, lightly.** The console's edge light is amber while the crew is on reserve air and turns to the normal cool light when the finished design passes. A drill over the limit tints the air strip's panel edge for that replay. No flashing.

**Layout.** Kite's vocabulary stays (air strip, the table under the diagram, needle, pin, dial and switch under his words), so no line changes and recordings stay valid. Flaws to remove in the same pass: a table heading breaks inside a word in phase 3; with two conditions Mara's pins drop out of view at 1360 by 860; after a move the diagram is not refitted and can be cut off; at a 720 px tall window text is cut off and the Deployment view is small. The bench grows with its content and never cuts text (done 2026-12-22).

**Calls I made, not Tobias's.** Which five signals; that they appear one by one; that nothing moves outside a replay; the kite emblem with eyes; no sound and no push-in in this step.

**For exercises 2 to 5.** The console's styles are tokens in one stylesheet and the signal strip is a small module fed with data, so each exercise can name its own signals when it moves to the board.


## 27. Replies follow the run (2026-12-22)

Kite's reply to a run in exercise 1 depended on the step the student was in, so a run that failed after the step had moved on could be answered as if it had passed ("Still a warm spare: 12 ticks"), and the stretch told a design waiting 24 ticks that it "meets his four ticks".

- **A failing run gets the lesson for what failed, in any step and in the stretch**, then the student edits: a warm spare by its shape (one rail, the spare alone moved, the watchdog alone moved, otherwise the either-rail line), the timeout by its side (too long, too short, untouched), and both deciding with both controllers on one rail computer by "with rail A down … look at what else ran on that rail's computer". Only a passing run's reply depends on the step. Hints follow the same rule. In the stretch a warm spare's false alarm keeps its own line; "meets his four ticks" is said only of a run that passes the criterion at four ticks or less; the recommendation is offered once both numbers exist (both deciding within four ticks, a warm spare that passes).
- **"Shorter … longer … sits between"** is said once, with the first pass after the student has run both sides; the invitation to try a longer timeout is not made to a student who already ran one.
- **"Keep the warm spare" and "Finish" stand for the design last run, and only if it passed.** A design changed since the run gets "You changed the design since the last run" and the run control comes back.
- **Every number is whole.** A wait is counted as the air strip draws it: from the tick the last command reached the fans to the tick the next one did; the needle, the verdict, the strip and Kite's words read that one number. Watts are rounded to whole watts. One tick is "1 tick".
- **Kite says his replies in phases 2 and 3** with the one voice of his column: his lines only, whole or not at all, after the replay of the run they answer, never on a board restored from a save. The guess comparison of phase 1 names parts in the pointing task's order and is spoken sentence by sentence where the whole wording has no recording; three or more parts that kept their power are no longer listed.
- **Phase 2 keeps the diagram large while the student selects in it:** the strip is slim until the measuring task.

A design that passes with both deciding but waits more than four ticks just after a jump (the watchdog on the primary's rail, a timeout of 2 or 4) has no stretch line yet; its needles answer alone until one is written.

## 28. Instrument pages on short screens (2026-12-22)

On a short laptop screen the deck took a third of the window and the diagram became hard to read (Deployment, fitted: 41 % at "what can fail" and 31 % at the measuring task at 1280 by 720). Tobias chose instrument pages: on a short window the deck shows one instrument at a time, like the pages of a ship's console, and nothing scrolls out of sight.

- **When.** The window is less than 840 px high and wider than 40em (`PAGED` in `js/voidbound/board-deck.mjs`, the same query in `css/voidbound-board.css` and `css/voidbound-console.css`). The board follows the window while the student plays, without losing anything. A taller window, or a phone's single column, shows every instrument as before.
- **Keys.** A row of keys over one page, in the order Criterion, Air strip, Mara's pins, Comms (while someone talks); an instrument not met yet has no key, and with one instrument (phase 1) there is no row. Each key is a button in the group "Instruments", pressed while its page shows, and says its instrument's state after its name: Criterion "not set", "not run", "all within" or "N over"; Air strip "no run yet", "air kept moving" or "air stopped" (the replay shown); Mara's pins "not measured", "hold" or "N over"; Comms the short name of whoever speaks ("Captain", "Mara"). A key whose instrument changed out of sight (its words, or another run on the strip) has an amber edge and the hidden word "changed" until its page opens. No arrow keys, no shortcut.
- **The board turns the page** so that what Kite says is in front: a replay shows the strip; a run's result the worst news (a drill over the limit: Criterion; else a pin over: Mara's pins; else Criterion), and the replay of its worst drill then plays on the strip without turning the page (its key is marked); a conversation shows Comms and, when it closes, the page from before; an instrument met for the first time shows its page; a line of Kite's, a task or a hint that names an instrument shows that instrument. Which instrument a line names is data on the line (`deck: 'criterion' | 'air' | 'pins'` in `dead-air-board-script.mjs` and on phase 1's stops), and `scripts/tests/stargazer-dead-air-deck.test.js` fails when a line names one (needle, table, criterion, strip, timeline, on duty, pin) without it. While a conversation lasts it stays in front: what the board would show meanwhile (Mara's pins appearing as she pins them) is the page that comes back when it closes. The student's own choice stays until the next of these events. Turning a page never moves focus, except from a control on a page being hidden, which goes to that page's key.
- **Height.** The deck is 10em high in phases 2 and 3, keys included, sized for the tallest page: the criterion with two conditions and four failures, each needle's words on one line. To fit, the criterion's headings are one row on these pages ("Rail A fails", "Primary stops"; the groups "Power fails" and "Program stops" are still read), a page's engraved title is read rather than drawn (its key names it), the strip's tick control sits on its title's line, and a conversation puts the speaker's name beside the words. In phase 1 the deck is as tall as the strip, and the strip's sentence is said and kept in "The run tick by tick", as in its other layouts. On these windows the rail and the signal strip keep closer, so each stays one line (the rail from 1240 px wide).
- **Hidden pages** are `hidden`, out of the accessibility tree and the tab order. A page that would still not fit (a larger text size, the run table opened) scrolls on its own. Print shows every instrument, with no keys, in the light palette. The page that shows is not saved.

Measured (Deployment fitted, phase 2 at "what can fail" / the measuring task, phase 3 as found / with both conditions): 1280 by 720, 77 / 77 and 77 / 90 %; 1536 by 730, 79 / 79 and 79 / 100 %; phase 1's Architecture and Availability at 1280 by 720, 70 and 70 %. At 1360 by 860 the board is unchanged.

**Calls I made, not Tobias's.** The run's own replay does not turn the page away from its result; a conversation keeps the front while an instrument appears; a phone-width window keeps its one scrolling column; the criterion's one-row headings and the hidden panel titles on short windows; the tighter rail and signal strip.

## 29. Review fixes without new recorded wording, round A (2026-12-23)

From the three reviews of exercise 1 (`tmp/stargazer-exercise-1-review/`), the first nine items of the list that needs no new line of Kite's. No line of Kite's changed.

- **The editor allows only what a run can judge.** In every phase the Studio's mission gives the computers, the cables between them and how each kind of part works (`STRUCTURE_GIVEN` in `dead-air-board-parts.mjs`); it shows two fields of given parts, a warm spare's computer and the watchdog's timeout (`show.fields`). A new, renamed or deleted computer and a removed rule are refused with the Studio's sentence. Phase 1's runs are made by the Studio's engine in the page, so the frame's design never takes a drill's outages. A design the judge still cannot run gets "This design can't be run: {the Studio's sentence} Press Undo …" in Kite's status note, and the criterion's needles go back to "not run yet".
- **The strip's sentence names each fault with its own tick.** A run's facts carry the drill's faults in order (`faults`); a drill with two says both ("The data cable between the rail computers stalls from tick 10 to tick 14, then the rail B computer loses power at tick 20.").
- **The decision record and a debrief picture can be opened again** after "Back to the diagram" (a key under Kite's words). The typed sentence is saved as a draft; the debrief's place is saved, so a return from the bridge comes back to the stop or the record the student left.
- **The warm spare is dragged like the other parts** (the Studio moves it with `fields.replica`); "(move it here)" is gone. Its card is taller as a movable part (130 in `RAIL_CARDS`), and the parts stand 4 apart, so Deployment keeps its zoom.
- **"Whole diagram"** sits in the stage's bottom corner (the phases' row has no room beside the view keys at 1360 px). Every view key and Undo fits the diagram; a pending refit gives way to the student's own wheel or drag.
- **After a drag the board is whole at once:** the computers are laid out again and fitted, Move a part shows where each part runs now, one Undo takes the drag back with its tidying, and a refusal by the Studio is said in Kite's status note (read from the Studio's own notice, `watchRefusals`).
- **A click in the diagram only adds** to the guess or the criterion; a second one says that a part is taken out in the list. Every pick has a tag on the stage, drawn as Mara's pins are (`board-stage-tags.mjs`, which Mara's pins now use too); her tags read "Mara: 5 W together".
- **The Studio's ways out** (a card's corner icon, the context menu) are hidden in the frame, and the tactic's row and a line's labels let presses fall through. A view the board does not offer gives way to the diagram at Kite's next stop.
- **The limit, counted one way.** A wait is counted from the square of the last command to the square of the next (section 27), and the strip draws a long wait as coasting from the tick after the command, so last night shows ten coasting squares, the ten ticks Kite says the fans coast. The limit a mark sets is the marked square's number counted from the last command: the last moving square sets 10. While marking, the squares after the last command are numbered, the cursor (pointer or keys) says "Limit: N ticks" before the press, the mark is white with its number, and "Mark the limit again" brings last night's run back with the task's instruction.
- Opening a view gives focus back only when the Studio took it, so a student's press that lands in the meantime is never lost.

## 30. Review fixes without new recorded wording, round A, items 10 to 21 (2026-12-23)

The rest of section 29's list. No line of Kite's changed.

- **Who was on duty** (phase 3, from Kite's "The run now draws a timeline of who was on duty" on): one row per controller, "Primary on duty" and "Spare on duty" (`dutyRows` in `board-model.mjs`), so both deciding shows both serving; the primary violet, the spare green with stripes, not the air row's cyan and gold. Over the rows the drill's events are labelled at their ticks ("Link stalls", "Rail B computer fails", "Warm spare takes over"; `stripEvents`), each on the first line where it covers no other label and its mark crosses no words; under them every tenth tick is numbered. The key opens the first time the rows show. While a line of Kite's names the strip (`deck: 'air'`), the bench says so (`data-named`, `board-deck-view.mjs` `name`) and on a tall window the strip takes the deck's full width: 12 px a tick at 1360 by 860 instead of 3. On instrument pages a page that does not fit now scrolls inside its page (it was cut off), and a duty replay scrolls its rows into view.
- **"The run tick by tick"** opens under the strip's sentence (on the title's line in the slim layouts, where the sentence is inside it) in a box about ten rows high with its own scroll; from the press that opens it the deck keeps its height and scrolls, so the stage keeps its size.
- **After a reload or a return from the bridge** the strip shows the last run again, drawn at once: phase 1 and 2 from the saved runs, phase 3 the worst drill of the last run; the needles come back (phase 2 from the tried criterion, phase 3 from the last run's record), and Mara's pins are on the deck and the stage from the moment she pins them.
- **Malik's log** comes with Kite's "Add 'just after a jump' … first" when the student runs before asking for it, and stays open-able from the note under "Just after a jump" in the criterion ("the rail link stalls 4 ticks", named "Malik's log" for a screen reader).
- **The captain's wish is not a gate:** Finish (with the finished design), Undo and the hint key stay. His four ticks are a white mark of their own on each needle, named in the criterion's sentence; the needles keep "within 10".
- **The ending's numbers:** the captain's answer takes the both-deciding run that met his wish, Mara's idea chip and the debrief the quickest both-deciding run that met the criterion (`ideaRun`), whichever came first or last.
- **Kite's explanations come back with one press:** "Explain again" in his header while he explains less; the offer says so; "How much I say" under his words sets the guide as the game menu does.
- **How to play** for a board exercise names its three phases and Kite's column; the other exercises keep their five steps.
- **Focus moves with the act:** to the first reply as a talk opens and after each turn, back to Kite when it closes; the strip's tick control keeps focus through bracketing and marking (at rest between them); Kite's reply takes it after "Try it" and after a run. "Skip to the instruments" ends Kite's column and "Back to Kite" heads the deck. The stage is the region "Design terminal", and the Studio's frame is described by where each part runs (`deploymentSentence`), kept in step with the design. Kite's reply to a part pressed in the list is a status message; the record's field is marked invalid with its reason.
- **The debrief's pictures** match Kite's words (`debriefPicture`): redundancy at the passive and active stop only, none at independence, the three views and what was measured, and at the scenario the student's own criterion table.
- **Small ones:** "Hear again" heads Kite's panel in every phase; Undo with nothing to undo shows as unavailable (it follows the Studio's own undo history) and says "Nothing to undo yet."; Mara's tags read "5 W together" (section 29).

Not done in this round: folding the loop's layout for Architecture and Availability (item 19), and the top rail that still wraps at 1360 px when a signal shows its state word (reserving the words' room makes the rail two lines at rest at 1360 and 1280 px, which costs the stage 36 to 45 px; it needs a choice of what the rail gives up).

## 31. The approved wording, and the captain's wish as phase 3's third step (2026-12-23)

Tobias approved the reworded lines of `docs/stargazer-exercise-1-reworded-lines.md` ("Yes, apply them"). Their "New" texts are in the game as written; this section records what the wording needed beyond the words.

- **Phase 1.** Who is on duty shows from yesterday's drill on: the drill, the jump and the replay of the pointing task draw one row per controller (the stop's act carries `duty`), and every replay of phase 3 does too, so Kite's "the row under the air shows who is on duty" is true and phase 3's "The duty row has the answer" needs no introduction. The sensor stop is two stops at the sensor; the milliseconds sentence is a stop of its own at the watchdog's box (with the watchdog's stop it would pass 40 words); "why 8 ticks" is a stop after the drill, its numbers the design's (`HEARTBEAT.timeoutMs`, `STARTUP_TICKS`). The pointing task's key reads "Commit my answer".
- **Phase 2.** Without rail A among the faults and with a drill over the limit, the try on last night's ship says it fails elsewhere, with that drill's wait. A reply over 40 words is shown in pages with "Go on" (the try's reply, phase 3's blocks and the debrief's stops; `inPages`). After both talks, four cards of what the crew said are sorted into Need, Limit and Idea by their keys; a wrong group gets the line of the right one and the card stays.
- **The third step** replaces "how ready" and the optional stretch. The pass with the jump's condition gets its lines, then "Go on": the margin (only when the longest wait is the limit) and the captain's wish; then "Go on": his gauge, a white mark at 4 ticks on each needle (the needles keep "within 10"), and the readiness switch. Every run is a run of the criterion and is read against his four ticks: a warm spare that passes says why it cannot reach them (the first time in the step), then "try Mara's idea too" until both deciding was tried, then "back to the warm spare"; a warm spare whose shorter timeout breaks the criterion just after a jump keeps its own line; both deciding within four ticks gets its price, Mara's reaction (the first time), then "Go on", her sixth watt from the drive's charger and the recommendation; both deciding over four ticks names the jump. The recommendation is offered once both numbers exist (a warm spare that passed with the jump's condition, the opening pass included, and both deciding within four ticks) and stays offered under every later edit. The crew answers with those qualifying runs' numbers (the last qualifying warm spare, the quickest both deciding within four ticks); the finished design is that run's, and the board puts it back. Recommending both deciding moves Mara's power pin to "at most 6 W, moved from 5 W" (`limitsFor`), which holds from then on. Finish comes only after the recommendation; Undo stays throughout, the hint key until the recommendation (it points at Mara's idea until it met the wish, then at the recommendation in st-bring's words).
- **Old saves** (`migratedHistory`, `migratedDesign`): a run against his four ticks becomes a run of the criterion, keeping the warm spare or opening the wish becomes the reveal, an old recommendation is asked again, saved blocks with lines or acts that are gone are dropped and the reply is said again, and a debrief opened without a recommendation goes back to the step unless the game was finished.
- **Predictions.** Before the first run of each step Kite asks which needle the student expects over the limit; the keys are the criterion's cells, "None" and "Skip"; the run's reply then starts with "As you expected." or "Not the one you expected." (saved as a `predicted` event).
- **The debrief** says passive and active redundancy from the side the student recommended, and the trade-off with their choice; independence beyond power is its own page after the watchdog's. It ends with two questions away from the ship, three answers each in a random order, each with feedback, never graded.
- **The decision record** names the choice and what the other measured design would have given ("Given up"), the single-fault assumption, what is not covered and when to decide again; for both deciding, its own decision and pin lines. Once saved, it shows a model sentence written from the measured numbers beside the student's, and three questions to check theirs against; Finish then closes it.

**Calls I made, not Tobias's.** Lines that the 25-word rule would forbid as one line are said as two at their sentence break, words unchanged: transfer-1's question (30 words) and d-active-passive (27). The milliseconds sentence and "why 8 ticks" are stops of their own; d-independence-software follows the watchdog's line rather than d-independence directly, so "That includes whoever wakes it" still follows the line it refers to. The hint over Mara's watts (h3-over-power) is unreachable now and kept as a fallback. rec-considered is replaced by the record's "Chosen … Given up" line.

## 32. Three layout fixes on Dead Air's board (2026-12-23)

No line of Kite's or the crew's changed.

- **The deck in phase 3 is slim again at rest.** Who was on duty folds into one line under the air row, "On duty: primary 0–9; spare 15–59" (each controller that served, with the ticks it served; `dutySummary` in `board-model.mjs`), and that line is the key that opens the rows (a disclosure, ▸ and ▾ as the strip's "Key"). The duty rows, their event labels and their key show at full size, the strip over the deck's whole width, while a line of Kite's names the strip (`deck: 'air'`, `setNamed` in `board-air.mjs`, fed by `board-deck-view.mjs`) and while the student has opened them; a student who folds them keeps them folded until Kite's next line that names the strip, which opens them again, so "who was on duty when … failed?" always finds them open. The strip's head keeps its disclosures at a 24 px target without the game's taller padding. At 1360 by 860 with both conditions and four failures the deck is 15.8 em (it was 21.7).
- **Architecture and Availability as large as straight lines allow.** The Studio draws a line straight or with one bend only when its target stands at least 42 px right of its source, so the chain sensor, controller, fans, cabin needs four columns; a fold into three columns needs a line that runs round its own card (the reading into the primary), which the layout rules forbid. The loop now stands in its four columns 45 px apart, with the watchdog's connector under the fans and the watchdog under the cabin air, searched by a script over the Studio's own routing. Fitted zoom, before → after, phase 1 Architecture / Availability, phase 3 as found Architecture / Availability, both deciding Architecture / Availability: at 1360 by 860, 76 / 76, 76 / 76, 73 / 62 → 82 / 81, 82 / 81, 82 / 69; at 1280 by 720, 70 / 70, 70 / 70, 67 / 57 → 75 / 73, 75 / 73, 75 / 64. Both deciding in Availability is fitted by height (two controllers stacked) and keeps its one crossing of a heartbeat and a command line.
- **The top rail stays one line from 1280 px wide**, with all five signals in their longest words, so the board never moves when a signal changes. The rail gives up: "Exercise 1:" on screen (it is still read as part of the heading), "No power" and "Power" for "Off" and "On", "Reserve battery" for "Battery", and some space between its keys and signals. Narrower than 1280 px the signals take a line of their own, at rest too.

**Calls I made, not Tobias's.** The summary line as the rows' key; folding by the student lasting until Kite's next naming; "Off"/"On" and "Battery"; the four-column layout instead of a fold with a line round its own card (that fold measured 93 % at 1360 by 860 and 84 % at 1280 by 720 for Architecture, in the search's model).

## 33. The film's timing: the failure happened in the jump, not last night (2026-12-23)

The opening film has the ship jump, arrive, and lose its fans minutes later ("The jump tripped a breaker"); Mara tested the backup the day before. Dead Air said "last night" throughout. Tobias decided the film is right. Every line, key, title, label, note and record text of the exercise now uses three terms: **the jump** for the failure as an event ("In the jump it was rail A."), **the ship as it was** for the design when it failed ("Try it on the ship as it was"), and **the jump's run** and **the jump's strip** for its run on the air strip. Malik's log begins "The log: right after the jump". "Yesterday's drill" stays: it was the crew's test the day before. Every changed line, with its old and new words, is in `docs/stargazer-exercise-1-reworded-lines.md` section 11; four were reworded beyond the substitution (the captain's opening, `sc-catches-2`, `sc-too-long` for its 25 words, and the first design step's `h1-one-rail` nudge, which may not say "jump" before that step's condition is opened), and one shortened for 25 words (`cap-a-know` drops "Then"). The bracket note now reads "The jump’s strip has a longer one."

The debrief for a student who finished with both deciding no longer speaks of the timeout as theirs: `d-sensitivity-chosen` and `d-sensitivity-chosen-argued` are not said, and `d-sensitivity`, `d-sensitivity-alone` and `d-sensitivity-long-argued` are replaced by variants that say they are about a warm spare (`script.phase3.debriefActive`, applied by `debriefFor` in `dead-air-board-phases.mjs`). `transfer-2-a` says "like a watchdog during a stall", true in either ending. The ledger gains the path `early-timeout-warm` (the early-timeout student recommending the warm spare), so the warm-spare ending's argued lines are still walked.

`scripts/tests/stargazer-dead-air-film-timing.test.js` fails while any string the board shows or says contains "last night": the script's lines, the board's beats and answers, and every string literal of `js/voidbound/board-*.mjs` and `js/voidbound/exercises/dead-air-board*.mjs`.

## 34. Moving freely between the phases, and the ship look (2026-12-23)

Tobias: "I also want to freely navigate between Understand Criteria and Design." And on the look, choosing from five sketches: the machined console as the base, the ship's blueprint behind the diagram "when appropriate (e.g., deployment diagram)", and "a small 'bridge front view' in the bottom right corner". Then, on the order of the two: "Overall: prioritize usability of important software-architecture features and pedagogical-advisor interactions. Then afterwards look and feel is the next priority." So nothing of the look may take room, contrast or attention from the diagram, the needles, the pins or Kite's words.

**Moving** (`js/voidbound/board-navigation.mjs`, pure; the board state gains `place`).

- **The three phase keys open their phase**, at any time. Each says how far it is: done, now, next, or skipped (unfinished, with a later phase visited); the one on screen carries `aria-current="step"`. Every phase remembers its own place.
- **Back and Next** re-read the stops already seen in a phase. `done` only grows, so going back undoes nothing. A stop re-read is shown, not said ("Hear again" says it), with the run its words are about on the strip; its act shows what the student did (the guess stands and its replay can be seen again; the criterion's earlier stops are read only).
- **Another phase on screen mounts the board again** from the saved state (`remount`), so phases 1 and 2 never show the later design, and Design comes back with the design as it stood, run or not (`design.standing`, saved at every change; before, only the design last run came back).
- **Going ahead** fills in the crew's criterion (`CREW_CRITERION`: rail A, rail B and the primary's program on a calm ship, 10 ticks). A status note in Kite's column says so, the table is titled "The crew's criterion", and the decision record says "The crew's criterion: …".
- **Changing a signed-off criterion** happens at Criteria's last stop ("Change my criterion", "Keep my criterion as it was"). Design keeps the old one until the captain has read the new one; then, if the design has runs, the board says what it costs and asks. The runs stay in the history as what happened, but measure nothing any more (`criterion-changed`): the needles read "not run yet", and both designs are measured again before a recommendation, so the record never quotes a number the current criterion did not give. The design, the step and the drafted sentence stay. A criterion that tests the same thing costs nothing.
- **The names of the phases and every text above** are one table, `dead-air-board-words.mjs`, so a rename is one edit.
- **The ledger** has a path for a student who goes straight to Design (`SKIPPING_PATHS`). It finds six recorded lines that need a skipped phase (`SKIPPING_BREAKS`); the test fails when another joins them.

**The ship look** (`board-ship-look.mjs`, `css/voidbound-ship-look.css`; `?look=plain` leaves it out, nothing is stored).

- **Materials.** The plating is the ship's own `alloy.webp`, toned to the bridge painting's bronze (`assets/voidbound/console/bronze-plate.webp`). Screens are let into it; keys are moulded, the view and deck keys with a lamp along the edge; the step's one key is lit from behind.
- **The airflow gauge** follows the strip's squares: full while driven, falling through the coasting ticks, none when stopped, with the word beside it. It stands at the strip in phase 1; in every phase a small one takes the place of the fans' lamp in the rail, beside "Driven", "Coasting" or "Stopped".
- **The blueprint** lies inside the Studio's viewport, first in it, and takes the camera from the same custom properties as the diagram, so the two cannot part. In Deployment the computers now stand as in the ship, rail A to port, the reserve in the core, rail B to starboard; the row's width and its three cables are those of before. A rail without power is dashed, its breaker open, its label says "off".
- **The bridge's view** shows the film's own window. It takes only free room (whole, a low strip, or none), can be paused, stands still under the still setting and reduced motion, and also during a replay, so that nothing moves beside the strip while a student reads a run.

**Calls I made, not Tobias's.** "Back" beside "Hear again" at the head of Kite's words, so neither moves; asking about a changed criterion when it is signed off rather than when it is opened; both numbers measured again after a change; no change of the criterion once the record is saved; the star holding still during a replay; the fans' lamp as a gauge; the new order of the computers also with `?look=plain`.

## 35. The ship look in blue and gold (2026-12-23)

Tobias, looking at the bronze console: "can you change the color scheme to blue and gold?" and "I don't like the brown". The look keeps its form and changes its colours. Blue steel is the ship: the plating (`assets/voidbound/console/blue-plate.webp`, the ship's own `alloy.webp` toned blue, its seams gold), the keys, the monitor. Gold is what the eye should find: the frame and its light strip, the plates' names, the lamps' rings, and the one key a step asks for. Sky blue is the second light: what is chosen or done. No brown is left, also where the plain board has some (Mara's tags, a chosen part, Kite's spar), and the board uses one gold while the look is on. Every colour of the look is named in one palette at the top of `css/voidbound-ship-look.css`.

Then, about the monitor at the foot of Kite's column: "make this also include the bridge frame not just the window view". It now shows the film's whole bridge (`retina/bridge.webp`, the picture the bridge screen shows): the window's frame, the consoles and the captain's chair, with the star dimming through the film's own two layers. The painting keeps its own colours, the ones the bridge has everywhere else in the game.

The blueprint's rail labels take the better of their two places: beside the computers, or under them only where there is more of the room a label needs, so the label of a rail that goes off in a replay is never cut off under a tall computer.

"this is where the back to bridge button should be", "but keep the other button", "and when the bridge view doesn't fit make the container scrollable". So "Back to bridge" stands on the monitor as well as in the top rail, and the monitor is always there, whole, at the end of Kite's column: at its foot while there is room, else after everything else, and the column scrolls. The star counts only while the monitor is in view.

**The diagram** ("this needs a bit of visual polish", "I mean some nice styles"): `css/voidbound-diagram.css` paints the Studio's cards, ports and lines in the console's blue steel and gold. It is loaded into the board's frame only, with the look (`dressFrame`), and before the stage shows; the Studio and its stylesheets are untouched. It changes no size, so layout, routes and zoom are those of before, and UML's marks keep their meaning (the underlined instance, the guillemets, the open arrowhead of a queued message, a device's box). In Availability the slots of ports that view does not name are gone, their handles stay.

## 36. Whoever talks stands beside the diagram (2026-12-23)

Tobias, on the small portrait on the deck: "talking to people should be MUCH larger view of their face. Add this like a hologram overlay maybe? Find a good approach for this". On the first version, which stood over the stage and darkened it: "When Mara talks about the architecture I'd still like to see it so maybe keep the diagrams in view".

- **Where.** In the place of Kite's column, which waits out of sight until the conversation is over (`board-crew.mjs`, `css/voidbound-board.css`). The picture fills the column from the name to its foot and stands out over the stage's edge as far as the diagram leaves room; the words and the replies lie over its foot, as under a film, and always begin under the chin. At 1360 by 860 it is 430 px wide and 700 px tall, on a large window more. No computer and none of Mara's tags is ever under it.
- **The diagram stays lit, in full size and in use.** Mara's limits land on the computers she speaks of while she says them, and on the deck; the student can press the other views and "Whole diagram" meanwhile. The captain reads the criterion with its table in view.
- **After the captain's reading** a "Go on" ends the conversation, and Kite says what follows in the column that is back. Before, Kite spoke while the captain was still on screen.
- **How.** The live portrait of the crew interviews, square as it was painted. Its dark parts let what is behind through (`mix-blend-mode: screen`), its light leans to blue, its edges fade, fine still lines lie over it. One ground lies under all of the face, on the column and beyond its edge, so the column's edge does not cut through it. It takes no press. It is projected once as it opens; nothing else moves, and nothing at all under the still setting or reduced motion.
- **The deck** has no Comms page any more (section 28): a conversation is no instrument, and on a short window Mara's pins now come to the front as she pins them.
- **On a phone** the conversation takes Kite's place under the deck, the face first at the column's width, then the words; the page scrolls to it.
- **The bow's mark** of the blueprint is left out where there is no room for it beside the computers; it was cut off there. The labels' port and starboard still say which way the ship lies.
- The board with `?look=plain` has the same conversation.

## 37. The instruments fill the row under the diagram (2026-12-23)

Tobias, on a talk with Mara at 1710 by 1066: "there is so much empty space on the bottom left. Fix the layout", and "also the bottom right is empty". The row kept the criterion's place free before there was a criterion, and the conversation ended in the middle of its column (section 36 has the second).

- **No bare half and no bare strip.** Every instrument is as tall as the row, and what is on the deck shares its whole width. The criterion's table grows with its panel, so its needles do too.
- **Criteria, before there is a criterion:** the strip over the whole row; once Mara has pinned a limit, the strip and her pins side by side, the pins on one line where they fit. The row is about 90 px tall instead of 150, and her second pin does not move the diagram.
- **Design on a window 1600 px wide or more:** criterion, strip and pins side by side in one row. The diagram gets the height the stacked strip and pins took. While a line of Kite's names the strip, it still takes the full width (section 28).
- **Understand:** until the first run there are no rows to keep room for, so the strip is low and the diagram has the height.
- **Under 840 px of height** (one instrument at a time) the row is 7em tall instead of 10em until there is a criterion.
- **The blueprint's rail labels** are left out where they fit neither beside nor under their computers; the computers carry the rails' names.

## 38. Every place has an address (2026-12-23)

Tobias: "can you give each view like a different url parameter so that when I reload I'm at the same view".

- **The bridge:** `?screen=bridge`. **An exercise:** `?mission=dead-air&phase=design&view=deployment`, with `phase` and `view` for an exercise played on a board. Phases: `understand`, `criteria`, `design` (ids, so a new label changes no address). Views: `architecture`, `availability`, `deployment`.
- A reload or a pasted link lands there without the film and the bridge before it. The address without a place plays the film, as before; "Replay intro" stays in the game menu.
- **The address wins over the saved place.** The stop within a phase still comes from the save. A phase or a view the exercise does not have, or has not got to yet, gives way to the saved phase and the stop's own view; an exercise that is not the open one gives way to the film.
- It is replaced, never added (`history.replaceState`), so Back leaves the game as it did. Everything else in it stays, `?look=plain` among it.
- **A view the student chose stays** until the exercise moves on. Before, hearing Kite again could take it back to the stop's own view.
- `voyage-address.mjs` reads and writes it (pure, but for `showPlace`); the board says where it is (`onPlace`), and `game.mjs` opens the game from it. The handbook, the ship log, the library and a conversation have no address: a reload comes back to the screen under them.

## 39. The crew speaks and feels (2026-12-23)

Tobias: "ensure that the interview avatars are correctly animated in terms of speech and also emotional reactions". Until then every crew line on the board was silent: the recordings existed, nothing played them, and a face listened to its own words.

- **The board plays the crew's voices itself** (`board-crew-voice.mjs`), one line at a time, by the line's words (`crew-clips.mjs`): a line recorded again or reworded needs no change here. A line without a recording stays text. Kite's speed and his switch are the crew's too; nothing is said before the student's first press. Every line stays on screen while it is said.
- **Speech.** The live face follows that audio: the mouth by the clip's word timing, or by its facial solve (`assets/voidbound/metahuman/<clip>.json`) when the index lists one. A face acts only its own lines.
- **Feeling.** `board-crew-acting.mjs` has a row for every crew line by its id: the feeling in words (the mood for the Unreal solve), a mood and changes on words for the face code, and where the eyes and head go. With a solve, the solve acts and the row only leads the eyes and head. A line that is only read shows its feeling with a closed mouth.
- **Strength is judged in still pictures** at the size on the board: a line marked high has to differ from a calm one at a glance. The strong feelings go further than the face engine's own (`bitter`, `hard`, `afraid`, `warm` in the acting module).
- **"On the student" is eye to eye:** the calibrated look at the camera of each portrait (`poses.mjs` `lens`), which the film uses. The older `viewer` mark looks past the camera.
- **Everyone faces the middle of the screen** (Tobias: "can you make them face towards the center of the screen rather than the edge of the screen?"). The portraits are painted facing right and stand at the right, so the board mirrors them; a look at the diagram goes the way they are painted, a look away the other way.
- **The voice waits for its face:** "Connecting…" over the faint portrait until the live face is drawn (about a second), at most 4.5 s; without 3D graphics the still portrait speaks as soon as it shows.
- **The mouth's opening** is not decided here: `articulation.mjs` gives the jaw, `crew-geometry.mjs` (`clearance`, `separation`) and `js/face-engine/shaders.mjs` the gap, `js/face-engine/mouth.mjs` (`cavity`) the colour inside. The film's wider, darker mouths reach the board with them.
- **Listening** only after the student said something (a reply pressed); at rest the eyes are on the student, during a run on the diagram.
- **A run's result:** after the replay and before anyone speaks of it, one movement of about a second: Mara frowns when her power pin is exceeded, the captain worries (Mara winces) when the air stopped, Malik is puzzled by a takeover for nothing, and the captain breathes out when all is well. Whoever has a remark about the run reacts in it; without one, the person it matters to first stands beside Kite's words, on a window at least 1000 px high.
- **Remarks** in Design are heard, in the order the lines stand in, and have a live face (120 px on a high window, 48 px on a lower one). Malik is lent the cast of the exercise that has him.
- **Reduced motion:** the face holds the feeling of the line in one picture, and the voice plays.
- **Interview files changed, all additions:** `interview-motion.mjs` `animateInterview` (parameter `acting`; inside it `holdStill`, `resume`, `draw`, `syncMotion`) and `loadConversation` (parameter `more`); `interview-place.mjs` `openPlaceTalk` (passes `place.acting`). `place-crew-talk.mjs` `createCall` passes `talk.acting` on.

## 40. Robust drills: a scenario's fault at every moment (2026-12-23)

**Why.** A review against *Software Architecture in Practice* found that every drill strikes at one fixed tick, and
that the accepted warm spare passes only there: with a timeout of 6, rail A failing at tick 10 gives a wait of 10
ticks, at tick 11 a wait of 12, over the fans' coast. A scenario's stimulus is the fault, not the fault at one
instant. Tobias: "Yes, make drills robust".

**Rule.** A scenario (one condition, one fault) is judged by the longest wait over the moments its fault can strike:
- On a calm ship: every phase of the heartbeat and the command cycle (the system repeats every 2 ticks).
- Just after a jump: the link's stall at every phase, the fault from just before the stall starts until after it ends.
The jump's strip and yesterday's drill in phase 1 stay single runs at tick 10: they show what happened.

**Measured** (scratch scripts and data: `/private/tmp/claude-501/s/664383883527/scratchpad/robust/`; the Studio's
engine through `boardDesign` and `analyzeArchitecture`; all designs with the primary on rail A, each fault at tenths
of a tick, 2,100 moments per after-jump cell; the passing designs again at 8,000 moments per cell). True worst waits,
spare and watchdog on the other rail, warm spare: timeouts 2 to 4: calm 8 to 10, after a jump 30 (wrong suspicion
during the stall, then rail B takes the spare); 5 and 6: calm 12, after a jump 16 (the program stopping during the
stall); 7 and 8: calm 14, after a jump 18. Both deciding: 2 (4 at timeouts up to 4). The ship as it was: 26. The
half fixes: 26 and 28. Watchdog on the reserve computer: 8 to 14 at every timeout (Mara's technical constraint
forbids it).

**Decision.** `COAST_TICKS` becomes 16. Then the designs that hold every scenario and both of Mara's technical
constraints are the ones that pass today, a warm spare on the other rail with its watchdog at a timeout of 5 or 6,
and they hold with no margin (16 against 16). No other constant changes. Rejected: keeping 10 (no warm spare holds,
so the third step would have no choice left); 14 (timeout 5 reaches 16 at some moments); 18 (every timeout from 5 up
holds, so "too long" disappears from the dial); shortening the stall or the start-up (moves more numbers and the
story of the default timeout).

**The moments a run tries.** Few enough to stay quick, and exact: for every design of the space (all 168) and every
cell, the longest wait over the game's moments equals the longest over the fine grid. On the half space measured, one
calm moment (tick 11.1) and eight after-jump pairs of (stall start, fault after the stall starts) reach every
maximum: (10, 7.1), (10.8, 0.3), (10.1, 6.2), (10, 2.3), (10, 4.8), (11.1, 0), (10, 6.3), (10.1, 6.7). A script
derives the list for the whole space, regenerates `docs/stargazer-dead-air-design-space.md` with the true worst
values, and fails if the game's moments miss one. A fast test compares the game's values with that document.

**What the student sees.** The needle shows the longest wait, its label says "up to", and pressing it replays the
moment with the longest wait. Kite says the rule once, before the first run in Requirements. The reply for a timeout
set too long names the scenario that breaks and why (the watchdog counts from the last heartbeat it hears, and after
a jump those arrive late). Wording: section 19 of `docs/stargazer-exercise-1-reworded-lines.md`.

**As built (2026-12-23).**
- *The moments.* `scripts/derive-dead-air-moments.mjs` sweeps all 168 designs on the fine grid (each calm fault at 20
  moments over one cycle; just after a jump the stall's start at 20 moments and the fault at 105 around it, 2,100 per
  scenario; about 1.4 million runs, about 4 minutes in 7 worker threads), chooses the moments greedily from the grid
  and writes them to `js/voidbound/exercises/dead-air-board-moments.mjs`: a calm fault at tick 11.1, and just after a
  jump eight pairs of (the stall starts, the fault strikes): (10, 12.3), (10, 14.1), (10, 14.8), (10, 16.3), (10, 17.1),
  (10.1, 16.8), (10.8, 11.1), (11.1, 11.1). It then measures every design with the game's own `measureScenario` in
  fresh workers and fails if any scenario's longest wait, or whether a wrong suspicion or a missed takeover happened at
  some moment, differs from the grid's. Over the whole space none does. The mirrored half, unmeasured before, needed
  one pair the half space did not, (10, 14.1) in place of (10.1, 16.3). The script writes the table of longest waits
  into `docs/stargazer-dead-air-design-space.md` between two markers; `scripts/tests/stargazer-dead-air-moments.test.js`
  compares the game with that table for every design in the unit suite (a few seconds).
- *The model.* A drill takes its moment as options (`faultAt`, and `stallAt` just after a jump); with none it strikes
  at tick 10, so phase 1's runs and the replay of a game saved before this change are as they were.
  `measureScenario(design, key)` runs a cell's drill at each of its moments and reports the run with the longest wait,
  its `moment`, and a wrong suspicion, takeover or missed takeover if any moment had one; the phase logic judges every
  cell with it. A run in which no controller serves at the end (both controllers on one rail computer, the watchdog
  on another, a timeout of 2: the watchdog keeps restarting them after the rail comes back) used to throw; it now
  counts the wait from the last command to the end of the run (51 ticks at its longest), and the strip draws it so.
- *Measured* (the every-moment table of the design space document; the fine grid agrees in every cell). The ship as
  it was: 26 (calm, rail A). The spare moved alone: 26; the watchdog moved alone: 28 on a calm ship. Spare and
  watchdog on the other rail, warm spare: timeouts 2 to 4 calm 8 to 10, just after a jump 30 with a wrong suspicion;
  5 and 6 calm 12, just after a jump 16, the primary's program stopping, no wrong suspicion; 7 and 8 calm 14, just
  after a jump 18, the same scenario. Both deciding on the two rails: 2, and 4 at timeouts up to 4. With the
  watchdog on the reserve computer every warm spare split across the rails holds at every timeout (16 or less), which
  Mara's pin on the reserve computer rules out.
- *The replies.* A split warm spare whose failing scenario had no wrong suspicion is now "too long" (it was "too
  long" only for a calm failure): f2-too-long-1 to -3, the third naming the program stopping with its longest wait;
  when another scenario breaks, f2-too-long-where names where it struck ("Just after a jump, with rail A down, the
  fans went up to 18 ticks."). No design reaches that line today; the phases test plays it on a constructed record
  and the ledger lists it as unreachable. The record says "over {count} scenarios, each tried at many moments" and,
  for the warm spare whose longest wait is the limit, "Risk: no margin. The longest wait, 16 ticks, equals the limit."
- *The board.* A needle's label and its visible value say "up to"; pressing it, and the replay after Run, play the
  cell with the longest wait at the moment of that wait (the replay after Run used to play the first cell over the
  limit). The strip draws each fault, and each computer's outage, in the tick it struck. A run of all eight cells
  takes about 25 ms in headless Chromium once warm and 64 ms for the first, so the work is not split. The strip's
  title for a cell's replay is short ("After a jump: Primary stops"), since that replay is now often a cell just
  after a jump. Still open, in css/, which this change did not touch: at 1360 by 860 that title takes its own line
  under the strip's heading, so the deck is about one line taller in phase 3 (17.1 em against the 16.05 the layout
  test allows, and Architecture at 78 % against 79 %), and the two sentences of crit-try put "Ask a follow-up"
  16 px under the window at Kite's try-it stop.
- *Pictures.* The process-control picture's fans coast 16 ticks (counted at 0.18 s a tick, to settle in time); the
  redundancy and trade-off pictures and the heartbeat picture's description no longer give a warm spare's wait.

## 41. The wording pass: requirements, scenarios, and the books' terms (2026-12-23)

**Why.** Sections 11 to 18 of `docs/stargazer-exercise-1-reworded-lines.md`, approved by Tobias ("Yes, apply them";
"yeah re-record them"), with his vocabulary: a need is a person's desire; a requirement is what we make of it, a
quality attribute requirement or a functional requirement; a technical constraint is something we can't change; an
idea stays an idea; fault, error and failure are a chain; requirements say "shall"; every term agrees with *Software
Architecture in Practice* and *Documenting Software Architectures*. Section 19 (section 40 here) was already in.

**What changed for the student.**
- *Names.* Phase 2 is **Requirements**; the table is **your scenarios** (the crew's scenarios for a student who
  skipped it); the keys are "Try them on the ship as it was", "Run my scenarios", "Change my scenarios", "Keep my
  scenarios as they were", "Use them in Design"; the deck's key is "Scenarios"; the table's corner is "Conditions";
  the sentence above it is "The fans shall never wait more than {limit} for a command."
- *The sort.* Need, Technical constraint, Idea; after Kite's summary two pages, one line each, say what the
  captain's need becomes: a functional requirement and a quality attribute requirement (`sort-requirement-1`, `-2`;
  as one page they would pass 40 words). They are pages of the sort's act, so no stop key is added to saved games.
- *Fault, error, failure.* `crit-failures` defines fault and failure, `crit-measure` the error at the gap on the
  strip, `d-tactics` uses all three; the follow-up "What is the difference between a fault, an error and a
  failure?" answers with the chain. No other string says "error" (a test scans for it). The stall is a timing fault:
  every line that set it against "a fault" now says what the watchdog took it for, "a stopped primary"; a new
  follow-up in Design, "Is a late message a fault?", is offered once the condition "just after a jump" is added
  (a follow-up's `when(boardState)`; its answer may be several lines).
- *The debrief.* Its order is the single point of failure, the scenario's four stops (one page each, two new terms
  at most: quality attribute scenario and availability; stimulus and environment; response and response measure;
  source and artifact), the tactic, independence, then the rest; trade-off point and the component-and-connector and
  allocation views are new lines. At the scenario's later stops the copy of the student's table shows the book's
  names in its caption. Every stop links to its SE Book section.
- *The record.* Opens with "Issue: …"; "Scenarios ({count}, one per condition and fault): … shall never go more
  than {limit} ticks …"; "Technical constraints (Mara's pins): …"; "Not covered by a scenario: …"; "Risk: both
  controllers run the same program, so one bug could stop both."; its cover is "Architecture decision record".
- *Both deciding.* Move a part and the strip's duty row, key and line name the second controller "Second
  controller", not the spare. The strip's key says "Primary on duty" and "Spare on duty".
- *Handbook.* "Single point of failure" (also called "Shared cause") replaces "Fault isolation" on the card behind the
  background; its definition is its own and its example, cost and hint stay the library lesson `air`'s, which the
  library index leaves out and other exercises' check-ins still read unchanged. "Connector" (also "Connection; message
  path"), ports on "Component", "Concrete scenario", the watchdog as a monitor with a timer on "Heartbeat", and the
  books' three kinds of requirement on "Requirement".

**Kept, and why.** The saved ids: the phase `criteria`, the beat `criterion` and its done keys, `crit.criterion`,
`criterion-changed`, the run purpose `criterion`, `?phase=criteria`, the deck's instrument id `criterion` and the
sort's group id `limit` (saved in `crit.sorted`); the model's names (`judgeCriterion`, `CREW_CRITERION`, …), where a
criterion is the whole table; the card id `fault-isolation`, which the five places name. Renamed: the words table's
names (`SCENARIO_NAMES`, `changeScenarios`, `WHERE.requirements`, …), the verdict `wish-fails-scenario`, the CSS
classes `board-scenarios-*` and `board-run-scenarios` with their specs.

**Tests.** `scripts/tests/stargazer-dead-air-terms.test.js` scans every string the board shows or says
(`stargazer-board-strings.js`, shared with the film-timing test): no "criterion" or "criteria", no "limit" for a pin
outside Mara's own voice, no "wish", "error" only in its three places, "shall" in every requirement line. The
film-timing test now forbids "last night" and "yesterday" only for the failure. The ledger names each new term where
it arrives; a student who goes straight to Design meets "requirement", "technical constraint", "error" and
"condition" without Requirements, listed in `SKIPPING_BREAKS`.

**The layout's two open points, closed in `css/voidbound-board.css`.** At 1360 by 860 Kite's try-it stop stays in the
window: his header takes one line above 40em, and the names on the fault keys stand closer (`.board-pick-part`,
line-height 1.2). At 1280 by 720 the decision record scrolls in the stage, and the sentence the student writes stays at
its foot with "Save the record" (`.board-cover-body .board-record-form`, sticky). Without these rules the stop ends 17 px
and the key 70 px under the window; `tests/stargazer-board.spec.js` checks both. The
replay's title is now short enough for one line ("After jump: Primary stops", "Calm ship: Rail A fails"), which
brought the deck of phase 3 back under 16 em.

## 42. The crew's lines: needs, concerns and something worth knowing (2026-12-23)

Section 21 of `docs/stargazer-exercise-1-reworded-lines.md` (Tobias: "Make the changes, re-record and then integrate
the new lines"). Eleven crew lines take its texts as written (cap-open-2, cap-a-know, cap-a-build,
cr-missing-program, st-captain, mara-open-1, mara-a-build, mara-a-never, mara-a-know, mara-own-idea, s2-malik-1); the
Captain's answer to "How will you know a fix works?" is two lines, the new `cap-a-know-2`; `mara-a-build` no longer
says "It goes on your board.", and her idea's chip still appears. In `board-crew-acting.mjs` only the cues whose
word left a line moved, and `cap-a-know-2` has a row. The phases ledger's player now shows a talk's crew lines one
at a time, each ended by "Go on" (Mara's second pin by "And the second?"), as the board does, so the 40-word rule
counts them as the student meets them.

Final wording (about 15:30): Tobias asked that the crew "say things that a real person in their situation would
realistically say", and that Mara speak of "the simulation", not "the run"; the fourteen lines of the table "Final
wording of the crew's lines" in the wording file replace the earlier texts, `cr-covers` and `mara-close` among them,
with the Captain's proof now told as the story first and the ask second. With the shorter `mara-own-idea` and
`s2-malik-1` no crew line's reply passes 40 words on any path that did not already, so the two splits found earlier
are gone.

## 43. The student speaks (2026-12-23)

Tobias: "also record the student's lines in female and male voice and make them selectable so that the interview sounds like a conversation", and "use the preference from the mars interview for this if set and set it there if not".

- **The student asks first, then the answer comes.** In a conversation their words stand over the answer ("You: …"), the crew member listens, and "Skip", like every other key, ends the line. "Show me the log" is asked in Kite's column the same way.
- **A key speaks if its words are a recorded student line** (`student-clips.mjs`); one click listener on the board does it, so neither the script nor the acts name recordings. A line without a recording stays text.
- **The voice is the site's one preference** (cookie `sebook-interview-student-voice`), labelled "Your voice" as in the interviews, at the top of the conversation, before the first question. A choice made here holds for every interview, and the other way round.
- One voice at a time, in turn with Kite and the crew, under Kite's speed and switch (`board-crew-voice.mjs` `ask`).

## 44. What the student has to see is in view (2026-12-23)

From the play-through at 1360 by 860 and 1280 by 720 (`tmp/stargazer-ui-session/play-through-findings.md`): replies and
keys stayed scrolled out of sight, a task asked for a square of a strip that was not on screen, and followed
instructions and overtaken results stayed. The rules, and where each is kept:

- **Kite's newest words and the key they ask for are in view.** One rule for every act and panel of his column:
  `js/voidbound/board-in-view.mjs`. The words come first; a column that shows both does not move; focus never moves.
  Each act names what is new (`news`) and what is asked for (`asked`). On a narrow window the page is the student's.
- **"Run my scenarios" and Undo stay at the column's foot** (`.board-run-row`, sticky above 40em), however much Kite
  says over them.
- **A prediction stands alone.** The design controls step aside until it is answered or skipped.
- **A reply stands with what it answers.** Kite's word on a wrongly sorted card is under that card's keys.
- **The deck shows the instrument a task is on.** `strip.measure` turns the deck to the strip (`{ kind: 'measure' }`,
  board-deck.mjs). On an instrument page who was on duty scrolls into view when Kite names it, and the strip's key stays
  closed there: each row's own name says whose duty it is.
- **A result stands for the limit it was judged by.** The table goes back to "not run yet" when the limit changes, and
  Kite's instruction to try comes back. Once he has answered, the instruction he answered goes (`is-acting`).
- **The conditions' row comes with the line about conditions**, not with the table.
- **The strip's count is a ruler:** the first square and every fifth, in a line of their own over the key; the tick
  control says the count under the pointer.
- **After the last phase Kite says nothing:** the closing scene opens at once and has the sound.

Changed words: `predict-wrong` is "Not what you expected. Look at what that drill took down.", which also fits "None"
(recorded again as `kite-f6421f34`); the table's note is "White marks: the captain's new need, 4 ticks.", which keeps the
sentence on one line at 1280 px. The debrief's picture of the shared cause shows the watchdog too, as Kite's line says.

Tests: `tests/stargazer-board-in-view.spec.js` walks Requirements and Design at both sizes and checks after each press;
`scripts/tests/stargazer-in-view.test.js` holds the rule's numbers. The walking helpers of the board's specs are in
`tests/stargazer-board-walk.js`.

**The film's new faces on the board (2026-12-23).** `board-crew-acting.mjs` keeps only what the shared code cannot take
from outside: which look and which feeling belong to a line. The head now follows its look with the film's own soft start
(`createFollower`), the eyes reach the film's look at the camera (`REACH.gazeY` 2), and worry and fear are the face
engine's `worry` and `tension`. "Down" and "log" were set again, since the look at the camera itself now lowers the chin.
The looks still pass through this layer because acting.mjs finds looks by clip name in its own tables only.

**A conversation opens like a call** (Tobias: "Make them turn their heads to the viewer like they just started a call").
While the live face loads nobody shows and "Connecting…" stands over the empty place. Then the person appears in the
pose they are painted in and turns to the student, the eyes first, the head after them with the shared soft start
(`callComing`, `answer` in board-crew-acting.mjs); the voice waits until the look has landed. Remarks beside Kite's words
have no opening, and with motion reduced the person is simply there. The diagram's frame stays dark in both of the
site's themes (`keepDark`, board-ship-look.mjs), and while a condition is to be added the design controls step aside.

**Small windows (2026-12-23, from the browser audit).** A phone held sideways (under 30em high) scrolls in one column
like an upright one: the diagram takes 78 % of the window's height, and a conversation stands in two columns, the face
beside its words. `PAGED` therefore starts at 30em. On an upright tablet the phase keys and Kite's header wrap, and the
face is as tall as the column's width can show. The ship's drawing measures its canvas without a scrollbar and does not
answer its own drawing: at 568 px its labels and a scrollbar called each other up for good and the page froze.

**Kite's pictures are dark (2026-12-24).** The concept pictures (`games/stargazer/concepts.html`) show the
drafting-room theme's dark blueprint in either site theme, with the diagrams, cards and scenario parts as dark panels
(`css/voidbound-concepts.css`; Tobias: "Make them dark"). Stills (`?still=`) and print keep the light paper. The SE
Book's narrations, which share the kits, are unchanged.

**The hero in the comms panel (2026-12-23).** The SE Gym hero a student made of themselves stands under "Your voice"
while they talk (`js/voidbound/hero/`); on a phone held sideways it stands at the foot of the speaker's picture.
