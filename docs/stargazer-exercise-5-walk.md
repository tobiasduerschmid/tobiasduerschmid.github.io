# Stargazer exercise 5, The Builders’ Machine

This walkthrough follows a student who has finished the first four exercises. The crew supplies the requirements. I make the predictions and explain my decision before I see a draft. The automated walk in `js/voidbound/exercises/builders-machine-ledger.mjs` takes the route where I first encounter a plan with no expiry in Guard. The keyboard tests also take the route where I tried it earlier.

## Listen

| What I meet | What I can use next |
|---|---|
| Mara’s questions about docking | I recall what a scheduling decision buys and what it costs. My next task concerns twelve probes at the shell. |
| Sophia needs a sharp picture | All twelve shutters must open within 20 ms of the dim. Sophia may revise the time at the last moment. |
| Malik describes the radio link | A message takes 100 ms each way. The link may fail for one or all probes. A relay may delay a message. |
| Mara describes the clocks | Each probe reads within 10 ms of the ship. Two probes can differ by more than 10 ms. |
| The captain weighs a miss against a wrong opening | Pointing a sensor into the full star is worse than missing the picture. I need a separate safety requirement. |
| I write the scenario card in short phrases and check the test limit | I can test my wording against both an outage and a wrong opening. Only then do I compare my card with the crew’s and revise it. |

## Diagnose

| What I meet | What I can use next |
|---|---|
| Two rings of four plates. Each plate has a sensor, a rule and its own mirror drive. Neighbours exchange positions within each ring. | Before the run I can ask which part of A needs power or data from B. I predict what A does when B loses power. |
| I cut B’s power for 200 ms of a 400 ms Studio run. | Each A plate makes 40 of 40 turns. Each B plate makes 20 of 40. |
| Separate questions about relationships between and inside plates | I recognise peer-to-peer communication between plates and a process-control loop inside each one. |
| Can I claim that A covered B’s work? | A kept doing its own work. B’s missed turns went undone. This is fault isolation. To claim redundancy for the whole shell I need its required output and evidence that the surviving plates delivered it. |
| What could stop all eight plates? | Their shared rule could contain a flaw. Independent power provides no protection against that shared cause. |

The five questions keep the same order of choices on a retry. The correct choice moves between questions.

## Design

I commit a short plan before running the instrument. The shell ran in Architecture Studio. The probe tests use a fixed trace with the dim at ship time 0 ms.

| What I try | What I learn |
|---|---|
| Cut the link 250 ms before the dim. | The central command leaves only 100 ms before the dim, so no shutter opens. With delegated control, all twelve already hold plan 7. All twelve open within 10 ms of the dim. The ship receives no reports during the outage. |
| Deliver the old command 500 ms before the dim. | A plain central command opens the shutters early. With versions, probes reject the duplicate, open at 0 ms and report to the ship at +100 ms. A shutter opening and the crew learning of it are separate events. |
| Cut probe 7 off before plan 7 reaches it. | If plan 6 has expired, probe 7 stays closed. The other eleven open on time. My next question is why this can pass even though Sophia asked for all twelve. |
| Explain the first test. | Authority to act reached each probe before the failure. Accurate clocks matter because each probe acts locally. |

## Decide

I see the three results for my design. I have one text field to explain the two possible outcomes with eleven openings, cite one result, name who bears the cost and say what would change my mind. The form checks for a response and leaves the reasoning to me.

**Compare my reasoning** opens feedback, shows the other designs and lets me consult the drafted record. My text stays editable.

- In the outage test, all twelve have plan 7. Eleven openings would fail the availability requirement.
- In the cutoff test, probe 7 only has expired plan 6. Eleven on time and one closed can pass the safety requirement.
- Sophia cannot change an isolated probe’s timing. I could reconsider versioned central commands if they could arrive reliably and last-minute changes became essential.

I revise and save my explanation. On returning to Decide I can read the revision. If I have yet to try the no-expiry cutoff, the comparison and draft hold back that alternative. A failure label alone would give away Guard’s result.

## Guard and debrief

| What I meet | What I can use next |
|---|---|
| Kite keeps the version and removes expiry. | I choose a check with a prediction. If I already saw the cutoff in Design, I instead explain why versioning could not tell probe 7 it had missed a plan. |
| The full outage test passes. | Every probe already had the current plan. I can choose another check without seeing the missed run. |
| The delayed command test passes. | A probe with both plans can recognise the older one. I still need to test a probe that has only the old plan. |
| I cut probe 7 off before it receives plan 7. | It acts on plan 6. The old forecast is 300 ms late on its local clock. That clock runs 1 ms ahead, so the opening occurs at +299 ms on the ship’s clock. The version orders only the plans it received. |
| I ask Kite to repair and rerun. | Restoring expiry keeps probe 7 closed. The other eleven still open. A disconnected probe with a valid plan can act, and a probe with an expired plan waits. |
| A rover’s radio fails before its driving permission expires. | When the permission expires it stops and reports why once it can. I can apply the same boundary to a new system. |

## Verification

`scripts/tests/stargazer-builders-machine.test.js` checks the measurements, claims and order of the ledger. `tests/stargazer-exercise-5.spec.js` covers both routes through Guard, the independent explanation, keyboard revision, reopening a saved record and accessibility checks of the instrument and forms.
