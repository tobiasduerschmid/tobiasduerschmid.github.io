# Architecture Studio

**Executable architecture models for design and learning**

Design proposal for review · 28 November 2026

## Abstract

Architecture Studio is a proposed browser tool for editing and evaluating software architecture. A designer assembles typed components and connectors, allocates their instances to physical resources, and specifies how requests enter and complete. One model drives four synchronized views and a headless discrete-event analysis. Reusable component and connector libraries expand into typed state transitions, messages, and resource operations. This makes the effects of policies such as round robin and least outstanding visible in timing, queueing, failures, and energy. Style rules check selected structural claims. Architectural tactics are parameterized design changes whose consequences are evaluated on declared workloads. Worked cases establish independent mathematical expectations for timing, energy, availability, and service scalability. The SEBook tutorial uses the same tool with supplied component behavior and fades guidance as learners take responsibility for architectural choices.

## Research question

Can a small executable architecture model make design choices about structure, interaction, workload, and allocation testable while keeping the assumptions visible to the architect and learner?

Three questions drive the design. Can meaningfully different policies share one event engine? Can the studio explain when a tactic shifts a bottleneck, protects a deadline, or introduces a new failure mode? Can a learner use the evidence to defend a revision when several architectures satisfy the brief?

The proposal uses an executable assembly as the source of truth, explicit elaboration for reusable libraries, and independent calculations for selected small cases. The first target is analysis of fixed deployments and bounded workloads, including microservice replica and load sweeps. Dynamic membership, autoscaling, and stronger completion operators have separate design obligations described below.

The numerical examples are hand calculations or closed-form oracles under stated assumptions. The experiment protocols specify what a future implementation would measure. The verification plan covers both the model's semantics and the inferences users can reasonably draw from its results.

<!-- page -->

## 1. Prior work and design commitments

*Documenting Software Architectures: Views and Beyond*, second edition, distinguishes runtime components and connectors from allocation to the environment. Table 3.1 and §3.2 (pp. 126-134) identify ports and connector roles. §4.4.1 (pp. 174-176) illustrates variation within publish-subscribe. §5.2 (pp. 193-195) treats deployment, Chapter 8 discusses behavior and traces, and §10.2 (pp. 353-355) addresses correspondence across views. The studio applies that distinction through explicit instance-to-host allocation and common identity across projections. Its four editable views are a tool-specific selection. [Clements et al., second edition](https://www.informit.com/store/documenting-software-architectures-views-and-beyond-9780321552686)

*Software Architecture in Practice*, third edition, specifies performance scenarios by stimulus, environment, response, and measure (§8.1, Table 8.1). Its resource, queue, replication, and load-distribution tactics (§8.2, pp. 135-142), scalability treatment (§12.1, p. 187), and discussion of brokers and service-to-database ratios (§§13.3 and 14.4) motivate the proposed experiments. The exercise links each tactic to an explicit change in a quality model. [Bass, Clements, and Kazman, third edition](https://www.informit.com/store/software-architecture-in-practice-9780321815736), [Bachmann, Bass, and Klein, architectural tactics](https://insights.sei.cmu.edu/documents/689/2002_005_001_14063.pdf)

AcmeStudio packages architectural elements and composition rules into styles and supports domain-specific analysis. A follow-up demonstration illustrates stochastic simulations over interaction paths. The studio adopts typed vocabularies and inspectable rules, then follows the paths instantiated by a designer's connections. [Schmerl and Garlan, ICSE 2004](https://www.cs.cmu.edu/afs/cs/project/able/ftp/icse04-acmestudio/acmestudio.pdf), [Schmerl, Butler, and Garlan, simulation demonstration](https://acme.able.cs.cmu.edu/pubs/uploads/pdf/simulator.pdf)

Palladio separates assembly, allocation, resource environment, usage, and service behavior. Becker et al. account for local demand separately from work delegated to a callee. Their audio-store case compared encoding cost with transfer savings. Measurements confirmed the predicted ordering under the tested workload. Heinrich's walkthrough (slides 17-18 and 37-52) and the published metamodel document those modeling boundaries. The studio adopts open usage and explicit model assumptions. [Becker et al., journal record](https://publikationen.bibliothek.kit.edu/en/1000086414), [WOSP case study, §7](https://sdq.kastel.kit.edu/heiko/Becker2007.pdf#page=9), [Heinrich, ICSA 2017](https://oceanrep.geomar.de/id/eprint/37439/7/6%20-%20Palladio.pdf#page=48), [Palladio metamodel](https://github.com/PalladioSimulator/Palladio-Core-PCM/blob/7335dcecf772d22f30571dc42594409b125336a5/bundles/org.palladiosimulator.pcm/model/pcm.ecore)

Tobias Dürschmid's supplied JPL deck, *Software Architecture Analysis with F′ & ROS*, shows typed reusable components, timed traces, and state-dependent handlers (slides 6-10 and 14-26). CompQAA supplies a small independent serial timing oracle. The studio proposes a separate execution model in which a blocking callee consumes its own allocated resources. [F′ user guide](https://fprime.jpl.nasa.gov/v4.4.0/docs/user-manual/overview/03-port-comp-top/), [CompQAA oracle, private reference](https://github.com/tobiasduerschmid/CompQAA/blob/30cacbb6e250cb049a1b74671b6452730d87ed3e/src/test.py#L97-L103)

<!-- page -->

## 2. A canonical model with four views

Write the design as **D = (T, I, K, H, α, U, O)**. `T` contains component types with named ports and behaviors. `I` contains instances referencing those types. `K` connects typed output ports to input ports through declared roles and protocols. `H` describes physical hosts. `α` maps each execution instance to one host and supplies instance-level queue settings. `U` specifies boundary input streams. `O` names the observable output or assertion against which requests are evaluated. The experiment adds a seed, observation window, and replication count. A style claim references a named scope of this graph.

**Table 1. Four projections of the same versioned design.**

| View | Editable information | Cross-view identity |
| --- | --- | --- |
| Component and connector | Types, instances, directed port bindings, protocol parameters, scoped style claims | Instance ID, type ID, port ID, connector ID |
| Component behavior | Initial local state, input guards, outcome weights, service, ordered emissions and timers | Type ID and the same port IDs used in assembly |
| Usage and observations | Typed request class, boundary input, arrival law, active window, deadline and completion | Input and output addresses in the assembly |
| Deployment | Instance placement, finite lanes and queues, host fault processes, power | Instance ID from assembly and explicit host ID |

A port signature gives its direction and event schema. Stable IDs anchor diagnostics and map runtime trace points back to all four views. Validation checks uniqueness, type compatibility, legal role multiplicity, declared allocation, finite quantities, probability mass, and reachable executable handlers. An open output is legal. An omitted path to a completion observer can be explored and exposed by a run. Deleting a bound port requires an explicit repair. Layout coordinates belong to the view and have no runtime effect.

An open usage source can inject once, periodically, or after independent exponentially distributed interarrival intervals. Each source declares its start and optional exclusive stop. The horizon retains events at its endpoint. Use milliseconds in the model, joules for energy, and watts for power. Display rate and time conversions explicitly.

### Relationship to SEBook's existing editors

Use a native executable document for the model. The existing C4 and ArchUML tools inform the editing model and can project structure and deployment from the same semantic data. A view edit commits a validated change to the canonical record. An editable C4 diagram alongside a separate simulator graph would require synchronization of topology, ports, and allocation. A projection of the executable model keeps that information authoritative in one place.

<!-- page -->

## 3. Styles and connector protocols

A **style profile** declares permissible element and connector roles, how ports attach, and structural predicates over a selected subgraph. The profile can supply defaults when the author chooses a connector. The saved connector parameters then determine behavior. Style rules report the offending roles and paths. A style claim carries its scope and profile version, so a designer can test a slice of a larger system that uses several styles.

For a **brokered worker** slice, submission binds a producer to the broker's typed ingress. The broker's delivery role binds to worker ingress ports. A direct producer-to-worker shortcut can type-check and beat a deadline while violating the declared style. A conformance diagnostic should point to that shortcut. Conversely, routing through the broker can satisfy the style and fail a deadline under load. The two observations answer different questions.

For a **pipes and filters** exercise, a profile can require directed typed handoffs and no cycles within the selected pipeline. Other profiles can admit feedback. For **publish-subscribe**, a profile can require a typed publication channel and independent subscriber bindings. A static rule checks these modeled relationships. An explicit broker, fan-out cost, queue depth, ordering, overflow, and subscriber health still belong to the runtime design. [Garlan and Shaw, architectural styles](https://www.sei.cmu.edu/library/an-introduction-to-software-architecture/)

**Table 2. Examples of connector contracts expressed by the model.**

| Contract | Routing and release condition | Capacity and failure |
| --- | --- | --- |
| Blocking call | A typed caller offers work to one callee. It resumes after a terminal outcome. | Sender retains its logical slot and frees its processor lane while waiting. A full or down destination rejects. Failure is explicit and retry requires a modeled rule. |
| Queued handoff | One typed offer per declared recipient. The sender resumes after admissions settle. | Each recipient's finite queue is shared with other arrivals. One rejected branch need not cancel another. Acknowledged admission and completed service are distinct events. |
| Load-balanced offer | One target chosen from an ordered pool by a declared policy. | Eligibility is determined at the decision instant. Admission is rechecked at delivery. A rejected attempt terminates unless an explicit retry policy applies. |

Bindings specify direction, event schema, multiplicity, delay, and the relevant admission and terminal events. A link delay is a time to delivery attempt. A finite-bandwidth broker or network can be modeled as explicit capacity and service where needed. Queues have a declared overflow decision. The initial contracts use rejection with a trace event. Durable delivery, failover with replay, and adaptive backpressure each need their own state, failure assumptions, and oracles.

<!-- page -->

## 4. The executable kernel

The runner state contains the clock, pending events, local states, queues, jobs, and host states. A transition is keyed by a typed input or timer. **Select** a guard, **sample** one weighted alternative, and **apply** its ordered actions. Initial state is explicit, guards have a unique interpretation, and alternatives sum to one. State updates and reservations are atomic. The earlier technical memo's stateless handler is shorthand for a singleton state and one always-enabled transition. A chosen outcome can emit several events.

The primitive vocabulary includes state assignment, scheduling a timer, offering a typed message to a binding, admitting or rejecting a job, acquiring and releasing an execution lane, and publishing a terminal event. Inputs and control events have declared admission rules. An instance retains its logical job slot while an ordered call or an admission is pending. A host lane is charged during its own service intervals. The callee is charged at its own allocation. A timed action can model a decision, serialization, or telemetry cost so that library behavior competes for resources.

Queue admission checks the current host and instance state at delivery. A waiting capacity of zero permits an immediately runnable job. Among ready heads of eligible queues on a host, dispatch the oldest admitted job first. Events have a deterministic order by time, priority, and sequence. At the same time, apply host changes first, release completed service and account for any already-delivered terminal events next, then process arrivals and routing decisions. A generated event is always causally after its generating event, even at the same clock time.

An input creates a root request ID. Each attempt carries that root and a fresh invocation ID with its parent. Admissions, rejections, service completions, aborts, and replies are correlated to the attempt. A `queue` publication duplicates causal context across recipients. A `call` makes subsequent sender actions depend on a terminal status. The base call can resume after a failed attempt. A component that represents business success must check the status or produce an explicit success observation. An invocation that is accepted receives at most one terminal status, subject to modeled loss of the return message.

One failure process applies to every instance on a physical host. A failure aborts the host's active, waiting, and blocked jobs. An in-transit send can still arrive. Repair starts with empty queues and declared restart state. A late result cannot resurrect an aborted invocation. Causal IDs and restart epochs distinguish late replies from current work. A bound on event work stops runaway feedback with an incomplete-run diagnostic. An optional trace display limit affects display only.

<!-- page -->

## 5. Library elaboration and composition

A library occurrence has typed boundary roles, finite parameters, an internal template, and an initialization contract. The author can expose it as a component or a connector. A library creates no opaque scheduling rule in the runner. Define **E** to replace each occurrence with a finite kernel graph. A balancer can expand to a routing controller and the same offer, admission, and reply events available to ordinary components.

1. Check each actual role against the declared type, direction, and multiplicity. Expand finite port families from parameters such as an ordered list of worker bindings.
2. Give private objects names derived from occurrence path and local ID. Bind declared host references to explicit physical IDs. Preserve aliasing when two occurrences use the same host.
3. Substitute boundary bindings without changing event schemas, units, root IDs, or parent invocation relations. Preserve external endpoint identities. Emit a mapping from kernel names back to source occurrences and roles.
4. Seed probability streams by replication and stable logical origin. Expanding or renaming private IDs leaves those stream identities unchanged. Duplicate occurrences have separate local state and streams unless they explicitly share a modeled resource or source of randomness.

Let `πB` project a kernel trace onto the enclosing boundary `B`. The projection can hide bookkeeping messages while retaining observable payloads, order, timestamps, delivery outcomes, and effects on shared resources and failures. A nested model's operational meaning is the projected execution of `E`. The useful compositional property is that expanding an assembly yields the same kernel graph, up to private renaming, as expanding its parts and then connecting their corresponding boundaries. The claim requires disjoint private namespaces, explicit alias preservation, unchanged units and event priorities, and stable ownership of random streams.

**Proof obligation.** Couple two such flattened graphs by their name correspondence, experiment inputs, and random streams. Start with corresponding local and resource states. At each minimum event, corresponding guards, draws, and admissions produce corresponding state updates and new events. The induction preserves observable histories up to the declared bound. Validate this property with independently constructed flat fixtures, including repeated library occurrences, a shared host, and a stochastic choice. The definition supplies the intended semantics. The checks validate the implementation of expansion and the kernel.

Interface compatibility permits replacing a library that satisfies the same port and delivery contract. Timed observational equivalence is stronger. It requires equality in law of the projected observations in the allowed contexts. Under a chosen deterministic coupling, replay can compare individual traces. Two policies may preserve the same functional outputs and differ in order, loss, latency, power, or shared-host effects.

<!-- page -->

## 6. Load-balancer libraries

Expose `Work` ingress, typed worker offer roles, terminal status, and optional `Health` or `QueueSample` ingress. `offer(Out<Work>, payload, parent)` schedules delivery and returns a fresh invocation ID. Later admission and terminal events refer to that ID. Each decision sees one atomic snapshot and commits bookkeeping before any reply can arrive. The earlier fixed `dispatch` rule is one possible policy in this library.

**Table 3. Policy rules at an eligible pool snapshot.**

| Policy | Guarded choice and state change |
| --- | --- |
| Round robin | Initialize cursor `c = 0`. Scan `(c+j) mod n` over all `n` roles for the first eligible `i`. Offer once and set `c := (i+1) mod n`. Rejection still advances the cursor. |
| Uniform random | Draw once from a named stream. Give each of the `k` eligible roles probability `1/k`. A weighted variant normalizes declared positive weights over that same set. |
| Least outstanding | Minimize local pending offers plus accepted work, breaking ties by role order. Register the returned ID before the next event. Remove it once on the corresponding rejection, completion, or abort. |
| Least reported queue | Minimize the last valid queue sample. Declare sampling interval, transport, expiry, and the tie rule. An instantaneous probe is a distinct experimental assumption. |

Membership-only eligibility uses configured workers. Health-aware eligibility requires a current positive report, including at initialization. An empty pool rejects. Admission can still reject at delivery because a queue filled or a host failed. The default makes one attempt. Retry needs explicit limits and duplicate handling. A restart clears the local ledger, which can underestimate surviving work until observations catch up.

### A hand-derived policy discriminator

Two online replicas `A` and `B` each have one service lane and one waiting place. Three requests arrive at 0, 0.1, and 2 s, with service demands of 5, 1, and 1 s respectively. Here demands are request classes with the same service profile on both replicas. Service is first in, first out. Offers and terminal messages have zero delay. Both policies initially choose `A` and then `B`. At 2 s, the first request is still at `A` and `B` reported completion at 1.1 s. Round robin offers the third request to `A`, which finishes it at 6 s (4 s latency). Least outstanding offers it to `B`, which finishes at 3 s (1 s latency). Delayed completion telemetry can erase the second policy's advantage. The same fixture also tests that queue space is evaluated at admission.

<!-- page -->

## 7. Tactics as checked changes

A tactic is a parameterized edit and a testable hypothesis about a quality response. Its description names the input pattern, applicability conditions, exact model changes, preserved obligations, and relevant experiments. On the initial editor, the designer can propose the edits manually and compare snapshots. A later tactic library can emit the same validated edits as a previewable patch. Both paths invoke the same structural checks and event engine.

**Table 4. From a tactic to editable model fields and evidence.**

| Tactic | Preview of the change | Evidence and plausible counterexample |
| --- | --- | --- |
| Replicate and distribute | Add `n` instances of a compatible type, bind them to a single-delivery dispatcher, and allocate them to named hosts. Check the fault-domain policy. | Compare response and energy under the same arrivals. Under a host outage, check remaining service paths. Extra replicas on a saturated host can leave effective capacity unchanged. |
| Increase waiting capacity | Increase `queue` at a named input owner and retain the same scheduling and rejection rule. | Compare rejection, waiting, and tail latency. A larger queue can admit jobs that still miss the deadline and extend the time to drain a burst. |
| Decouple an optional action | Replace a blocking branch by an accepted queued offer to a separate consumer. Declare admission delay, buffer, and delivery obligations. | Check the original completion and the new branch separately. A slow consumer can fill the queue and lose work even while the original path meets its deadline. |

### A relay revision with a disconfirming case

For a flagged frame at time zero, decoding finishes at 820 ms. The shared forwarder offers the alert before continuing to the existing archive. The slow alert takes 1,200 ms and the archive write 10 ms. With a direct blocking offer and zero transport, the alert completes at 2,020 ms and the archive at 2,030 ms. With a 10 ms queued admission and available workers, the archive completes at 840 ms and the alert at 2,030 ms. The proposed limits are 1,200 ms to archive and 2,500 ms to alert. Both variants meet the alert limit in this trace. The blocking variant misses the archive limit.

Test the queued variant under a sequence of flagged arrivals reaching the consumer at 0, 100, and 200 ms relative to its first offer. If the first service takes 1,200 ms and only one alert can wait, the third is rejected. The archive path can still progress. The functional assertion must catch the missing alert by request ID. A publish-subscribe label or a successful archive deadline gives no evidence of that alert's delivery. This is the intended separation between structural conformance, the chosen protocol, and the tactic's measured effects.

<!-- page -->

## 8. Exact timing oracles

The following compact design uses the stateless shorthand. A single request passes through two stages, each choosing 1 or 2 ms with probability 0.5. The stages draw independently, the serial route has zero delay, there is no other traffic, and the shared lane is always up. The model makes the input and the completion observation explicit.

```json
{
  "version": 1, "title": "Serial timing oracle",
  "types": [{"id": "Stage",
    "inputs": [{"id": "in", "event": "Item"}],
    "outputs": [{"id": "out", "event": "Item"}],
    "handlers": [{"input": "in", "outcomes": [
      {"probability": 0.5, "durationMs": 1, "emit": ["out"]},
      {"probability": 0.5, "durationMs": 2, "emit": ["out"]}
    ]}]
  }],
  "hosts": [{"id": "cpu", "slots": 1, "mttfMs": null, "mttrMs": null,
             "idleW": 0, "activeW": 0, "downW": 0}],
  "instances": [{"id": "a", "type": "Stage", "host": "cpu", "queue": 1},
                {"id": "b", "type": "Stage", "host": "cpu", "queue": 1}],
  "connections": [{"id": "ab", "from": "a.out", "to": "b.in",
                   "mode": "queue", "delayMs": 0}],
  "workloads": [{"id": "one", "target": "a.in", "schedule": "once",
    "startMs": 0, "intervalMs": null, "untilMs": null,
    "completion": "b.out", "deadlineMs": 3}],
  "experiment": {"horizonMs": 4, "replications": 64, "seed": 17}
}
```

**Table 5. Exact end-to-end duration for the serial design.**

| Duration | 2 ms | 3 ms | 4 ms |
| --- | --- | --- | --- |
| Probability | 0.25 | 0.50 | 0.25 |

The mean is 3 ms, the range is 2 ms, the variance is 0.5 ms², and standard deviation is about 0.707 ms. A deadline of 3 ms is met with probability 0.75. The JPL slide 17 handler with outcomes 10 and 15 ms at probabilities 0.9 and 0.1 has mean 10.5 ms, range 5 ms, variance 2.25 ms², and standard deviation 1.5 ms.

For independent branches with a completion barrier, the probability that both are done by time `t` is the product of their separate cumulative probabilities at `t`. A shared queue, resource, or fault can invalidate independence. An ordinary observation of the first matching output is a different completion rule. General assemblies use execution and trace composition, with closed-form results for qualified submodels and verification oracles.

<!-- page -->

## 9. From boundary demand to a run distribution

Fix a design and an experiment. Draw offered input classes and times from the usage model, physical-host changes from the fault model, and outcomes from the enabled local distributions. With the event order fixed, those drivers induce a distribution over timed, correlated traces of the elaborated design. The runner evaluates a measurement as a function of a trace and its observations. For a particular offered request, the deadline indicator is 1 if the required output and correctness assertions hold by its deadline and 0 otherwise. Energy is a reward accumulated over occupied and idle resource intervals. Statistical estimates average these quantities over the stated sampling units.

### A two-class boundary calculation

For an offered request selected according to the demand mix, write `pⱼ` for the chance that it belongs to boundary class `j`. Then `P(correct by d) = Σⱼ pⱼ × P(correct by d | j)`. The weights are shares of offered requests, including those later rejected. If light requests make up 80% of offers and meet the deadline with probability 0.99, and heavy requests make up 20% with probability 0.80, the combined probability is `0.80 × 0.99 + 0.20 × 0.80 = 0.952`. Missing, late, lost, and rejected requests each contribute zero. The class probabilities in this example are supplied assumptions. In an experiment, each measured class probability conditions on the other traffic and resource contention in the same model.

Forked events inherit the same request class, parent history, and any shared host state. If two branches both require the same host to be up and its readiness probability is 0.90, the probability that host readiness allows both branches is 0.90. Multiplying the marginal probabilities would give 0.81 and would describe two independently failing hosts. Likewise, drawing a new request class independently after a fork would change the usage model. Independent draws belong to declared independent choices, while shared causes travel with the request or resource model.

<!-- page -->

## 10. Deployment and energy under the same load

Consider a short relay burst of four batches received at 0, 50, 100, and 150 ms, with a 2 s observation horizon and the same 1,200 ms archive target. Every batch uses 820 ms of decoder service and a 10 ms write on a separate archive host. The assigned decoder tier has one lane per physical host and no other work. A single-delivery dispatcher chooses an immediately runnable replica when one exists. When all are busy, the fourth job waits at the first decoder, which has a waiting place. The measured tier's hosts draw 10 W each while up plus 20 W per occupied lane.

**Table 6. Four-arrival hand trace and energy for the decoder tier.**

| Quantity | Three hosts and three decoders | Four hosts and four decoders |
| --- | --- | --- |
| Decode starts (ms) | 0, 50, 100, 820 | 0, 50, 100, 150 |
| Archive finishes (ms) | 830, 880, 930, 1,650 | 830, 880, 930, 980 |
| Receipt-to-write latencies (ms) | 830, 830, 830, 1,500 | 830, 830, 830, 830 |
| Mean and largest latency | 997.5 ms and 1,500 ms | 830 ms and 830 ms |
| Writes within 1,200 ms | 3 of 4 | 4 of 4 |
| Decoder-tier energy over 2 s | 125.6 J | 145.6 J |

The tier uses 4 × 0.820 s = 3.28 lane-seconds in both designs. The incremental energy is 20 W × 3.28 s = 65.6 J. Base energy is 60 J or 80 J across the two-second horizon. Sum independent physical hosts exactly once, then add the common antenna and archive energy if comparing full-system energy. For a separate energy oracle, 73 W for 2 s uses 146 J. Six seconds at 10 W followed by four at 30 W uses 180 J.

Four replicas on three one-lane hosts provide a counterexample to a replica-count claim. In the stated placement and traffic the fourth batch still waits for a physical lane, despite an idle logical replica. Replication can increase available throughput and reduce waiting while leaving individual service demand at 820 ms. The short trace is a workload-specific prediction. An ideal capacity estimate treats each dedicated worker as approximately 1.22 batches/s and assumes a sufficient supply of work, no failures, and no downstream bottleneck.

<!-- page -->

## 11. Shared hosts, availability, and repair

Place two equivalent replicas between an always-up dispatcher and an always-up completion observer. Define service readiness as at least one operational route through a replica. Assume the dispatcher can see current health for this calculation and can select an up replica, resources are available, and failover takes zero time. A physical host has exponentially distributed up and repair durations with means 90 h and 10 h, independent across hosts. Co-located replicas share exactly one host failure process.

**Table 7. Closed-form results for two placements.**

| Quantity | Two replicas on one host | One replica per independent host |
| --- | --- | --- |
| Long-run service readiness | 90 / (90 + 10) = 0.90 | 1 − (0.10)² = 0.99 |
| Mean time to first service outage, all hosts up initially | 90 h | 540 h |
| Mean service outage until readiness is restored | 10 h | 5 h |

For separate hosts let `λ = 1/90 h⁻¹` be the host failure rate and `μ = 1/10 h⁻¹` the repair rate. Let `m₂` and `m₁` be the mean time to first service outage with two and one hosts up. From two up, the next host failure takes mean `1/(2λ)` and leaves one up. From one up, the next event has mean `1/(λ+μ)` and is a repair with probability `μ/(λ+μ)`. Thus `m₂ = 1/(2λ) + m₁` and `m₁ = 1/(λ+μ) + μm₂/(λ+μ)`. Solving yields `m₂ = (3λ+μ)/(2λ²) = 540 h` and `m₁ = 495 h`. A service outage ends at the first of the two independent repairs, with mean `1/(2μ) = 5 h`. The next ready interval starts with one host up, so `495/(495+5) = 0.99` gives the same steady-state readiness.

Reliability over a horizon concerns the first interruption. For the shared host initially up, its probability of surviving 90 h without interruption is `exp(−1)`. A different example separates readiness from request success. Two independent 99%-available hosts give readiness 0.9999 under perfect routing. A blind 50/50 first attempt reaches an up host with probability 0.99. Co-location also gives readiness 0.99. Shared power, a failed gateway, stale signals, or exhausted queues can change these results. Group fault domains explicitly when available. In the initial kernel, equal host IDs share a process, and different host IDs use independent processes. Model richer dependencies through explicit common-fault events when supported. [NASA probabilistic risk assessment, Appendix B](https://ntrs.nasa.gov/api/citations/20120001369/downloads/20120001369.pdf), [Palladio reliability model](https://www.koziolek.de/docs/Brosch2011-IEEE-TSE-preprint.pdf)

<!-- page -->

## 12. Scaling a microservice assembly

Model checkout as a gateway, a pool of checkout replicas, an inventory service, a database, and a completion observer. Each request visits one checkout replica, then makes two ordered inventory calls, a read and a reservation. Each inventory visit has one database call. The checkout replica retains its logical slot across both calls. The observer correlates replies with original requests. A successful checkout assertion requires two successful inventory operations and one reply for the same request. A failed call that unblocks its caller cannot provide that evidence on its own.

**Table 8. Checkout model records and no-contention demands.**

| Runtime role | Behavior and bindings | Allocation and waiting places |
| --- | --- | --- |
| Gateway | 10 ms, then dispatch one checkout | One lane, 64 waiting |
| Checkout | 40 ms, blocking read and reservation, then reply | `n` single-lane hosts, 16 waiting each |
| Inventory | 5 ms then one blocking database call per visit | Two instances on one two-lane host, 16 waiting each |
| Database | 10 ms per visit, one logical handler | One separate lane, 32 waiting |
| Observer | Typed reply collector, 0 ms service | Healthy separate lane, 64 waiting |

Each checkout is pinned to one inventory replica, balanced across both for even `n`. For sustainable throughput `X`, a resource with `m` lanes and demand `D` seconds per request requires `X × D ≤ m`. The gateway caps throughput at 100/s. Checkout occupies at least 70 ms per request, inventory 15 ms per visit, and the database 10 ms per visit. Two inventory and database visits occur per request. These healthy-system upper bounds omit queueing and overhead. [Denning and Buzen, operational analysis](https://www.columbia.edu/~ww2040/8100S12/DenningBuzen1978.pdf)

**Table 9. Capacity upper bounds at fixed placement (completed requests/s).**

| Checkout replicas | Checkout limit | Inventory limit | Database limit | System upper bound |
| --- | --- | --- | --- | --- |
| 1 | 14.29 | 33.33 | 50 | 14.29 |
| 2 | 28.57 | 66.67 | 50 | 28.57 |
| 4 | 57.14 | 66.67 | 50 | 50 |
| 8 | 114.29 | 66.67 | 50 | 50 |

At four checkout replicas the binding cap moves to the database. Lanes help when the handler can use them. The single database handler stays serial on a wider host. With database demand reduced to 5 ms per visit, checkout at `n = 4` becomes the 66.67/s upper bound. Both inventory replicas share one fault domain.

<!-- page -->

## 13. The replica and load sweep

Propose a checkout service target under a declared healthy environment and open arrivals. At least 99% of offered checkouts should complete correctly within 200 ms, the conditional 95th percentile should be at most 150 ms, and the measured success throughput should be at least 99% of the offered rate over the observation window within a declared tolerance. Count rejections and unresolved work. A separate outage scenario removes the shared inventory host and tests service recovery and the truth of failure responses. These are example operational targets for review.

Sweep checkout replicas `{1, 2, 4, 8}` and Poisson offered rates `{10, 25, 40, 55, 70}` requests/s. Compare round robin and least outstanding with the same arrival and physical fault streams, topology, service demands, queue limits, and observations. Run a reference pair with zero control cost, then use measured or declared telemetry delays and routing demand to estimate their effects. At 55/s, adding checkout replicas leaves the healthy database's 50/s cap in place. At 40/s with four replicas, the upper bound permits the target. A simulated run must still check tail latency, routing, and contention. Large microservice benchmarks motivate measuring tails under load. [Gan et al., ASPLOS 2019](https://www.csl.cornell.edu/~delimitrou/papers/2019.asplos.microservices.pdf)

For a small deterministic check, use requests at 0 and 40 ms and observe through 200 ms. The one-replica checkout completes at 80 and 150 ms. Two checkout replicas complete at 80 and 120 ms because the second's calls begin after the first releases the database. Both traces produce 10 completions/s over the 200 ms window and 20% database utilization. With a 100 ms test deadline, success is 1/2 versus 2/2, and the two-point nearest-rank 95th percentile is 110 versus 80 ms. At 10 W base per checkout host and 20 W incremental, checkout-tier energy is 3.6 versus 5.6 J. These are trace-derived hand calculations.

The planned experiment table reports offered and successful rates, latency quantiles, on-time fraction, busy lane fraction and queue saturation per host, rejections by cause, energy, and optional cost from supplied rates. Default trial settings can start with 30 s warm-up, 120 s of observation, and 1 s of drain. Use 30 independent replications per cell as a planning value. Evaluate budget and sensitivity to longer windows. Count completions in the measurement window for throughput. Use arrivals in that window and their retained drain results for latency and deadline measures. Compare paired differences across replications when common input streams are used.

Report a **feasible envelope** over the tested grid, with each configuration's largest evidenced offered rate that satisfies the declared criteria. Uncertain cells remain unresolved. Scale-out and scale-up are fixed design changes in this sweep. An autoscaler would require a sampling policy, startup time, changing membership, and a no-disruption criterion. It is a separate dynamic model.

<!-- page -->

## 14. Estimands and model limits

**Table 10. Reported statistics and their denominators.**

| Quantity | Estimand or rule |
| --- | --- |
| Local execution law | Exact weighted summary of positive-probability durations for a declared handler or guard case. Report minimum, maximum, mean, peak-to-peak variation, and population standard deviation. |
| Observed service and latency | Summarize completed local service or first matching output by the horizon. End-to-end latency includes waiting, transfer, and dependent calls. Report observed extrema, mean, range, standard deviation, and tail quantiles with counts. |
| Deadline success and throughput | For deadline `d`, count an arrival at `t` when `t+d` is within the retained horizon. A missing output in a complete window fails. Later arrivals are right-censored for this statistic. Throughput counts valid completions per second in the observation window. |
| Service readiness | Time fraction with a path between nominated boundary ports through up hosts and positive-probability transitions. Defined per input and output. Request success additionally depends on behavior, routing, load, and time. |
| Failure and repair | For initially ready trials, estimate mean time to first readiness loss restricted to horizon `H` by averaging `min(T,H)`. Count censoring separately. Average complete outage durations for observed mean time to repair and count outages still open. |
| Energy and utilization | Integrate host power once. While up, use base watts plus occupied-lane watts. While down, use down watts. Utilize lanes by dividing occupied lane time by available lane time over the declared window. |

The local duration extrema are exact for their declared distribution. Observed extrema from a run describe its finite sample. A finite sample of complete repairs tends to favor shorter outages under censoring. Empty observations leave the corresponding estimate unavailable. For bounded nondegenerate run summaries, use an approximate 95% Student interval over independent replications. Publish the contributing run count, seed policy, window, and conditioning. Identical observed replications give a point estimate with an uncertainty caveat. A point estimate or a confidence interval cannot account for a wrong model or parameter.

Poisson arrivals, exponential host failure and repair, and power per lane are explicit assumptions. Closed populations, state-dependent or common-cause fault distributions, in-service preemption, exactly-once delivery across failures, and automatic fork joins require more model primitives or policies. For the initial completion rule, each usage stream names one output and completion is its first matching emission for that input's request ID. Count duplicates separately. Composite success can use a stronger trace assertion. [Law, simulation output analysis](https://informs-sim.org/wsc80papers/1980_0034.pdf), [Palladio energy study](https://www.fortiss.org/forschung/ergebnisse/publikationen/details/predicting-energy-consumption-by-extending-the-palladio-component-model)

<!-- page -->

## 15. Headless analysis and formative use

The proposed TypeScript library owns validation, elaboration, simulation, and estimation. It consumes versioned data and returns structured results without using a browser, storage, or the UI. The browser worker and a Node caller use the same library. A reproducible JavaScript build serves the browser tool. The editor displays the model, traces, diagnostics, and a table of experimental configurations. Results carry model and experiment fingerprints. An accepted semantic edit marks the previous result stale. The user can retain it as evidence tied to its own revision.

```ts
analyzeArchitecture(model: ArchitectureModel, options: Experiment)
  : AnalysisResult
analyzeExactArchitecture(model: ArchitectureModel)
  : DeclaredHandlerAndHostLaws
analyzeSweep(model: ArchitectureModel, grid: SweepSpecification)
  : ExperimentTable
```

`Experiment` specifies seed, replications, horizon and, for sweeps, observation and arrival-stop windows. `AnalysisResult` includes diagnostics, exact quantities where qualified, workload and host estimates, counts, status, and trace entries with source IDs. A planned sweep expands named typed overrides such as replica count, per-service allocation, arrival rate, and policy. Each cell runs an explicit model through the same analyzer. Retain provenance and expose the observed feasible envelope. Treat budgets, incomplete trials, and missing estimands as visible states.

### Tutorial settings and feedback

In the proposed relay story the learner plays the architect and receives the components' internal behavior. A short authored narration pauses at a cue for stakeholder dialogue or editing. The notebook holds observations and questions. Interviews, replay, and the in-context SEBook library preserve the current architecture and tutorial position. An optional on-device classifier can select authored interview topics from free-text questions. Topic choices provide the same facts when the model is unavailable.

Episode 1 allows one supported edit to decoder capacity and asks for a prediction. Episode 2 adds a host-maintenance concern and asks the learner to compare allocations. Episode 3 adds live alerts for flagged frames while retaining archiving. Earlier obligations remain visible, and topology, notes, and evidence carry across episodes. An author can lock supplied profiles and fixture workloads, define editable parameters, publish requirements, and choose how much guidance to reveal.

Assertions cover structure, observable behavior, and quality under specified workloads. For example, report the flagged request whose alert was lost and point to its full admission queue. Ask the learner to inspect the oldest waiting item, make a revised prediction, and try an alternative. Offer a separate independent transfer prompt and review predictions and trade-offs as formative evidence. Hidden variations test a submitted design under declared requirements. They serve a different purpose from assessing the student's independent reasoning.

<!-- page -->

## 16. Verification and validation plan

**Table 11. What the evidence must establish.**

| Verification level | Independent checks |
| --- | --- |
| Model and style | Reject wrong directions, incompatible events, duplicate IDs, mixed routing policies, invalid probability mass and undeclared allocation. A broker-bypass fixture should fail the style rule even when its timing passes. |
| Event kernel | Check the serial distribution, stochastic branch mass, fan-out, causal event IDs, host contention, zero-wait admission at the completion boundary, failed in-flight work, and a delivery at the exact cutoff. |
| Elaboration and policies | Compare flat and elaborated traces and statistics. Cover two library occurrences, explicit aliasing, random-stream ownership, and preserved quantities. Use the round-robin discriminator and introduce stale health, competing arrivals, and full or empty pools. |
| Measures | Check the JPL handler moments, the two relay energy calculations, and the shared-host and independent-host oracles. Compare request-conditioned outcomes with structural readiness. Verify observed-versus-censored denominators and empty estimates. |
| Editor and interoperability | Run two independent models, edit topology or behavior, and repeat after import, refresh, and export. Verify saved drafts and stale-result handling. Check keyboard-only editing, textual traces, captions, both screen palettes, and accessible light-print output. |

Validate predictions against a small independently instrumented queueing or microservice example with recorded input, deployment, and resource measurements. Fit parameters on one workload and compare the predicted ordering, tail latency, rejections, and throughput on other workloads. Report model discrepancy separately from Monte Carlo uncertainty. Repeat the sweep near the claimed envelope and after perturbing service demand, telemetry delay, and common-fault assumptions. A trace can explain which mechanism changes a decision even when numerical estimates are sensitive.

For the tutorial pilot, observe whether learners can elicit a requirement, state a prediction, trace an outcome to architecture, and justify a revision. Include learners using the text and keyboard paths. Compare the explanations after the scaffold fades and after an independent transfer prompt. Review these observations with the instructor before making claims about learning.

### Decisions for review

Confirm the version boundary between simple handlers and the guarded kernel, the health telemetry and routing contracts needed by the first two libraries, and the observations that count as completed service in faulted cases. Choose a calibration workload and decide which sweep options belong in the first editor. The relay brief and numerical targets remain illustrative.
