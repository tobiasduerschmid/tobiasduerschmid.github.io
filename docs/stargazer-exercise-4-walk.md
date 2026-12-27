# Last Light: the reader's walk

A walk through exercise 4 as a first-year student who knows only what Dead Air and the earlier exercises showed, following the guided path of `js/voidbound/exercises/last-light-ledger.mjs` (the lines themselves: `node scripts/stargazer-walk-script.mjs last-light` once the exercise is registered). At each point: what I think is going on, what I expect next, and how I would answer. Lines that broke a rule were changed; they are listed at the end.

## Bridge and check-ins

- **Bridge (recorded):** "Rail B just blew. Keep the air running, guide the teams in and copy the route before the probe slips behind the planet." The ship log adds that sixteen are aboard and eight are flying back. *I think:* the second rail has gone, so the air design from Dead Air matters now, and there is a time limit set by the probe. *I expect:* to keep two kinds of people breathing and to talk the pods home.
- **Malik's two check-ins** reach back to the archive stall of Keep Watching the Star. *I expect* a question about it before the new work starts. The first line said "Before we go down to the pods", but the pods are flying up to the ship; it now says "Before the pods reach us".

## Returning decisions

- Rail B fails. If I chose two active controllers, I expect A to keep sending commands. I can replay the outage and compare the gap with my earlier decision.
- Mara changes the camera format. I see my optical branch and whether I kept the patch. I predict which parts read the file. If I miss Report I get a question about exposure time and another try. For copied filters with the patch removed, I see three new filters and 31 estimated minutes. The shared-store run in the log still costs 69 of 70 minutes. A restored voyage keeps my answer revealed.
- The four-second stall uses my queue. The dispatcher with 40 archive places and 16 guidance places loses 39 readings. The standard publish–subscribe design with 64 places loses 16. A longer stall can exceed either design’s storage.
- A save with no recoverable design labels a reference example on screen and on the sheet.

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

- I can see the whole budget. Air and voice use 7 of 10 ticks. Charts need 4, leaving one tick unfinished in the first frame. I predict when a chart first misses its deadline, when the first position is lost and what doubling storage will change. If I choose frame 8 for both, I am asked where the fourth chart tick went in frame 1. Frame 8 uses the last place. Frame 9 loses a position. Doubling storage moves the loss to frame 17 and leaves the first missed deadline in frame 1.
- **Tasks and controls:** choose how the processor picks the next waiting job (Kite explains a host's scheduling); let every report reach the processor without waiting for another job's reply; decide what runs sampled and who I will tell; keep docking sure that pod air acted. These name goals that follow from the diagnosis; none names the design.
- **Runs on the guided path:** earliest deadline first on the design as found changes nothing, and the instrument says why (calls in turn leave the processor one report at a time). Publishing the position with a call for pod air brings pod air to tick 4, exactly on its deadline, but the charts are late at 11. Sampling the voice channel makes every job fit.
- **Why question:** "Why is pod air on time now, when Kite's sampled frame had it at tick 7?" Answerable from the two runs I made.
- **Earlier wording fixed:** the walk generated "Read the cards for ." for a control with no cards (a walk artefact; the step shows that line only for controls with cards), and every on-screen "listener" (readout, blocker choice, table rows, the record's mechanism, the fixed-part sentences) became "job", the word the exercise introduces.
- **Finding:** a buffer twice as large buys only twice the time, 16 frames against docking's 20, and the processor's scheduling can serve pod air second only once every report waits together.

## Decide

- **Tables:** my row and the others: the frame, whether docking knows pod air acted, adding the bridge display, and who gets less; then the frame job by job. "The bridge display" appeared in the table with no introduction; the notes now say it is the next job the crew wants, a screen on the bridge that shows each position.
- I write one explanation using a result and the agreement I heard. Malik gets 1 tick of voice instead of 3 and said he could still steer. I choose what would make me reconsider.
- **Finding:** every plan that meets the cards makes someone pay, Malik, Sophia or both, and pod air finishes exactly at tick 4 with no slack.

## Guard

- Kite reports a successful finish at tick 4. I can choose a test and predict whether the hatch can open safely. Checking timing or adding a display leaves the other promise open. I can try again before seeing the missed evidence.
- The test of how docking gets confirmation fails. The decision appears beside the result. Docking cannot know that a subscriber acted. A call with a reply restores that assurance and pod air still finishes at tick 4.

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
| Guard, Kite | Which check should I run before docking starts? | Which check could expose a problem before the pods reach the collar? Pick a test and its prediction. |
| Diagnose readout | named the calls in turn for first come, first served too | names them only when the processor was asked to choose, so it does not answer the blocker question |

No recorded line breaks a rule. Mara's and the captain's recorded openings and the bridge line keep their words.
