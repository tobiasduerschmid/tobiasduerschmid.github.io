# Stargazer · Instructor guide

For years, a star twelve light-years from Earth has dimmed in groups that count the prime numbers. Crews on the Moon built the Stargazer to find out who is counting. Captain Minho Ko and his daughter, astrophysicist Dr. Sophia Ko, lead its 24 crew members. At the star they find something vast opening and closing in front of it, nobody answering, and a world below them with clouds. Could there be liquid water beneath them?

Students play the ship’s software architect. After the first jump damages power and communications, they must restore life support, decode the survey buoy’s signal, launch two teams and guide them back with samples.

By the end, each pair should be able to defend an architecture decision with a crew quote, a measurable requirement, a test that distinguishes two designs and a remaining risk.

## Start a session

Extract the whole classroom ZIP on each computer. Keep the extracted folder together. Before class, check that each computer has a recent browser and either Python 3.8 or newer or Node.js 18 or newer. The game needs no additional packages.

Open a terminal in the extracted `Voidbound` folder and run one command.

| Computer | With Python | With Node.js |
| --- | --- | --- |
| Windows | `py -3 Launch.py` | `node Launch.cjs` |
| macOS or Linux | `python3 Launch.py` | `node Launch.cjs` |

If the browser stays closed, paste the address printed in the terminal into your browser. Each launcher serves this computer only and picks a fresh local address. Leave the terminal open while playing. Press Ctrl+C there when the class has finished exporting its work. See `README.txt` for troubleshooting.

**Opening** — Choose **Play intro** for spoken dialogue and captions. Use **Pause dialogue** when the fans stop. Ask students what the crew knows about the planet and why the survey has to wait. Choose **Read silently** for self-paced scenes or **Skip intro** to go straight to the bridge. **Reduce motion** keeps the dialogue and captions. On the bridge, **Automatic crew voices** and **Background music** work independently.

## Run a 45-minute class

Allow five minutes for setup and the opening, eight per mission and eight for discussion and export. One student interviews and edits while the other predicts failures. Swap after mission two. The readings change with story events. There is no real-time countdown, and students can retry freely.

### Demonstrate Dead Air

1. Choose **Interview crew**. Ask Mara “What went dark during the jump?” and select **Pin quote**. The notebook opens up and a lead points to Captain Minho Ko. Follow the lead with Minho, ask “If one rail fails again, what must still work?” and pin his answer. **All questions** opens the full interview early.
2. Ask the pair to predict which controller will answer if power rail A goes down. They can type their prediction in **Quick notes**. Choose **Open Architecture Studio**. The main controller is on rail A. Choose **Backup on rail A**, then **Backup on rail B**. Quick setup simulates both power cuts each time. Which cut distinguishes the designs?
3. Choose **Record decision**. The game supplies a decision and a rejected alternative for this first repair. Students can edit both. Ask them to describe one remaining risk for the crew under **Tradeoffs and risks**, then **Send to Kite**.
4. Under **Review Kite’s patch**, try cutting rail B first. Why does this test pass even when both controllers share rail A? Cut rail A to expose the shortcut. Choose **Ask Kite to fix and retest**, compare the results and **Deploy**. The main bridge button resumes unfinished work in this session.

### Hand over more control

In **The Signal**, students choose how the archive receives requests. Then the scheduling controls appear. Compare each finish time with its deadline. From here on, students explain a rejected alternative as well as a risk. **Double Echo** and **Last Light** let the pair make several changes before pressing **Run simulation**. Any change requires a new test.

**Open full editor** carries the current choices into Architecture Studio. For example, in Dead Air, open **Deployment**, select `backup`, change **Assigned host** to `RailB`, choose **Save properties** and **Run simulation**. On a narrow screen choose **Show editor** first. **Quick setup** in the mission brief returns to the last quick setup. It asks before discarding changes made in the full editor.

For spoken interviews, enable **Read dialogue aloud** and choose a voice under **Your voice**. On phones, open **Sound and voice** to find the controls.

## Ask Lyra in the Ship library

Open **Ship library** on the bridge or during a repair. In the full editor, open **Mission brief** to find it. Closing the library returns to the same work. Lyra is the Stargazer’s teaching computer. Kite writes the patch.

For a two-minute exercise, ask “What’s the difference between a style and a tactic?” Choose **Apply to Dead Air**. Have one student trace the client’s request and the other predict which reply a power cut would interrupt. Open **Fault isolation** and select **Try a drill**. Change the replica’s placement, cut each rail and explain which observation changed the prediction.

**Mission hint** responds to the current investigation, test result, decision or patch review. **Related terms** explores individual concepts. **Quiz me** gives a new situation outside the repair. Ask students to explain their reasoning before choosing. After a miss, Lyra explains what the prediction overlooked and lets them try again. Checks and drills are optional. The ship log records each successful check once.

Try these questions during the other missions.

- **The Signal** — “How does a queue differ from publish-subscribe?” Then ask what changes when the coordinator stops waiting.
- **Double Echo** — “What does idempotent mean?” Follow with “Show me an example.” Which two messages look alike but represent separate orders?
- **Last Light** — “How does load shedding differ from graceful degradation?” What service must the crew still receive?

Typed questions and suggested prompts use a built-in set of lessons that works offline. Lyra does not evaluate free-form design justifications. Students can choose **Read replies aloud** if a local English voice is available. **Speak question** uses optional browser dictation. The browser may send audio to its recognition service. For a fully offline session, type or choose a prompt. Dictated questions can be edited before pressing **Ask**.

## Mission key · Spoilers

Select **Practice this mission** in the **Ship log** or the full editor’s mission brief. These optional drills leave the mission design unchanged. Completing all four unlocks a message from Mara.

| Mission and drill | A passing design and its evidence | Test that catches Kite’s shortcut |
| --- | --- | --- |
| **Dead Air** · Trip the breakers | Put the replica on B. Trip each rail separately. Independent hosts keep a controller reachable after either cut. Compare failover with two active replicas. The second reply is safe for a reading, but costs extra work. | Cut rail A. |
| **The Signal** · Beat the beacon | In the drill, queue the archive and select **Beacon first**, then **Crew air first**. In Studio, **Asynchronous queue** with **Earliest deadline first** finishes air, beacon and archive at ticks 2, 5 and 9, due by 3, 6 and 10. | Does crew air finish by tick 3? |
| **Double Echo** · Catch the echo | Deliver 41, 42, 41. A hangar receiver that remembers every request number this flight launches 1, 1, 0 pods. Keeping only the last number permits a third launch. | Does the retry launch zero pods? |
| **Last Light** · Ten ticks to dock | Rail B fails. The first design must still supply air to the 16 aboard and the eight returning. Finish crew air and pod air by tick 4, send coordinates by tick 7 and save the buoy’s route by tick 10. Keeping voice and full charts takes 11 ticks. Shorten either service for 9 ticks or both for 7. | Is pod air ready by tick 4? |

**Lost recordings** — After pinning the first quote, return to the bridge. Choose **Recover recording** at Command and Communications during Dead Air, then at Life Support during The Signal. Recover all three before the final deployment to see Sophia show Minho the two sample bottles at the hatch.

## Debrief and collect work

**What did we test?** Students edit real Architecture Studio models. The mission tests use the original crew workload and deadlines. Kite is scripted. Students can compare generated Python, while the tests exercise the models. Ask how they would measure failover delay or detect a bug shared by both replicas.

**Save before reloading or closing.** After the first deployment, choose **Download Studio project** in **Ship log** or **Debrief**. Open `wanderer.arch` in Architecture Studio to inspect one version per deployed mission with quotes, notes, decisions and test evidence. The file cannot resume the voyage. Unfinished work, library conversations and progress stay in the current page. Print the log to retain passed checks, drill results and recovered messages. The log leaves out private questions.

**Compare endings.** Export first, then choose **Replay docking** in **Debrief** to redo mission four. In every ending all 24 return and the two samples confirm liquid water. What else would the crew need to know before calling the planet habitable? Ask students to connect each outcome to a scheduling decision.

- **A Second Reading** — With coordinates and the route alone, the team has three ticks left to repeat the scan.
- **First Rain** — Keeping voice contact lets Minho hear rain on Sophia’s pod.
- **Another Blue World** — Saving the full charts reveals a second planet worth exploring.

**Assessment.** Award one point per mission for each of four items — a quote tied to a measurable requirement, an explained design change, a test that distinguishes an alternative, and a risk with a follow-up experiment. Score out of 16. Have pairs exchange logs to review the reasoning.
