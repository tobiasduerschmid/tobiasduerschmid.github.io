# Architecture Studio usability redesign

1 December 2026 · Proposal for review

Architecture Studio at `/SEBook/tools/architecture-studio` teaches seniors in a software engineering course to model, evaluate, analyze, and improve a software architecture. Its engine is capable, and its editor makes students work to find that out. This proposal changes the editor so that the method is visible on the screen: what to model next, how the views relate, what a run showed, and which change to try. The simulation semantics stay as they are.

## What a first-time student meets today

These findings come from walking through the live tool as a student would, on the relay example and on a new design.

- **A new design is a blank canvas** with one button, *New component*. Nothing says that a component needs behavior, a host, and a workload, or where each of those is edited. *Run readiness* lists what is missing only after the student opens it.
- **The views are separate worlds.** Architecture does not show where a component runs or where requests enter. Workloads redraws the components as an unconnected stack, so the path from entry to completion is not visible. *Library* is the fourth tab, although component types come first.
- **A workload is three unexplained handles** on a box: *Inject at input*, *Observe completion*, and *Check output*. Its card shows the schedule kind and deadline but not the rate. Arrival timing is entered as an interval in milliseconds inside a closed disclosure. The default is one request.
- **Results are about twenty tables** on a page six screens long. The one summary card gives counts. Nothing names the bottleneck, separates waiting from processing, or points from a number back to the element that produced it.
- **Behavior needs four nodes and three wires** for the simplest handler (input, handler, outcome, output). Elements added from the palette land on top of existing ones. A new component always creates a new type. That a palette button such as *Decoder* reuses an existing type's behavior is not stated anywhere.
- **Styles and tactics are two forms under the Analysis menu.** A style is a "claim" whose roles are bound in multi-select lists. The canvas never shows a style. Changing style means rewiring by hand, and the three tactics are reachable only from that form.
- **Connectors exist twice.** A wire has a *mode* (queued, blocking call, dispatch). A typed connector with roles and a protocol exists too, but the student must first declare its type in the Library, then place it, then attach each port.

## Goals

1. A student who opens a new design can see what to do next at every point until the first result.
2. Each view shows how it connects to the others.
3. Defining a workload reads like writing a quality attribute scenario.
4. After a run, the first screen answers three questions: did the design meet its response measures, what limits it, and what could be changed.
5. The common behavior edits take one or two actions, and existing behaviors are reusable on purpose.
6. A student can change a connector's type, check a style, and try a tactic from the element they are looking at.
7. Every interaction between components is a typed connector with roles, attachments, and properties, as in Acme.

## Non-goals and anti-goals

- The simulator gains measurements (see Results). Two changes to simulated behavior were added after the audits, both at the user's request: the eight connector corrections (plan Task 1b) and the site-based network (section 7). The version 1 document only gains optional fields, and the DSL only gains the declarations those fields need.
- No new engine tactics or style profiles in this change.
- No tutorial content. The lesson at `/SEBook/tools/architecture-studio-lesson` stays as it is. Its sixteen frames are screenshots of today's editor, so they will show the old screens until they are recaptured with `scripts/tools/capture-architecture-studio-lesson.js`. Recapturing is a follow-up, because the script's selectors and the narration's timing need their own review.
- The redesign must not hide existing capability. Every table, form, and tool stays reachable.
- It must not add a second notation. UML component, deployment, activity, state, and sequence notation remain the visual language.
- It must not persist new data in the browser. New view state lives for the page session only.

## Constraints

- WCAG 2.2 AA on every surface, in light, dark, and print. Text at paragraph size. Presentation in CSS modules.
- The 223 unit tests and 119 browser tests for the Studio pass today. They are the regression net. Tests change only where this proposal changes the specified behavior.
- The Studio's sources are independent of the rest of the site, so the change stays inside `js/architecture-studio/`, `css/architecture-studio*.css`, the include, the head's stylesheet list, the tests, and the docs.

## Approaches for first-class connectors

**A. One connector concept in the editor, over the two existing records (chosen).** The document keeps `connections` and `connectorInstances`. The editor presents both as connectors with a type, roles, attachments, and properties. A standard catalog of connector types is always in the palette. Any connector can be changed to another type, and the editor converts the record. The simulator sees only documents it already accepts, so its results stay correct.

**B. Migrate the document so that every interaction is a connector instance.** This is the purest Acme model. It changes the document version, the DSL, validation, the tactic rewrites that operate on point bindings, 27 examples, and most tests, and it puts the simulator's inputs at risk. The student would see the same thing as in A.

**C. Add a catalog of connector types to the palette and leave wires as they are.** This removes the Library detour but keeps two concepts on screen, and a wire still could not become a publish–subscribe bus without being redrawn.

A gives the student B's model at C's risk. The record split remains visible only in the JSON and DSL, where it already is.

## Design

### 1. A design path and connected views

- **Design path.** A strip under the view tabs lists the steps of the method in order: Components, Connectors, Behavior, Deployment, Workload, Simulate, Improve. A step is a button that opens the right view and focuses the right tool. Each step shows one of four states in text and icon:
  - *Not started*: nothing of this kind exists yet (no component, no workload, never run).
  - *Needs attention*: a run-blocking problem points here (a connected input without a handler, a missing network route) or the results are stale.
  - *Defaults*: the step works only because of values the Studio supplied, such as the 10 ms handler of a new component or the single automatic host. The student has a runnable design and is told what was assumed for them.
  - *Done*.

  The step expanded as "next" is the first that is not started or needs attention, so a new design reaches its first result in three actions (component, workload, run). Steps on defaults stay marked afterwards and become the suggestion once a result exists. Connectors is done for a single component. Simulate and Improve read the run state: Simulate is done while results are current, and Improve becomes available with the first result. The strip can be collapsed.
- **Start card.** An empty Architecture canvas shows three actions: add the first component, open an example, watch the tutorial.
- **Grouped palette.** The Architecture palette gets group labels: *New* (component kinds), *Reuse a type* (existing component types and assemblies), and *Connectors* (the catalog).
- **Overlays relate the views without merging them.** A view shows one structure, and the course sources warn that a diagram mixing perspectives signals muddy thinking. So the Architecture diagram stays a pure component-and-connector view by default. An *Overlays* control in the diagram toolbar adds, on request and labeled as overlays: *Allocation* (each component shows `{host = Compute}`, which opens it in Deployment), *Workloads* (a labeled mark on each port where a workload enters or completes, which opens the workload), and *Results* (section 3). Overlay choices last for the page session.
- **Workloads keeps the wiring.** The Workloads view draws the architecture's connectors as read-only context and uses the Architecture layout, so the path from the entry port to the completion port is visible.

### 2. Workloads as scenarios

- **The card states the scenario.** A workload card reads `«workload» contact`, "every 250 ms (4 requests/s)", "within 1,200 ms". Its handles are named *Arrives at*, *Completes at*, and *Also check*.
- **The form follows the scenario parts** students already use (*Software Architecture in Practice*, 3rd ed., §4.4): *Stimulus* (arrival pattern, rate, window, request class), *Artifact* (the port where requests arrive), *Response* (the output that completes a request), and *Response measure* (deadline, and the share of requests that must meet it). Source and environment have no executable counterpart and stay in the Architecture review's scenario record, which the form links to. Rate in requests per second and interval in milliseconds are two linked fields over the one stored interval. Arrival patterns use the course's words with a gloss: *Single event*, *Periodic (steady rate)*, and *Stochastic (random arrivals)*. Milestones and assertions stay as disclosures.
- **The share that must be on time** is a new optional field of the workload, 100% when omitted. With random arrivals every finite design is late for some request eventually, so "every request" cannot be shown by a run. A response measure of the form "95% within 1,200 ms" can, and it is the form the course sources use.
- **A sentence restates the scenario** above the form and updates as fields change: "One Frame arrives at receiver.receive every 250 ms (4 per second). Each must reach archive.written within 1,200 ms."
- **The experiment card explains its terms**: simulated time, runs, and seed, each with one line of help.
- A new workload is still one request, so the first run shows a single traced path. The results then suggest adding a rate.

### 3. Results that explain themselves

The summary puts evidence before interpretation, so a student can form a diagnosis before reading the Studio's.

- **Outcome per workload** first, stated as counts so that the Studio does not invent a target the document cannot hold: "All 640 requests finished within 1,200 ms", or "228 of 640 requests missed the 1,200 ms deadline (64% on time)", or "No request had its full deadline window. Lengthen the simulated time." Then latency (typical, 95% of requests within, worst) on a bar against the deadline, and completed versus offered throughput. Late milestones and failed checks are separate lines on the same card and do not change the headline. *View execution* stays.
- **Where the time goes.** A request's latency is waiting, processing, time blocked in calls, time in connectors, and time on the network. Per component: completed services, mean waiting, mean processing, mean time blocked in calls, and rejected arrivals by cause. Per buffered connector: deliveries, mean time in the connector, and drops. Per host: utilization as a labeled bar. Per network link: mean transfer time. Rows are sorted by waiting.
- **New measurements, no new events.** The simulator already times service. It will also record, in every replication: the time each job waits between admission and the start of service; for each connector, its deliveries, the time from offer to delivery, and the offers it dropped; and the cause of each rejected arrival (queue full, host down, no matching handler). Without the connector numbers a design that buffers in a queue connector would show its waiting nowhere, and the Studio would name the wrong bottleneck.
- **Risks, sensitivity points, tradeoff points, and nonrisks.** A ranked list of findings computed from the result by fixed rules, labeled in the vocabulary of the Architecture Tradeoff Analysis Method. Each rule holds for any arrival pattern, which a utilization threshold does not: with regular arrivals and fixed service nothing queues below 100%, and with variable service a component at 30% can already miss a quarter of its deadlines.
  - A *risk* is a decision with an observed harmful consequence under the tested workload: the on-time share is below its target, requests were lost (rejected at a full queue, dropped by a connector, rejected while a host was down), an output has no path, or a component or host is *overloaded*, which means work is offered at or above the rate it can finish (the stability condition of a queue), so its queue grows for as long as the load lasts.
  - In a run with random arrivals, random outcomes, or host failures, the on-time share is an estimate. The finding gives it with its 95% confidence interval and the number of runs, and compares the interval with the target: met when the whole interval is at or above it, missed when the whole interval is below it, and otherwise undecided, with the advice to add runs. The length of a run is never evidence. A run in which no request missed a 100% target is reported as that observation ("All 640 requests finished within 1,200 ms in 8 runs"), labeled *No miss observed*, with the bound the runs support. With every run at 100%, 0.05^(1/n) is the tightest bound that needs no assumption about the design, so it is weak for few runs although the observation is not in doubt.
  - A *sensitivity point* is a property on which a response depends strongly. The Studio names the element with the least headroom, the factor by which arrivals can grow before it saturates (1 divided by the larger of the component's occupancy and its host's utilization), and the three properties that set it: arrival rate, processing lanes, and handler time. No threshold decides what is reported and a busy share is never called a risk. *Test sensitivity* reruns the design with 20% more arrivals, without changing the document, and shows each outcome next to the current one. That comparison is the evidence that a response is sensitive.
  - A *tradeoff point* is a property that moves two responses in opposite directions. A bounded waiting capacity that filled up is one: a larger capacity loses fewer requests and makes the admitted ones wait longer. The loss finding says so, and its experiment compares both numbers.
  - The place where requests wait longest is reported with its cause followed to the source. Waiting collects at the caller of a slow callee. When the waiting component spends most of its holding time blocked in a call, the finding follows the blocked time to the component whose own processing or host is saturated, and names both.
  - A *nonrisk* is a response measure met, stated with everything it was tested under: arrival pattern and rate, simulated time, number of runs, the empty start, and the requests still in the system at the end. For a run without randomness it reads "All 640 requests finished within 1,200 ms" and requires that no request was left in the system. For a run with randomness and no miss it reads "No request missed in 200 runs, which bounds the miss rate below about 1.5% at 95% confidence". No finding says more than the tested rate shows.

  Each finding names the element, gives the numbers, explains the mechanism in one sentence, and offers *Show on diagram* and, where one applies, the matching tactic or property. A finding ends in an experiment the student can run, and the baseline below shows whether it worked. A run with a single request says so and suggests adding a rate.
- **Baseline.** *Keep as baseline* holds the current summary for the page session. Later runs show each headline number next to the baseline's.
- **Results on the diagram.** While results are current, the *Results* overlay shows completed services, waiting, and rejected arrivals on each component in Architecture, and utilization on each host in Deployment. *Show on diagram* in a finding turns the overlay on and selects the element. The overlay clears when results go stale.
- **All measurements** keeps every existing table, grouped under closed disclosures: workloads, milestones, components and hosts, network, reliability, exact calculations, style conformance, and the trace. Execution sequences stay open below the summary.
- **Limits of the evidence** closes the summary in three sentences: the estimates are only as good as the modeled assumptions, a passing run describes the tested workload only, and the measurements cover the simulated time from an empty start, so they are not long-run averages. Exact calculations and simulation estimates keep their separate labels, and an exact availability is labeled as the long-run value next to the one observed in the run.

#### Soundness of the engine

An audit compared the simulator with queueing theory on 29 models. Every law that applies holds: the utilization law, Lindley's recursion for regular arrivals, the Pollaczek–Khinchine formula for random arrivals, Erlang's loss formula, the layered-queueing prediction for blocking calls, and the availability formulas. It also found defects in how time, ties, and estimates are handled, and this change fixes them:

- **Time is counted in whole nanoseconds.** Sums of fractional milliseconds no longer drift, so a request that finishes exactly at its deadline, or a job that finishes exactly when the next arrives, is decided by the documented tie rule and not by rounding.
- **A hand-off precedes the next start.** When a job finishes and hands its output on without delay, the receiver takes it before any waiting job starts on the lane that was freed. Without this a router could start its next job on the lane its own replica needed.
- **Every measurement honors the observation window**, including the per-component ones, so the component rows reconcile with the workload cards.
- **An estimate that every run agrees on still has a bound.** In a run with randomness, a share of 100% over n runs is reported with the lower bound 0.05^(1/n). A run without randomness is exact and is labeled as such.
- **Independent random streams.** Each component, host, and workload in each run draws from its own generator with a 128-bit state, so two streams cannot run through the same numbers.
- **Requests are conserved.** Every arrival ends as completed, rejected with a cause, dropped by a connector, aborted, or still in the system at the end, and a test checks the sum on every oracle model.

The oracle models and their analytical values become a permanent test.

### 4. Behavior with fewer steps

- **A new input port comes with its handler** and one outcome, wired. A new output port added while an outcome is selected is emitted by that outcome.
- **Component kinds.** *New component* still creates the pass-through processor in one click. A menu beside it offers Sink, Splitter, Router, Request–reply service, and Load balancer.
- **Reuse.** The palette labels existing types as reuse. The Library gets *Duplicate* for a component type, which copies its ports and behavior under a new name.
- **Quick timing.** A component's properties list its type's handlers. A handler with one outcome has an editable processing time there. The form states how many components share the type.
- **Placement.** An element added by clicking a palette button is placed by the automatic layout unless the diagram already has hand-placed elements. Dropping it at a point still pins it there.

### 5. Styles and tactics where the student is looking

- **Style on the canvas.** Components show their role from a saved style as a stereotype, `«filter»`. A *Style* control in the Architecture toolbar shows the declared style and whether it conforms, and opens the style form.
- **The style form explains the style.** Next to the description it lists what the profile requires, generated from its rules: roles, the connector types allowed between them, and topology rules. For the styles the course sources cover, it also states what the style promotes and what it costs, in the sources' terms. *Suggest roles* fills the role lists from the topology for the profiles where that is well defined. Each violation gets *Show in Architecture*, which selects the connector or component so its type can be changed in place.
- **The declared style shapes the palette.** The connector types a declared style allows are listed first in the *Connectors* group and marked as part of the style, as a style's vocabulary is in AcmeStudio.
- **Tactics from the element.** A component's properties and its Actions menu offer the tactics that apply to it. A blocking connector offers decoupling. Choosing one opens the tactic form with the target filled in.
- **A tactic catalog in the course's vocabulary.** The tactic form lists the performance and availability tactics under the names and categories of *Software Architecture in Practice* (control resource demand, manage resources; detect, recover from, and prevent faults) and says how each is expressed in the Studio. Each entry is a card with the approach, what it promotes, what it inhibits, and where to apply it. Three run as recorded rewrites: *maintain multiple copies of computations* (replicate and distribute), *bound queue sizes* (increase waiting capacity), and *introduce concurrency* (decouple a blocking branch). Others are a property to change, such as a host's processing lanes for *increase resources* or a dispatch policy for *schedule resources*, and the entry opens that property on the selected element. Tactics the model cannot express are listed as such.
- **Applied tactics show on the canvas.** A tactic is saved as a recorded rewrite that is replayed when the design is elaborated, so today the diagram keeps showing the design as drawn: a decoupled wire still reads as a blocking call and replicas have no boxes. Elements changed by an applied tactic will carry a tag naming the tactic, which opens it for editing or removal. Properties will show the effective value beside the authored one ("waiting capacity 8, 32 with tunedQueue"). Results for replicas are summed onto the component they copy, with the replica count. Drawing the fully elaborated design is out of scope.
- **Editing versus applying a tactic.** Changing a connector's type edits the design. Applying *introduce concurrency* to the same connector records the change as a named decision that can be previewed, compared, and removed. The connector's properties offer both and say which is which.
- **Findings lead to tactics.** A result finding links to the tactic or property that addresses its cause.

### 6. First-class connectors

- **Catalog.** The *Connectors* palette group always offers Queued, Blocking call, Dispatch, Pipe, Message queue, Competing consumers, Publish–subscribe, Broadcast, Synchronous call–return, Asynchronous call–return, and Join. Placing a typed connector creates its Library type on first use.
- **Synchronous and asynchronous call–return** are two catalog entries of one connector kind that differ in one property of its Reply element. In the synchronous one the caller waits for the matched reply and holds its place until the reply arrives or the call times out, so the caller's capacity depends on the callee's latency. In the asynchronous one the caller continues at once, any number of its calls can be outstanding, and each matched reply arrives later at a continuation input on that caller; a failed or timed-out call delivers nothing. Converting one into the other keeps all four attachments. The connector shows the choice as a tagged value, `{caller = waits}` or `{caller = continues}`, and a sequence view draws the request with a filled or an open arrowhead. *Blocking call* remains the line form of a synchronous call with an implicit return, and *Queued* is the one-way asynchronous message. A future that the caller blocks on later is not modeled.
- **Roles take the port's event type.** Attaching the first port to a new connector sets the connector type's event type for that phase, or creates a typed copy when the type is shared.
- **Draw with a type.** A *New connectors* choice in the palette sets the type that a port-to-port drag creates. It starts as Queued.
- **Change the type.** A selected connector has one *Connector type* field that lists every type. Changing it converts the record in one undoable edit. A group of wires from one output converts together because an output attaches to one connector. The rules:
  - Attachments are kept whenever the new type has a role for them.
  - A type that needs more than the connector has (Call–return needs reply ports, Join needs two branches) is created with what exists, and the run-readiness check names the missing attachments.
  - A type that cannot hold what the connector has (three receivers into a Pipe, two receivers into a Blocking call) is refused with the limit.
  - Subscription filters and dispatch weights decide who receives an event. A conversion that would lose them is refused and says which to remove first.
  - Settings without a counterpart in the new type are dropped, as they already are when a connector type's protocol changes.
  - A conversion that would break a reference from an applied tactic is refused with the reason.

  Under the field, one sentence states what the chosen type means for the participants, such as "The sender continues without waiting. It does not learn whether the receiver finished."
- **Notation.** *Documenting Software Architectures* recommends a stereotyped line for a connector whose type is all that needs stating, and a component symbol with role ports for a rich or n-ary connector (2nd ed., pp. 142–146, 439–441). The Studio already draws both. A wire's caption becomes a stereotype with its non-default properties as tagged values, `«queued» {delay = 3 ms}`, and a selected wire names its two roles at its ends. The record decides the drawing: a direct connector (queued, blocking call, dispatch) is a line, and every typed connector is a `«connector»` box with typed roles, including one with two attachments, because it can gain more. Properties use the words connector, role, and attachment.

#### Connectors built from elements

A connector type is not a fixed kind. It is a short pipeline of first-class elements, each with its own contract, and the catalog connectors are compositions of them that a student can open, read, and change.

| Element | What it does | Parameters | Formal counterpart |
| --- | --- | --- | --- |
| Join | Releases one item per original request once every attached branch has arrived | timeout | Reo join node, the Aggregator's wait-for-all |
| Buffer | Holds items first in, first out, shared by all receivers or one per receiver | capacity, when full: block, drop newest, drop oldest | FIFOn and its lossy variants |
| Distribute | Chooses who receives an item | all, matching subscription, one ready receiver in rotation | replicator, filter, exclusive router |
| Transfer | Adds latency | delay | timed channel |
| Deliver | Says what happens when a receiver cannot admit | reject, wait, poll at an interval | LossySync toward the receiver, or a blocking Sync |
| Reply | Correlates a reply with its request | timeout, reply delay, caller waits or continues | request-reply with correlation |

- **Fixed order, optional parts.** The pipeline is Join, shared Buffer, Distribute, receiver Buffer, Transfer, Deliver, with Reply around it. Distribute, Transfer, and Deliver are always present. The others are added or removed. Every allowed composition has defined behavior, which a free-form graph of channels would not guarantee.
- **Two composition rules.** Wait and poll need a buffer to hold the item. With only a shared buffer they need *one ready receiver*, because a queue head cannot wait for several receivers at once.
- **The catalog as compositions.** Broadcast is Distribute all, Transfer, Deliver reject. Publish–subscribe replaces all with matching. Pipe is a shared blocking Buffer, one receiver, Deliver wait. Message queue is the same with drop newest and poll. Competing consumers is a message queue with several receivers. Call–return adds Reply. Join adds Join.
- **New connectors.** Adding a receiver Buffer and Deliver wait to publish–subscribe gives durable subscriptions. Drop oldest gives a latest-value channel. Reply with *caller continues* gives a callback.
- **Opening a connector.** A connector type in the Library opens like a component's behavior: its roles on the left and right and its elements in order between them, each selectable with its own properties. A sentence under the title states the contract derived from the elements. *Customize* on a placed catalog connector copies its type and opens the copy.
- **Derived, never asserted.** The meaning sentence, the style check's classification of a connector, and the semantics table in the documentation are all computed from the elements, so they cannot drift from what the simulator does.
- **Beyond the pipeline.** A connector assembly, which already exists, composes components and connectors freely for mechanisms the pipeline cannot express.
- **Direct connectors stay built in.** Queued, Blocking call, and Dispatch are shown with their element equivalents in the documentation but are not editable, because dispatch depends on routing policies that live in component behavior.

### 7. A network without wiring

Today every pair of hosts that exchanges an event needs a drawn link, or the run is blocked. Bandwidth needs only three numbers: message size, link rate, and arrival rate. The workloads give the last one. This section gets the other two without asking per pair of hosts.

- **Sites.** Every host belongs to a site. A new design has one site, so it runs with no network input. A site has a delay and a bandwidth for traffic leaving one of its hosts. Two sites are joined by a connection with its own delay and bandwidth.
- **Profiles.** A dropdown fills in both numbers and they stay editable: LAN (1,000 Mbps, 0.2 ms), Wi-Fi (100 Mbps, 2 ms), Internet (50 Mbps, 40 ms), Mobile (10 Mbps, 80 ms), Satellite (2 Mbps, 600 ms). The document stores the numbers only; the dropdown shows *Custom* when they match no profile.
- **Size classes.** Where an event type is defined, a dropdown sets its payload size: Signal (128 B), Record (1,024 B, the default), Document (102,400 B), Media (10,485,760 B), or exact bytes.
- **Nothing on connectors.** The link a connector crosses follows from where its components run. The connector shows it as a read-only note, such as "crosses Antenna to Compute, 6 ms per Frame".
- **Explicit links stay.** A document that declares host-to-host links keeps today's behavior, including its missing-route diagnosis.
- **Semantics.** A message between hosts of one site occupies the sender's outgoing lane for size divided by bandwidth and then takes the site's delay. A message between sites then also occupies the connection's lane in that direction and takes its delay, over the shortest chain of connections. Lanes are first in, first out. The same host needs no network.
- **Stated limits.** Whole messages are forwarded, with no packets, protocol overhead, loss, or congestion control. Deployment shows this sentence next to the network settings.

## Order of work

1. Design path, start card, grouped palette, overlays for allocation and workloads.
2. Workload card, form, and context wiring.
3. New measurements, result summary, findings, baseline, results overlay, grouped measurements.
4. Connector catalog, typed drawing, conversion, notation.
5. Style and tactic entry points, tactic catalog, applied tactics on the canvas.
6. Behavior shortcuts.
7. The site-based network.
8. Documentation and the final accessibility, theme, and print pass.

Each step lands with its tests and leaves the Studio working.

## Verification

- Unit tests for each new pure function: findings rules, scenario sentence, rate and interval conversion, each connector conversion rule, role suggestion, path state.
- Browser tests for each new behavior, written against roles and accessible names: build a design from blank to first result by following the path, define a workload by rate, read the verdict and a finding, change a connector's type and see the style check respond, open a tactic from a component.
- Worked checks that each new measurement matches a hand calculation (two requests on one lane for component waiting, a full buffer for connector time and drops, one rejection per cause), and that every existing simulator oracle is unchanged.
- The Studio's existing accessibility run, plus keyboard, 320 px reflow, dark mode, and print checks on the new surfaces.

## Left to the builder

Wording of individual help lines, icon shapes, the order of findings of equal kind, and the exact grouping of the measurement disclosures.

## Sources

- Clements et al., *Documenting Software Architectures: Views and Beyond*, 2nd ed.: elements of a component-and-connector view (pp. 123–135), the style catalog (pp. 155–187), UML strategies for connectors (pp. 142–146, 439–441).
- Bass, Clements, Kazman, *Software Architecture in Practice*, 3rd ed.: scenario parts (§4.4), performance tactics (§8.2), availability tactics (§5.2), risks, nonrisks, sensitivity and tradeoff points (§21.2), "the estimates are only as good as the assumptions" (§14.1).
- Rozanski and Woods, *Software Systems Architecture*: the performance and scalability perspective (pp. 398–424), including the proportion of responses within target and the utilization calculation.
- Lattanze, *Architecting Software Intensive Systems*: mixed perspectives (p. 52), the tactic card (Table 4.4), experiments in ACDM (ch. 13).
- CMU *Architectures for Software Systems* lectures 5, 7, 8, 10–13, 19, 22, 23: latency as execution plus wait time, bottlenecks, degradation between 50% and 80% utilization, connector notation.
- Reussner et al., *The Palladio Component Model*: the separation of component behavior, assembly, allocation, and usage that the Studio's views and the design path follow.
