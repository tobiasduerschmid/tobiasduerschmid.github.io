# Stargazer: the exercises (proposal)

For you to edit. Change anything, save, and tell me. Nothing in the game changes until you approve this.

Second version, 20 December. Every exercise now has an architectural style, named tactics and a table of what the decision does to the other qualities, as you asked. Each also has a twist that makes it worth solving.

## The idea in one paragraph

Each exercise is one decision about one part of the ship. The part has a style, which promises some qualities and costs others. A fault shows that a scenario is not met. The student picks a tactic, and from exercise 2 on also a style, and then sees what the decision does to the other qualities. Two crew members argue for different designs, because they care about different qualities. Kite builds the decision and gets one thing wrong, and the Studio's own checks catch it.

## What the whole game teaches

After the game a student can:

1. State a stakeholder's concern as a quality attribute scenario with a response measure, and name the quality it belongs to.
2. Recognise the style of a design, say what it promises and costs, and check a design against its rules.
3. Find what blocks a response measure, using the view that shows it and a simulation run.
4. Choose a tactic that removes the blocker, against a real alternative.
5. Say what a decision does to the other qualities, and tell what was measured from what was argued.
6. Catch an implementation that erodes the decision, and pick the check that exposes it.
7. Use Architecture Studio for all of this.

The sentence I want every student to leave with: in four repairs you changed where software runs, how its parts talk, which layer remembers what and who is served first, and you never changed what any part computes. Kite wrote every line of code. You made the decisions.

## The five exercises at a glance

| Exercise | Style | Tactics | Qualities that move | The twist |
|---|---|---|---|---|
| 1. Dead Air | Process control, read | Active redundancy, passive redundancy, heartbeat | Availability, energy, testability | The spare shared a power rail, and yesterday's drill passed |
| 2. The Signal | From call-return to pipes and filters, claimed and checked | Introduce concurrency, schedule resources, bound queue sizes | Performance, modifiability, testability | A processor twice as fast would not help, and the pipeline alone does not either |
| 3. Double Echo | Layers: place a responsibility, check a rule | Retry, and making an operation safe to repeat | Reliability, performance, modifiability, portability | The sender cannot know, and Kite's shortcut works today |
| 4. Last Light | Publish-subscribe combined with call-return | Prioritize events, degradation, manage sampling rate | Performance, assurance, extensibility, and who pays | No style fits the whole system, and no design serves everyone |
| 5. The Builders' Machine | Peer-to-peer of process-control loops, identified | Heartbeat, redundancy, safe to repeat, degradation, all found | Availability, scalability, changeability, consistency | Their machine has no centre |

Styles and tactics are the SE Book's: the three styles with their own chapters are the decisions of exercises 2 to 4, and process control and peer-to-peer come from the catalog.

## The same three questions in every exercise

| | Question | Where the answer comes from |
|---|---|---|
| Style | Which style shapes this part, and what does it promise and cost? | The book's catalog and the Studio's style check |
| Tactic | Which tactic meets the scenario? | The tactics chapter, the Studio's tactic catalog and a run |
| Quality impact | What does the decision do to the other qualities? | A table the student reads, then predicts, then fills |

Every cell of a quality impact table says what kind of evidence it rests on:

- **Measured:** a simulation run produced it.
- **Counted:** read off the structure, such as the parts a change touches or the rules a design breaks.
- **Comes due:** a later exercise replays the decision against a fault or a change.
- **Argued:** the style or tactic is known for it, and nothing here tests it.

The questions sit inside the book's five steps from "Choosing a Tactic":

| Step in the book | Step in the game | What the student produces |
|---|---|---|
| 1. State the quality scenario and measure | **Listen** | A scenario card with the quality named. Crew quotes are its evidence: one pinned quote is enough to go on, and a part without one says so. The card is the test. |
| 2. Identify what blocks the measure | **Diagnose** | A prediction, a run of the broken design, the style of the failing part, and the blocker. |
| 3. Choose a tactic that addresses the blocker | **Design** | A changed design in the Studio that meets the card. More than one design can. |
| 4. Name the qualities the tactic inhibits | **Decide** | The quality impact table and a decision record: decision, cost, "revisit if". |
| 5. Add observability to verify it | **Guard** | What Kite's patch broke, and the check that catches it. |

## The crew speak for qualities

Each crew member cares about one thing throughout, so an interview is practice in hearing a quality in someone's words.

| Crew member | Cares most about | In their words |
|---|---|---|
| Captain Minho Ko | Availability, and being sure | "I need to know it happened." |
| Mara Chawla | Energy, and software she can test and trace | "I keep this running with what we have." |
| Malik Wright | Timing | "Late is the same as never." |
| Dr. Sophia Ko | Being able to add and change things | "Let me plug it in myself." |

From exercise 2 on, two of them argue for different designs, and the student settles it with evidence.

## The ship's quality sheet

Every decision adds lines to one sheet that stays on screen: the quality, the scenario, the value and the decision that moved it. For example "Availability: air gap after a rail fails, 6 ticks (Dead Air, warm spare)". There is no total score. Two pairs of students end with different sheets, and both can be defended.

## How help fades

| | Style | Tactic | Quality impact | New in the Studio |
|---|---|---|---|---|
| 1 | Read a claimed style | Choose between two | Given, two qualities | Views, run, move a component |
| 2 | Claim and check one | Apply one with preview and compare | Predict each cell before the run | Style check, tactic preview and compare |
| 3 | Repair a broken rule | Set a tactic's parameters | Fill the counted cells | Module rules, execution sequences |
| 4 | Combine two | Choose and combine freely | Build the table | Compare versions |
| 5 | Identify from scratch | Find them in a strange design | Compare two architectures | Everything, read only |

The Studio opens in a restricted mission mode: only the views the exercise needs, given parts locked, only sensible changes offered. Exercise 1 is the introduction, guided click by click. Today's choice buttons stay as "simple controls" for narrow screens.

## The ship's library becomes the handbook

Added after your approval, at your request. Today the library is a separate dialog that nothing in a mission sends the student to, its terms differ from the book's, and a check is never met again. Its writing and its seven checks are good, so they are kept and moved into the path.

| When | What the student meets |
|---|---|
| After Diagnose | One card that names what they just watched fail, with the lesson's example from another ship system and its cost |
| In Design | The tactic and style cards are the options, each with what it promotes and costs |
| After a passing run | One question about their own design, so they say why it works |
| In any step | A term opens its card in place |
| When stuck | The lesson's hint, then the card, then "Show me" |
| Before exercises 2 to 5 | A crew member asks one or two of the existing checks about an earlier exercise, in a new context. A missed one comes back. |
| At the end | The handbook, the quality sheet and the decision records print as one study sheet |

The handbook fills as they play: each card shows where the student used it, with their own numbers. Cards use the book's terms, with a common other name as "also called". At most four cards are needed to finish an exercise. The four practice boards become "Try a variation" on their exercise's handbook page.

Finding the way gets one "Now" line with the single next action, the five steps always visible, one Continue button, and a return to where the student left.

This adds about six minutes, so the game comes to about 80.

## Live feedback

While the student changes the design, the Studio's simulator runs again within a second, with work arriving at a steady rate and the fault recurring. An instrument beside the diagram shows what the crew would feel, and the quality impact table updates with it.

| Exercise | Instrument | Physical basis |
|---|---|---|
| 1 | Air flow, the gap after a rail fails, power drawn | Fans coast for ten ticks without a command, then the air stops |
| 2 | Jobs against their deadlines, air flow | A late air command drops the fans to their safe speed for that cycle |
| 3 | Pods ordered against pods launched, orders remembered | One launch per order accepted |
| 4 | Crew air, pod air, voice quality, charts saved, ticks left | Ten ticks of processor time until the buoy is hidden |
| 5 | Depth of the dim, power reaching the foundry | Each lost plate lets its share of the light through |

The cabin never suffocates in seconds. With the scrubbers idle and 20 m³ of cabin air per person, carbon dioxide rises by about 0.9 mmHg an hour and passes NASA's 3 mmHg limit in about an hour.

Instant feedback invites clicking until the gauge looks right. A prediction before each run, several designs that pass and cost different things, and a decision the student has to explain work against that.

---

## Exercise 1. Dead Air

**Quality:** availability. **Style:** process control. **Tactics:** active redundancy, passive redundancy, heartbeat.

**Learning outcomes**

- Name the parts of a process-control loop and say what opens it.
- Explain why two copies that share a power rail are not redundant.
- Choose between active and passive redundancy from the gap and the power each one costs.

**Problem.** Cabin air is a control loop: a sensor measures the air, the oxygen controller decides, the fan and scrubber drive acts, and the cabin air changes. The style promises steady air as long as the loop is closed and quick. There are two controllers, a primary and a spare, and both run on computers fed by power rail A. The jump tripped rail A and the loop opened. Yesterday's drill passed, because it stopped the primary's program, not the rail. The captain needs a command to reach the fans within ten ticks of any rail failing, because that is how long they coast.

Most students expect the spare to take over. They predict what the air does when rail A fails, and the run shows it stop.

**Solution idea.** Redundancy depends on what the copies share, not on how many there are. Put the controllers on different rails, then choose how ready the second one is.

| | Air gap after a rail fails (measured) | Power for life support (measured) | Testability (argued) |
|---|---|---|---|
| Active redundancy: both decide every cycle | None | Two units | Both paths run all the time |
| Passive redundancy: a warm spare takes over when the primary's heartbeat stops | Six ticks | About one and a third | The takeover runs only in a failure and needs its own drill |

Both meet the card. Moving both controllers to rail B survives a failure of rail A and not of rail B, and the card says any rail.

**The argument.** The captain wants both running. Mara has one rail's worth of power to give.

**Kite's patch** starts the spare on rail A "because it has more free capacity". Yesterday's drill would pass again. Cutting each rail in turn catches it.

## Exercise 2. The Signal

**Quality:** performance. **Style:** from call-return to pipes and filters. **Tactics:** introduce concurrency, schedule resources, bound queue sizes.

**Learning outcomes**

- Tell a waiting problem from a capacity problem with a run.
- Restructure a call-return routine as pipes and filters and check it against the style's rules.
- Show that a style alone does not deliver a quality, and the tactic does.
- Compare two designs on performance, modifiability and testability.

**Problem.** One processor is left. Each pulse from the survey buoy is handled by one routine that decodes it (3 ticks, due at 6) and then archives it (4, due at 10) in a single call that cannot be interrupted. The air command (2 ticks, due at 3) waits behind it and finishes at tick 9. Then Sophia asks for a change: she wants her prime counter to read every decoded pulse.

Two predictions, both against intuition:

- Would a processor twice as fast fix it? No. The air command would still finish at 4.5.
- After splitting the routine into a pipeline, is the air command on time? No. In arrival order it finishes at 5.

**Solution idea.** The time is spent waiting, so the cure is structure and order, not speed. The student splits the routine into filters joined by a pipe, checks the style, and then makes the processor take the most urgent job first.

| | Air deadline (measured) | A second pulse arrives early (measured) | Adding Sophia's counter (counted) | A crash while decoding (argued) |
|---|---|---|---|---|
| One routine, urgent work first | Met | Air command late | Edit the routine life support waits behind, retest all three jobs | The routine starts again |
| Pipes and filters, arrival order | Missed | | | |
| Pipes and filters, urgent work first | Met | Air on time, archive late | One new filter, nothing else touched | Half-processed data stays in the pipe |

The pipe is a queue with a size, so the student also decides how many pulses it may hold and what happens to the next one.

**The argument.** Mara wants one routine she can read at three in the morning. Sophia wants a pipeline she can plug into.

**The payoff.** Sophia's counter, once plugged in, shows that the bursts in the buoy's close scan have prime lengths too.

**Kite's patch** merges the decoder and the archiver again "to save a hop". The Studio's style check shows the violation, and an early second pulse makes the air late again.

## Exercise 3. Double Echo

**Quality:** reliable communication. **Style:** layers. **Tactics:** retry, and making an operation safe to repeat.

**Learning outcomes**

- Explain why retrying a message can repeat its effect, and why the sender cannot prevent it.
- Place a responsibility in a layer and justify it by the changes it keeps in one place.
- Detect a layer bypass and say what it costs when hardware changes.

**Problem.** The ship's software has four layers: consoles, services (launch, docking, life support), messaging, radio. Malik sent launch orders 41 and 42. The messaging layer repeats an order when no acknowledgement returns. The acknowledgement for 41 was lost, so the hangar received 41, 42, 41 and queued three launches for two pods.

The prediction: the hangar compares each message with the last one it saw. How many pods launch? Three, because the repeat is not next to its original.

**Solution idea.** Retry makes delivery reliable and makes repeats possible. The receiver has to make a repeat harmless, keyed by a number the sender assigns, because two different orders can carry the same content. The style question is which layer does it.

| | Orders 41, 42, 41 (measured) | Docking and venting commands (counted) | Cost on every message (measured) | When the radio is replaced (comes due in exercise 4) |
|---|---|---|---|---|
| In the launch service | Two launches | Unprotected: each service needs its own copy | None | No change |
| In the messaging layer | Two launches | Protected | A number to carry and to look up | No change |
| Kite's shortcut: the launch service reads the radio's frame counter | Two launches | Unprotected | None | The launch service breaks |

A second choice follows: remember every order this flight, or the last few. The last few needs a promise from the sender about how late a repeat can be.

**The argument.** Malik wants the hangar fixed so he can launch in ten minutes. Mara wants it fixed once, underneath everything.

**Kite's patch** is the shortcut in the table. It works today. The Studio's check of module rules shows a service reaching past messaging into the radio.

## Exercise 4. Last Light

**Quality:** performance under overload, with competing stakeholders. **Styles:** publish-subscribe combined with call-return. **Tactics:** prioritize events, degradation, manage sampling rate.

**Learning outcomes**

- Match each interaction to a style by the quality it needs.
- Rank competing scenarios and choose what degrades first.
- Defend a decision that leaves one stakeholder worse off.

**Problem.** Rail B has failed. One processor has ten ticks before the buoy passes behind the shell. The pods report their position, and four things depend on it: crew air (2 ticks), pod air at the docking collar (2, due at 4, and docking must know it happened), the voice channel to the pods (1 short or 3 full, due at 7) and the buoy's charts (2 short or 4 full, due at 10). In full that is eleven ticks. Today the docking service calls each of them in turn.

At the start, the student's three earlier decisions are called in. A short replay shows each one meeting a fault or a change it was not tested for, with the student's own numbers: the air gap when rail B blew, an early pulse, and the damaged radio replaced by a pod's. It changes no outcome.

**Solution idea.** First: who must be sure, and who only needs to hear?

| | Pod air on time (measured) | Docking knows pod air acted (counted) | Adding the bridge display (counted) | Slow charts delay the others (measured) |
|---|---|---|---|---|
| Every listener called in turn | Only in the right order | Yes | Edit the docking service | Yes |
| Every listener subscribes | Depends on delivery order | No | Subscribe, nothing else changes | No |
| A call for pod air, subscriptions for the rest | Yes | Yes | Subscribe | No |

Then: what is served worse? Air comes first. The voice channel, the charts or both are shortened, or the charts take every second position. Three designs fit ten ticks, and each gives a different ending.

**The argument.** The captain wants to hear his daughter. Sophia wants the charts.

**Kite's patch** publishes pod air as well "so everything goes one way". Docking no longer learns that pod air acted.

## Exercise 5. The Builders' Machine

**Quality:** reading and comparing architectures. **Styles:** peer-to-peer, process control. **Tactics:** all four from the earlier exercises, to be found.

**Learning outcomes**

- Identify styles and tactics in an unfamiliar design from its views.
- Predict how it responds to a failure and check the prediction with a run.
- Compare two architectures quality by quality.

**Problem.** From the scan and the pods' readings the crew has reconstructed how the shell is controlled, and the student opens it read only. Every plate is a control loop: it senses its own position and turns its own mirrors. The plates are peers. Each has the same rule and its own clock, exchanges heartbeats with its neighbours and passes power along. Light takes minutes to cross the shell.

**Solution idea.** The student claims peer-to-peer and process control and the Studio confirms them. They find their own four decisions in someone else's design: no shared cause of failure, work that never waits on a coordinator, a repeated burst that does no harm, and shallower dims instead of a stop after the rock hit. They predict what happens when one ring of plates is lost, and run it. Then they fill the comparison:

| | The shell | The Stargazer |
|---|---|---|
| Availability | No single failure stops it | One rail stopped the air |
| Scalability | Every new plate adds capacity, so the sphere can grow | One processor |
| Changing its behaviour | Every plate must be told, minutes apart | Kite patches one computer in a tick |
| Consistency | Plates can disagree for a while | One controller decides |

The last prompt is open: what would you ask the builders?

---

## What this needs from Architecture Studio

Most of it exists and the game would lead students through it: style profiles and checks for all five styles, the tactic catalog with what each tactic promotes and inhibits, tactics applied with preview and compare, the check of module rules, compare versions, and decision records in Architecture review.

Three things the simulator cannot express today. The tactics chapter says so itself for two of them.

1. A fault at a set time, so "rail A fails" is the same stimulus for every design. Today faults are random only.
2. A warm spare that takes over after a heartbeat timeout. Today every replica serves at once.
3. A scheduling policy for a host: arrival order, fixed priority or earliest deadline. Today it is arrival order only, and the game imitates the rest by reordering.

I would add them to the Studio as general features, with their own tests and documentation, and update those sentences in the chapter. The Studio's embedding also has to let the game restrict what is shown and hear about each run.

The alternative is to keep these three inside the game's own model, as today. That is quicker, and the student would then choose them with buttons beside the diagram.

Five Studio files have uncommitted changes in the main checkout. They are the game's own hooks into the Studio (its embedding), and the Studio branch takes them over.

## Time

About 80 minutes: the film 4, five exercises of about 13 each, check-ins and questions 6, the debrief 5. The Instructor Guide plans 45 today. Two sittings with a break after exercise 2 would work, or exercises 4 and 5 as homework.

## Open points for you

1. Are these the right styles, tactics and twists for the five exercises?
2. May I add the three features to the Studio, or should the Studio stay untouched?
3. 80 minutes in two sittings, or something shorter?
