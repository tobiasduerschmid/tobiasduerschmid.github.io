# Exercise 1 on the board, a newcomer's walk

## Current ending and later replay

This is a simulated student walk. The earlier dated notes below describe previous versions. The current fan coast is 16 ticks.

1. **Compare my two runs.** I have seen the warm spare take up to 16 ticks at 4 W. Both deciding took 2 ticks at 6 W. The fans coast for 16 ticks, the captain wants 4 and Mara has 5 W. I expect to weigh the fastest response against the power available.
2. **Choose a reason.** I recommend both deciding. When I claim that it stays within Mara’s budget, the prompt points me back to the two targets. I can open a worked example about choosing the brightness of a lamp for an eight-hour shift. I can also change my design before sending my recommendation.
3. **Accept a price.** With both deciding, Mara can move the limit to 6 W by borrowing a watt from the jump charger. With a warm spare, the crew keeps the original budget and accepts a wait right at the limit. I choose a benefit and a cost, check the resulting sentence and send it. Both designs have a case. The crew answers only after I send mine.
4. **Apply the idea to a shop.** I know the watchdog must survive to wake the spare. I predict that West takes over. The reminder takes me back to the primary and watchdog on rail A. I notice that the shop’s promotion program runs in East and try again.
5. **Apply the idea to a server.** I know what a timeout measures and that a message can arrive late. I think the server crashed. The reminder asks what silence at two seconds can prove when the server sometimes pauses for three. I can try again, open the full explanations or go to the record.
6. **Check the decision record.** A single power failure can stop several programs, exactly as in the jump. My reason is filled in. I can save without typing, compare it with the model sentence, revise it and finish. The ship log keeps the revised reason, recommendation and scenario limits.
7. **Revisit the design before docking.** Rail B goes down at tick 10. If I chose both deciding, the controller on rail A keeps sending commands. If I put the primary on B and the warm spare and watchdog on A, the watchdog wakes the spare. With a 5-tick timeout the wait in that incident is 10 ticks. I can distinguish that incident from the worst wait across my full set of drills.

**Reading the needles.** Kite’s `crit-try-2` explains what each needle shows. The simulator tests one fault timing on a calm ship and eight after a jump. In both cases the board reports the longest wait it measured for that scenario.

## Phase 1, original walk (2026-12-22)

Played on the board as built for design section 25, phase 1 "Understand", as a student who has never seen the game, any architecture vocabulary or Architecture Studio, and knows only what the opening and the bridge said: the ship made it to another star, then the cabin air stopped moving, and 24 people breathe reserve air. Played twice with Kite's guide at full: at 1360 by 860 with the pointer, and at 375 px by keyboard only (Tab and Enter). Each beat lists what I think is going on, what I expect next, whether I could tell where to act, and any word I had not met. The last part lists what the walk changed.

## First look

- **Going on:** an exercise screen. Most of it is a diagram tool (it says Architecture Studio at its top), Kite talks in a column on the right, a strip at the bottom says "Air strip, No run yet", and three parts on top: Understand (now), Criteria, Design.
- **Expect:** to be shown how the air system works before anyone asks me anything.
- **Where to act:** Next, in Kite's column; it has the focus outline at 375 px after one Tab.
- **Words not met:** none in Kite's words. The diagram's own small print ("«queued»", "In · Clock", "tactic warmSpare", "«plant»") is unexplained. Kite now says to skip it (see changes).

## Beat 1. The loop (Architecture view)

- **Sensor (ringed):** a box is a running part; this one measures oxygen. I see the ring on the box Kite names. Expect: where the reading goes.
- **Line:** "Each line is a message path." The ring sits on the line's label («queued»), not on the line itself, so for a moment I took the label to be the thing. The words "along this one, every reading travels to the oxygen controller" put me right. Expect: the controller.
- **Controller (ringed):** it decides and sends the fan drive a command. Clear.
- **Fans (ringed):** the fans push the air, the sensor measures it again: a loop. "This view shows who talks to whom, not which computer runs each part." First time I hear "computer" here; the sentence explains it enough. I now wonder where the parts run, which is the question beat 5 answers.
- **Where to act:** Next every time; four short stops.

## Beat 2. Watch it work

- **Going on:** Kite names the air strip under the diagram, one square per tick of ship time. "Tick" is new and explained by the same sentence.
- **Where to act:** the button "Run normal operation" in Kite's column, and the task line under his words says to press it.
- **After the run:** a full row of bright squares; the key under the strip now names "Driven" and "Command reached the fans". Kite: a command every 2 ticks, the air never stopped. Expect: something to go wrong.

## Beat 3. How a failure is survived (Availability view)

- **Going on:** a second view tab appears and opens on its own. Kite rings the controller box: it is "the primary", and the note on its box says it has a warm spare, a second copy, ready but idle. I can find the note ("tactic warmSpare"); the word "tactic" is not explained, and Kite does not need it.
- **Watchdog (ringed):** the primary sends it a heartbeat every tick; when the heartbeats stop, it wakes the spare. I see the dashed line between them.
- **Yesterday's drill:** run it. The strip shows a gap of gold squares; the key now adds "Coasting". Kite: no heartbeat, the watchdog woke the spare, for 8 ticks no command came, so the fans coasted, and the air kept moving. I think: the backup works.
- **Expect:** the jump to be different, since the air did stop.
- **Background offered:** "Warm spare and watchdog", with a question about a web server's spare. Answerable from what I just saw.

## Beat 4. Last night

- **Going on:** "During the jump, one of the ship's two power rails, rail A, failed." Rail is new and the sentence says what it is. I run it in the same view.
- **After the run:** gold squares, then dark ones; the key adds "Stopped". Kite: the last command reached the fans at tick 9, they coasted for 10 ticks, then the air stopped. "Nothing in this view explains it: the warm spare was ready."
- **What I think:** the watchdog should have woken the spare. Something in this picture is missing. I expect Kite to show me something new.
- **Nothing said early:** no line so far says both controllers lost power or share a rail; I do not know it yet.

## Beat 5. Where things run (Deployment view)

- **Going on:** a third view opens: three large boxes. Kite rings the middle one, fed by rail A, then the reserve battery's computer; the third is fed by rail B. I can see the primary, the watchdog and the warm spare drawn inside rail A's box.
- **Pointing task:** "which parts do you expect to lose power when rail A fails?" I first thought "the primary", as in yesterday's drill; then I saw the warm spare in the same box and picked it too. A list of every part sits in Kite's column, and clicking a box in the diagram presses its button in the list. The warm spare's box cannot be selected in the diagram (the Studio draws it read-only); its button in the list works.
- **Replay:** the strip gains a row per part that lost power, dark from tick 10, and Kite rings each one in the diagram as the replay reaches tick 10. His words start from what I picked: what I expected and got right, what went dark too, what kept power.
- **Naming:** one fault reached both copies, a single point of failure, which only this view could show. That matches what I now think, and it explains the "missing" thing from beat 4.
- **Then:** the part strip shows Criteria as now, and Kite says the crew will tell us what a fix must achieve, and that this part is not open yet. Nothing told me what the fix is.

## At 375 px by keyboard

- The diagram is shown fitted and small above the strip and Kite's column; it takes no input, so Tab never enters it. Every act (Next, the three runs, the pointing list, Commit, Skip) is a button in Kite's column, in reading order.
- After Next, focus stays on Next; when a stop's controls change (a run button appears, a run finishes, phase 1 ends), focus moves to Kite's new words, so the next Tab lands on the next control.
- "Select them in the diagram or in the list": at this width only the list works. The line still holds because it names the list.

## What the walk changed

- Kite's first diagram stop said nothing about the small print on the boxes; it now says the names are in bold and to skip the small print for now, and calls the box "ringed" so the first ring is tied to his words.
- "Coasting" was in the strip's key from the first look, before any run coasted. The key now names only the states a run has shown, and Kite's line after yesterday's drill says what coasting is ("turning on without orders").
- Beat 3 said the Availability view "shows two oxygen controllers", but the Studio draws the spare only as a note on the primary's box. Kite now rings the primary and points to the note; beat 4 says "the warm spare was ready" instead of "right there".
- Follow-up answers used words a beat introduces only later (the handbook's card for a component names the oxygen controller, the one for a run names a rail). Each follow-up is now offered from the stop that introduces its words.
- Focus fell to the page when a stop's button disappeared (a run starting, the last stop). It now goes to Kite's new words.
- At 1024 by 768 the pointing list pushed Commit below the window; the list is now a compact grid and Kite's column a little wider.
- The Deployment diagram opened at 100 %, so rail B's computer was off screen when Kite named it. Each view is now fitted to the frame when it opens, and again after the replay grows the strip.

## Left as found

- The ring on a line rings the line's label, and the warm spare's box in the Deployment view cannot be selected. Both are the Studio's; the board works round the second with the list.
- The Studio's own status notes ("Simulation complete.", "Kept in this exercise until you reload.") appear in the frame during runs.

# Phases 2 and 3 on the board: a newcomer's walk (2026-12-22)

Played after phases 2 and 3 were put on the board, on the three paths of [the phases walk](stargazer-exercise-1-phases-walk.md), as a student who has never seen the game, architecture vocabulary or Architecture Studio, with Kite's guide at full: the careful student at 1360 by 860 by pointer, the student who tests only the primary's program with a limit of 30 at 375 px by keyboard (Tab, Enter, arrows), and the student who moves only the spare and later tries Mara's idea at 1360 by pointer. Phase 1 was played again on each path. Each beat gives what I think is going on, what I expect next, whether I could tell where to act, any word I had not met, and an estimate of seconds spent thinking about the design against seconds spent reading or finding my way (thinking / reading).

## Phase 1, again, after the load was cut

- **First look.** The Studio's site bar, undo and redo, Overlays, More, the two help buttons, Hide panels and its status notes are gone while the design is read-only; the frame shows the view tabs and the diagram, fitted. The strip says under it: "One tick is one millisecond in the editor." Thinking / reading: 0 / 10.
- **Architecture view.** Kite now says what to skip ("The small squares on a box are its connection points; skip the small print"). I stopped looking for meaning in the squares. Fits at 78 % (was 91 % with crossing lines; the loop now reads left to right, the level line returning over the top).
- **Availability view.** "Times on boxes are in milliseconds, ms: one tick is one millisecond" comes with the first box that shows one (startup = 2 ms). The oval between the primary and the watchdog is named as "only carries the heartbeats". Fits at 78 % (was 57 %).
- **Deployment view.** "The numbers on the lines between computers are link speeds; we don't need them today." Fits at 62 % (was 55 %): rail A's computer with three parts is taller than the frame allows at 80 %.
- **Commit with nothing picked** now says "Nothing is picked yet. Select the parts you expect to go dark, in the diagram or in the list, or skip."
- Phase 1 total, careful path: thinking about 50 s (the pointing guess, the two surprises) against reading and finding my way about 110 s.

## Phase 2, Criteria

1. **Kite opens the phase.** Going on: we know the cause, now what a fix must achieve. Expect: to talk to two people. Where to act: "Talk to the captain", "Talk to Mara" in Kite's column; obvious. Words: none new. 3 / 10 s.
2. **The captain at the bottom left.** His live face (still with reduced motion), his line as a caption beside nothing else; "Go on" under the portrait. His fear is "the air stopping", and "Things break out here, one at a time. Whatever breaks next, the fans keep going." I do not get a list of failures; I now wonder what can break. Questions appear under his face, three, any order, plus "That's all for now". 10 / 25 s.
3. **Mara.** Her pins appear twice: as tags on the three computers in the Deployment view ("Mara: 5 W" on each rail computer, "Mara: sensor, fans" on the reserve) and as a list under "Mara's pins". "And the second?" is my reply between them. Asked how to check a fix: "Yesterday I broke the gentlest thing I could think of. Break what the jump broke, and then whatever else can break." That sends me to the Deployment view to see what can break. On path 2, not asking her idea, she volunteers it on leaving; a note "Mara's idea" appears. 10 / 30 s.
4. **What fails.** "Select each thing that could break, and add it." On the careful path I pressed the rail A computer in the diagram, and its button in the list beside Kite pressed itself; I added rail B's computer, the primary and the reserve. The reserve brought Mara back: "If the reserve goes, the fans have no power, and no software survives that." The card now says "Assumes: the reserve computer has power". On path 3 I pressed the fan drive: "This drill can't break the fan drive on its own. It can cut a computer's power, or stop a controller's or the watchdog's program." On path 2 I pressed Done with nothing: "Nothing fails in the drill yet." This is the step where I reasoned about the architecture: which parts share a power source. 30 / 15 s.
5. **The measure.** "Bracket that gap on the strip": I pressed a square inside the long gap and a bracket "24 ticks" appeared over last night's strip. On path 2, by keyboard, my first Enter landed in a 2-tick gap: "That gap between commands is 2 ticks. Last night had a longer one." The slider's spoken value ("Tick 15: coasting") made the strip usable without seeing it. 10 / 15 s.
6. **The limit.** "Press the square where the limit runs out." I pressed the first dark square, where the air stopped; the card said "At most 10 ticks". Path 3 marked 8 (too strict), path 2 marked 30. 15 / 10 s.
7. **Try it on last night's ship.** One needle per drill, each "24 ticks, over 10" or "8 ticks, within 10". Path 2's run on the program stop alone: "You chose yesterday's drill, and last night's ship passes it again". After adding rail A with a limit of 30: "your limit allows 30. Look on the strip at when the air stopped". Each verdict was about my own criterion, and I could change it in the same place ("Mark the limit again", the list of what fails). 40 / 20 s on path 2, 10 / 10 s careful.
8. **The captain reads it.** Path 2 without rail B: "This covers rail A. And if the other rail goes?" "Show the captain" then waits for a new try. 10 / 10 s.

Phase 2, estimated: careful about 100 s thinking against 145 s reading and finding my way; path 2 about 150 / 170 s; path 3 about 120 / 150 s. The listening to the crew is most of the reading, and it is the elicitation itself.

## Phase 3, Design

1. **The editor opens.** The Studio reloads with undo, redo and zoom; Kite: "drag one onto another computer, or use Move a part, under my words". I could drag the primary and the watchdog in the Deployment view; the warm spare's box would not move, and its entry in Move a part reads "Warm spare (move it here)". At 375 px the frame takes no input and Move a part is the only way, which worked by keyboard. 5 / 20 s.
2. **Survive either rail.** Path 3 moved only the spare: "It had power and never took over. In the Availability view: what must happen before a spare takes over?" The nudge and "where to look" sent me along the heartbeat line. I put the watchdog on the reserve computer: Mara's "Not on the reserve computer, please…" and, new after this walk, Kite's way back in the same block. The careful path passed at once and took the contrast run: 24 ticks with the watchdog left behind. Path 2 moved only the watchdog: "where was the spare it tried to wake?" This is the step with the most design thinking: 60 / 30 s.
3. **Just after a jump.** Malik's portrait is his still picture (the crew interview of this mission does not cast him), with "Show me the log"; the log card says the link stalled for 4 ticks. "Add “just after a jump”" is a button on my criterion card. Running untouched gives 24 ticks and, from then on, the strip draws two duty rows with a takeover mark during the stall. Path 2 pressed the dial down to 2 ("You shortened the timeout so the spare wakes sooner…"), path 3 up to 8 ("But a real failure waits just as long… 12 ticks"); both found 5 or 6. 70 / 40 s.
4. **How ready.** The readiness switch with "Mara's idea: both deciding" beside it; both deciding gave 2 ticks, the power pin turned to "6 W, over" and Mara: "My own idea breaks my own limit." 20 / 15 s.
5. **Done and the stretch.** "Hear the captain's wish" adds a second row of needles at 4 ticks; the two designs give 10 and 2 ticks; the recommendation brings the captain's and Mara's answers, and the Studio goes back to the finished design. 25 / 25 s.
6. **Debrief and record.** One segment at a time, each with Kite's picture, "Next" or "I know this". The record's draft, then one sentence; pressing Save empty says "Write the sentence first". Saving finishes the exercise; the outro plays and the bridge shows Dead Air done. 30 / 90 s.

Phase 3, estimated: careful about 210 s thinking against 220 s reading; path 2 about 240 / 230 s; path 3 about 260 / 240 s.

## What the walks changed

- The captain no longer lists the failures, and Mara's check names none (her answer is two lines now: the spoken-line limit is 25 words). Kite's failures line asks for pointing; a part the drill cannot break gets one line saying what it can break.
- The watchdog's program is a failure of its own (2 ticks in every design); the reserve computer's power is the criterion's assumption, with Mara's reason.
- The combined drills are drills of the measuring module (`after-jump-rail-a`, `after-jump-rail-b`, `after-jump-program-stop`); "just after a jump, the watchdog stops" is not run, because it never differs from the calm one.
- Kite's lines that pointed at Studio parts that do not exist in a mission now point at the board: "use Move a part" (not "select it and choose from its list"), the timeout "is now a dial under my words" (not "in its Properties").
- An outside design now says its plain sentence and its way back in the same block.
- The Studio's canvas kept a page-sized minimum height, so its zoom bar fell out of a short frame and Fit used a canvas larger than the one on screen; the board now sizes it to the frame.
- The instruments under the Studio are capped at a third of the window, each column scrolling on its own (each focusable, with a name), so the Studio keeps its room.
- The crew's portrait shows only while someone speaks; during the debrief nobody's face waits there.
- Edits from the board's controls go to the Studio one after another, and a control keeps the student's focus after the Studio takes a design in (the timeout's arrow keys lost focus after one step).
- After the stretch the Studio shows the finished design again, not the last design tried against four ticks.

## Where the time still does not go into the design

- **Listening in phase 2** is half the time, by design, but each "Go on" between two crew lines is a press that carries no decision.
- **The bottom of the board is crowded at 1360 by 860.** The criterion card with up to seven needles, Mara's pins, her idea and Malik's log share a column that scrolls; after a run the student reads Kite's sentence, and has to scroll to see the needle it talks about.
- **The Studio is small in phase 3**: Architecture 73 %, Availability 59 %, Deployment 49 % at 1360 by 860 (78 %, 78 % and 62 % in phase 1). Fitting rail A's computer with three parts at 80 % needs a taller frame than the board can give beside the instruments.
- **Malik has no live face**: the crew interview of this mission does not cast him, so his still portrait stands in.
- **The timeout step can still become trial and error** with the dial's arrows; Kite's "show me" says "a tick at a time".
- **The debrief and the record** are mostly reading (about 90 s); "I know this" skips segments.

# The board's layout reworked (2026-12-22, later)

A walk of the whole exercise at 1360 by 860 found that the screen, not the logic, failed: the editor at 49 % in phase 3, the needles below the fold after a run, three scrolling columns under the Studio with 4 px squares, crew replies cut off, pictures and the record squeezed into Kite's column. The board now has:

- **One bench under the stage**, full stage width, a fixed height per phase (no part of it scrolls): phase 1 the strip; phase 2 the criterion over the strip, or over a conversation while one lasts; phase 3 the criterion beside the strip from 75em up, under it below that.
- **The criterion as a table**: a row per condition ("A calm ship", later "Just after a jump" with what it means from Malik's log), a column per thing that fails, in each cell that drill's needle with its wait and "within" or "over" the limit in words. A sentence above carries the measure, the limit and the assumption. Each measured cell replays its drill on the strip. Every pair now has a drill, the watchdog's program just after a jump included.
- **Mara's limits and her idea** as one line of chips, each with what it measured and "holds" or "over".
- **The strip** with squares of at least 12 px in the measure task and a 24 px hit area; one duty row (P or S in each square); a press during last night's replay ends it and counts; the sentence says why the air moved again (rail A's power back, the primary restarted), with its ticks from the run.
- **Crew**: a conversation takes the bench's lower row (portrait at 9em, words and replies beside it, the strip hidden); a remark (Mara on the reserve, her "6 watts", Malik, the captain's last lines) is quoted under Kite's words with a small still portrait and leaves with its stop.
- **The stage's cover**: every concept picture and the decision record open over the stage and the bench, with "Back to the diagram".
- **Kite's secondary actions** in one wrapping row.
- **The merged Studio's mission keys** (banner, history, overlays, more, help, toasts, ports off; fill; compact cards; no link labels; zoom fit), with the computers laid out 32 px apart per design and the reserve computer's parts stacked close. The board still hides the zoom row, the views' switch (it shows its own in the phases' row) and the save status.
- After a reload the board comes back to the first block of lines the student had not acknowledged, and a hint before the first run no longer says the design changed since the last run.
