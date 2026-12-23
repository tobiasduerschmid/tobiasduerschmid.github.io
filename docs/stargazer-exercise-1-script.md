# Stargazer, exercise 1 (Dead Air): the script of phases 2 and 3

Generated from `js/voidbound/exercises/dead-air-board-phases.mjs` by `node scripts/write-stargazer-exercise-1-script.mjs`. Edit the data, then run the script; a test fails when this file and the data differ.

Each line: speaker, words, and in brackets what the student does or what the screen shows. `{name}` is filled from the student’s own runs; the walk (docs/stargazer-exercise-1-phases-walk.md) gives the numbers on three paths. All lines are new and on screen as text until they are recorded.

## Phase 1: Understand

Phase 1’s stops are the beats of `js/voidbound/exercises/dead-air-board.mjs`; this line belongs to the comparison with the student’s guess there.

*When three or more of the parts the student picked kept their power*

- **Kite:** Everything else you picked kept its power: none of it runs on the rail A computer.

## Phase 2: Criteria

### Kite opens the phase

- **Kite:** We know what broke last night. Before we change anything, let’s find out what a fix must achieve. The captain and Mara are waiting. [The strip moves to Criteria. The student picks whom to talk to first; the talk opens on the bench under the diagram.]

### Talking to the captain

- **Captain:** Our whole crew slept on reserve air last night. I sealed those cabins myself.
- **Captain:** I’m no engineer. I can’t tell you how long the fans may stop. I can tell you what scares me. [Three questions appear under his words, to ask in any order.]

- *The student asks (need):* “What must never happen again?”
  - **Captain:** The air stopping. Things break out here, one at a time. Whatever breaks next, the fans keep going.
- *The student asks (evidence):* “How will you know a fix works?”
  - **Captain:** Yesterday’s drill passed, and I trusted it. Then the jump proved it wrong. Show me a test that would have failed last night.
- *The student asks (build):* “What would you like me to build?”
  - **Captain:** That’s your call, not mine. If I start choosing wiring, we’re in real trouble. Build whatever keeps the air moving.
- **Captain:** Bring me what you come up with. I’ll read it before anyone touches the ship.

### Talking to Mara

- **Mara:** A couple of things are mine to decide. I’m pinning them on your board.
- **Mara:** Life support’s rail computers get five watts between them. Every watt on the rails is budgeted, and that budget is mine. [A pin with Mara’s name appears on the two rail computers: at most 5 W. The student answers “And the second?”]
- **Mara:** And nothing more runs on the reserve computer. It’s rated for the sensor and the fans. If it browns out, the fans stop with it. [A second pin appears on the reserve computer: the sensor and the fans only. Three questions appear under her words.]

- *The student asks (build):* “What would you build?”
  - **Mara:** Run both controllers all the time, both deciding every cycle. Then nothing has to wake up when a controller dies. It goes on your board. [A note with Mara’s idea, “both deciding”, appears as a chip beside her limits.]
- *The student asks (need):* “What must not happen again?”
  - **Mara:** A spare sitting ready while the air stops. I tested it yesterday and it worked. I never want to trust a test like that again.
- *The student asks (evidence):* “How would you check a fix?”
  - **Mara:** Same as yesterday, but rougher. Yesterday I broke the gentlest thing I could think of.
  - **Mara:** Break what the jump broke, and then whatever else can break.
- **Mara:** Go on. And if my idea’s any good, the run will say so.

*When the student adds the reserve computer’s power to the drill*

- **Mara:** If the reserve goes, the fans have no power, and no software survives that. That’s why it has its own battery. [The criterion’s sentence adds: assumes the reserve computer has power.]

### Building the criterion on the instruments

- **Kite:** “Never again” can’t fail a run. So let’s build a criterion that can: a test any fix must pass. [The criterion’s sentence and table appear on the bench under the diagram.]
- **Kite:** First, what fails in the drill. In the Deployment view, select each thing that could break, and add it. [The student selects parts in the Deployment view, or in the list beside it, and adds each as “this fails”. Each becomes a column of the table.]
- **Kite:** Second, the conditions: like yesterday’s drill, yours runs on a calm ship. [The table’s one row reads “A calm ship”.]
- **Kite:** Third, what we measure: the longest time the fans go without a command. Open last night’s run and bracket that gap on the strip. [Last night’s run is on the air strip. The student drags a bracket from one command to the next point that matters to them.]
- **Kite:** Last, the limit in ticks: how long may the fans go without a command? Mark it on last night’s strip. [The student marks a tick on the strip; the sentence shows the limit in ticks.]
- **Kite:** Now try your criterion on last night’s ship. If last night passes it, it can’t tell last night from a good night. [The student presses “Try it on last night’s ship”. Each cell of the table fills with its needle.]

*When the student selects a part the drill cannot break by itself*

- **Kite:** This drill can’t break {part} on its own. It can cut a computer’s power, or stop a controller’s or the watchdog’s program.

### Trying it on last night’s ship

*When the run shows: catches*

- **Kite:** Last night’s ship fails your criterion. With rail A down, the fans went {ticks} ticks without a command, and your limit is {limit}.
- **Kite:** So this criterion would have caught last night. Now show it to the captain. [The student presses “Show the captain”.]

*When the run shows: misses-yesterday*

- **Kite:** You chose yesterday’s drill, and last night’s ship passes it again: the spare took over after {ticks} ticks.
- **Kite:** Yesterday’s drill passed too, before the jump. What failed during the jump?

*When the run shows: misses-other*

- **Kite:** Last night’s ship passes your criterion: its longest wait was {ticks} ticks. None of your failures is the one from the jump.

*When the run shows: limit-lets-it-pass*

- **Kite:** Last night’s ship passes. With rail A down the fans went {ticks} ticks without a command, and your limit allows {limit}.
- **Kite:** Look on the strip at when the air stopped, counted from the last command.

*When the run shows: too-long*

- **Kite:** Last night fails your criterion, so it would catch that night. But on the strip, the air stopped {coast} ticks after the last command.
- **Kite:** Your limit allows {limit}. A fix could pass it with the air already still.

*When the run shows: too-strict*

- **Kite:** Last night fails, good. But your limit asks for {limit} ticks, and on the strip the air kept moving longer than that.
- **Kite:** A limit tighter than the air needs is a wish, not a need. Where did the air stop?

*When the run shows: no-failures*

- **Kite:** Pick at least one failure first, so the drill has something to break.

*When the run shows: no-limit*

- **Kite:** Mark the limit on last night’s strip first, so the run has a number to fail.

### The captain reads it

*When it covers his concern*

- **Captain:** Either rail, or a program, and the air keeps moving through each. That’s what I asked for, in a form you can test.
- **Kite:** He signed it off. Now we change the ship until it passes. [The student presses “On to the design”.]

*For each part he misses, in this order, then Kite*

- **Captain:** Last night it was rail A. I don’t see rail A in here.
- **Captain:** This covers rail A. And if the other rail goes?
- **Captain:** And yesterday’s failure, the program stopping? That counts too.
- **Kite:** Add what he asked for, then try it on last night’s ship again.

## Phase 3: Design

### Step: either-rail

- **Kite:** Your criterion is the table under the diagram: one needle per drill. Run my criterion tries them all. [The strip moves to Design. The criterion’s table, with its needles, and Mara’s limits stay on the bench.]
- **Kite:** You can now move parts in the Deployment view: drag one onto another computer, or use Move a part, under my words. [Kite rings the Deployment view. The primary and the watchdog can now be dragged; Move a part moves those two and the warm spare. The sensor, the cabin air and the fans stay.]

*After a run: one-rail*

- **Kite:** Both controllers and the watchdog still share one computer, so one rail takes them all: {ticks} ticks without a command.

*After a run: spare-only*

- **Kite:** The spare is off the primary’s rail now, so you expected it to take over. With {rail} down: {ticks} ticks.
- **Kite:** It had power and never took over. In the Availability view: what must happen before a spare takes over?

*After a run: watchdog-only*

- **Kite:** You moved the watchdog, so it kept its power and noticed the primary go quiet. Still, with {rail} down, the fans went {ticks} ticks.
- **Kite:** Look at the Deployment view: where was the spare it tried to wake?

*After a run: other*

- **Kite:** With {rail} down, the fans went {ticks} ticks without a command, over your limit of {limit}. Look at what else ran on that rail’s computer.

*After a run: passes*

- **Kite:** Every needle is inside your limit: the longest wait was {worst} ticks.
- **Kite:** That shows it survives these drills, not everything.

*After a run: passes-after-spare-only*

- **Kite:** This time the watchdog runs beside the spare. A spare helps only if whoever wakes it survives the same failure.

*The contrast run*

- **Kite:** Want to see the run you skipped? The same design, with the watchdog left on the primary’s rail. [Two buttons: “Run it” and “No, go on”. The run does not change the student’s design.]
- **Kite:** Left on the primary’s rail, the watchdog never woke the ready spare: {ticks} ticks when {rail} failed.

### Step: after-jump

- **Malik:** Captain wants us moving. We jump again within the hour, so the next failure could come right after a jump. [Malik’s remark appears under Kite’s words, with his portrait. The student presses “Show me the log”.]
- **Malik:** Last night’s log: right after the jump, the link between the rail computers stalled. Messages across it arrived a few ticks late. [The log opens under Malik’s remark: the link between the two rail computers, stalled for four ticks just after the jump. Nothing else failed.]
- **Kite:** That’s a condition: nothing broke, messages ran late. Add “just after a jump” to your conditions. [Under Malik’s remark, “Add “just after a jump”” adds a second row to the table.]

*When the condition is added*

- **Kite:** The watchdog’s timeout is now a dial under my words: the silent ticks it waits before waking the spare. [The timeout dial appears under Kite’s words. The student can set it from 2 to 8 ticks.]
- **Kite:** Run your criterion with the new condition before you change anything.

*After a run: condition-first*

- **Kite:** Add “just after a jump” to your conditions first, so the run includes Malik’s stall.

*After a run: jump-untouched*

- **Kite:** You changed nothing. Just after a jump, with {rail} down, the fans went {ticks} ticks without a command.

*After a run: jump-untouched-reveal*

- **Kite:** The run now draws a timeline of who was on duty. Who was on duty when {rail} failed? [Kite rings the timeline under the run. It shows a takeover mark during the stall, before the rail fails.]

*After a run: too-short*

- **Kite:** You shortened the timeout so the spare wakes sooner. Just after a jump, it woke the spare although nothing had failed.
- **Kite:** Then {rail} failed, taking the controller on duty and its watchdog together: {ticks} ticks without a command.

*After a run: too-long*

- **Kite:** A longer timeout rides out the late heartbeats: no false alarm this time.
- **Kite:** But a real failure waits just as long. On a calm ship, with {rail} down, the fans went {ticks} ticks.

*After a run: passes*

- **Kite:** Every needle passes, on a calm ship and just after a jump. The longest wait was {worst} ticks.

*After a run: passes-one-side*

- **Kite:** Curious what a longer timeout does? Try one; you can always set this back.

*After a run: passes-both-sides*

- **Kite:** Shorter, a stall looks like a failure; longer, the air waits. A timeout of {timeout} sits between the two.

### Step: how-ready

- **Kite:** The spare’s readiness is now a switch: warm spare, or both controllers deciding. Mara’s idea sits beside it. [Kite rings the readiness switch, with Mara’s note beside it.]
- **Kite:** Mara asked you to try her idea. Flip the switch and run your criterion, or keep the warm spare. [Two choices: flip the switch, or “Keep the warm spare”.]

*After a run: active-over-power*

- **Kite:** Both deciding means nothing waits to be woken, and the wait shows it: {worst} ticks at most.
- **Kite:** But the power pin reads {watts} watts. [Mara’s power pin turns to “over”.]

*After a run: mara-reacts*

- **Mara:** {watts} watts. Both computers busy every cycle. My own idea breaks my own limit.

*After a run: passes-untried*

- **Kite:** Still a warm spare: {worst} ticks, {watts} watts. Try Mara’s idea, or keep the warm spare.

*After a run: passes*

- **Kite:** Back to the warm spare: {worst} ticks at most, {watts} watts. Your design meets the captain’s criterion and both of Mara’s pins.
- **Kite:** That’s the job: a design that passes every drill you set and every limit the crew pinned. [Two buttons: “Hear the captain’s wish” and “Finish”.]

*After a run: kept*

- **Kite:** You kept the warm spare without trying Mara’s idea. Your call; what both deciding costs stays argued, not measured.

### Outside the exercise

*on-reserve*

- **Mara:** Not on the reserve computer, please. It’s rated for the sensor and the fans, and {part} is neither.
- **Kite:** Move {part} back onto a rail computer, then run your criterion.

*moved*

- **Kite:** {Part} now runs on {host}. In this exercise it stays on the reserve computer, beside the fans.
- **Kite:** Move {part} back onto the reserve computer.

*gone*

- **Kite:** {Part} is gone from the design. The air loop needs every part, so I can’t run it like this.
- **Kite:** Press Undo until {part} is back.

*extra*

- **Kite:** {Part} is new to this design. This exercise measures the air loop alone.
- **Kite:** Remove {part}, then run your criterion.

### Hints: a nudge, where to look, show me

*either-rail, after: one-rail*

- **Kite:** Last night one rail took both controllers. What would keep one of them alive?
- **Kite:** In the Deployment view, look at which computer each controller runs on.
- **Kite:** Move the warm spare onto the rail B computer, then run your criterion.

*either-rail, after: spare-only*

- **Kite:** The spare was ready but never took over. Who decides that it should?
- **Kite:** In the Availability view, follow the heartbeat line to the watchdog. Then find its computer in Deployment.
- **Kite:** Move the watchdog onto the spare’s rail computer, then run your criterion.

*either-rail, after: watchdog-only*

- **Kite:** The watchdog noticed. What did it have left to wake?
- **Kite:** In the Deployment view, find the warm spare’s computer.
- **Kite:** Move the warm spare onto the watchdog’s rail computer, then run your criterion.

*either-rail, after: other*

- **Kite:** One drill still fails. What runs on the rail that drill takes down?
- **Kite:** In the Deployment view, look at the computer of the rail whose needle is over the limit.
- **Kite:** Put the primary on one rail, and the spare and the watchdog together on the other.

*after-jump, after: condition-missing*

- **Kite:** Malik’s news changes the conditions your drills run in.
- **Kite:** The conditions are the rows of your criterion’s table.
- **Kite:** Add “just after a jump” to your criterion’s conditions.

*after-jump, after: jump-untouched*

- **Kite:** During the stall, nothing had failed. Why would the watchdog wake the spare?
- **Kite:** Compare the timeout on the dial with how late Malik’s log says the messages were.
- **Kite:** Raise the timeout one tick at a time, and run after each, until no false alarm comes.

*after-jump, after: too-short*

- **Kite:** The watchdog woke the spare when nothing had failed. What did it take for a failure?
- **Kite:** The heartbeats were late, not gone. Compare the timeout with how late they were in Malik’s log.
- **Kite:** Raise the timeout one tick at a time, and run after each, until no false alarm comes.

*after-jump, after: too-long*

- **Kite:** Now the watchdog waits patiently, for real failures too.
- **Kite:** The timeout counts the silent ticks before the spare wakes, and the fans coast only so long.
- **Kite:** Lower the timeout one tick at a time, and run after each, until the calm drills pass again.

*how-ready, after: untried*

- **Kite:** Mara has an idea she wants tried.
- **Kite:** Her idea sits beside the readiness switch.
- **Kite:** Flip the switch to both deciding and run your criterion.

*how-ready, after: active-over-power*

- **Kite:** The waits are fine. Which of the crew’s limits is not?
- **Kite:** Look at Mara’s power pin.
- **Kite:** Flip the switch back to the warm spare and run your criterion.

*common, after: no-run*

- **Kite:** Nothing has run here yet. Which of your drills do you expect the design to fail as it stands?
- **Kite:** Run my criterion sits under my words. One run tries every drill of your criterion on the design as it stands.
- **Kite:** Press Run my criterion, then read each needle against your limit: one over it names the drill to fix first.

*common, after: not-run*

- **Kite:** You changed the design since the last run. What does it do now?
- **Kite:** Run my criterion sits under my words.
- **Kite:** Press Run my criterion and read the longest wait.

*common, after: outside*

- **Kite:** Part of the design is outside what the crew allows.
- **Kite:** Read what was said after your last run.

### The stretch

- **Captain:** {limit} ticks sounds close to me. I’d sleep better at four ticks or less. Can you get me there?
- **Kite:** A second gauge now holds his four ticks. Try designs against it, then bring both numbers to him and Mara. [A second row of needles appears at 4 ticks. Runs on it do not change the finished design.]

*After a run: stretch-warm*

- **Kite:** This warm spare waits up to {worst} ticks, over the captain’s four. Before it serves, the watchdog must notice and the spare must start.

*After a run: stretch-breaks-criterion*

- **Kite:** On a calm ship that waits {calmWorst} ticks, still over four, and just after a jump it breaks your criterion: {ticks} ticks.

*After a run: stretch-active*

- **Kite:** Both deciding meets his four ticks: {worst} at most. It also draws {watts} watts against Mara’s {limit}.

*After a run: stretch-active-over-wish*

- **Kite:** Both deciding still waits up to {worst} ticks just after a jump, over his four. The timeline shows who was on duty.

- **Kite:** You have both numbers. Which design do you recommend to them, and why? [Two choices: recommend the warm spare, or both deciding.]

*The student recommends: passive*

- **Captain:** {passiveTicks} ticks, and Mara keeps her watts. I asked for four, but not at the price of her budget. Agreed.
- **Mara:** Thank you. {passiveWatts} watts, and the spare sleeps until it’s needed.

*The student recommends: active*

- **Captain:** {activeTicks} ticks. That’s what I wanted. Mara, can you find the watts?
- **Mara:** Not without taking them from the rails’ other work. I pinned five for a reason. No.
- **Captain:** Then the warm spare. {passiveTicks} ticks it is.

## Ending

### The debrief, one segment at a time, each concept only if the student used it

*single-point-of-failure*

- **Kite:** Last night one fault, rail A, reached both controllers and the watchdog: a single point of failure. Only the Deployment view showed it.

*independence*

- **Kite:** You put the controllers on different rails. Redundancy needs independence: a spare helps only against failures it doesn’t share.

*independence-watchdog*

- **Kite:** That includes whoever wakes it. With the watchdog on the primary’s rail, your run waited {ticks} ticks and nothing took over.

*passive-active*

- **Kite:** Your warm spare is passive redundancy: it waits to be woken. Both deciding is active redundancy: nothing has to wake.
- **Kite:** Measured on your ship: {passiveTicks} ticks at {passiveWatts} watts, against {activeTicks} ticks at {activeWatts} watts.

*passive-argued*

- **Kite:** Your warm spare is passive redundancy: it waits to be woken. Active redundancy has both deciding; its cost to Mara’s watts is argued, not measured.

*sensitivity-short*

- **Kite:** The timeout is a sensitivity point: the wait depends on it directly.
- **Kite:** At {shortTimeout}, late heartbeats looked like a failure; then {rail} failing cost {ticks} ticks.

*sensitivity-short-argued*

- **Kite:** The timeout is a sensitivity point: the wait depends on it directly.
- **Kite:** Shorter would let a stall look like a failure; you didn’t run that, so it’s argued.

*sensitivity-long*

- **Kite:** At {longTimeout}, a real failure waited {ticks} ticks.
- **Kite:** Yours, {timeout}, sits between.

*sensitivity-long-argued*

- **Kite:** Longer would make real failures wait longer; you didn’t run that, so it’s argued.
- **Kite:** Yours is {timeout}.

*trade-off*

- **Kite:** Both deciding buys a shorter wait with watts: a trade-off. The runs measured both sides; Mara’s pin decided it.

*trade-off-argued*

- **Kite:** A shorter wait would cost watts: a trade-off you argued, not measured.

*scenario*

- **Kite:** Your criterion is a quality attribute scenario. The failures are its stimulus; the conditions, its environment.
- **Kite:** The rails’ hardware and the controller’s software are its sources, the controllers its artifact, the fans kept commanded its response.

*scenario-measure*

- **Kite:** And {limit} ticks without a command is its response measure: the part a run can fail.

*views*

- **Kite:** You needed three views to find the problem. The fix, where things run, shows in only one of them: Deployment.

*measured*

- **Kite:** Every number here was measured, and only for these drills. Passing them shows the ship survives them, not that it is safe.

### The captain and the record

- **Captain:** Next jump, I’ll sleep in my own cabin. Thank you, architect.
- **Kite:** I drafted the decision record from your runs. The last sentence is yours: what this design gives up, and why the crew can accept it. [The decision record opens with its draft and one empty field.]

- **Record:** Decision: the primary on the {primaryRail} computer; the warm spare and the watchdog on the {spareRail} computer; a heartbeat timeout of {timeout} ticks.
- **Record:** Criterion: {conditions}, when {failures}, the fans go at most {limit} ticks without a command.
- **Record:** Assumption: the reserve computer has power; no design keeps the fans going without it.
- **Record:** Mara’s limits: at most 5 W on the rail computers, measured {watts} W; nothing more on the reserve computer.
- **Record:** Evidence: over {count} drills, the longest wait was {worst} ticks.
- **Record:** Considered: both controllers deciding, {activeTicks} ticks at {activeWatts} W, over Mara’s limit.
- **Record:** The captain asked for 4 ticks or less; we recommended {choice}.
- **Student:** (What we gave up; the field’s hint reads “What this design gives up, and why the crew can accept it”)
