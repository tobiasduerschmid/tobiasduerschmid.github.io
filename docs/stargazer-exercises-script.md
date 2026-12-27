# Stargazer: exercises script

This is the script of the five exercises, the endings and the closing scene, for you to edit. Change any words, save the file, and tell me. Nothing is recorded until you approve it. Once you approve it, this file replaces `docs/stargazer-missions-script.md` for exercises 1 to 5.

- The crew: astrophysicist Dr. Sophia Ko, Captain Minho Ko (her father), chief engineer Mara Chawla, pilot Malik Wright (said "MAL-ick"), and Kite, the coding agent.
- One line per spoken sentence group, as `Speaker: words`, in the order the student meets them.
- Each line is marked:
  - **(recorded, unchanged):** in the game and recorded today.
  - **(recorded, reworded):** recorded today, rewritten here.
  - **(new):** not recorded yet.
- To cut a line, delete it. To add one, write it where it belongs. To move a line, move it.
- Lines in square brackets say what the screen shows or what the student does. They are not spoken.
- For an interview, the student's question is in brackets, followed by the crew member's answer.
- Each crew member says only what they could know from their own post. Nobody tells the student what the student is about to find out: not the cause before Diagnose, not the design before Design, and not the flaw before Guard.
- Facts kept from the opening film and the last edit of the missions script:
  - A fragment hit the ship as it came out of the jump.
  - The main antenna was lost. The remaining antenna is the short-range one.
  - A damaged power line tripped a breaker.
  - Guidance caught the ship in a parking orbit, 400 km above a planet near the Prime Star, closer than the captain wanted.
  - Twenty-four people are aboard.
  - The star counts primes up to 157 and starts again at two.

## 1. Dead Air

The breaker trip has stopped both oxygen controllers, and twenty-four people are breathing reserve air behind sealed cabin doors. Yesterday's drill passed, so the crew cannot see why the spare did not take over this time. The student interviews Mara and the captain and watches the loop open on the air instrument. They find that both controllers draw power from rail A, move one of them to the other rail, and choose how ready the spare should be. Kite then starts the spare on the primary's rail "because that computer has more room". Yesterday's drill still passes, and only cutting each rail in turn catches the patch.

[Ship log, on screen: A fragment hit us as we came out of the jump. We lost the main antenna, and a damaged power line tripped a breaker. The star is wrapped in a shell of plates, and when they go dark, it dims. That is the count. We released a survey probe toward the shell. Now all 24 of us are on reserve air.]

Mara: We made it to another star. Then the cabin air stopped moving. We've got 24 people breathing reserve air. (recorded, reworded; was "Then both oxygen controllers went dark.")

[Crew interviews open. Mara is in engineering.]

Mara: Yesterday I ran the drill myself, and the spare took over. Tonight it didn't, and I need to know what was different. (recorded, reworded; was "The spare came on during yesterday's drill. I need to know what was different this time.")

[Student asks: "What went dark during the jump?"]

Mara: Rail A tripped in the jump, and rail B never flickered. When I reset A, the air came back, but I can't tell you why the spare stayed dark. (recorded, reworded; was "Both instances stopped when rail A tripped. Rail B stayed live. The other host runs on B. We could deploy a copy of the service there.")

[Student asks: "How did you test the spare yesterday?"]

Mara: I stopped the primary controller's program while everything else kept running. The spare noticed within a few ticks and took over, and the drill passed. (recorded, reworded; was "I stopped the primary process. A second process took over. We never tested what happens when their shared power supply fails.")

[Student asks: "How long do the fans keep the air moving without a command?"]

Mara: The fans coast for ten ticks after their last command, and then the air stops moving. That's how long a controller has to reach them after a rail fails. (new)

[Student asks, after the captain's answer about the deck: "Minho saw two displays go blank. What do the two controllers run on?"]

Mara: Each controller runs on a computer fed by one of the two power rails. The sensor, the fans and the watchdog sit on the reserve supply, which the jump didn't touch. (recorded, reworded; was "Both copies run on the host fed by rail A. An independent host is running on B. They run the same controller software.")

[The captain is on the cabin deck.]

Captain: Twenty-four people are breathing from the reserve. I've shut the cabin doors to keep the pressure up. (recorded, unchanged)

[Student asks: "What did you see on the cabin deck?"]

Captain: Both oxygen displays on the cabin deck went blank at the same moment, and the corridor lamps kept burning. The wiring is Mara's world, not mine. (recorded, reworded; was "Both oxygen displays went blank together. The corridor lamps were still burning. Mara can trace the circuits back to the rails.")

[Student asks: "If one rail fails again, what must still work?"]

Captain: Whichever rail fails, one oxygen controller has to keep the fans running. One controller can serve all twenty-four of us, and nobody will have time for a manual restart. (recorded, reworded; was "At least one oxygen controller must stay on when either rail fails. One can serve all 24 of us. We can't wait for a manual restart.")

[Student asks: "Running a spare costs power. What can we give up?"]

Captain: Power is tight, so whatever runs as a spare has to earn its place. Cut the lights in the observation gallery if you must, but leave the floor strips on, because that corridor is the shortest way to the infirmary. (recorded, reworded; was "Cut the lights in the observation gallery. Leave the floor strips on. That corridor is the shortest way to the infirmary.")

[Diagnose. The student predicts what the air does, runs the rail A failure, and names the part of the loop that failed and what blocks the measure. Design. The Studio's Deployment view appears.]

Kite: This is the Deployment view: each box is a computer, and every part inside a box runs on it. Find the box the spare sits in. (new)

Kite: The spare is a copy that the warm spare tactic adds, and this row says which computer it stands by on. Choose the computer you want it on. (new)

Kite: Run plays both rail cuts on your design, and the result card shows what the Studio measured. Run it now and compare the card with the air instrument. (new)

[Guard. If the spare is a warm spare:]

Kite: I started the spare on rail A, because that computer has more free capacity. I ran yesterday's drill and the spare took over. (new; names the primary's rail)

[If both controllers decide every cycle:]

Kite: I started the second controller on rail A, next to the first, because that computer has more free capacity. I ran yesterday's drill and the air kept moving. (new)

[The student names the line of their decision record that the patch breaks and chooses a check. After the right check fails:]

Kite: You caught a shared power rail. I put the spare back on rail B and cut each rail in turn, and a command reached the fans within six ticks both times. (new; the rail and the gap follow the student's design)

[The fans start turning.]

Mara: Hear that? I cut power to one controller and the fans are still turning. Your fix held. (recorded, unchanged)

Mara: There's the survey probe. Hear that pulse under the static? (recorded with "buoy"; to record again)

## 2. A New Instrument Before Dawn

The survey probe reports over the short-range antenna. Besides its optical camera it carries a heat camera that nobody has used yet. Sophia wants to know whether the plates warm up when they close, and she wants the answer before the star starts its next count, which the crew calls dawn. The analysis today is a pipeline. The student counts what adding the heat stream touches in a pipeline and in a shared repository, and finds that one change tells the two designs apart and another does not. The plates turn out to stay cold, because they are mirrors. Kite then lets the matcher read the heat camera's raw format, and the module rules check catches it.

[Check-in, before Listen. Mara asks two questions from the air repair.]

Mara: Before we wire in Sophia's camera, one thing from the air repair. Kite asked me this about the camera relay, and I want to hear your answer. (new)

Mara: And one more. When you chose how to fix the air, what kind of decision was that? (new)

[Crew interviews.]

Sophia: I've watched this star for half my life, and now I can finally measure it up close. (new)

[Student asks: "What do you want to find out?"]

Sophia: When the plates close, they dim the star. If they soak up that light, they should warm up, and a heat camera would see it. I want the answer before the star starts its next count at dawn. (new)

[Student asks: "What must stay the same?"]

Sophia: My optical report is our record of every dim since the jump. With the heat camera added, last night's replay must give exactly the same report, line for line. (new)

Mara: The probe has a heat camera next to the optical one, and I can switch it on tonight. (new)

[Student asks: "How does the heat camera connect?"]

Mara: It speaks its own raw format, nothing like the optical camera's. Something in the analysis has to turn that into readings it understands. (new)

[Student asks: "Will anything else change soon?"]

Mara: The optical camera is wearing out. I'll swap it for a new model once we're closer, so whatever we build tonight gets changed again. (new)

Captain: Sophia wants her camera, and I want tonight to go quietly. (new)

[Student asks: "What matters to you here?"]

Captain: Every change Kite makes to the analysis is a change I have to trust. The fewer finished parts we touch, the fewer ways tonight can go wrong. (new)

[Design. Kite brings back three parts of the console.]

Kite: This is the module rules check: it reads which code module may use which, layer by layer, and lists every use that skips a layer. Run it on your design now. (new)

Kite: Compare versions puts two saved versions side by side and lists every part that differs. Save your design as a version, then compare it with the design without the heat stream. (new)

Kite: This line counts what a change touches: modules edited, public contracts changed, and readers of a changed part of the store. Pick a change and read its count for your design. (new)

[After the first passing run, the match list shows no warming at any dim.]

Sophia: They stay cold. The plates don't soak up the light, they throw it back. They're mirrors. (new)

[Guard.]

Kite: I let the matcher read the heat camera's raw format directly, which skips a conversion. I replayed last night's data and the report came out identical. (new)

[After the module rules check fails:]

Kite: You caught a layer bypass. The matcher reads observations again, and the module rules check is clean. (new)

## 3. Keep Watching the Star

The mirrors throw the light somewhere, and Malik moves the ship to keep that beam in view. Guidance needs the newest reading, and Sophia's archive needs every reading. The archive drive sometimes stops for two seconds to recalibrate. Yesterday Malik's display froze for a couple of seconds and he blamed the display. The student finds that a dispatcher which waits for the archive passes the archive's stall on to guidance. Reordering the calls saves only one reading. Publishing to queues of their own keeps guidance fresh. Kite then puts in a broker that waits when a queue is full, and replaying the stall catches it.

[Check-in, before Listen. Sophia asks two questions from her instrument.]

Sophia: Before we chase the light, I keep thinking about how we counted changes to my analysis. (new)

Sophia: And one about the shortcut Kite tried with my camera. (new)

[Crew interviews.]

Malik: The mirrors are throwing light somewhere, and I want to see where it goes. (new)

[Student asks: "What do you need from the light?"]

Malik: I steer by the newest reading. If what I see is older than a fifth of a second, or nothing new arrives for a fifth of a second, I'm flying blind. (new)

[Student asks: "Has guidance ever let you down?"]

Malik: Yesterday the display froze for a couple of seconds, then jumped ahead. I thought the display was acting up. (new)

Sophia: Every reading of that beam is evidence, and I can't afford gaps. (new)

[Student asks: "What do you need from the light?"]

Sophia: I need every reading, none missing. It can reach the archive late, but within five seconds of capture, or my time stamps stop lining up. (new)

Mara: The archive computer is old, and it shows. (new)

[Student asks: "Does the archive ever stop?"]

Mara: The archive drive recalibrates now and then. It stops for about two seconds, then stores at twice the collection rate until it has caught up. (new)

[Student asks: "What can we spare on that computer?"]

Mara: Memory is tight. Any queue you add needs a size I can write on the plate. (new)

[Design. From here a reveal is one line in the coach panel.]

Kite: A connection's properties say whether the sender waits, how much it holds, and what happens when it is full. Mark each connection in your plan before you run it. (new)

Kite: The style check reads your connections and says whether they follow the style you claim. Claim a style for your design and run it. (new)

[Decide. This line waits for queue depth over time in the Studio.]

Kite: Queue depth over time shows how many readings wait in each queue at every moment of the run. Find the moment the archive's queue is fullest. (new)

[After the first passing run:]

Malik: Fresh readings the whole way through. I can see where the light goes. (new)

[Guard.]

Kite: I put a broker in front of both consumers that waits when a queue is full, so no reading is ever dropped, and I shrank the archive's queue to 16 to save memory. Every reading still reached the archive in my test. (new)

[After the stall replay fails:]

Kite: You caught a broker that waits. Each consumer has its own queue of 64 again, and guidance stayed fresh through the stall. (new)

## 4. Last Light

Both survey pods are coming back up from the planet with eight researchers and their water samples. Then rail B fails for real and takes the optical camera with it, and the archive stalls again. Before Listen, the student replays each earlier decision against what happened. A single processor now has ten ticks before the probe passes behind the shell, and the work needs eleven. The student ranks the crew's four needs and finds that the order in which the processor takes jobs saves pod air, not sampling. A buffer twice as large buys only twice the time. They decide who gets less: the voice channel, the charts, or both. Kite then publishes pod air like the others, and the style check catches it. One of three endings follows.

[Decisions called in, on screen, each with a replay. For example: "Rail B failed for real before docking. Your warm spare on rail A took over 6 ticks later, the gap you accepted in Dead Air, and the air never stopped." There is one item for each of exercises 1, 2 and 3.]

[Check-in, before Listen. Malik asks two questions.]

Malik: Before we go down to the pods, something from the stall has been on my mind. (new)

Malik: And one about the archive, now that we know it can stall. (new)

[Ship log, on screen: Both teams have their samples. Sixteen of us are aboard and eight are flying back in two pods. Rail B just failed, and the survey probe is about to pass behind the shell.]

[Crew interviews.]

Mara: Rail B is gone. One processor left. Sixteen of us aboard, eight coming through that docking collar. Everyone needs air. (recorded, unchanged)

[Student asks: "What does docking need?"]

Mara: Pod air at the collar has to act within four ticks of the report. Docking opens the hatch only when it knows pod air acted, and a message that might have arrived isn't enough. (new)

[Student asks: "How much time do we have?"]

Mara: With rail B gone, one processor does everything. Crew air takes 2 ticks, pod air 2, the voice channel 3 and the charts 4. That's eleven, and the probe slips out of sight in ten. (new)

Captain: My daughter Sophia's in the first pod. She keeps asking if I can hear her. I'd like to answer. (recorded, unchanged)

[Student asks: "What comes first?"]

Captain: Twenty-four people breathe the cabin air, and two teams are still in the pods. Crew air comes first, and nobody argues with that. (new)

[Student asks: "Who gets less tonight?"]

Captain: Someone does. I'd rather we choose who than find out afterwards. (new)

Malik: I'm talking both pods in, and they need my voice. (new)

[Student asks: "What does the voice channel need?"]

Malik: The voice channel talks the teams in. Sampled, it takes 1 tick and the words stay clear enough to steer by, and full takes 3. (new)

Sophia: Dad, can you hear me? We have the samples, and my charts are recording the whole way up. (new; she speaks from the pod over the voice channel)

[Student asks: "What do the charts need?"]

Sophia: My charts map the way from the planet to the next star. Sampled they cost 2 ticks and lose fine detail, and in full they cost 4. If you sample them, tell me, because if positions vanish without a word, I can't trust any of them. (new)

[Design.]

Kite: The Requirements view holds the crew's scenario cards side by side. Rank the four cards here before you design. (new; it appears at the start of Listen, before the ranking)

Kite: A host's scheduling decides which waiting job its processor takes next when it frees up. Choose the policy for the processor. (new)

[Guard.]

Kite: I made pod air a subscriber like the others, so docking no longer waits for its reply. I replayed the docking frame and pod air still finished at tick 4. (new)

[After the style check fails:]

Kite: You caught a lost answer. Docking calls pod air again and opens the hatch only after the reply. (new)

## Endings (after Last Light)

The ending follows what the student kept in full during docking:
- both voice and charts sampled: A Second Reading;
- the voice channel in full: First Rain;
- the charts in full: Another Blue World.

### Both sampled: A Second Reading

[Docking bay. Both pods secured.]

Mara: Both docking lights just went green. You left us three ticks. That's enough time to check the readings against the samples. (recorded, unchanged)

Captain: All 24 aboard. With three ticks to spare, we ran the scan again. It matches both samples. Liquid water on the surface. Now we need to find out what's in that air. (recorded, unchanged)

### The voice channel in full: First Rain

Mara: Both pods are in. You kept the channel open. Wait till you hear what Sophia recorded on the way up. (recorded, unchanged)

Captain: All 24 aboard. Both samples confirm liquid water. You kept the channel open, so I heard Sophia say, "Listen." That tapping on the roof of her pod was rain. (recorded, unchanged)

### The charts in full: Another Blue World

Mara: Both pods made it on coordinates alone. Come see what the probe picked up in the charts you saved. (recorded with "buoy"; to record again)

Captain: All 24 aboard. Both samples confirm liquid water. Look at the charts you saved. See that blue dot by the next star? We have a second world to explore. (recorded, unchanged)

### If all three hidden recordings were found: Two bottles

Mara: Hey. Over here. You'll want to see this. (recorded, unchanged)

Sophia: Remember those empty bottles, Dad? Here. One from the lake. One from the sea. (recorded, unchanged)

Captain: Twelve light-years. And here it is, in my hand. (recorded, unchanged)

## 5. The Builders' Machine

Back at the shell, the crew has pieced together from Sophia's scans how one plate decides. The student reads that design without a coach. They name its styles and the tactics they already know, and predict what losing a ring of plates does: the other ring keeps turning, and the one rule all plates share is one shared way to fail. Then the crew's twelve probes must open their shutters together to catch the next dim. The student writes the scenario card unaided and decides whether the ship commands each shutter live or gives every probe a plan with a version and an expiry time. The probe test is a fixed trace, and the screen says so. Kite then sends the plan without an expiry time, and cutting one probe off before the new plan reaches it catches the patch.

[Check-in, before Listen. Mara asks two questions from docking.]

Mara: Before we read the builders' machine, one thing from docking. (new)

Mara: And one more about that single processor. (new)

[Crew interviews.]

Sophia: We've worked out how one plate decides, and now I want to watch all of them do it. (new)

[Student asks: "What must the probes do?"]

Sophia: Our twelve probes sit around the shell's edge. When the next dim comes, all twelve shutters must open together, or the picture of the plates is smeared. (new)

[Student asks: "Can the plan change?"]

Sophia: Sometimes I learn at the last moment that the dim will come early. I'd want to move the time if I can. (new)

Malik: The probes are out at the edge, a long way from us. (new)

[Student asks: "How do we reach the probes?"]

Malik: The link takes a tenth of a second each way. It drops whenever the shell's edge passes between us and them. (new)

Mara: I've spent the night on the probes' clocks. (new)

[Student asks: "How do the probes keep time?"]

Mara: Each probe has its own clock. I synced them an hour ago, and they agree within ten milliseconds. (new)

Captain: I want that picture, but not at any price. (new)

[Student asks: "What worries you?"]

Captain: A shutter that opens at the wrong moment points its sensor into the full star. That's worse than missing a dim, so when in doubt, a shutter stays closed. (new)

[Diagnose: the shell's control opens, read only. All the remaining parts of the console come back at once.]

Kite: The whole console is back online. Everything you used is where you left it, and the rest is yours to explore. (new)

[Guard.]

Kite: I sent the probes the plan with a version but without an expiry time, so a probe that misses an update still has something to do. I cut the link 250 ms before the dim and all twelve opened. (new)

[After the right check fails:]

Kite: You caught a plan that never expires. Every plan now carries its expiry, and a probe that is cut off stays closed and says why. (new)

## Closing scene

[After exercise 5, on the bridge. The shell dims on the main screen.]

Sophia: Thirty-seven bursts, and the last one is 157 dims long. Written in twelves, that's one, one, one. Whoever built this counts in twelves. (new)

Malik: Twelve fingers, maybe? (new)

Mara: Look at how they run it. There's no centre: every plate carries the same rule and its own clock, and you've seen what that buys them and what it risks. (new)

Sophia: I came to ask who was counting. Nobody was. It's the rhythm of something being built. (new)

Malik: Not paradise, then. (new)

Mara: Not a hello, either. (new)

Sophia: No. It's better than both, because it's real. (new)

Captain: Then let's go and meet the builders. (new)

## Hidden recordings on the bridge

[Life Support, "Sophia's sample kit":]

Sophia: Two empty bottles. I've carried them all the way from Earth. If we find water, I want samples from two different places. (recorded, unchanged)

[Command, "Departure clearance":]

Earth Control: Stargazer, Earth Control. You're clear to leave orbit. Everyone down here is counting with you. (recorded, unchanged)

[Communications, "Open channel", recorded before departure:]

Sophia: Dad, remember teaching me to count the seconds between lightning and thunder? I wonder what a storm sounds like under another sun. (recorded, unchanged)

## Not used any more

The recorded interviews and bridge lines of the old missions 2 to 4 (The Signal, Double Echo and Last Light's old answers) stay in the game files, unreached. Two of their lines survive above, unchanged: Mara's "Rail B is gone…" and the captain's "My daughter Sophia's in the first pod…". The others are not used, because they told the student the old solutions.

## Decisions for you

1. **The heat camera:** I put it on the survey probe, beside its optical camera, and the answer it gives is that the plates stay cold because they are mirrors.
2. **"Dawn":** I used it to mean the star's next count, the time Sophia has to beat. The star has no dawn of its own.
3. **The beam in exercise 3:** the light thrown back by the mirrors forms a beam, and Malik moves the ship to keep it in view. I did not say where the beam goes.
4. **The planet and the endings:** the pods go down to the planet the ship orbits, for water samples, so the three recorded endings (liquid water, rain, a second blue world) stay unchanged. The second version of the missions script had the pods go to a plate and a foundry instead.
5. **The twelve probes:** they belong to the crew. Nobody commands the builders' shell.
6. **The closing scene:** taken from the second version of the missions script and lightly reworded. The line "Mara: No centre…" moved there from exercise 5, where it would have told the student the answer to their reading task.
7. **Kite in Guard:** his wording follows the student's own design: the rail named, the two variants for a warm spare or for two deciding controllers, and the gap in his correction.
8. **The captain's budget answer:** I gave it a first sentence that says power is tight. This makes it clearer why a spare has to earn its place.
9. **Sophia during Last Light:** she speaks from the pod over the voice channel. Her interview is the only one held during flight.
