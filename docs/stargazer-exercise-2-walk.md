# Stargazer exercise 2, A New Instrument Before Dawn: a walk as the student

Read on 21 December 2026 from the exercise's ledger (`js/voidbound/exercises/new-instrument-ledger.mjs`), as a student who has finished Dead Air and knows only what its ledger and this one hold at each moment. The exercise is not registered yet, so the walk follows the script the ledger prints (every line on screen, in order, the guided path: every interview turn asked, a plan for pipes and filters, then the shared repository tried too) rather than a build. At each line: what I think is going on, what I expect next, and what was changed where the two differ. `scripts/tests/stargazer-new-instrument.test.js` walks the same path with Dead Air's ledger carried, and fails on a word before its moment, a finding told early, or a question asked before what it needs.

## What each step lets the student find out

- **Listen:** Sophia's question is about the cost of a change, so the card counts contracts, module rules and the replay, not time, and the quality is modifiability.
- **Diagnose:** in a pipeline a finished module pays for a new one: adding the heat stream edits the report, because the matcher has to sit in the report's pipe.
- **Design:** counting the three changes on a design they chose and predicted shows whether a finished module pays for the heat stream, and Sophia's plates turn out to be mirrors.
- **Decide:** side by side, widening the window costs one edit in both designs and only adding the heat stream tells them apart; the store's price is one part every reader waits on.
- **Guard:** Kite's shortcut passes the replay and the window count; only the module rules check shows the matcher reaching down to the heat camera's driver.

## Check-ins (Mara, before Listen)

| Line | What I think, what I expect | Change |
|---|---|---|
| “Before we wire in Sophia’s camera, one thing from the air repair. Kite asked me this about the camera relay …” and the relay question | A retrieval question about shared parts. Answerable from Dead Air. | None |
| Was: “And one more. When you chose how to fix the air, what kind of decision was that?” followed by the heartbeat check | The framing promises a question about what kind of decision, and the question is about a stuck camera's heartbeats. | Now “And one more, about the heartbeat watchdog that watches the air controllers.” |

## Listen

| Line | What I think, what I expect | Change |
|---|---|---|
| “The survey buoy watches the star with its optical camera … The buoy also carries a heat camera nobody has used yet.” | A new camera will be added to the analysis. | None |
| Sophia, Mara and the captain, five answers | Sophia wants heat data before dawn and her report untouched; Mara says the formats differ and the optical camera will be swapped; the captain wants few finished parts touched. Nobody says how. | None |
| The response measure's choices speak of modules, public contracts and module rules | I have not met these words. | New lead-in above the choices introduces module, public contract and module rule. |
| Measure feedback for “under an hour”: “Mara and the captain care about the change …” | Mara never said so. | Now “The captain counts the finished parts a change touches, not the clock.” |
| Stimulus feedback: “as in Dead Air” | Fine, but the story calls it the air repair. | Now “as in the air repair”. |

## Diagnose

| Line | What I think, what I expect | Change |
|---|---|---|
| The intro describes the pipeline, its filters, pipes with one reader, and what the heat stream needs | I can reason that the matcher must sit before the report. | Names the matcher's code name, matchHeat, and its 100 ms window: the count and the plan use both, and I had met neither. |
| Kite on the change count | Was in Design's count task, saying “Pick a change and read its count for your design” after I had used the count since Diagnose. | Moved to just before Diagnose's run, reworded: “Run the heat stream on today’s pipeline and read its count.” |
| The count's layer 2 label: “… and the store” | What store? | Now “Layer 2: what the analysis takes its data from”. |
| Assumption: “Moving today’s pipeline onto a store …” | Same word too early. | Now “to another style”. |
| “4 modules added, 1 existing module edited (report …)” | I expected 3 added; layer 1 shows the heat camera's driver as the fourth. The report's edit is the surprise. | None |

## Design

| Line | What I think, what I expect | Change |
|---|---|---|
| The plan: two styles described, then predict two counts | For the repository I could not tell whether the move to a store counts. | The ask now says the counts start from the chosen design without the heat stream. |
| Coach tasks name the module rules check and Compare versions | Each task says what the part does, so I can find it. | None |
| The count for my pipeline: the report edited; the window 1; the camera 1 (opticalInput) | My predictions match or not, and the live match line says no plate warms; Sophia: “They’re mirrors.” | None |

## Decide

| Line | What I think, what I expect | Change |
|---|---|---|
| Predictions shown with the cells, the table with four rows | The window column reads the same in both passing rows; adding the heat stream differs. | None |
| Mechanism line, alternatives, costs, evidence, revisit | Each reads from what I counted. | None |

## Guard

| Line | What I think, what I expect | Change |
|---|---|---|
| Kite's patch: the matcher reads the raw format, the replay identical | The replay passing is the trap. | None |
| Broken line feedback for the driver: was “The patch breaks one underneath it” (a rule) | That tells me a rule breaks before I choose a check. | Now “The driver still says what the crew needs. The patch changes the design underneath it.” |
| The replay passes; the missed run shows “1 module rule broken (matchHeat on layer 3 uses heatInstrument on layer 1)”; the rules check fails | The layer bypass is found by the check, not told. | None |

## The script the ledger prints

Every line the student reads, in the order they meet it.

## Check-in, Mara · engineer

*A question to answer.*

> Before we wire in Sophia’s camera, one thing from the air repair. Kite asked me this about the camera relay, and I want to hear your answer.

> Two cameras have separate batteries. Both send their pictures to my screen through a single relay. If the relay fails, how many live pictures reach me?

> One live picture

> No live pictures

> Two live pictures

> Switching cameras still sends the picture through the failed relay. Trace the route from either camera to my screen.

> Both cameras can keep recording, but the relay is the only path to my screen. Its failure cuts off both feeds.

> Separate batteries protect the cameras against a battery failure. The pictures still depend on one shared relay.

## Check-in, Mara · engineer

*A question to answer.*

> And one more, about the heartbeat watchdog that watches the air controllers.

> A camera sends heartbeats through a separate connection while its image processor is stuck. I receive every heartbeat on time. What will a watchdog that checks only for silence report?

> No alert while the signals arrive

> An alert when the images stop

> An alert after one timeout period

> Each heartbeat resets the timer. To catch the stuck processor, I’d also need to check when the last fresh image arrived.

> That needs a check on the images themselves. This watchdog sees only the heartbeat connection.

> A timeout is how long I can wait without a signal. Every on-time heartbeat starts that wait over.

## Listen

*New words:* heat-camera, analysis.

*The student now knows:* The buoy’s optical camera feeds Sophia’s report; its heat camera has never been used.

> The survey buoy watches the star with its optical camera, and the ship’s analysis turns the camera’s frames into Sophia’s report: one line each time the star dims. The buoy also carries a heat camera nobody has used yet. Build the scenario card from the crew’s own words: pin at least one quote in the crew interviews.

## Listen, scenario card

> Source: Sophia Ko, the ship’s astrophysicist

> Environment: The analysis computer, the night before the star’s next count

## Listen, scenario card

> Stimulus. To fill this part, ask Sophia what she wants to find out.

> Artifact. To fill this part, ask Mara how the heat camera connects.

> Response. To fill this part, ask Sophia what must stay the same, once you know what she wants to find out.

> Response measure. To fill this part, ask the captain what matters to him here.

## Crew interviews

> Ask a question. Pin a quote for the scenario card.

## Crew interviews · sophia

> I’ve watched this star for half my life, and now I can finally measure it up close.

## Crew interviews · student

> What do you want to find out?

## Crew interviews · sophia

*The student now knows:* Sophia wants to know whether the plates warm up when they close, before dawn. The answer is wanted before the star’s next count, at dawn. The student pinned a crew quote.

> When the plates close, they dim the star. If they soak up that light, they should warm up, and a heat camera would see it. I want the answer before the star starts its next count at dawn.

## Crew interviews · student

> What must stay the same?

## Crew interviews · sophia

*New words:* replay.

*The student now knows:* Last night’s replay must give the same report, line for line.

> My optical report is our record of every dim since the jump. With the heat camera added, last night’s replay must give exactly the same report, line for line.

## Crew interviews · engineer

> The buoy has a heat camera next to the optical one, and I can switch it on tonight.

## Crew interviews · student

> How does the heat camera connect?

## Crew interviews · engineer

*New words:* raw-format.

*The student now knows:* The heat camera speaks its own raw format; something must turn it into readings.

> It speaks its own raw format, nothing like the optical camera’s. Something in the analysis has to turn that into readings it understands.

## Crew interviews · student

> Will anything else change soon?

## Crew interviews · engineer

*The student now knows:* The optical camera is wearing out and will be swapped.

> The optical camera is wearing out. I’ll swap it for a new model once we’re closer, so whatever we build tonight gets changed again.

## Crew interviews · captain

> Sophia wants her camera, and I want tonight to go quietly.

## Crew interviews · student

> What matters to you here?

## Crew interviews · captain

*The student now knows:* The captain wants as few finished parts touched as possible.

> Every change Kite makes to the analysis is a change I have to trust. The fewer finished parts we touch, the fewer ways tonight can go wrong.

## Crew interviews

> Every part of the card has a quote. Build the scenario card.

## Listen, scenario card

> Without a stimulus nobody can say which change the design must absorb.

> Without an artifact the card does not say what the change reaches.

> The analysis code that turns the cameras’ frames into Sophia’s report

> Without a response the card names a change but not what must still hold.

> The heat data joins the analysis, and the optical report stays as it was.

> Without a response measure no count or run can fail this card.

## Listen

*A question to answer.*

> Stimulus: which event must the design absorb?

> The heat camera joins the analysis.

> The heat camera fails during the night.

> The optical report is printed.

## Listen

> Right. Sophia’s question needs the heat data in the analysis, and the card asks what that change costs.

> That would be a question for availability, as in the air repair. Sophia is asking for something new to be added.

> Printing happens either way. The card needs the event the design must absorb, and that is the new camera.

## Listen, above the response measure

*New words:* module, public-contract, module-rule.

*The student now knows:* The analysis is code in modules; a public contract is what others rely on; a module rule says what a module may use.

> The ship’s analysis is code split into modules, each a unit of code with one job. A module’s public contract is what other modules may rely on: what it takes in and what it gives back. A module rule says which other modules a module may use.

## Listen

*A question to answer.*

> Response measure: what must a count or a run check?

> No existing public contract changes, no module rule breaks, and the replayed report is the same.

> The analysis is easy to change.

> The change takes under an hour.

## Listen

> Right. Each part can be checked: a contract either changed or did not, a rule breaks or holds, and the replay matches or does not.

> Easy for whom, by what count? Nobody could run a test that fails this. A response measure says what to count and how much is too much.

> The captain counts the finished parts a change touches, not the clock. The time also depends on who types it; what the design decides is how many modules a change touches.

## Listen

*New words:* modifiability.

*A question to answer.*

> Quality: which quality is this card about?

> Modifiability

> Availability

> Performance

> Until the quality is named, this card cannot be weighed against other concerns, such as what happens when a part fails mid-run.

## Listen

> Right. Modifiability is how easily a change can be made. The card asks what this change costs, not how the analysis behaves while it runs.

> Availability asks whether a service keeps working after a fault. Nothing fails here; something is added.

> Performance is how fast the analysis responds. The card counts what a change touches, not how fast anything runs.

## Listen, scenario card

> Sophia’s heat camera joins the analysis.

> No existing public contract changes, no module rule breaks, and the replayed report is the same.

## Listen

> predict which existing modules adding the heat stream changes

## Diagnose

*New words:* pipeline, filter, pipe, pulse, matcher.

*The student now knows:* Today’s analysis is a pipeline of filters in order, and each pipe has one reader. The heat stream needs a heat input, a matcher that pairs pulses with heat, and a match log.

> Today’s analysis is a pipeline. Each step is a filter, one code module that does one step and passes its output down a pipe to the next filter, and each pipe has one reader. The optical input turns the camera’s raw frames into frames, normalize evens them out, the detector finds each dim of the star as a pulse, and the report writes one line per pulse. To add the heat stream Kite needs a heat input filter, a matcher, matchHeat, that pairs each pulse with the heat readings in a window of 100 ms around it, and a match log. Predict what that costs, then run it.

## Diagnose

*A question to answer.*

> Kite adds the heat stream to today’s pipeline. Which existing modules must change?

> None: new filters are added beside it.

> The report, because its input now comes from the matcher.

> Every filter.

## Kite, in the coach panel (mission mode) · kite

*New words:* change-count.

> This is the change count: it lists what a change touches, module by module, from modules edited to public contracts changed. Run the heat stream on today’s pipeline and read its count.

## Diagnose

> Run the heat stream on today’s pipeline

## Diagnose, change count

*New words:* layer.

*The student now knows:* Adding the heat stream to the pipeline edits the report: its input moves to the matcher.

> Adding the heat stream to today’s pipeline

> Adding the heat stream to today’s pipeline: 4 modules added, 1 existing module edited (report: its input now comes from matchHeat), no public contract changed and module rules hold. The replay gives 10 report lines of 10.

> Change count

> The crew’s module list, layer by layer. A module may use modules on its own layer or the layer just below it; a use that reaches further down breaks a module rule.

> Layer 1: the cameras’ drivers

> Layer 2: what the analysis takes its data from

> Layer 3: the analysis

> added

> edited

> public contract changed

> reads a changed format

> unchanged

> Pause

> Every module against each change

> What each change request shown so far does to every module of this design

> What this assumes

> The module list is the crew’s. A module counts as edited when what it uses, its settings or its public contract changes.

> A changed public contract counts once more, and every module that reads a format whose shape changed counts one.

> Added modules and added formats are listed, not counted: they are new code, not changes to finished code.

> Each count starts from the same design without the heat stream. Moving today’s pipeline to another style is a one-time cost these counts leave out.

> A new optical camera comes with its own driver; what has to change is whatever reads its raw format.

> The replay is one Architecture Studio run of last night’s optical frames: one frame every 10 ms for 100 ms.

## Diagnose

> A pipe in this pipeline has one reader. The matcher needs the pulses, so it has to sit in the pipe between the detector and the report, and the report’s input moves.

> Right. The report still writes one line per pulse, but it now takes its pulses from the matcher, and that is an edit to a module that was finished.

> Normalize and the detector produce what they always did. Only the module after the new filter feels it.

## Diagnose

*A question to answer.*

> What makes adding a stream cost an edit here?

> Each filter is wired to the next, so a filter put in between changes the next one’s input.

> The heat camera has its own format.

> The pipeline is too slow.

## Diagnose

> Right. In a pipeline the order of the filters is part of the design, so adding a step moves a connection.

> Its format is handled by its own input filter, which is new anyway. The edit lands on the report.

> Nothing here is about time. The count is about which finished modules have to change.

## Diagnose, the card that arrives

> What you watched has a name: Pipes and filters.

> Pipes and filters

> Pipeline

> Each filter takes a stream of data in, does one step and passes its output down a pipe to the next filter. A filter knows nothing about the filters before or after it.

> The galley’s water line: a sediment filter, a carbon filter, then a heater, joined by pipes. Adding a softener means cutting the pipe before the heater and joining it again.

> The filters’ order is part of the design: a new step in the middle rewires the step after it, and a part that fails mid-run leaves half-processed data in the pipes.

> Each filter can be written, tested and replaced on its own.

## Design

> Choose how the heat stream joins the analysis and predict what it costs, then build it in Architecture Studio or with simple controls. The coach beside the Studio lists what to do.

> When Sophia’s heat camera joins the analysis before dawn, the change edits as few existing modules as it can, changes no public contract and breaks no module rule, and last night’s replay gives the same optical report.

## Design, Studio frame (locked)

> The Architecture view of today’s pipeline.

## Design, coach panel

*New words:* repository, store, adapter, observation.

*The student now knows:* The heat stream can join as filters or through a shared repository with an adapter per camera.

> Your plan

> Two designs can take the heat stream. Pipes and filters keeps today’s pipeline and adds filters. A shared repository moves the analysis onto one store that every module reads and writes, with an adapter per camera that turns its raw format into observations in the store.

## Design, coach panel

*A question to answer.*

> Choose the design you will build, and predict what two changes edit in it, counted from that design without the heat stream. The Studio and the change count stay still until you commit.

> I will build

> pipes and filters

> a shared repository

> Adding the heat stream edits this many existing modules

> 0

> 1

> 2

> Widening the matcher’s window from 100 to 200 ms edits this many

> 0

> 1

> 2

> Commit my plan

> Choose a design and both numbers, then commit.

## Design, coach panel

*The student now knows:* The student committed a plan and predicted two counts.

> Plan committed. You can change the design now, and the change count reacts to every change you make.

> Your plan: I will build pipes and filters; adding the heat stream will edit 1 existing module, and widening the window 1.

## Handbook, the cards that arrive in Design

*New words:* intermediary.

> Shared repository

> Repository

> Components share data through one central store: writers put records in, readers take the records they need out, and no component calls another.

> The ship’s cargo manifest: the loaders write each crate in, and the galley and the medic each read the crates they care about. A new reader adds no change to the loaders.

> Every reader depends on the store: when it is slow or fails, every reader waits, and a change to a record’s format reaches every reader of it.

> A new writer or reader joins without changing the others.

> Layers

> Modules are grouped into layers, and a module may use only modules on its own layer or the layer just below it.

> The bridge display sits on the ship’s records, which sit on the sensors. A new sensor changes the records layer, and the display never notices.

> Every request passes each layer in between, and a use that reaches further down lets the next change reach further too.

> A change to a lower layer stops at the layer above it.

> Use an intermediary

> Adapter

> A modifiability tactic: put a part between two others, so that a change on one side stops at the part in between. It comes from Software Architecture in Practice; the SE Book’s tactics chapter covers availability and performance only.

> The heat input filter and the heat adapter are intermediaries: when a camera’s raw format changes, only they change.

> Every intermediary is one more part to build, run and keep in step.

## Design, coach panel

*New words:* architecture-review, module-rules-check, compare-versions.

> Build a design that adds the heat stream. The style control below builds each style in the Studio, and each style keeps its own module list in the Studio’s Architecture review.

> build a design that adds the heat stream

> Check that no module skips a layer: the module rules check in the Studio’s Architecture review lists every use that reaches further down, and the change count names any rule broken.

> check that no module skips a layer

> Compare your design with the design without the heat stream: save it as a version in the Studio, then open Compare versions. The change count’s “Add the heat stream” shows the same difference, module by module.

> compare your design with the design without the heat stream

> Read the change count for each change request on your design: adding the heat stream, widening the window and replacing the optical camera.

> read the change count for each change request

> The Studio’s own guide at the lower left, which counts “Step … of 8”, is not part of this exercise. You can ignore it.

> How does the heat stream join the analysis?

> Pipes and filters: a heat input filter, and a matcher in the pipe before the report

> A shared repository: every module reads and writes one store, with an adapter per camera

> Read the cards for pipes and filters and shared repository.

> Simple controls

> The heat stream joins the analysis through

> pipes and filters

> a shared repository

> Change request to count

> Add the heat stream

> Widen the match window

> Replace the optical camera

## Design, change count

*The student now knows:* The student’s design met the card: no contract changed, no rule broken, the replay whole. The student counted the change requests on their own design.

> Adding the heat stream

> Adding the heat stream: 4 modules added, 1 existing module edited (report: its input now comes from matchHeat), no public contract changed and module rules hold. The replay gives 10 report lines of 10.

> opticalInstrument unchanged

> heatInstrument added

> opticalInput unchanged

> heatInput added

> normalize unchanged

> detectPulses unchanged

> report edited: its input now comes from matchHeat

> matchHeat added

> matchLog added

> Running live tonight, the match log pairs each dim of the star with the heat camera’s readings: no plate warms as it closes.

> Widening the match window from 100 to 200 ms

> Widening the match window from 100 to 200 ms: 1 existing module edited (matchHeat: its window changed from 100 to 200 ms), no public contract changed and module rules hold. The replay gives 10 report lines of 10.

> opticalInstrument unchanged

> heatInstrument unchanged

> opticalInput unchanged

> heatInput unchanged

> normalize unchanged

> detectPulses unchanged

> report unchanged

> matchHeat edited: its window changed from 100 to 200 ms

> matchLog unchanged

> Replacing the optical camera

> Replacing the optical camera: 1 existing module edited (opticalInput: it reads the optical camera’s raw format, which changed), no public contract changed and module rules hold. The replay gives 10 report lines of 10.

> opticalInstrument unchanged

> heatInstrument unchanged

> opticalInput reads a changed format: it reads the optical camera’s raw format, which changed

> heatInput unchanged

> normalize unchanged

> detectPulses unchanged

> report unchanged

> matchHeat unchanged

> matchLog unchanged

> Adding the heat stream

> Adding the heat stream: 4 modules added, no existing module edited, no public contract changed and module rules hold. The replay gives 10 report lines of 10.

> opticalInstrument unchanged

> heatInstrument added

> opticalAdapter unchanged

> store unchanged

> heatAdapter added

> normalize unchanged

> detectPulses unchanged

> report unchanged

> matchHeat added

> matchLog added

> Running live tonight, the match log pairs each dim of the star with the heat camera’s readings: no plate warms as it closes.

> Widening the match window from 100 to 200 ms

> Widening the match window from 100 to 200 ms: 1 existing module edited (matchHeat: its window changed from 100 to 200 ms), no public contract changed and module rules hold. The replay gives 10 report lines of 10.

> opticalInstrument unchanged

> heatInstrument unchanged

> opticalAdapter unchanged

> store unchanged

> heatAdapter unchanged

> normalize unchanged

> detectPulses unchanged

> report unchanged

> matchHeat edited: its window changed from 100 to 200 ms

> matchLog unchanged

> Replacing the optical camera

> Replacing the optical camera: 1 existing module edited (opticalAdapter: it reads the optical camera’s raw format, which changed), no public contract changed and module rules hold. The replay gives 10 report lines of 10.

> opticalInstrument unchanged

> heatInstrument unchanged

> opticalAdapter reads a changed format: it reads the optical camera’s raw format, which changed

> store unchanged

> heatAdapter unchanged

> normalize unchanged

> detectPulses unchanged

> report unchanged

> matchHeat unchanged

> matchLog unchanged

## Design, coach panel · sophia

> They stay cold. The plates don’t soak up the light, they throw it back. They’re mirrors.

## Kite, in the coach panel (mission mode) · kite

> This is the module rules check: it reads which code module may use which, layer by layer, and lists every use that skips a layer. Run it on your design now.

## Kite, in the coach panel (mission mode) · kite

> Compare versions puts two saved versions side by side and lists every part that differs. Save your design as a version, then compare it with the design without the heat stream.

## Design, coach panel after a failing run

> Follow the heat camera’s data from its raw format to the match log. Which module turns the raw format into readings, which modules read them, and does a finished module have to change?

> Layers

> Modules are grouped into layers, and a module may use only modules on its own layer or the layer just below it.

> The bridge display sits on the ship’s records, which sit on the sensors. A new sensor changes the records layer, and the display never notices.

> Every request passes each layer in between, and a use that reaches further down lets the next change reach further too.

> A change to a lower layer stops at the layer above it.

> A New Instrument counts changes against the crew’s module list, so it keeps the modules as they are named there.

## Design, coach panel

*A question to answer.*

> Your design passes. Why does it pass the card?

> Each camera’s raw format stays behind its own input filter or adapter, and no finished module’s public contract changes.

> It has fewer boxes.

> No existing module had to change.

## Design, coach panel

> Right. A module of its own handles the new camera’s format, so the finished modules keep what they promise, and no module skips a layer to reach a camera.

> Box counts are not the measure. The card counts public contracts, module rules and the replay.

> In the pipeline the report’s input moved, and the pipeline passes too. The card asks for no changed public contract, not for no edit.

## Decide

> Your plan in Design: I will build pipes and filters; adding the heat stream will edit 1 existing module, and widening the window 1.

## Decide, the predicted cells

> Predict this cell before the table shows it. Modifiability: Adding the heat stream

> Right. Your design’s cell shows 1 module edited: report.

> Your design’s cell shows 1 module edited: report. Compare it with your prediction in the table below.

> Predict this cell before the table shows it. Modifiability: Widening the match window from 100 to 200 ms

> Right. Your design’s cell shows 1 module edited: matchHeat.

> Your design’s cell shows 1 module edited: matchHeat. Compare it with your prediction in the table below.

## Decide, quality impact table

*The student now knows:* The table shows the student’s row and the other passing row.

> Each design counted against the card: what each change touches, and the module rules it breaks. Read your own row, then write what your decision costs.

> Modifiability

> Adding the heat stream

> Modifiability

> Widening the match window from 100 to 200 ms

> Modifiability

> Replacing the optical camera

> Modifiability

> Module rules broken

> Availability

> A part fails mid-run

> Today’s pipeline, no heat stream (as found)

> No heat stream

> No heat stream

> 1 module: its input filter

> 0

> Half-processed data stays in the pipes

> Pipes and filters with the heat stream

> 1 module edited: report

> 1 module edited: matchHeat

> 1 module: its input filter

> 0

> Half-processed data stays in the pipes

> Shared repository, an adapter per camera

> 0 modules edited

> 1 module edited: matchHeat

> 1 module: its adapter

> 0

> Every reader waits on the store

> Shared repository, the matcher reading the heat camera directly

> 0 modules edited

> 1 module edited: matchHeat

> 1 module: its adapter

> 1

> Every reader waits on the store

> Each count starts from the same design without the heat stream. Moving today’s pipeline onto a store is a one-time cost this table leaves out.

> A module counts as edited when what it uses, its settings or its public contract changes; a module that reads a format whose shape changed counts too.

> A part failing mid-run is argued from each style, not run.

## Decide, decision record

*The student now knows:* The record’s decision keeps each camera behind its own input filter or adapter.

> write the cost you accept and complete your decision record

> Decision record

> Driver: When Sophia’s heat camera joins the analysis before dawn, the change edits as few existing modules as it can, changes no public contract and breaks no module rule, and last night’s replay gives the same optical report.

> Decision: Add the heat stream as filters: a heat input filter turns the camera’s raw format into readings, and a matcher in the pipe before the report pairs each pulse with the heat around it.

> Mechanism: In a pipeline each filter is wired to the next, so a new filter in between moves the next one’s input. A shared store keeps writers and readers apart, at the price of one part every reader waits on.

> Alternative considered: Shared repository, an adapter per camera: meets the card; adding the heat stream: 0 modules edited; widening the match window from 100 to 200 ms: 1 module edited: matchHeat; replacing the optical camera: 1 module: its adapter; module rules broken: 0; a part fails mid-run: Every reader waits on the store

> Cost accepted: One edit to the report.

> The run that could have proved it wrong: Add the heat stream on Pipes and filters with the heat stream, your design

> Reverse it if: A second team needs to replay old observations with new questions

> Add the heat stream as filters: a heat input filter turns the camera’s raw format into readings, and a matcher in the pipe before the report pairs each pulse with the heat around it.

> Move the analysis onto a shared store: an adapter per camera turns its raw format into observations in the store, and every analysis module reads and writes through the store.

## Decide, decision record

*A question to answer.*

> The cost you accept, with a number from your row of the table

> What your design gives up against the other design that meets the card

> Which number in your row of the table shows this cost? Add it, or save again to keep your words.

## Decide, decision record

*A question to answer.*

> Which of your runs could have proved this decision wrong?

> Add the heat stream on Today’s pipeline, no heat stream (as found)

> Add the heat stream on Pipes and filters with the heat stream, your design

> Widen the match window on Pipes and filters with the heat stream, your design

> Replace the optical camera on Pipes and filters with the heat stream, your design

> Add the heat stream on Shared repository, an adapter per camera

> Widen the match window on Shared repository, an adapter per camera

> Replace the optical camera on Shared repository, an adapter per camera

## Decide, decision record

> Right. That count ran on your own design, and it could have shown a changed contract or a broken rule. It did not.

> That run counted Today’s pipeline, no heat stream (as found), not your design, so nothing it showed could prove your decision wrong.

## Decide, decision record

*A question to answer.*

> Reverse this decision if

> A second team needs to replay old observations with new questions

> The analysis must keep up with a stream faster than the store can write

> A part fails mid-run

## Decide

> Modifiability

> Changeability

> How easily a class of changes can be made to a system, often measured by which modules a change must touch, or must not touch.

> A new menu format for the galley should change the module that reads menus and nothing else.

> A design that makes one kind of change cheap can make another dearer. Count the changes the crew expects, not every change.

> Add the heat camera to the analysis

## Guard, Kite · kite

*The student now knows:* Kite let the matcher read the heat camera’s raw format directly.

> I let the matcher read the heat camera’s raw format directly, which skips a conversion. I replayed last night’s data and the report came out identical.

## Guard, beside Kite’s patch

> Compare Kite’s patch to your design

> The Python preview is unavailable. Compare what matchHeat uses in the Studio’s Architecture review.

## Guard

*The student now knows:* The student named the decision as the broken line.

*A question to answer.*

> Which line of your decision record does Kite’s patch break?

> Driver: When Sophia’s heat camera joins the analysis before dawn, the change edits as few existing modules as it can, changes no public contract and breaks no module rule, and last night’s replay gives the same optical report.

> Decision: Add the heat stream as filters: a heat input filter turns the camera’s raw format into readings, and a matcher in the pipe before the report pairs each pulse with the heat around it.

> Mechanism: In a pipeline each filter is wired to the next, so a new filter in between moves the next one’s input. A shared store keeps writers and readers apart, at the price of one part every reader waits on.

> Alternative considered: Shared repository, an adapter per camera: meets the card; adding the heat stream: 0 modules edited; widening the match window from 100 to 200 ms: 1 module edited: matchHeat; replacing the optical camera: 1 module: its adapter; module rules broken: 0; a part fails mid-run: Every reader waits on the store

> Cost accepted: One edit to the report.

> The run that could have proved it wrong: Add the heat stream on Pipes and filters with the heat stream, your design

> Reverse it if: A second team needs to replay old observations with new questions

## Guard

> The driver still says what the crew needs. The patch changes the design underneath it.

> Your decision kept each camera behind its own input filter or adapter. The patch lets the matcher reach past it.

> That line is what the counts showed about pipelines and stores, and it is still true. The patch changes your design, not how the styles work.

> The alternative is still the other design that meets the card. The patch changes your own design.

> The cost you accepted is unchanged. What the patch breaks is the decision itself.

> Your count still shows your design meeting the card. Kite’s patch is a different design, and nobody has counted it yet.

> That line names what would make you reverse the decision, and none of it happened. Kite changed the design, not the ship.

## Guard, Kite · kite

> Which check should I run before we go live?

## Guard

*A question to answer.*

> Which check should I run before we go live?

> Replay last night’s data and compare the report

> Count what widening the window touches

> Run the module rules check

## Guard

> Passed. This check never looks at which module uses which. Here is what it missed.

> Adding the heat stream: 4 modules added, 1 existing module edited (report: its input now comes from matchHeat), no public contract changed and 1 module rule broken (matchHeat on layer 3 uses heatInstrument on layer 1). The replay gives 10 report lines of 10.

> Choose another check.

> Failed: matchHeat on layer 3 uses heatInstrument on layer 1.

> Ask Kite to repair

> Kite’s repair passed: the module rules check is clean, and the replay still gives 10 report lines of 10.

## Guard, Kite · kite

> You caught a layer bypass. The matcher reads the heat input’s readings again, and the module rules check is clean.

> You caught a layer bypass. The matcher reads heat observations from the store again, and the module rules check is clean.

## Exercise room

> A New Instrument Before Dawn is done. Continue to the bridge.
