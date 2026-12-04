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

The player cuts between screens captured from an earlier version of the Studio. The narration, captions, and footage give the call–return values of the engine before a matched reply resumed the desk ahead of queued cues: archive at 660 ms, desk confirmation at 780 ms, and a mean display response of 180 ms. The tables above give the current values. Its trace and comparison close-ups preserve the original table headers and selected rows; the comparison close-ups come from the retired *Compare designs* view, which *Compare versions* has replaced, so the capture script no longer records them. The lesson source identifies each cut and the captions follow the Drama 3 speech. [Script](../_data/narrations/studio_queue.yml), [footage cues](../_data/narration_visuals/studio_queue.json), [captions](../assets/narration/studio-show-cues.vtt)

With the local SEBook preview running, this command repeats the Studio interactions in a fresh Chromium context and writes the resulting screenshots outside the project.

```sh
node scripts/tools/capture-architecture-studio-lesson.js http://127.0.0.1:46381 /tmp/concert-cue-shots
```
