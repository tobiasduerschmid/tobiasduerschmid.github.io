# Concert cues under pressure

The [Studio walkthrough](../SEBook/tools/architecture-studio-lesson.md) compares two executable designs for the same concert workload. The two [Studio example models](../js/architecture-studio/show-cue-examples.mjs) use one run with seed 17 and a 1,200 ms horizon. The observation window is [0, 900) ms. The arrivals are deterministic.

## Common obligations

| Request class | Offer times | Display target | Archive target |
| --- | --- | --- | --- |
| Stage cue | 0, 60, 120 ms | Display within 80 ms of offer | Record within 700 ms of offer |
| Operator note | 30, 90, 150 ms | No display requested | Record within 700 ms of offer |

The desk, display, and archive occupy separate one-lane devices. The desk has one full-duplex 1 Gbps venue link to the stage and another to the archive. Each cue or reply carries 64 bytes. It takes 0.000512 ms to serialize and 0.001 ms to propagate, for 0.001512 ms per unloaded direction. Both designs use these same illustrative link settings, 20 ms display service, 120 ms archive service, twelve waiting places per component, and continuously available hosts. The connectors add zero application-level delay.

## Two different coordination structures

In the synchronous design, the desk makes a blocking display call for each stage cue. The display output returns to the originating desk invocation, and the returned event triggers a blocking archive call. Operator notes call the archive directly. The desk emits `confirmed` after its matched archive reply. For a stage cue that reply follows the display reply as well. The desk must execute the continuation to emit its signal, so a confirmation can occur after the archive itself has finished.

In the event-oriented design, the desk publishes a cue through the named bus. The display attachment matches the stage class and the archive attachment accepts both classes. The desk emits `accepted` after the bus has scheduled dissemination. That output records local publication acceptance. Display and archive completion are measured independently. The bus models a topic match and one delivery offer, without retries, durable persistence, or ordering guarantees across subscribers.

## Measured outcomes

| Equivalent measure | Call–return | Publish–subscribe |
| --- | ---: | ---: |
| Stage cues displayed within deadline | 1 of 3 | 3 of 3 |
| Mean observed stage display response | 220.010584 ms | 20.001512 ms |
| Operator notes with an applicable display requirement | 0 of 3 | 0 of 3 |
| Cues recorded within deadline | 6 of 6 | 6 of 6 |

The first call-route display finishes at 20.001512 ms. The desk waits for the matched replies. A matched reply resumes the desk before cues already queued there, so each stage cue's archive call follows its display reply at once. The next two displays finish at 280.010584 and 540.019656 ms, 220.010584 and 420.019656 ms after their offers. The bus releases the desk at publication and sends stage cues at 0, 60, and 120 ms. Each reaches the display one link traversal later and takes 20 ms to process. Both styles send three display requests and six archive requests over the venue links. Calls also return three and six reply frames respectively. The bus sends no return frames in this model.

The second stage cue keeps the same original request ID, `stage-cues:2`, in both alternatives. The timestamps below are on each experiment clock for the offer at 60 ms.

| Milestone | Call–return | Publish–subscribe |
| --- | ---: | ---: |
| Display completed | 280.010584 ms | 80.001512 ms |
| Archive completed | 400.013608 ms | 360.001512 ms |
| Desk signal | Completed-work confirmation at 400.015120 ms | Publication accepted at 60 ms |

The walkthrough rounds timestamps and means to the nearest millisecond. The Studio tables retain additional precision. The synchronous timestamp after the actual archive output includes reply transit and desk scheduling of the continuation. The acceptance timestamp is evidence that the bus scheduled the event. Comparing these desk timestamps as the same measure would change the obligation. Keeping the archive output separate also distinguishes a still-unconfirmed observation at a finite horizon from a proven loss. The topic filter is a requirement on display applicability, independent of whether a connector actually delivers an event.

[Independent headless assertions for the traces and outcomes](../scripts/tests/architecture-studio-lesson.test.js)

## Walkthrough media

The player cuts between screens of the current Studio, captured on December 19, 2026 from a fresh build. The narration, captions, notes, and footage give the values in the tables above, rounded to the nearest millisecond: display at 280 ms, archive and desk confirmation at 400 ms, and a mean display response of 220 ms with calls; acceptance at 60 ms, display at 80 ms, archive at 360 ms, and a mean of 20 ms with the bus. The lesson source identifies each cut and the captions follow the Drama 3 speech. [Script](../_data/narrations/studio_queue.yml), [footage cues](../_data/narration_visuals/studio_queue.json), [captions](../assets/narration/studio-show-cues.vtt)

The footage has two forms, both in the light palette, which the player shows on a white frame in light and in dark mode.

- **Whole Studio views** (2160 × 1215 pixels, a 1440 × 810 browser view at 1.5 device pixels): the Menu with *Example design*, the Workloads view with the Properties of `stage-cues` (the 700 ms completion deadline, then the display milestone's 80 ms deadline), the Deployment view, the two behavior views, each design's Architecture view, each connector's attachments in Properties, and each run's Results view with its workload outcome cards. The diagram is fitted with **Fit** before each screenshot.
- **Table excerpts** (1440 × 810 pixels): crops of real Studio table rows in a 1056-pixel-wide browser view, set on a white 960 × 540 frame. Nothing else is drawn. The trace excerpts show the *First replication trace* for the original request `stage-cues:2` with *Offers and milestones only*. The latency excerpts show the caption, header, and `stage-cues · display` row of *Output milestone latency* under *All measurements*. The operator-note excerpt shows the `operator-notes · display` row of *Observed output milestones*. The comparison excerpts show the caption, header, and selected rows of *Quality attributes by version* in **Compare versions**.

For the comparison excerpts, the script adds the call–return example to the publish–subscribe project with *Add example as version*, renames the two versions `call-return` and `publish-subscribe` so that the column headers name the styles, and chooses `call-return` as the reference version. A student who adds the example without renaming sees the same values under the version names `main` and `show-cue-events`. The comparison gives on-time shares in percent (33% and 100% at the display), so the narration takes its counts (one of three, three of three) and its mean display times from each run's Results view. *Compare versions* aligns milestones by name: `confirmed` and `accepted` each read *Not in this version* in the other column, which is the distinction the narration draws between the two desk signals.

With a local SEBook preview running, this command repeats the Studio interactions in a fresh Chromium context and writes the screenshots outside the project. It checks the traced times, the outcome cards, and the comparison's column headers before it records them, so it stops if the engine's results change again. Copy the screenshots to [the footage folder](../assets/video-narration/studio-demo/) after reviewing them.

```sh
node scripts/tools/capture-architecture-studio-lesson.js http://127.0.0.1:46381 /tmp/concert-cue-shots
```

## Revision of the narration (December 2026)

The narration was revised with the other narrated lessons after the instructor asked for direct, contextual speech in full sentences, with voice directions. The numbers, units, and claims about the simulation are unchanged, because the footage shows them. The scenes, cues, and their order are unchanged.

- **Orientation.** The first cue now says what the demonstration does: it tests which style, synchronous calls or publish–subscribe, meets one workload's deadlines in Architecture Studio.
- **Reasons instead of lists.** The setup says that the archive is the slow step (120 ms against 20 ms). The call design says what a synchronous call does to the desk (it is blocked until its matched reply returns), and that operator notes call the archive directly. The call trace explains the 280 ms display time: the first stage cue's two calls and the first note's archive call keep the desk busy until 260 ms, and this holds for both engine versions. The bus trace explains the 360 ms archive time: two earlier cues occupy the archive first, at 120 ms each.
- **The confusion named.** The comparison says that it is tempting to compare the desk signals (then 60 against 780 ms) and why they measure different things. The choice now rests on the display deadline, which only the bus meets, and it gives the reason a desk might still need matched replies: the modeled bus offers each delivery once, without retries.
- **Wording.** "Offers", "show log", "event-oriented design", "accepted output follows publication", and "the measurements follow outputs for each original cue" are gone. Each deadline is said relative to the cue's arrival.
- **Voice.** Every cue has a `delivery` and at most two `phrasing` tags, with 0.7 s pauses within a scene and 0.9 s between scenes.
- **Footage.** The return to the Deployment view at the end of the shared-setup cue was removed, because the devices are now named first. The connector close-up in the call design cuts on "matched", and the desk-signal close-up in the comparison cuts on "tempting".

At that revision the 660 ms, 780 ms, and 180 ms call–return values still came from footage of an earlier engine. The next section removed that mismatch.

## Current Studio values and footage (December 19, 2026)

The engine now lets a matched reply resume the desk ahead of queued cues, so the second stage cue's archive call follows its display reply at once. The speech, visual descriptions, notes, and footage were brought in line with what the current Studio shows.

| Statement | Before | Now |
| --- | ---: | ---: |
| Second stage cue recorded with calls | 660 ms | 400 ms |
| Desk confirmation with calls | 780 ms | 400 ms (the same millisecond) |
| Mean display time with calls | 180 ms | 220 ms |
| Desk signals compared | 60 against 780 ms | 60 against 400 ms |

The arrival at 60 ms, the desk busy until 260 ms, the display at 280 ms, every publish–subscribe value, the on-time counts, and the deadlines did not change.

- **Comparison scene.** *Compare designs* no longer exists. The display cue now cuts between each run's Results view and its *Output milestone latency* row, and says "In Studio's results". The confirmation cue introduces *Compare versions* ("When Studio compares the two designs as versions") and shows its archive rows and its two desk-milestone rows. The choice cue shows the display and archive rows of that table.
- **Invitation.** A last cue, `comparison/try`, invites students to load both examples from **Menu → Example design**, run them, and follow the second stage cue in the trace. The earlier revision had removed such an invitation because the numbers did not match.
- **Capture script.** The script was rewritten for the floating workspace (the Menu, folded views, Properties, *All measurements*, versions) with the Studio test helpers.
- **Speech.** The changed cues (`call/trace`, `comparison/display`, `comparison/confirmation`, `comparison/choice`, whose pause changed, and the new `comparison/try`) were re-recorded with Drama 3; the other cues keep their takes.
