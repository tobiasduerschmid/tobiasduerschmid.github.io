---
title: Architectural Tactics
layout: sebook
---

# Architectural Tactics
{: #architectural-tactics-overview }

Architectural styles describe the dominant shape of a system: pipe-and-filter, layered, publish-subscribe, client-server, and so on. **Architectural tactics** are smaller: each is a design decision, known to work, that improves how the system responds for one quality attribute inside that larger shape {% cite Bass2012 %}.

Think of tactics as the architect's quality-attribute toolbox. A style says, "organize this subsystem as independent filters connected by pipes." A tactic says, "add a watchdog and timeout so failed components are detected quickly," or "add a cache so repeated requests avoid expensive reacquisition."

Tactics are useful because they make quality attributes concrete. Instead of saying "make it available," the architect can ask: What failure do we need to detect? How quickly? What recovery action happens after detection? What performance cost are we willing to pay for that detection?

A tactic is aimed at one quality attribute response: the response and response measure of a [quality attribute scenario](/SEBook/requirements.html#quality-attribute-scenarios). The catalog of tactics does not weigh their side effects for you; weighing them is the designer's job {% cite Bass2012 %}. That is why each tactic below names what it costs as well as what it improves.

## Tactics vs. Styles

| Concept | Scope | Example | Main question |
| --- | --- | --- | --- |
| Architectural style | Shapes the overall structure of a subsystem or whole system | publish-subscribe, layered, pipe-and-filter | What element types, connector types, and constraints dominate this design? |
| Architectural tactic | Improves a target quality attribute through one design decision | heartbeat, ping/echo, caching, redundancy | Which quality scenario improves, and what qualities does the tactic trade away? |

A system usually combines both. A robot might use publish-subscribe as its communication style, then apply heartbeat to detect failed components and caching to avoid repeatedly recomputing expensive map data.

## How the Tactics Are Organized

This chapter covers the availability and performance tactics of *Software Architecture in Practice* {% cite Bass2012 %}, grouped the way the book groups them:

* **Availability:** tactics that *detect faults*, tactics that *recover from faults*, and tactics that *prevent faults*.
* **Performance:** tactics that *control resource demand* (make less work arrive) and tactics that *manage resources* (do the arriving work more effectively).

The book catalogs more tactics than this chapter explains, and it has similar catalogs for other qualities such as modifiability, security, and testability. The tactics here are the ones that [Architecture Studio](/SEBook/tools/architecture-studio) offers, so you can try most of them on a design and see their effect on a scenario's response measure.

# Availability Tactics

Availability is the ability of a system to mask, detect, repair, or recover from faults. Three words matter here, and they form a chain. A **fault** is the cause: a defect or an event, inside or outside the system, such as a crashed process, a lost message, or an answer that comes too late. An **error** is the wrong state that follows inside the system, while nobody outside can see it yet. A **failure** happens when the system stops delivering the service its specification promises, and someone using the system can observe it. A fault does not have to end in a failure: the system may recover before anyone notices. Availability tactics keep faults from becoming failures, or at least limit the damage and make repair possible {% cite Bass2012 %}.

Many availability tactics start with the same problem: before a system can recover from a failed component, it has to notice the failure.

| Category | Question it answers | Tactics in this chapter | In Architecture Studio |
| --- | --- | --- | --- |
| Detect faults | How does the system notice that something failed? | [Monitor](#monitor), [Timeout](#timeout), [Ping/echo](#ping-echo), [Heartbeat](#heartbeat) | A watchdog of the ping/echo or heartbeat kind; a reply timeout on a call–return connector (labeled "Exception detection by timeout") |
| Recover from faults | How does service continue or resume after a fault? | [Retry](#retry), [Degradation](#degradation), [Active redundancy](#active-redundancy), [Passive redundancy](#passive-redundancy), [Spare](#spare) | Active and passive redundancy through the recorded tactic "Replicate and distribute"; the others are not expressible |
| Prevent faults | How does the system keep faults from happening at all? | [Removal from service](#removal-from-service) | Not expressible |

## Detect Faults

Every detection tactic turns *absence* or *wrongness* into a signal: an answer that did not come, a message that stopped arriving, a value that cannot be right. And every detection tactic needs a threshold that decides when "late" becomes "failed". That threshold is part of the architecture: it sets how fast the system can react, and how often it reacts to a fault that was not there.

### Monitor

**What it does:** a separate component, the **monitor**, watches the health of other parts of the system: processes, processors, network links, memory. It is the place where the system's knowledge about faults comes together, and it often drives the other detection tactics: it sends the pings, listens for the heartbeats, or starts self-tests {% cite Bass2012 %}.

**When to reach for it:** when faults in many components need one consistent reaction (restart, reroute, alert an operator), rather than each component deciding on its own.

**Cost:** the monitor is one more component to build, run, and keep available. If it fails, faults go unnoticed, so the monitor itself must be simple and well tested, and in large systems it is often replicated.

**Example:** a process supervisor on each server watches the service processes on that server and restarts any that exit.

In this chapter, in the lecture, and in Architecture Studio, the monitoring component of ping/echo and heartbeat is called a **watchdog**. The book keeps the word for one kind of monitor: one with a timer that the monitored process must reset regularly, and that declares a fault when the timer runs out {% cite Bass2012 %}. The watchdog of a heartbeat fits that meaning, because each heartbeat resets its timer. The watchdog of ping/echo does not, because it asks the component instead of waiting for a sign.

### Timeout

**What it does:** a component that waits for a reply treats a reply that does not arrive within a set time as a fault, and raises an exception instead of waiting forever. The book lists timeout as one form of the broader tactic *exception detection*; Architecture Studio calls it "Exception detection by timeout".

**When to reach for it:** whenever one component calls another across a process or network boundary. Without a timeout, a caller waiting on a crashed or hung callee stops responding too, and the failure spreads backward through every caller. In Architecture Studio you can try it by giving the network link between caller and callee an outage at a set time: the messages wait on the link, and only the caller's timeout keeps it responsive meanwhile.

**Cost:** a timeout cannot distinguish "dead" from "slow". If it is too short, slow but healthy replies are treated as failures and trigger needless recovery; if it is too long, callers stay blocked on a component that really did fail.

**Example:** the enrollment service gives the prerequisite-checking service 500 ms to answer. If no answer arrives, it rejects the request with "try again" rather than keeping the student's browser waiting.

## Ping/Echo
{: #ping-echo }

**Category:** detect faults.

**Goal:** detect that a component, process, node, or service has stopped responding before the fault escalates into a visible failure.

**Solution:** a watchdog periodically sends an asynchronous request, the **ping**, to each monitored component. A healthy component replies with an **echo**. If the watchdog does not receive the echo before a timeout, it activates a recovery mechanism, such as restarting the component, routing around it, or starting a replacement instance.

**Quality impact:**

* **Promotes availability:** the system can detect failed components and trigger recovery.
* **Inhibits performance:** pings and echoes consume network bandwidth, processing cycles, and queue capacity.
* **Simplifies monitored components:** most of the logic lives in the watchdog; a monitored component only needs to answer the ping.

Ping/echo is a good fit when the watchdog controls the monitoring schedule and when the extra request-response traffic is acceptable.

## Heartbeat

**Category:** detect faults.

**Goal:** detect that a component, process, node, or service has stopped working.

**Solution:** each monitored component periodically sends a **heartbeat** message to a watchdog. If the watchdog does not receive a heartbeat before a timeout, it activates recovery.

**Quality impact:**

* **Promotes availability:** the system can infer failure from silence.
* **Inhibits performance:** heartbeat messages consume resources, though usually fewer messages than ping/echo because there is no request-response pair.
* **Complicates monitored components:** every monitored component needs a heartbeat routine and must keep sending heartbeats even while doing its normal work.

Heartbeat is a good fit when monitored components already have their own control loop, or when reducing monitoring traffic matters more than keeping monitored components simple. To save messages further, a component can attach its heartbeat to messages it sends anyway {% cite Bass2012 %}.

## Ping/Echo vs. Heartbeat
{: #ping-echo-vs-heartbeat }

| Tactic | Who initiates the message? | Message pattern | Main benefit | Main cost |
| --- | --- | --- | --- | --- |
| Ping/echo | Watchdog | watchdog ping, component echo | simple monitored components | more messages and centralized monitoring work |
| Heartbeat | Monitored component | component heartbeat | fewer messages and easy passive monitoring | heartbeat logic inside every monitored component |

Both tactics need carefully chosen timeout values. A timeout that is too short creates false positives and unnecessary recovery. A timeout that is too long lets failures remain hidden.

## Recover from Faults

Once a fault is detected, the system must keep serving or resume serving. Recovery tactics either repeat what failed, give up the less important work, or rely on a copy that can take over. The copies, called **redundancy**, come in three strengths and get their own section below.

### Retry

**What it does:** repeats an operation that failed, on the assumption that the fault was **transient**: a dropped packet, a briefly overloaded server, a lock that was released a moment later {% cite Bass2012 %}.

**When to reach for it:** for operations that fail now and then for reasons that pass on their own, which is common in networks and server farms. It works best for operations that are safe to repeat; repeating "charge the credit card" needs care so the customer is not charged twice.

**Cost:** each attempt takes time, so a retried request is slower than one that succeeded at once, and retries add load. If many clients retry against a server that is already overloaded, the retries make the overload worse. Limit the number of attempts, wait longer between them, and declare a permanent failure when the limit is reached.

**Example:** a mobile app that fails to upload a photo tries again after 1 second, then after 4 seconds, then tells the user the upload failed.

### Degradation

**What it does:** when components fail, the system keeps its most important functions running and drops less important ones, instead of failing completely {% cite Bass2012 %}.

**When to reach for it:** when the system's functions differ clearly in importance, and when a partial service is worth more to users than an error page.

**Cost:** the dropped functions are unavailable, and the system needs to know which functions are essential, detect when to switch modes, and be designed so that the essential functions do not depend on the optional ones. The degraded mode is also a mode that needs its own tests.

**Example:** when the recommendation service fails, an online store still shows products, the cart, and checkout, and simply leaves out the "you might also like" panel.

## Redundancy

**Category:** recover from faults.

Redundancy improves availability, because another component can take over when one component fails. The book distinguishes three tactics by how ready the backup is when the failure happens {% cite Bass2012 %}. Ready backups recover faster; idle backups cost less.

A copy helps only against failures that the copies do not share. An element whose failure alone stops the service is a **single point of failure**, and adding a copy does not remove it if both copies depend on it: two servers on one machine, or behind one load balancer, still have one. Identical copies also share every fault in their design and code. When such a fault takes down all copies at once, that is a **common-mode failure**, and only copies that were designed and built separately protect against it {% cite Bass2012 %}. So when you add a copy, ask what both copies still depend on.

### Active Redundancy

**What it does:** several replicas (the backups among them are called **hot spares**) receive and process the same inputs at the same time, so each one has the same state. When one fails, another already-running replica continues service quickly.

**When to reach for it:** when the response measure allows almost no recovery time, for example a few milliseconds of interruption.

**Cost:** every replica uses processing, memory, and network capacity all the time, and the replicas must be kept in step with each other.

**Example:** two network links carry the same traffic, so losing one link does not interrupt the connection.

Many systems use a looser form: replicas on separate machines each serve a share of the requests, and when one fails, the others take over its share. This also improves performance (see [Maintain Multiple Copies of Computations](#maintain-multiple-copies-of-computations)). Architecture Studio's recorded tactic "Replicate and distribute" builds this form: it adds replicas on distinct hosts and spreads the incoming requests across them.

### Passive Redundancy

**What it does:** only the primary component (also called the active one) processes requests. It regularly sends its state to one or more backups, called **warm spares**. When the primary fails, a backup takes over, starting from the last state it received.

**When to reach for it:** when the system must recover within seconds but cannot afford to run every replica at full load all the time. The book places it between active redundancy and spares in both cost and recovery time.

**Cost:** recovery is slower than with active redundancy because a backup must take over first, and work done since the last state update might be lost or need to be repeated. In Architecture Studio, a replica that "Replicate and distribute" adds as a warm spare stands by and takes over when a watchdog suspects the primary; the run reports the takeover gap.

**Example:** a primary database sends its changes to a standby database every few seconds; when the primary fails, the standby is promoted to primary.

### Spare

**What it does:** a backup, also called a **cold spare**, stays out of service until a failure occurs. Only then is it started, configured, and loaded with the state it needs.

**When to reach for it:** when an interruption of minutes is acceptable and paying for running backups is not. The book notes that cold spares suit systems in which how rarely failures happen matters more than how quickly service returns.

**Cost:** recovery is slow, because the spare must be started, warmed up, or synchronized before it can serve. Architecture Studio cannot express this tactic, because a host cannot stay off until it is needed; a warm spare with a long startup time comes closest.

**Example:** a checkout service keeps a standby payment worker stopped until the active worker fails; the standby is then started and warmed up.

Redundancy is rarely enough on its own. The system still needs detection, failover, state synchronization, and tests that prove the recovery path actually works.

## Prevent Faults

Instead of detecting and recovering from faults, some tactics stop faults from occurring in the first place {% cite Bass2012 %}.

### Removal from Service

**What it does:** takes a component out of service on purpose, for example to restart it before faults build up. Long-running software accumulates latent faults (memory leaks, fragmented memory, flipped bits in memory that nothing checks) that do not fail today but will eventually. Restarting the component clears them. Another name for this tactic is **software rejuvenation**.

**When to reach for it:** when a component degrades over time in a way you cannot fix quickly in the code, and when other replicas can carry its load during the restart.

**Cost:** while the component is out of service, the system has less capacity. If the component has no replica, its removal is itself an outage, so the restart has to be scheduled for a quiet time or combined with redundancy.

**Example:** a web server pool restarts one server at a time every night, so leaking processes never run long enough to exhaust memory. In Architecture Studio, a crash at a set time on one component, with the time until it is restarted, shows what such a planned restart costs while the rest of its host keeps serving.

# Performance Tactics

Performance tactics aim to produce a response to an arriving event within a time constraint {% cite Bass2012 %}. To pick one, it helps to know where the time goes. Between an event's arrival and the system's response, the system is either:

* **processing:** doing the work, which consumes CPU, memory, network, and storage, or
* **blocked:** waiting, because the resource it needs is busy (contention), unavailable, or because it is waiting for the result of another computation, such as a call to a remote service.

The two categories of performance tactics reduce these two contributors in different ways:

* **Control resource demand** makes less work arrive or makes each piece of work smaller.
* **Manage resources** makes the available resources handle the work that does arrive more effectively.

| Category | Tactic | In Architecture Studio |
| --- | --- | --- |
| Control resource demand | [Manage sampling rate](#manage-sampling-rate) | A workload's rate |
| Control resource demand | [Limit event response](#limit-event-response) | A named connector's capacity and its rule for a full buffer |
| Control resource demand | [Prioritize events](#prioritize-events) | A workload's priority, on a host that schedules by fixed priority |
| Control resource demand | [Reduce overhead](#reduce-overhead) | A component's assigned host |
| Control resource demand | [Bound execution times](#bound-execution-times) | A handler's processing time |
| Control resource demand | [Increase resource efficiency](#increase-resource-efficiency) | A handler's processing time |
| Manage resources | [Increase resources](#increase-resources) | A host's processing lanes |
| Manage resources | [Introduce concurrency](#introduce-concurrency) | The recorded tactic "Decouple (introduce concurrency)" |
| Manage resources | [Maintain multiple copies of computations](#maintain-multiple-copies-of-computations) | The recorded tactic "Replicate and distribute" |
| Manage resources | [Maintain multiple copies of data](#maintain-multiple-copies-of-data) | Not expressible: the Studio models no data stores |
| Manage resources | [Bound queue sizes](#bound-queue-sizes) | The recorded tactic "Increase waiting capacity" |
| Manage resources | [Schedule resources](#schedule-resources) | A host's scheduling policy, and the routing policy of a dispatch output |

## Control Resource Demand

These tactics reduce the demand placed on the resources. They usually buy speed by giving up something else: fidelity, completeness, accuracy, or the less important events.

### Manage Sampling Rate

**What it does:** captures a stream of incoming data less often, so fewer events arrive for processing.

**When to reach for it:** when events come from a continuous stream, such as sensor readings or video frames, and a lower but steady rate is acceptable.

**Cost:** fidelity. The system sees less of what happens, and a short spike between two samples can be missed entirely. The book frames the choice as a consistent stream at lower fidelity versus a full stream that drops data unpredictably under load.

**Example:** a fitness tracker reads its heart-rate sensor once per second instead of 50 times per second while the wearer is resting.

### Limit Event Response

**What it does:** processes events only up to a set maximum rate. Events beyond the limit are queued until there is time for them, or dropped.

**When to reach for it:** when discrete events (not a stream that can be sampled) sometimes arrive faster than they can be handled, and predictable response times for the processed events matter more than handling every single one.

**Cost:** completeness. Events beyond the limit are delayed or lost. If no event is allowed to be lost, the queues must be large enough for the worst case. If events are dropped, the team must decide whether to log the drops and whom to notify.

**Example:** an API accepts at most 100 requests per second from each client and answers further requests with "429 Too Many Requests".

### Prioritize Events

**What it does:** ranks events by importance and serves the more important ones first. When resources are short, low-priority events wait or are ignored.

**When to reach for it:** when events differ clearly in importance and the important ones have tight response measures.

**Cost:** the low-priority events. Their response times grow under load, and they can wait indefinitely if high-priority events keep arriving (starvation). In Architecture Studio, a workload's priority decides which of its requests a host that schedules by fixed priority serves first; starvation shows as a falling on-time share of the low-priority workload.

**Example:** a building management system handles a fire alarm before a message that a room is too cold.

### Reduce Overhead

**What it does:** removes work that is spent on communication rather than on the task: drop intermediaries, merge components that talk constantly, or place them on the same machine so their messages do not cross the network.

**When to reach for it:** when a request passes through a long chain of components, or when two components exchange many small messages across a network.

**Cost:** modifiability. Intermediaries and separate components exist because they make change easier, so removing or merging them makes the system harder to change, and co-located components can no longer be moved or scaled separately. The book calls this a classic trade-off between performance and modifiability.

**Example:** a service that calls an authorization service on every request moves the authorization check into a library that runs in the same process.

### Bound Execution Times

**What it does:** caps how long the system can spend computing a response, for example by limiting the number of iterations of an algorithm whose running time depends on the data.

**When to reach for it:** when a computation can run long for some inputs and an approximate answer on time is worth more than an exact answer late.

**Cost:** result quality. A capped computation might stop with a less accurate answer, so the team has to check whether that answer is good enough for the scenario.

**Example:** a route planner stops improving its route after 200 ms and returns the best route found so far.

### Increase Resource Efficiency

**What it does:** improves the algorithms and data structures on the critical path, so each event needs less processing.

**When to reach for it:** when measurements show that most of the response time is processing time in a few identifiable places.

**Cost:** development effort, and often readability, because faster code tends to be more intricate and harder to change.

**Example:** replacing a linear search through all courses with a lookup in a hash map indexed by course code.

## Manage Resources

These tactics accept the demand as it is and make the resources handle it better. They usually cost money, add coordination, or make the system harder to reason about.

### Increase Resources

**What it does:** adds faster or more processors, memory, or network capacity.

**When to reach for it:** when the system is limited by a resource you can buy. The book notes that it is often the cheapest way to an immediate improvement, because it changes no code.

**Cost:** money and energy, every month the hardware runs. It also only helps if the bottleneck is the resource you added: more CPUs do not speed up a request that waits on a slow remote service.

**Example:** moving a database to a machine with enough memory to hold its working set.

### Introduce Concurrency

**What it does:** processes independent requests or independent parts of one request in parallel, so that work waiting for one thing no longer blocks other work.

**When to reach for it:** when a large share of response time is *blocked* time, for example a component that sits idle while it waits for a reply from another service.

**Cost:** simplicity and testability. Parallel paths that share state can interfere (race conditions), which leads to bugs that appear only under particular timings and are hard to reproduce. Concurrency needs coordination, and once it exists, a scheduling policy decides which work goes next.

**Example:** a travel site sends its queries to five airlines in parallel instead of one after another. In Architecture Studio, the recorded tactic "Decouple (introduce concurrency)" turns a blocking call into a queued message, so the caller can go on with other work.

### Maintain Multiple Copies of Computations

**What it does:** runs several copies (replicas) of a component and spreads the requests across them, so they do not all compete for one server. A load balancer assigns each new request to a replica.

**When to reach for it:** when one component is the bottleneck and its requests are independent of each other, so any replica can handle any request.

**Cost:** each replica needs resources, and if the replicas keep state, the copies must agree. A component that remembers each user's session on one replica cannot simply hand that user to another.

**Example:** a web shop runs eight identical servers for its product pages behind a load balancer. The same replicas also give [active redundancy](#active-redundancy), and Architecture Studio's recorded tactic "Replicate and distribute" adds them.

### Maintain Multiple Copies of Data

**What it does:** keeps copies of data where they can be read faster: in a cache close to where they are used, or as replicas that share the read load.

**When to reach for it:** when the same data is read often and reading it from its source is slow or overloads the source.

**Cost:** consistency. The system must keep the copies up to date, or decide how stale a copy can be, and someone must decide which data is worth copying. [Caching](#performance-tactic-caching), one form of this tactic, is explained in detail in the next section. Architecture Studio cannot express this tactic, because it models no data stores.

### Bound Queue Sizes

**What it does:** sets how many requests can wait for a resource. With the limit set, the team also has to decide what happens to requests that arrive when the queue is full: reject them, drop them, or block the sender.

**When to reach for it:** when waiting requests must not consume unlimited memory, or when a long wait is worse than a quick rejection. It is often paired with [limit event response](#limit-event-response).

**Cost:** the queue size trades waiting time against rejected requests. A small queue keeps waiting times short but rejects more requests; a large queue rejects fewer but lets them wait longer. Architecture Studio's recorded tactic "Increase waiting capacity" moves the queue size toward the large end, and its Results show how deep each queue got over time and when it first turned a request away, so you can see whether the queue ever filled.

**Example:** a print server holds at most 50 jobs; a 51st job is refused with "printer busy, try again later".

### Schedule Resources

**What it does:** decides by policy which request gets a contended resource next, or which server takes a request. Common policies are first-in-first-out, fixed priorities, round-robin, and earliest-deadline-first.

**When to reach for it:** whenever several requests compete for one resource, which is almost always. The question is whether the default policy fits the workload.

**Cost:** each policy favors someone. First-in-first-out is fair but lets one long request hold up everything behind it; fixed priorities serve important requests well but can starve the others. A smarter policy is also more to build and to reason about.

**Example:** a load balancer sends each new request to the replica with the fewest open requests rather than strictly taking turns, so one slow replica does not accumulate a backlog. In Architecture Studio, a host's scheduling policy (first come, first served, fixed priority, or earliest deadline first) decides which waiting job a free processor lane takes next, and the routing policy of a dispatch output decides which target takes each request.

# Performance Tactic: Caching

**Category:** manage resources; caching is one form of [maintain multiple copies of data](#maintain-multiple-copies-of-data), and data replication is another {% cite Bass2012 %}.

**Goal:** avoid expensive reacquisition or recomputation of a resource.

**Solution:** store a local copy of a resource in a fast-access cache. When a later request asks for the same resource, the system serves the cached copy instead of asking the slower provider again.

**Quality impact:**

* **Promotes performance:** repeated requests can avoid slow network calls, database reads, file-system access, or expensive computation.
* **Can improve availability:** cached data can sometimes let a system keep serving degraded responses when the source is temporarily unavailable.
* **Inhibits consistency and modifiability:** the system now has to decide when cached data is stale, how invalidation works, and which components are responsible for cache correctness.
* **Consumes memory or storage:** a cache trades space for time.

A good caching requirement names the scenario and the measure. "Use caching" is not a quality requirement. "When the product catalog receives repeated requests for the same item within a 10-minute window, at least 90% of those requests are served from cache and p95 response time stays below 100 ms" is a quality requirement that caching might satisfy.

# Choosing a Tactic

Use tactics after the quality attribute scenario is specific enough to judge them. A practical sequence is:

1. State the quality scenario and measure.
2. Identify the failure, delay, change, or risk that blocks the measure.
3. Choose a tactic that directly addresses that blocker.
4. Name the qualities the tactic will likely inhibit.
5. Add observability so the team can verify the tactic works in production-like conditions.

For example, a team trying to improve availability might start with this scenario: "If one perception worker crashes while the robot is operating, the system detects the crash within 2 seconds and starts a replacement worker within 5 seconds." Ping/echo, heartbeat, or process supervision could all be candidate tactics. The right choice depends on the runtime style, the acceptable monitoring traffic, and how much logic the team wants inside each worker.

Step 2 is where the categories help. Ask which part of the response measure fails, and start in the matching category:

| What blocks the response measure | Where to look first |
| --- | --- |
| A failure is noticed too late, or not at all | Detect faults: timeout, ping/echo, heartbeat, a monitor |
| A failure is noticed, but service returns too slowly | Recover from faults: a readier form of redundancy, retry for transient faults |
| Everything stops although only a minor function failed | Degradation |
| Failures build up the longer a component runs | Removal from service |
| Requests spend most of their time being processed | Control resource demand, or increase resources |
| Requests spend most of their time waiting | Introduce concurrency, more copies of the busy computation or data, or a better scheduling policy |
| Bursts overload the system and every request suffers | Limit event response, bound queue sizes, prioritize events |

## Risks, Sensitivity Points, and Tradeoff Points

When architects check a design against its scenarios, they name what they find with four terms from the Architecture Tradeoff Analysis Method ({% include abbr.html term="ATAM" %}) {% cite Bass2012 %}. [Architecture Studio](/SEBook/tools/architecture-studio) uses the same terms in its Results.

| Term | A design decision that... | Example: a heartbeat |
| --- | --- | --- |
| **Sensitivity point** | one response measure depends on strongly | The timeout. With a longer one, every crash goes unnoticed for longer. |
| **Tradeoff point** | two or more qualities depend on, so that improving one costs another | The interval between heartbeats. A shorter one allows a shorter timeout, so a crash is found sooner, but it uses more of the network. |
| **Risk** | may lead to a missed requirement | A timeout of 3 s, when the scenario demands detection within 2 s. |
| **Nonrisk** | analysis has found to be safe | A timeout of 1.5 s with a heartbeat every 0.5 s, for the same scenario. |

Tactics also need to be written down where others can check them. Record in the design rationale which scenario each tactic serves and what it costs, and record the properties needed to analyze it on the elements themselves: timeouts, heartbeat periods, queue capacities, replica counts, processing times {% cite Clements2010 %}. A reviewer who sees "heartbeat every 1 s, timeout 3 s" can check it against a scenario that demands detection within 2 seconds; a reviewer who sees only "heartbeat" cannot.

Tactics do not remove trade-offs. They make trade-offs inspectable.

To practice this sequence on a system that misses its scenarios, work through the Architecture Studio exercise [Deadline Night at the Autograder](/SEBook/architecture/autograder-exercise). You find what blocks each response measure from a simulation run, and choose among allocation, more copies of a computation, and waiting capacity within given constraints.

# Architectural Tactics Quiz and Flashcards
{: #architectural-tactics-review-and-practice }

Use these flashcards and quiz questions to practice distinguishing tactics from styles, matching tactics to quality scenarios and categories, and naming the costs of the availability and performance tactics.

{% include flashcards.html id="architectural_tactics" %}

{% include quiz.html id="architectural_tactics" %}
