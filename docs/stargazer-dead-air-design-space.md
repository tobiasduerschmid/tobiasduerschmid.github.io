# Dead Air: the measured design space

This document records what Architecture Studio's simulator shows for the designs that phase 3 of exercise 1 opens up (design section 25 in [the exercises design](superpowers/specs/2026-12-20-stargazer-exercises-design.md)). Every number comes from a Studio run. Nothing here is computed beside the simulator. The model and the drills are in [`dead-air-board-design.mjs`](../js/voidbound/exercises/dead-air-board-design.mjs) and [`dead-air-board-measure.mjs`](../js/voidbound/exercises/dead-air-board-measure.mjs). [`stargazer-dead-air-board.test.js`](../scripts/tests/stargazer-dead-air-board.test.js) pins the key numbers, so a change to the simulator that moves a row fails a test.

## The model

One tick is one simulated millisecond. A sensor reading starts a cycle every 2 ticks. The controller works on the reading for 1 tick and commands the fans. The fans coast for 10 ticks after their last command.

- **Reserve computer** (always up): the air sensor, the cabin air and the fans.
- **Rail A and rail B computers**: one processing lane each, drawing 1 W idle and 4 W more while working.
- **Controllers**: a primary and a spare, each taking 2 ticks to start.
  - With a **warm spare**, the spare is a replica that the tactic *Replicate and distribute* adds with `standby: true`. It takes over when the watchdog suspects the primary.
  - With **both deciding**, two controllers each get every reading and command the fans every cycle.
- **Watchdog**: a heartbeat watchdog, with a heartbeat every tick, *Restart the component* on failure, and a timeout of 2 to 8 ticks. The Studio requires the timeout to be longer than the interval. A watchdog is a component like any other, so it can run on any host: rail A, rail B or the reserve computer. It does not have to run beside what it watches or beside the spare.
- **Data bus**: three explicit links, each as fast as the Studio's LAN (0.2 ms, 1000 Mbps):
  - `reserveA` joins the reserve computer and rail A;
  - `reserveB` joins the reserve computer and rail B;
  - `railLink` joins the two rail computers.

  Readings and commands take the direct link between the reserve computer and a controller's rail. A heartbeat between the two rail computers takes `railLink`. With these links, the as-found run matches the Studio's implicit local network: 4 W, and a longest gap of 2 ticks with no drill.
- **As found** (`asFound()`): the primary, the warm spare and the watchdog all run on rail A, and rail B runs nothing. The timeout is 4.

### Drills

Each drill strikes at tick 10, and a run lasts 60 ticks.

| Drill | What the run changes | Physically |
| --- | --- | --- |
| Program stops | The primary has a *crash at a set time* from 10 to 30. Its host stays up. | The primary's software dies. This was yesterday's drill. |
| Rail A fails / Rail B fails | A host outage from 10 to 30 on that rail. | The rail loses power. Everything on its computer goes down. |
| Late heartbeats | An outage of `railLink` from 10 to 14 (4 ticks). Messages that reach the link wait and cross when it is back. Nothing is lost. | The data link between the two rail computers stalls or is congested. Heartbeats from one rail computer to a watchdog on the other arrive late. The primary keeps working. |
| Rail A–reserve stall | The same 4-tick stall on `reserveA`. | The cable from rail A's computer to the reserve stalls. This delays rail A's readings and commands as well as its heartbeats to a watchdog on the reserve computer. |
| Watchdog stops | The watchdog has a *crash at a set time* from 10 to 30. Its host stays up. | The watchdog's software dies while the primary works. |
| Just after a jump, rail A fails / rail B fails (`after-jump-rail-a`, `after-jump-rail-b`) | Late heartbeats, then that rail is down from 20 to 40. | Two faults: this drill shows what a wrong suspicion leaves behind. |
| Just after a jump, the program stops (`after-jump-program-stop`) | Late heartbeats and the primary's crash in the same run. | |

Late heartbeats can only come from the network. A heartbeat routine sends without processing time and without the queue, so a busy controller never sends a late heartbeat. A stall therefore reaches a watchdog only when the watchdog runs on a different computer from the controller it watches.

### What is measured

- **Longest time without a command**: the Studio's *longest gap* between completions of the fans' command observation. The Studio keeps only the first 300 trace events, so the measure uses this result instead of the trace. A run must end with a controller serving, and the measure checks this.
- **A second controller commanding while the first still runs**: the first tick at which both controllers serve, from the availability timeline (`2nd@t` in the table). The Studio's *duplicates* count on the command observation confirms it.
- **Wrong suspicions, takeovers and missed takeovers**: from the Watchdogs and Warm spares results.
- **Power**: the energy of the two rail computers in a run with no drill, divided by its length. Mara's 5 W is compared with this number.

### What a wrong suspicion does

With a **warm spare**, the Studio switches over cleanly: a suspected primary that is still serving goes off duty and stops at once, and its job in progress is aborted. The spare serves after its 2-tick startup. The fans miss two cycles: **6 ticks without a command**, every time. Results show *Wrong suspicions 1* in the Watchdogs table, *Takeovers 1* in Warm spares, and a *Takeover* mark on the availability timeline. The roles stay swapped. **Two controllers never command at once**: across all 84 warm-spare designs and every drill, no run has both serving at the same moment.

With **both deciding**, the watchdog restarts the controller it suspects. This counts as an *unnecessary restart*. The other controller goes on commanding, so the fans see nothing (2 ticks). There is one exception: when both controllers run on one rail and the watchdog is on the other, the stall makes the watchdog suspect both. It restarts both, and the fans wait 6 ticks.

## The table

The table lists all 84 designs with the primary on rail A. The 84 designs with the primary on rail B mirror them exactly, with rails A and B swapped (this was checked). Each cell gives the longest time without a command in ticks, then:

- `T`n: takeovers;
- `M`n: missed takeovers;
- `W`n: wrong suspicions;
- `2nd@t`: a second controller commanding while the first runs, from tick t.

*W* is the rail computers' power with no drill. The last column applies the captain's and Mara's criteria: at most 10 ticks under each of the four drills Program stops, Rail A, Rail B and Late heartbeats, and at most 5 W.

| Primary | Spare | Watchdog | Readiness | Timeout | W | Program stops | Rail A fails | Rail B fails | Late heartbeats | Rail A–reserve stall | Meets 10 ticks and 5 W |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | A | A | warm spare | 2 | 4 | 6 T1 | 24 | 2 | 2 | 6 | no |
| A | A | A | warm spare | 3 | 4 | 6 T1 | 24 | 2 | 2 | 6 | no |
| A | A | A | warm spare | 4 | 4 | 8 T1 | 24 | 2 | 2 | 6 | no |
| A | A | A | warm spare | 5 | 4 | 8 T1 | 24 | 2 | 2 | 6 | no |
| A | A | A | warm spare | 6 | 4 | 10 T1 | 24 | 2 | 2 | 6 | no |
| A | A | A | warm spare | 7 | 4 | 10 T1 | 24 | 2 | 2 | 6 | no |
| A | A | A | warm spare | 8 | 4 | 12 T1 | 24 | 2 | 2 | 6 | no |
| A | A | A | both decide | 2 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | A | A | both decide | 3 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | A | A | both decide | 4 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | A | A | both decide | 5 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | A | A | both decide | 6 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | A | A | both decide | 7 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | A | A | both decide | 8 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | A | B | warm spare | 2 | 4 | 6 T1 | 26 T1 M1 | 2 | 6 T1 W1 | 6 | no |
| A | A | B | warm spare | 3 | 4 | 8 T1 | 24 M1 | 2 | 6 T1 W1 | 6 | no |
| A | A | B | warm spare | 4 | 4 | 8 T1 | 26 T1 M1 | 2 | 6 T1 W1 | 6 | no |
| A | A | B | warm spare | 5 | 4 | 10 T1 | 24 M1 | 2 | 2 | 6 | no |
| A | A | B | warm spare | 6 | 4 | 10 T1 | 26 T1 M1 | 2 | 2 | 6 | no |
| A | A | B | warm spare | 7 | 4 | 12 T1 | 24 M1 | 2 | 2 | 6 | no |
| A | A | B | warm spare | 8 | 4 | 12 T1 | 24 M1 | 2 | 2 | 6 | no |
| A | A | B | both decide | 2 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 6 W2 2nd@0 | 6 2nd@0 | no |
| A | A | B | both decide | 3 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 4 W2 2nd@0 | 6 2nd@0 | no |
| A | A | B | both decide | 4 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 6 W2 2nd@0 | 6 2nd@0 | no |
| A | A | B | both decide | 5 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | A | B | both decide | 6 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | A | B | both decide | 7 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | A | B | both decide | 8 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | A | reserve | warm spare | 2 | 4 | 6 T1 | 26 T1 M1 | 2 | 2 | 6.01 T1 W1 | no |
| A | A | reserve | warm spare | 3 | 4 | 8 T1 | 24 M1 | 2 | 2 | 8 T1 W1 | no |
| A | A | reserve | warm spare | 4 | 4 | 8 T1 | 26 T1 M1 | 2 | 2 | 8 T1 W1 | no |
| A | A | reserve | warm spare | 5 | 4 | 10 T1 | 24 M1 | 2 | 2 | 6 | no |
| A | A | reserve | warm spare | 6 | 4 | 10 T1 | 26 T1 M1 | 2 | 2 | 6 | no |
| A | A | reserve | warm spare | 7 | 4 | 12 T1 | 24 M1 | 2 | 2 | 6 | no |
| A | A | reserve | warm spare | 8 | 4 | 12 T1 | 24 M1 | 2 | 2 | 6 | no |
| A | A | reserve | both decide | 2 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 W2 2nd@0 | no |
| A | A | reserve | both decide | 3 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 W2 2nd@0 | no |
| A | A | reserve | both decide | 4 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 8 W2 2nd@0 | no |
| A | A | reserve | both decide | 5 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | A | reserve | both decide | 6 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | A | reserve | both decide | 7 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | A | reserve | both decide | 8 | 5.99 | 2.01 2nd@0 | 24 2nd@0 | 2 2nd@0 | 2 2nd@0 | 6 2nd@0 | no |
| A | B | A | warm spare | 2 | 4 | 6 T1 | 24 | 2 | 2 | 6 | no |
| A | B | A | warm spare | 3 | 4 | 6 T1 | 24 | 2 | 2 | 6 | no |
| A | B | A | warm spare | 4 | 4 | 8 T1 | 24 | 2 | 2 | 6 | no |
| A | B | A | warm spare | 5 | 4 | 8 T1 | 24 | 2 | 2 | 6 | no |
| A | B | A | warm spare | 6 | 4 | 10 T1 | 24 | 2 | 2 | 6 | no |
| A | B | A | warm spare | 7 | 4 | 10 T1 | 24 | 2 | 2 | 6 | no |
| A | B | A | warm spare | 8 | 4 | 12 T1 | 24 | 2 | 2 | 6 | no |
| A | B | A | both decide | 2 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 W1 2nd@0 | 2 2nd@0 | no |
| A | B | A | both decide | 3 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 W1 2nd@0 | 2 2nd@0 | no |
| A | B | A | both decide | 4 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 W1 2nd@0 | 2 2nd@0 | no |
| A | B | A | both decide | 5 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | no |
| A | B | A | both decide | 6 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | no |
| A | B | A | both decide | 7 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | no |
| A | B | A | both decide | 8 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | no |
| A | B | B | warm spare | 2 | 4 | 6 T1 | 6 T1 | 2 | 6 T1 W1 | 6 | **yes** |
| A | B | B | warm spare | 3 | 4 | 8 T1 | 8 T1 | 2 | 6 T1 W1 | 6 | **yes** |
| A | B | B | warm spare | 4 | 4 | 8 T1 | 8 T1 | 2 | 6 T1 W1 | 6 | **yes** |
| A | B | B | warm spare | 5 | 4 | 10 T1 | 10 T1 | 2 | 2 | 6 | **yes** |
| A | B | B | warm spare | 6 | 4 | 10 T1 | 10 T1 | 2 | 2 | 6 | **yes** |
| A | B | B | warm spare | 7 | 4 | 12 T1 | 12 T1 | 2 | 2 | 6 | no |
| A | B | B | warm spare | 8 | 4 | 12 T1 | 12 T1 | 2 | 2 | 6 | no |
| A | B | B | both decide | 2 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 W1 2nd@0 | 2 2nd@0 | no |
| A | B | B | both decide | 3 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 W1 2nd@0 | 2 2nd@0 | no |
| A | B | B | both decide | 4 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 W1 2nd@0 | 2 2nd@0 | no |
| A | B | B | both decide | 5 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | no |
| A | B | B | both decide | 6 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | no |
| A | B | B | both decide | 7 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | no |
| A | B | B | both decide | 8 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | no |
| A | B | reserve | warm spare | 2 | 4 | 6 T1 | 6 T1 | 2 | 2 | 6 T1 W1 | **yes** |
| A | B | reserve | warm spare | 3 | 4 | 8 T1 | 8 T1 | 2 | 2 | 8 T1 W1 | **yes** |
| A | B | reserve | warm spare | 4 | 4 | 8 T1 | 8 T1 | 2 | 2 | 8 T1 W1 | **yes** |
| A | B | reserve | warm spare | 5 | 4 | 10 T1 | 10 T1 | 2 | 2 | 6 | **yes** |
| A | B | reserve | warm spare | 6 | 4 | 10 T1 | 10 T1 | 2 | 2 | 6 | **yes** |
| A | B | reserve | warm spare | 7 | 4 | 12 T1 | 12 T1 | 2 | 2 | 6 | no |
| A | B | reserve | warm spare | 8 | 4 | 12 T1 | 12 T1 | 2 | 2 | 6 | no |
| A | B | reserve | both decide | 2 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 W1 2nd@0 | no |
| A | B | reserve | both decide | 3 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 W1 2nd@0 | no |
| A | B | reserve | both decide | 4 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 W1 2nd@0 | no |
| A | B | reserve | both decide | 5 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | no |
| A | B | reserve | both decide | 6 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | no |
| A | B | reserve | both decide | 7 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | no |
| A | B | reserve | both decide | 8 | 6 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | 2 2nd@0 | no |

## Answers

### Does the watchdog's placement matter?

Yes. A watchdog that loses power with the primary never wakes the spare.

- **Watchdog on the primary's rail, spare on the other rail** (A, B, A): when rail A fails, the fans wait **24 ticks** with **no takeover**, for every timeout. The spare stands by on a live computer, but nothing suspects the primary. The commands come back only when rail A returns at tick 30 and the primary has started again. These are the same 24 ticks as the system as found (A, A, A).
- **Watchdog on the spare's rail** (A, B, B), or on the reserve computer (A, B, reserve): when rail A fails, the spare takes over (`T1`) after **6 to 12 ticks**, depending on the timeout. At timeout 4 the wait is 8 ticks.
- **Both controllers on one rail, watchdog elsewhere** (A, A, B; A, A, reserve): the watchdog suspects the primary, but no spare stands by on a live computer. The run records a missed takeover (`M1`), and the fans wait 24 to 26 ticks.

So phase 3's step 2 holds as written. A first fix that moves only the spare (A, B, A) passes Program stops, Rail B and Late heartbeats, and still fails Rail A with exactly last night's 24 ticks.

The Studio has no rule that ties a watchdog to the component it watches or to the spare. A new watchdog added from a component starts on that component's host, and Deployment moves it like any other part. One design decision is open: the reserve computer is also a place for the watchdog, and there the late-heartbeats drill cannot reach it (see the next question). If the exercise lets the watchdog go only on a rail, the lesson of the next question stays sharp.

### With late heartbeats, which timeouts give a wrong suspicion, and what can a student see?

A stall of *s* ticks on the link between the rail computers is a wrong suspicion exactly when the timeout is at most *s*. This was measured for every timeout from 2 to 8 and every stall from 1 to 10 ticks, with the watchdog on the spare's rail. With the drill's 4-tick stall, timeouts 2, 3 and 4 give one wrong suspicion each. Timeouts 5 to 8 give none.

What a student can see when it happens:

- A *Takeover* mark on the availability timeline.
- *Wrong suspicions 1* and *Takeovers 1* in the results.
- The fans waiting **6 ticks** instead of 2 (rows A, B, B, timeouts 2 to 4).
- The spare commanding from rail B afterwards, with the primary standing by. The roles stay swapped.

No second controller ever commands at the same time.

**6 ticks is inside the captain's 10.** On the student's own criterion gauge, a timeout that is too short does not fail. It shows up only as a wrong suspicion and a needless switchover. Two measured ways make the cost of a too-short timeout fail a criterion:

1. **Late heartbeats, then rail B fails** (rows A, B, B):
   - At timeouts 2 to 4, the needless takeover puts the controller on duty on rail B, the same computer as the watchdog. Rail B then fails, nothing wakes the primary that stands by on rail A, and the fans wait **24 ticks**.
   - At timeouts 5 and 6 there is no wrong suspicion. Rail B takes down only the spare, which is standing by, and the fans wait **2 ticks**.
   - With the watchdog on the reserve computer, the result is 2 ticks at every timeout.

   With this drill added (and its mirror, rail A failing, for designs whose primary is on rail B), the designs that meet both criteria are only A, B, B and B, A, A at **timeout 5 or 6**: 4 designs, or 14 if the watchdog may also go on the reserve computer.
2. **A spare that starts slowly**: with a 6-tick startup, the needless takeover alone costs 10 ticks. With an 8-tick startup it costs 12. But a slower start lengthens every takeover too. At startup 6, rail A at timeout 2 already takes 10 ticks, so this way shrinks the space to almost nothing. It is not recommended.

A **stall on the link between rail A and the reserve computer** reaches a watchdog on the reserve computer. At timeouts 2 to 4 it causes a wrong suspicion, and the fans wait 6 to 8 ticks. But the same stall delays the primary's commands, so the fans wait **6 ticks with or without a wrong suspicion**. The student cannot tell the two cases apart from the gauge.

### Is there a design that meets at most 10 ticks under each drill and at most 5 W?

Yes: **20 of the 168 designs** meet both. They are exactly the designs with:

- a warm spare (4 W);
- the controllers on different rails;
- the watchdog not on the primary's rail (on the spare's rail, or on the reserve computer);
- a timeout from 2 to 6.

That gives 2 orientations × 2 watchdog places × 5 timeouts. Every one of them waits 6 to 10 ticks after a rail or program fault. At timeouts 2 to 4 with the watchdog on the spare's rail, each also shows a wrong suspicion under late heartbeats, still within 10 ticks.

The near-misses, and why each fails:

| Near-miss | What fails |
| --- | --- |
| Timeout 7 or 8, otherwise a meeting design | Program stops and Rail A take **12 ticks**: the watchdog waits too long. |
| Watchdog on the primary's rail (A, B, A) | Rail A takes **24 ticks**, with no takeover. |
| Both controllers on one rail (A, A, any) | That rail takes **24 to 26 ticks**. |
| Both deciding, controllers on different rails | **2 ticks** under every drill, but **6 W**: Mara's limit breaks. |
| Both deciding on one rail | 5.99 W, and that rail still takes 24 ticks. |

### What does a much stricter wait cost? Is 4 ticks impossible within 5 W?

Yes, 4 ticks is impossible within 5 W. The shortest wait any warm spare achieves after a rail or program fault is **6 ticks**, at timeout 2. The detection takes at least the timeout, which the Studio requires to be longer than the 1-tick interval, so at least 2 ticks. The spare then needs 2 ticks to start, and the next cycle comes after that.

| Wait limit (ticks) | Designs within 5 W | Designs at any power |
| --- | --- | --- |
| 2 to 5 | 0 | 42 (all both deciding, 6 W) |
| 6 or 7 | 4 (timeout 2) | 46 |
| 8 or 9 | 12 | 54 |
| 10 or 11 | 20 | 62 |
| 12 | 28 | 70 |

The captain's stretch goal of 4 ticks costs **2 W over Mara's limit**: only two deciding controllers on different rails reach it (2 ticks, 6 W).

### Does anything else vary in an instructive way that the design has not used?

- **The sensor's host.** With the sensor on a rail computer, the sensor is a second single point of failure. With the sensor on rail A, rail A failing gives **22 ticks** whatever the controllers do. With the sensor on rail B, rail B failing gives 22 ticks. Measured on A, B, B at timeout 4. A short extension: "what else does the loop need from rail A?"
- **Capacity of the rail B computer when another job runs there.** A periodic job on rail B was measured at 0 %, 25 %, 50 % and 75 % of its lane (A, B, B, timeout 4):
  - With a warm spare, the longest wait stays the same (8 ticks for Rail A).
  - With both deciding, it grows to **3 ticks** with a 2-tick job every 4 ticks (50 %) and to **6 ticks** at 75 %. A 1-tick job every 2 ticks, also 50 %, leaves it at 2.
  - The rails' power rises with the job's work: from 4 W to 5–7 W for a warm spare, and from 6 W to 7–8 W for both deciding.

  This is not instructive for the warm-spare lesson. It raises a question of scope instead: does a foreign job's power count against Mara's 5 W?
- **A queue between sensor and controller.** Not measured. The tactic *Replicate and distribute* needs the warm spare's ingress to be a plain connection, and it refuses a component fed by a named connector, such as a message queue. So the Studio cannot put a queue in front of a primary that has a warm spare.
- **A cold spare.** Not expressible. The Studio says so itself: a cold spare is "not expressible; a warm spare with a long startup time comes closest". The closest form does not save power. A warm spare standing by already draws only its computer's 1 W idle, and a longer startup changes no watt. At startup 4, the wait after Rail A grows to 8, 10 and 12 ticks at timeouts 2, 4 and 6, and the rails still draw 4 W. The trade a cold spare would teach, less power for a slower takeover, cannot be shown.

### Which of section 25's phase 3 considerations does the simulator support?

| Step | Verdict | Measured |
| --- | --- | --- |
| 2. The watchdog lost power with the primary | **Real, as written.** | A, B, A: Rail A takes 24 ticks with no takeover. Moving the watchdog to rail B (or to the reserve computer) gives 8 ticks with a takeover. The Studio lets the student move the watchdog in Deployment. |
| 3. Too long lets the air stop | **Real, as written.** | At timeouts 7 and 8, Program stops and Rail A take 12 ticks, over the 10-tick coast. The boundary is timeout 6. |
| 3. Too short wakes the spare while the primary runs | **Partly real; needs a different drill or wording.** | The wrong suspicion and the needless takeover are real and visible at timeout ≤ 4 with the 4-tick stall. But the cost is a 6-tick wait, inside the captain's 10, and the Studio never lets two controllers command at once. The suspected primary stops before the spare serves. Wording such as "two controllers fight over the fans" is not real. |
| 4. Both deciding meets the captain's criterion and breaks Mara's limit | **Real, as written.** | 2 ticks under every drill; 6 W against 5 W. |
| 5. A much shorter wait cannot be met within 5 W | **Real, as written.** | The best warm spare waits 6 ticks. Only both deciding (6 W) gets below that. |

**Proposed nearest real thing for "too short".** Keep the late-heartbeats drill as phase 3 step 3's stimulus, and judge it by one of these:

- **The two-fault drill "late heartbeats, then rail B fails"**, measured as above. A timeout of 4 or less turns a harmless stall into **24 ticks** of dead air, because the needless swap left the controller on duty on the watchdog's computer. Timeouts 5 and 6 give 2 ticks.
- **Or a third gauge the Studio counts directly, "no takeover while the primary runs"** (wrong suspicions = 0). It fails at timeout ≤ 4 and passes at 5 to 8.

Either gives the student a window of **timeout 5 or 6**: one side is the stall (≥ 5), the other is the coast (≤ 6). For the window to be honest, the watchdog must stay on a rail computer, because the reserve computer hears no heartbeat across `railLink`. Kite's line could be: "The spare took over although nothing was wrong, and now the watchdog sits on the rail of the controller on duty."

## The drills a criterion runs (2026-12-22)

A student's criterion is conditions × failures. `CRITERION_DRILLS` in the measuring module names the drill for every pair, so the table has no hole and a criterion runs every pair it holds; the two combined drills that used to be built in the phases module (one by mirroring the design's rails) are now drills of their own, run on the design as it is.

- **Just after a jump, rail A fails** measures exactly as the mirrored design under *just after a jump, rail B fails*, for all 168 designs. Pinned: B, A, A at timeout 4 gives 24 ticks, at 5 gives 2; A, B, B at timeout 4 gives 6 (the wrong takeover leaves the primary standing by on rail A, and rail A then costs only a switchover).
- **The watchdog stops** costs nothing: 2 ticks in every one of the 168 designs, on a calm ship and just after a jump. Nothing needs waking while the primary works. *Just after a jump, the watchdog stops* is still a drill of its own (`after-jump-watchdog-stop`: the stall and the watchdog's crash in the same run), so a criterion with both conditions runs it in each and shows a needle for each. A stopped watchdog cannot suspect the stalled primary: A, B, B at timeout 2 gives one wrong suspicion and a takeover under the stall alone, and none, at 2 ticks, with the watchdog stopped too.
- **Just after a jump, the program stops** differs from the calm drill in 12 designs: both deciding, a timeout of 4 or less, and the watchdog on a rail computer (4 to 6 ticks instead of 2, from an unnecessary restart during the stall). It is kept as a drill, though it never changes a verdict at a limit of 10.
- **The reserve computer's power** is not a drill. The sensor, the cabin air and the fans run on it, so no design survives its loss. A student who adds it hears Mara say why, and the criterion carries it as an assumption ("the reserve computer has power").
