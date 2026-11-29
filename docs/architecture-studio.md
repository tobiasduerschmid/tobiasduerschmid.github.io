# Architecture Studio

Architecture Studio is available from **SEBook → Tools → Architecture Studio**. Architecture, Deployment, Workloads, and Library edit one versioned model. The editor runs it in a browser worker and marks results stale when an analysis input changes. Diagram positions save with the design and can be changed or undone without invalidating a run. The browser keeps one local draft. **Project → Download JSON** saves a named copy for re-entry or transfer.

**Project → Watch the Studio tutorial** opens a walkthrough that compares call–return with publish–subscribe for a concert cue service. [Example and measured results](studio-show-cue-narration.md)

**Analysis → Architecture review** saves a six-part quality scenario, a decision and its tradeoffs, or a source module and its allowed dependencies. Link a scenario to an output in Workloads to see the measured response from the current run. **Project → Example design** opens editable models, and **Analysis → Styles and tactics** checks their claims or applies them to your own design.

## Build a design

- Open **Project → New design**, then create a component type, assembly, or reusable connector from the Library palette. Use the Architecture palette to place a definition. Drag an icon or activate its labeled Add button. Define event ports, select a component’s **Open** control to edit its behavior, and connect an output and input that share an event type. Drag between their `+` handles or activate them in sequence. Drop on empty canvas to choose a compatible element and port. With a handle active, **Create connected element** opens the same chooser from the keyboard. Creation and wiring form one undoable edit. Select a wire to change its endpoints, delivery protocol, transfer delay, dispatch order, or weight.
- **Deployment** places each executable occurrence on a host with processing lanes, power, and failure and repair rates. Drag an occurrence or its **Allocation** label into another device, or choose **Assigned host** in Properties. A dashed device outline identifies the drop target. Dropping between devices keeps the original assignment. Undo restores both the assignment and its layout. Shared assemblies declare host roles. An occurrence binds those roles to hosts or to the enclosing assembly’s roles. **Open assembly** edits the shared definition, while the selected occurrence’s properties edit its own placement and bindings. **Back** returns to the enclosing diagram.
- Within **Behavior**, use action and event flows for handlers, weighted outcomes, duration, emitted events, and timers. Stateful types also have a **State machine** projection of the same handlers. Select a routing attachment to edit its built-in or inline rule program, candidate weights, and telemetry. **Inspect executable definition** follows the applied operations to their definitions.
- **Workloads** edits arrival schedules, request classes, observed completions, deadlines, and functional assertions. Select **Experiment** in that diagram to set the horizon, observation window, seed, and replications. **Analysis** opens structural style claims, tactic experiments, definition inspection, and scalability sweeps. Model forms and JSON remain available for people who prefer a form or need to exchange source.
- Open **Find** or press **Ctrl+K** or **Cmd+K** from the workspace. Search for an element, a device, or a qualified port such as `receiver.dispatch`. Results name the view and scope and select the match in its diagram. Switch between Architecture and Deployment to follow a selected occurrence to its allocation or back to its connections.
- **Run readiness** lists missing inputs and model problems before the first run. On a narrow screen it appears as **Check run**. Choose a problem to open the editor where it can be fixed. **Canvas** collapses book navigation and gives the diagram more room. **Add**, **Find**, and **Fit** stay available. Select an element and open **Properties** to edit it.
- To reposition an element without dragging, select it and open **Properties → Layout**. Use the direction buttons or **Place on diagram** and choose a position with one tap. **Reset layout** in Diagram tools removes manual positions for the open diagram and arranges it from the current model. **Fit** brings the drawing into view by adjusting the viewport. The print view includes typed connections, scoped allocation, workloads, and available results in the light palette.
- Move two fingers over a diagram to pan, or use the **Pan** menu. You can place and connect elements in any direction, including above and to the left of the starting diagram. **Fit** brings the whole drawing back into view. Pinch over a point to zoom around it. A mouse can zoom with Ctrl or Command plus scroll. Select a wire to reveal **Move source** and **Move destination**. Drag the appropriate grip to a compatible port, or activate it then choose the port. Escape cancels the pending change. The wire keeps its identity and settings.
- Drag a palette item to see its placement outline before dropping it. Right-click a component or use **Actions** to change its type or duplicate it. A duplicate keeps its type and instance settings and starts with open ports. Right-click unoccupied Architecture canvas to add a component at that point.
- Valid edits in **Properties** update the design without pressing **Save properties**. Finishing a continuous edit gives one history step. A rejected edit leaves the attempted value visible in the field for correction. Select a diagnostic to open the relevant diagram port, attachment, or property.

**Undo** and **Redo** are in the workspace header and share one history across diagrams, applied text, and model forms. Each drag, applied document, and layout reset is one edit. When removing a component occurrence, the Remove button names how many connections the same edit removes. Update any workload, public binding, style, or tactic that still references the occurrence before removing it. While the workspace has focus, use **Ctrl+Z** or **Cmd+Z** to undo. Use **Ctrl+Y**, **Ctrl+Shift+Z**, or **Cmd+Shift+Z** to redo. Text fields keep their browser editing history. The open design keeps up to 50 undo steps in this tab. Opening another design, loading an example, starting a new design, or reloading begins a fresh history. The restored model and diagram positions are saved with the draft.

The diagrams use UML component symbols, named square ports, deployment nodes with contained allocations, and state-machine and activity notation where those match the model. Queueing, dispatch, and event directions describe Studio execution rules. The deployment view shows which physical resources run a component occurrence. See UML 2.5.1 §§11.3.4, 11.6.4–5, 14.2.4, and 19.2.4 for the notation behind these projections. [OMG Unified Modeling Language 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

The examples cover relay decoding and archiving, inspection stages, checkout backed by a shared database, and two nested processing links. In **Nested processing links**, open Definitions and follow **left · Verify and stamp → left/inner · Parcel verification → start · Parcel → left--inner--work → physical host → Finite queue admission**. Follow the right occurrence to see a different private actor on the same physical host. The shared library definition can be opened from either occurrence. In a run, the first-replication trace links back to the executed definitions. An expanded routing decision shows the samples, candidate order, scores, cursor, or draw used at that instant. Long candidate lists show their full counts and the selected target.

## Edit as text

Each editing scope has **Diagram** and **DSL** tabs. The text uses the Studio dialect. Acme supplies the vocabulary of systems, components, connectors, ports, roles, attachments, and hierarchical representations. Studio adds executable event directions, delivery modes, physical allocations, behavior, workloads, and experiments. An `Attachment` binds a component port to a connector role. The roles and port declarations give the wire its direction. Studio defines the syntax and executable semantics of its extensions. [Acme language overview](https://www.cs.cmu.edu/~acme/docs/language_overview.html) · [Acme modeling guide](https://www.cs.cmu.edu/~acme/html/WORKING-%20Modeling%20a%20System%20with%20Acme.html)

Apply text to validate the current scope and update its diagram and executable model. Invalid edits stay in the text tab with a line and column. If a diagram edit changes the same scope before a text draft is applied, compare the draft with **Current design text**. Text drafts stay open per scope until you apply or discard them, or leave the document. The saved design and downloaded file contain applied edits and diagram positions.

The editor highlights grammar keywords, values, units, strings, and comments while you type. Choose **Suggest** or press **Ctrl+Space** at the cursor. Arrow keys select a suggestion, Enter inserts it, and Escape closes the list. For example, `Target receiver.` suggests the instance’s input ports and `Allocate receiver To Com` suggests `Compute` when that host is declared. A suggestion edits only the local text draft. Apply the text to update the diagram.

Start a new design and apply the following blocks in order. Each block goes in the DSL tab for its named view. `//` begins a comment. Double quotes support spaces and escaped quotation marks. Times use `ms`, power uses `W`, and `never` and `none` express absent failure/repair and optional schedule values respectively.

### Library

```text
Library {
  ComponentType Echo {
    Port in Input Pulse;
    Port out Output Pulse;
    On in {
      Outcome { Probability 1; Duration 2 ms; Emit out; }
    }
  }
}
```

### Deployment

```text
Deployment {
  Host Machine {
    Lanes 1;
    MeanFailure never; MeanRepair never;
    IdlePower 10 W; ActivePower 30 W; DownPower 0 W;
  }
}
```

### Architecture

```text
System "Two echoes" {
  Component first : Echo { Host Machine; WaitingCapacity 0; }
  Component second : Echo { Host Machine; WaitingCapacity 0; }
  Connector wire {
    Role source; Role destination;
    Mode queue; Delay 3 ms;
    Attachment first.out To wire.source;
    Attachment second.in To wire.destination;
  }
}
```

### Workloads

```text
Workloads {
  Workload pulse {
    Target first.in; Completion second.out; Schedule once;
    Start 0 ms; Interval none; Until none; Deadline 7 ms;
    Assert second.out { Count 1; Within 9 ms; }
  }
  Experiment { Horizon 9 ms; Replications 1; Seed 7; }
}
```

The request takes `2 + 3 + 2 = 7 ms` and meets its deadline. Change the wire delay to `4 ms` in either tab. The same request now completes at `8 ms` and misses its deadline.

### Behavior inside a component

Open either Echo occurrence and apply the following in its DSL tab. Both occurrences use the shared type. This example adds a state and an optional guarded handler. The `Priority` handler wins when the input has that request class in the declared state. The general handler remains eligible for the `pulse` workload shown above.

```text
Behavior Echo {
  Port in Input Pulse;
  Port out Output Pulse;
  State Ready;
  Initial Ready;
  On in {
    InState Ready; RequestClass Priority;
    Outcome { Probability 1; Duration 1 ms; Emit out; }
  }
  On in {
    Outcome { Probability 1; Duration 2 ms; Emit out; }
  }
}
```

The source API is independent of the editor. Import `printArchitectureDsl(model, view)` and `applyArchitectureDsl(model, view, source)` from [studio-dsl.mjs](../js/architecture-studio/studio-dsl.mjs). The returned model uses the same analysis entry point as the diagram.

### Reuse a representation

Add this declaration inside the existing `Library` block. Open `Wrapped` to edit its body in the nested Architecture scope, or open its deployment roles to edit its scoped allocation.

```text
Representation Wrapped {
  Kind component;
  Label "Wrapped echo";
  HostRole cpu;
  Component core : Echo { Host cpu; WaitingCapacity 0; }
  Boundary in Input Pulse To core.in;
  Boundary out Output Pulse From core.out;
}
```

Add `Assembly wrapped : Wrapped { Bind cpu To Machine; }` inside `System` to use the definition. Attach `wrapped.in` and `wrapped.out` like any other component ports. Use `Kind connector` to define a reusable connector with its own internals. The assembly’s text exposes delegations and host roles while the placement and role bindings of each occurrence remain separate.

Architecture text includes `Style` and `Tactic` declarations for saved checks and rewrites. Behavior text includes `Route`, with the installed rule name or its complete inline `Policy`. `Telemetry`, `Step`, `OnChoose`, `OnSettle`, and `Weight` name executable observations, selection order, updates, and target weights. Open a populated example in the editor to copy its current declarations.

## Reuse the analysis

The [TypeScript entry point](../js/architecture-studio/analysis.ts) and its [model and result types](../js/architecture-studio/contracts.ts) are independent of the editor, browser storage, and workers. TypeScript callers can import the source with a TypeScript-aware bundler. The [portable ES module](../js/architecture-studio/analysis.mjs) works directly in current Node and modern browsers. The repository ships that generated module so the static site can load it as built.

```sh
npm run build:architecture-studio
npm run check:architecture-studio
node --test scripts/tests/architecture-studio-*.test.js
```

Run this from the repository root to analyze any exported design.

```sh
node --input-type=module - design.json <<'NODE'
import { readFile } from 'node:fs/promises';
import {
  analyzeArchitecture, inspectArchitecture, parseArchitecture, traceDefinitionIds,
} from './js/architecture-studio/analysis.mjs';

const model = parseArchitecture(await readFile(process.argv[2], 'utf8'));
const run = analyzeArchitecture(model, { seed: 17 });
const inspection = inspectArchitecture(model);
const decision = run.trace.find(event => event.routing);

console.log(run.simulated.workloads);
if (decision) console.log(decision.routing, traceDefinitionIds(decision, inspection.nodes));
NODE
```

- `validateArchitecture(model)` returns issues with model paths. Use `{ forRun: true }` to check executability. `parseArchitecture(text)` checks and returns the authored version 1 document.
- `elaborateArchitecture(model)` resolves typed assembly boundaries and routing programs, retaining scoped source identity and physical host bindings. `inspectArchitecture(model)` also returns linked definition nodes for the authored and executed records.
- `createLoadBalancerType({ id, event, policy, telemetry?, durationMs? })` produces an ordinary editable component type with `receive` and `offer` ports. The type can be deployed and wired like any other type. Its routing definition is executed by the same interpreter as an inline policy.
- `evaluateStyleClaim(model, claim)` checks the operative graph at the authored root or inside the occurrence named by `claim.inAssembly`. It returns rule and connector diagnostics. Replica roles inherit from their template instance unless the claim assigns them explicitly in that scope.
- `planTactic(model, request)` checks applicability. Save `plan.after` as the canonical design. `plan.execution.before` and `plan.execution.after` show the expanded behavior preview, and `plan.edits` lists the concrete changes. Run the canonical `plan.before` and `plan.after` through `analyzeArchitecture` and pass both results to `evaluateTacticConsequences`.
- `analyzeExactArchitecture(model)` calculates eligible local duration and host laws without generating arrivals. `analyzeSweep(model, specification)` runs fixed replica, arrival rate, and optional routing grids. Scale-out starts with the selected pool’s actual replica count. Use a separate design to analyze a smaller pool. `capacityBounds(demands)` returns an analytical ceiling from explicitly supplied visits, occupied time, and parallelism.

## Apply a tactic to a layered design

A tactic records a mechanism in the model. A quality goal stays with the workload scenario and its measurements. Increasing waiting capacity changes admission. Replication and dispatch add capacity when host lanes and downstream resources make it available. Decoupling a blocking edge changes how the caller proceeds and adds an observation for the separated branch. Each transformation has scoped references and preconditions. The preview names what it changes. Structural style conformance remains a separate check from whether an experiment meets its timing, loss, or energy targets.

The replication rewrite copies and redistributes legacy point bindings. Its applicability check identifies an existing named connector on the selected instance. To scale that architecture, place replicas and add the appropriate role attachments explicitly so its contract is visible. The waiting-capacity tactic can be applied to a component used by a named connector.

Under **Analysis → Styles and tactics**, choose a target by its authored ID or occurrence path, such as `left/inner/work`. Preview or compare the rewrite before applying it. Applying saves an ordered `tacticApplications` record alongside the authored assemblies, library, workload, and role bindings. Elaboration resolves the references and replays the checked rewrite on the operative graph. If a later edit removes a target or violates a precondition, the editor reports which application failed and keeps the last valid draft. Use **Edit** or **Remove** beside the corresponding applied tactic.

Open **Applied tactics** or follow a simulation trace to inspect the scoped request and the concrete edits. Each generated replica or binding links to its application and the record it was copied from. The original library remains openable even when no occurrence uses it. For example, increasing the left worker’s queue to one in a two-worker burst fixture changes its completion count from one to two. The right worker continues to complete one request, and both occurrences still resolve to the same library and the same physical host.

A style claim can follow its assigned roles or specify an open or closed scope with explicit members. Its member choices include replicas created by a tactic in that occurrence. A diagnostic can open the relevant component, connection, or style definition.

The concert demo compares two coordination structures using one workload. A call–return desk confirms completed work via correlated replies. A publication desk confirms accepted publication and uses separate measurements to establish display and archive completion. In this example stage cues on time rise from one of three to three of three, while both designs record all six cues. [Concert examples and independent calculations](studio-show-cue-narration.md)

## Model a reusable connector

Library holds reusable connector types. A named instance on the Architecture canvas has its own typed roles and attachments. One subscription channel can feed several subscribers. Its definition and the matching, transfer, buffering, or correlation operations are inspectable. **Notification channel** includes a wildcard subscriber, an urgent subscriber, and a daily subscriber. Its urgent request reaches the first two.

```text
Library {
  ConnectorType NoticeChannel {
    Protocol publish-subscribe;
    Role publish Input Notice;
    Role deliver Output Notice;
    Settings { Delay 3 ms; }
  }
}
```

In Architecture, attach component ports to the connector roles. A role’s direction is relative to the connector. Input roles receive from component output ports and output roles deliver to component input ports.

```text
Connector notifications : NoticeChannel {
  Attachment publisher.sent To notifications.publish;
  Attachment console.receive To notifications.deliver;
  Attachment alerts.receive To notifications.deliver Match urgent;
}
```

An instance can override available settings in its own `Settings` block. For call and return, declare four roles with `Phase request` or `Phase reply`. The callee emits an actual reply, and the connector correlates it to the originating caller, with request and reply delays and a timeout. A broadcast sends to every attached receiver. Publish–subscribe sends to matching subscriptions using the request class as the topic. A pipe supports ordered incremental handoff through a finite buffer to one downstream filter. A message queue buffers independently and polls its downstream consumer for admission. Set the type’s protocol to `competing-queue` to rotate through ready consumers for each item at the head of one shared queue. A chosen consumer keeps the item through transfer and admission. Each item goes to at most one receiver. The source model also retains existing two-ended connector declarations.

**Museum catalogue · parallel clearances** adds a `correlated-join` connector in the Library. A join collects arrivals at its receiving device and releases once it has heard from every distinct branch of the same original request. Select the join to inspect its attachments, request identity and executable operations. The poster arrives after the painting yet finishes both checks first. Changing the join delay changes the observed completion times. [Model and timing checks](../scripts/tests/architecture-studio-examples.test.js)

Two examples show how to build additional mechanisms from inspectable components and connectors.

- **Incremental pipe and complete batch** offers three events at 0, 1, and 2 ms to each alternative. The pipe presents records individually at 2, 4, and 6 ms. The reusable batch representation exposes the `BatchGate` state machine. It emits a batch only after the second input, with archive at 3 ms. The third input remains in a partial batch. The emitted event marks completion of a group, with its causal parent set to the triggering record. [Executable example and checks](../scripts/tests/architecture-studio-connector-compositions.test.js)
- **Read and write through a repository** exposes `put` and `get` at the boundary of one reused store. A read observes the last completed write, including one from a different workload. Its finite states hold an empty value, A, or B. Open the internal behavior to see each guarded read and write. This model represents one bounded value in memory. [Executable example and checks](../scripts/tests/architecture-studio-connector-compositions.test.js)

**Receipt rendezvous** models a receiver that becomes ready at 6 ms. It acknowledges receipt at 7 ms; the sender continues at 8 ms and the slow archive finishes at 17 ms. Changing the data call to nonblocking allows the sender to continue before receipt. **Plant survey** splits work, groups results by species and admits a subsequent survey only after both reducers finish. A second offer while the survey is active receives an explicit busy outcome. Open the behaviors and connector bindings to change these policies. [Worked simulation oracles](../scripts/tests/architecture-studio-examples.test.js)

For implicit invocation, use the Notification channel and follow an emitted event to the matching handlers. For a callback, use the call–return connector with `Blocking false` and bind the return role to a separate continuation input. A broker is a component that receives submissions and emits work into a dispatch pool or queued consumer channel. A static registry can be represented as a lookup component whose reply reaches a caller’s continuation before it emits a second invocation. These compositions expose their intermediate events in the trace.

## Add links between deployed devices

In **Deployment**, connect a host’s network output to another host’s network input. Set propagation in milliseconds and bandwidth in megabits per second. Select **Bidirectional (independent lanes)** to give the link a separate FIFO serialization lane for each direction. **Network settings** sets the payload size of each event type in bytes. The default payload is 1,024 bytes.

Every cross-device handoff needs a directed physical route. A call–return connector also needs a route from the callee back to the caller. Local handoffs on one device can run with an empty network. A saved design with disconnected participants stays editable. Select the run diagnostic to focus the source Network output in Deployment. It names the destination input for the missing direction.

Drag an allocated component onto the destination device to change its placement. Dropping over another component inside the device also selects that device. The destination outline identifies the pending placement. For an assembly with several roles on one device, dragging its name moves those roles together. Drag an individual role’s allocation label to move only that role. An assembly that spans devices shows a reference in each device. The component’s **Assigned host** field and the assembly’s role bindings offer the same edits from the keyboard. Undo restores the previous assignment and position.

An executable input needs a handler for the event it receives. If one is missing, the diagram marks the wire and receiving port with a red dashed line or outline and an error description. **Show connection** focuses the wire. The **Open behavior** action selects the affected input, where **Add Handler** defines its response.

```text
Link uplink {
  From Edge;
  To Core;
  Latency 5 ms;
  Bandwidth 1 Mbps;
}
EventSize Frame 1000 B;
```

The simulator chooses a fixed shortest unloaded route using serialization plus propagation cost for that payload size. A hop starts when its direction can serialize the full frame, then adds propagation. Each later hop starts after the previous hop delivers the frame. Network results report delivered throughput, busy fraction, and mean completed hop time inside the observation window. The model treats the transport lanes as lossless buffers above the component’s finite admission queue, without packet framing, transport retransmission, or a separate link failure process.

Load **Two-device uplink** to compare these quantities with end-to-end latency. At 1 Mbps a 1,000-byte frame serializes in 8 ms. A frame emitted at 0 ms reaches Core at 13 ms. A second emitted at 1 ms starts serializing at 8 ms and reaches Core at 21 ms. Core’s 4 ms service gives response latencies of 17 and 24 ms. Two delivered frames over 32 ms give 0.5 Mbps and the lane is busy for half the window.

**Interplanetary Relay** starts at the ground antenna. Each 50,000-byte frame crosses the 100 Mbps Antenna–Compute link in 6 ms and the Compute–Operations link in 5 ms, including 2 and 1 ms of propagation respectively. Adding 820 ms to decode and 10 ms to write puts the first archive completion at 841 ms. The on-site network begins after reception from space.

**Checkout microservices** gives every service host and each of its eight available worker devices a full-duplex 100 Mbps connection to one switch. A 1,000-byte message takes 0.08 ms to serialize and 0.02 ms to propagate on each hop. The modeled switch draws a constant 5 W. Under the venue wiring in **Concert cues**, requests and replies likewise use independently measured physical directions. [Concert experiment](studio-show-cue-narration.md)

## Interpret a result

Times use milliseconds, power uses watts, energy uses joules, and workload rates use requests per second. Each up host has finite lanes. An instance retains its logical execution place during a blocking call and releases its lane between local tasks. Local queued and dispatched connections release the source at handoff admission. Cross-device queued and dispatched connections release it after enqueueing for physical transfer. Dispatch selects at most one destination and makes one attempt. The default load-balancer template uses an ideal live observation. A sampled policy can observe old values. Check the trace for a lost or late handoff.

A handler’s exact minimum, maximum, mean, range and population standard deviation come from its declared weighted alternatives. End-to-end minima, maxima, standard deviation and 95th percentile summarize observed completions. The model records censored requests separately. Deadline success divides timely qualifying requests by eligible offered requests across all replications. Approximate intervals use replications as the sampling unit where supported. A stochastic sweep leaves a tail target unresolved when it has only an observed percentile. A passing cell describes a tested condition and does not establish a continuous capacity bound.

### Measure several outcomes for one request

A workload can observe several named output milestones independently. A replication counts a milestone at most once for each original request and keeps repeat emissions as a separate diagnostic. This uses the full simulation event stream across replications. The retained trace is a first-replication explanation and can be truncated. The histogram and latency statistics include first observed outputs, measured from the original offer.

Under **Run checks**, select a note to inspect a subscription whose class is absent from the configured workloads or an unobserved output with no modeled path from its arrival input. When a note has evidence from a sampled execution, it names the receiving port and opens its connection or attachment. The workload or assertion is also available for inspection. The sampled handoff shows where the message went and can help explain a failed expectation. A short horizon can leave an output unobserved even when a path exists. The publish–subscribe trace shows how many attachments matched each publication and names up to three excluded attachments with their filters.

```text
Observe display At display.displayed {
  Deadline 80 ms;
  RequestClasses [stage];
}
Observe archive At archive.recorded {
  Deadline 700 ms;
}
```

With classes omitted, every offered request is applicable. An explicit empty class list makes none applicable. With a deadline omitted, the declared workload deadline applies. A milestone's eligible denominator includes applicable offers with a full deadline window available. On-time, late, and unobserved eligible requests partition that denominator. For a shorter follow-up window, Studio distinguishes a milestone already seen from one still censored. A missing observation by the horizon is evidence of non-observation over that run. It does not identify the physical cause or establish permanent loss.

Use **Analysis → Compare designs** for two versions of the architecture. The comparison aligns common workload, output, class, and deadline criteria and also displays measurements unique to one design. A publication acceptance output and a completed-work confirmation use different observation names because they establish different facts. In **View first replication trace**, use **Original request** to follow a single offer and **Offers and milestones only** to show its measured events. Trace filters leave the full-run tables unchanged.

**Results** starts with one summary per workload. It shows completions observed, deadlines met among eligible arrivals, observed latency, failed output checks, and any additional output milestones. An arrival is deadline-eligible once the run includes its full deadline window. A milestone can apply to selected request classes. Use **View execution** to open a retained sample for that workload.

In **Results → Execution sequences**, choose an original request and replication, or move between retained executions with **Previous** and **Next**. The sequence starts at the workload arrival and groups component lifelines by their deployed device. Each arrow names its connector when available and shows elapsed time from the arrival to the receiving handoff. A leg time measures from the component’s send to that handoff and can include waiting, connector delay, and physical transport. Outputs without a receiver appear on the emitting lifeline. Admission and processing details remain in the event trace. The **Message timeline** shows the same events and can open the editable attachment. **Back to request** returns to the exact message you opened. Printing includes the text timeline.

The simulator retains at most 128 executions overall from the first eight replications, with up to eight early arrivals per workload per replication, and at most 64 messages per execution. A result indicates when it has omitted executions or messages. A different sample can show a different probabilistic outcome. Only the full-run tables aggregate experiment results.

Availability and time to failure or repair can describe a host or a service’s structural readiness. Structural readiness asks whether a path is available through up hosts. A ready path can still lose a request to admission, routing, its deadline, or a functional assertion. Instances on a host share its failure process. The finite exact service analysis covers up to six faultable hosts with independent exponential clocks per physical host. Simulated mission reliability counts runs without a readiness loss, simulated time to first failure is restricted to the horizon, and observed mean repair time includes completed outages with separate censoring counts. Run energy includes warm-up and drain. Observation-window energy covers the same time interval as measured utilization. Every declared up host draws its idle power, including a pre-provisioned host with no replica yet.

The model uses bounded open workloads, fixed allocations, locally guarded state, and explicit emitted events. Service demands, power, and availability assumptions come from the authored model. Autoscaling is outside the simulator’s supported semantics. Model results give formative feedback under supplied assumptions. The research basis, independent oracles, and limits of the evidence are recorded in the [implementation crosswalk](superpowers/specs/2026-11-28-architecture-studio-evidence.md).

## Verify the browser entry point

```sh
bundle exec jekyll serve --host 127.0.0.1 --port 46381
```

With that server running, open [Architecture Studio](http://127.0.0.1:46381/SEBook/tools/architecture-studio) or run the browser checks.

```sh
JEKYLL_PORT=46381 PLAYWRIGHT_SERVE_BUILT_SITE=1 A11Y_INTERACTIVE_CHECKS=1 \
  A11Y_INTERACTIVE_FEATURES=architecture-studio npx playwright test --project=chromium \
  tests/architecture-studio*.spec.js
```
