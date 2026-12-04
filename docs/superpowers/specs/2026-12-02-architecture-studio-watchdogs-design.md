# Architecture Studio: watchdogs with Ping/echo and Heartbeat

Design for making the course's two fault-detection tactics executable in Architecture Studio. Written 2026-12-02. It builds on the usability redesign of 2026-12-01 ([design](2026-12-01-architecture-studio-usability-design.md)) and keeps its connector model: a connector type is a pipeline of the six elements Join, Buffer, Distribute, Transfer, Deliver and Reply.

## What a student meets today

- The tactic catalog lists **Ping/echo**, **Heartbeat** and **Monitor** as "Not expressible", with the reason "Hosts fail and repair by their rates; no component observes another."
- Only hosts fail. A host goes down after an exponential time with the mean the student entered, and comes back by itself after an exponential repair time the student also entered. Mean time to repair is therefore an input. Nothing in a design can shorten or lengthen it.
- A component has no life cycle of its own. It serves whenever its host is up.
- Inside a component nothing starts by itself. A timer is only set by a handler that a request triggered.

So a student cannot model who watches whom, cannot see how long a failure stays hidden, and cannot weigh faster detection against the load that monitoring adds. These are the points of the course's chapter on availability tactics (`SEBook/architectural_tactics.md`).

## Goals

1. A student adds a watchdog and connects it to components in a few actions. The ports and behavior that monitoring needs appear without manual steps.
2. Ping/echo and Heartbeat are connectors in the catalog, built from the existing connector elements. A student can open one and read what it is made of.
3. Components can crash, and a watchdog restarts what it stops trusting. Uptime and mean time to repair become results of the design.
4. Results show, per component, uptime, failures and mean time to repair split into its parts, and per watchdog how fast it detects, how often it errs and what it costs. The diagram and a timeline visualize them.
5. The semantics are stated precisely enough to check the simulator against closed forms.
6. The catalog cards for Ping/echo, Heartbeat and Monitor lead to the feature.

## Non-goals and anti-goals

- **No routing by watchdog belief.** A dispatch keeps its own health reports (blind, live, sampled). Letting a load balancer use a watchdog's belief is a later step.
- **No other recovery tactics.** Passive redundancy, spares, moving a component to another host, retry and degradation stay "Not expressible".
- **No richer failure detectors.** No "misses before suspecting" count, no adaptive timeouts, no voting between watchdogs.
- **Crash failures only.** A component either serves or is down. Hangs, slow failures and wrong answers are not modeled.
- **Existing designs must not change.** With the defaults (a component never crashes, startup time 0) every existing design, example and test gives the same numbers as today.
- **No value stored twice.** Interval and timeout live on the watchdog only. Nothing connected to it keeps its own copy.
- **No second notation.** UML stereotypes, tagged values and the existing connector drawing carry everything.
- **No new browser storage.**

## Constraints

- WCAG 2.2 AA on every surface, in light, dark and print. Text at paragraph size. Presentation in CSS modules, no inline styles.
- The version 1 document only gains optional fields. Every new field has a declaration in the text syntax (DSL) and round-trips through it.
- The engine's rules stay in force: whole-nanosecond time, one random stream per source, the documented tie order, windowed measurements, and conservation of requests (`arrivals = observed + lost + pending`).
- The 530 unit tests and 188 browser tests for the Studio pass before the change and are the regression net.
- Sources stay inside `js/architecture-studio/`, `css/architecture-studio*.css`, the include, the tests and the docs. The public glossary and shortcuts pages change only if the feature adds a term or a key.

## Approaches

Three ways to make the two tactics expressible were considered.

| Approach | What it is | Trade-off |
| --- | --- | --- |
| A. Property of a dispatch connector | A dispatch learns of failed targets by ping/echo or heartbeat instead of instantly. Recovery is routing around the target. | Smallest. Monitoring stays invisible on the canvas and only matters where a component dispatches. |
| **B. Catalog connectors with watchdog components (chosen)** | A watchdog is a component. Ping/echo and Heartbeat are connectors between it and what it watches. Recovery is a restart. | Monitoring is visible and first-class, and mean time to repair becomes a result. It needs a component life cycle, which the engine does not have. |
| C. More report modes on a routing attachment | Two more values next to blind, live and sampled, in the Behavior view. | Least work, hardest to find, and shared by every instance of a type. |

The user chose B, with these parts in their words: a Ping/echo watchdog component and a Heartbeat watchdog component, ports created when a watchdog is connected, a startup time on every component, interval and timeout configured on the watchdog and passed on to what is connected, and uptime and mean time to repair measured and visualized. The user also chose that a watchdog restarts a component it stops trusting, that components get their own mean time to failure, and that a crashed component nobody watches stays down.

Within B there was one more choice. Monitoring could add new connector elements, a timer that produces items and an element that reacts to silence. Or the two connectors could be built from the existing six elements, with the periodic sending and the watchdog timer in the components. This design takes the second way. The pipeline keeps its property that every allowed composition has defined behavior, and a watchdog timer inside the monitor is what *Software Architecture in Practice* describes for heartbeat.

## Design

### 1. A component's life cycle

Every component occurrence gains two optional properties, next to its host and waiting capacity.

| Property | Meaning | Default |
| --- | --- | --- |
| Mean time to failure | The component crashes after an exponentially distributed serving time with this mean. | never |
| Startup time | How long the component takes from a start until it serves. | 0 ms |

A component is in one of three states.

- **Serving.** It admits and processes inputs. Every component is serving at time 0: a run begins with a running system.
- **Failed.** It crashed. It stays failed until something restarts it: a watchdog that watches it, or the repair of its host, which starts every component on that host. Otherwise nothing restarts it.
- **Starting.** It was restarted, or its host was repaired. After its startup time it is serving again.

Rules:

- **Crash.** The time to the next crash is drawn when the component begins serving, from that component's own random stream, so adding or changing a watchdog does not change any other draw. A crash aborts the component's running and waiting jobs, discards its timers and resets its local state to the initial state, exactly as a host failure does for every component on the host.
- **While failed or starting.** Arrivals are rejected with a new cause, *component down*, reported next to *host down*. A blocking caller's call fails as it does when the callee's host is down. A ping is rejected like any other arrival.
- **Restart.** A restart of a failed component puts it in starting. A restart of a serving component aborts its jobs and puts it in starting; this is an unnecessary restart. A restart of a component that is already starting, or whose host is down, has no effect.
- **Host failure and repair** work as today. When a host is repaired, each of its components is starting and serves after its own startup time. With startup time 0 this is today's behavior.
- **Dispatch.** A dispatch's health report says a target is eligible when its host is up and the component is serving. With *live* reports a dispatch therefore learns of a crash at once, as it already does for a host failure. This keeps one meaning for "eligible".
- **Readiness.** A workload's structural readiness, from which its simulated availability and times to failure and repair come, requires serving components on the path as well as up hosts.
- **Exact laws.** The exact service readiness laws assume independent exponential hosts. When any component on a workload's path can crash, that workload's exact law reads *Unavailable* with the reason that exact laws cover host failures only.

### 2. Watchdog components

The palette's component kinds gain two entries. Like every kind, each creates an ordinary component type that the student can place, deploy and open.

| Kind | Ports it comes with | What it does |
| --- | --- | --- |
| Ping/echo watchdog | output `ping` (event Ping), input `echo` (event Echo) | Pings every watched component each interval and restarts one whose echo does not arrive within the timeout. |
| Heartbeat watchdog | input `heartbeat` (event Heartbeat) | Expects a heartbeat from every watched component and restarts one that stays silent longer than the timeout. |

A watchdog type carries one new behavior element, **Watch**, in the way a load balancer type carries a routing attachment. Watch holds the watchdog's configuration.

| Parameter | Meaning | Default |
| --- | --- | --- |
| Method | Ping/echo or heartbeat. Fixed by the kind. | |
| Interval | Time between pings, or between a component's heartbeats. | 1000 ms |
| Timeout | Ping/echo: how long to wait for an echo. Heartbeat: how long a component may stay silent. | 200 ms for ping/echo, 2000 ms for heartbeat |
| On failure | *Restart the component*, or *Report only*. | Restart the component |

Validation: interval and timeout are positive. For ping/echo the timeout is shorter than the interval, so at most one ping per component is outstanding and no ping is in flight when the watchdog restarts a component. For heartbeat the timeout is longer than the interval, otherwise every component would be suspected between two heartbeats.

A watchdog is a component like any other. It runs on a host, it is down while its host is down, it can have its own mean time to failure and startup time, and another watchdog can watch it. Watch work takes no processing time in this version: the Watch element sends pings and takes in echoes and heartbeats itself, so these inputs need no handler, do not wait in the watchdog's queue and cannot be rejected by a full queue.

The three events Ping, Echo and Heartbeat get the smallest event size class (128 bytes) when the first watchdog is added.

### 3. Connecting a watchdog creates what monitoring needs

The catalog gains two connectors. Both are compositions of existing elements.

| Catalog connector | Elements | Roles |
| --- | --- | --- |
| Ping/echo | Distribute to all, Transfer, Deliver reject, Reply with *caller continues* | The four roles of call–return, named for monitoring: the watchdog sends the ping and receives the echo; each watched component receives the ping and sends the echo. |
| Heartbeat | Distribute to all, Transfer, Deliver reject | Each watched component sends the heartbeat; the watchdog receives it. |

- **One connector per watchdog.** A watchdog has one monitoring connector, drawn as one `«connector»` box, with one watchdog and any number of watched components. For Ping/echo this means a call with several callees: every watched component receives each ping, and each echo is matched to the ping that component received. The existing rule that call–return accepts one callee stays for the other call–return entries.
- **The watchdog's values, not the connector's.** The Reply element of a Ping/echo connector shows the watchdog's timeout and says where it comes from. It is not editable there. Transfer delay and reply delay stay properties of the connector.
- **Connecting.** Three ways lead to the same edit, and each is one undoable step:
  1. Drag from a watchdog's port onto a component. The component, not one of its ports, is the drop target.
  2. Select the watchdog and add a component under *Watched components* in Properties. This is the keyboard and single-pointer path.
  3. Choose *Watch with a watchdog…* in a component's Tactics, which lists existing watchdogs and offers a new one of each kind.
- **What the edit creates.** The watchdog's monitoring connector if it does not exist yet, the attachments, and on the watched component's type the ports it lacks:
  - Ping/echo: input `ping`, output `echo`, and a handler that answers a ping with an echo after 0 ms. The handler is an ordinary handler. The ping waits in the component's queue like any request, and the student can give the echo a processing time.
  - Heartbeat: output `heartbeat` and a new behavior element, **Heartbeat routine**, on that output. While the component serves, the routine sends a heartbeat when the component begins serving and then every interval of the watchdog the port is attached to. Sending does not pass through the component's queue and takes no processing time. A heartbeat port that is not attached to a watchdog sends nothing.
- **Ports belong to the type.** A type that gained monitoring ports has them on every occurrence. An occurrence whose monitoring ports are not attached is not watched, and the run-readiness checks accept such ports without a note.
- **Disconnecting** removes the attachments. The ports and the echo handler stay, as ports do when any connector is removed, and can be removed in the Behavior view.
- **Several watchdogs** may watch one component. Each connection reuses free monitoring ports or creates another pair.
- **What can be watched.** A component occurrence in the watchdog's own scope: the top-level design, or the assembly the watchdog is part of. A watchdog can be watched. An assembly occurrence is refused as a target, with the advice to open the assembly and watch its parts.
- **Where the two connectors appear.** A monitoring connector exists only together with its watchdog.
  - The connector catalog lists both, so a student can open them and read their elements.
  - They are not placed from the palette and are not offered under *New connectors*. A drag from a watchdog's port always uses that watchdog's monitoring connector, whatever *New connectors* says.
  - The *Connector type* field converts neither to nor from them, and says why.
  - Their element list is fixed, and *Customize* is not offered, because the bounds of section 4 and the derived sentences rely on it. Transfer delay and reply delay are editable.
  - Removing the watchdog removes its monitoring connector in the same edit.

### 3a. Watched components and the replication tactic

Today *Replicate and distribute* refuses a component that any typed connector attaches to. Redundancy and fault detection belong together, so monitoring attachments become the one exception.

- Replicating a watched component gives every replica the same monitoring attachments. Each replica is watched by the same watchdogs, on ports of the same type.
- Connecting a watchdog to a component that is already replicated watches every replica when the saved tactic is replayed.
- A replica inherits the mean time to failure and the startup time of the component it copies, and crashes on its own random stream.
- Attachments to any other typed connector still refuse replication, as today. A watchdog itself cannot be replicated, for the same reason.

### 4. What a watchdog does

In both methods a watchdog starts by trusting every component it watches, at the start of a run and whenever the watchdog itself begins serving. While the watchdog is not serving it does nothing and forgets what it knew.

**Ping/echo, with interval P and timeout T.**

1. The watchdog starts a round when it begins serving and every P after that. In a round it sends one ping through its connector to every watched component that is not in its grace period (rule 5).
2. A serving component admits the ping to its queue and its handler emits the echo, which returns through the connector.
3. The watchdog judges each ping exactly once, T after sending it. If the echo has arrived, the component is trusted. An echo that arrives exactly at T counts as in time.
4. If the echo has not arrived, the check is missed. A rejection of the ping does not end the wait early, and an echo that arrives after T is ignored.
5. On a missed check the watchdog suspects the component. With *Restart the component* it restarts it at once, and then leaves it unchecked for that component's startup time, the grace period. This is why the watchdog needs to know the startup time, and it rules out restart loops.

**Heartbeat, with interval P and timeout T.**

1. Every watched component sends heartbeats as its Heartbeat routine says.
2. The watchdog keeps one timer per watched component. A heartbeat's arrival sets that component's timer to T and marks the component trusted. At the start the timers are set to T.
3. When a timer runs out the watchdog suspects the component. With *Restart the component* it restarts it at once and sets the timer to the component's startup time plus T.

**Report only.** With *Report only* the watchdog never restarts. It keeps checking in every round and has no grace period. A suspected component is trusted again with its next echo in time or its next heartbeat. A crashed component then stays down, and the watchdog's rows in the results say that it was detected and not repaired.

**Effects that are modeled on purpose.** A watchdog cannot know why a check was missed. Two cases follow from the rules above and are reported as unnecessary restarts: a ping that reaches a component while it is starting after a host repair can lead to one more restart once the component serves, and two watchdogs with *Restart the component* on the same component can each miss a check because of the other's restart. The documentation names both.

**Restart** is an action of the platform. It takes effect at the moment the watchdog decides, and it always succeeds for a component whose host is up. This is an assumption of the model, listed with its limits in the documentation.

**Detection time.** For a crash on an up host, with no congestion, the time from the crash to the restart is bounded as follows. *t* is the travel time of one message from sender to receiver through the connector and the network.

| Method | At least | At most |
| --- | --- | --- |
| Ping/echo | T − *t* − the time the component takes to answer | P + T |
| Heartbeat | T + *t* − P | T + *t* |

**No unnecessary restarts** occur for a component with one watchdog and hosts that do not fail when, for ping/echo, T is at least the longest round trip (travel both ways, waiting in the component's queue, echo processing), and for heartbeat, T is at least P plus the largest difference between two heartbeats' travel times.

**Mean time to repair** of a component is the mean time from going down to serving again. For a crash on an up host it is detection time plus startup time. A component that is isolated from other effects therefore has long-run uptime of mean time to failure divided by the sum of mean time to failure, mean detection time and startup time.

**Ties.** A crash or a start is ordered with host failures and repairs, before everything else at the same instant. A round is ordered with deliveries. Judging a ping and the expiry of a heartbeat timer are ordered with timeouts, last.

### 5. Measurements

All counts and durations follow the observation window as today. A crash, an outage or a check is counted when it begins inside the window.

Per component occurrence (replicas made by a tactic are added onto the component they copy, as today):

- **Uptime**: the share of the window in which the component was serving, one sample per run.
- **Failures**: crashes and host failures that took it down.
- **Time to repair**: for each outage, the time from going down to serving again, with count, mean, minimum and maximum. The mean is the simulated mean time to repair.
- **The parts of time to repair**: time until a watchdog decided to restart, startup time, and time waiting for the host to be repaired.
- **Outages open at the end** of a run, which have no repair time.
- **Unnecessary restarts** and the serving time lost to them.
- **For a replicated component**, the row adds up failures, outages and restarts over its copies, gives the mean uptime of the copies, and gives the share of the window in which at least one copy was serving.
- **Arrivals rejected because the component was down.**
- **Monitoring work**: pings answered and the share of time spent answering them. Monitoring jobs do not enter the component's request statistics (completed services, waiting, processing), and they do count toward its occupancy.

Per watchdog and watched component:

- checks sent (pings or expected heartbeats), checks answered, checks missed;
- failures detected, and detection time with count, mean, minimum and maximum;
- wrong suspicions, which are suspicions of a serving component, with their count and total duration; with *Restart the component* each one is an unnecessary restart;
- failures still undetected at the end of a run.

Per watchdog: monitoring messages and bytes per second. These messages already appear in the network results of the links they cross.

Pings, echoes and heartbeats are not workload requests. They never enter a workload's counts, and conservation of requests is unchanged. A run that draws a crash time is stochastic.

### 6. What the student sees

**On the canvas.**

```
«watchdog»                                            worker : Worker
monitor : PingEchoWatchdog       «connector»          {fails every 60 s, starts in 1 s}
{every 1 s, timeout 200 ms}    pingEcho : PingEcho
      ping ───────────────────▶  ───────────────────▶ ping
      echo ◀───────────────────  ◀─────────────────── echo
```

- A watchdog shows the stereotype `«watchdog»` and its interval and timeout as tagged values.
- A component shows its mean time to failure and startup time as tagged values when they differ from the defaults.
- The monitoring connector is drawn like every typed connector. Opening it shows its elements, and the sentence under its title is derived from them, for example: "The watchdog continues without waiting. Each watched component answers on its own, and an answer that is later than the watchdog's timeout counts as missed."
- Under the watchdog's Interval and Timeout fields a derived sentence states the consequence, for example: "monitor pings 3 components every 1 s. A crash is detected at most 1.2 s after it happens."

**The Availability view.** Added at the user's request on 2026-12-02: monitoring stays out of the component-and-connector view, because it adds many elements that have nothing to do with what a design does.

- The view switcher gains **Availability**, next to Architecture, Deployment, Workloads and Library.
- **Architecture** shows no watchdog component, no monitoring connector and no monitoring port (`ping`, `echo`, `heartbeat`), and its palette offers no watchdog kind. A design with watchdogs looks in Architecture exactly as it does without them.
- **Availability** shows the same diagram at the same positions, plus everything that concerns availability: the watchdogs, the monitoring connectors with their lines, the monitoring ports, and the tagged values for mean time to failure, startup time, interval and timeout. Moving a component in one of the two views moves it in the other.
- Availability is where monitoring is edited. Its palette offers the two watchdog kinds. The Properties groups *Failure and startup*, *Watch* and *Watched components* appear in this view only, and the three ways of connecting a watchdog work here.
- Whatever leads to a watchdog, a monitoring connector or a monitoring port opens Availability: a catalog card's action, *Watch with a watchdog…* on a component, a finding's *Show in diagram*, a remedy, and a validation problem.
- Removing a watched component in Architecture also removes its monitoring attachments, and the status says so.
- An assembly follows the same rule: its Architecture diagram hides its monitoring and its Availability diagram shows it.
- **Deployment always shows a watchdog**, on its host, whenever a design uses one. A watchdog is a component that must run somewhere: it uses that host's capacity and fails with it, so where it runs is a deployment decision, and it is moved between hosts there like any component.
- Behavior keeps showing a type's monitoring ports, its echo handler and its Heartbeat routine, because they are part of the type. The text of a design is unchanged and lists everything, so applying text never drops monitoring.
- The results overlay shows uptime and time to repair in Availability. In Architecture it shows what it shows today.

Everything this document says about the canvas, the palette, connecting and Properties for watchdogs and for failure and startup applies to the Availability view.

**Results.**

- A table **Availability** with one row per component that can fail: uptime, failures, mean time to repair and its parts, unnecessary restarts, and the watchdogs that watch it.
- A table **Watchdogs** with one row per watchdog and watched component: detection time measured, the range from section 4 computed from the design, checks sent and missed, and monitoring load.
- **Availability over time** for the first run: one horizontal band per component that can fail, and per watchdog, along the time axis of the run.

```
              0 s        10 s        20 s        30 s
worker    ████████████░░░▒▒████████████████░░▒▒█████████   up 91% · repaired in 2.4 s
monitor   ████████████████████████████████████████████
          █ serving   ░ failed, not yet detected   ▒ starting   × host down
```

  The four states differ by pattern as well as by color. Watchdog decisions are marked on the band: a restart of a failed component, and an unnecessary restart. A table with the same intervals is the text alternative, and the band prints in the light palette. When a run has more intervals than the band can show legibly, the band shows the first ones and says how many it left out.
- The existing overlay of results on the diagram gains, on each component that can fail, its uptime and mean time to repair, and on each watchdog its detections and unnecessary restarts.

**Findings**, in the existing vocabulary:

| Kind | When | Text (example) | Leads to |
| --- | --- | --- | --- |
| Risk | A component crashed and was never restarted | "worker crashed after 41 s and stayed down, because no watchdog watches it." | *Watch with a watchdog…* |
| Sensitivity point | A watched component was repaired | "worker takes 2.4 s to repair: 1.4 s to detect and 1.0 s to start. Detection depends on monitor's interval and timeout." | The watchdog's interval |
| Risk | A watchdog restarted a serving component | "monitor restarted worker 4 times while it was serving. An echo took up to 240 ms and the timeout is 200 ms." | The watchdog's timeout |
| Tradeoff point | Monitoring uses at least 10% of a component's time or of a link | "Answering pings takes 12% of worker's time. A longer interval lowers this and lengthens the time to repair." | The watchdog's interval |
| Nonrisk | Every failure was detected inside the computed range and repaired | "monitor detected all 7 failures of worker within 1.2 s." | |

**Tactic catalog.** The cards for Ping/echo and Heartbeat say how the Studio expresses them and offer one action: add a watchdog of that kind, watching the selected component when one is selected. The Monitor card says that a watchdog is the Studio's monitor and offers the same choice. The reason "no component observes another" is removed.

**Text syntax, documentation, example.** The component, the Watch element and the Heartbeat routine get declarations in the text syntax. `docs/architecture-studio.md` gains a section on watchdogs with the semantics of section 4, the bounds, and the limits of the model. One example design is added in which a component crashes and a ping/echo watchdog restarts it.

## Order of work

1. The component life cycle in the engine, with crash, restart, startup and the new measurements, and no watchdog yet. Tests restart components directly.
2. The Watch element and the Heartbeat routine in the engine, the Ping/echo connector with several callees, replication of watched components, and the oracle tests.
3. Document, validation and text syntax for the new fields.
4. Kinds, connecting, properties and canvas notation in the editor.
5. Results tables, the timeline, overlays and findings.
6. Catalog cards, documentation and the example.

Steps 1 to 3 and steps 4 to 6 touch different files after the document fields are fixed, so an engine worker and an editor worker can run side by side from step 3 on.

## Verification

- **Unchanged behavior.** Every existing unit, oracle and browser test passes without edits to its expected numbers.
- **Closed forms**, on models small enough to check by hand:
  - detection time stays inside the bounds of section 4 for both methods, over many crashes;
  - with one watchdog, hosts that do not fail, constant travel times and a timeout that satisfies the conditions of section 4, there is no unnecessary restart;
  - with a ping/echo timeout shorter than the round trip, every check is missed;
  - time to repair equals detection time plus startup time for each crash on an up host;
  - long-run uptime of an isolated watched component agrees with the formula of section 4 within the run-to-run interval;
  - monitoring message counts equal the rounds or heartbeats the up time allows;
  - a crashed component that nobody watches never serves again, and neither does one whose watchdog reports only;
  - every replica of a watched component is restarted after its own crash, and the pool's share of time with at least one copy serving agrees with the copies' intervals;
  - a ping/echo timeout equal to the interval is refused by validation;
  - conservation of requests holds in every run.
- **Editor**: browser tests for connecting by each of the three ways, for the created ports, for undo, for the derived sentences, for the results tables and the timeline's text alternative, with the accessibility checkpoints, and the complete WCAG audit on the Studio pages.
- **By eye**: canvas, properties, results and timeline in light and dark, at 320 px, and in print.

## Left to the builder

- Field names in the document, keywords in the text syntax, and trace event names.
- Whether Ping/echo and Heartbeat are new connector kinds with their own role names or catalog entries over the existing kinds. The catalog tells entries apart by the settings they fix, which does not separate Ping/echo from asynchronous call–return, so new kinds are the likely answer.
- How the runtime matches echoes for a call with several callees.
- How the timeline is drawn, and how many intervals it keeps.
- Module boundaries, following the split between pure helpers and rendering that the results summary uses.

## Sources

- L. Bass, P. Clements, R. Kazman, *Software Architecture in Practice*, availability tactics: ping/echo, heartbeat, monitor.
- `SEBook/architectural_tactics.md`, the course's wording: watchdog, monitored component, ping, echo, heartbeat, timeout, false positives, unnecessary recovery.
- T. D. Chandra, S. Toueg, "Unreliable failure detectors for reliable distributed systems", *Journal of the ACM* 43(2), 1996: suspicion by timeout, completeness and accuracy.
- W. Chen, S. Toueg, M. K. Aguilera, "On the quality of service of failure detectors", DSN 2000 and *IEEE Transactions on Computers* 51(5), 2002: detection time, mistake recurrence time and mistake duration, the measures of section 5.
- P. Felber, X. Défago, R. Guerraoui, P. Oser, "Failure detectors as first class objects", DOA 1999: the push model (heartbeat) and the pull model (ping) as first-class monitoring.
