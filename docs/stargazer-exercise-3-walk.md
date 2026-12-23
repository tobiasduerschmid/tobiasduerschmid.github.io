# Keep Watching the Star: the student's walk

Exercise 3 of Stargazer, read once as a first-year student who knows only what the ledger holds at each line (`js/voidbound/exercises/keep-watching-ledger.mjs`), after Dead Air and A New Instrument Before Dawn. For every moment: what I think is going on, what I expect next, and how I would answer. Lines that did not fit were changed in the content; they are listed at the end. The full text of every line, in order, comes from the ledger's own walk (the ledger test reads the same words).

## Before Listen: Sophia's check-in

- **Sophia:** "Before we chase the light, I keep thinking about how we counted changes to my analysis." / "And one about the shortcut Kite tried with my camera."
  - I think: two questions about the last exercise, the change count and the layer shortcut. I know both from exercise 2.
- **Now line on the bridge:** "ask Malik what guidance needs from the light". Guidance is the ship's guidance from the opening film. I expect to talk to Malik.

## Listen

- **Intro:** the mirrors throw the light somewhere; the ship follows the beam; Malik steers by its readings, Sophia keeps every one in her archive. I expect two people who want different things from the same readings.
- **Card, given:** Source "The archive drive"; Environment "Following the beam, with the collector taking 20 readings a second". New: the collector, 20 a second. I do not yet know why the archive drive is the source; I expect the interviews to say.
- **Card, empty:** each part says whom to ask. Clear.
- **Malik:** older than a fifth of a second, or nothing new for a fifth of a second, and he is flying blind; yesterday the display froze for a couple of seconds and he blamed the display. I think: a fifth of a second is 200 ms; the freeze sounds like something upstream stopped, but nobody has said what yet.
- **Sophia:** twenty readings a second, every one is evidence; every reading in the archive within five seconds, none missing.
- **Mara:** the archive drive stops for about two seconds to recalibrate, then stores twice as fast until it catches up; memory is tight, any queue needs a size. Now I connect the source: the archive drive's stop is the event. I suspect it has something to do with Malik's freeze, but I cannot see how yet.
- **Stimulus question:** I choose "The archive stalls: its drive stops for about two seconds to recalibrate", because the card names the archive drive as the source and Mara described this event. The freeze is a symptom, the readings are routine. Answerable from Mara's words.
- **Writing the measure:** I write "Every reading guidance uses is under 200 ms old." from Malik's fifth of a second. Compare shows the model answer; I mark the checklist. Marking "covers both" honestly, I see I left out the gap between updates; the feedback starts from my own mark and points at the model answer. Not a guess: Malik said both halves.
- **Quality:** Timeliness, because Malik needs a new reading often enough, not every reading. Completeness is clearly Sophia's. Then Sophia's card appears in full, which matches what she said.
- **Found out here:** Malik and Sophia need different promises from the same readings: a fresh reading often enough, against every reading within five seconds.

## Diagnose

- **Intro:** a dispatcher takes each reading and calls the archive, then guidance; a call makes the dispatcher wait for the reply. New words, both explained in the line.
- **Prediction:** "The archive recalibrates for two seconds at second 1. What does guidance do?" I reason: the dispatcher calls the archive first and waits; the archive is stopped for two seconds; so guidance gets nothing new for two seconds, then the readings that waited. I can derive it; it is not told.
- **Run:** the instrument says guidance's readings were up to 2,010 ms old and the archive lost nothing, worst 2,000 ms late. The bars stay over the 200 ms line to the end of the run: the backlog drains slowly. Surprise worth having: nothing was lost, and still guidance was blind.
- **Blocker:** "Why does the archive's stall reach guidance?" The dispatcher waits for the archive's reply. The other choices are ruled out by what I just saw (guidance is quick; nothing was lost). Then the card Call–return arrives with an example from the galley.
- **Found out here:** a stall in the archive reaches guidance through the dispatcher's call, which waits: guidance went two seconds without a new reading, and nothing was lost.

## Design

- **Intro:** guidance and the archive are the two consumers of the readings; plan the connection that brings each its readings. The cards Publish–subscribe, Introduce concurrency and Bound queue sizes arrive.
- **Plan:** for each connection, does the sender wait, how many readings it holds, what happens when full. I plan: the sender does not wait; the archive's connection holds at least 40 (two seconds at 20 a second), so 64; when full the new reading is dropped. Answerable from Diagnose and Mara.
- **Coach:** open a connection's properties and set what a full one does; make guidance fresh with the archive complete; claim a style and run the style check. Simple controls name the moves: swap the order of the calls, publish to subscribers each with its own queue, give each consumer its own queue behind the dispatcher. Kite's two console lines explain the connection's properties and the style check when their tasks open.
- **Runs:** swapping the calls gives 1,985 ms instead of 2,010 ms: only the first reading of the stall is saved. Publish–subscribe keeps guidance at 10 ms and the archive complete, caught up by second 5. The dispatcher's own queues do the same. A run with no stall passes every design.
- **Style:** claiming publish–subscribe for my publish–subscribe design passes; claiming call–return fails it. (A student with the dispatcher's queues finds that asynchronous messaging is the style that passes.)
- **Why question:** "Nothing between the collector and guidance waits for the archive." The style-name answer is answered with the dispatcher-with-queues counterexample, which I have just seen pass.
- **Malik:** "Fresh readings the whole way through."
- **Found out here:** swapping the calls saves only the first reading (25 ms); what keeps guidance fresh is a connection that does not wait, and the style's name alone does not.

## Decide

- **Table:** my row and the other passing row meet both cards; they differ only in "Adding a third consumer", which I predict first (publish–subscribe edits no existing component; the dispatcher must be edited to call or queue a third). The note says so.
- **Record:** the cost needs a number from my row; for publish–subscribe the measured cells cost nothing, so I write what the style gives up in words and keep them on the second save. The run that could have proved it wrong: the stall run of my own design. The calm run of my own design is offered and is wrong: no design fails it (this needs the shared change listed below). Reverse it if the archive stalls for four seconds, or readings rise to 60 a second for longer than 3.2 seconds.
- **Found out here:** only a stall run of my own design could have failed it; a run with no stall passes every design.

## Guard

- **Kite:** he made the readings publish–subscribe through a broker that waits when a queue is full, shrank the archive's queue to 16, and every reading still reached the archive. I think: waiting is what broke guidance in Diagnose, so this looks wrong, but his test only counted the archive.
- **Broken line:** the decision, which kept anything on guidance's way from waiting for the archive.
- **Checks:** normal collection passes; every reading reaching the archive passes; replaying the stall fails: after the archive's queue filled, about 0.9 s into the stall, guidance's readings were up to 1,135 ms old, and the Studio's style check disagrees with Kite's claim too. Kite repairs; guidance stays at 10 ms.
- **Found out here:** a broker that waits when the archive's queue is full keeps every reading and still lets guidance go stale, and only replaying the stall shows it.

## Lines the walk changed

1. Listen's intro now introduces the beam, the readings and Sophia's archive before the card names "the archive drive".
2. The card's environment introduces the collector ("with the collector taking 20 readings a second"), and Sophia's introduction gives the rate in her words.
3. The card's parts are ordered Malik first, so the bridge's Now line no longer names the archive before the student has met it.
4. "Write the timeliness card's response measure" became "the response measure of Malik's card": the old wording named the quality before the student chose it.
5. Mara's "The archive computer is old" became "The archive drive is old"; every part runs on the ship's one computer, which the exercise holds fixed.
6. The checklist feedback "Yours leaves out: names what a test counts…" became "Yours leaves out what a test counts…", one phrase per item.
7. Design's intro now says that guidance and the archive are the two consumers before any line uses "consumer".
8. Kite's patch now says he made the readings publish–subscribe; otherwise Guard's verdict ("Kite called his broker publish–subscribe") would be news to the student.
9. The prediction's right answer says guidance works through the readings that waited, not that it "catches up": the run shows guidance still over its limit at second 6.
10. The waiting broker is not a row of Decide's table: it would have shown the student Guard's finding before Guard.
11. The Design why-question's feedback no longer says that a broker that waits goes stale, which was Guard's finding; it points at the dispatcher with its own queues instead.
12. The instrument's sentence gives milliseconds, not tenths of seconds, so that swapping the calls visibly changes it (2,010 to 1,985 ms).

## Not yet right, outside this exercise's files

- The calm run of the student's own design is marked right in the evidence question, because `decision-record.mjs runChoices` counts any run of the student's design. The content marks the stimulus `cannotFail: true` and supplies `record.evidence.cannotFail`; `runChoices` needs to honour them.
- The bridge line for mission index 2 is still the old Double Echo line (`voyage.mjs missions[2]`), which the wiring replaces.
- The interview frame registers an intro clip for every person, so Malik's new introduction would play the old recorded `intro-2-pilot`; `interview-frame.mjs` must skip the intro of a person marked `unrecorded`.
