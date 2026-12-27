# Stargazer: the whole game, played once

## Current progression

These notes follow the revised English exercises. The original walkthrough below is a historical comparison. Its play times and word counts belong to that version.

| Exercise | What I can use | What I contribute |
|---|---|---|
| Dead Air | Both runs, limits, a worked example, hints after a mistake and optional full explanations | I recommend a design and choose the gain and cost that its measurements support. I can keep or edit the resulting sentence. |
| A New Instrument Before Dawn | My replay and optional trials with only one change at a time | I predict what a longer wait will affect, decide which filters to reuse and write one short trade-off. I can revise it after comparing. |
| Keep Watching the Star | The crew’s measures and the two passing rows | I predict the edit to add a display, explain a remaining risk and test a broker that waits. |
| Last Light | My earlier decisions, the tick budget and deadlines | I distinguish the first late chart from the first loss and defend a scheduling choice in one short explanation. |
| The Builders’ Machine | The three results for my plan | I write my own card in short phrases. I defend the outcome before reading the comparison, then revise and check Kite’s change. |

### What I carry from one exercise to another

1. I bring my rail placement and power choice to the outage. I expect the same surviving controller that I saw in my run.
2. I bring my camera readers and patch choice to Mara’s replacement. I can explain why dropping the patch removes a change to Report. A wrong guess earns a prompt to trace the file and a retry before the answer appears.
3. I bring both queue sizes and full-queue policies to the longer stall. I compare its result with the risk I named. Only rows I have already seen are refreshed when an old voyage resumes.
4. In each later Guard I pick a test paired with a prediction. After a weak test passes I can still decide which promise matters. The revealing run brings back my decision. I compare the same check before and after repair.
5. In the debrief I know how waiting can spread between consumers. I hear about a warehouse scanner, a display due in 200 ms and a log that pauses for two seconds. I explain aloud what to measure before opening the example. Afterward I try the full-queue case. I can repeat it in the next session with the example closed.

The keyboard walkthroughs exercise these paths with saved voyages. To evaluate the teaching effect in class, compare unaided explanations of the scanner case, time to a defensible choice and help requests. The software checks cannot establish those outcomes.

## Original playthrough

Played on 21 December 2026 on a scratch build of the site, from a fresh save: the opening skipped, then the bridge, exercises 1 to 5 in order and the debrief, every control reached by keyboard (Enter on buttons, Space on radio buttons and checkboxes), the page muted and the music off. The student knows only what the game has shown. Each exercise's own walk (`docs/stargazer-exercise-1-walk.md` to `-5-walk.md`) reads every line; this walk looks at what only the whole game shows: the way from one exercise to the next, the shared steps with each exercise's content in them, and what two exercises say about the same thing.

Per exercise: where the next thing to do was not obvious, where a line used something not met yet, and where two exercises disagree. **Fixed** marks what this pass changed, and where; **Open** what it leaves for the exercise's author or the story script.

## Time

Wall-clock time of the driven walk, reading the screen at each step; a student reading every line at about 200 words a minute takes longer. The words each exercise puts on screen on the guided path (its walk script, `node scripts/stargazer-walk-script.mjs <id>`) give the ratio.

| Exercise | Walk | Words on the guided path | Spec's estimate |
|---|---|---|---|
| 1. Dead Air | 1 min (already walked; replayed with the exercise-1 helper's moves) | about 5,000 | 18 min |
| 2. A New Instrument Before Dawn | 2.5 min | about 6,100 | 13 min |
| 3. Keep Watching the Star | 6 min (with two fixes) | about 5,500 | 16 min |
| 4. Last Light | 5 min (with two fixes) | about 5,600 | 15 min |
| 5. The Builders' Machine | 5 min | about 6,200 | 14 min |

Exercises 2 to 5 put as many words on screen as Dead Air or more, so each will run at or above Dead Air's length, not the 13 to 16 minutes the exercises file plans.

## Between the exercises

- **The bridge before exercises 2, 3 and 5 played the old missions' lines** (The Signal's decoder, Double Echo's launch orders), and the story passages after missions 2 and 3 ("Sophia thinks that's a coastline", "The hangar caught the repeat") tell of a coastline and a launch the new exercises never have. **Fixed:** each of those exercises has its own bridge scene (`bridge: { speaker, dialogue, recap }` in its content), new text read on screen; no passage plays after exercises 2 and 3; the docking passage plays after Last Light, chosen by what it kept in full; the voyage ends after The Builders' Machine with Last Light's ending.
- **The bridge line said "Hear her out first" while the Now line said "answer Mara's check-in".** **Fixed** (exercise 2's and 5's bridge lines name the check-in first).
- **"Answer the crew's check-in" before exercise 3**, although Sophia asks it. **Fixed:** the check-ins know Sophia (`voyage.mjs astrophysicist`), so the Now line says "answer Sophia's check-in".
- **Sophia had no face in the interview** (the still showed Mara, the first panel of the crew strip), and the crew cards broke names mid-word ("Sophi a Ko") with three or four people. **Fixed** in `css/voidbound-interview.css`: Sophia's own portrait, and two cards to a row.
- **Malik's and Sophia's new openings asked for old recordings** (exercise 3 would have played Malik's Double Echo opening). **Fixed** (`interviewer.mjs crewRecordings`): an unrecorded person asks for no clip; their lines read as text.
- **Kite's new Guard lines had a Play voice button that could not play.** **Fixed:** no voice control for an unrecorded line.
- **The Design step's opening sentence was hidden on wide screens**, though exercises 3 and 5 introduce terms there ("the two consumers", plan versions 6 and 7, "choose with the simple controls"). **Fixed** in `css/voidbound-exercise.css`.
- **Kite's console lines for exercises 3 and 4 never appeared**: they wait for a task to open (`task-open:<task>`), which nothing raised. **Fixed** (`scaffold.mjs openTask`, raised by the workspace): "A connection's properties…" and "A host's scheduling…" now arrive in the coach panel with their task.
- **The ship log named drills after missions the game no longer has** ("The Signal drill", "Double Echo drill") and offered "Practice this mission" for any exercise. **Fixed:** drills are named by their lesson, and only an exercise whose handbook offers a drill (Dead Air) offers it there.
- **The ship's library greeted the student with "Both pods are back with samples"** and offered "Apply to The Signal" and mission hints. **Fixed:** while an exercise is open the library already opens the handbook; after the voyage it greets the crew aboard and coaches from the log.

## Exercise 1, Dead Air

Plays as its own walk describes. Nothing new found.

## Exercise 2, A New Instrument Before Dawn

- Check-ins, interview, card, Diagnose and the change count all lead on. The table question ("Which change tells them apart?") now appears under the table and the record waits for it. **Fixed** (shared: `table.question`; content: the plan's question added to `new-instrument.mjs`, walked in its ledger).
- **Two of Mara's quotes could not be pinned and the interview could not open at all** in the game: Sophia's and Mara's pinned quotes did not quote their replies word for word, and the interview refuses that. **Fixed** in `new-instrument-interview.mjs` (and the same in exercise 5's `bm-link`), with a test that opens every exercise's interview.
- **Open:** the tasks "check that no module skips a layer" and "compare … with the design without the heat stream" count as done as soon as a passing design is built, so Kite's lines about the module rules check and Compare versions appear only to a student who builds the failing design. Both wait for mission mode to tell when the student used those parts.
- Contradiction found later: at Last Light, "Rail B took the optical camera with it, and Mara fitted the pods' camera in its place", though the optical camera is on the survey probe and Mara said it was wearing out. It also named "its input filter" for every design, because the sentence read its first argument as the design's id. **Fixed** in `new-instrument.mjs`: "The probe's optical camera wore out, as Mara said it would…", naming the adapter for the shared repository.

## Exercise 3, Keep Watching the Star

- The Now line "mark the connection to each consumer" used "consumer", introduced only in the hidden Design intro (fixed above).
- **"Your record named a longer stall as the condition to revisit"** at Last Light whatever the record said; my record named the faster readings instead. **Fixed** in `keep-watching.mjs`: the sentence reads the record; the test that pinned the old sentence now checks both records.
- **Open:** Diagnose's instrument says "Style check: your design claims Call–return" before the card that names call–return arrives and before Kite brings the style check back.
- **Open:** a measure written but not yet compared is lost if the page reloads; the checklist marks are saved only with the model answer.
- **Open:** Mara's "a size I can write on the plate" uses "plate" for a label while the exercise before taught that the plates are the shell's mirrors.
- "The third consumer is the bridge display" here, and Last Light called the same display "the next job the crew wants". **Fixed** in `last-light.mjs`: "The bridge display, the third consumer from Keep Watching the Star, now wants each position too."

## Exercise 4, Last Light

- **Decide did not open** (an error): the shared record asked for evidence runs of every exercise, and Last Light's record asks for none. **Fixed** (`decision-record.mjs runChoices`).
- The interview frame failed to start once because another session's new face-engine files were missing from the scratch site; not a game fault.
- The called-in panel, ranking, buffer prediction (with its calculation under the plan), the frame instrument, the record and Guard lead on. The quality sheet's called-in rows had no exercise or decision. **Fixed** (`called-in.mjs`).
- The plan's "Revise my prediction" is the shared Revise button now; a prediction can be revised after Kite's calculation is shown, and the first one stays on record.
- **Open:** the recorded bridge line and the recap speak of "the planet", and Sophia's new opening says "We have the samples", but nothing in exercises 2 and 3 sends the teams down. Exercise 3's new bridge line now says two teams are ready to take the pods down "once we're back", which bridges it on screen; the story script should carry it.

## Exercise 5, The Builders' Machine

- **Finishing the exercise threw an error** in the ship log: the review card expected a stimulus chosen from a list, and here the student writes every part. **Fixed** (`decision-record.mjs cardScenario` takes the crew's model answers), with a test that builds every exercise's log entry from a finished voyage.
- The interview's wording ("Pin a quote for the scenario card", "Every part of the card has a quote") did not fit a card the student writes. **Fixed** (`exercise-flow.mjs interviewLabels`).
- The student asks "Can the plan change?" before anyone has mentioned a plan. **Fixed** in `builders-machine-interview.mjs`: "Can the time of the dim change?".
- The free plan could not be revised, and "Alternative considered" was empty because no other design passes. **Fixed** (shared Revise button; the alternatives list the designs that fail the card).
- The ending after the voyage is Last Light's ("First Rain" here: the voice channel ran in full).

## Contradictions between exercises, and with recorded lines

| What | Where | Resolution |
|---|---|---|
| How the optical camera was replaced | Exercise 2 (probe camera, wearing out) and its called-in sentence (rail B took it) | Fixed in exercise 2's content |
| What the student's record said about a longer stall | Exercise 3's called-in sentence | Fixed: read from the record |
| The bridge display: new in exercise 3 and "the next job" again in 4 | Exercises 3 and 4 | Fixed in Last Light's table note |
| "Plate" as a mirror and as a label | Exercises 2 and 3 | Open, listed for the author |
| A planet with liquid water and samples (recorded: Dead Air's recap, Last Light's bridge line, the three endings, the reunion) and a shell of mirrors (exercises 2, 3, 5) | Recorded lines | Recorded lines keep their words; listed for re-recording with the story script (third version of `docs/stargazer-missions-script.md`) |
| The recorded passages after missions 2 and 3, the old bridge lines `bridge-1` and `bridge-2`, The Signal's and Double Echo's crew interviews | Unreached now | Kept in `narrative.mjs`, `voyage.mjs` and `crew-dialogue.mjs`, unplayed; listed for the story script |
