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
