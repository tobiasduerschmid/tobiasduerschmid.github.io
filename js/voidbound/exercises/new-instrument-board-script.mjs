// Exercise 2 of Stargazer on one board, "A New Instrument Before Dawn": every line the student reads or hears, as data.
// This file is the script's source of truth: it began as tmp/stargazer-exercise-2/script.md, whose keys these are, with
// the decided review applied (tmp/stargazer-exercise-2/script-review.md, sections A and B); script.md is not updated
// again. Pure data with no imports, so the board can show the lines without loading the replay. The logic that chooses
// among them is new-instrument-board-understand.mjs, -requirements.mjs, -goals.mjs and -ending.mjs;
// docs/stargazer-exercise-2-script.md is generated from both (node scripts/write-stargazer-exercise-2-script.mjs).
//
// A line is { id, speaker, text, mood?, section }. `mood` is the feeling for the voice and the face; `{name}` is filled
// from the student's own replays and Kite's clock (new-instrument-board-judge.mjs). Speakers: Kite, Sophia, Mara,
// Malik, Captain, Student (said in the student's chosen voice once picked), Card (a card's words on the bench), Screen
// (text only) and Record (the decision record's text). Kite's and the crew's lines are spoken: at most 25 words each,
// and at most 40 before the student acts (new-instrument-board-lines.mjs pages a longer stretch with "Go on").

const SECTIONS = [];
/** A group of lines under one heading, in the order the student meets them. */
function section(part, title, table) {
  const lines = Object.entries(table).map(([id, [speaker, text, extra]]) => Object.freeze({ id, speaker, text, ...extra, section: title, part }));
  SECTIONS.push(Object.freeze({ part, title, ids: lines.map(item => item.id) }));
  return lines;
}
const U = 'Understand', R = 'Requirements', D = 'Design', E = 'After the goals';

// Preserve original captions with their recording identifiers, outside the active script and voice templates.
export const RETIRED_LINES = Object.freeze({
  'x-g2-copy-1': 'You took my idea: {designMinutes} minutes, and nothing that works is touched.',
});

const ALL = [
  // ================================================================ Understand: the burst of twelve
  section(U, 'Sophia shows the report', {
    'u-open-1': ['Sophia', 'There you are. Thank you for the air.', { mood: 'glad to see the student, a warm smile on the thanks' }],
    'u-open-1b': ['Sophia', 'I’ve waited a long time to point a heat camera at that star. But before it goes in, read something with me.', { mood: 'lit up by the heat camera, then gently asking' }],
    'u-open-2': ['Sophia', 'This is the star’s last whole count, as our software wrote it from the ship’s telescope.', { mood: 'warm, showing' }],
    // While she says it, report lines one to four light in turn (`lights`).
    'u-open-3': ['Sophia', 'You know how the star counts: two dims, a pause, three dims, a pause, five.', { mood: 'warm, counting along', lights: [1, 2, 3, 4] }],
    'u-open-3b': ['Sophia', 'Each group is a burst, and each burst gets one line.', { mood: 'warm, showing' }],
    // Her reply to the line pressed: five, seven before five, seven after it, eight (the right nineteen), or any other.
    'u-line-5': ['Sophia', 'Yes, that one. Twelve. The star has never done twelve: I counted that burst myself, and it was eleven.', { mood: 'glad they found it, serious about the twelve, never cold' }],
    'u-line-7-first': ['Sophia', 'Nineteen, where seventeen belongs. You read further than I did. Two lines up there’s a twelve: that’s where I stopped.', { mood: 'impressed and warm, then pointing' }],
    'u-line-7-after': ['Sophia', 'Nineteen for seventeen: you read further than I did. I stopped at the twelve. Two wrong lines, then.', { mood: 'impressed, a little uneasy' }],
    'u-line-8': ['Sophia', 'Nineteen is right there. Look one line up.', { mood: 'gentle' }],
    'u-line-other': ['Sophia', 'That one’s right. Take your time: from the top, two, three, five, seven.', { mood: 'kind, patient' }],
    'u-close-1': ['Sophia', 'I want to believe what the heat camera shows us. If our software miscounts with one camera, I can’t trust it with two.', { mood: 'caring, earnest, eyes on the student' }],
    'u-close-2': ['Sophia', 'So help me first: find where the twelve comes from. Then we add the heat camera.', { mood: 'asking for help, warm' }],
    'u-q-before': ['Student', 'Has it ever miscounted before?'],
    'u-a-before': ['Sophia', 'Never. Years of counts from the lunar base, same telescope, same software. Something’s different since we came here, and I don’t know what.', { mood: 'puzzled, honest' }],
    'u-close-3': ['Sophia', 'I only read what it writes. Kite built it. He’ll show you the inside.', { mood: 'warm, handing over' }],
  }),
  // Kite's walk: board stops (new-instrument-board.mjs WALK), each one or two of these lines.
  section(U, 'Kite’s walk along the chain', {
    'w-1a': ['Kite', 'This row is the software that wrote that report. The crew calls it the chain.'],
    'w-1b': ['Kite', 'It starts at the camera on the ship’s telescope and ends at Report.'],
    'w-2': ['Kite', 'Twenty times a second the camera takes a picture of the star. One picture is a frame.'],
    'w-3a': ['Kite', 'Each box in between is one step.'],
    'w-3b': ['Kite', 'To see what each should do, follow the star’s first burst through them: two dims, and it came out right.'],
    'w-4a': ['Kite', 'Calibrate corrects the camera’s reading.'],
    'w-4b': ['Kite', 'A camera sees a faint glow of its own, even in the dark, and Calibrate subtracts it from every frame.'],
    'w-5a': ['Kite', 'Drop damaged. Each frame carries a checksum: a number the camera worked out from its pixels when it took the picture.'],
    'w-5b': ['Kite', 'A frame that arrives damaged no longer fits it, and is thrown away.'],
    'w-6a': ['Kite', 'Measure turns each frame into one number: how bright the star is.'],
    'w-6b': ['Kite', 'The number drops while a plate covers the star.'],
    'w-7': ['Kite', 'Detect dims finds each dip in those numbers and hands on one dim for it.'],
    'w-8': ['Kite', 'Count bursts adds up the dims until none has come for a second and a half. Two, and Report writes line one.'],
    'w-9a': ['Kite', 'Engineers call each step a filter, and each line between two boxes a pipe.'],
    'w-9b': ['Kite', 'A pipe carries items along in order and changes none of them.'],
  }),
  section(U, 'The search, in any order', {
    'u-task-1': ['Kite', 'Somewhere along this chain an eleven became a twelve.'],
    'u-task-2': ['Kite', 'Press a pipe: the panel below shows what went through it during burst five. Press a filter to hear its job.'],
    'u-q-start': ['Student', 'Where would you start?'],
    'u-a-start': ['Kite', 'From Report backwards, each pipe tells you whether the mistake is before it or after it. From the camera forwards, you follow the frames.'],
    // The first press of each pipe, numbered from the camera.
    // Kite names the pipe; what went through it is the deck's to show, not his to read out (pedagogy review, finding 8).
    'u-see-1': ['Kite', 'Straight from the camera, as it took them.', { mood: 'alert' }],
    'u-see-2': ['Kite', 'Out of Calibrate, on the way into Drop damaged.'],
    'u-see-3': ['Kite', 'Out of Drop damaged: what it let through.'],
    'u-see-4': ['Kite', 'Out of Measure: one number for each frame.'],
    'u-see-5': ['Kite', 'Out of Detect dims: one dim for each dip it found.'],
    'u-see-6': ['Kite', 'Out of Count bursts, on its way to the report.'],
    // A filter pressed: two sentences more about its job, the first time.
    'u-more-calibrateA': ['Kite', 'It changes every pixel a little. Then it writes the frame out again.'],
    'u-more-dropA': ['Kite', 'It works out each frame’s checksum again and compares. A frame that fits goes on untouched.'],
    'u-more-measureA': ['Kite', 'It adds up the star’s light in each frame. It doesn’t look at checksums.'],
    'u-more-detect': ['Kite', 'It reads the numbers one after another. It never sees a frame.'],
    'u-more-count': ['Kite', 'It waits a second and a half after the last dim. Then it hands Report the number.'],
    'q-calibrate': ['Kite', 'Before Calibrate, one frame doesn’t fit its checksum. After it, every frame does, and one is still black. What did Calibrate do?'],
    'a-cal-repaired': ['Student', 'It repaired the frame.'],
    'a-cal-checksum': ['Student', 'It gave every frame a new checksum.'],
    'a-cal-count': ['Student', 'Nothing: the count in the panel below is wrong.'],
    'u-cal-repaired': ['Kite', 'You thought Calibrate mended it. But the frame is still black: nothing was mended.'],
    'u-cal-checksum': ['Kite', 'Yes.'],
    'u-cal-count': ['Kite', 'You doubted the instrument. It counts what’s in the pipe: press both pipes again and compare.'],
    'u-cal-why': ['Kite', 'Calibrate changes every pixel a little, so the camera’s checksum would no longer fit. It works out a new one for every frame it writes.'],
    // Said only with "Explain and guide".
    // The consequence, not the number the deck just showed (play-through 4, item 9).
    'q-measure': ['Kite', 'And Measure, after it: what does a black frame do to the count?'],
    'a-measure-zero': ['Student', 'It adds a dip: no light reads as zero.'],
    'u-measure-zero': ['Kite', 'Yes: a dip one frame long.'],
    'a-measure-skip': ['Student', 'Nothing: Measure skips a black frame.'],
    'u-measure-skip': ['Kite', 'It skips nothing: one frame in, one number out. The pipe after Measure shows that number.'],
    'a-measure-short': ['Student', 'Nothing: one black frame is too short to count as a dim.'],
    'u-measure-short': ['Kite', 'You thought one frame is too short to matter. But a black frame reads zero, and Detect dims hands on a dim for every dip.'],
    'u-change-q': ['Kite', 'What would you change?'],
    'a-change-move': ['Student', 'Move a filter.'],
    'a-change-change': ['Student', 'Change a filter.'],
    'u-change-change-1': ['Kite', 'That would work: I could teach Drop damaged to look for black frames.'],
    'u-change-change-2': ['Kite', 'But changing a filter that works costs me five minutes, plus running the whole count again.'],
    'u-change-change-3': ['Kite', 'Moving one costs me a minute. Try the move first.'],
    'u-change-move': ['Kite', 'Choose a filter, press Move beside it, then press the pipe it should sit in.'],
    // Where to look, not what to find there (play-through 4, item 10).
    'u-replay-go': ['Kite', 'Replay and see.'],
    'u-hint-compare': ['Kite', 'You’ve looked into four pipes. Look into the last two as well, and see what changes from one pipe to the next.'],
  }),
  section(U, 'The move', {
    'u-refused-1': ['Kite', 'That doesn’t fit: {filter} can’t read {carries}. Each filter takes one kind of item.'],
    'u-refused-2': ['Kite', 'You wanted {filter} somewhere it could still help, I think. Only filters that take and send the same kind can swap.'],
    'u-ports': ['Kite', 'The small squares on a box are its ports: items come in at an input port and go out at an output port.'],
    'u-moved': ['Kite', 'Both filters take frames in and hand frames on, so the pipes still fit. Neither filter changed.'],
    'q-fix': ['Kite', 'Before you replay the whole count: which lines do you expect to change? Press them, or None.'],
    'u-fix-both': ['Kite', 'Both, as you expected.', { mood: 'pleased' }],
    'u-fix-five-only': ['Kite', 'Line five is eleven again. And line seven changed too: it said nineteen, for the burst with two damaged frames.'],
    'u-fix-other': ['Kite', 'Two lines changed: five from twelve to eleven, seven from nineteen to seventeen. Those bursts had the damaged frames.'],
    'u-plausible': ['Kite', 'Nineteen is a prime, so it looked right. Only checking every line against the primes in order caught it.'],
    'u-sophia-fixed': ['Sophia', 'Two, three, five, seven, eleven… all thirty-seven, in order. Thank you.', { mood: 'relieved, warm' }],
    'u-cause': ['Kite', 'Why now? The order was wrong for years, but no frame came in damaged until the rock hurt the data line.'],
    'q-order': ['Kite', 'Both filters take frames, so either order fits. Why did the order matter?'],
    'a-order-broke': ['Student', 'Calibrate damaged the frame.'],
    'u-order-broke': ['Kite', 'You thought Calibrate did the damage. The frame was black before it, straight from the camera. Calibrate only made it look whole.'],
    'a-order-checksum': ['Student', 'Drop damaged needs the camera’s own checksum, and Calibrate replaces it.'],
    'u-order-checksum': ['Kite', 'Yes.'],
    'a-order-kind': ['Student', 'Calibrate hands on a different kind of item.'],
    'u-order-kind': ['Kite', 'Both pipes carry frames: that’s why either order fits. What Calibrate replaces is the checksum, not the kind.'],
    'u-replay-early': ['Kite', 'Same report as before: nothing on the chain has changed yet.'],
    // `points`: the rail's signal the line names is marked while the line stands (play-through 4, item 30).
    'u-count-lamp': ['Kite', 'That lamp is Count. After every replay it says whether the report’s lines are the primes.', { points: 'count' }],
    'u-move-back': ['Kite', 'That’s the order it had. Replay it and the twelve comes back.'],
  }),

  // ================================================================ Requirements
  section(R, 'Kite opens the phase', {
    // Nothing about the count: a student who went ahead by the phase key has not fixed it (play-through 5, item 6).
    'r-open': ['Kite', 'Now the heat camera: by dawn the chain has to read it too.'],
    'r-open-2': ['Kite', 'Before you design anything, ask Sophia and Mara what they need.'],
    // After Mara's answer about the format (or before Design's first step, for a student who did not ask her).
    'k-rename': ['Kite', 'I’ll call the optical camera’s format A and the heat camera’s B.'],
    'k-rename-2': ['Kite', 'The three filters that take frames read only A, so from now on they carry its letter.'],
  }),
  section(R, 'Talking to Sophia', {
    's-open-1': ['Sophia', 'Ask me anything. The heat camera is how we find out what those plates do with all that light.', { mood: 'glad, lit up by the heat camera' }],
    's-q-see': ['Student', 'Heat in the report: what exactly do you want to see there?'],
    's-a-see-1': ['Sophia', 'For each burst: how warm a plate is while it’s closed, and whether that’s warmer than just before.', { mood: 'focused, hands shaping it' }],
    's-a-see-2': ['Sophia', 'One line per burst, count and heat side by side. Not a second report I’d line up by eye.'],
    's-q-when': ['Student', 'At dawn you’ll be watching the star yourself. When do you need each burst’s line?'],
    's-a-when-1': ['Sophia', 'Before the next burst is over. I count along, and the bursts are only two and a half seconds apart.', { mood: 'animated' }],
    's-q-every': ['Student', 'The heat camera is new out there. Do you need a heat reading for every single dim?'],
    's-a-every-1': ['Sophia', 'I’d like every dim, but nine in ten is enough. Each line averages its burst, and losing one dim in ten barely moves it.', { mood: 'thoughtful' }],
    's-close': ['Sophia', 'Thank you for asking first. Get this right, and I’ll have both cameras on a whole count for the first time.', { mood: 'warm, a smile on the thanks, hopeful' }],
  }),
  section(R, 'Talking to Mara', {
    // Where the chain runs, said plainly where the probe first comes up (play-through 5, item 11).
    'm-open-1': ['Mara', 'Tonight the chain runs on the survey probe and reads its two cameras. Its optical one is the same as our telescope’s.', { mood: 'busy, matter-of-fact, kind' }],
    'm-open-2': ['Mara', 'The probe’s been out an hour and caught the count’s last four bursts on both cameras.'],
    'm-q-format': ['Student', 'Is the heat camera the same kind as the optical one?'],
    'm-a-format-1': ['Mara', 'No. It writes its frames in its own format. Its firmware is sealed in the probe, and nobody changes it out there.', { mood: 'firm, not unfriendly' }],
    'm-a-format-2': ['Mara', 'So the chain reads what the camera gives it. That one isn’t up for discussion.'],
    'm-q-data': ['Student', 'What does the heat camera’s data look like next to the optical camera’s?'],
    'm-a-data-1': ['Mara', 'Optical sends twenty frames a second. Heat sends ten, and each one arrives about three tenths of a second late.', { mood: 'precise' }],
    'm-a-data-2': ['Mara', 'Its line stalls every half minute or so, up to two point four seconds. And it was switched on only tonight.'],
    'm-q-time': ['Student', 'Kite has to write whatever we design. How much of his time is there before dawn?'],
    'm-a-time-1': ['Mara', 'About ten minutes to write and test a filter, five to change one that works, one to rewire.', { mood: 'planning out loud' }],
    'm-a-time-2': ['Mara', 'Dawn is seventy of his minutes away. Anything he changes that works, he checks on the whole count again.'],
    'm-q-after': ['Student', 'Once the heat camera works, what else is coming for this chain?'],
    'm-a-after-1': ['Mara', 'More instruments, one at a time, as I get each one working. Each in its own format, I expect.', { mood: 'looking forward' }],
    'm-a-after-2': ['Mara', 'And after tonight I’ll replace the optical camera with the newer model. It writes a different raw format.'],
    'm-q-where': ['Student', 'What will the chain run on, out on the probe?'],
    'm-a-where-1': ['Mara', 'The probe has two processors, beside its cameras. The chain gets the first; the second is the probe’s spare.'],
    // Her goodbye names nothing she may not have said, and is no "Go on" beside the Go on key (play-through 5, items 1, 31).
    'm-close': ['Mara', 'Good luck with it. A replay will tell us what your design costs, tonight and later.'],
  }),
  section(R, 'A word from Malik, and Kite’s idea', {
    'k-malik-0': ['Malik', 'One thing before you design. The survey probe’s second processor is its spare: if the first one quits, I steer with it.', { mood: 'steady, protective of his probe' }],
    'k-malik-2': ['Malik', 'Without it, the probe drifts into the plates. Heat fits on the first one. If something later needs the spare, ask me.'],
    'k-idea': ['Kite', 'An idea of mine: copy the old filters for the heat format. Quick to write, quick to run, and nothing that works gets touched.', { mood: 'eager, a little proud' }],
  }),
  section(R, 'Building the two scenarios', {
    'sc-intro-1': ['Kite', 'Three scenarios: one for modifiability, what a change costs; two for performance, whether the chain keeps up.'],
    // The task, once every answer the first scenario's cards rest on has been heard (play-through 5, item 1).
    'sc-intro-2': ['Kite', 'Fill in the first one.'],
    'sc-c-stim-ok': ['Sophia', 'Yes. The heat camera first, and after it whatever Mara gets working.', { mood: 'pleased' }],
    'sc-c-stim-camera': ['Mara', 'You remembered my newer camera. But that comes after tonight, and this scenario is about tonight, once heat is built. Keep it for the record.'],
    'sc-c-stim-fault': ['Kite', 'That’s a fault, like the drills on the air. This scenario is about a change somebody asks for.'],
    'sc-c-meas-ok': ['Mara', 'Good. The next one inside what’s left of the seventy minutes: that’s the number I’ll be watching.'],
    'sc-c-meas-boxes': ['Kite', 'Boxes cost me different amounts of time: rewiring one minute, a new filter ten. Count my minutes instead.'],
    'sc-c-meas-speed': ['Kite', 'That’s how fast it works, not what a change costs. It belongs in the other scenario.'],
    'sc-p-parts': ['Kite', 'Two scenarios for keeping up: heat late, and no heat. Pick the first one’s environment and each one’s measure, from the Facts page.'],
    'sc-p-ask': ['Kite', 'Those measures are Sophia’s to say, and you haven’t asked her yet. Ask her.'],
    'sc-p-again': ['Sophia', 'Of course. What do you need?', { mood: 'warm, glad to help' }],
    // A scenario part whose cards rest on an answer never heard: Kite names who has it (play-through 5, item 1).
    'sc-c-ask': ['Kite', 'The first scenario needs two things from Mara: what else is coming, and how much of my time is left. Ask her first.'],
    'sc-c-ask-after': ['Kite', 'The first scenario needs to know what else is coming for this chain. Mara can tell you; ask her first.'],
    'sc-c-ask-time': ['Kite', 'The first scenario needs to know how much of my time is left before dawn. Mara knows; ask her first.'],
    'sc-m-again': ['Mara', 'Sure. What do you need?', { mood: 'busy, kind' }],
    'sc-p-meas-ok': ['Sophia', 'Yes. Nine in ten is enough for me.', { mood: 'pleased' }],
    'sc-p-meas-every': ['Sophia', 'I’d like every dim, but nine in ten is enough. Ask for every one, and a single stall fails it.', { mood: 'gentle' }],
    'sc-p-meas-lag': ['Kite', 'Three tenths of a second is how late heat arrives, not how many dims get it. This measure counts dims.'],
    'sc-p-time-ok': ['Sophia', 'Yes. Before the next burst is over, so I can count along.', { mood: 'pleased' }],
    'sc-p-time-dawn': ['Sophia', 'By dawn is too late for me. I count along: each line before the next burst ends.', { mood: 'kind, firm' }],
    'sc-p-time-fast': ['Kite', 'Faster than Sophia needs. Her line is due before the next burst ends, about two and a half seconds.'],
    'sc-p-env-ok': ['Kite', 'Four bursts, 596 dims, both cameras. That’s where heat can be judged.'],
    'sc-p-env-whole': ['Kite', 'The whole count has no heat frames, so it can’t say how many dims get one. That’s the second row’s test.'],
    'sc-read-ok': ['Sophia', 'That’s what I need, and on time. Mara?', { mood: 'satisfied' }],
    'sc-read-ok-mara': ['Mara', 'And the next instrument is in there, with Kite’s minutes. Go and design it.'],
    'sc-read-missing': ['Kite', '{count} parts are still empty. Pick a card for each.'],
    // One line in view; what was filled in, behind a disclosure (`more`), for a student who wants it.
    'note-skipped': ['Screen', 'Skipped: the crew’s values and facts are filled in for you, and Kite’s idea is to copy the old filters.', { more: 'Your scenarios hold the crew’s values: once heat is built tonight, the next instrument within the minutes left of Kite’s 70; on the probe’s recording, nine in ten dims with a heat reading; on the whole count, every line before the next burst ends. Mara: the heat camera writes its own format, which nobody can change; heat 10 frames a second, about 300 ms late, stalls up to 2.4 s, switched on tonight; Kite needs about 10 minutes for a new filter, 5 to change one, 1 to rewire; the probe’s second processor is its spare, which Malik steers with.' }],
  }),

  // ================================================================ Design
  section(D, 'Kite opens the phase', {
    // Design's first minutes, eight steps: new parts of the screen appear when Kite names them.
    'd-open-heat': ['Kite', 'New in the diagram: the heat camera. Press it.'],
    'd-sources': ['Kite', 'Nothing takes its frames yet. A place where data enters the chain is a data source; this is the second.'],
    'd-sink': ['Kite', 'Where data leaves, at Report, is the data sink.'],
    'd-fold': ['Kite', 'To make room, I’ve folded the optical branch into one box. Press it to see its three filters for format A.'],
    'd-g1-1': ['Kite', 'First goal, what Sophia asked for: beside each count, how warm a plate is while it’s closed, and whether that’s warmer than just before.'],
    'd-g1-1-back': ['Kite', 'First goal, what Sophia asked for: her heat beside each count, as it stands on the Facts page.'],
    'd-g1-primes': ['Kite', 'And the whole count still has to give the primes.'],
    'd-g1-2': ['Kite', 'Sophia needs heat for at least nine in ten dims. How long can we wait and still get each report to her on time?'],
    'd-open-2': ['Kite', 'Press Filters on the diagram’s bar. Choose one, then press the pipe or the box it should follow.'],
    // The list of filters, first opened; the first filter placed; the first replay.
    'd-palette-1': ['Kite', 'There are two ways to give the heat camera what the optical one has.'],
    'd-palette-1b': ['Kite', 'Three copies that read its own format, or general filters that every camera can use.'],
    'd-palette-2': ['Kite', 'I’d copy. It’s your call.'],
    'd-minutes': ['Kite', 'Load and minutes, below, adds up my minutes for this design.'],
    'd-clock': ['Kite', 'Replay whenever you want to see what a design does. It plays both recordings and costs nothing.'],
    'd-clock-2': ['Kite', 'I only spend my minutes when you say “Build it”.'],
    'd-lamps': ['Kite', 'After each replay the Scenarios page says which scenarios hold; the Heat and Dawn lamps say it at a glance.'],
    'd-match': ['Kite', 'Match holds each dim until its heat numbers come, but no longer than its window, the longest it may wait. Then it goes on.'],
    'd-match-2': ['Kite', 'Heat arrives late, so the window is yours to set. It starts at no wait.'],
    'd-store': ['Kite', 'The store keeps every reading written into it. Any filter can look readings up by time, whenever they arrive.'],
    'd-general-offer': ['Kite', 'That branch reads common frames now. Shall I switch the other branches the same way? One edit for me.'],
    'x-store-replaces': ['Kite', 'The store takes Count bursts’ place: it hands Report whole bursts itself.'],
    'd-change-first': ['Kite', 'Change what you like. Replays are free, and the table shows what each change would cost me.'],
    // What an edit changed is shown under Kite's words, not said: the student has just done it (round 8's word pass).
    'x-edit-added': ['Screen', '{filter} added.'],
    'x-edit-removed': ['Screen', '{filter} removed.'],
    'x-edit-moved': ['Screen', '{filter} moved.'],
    'x-edit-connected': ['Screen', '{from} now feeds {filter}.'],
    'x-edit-disconnected': ['Screen', '{from} no longer feeds {filter}.'],
    'x-edit-window': ['Screen', 'Match waits up to {window} ms now.'],
    'x-edit-runs-on': ['Screen', '{filter} runs on processor {processor} now.'],
    'x-edit-general': ['Kite', 'Every branch reads common frames now.'],
    'x-undone': ['Kite', 'Taken back.'],
    'x-redone': ['Kite', 'Made again.'],
    'd-report-change': ['Kite', 'Report learns a heat column either way. That’s five of my minutes, whatever you choose, and it’s on the clock.'],
  }),
  section(D, 'Goal 2: both scenarios hold', {
    'x-g1-done': ['Kite', 'Every line has its heat, and the whole count still gives the primes. Goal one.'],
    'd-g2-1': ['Kite', 'Second goal: all three scenarios hold. The table shows my estimate for one more instrument.'],
    'x-g2-copy-2': ['Kite', 'One more instrument by copies: {nextEstimate} minutes more, with {leftAfter} left.'],
    'x-g2-general': ['Kite', 'The next instrument needs its Unpack and some wiring: {nextEstimate} minutes, with {leftAfter} left.'],
    'x-g2-store': ['Kite', 'With the store, the next instrument needs its Unpack and a pipe into the store: {nextEstimate} minutes, with {leftAfter} left.'],
    'x-g2-store-copies': ['Kite', 'With the store, the next instrument needs its own copies and a pipe into the store: {nextEstimate} minutes, with {leftAfter} left.'],
    'd-build-ask': ['Kite', 'Once I build, changes cost my minutes. Shall I build it?'],
    'd-build-ask-red': ['Kite', 'Changing it doesn’t hold. Once I build, changes cost my minutes. Build it as it is, or change it first?', { mood: 'careful' }],
    'd-built': ['Kite', 'Built. {spentMinutes} of my minutes gone; {minutesLeft} left until dawn.'],
    'd-built-red-mara': ['Mara', 'Then the next instrument may miss dawn. Your call. It goes in the record.', { mood: 'even, not reproachful' }],
    'd-sophia-heat': ['Sophia', 'Four bursts, and closed or open, the plates stay just as warm. I won’t say it out loud until a whole count agrees.', { mood: 'hushed, holding back' }],
  }),
  section(D, 'Goal 3: the laser, alone', {
    'd-g3-mara-1': ['Mara', 'One more, if there’s time. The survey probe holds its distance with a ranging laser, a hundred readings a second.', { mood: 'excited, practical' }],
    'd-g3-mara-2': ['Mara', 'Its log is in the probe’s recording too, in a format of its own: C. Sophia wants it.'],
    'd-g3-q': ['Student', 'Sophia, what would the laser tell you about the plates?'],
    'd-g3-sophia': ['Sophia', 'Whether a plate moves when it closes: its distance during the dim, against just before.', { mood: 'lit up' }],
    'd-g3-kite-1': ['Kite', 'Format C’s filters are in Filters now. New control under my words: Runs on, which processor does a filter’s or a branch’s work.'],
    'k-malik-call': ['Malik', 'That’s my spare. What does the laser need it for?', { mood: 'steady, wary' }],
    'k-malik-a': ['Student', 'Processor one can’t carry everything and keep up.'],
    'k-malik-b': ['Student', 'It doesn’t need it. I’ll put it back on processor one.'],
    'k-malik-ok-b': ['Malik', 'Thank you. I’d rather keep it free.'],
    // Kite's card after Malik's answer says why to press, not keys alone (play-through 5, item 14).
    'd-after-malik': ['Kite', 'Replay when you’re ready, and see what each processor carries.'],
    'k-malik-ok': ['Malik', 'Then it’s the laser’s tonight. If processor one quits, I take it back, and you lose the laser.'],
    'd-g3-built': ['Kite', 'Built. {minutesLeft} of my minutes to spare before dawn.'],
    'x-estimate-fewer': ['Kite', 'Two copies were enough; my estimate assumed three.'],
    'x-heat-order-risk': ['Kite', 'It holds, but heat’s Calibrate comes before its Drop damaged, the order that hid the twelve. It goes in the record as a risk.'],
    'x-heat-nodrop': ['Kite', 'One thing before you build: the heat branch has no Drop damaged. {damagedIn} damaged frames reached the report on the probe’s recording.'],
    'd-sophia-laser': ['Sophia', 'A few millimetres, at every burst. A plate that moves when it closes. I want the whole count before I believe it.', { mood: 'wonder, carefully kept' }],
  }),
  section(D, 'Kite’s reaction to a replay: refused at the edit', {
    'x-refused-raw-1': ['Kite', 'You want {filter} to clean these too. But it reads common frames, and this pipe brings raw format {format}.'],
    'x-refused-raw-2': ['Kite', 'Something has to unpack them first.'],
    'x-refused-copy': ['Kite', '{filter} reads one camera’s format, and this pipe brings raw format {format}. A copy reads one format only.'],
    'x-refused-sample': ['Kite', '{filter} reads a raw format, and where you put it the pipe carries {carries}.'],
    'x-refused-next': ['Kite', 'Then {filter}, after it, would get {carries}, which it can’t read.'],
    'x-refused-remove': ['Kite', 'Without that filter, {filter} would get {carries}, which it can’t read.'],
    'x-refused-connect': ['Kite', 'That pipe can’t end there: {filter} can’t read {carries} on that port.'],
    'x-refused-port': ['Kite', '{filter} has no free input port: {uses} already feeds it.'],
    // What a second camera's stream needs, after a refused pipe or a replay with its branch open (play-through 4, item 1).
    'x-two-ports': ['Kite', 'A second stream needs a filter with two input ports: it matches each dim with the readings from the same moment. Look in Filters.'],
    'x-refused-other': ['Kite', 'That can’t go there: {filter} can’t read {carries}.'],
    // A Measure put where every item is one number already: what to do instead (play-through 5, item 4).
    'x-refused-number': ['Kite', 'Nothing is left to measure there: each item is one number already. Leave Measure out and carry that pipe on.'],
    'x-refused-fixed': ['Kite', 'That can’t be done: {reason}.'],
  }),
  section(D, 'Kite’s reaction to a replay: before the recordings', {
    'x-open-in': ['Kite', 'A filter is in place, but one of its input ports has no pipe; the diagram shows which. Nothing would reach it.'],
    'x-open-out': ['Kite', '{filter} makes its items, and its output goes nowhere. Connect it to whatever needs them.'],
    'x-open-join': ['Kite', '{filter}’s output goes nowhere: no box in the chain has an input port free.'],
    'x-miss-opt-drop': ['Kite', 'The optical branch has no Drop damaged now. The probe’s weak short-range antenna damages frames too.'],
    'x-miss-opt-cal': ['Kite', 'No Calibrate on the optical branch. Without it, the camera’s own glow creeps up, and Measure counts it as plate light.'],
    'x-miss-opt-measure': ['Kite', 'No Measure on the optical branch. Detect dims needs one number per frame, and nothing makes it now.'],
    'x-miss-heat': ['Kite', 'The heat branch has no Measure. Match needs one number per frame, and nothing makes it.'],
    'x-twice-drop': ['Kite', 'Drop damaged is in the {branch} branch twice. The second only meets frames the first let through, and costs me minutes and processor time.'],
    'x-twice-cal': ['Kite', 'Calibrate is in the {branch} branch twice. The second takes the camera’s own glow off again, from frames that no longer have it.'],
  }),
  section(D, 'Kite’s reaction to a replay: the whole count', {
    'x-broken-order-1': ['Kite', 'You kept Drop damaged, so you expected it to catch the damaged frames. But it comes after Calibrate again.'],
    'x-broken-order-2': ['Kite', 'Look at the report: the twelve is back. Calibrate wrote the damage away again.'],
    // For a student who skipped Understand: they never saw the chain fixed, so nothing is "kept" or happens "again".
    'x-broken-order-skipped-1': ['Kite', 'Drop damaged A comes after Calibrate A on the optical branch, so it can’t catch the damaged frames.'],
    'x-broken-order-skipped-2': ['Kite', 'Look at the report: line five says twelve. Calibrate wrote the damage away before Drop could see it.'],
    'x-broken-after-measure-1': ['Kite', 'Drop damaged is in, after Measure. You likely thought anywhere before Detect would do.'],
    'x-broken-after-measure-2': ['Kite', 'Measure makes one number per frame and carries no damage mark on. Look at the report: line {wrongLine} says {wrongCount}.'],
    'x-broken-cal-after-1': ['Kite', 'Calibrate is there, after Measure. Measure counts light above a set level, so the camera’s own glow had to come off first.'],
    'x-broken-cal-after-2': ['Kite', 'The first third of the whole count is right. From line {wrongLine} on, the report’s counts go wrong.'],
    'x-broken-other': ['Kite', 'The whole count goes wrong; the report marks the lines. Look in its pipes for the first one that changes.'],
    'x-late-1': ['Kite', 'A long window catches more heat, and costs nothing on the probe’s recording. The whole count has none.'],
    'x-late-2': ['Kite', 'So every dim waited the full {window} ms. The burst of {lateBurst}’s line came after the next burst ended.'],
    'x-late-two-1': ['Kite', 'The dims wait in both Matches, one after the other: {window} plus {laserWindow} ms.'],
    'x-late-two-2': ['Kite', 'On the whole count, the line for the burst of {lateBurst} came {lateBy} ms after the next burst ended.'],
  }),
  section(D, 'Kite’s reaction to a replay: the probe’s recording', {
    'x-tonight-heat': ['Kite', 'The plates seem warmer at every burst, open or closed. The report shows the level climbing.'],
    's-drift': ['Sophia', 'If the plates warmed, they’d warm at the dims. These warm whether they’re closed or not: that’s the camera settling, not the plates.', { mood: 'careful, a little disappointed' }],
    'x-tonight-laser': ['Kite', 'The laser lines say a different movement at every burst; the report shows them. Something damaged is getting through.'],
    'x-noheat-1': ['Kite', 'Match waited {window} ms, and a heat frame comes about three tenths of a second late.'],
    'x-noheat-2': ['Kite', 'So every dim was gone before its heat arrived: {heatDims} of 596.'],
    'x-few-1': ['Kite', 'You gave Match {window} ms; heat comes about three tenths late. {heatDims} of 596 dims got one, under nine in ten.'],
    'x-few-2': ['Kite', 'A dim needs the first heat frame after it ends: they come a tenth of a second apart, then late.'],
    'x-few-stall': ['Kite', 'The dims still missing fell in the heat line’s stalls, which last up to two point four seconds.'],
    'x-load-1': ['Kite', 'Each filter is quick alone. But processor one has more to do than it has time for, so items queue in the pipes.'],
    'x-load-2': ['Kite', 'Items waited in the pipes, and the report fell {behind} seconds behind the star.'],
    'x-load-laser': ['Kite', 'You gave the laser the same branch as heat. But it sends a hundred readings a second: {msLaser} ms of work every ten.'],
    'x-clock-other': ['Kite', 'This costs me {designMinutes} minutes: the laser would miss dawn by {lateMinutes}.'],
    'x-clock-captain': ['Captain', 'Heat at dawn, as I asked. The laser joins at the next count.', { mood: 'calm, decided' }],
    'x-clock-sophia': ['Sophia', 'A count later, then. I’d rather have it right than early.', { mood: 'disappointed, then steady' }],
    'x-hold-second': ['Kite', 'It holds, with the laser’s filters on processor two. Neither is past {loadMax} % busy. That’s the spare Malik steers with.'],
    'x-hold-uncal': ['Kite', 'It holds on one processor, {load1} % busy. Without Calibrate the laser’s distances drift; the change at each dim is still right.'],
    'x-hold-after-count': ['Kite', 'It holds, and every dim has its heat. Match now waits for each whole burst, holding up to {held} laser readings in memory.'],
    'x-hold-store': ['Kite', 'It holds, and every dim has its heat. But every filter that reads the store now depends on how it’s laid out.'],
    'x-hold-one': ['Kite', 'It holds on one processor; the processor lamps at the top show how busy each one is.'],
    'x-store-offer': ['Kite', 'Want to see the whole count replayed twice, without emptying the store in between?'],
    'q-store': ['Kite', 'Before it replays: the store still holds everything from the first replay. What do you expect the counts to be?'],
    'x-store-shown': ['Kite', 'The two became {doubledFirst}, and every count after it doubled. Each filter that reads the store sees what the others left in it.'],
    'x-not-replayed': ['Kite', 'You changed the design since the last replay. The table shows the old numbers until you replay.'],
  }),
  section(D, 'Hints: where to look, which measure, one change', {
    'h-ref-1': ['Kite', 'The pipe was refused. What kind of item does each end take?'],
    'h-ref-2': ['Kite', 'The two ports are highlighted with their kinds. Find what turns one kind into the other.'],
    'h-ref-3': ['Kite', 'I’ve put {unpack} in front of {filter}: it turns its camera’s raw format into the common frames that {filter} takes.'],
    'h-ref-3-other': ['Kite', 'Nothing I can add makes that pipe fit. Put a filter there whose input port takes {kind}.'],
    'h-swap-1': ['Kite', 'The copies read raw format {format} only. A filter that hands on the common format can’t stand in front of them.'],
    'h-swap-2': ['Kite', 'So the copies have to go before the general filters come in. Deleting a copy always goes through.'],
    'h-swap-3': ['Kite', 'Delete the copies first. Then put {unpack} after {source}, and the general filters after it. The swap is yours to make.'],
    'h-port-1':['Kite', 'Which filter in Filters has two input ports?'],
    'h-port-2': ['Kite', 'Match has two: one for the dims, and one for another stream’s readings.'],
    'h-port-3': ['Kite', 'I’ve put a Match after Detect dims and connected {from} to its second port.'],
    'h-open-1': ['Kite', 'Something in the diagram has a port with no pipe.'],
    'h-open-2': ['Kite', 'It’s highlighted in the diagram: {filter}, its {port} port.'],
    'h-open-3': ['Kite', 'I’ve connected {from} to {filter}: that’s where its readings come from.'],
    'h-open-3-source': ['Kite', 'I’ve added {filter} straight after {source}: its raw format has to be read before anything else.'],
    'h-miss-1': ['Kite', 'One branch lacks a filter the others have.'],
    'h-miss-2': ['Kite', 'Compare that branch with the optical one, filter by filter.'],
    'h-miss-2-optical': ['Kite', 'Compare the optical branch with the chain you fixed: Drop damaged, Calibrate, Measure.'],
    'h-miss-3': ['Kite', 'I’ve added {filter} to that branch: {why}.'],
    'h-twice-1': ['Kite', 'One filter does its job twice in a branch.'],
    'h-twice-2': ['Kite', 'Look at the {branch} branch: {filter} appears twice.'],
    'h-twice-3': ['Kite', 'I’ve removed the second {filter}: the first had done its job.'],
    'h-broken-1': ['Kite', 'The whole count went wrong. Where did a damaged frame lose its mark this time?'],
    'h-broken-1-cal': ['Kite', 'The whole count goes wrong only late. What creeps up during a count?'],
    'h-broken-2': ['Kite', 'Replay the whole count and look into the optical pipes: count the frames marked damaged in each.'],
    'h-broken-3': ['Kite', 'I’ve put the optical branch in order: Drop damaged first, then Calibrate, then Measure. Drop needs the marks before anything rewrites them.'],
    'h-late-1': ['Kite', 'The whole count has no heat. What does Match do when nothing comes?'],
    'h-late-2': ['Kite', 'Look at the line for the burst of {lateBurst} on the whole count, and at both your windows.'],
    'h-late-3': ['Kite', 'The laser’s readings are never late, so its wait only holds lines up. Heat’s has to outlast its lateness, and not by much. Your numbers.'],
    'h-late-2-heat': ['Kite', 'Look at the line for the burst of {lateBurst} on the whole count, and at Match’s window: {window} ms.'],
    'h-late-3-heat': ['Kite', 'A shorter wait loses dims when heat stalls; a longer one holds each line past its burst. Pick the window between.'],
    'h-tonight-1': ['Kite', 'The probe’s lines say something the whole count can’t check.'],
    'h-tonight-2': ['Kite', 'Compare the heat level line by line, and look at what the heat branch does to each frame.'],
    'h-tonight-3': ['Kite', 'I’ve put Calibrate in the heat branch: the camera’s own glow was still settling.'],
    'h-tonight-2-laser': ['Kite', 'Look into the laser branch on the probe’s recording: count the readings marked damaged that reach Match.'],
    'h-tonight-3-laser': ['Kite', 'I’ve put Drop damaged straight after Unpack C: damaged readings were reaching Match.'],
    'h-noheat-1': ['Kite', 'No dim got its heat. How late is a heat frame?'],
    'h-noheat-2': ['Kite', 'Heat comes about three tenths of a second late. Compare that with Match’s window: {window} ms.'],
    'h-noheat-3': ['Kite', 'Too short a wait, and no dim gets heat; too long, and every line comes late. Heat is three tenths late and a tenth apart.'],
    'h-few-1': ['Kite', 'Most dims got heat, but not nine in ten.'],
    'h-few-2': ['Kite', 'Heat frames are a tenth of a second apart and three tenths late. Compare that with {window} ms.'],
    'h-few-3': ['Kite', 'A longer wait gives more dims their heat, and holds each dim that much longer before the report. The number is yours.'],
    'h-load-1': ['Kite', 'The report fell behind. Which processor has too much to do?'],
    'h-load-2': ['Kite', 'Open Load and minutes in the panel below: time per item for each filter against the time between items, on processor one.'],
    'h-load-3': ['Kite', 'On processor two the laser keeps up, and Malik loses his spare. Without its Calibrate it fits on one, uncalibrated. Your call.'],
    'h-clock-1': ['Kite', 'This costs more of my minutes than are left.'],
    'h-clock-2': ['Kite', 'Look at the clock’s lines: which filters would I write new?'],
    'h-clock-3': ['Kite', 'That choice is yours: there’s no change I can make that costs nothing.'],
    // The two prices of the laser past dawn (play-through 5, item 2).
    'h-clock-3-cal': ['Kite', 'Built as it is, the laser misses dawn by {lateMinutes}. Without its Calibrate it costs me {lighterMinutes} minutes and makes dawn, uncalibrated. Your call.'],
    'h-change-1': ['Kite', 'Changing it doesn’t hold. What would the next instrument cost on this design?'],
    'h-change-2': ['Kite', 'Read the clock’s lines for the next instrument: which filters would I write new?'],
    'h-change-3': ['Kite', 'With an Unpack per camera, turning its format into common frames for shared filters, heat costs {otherMinutes} and the next {otherNext}. Your call.'],
    'h-none-1': ['Kite', 'Nothing has replayed yet. What do you expect the design to do as it stands?'],
    'h-none-2': ['Kite', 'Replay sits under my words, with both recordings.'],
    'h-none-3': ['Kite', 'Press Replay, then read the table cell by cell.'],
    'h-intro': ['Kite', 'Hints come in three steps: where to look, which measure, then one change I make for you.'],
    'h-drop-heat': ['Kite', 'Drop on heat changes nothing you can see tonight: each line averages hundreds of frames. Without it, that goes in the record as a risk.'],
  }),
  section(D, 'Skip, and Ask: five concepts with Kite’s dark animated pictures', {
    'skip': ['Kite', 'Skipped. It’s in the handbook if you want it later.'],
    'a-filter-1': ['Kite', 'A filter takes items in, does one job with them, and sends results on.'],
    'a-filter-2': ['Kite', 'It doesn’t know who sent them or who gets them. So you can move it, reuse it, or test it alone.'],
    'a-pipe-1': ['Kite', 'A pipe carries items from one filter to the next, in the order they were sent.'],
    'a-pipe-2': ['Kite', 'It changes nothing it carries. When the filter after it is busy, items wait inside the pipe.'],
    'a-port-1': ['Kite', 'A port is where a pipe meets a filter. Each takes or sends one kind of item: raw frames, numbers, dims.'],
    'a-port-2': ['Kite', 'Pipes only join ports of the same kind. That check can’t see what a filter needs beyond the kind.'],
    'a-stream-1': ['Kite', 'A stream is the items in one pipe, one after another, for as long as the source sends.'],
    'a-stream-2': ['Kite', 'A filter works on it item by item. It doesn’t wait for the end of the stream to start.'],
    'a-wait-1': ['Kite', 'A filter that pairs two streams must wait for the slower one. Its window says how long at most.'],
    'a-wait-2': ['Kite', 'Everything behind it waits too. A long window catches late items, and makes every line later when they never come.'],
  }),

  // ================================================================ After the goals
  section(E, 'Kite’s patch to review', {
    'p-1': ['Kite', 'Before the record: Sophia asked me for each line’s exposure time, how long the camera gathered light.', { mood: 'a little pleased, then straight' }],
    'p-2': ['Kite', 'No pipe carries it, so I let Report open the optical camera’s raw file and read it there. Both recordings pass.'],
    // The camera's news, not Kite's change: what his patch does with it is the student's to find (play-through 4, item 10).
    // The student looks for the problem first; the newer camera comes as the confirmation (play-through 5, item 9).
    'p-ask': ['Kite', 'Do you see a problem with this change?'],
    'p-a-right': ['Student', 'Report reads the camera’s raw file itself. A camera with a new format would break it.'],
    'p-r-right': ['Kite', 'Right. After tonight Mara fits her newer camera. A new Unpack reads its frames, but Report opens a raw file it can’t read.'],
    'p-r-right-copies': ['Kite', 'Right. After tonight Mara fits her newer camera. New copies handle its frames, but Report, reading around its pipe, opens a file it can’t read.'],
    'p-a-refuse': ['Student', 'Report now gets raw frames it can’t read.'],
    'p-r-refuse': ['Kite', 'Report never gets frames: its pipe brings bursts. It opens the raw file itself, and today’s file it can read.'],
    'p-a-nothing': ['Student', 'No, it’s fine: both recordings passed.'],
    'p-r-nothing': ['Kite', 'Both were made with today’s camera. A replay tests only what’s in them, and Mara’s newer camera isn’t.'],
    'p-name': ['Kite', 'So Report now knows the optical camera’s raw format, and no pipe shows it. That’s a hidden dependency.'],
    'p-decide': ['Kite', 'Your call. Kept, Sophia has the exposure tonight, and it breaks quietly when the camera changes. Taken out, there’s none until a pipe carries it.'],
    'p-kept': ['Kite', 'Kept. Replayed with Mara’s new camera: the counts stay right, and every line’s exposure reads unreadable. That change will cost me {cameraMinutes} minutes.'],
    'p-removed': ['Kite', 'Taken out: {removeMinutes} of my minutes tonight. Replayed with Mara’s new camera: the counts stay right, and that change will cost me {cameraMinutes}.'],
    // Taking the patch out needs more minutes than Kite has before dawn: it comes out after the count.
    'p-removed-late': ['Kite', 'It comes out after the count: that costs me {removeMinutes} minutes, and I have {minutesLeft} left tonight.'],
    'p-removed-late-2': ['Kite', 'Fitting Mara’s new camera then costs me {cameraMinutes} minutes.'],
  }),
  section(E, 'A question from Mara about another system of the ship', {
    'e2-1': ['Mara', 'My power log pairs each battery reading with the panels’ reading from the same moment. The panels’ link runs late.', { mood: 'thinking aloud' }],
    'e2-2': ['Mara', 'The pairing waits up to three seconds. The low-battery alarm reads after it. When does it hear a sudden drop?'],
    'e2-a-right': ['Student', 'Up to three seconds late, whenever the panels’ reading is late.'],
    'e2-r-right': ['Mara', 'Yes. The alarm waits for panel data it doesn’t even need. Here’s my power log, drawn your way: which pipe should it read from?'],
    // The task under her words while the picture waits for a press (shown, not said).
    'e2-where': ['Screen', 'Press the pipe of Mara’s power log the alarm should read from.'],
    'e2-p-battery': ['Mara', 'Yes, there: straight from the battery, before the pairing. It never waits for the panels. I’ll give the alarm its own branch.'],
    'e2-p-panels': ['Mara', 'That pipe carries the panels’ readings. The alarm needs the battery’s, and those come in on time.'],
    'e2-p-after': ['Mara', 'That’s where it reads now, after the pairing: up to three seconds behind.'],
    'e2-a-once': ['Student', 'At once: the battery reading isn’t late.'],
    'e2-r-once': ['Mara', 'The battery reading is on time. But it waits in the pairing for its panel partner, and the alarm sits behind it.'],
    'e2-a-never': ['Student', 'Never, if the panels’ link fails.'],
    'e2-r-never': ['Mara', 'Not never: the pairing gives up after three seconds and sends it on. So, three seconds late, every time.'],
  }),
  section(E, 'The decision record', {
    'rec-intro': ['Kite', 'I drafted the decision record from your replays. The last sentence is yours: what this design gives up, and why the crew can accept it.'],
    'rec-short': ['Kite', 'Write it as a whole sentence: what the design gives up, and why the crew can accept it.'],
    'rec-issue': ['Record', 'Issue: the chain had to take the survey probe’s heat camera, and then its laser, before dawn; on the whole count it gave a twelve.'],
    'rec-fix': ['Record', 'Decision: Drop damaged before Calibrate, so damaged frames are dropped before anything rewrites their checksum.'],
    'rec-heat-general': ['Record', 'Decision: each camera’s raw format is read by its own Unpack, which stands between the camera and every other filter, the tactic called use an intermediary; Drop damaged, Calibrate and Measure the plate are general, written once and shared by every branch, the tactic called abstract common services; only Unpack reads a raw format, so a new format changes only its own Unpack, the tactic called restrict dependencies.'],
    'rec-heat-mixed': ['Record', 'Decision: the heat camera read by its own Unpack and general filters; the optical branch keeps its old filters.'],
    'rec-heat-copies': ['Record', 'Decision: copies of the old filters for each new format, the optical branch untouched; only the filters on a camera’s own branch read its raw format, so a new format changes only its own branch, the tactic called restrict dependencies.'],
    'rec-join-match': ['Record', 'Decision: Match before Count bursts, waiting up to {window} ms for heat{laserJoin}.'],
    'rec-join-after': ['Record', 'Decision: Match after Count bursts, waiting up to {window} ms for heat{laserJoin}.'],
    'rec-join-store': ['Record', 'Decision: a shared store; readings are looked up by time when a burst closes.'],
    'rec-laser': ['Record', 'Decision: the laser’s branch {laserBranch}, on processor {laserProcessor}.'],
    'rec-sc-change': ['Record', 'Scenario (modifiability): when Mara gets one more instrument working, in its own format, tonight once the heat camera is built, in the chain from the cameras to the report, Kite shall write and test the change and the whole count shall still give the primes, within what Kite has left of his 70 minutes before dawn.'],
    'rec-sc-perf': ['Record', 'Scenario (performance): when heat frames come late and stalling, on a replay of the probe’s recording, the chain shall give at least nine in ten dims a heat reading; when no heat comes, on a replay of the whole count, the chain shall put every line in the report before the next burst ends.'],
    'rec-tc': ['Record', 'Technical constraint (Mara): the heat camera writes its own format.'],
    'rec-evidence-late': ['Record', 'Evidence: Kite’s minutes all 70 by dawn, and {lateMinutes} more after it; whole count {linesRight} of 37 lines, all on time; probe’s recording {heatDims} of 596 dims with heat; the longest any item waited for its processor, {longestWait} ms.'],
    'rec-evidence': ['Record', 'Evidence: Kite’s minutes {spentMinutes} of 70; whole count {linesRight} of 37 lines, all on time; probe’s recording {heatDims} of 596 dims with heat; the longest any item waited for its processor, {longestWait} ms.'],
    'rec-costs': ['Record', 'Cost of each change on this chain: heat {heatMinutes} minutes, the laser {laserMinutes}, Mara’s new camera {cameraMinutes} (estimated).'],
    'rec-laser-late': ['Record', 'Not by dawn: the laser joins at the next count, {lateMinutes} minutes of Kite’s work late.'],
    'rec-given': ['Record', 'Given up: {given}.'],
    'rec-spare': ['Record', 'Malik’s spare processor: {spare}.'],
    // The kept patch by name, with its cost (play-through 5, item 8).
    'rec-risk-patch': ['Record', 'Kite’s patch kept: Report reads the optical camera’s raw file around its pipe for the exposure time. When the camera is replaced, the exposure becomes unreadable, and fitting the new camera costs {cameraMinutes} minutes.'],
    'rec-patch-out': ['Record', 'Kite’s patch taken out: the report has no exposure time until a pipe carries it.'],
    'rec-risk-heat-order': ['Record', 'Risk: on the heat branch Calibrate comes before Drop damaged, the order that hid the twelve on the optical branch.'],
    'rec-risk-store': ['Record', 'Risk: the store must be emptied before every replay; every filter that reads it depends on its layout.'],
    'rec-risk-uncal': ['Record', 'Risk: the laser’s distances are not calibrated; only their change at a dim is right.'],
    'rec-risk-nodrop': ['Record', 'Risk taken: the heat branch has no Drop damaged; each line averages hundreds of frames, so a damaged one hardly shows.'],
    'rec-not-covered': ['Record', 'Not covered by a scenario: heat stalls longer or more frequent than tonight’s; a second camera replaced at the same time.'],
    'rec-again': ['Record', 'Decide again if: Mara replaces the optical camera (Kite estimates {cameraMinutes} minutes); another instrument arrives; heat stalls longer or more often than tonight.'],
    'rec-followups': ['Record', 'Follow-up from this review: Mara’s battery alarm reads before the pairing.'],
    'rec-check-1': ['Record', 'Does yours name what was given up?'],
    'rec-check-2': ['Record', 'Does it give a number?'],
    'rec-check-3': ['Record', 'Does it give a reason the crew can accept?'],
    // The style named, with what the student did with it, before the Captain's thanks (play-through 5, item 35).
    'rec-style-general': ['Kite', 'You built in the pipe-and-filter style: one job per filter, pipes between. Your Unpack before general filters keeps the next instrument cheap.', { mood: 'quietly proud of the student' }],
    'rec-style-copies': ['Kite', 'You built in the pipe-and-filter style: one job per filter, pipes between. Your copies were quick tonight, but every new format costs more.', { mood: 'quietly proud of the student' }],
    'rec-style-store': ['Kite', 'You built in the pipe-and-filter style: one job per filter, pipes between. Only your shared store ties filters together.', { mood: 'quietly proud of the student' }],
    'rec-captain': ['Captain', 'Both cameras at dawn, and the count read right. Thank you, architect.', { mood: 'warm, brief' }],
    // Both cameras in by dawn, and only taking Kite's patch out left for after the count (play-through 4, item 19).
    'rec-captain-patch-late': ['Captain', 'Both cameras at dawn, and the count read right. The patch comes out after the count. Thank you, architect.', { mood: 'warm, brief' }],
    'rec-captain-late': ['Captain', 'Heat at dawn, and the count read right; the rest follows after the count. Thank you, architect.', { mood: 'warm, brief' }],
  }),

  // ================================================================ Asked at exercise 3's start, about this one
  section('Exercise 3', 'What exercise 3 asks about this exercise', {
    'x3-1-a': ['Malik', 'Since the rock, my gyro, which says where we point, throws a wild spike now and then.', { mood: 'concerned, practical' }],
    'x3-1-b': ['Malik', 'My chain averages each second of gyro readings, then drops any reading that jumps too far. What does that drop filter catch?'],
    'x3-1-a-right': ['Student', 'Almost nothing: the average has already blended each spike in.'],
    'x3-1-r-right': ['Malik', 'That’s what I feared. A spike gets smeared over a whole second and nudges the heading. I’ll have Kite drop spikes first, then average.', { mood: 'nods' }],
    'x3-1-a-job': ['Student', 'Every spike: that’s its job.'],
    'x3-1-r-job': ['Malik', 'That’s its job. But after the average, a spike is mixed into a second of good readings, and nothing jumps any more.'],
    'x3-1-a-half': ['Student', 'About half of them.'],
    'x3-1-r-half': ['Malik', 'You’d think some get through whole. But every spike passes the average first, so none still jumps when it gets there.'],
    'x3-2-a': ['Mara', 'The new optical camera is in. It writes a different raw format. With the chain you built, what does Kite have to write?'],
    'x3-2-a-general': ['Student', 'One new Unpack, and Report changed for the exposure.'],
    'x3-2-r-general': ['Mara', 'One filter knew the old format, and Report, through Kite’s patch.'],
    'x3-2-a-copies': ['Student', 'New copies of the optical filters, and Report changed for the exposure.'],
    'x3-2-r-copies': ['Mara', 'Every filter that read format A had to be copied, and Report, through Kite’s patch.'],
    'x3-2-a-nothing': ['Student', 'Nothing: it’s the same kind of camera.'],
    'x3-2-r-nothing': ['Mara', 'Same kind, new raw format. Whatever read the old format directly has to change.'],
    'x3-2-a-every': ['Student', 'Every filter in the chain.'],
    'x3-2-r-every': ['Mara', 'Only what read the raw format. Detect dims and Count bursts never saw it.'],
  }),
];

/**
 * The instrument of the deck a line speaks about: on a short window the deck turns to its page as the line is shown
 * (board-deck-view.mjs `follow`), so one instrument at a time is named by the step.
 */
const DECK = Object.freeze({
  'u-open-1': 'report', 'u-open-2': 'report', 'q-fix': 'report', 'u-fix-both': 'report', 'u-fix-five-only': 'report', 'u-fix-other': 'report',
  'u-look-1': 'stream', 'u-look-2-expected-three': 'stream', 'u-look-2-expected-none': 'stream', 'u-look-2-skipped': 'stream',
  'u-look-3': 'stream', 'u-look-5': 'stream', 'sc-intro-1': 'table', 'sc-read-ok': 'table', 'd-clock': 'load', 'x-g1-done': 'report', 'd-g2-1': 'table',
  'x-g2-copy-2': 'load', 'x-g2-general': 'load', 'x-g2-store': 'load', 'd-built': 'load', 'd-sophia-heat': 'report', 'd-sophia-laser': 'report',
  'x-load-1': 'load', 'x-load-2': 'load', 'x-load-laser': 'load', 'h-load-2': 'load', 'x-clock-other': 'load', 'h-clock-2': 'load', 'h-change-2': 'load',
  'x-tonight-heat': 'report', 'x-tonight-laser': 'report', 'x-noheat-2': 'table', 'x-few-1': 'table', 'x-broken-order-2': 'report', 'x-broken-other': 'report',
  'x-late-2': 'report', 'x-late-two-2': 'report', 'h-tonight-2': 'stream', 'h-tonight-2-laser': 'stream', 'h-broken-2': 'stream', 'b-costs': 'load', 'b-camera': 'load',
});

/** Every line by its key. */
export const LINES = Object.freeze(Object.fromEntries(ALL.flat().map(item => [item.id, DECK[item.id] ? Object.freeze({ ...item, deck: DECK[item.id] }) : item])));
/** The script's headings in order, each with the keys of its lines. */
export const SCRIPT_SECTIONS = Object.freeze(SECTIONS);
/** The line with key `id`; a key the script lacks is an error, so a typo in the logic fails loudly. */
export function lineOf(id) {
  const found = LINES[id];
  if (!found) throw new Error(`No line ${id} in the script`);
  return found;
}

// ---------------------------------------------------------------- What the lines are about, as data the logic reads

/** The stage's boxes in Understand, each with the line Kite says the first time it is pressed. */
export const JOBS = Object.freeze({ calibrateA: 'u-job-calibrate', dropA: 'u-job-drop', measureA: 'u-job-measure', detect: 'u-job-detect', count: 'u-job-count' });

/** The keys a prediction offers. */
export const PREDICTIONS = Object.freeze({
  'q-pipe-2': [{ id: 'three', label: 'Three' }, { id: 'none', label: 'None' }, { id: 'skip', label: 'Skip' }],
  // q-fix: the report's lines are keys too, by their number; these are the rest.
  'q-fix': [{ id: 'none', label: 'None' }, { id: 'skip', label: 'Skip' }],
  'q-store': [{ id: 'primes', label: 'The primes again' }, { id: 'doubled', label: 'Each count twice as big' }, { id: 'skip', label: 'Skip' }],
});

/** The student's questions in each talk, in the order they are offered, each with its answer lines. */
export const TALKS = Object.freeze({
  sophia: {
    opening: ['s-open-1'], closing: ['s-close'], again: 'sc-p-again',
    questions: [
      { ask: 's-q-see', answer: ['s-a-see-1', 's-a-see-2'] },
      { ask: 's-q-when', answer: ['s-a-when-1'] },
      { ask: 's-q-every', answer: ['s-a-every-1'] },
    ],
  },
  mara: {
    opening: ['m-open-1', 'm-open-2'], closing: ['m-close'], again: 'sc-m-again',
    questions: [
      { ask: 'm-q-format', answer: ['m-a-format-1', 'm-a-format-2'] },
      { ask: 'm-q-data', answer: ['m-a-data-1', 'm-a-data-2'] },
      { ask: 'm-q-time', answer: ['m-a-time-1', 'm-a-time-2'] },
      { ask: 'm-q-after', answer: ['m-a-after-1', 'm-a-after-2'] },
      { ask: 'm-q-where', answer: ['m-a-where-1'] },
    ],
  },
});

/** Malik's wish, a need (no longer sorted on a card: round 3 cut the step; kept for the record's words). */
export const SORT = Object.freeze({
  groups: { need: 'Need', requirement: 'Requirement', constraint: 'Technical constraint', idea: 'Idea' },
  card: { id: 'need-spare', group: 'need', owner: 'Malik', text: 'Keep the probe’s second processor free for steering.', wrong: 'sort-wrong', right: 'sort-done' },
});

/**
 * The two scenarios as sentences with parts. A part with `cards` is the student's to fill: one card is right, a wrong
 * one comes back with its line. A part with `given` is filled in, and Kite names it (review B2).
 */
export const SCENARIOS = Object.freeze({
  changing: {
    name: 'Changing it', quality: 'modifiability',
    sentence: 'When {stimulus}, {environment}, in {artifact}, {response}, {measure}.',
    parts: {
      // `asks`: the question whose answer the part's cards rest on (play-through 5, item 1).
      stimulus: { name: 'Source and stimulus', asks: 'm-q-after', cards: [
        // What Mara said is coming once heat works: one more instrument, in its own format (play-through 4, item 7).
        { id: 'new-camera', text: 'Mara replaces the optical camera with the newer model', line: 'sc-c-stim-camera' },
        { id: 'next-instrument', text: 'Mara gets one more instrument working, in its own format', ok: true, line: 'sc-c-stim-ok' },
        { id: 'damaged-frame', text: 'a frame arrives damaged', line: 'sc-c-stim-fault' },
      ] },
      environment: { name: 'Environment', given: 'tonight, once the heat camera is built' },
      artifact: { name: 'Artifact', given: 'the chain from the cameras to the report' },
      response: { name: 'Response', given: 'Kite writes and tests the change, and the whole count still gives the primes' },
      measure: { name: 'Response measure', asks: 'm-q-time', cards: [
        { id: 'boxes', text: 'with as few boxes changed as possible', line: 'sc-c-meas-boxes' },
        { id: 'speed', text: 'with a frame through the chain in under a millisecond', line: 'sc-c-meas-speed' },
        { id: 'minutes', text: 'within what Kite has left of his 70 minutes before dawn', ok: true, line: 'sc-c-meas-ok' },
      ] },
    },
  },
  keeping: {
    name: 'Keeping up', quality: 'performance',
    rows: [
      // The two measures are the student's to fill, from the facts the crew gave (pedagogy review, finding 4); `asks`
      // names the question whose answer a measure needs.
      { id: 'late-heat', when: 'heat comes late', sentence: 'When heat frames come late and stalling, on {environment}, the chain shall {measure}.',
        parts: {
          environment: { name: 'Environment', cards: [
            { id: 'buoy', text: 'a replay of the probe’s recording, the count’s last four bursts', ok: true, line: 'sc-p-env-ok' },
            { id: 'whole', text: 'a replay of the whole count', line: 'sc-p-env-whole' },
          ] },
          measure: { name: 'Response measure', asks: 's-q-every', cards: [
            { id: 'every-dim', text: 'give every dim a heat reading', line: 'sc-p-meas-every' },
            { id: 'in-time', text: 'give each dim its heat reading within 0.3 s', line: 'sc-p-meas-lag' },
            { id: 'nine-in-ten', text: 'give at least nine in ten of the dims a heat reading', ok: true, line: 'sc-p-meas-ok' },
          ] },
        } },
      { id: 'no-heat', when: 'no heat comes', sentence: 'When no heat comes, on a replay of the whole count, the chain shall {measure}.',
        parts: { measure: { name: 'Response measure', asks: 's-q-when', cards: [
          { id: 'by-dawn', text: 'put every line in the report by dawn', line: 'sc-p-time-dawn' },
          { id: 'next-burst', text: 'put every line in the report before the next burst ends', ok: true, line: 'sc-p-time-ok' },
          { id: 'tenth', text: 'put every line in the report within a tenth of a second', line: 'sc-p-time-fast' },
        ] } } },
    ],
  },
});
/** The measures the scenarios set: nine in ten dims with heat, Kite's seventy minutes for heat and one more. */
export const SCENARIO_MEASURES = Object.freeze({ heatShare: 0.9, minutesToDawn: 70 });

/**
 * The windows Match's dial offers, in ms. A Match comes set to DEFAULT_WINDOW, no wait at all: the first replay shows
 * almost no dim with heat, and the student sets the wait from Mara's numbers (0.3 s late, a frame each 0.1 s). On every
 * design both performance scenarios hold from 500 to 1500 ms; at 2000 ms and over a line comes late. HINT_WINDOW is the
 * wait the third hint sets.
 */
export const WINDOWS = Object.freeze([0, 100, 200, 300, 400, 500, 600, 800, 1000, 1500, 2000, 3000]);
export const DEFAULT_WINDOW = 0;
export const HINT_WINDOW = 600;

/** The palette of Add, as the student meets it. */
/**
 * Kite's walk along the chain as found, nine steps in three parts (a step with `part` starts one: "I know this" skips
 * to it). Each step says its lines, names the boxes it reaches (`names`, the boxes' ids), writes a caption that stays
 * under a box (`caption`), and shows what travels in a pipe under it (`sample`, by the pipe's ends; its data comes from
 * the star's first burst on the recording: new-instrument-board-understand.mjs walkSample).
 */
export const WALK = Object.freeze([
  { id: 'walk-1', lines: ['w-1a', 'w-1b'], names: ['camera', 'report'] },
  { id: 'walk-2', lines: ['w-2'], sample: { from: 'camera', to: 'optical1-calibrateA', show: 'frames' } },
  { id: 'walk-3', part: true, lines: ['w-3a', 'w-3b'] },
  { id: 'walk-4', lines: ['w-4a', 'w-4b'], names: ['optical1-calibrateA'], caption: { 'optical1-calibrateA': 'subtracts the camera’s own glow' } },
  { id: 'walk-5', lines: ['w-5a', 'w-5b'], names: ['optical2-dropA'], caption: { 'optical2-dropA': 'drops frames that don’t fit their checksum' } },
  { id: 'walk-6', lines: ['w-6a', 'w-6b'], names: ['optical3-measureA'], caption: { 'optical3-measureA': 'one frame in, one number out' },
    sample: { from: 'optical3-measureA', to: 'detect', show: 'numbers' } },
  { id: 'walk-7', lines: ['w-7'], names: ['detect'], caption: { detect: 'one dim for each dip' }, sample: { from: 'detect', to: 'count', show: 'dims' } },
  { id: 'walk-8', lines: ['w-8'], names: ['count'], caption: { count: 'adds up dims until the burst is over' }, sample: { from: 'count', to: 'report', show: 'count' } },
  { id: 'walk-9', part: true, lines: ['w-9a', 'w-9b'] },
].map(Object.freeze));

/** The highlighted tasks of the opening: under Sophia's lines, then in Kite's column until the fix. */
export const TASKS = Object.freeze({
  findLine: 'Read down the list. Press the first line that can’t be right.',
  findCause: 'Burst five has one dim too many. Find where it comes from. Sophia won’t trust a second camera until then.',
});
/** The report as the opening shows it, large on the stage, and what a found line carries on the deck afterwards. */
export const OPENING_REPORT = Object.freeze({
  heading: 'The star’s last whole count, as the ship’s software wrote it.',
  under: 'One line for each burst. A burst is one group of dims.',
  found: { 5: 'Sophia counted 11', 7: 'Sophia: seventeen belongs here' },
});

/**
 * The crew's facts the design has to fit, pinned on the deck where the student designs (new-instrument-board-play.mjs),
 * each with who said it and the question that brought it (`by`: an ask, `malik` for Malik's call, `laser` for Mara's
 * call in goal three). A student who skipped Requirements sees them all.
 */
export const FACTS = Object.freeze([
  // Everything the scenarios need, once said (play-through 4, item 8): the probe's four bursts, the seventy minutes, the
  // newer camera. `mara-open`: Mara's opening, said when her talk begins.
  // `line`: the line that says it, where that is not the first of its answer; a fact is pinned as that line starts
  // (play-through 5, item 17).
  { who: 'Mara', by: 'mara-open', line: 'm-open-1', text: 'Tonight the chain runs on the probe and reads its optical and heat cameras.' },
  { who: 'Mara', by: 'mara-open', line: 'm-open-2', text: 'The probe caught the count’s last four bursts on both cameras.' },
  { who: 'Mara', by: 'm-q-format', text: 'The heat camera writes its own format, and nobody can change it.' },
  { who: 'Mara', by: 'm-q-data', text: 'Optical: 20 frames a second. Heat: 10 a second, each about 0.3 s late.' },
  { who: 'Mara', by: 'm-q-data', line: 'm-a-data-2', text: 'The heat line stalls about every half minute, for up to 2.4 s.' },
  { who: 'Mara', by: 'm-q-time', line: 'm-a-time-2', text: 'Kite: about 10 minutes to write and test a filter, 5 to change one, 1 to rewire. Dawn is 70 of his minutes away.' },
  { who: 'Mara', by: 'm-q-where', text: 'The probe has two processors: the chain runs on the first, the second is the spare.' },
  { who: 'Mara', by: 'm-q-after', line: 'm-a-after-1', text: 'More instruments will follow, each in its own format.' },
  { who: 'Mara', by: 'm-q-after', line: 'm-a-after-2', text: 'After tonight, a newer optical camera with another raw format.' },
  { who: 'Sophia', by: 's-q-see', line: 's-a-see-1', text: 'Heat in the report: for each burst, how warm a plate is while it is closed, and whether that is warmer than just before.' },
  { who: 'Sophia', by: 's-q-see', line: 's-a-see-2', text: 'Count and heat side by side, on one line per burst.' },
  { who: 'Malik', by: 'malik', text: 'He steers with the spare processor if the first one quits.' },
  { who: 'Sophia', by: 's-q-when', text: 'Each line before the next burst ends: bursts are about 2.5 s apart.' },
  { who: 'Sophia', by: 's-q-every', text: 'Nine in ten dims with a heat reading are enough.' },
  { who: 'Mara', by: 'laser', text: 'The ranging laser: 100 readings a second, its own format C.' },
].map(Object.freeze));

/**
 * What each filter in the palette does, in the words Kite used in Understand, shown under its name in Filters with what
 * it costs Kite (new-instrument-board-studio.mjs studioPipeline).
 */
export const DOES = Object.freeze({
  dropA: 'throws away damaged frames', calibrateA: 'subtracts the camera’s own glow', measureA: 'one number for each frame',
  dropB: 'throws away damaged heat frames', calibrateB: 'subtracts the heat camera’s own glow', measureB: 'one number for each frame, how warm the plate is',
  dropC: 'throws away damaged laser readings', calibrateC: 'corrects the laser’s distance for its drift', measureC: 'one number for each laser reading',
  unpackA: 'turns format A into common frames', unpackB: 'turns format B into common frames', unpackC: 'turns format C into one number per reading, a distance',
  drop: 'the A filter, changed to read common frames', calibrate: 'the A filter, changed to read common frames', measure: 'the A filter, changed to read common frames',
  detect: 'one dim for each dip', count: 'adds up dims until the burst is over',
  match: 'two input ports, one for dims or bursts, one for another camera’s numbers. It pairs each with the numbers from the same moment.',
  store: 'filters write into it, and it keeps everything by time. It takes Count bursts’ place and hands Report whole bursts.',
});
/** The list's groups, in order, each a heading and one line (the Studio's `mission.pipeline.groups`). */
export const PALETTE_GROUPS = Object.freeze([
  { id: 'heat', heading: 'For the heat camera only', line: 'Copies of the three A filters, for the heat camera’s format B.' },
  { id: 'laser', heading: 'For the laser only', line: 'Copies of the three A filters, for the laser’s format C.' },
  { id: 'any', heading: 'For any camera', line: 'The three general filters read common frames: the time, the picture, and a mark if damaged. Written once, placed in every camera’s branch.' },
  { id: 'join', heading: 'To bring two cameras’ data together', line: 'Ready-made.' },
  // Collapsed until the student opens it: the chain's own filters are rarely what Design needs (pedagogy review, 6).
  { id: 'chain', heading: 'In the chain already', line: '', collapsed: true },
].map(Object.freeze));
export const PALETTE = Object.freeze([
  { id: 'copies-B', group: 'heat', from: 1, filters: ['dropB', 'calibrateB', 'measureB'], words: 'Copies for format B: Drop damaged B, Calibrate B, Measure B · about 10 min each to write' },
  { id: 'unpack', group: 'any', from: 1, filters: ['unpackB', 'unpackA'], words: 'Unpack B, Unpack A · about 10 min each to write' },
  { id: 'general', group: 'any', from: 1, filters: ['drop', 'calibrate', 'measure'], words: 'Drop damaged, Calibrate, Measure the plate (general) · the old A filters changed to read common frames · about 5 min each, plus the whole count again' },
  { id: 'match', group: 'join', from: 1, filters: ['match'], words: 'Match · on the ship’s shelf · 1 min to wire', opens: 'd-match' },
  { id: 'store', group: 'join', from: 1, filters: ['store'], words: 'Shared store · on the ship’s shelf · 1 min to wire', opens: 'd-store' },
  { id: 'legacy', group: 'chain', from: 1, filters: ['dropA', 'calibrateA', 'measureA', 'detect', 'count'], words: 'The chain’s own filters: Drop damaged A, Calibrate A, Measure A, Detect dims, Count bursts' },
  { id: 'copies-C', group: 'laser', from: 3, filters: ['dropC', 'calibrateC', 'measureC'], words: 'Copies for format C: Drop damaged C, Calibrate C, Measure C · about 10 min each to write' },
  { id: 'unpack-C', group: 'any', from: 3, filters: ['unpackC'], words: 'Unpack C · about 10 min to write' },
]);

/** Ask: the five concepts, each with its two lines, the line that first offers it and Kite's dark animated picture. */
export const CONCEPTS = Object.freeze({
  filter: { name: 'Filter', lines: ['a-filter-1', 'a-filter-2'], offeredBy: 'u-filter-1', picture: 'A dark glass box with an envelope slot on each side. Envelopes slide in on the left, a stamp falls on each, they slide out on the right. The box is lifted out and set into a second row of pipes; it keeps working.' },
  pipe: { name: 'Pipe', lines: ['a-pipe-1', 'a-pipe-2'], offeredBy: 'u-pipe-1', picture: 'A clear tube; numbered beads travel along it in order and bunch up at its end when the next box pauses.' },
  stream: { name: 'Stream', lines: ['a-stream-1', 'a-stream-2'], offeredBy: 'u-pipe-2', picture: 'A long ribbon of frames scrolling past a reading window; the box beside it emits results while the ribbon is still arriving.' },
  port: { name: 'Port', lines: ['a-port-1', 'a-port-2'], offeredBy: 'u-refused-1', picture: 'Shaped sockets on a box’s edge: a square socket takes only a square plug; a square plug with a scratch on it still fits.' },
  wait: { name: 'Wait', lines: ['a-wait-1', 'a-wait-2'], offeredBy: 'd-match', picture: 'Two conveyor belts meet at a gate. One belt’s parcels arrive late; the gate holds each parcel from the other belt until its partner comes or a timer runs out. The queue behind the gate grows.' },
});

/** Kite's patch: the question's answers, each with its reply; the first is right. */
export const PATCH_ANSWERS = Object.freeze([
  { ask: 'p-a-right', reply: 'p-r-right', copies: 'p-r-right-copies', right: true },
  { ask: 'p-a-refuse', reply: 'p-r-refuse' },
  { ask: 'p-a-nothing', reply: 'p-r-nothing' },
]);

/**
 * Where Mara's alarm should read, answered by pressing a pipe of her power log drawn as three boxes: the battery and
 * the panels' link feed the pairing, and the pairing's output, where the alarm reads now, leaves the picture.
 */
export const ALARM_BOXES = Object.freeze(['Battery', 'Panels’ link', 'Pairing']);
export const ALARM_PIPES = Object.freeze([
  { ask: 'pipe-battery', from: 'Battery', to: 'Pairing', reply: 'e2-p-battery', right: true },
  { ask: 'pipe-panels', from: 'Panels’ link', to: 'Pairing', reply: 'e2-p-panels' },
  { ask: 'pipe-after', from: 'Pairing', to: 'where the alarm reads now', reply: 'e2-p-after' },
]);

/** The crew's question about another system of the ship (review B5 kept Mara's); the first answer is right. */
export const CREW_QUESTIONS = Object.freeze([
  { id: 'power', who: 'Mara', act: 'Answer Mara', ask: ['e2-1', 'e2-2'],
    answers: [{ ask: 'e2-a-right', reply: 'e2-r-right', right: true }, { ask: 'e2-a-once', reply: 'e2-r-once' }, { ask: 'e2-a-never', reply: 'e2-r-never' }] },
]);

/** Exercise 3 asks these at its start, about this exercise (Malik's gyro took the place of its first, review B5). */
export const NEXT_EXERCISE_QUESTIONS = Object.freeze([
  { id: 'gyro', ask: ['x3-1-a', 'x3-1-b'],
    answers: [{ ask: 'x3-1-a-right', reply: 'x3-1-r-right', right: true }, { ask: 'x3-1-a-job', reply: 'x3-1-r-job' }, { ask: 'x3-1-a-half', reply: 'x3-1-r-half' }] },
  { id: 'new-camera', ask: ['x3-2-a'],
    answers: [{ ask: 'x3-2-a-general', reply: 'x3-2-r-general', right: 'general' }, { ask: 'x3-2-a-copies', reply: 'x3-2-r-copies', right: 'copies' },
      { ask: 'x3-2-a-nothing', reply: 'x3-2-r-nothing' }, { ask: 'x3-2-a-every', reply: 'x3-2-r-every' }] },
]);

/** `{why}` of h-miss-3: the reason each stage is added. */
export const WHY_ADDED = Object.freeze({
  drop: 'the probe’s weak short-range antenna damages some of what it sends',
  calibrate: 'the camera’s own glow creeps up during a count',
  measure: 'Detect dims and Match need one number per frame',
});

/**
 * What a design gives up (`{given}`), in two parts (review B1): how heat joins the dims, and who carries the laser.
 * The model sentence beside the student's own is built from the same two parts.
 */
export const GIVEN = Object.freeze({
  join: {
    match: 'a wait of up to {window} ms on every dim, even when no heat comes',
    'match-after-count': 'memory for up to {held} laser readings, held until each burst closes',
    store: 'the filters’ independence: a store that must be emptied before every replay, and readers tied to its layout',
  },
  laser: {
    'second-processor': 'the probe’s spare processor, which Malik steers with if the first fails',
    uncalibrated: 'calibrated laser distances, with processor one {load1} % busy',
    'one-processor': 'headroom on processor one, now {load1} % busy',
    late: 'the laser at dawn; it joins at the next count',
  },
});
export const MODEL_SENTENCE = Object.freeze({
  'second-processor': 'We use the probe’s spare processor for the laser: one processor could not carry it with the rest, and Malik can take it back if processor one fails.',
  uncalibrated: 'We left the laser uncalibrated: Sophia needs how far a plate moves at a dim, not its exact distance, and Malik keeps his spare.',
  'one-processor': 'Everything runs on processor one, {load1} % busy, and Malik keeps his spare.',
  late: 'The laser joins a count after dawn, {lateMinutes} minutes of Kite’s work late; heat and the primes were in time.',
});

/** The record's field for the student's own sentence: a hint that says what belongs there. */
export const RECORD_FIELD = Object.freeze({ label: 'Your last sentence', hint: 'What this design gives up, and why the crew can accept it', checks: ['rec-check-1', 'rec-check-2', 'rec-check-3'] });
