# Stargazer, exercise 2 (A New Instrument Before Dawn): the script

Generated from `js/voidbound/exercises/new-instrument-board-script.mjs` by `node scripts/write-stargazer-exercise-2-script.mjs`. Edit the data, then run the script; a test fails when this file and the data differ.

Each line: its key, the speaker, the feeling for voice and face, and the words. `{name}` is filled from the student’s own replays and Kite’s clock. Which line is said when is the logic’s (`new-instrument-board-understand.mjs`, `-requirements.mjs`, `-goals.mjs`, `-ending.mjs`); the ledger’s paths (`new-instrument-board-ledger.mjs`) play every line in order. All lines are on screen as text until they are recorded.

## Recording changes

Kite’s `d-g1-2` now gives Sophia’s minimum heat coverage and asks how it affects the reporting deadline.

The board also retires `x-g2-copy-1`. Even a copied branch changes Report. The forecast now leads to the build decision without that recap.

### Original caption for the retired recap

- `x-g2-copy-1` **Kite**: You took my idea: {designMinutes} minutes, and nothing that works is touched.

## Understand

### Sophia shows the report

- `u-open-1` **Sophia** (glad to see the student, a warm smile on the thanks): There you are. Thank you for the air.
- `u-open-1b` **Sophia** (lit up by the heat camera, then gently asking): I’ve waited a long time to point a heat camera at that star. But before it goes in, read something with me.
- `u-open-2` **Sophia** (warm, showing): This is the star’s last whole count, as our software wrote it from the ship’s telescope.
- `u-open-3` **Sophia** (warm, counting along): You know how the star counts: two dims, a pause, three dims, a pause, five.
- `u-open-3b` **Sophia** (warm, showing): Each group is a burst, and each burst gets one line.
- `u-line-5` **Sophia** (glad they found it, serious about the twelve, never cold): Yes, that one. Twelve. The star has never done twelve: I counted that burst myself, and it was eleven.
- `u-line-7-first` **Sophia** (impressed and warm, then pointing): Nineteen, where seventeen belongs. You read further than I did. Two lines up there’s a twelve: that’s where I stopped.
- `u-line-7-after` **Sophia** (impressed, a little uneasy): Nineteen for seventeen: you read further than I did. I stopped at the twelve. Two wrong lines, then.
- `u-line-8` **Sophia** (gentle): Nineteen is right there. Look one line up.
- `u-line-other` **Sophia** (kind, patient): That one’s right. Take your time: from the top, two, three, five, seven.
- `u-close-1` **Sophia** (caring, earnest, eyes on the student): I want to believe what the heat camera shows us. If our software miscounts with one camera, I can’t trust it with two.
- `u-close-2` **Sophia** (asking for help, warm): So help me first: find where the twelve comes from. Then we add the heat camera.
- `u-q-before` **Student**: Has it ever miscounted before?
- `u-a-before` **Sophia** (puzzled, honest): Never. Years of counts from the lunar base, same telescope, same software. Something’s different since we came here, and I don’t know what.
- `u-close-3` **Sophia** (warm, handing over): I only read what it writes. Kite built it. He’ll show you the inside.

### Kite’s walk along the chain

- `w-1a` **Kite**: This row is the software that wrote that report. The crew calls it the chain.
- `w-1b` **Kite**: It starts at the camera on the ship’s telescope and ends at Report.
- `w-2` **Kite**: Twenty times a second the camera takes a picture of the star. One picture is a frame.
- `w-3a` **Kite**: Each box in between is one step.
- `w-3b` **Kite**: To see what each should do, follow the star’s first burst through them: two dims, and it came out right.
- `w-4a` **Kite**: Calibrate corrects the camera’s reading.
- `w-4b` **Kite**: A camera sees a faint glow of its own, even in the dark, and Calibrate subtracts it from every frame.
- `w-5a` **Kite**: Drop damaged. Each frame carries a checksum: a number the camera worked out from its pixels when it took the picture.
- `w-5b` **Kite**: A frame that arrives damaged no longer fits it, and is thrown away.
- `w-6a` **Kite**: Measure turns each frame into one number: how bright the star is.
- `w-6b` **Kite**: The number drops while a plate covers the star.
- `w-7` **Kite**: Detect dims finds each dip in those numbers and hands on one dim for it.
- `w-8` **Kite**: Count bursts adds up the dims until none has come for a second and a half. Two, and Report writes line one.
- `w-9a` **Kite**: Engineers call each step a filter, and each line between two boxes a pipe.
- `w-9b` **Kite**: A pipe carries items along in order and changes none of them.

### The search, in any order

- `u-task-1` **Kite**: Somewhere along this chain an eleven became a twelve.
- `u-task-2` **Kite**: Press a pipe: the panel below shows what went through it during burst five. Press a filter to hear its job.
- `u-q-start` **Student**: Where would you start?
- `u-a-start` **Kite**: From Report backwards, each pipe tells you whether the mistake is before it or after it. From the camera forwards, you follow the frames.
- `u-see-1` **Kite** (alert): Straight from the camera, as it took them.
- `u-see-2` **Kite**: Out of Calibrate, on the way into Drop damaged.
- `u-see-3` **Kite**: Out of Drop damaged: what it let through.
- `u-see-4` **Kite**: Out of Measure: one number for each frame.
- `u-see-5` **Kite**: Out of Detect dims: one dim for each dip it found.
- `u-see-6` **Kite**: Out of Count bursts, on its way to the report.
- `u-more-calibrateA` **Kite**: It changes every pixel a little. Then it writes the frame out again.
- `u-more-dropA` **Kite**: It works out each frame’s checksum again and compares. A frame that fits goes on untouched.
- `u-more-measureA` **Kite**: It adds up the star’s light in each frame. It doesn’t look at checksums.
- `u-more-detect` **Kite**: It reads the numbers one after another. It never sees a frame.
- `u-more-count` **Kite**: It waits a second and a half after the last dim. Then it hands Report the number.
- `q-calibrate` **Kite**: Before Calibrate, one frame doesn’t fit its checksum. After it, every frame does, and one is still black. What did Calibrate do?
- `a-cal-repaired` **Student**: It repaired the frame.
- `a-cal-checksum` **Student**: It gave every frame a new checksum.
- `a-cal-count` **Student**: Nothing: the count in the panel below is wrong.
- `u-cal-repaired` **Kite**: You thought Calibrate mended it. But the frame is still black: nothing was mended.
- `u-cal-checksum` **Kite**: Yes.
- `u-cal-count` **Kite**: You doubted the instrument. It counts what’s in the pipe: press both pipes again and compare.
- `u-cal-why` **Kite**: Calibrate changes every pixel a little, so the camera’s checksum would no longer fit. It works out a new one for every frame it writes.
- `q-measure` **Kite**: And Measure, after it: what does a black frame do to the count?
- `a-measure-zero` **Student**: It adds a dip: no light reads as zero.
- `u-measure-zero` **Kite**: Yes: a dip one frame long.
- `a-measure-skip` **Student**: Nothing: Measure skips a black frame.
- `u-measure-skip` **Kite**: It skips nothing: one frame in, one number out. The pipe after Measure shows that number.
- `a-measure-short` **Student**: Nothing: one black frame is too short to count as a dim.
- `u-measure-short` **Kite**: You thought one frame is too short to matter. But a black frame reads zero, and Detect dims hands on a dim for every dip.
- `u-change-q` **Kite**: What would you change?
- `a-change-move` **Student**: Move a filter.
- `a-change-change` **Student**: Change a filter.
- `u-change-change-1` **Kite**: That would work: I could teach Drop damaged to look for black frames.
- `u-change-change-2` **Kite**: But changing a filter that works costs me five minutes, plus running the whole count again.
- `u-change-change-3` **Kite**: Moving one costs me a minute. Try the move first.
- `u-change-move` **Kite**: Choose a filter, press Move beside it, then press the pipe it should sit in.
- `u-replay-go` **Kite**: Replay and see.
- `u-hint-compare` **Kite**: You’ve looked into four pipes. Look into the last two as well, and see what changes from one pipe to the next.

### The move

- `u-refused-1` **Kite**: That doesn’t fit: {filter} can’t read {carries}. Each filter takes one kind of item.
- `u-refused-2` **Kite**: You wanted {filter} somewhere it could still help, I think. Only filters that take and send the same kind can swap.
- `u-ports` **Kite**: The small squares on a box are its ports: items come in at an input port and go out at an output port.
- `u-moved` **Kite**: Both filters take frames in and hand frames on, so the pipes still fit. Neither filter changed.
- `q-fix` **Kite**: Before you replay the whole count: which lines do you expect to change? Press them, or None.
- `u-fix-both` **Kite** (pleased): Both, as you expected.
- `u-fix-five-only` **Kite**: Line five is eleven again. And line seven changed too: it said nineteen, for the burst with two damaged frames.
- `u-fix-other` **Kite**: Two lines changed: five from twelve to eleven, seven from nineteen to seventeen. Those bursts had the damaged frames.
- `u-plausible` **Kite**: Nineteen is a prime, so it looked right. Only checking every line against the primes in order caught it.
- `u-sophia-fixed` **Sophia** (relieved, warm): Two, three, five, seven, eleven… all thirty-seven, in order. Thank you.
- `u-cause` **Kite**: Why now? The order was wrong for years, but no frame came in damaged until the rock hurt the data line.
- `q-order` **Kite**: Both filters take frames, so either order fits. Why did the order matter?
- `a-order-broke` **Student**: Calibrate damaged the frame.
- `u-order-broke` **Kite**: You thought Calibrate did the damage. The frame was black before it, straight from the camera. Calibrate only made it look whole.
- `a-order-checksum` **Student**: Drop damaged needs the camera’s own checksum, and Calibrate replaces it.
- `u-order-checksum` **Kite**: Yes.
- `a-order-kind` **Student**: Calibrate hands on a different kind of item.
- `u-order-kind` **Kite**: Both pipes carry frames: that’s why either order fits. What Calibrate replaces is the checksum, not the kind.
- `u-replay-early` **Kite**: Same report as before: nothing on the chain has changed yet.
- `u-count-lamp` **Kite**: That lamp is Count. After every replay it says whether the report’s lines are the primes.
- `u-move-back` **Kite**: That’s the order it had. Replay it and the twelve comes back.

## Requirements

### Kite opens the phase

- `r-open` **Kite**: Now the heat camera: by dawn the chain has to read it too.
- `r-open-2` **Kite**: Before you design anything, ask Sophia and Mara what they need.
- `k-rename` **Kite**: I’ll call the optical camera’s format A and the heat camera’s B.
- `k-rename-2` **Kite**: The three filters that take frames read only A, so from now on they carry its letter.

### Talking to Sophia

- `s-open-1` **Sophia** (glad, lit up by the heat camera): Ask me anything. The heat camera is how we find out what those plates do with all that light.
- `s-q-see` **Student**: Heat in the report: what exactly do you want to see there?
- `s-a-see-1` **Sophia** (focused, hands shaping it): For each burst: how warm a plate is while it’s closed, and whether that’s warmer than just before.
- `s-a-see-2` **Sophia**: One line per burst, count and heat side by side. Not a second report I’d line up by eye.
- `s-q-when` **Student**: At dawn you’ll be watching the star yourself. When do you need each burst’s line?
- `s-a-when-1` **Sophia** (animated): Before the next burst is over. I count along, and the bursts are only two and a half seconds apart.
- `s-q-every` **Student**: The heat camera is new out there. Do you need a heat reading for every single dim?
- `s-a-every-1` **Sophia** (thoughtful): I’d like every dim, but nine in ten is enough. Each line averages its burst, and losing one dim in ten barely moves it.
- `s-close` **Sophia** (warm, a smile on the thanks, hopeful): Thank you for asking first. Get this right, and I’ll have both cameras on a whole count for the first time.

### Talking to Mara

- `m-open-1` **Mara** (busy, matter-of-fact, kind): Tonight the chain runs on the survey probe and reads its two cameras. Its optical one is the same as our telescope’s.
- `m-open-2` **Mara**: The probe’s been out an hour and caught the count’s last four bursts on both cameras.
- `m-q-format` **Student**: Is the heat camera the same kind as the optical one?
- `m-a-format-1` **Mara** (firm, not unfriendly): No. It writes its frames in its own format. Its firmware is sealed in the probe, and nobody changes it out there.
- `m-a-format-2` **Mara**: So the chain reads what the camera gives it. That one isn’t up for discussion.
- `m-q-data` **Student**: What does the heat camera’s data look like next to the optical camera’s?
- `m-a-data-1` **Mara** (precise): Optical sends twenty frames a second. Heat sends ten, and each one arrives about three tenths of a second late.
- `m-a-data-2` **Mara**: Its line stalls every half minute or so, up to two point four seconds. And it was switched on only tonight.
- `m-q-time` **Student**: Kite has to write whatever we design. How much of his time is there before dawn?
- `m-a-time-1` **Mara** (planning out loud): About ten minutes to write and test a filter, five to change one that works, one to rewire.
- `m-a-time-2` **Mara**: Dawn is seventy of his minutes away. Anything he changes that works, he checks on the whole count again.
- `m-q-after` **Student**: Once the heat camera works, what else is coming for this chain?
- `m-a-after-1` **Mara** (looking forward): More instruments, one at a time, as I get each one working. Each in its own format, I expect.
- `m-a-after-2` **Mara**: And after tonight I’ll replace the optical camera with the newer model. It writes a different raw format.
- `m-q-where` **Student**: What will the chain run on, out on the probe?
- `m-a-where-1` **Mara**: The probe has two processors, beside its cameras. The chain gets the first; the second is the probe’s spare.
- `m-close` **Mara**: Good luck with it. A replay will tell us what your design costs, tonight and later.

### A word from Malik, and Kite’s idea

- `k-malik-0` **Malik** (steady, protective of his probe): One thing before you design. The survey probe’s second processor is its spare: if the first one quits, I steer with it.
- `k-malik-2` **Malik**: Without it, the probe drifts into the plates. Heat fits on the first one. If something later needs the spare, ask me.
- `k-idea` **Kite** (eager, a little proud): An idea of mine: copy the old filters for the heat format. Quick to write, quick to run, and nothing that works gets touched.

### Building the two scenarios

- `sc-intro-1` **Kite**: Three scenarios: one for modifiability, what a change costs; two for performance, whether the chain keeps up.
- `sc-intro-2` **Kite**: Fill in the first one.
- `sc-c-stim-ok` **Sophia** (pleased): Yes. The heat camera first, and after it whatever Mara gets working.
- `sc-c-stim-camera` **Mara**: You remembered my newer camera. But that comes after tonight, and this scenario is about tonight, once heat is built. Keep it for the record.
- `sc-c-stim-fault` **Kite**: That’s a fault, like the drills on the air. This scenario is about a change somebody asks for.
- `sc-c-meas-ok` **Mara**: Good. The next one inside what’s left of the seventy minutes: that’s the number I’ll be watching.
- `sc-c-meas-boxes` **Kite**: Boxes cost me different amounts of time: rewiring one minute, a new filter ten. Count my minutes instead.
- `sc-c-meas-speed` **Kite**: That’s how fast it works, not what a change costs. It belongs in the other scenario.
- `sc-p-parts` **Kite**: Two scenarios for keeping up: heat late, and no heat. Pick the first one’s environment and each one’s measure, from the Facts page.
- `sc-p-ask` **Kite**: Those measures are Sophia’s to say, and you haven’t asked her yet. Ask her.
- `sc-p-again` **Sophia** (warm, glad to help): Of course. What do you need?
- `sc-c-ask` **Kite**: The first scenario needs two things from Mara: what else is coming, and how much of my time is left. Ask her first.
- `sc-c-ask-after` **Kite**: The first scenario needs to know what else is coming for this chain. Mara can tell you; ask her first.
- `sc-c-ask-time` **Kite**: The first scenario needs to know how much of my time is left before dawn. Mara knows; ask her first.
- `sc-m-again` **Mara** (busy, kind): Sure. What do you need?
- `sc-p-meas-ok` **Sophia** (pleased): Yes. Nine in ten is enough for me.
- `sc-p-meas-every` **Sophia** (gentle): I’d like every dim, but nine in ten is enough. Ask for every one, and a single stall fails it.
- `sc-p-meas-lag` **Kite**: Three tenths of a second is how late heat arrives, not how many dims get it. This measure counts dims.
- `sc-p-time-ok` **Sophia** (pleased): Yes. Before the next burst is over, so I can count along.
- `sc-p-time-dawn` **Sophia** (kind, firm): By dawn is too late for me. I count along: each line before the next burst ends.
- `sc-p-time-fast` **Kite**: Faster than Sophia needs. Her line is due before the next burst ends, about two and a half seconds.
- `sc-p-env-ok` **Kite**: Four bursts, 596 dims, both cameras. That’s where heat can be judged.
- `sc-p-env-whole` **Kite**: The whole count has no heat frames, so it can’t say how many dims get one. That’s the second row’s test.
- `sc-read-ok` **Sophia** (satisfied): That’s what I need, and on time. Mara?
- `sc-read-ok-mara` **Mara**: And the next instrument is in there, with Kite’s minutes. Go and design it.
- `sc-read-missing` **Kite**: {count} parts are still empty. Pick a card for each.
- `note-skipped` **Screen**: Skipped: the crew’s values and facts are filled in for you, and Kite’s idea is to copy the old filters.

## Design

### Kite opens the phase

- `d-open-heat` **Kite**: New in the diagram: the heat camera. Press it.
- `d-sources` **Kite**: Nothing takes its frames yet. A place where data enters the chain is a data source; this is the second.
- `d-sink` **Kite**: Where data leaves, at Report, is the data sink.
- `d-fold` **Kite**: To make room, I’ve folded the optical branch into one box. Press it to see its three filters for format A.
- `d-g1-1` **Kite**: First goal, what Sophia asked for: beside each count, how warm a plate is while it’s closed, and whether that’s warmer than just before.
- `d-g1-1-back` **Kite**: First goal, what Sophia asked for: her heat beside each count, as it stands on the Facts page.
- `d-g1-primes` **Kite**: And the whole count still has to give the primes.
- `d-g1-2` **Kite**: Sophia needs heat for at least nine in ten dims. How long can we wait and still get each report to her on time?
- `d-open-2` **Kite**: Press Filters on the diagram’s bar. Choose one, then press the pipe or the box it should follow.
- `d-palette-1` **Kite**: There are two ways to give the heat camera what the optical one has.
- `d-palette-1b` **Kite**: Three copies that read its own format, or general filters that every camera can use.
- `d-palette-2` **Kite**: I’d copy. It’s your call.
- `d-minutes` **Kite**: Load and minutes, below, adds up my minutes for this design.
- `d-clock` **Kite**: Replay whenever you want to see what a design does. It plays both recordings and costs nothing.
- `d-clock-2` **Kite**: I only spend my minutes when you say “Build it”.
- `d-lamps` **Kite**: After each replay the Scenarios page says which scenarios hold; the Heat and Dawn lamps say it at a glance.
- `d-match` **Kite**: Match holds each dim until its heat numbers come, but no longer than its window, the longest it may wait. Then it goes on.
- `d-match-2` **Kite**: Heat arrives late, so the window is yours to set. It starts at no wait.
- `d-store` **Kite**: The store keeps every reading written into it. Any filter can look readings up by time, whenever they arrive.
- `d-general-offer` **Kite**: That branch reads common frames now. Shall I switch the other branches the same way? One edit for me.
- `x-store-replaces` **Kite**: The store takes Count bursts’ place: it hands Report whole bursts itself.
- `d-change-first` **Kite**: Change what you like. Replays are free, and the table shows what each change would cost me.
- `x-edit-added` **Screen**: {filter} added.
- `x-edit-removed` **Screen**: {filter} removed.
- `x-edit-moved` **Screen**: {filter} moved.
- `x-edit-connected` **Screen**: {from} now feeds {filter}.
- `x-edit-disconnected` **Screen**: {from} no longer feeds {filter}.
- `x-edit-window` **Screen**: Match waits up to {window} ms now.
- `x-edit-runs-on` **Screen**: {filter} runs on processor {processor} now.
- `x-edit-general` **Kite**: Every branch reads common frames now.
- `x-undone` **Kite**: Taken back.
- `x-redone` **Kite**: Made again.
- `d-report-change` **Kite**: Report learns a heat column either way. That’s five of my minutes, whatever you choose, and it’s on the clock.

### Goal 2: both scenarios hold

- `x-g1-done` **Kite**: Every line has its heat, and the whole count still gives the primes. Goal one.
- `d-g2-1` **Kite**: Second goal: all three scenarios hold. The table shows my estimate for one more instrument.
- `x-g2-copy-2` **Kite**: One more instrument by copies: {nextEstimate} minutes more, with {leftAfter} left.
- `x-g2-general` **Kite**: The next instrument needs its Unpack and some wiring: {nextEstimate} minutes, with {leftAfter} left.
- `x-g2-store` **Kite**: With the store, the next instrument needs its Unpack and a pipe into the store: {nextEstimate} minutes, with {leftAfter} left.
- `x-g2-store-copies` **Kite**: With the store, the next instrument needs its own copies and a pipe into the store: {nextEstimate} minutes, with {leftAfter} left.
- `d-build-ask` **Kite**: Once I build, changes cost my minutes. Shall I build it?
- `d-build-ask-red` **Kite** (careful): Changing it doesn’t hold. Once I build, changes cost my minutes. Build it as it is, or change it first?
- `d-built` **Kite**: Built. {spentMinutes} of my minutes gone; {minutesLeft} left until dawn.
- `d-built-red-mara` **Mara** (even, not reproachful): Then the next instrument may miss dawn. Your call. It goes in the record.
- `d-sophia-heat` **Sophia** (hushed, holding back): Four bursts, and closed or open, the plates stay just as warm. I won’t say it out loud until a whole count agrees.

### Goal 3: the laser, alone

- `d-g3-mara-1` **Mara** (excited, practical): One more, if there’s time. The survey probe holds its distance with a ranging laser, a hundred readings a second.
- `d-g3-mara-2` **Mara**: Its log is in the probe’s recording too, in a format of its own: C. Sophia wants it.
- `d-g3-q` **Student**: Sophia, what would the laser tell you about the plates?
- `d-g3-sophia` **Sophia** (lit up): Whether a plate moves when it closes: its distance during the dim, against just before.
- `d-g3-kite-1` **Kite**: Format C’s filters are in Filters now. New control under my words: Runs on, which processor does a filter’s or a branch’s work.
- `k-malik-call` **Malik** (steady, wary): That’s my spare. What does the laser need it for?
- `k-malik-a` **Student**: Processor one can’t carry everything and keep up.
- `k-malik-b` **Student**: It doesn’t need it. I’ll put it back on processor one.
- `k-malik-ok-b` **Malik**: Thank you. I’d rather keep it free.
- `d-after-malik` **Kite**: Replay when you’re ready, and see what each processor carries.
- `k-malik-ok` **Malik**: Then it’s the laser’s tonight. If processor one quits, I take it back, and you lose the laser.
- `d-g3-built` **Kite**: Built. {minutesLeft} of my minutes to spare before dawn.
- `x-estimate-fewer` **Kite**: Two copies were enough; my estimate assumed three.
- `x-heat-order-risk` **Kite**: It holds, but heat’s Calibrate comes before its Drop damaged, the order that hid the twelve. It goes in the record as a risk.
- `x-heat-nodrop` **Kite**: One thing before you build: the heat branch has no Drop damaged. {damagedIn} damaged frames reached the report on the probe’s recording.
- `d-sophia-laser` **Sophia** (wonder, carefully kept): A few millimetres, at every burst. A plate that moves when it closes. I want the whole count before I believe it.

### Kite’s reaction to a replay: refused at the edit

- `x-refused-raw-1` **Kite**: You want {filter} to clean these too. But it reads common frames, and this pipe brings raw format {format}.
- `x-refused-raw-2` **Kite**: Something has to unpack them first.
- `x-refused-copy` **Kite**: {filter} reads one camera’s format, and this pipe brings raw format {format}. A copy reads one format only.
- `x-refused-sample` **Kite**: {filter} reads a raw format, and where you put it the pipe carries {carries}.
- `x-refused-next` **Kite**: Then {filter}, after it, would get {carries}, which it can’t read.
- `x-refused-remove` **Kite**: Without that filter, {filter} would get {carries}, which it can’t read.
- `x-refused-connect` **Kite**: That pipe can’t end there: {filter} can’t read {carries} on that port.
- `x-refused-port` **Kite**: {filter} has no free input port: {uses} already feeds it.
- `x-two-ports` **Kite**: A second stream needs a filter with two input ports: it matches each dim with the readings from the same moment. Look in Filters.
- `x-refused-other` **Kite**: That can’t go there: {filter} can’t read {carries}.
- `x-refused-number` **Kite**: Nothing is left to measure there: each item is one number already. Leave Measure out and carry that pipe on.
- `x-refused-fixed` **Kite**: That can’t be done: {reason}.

### Kite’s reaction to a replay: before the recordings

- `x-open-in` **Kite**: A filter is in place, but one of its input ports has no pipe; the diagram shows which. Nothing would reach it.
- `x-open-out` **Kite**: {filter} makes its items, and its output goes nowhere. Connect it to whatever needs them.
- `x-open-join` **Kite**: {filter}’s output goes nowhere: no box in the chain has an input port free.
- `x-miss-opt-drop` **Kite**: The optical branch has no Drop damaged now. The probe’s weak short-range antenna damages frames too.
- `x-miss-opt-cal` **Kite**: No Calibrate on the optical branch. Without it, the camera’s own glow creeps up, and Measure counts it as plate light.
- `x-miss-opt-measure` **Kite**: No Measure on the optical branch. Detect dims needs one number per frame, and nothing makes it now.
- `x-miss-heat` **Kite**: The heat branch has no Measure. Match needs one number per frame, and nothing makes it.
- `x-twice-drop` **Kite**: Drop damaged is in the {branch} branch twice. The second only meets frames the first let through, and costs me minutes and processor time.
- `x-twice-cal` **Kite**: Calibrate is in the {branch} branch twice. The second takes the camera’s own glow off again, from frames that no longer have it.

### Kite’s reaction to a replay: the whole count

- `x-broken-order-1` **Kite**: You kept Drop damaged, so you expected it to catch the damaged frames. But it comes after Calibrate again.
- `x-broken-order-2` **Kite**: Look at the report: the twelve is back. Calibrate wrote the damage away again.
- `x-broken-order-skipped-1` **Kite**: Drop damaged A comes after Calibrate A on the optical branch, so it can’t catch the damaged frames.
- `x-broken-order-skipped-2` **Kite**: Look at the report: line five says twelve. Calibrate wrote the damage away before Drop could see it.
- `x-broken-after-measure-1` **Kite**: Drop damaged is in, after Measure. You likely thought anywhere before Detect would do.
- `x-broken-after-measure-2` **Kite**: Measure makes one number per frame and carries no damage mark on. Look at the report: line {wrongLine} says {wrongCount}.
- `x-broken-cal-after-1` **Kite**: Calibrate is there, after Measure. Measure counts light above a set level, so the camera’s own glow had to come off first.
- `x-broken-cal-after-2` **Kite**: The first third of the whole count is right. From line {wrongLine} on, the report’s counts go wrong.
- `x-broken-other` **Kite**: The whole count goes wrong; the report marks the lines. Look in its pipes for the first one that changes.
- `x-late-1` **Kite**: A long window catches more heat, and costs nothing on the probe’s recording. The whole count has none.
- `x-late-2` **Kite**: So every dim waited the full {window} ms. The burst of {lateBurst}’s line came after the next burst ended.
- `x-late-two-1` **Kite**: The dims wait in both Matches, one after the other: {window} plus {laserWindow} ms.
- `x-late-two-2` **Kite**: On the whole count, the line for the burst of {lateBurst} came {lateBy} ms after the next burst ended.

### Kite’s reaction to a replay: the probe’s recording

- `x-tonight-heat` **Kite**: The plates seem warmer at every burst, open or closed. The report shows the level climbing.
- `s-drift` **Sophia** (careful, a little disappointed): If the plates warmed, they’d warm at the dims. These warm whether they’re closed or not: that’s the camera settling, not the plates.
- `x-tonight-laser` **Kite**: The laser lines say a different movement at every burst; the report shows them. Something damaged is getting through.
- `x-noheat-1` **Kite**: Match waited {window} ms, and a heat frame comes about three tenths of a second late.
- `x-noheat-2` **Kite**: So every dim was gone before its heat arrived: {heatDims} of 596.
- `x-few-1` **Kite**: You gave Match {window} ms; heat comes about three tenths late. {heatDims} of 596 dims got one, under nine in ten.
- `x-few-2` **Kite**: A dim needs the first heat frame after it ends: they come a tenth of a second apart, then late.
- `x-few-stall` **Kite**: The dims still missing fell in the heat line’s stalls, which last up to two point four seconds.
- `x-load-1` **Kite**: Each filter is quick alone. But processor one has more to do than it has time for, so items queue in the pipes.
- `x-load-2` **Kite**: Items waited in the pipes, and the report fell {behind} seconds behind the star.
- `x-load-laser` **Kite**: You gave the laser the same branch as heat. But it sends a hundred readings a second: {msLaser} ms of work every ten.
- `x-clock-other` **Kite**: This costs me {designMinutes} minutes: the laser would miss dawn by {lateMinutes}.
- `x-clock-captain` **Captain** (calm, decided): Heat at dawn, as I asked. The laser joins at the next count.
- `x-clock-sophia` **Sophia** (disappointed, then steady): A count later, then. I’d rather have it right than early.
- `x-hold-second` **Kite**: It holds, with the laser’s filters on processor two. Neither is past {loadMax} % busy. That’s the spare Malik steers with.
- `x-hold-uncal` **Kite**: It holds on one processor, {load1} % busy. Without Calibrate the laser’s distances drift; the change at each dim is still right.
- `x-hold-after-count` **Kite**: It holds, and every dim has its heat. Match now waits for each whole burst, holding up to {held} laser readings in memory.
- `x-hold-store` **Kite**: It holds, and every dim has its heat. But every filter that reads the store now depends on how it’s laid out.
- `x-hold-one` **Kite**: It holds on one processor; the processor lamps at the top show how busy each one is.
- `x-store-offer` **Kite**: Want to see the whole count replayed twice, without emptying the store in between?
- `q-store` **Kite**: Before it replays: the store still holds everything from the first replay. What do you expect the counts to be?
- `x-store-shown` **Kite**: The two became {doubledFirst}, and every count after it doubled. Each filter that reads the store sees what the others left in it.
- `x-not-replayed` **Kite**: You changed the design since the last replay. The table shows the old numbers until you replay.

### Hints: where to look, which measure, one change

- `h-ref-1` **Kite**: The pipe was refused. What kind of item does each end take?
- `h-ref-2` **Kite**: The two ports are highlighted with their kinds. Find what turns one kind into the other.
- `h-ref-3` **Kite**: I’ve put {unpack} in front of {filter}: it turns its camera’s raw format into the common frames that {filter} takes.
- `h-ref-3-other` **Kite**: Nothing I can add makes that pipe fit. Put a filter there whose input port takes {kind}.
- `h-swap-1` **Kite**: The copies read raw format {format} only. A filter that hands on the common format can’t stand in front of them.
- `h-swap-2` **Kite**: So the copies have to go before the general filters come in. Deleting a copy always goes through.
- `h-swap-3` **Kite**: Delete the copies first. Then put {unpack} after {source}, and the general filters after it. The swap is yours to make.
- `h-port-1` **Kite**: Which filter in Filters has two input ports?
- `h-port-2` **Kite**: Match has two: one for the dims, and one for another stream’s readings.
- `h-port-3` **Kite**: I’ve put a Match after Detect dims and connected {from} to its second port.
- `h-open-1` **Kite**: Something in the diagram has a port with no pipe.
- `h-open-2` **Kite**: It’s highlighted in the diagram: {filter}, its {port} port.
- `h-open-3` **Kite**: I’ve connected {from} to {filter}: that’s where its readings come from.
- `h-open-3-source` **Kite**: I’ve added {filter} straight after {source}: its raw format has to be read before anything else.
- `h-miss-1` **Kite**: One branch lacks a filter the others have.
- `h-miss-2` **Kite**: Compare that branch with the optical one, filter by filter.
- `h-miss-2-optical` **Kite**: Compare the optical branch with the chain you fixed: Drop damaged, Calibrate, Measure.
- `h-miss-3` **Kite**: I’ve added {filter} to that branch: {why}.
- `h-twice-1` **Kite**: One filter does its job twice in a branch.
- `h-twice-2` **Kite**: Look at the {branch} branch: {filter} appears twice.
- `h-twice-3` **Kite**: I’ve removed the second {filter}: the first had done its job.
- `h-broken-1` **Kite**: The whole count went wrong. Where did a damaged frame lose its mark this time?
- `h-broken-1-cal` **Kite**: The whole count goes wrong only late. What creeps up during a count?
- `h-broken-2` **Kite**: Replay the whole count and look into the optical pipes: count the frames marked damaged in each.
- `h-broken-3` **Kite**: I’ve put the optical branch in order: Drop damaged first, then Calibrate, then Measure. Drop needs the marks before anything rewrites them.
- `h-late-1` **Kite**: The whole count has no heat. What does Match do when nothing comes?
- `h-late-2` **Kite**: Look at the line for the burst of {lateBurst} on the whole count, and at both your windows.
- `h-late-3` **Kite**: The laser’s readings are never late, so its wait only holds lines up. Heat’s has to outlast its lateness, and not by much. Your numbers.
- `h-late-2-heat` **Kite**: Look at the line for the burst of {lateBurst} on the whole count, and at Match’s window: {window} ms.
- `h-late-3-heat` **Kite**: A shorter wait loses dims when heat stalls; a longer one holds each line past its burst. Pick the window between.
- `h-tonight-1` **Kite**: The probe’s lines say something the whole count can’t check.
- `h-tonight-2` **Kite**: Compare the heat level line by line, and look at what the heat branch does to each frame.
- `h-tonight-3` **Kite**: I’ve put Calibrate in the heat branch: the camera’s own glow was still settling.
- `h-tonight-2-laser` **Kite**: Look into the laser branch on the probe’s recording: count the readings marked damaged that reach Match.
- `h-tonight-3-laser` **Kite**: I’ve put Drop damaged straight after Unpack C: damaged readings were reaching Match.
- `h-noheat-1` **Kite**: No dim got its heat. How late is a heat frame?
- `h-noheat-2` **Kite**: Heat comes about three tenths of a second late. Compare that with Match’s window: {window} ms.
- `h-noheat-3` **Kite**: Too short a wait, and no dim gets heat; too long, and every line comes late. Heat is three tenths late and a tenth apart.
- `h-few-1` **Kite**: Most dims got heat, but not nine in ten.
- `h-few-2` **Kite**: Heat frames are a tenth of a second apart and three tenths late. Compare that with {window} ms.
- `h-few-3` **Kite**: A longer wait gives more dims their heat, and holds each dim that much longer before the report. The number is yours.
- `h-load-1` **Kite**: The report fell behind. Which processor has too much to do?
- `h-load-2` **Kite**: Open Load and minutes in the panel below: time per item for each filter against the time between items, on processor one.
- `h-load-3` **Kite**: On processor two the laser keeps up, and Malik loses his spare. Without its Calibrate it fits on one, uncalibrated. Your call.
- `h-clock-1` **Kite**: This costs more of my minutes than are left.
- `h-clock-2` **Kite**: Look at the clock’s lines: which filters would I write new?
- `h-clock-3` **Kite**: That choice is yours: there’s no change I can make that costs nothing.
- `h-clock-3-cal` **Kite**: Built as it is, the laser misses dawn by {lateMinutes}. Without its Calibrate it costs me {lighterMinutes} minutes and makes dawn, uncalibrated. Your call.
- `h-change-1` **Kite**: Changing it doesn’t hold. What would the next instrument cost on this design?
- `h-change-2` **Kite**: Read the clock’s lines for the next instrument: which filters would I write new?
- `h-change-3` **Kite**: With an Unpack per camera, turning its format into common frames for shared filters, heat costs {otherMinutes} and the next {otherNext}. Your call.
- `h-none-1` **Kite**: Nothing has replayed yet. What do you expect the design to do as it stands?
- `h-none-2` **Kite**: Replay sits under my words, with both recordings.
- `h-none-3` **Kite**: Press Replay, then read the table cell by cell.
- `h-intro` **Kite**: Hints come in three steps: where to look, which measure, then one change I make for you.
- `h-drop-heat` **Kite**: Drop on heat changes nothing you can see tonight: each line averages hundreds of frames. Without it, that goes in the record as a risk.

### Skip, and Ask: five concepts with Kite’s dark animated pictures

- `skip` **Kite**: Skipped. It’s in the handbook if you want it later.
- `a-filter-1` **Kite**: A filter takes items in, does one job with them, and sends results on.
- `a-filter-2` **Kite**: It doesn’t know who sent them or who gets them. So you can move it, reuse it, or test it alone.
- `a-pipe-1` **Kite**: A pipe carries items from one filter to the next, in the order they were sent.
- `a-pipe-2` **Kite**: It changes nothing it carries. When the filter after it is busy, items wait inside the pipe.
- `a-port-1` **Kite**: A port is where a pipe meets a filter. Each takes or sends one kind of item: raw frames, numbers, dims.
- `a-port-2` **Kite**: Pipes only join ports of the same kind. That check can’t see what a filter needs beyond the kind.
- `a-stream-1` **Kite**: A stream is the items in one pipe, one after another, for as long as the source sends.
- `a-stream-2` **Kite**: A filter works on it item by item. It doesn’t wait for the end of the stream to start.
- `a-wait-1` **Kite**: A filter that pairs two streams must wait for the slower one. Its window says how long at most.
- `a-wait-2` **Kite**: Everything behind it waits too. A long window catches late items, and makes every line later when they never come.

## After the goals

### Kite’s patch to review

- `p-1` **Kite** (a little pleased, then straight): Before the record: Sophia asked me for each line’s exposure time, how long the camera gathered light.
- `p-2` **Kite**: No pipe carries it, so I let Report open the optical camera’s raw file and read it there. Both recordings pass.
- `p-ask` **Kite**: Do you see a problem with this change?
- `p-a-right` **Student**: Report reads the camera’s raw file itself. A camera with a new format would break it.
- `p-r-right` **Kite**: Right. After tonight Mara fits her newer camera. A new Unpack reads its frames, but Report opens a raw file it can’t read.
- `p-r-right-copies` **Kite**: Right. After tonight Mara fits her newer camera. New copies handle its frames, but Report, reading around its pipe, opens a file it can’t read.
- `p-a-refuse` **Student**: Report now gets raw frames it can’t read.
- `p-r-refuse` **Kite**: Report never gets frames: its pipe brings bursts. It opens the raw file itself, and today’s file it can read.
- `p-a-nothing` **Student**: No, it’s fine: both recordings passed.
- `p-r-nothing` **Kite**: Both were made with today’s camera. A replay tests only what’s in them, and Mara’s newer camera isn’t.
- `p-name` **Kite**: So Report now knows the optical camera’s raw format, and no pipe shows it. That’s a hidden dependency.
- `p-decide` **Kite**: Your call. Kept, Sophia has the exposure tonight, and it breaks quietly when the camera changes. Taken out, there’s none until a pipe carries it.
- `p-kept` **Kite**: Kept. Replayed with Mara’s new camera: the counts stay right, and every line’s exposure reads unreadable. That change will cost me {cameraMinutes} minutes.
- `p-removed` **Kite**: Taken out: {removeMinutes} of my minutes tonight. Replayed with Mara’s new camera: the counts stay right, and that change will cost me {cameraMinutes}.
- `p-removed-late` **Kite**: It comes out after the count: that costs me {removeMinutes} minutes, and I have {minutesLeft} left tonight.
- `p-removed-late-2` **Kite**: Fitting Mara’s new camera then costs me {cameraMinutes} minutes.

### A question from Mara about another system of the ship

- `e2-1` **Mara** (thinking aloud): My power log pairs each battery reading with the panels’ reading from the same moment. The panels’ link runs late.
- `e2-2` **Mara**: The pairing waits up to three seconds. The low-battery alarm reads after it. When does it hear a sudden drop?
- `e2-a-right` **Student**: Up to three seconds late, whenever the panels’ reading is late.
- `e2-r-right` **Mara**: Yes. The alarm waits for panel data it doesn’t even need. Here’s my power log, drawn your way: which pipe should it read from?
- `e2-where` **Screen**: Press the pipe of Mara’s power log the alarm should read from.
- `e2-p-battery` **Mara**: Yes, there: straight from the battery, before the pairing. It never waits for the panels. I’ll give the alarm its own branch.
- `e2-p-panels` **Mara**: That pipe carries the panels’ readings. The alarm needs the battery’s, and those come in on time.
- `e2-p-after` **Mara**: That’s where it reads now, after the pairing: up to three seconds behind.
- `e2-a-once` **Student**: At once: the battery reading isn’t late.
- `e2-r-once` **Mara**: The battery reading is on time. But it waits in the pairing for its panel partner, and the alarm sits behind it.
- `e2-a-never` **Student**: Never, if the panels’ link fails.
- `e2-r-never` **Mara**: Not never: the pairing gives up after three seconds and sends it on. So, three seconds late, every time.

### The decision record

- `rec-intro` **Kite**: I drafted the decision record from your replays. The last sentence is yours: what this design gives up, and why the crew can accept it.
- `rec-short` **Kite**: Write it as a whole sentence: what the design gives up, and why the crew can accept it.
- `rec-issue` **Record**: Issue: the chain had to take the survey probe’s heat camera, and then its laser, before dawn; on the whole count it gave a twelve.
- `rec-fix` **Record**: Decision: Drop damaged before Calibrate, so damaged frames are dropped before anything rewrites their checksum.
- `rec-heat-general` **Record**: Decision: each camera’s raw format is read by its own Unpack, which stands between the camera and every other filter, the tactic called use an intermediary; Drop damaged, Calibrate and Measure the plate are general, written once and shared by every branch, the tactic called abstract common services; only Unpack reads a raw format, so a new format changes only its own Unpack, the tactic called restrict dependencies.
- `rec-heat-mixed` **Record**: Decision: the heat camera read by its own Unpack and general filters; the optical branch keeps its old filters.
- `rec-heat-copies` **Record**: Decision: copies of the old filters for each new format, the optical branch untouched; only the filters on a camera’s own branch read its raw format, so a new format changes only its own branch, the tactic called restrict dependencies.
- `rec-join-match` **Record**: Decision: Match before Count bursts, waiting up to {window} ms for heat{laserJoin}.
- `rec-join-after` **Record**: Decision: Match after Count bursts, waiting up to {window} ms for heat{laserJoin}.
- `rec-join-store` **Record**: Decision: a shared store; readings are looked up by time when a burst closes.
- `rec-laser` **Record**: Decision: the laser’s branch {laserBranch}, on processor {laserProcessor}.
- `rec-sc-change` **Record**: Scenario (modifiability): when Mara gets one more instrument working, in its own format, tonight once the heat camera is built, in the chain from the cameras to the report, Kite shall write and test the change and the whole count shall still give the primes, within what Kite has left of his 70 minutes before dawn.
- `rec-sc-perf` **Record**: Scenario (performance): when heat frames come late and stalling, on a replay of the probe’s recording, the chain shall give at least nine in ten dims a heat reading; when no heat comes, on a replay of the whole count, the chain shall put every line in the report before the next burst ends.
- `rec-tc` **Record**: Technical constraint (Mara): the heat camera writes its own format.
- `rec-evidence-late` **Record**: Evidence: Kite’s minutes all 70 by dawn, and {lateMinutes} more after it; whole count {linesRight} of 37 lines, all on time; probe’s recording {heatDims} of 596 dims with heat; the longest any item waited for its processor, {longestWait} ms.
- `rec-evidence` **Record**: Evidence: Kite’s minutes {spentMinutes} of 70; whole count {linesRight} of 37 lines, all on time; probe’s recording {heatDims} of 596 dims with heat; the longest any item waited for its processor, {longestWait} ms.
- `rec-costs` **Record**: Cost of each change on this chain: heat {heatMinutes} minutes, the laser {laserMinutes}, Mara’s new camera {cameraMinutes} (estimated).
- `rec-laser-late` **Record**: Not by dawn: the laser joins at the next count, {lateMinutes} minutes of Kite’s work late.
- `rec-given` **Record**: Given up: {given}.
- `rec-spare` **Record**: Malik’s spare processor: {spare}.
- `rec-risk-patch` **Record**: Kite’s patch kept: Report reads the optical camera’s raw file around its pipe for the exposure time. When the camera is replaced, the exposure becomes unreadable, and fitting the new camera costs {cameraMinutes} minutes.
- `rec-patch-out` **Record**: Kite’s patch taken out: the report has no exposure time until a pipe carries it.
- `rec-risk-heat-order` **Record**: Risk: on the heat branch Calibrate comes before Drop damaged, the order that hid the twelve on the optical branch.
- `rec-risk-store` **Record**: Risk: the store must be emptied before every replay; every filter that reads it depends on its layout.
- `rec-risk-uncal` **Record**: Risk: the laser’s distances are not calibrated; only their change at a dim is right.
- `rec-risk-nodrop` **Record**: Risk taken: the heat branch has no Drop damaged; each line averages hundreds of frames, so a damaged one hardly shows.
- `rec-not-covered` **Record**: Not covered by a scenario: heat stalls longer or more frequent than tonight’s; a second camera replaced at the same time.
- `rec-again` **Record**: Decide again if: Mara replaces the optical camera (Kite estimates {cameraMinutes} minutes); another instrument arrives; heat stalls longer or more often than tonight.
- `rec-followups` **Record**: Follow-up from this review: Mara’s battery alarm reads before the pairing.
- `rec-check-1` **Record**: Does yours name what was given up?
- `rec-check-2` **Record**: Does it give a number?
- `rec-check-3` **Record**: Does it give a reason the crew can accept?
- `rec-style-general` **Kite** (quietly proud of the student): You built in the pipe-and-filter style: one job per filter, pipes between. Your Unpack before general filters keeps the next instrument cheap.
- `rec-style-copies` **Kite** (quietly proud of the student): You built in the pipe-and-filter style: one job per filter, pipes between. Your copies were quick tonight, but every new format costs more.
- `rec-style-store` **Kite** (quietly proud of the student): You built in the pipe-and-filter style: one job per filter, pipes between. Only your shared store ties filters together.
- `rec-captain` **Captain** (warm, brief): Both cameras at dawn, and the count read right. Thank you, architect.
- `rec-captain-patch-late` **Captain** (warm, brief): Both cameras at dawn, and the count read right. The patch comes out after the count. Thank you, architect.
- `rec-captain-late` **Captain** (warm, brief): Heat at dawn, and the count read right; the rest follows after the count. Thank you, architect.

## Exercise 3

### What exercise 3 asks about this exercise

- `x3-1-a` **Malik** (concerned, practical): Since the rock, my gyro, which says where we point, throws a wild spike now and then.
- `x3-1-b` **Malik**: My chain averages each second of gyro readings, then drops any reading that jumps too far. What does that drop filter catch?
- `x3-1-a-right` **Student**: Almost nothing: the average has already blended each spike in.
- `x3-1-r-right` **Malik** (nods): That’s what I feared. A spike gets smeared over a whole second and nudges the heading. I’ll have Kite drop spikes first, then average.
- `x3-1-a-job` **Student**: Every spike: that’s its job.
- `x3-1-r-job` **Malik**: That’s its job. But after the average, a spike is mixed into a second of good readings, and nothing jumps any more.
- `x3-1-a-half` **Student**: About half of them.
- `x3-1-r-half` **Malik**: You’d think some get through whole. But every spike passes the average first, so none still jumps when it gets there.
- `x3-2-a` **Mara**: The new optical camera is in. It writes a different raw format. With the chain you built, what does Kite have to write?
- `x3-2-a-general` **Student**: One new Unpack, and Report changed for the exposure.
- `x3-2-r-general` **Mara**: One filter knew the old format, and Report, through Kite’s patch.
- `x3-2-a-copies` **Student**: New copies of the optical filters, and Report changed for the exposure.
- `x3-2-r-copies` **Mara**: Every filter that read format A had to be copied, and Report, through Kite’s patch.
- `x3-2-a-nothing` **Student**: Nothing: it’s the same kind of camera.
- `x3-2-r-nothing` **Mara**: Same kind, new raw format. Whatever read the old format directly has to change.
- `x3-2-a-every` **Student**: Every filter in the chain.
- `x3-2-r-every` **Mara**: Only what read the raw format. Detect dims and Count bursts never saw it.

## The data the choices rest on

### The talks

- sophia: `s-q-see` → `s-a-see-1`, `s-a-see-2`; `s-q-when` → `s-a-when-1`; `s-q-every` → `s-a-every-1`
- mara: `m-q-format` → `m-a-format-1`, `m-a-format-2`; `m-q-data` → `m-a-data-1`, `m-a-data-2`; `m-q-time` → `m-a-time-1`, `m-a-time-2`; `m-q-after` → `m-a-after-1`, `m-a-after-2`; `m-q-where` → `m-a-where-1`

### The scenarios

*Changing it* (modifiability): When {stimulus}, {environment}, in {artifact}, {response}, {measure}.

- Source and stimulus (stimulus): “Mara replaces the optical camera with the newer model” → `sc-c-stim-camera`; “Mara gets one more instrument working, in its own format” (right) → `sc-c-stim-ok`; “a frame arrives damaged” → `sc-c-stim-fault`
- Environment (environment), filled in: “tonight, once the heat camera is built”
- Artifact (artifact), filled in: “the chain from the cameras to the report”
- Response (response), filled in: “Kite writes and tests the change, and the whole count still gives the primes”
- Response measure (measure): “with as few boxes changed as possible” → `sc-c-meas-boxes`; “with a frame through the chain in under a millisecond” → `sc-c-meas-speed`; “within what Kite has left of his 70 minutes before dawn” (right) → `sc-c-meas-ok`

*Keeping up* (performance), two scenarios:

- When heat frames come late and stalling, on {environment}, the chain shall {measure}.
  - Environment (environment): “a replay of the probe’s recording, the count’s last four bursts” (right) → `sc-p-env-ok`; “a replay of the whole count” → `sc-p-env-whole`
  - Response measure (measure): “give every dim a heat reading” → `sc-p-meas-every`; “give each dim its heat reading within 0.3 s” → `sc-p-meas-lag`; “give at least nine in ten of the dims a heat reading” (right) → `sc-p-meas-ok`
- When no heat comes, on a replay of the whole count, the chain shall {measure}.
  - Response measure (measure): “put every line in the report by dawn” → `sc-p-time-dawn`; “put every line in the report before the next burst ends” (right) → `sc-p-time-ok`; “put every line in the report within a tenth of a second” → `sc-p-time-fast`

Measures: nine in ten dims (0.9); once heat is built, the next instrument within what is left of Kite’s 70 minutes.

### The palette and Match’s dial

- from goal 1: Copies for format B: Drop damaged B, Calibrate B, Measure B · about 10 min each to write
- from goal 1: Unpack B, Unpack A · about 10 min each to write
- from goal 1: Drop damaged, Calibrate, Measure the plate (general) · the old A filters changed to read common frames · about 5 min each, plus the whole count again
- from goal 1: Match · on the ship’s shelf · 1 min to wire
- from goal 1: Shared store · on the ship’s shelf · 1 min to wire
- from goal 1: The chain’s own filters: Drop damaged A, Calibrate A, Measure A, Detect dims, Count bursts
- from goal 3: Copies for format C: Drop damaged C, Calibrate C, Measure C · about 10 min each to write
- from goal 3: Unpack C · about 10 min to write

Match’s window: one of 0, 100, 200, 300, 400, 500, 600, 800, 1000, 1500, 2000, 3000 ms; a new Match comes set to 0 ms.

### Compare before building

These optional trials show the student’s own reading above a separate example. They cost no minutes and stop when Kite builds the heat branch. The laser is an independent task.

#### How long should Match wait?

Try a separate example with all three heat filters copied. Match waits for heat before Count bursts. The probe recorded late heat. On the whole count no heat comes.

If Match waits longer, what can happen on the two recordings?

- More dims get heat and the reports arrive sooner (retry) → More heat readings can arrive. On the whole count each extra wait holds up a dim that Count bursts needs.
- More dims get heat and a report can arrive late (right) → Yes. A longer wait can catch a late reading. When none comes, Count bursts has to wait too.
- Heat coverage stays the same and a report can arrive late (retry) → You spotted the delay. A reading that arrived just after the old limit can now reach its dim in time.

Choose a wait that meets both targets. Sophia needs at least 537 of 596 dims with heat and zero late lines.

- 400 ms · 501 with heat · 0 late lines (retry) → Every line arrived on time. Sophia still needs 36 more dims with heat. Try another wait.
- 600 ms · 567 with heat · 0 late lines (right) → Yes. 567 reaches 537, and every line is on time. Other waits may work too. Try another in your design and replay both recordings.
- 2000 ms · 575 with heat · 1 late line (retry) → What did Sophia lose for those 8 extra readings over 600 ms? A line arrived after the next burst ended. Try a shorter wait.

#### Which design fits before dawn?

Compare two examples with all three heat filters and the same 600 ms wait. Copies read one format each. With general filters, Unpack converts each format into the same kind of frame. Copies cost 41 minutes now and about 34 for the next instrument. General filters cost 48 minutes now and about 14 for the next instrument.

Mara brings one more instrument in a new format. Which plan fits Kite’s 70 minutes tonight, and what can he reuse?

- Copies, because the heat filters can read the new format (retry) → Copies save 7 minutes now. Each filter reads one format, so Kite writes all three again. That brings the forecast to 75 minutes. Try again.
- General filters, because the same Unpack handles every format (retry) → The total fits. Which part reads the raw file, and which parts get the same kind of frame every time?
- General filters, because a new Unpack lets Kite reuse those filters (right) → Yes. A new Unpack and wiring bring that forecast to 62 minutes, compared with 75 for copies. Both are estimates before any processor move or later changes.

### When Mara replaces the optical camera

Exercise 4 asks which parts read the old file directly. Follow the optical branch even if heat uses different filters. One Unpack costs 11 minutes and three copies cost 31. Keeping the patch adds 7 minutes to change Report and check the count again. The decision record, replay and quality sheet use the same saved choice.

### Ask

- Filter (from `u-filter-1`): `a-filter-1`, `a-filter-2`. Picture: A dark glass box with an envelope slot on each side. Envelopes slide in on the left, a stamp falls on each, they slide out on the right. The box is lifted out and set into a second row of pipes; it keeps working.
- Pipe (from `u-pipe-1`): `a-pipe-1`, `a-pipe-2`. Picture: A clear tube; numbered beads travel along it in order and bunch up at its end when the next box pauses.
- Stream (from `u-pipe-2`): `a-stream-1`, `a-stream-2`. Picture: A long ribbon of frames scrolling past a reading window; the box beside it emits results while the ribbon is still arriving.
- Port (from `u-refused-1`): `a-port-1`, `a-port-2`. Picture: Shaped sockets on a box’s edge: a square socket takes only a square plug; a square plug with a scratch on it still fits.
- Wait (from `d-match`): `a-wait-1`, `a-wait-2`. Picture: Two conveyor belts meet at a gate. One belt’s parcels arrive late; the gate holds each parcel from the other belt until its partner comes or a timer runs out. The queue behind the gate grows.

### What a design gives up, and the model sentence

How heat joins:

- match: a wait of up to {window} ms on every dim, even when no heat comes
- match-after-count: memory for up to {held} laser readings, held until each burst closes
- store: the filters’ independence: a store that must be emptied before every replay, and readers tied to its layout

Who carries the laser:

- second-processor: the probe’s spare processor, which Malik steers with if the first fails
- uncalibrated: calibrated laser distances, with processor one {load1} % busy
- one-processor: headroom on processor one, now {load1} % busy
- late: the laser at dawn; it joins at the next count

The model sentence, by who carries the laser:

- second-processor: We use the probe’s spare processor for the laser: one processor could not carry it with the rest, and Malik can take it back if processor one fails.
- uncalibrated: We left the laser uncalibrated: Sophia needs how far a plate moves at a dim, not its exact distance, and Malik keeps his spare.
- one-processor: Everything runs on processor one, {load1} % busy, and Malik keeps his spare.
- late: The laser joins a count after dawn, {lateMinutes} minutes of Kite’s work late; heat and the primes were in time.
