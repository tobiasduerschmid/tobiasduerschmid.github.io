# Stargazer missions: teaching architecture decisions

Date: 2026-12-20. Status: **direction approved, exercises under review**. Tobias approved the major redesign on 2026-12-20 ("complete the major re-design to be more educational and also include some scaffolding for students to get an easy intro into architecture studio") and then asked to see the exercises first. The exercise proposal is `docs/stargazer-exercises.md`; it supersedes sections 3 to 5 and 7 below where they differ. Nothing is built. It answers Tobias's request to "think more carefully how we can design the missions to include software architecture skills and practices that students learn to make decisions and understand the impact of software architecture on software", and his additions the same evening: the builders are making a Dyson sphere whose construction explains the primes; they count in twelves, so 157 is 111 to them; students might look at the builders' software architecture; every change to the architecture should give immediate, animated feedback, for example on the air flow, using the continuous simulator; and it has to make sense physically.

## 1. What the missions do today

Inspected in the code on 2026-12-20.

The loop is sound and matches the SE Book's five steps for choosing a tactic: interview the crew, test a repair in Architecture Studio, record the decision, review the patch the coding agent Kite wrote. These are worth keeping: interviews where one person's answer unlocks a question for the other, a simulation as evidence, Kite as the gap between the intended and the built architecture, and mission 4's real trade-off.

What limits the learning:

1. **One scripted answer.** Missions 1 to 3 have a single passing design in Quick setup, and Quick setup alone completes every mission. A student can click until the tests pass.
2. **Costs are told, not shown.** The power an active replica draws, starvation, memory, and failover delay appear only as sentences. Only mission 4 makes a choice cost something.
3. **The requirement is hidden.** Stimulus, response and measure are stored in the Studio model and never shown in the game. Pinning one quote per crew member unlocks the design step.
4. **The decision record is not used.** Three free-text boxes, checked only for not being empty, shown again in the log and nowhere else.
5. **The review costs nothing.** The student picks one of two ready-made tests; the wrong one only asks for another try.
6. **Decisions do not travel.** Mission 4 uses mission 1's surviving host, but no earlier choice can change a later outcome.
7. **The vocabulary is optional.** "Quality attribute", "scenario", "response measure", "tactic" and "decision record" appear only in the ship library, and so do the predictions.
8. **Feedback comes late.** A pass or fail list after pressing run.

## 2. What students should be able to do afterwards

In the SE Book's terms:

- **T1.** State a quality requirement as a scenario with a measure.
- **T2.** Say what blocks the measure, from the view that shows it.
- **T3.** Choose a tactic or connector that removes that blocker, against a real alternative.
- **T4.** Name what the choice costs, decide anyway, and say what would reverse the decision.
- **T5.** Keep the built system true to the decision: catch an implementation that breaks it and pick the test that tells the two apart.
- **T6.** Recognise the same decisions in a system they did not design.

## 3. The loop, sharpened

The four steps stay. Each gets one job, and the support fades from mission 1 to mission 4.

| Step | Today | Proposed |
|---|---|---|
| 1. Listen | Pin one quote per person | **Scenario card.** The student fills four parts from pinned quotes: stimulus, artifact, response, measure. The finished card is the mission's test, word for word. A card without a measure names the smell from the book and says whom to ask. Mission 1 has three parts filled in; mission 3 none; mission 4 has competing cards to rank. |
| 2. Model | Choose options, press run | **Live instruments.** The design runs continuously in the simulator and an instrument shows the physical result within a second of every change. First the student predicts what the instrument will do when the stimulus hits. Then they mark what blocks the measure in the view that shows it; the tactics unlock after that. |
| 3. Decide | Three free-text boxes | **Two designs pass and cost different things**, shown on a second instrument. The record has four short parts taken from the run (serves, decision, costs, revisit if) and one sentence in the student's words. It goes to Kite, returns in later missions and fills the debrief. |
| 4. Guard | Pick one of two tests | **Which line did Kite break?** The student points at the line of their record that the patch violates, then picks the test whose stimulus is the card's stimulus. |

## 4. The four missions

The numbers of the exercises stay: 24 people, the tick budgets, two pods, rail A and rail B.

| | Quality and tactics | Skill in focus | Two passing designs and their costs | Instrument |
|---|---|---|---|---|
| **1. Dead Air** | Availability: passive or active redundancy on independent hosts | T1, T2: build the scenario; see in the deployment view that both controllers hang on rail A | Spare on rail B that starts on failure: air stops for the takeover, less power. Both running: no gap, more power. | Air flow, carbon dioxide trend, hours of breathable air |
| **2. The Signal** | Performance: blocking call or message queue; scheduling | T2, T3: find that work waits; compare two mechanisms | Queue with earliest deadline first, or keep the call and release urgent work first (already valid in the full editor). They differ when a second pulse arrives early. | Three jobs against their deadlines, antenna lock, air flow |
| **3. Double Echo** | Retry needs an idempotent receiver | T4: who owns "already done", by which key, for how long, and the assumption behind it | Remember every request this flight: memory grows and is lost on restart. Remember the last few: bounded, wrong if a retry is older. (The second is new simulation work.) | Pods launched against pods ordered, memory used |
| **4. Last Light** | Degradation and prioritising under overload | T4 in full: rank competing scenarios and accept a loss | As today: three passing designs, three endings | Crew air, pod air, guidance, charts |

Earlier choices should change later margins without ever making a mission unwinnable. Example: active redundancy in mission 1 leaves nine ticks in mission 4 instead of ten; all three endings stay reachable.

## 5. Live instruments on the continuous simulator

**My reading of "the continuous simulator":** the Architecture Studio's simulator run with steady workloads (requests arriving at a fixed rate, and a fault that keeps recurring) together with Auto-run, which re-runs the simulation a moment after every edit. The missions today run single events. To be confirmed.

Each instrument reads three numbers from the run: the share of time the service answers, the longest gap, and the share of work that meets its deadline. A small physical model turns them into what the crew would feel.

**The air, physically:**

- The fans are driven by the controller's commands. A fan drive that hears no command within its timeout falls back to a safe low speed, so air flow follows the controller within seconds.
- A sealed cabin is limited by carbon dioxide, not oxygen. A person exhales about 1 kg a day. With the scrubbers idle and 20 m³ of sealed air per person, carbon dioxide rises about 0.9 mmHg an hour: past NASA's 3 mmHg limit in about an hour, and to 7.6 mmHg in about six.
- So the instrument shows an air-flow gap in seconds, a carbon dioxide trend in mmHg per hour, and hours of breathable air. It never shows instant suffocation.
- In mission 2 an air command that misses its deadline drops the fans to the safe speed for that cycle, so average flow is the share of commands on time.

**Requirements on every instrument:** a text line that states the change; no meaning by colour alone; steady when "Reduce motion" is on.

**The risk of instant feedback** is clicking until the gauge looks right. The prediction before the first change, two passing designs, and the explanation after success are there to prevent that.

## 6. The science of the sphere

What the builders are making, and why its light counts.

- **Not a solid shell.** Dyson himself called a rigid shell mechanically impossible, and gravity does not hold one in place. The physically possible version is a bubble of thin plates held up by the star's own light.
- **How thin.** Light pressure balances gravity for a plate lighter than about 0.8 g per square metre, at any distance: aluminium a third of a micrometre thick, about fifty times lighter than kitchen foil.
- **How much.** A full sphere at Earth's distance from a Sun-like star weighs about 2×10²⁰ kg, one large asteroid rolled thin. Half of such a star's light is 2×10²⁶ W, ten trillion times what humanity uses.
- **How it dims.** A plate that large cannot swing in a fraction of a second. It changes how much light it lets through, like switchable glass. A dark plate is pushed harder by the light, a clear one falls back. Switching holds a plate in place and collects power. Japan's IKAROS sail steered this way in 2010 with liquid-crystal panels.
- **Why primes.** A steady rhythm of pushes would set the sphere swinging, like a bridge under marching feet. Bursts whose lengths are primes never fall into step, because no burst is a multiple of another. Engineers on Earth do the same: gear teeth are counted so that two wheels share no factor, and turbine designers are advised to treat blade and vane counts as primes. The count is the sphere's work rhythm, not a message.
- **Why 157.** The program has 37 bursts, from 2 to 157. In base twelve 157 is written 111. The twelfth prime is 37, and the thirty-seventh prime is 157. Whoever built it counts in twelves.
- **How it is being built.** Each dim is deeper than it was when Sophia was a child, because more plates are in place. The power they collect turns the stream of rock into more plates.

**Solid:** rigid shells are impossible; light-supported plates below about 0.8 g/m²; switching a sail's reflectivity to steer it; the mass and power figures (my arithmetic); the facts about 157, 37 and base twelve (checked by program). **Licence:** that prime bursts are the best schedule against resonance; the builders' purpose.

**What this changes elsewhere:** the plates in the pictures should darken, not turn, and the sphere should sit at least ten star radii out so that a dim stays sharp from every direction.

## 7. The builders' software

- **No centre.** Light needs from most of a minute to a quarter of an hour to cross the sphere, depending on its size. Nothing can tell the plates when to switch, so each plate carries the rule and a clock. There is no single point of failure. The cost is that the rhythm cannot be changed quickly.
- **The count is a heartbeat.** Anyone, from anywhere, can check the sphere's health by counting.
- **The same four decisions.** Independent rings so one fault stays local; work that never waits; plates that ignore a repeated order; shallower dims when the rock hit them, instead of stopping.

**Activity (capstone):** the student opens the builders' design read-only in the Studio, matches four of its decisions to the four they made, answers one scenario and names one cost. This is the only place the game asks about how hard a design is to change.

## 8. How far to go

- **A. Story and wording only.** The new plot, no change to how the missions teach.
- **B. Sharpen the loop (my pick).** Scenario card, live instruments, two passing designs with shown costs, a record that travels, the review by violated line, and the story of sections 6 and 7 told in the missions' text.
- **C. B plus the capstone**, the builders' design as a fifth activity.
- **D. Rebuild the missions.** Not recommended: the four exercises are sound.

## 9. Open decisions

1. Is my reading of "the continuous simulator" right?
2. B or C?
3. Is the sphere's explanation the one you want, including plates that darken?
4. May missions 1 to 3 accept a second passing design?
5. The Instructor Guide plans 45 minutes, eight per mission. The card, the prediction and the record add about three minutes each. Stay within 45 minutes, or let it grow?

## 10. Decisions and requests since the draft (2026-12-20 evening)

- Scope: the major redesign, including a closing exercise on the builders' machine and scaffolding that introduces Architecture Studio (Tobias).
- The loop has five steps, not four, matching the SE Book's "Choosing a Tactic": Listen, Diagnose, Design, Decide, Guard (my call, in the exercise proposal).
- Tobias asked for an alternative to plates that darken. Proposed: each plate is a frame of small mirrors with twelve petals each; the petals turn edge-on to let light pass and face-on to throw it to the foundry. Runner-ups: straight mirror slats; a film that bends the light. **Pending his pick.** The far view of the existing animation stays valid: a closed plate shows its unlit back.
- Units: the crew says "ticks", so the captain's requirement is "within ten ticks", not seconds.
- Tobias on the first exercise proposal (19:30): "i think we need to get the architectural tactics and styles and quality attribute impact of design decisions into ALL of the excercises and make them more interesting". The second version of `docs/stargazer-exercises.md` answers that: one style per exercise (process control, pipes and filters, layers, publish-subscribe with call-return, peer-to-peer), named tactics, a quality impact table whose cells are marked measured, counted, comes due or argued, two crew members arguing for different qualities, a change request inside exercise 2, earlier decisions called in during exercise 4, Kite's patch as erosion that the Studio's style and module checks catch, and a ship's quality sheet with no total score. The first version is kept at the session scratchpad as `stargazer-exercises-v1.md`.
- Studio features the second version builds on, which exist today: style profiles with role bindings and "Check style" (docs/architecture-studio.md:536-547; every catalog entry in SEBook/architectural_styles/catalog.md ends with its Studio check; strict layers is checked as a runtime projection, and static module dependencies by a separate check in Architecture review), the tactic catalog with promotes and inhibits, three recorded tactics with preview, compare and apply ("Replicate and distribute", "Increase waiting capacity", "Decouple a blocking branch"; docs:549-572), Architecture review records (six-part scenario, decision with tradeoffs, module with allowed dependencies; docs:7), and Compare versions.
- Sophia's voice: Tobias picked candidate A in the fork session ("I like A", verified in its transcript). All her lines are being re-recorded; the old voice and recordings are backed up in `tmp/voidbound-sophia-backup-1930/`.

## 11. What Architecture Studio can do today (two read-only studies, 2026-12-20)

Simulator (`js/architecture-studio/`):

- Arrival patterns `once | periodic | poisson` (contracts.ts:9; simulator.ts:1055-1066). Workload fields contracts.ts:101-115. Results per workload contracts.ts:374-419: arrivals, lost, rejected, on-time share, latency (min, max, mean, p95), throughput, availability.
- Per host: utilisation and **energy** (`idleW`, `activeW`, `downW`; contracts.ts:85-87, 223-229, 474-478). No memory or money.
- No output per time bucket. Timestamps exist only in the first-run trace (300 entries, simulator.ts:41), execution samples, and `availabilityTimeline` (first-run intervals per component: serving, failed, starting, host down; contracts.ts:323-333). `availability-timeline.mjs:24 timelineBands` turns it into bands.
- Faults are random only: host `mttfMs`/`mttrMs` (simulator.ts:919-966), component crash with `startupMs` (968-994). **No fault at a set time. No link failure.**
- Watchdogs (watchdog-runtime.ts): ping-echo or heartbeat with interval and timeout, restart or report. Results contracts.ts:266-305. `pools.anyServing` (317) is the share of time at least one replica served.
- Active replicas are expressible (a queue connection gives every receiver a copy; studio-model.mjs:31). **Passive redundancy and spares are not** (docs/architecture-studio.md:734). Nearest: a dispatch connector with live or sampled health.
- Scheduling is **arrival order only** (simulator.ts:1133-1142). The game imitates earliest deadline first by reordering the scheduler's releases (studio-model.mjs:53-58; mission-checks.mjs:93).
- Speed in Node: 0.6 ms for the air mission as a single event, 5.9 ms periodic over 10 s, 38 ms with random arrivals, 8 replications and rail failures. Auto-run waits 600 ms after edits (editor-auto-run.mjs:11). Editor runs use a fresh Web Worker per job (editor.mjs:1149).
- Two designs can be compared in code: `version-comparison.mjs` (`versionOutcomes`, `judgeDifference`, `comparisonTable`), worker actions `compare-run`, `compare-tactic`.
- No replay of requests on the diagram. Results has overlay rows per card, availability bands, execution sequences and a message timeline.

How the game uses it:

- Quick setup shows no Studio interface: `missionDesign(index, plan, air)` then `analyzeArchitecture` in the page (quick-setup.mjs:34-119).
- `crewTrial` (mission-checks.mjs:119-135) replaces the experiment with a fixed one: horizon 20 ms, one replication, seed 17, single events (studio-model.mjs:190). One tick is one simulated millisecond (studio-model.mjs:151, 173).
- Checks (simulation.mjs): `checkAir` counts replies; rail cuts use `singlePointsOfFailure`, which is reachability, not simulation (7-21); `runSchedule` reads each job's finish as mean latency (49-63); `checkLaunch` reads assertion counts.
- Mission scenarios are `metric: 'manual'` (studio-model.mjs:137-194), so the Requirements view never judges them.
- "Open full editor" (workbench.mjs:38-195) puts the plain Studio page in an iframe and sets `frame.studioExercise = {dark, project, update, report, connect}` (155-172). The student then sees the whole Studio.

Embedding, exercises and tours:

- The host object can set dark mode and the initial project, receives `update({model, result, busy, unapplied})` and `report(model, result, resultsElement)`, and gets `{openView, snapshot, apply}` (editor.mjs:606-616, 1299, 1565-1583). It cannot restrict features, lock parts, start a run or run tests.
- Exercises (`_data/studio_exercises/*.yml`, schema exercise-spec.mjs:17-27, docs/architecture-studio-exercises.md): steps with `predict`, `written` (compare with an expert's answer), `tests` (quality attribute scenarios in the simulator, visible or hidden, with conditional hints), `quiz`; `given` parts locked (exercise-given.mjs:111); `studio` block offers or withholds the assistant, component kinds, connectors and tactics (exercise-offer.mjs:113). Views cannot be hidden. Progress is saved under `architecture-studio-exercise-<id>`.
- Exercises and tours mount only from Jekyll front matter (`studio_exercise`, `studio_tour`), and **the host object is switched off on those pages** (editor.mjs:131-132). Tours can set the design, switch views, highlight and run, with "Your turn" tasks whose checks do not hold the student back.
- Views: Requirements, Components, Architecture, Availability, Deployment, Workloads, Results. There is no per-processor timeline; the game draws its own (drills.mjs:71-94).

Consequences for the build:

- Live instruments can read on-time share, availability bands, utilisation and energy today, and a run is fast enough to repeat on every change.
- A fault at a set time, a standby copy and a scheduling policy need simulator work, or stay in the game's own model.
- Scaffolding inside the Studio needs either the exercise runner to accept a host, or the host object to carry restrictions.
- Five Studio files have uncommitted changes from 09:54 to 09:57 on 2026-12-20 that are not from this work. Studio changes go on a branch in a worktree; the game is untracked in the main checkout.

## 12. Physics of the mirror petals (checked 2026-12-20)

- A petal 5 to 10 cm wide turns a quarter turn in 0.08 s with 2.5 to 5 g at its edge and a peak edge speed of 1 to 2 m/s. A petal 1 m wide needs 50 g.
- A mirror gets twice the push of a dark plate, so it hovers at 1.53 g/m² against 0.77 g/m², at any distance.
- At 0.3 AU a mirror that absorbs a tenth of the light sits near 415 K; a dark plate near 604 K. At ten star radii an aluminium mirror would melt (1054 K), so the shell belongs near 0.3 AU.
- Over one count (37 bursts, 2584 dims, about 19 minutes with `rest = .9`) the petals are closed about 54% of the time. A plate lighter than the hover limit by that factor is held up by the pulses. During a rest of 0.9 s it falls about 3 cm at 0.3 AU.
- From 0.3 AU the star's disc spans 0.9° either side, so a distant observer sees only the plates in front of the disc, and the dim is smeared by 0.02 s.
- Half a shell at 0.3 AU is 1.3×10²² m²: about 10²⁴ hand-sized mirrors and 10¹⁹ kg.
- A half shell of mirrors also pushes its star, about 10 m/s in a million years (a Shkadov thruster). Not used in the story.
- Licence: hand-sized twelve-petal mirrors are our invention; that prime bursts are the best schedule against resonance.
