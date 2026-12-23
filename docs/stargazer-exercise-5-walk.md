# Stargazer exercise 5, The Builders' Machine: a walk as the student

Read on 21 December 2026, before the exercise is registered, as a student who has played Dead Air and knows only what the ledger (`js/voidbound/exercises/builders-machine-ledger.mjs`) holds at each moment. The lines come from the game's own modules in play order (the ledger's `moments`, printed with the real interview, instrument readouts, table and record); the card, the plan and the instrument were also used by keyboard in a scratch build of the game page (`tests/stargazer-exercise-5.spec.js`). The path: every interview turn, the card written and compared, one plan, central control first, then delegated control with a version and an expiry time, a weak check before the right one. At each line: what I think is going on, what I expect next, and what was changed where the two differ from what the line assumes.

## What the student finds out in each step

- **Listen:** I can write a measurable card from four short interviews, and the crew's card shows what a test of it counts: within 20 ms, and never at another moment.
- **Diagnose:** a machine with no centre keeps ring A turning 40 of 40 while ring B is dark, and the one rule every plate runs is the one way all of them could fail at once.
- **Design:** who holds the authority decides what a cut link does: central control opens no shutter, a plan the probes already hold opens all twelve.
- **Decide:** delegation costs the last-moment change: once a probe is cut off, nobody can change or cancel its plan.
- **Guard:** authority without an expiry outlives its plan: the link and late-command tests pass Kite's patch, and only cutting one probe off catches it.

## Check-in and Listen

| Line | What I think, what I expect | Change |
|---|---|---|
| Mara: “Before we read the builders’ machine, one thing from docking.” | A check about Last Light first; the exercise's title tells me what comes after. | None |
| Listen intro | The shell, its plates, and twelve probes of ours that watch the next dim. No coach: I write the card. | Now introduces the shell, the plates and the probes before anyone names them. |
| Interview prompt “Pin a quote for the scenario card” and “Every part of the card has a quote” | This card has no quotes to pin; I write it. | Shared text (`exercise-flow.mjs interviewLabels`): needs words for a written card. Reported. |
| Sophia: “all twelve shutters must open together …” | Together how closely? My measure needs a number and nobody gives one. | Now “within twenty milliseconds of it”. |
| Sophia: “Sometimes I learn at the last moment that the dim will come early.” | The time can move late; a design that cannot follow costs her. | None |
| Malik: “The link takes a tenth of a second each way. It drops …” | Later tests cut one probe off and deliver last count's command late; nothing I heard says either can happen. | Adds “sometimes for all twelve, sometimes for one” and that a relay can hold a message for minutes. |
| Mara on the clocks, the captain on the wrong moment | Ten milliseconds of clock agreement; a wrong moment is worse than a miss. | None |
| Writing the card, each part with its checklist | I write “the link drops before the dim”, a 20 ms limit, “never at another moment”. The measure checklist asks for a number with a unit and for what must never happen. | None |
| The crew's card: “fails up to 250 ms before a dim … acts on an expired or replaced plan” (the plan's wording) | 250 ms and “plan” and “expired” came from nobody. | Now “drops shortly before a dim … no shutter ever opens at another moment, not even at a time that has since been replaced”. |

## Diagnose

| Line | What I think, what I expect | Change |
|---|---|---|
| Kite: “The whole console is back online …” | Everything is there now; I will use it on the shell. | None |
| The shell described in words: eight plates, two rings, sensor, rule, mirror drive, each rule telling the next | Enough to predict before anything runs. | New: the intro carries the structure, since the Studio is not shown in Diagnose yet. |
| Prediction: ring B loses power for 200 ms | Ring A has its own computers and hears only its own ring: it keeps turning. | None |
| Shell instrument after “Cut ring B’s power” | Ring A 40 of 40, ring B 20 of 40, and it says it is a Studio run. | None |
| “Which style does the shell’s control follow?” with peer-to-peer and process control both right (the plan) | I have never met “peer-to-peer”; one radio group cannot take two right answers. | Two questions: between the plates (each style defined in its choice) and inside one plate (process control, from Dead Air). |
| Tactic, then “What could stop every plate at once?” | Redundancy, as my rails in Dead Air; and the shared rule, as the shared rail. | None |
| Now line “answer: between the plates, which style …” | Reads like a pasted question. | Now one line per question: “name the style between the plates”, … |

## Design

| Line | What I think, what I expect | Change |
|---|---|---|
| Design intro | Central sends live, delegated sends a plan ahead. What are “plan 7” and “last count's command” in the tests? How do I change the design without a coach? | Now names this count's plan version 7 and last count's version 6, says to choose with the simple controls, and that the probe tests are calculated on a fixed trace. |
| The plan in one line | “Delegated, because a plan the probes hold does not need the link.” | A free plan cannot be revised once committed: the shared Design step offers Revise only for its built-in plan. Reported. |
| Central on the three tests | No shutter opens with the link down; last count's command opens all twelve 500 ms early; probe 7 cut off stays closed. | “The other 11 open within 0 ms of the dim” now reads “at the dim”. |
| Delegated with an expiry time | 12 of 12 within 10 ms, and no report reaches the ship while the link is down, so I do not know they opened until it returns. | None |
| Why question | The probes already held the plan. | None |

## Decide

| Line | What I think, what I expect | Change |
|---|---|---|
| The table, every measured column marked “(fixed trace)”; Kite's future patch is the third row | My row passes; the row without an expiry fails the cut-off test. The changeability column shows what delegation costs. | None |
| “What this exercise never claims …” | The plan's wording said “beyond the two tests shown” and “as in exercise 1”. | Now “the three tests on this trace” and “as the shared rail was in Dead Air”. |
| Record line “Alternative considered:” | Empty: no other design passes. | Shared (`decision-record.mjs draftRecord` lists passing rows only). Reported. |
| Free-text field with the rubric in its label | Cause, a number with its evidence kind, the cost and who pays, the reversal. | None |
| Cards: delegated authority, safe default, trade-off | Arrive after I decided, so they name what I built. | Moved from Design (where they would have given the design away with no coach) to Decide. |

## Guard

| Line | What I think, what I expect | Change |
|---|---|---|
| Kite's patch | No expiry time, so a probe that missed plan 7 still holds plan 6 forever. | Adds “On the fixed trace”. |
| Broken line | The decision: it gave every plan an expiry time. | None |
| Checks | Cutting the link or a late command never leaves a probe on plan 6; cutting one probe off does. | None |
| “Failed … probe 7 opened at +300 ms” (the plan's wording) | +300 is probe 7's own clock; the instrument shows ship time. | Now “opened 299 ms after the dim” on the fixed trace, as the instrument shows. |
| Kite's correction: “stays closed and says why” | Says why to whom, while cut off? | Now “keeps its shutter closed and reports why once it can”. |
