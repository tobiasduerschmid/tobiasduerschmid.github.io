# Architecture Studio tour: from showcase to lesson

Date: 2026-12-08. Status: decided by Tobias's requests of 2026-12-08; build it.

This document changes the first tour's flow, its script rules and what a step's "Your turn" is. The tour system of
[the guided tour design](2026-12-07-architecture-studio-guided-tour-design.md) stays, except where this document says
otherwise. That design's non-goal "simulated typing" and its rule "Continue puts the tour's design back" are withdrawn.

Facts about the Studio's controls, defaults and engine results come from the inventory of 2026-12-08,
`.superpowers/sdd/tour-redesign-inventory.md` (not in the repository). Where this document names a control, the
inventory gives its exact accessible name.

## What Tobias asked for

- "The spoken words should always support what is shown on the screen at all times and we need this to actually teach
  how to use it not just a pure showcase."
- "Change the audio to actually describe how it is edited like a real tutorial."
- "Design the tour to teach viewers how to use the studio for a realistic use-case end-to-end based on an example that
  is simple enough to understand and follow along."
- "I like this example but think about small changes to better support these goals."
- "Slow down the automatic editing to a pace that a human can actually follow."
- "Anything I am asked to do should remain in the tour until it is deliberately undone or changed."
- Learning objectives: a learner can use Architecture Studio to **create**, **simulate** and **improve** architectures.

## What a learner can do afterwards

Working alone in the Studio, on a small system of their own, with the design path as the only help:

1. **Create.** Record a functional requirement and a quality attribute scenario whose response measure can be tested.
   Define a component type: name, what it is for, ports, rule. Place components, connect their ports and choose the
   connector type. Put components on servers. Describe a workload and tie the scenario to it.
2. **Simulate.** Run the design, read whether the scenario is met, and find where the time goes.
3. **Improve.** Change one decision in a new version, compare versions, and judge the change by the scenario.
4. **Find the way.** Use the design path to know what comes next and where it is done.

Evidence inside the tour: the checks of each "Your turn". Evidence after it: the closing task, a system of their own.
The tour stores nothing, so there is no record of either; an instructor who wants one sets the closing task in class.

## What the review of the current tour found

Reviewed: all 40 cues and 9 "try" texts of `_data/studio_tours/first-design.yml` and the rendered timing.

| Objective | How it is shown | What the learner does | Does the learner find out if it was right? |
|---|---|---|---|
| Create | Requirements and types through the real controls; architecture, servers, workload and the scenario's link to the workload appear by themselves | Changes one field, or reads a property | No |
| Simulate | The tour presses Run and explains the cause | "Find what holds it up", after being told | No |
| Improve | The version, the change and the comparison appear | Answers an analysis question; never makes a version or compares | No |

1. **No practice of the objectives and no feedback.** No "try" asks for the operation the step just showed, and none
   can tell the learner whether it worked.
2. **The steps that matter most are shown least.** Placing and connecting components takes 33 of 480 seconds and one
   sentence each. From the architecture step on, no change goes through a control.
3. **Words and screen drift apart.** `types/payment-and-mailer` runs about 18 control operations under three
   sentences; the scenario form fills eight fields under one sentence; QS-1 is tied to the workload without any
   control being shown.
4. **The first run comes after 256 seconds, 53 % of the tour,** with no preview of the goal. The Allocation and
   Workloads overlays are switched on and off before an overlay is needed.
5. **The "try" tasks break the tour's own numbers** once a learner's changes stay: Payment's time (step 2), half the
   interval (steps 5 and 7).
6. **Availability is a second lesson.** It brings about eight new ideas in 77 seconds, no scenario judges it, and a
   mailer that fails every 20 seconds is not realistic.
7. **By ear, `orders` the component and "orders" the customers' orders are one word** ("orders works on each order").
8. **The script's design is not what the controls make.** A new connector is Queued, a component holds 8 waiting
   requests, a workload starts as a single event with no stop time. A learner who repeats the tour by hand gets other
   results.

Worth keeping: the example; the prediction before the first run; QS-1 as the test from the first step to the verdict;
one decision changed and judged by a comparison; every narrated number checked against the engine and visible on
screen; pauses, speed, seeking and the transcript.

## Decisions

### 1. How a step teaches

Every step has the same three parts.

1. **Show it once, slowly, through the Studio's own controls.** Each *kind* of operation (press Add, name a thing,
   fill a rule, connect two ports, put a component on a server …) is shown once at a pace a person can follow.
2. **Say what repeats.** A second and third of the same kind are applied at once, and the narration says so ("Payment
   and Mailer are made the same way"). No silent typing of the same thing three times.
3. **Your turn, with checks.** The learner does the next instance of what was just shown, on the tour's own design.
   A checklist says what is done. Continue is always possible: the tour finishes what is still open and says so.

This is the worked example followed by a completion problem, and at the end an independent task
(evidence A/B for novices learning a well-structured procedure; here applied to a tool, which is a design judgment).

### 2. Words and screen

- **W1.** Everything that happens on screen is named by the words spoken at that moment. An action starts on the word
  that names it. Nothing changes without words in the same cue.
- **W2.** The narration names a control exactly as the screen labels it, and that control is ringed while it is named.
- **W3.** While a form or a rule is filled in, the narration goes through it field by field, so slow typing is covered
  by speech. No cue's editing ends more than one second after its speech, at 1× speed.
- **W4.** Views are opened, elements are selected, the run is started and versions are compared by a visible press of
  the real control (ring, hold, press), never out of sight.
- **W5.** An explanation is spoken while the thing it explains is ringed and nothing else moves.
- **W6.** A step opens with the design path: what the path says is next, and, where the tour goes elsewhere, why.
- **W7.** Names never sound like ordinary words of the narration. The narration says "the component checkout" and
  "the type Checkout" where the two could be confused.
- **W8.** The design the script holds after each change is the design the controls make. The Studio's defaults are
  used wherever the story allows; a value that must differ is set in sight.

### 3. The example: small changes

The story stays: a checkout that waits for payment and for the mailer, 50, 250 and 600 milliseconds, one order per
second at random times, 95 % within one second, and the queued mail connector as the fix.

| Change | Why |
|---|---|
| Type `Orders` → `Checkout`. The Studio calls a placed component `checkout1`; the tour renames it `checkout` in sight, and payment and mailer the same way | W7. The scenario already calls the artifact "Checkout". Naming shows that a component is not its type. |
| Workload `customers`; the arrival seed is chosen anew | The component now has the name. A workload's name seeds its arrivals, so every result is computed again, with a seed that gives clear numbers. |
| Mailer's input port `send` → `mail` | The learner connects mail to mail, as the tour connected charge to charge. |
| Ports keep the default event type `Event` | Six fewer fields to type; the results do not change. |
| FR-1 becomes "A customer can place an order and pay for it"; the confirmation mail is FR-2, written by the learner | One capability per requirement, and a first task that belongs to the story. |
| The Studio's defaults stay, for example a waiting capacity of 8 | W8. |
| Arrivals stop at 60 seconds, set in sight (the run lasts 70) | Every order can finish before the run ends. Left open, the screens speak of requests still in the system, the counts disagree and the comparison's verdict reads Undecided. |
| Experiment seed 115 | First run 63 of 483 on time, nothing turned away; queued 483 of 483, about 370 milliseconds. |
| Both connectors are set to Blocking call in sight; the Studio's default is Queued | A first design calls and waits. The learner sets it for the mail connector and later changes it back. |
| The automatic host `Host1` becomes `ShopServer`; `PaymentServer` and `MailServer` are added | The Studio already put everything on one host; two components move out. |
| QS-1's response measure (Requests on time, at least 95 %, deadline 1,000 ms) is chosen when the scenario is written; step 5 only ties QS-1 to the workload | That is how the form works, and it is where "the part we can test" is on screen. |
| Scenario wording follows the form's sentence preview: "confirm the order" | The preview reads "Checkout should confirm the order". |
| The workload's own target, On time at least, stays at its default of 100 % | W8, and with 8 runs a target of 95 % can never be shown as met: the comparison would read "Undecided" beside a met QS-1. The verdict is read from QS-1's own row, which carries the 95 %. |
| Checkout's responsibilities: one is typed, two more are announced | Shows the control once. |
| No milestone `mailed` | It is the second tour's test. This tour says plainly that nothing measures the mail yet. |
| The failing mailer and the watchdog leave this tour | See decision 6. |

Every result the narration states is checked for this design by the replay test. From the inventory (parts D and E):
first run 63 of 483 on time, 13 %; checkout processes 50 ms and is blocked in calls 851 ms, and orders wait about two
seconds for it; queued 483 of 483 and about 370 ms; a second processing lane on ShopServer changes no figure, at
every one of 300 seeds.

### 4. The flow

Nine steps, about ten minutes of narration (the draft: 1,600 words), plus the learner's own work.

| Step, view | The tour shows, once and slowly | Your turn |
|---|---|---|
| 1. Say what the system must do, Requirements | What we will build and the question the run will answer. Where the views, Properties and the design path are. FR-1 through its form. QS-1 field by field, with its response measure: Requests on time, at least 95 %, within 1,000 ms. | Write the second requirement, the confirmation mail. |
| 2. Define the component types, Components | Checkout: name, purpose, one responsibility, ports `place` and `charge`, the rule: works for 50, sends `charge`, `mail`, `confirmed`. Payment and Mailer appear; Payment still has the starter rule. | Give Payment its rule: 250 milliseconds, ports `charge` and `charged`. |
| 3. Compose the architecture, Architecture | Components → Add Checkout; name it `checkout`. payment and mailer the same way. Press `charge` on checkout, then `charge` on payment. Name the connector `charge-card`. Connector type Blocking call: the caller waits. | Connect `mail` to `mail`, name it `send-mail`, make it a Blocking call. |
| 4. Put it on servers, Deployment | The path points at Workload: Availability and Deployment use defaults, nothing fails and one automatic host. `Host1` becomes `ShopServer`. Add Host: `PaymentServer`. payment's Assigned host. `MailServer` the same way. Processing lanes: one thing at a time. | Put mailer on MailServer. |
| 5. Describe the load, Workloads and Requirements | Add Workload: `customers`, random arrivals, one per second, arrives at checkout's `place`, completes at `confirmed`, deadline 1,000, arrivals stop at 60 seconds. Then QS-1 → Edit → Stimulus workload: now it reads Ready to run. | Predict: will 95 % be on time? Then press Run simulation. |
| 6. Run it and find the problem, Results | QS-1's row under Quality attribute scenarios: Missed, 63 of 483 on time. Where the time goes: checkout processes 50, is blocked in calls about 850, and orders wait for it. The Results overlay puts served, waiting and working time on the diagram. | Choose the one decision you would change. |
| 7. Change one decision, Architecture | Must the customer wait for the mail? Menu → New version from this one: `queued`. Select `send-mail`. | Set its Connector type to Queued. |
| 8. Judge the change, comparison | Version → Compare versions → Run and compare. Read the table: QS-1 Missed → Met, the on-time share, the mean latency. One decision, and the comparison shows what it did. | A rival idea in a version of your own: from main, `lanes`, two processing lanes on ShopServer; compare; did it help? |
| 9. Where to go next | Three versions side by side. The loop: change one decision, run, compare. Open styles and tactics: the card Introduce concurrency is the change we made by hand. FR-2 has no scenario yet: that is the second tour. | Three questions from memory. Then a system of your own. |

The Allocation and Workloads overlays are no longer shown; the Results overlay teaches what an overlay is.

### 5. What "Your turn" is

A turn replaces the free text `try`. It is one of two kinds, or both.

**A task with checks.** A heading, numbered how-to lines, an optional ring on the control to use, and a list of checks
on the learner's live design or its latest run. A check has a sentence ("Payment works for 250 milliseconds") and
shows Done or Open, in words, not by colour alone. Each change from Open to Done is announced once.
The script gives the task's result as a scripted change, `complete`, so every later scene of the tour contains it.

On Continue:

- Checks all Done: the learner's records stand.
- A check still Open: the tour replaces the records the task is about with its own and says which ("The tour gave
  Payment its rule"). The checklist says beforehand that Continue finishes what is open.
- Everything else the learner changed stays, as the rule for kept changes says.

Where a later cue speaks a name, the task asks for that name (`send-mail`, `lanes`) and a check covers it.

**A question.** One question, two to four answers, and a line of feedback for every answer that speaks to its
reasoning. Used for the prediction before the first run, for the decision before the improvement, and for recall at
the end. A prediction shows no right or wrong and only neutral feedback until the design has run; then it shows
which answer the run supports.

| Turn | Checks or answers |
|---|---|
| 1 | A second functional requirement is saved. Wording is the learner's and stays. |
| 2 | Payment works for 250 milliseconds; its input port is `charge`; its output port is `charged`. |
| 3 | checkout's `mail` is connected to mailer's `mail`; the connector is called `send-mail`; it is a Blocking call. |
| 4 | mailer runs on MailServer. |
| 5 | Question: will 95 % be on time? Then: the design has run. |
| 6 | Question: which decision? Queue the mail (best); a second processing lane on ShopServer; do not wait for the payment. |
| 7 | `send-mail` is Queued in the version `queued`. |
| 8 | A version `lanes` exists; ShopServer has two processing lanes in it; the three versions are compared. Question: did the second lane change the result? (No: a component serves one order at a time, and checkout is blocked, not busy.) |
| 9 | Three questions: where a component's time is set; where to look when a scenario is missed; how to try a change without losing the design. |

### 6. Availability becomes the second tour

"Plan for failure" starts from the end of the first tour and is built to the same rules after the first tour is
verified. Until then no tour teaches availability. Its test exists: a scenario on a milestone at the mailer's output
(Requests on time, the mail within 5 seconds) catches the mails a failing mailer loses, and it belongs to FR-2.

Built on 2026-12-09 as [`plan-for-failure.yml`](../../../_data/studio_tours/plan-for-failure.yml): the milestone
`mailed` and QS-2 (Availability, FR-2, at least 95 % within 5,000 ms) in `main`; the mailer's failure model (mean time
to failure 60,000 ms, startup 2,000 ms); a heartbeat watchdog in the version `watchdog`, moved by the learner to
ShopServer; and, since `send-mail` is already Queued, the closing turn contrasts Queued (the mailer's own queue, which
refuses email while the mailer is down and loses what it holds in a crash) with a Message queue connector, which the
learner tries in a version `message-queue`. The older sketch's turn "which connector keeps them?" is that turn.

### Considered and not chosen

- **Checkout and mailer on one server.** Queueing the mail then lifts on time only from 14 % to 26 %, and the learner
  finishes the job by giving the mailer its own server (met, stable across seeds). It makes the improvement a real
  loop and lets Deployment decide the outcome. It also puts two causes into a first tour and needs a second
  diagnosis. Kept for a later tour.
- **Only narrating the edits, with no turns.** Still a showcase.

## What the tour system needs

1. **Turns.** `turn:` with `task`, `steps`, `show`, `checks`, `records`, `complete`, and `ask` with `options`
   (`text`, `feedback`, `best`). The panel shows the checklist and the questions; both are operable by keyboard and
   announced. The replay test proves, for every turn: `complete` applies; every check holds after it; at least one
   check fails before it; a question has exactly one best answer and feedback on every answer.
   Checks need from the editor's tour seam: whether the open version has run and is fresh, which versions were last
   compared, and a scenario's verdict in a version (`runState`, the latest result, the comparison's names, and
   `scenarioChecks`; the inventory names the places).
2. **Kept work and turns.** The learner's changes are the difference between the live design and the tour's scene at
   the same point, taken after a turn's `complete`, ignoring canvas positions. A record of the learner's with the same
   kind and id as a record the tour makes later is the same record, never a second one; a connector is the same record
   when it joins the same two ports.
3. **The real controls of every view (W4, W8).** `by` reaches what steps 3 to 8 need: the build bar's Components box
   and its Add buttons, ports on the canvas (pressed by `component.port`), Properties in the Architecture, Deployment
   and Workloads views, disclosures, the scenario's Edit form, Menu → New version from this one, the Version panel and
   Compare versions → Run and compare. `view`, `select`, `run`, `compare`, `version` and `overlay` ring and press
   their control. A view is opened through whatever the top row shows at that width (the row of views, or the
   "View: …" button it folds into).
4. **A path step as a target,** so a cue can ring "Step 6 of 8: Workload" or one step of the list.
5. **Anchors inside a form, and seeking into one.** Every entry of a `fill` may carry its own `at`, so each field is
   typed on its words (W3). A seek into the middle of a form sets at once the fields whose words have passed and goes
   on from there. A highlight can ring one row of a results table.
6. **Figures of another version.** An `expect` can name the version it reads, and the comparison, so that "13 % in
   main, 100 % in queued" is checked while queued is open.
7. **Checks of the rules.** The replay test fails when an action other than a cue's first has no `at`; when a ringed
   or pressed control's label is not in the cue's words (unless the entry says why); when a scripted change through
   controls differs from the text it stands for; and when a cue's editing, at the pace constants of `tour-form.mjs`,
   ends more than one second after its speech or runs into the next anchor.
8. **A second tour:** its page, a link at the end of the first tour, and both in the Help menu.

## Order of work

1. Running: the fix wave (kept changes, pace, the first review's findings). Done: the inventory.
2. Turns in the panel and the player. The real controls of every view. Side by side, on separate files.
3. The new script and narration: drafted now from this document and the inventory, finished on the new system.
   Every `say` is new.
4. Audio for all cues; then the review of pedagogy and code, a full build, and the suites.
5. The second tour.

## Still open

| Open | Who settles it |
|---|---|
| The exact strings the screens print for the final design | Inventory part E; the replay test then holds them. |
| The exact sentence of each check and how the panel words Done and Open | The turns package. |

## Things the inventory found in the Studio itself

Not changed by this work; listed for Tobias.

- Renaming a workload changes its random arrivals, and with them every result.
- A newly placed component lands under the open Components box, where a pointer cannot reach it.
- Remove on `Host1` while it holds components does nothing and says nothing.
- A scenario's card shows "15.3535 %" and "7.6534–23.0536 %".
- After the first run the design path points at Availability, not at Improve.
- The Results overlay shows served, waiting and working time, never the time blocked in calls.
- With arrivals that run to the end of the run, a version whose scenario is met reads "Undecided" in the comparison.
- Results' risks offer a remedy button "Replicate mailer" on this design; pressing it turns the mail connector into a
  dispatch and breaks the checkout.

## Verification

- The replay test and the rule checks pass; every narrated number is checked against the engine.
- A browser test per turn: done by hand, the checks turn Done and the learner's record stands; left open, Continue
  completes it and says so; a question shows the feedback of the chosen answer.
- A real-time walk at 1× and 1.5× logs, per cue, where editing ends against speech.
- A fresh reviewer reads the finished script against this document's outcomes and rules W1 to W8.
- WCAG 2.2 AA on the tour page in light, dark, print and at 320 px.
