# Last Light: the reader's walk

A walk through exercise 4 as a first-year student who knows only what Dead Air and the earlier exercises showed, following the guided path of `js/voidbound/exercises/last-light-ledger.mjs` (the lines themselves: `node scripts/stargazer-walk-script.mjs last-light` once the exercise is registered). At each point: what I think is going on, what I expect next, and how I would answer. Lines that broke a rule were changed; they are listed at the end.

## Bridge and check-ins

- **Bridge (recorded):** "Rail B just blew. Keep the air running, guide the teams in and copy the route before the probe slips behind the planet." The ship log adds that sixteen are aboard and eight are flying back. *I think:* the second rail has gone, so the air design from Dead Air matters now, and there is a time limit set by the probe. *I expect:* to keep two kinds of people breathing and to talk the pods home.
- **Malik's two check-ins** reach back to the archive stall of Keep Watching the Star. *I expect* a question about it before the new work starts. The first line said "Before we go down to the pods", but the pods are flying up to the ship; it now says "Before the pods reach us".

## Listen

- **Intro:** one processor serves every job that depends on the pods' position; each pass of the probe brings one position report, and the probe passes out of sight ten ticks later (one docking frame); a job can run sampled, doing less work in fewer ticks and losing detail. *I think:* ten ticks is the budget per report. *I expect* the crew to tell me how many ticks each job needs.
- **Kite (mission mode):** the Requirements view holds the crew's cards; rank them before designing. The view says the cards appear once I pin a quote, so the next thing to do is obvious.
- **Interview.** The captain: sixteen breathe the cabin air, eight more are in the pods, and crew air comes first. (The script had "Twenty-four people breathe the cabin air, and two teams are still in the pods", which counts the pod teams twice against Mara's "Sixteen of us aboard, eight coming through that docking collar"; it now says sixteen and eight.) Mara: pod air must act within four ticks of the report, and docking opens the hatch only when it knows pod air acted. Mara again: 2 + 2 + 3 + 4 = eleven ticks, and the probe slips out of sight in ten. Malik: twenty frames to the collar; the voice channel takes 1 tick sampled and 3 in full. Sophia: the charts take 2 ticks sampled and 4 in full, and if positions vanish without a word she cannot trust any of them. *I think:* eleven does not fit in ten, so someone gets less; the captain already said who does not.
- **Rank the four cards.** I can answer from the captain and Mara: both air cards first. The order of the voice channel and the charts is not settled by anyone, and the feedback says so. It promised that "Decide comes back to it", which the record does not do; it now says the decision record names who gets less, which it does.
- **Write Sophia's measure.** I need a limit in ticks (ten, from the frame) and what happens to a position that is not charted in full (Sophia: tell me). Both are on screen by now. The checklist and the measure the card keeps confirm it without grading my words.
- **Finding:** eleven ticks of work, ten ticks a frame: someone must get less, and only the two air cards are beyond argument.

## Diagnose

- **Intro:** as found, the tracker (now introduced as what works out each position from the pods' report; before, it appeared without a word of what it is) passes each position on by calling the jobs in turn and waiting for each reply, pod air last through docking. Kite wants to sample to fit eleven into ten.
- **Prediction:** "Kite runs the voice channel and the charts sampled … Is pod air on time?" I can work it out: crew air 2, the charts 4, the voice channel 5, pod air 7, and pod air is due by 4. This is where my intuition says "sampling frees four ticks, so yes", which is the point.
- **Run:** pod air finishes at tick 7, three ticks late. The readout does not name the reason when the processor is first come, first served, so the blocker question is still mine to answer.
- **Blocker:** "What makes pod air late?" The answer uses what Keep Watching the Star taught: a caller that waits for each reply sends one thing at a time. Distractors meet the pictures I might hold (not enough time; pod air too slow).
- **Card that arrives:** Schedule resources. What I watched was first come, first served, which the card names as one policy, and its "assumes" line tells me a policy can only choose among requests that are waiting.
- **Finding:** sampling alone does not save pod air: the tracker's calls in turn bring its report to the processor last, so it finishes at tick 7.

## Design

- **Plan:** Kite suggests a buffer so both extras run in full. "A buffer holds two frames of charts, 8 ticks. How many frames does it last?" With the voice channel in full, the charts get 3 of their 4 ticks, so one tick piles up per frame: 8 frames. "And twice as large?" Twice as long. Malik's twenty frames tell me both fail. The calculation is labelled calculated, not simulated.
- **Tasks and controls:** choose how the processor picks the next waiting job (Kite explains a host's scheduling); let every report reach the processor without waiting for another job's reply; decide what runs sampled and who I will tell; keep docking sure that pod air acted. These name goals that follow from the diagnosis; none names the design.
- **Runs on the guided path:** earliest deadline first on the design as found changes nothing, and the instrument says why (calls in turn leave the processor one report at a time). Publishing the position with a call for pod air brings pod air to tick 4, exactly on its deadline, but the charts are late at 11. Sampling the voice channel makes every job fit.
- **Why question:** "Why is pod air on time now, when Kite's sampled frame had it at tick 7?" Answerable from the two runs I made.
- **Earlier wording fixed:** the walk generated "Read the cards for ." for a control with no cards (a walk artefact; the step shows that line only for controls with cards), and every on-screen "listener" (readout, blocker choice, table rows, the record's mechanism, the fixed-part sentences) became "job", the word the exercise introduces.
- **Finding:** a buffer twice as large buys only twice the time, 16 frames against docking's 20, and the processor's scheduling can serve pod air second only once every report waits together.

## Decide

- **Tables:** my row and the others: the frame, whether docking knows pod air acted, adding the bridge display, and who gets less; then the frame job by job. "The bridge display" appeared in the table with no introduction; the notes now say it is the next job the crew wants, a screen on the bridge that shows each position.
- **Record:** the cost, with a number from my row (pod air at tick 4, due 4: no slack), who pays and whether they agreed (Malik, who said the sampled voice is clear enough to steer by), and what would reverse it.
- **Finding:** every plan that meets the cards makes someone pay, Malik, Sophia or both, and pod air finishes exactly at tick 4 with no slack.

## Guard

- **Kite's patch:** pod air made a subscriber like the others, the frame replayed, pod air still at tick 4. I name the decision as the broken line: it says docking calls pod air and waits for its reply.
- **Checks:** the frame replay and the bridge-display count both pass (time and change are unchanged); the style check on the claim that docking calls pod air fails. Kite's question said "before docking starts", but docking is under way; it now says "before the pods reach the collar".
- **Finding:** publishing pod air keeps the timing and loses docking's answer; only the style check on the claim that docking calls pod air catches it.

## Lines the walk changed

| Where | Before | After |
|---|---|---|
| Check-in, Malik | Before we go down to the pods, … | Before the pods reach us, … |
| Interview, captain (T4.1) | Twenty-four people breathe the cabin air, and two teams are still in the pods. | Sixteen of us breathe the cabin air, and eight more are still in the pods. |
| Listen intro | (no word on sampling) | A job can run sampled, doing less work in fewer ticks and losing detail. |
| Ranking feedback | … and Decide comes back to it. | … your decision record names who gets less. |
| Diagnose intro | As found, the tracker passes each position on … | As found, the tracker, which works out each position from the pods’ report, passes it on … |
| Design intro | Predict what Kite’s buffer buys … | First predict what Kite’s suggestion for the charts buys … |
| Readout, blocker choice, table rows, record, fixed parts | listener | job |
| Decide, table notes | (no word on the bridge display) | The bridge display is the next job the crew wants: a screen on the bridge that shows each position. |
| Guard, Kite | Which check should I run before docking starts? | Which check should I run before the pods reach the collar? |
| Diagnose readout | named the calls in turn for first come, first served too | names them only when the processor was asked to choose, so it does not answer the blocker question |

No recorded line breaks a rule. Mara's and the captain's recorded openings and the bridge line keep their words.
