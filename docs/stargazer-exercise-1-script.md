# Stargazer, exercise 1 (Dead Air): the script of phases 2 and 3

Generated from `js/voidbound/exercises/dead-air-board-phases.mjs` by `node scripts/write-stargazer-exercise-1-script.mjs`. Edit the data, then run the script; a test fails when this file and the data differ.

Each line: speaker, words, and in brackets what the student does or what the screen shows. `{name}` is filled from the student’s own runs; the walk (docs/stargazer-exercise-1-phases-walk.md) gives the numbers on three paths. All lines are new and on screen as text until they are recorded.

## Phase 1: Understand

Phase 1’s stops are the beats of `js/voidbound/exercises/dead-air-board.mjs`; this line belongs to the comparison with the student’s guess there.

*When three or more of the parts the student picked kept their power*

- **Kite:** Everything else you picked kept its power: none of it runs on the rail A computer.

## Phase 2: Requirements

### Kite opens the phase

- **Kite:** We know what broke in the jump. Before we change anything, let’s find out what a fix must achieve. The captain and Mara are waiting. [The strip moves to Requirements. The student picks whom to talk to first; the talk opens on the bench under the diagram.]

### Talking to the captain

- **Captain:** Since the jump, our whole crew has been on reserve air. I sealed those cabins myself.
- **Captain:** I’m not opening them until I know the air will hold. So ask me anything. I’d rather lose an hour now than guess. [Three questions appear under his words, to ask in any order.]

- *The student asks (need):* “What must never happen again?”
  - **Captain:** The air stopping. Things break out here, one at a time. Whatever breaks next, the fans keep going.
- *The student asks (evidence):* “How will you know a fix works?”
  - **Captain:** Yesterday Mara ran a drill, it passed, and I signed off. Today the same ship lost its air.
  - **Captain:** So show me a test that would have failed yesterday. That’s how I’ll know.
- *The student asks (build):* “What would you like me to build?”
  - **Captain:** That’s not mine to say. If I pick something, people build it because I’m the captain. Work out what’s right and walk me through it.
- **Captain:** Bring me what you come up with. I’ll read it before anyone touches the ship.

### Talking to Mara

- **Mara:** Before you start, two things aren’t up for discussion. They’re mine, so I’m pinning them on your board.
- **Mara:** Life support’s rail computers get five watts between them. Every watt on the rails is budgeted, and that budget is mine. [A pin with Mara’s name appears on the two rail computers: at most 5 W. The student answers “And the second?”]
- **Mara:** And nothing more runs on the reserve computer. It’s rated for the sensor and the fans. If it browns out, the fans stop with it. [A second pin appears on the reserve computer: the sensor and the fans only. Three questions appear under her words.]

- *The student asks (build):* “What would you build?”
  - **Mara:** I’d run both controllers all the time, both deciding. Then there’s no takeover to wait for. I haven’t measured what that costs, so check it. [A note with Mara’s idea, “both deciding”, appears as a chip beside her pins.]
- *The student asks (need):* “What must not happen again?”
  - **Mara:** A spare sitting there while the air stops. I tested it yesterday, it passed, and we all relaxed. I’d only tested the easy case.
- *The student asks (evidence):* “How would you check a fix?”
  - **Mara:** With a drill, like yesterday’s, but rougher. Yesterday I just stopped the primary’s program. The jump cut power to its whole computer.
  - **Mara:** Break what the jump broke, and then whatever else can break.
- **Mara:** Go on. And if my idea’s any good, the simulation will show it.

*When the student adds the reserve computer’s power to the drill*

- **Mara:** If the reserve goes, the fans have no power, and no software survives that. That’s why it has its own battery. [The sentence above your scenarios adds: assumes the reserve computer has power.]

### Sorting what the crew said

- **Kite:** A need is what someone wants. A technical constraint isn’t ours to change. An idea is one way to a fix. Sort what you heard. [Four cards under Kite’s words, each with three keys: Need, Technical constraint, Idea.]

- *Card (Need):* “The air must never stop again.”
- *Card (Technical constraint):* “At most 5 watts on the rail computers.”
- *Card (Technical constraint):* “Only the sensor and the fans on the reserve computer.”
- *Card (Idea):* “Both controllers deciding.”

*For a card placed in the wrong group: the line of the group it belongs to*

- **Kite:** That one is what someone wants from the ship, however we build it. That makes it a need.
- **Kite:** That one we can’t change; every fix must live with it. That makes it a technical constraint.
- **Kite:** Both deciding is one way to fix it, not something the fix must achieve. That makes it an idea.

*When all four are placed*

- **Kite:** That’s all four. A need we have to meet, a technical constraint we have to live with, and an idea we’re free to turn down.

*After “Go on”, one page each*

- **Kite:** We turn the captain’s need into requirements. A functional requirement says what the ship shall do: move the air.
- **Kite:** A quality attribute requirement says how well: the air shall keep moving when a part breaks. That one we still have to write.

### Building your scenarios on the instruments

- **Kite:** “Never again” can’t fail a run. So let’s build scenarios that can: each one fault, under one condition, and what the ship shall still do. [The sentence and table of your scenarios appear on the bench under the diagram.]
- **Kite:** A fault is the cause: a part breaks. The failure is what the crew gets: no air. First, press each part that could break. [The student selects parts in the Deployment view, or in the list beside it, and adds each as “this fails”. Each becomes a column of the table.]
- **Kite:** Second, the conditions: like yesterday’s drill, yours runs on a calm ship. [The table’s one row reads “A calm ship”.]
- **Kite:** Third, what we measure: how long the error lasts. The error is the wrong state inside: the fans get no commands. Bracket that gap. [The jump’s run is on the air strip. The student drags a bracket from one command to the next point that matters to them.]
- **Kite:** Last, the limit: how many ticks may the fans go without a command? Press the last square in which the air still moves. [The student marks a tick on the strip; the sentence shows the limit in ticks.]
- **Kite:** Now try your scenarios on the ship as it was.
- **Kite:** A fault can strike at different times. The board reports the longest wait it measured for each scenario. [The student presses “Try them on the ship as it was”. Each needle shows the longest wait measured in that scenario.]

*When the student selects a part the drill cannot break by itself*

- **Kite:** {Part} could fail too, but this drill can only cut a computer’s power, or stop the primary’s or the watchdog’s program.

### Trying them on the ship as it was

*When the run shows: catches*

- **Kite:** The ship as it was fails. With rail A down, the fans went up to {ticks} ticks without a command; your limit is {limit}.
- **Kite:** So these scenarios would have caught it before the jump. Now show the captain. [The student presses “Show the captain”.]

*When the run shows: misses-yesterday*

- **Kite:** You chose yesterday’s drill, and the ship as it was passes it again: the spare took over within {ticks} ticks.
- **Kite:** Yesterday’s drill passed too, before the jump. What failed during the jump?

*When the run shows: misses-other*

- **Kite:** The ship as it was passes your scenarios: its longest wait was {ticks} ticks. None of your faults is the one from the jump.

*When the run shows: limit-lets-it-pass*

- **Kite:** The ship as it was passes. With rail A down the fans went up to {ticks} ticks without a command, and your limit allows {limit}.
- **Kite:** Look on the strip at when the air stopped, counted from the last command.

*When the run shows: too-long*

- **Kite:** The ship as it was fails, so your scenarios would catch it. But on the strip, the air stopped {coast} ticks after the last command.
- **Kite:** Your limit allows {limit}. A fix could pass it with the air already still.

*When the run shows: too-strict*

- **Kite:** The ship as it was fails, good. But your limit is {limit} ticks, and the air kept moving for {coast}.
- **Kite:** A tighter limit is a fair thing to want, and it has a price we’ll see later. For your scenarios, mark what the air allows.

*When the run shows: fails-elsewhere*

- **Kite:** The ship as it was fails your scenarios, but not at rail A: one of your drills went {ticks} ticks, over your limit of {limit}.
- **Kite:** None of your faults is the one from the jump. What broke during the jump?

*When the run shows: no-failures*

- **Kite:** Pick at least one fault first, so the drill has something to break.

*When the run shows: no-limit*

- **Kite:** Mark the limit on the jump’s strip first, so the run has a number to fail.

### The captain reads it

*When it covers his concern*

- **Captain:** Either rail, or a program, and the air keeps moving. Good. That’s what I asked for, and now we can actually test it.
- **Kite:** He signed it off. Now we change the ship until it passes. [The student presses “On to the design”.]

*For each part he misses, in this order, then Kite*

- **Captain:** In the jump it was rail A. I don’t see rail A in here.
- **Captain:** This covers rail A. And if the other rail goes?
- **Captain:** And the program stopping, like in yesterday’s drill? Keep that in. I don’t want the fix to break the one thing that worked.
- **Kite:** Add what he asked for, then try them on the ship as it was again.

## Phase 3: Design

### Step: either-rail

- **Kite:** Your scenarios are the table under the diagram. Run my scenarios tries them all and puts a needle in every cell. [The strip moves to Design. Your scenarios’ table, with its needles, and Mara’s pins stay on the bench.]
- **Kite:** You can now move parts in the Deployment view: drag one onto another computer, or use Move a part, under my words. [Kite highlights the Deployment view. The primary and the watchdog can now be dragged; Move a part moves those two and the warm spare. The sensor, the cabin air and the fans stay.]

*After a run: one-rail*

- **Kite:** Both controllers and the watchdog still share one computer, so one rail takes them all: {ticks} ticks without a command.

*After a run: spare-only*

- **Kite:** The spare is off the primary’s rail now, so you expected it to take over. With {rail} down: {ticks} ticks.
- **Kite:** It had power and never took over. In the Availability view, find who wakes a spare. Where does that part run?

*After a run: watchdog-only*

- **Kite:** You moved the watchdog, so it kept its power and noticed the primary go quiet. Still, with {rail} down, the fans went {ticks} ticks.
- **Kite:** Look at the Deployment view: where was the spare it tried to wake?

*After a run: other*

- **Kite:** With {rail} down, the fans went {ticks} ticks without a command, over your limit of {limit}. Look at what else ran on that rail’s computer.

*After a run: passes*

- **Kite:** Every needle is inside your limit: the longest wait was {worst} ticks.
- **Kite:** That shows it survives these drills, not everything.

*After a run: passes-after-spare-only*

- **Kite:** This time the watchdog runs beside the spare. A spare helps only if whoever wakes it survives the same fault.

*The contrast run*

- **Kite:** Want to see the run you skipped? The same design, with the watchdog left on the primary’s rail. [Two buttons: “Run it” and “No, go on”. The run does not change the student’s design.]
- **Kite:** Left on the primary’s rail, the watchdog never woke the ready spare: {ticks} ticks when {rail} failed.

### Step: after-jump

- **Malik:** Once the drive’s back, we’re jumping again. And things go wrong right after a jump, so test for that. [Malik’s remark appears under Kite’s words, with his portrait. The student presses “Show me the log”.]
- **Malik:** The log: right after the jump, the link between the rail computers stalled. Messages across it arrived a few ticks late. [The log opens under Malik’s remark: the link between the two rail computers, stalled for four ticks just after the jump. Nothing else failed.]
- **Kite:** That’s a condition: nothing broke, messages ran late. Add “just after a jump” to your conditions. [Under Malik’s remark, “Add “just after a jump”” adds a second row to the table.]

*When the condition is added*

- **Kite:** The watchdog’s timeout is now a dial under my words: the silent ticks it waits before waking the spare. [The timeout dial appears under Kite’s words. The student can set it from 2 to 8 ticks.]
- **Kite:** Run your scenarios with the new condition before you change anything.

*After a run: condition-first*

- **Kite:** Add “just after a jump” to your conditions first, so the run includes Malik’s stall.

*After a run: jump-untouched*

- **Kite:** Same design, new condition. Just after a jump, with {rail} down, the fans went {ticks} ticks: nothing took over.

*After a run: jump-untouched-reveal*

- **Kite:** The duty row has the answer: who was on duty when {rail} failed? [Kite highlights the rows of who was on duty under the run. They show a takeover during the stall, before the rail fails.]

*After a run: too-short*

- **Kite:** With a shorter timeout, the stall looked like a stopped primary: the watchdog woke the spare and stood the primary down.
- **Kite:** Then {rail} failed and took the spare and its watchdog. Nothing was left to wake the primary: {ticks} ticks.

*After a run: too-long*

- **Kite:** A longer timeout rides out the late heartbeats: no false alarm.
- **Kite:** But the watchdog counts from the last heartbeat it hears, and after a jump those arrive late.
- **Kite:** With the program stopped, the fans went up to {ticks} ticks.

*After a run: too-long-elsewhere*

- **Kite:** {Where}, the fans went up to {ticks} ticks.

*After a run: passes*

- **Kite:** Every needle passes, on a calm ship and just after a jump. The longest wait was {worst} ticks.

*After a run: passes-one-side*

- **Kite:** Curious what a longer timeout does? Try one; you can always set this back.

*After a run: passes-both-sides*

- **Kite:** Shorter, a stall looks like a stopped primary; longer, the air waits. A timeout of {timeout} sits between the two.

### Step: how-ready

- **Kite:** {worst} ticks against a limit of {limit}: inside, with no margin.
- **Captain:** {limit} ticks is cutting it close. I’d sleep better at four ticks or less. Can you do that? And what would it cost us?
- **Kite:** His four ticks are a need, not a requirement yet: a second gauge holds them. The spare’s readiness is now a switch, beside Mara’s idea. [A white mark at 4 ticks appears on each needle, and the readiness switch with Mara’s note beside it.]
- **Kite:** Try the dial, try her idea, and find out what four ticks would cost.

*After a run: wish-warm*

- **Kite:** This warm spare waits up to {worst} ticks, over the captain’s four. Before it serves, the watchdog must notice and the spare must start.

*After a run: wish-fails-scenario*

- **Kite:** On a calm ship that waits {calmWorst} ticks, still over four, and just after a jump it fails one of your scenarios: {ticks} ticks.

*After a run: passes-untried*

- **Kite:** Still a warm spare: {worst} ticks, {watts} watts. Try Mara’s idea too, so you have both numbers.

*After a run: passes*

- **Kite:** Back to the warm spare: {worst} ticks at most, {watts} watts. It passes your scenarios and both of Mara’s pins, not the captain’s four.

*After a run: active-over-power*

- **Kite:** With both deciding, the second controller is already sending commands when the first fails: {worst} ticks at most.
- **Kite:** The price: {watts} watts, over Mara’s {limit}. [Mara’s power pin turns to “over”.]

*After a run: mara-reacts*

- **Mara:** {watts} watts. My own idea blows my own budget. Glad we measured before we built.

*After a run: mara-sixth-watt*

- **Mara:** I can find a sixth watt, but only from the jump drive’s charger. Every jump would take longer to charge.

*After a run: wish-active-over*

- **Kite:** Both deciding still waits up to {worst} ticks just after a jump, over his four. The timeline shows who was on duty.

*After a run: done*

- **Kite:** That’s the job: a design that passes every drill you set and every technical constraint the crew pinned. [One button: “Finish”.]

### Outside the exercise

*on-reserve*

- **Mara:** Not on the reserve computer, please. It’s rated for the sensor and the fans, and {part} is neither.
- **Kite:** Good instinct: there it would outlive either rail. Mara’s pin rules it out. Move {part} back onto a rail computer.

*moved*

- **Kite:** {Part} now runs on {host}. In this exercise it stays on the reserve computer, beside the fans.
- **Kite:** Move {part} back onto the reserve computer.

*gone*

- **Kite:** {Part} is gone from the design. The air loop needs every part, so I can’t run it like this.
- **Kite:** Press Undo until {part} is back.

*extra*

- **Kite:** {Part} is new to this design. This exercise measures the air loop alone.
- **Kite:** Remove {part}, then run your scenarios.

### Hints: a nudge, where to look, show me

*either-rail, after: one-rail*

- **Kite:** One rail took both controllers. What would keep one of them alive?
- **Kite:** In the Deployment view, look at which computer each controller runs on.
- **Kite:** Start with the warm spare: move it onto the rail B computer, run your scenarios, and see what that alone changes.

*either-rail, after: spare-only*

- **Kite:** The spare was ready but never took over. Who decides that it should?
- **Kite:** In the Availability view, follow the heartbeat line to the watchdog. Then find its computer in Deployment.
- **Kite:** Move the watchdog onto the spare’s rail computer, then run your scenarios.

*either-rail, after: watchdog-only*

- **Kite:** The watchdog noticed. What did it have left to wake?
- **Kite:** In the Deployment view, find the warm spare’s computer.
- **Kite:** Move the warm spare onto the watchdog’s rail computer, then run your scenarios.

*either-rail, after: other*

- **Kite:** One drill still fails. What runs on the rail that drill takes down?
- **Kite:** In the Deployment view, look at the computer of the rail whose needle is over the limit.
- **Kite:** Put the primary on one rail, and the spare and the watchdog together on the other.

*after-jump, after: condition-missing*

- **Kite:** Malik’s news changes the conditions your drills run in.
- **Kite:** The conditions are the rows of your table.
- **Kite:** Add “just after a jump” to your conditions.

*after-jump, after: jump-untouched*

- **Kite:** During the stall, nothing had failed. Why would the watchdog wake the spare?
- **Kite:** The heartbeat now crosses the cable that stalled. Compare the timeout on the dial with how late the log says messages were.
- **Kite:** The stall lasts 4 ticks. Set the timeout to wait longer than that, then run your scenarios.

*after-jump, after: too-short*

- **Kite:** The watchdog woke the spare when nothing had failed. What did it mistake for a stopped primary?
- **Kite:** The heartbeats were late, not gone. Compare the timeout with how late they were in Malik’s log.
- **Kite:** The stall lasts 4 ticks. Set the timeout to wait longer than that, then run your scenarios.

*after-jump, after: too-long*

- **Kite:** Now the watchdog waits patiently, even when the primary has really stopped.
- **Kite:** The timeout counts the silent ticks before the spare wakes, and the fans coast only so long.
- **Kite:** Lower the timeout one tick at a time, and run after each, until every needle passes again.

*how-ready, after: untried*

- **Kite:** Mara has an idea she wants tried.
- **Kite:** Her idea sits beside the readiness switch.
- **Kite:** Flip the switch to both deciding and run your scenarios.

*how-ready, after: active-over-power*

- **Kite:** The waits are fine. Which technical constraint is not?
- **Kite:** Look at Mara’s power pin.
- **Kite:** Flip the switch back to the warm spare and run your scenarios.

*common, after: no-run*

- **Kite:** Nothing has run here yet. Which of your drills do you expect the design to fail as it stands?
- **Kite:** Run my scenarios sits under my words. One run tries every one of your scenarios on the design as it stands.
- **Kite:** Press Run my scenarios, then read each needle against your limit: one over it names the drill to fix first.

*common, after: not-run*

- **Kite:** You changed the design since the last run. What does it do now?
- **Kite:** Run my scenarios sits under my words.
- **Kite:** Press Run my scenarios and read the longest wait.

*common, after: outside*

- **Kite:** Part of the design is outside what the crew allows.
- **Kite:** Read what was said after your last run.

### The recommendation

*Once both numbers exist: a warm spare that passed with the jump’s condition, and both deciding within four ticks*

- **Kite:** You have both numbers. Which design do you recommend? Your reason goes into the decision record, for the next engineer. [Two choices: “Recommend the warm spare” and “Recommend both deciding”.]

*Choose a design, then match its gain and cost to these readings. A worked example is available.*

- **Record:** Warm spare · longest wait {passiveTicks} ticks · {passiveWatts} W
- **Record:** Both deciding · longest wait {activeTicks} ticks · {activeWatts} W
- **Record:** The fans coast for {limit} ticks. The captain needs a wait of {needTicks} ticks or less. Mara has {powerLimit} W.
- **Record:** A lamp lasts 5 hours on bright and 9 on dim. Our shift lasts 8 hours. We choose dim to cover the shift and accept less light.

- **Record:** What does your choice gain for the crew?
- **Record:** We stay within Mara’s budget at {passiveWatts} W instead of {activeWatts} W.
- **Record:** We meet the captain’s need at {activeTicks} ticks instead of {passiveTicks}.
- **Record:** Compare your design’s wait with the captain’s need and its power with Mara’s budget. Which target does it meet?

- **Record:** What price can the crew accept for that gain?
- **Record:** We accept {passiveTicks} ticks instead of {activeTicks} because the fans can coast for {limit} ticks.
- **Record:** We accept slower charging because Mara can take the watt above {powerLimit} W from the jump charger.
- **Record:** The other design pays that price. Check which design draws power from the jump charger and which makes the fans coast longer.

*The student recommends: passive*

- **Captain:** {passiveTicks} ticks, and Mara keeps her watts. I asked for four, but not at the price of her budget. Agreed.
- **Mara:** Thank you. {passiveWatts} watts, and the spare sleeps until it’s needed.

*The student recommends: active*

- **Captain:** {activeTicks} ticks is what I wanted, and slower jumps are a price I can live with. Do it.
- **Mara:** Then I move my pin to six watts, for the air loop only. It goes on the record. [Mara’s power pin reads “at most 6 W, moved from 5 W” and holds.]

### Predictions, before the first run of each step

- **Kite:** Before you run: which needle do you expect over the limit? Press it, or press None. [A key for each of your scenarios, “None”, and “Skip”.]
- **Kite:** As you expected.
- **Kite:** Not what you expected. Look at what that drill took down.

## Ending

### Two questions away from the ship (choices in a random order, not graded)

*transfer-1*

- **Kite:** A shop’s database runs in data centre East, with a standby in West. The program that promotes the standby runs in East.
- **Kite:** East loses power. What do customers see?
- *The student answers (right):* “The shop stays down.”
  - **Kite:** Right. The standby has power, but whoever wakes it shared the fault, as your watchdog did.
- *The student answers:* “The standby takes over within seconds.”
  - **Kite:** It has power, but the program that promotes it ran in East and went dark with it.
- *The student answers:* “Half of the orders are lost.”
  - **Kite:** Nothing serves at all: the standby is never promoted, because its promoter ran in East.
*Reminder after a miss*
- **Record:** During the jump, rail A powered the primary and the watchdog. Losing that rail stopped both. Which site powers the program that wakes the standby? Try again.

*transfer-2*

- **Kite:** A load balancer drops a server after 2 seconds without an answer. Once an hour the server pauses for 3 seconds. What happens each hour?
- *The student answers (right):* “The server is dropped although nothing failed.”
  - **Kite:** Right. The timeout is shorter than a pause that is normal here, like a watchdog during a stall.
- *The student answers:* “Nothing: 3 seconds is too short to matter.”
  - **Kite:** The balancer waits only 2 seconds, so a 3-second pause looks like a dead server to it.
- *The student answers:* “The server crashes.”
  - **Kite:** The server is fine. The balancer mistakes its pause for a crash and drops it.
*Reminder after a miss*
- **Record:** A stopped controller sends no more heartbeats. A late heartbeat still arrives. At 2 seconds both look silent. Which case fits the 3-second pause? Try again.

### Optional review, one segment at a time, each concept only if the student used it

*single-point-of-failure*

- **Kite:** In the jump, rail A was a single point of failure: one fault reached both controllers and the watchdog. Only Deployment showed it.

*scenario*

- **Kite:** Your scenarios have a full name: quality attribute scenarios. They are your quality attribute requirements for availability: staying in service when a part fails.

*scenario-parts*

- **Kite:** In each scenario the fault is the stimulus, its column, and the condition is the environment, its row.

*scenario-measure*

- **Kite:** The response is what the ship shall still do: keep the fans commanded. Your limit on the wait is the response measure.

*scenario-unsaid*

- **Kite:** Two parts stayed unsaid: the source, where the fault comes from, here the ship itself; and the artifact, the air loop it reaches.

*tactics*

- **Kite:** A tactic is one design decision for one quality. The heartbeat detects a fault; a second controller recovers before the error becomes a failure.

*independence*

- **Kite:** You put the controllers on different rails. Redundancy needs independence: a spare helps only against faults it doesn’t share.

*independence-watchdog*

- **Kite:** That includes whoever wakes it. With the watchdog on the primary’s rail, your run waited {ticks} ticks and nothing took over.

*independence-software*

- **Kite:** Rails aren’t all that copies share. Both controllers run the same program, so one bug could stop both, and your drills can’t show that.

*passive-active*

- **Kite:** Keeping a warm spare is passive redundancy: only the primary works, and the spare waits for the watchdog’s word. Both deciding is active redundancy.

*active-passive*

- **Kite:** Both deciding, your choice, is active redundancy: both work on every reading, so nothing has to take over.
- **Kite:** A warm spare is passive redundancy: only the primary works, and the spare waits for the watchdog’s word.

*redundancy-numbers*

- **Kite:** Measured on your ship: {passiveTicks} ticks at {passiveWatts} watts, against {activeTicks} ticks at {activeWatts} watts.

*sensitivity-short*

- **Kite:** The timeout is a sensitivity point: the wait depends on it directly.
- **Kite:** At a timeout of {shortTimeout}, late heartbeats looked like a stopped primary; then {rail} failing cost {ticks} ticks.

*sensitivity-short-argued*

- **Kite:** The timeout is a sensitivity point: the wait depends on it directly.
- **Kite:** Shorter would let a stall look like a stopped primary; you didn’t run that, so it’s argued.

*sensitivity-long*

- **Kite:** At a timeout of {longTimeout}, a part stopping left the fans waiting {ticks} ticks.
- **Kite:** Yours, {timeout}, sits between.

*sensitivity-long-argued*

- **Kite:** Longer would leave the fans waiting longer when a part stops; you didn’t run that, so it’s argued.
- **Kite:** Yours is {timeout}.

*trade-off*

- **Kite:** Both deciding buys a shorter wait with watts: a trade-off, availability against power. Your runs measured both sides, and you recommended {choice}.
- **Kite:** The spare’s readiness is a trade-off point: one decision that moves two qualities at once.

*views*

- **Kite:** No single view held the answer. Availability showed who wakes the spare; Deployment showed that it shared the primary’s rail.
- **Kite:** Architecture and Availability are component-and-connector views: parts and their message paths. Deployment shows allocation: what runs where.

*measured*

- **Kite:** Every number here was measured, and only for these drills. Passing them shows the ship survives them, not that it is safe.

*When the student recommended both deciding: said in place of the line named*

- **Kite:** For a warm spare, the timeout is a sensitivity point: the wait depends on it directly. (in place of d-sensitivity)
- **Kite:** For a warm spare, the timeout is a sensitivity point: the wait depends on it directly. (in place of d-sensitivity-alone)
- **Kite:** With a warm spare, a longer timeout would leave the fans waiting longer when a part stops; you didn’t run that, so it’s argued. (in place of d-sensitivity-long-argued)

*Not said when the student recommended both deciding:* d-sensitivity-chosen, d-sensitivity-chosen-argued

### The captain and the record

- **Captain:** Next jump, I’ll sleep in my own cabin. Thank you, architect.
- **Kite:** I drafted the decision record from your runs. The last sentence is yours: what this design gives up, and why the crew can accept it. [The record opens with the student’s reason already filled in. The student can edit it.]

- **Record:** Issue: in the jump, rail A’s loss stopped the primary, its warm spare and the watchdog, and the air stopped.
- **Record:** Decision: the primary on the {primaryRail} computer; the warm spare and the watchdog on the {spareRail} computer; a heartbeat timeout of {timeout} ticks.
- **Record:** Decision: both controllers deciding, one on each rail computer; the watchdog on the {watchdogRail} computer.
- **Record:** Scenarios ({count}, one per condition and fault): {conditions}, when {failures}, the fans shall never go more than {limit} ticks without a command.
- **Record:** The crew’s scenarios ({count}, one per condition and fault): {conditions}, when {failures}, the fans shall never go more than {limit} ticks without a command.
- **Record:** Assumption: the reserve computer has power; no design keeps the fans going without it.
- **Record:** Each drill cuts power to one computer or stops one program. Every program on a computer loses power with it. After a jump, messages can also arrive late.
- **Record:** Technical constraints (Mara’s pins): at most 5 W on the rail computers, measured {watts} W; nothing more on the reserve computer.
- **Record:** Technical constraints (Mara’s pins): her pin on the rail computers moved from 5 W to 6 W for the air loop, measured {watts} W; nothing more on the reserve computer.
- **Record:** Evidence: across {count} scenarios and the timings tested, the longest wait was {worst} ticks.
- **Record:** Risk: no margin. The longest wait, {worst} ticks, equals the limit.
- **Record:** Chosen: {choice}. Given up: {givenUp}.
- **Record:** The captain asked for 4 ticks or less; we recommended {choice}.
- **Record:** Not covered by a scenario: the air sensor, the fan drive, the reserve computer or a data cable failing.
- **Record:** Risk: both controllers run the same program, so one bug could stop both.
- **Record:** Decide again if: the rails’ power budget changes, or a stall lasts longer than 4 ticks.
- **Student:** Review “What we gave up” and save or revise the prepared reason.

*“Given up”, by the design chosen*

- passive: both deciding’s {activeTicks} ticks, {fewer} fewer than ours, at {activeWatts} W, {moreWatts} W more, with the watt over 5 W from the jump drive’s charger and slower jumps
- active: the warm spare’s {passiveWatts} W, {moreWatts} W less than ours, and jumps at full speed, for a wait of {passiveTicks} ticks instead of {activeTicks}; our watt over 5 W comes from the jump drive’s charger

*After saving: the model sentence beside the student’s, and three questions*

- passive: We kept the warm spare: {passiveTicks} ticks is within our limit of {limit}, and both deciding’s {activeTicks} ticks would have cost {activeWatts} W, over Mara’s 5 W, and slower jumps.
- active: We gave up {moreWatts} W and some speed on every jump for a wait of {activeTicks} ticks instead of {passiveTicks}: it meets the captain’s four, and Mara moved her pin to {activeWatts} W.
- Does yours name what was given up?
- Does it use a result from each run?
- Does it give a reason the crew can accept?
