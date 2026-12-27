# Stargazer, exercise 1: phases 2 and 3 played on paper

This paper walk describes the earlier design. For the current 16-tick coast, guided recommendation, two transfer questions and editable record, see [the current board walk](stargazer-exercise-1-board-walk.md).

Design section 25 asks for a walk by a student who knows only what came before. This one plays phases 2 and 3 of Dead Air as a student who has finished phase 1 and nothing more. The lines are those of [the script](stargazer-exercise-1-script.md), as the phase logic (`js/voidbound/exercises/dead-air-board-phases.mjs`) picks them on each path, with the numbers the Studio's runs give. The paths are data in `dead-air-board-phases-ledger.mjs` (`careful`, `narrow`, `spare-only`), and `node --test scripts/tests/stargazer-dead-air-phases.test.js` walks each of them through the ledger.

**What I hold after phase 1.** The loop of sensor, controller and fan drive, in the Architecture view. A command reaches the fans every 2 ticks. In the Availability view: a warm spare, and a watchdog that hears the primary's heartbeat and wakes the spare. Yesterday's drill stopped the primary's program, and the spare took over. During the jump rail A failed. The fans coasted 10 ticks after their last command, then the air stopped. In the Deployment view: three computers (rail A, rail B, the reserve battery's). Both controllers and the watchdog went dark with rail A. Kite named this a single point of failure. From the opening film: the crew, the breaker that tripped, the reserve air.

Each entry gives: what I think is going on → what I expect next → what I learn. **Changed** marks a line I rewrote because the walk showed it assumed something else.

## Path 1: a careful student

**Phase 2: Criteria**

1. *Kite: "We know what broke last night…"* → we have the cause, so now comes the fix → I expect to be told what to build → I learn the fix needs a target first, and that the target comes from the crew.
2. *Captain's opening.* → he is shaken and responsible; he says he can't give a number → I expect him to say what he fears → I learn his fear is "the air stopping", and that the number will not come from him. (**Changed:** a first draft had "twenty-four of us", the opening film's words. 24 is also the number of ticks last night's run shows, so the student might read it as a limit. Now "our whole crew".)
3. *"What must never happen again?"* → "rail A, rail B, a program, one thing at a time" → I expect this to become my list of failures → I learn the concern is any single failure on either rail.
4. *"How will you know a fix works?"* → "Show me a test that would have failed last night." → I expect to have to test against last night → I learn a passed drill fooled him once. This is the seed of the self-check.
5. *"What would you like me to build?"* → he refuses to design → no expectation → I learn the design is mine.
6. *Mara's opening and two pins.* → she owns power and the reserve computer → I expect limits I can't argue with → I learn 5 W for the rail computers, and nothing but the sensor and fans on the reserve computer, each with her reason. (**Changed:** her opening was 69 words without a pause. Now the student answers "And the second?" between the pins.)
7. *Mara: "What would you build?"* → "run both, both deciding" → I expect to try it soon → I learn it is an idea and not a rule. It goes on the board as a note.
8. *Mara: "What must not happen?" and "How would you check?"* → a ready spare must not sit idle while the air stops; pull breakers, not just stop a program → I learn which failures a drill needs. This is evidence from the system's owner, not a number to copy.
9. *Kite builds the criterion: failures, conditions, measure, limit.* → a criterion is a test with parts → I expect to choose → I pick all three failures. The conditions say "a calm ship". I bracket the gap on last night's strip. For the limit I mark the point where the air stopped, 10 ticks after the last command. (**Changed:** the conditions line first said "for now". That tells the student the conditions will change later, so it is gone.)
10. *Try it on last night's ship: "fails … 24 ticks, your limit is 10. So this criterion would have caught last night."* → my test fails the bad night → I expect the captain to approve → I learn the check is a run, not a key.
11. *Captain: "Either rail, or a program… in a form you can test."* → signed off → I expect to change the ship → nothing new, but closure.

**Phase 3: Design**

12. *"Your criterion is on the board… You can now move parts in the Deployment view."* → my needles are the gauge; I can drag → I expect to move the spare to rail B. Being careful, I also move the watchdog, because "the watchdog wakes it".
13. *Run: "Every needle inside your limit: the longest wait was 8 ticks. That shows it survives these drills, not everything."* → passed → I expect the next task → I learn a pass is evidence about these drills only.
14. *"Want to see the run you skipped?"* → I'm curious → *"Left on the primary's rail, the watchdog never woke the ready spare: 24 ticks"* → I expected some delay, not last night's 24 → I learn the waker is part of what must be independent. (**Changed:** Malik spoke in the same breath as the offer. Now he waits for the student's choice.)
15. *Malik: next jump within the hour; the log shows the link between the rail computers stalled, messages a few ticks late.* → a new situation, not a broken part → I expect a new drill → *Kite: "That's a condition… Add 'just after a jump'."* → I learn conditions are a part of a scenario I set myself.
16. *"The watchdog's timeout is now in its Properties… Run your criterion … before you change anything."* → a new knob → I expect my design to pass again, since nothing broke → *"You changed nothing. Just after a jump, with rail B down… 24 ticks."* → surprise. *"Who was on duty when rail B failed?"* → on the timeline, the spare took over during the stall → I learn the late heartbeats looked like silence. (**Changed:** the first "where to look" sent the student to a timeline they had never seen, since phase 1 shows no results. Kite now introduces the timeline at this moment, in one sentence.)
17. *Hint, nudge: "During the stall, nothing had failed. Why would the watchdog wake the spare?"* → the timeout is shorter than the stall → I overshoot to 7.
18. *"A longer timeout rides out the late heartbeats… But a real failure waits just as long… rail A down… 12 ticks."* → I expected longer to be safe → I learn the other side of the knob. (**Changed:** a program stop came first in the drill order, so the line read "with the program down". It now names the rail.)
19. *5: "Every needle passes… A timeout of 5 sits between the two."* → the window → I learn the timeout is a setting the result hangs on. (**Changed:** "5 sits between" read like a list item.)
20. *"The spare's readiness is now a switch… Mara asked you to try her idea."* → her note is here → I expect it to be quicker → *"2 ticks at most. But the power pin reads 6 watts." Mara: "My own idea breaks my own limit."* → I learn the quick design costs watts, measured.
21. *Back to the warm spare: "10 ticks, 4 watts… That's the job."* → done.
22. *Stretch. Captain: four ticks or less?* → I try timeout 2 → *"On a calm ship that waits 6 ticks, still over four, and just after a jump it breaks your criterion: 24 ticks."* → I learn no warm spare reaches four (**Changed:** the line first gave only the jump's number, so the student did not see that the calm wait was still over four). Both deciding: 2 ticks, 6 W. *"Which do you recommend?"* → warm spare → the captain agrees, and Mara thanks me.
23. *Debrief, one picture at a time.* Each concept comes after I used it: the single point of failure; independence, including the watchdog (24 ticks); passive against active redundancy with my numbers (10 ticks at 4 W against 2 ticks at 6 W); the timeout as a sensitivity point at 4 and at 7; the trade-off; the scenario's parts; the views; measured, not proven. (**Changed:** "the rails and the program are its sources" mixed up source and stimulus; now hardware and software. "You fixed it in the Deployment view" left out the timeout; now "the fix, where things run, shows in only one of them".)
24. *Captain's last line, then the record with one sentence left.* → I write what we gave up: a shorter wait, for Mara's watts.

## Path 2: a student who tests only the program stop and sets a limit of 30

1. Asks the captain only "what would you like me to build?" and Mara only "how would you check?". → So Mara volunteers her idea when she closes. (**Changed:** her closing said "if my idea's any good" to a student who had never heard it. Now `talkClosing` gives "One more thing. Run both controllers…" when she was not asked.)
2. Builds a criterion with only the program stop and a limit of 30. I think a drill is what the crew did yesterday → *"You chose yesterday's drill, and last night's ship passes it again: the spare took over after 8 ticks. … What failed during the jump?"* → I expected my test to be sensible → I learn it re-tests what already worked. I add rail A.
3. *"Last night's ship passes… 24 ticks… your limit allows 30. Look on the strip at when the air stopped."* → I thought 30 was generous → I learn the limit has to come from the air. I set 15.
4. *"…the air stopped 10 ticks after the last command. Your limit allows 15."* → I learn the coast is the limit. I set 10, and the run catches last night.
5. *Captain: "This covers rail A. And if the other rail goes?"* → I learn his concern was both rails. I add rail B, it catches again, and he signs it off.
6. In phase 3 I move only the watchdog (I remember "the watchdog wakes the spare") → *"You moved the watchdog, so it… noticed… Still, with rail A down… 26 ticks. … where was the spare it tried to wake?"* → I learn the spare died with the primary. A hint, "where": the spare's computer. I move the spare too, and it passes.
7. I'm offered the run I skipped, and decline. Malik and the condition follow. I run before adding the condition → *"Add 'just after a jump' first"*. I add it, then shorten the timeout to 2 "so the spare wakes sooner" → *"You shortened the timeout so the spare wakes sooner. Just after a jump, it woke the spare although nothing had failed. Then rail B failed… 24 ticks."* → feedback that starts from what I thought. A hint, "show me": raise it a tick at a time. At 5 it passes.
8. I keep the warm spare without trying Mara's idea → *"…what both deciding costs stays argued, not measured."* The debrief says "argued" for the two things I did not run: active redundancy's watts, and the long side of the timeout.

## Path 3: a student who moves only the spare and later tries Mara's idea

1. Sets a limit of 8 → *"…your limit asks for 8 ticks, and on the strip the air kept moving longer than that. A limit tighter than the air needs is a wish, not a need."* → I learn the limit comes from the air, not from caution. I set 10.
2. Moves only the spare → *"The spare is off the primary's rail now, so you expected it to take over. With rail A down: 24 ticks. It had power and never took over. In the Availability view: what must happen before a spare takes over?"* → the step's one surprise.
3. A nudge ("Who decides that it should?"), then "where" (follow the heartbeat line to the watchdog, find its computer). I put the watchdog on the reserve computer, where no rail can take it → *Mara: "Not on the reserve computer, please…"* → I learn her pin applies, though the needles passed. Show me: move it onto a rail computer. On the spare's rail it passes, and *"A spare helps only if whoever wakes it survives the same failure."*
4. Just after a jump, untouched, I get 24. I raise the timeout to 8 → too long, 12 ticks. A hint, "where", explains the coast. At 6 it passes, and Kite names both sides.
5. Flips to both deciding → 2 ticks, 6 W. Mara's own idea breaks her own limit. A hint, "show me": flip back. Done.
6. In the stretch, both deciding makes four, and the warm spare does not. I recommend both deciding → *Captain: "Mara, can you find the watts?" Mara: "…I pinned five for a reason. No." Captain: "Then the warm spare. 10 ticks it is."* → I learn a hard limit is not traded in a recommendation.

## Changes made because of the walk

1. "Twenty-four of us" → "our whole crew" (24 is also last night's tick count).
2. Mara's opening split by the student's "And the second?" (69 words in one go).
3. "For now" cut from the conditions line, because it hinted at the next step.
4. Mara volunteers her idea when the student did not ask (`mara-close-idea`), so no question gates it.
5. The contrast offer and Malik's entrance are separate blocks, and Malik waits for the choice.
6. The timeline is introduced when Kite first asks the student to look at it.
7. The timeout's reveal says "run first", so the jump's failure is met before the knob is touched.
8. Kite names a rail, not "the program", when a rail fails.
9. "A timeout of 5 sits between the two."
10. The stretch's quick warm-spare line gives the calm wait too (6, still over four).
11. The scenario's sources are hardware and software; the views line no longer claims the whole fix was in Deployment.
12. Every block before an act was cut to 40 words or fewer (twelve blocks were 41 to 47), and every spoken line to 25 words or fewer.

## Time: thinking about the design against reading and finding one's way (estimates)

| Phase | Careful student | Path 2 | Path 3 | Where the reading goes |
| --- | --- | --- | --- | --- |
| 2. Criteria | about 2 of 4.5 min thinking | about 3.5 of 6.5 | about 2.5 of 5 | listening to 10 to 14 crew lines (about 2 min), the card's four parts |
| 3. Design | about 5.5 of 9 min thinking | about 5 of 8 | about 6 of 10 | finding where the spare and the timeout are changed, reading the needles and the timeline |
| Ending | about 1 of 3.5 min (the sentence) | about 1 of 2.5 | about 1 of 4 | the debrief's 10 segments, spoken |

In phase 3 the thinking share is high, because every run answers a guess the student made. In phase 2 listening takes half the time. That half is the elicitation itself, not extrinsic load, though only the self-check and the captain's reading make the student decide something.

## Where it is still weak

1. **Moving the warm spare in the Studio.** The Studio draws a tactic's replica read-only in Deployment ("a tactic, not the student, places them", `diagram-projection.mjs`). Its rail is the tactic's *Replica host* field. Kite's "drag a part onto a computer" holds for the primary and the watchdog only, unless the screen makes the spare movable or opens that field. This is the biggest risk to step 1.
2. **The timeout's field.** The timeout is on the watchdog's component type (`types[].watch.timeoutMs`), not on the instance. The screen must show it in Properties, or the reveal points at nothing.
3. **The readiness switch** cannot be a Studio edit: two deciding controllers need a second instance, two message paths and a second watched heartbeat. The board has to apply it as one edit (`handle.apply`), rebuilt from the recognised choices.
4. **The timeline** has to be a revealed Results part (`availability-timeline`) in step 2. Phase 1's mission shows no results.
5. **The timeout step can become trial and error.** "Show me" says "a tick at a time". A student who climbs from 2 without reading the log learns the window, not why. Malik says "a few ticks", and only the log on screen shows four. A prediction there ("how late were the heartbeats?") might help, but it would be a look-up of something just shown, so it is not in the script.
6. **Phase 2's only decisions are the failures and the limit.** Conditions are fixed to a calm ship until phase 3. That keeps the jump a surprise, but it means the scenario's environment is met as Kite's statement, not as a choice, until Malik.
7. **The decision record's draft** is read, not spoken, and runs past 40 words. It is exempt from the block rule because reading it is the task.
8. **The debrief is long** (10 segments, about 2 minutes) for a student who already understood. "I know this" skips a segment, as built.

## Changed after the board was built (2026-12-22)

The captain's answer to "What must never happen again?" no longer lists rail A, rail B and a program, and Mara's answer to "How would you check a fix?" no longer names the breakers: the student found the failures from that list instead of from the system. Now the captain says things break one at a time, Mara says to break what the jump broke and whatever else can break, and the student finds what can break by pointing in the Deployment view. The walks of the board are in [the board walk](stargazer-exercise-1-board-walk.md).
