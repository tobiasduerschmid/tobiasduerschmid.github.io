# Stargazer: the exercises

For you to edit. Change anything, save, and tell me.

Third version, 21 December. It merges your brief (the same function in two styles, judged by shared scenarios) with the exercises you approved, in the order two independent reviews recommended, with their corrections. Exercise 1 is built and on master. Exercises 2 to 5 are not built, and nothing more is built until you approve this.

## What changed since the second version

- **New order and content.** "The Signal" and "Double Echo" give way to your "A New Instrument Before Dawn" and "Keep Watching the Star". The easier of the two comes second. "Last Light" takes in your growth scenario. Your third mission becomes the decision of exercise 5.
- **The student produces more each time.** The scenario card is no longer pre-written: they choose its response measure in exercise 1 and write the whole card by exercise 5.
- **A plan before the instrument.** In Design the student commits one line ("Controller B on … because …") before anything reacts. After that the instrument is live.
- **The coach names actions, not answers.**
- **Corrections from the architecture review,** listed under each exercise.

## What the whole game teaches

After the game a student can:

1. State a stakeholder's concern as a quality attribute scenario with a response measure, and name the quality.
2. Recognise the style of a design, say what it promises and costs, and check a design against its rules.
3. Explain by its mechanism, a connection or a responsibility, why a design behaves as it does.
4. Choose a tactic that removes what blocks the measure, against a real alternative.
5. Say what a decision does to the other qualities, cite a run that could have proved it wrong, and name a condition that would reverse it.
6. Catch an implementation that erodes the decision, and pick the check that exposes it.
7. Use Architecture Studio for all of this.

## The five exercises at a glance

| Exercise | The decision | Styles | Tactics | Qualities that move | The twist |
|---|---|---|---|---|---|
| 1. Dead Air | Where two controllers run, and how ready the second is | Process control, read | Active redundancy, passive redundancy, heartbeat | Availability, energy, testability | The spare shared a power rail, and yesterday's drill passed |
| 2. A New Instrument Before Dawn | How a second instrument joins the analysis | Pipes and filters against a shared repository; layers in the code | Use an intermediary, encapsulate, restrict dependencies | Modifiability, testability | One change costs the same in both designs, the other does not |
| 3. Keep Watching the Star | How readings reach two consumers who need different things | Call-and-return against publish-subscribe | Introduce concurrency, bound queue sizes | Freshness, completeness, extensibility | Naming the style is not enough: a broker that waits fails too |
| 4. Last Light | Who is served worse when there is too much | Publish-subscribe combined with a call | Schedule resources, prioritize events, manage sampling rate, bound queue sizes | Performance under overload, assurance, who pays | A buffer twice as large only buys twice the time |
| 5. The Builders' Machine | Who holds the authority to act | Peer-to-peer, read; then central against delegated control | Heartbeat and timeout, a safe default, expiry | Availability, safety, changeability | Their machine has no centre, and yours has to choose |

The modifiability tactics of exercise 2 are from *Software Architecture in Practice*; the SE Book's tactics chapter covers availability and performance only, and the exercise says so.

## One method in every exercise

From your brief: the function stays fixed, two designs are run on the same inputs, and scenarios decide. Each exercise also has a control, a design that carries the right name and still fails, so a student cannot pass by naming a style.

| Step in the book | Step in the game | In your brief | What the student produces |
|---|---|---|---|
| 1. State the quality scenario and measure | **Listen** | Interview | A scenario card with the quality named. Crew quotes are its evidence; one is enough to go on. |
| 2. Identify what blocks the measure | **Diagnose** | Predict | A prediction, a run of the design as found, and the blocker named as a mechanism |
| 3. Choose a tactic that addresses the blocker | **Design** | Compare | A one-line plan, then two designs run on the same inputs |
| 4. Name the qualities the tactic inhibits | **Decide** | Defend | A decision record: driver, alternative, mechanism, evidence, cost, and the condition that would reverse it |
| 5. Add observability to verify it | **Guard** | | What Kite's patch broke, and the check that catches it |

Every cell of a quality impact table says what it rests on: **measured** by a run, **counted** from the structure, **comes due** in a later exercise, or **argued**.

## What the student writes, and how help fades

| | Scenario card | Before the run | Decision record |
|---|---|---|---|
| 1 | Chooses the response measure from three, one of which cannot be measured | Fills two blanks of a plan | Writes the cost, citing a number from the table |
| 2 | Chooses stimulus and measure | Predicts the counted cells | Adds the condition that would reverse it |
| 3 | Types the measure and compares it with a model answer | Marks each connection: waits or not, capacity, what happens when full | Cites the run that could have proved it wrong |
| 4 | Ranks four cards and writes one | Predicts what a larger buffer buys | Names who pays |
| 5 | Writes the whole card | No coach | Free text |

A prediction is asked only where students can work it out or their intuition is likely wrong. Argued cells are never predicted.

## The console comes back part by part

In every exercise the Studio shows only what is needed, and Kite brings a part back at the moment it is used, with two sentences at most. What is revealed stays. "Show the whole Studio" in the menu switches this off.

| Exercise | Visible at the start | Revealed, in order |
|---|---|---|
| 1 | The Deployment view alone | All in the software bay: Run with one result card once the plan is told; the warm spare's row after the first run; the Architecture view once the spare runs on its own rail. Engineering has no console |
| 2 | Everything from exercise 1 | The module rules; comparing two versions; the count of what a change touches |
| 3 | Everything so far | A connection's properties; queue depth over time; the style check |
| 4 | Everything so far | A host's scheduling; the Requirements view |
| 5 | Everything so far | All that is left, at once |

## The crew speak for qualities

| Crew member | Cares most about | In their words |
|---|---|---|
| Captain Minho Ko | Availability, and being sure | "I need to know it happened." |
| Mara Chawla | Energy, and software she can test and trace | "I keep this running with what we have." |
| Malik Wright | Timing | "I need a current reading, not every old reading." |
| Sophia Ko | The complete record, and being able to add things | "I need every raw reading." |

## Handbook, check-ins and the quality sheet

- The library's cards arrive in the steps: after the student has watched a design fail, as the options in Design, and when stuck.
- Before exercises 2 to 5 a crew member asks one or two checks about an earlier exercise in a new context. Every check comes back once more in the debrief, whether it was missed or not.
- The quality sheet collects each decision with its quality, value and evidence kind. It has no total. The debrief also shows how often each question was right at the first try; that is for the student, not for a grade.

## Live feedback

After the plan is committed, the simulator runs again within a second of every change and an instrument shows what the crew would feel. Each instrument has a pause control and a text line; timelines also come as a table.

---

## Exercise 1. Dead Air (built)

**Quality:** availability. **Style:** process control. **Tactics:** active redundancy, passive redundancy, heartbeat.

**Learning outcomes**

- Name the parts of a process-control loop and say what opens it.
- Explain why two copies that share a power rail are not redundant.
- Choose between active and passive redundancy from what each costs.

**Problem.** Cabin air is a control loop: a sensor measures, the oxygen controller decides, the fan drive acts. Two controllers run on computers fed by power rail A. The jump tripped rail A and the loop opened. Yesterday's drill passed, because it stopped the primary's program, not the rail. The fans coast for ten ticks after their last command.

**Solution idea.** Redundancy depends on what the copies share. Put the controllers on different rails, then choose how ready the second one is.

| | Longest time without a command (measured) | Power (measured) | Testability (argued) |
|---|---|---|---|
| Active: both decide every cycle | 2 ticks, the normal cycle | Two units | Both paths run all the time |
| Passive: a warm spare takes over when the heartbeat stops | 8 ticks, two under the limit | About one and a third | The takeover runs only in a failure and needs its own drill |

**Corrections to what is built**

- The measure counts from the fans' last command, not from the failure, because that is when they start to coast. With the warm spare the air never stops; "air gap" is the wrong name for its eight ticks.
- Power is read from the Studio's energy per host. Today it is a fixed number labelled "measured".
- Stated assumptions: the controller keeps no state, so the spare needs none; a failed controller sends nothing, and the fan drive takes the first command of a cycle; the rail that fails is A or B, since the sensor and fans run on the reserve.
- The coach says "change which rail a controller runs on", not which rail. The simple controls offer a rail per controller and the spare's readiness, not named solutions.
- Two texts in Listen that say the spare shares the rail move to after the first run.

**Kite's patch** starts the second controller on the first one's rail. Yesterday's drill passes again. Cutting each rail in turn catches it.

**Played as five places** (since 21 December 2026; plan `docs/superpowers/plans/2026-12-21-stargazer-adventure-exercise-1.md`). The student moves through the bridge, engineering, the software bay, the bridge again and the drill. Each place lists what can be examined or operated as buttons, with one objective and Kite beside it. The settings are made by hand on the ship's panels: the alarm on the life-support panel (what a test causes, what it counts from, after how many ticks), rail A's breaker, the spare's plug on the controller rack, how ready the spare is kept, and the heartbeat timeout on a dial from 2 to 8 ticks. The dial redraws the longest wait from the Studio's own run (2 gives 6 ticks, 3 and 4 give 8, 5 and 6 give 10, 7 and 8 give 12). It shows nothing for what a short timeout costs, because the simulator never delays a heartbeat, so Kite calls that cost argued. The timeout is saved with the design. The notebook writes itself from what the crew said and what the runs showed; its pages hold the alarm, the quality table, the decision record and the backgrounds opened, and it prints as the study sheet. The walk is `docs/stargazer-exercise-1-walk.md`.

## Exercise 2. A New Instrument Before Dawn

**Quality:** modifiability. **Styles:** pipes and filters against a shared repository, with layers in the code. **About 13 minutes.**

**Learning outcomes**

- Compare two styles by a change, counting what has to be edited.
- Explain why one change tells two designs apart and another does not.
- Tell the module view of a system from its runtime view.
- Detect a dependency that bypasses a layer.

**Problem.** Sophia wants a heat instrument beside the optical one: do the plates warm up when they close? Today the analysis is a pipeline: optical input, normalize, detect pulses, report. The heat data can join in two ways, and both must produce the same report on a replay.

- **Pipes and filters:** a second branch and a filter that matches heat to light.
- **Shared repository:** both instruments write timestamped observations through an adapter; the detector and the matcher read them.

**Solution idea.** The student counts, for each design, what a change touches. The module list is given, so the count cannot be gamed by drawing fewer boxes: every edited module counts one, every changed public contract counts one, and so does every reader of a changed part of the shared schema.

| | Adding the heat stream (counted) | Widening the match window from 100 to 200 ms (counted) | Replacing the optical instrument (comes due in exercise 4) | A part fails mid-run (argued) |
|---|---|---|---|---|
| Pipes and filters | A new filter, and the filter after it changes its input | One parameter | Its input filter | Half-processed data stays in the pipes |
| Shared repository | A new adapter; readers stay as they are | One parameter | Its adapter | Every reader waits on the store |

The window change costs the same in both. It is there on purpose: not every change tells designs apart.

**The payoff.** The plates stay cold when they close. They are mirrors.

**Kite's patch** lets the matcher read the heat instrument's raw format "to skip a conversion". The module rule says analysis may use observations, not instruments, and the Studio's check shows the violation.

**Left as argued:** how fast matches arrive. Your brief's timing scenario needs windows across streams, which the Studio cannot simulate.

## Exercise 3. Keep Watching the Star

**Quality:** freshness against completeness. **Styles:** call-and-return against publish-subscribe. **About 16 minutes.**

**Learning outcomes**

- State what a connection promises: whether the sender waits, its capacity, and what happens when it is full.
- Explain by mechanism why one consumer's stall reaches another.
- Show that a style's name does not deliver a quality.
- Cite a run that could have proved the decision wrong.

**Problem.** The light goes somewhere, and Malik flies toward it. He needs the current reading. Sophia needs every reading. One collector produces 20 readings a second. The archive stalls for 2 seconds at second 1, then stores 40 a second. Guidance takes 10 ms a reading.

- **Timeliness:** every guidance update is at most 200 ms old, and no gap between updates exceeds 200 ms.
- **Completeness:** every reading is in the archive within 5 seconds, none missing.

**Solution idea.**

| | Guidance stays fresh (measured) | Archive is complete (measured) | Adding a third consumer (counted) |
|---|---|---|---|
| Call-and-return: the dispatcher calls the archive, then guidance | No: a gap of about 2 s | Yes, worst reading 2.0 s late | The dispatcher is edited |
| The same with the calls reordered | Only for the first reading | Yes | The dispatcher is edited |
| Publish-subscribe, each consumer with its own queue of 64 | Yes | Yes: 40 readings wait, cleared by second 5 | Nothing else changes |
| Publish-subscribe whose broker waits when a queue is full, archive queue of 16 | No: the queue fills 0.8 s into the stall | Yes | Nothing else changes |

Direct calls with a queue of its own for each consumer also keep guidance fresh. That design is accepted. It differs from publish-subscribe in the last column only, and the exercise says so: freshness comes from the connection, and who has to know the consumers comes from the style.

**Kite's patch** is the last row: a smaller queue "to save memory" and a broker that waits. The stall shows it.

**Left out on purpose:** redelivery after the stall and the duplicates it causes. It needs acknowledgements the Studio does not model. It stays as a check-in question and a handbook card: an archive must discard repeats by source and sequence number.

## Exercise 4. Last Light

**Quality:** performance under overload, with competing stakeholders. **Styles:** publish-subscribe combined with a call. **About 15 minutes.**

**Learning outcomes**

- Match each interaction to a connection by the quality it needs.
- Rank competing scenarios and choose what is served worse.
- Defend a decision that leaves one stakeholder worse off.

**Problem.** Rail B has failed. One processor has ten ticks before the probe is hidden. The pods report their position, and four things depend on it: crew air (2 ticks), pod air at the docking collar (2, due at 4, and docking must know it happened), the voice channel (1 sampled or 3 full, due at 7) and the charts (2 sampled or 4 full, due at 10). In full that is eleven ticks.

At the start the three earlier decisions are called in, each in one sentence with the student's own numbers: what the air did when rail B failed, what replacing the optical instrument touched, and whether guidance stayed fresh through a second stall.

**Solution idea.** Two separate questions, which the second version of this file mixed up.

- **Who is served first** is decided by the processor's scheduling, not by the style. Crew air gets a deadline, or the order is fixed by priority. Pod air then finishes exactly at its deadline, with no slack, and the record has to say so.
- **Who must be sure** is decided by the connection: a call returns an answer, a publication does not.

| | Docking knows pod air acted (counted) | Adding the bridge display (counted) |
|---|---|---|
| Every listener called in turn | Yes | The docking service is edited |
| Every listener subscribes | No | Nothing else changes |
| A call for pod air, subscriptions for the rest | Yes | Nothing else changes |

Then: what is served worse? Voice, charts or both are sampled. Three designs fit, and each gives a different ending.

**The prediction.** A buffer for the charts lets both run in full for a while. Would a buffer twice as large save them? No: it buys twice the time, and when docking runs long the charts are lost without anyone being told. Silent loss fails; sampling that Sophia agreed to does not.

**Kite's patch** publishes pod air as well. Docking no longer learns that it acted.

## Exercise 5. The Builders' Machine

**Quality:** availability and safety, read and then decided. **About 14 minutes, without a coach.**

**Learning outcomes**

- Identify styles and tactics in a design they did not make.
- Decide who holds the authority to act, and say what each choice cannot promise.
- Write a scenario and a decision record unaided.

**Part 1: read.** The student opens the shell's control as the crew reconstructed it. Every plate senses its own position and turns its own mirrors. The plates are peers with the same rule and their own clocks. Nothing central could direct them, because light takes minutes to cross the shell. The student names the styles, finds the tactics from the earlier exercises, and predicts what losing a ring of plates does.

**Part 2: decide.** The crew's twelve probes must open their shutters together to catch one dim. Two designs:

- **Central:** the Stargazer sends each command live and collects each acknowledgement. The plan can be changed or revoked while the link is up.
- **Delegated:** the Stargazer authorises a plan with a version and an expiry time, and each probe times its own shutter.

| | The link fails 250 ms before the dim (measured on a fixed trace) | A command from the previous cycle arrives late (measured) | Changing the plan at the last moment (argued) |
|---|---|---|---|
| Central | No observation | Fires unless commands carry a version | Possible while the link is up |
| Delegated | All twelve open on time | Ignored: it has expired | Not possible once a probe is cut off |

**Kite's patch** delegates the plan without an expiry time.

**What the exercise never claims:** that a cancellation reaches a probe that is cut off, that an action completed when no trace came back, that the delegated design is safe beyond the two tests shown, or that the builders' shell cannot fail. One shared rule is one shared way to be wrong, as in exercise 1.

---

## A rubric an instructor can apply

Five criteria, two points each, read from the printed study sheet.

| Criterion | Two points when |
|---|---|
| Scenario | The card written in exercise 5 can be measured |
| Mechanism | The reason names the cause, such as a shared rail or a connection that waits, not the style's name |
| Evidence | It cites a number and says whether it was measured, counted or argued |
| Trade-off | It names the cost and who pays |
| Reversal | It gives a concrete condition for revisiting the decision |

## What this needs from Architecture Studio

- **On master:** a host's scheduling, an outage at a set time, a warm spare.
- **Being built:** mission mode, and queue depth over time.
- **Not needed after all:** a queue that keeps only the newest item. A queue of one slot that drops the oldest already does that.
- **New, for your approval:**
  1. A stall at a set time that keeps the waiting work. An outage loses it, so it cannot model the archive's stall in exercise 3.
  2. The longest gap between completions, for the freshness scenario.
  3. A link that fails at a set time, for exercise 5.
  4. A crash of one component at a set time, so yesterday's drill in exercise 1 is simulated and not calculated.
- **Not in the Studio:** clocks and their uncertainty. Exercise 5 uses a fixed trace for those and says so.

## Time

About 90 minutes in two sittings. First: the film 4, exercise 1 18, exercise 2 13, a check-in 2. Second: a check-in 2, exercise 3 16, exercise 4 15, exercise 5 14, the debrief 5. To shorten it, drop first the comparison in exercise 5's first part, then the replays of earlier decisions.

## Left out on purpose

- Layers as an exercise of their own. They appear in exercise 2's module rule and Kite's patch.
- Duplicates from redelivery, as a simulation.
- Your brief's clock tests and its timing test for matches.

## Open points for you

1. Is this the sequence to build?
2. The twelve sectors in your brief: I read them as the crew's own probes, so nobody commands the builders' shell. Is that what you meant?
3. May I add the four Studio features above?
4. 90 minutes in two sittings, or shorter?
