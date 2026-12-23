# Kite's guide through exercise 1, Dead Air

## Where a newcomer gets stuck (the requirements)

Played on 21 December 2026 in a muted browser on the scratch build at `http://127.0.0.1:4473/games/stargazer/`, from the bridge, as a student who has never seen the game, software architecture vocabulary or Architecture Studio. Each line is a moment where I would not know what to do, why, or what a thing on screen is, and what the guide now does there.

| # | Moment | What the guide does |
|---|---|---|
| 1 | The room opens: five steps, a Now line, a table of words. What is this whole exercise asking of me? | Before the first click Kite gives one question per step, then introduces the room one part at a time (Now line, steps, Continue, handbook, Back to bridge), each dismissed by Next, by using it, or by "I know this". |
| 2 | "Next: ask Mara what went dark during the jump". Where is Mara, and how do I ask? | The first stop rings Crew interviews and says how the call works (choose a person, ask, pin) and how to get back. Show me opens it. |
| 3 | The scenario card is a table of terms (Source, Stimulus, Artifact, Response measure) before I know any of them. | Kite does not explain the table; he rings one question at a time and says what that one part is. Follow-ups answer "What is a stimulus?", "What does measure mean here?", "What is a requirement?". |
| 4 | Inside the crew interview: which question, what pinning does, when I am done. | Explained before the call opens (stop 1), with the follow-up "What does pinning a quote do?". The call has its own counter and guidance. Kite has no panel inside the call yet. |
| 5 | Back from the call, three questions appear in turn under the card; I do not see which one is next. | Each question is its own stop, ringed and scrolled into view, with "This one is yours" and what to weigh. |
| 6 | Stimulus: "Rail A fails" looks right, since that is what happened. | Kite says what to weigh (what the captain needs the ship to live through), never which choice. After a wrong try: "Read the note under your choice, then weigh the others against it." |
| 7 | Response measure: "within 10 ticks of the last one" and "of the rail failing" look the same. | What to weigh: what a test counts, and from which moment. The background on quality attribute scenarios comes after the answer. |
| 8 | Quality: four words with no definitions. | Follow-up "What is a quality?"; the background on quality attributes after the answer. |
| 9 | Continue looked disabled a moment ago. Is it on now? | Kite says "Choose Continue to go on to Diagnose" and rings Continue; at the step change he says what Listen gave us and what Diagnose is for. |
| 10 | Diagnose asks for a prediction before anything has happened. Why? | "What you are seeing" says why a prediction comes first; Why? and a follow-up say more. |
| 11 | The air instrument: rows, numbers, ticks. What does it count, and is it real? | The instrument is introduced once it appears: one line per tick, numbers measured by the run, not argued. |
| 12 | The loop question uses sensor, controller, actuator, plant. | Kite points at the sentence that names the four parts; follow-ups "What is a loop here?" and "What is a connection?"; the background on process control afterwards. |
| 13 | The blocker question: I have to name what is wrong. | What to weigh: what the run showed about both controllers at the moment of the cut. After the answer, the background on single points of failure. |
| 14 | Design opens Architecture Studio: boxes in boxes, a menu, a palette, "Step … of 8". | The Studio now opens under mission mode with the Deployment view alone. Kite introduces it (a box inside another runs on it; it shows where things run, not how they talk) and rings the rail A computer inside the frame. |
| 15 | A plan form before I may touch the design. What is "the second controller"? | The plan stop says what the plan is for and that it is mine; Why? says what a plan made first shows. |
| 16 | Moving the spare in the Studio (a tactic's row, Replica host, Preview, Apply) is very hard to find. | Kite rings the primary's box in the frame and says the spare is a row there. Show me sets the spare's rail to the rail the student's own plan names, with the simple controls. |
| 17 | How ready the spare is: passive or active redundancy. | "Set how ready the spare is. This one is yours", with what to weigh; the background on redundancy follows. |
| 18 | Two rail-cut buttons above the instrument. | The stop rings them; both must meet the card. After a failing cut Kite says where to look (the longest wait, then where each controller runs). |
| 19 | Decide's table: designs, qualities, measured and argued. | The cost stop says what the table is; the background on trade-offs and the heartbeat timeout as a sensitivity point follows the cost. |
| 20 | The record asks for a run "that could have proved this decision wrong" and conditions to reverse it. | One stop each, ringed; the background on decision records after saving. |
| 21 | Guard: a patch and a code diff. What am I looking for? | Kite says it is his patch and asks the student to name the line it breaks. |
| 22 | A check that passes looks like good news. | What to weigh: which check causes the failure the card names. After a weak pass: "A pass here means the check never caused the failure." The background on design against software as built follows. |
| 23 | At any moment: what broke, what my job is, what we know, what is left. | "Where are we?" in four sentences, updated as the student finds things out, never ahead of them. |

## What the guide is

- **Data per exercise**, `content.guide` (shape in `js/voidbound/guide.mjs`); Dead Air's is `js/voidbound/exercises/dead-air-guide.mjs`. Exercises 2 to 5 have none and work as before. `exercise-contract.mjs` item 32 checks a guide.
- **Logic** in `guide.mjs` (pure, tested in `scripts/tests/stargazer-guide.test.js`); **panel** in `guide-view.mjs`; **what it points at** in `guide-targets.mjs`; styles in `css/voidbound-guide.css`.
- **Three settings**, "Guide me" in the game menu: Explain and guide, Just tell me what to do next, Off. Saved in `voyage.guide`.
- **Every line** is walked by Dead Air's ledger (`dead-air-ledger.mjs`, moments `guide-*`), and registered as silent in the recordings test until recorded.
- **Pictures**: a background or follow-up may name `picture: { id, description }`. The panel's picture region stays hidden until a picture of that id is registered with `registerPicture(id, factory)` from `guide-view.mjs`; the panel's `pictures` has `mount(id)`, `pose(seconds)` and `unmount()`.

## Where are we? at the start of each step

- **Listen:** Both oxygen controllers went dark after the jump, and the crew needs the cabin air moving. Your job, as the ship’s architect, is to decide how its software is arranged so the air keeps moving, and to show why. Nobody has said yet what must still work, or how long the crew can wait. We are in Listen, which gives us a requirement a test can check; four steps follow.
- **Diagnose:** Rail A tripped after the jump and both oxygen controllers went dark; the crew is on reserve air. (Job.) Known: the fans coast for ten ticks after their last command. Still unknown: why the second controller did not take over. We are in Diagnose, which finds why the design as found fails; Design, Decide and Guard follow.
- **Design:** (Situation, job.) Known: both controllers share rail A, so one fault stops both. Still unknown: which change fixes it, and at what cost. We are in Design, which gives us a design that meets the card; Decide and Guard follow.
- **Decide:** (Situation, job.) Known: your design meets the card on both rails. Still open: what it costs against the other design that passes. We are in Decide, which puts your decision and its cost on record; Guard follows.
- **Guard:** (Situation, job.) Known: your decision, its cost and when to revisit it. Still open: whether a later change could undo it. We are in Guard, the last step, which keeps a later change from undoing your decision.

## Not yet done

- Kite has no panel inside the crew interview; he explains it before it opens.
- Diagnose shows no Studio frame, so the Architecture view's reveal there is recorded and appears in Design.
- The Design coach's aside "The Studio’s own guide at the lower left … You can ignore it" now describes something mission mode hides (`dead-air.mjs words.studioGuide`).
