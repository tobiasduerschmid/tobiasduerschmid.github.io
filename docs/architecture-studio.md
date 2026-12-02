# Architecture Studio

Architecture Studio, under **SEBook → Tools → Architecture Studio**, is where you model a component-and-connector architecture, deploy it on hosts, state workloads as quality attribute scenarios, simulate it, and improve it with styles and tactics. Architecture, Deployment, Workloads, and Library are four views of one versioned model. Results shows the latest run. The run executes in a browser worker, and any edit to an analysis input marks the results stale. Diagram positions are saved with the design and can change without invalidating a run. The browser keeps one local draft. **Project → Download JSON** saves a named copy for re-entry or transfer.

**Project → Example design** lists editable models; **Load example** opens the selected one. **Project → Watch the Studio tutorial** opens a narrated walkthrough that compares call–return with publish–subscribe for a concert cue service. Its screens were captured from an earlier version of the editor, so some controls look different, and its call–return timings predate the current engine. [Example and measured results](studio-show-cue-narration.md) gives the current values.

**Analysis → Architecture review** saves a six-part quality scenario, a design decision and its tradeoffs, or a static module and its allowed dependencies. **Analysis → Styles and tactics** checks a style claim and applies tactics. **Analysis → Compare designs** runs two designs on the same workload.

## Build a design

### Follow the design path

The **Design path** strip under the view buttons lists the steps of the method in order: Components, Connectors, Behavior, Deployment, Workload, Simulate, and Improve. Each step reads *Not started*, *Needs attention*, *Uses defaults*, or *Done*. Improve reads *After the first run* until a run has results. A step's button opens the view where that step is done. Below the list, one sentence says what to do next, and the button beside it does it.

*Uses defaults* marks a step that works only because the Studio supplied a value: a new component's starter behavior of 10 ms, or the one automatic host that runs every new component. Once a run has results, the next step points at those defaults, for example *Open Component1 behavior*, so that you replace each assumption with your own. *Needs attention* marks a step with a problem that blocks a run, and Simulate reads *Needs attention* when the design changed after the last run. On a screen narrower than 680 px the step list starts closed; open *Design path* to see it.

A new design reaches its first result in four actions:

1. Choose **Project → New design**. The empty Architecture canvas shows *Start your architecture* with *Add first component*, *Open an example*, and *Watch the tutorial*.
2. Choose *Add first component*. The Studio adds a component of a new component type, Component1, with an input port `receive`, an output port `send`, and a handler that works for 10 ms and emits on `send`. The component runs on the automatic host Host1.
3. Choose *Add workload* in the design path. The Studio opens Workloads and adds a workload that offers one request at the component's input at 0 ms and expects it at the output within 1,000 ms.
4. Choose *Run simulation*. Results reports that all 8 requests finished within 1,000 ms. The experiment repeats the run 8 times by default, with one request in each run.

### Add components and connectors

The Architecture palette, labeled **Add**, has three groups:

- **New.** *New component* adds a component of a new type with the starter behavior. *More component kinds* opens five more kinds, each with its own new type: *Sink* (receives an event and ends its path after 10 ms), *Splitter* (sends a copy of every event to both of its outputs), *Router* (sends each event to one of its two outputs with equal chance), *Request–reply service* (answers each Request event with a Reply event), and *Load balancer* (passes each event to the next of the components it connects to, in turn).
- **Reuse a type.** One button per existing component type or assembly. Use it to add another occurrence that shares the type's ports and behavior.
- **Connectors.** *Connector catalog* opens *New connectors* and the eight typed connectors. See [Change a connector's type](#change-a-connectors-type).

*More component kinds* and *Connector catalog* open as a panel over the canvas; Escape or a press outside closes it.

Activate a palette button to add the element. While the open diagram has no hand-placed elements, the automatic layout places it. Drag a palette item instead to see its outline and drop it where you want it.

To connect two components, drag from the `+` handle of an output to a compatible input, or activate the two ports in sequence. Two ports are compatible when they carry the same event type. The new connection gets the type chosen under **New connectors**, which starts as *Queued* and lasts for the page session. Drop on empty canvas to choose a compatible element and port to create; with a handle active, **Create connected element** opens the same chooser from the keyboard. Creating and connecting form one undoable edit.

Select a component to edit its **Properties**: *Instance ID*, *Component type*, the fieldset **Behavior of {type}**, *Assigned host*, and *Waiting capacity*. **Behavior of {type}** has a *Processing time for {input} (ms)* field for each handler with one outcome, summarizes a handler with several outcomes ("notify: 2 outcomes, mean 165 ms"), and says how many components share the type ("Only this component uses type Component1."). A processing time belongs to the type, so changing it changes every component of that type. In Library, **Duplicate type** copies a component type with its ports and behavior under the name `{type}Copy`.

Right-click a component, or select it and choose **Actions**, to **Duplicate** it, **Change component type**, **Apply tactic**, or **Delete** it. A duplicate keeps its type and instance settings and starts with open ports. Right-click empty Architecture canvas to add a component at that point.

### Define behavior

Select a component's **Open** control (named "Open {component} behavior") to edit its type's behavior as an activity diagram. The palette offers *Input port*, *Output port*, *Handler*, *Outcome*, *Local state*, and *Routing attachment*. A new input port comes with a handler and one 10 ms outcome. A new output port added while an outcome is selected is emitted by that outcome. A handler has weighted outcomes, each with a duration, emitted events, and timers. Stateful types also have a **State machine** view of the same handlers. Select a routing attachment to edit its built-in or inline rule program, candidate weights, and telemetry. **Inspect executable definition** follows the applied operations to their definitions.

An executable input needs a handler for the event it receives. If one is missing, the diagram marks the connection and the receiving port with a red dashed line or outline and an error description. **Show connection** focuses the connection. The **Open behavior** action selects the affected input, where **Add Handler** defines its response.

### Deploy the components

**Deployment** places each component occurrence on a host, drawn as a UML device with its processing lanes, power, and failure and repair rates. Drag an occurrence or its **Allocation** label into another device, or choose **Assigned host** in Properties. A dashed device outline identifies the drop target. Dropping between devices keeps the original assignment. Undo restores both the assignment and its layout. Shared assemblies declare host roles; an occurrence binds those roles to hosts or to the enclosing assembly's roles. **Open assembly** edits the shared definition, while the selected occurrence's properties edit its own placement and bindings. **Back** returns to the enclosing diagram. Hosts belong to sites, which set the network time between them; see [Model the network](#model-the-network).

### See other views on the diagram

**Overlays**, in the diagram tools, adds rows from other views to the end of each card in Architecture and Deployment. The diagram stays one view; an overlay row is labeled and can be turned off.

- **Allocation** shows `{host = Antenna}` on each component, which opens it in Deployment. A connector box whose ends run on different hosts shows `{crosses A to B}`. Deployment shows allocation itself, so the checkbox is disabled there.
- **Workloads** shows where each workload enters or completes, for example "contact arrives at receive", which opens the workload.
- **Results** shows each component's completed services, mean waiting, and mean processing ("141 served · wait 71.6 ms · work 164.2 ms") and each host's utilization. It is available after a run and clears when the results go stale.

Escape or a press outside closes the list of overlays. A component changed by an applied tactic always shows a row naming the tactic, such as "tactic tactic-1", which opens it for editing.

### Find, check, and arrange

- Open **Find** or press **Ctrl+K** or **Cmd+K** from the workspace. Search for an element, a device, or a qualified port such as `receiver.dispatch`. Results name the view and scope and select the match in its diagram. Switch between Architecture and Deployment to follow a selected occurrence to its allocation or back to its connections.
- **Run readiness** lists missing inputs and model problems before a run. On a narrow screen it appears as **Check run**. Choose a problem to open the editor where it can be fixed. **Canvas** collapses book navigation and gives the diagram more room. **Add**, **Find**, and **Fit** stay available. Select an element and open **Properties** to edit it.
- To reposition an element without dragging, select it and open **Properties → Layout**. Use the direction buttons or **Place on diagram** and choose a position with one tap. **Reset layout** in the diagram tools removes manual positions for the open diagram and arranges it from the current model. **Fit** brings the drawing into view. The print view includes typed connections, scoped allocation, workloads, and available results in the light palette.
- Move two fingers over a diagram to pan, or use the **Pan** menu. You can place and connect elements in any direction, including above and to the left of the starting diagram. Pinch over a point to zoom around it. A mouse can zoom with Ctrl or Command plus scroll. Select a connection to reveal **Move source** and **Move destination**. Drag a grip to a compatible port, or activate it and then choose the port. Escape cancels the pending change. The connection keeps its identity and settings.
- Valid edits in **Properties** update the design without pressing **Save properties**. Finishing a continuous edit gives one history step. A rejected edit leaves the attempted value visible in the field for correction, except in a select that refuses a change, which shows the saved value again and says so. Select a diagnostic to open the relevant diagram port, attachment, or property.

**Undo** and **Redo** are in the workspace header and share one history across diagrams, applied text, and model forms. Each drag, applied document, and layout reset is one edit. When removing a component occurrence, the Remove button names how many connections the same edit removes. Update any workload, public binding, style, or tactic that still references the occurrence before removing it. While the workspace has focus, use **Ctrl+Z** or **Cmd+Z** to undo. Use **Ctrl+Y**, **Ctrl+Shift+Z**, or **Cmd+Shift+Z** to redo. Text fields keep their browser editing history. The open design keeps up to 50 undo steps in this tab. Opening another design, loading an example, starting a new design, or reloading begins a fresh history. The restored model and diagram positions are saved with the draft.

The diagrams use UML component symbols, named square ports, deployment nodes with contained allocations, and state-machine and activity notation where those match the model. **Diagram notation**, below the diagram, explains the symbols of the open view. Queueing, dispatch, and event directions describe Studio execution rules. See UML 2.5.1 §§11.3.4, 11.6.4–5, 14.2.4, and 19.2.4 for the notation behind these projections. [OMG Unified Modeling Language 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

The examples cover relay decoding and archiving, inspection stages, checkout backed by a shared database, and two nested processing links. In **Nested processing links**, open Definitions and follow **left · Verify and stamp → left/inner · Parcel verification → start · Parcel → left--inner--work → physical host → Finite queue admission**. Follow the right occurrence to see a different private actor on the same physical host. The shared library definition can be opened from either occurrence. In a run, the first-replication trace links back to the executed definitions. An expanded routing decision shows the samples, candidate order, scores, cursor, or draw used at that instant. Long candidate lists show their full counts and the selected target.

## Define a workload as a scenario

A workload states how the system is used and what response it must give, in the parts of a quality attribute scenario: a stimulus arrives at an artifact, the system responds, and a response measure says what counts as good enough. Open **Workloads** and choose **Add Workload**, or select an existing workload card.

The card names the workload with `«workload»` and states its arrivals and its response measure, for example `every 250 ms (4 requests/s) · within 1,200 ms`. A target below 100% shows in the measure: `95% within 1,200 ms`. The card's handles are **Arrives at**, which connects to the input port where requests arrive, **Completes at**, which connects from the output that completes a request, and **Also check**, which adds an output to check. The view draws the architecture's connections as read-only context in the Architecture layout, so the path from the entry port to the completion port is visible. Edit that wiring in Architecture.

The workload's Properties start with a sentence that restates the scenario and follows each change: "One Frame arrives at receiver.receive every 200 ms (5 per second). At least 95% must reach archive.written within 1,200 ms. Arrivals stop before 20,000 ms." The fields are grouped by scenario part:

- **Stimulus.** *Arrival pattern* is *Single event*, *Periodic (steady rate)*, or *Stochastic (random arrivals)*. A periodic or stochastic pattern has *Rate (requests/s)* and *Interval (ms)*, two views of one stored interval: a rate of 5 sets the interval to 200 ms. Choosing a repeating pattern for a workload with no rate yet starts it at 1 request per second, in the same edit. *Arrival window and request class* holds *Start time (ms)*, *Stop before (ms)*, and *Request class*. A stochastic pattern uses the interval as the mean time between arrivals.
- **Artifact.** *Arrives at*, the input port where requests arrive.
- **Response.** *Completes at*, the output that completes a request.
- **Response measure.** *Completion deadline (ms)* and *On time at least (%)*, the share of requests that must meet the deadline. With random arrivals some request is late eventually, so a run can show a share such as 95% but never that every request is on time.

A scenario's source and environment have no executable counterpart. They belong in the scenario record under **Analysis → Architecture review**, which **Open Architecture review** opens. **Output milestones** and **Output assertions** are disclosures for further outputs to observe and checks to apply.

Select **Experiment** to set the run: *Horizon (ms)*, the simulated time; *Replications*, the number of independent runs, where more runs narrow the estimates; *Seed*, which repeats the same random draws; and the *Observation window*. The experiment card reads, for example, `23,000 ms simulated · 8 runs`.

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

`OnTime 95 %;` inside a workload states the share of requests that must finish within the deadline (`onTimeTarget: 0.95` in JSON). Omitted, every request must. The share must be above 0% and at most 100%, and the text prints it only when it is below 100%. In the workload form it is **Response measure → On time at least (%)**; the workload card then reads `95% within 1,200 ms`.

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

## Check a style

A style claim says that the design follows an architectural style: which components and connectors play which roles, and which rules they obey. The **Style** button in the Architecture diagram tools shows the first saved claim and whether the design conforms: *Style: none declared*, *Style: Pipes and filters, conforms*, or the number of violations. It opens **Analysis → Styles and tactics** with that claim loaded.

1. Choose a *Style profile*. Under the description, **What the style requires** lists the roles with how many members each needs ("Roles: source (any number), filter (at least 1), sink (any number)."), the connector types allowed between roles, and the topology rules. For pipes and filters, client–server, peer-to-peer, publish–subscribe, and the shared repository, a paragraph states what the style promotes and what it costs, with its source in *Documenting Software Architectures*.
2. Under **Role bindings**, choose **Suggest roles** to read the roles off the connections in the chosen context, or choose the members of each role yourself. Suggest roles is available for the profiles whose roles follow from the topology. Check its result before you save it.
3. Choose **Check style**. Each violation names its rule and offers **Inspect** and **Show in Architecture**, which selects the component or connector so you can change it in place.
4. Choose **Save style claim**.

Once a claim is saved, each member shows its role as a stereotype above its name, such as `«filter»`. The connector types the style allows come first in the **Connector type** field and under **New connectors**, in a group named "Allowed by Pipes and filters", and the matching catalog entries say so. For example, load **Inspection pipeline**, open Styles and tactics, choose **Suggest roles** for Pipes and filters (it assigns `inspect` and `pack` to the filter role), and save: the Style button reads *Style: Pipes and filters, conforms*, and the Connector type field of their connection lists Queued and Pipe first.

A style claim can follow its assigned roles or specify an open or closed scope with explicit members. Its member choices include replicas created by a tactic in that occurrence. Structural style conformance is a separate check from whether a run meets its timing, loss, or energy targets.

## Apply a tactic

A tactic is a design decision that improves a quality attribute. The Studio records three tactics as rewrites that it replays when it elaborates the design, so you can preview, compare, edit, and remove them: *Replicate and distribute* (maintain multiple copies of computations), *Increase waiting capacity* (bound queue sizes), and *Decouple a blocking branch* (introduce concurrency). A quality goal stays with the workload scenario and its measurements; the tactic records only the mechanism.

Start from the element you want to change:

- A selected component's Properties have a **Tactics** fieldset with *Increase waiting capacity…*, and *Replicate and distribute…* when a connection feeds the component. A blocking call offers *Decouple (introduce concurrency)…*.
- **Actions → Apply tactic** on a component opens the menu *Tactics for {component}*.
- A result finding can offer a tactic, such as *Replicate alerts*.

Each of these opens the tactic form in Styles and tactics with the tactic and its target filled in. Then:

1. Set the tactic's parameters, or choose **Use example parameters**.
2. Choose **Preview tactic**. The preview table lists each edit with its location, the value before, and the value after, for example the waiting capacity of `alerts` from 16 to 32.
3. Choose **Compare tactic** to run the designs before and after on the same workload.
4. Choose **Apply tactic**. The application is saved as an ordered `tacticApplications` record, named `tactic-1`, `tactic-2`, and so on.

An applied tactic shows on the element it changed as a row naming it, such as "tactic tactic-1", which opens it for editing. The element's Properties show the value in effect beside the authored one: "Effective with tactic-1: 32". **Applied tactics** lists every application with **Edit** and **Remove**. If a later edit removes a target or violates a precondition, the editor reports which application failed and keeps the last valid draft. Results for replicas are added onto the component they copy.

The **Tactic catalog** at the top of Styles and tactics lists the performance and availability tactics of *Software Architecture in Practice* under their qualities and categories: control resource demand and manage resources for performance; detect faults, recover from faults, and prevent faults for availability. Each category is a disclosure that names how many tactics it holds. If you came from an element or a finding, opening the catalog opens the category that fits it: *Manage resources* for *Increase waiting capacity…*. Each card gives the approach, what the tactic promotes, what it inhibits, and how the Studio expresses it. A card offers **Use this tactic** for the three recorded tactics, **Show where to change it** for a tactic that is a property of an element (a host's processing lanes for *Increase resources*, a dispatch output's routing policy for *Schedule resources*), or says "Not expressible" with the reason, as for *Prioritize events*: the Studio schedules first come, first served.

Changing a connector's type edits the design. Applying *Decouple a blocking branch* to the same connection records the change as a named decision that you can preview, compare, and remove. The replication rewrite copies and redistributes point bindings. It does not apply to an instance that a named connector feeds; to scale such a design, place replicas and attach them to the connector's roles yourself so that its contract is visible. The waiting-capacity tactic can be applied to a component used by a named connector.

Open **Applied tactics** or follow a simulation trace to inspect the scoped request and the concrete edits. Each generated replica or binding links to its application and the record it was copied from. The original library remains openable even when no occurrence uses it.

The concert examples compare two coordination structures on one workload. A call–return desk confirms completed work through correlated replies. A publication desk confirms that a cue was published, and separate measurements establish display and archive completion. Stage cues on time rise from one of three with calls to three of three with publication, and both designs record all six cues. [Concert examples and independent calculations](studio-show-cue-narration.md)

## Change a connector's type

Every interaction between components is a connector with a type, roles, and attachments. A connector whose type is all that needs stating is drawn as a line with a stereotype, with its non-default properties as tagged values: `«queued» {delay = 10 ms}`. A selected line names its two roles, source and destination, at its ends. Every typed connector is a `«connector»` box with its roles as ports, even with only two attachments, because it can gain more. A call–return box says `{caller = waits}` or `{caller = continues}`. In the document, a line is a `connections` record (Queued, Blocking call, Dispatch) and a box is a connector instance of a Library type.

**Connector catalog**, in the Architecture palette's Connectors group, holds:

- **New connectors**, the type that a port-to-port connection gets. It starts as *Queued* and lasts for the page session.
- The eight typed connectors, each with one sentence for its participants: *Pipe*, *Message queue*, *Competing consumers*, *Publish–subscribe*, *Broadcast*, *Synchronous call–return*, *Asynchronous call–return*, and *Join*. Placing one creates its Library type on first use. Attaching the first port of an event type gives the connector's roles that event type; a type that other connectors share is copied instead of changed.

For example, in a new design with two components, set **New connectors** to *Message queue* and connect the first component's `send` to the second's `receive`. The Studio draws a `«connector»` box `messageQueue1 : MessageQueue` with roles `producer` and `consumer`.

Select a line or a connector box to change its type:

- **Connector type.** One field lists every type in three groups: *Lines* (Queued, Blocking call, Dispatch), *Catalog connectors* (the eight above), and *Library types*. With a saved style claim, the types the style allows come first. The sentence under the field says what the chosen type means for the participants, such as "The sender continues without waiting. It does not learn whether the receiver finished." Changing the type converts the record in one undoable edit and keeps the attachments. All the lines from one output convert together, because an output attaches to one connector.
- **What a conversion keeps and refuses.** A line becomes a connector instance with the same id, its output on the input role, each destination on the output role, and its delay. A connector becomes one line per sender and receiver. A type that needs more than the connector has (call–return needs reply attachments, a join two branches) is created with what exists, and Run readiness names what is missing. A conversion is refused when the new type cannot hold the connector, when it would lose subscription filters or dispatch weights, when it would drop reply attachments, or when an applied tactic refers to the connector. A refusal leaves the document unchanged and names the limit: in the Interplanetary Relay, changing the receiver's dispatch connector to Pipe gives "A Pipe connects one writer to one reader. This output has 4 receivers. Choose Broadcast or Publish–subscribe, or remove receivers first." Settings without a counterpart in the new type are dropped. Between Synchronous and Asynchronous call–return only the caller setting changes.
- **Instance overrides.** A connector box's Properties have *Instance overrides* for the settings of its type, such as *Request delay (ms)*, *Reply delay (ms)*, *Reply timeout (ms)*, and *Caller behavior*. A blank field inherits the type's setting. **Customize a copy** copies the type as `{type}Custom`, switches this connector to the copy, and opens it; see [Open and customize a connector type](#open-and-customize-a-connector-type).

A connector has one name everywhere: the catalog's label, which the inspector, the results, and print use too. A call–return connector shows which of its two entries it is, and a customized type shows its base kind's label.

When the ends of a connector run on different hosts, its Properties state the time for one message, for example "This connection crosses Antenna to Compute, 6 ms per Frame."

## Model a reusable connector

Library holds reusable connector types. A named instance on the Architecture canvas has its own typed roles and attachments. One subscription channel can feed several subscribers. Its definition and its elements are inspectable. **Notification channel** includes a wildcard subscriber, an urgent subscriber, and a daily subscriber. Its urgent request reaches the first two.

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

An instance can override available settings in its own `Settings` block. For call and return, declare four roles with `Phase request` or `Phase reply`. The callee emits an actual reply, and the connector correlates it to the originating caller, with request and reply delays and a timeout. A broadcast sends to every attached receiver. Publish–subscribe sends to matching subscriptions using the request class as the topic. A pipe supports ordered incremental handoff through a finite buffer to one downstream filter and blocks its writer when full; it never drops a write. A message queue buffers independently, polls its downstream consumer for admission and drops or blocks when full, by its `Overflow` setting. The capacity of a pipe or queue counts the items in transfer and is at least 1. Set the type’s protocol to `competing-queue` to rotate through ready consumers for each item at the head of one shared queue. An item binds to a consumer only when that consumer admits it; a consumer that has become full or failed while the item crossed to it sends the item back to the head, and the next ready consumer is tried. Each item goes to at most one receiver. A connector’s delay is transfer latency: the sender continues at emission, or for a buffered connector when the buffer accepts the item, and transfers of different items overlap. A correlated join drops a request whose branches are still incomplete at its `Timeout` (default 1,000 ms) and names the missing branches in the trace event **Join timed out**. The source model also retains existing two-ended connector declarations.

**Museum catalogue · parallel clearances** adds a `correlated-join` connector in the Library. A join collects arrivals at its receiving device and releases once it has heard from every distinct branch of the same original request. Select the join to inspect its attachments, request identity and executable elements. The poster arrives after the painting yet finishes both checks first. Changing the join delay changes the observed completion times. [Model and timing checks](../scripts/tests/architecture-studio-examples.test.js)

Two examples show how to build additional mechanisms from inspectable components and connectors.

- **Incremental pipe and complete batch** offers three events at 0, 1, and 2 ms to each alternative. The pipe presents records individually at 2, 3, and 4 ms: each record spends the 2 ms delay in transfer, and transfers overlap. The reusable batch representation exposes the `BatchGate` state machine. It emits a batch only after the second input, with archive at 3 ms. The third input remains in a partial batch. The emitted event marks completion of a group, with its causal parent set to the triggering record. [Executable example and checks](../scripts/tests/architecture-studio-connector-compositions.test.js)
- **Read and write through a repository** exposes `put` and `get` at the boundary of one reused store. A read observes the last completed write, including one from a different workload. Its finite states hold an empty value, A, or B. Open the internal behavior to see each guarded read and write. This model represents one bounded value in memory. [Executable example and checks](../scripts/tests/architecture-studio-connector-compositions.test.js)

**Receipt rendezvous** models a receiver that becomes ready at 6 ms. It acknowledges receipt at 7 ms; the sender continues at 8 ms and the slow archive finishes at 17 ms. Changing the data call to nonblocking allows the sender to continue before receipt. **Plant survey** splits work, groups results by species and admits a subsequent survey only after both reducers finish. A second offer while the survey is active receives an explicit busy outcome. Open the behaviors and connector bindings to change these policies. [Worked simulation oracles](../scripts/tests/architecture-studio-examples.test.js)

For implicit invocation, use the Notification channel and follow an emitted event to the matching handlers. For a callback, use the call–return connector with `Blocking false` and bind the return role to a separate continuation input. A broker is a component that receives submissions and emits work into a dispatch pool or queued consumer channel. A static registry can be represented as a lookup component whose reply reaches a caller’s continuation before it emits a second invocation. These compositions expose their intermediate events in the trace.

### Open and customize a connector type

A connector type is built from elements, each with its own contract (see [Connector elements](#connector-elements)). Open a type to see its elements and change them.

1. In **Library**, select a connector type's **Open** control (named "Open {type} connector"), or **Open connector** in its Properties. The view shows the type's roles at the ends and one card per element between them, in the order the simulator applies them, for example `Distribute · matching`, `Transfer · 3 ms`, and `Deliver · reject` for the Notification channel's `NoticeChannel`. With a Reply element, a second row carries the reply back from the callee's role to the caller's role. A sentence above the diagram states the type's contract.
2. A catalog type says "This is the catalog’s Publish–subscribe. Customize it to change its elements." Choose **Customize** to give the type its own elements; the change applies to every connector of that type. To change only one connector, choose **Customize a copy** in that connector's Properties instead.
3. Add elements from the palette: **Join**, **Shared buffer**, **Receiver buffer**, and **Reply**. A button that would break a composition rule is disabled, and its description gives the reason. Select an element to change its parameters, such as *Capacity* and *When full* for a buffer, *Distribute to*, *Delay (ms)*, *When the receiver is busy*, *Timeout (ms)*, or *Caller*. A change that breaks a composition rule is refused with the rule, such as "Wait and poll need a buffer to hold the item.", and the field shows the saved value again. Join, the buffers, and Reply can be removed; Distribute, Transfer, and Deliver cannot.
4. **Connector type settings** opens the type's settings, and **Back to Library** returns.

The contract sentence follows every change. The DSL tab of this view edits one `ConnectorType` block, with an `Element` declaration per element of a customized type.

## Model the network

A message between components on the same host never touches the network. Between hosts, the Studio adds the time to send the message and its propagation delay. **Network settings**, in the Deployment view, chooses the *Network model*: *Sites*, which a new design uses, or *Explicit links*. In both models whole messages are forwarded: there are no packets, protocol overhead, loss, or congestion control.

### Sites

A site is a group of hosts on one local network, such as an office LAN or a field station on a mobile connection. Deployment draws each site as a `«site»` frame around its devices, with its profile, delay, and bandwidth: `LAN · 0.2 ms · 1000 Mbps`. A host without a site belongs to the site `Local` with the LAN profile, so a new design with several hosts runs without any network input.

1. Choose **Add Site**. Its Properties have *Site ID*, *Profile*, *Delay (ms)*, and *Bandwidth (Mbps)*. A profile fills in both numbers: LAN (0.2 ms, 1000 Mbps), Wi-Fi (2 ms, 100 Mbps), Internet (40 ms, 50 Mbps), Mobile (80 ms, 10 Mbps), or Satellite (600 ms, 2 Mbps). Other numbers read *Custom*.
2. Put a host in the site with the host's *Site* field.
3. Connect two sites by their *Site link* handles, from one site's output to the other's input. A site link starts with the Internet profile and shows `40 ms · 50 Mbps`. Its Properties have *Site link ID*, *From site*, *To site*, *Profile*, *Delay (ms)*, and *Bandwidth (Mbps)*. A site link carries messages in both directions, each direction on its own lane.

Two sites with hosts that exchange messages and no chain of site links between them are a run-readiness problem: "No connection joins site Local to site Site1."

Within a site, a message takes the sending host's outgoing lane for its size in bits divided by the site's bandwidth, then the site's delay. Between sites, it also crosses each site link on the quickest chain for that payload, each with its own lane and delay. Lanes are first in, first out, so a message waits behind earlier messages on the same lane. For example, with a site Field at 5 ms and 1 Mbps, a 1,000-byte event from one Field host to another arrives 8 + 5 = 13 ms after it is sent. Sent across a 40 ms, 1 Mbps site link to a host in another site, it arrives after 8 + 5 + 8 + 40 = 61 ms.

A message's size comes from its event type: a behavior port's *Payload size* (*Signal (128 B)*, *Record (1,024 B)*, *Document (102,400 B)*, *Media (10,485,760 B)*, or *Custom*) and *Bytes*, or the *Event sizes* in Network settings. A blank size uses 1,024 bytes. A connection or connector whose ends run on different hosts states the time for one unloaded message in its Properties, and the Allocation overlay marks such a connector box `{crosses A to B}`.

```text
Deployment {
  Host Edge {
    Lanes 1;
    MeanFailure never; MeanRepair never;
    IdlePower 10 W; ActivePower 30 W; DownPower 0 W;
    Site Field;
  }
  Site Field { Latency 5 ms; Bandwidth 1 Mbps; }
  Site Office { Latency 0.2 ms; Bandwidth 1000 Mbps; }
  SiteLink uplink { From Field; To Office; Latency 40 ms; Bandwidth 1 Mbps; }
}
```

### Explicit links

Choose **Explicit links** in Network settings to draw each physical link yourself. A design that already has explicit links, as every example with traffic between hosts does, keeps them. Switching back to Sites asks before it removes drawn links.

In Deployment, connect a host's **Network** output to another host's **Network** input. Set *Propagation delay (ms)* and *Bandwidth (Mbps)*. Select **Bidirectional (independent lanes)** to give the link a separate first-in, first-out lane for each direction. Every handoff between hosts needs a directed route, and a call–return connector also needs a route from the callee back to the caller. Select the run diagnostic to focus the source Network output in Deployment; it names the destination input for the missing direction.

```text
Link uplink {
  From Edge;
  To Core;
  Latency 5 ms;
  Bandwidth 1 Mbps;
}
EventSize Frame 1000 B;
```

The simulator chooses a fixed shortest unloaded route using serialization plus propagation for that payload size. A hop starts when its direction can serialize the full frame, then adds propagation. Each later hop starts after the previous hop delivers the frame.

Load **Two-device uplink** to compare these quantities with end-to-end latency. At 1 Mbps a 1,000-byte frame serializes in 8 ms. A frame emitted at 0 ms reaches Core at 13 ms. A second emitted at 1 ms starts serializing at 8 ms and reaches Core at 21 ms. Core’s 4 ms service gives response latencies of 17 and 24 ms. Two delivered frames over 32 ms give 0.5 Mbps, and the lane is busy for half the window.

**Interplanetary Relay** starts at the ground antenna. Each 50,000-byte frame crosses the 100 Mbps Antenna–Compute link in 6 ms and the Compute–Operations link in 5 ms, including 2 and 1 ms of propagation respectively. Adding 820 ms to decode and 10 ms to write puts the first archive completion at 841 ms. The on-site network begins after reception from space.

**Checkout microservices** gives every service host and each of its eight available worker devices a full-duplex 100 Mbps connection to one switch. A 1,000-byte message takes 0.08 ms to serialize and 0.02 ms to propagate on each hop. The modeled switch draws a constant 5 W. Under the venue wiring in **Concert cues**, requests and replies likewise use independently measured physical directions. [Concert experiment](studio-show-cue-narration.md)

In both models, network results report delivered throughput, busy fraction, and mean transfer time inside the observation window. The model treats network lanes as lossless buffers in front of the component's finite admission queue, without packet framing, transport retransmission, or a separate link failure process.

## Connector elements

A named connector type is a short pipeline of elements, each with its own contract. The catalog kinds below are compositions of them, and a connector type may list its own `elements` instead of its kind's composition. The engine runs the elements; the meaning sentence, the style check's classification and the tables here are computed from them. This table is printed from `js/architecture-studio/connector-contracts.mjs`, and a test keeps the two identical.

| Element | What it does | Parameters | Formal counterpart | Source |
| --- | --- | --- | --- | --- |
| Join | Releases one item per original request once every attached branch has arrived; an incomplete set is dropped at the timeout. | timeout | Reo join node; the Aggregator’s wait-for-all completeness condition | Arbab 2004, Reo: a channel-based coordination model (FIFOn); Hohpe and Woolf 2003, Aggregator |
| Buffer | Holds items first in, first out, counting items in transfer: one buffer shared by all receivers, or one per receiver. | shared or receiver; capacity; when full: block, drop newest, drop oldest | FIFOn and its lossy variants; a per-receiver buffer is a durable subscription | Arbab 2004, Reo: a channel-based coordination model (FIFOn); Hohpe and Woolf 2003, Durable Subscriber |
| Distribute | Chooses who receives an item: every receiver, every matching subscriber, or one ready receiver in turn. | all, matching, one-ready | Reo replicator, filter and exclusive router | Arbab 2004, Reo: a channel-based coordination model (FIFOn); Eugster et al. 2003, The Many Faces of Publish/Subscribe |
| Transfer | Adds latency; transfers of different items overlap, and network time is added between hosts. | delay | timed channel | Allen and Garlan 1997, A Formal Basis for Architectural Connection |
| Deliver | Says what happens when a receiver cannot admit an item: drop it, wait until the receiver has room, or ask again at an interval. | reject, wait, poll at an interval | LossySync toward the receiver, or a blocking Sync | Arbab 2004, Reo: a channel-based coordination model (FIFOn) |
| Reply | Correlates a reply with its request and returns it only to its caller, which waits for it or continues at once. | timeout, reply delay, caller waits or continues | request–reply with correlation | Birrell and Nelson 1984, Implementing Remote Procedure Calls; Hohpe and Woolf 2003, Correlation Identifier |

The pipeline is Join, shared Buffer, Distribute, receiver Buffer, Transfer, Deliver, with Reply around it. Distribute, Transfer and Deliver are always present; the others are optional, and each appears at most once. A type keeps its `kind` as the base that fixes its roles and how many receivers it may have. The composition rules:

- Wait and poll need a buffer to hold the item.
- With only a shared buffer, waiting needs Distribute to one ready receiver.
- Join and Reply carry each item straight to its receiver, so they combine with no buffer, and not with each other.
- Reply needs the request and reply roles of a call–return type, and a type with those roles needs Reply.

| Kind | Elements |
| --- | --- |
| Broadcast | Distribute all, Transfer, Deliver reject |
| Publish–subscribe | Distribute matching, Transfer, Deliver reject |
| Pipe | shared Buffer 8 block, Distribute one-ready, Transfer, Deliver wait |
| Message queue | shared Buffer 8 drop newest, Distribute one-ready, Transfer, Deliver poll every 1 ms |
| Competing consumers | as the message queue, on a type that may have several receivers |
| Join | Join 1,000 ms, Distribute all, Transfer, Deliver reject |
| Synchronous call–return | Distribute all, Transfer, Deliver reject, Reply 1,000 ms, caller waits |
| Asynchronous call–return | Distribute all, Transfer, Deliver reject, Reply 1,000 ms, caller continues |

Connector settings map onto elements: `delayMs` onto Transfer, `capacity` and `overflow` onto the shared Buffer (`drop` is drop newest), `retryMs` onto Deliver poll, `timeoutMs` onto Join or Reply, `replyDelayMs` and `blocking` onto Reply. Type settings apply first, then instance settings.

Some execution details follow from the composition. With one possible receiver (a pipe or message queue type) Distribute has nothing to choose, so a shared Buffer binds the item to the receiver on acceptance and starts its Transfer at once; with several, the item is bound when it leaves the buffer, and a competing receiver that cannot admit on arrival returns it to the head. A receiver Buffer binds each copy on acceptance. Drop oldest displaces the oldest held item that is not already being handed over, and counts it as dropped. With Join, each branch pays Transfer on its way to the join at the receiver. With Reply, Distribute addresses the one callee.

The direct connectors (queued, blocking call, dispatch) are built in and not editable. As elements, a queued connection is Distribute all, Transfer, Deliver reject over one link per receiver; a blocking call is Transfer, Deliver reject and a waiting Reply whose settlement returns over the same delay; dispatch is Distribute by the routing policy, Transfer, Deliver reject.

## Connector semantics

Each connector kind follows a published contract. A named kind’s meaning is the sentence its elements compose. The engine’s tests check every line, and this table is printed from `js/architecture-studio/connector-contracts.mjs`. A test keeps the two identical.

| Connector | Synchronization | Buffer | Recipients | Order | Loss | Failure | Meaning | Sources |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Queued connection | The sender continues at emission; the delay is transfer latency. | None in the connection; the receiver’s waiting places hold arrivals. | Every connection on the output gets its own copy. | Transfers overlap; a constant delay keeps the sending order. | A receiver that cannot admit the copy rejects it; the sender is not told. | Nothing returns to the sender. | The sender continues without waiting. It does not learn whether the receiver finished. | Hohpe and Woolf 2003, Point-to-Point Channel; Eugster et al. 2003, The Many Faces of Publish/Subscribe |
| Blocking call | The caller holds its instance until the callee settles; the settlement returns over the same delay as the request. | None. | The first connection on the output. | One outstanding call per caller. | None: every call settles once, unless a host fails. | A rejected, aborted or failed callee stops the caller’s handler with status failed and trace event Call failed. | The caller waits until the callee finishes. A callee that rejects or fails the call fails the caller’s handler too. | Birrell and Nelson 1984, Implementing Remote Procedure Calls |
| Dispatch | The sender continues at emission; the delay is transfer latency. | None. | One destination chosen by the routing policy. | Transfers overlap; a constant delay keeps the sending order. | No eligible destination, or a destination that cannot admit, rejects the item. | Settlement reaches the routing policy only when it asks for feedback. | The sender continues without waiting. The output’s routing policy hands each item to one of the receivers. | Hohpe and Woolf 2003, Message Dispatcher |
| Broadcast | The sender continues at emission; the delay is transfer latency. | None. | Every attached receiver gets its own copy. | Transfers overlap; a constant delay keeps the sending order. | A receiver that cannot admit its copy drops it; the other copies are unaffected. | Nothing returns to the sender. | Every receiver gets its own copy. The item arrives without delay. A receiver that cannot admit the item drops it. The sender continues at once. | Eugster et al. 2003, The Many Faces of Publish/Subscribe |
| Publish–subscribe | The sender continues at emission; the delay is transfer latency. | None. | Every subscriber whose subscription matches the request class, and every subscriber without a match. | Transfers overlap; a constant delay keeps the sending order. | A subscriber that cannot admit its copy drops it. | Nothing returns to the publisher. | Each matching subscriber gets its own copy. The item arrives without delay. A receiver that cannot admit the item drops it. The sender continues at once. | Eugster et al. 2003, The Many Faces of Publish/Subscribe; Hohpe and Woolf 2003, Publish-Subscribe Channel |
| Pipe | The writer continues when the buffer accepts the item: at once unless the buffer is full and blocks. | At most capacity items, counting items in transfer; capacity is at least 1. | The one reader. | First in, first out. | None: a full pipe blocks its writer. End of data is not modeled. | A writer whose host fails while blocked gives up its write. | A shared buffer holds up to 8 items, first in, first out, and blocks the sender when full. One ready receiver, in turn, gets each item. The item arrives without delay. A busy receiver is waited for until it can admit the item. The sender continues once the item is accepted. | Allen and Garlan 1997, A Formal Basis for Architectural Connection; Arbab 2004, Reo: a channel-based coordination model (FIFOn) |
| Message queue | The writer continues when the buffer accepts the item: at once unless the buffer is full and blocks. | At most capacity items, counting items in transfer; capacity is at least 1. | The one consumer, which the queue polls after each retry interval. | First in, first out. | A full queue drops the new message or blocks its producer, by its overflow setting. | A down consumer leaves messages queued. | A shared buffer holds up to 8 items, first in, first out, and drops the new item when full. One ready receiver, in turn, gets each item. The item arrives without delay. A busy receiver is asked again every 1 ms until it admits the item. The sender continues at once. | Hohpe and Woolf 2003, Point-to-Point Channel; Arbab 2004, Reo: a channel-based coordination model (FIFOn) |
| Competing consumers | The writer continues when the buffer accepts the item: at once unless the buffer is full and blocks. | At most capacity items, counting items in transfer; capacity is at least 1. | Exactly one consumer per item: the next ready consumer in turn. An item binds to a consumer only when it admits it. | Items leave in first-in, first-out order; consumers may finish them in any order. | A full queue drops the new message or blocks its producer, by its overflow setting. | A consumer that cannot admit on arrival returns the item to the head and the next ready consumer is tried. | A shared buffer holds up to 8 items, first in, first out, and drops the new item when full. One ready receiver, in turn, gets each item. The item arrives without delay. A busy receiver is asked again every 1 ms until it admits the item. The sender continues at once. | Hohpe and Woolf 2003, Competing Consumers; Arbab 2004, Reo: a channel-based coordination model (FIFOn) |
| Join | The sender continues at emission; the delay is transfer latency. | One set of received branches per original request. | The one receiver, once per original request. | Releases in completion order. | A set still incomplete at the timeout is dropped with trace event Join timed out; a release its receiver cannot admit is dropped. | A receiver host failure forgets the sets it held. | Each request is released once, when every branch has arrived; an incomplete set is dropped after 1,000 ms. The complete set goes to the receiver as one item. Each branch arrives without delay. A receiver that cannot admit the item drops it. The sender continues at once. | Hohpe and Woolf 2003, Aggregator |
| Call–return | A blocking caller waits for the matched reply; a nonblocking caller continues. | None. | The callee, and the matched reply only to its caller. | One outstanding call per blocking caller. | Every request ends once: reply delivered, failure, or timeout. | A failure or timeout stops a blocking caller’s handler with status failed; a nonblocking caller gets no continuation. | Each request goes to the callee. The request arrives without delay. A callee that cannot admit the request fails the call. Each request must be answered within 1,000 ms; the matched reply returns only to its caller. The caller waits for the reply. | Birrell and Nelson 1984, Implementing Remote Procedure Calls |

The simulated measurements per named connector occurrence count deliveries (items a receiving attachment admitted; for call–return, requests and matched replies) and drops (items lost when full, refused by the receiver, timed out, or unavailable). The buffered kinds also report time in the connector, from offer to delivery.

## Interpret a result

Results answers three questions in order: did the design meet each response measure, what limits it, and what could change. Evidence comes before interpretation, so you can form your own diagnosis before you read the Studio's.

1. **Workload outcomes.** One card per workload, described under [Read the result summary](#read-the-result-summary), with **View execution** for a recorded sample and **Keep as baseline**.
2. **Run checks**, when the run has notes about subscriptions or unobserved outputs.
3. **Where the time goes.** A request's latency is waiting, processing, time blocked in calls, time in connectors, and time on the network. The table *Components and connectors* gives each element's completed services, mean waiting, mean processing, mean time blocked in calls, and requests rejected or lost, with the longest waits first. Waiting runs from admission to the start of processing. A caller is blocked while it waits for a reply or for a connector to accept its item. *Network link transfer* gives each link direction's delivered frames and mean transfer time, and *Host utilization* each host's busy share, its availability in this run, and its long-run availability.
4. **Risks and nonrisks**, the findings computed from the run. Each finding names the element, gives the numbers, explains the mechanism in a second sentence, and offers **Show on diagram** and, where one applies, a tactic or the property to change.
5. **Test sensitivity** and **Limits of the evidence**.
6. **Execution sequences**, then **All measurements**, a closed disclosure with every measurement table, and **View first replication trace**.

Times use milliseconds, power uses watts, energy uses joules, and workload rates use requests per second. Each up host has finite lanes. An instance retains its logical execution place during a blocking call and releases its lane between local tasks. A blocking call’s settlement returns over the same delay as its request. When a blocking call fails or times out, the caller’s handler stops there: it emits nothing further, its invocation ends with status `failed`, and the trace event **Call failed** names the caller. A matched call–return reply resumes its caller as a continuation: it needs no waiting place and runs before arrivals already queued at that caller. Queued, dispatched, broadcast, publish–subscribe and join connections release the source at emission; their delay is transfer latency. Dispatch selects at most one destination and makes one attempt. The default load-balancer template uses an ideal live observation. A sampled policy can observe old values. Check the trace for a lost or late handoff.

A handler’s exact minimum, maximum, mean, range and population standard deviation come from its declared weighted alternatives. End-to-end minima, maxima, standard deviation and 95th percentile summarize observed completions. The model records censored requests separately. Deadline success divides timely qualifying requests by eligible offered requests across all replications. Approximate intervals use replications as the sampling unit where supported. A stochastic sweep leaves a tail target unresolved when it has only an observed percentile. A passing cell describes a tested condition and does not establish a continuous capacity bound.

### Time, ties, and estimates

- **Whole nanoseconds.** The simulator counts time in whole nanoseconds. Each authored duration and each random draw is rounded to a nanosecond once, where it enters, so sums of durations are exact and a request that finishes exactly at its deadline is on time. The horizon is at most 8,000,000,000 ms.
- **Ties.** Events at the same time run in this order: host failures and repairs, service finishes, call settlements and routing feedback, deliveries and arrivals, timeouts. A job that finishes therefore frees its waiting place before an arrival at the same time is admitted.
- **A hand-off precedes the next start.** A job that finishes and hands its output on without delay offers it to the receiver at once, before any waiting job starts on the processor lane that the finish released. A router that shares lanes with its replicas therefore behaves as one central queue. A positive delay keeps the sender released at emission: the item travels while the sender works on.
- **Observation window.** A workload counts a request that arrived inside the window. Per-component counts and durations (`admitted`, `waiting`, `execution`, `occupied`, `blocked`, rejections and aborts) and per-connector deliveries, drops and transit times count a job or item by the same rule, so they reconcile with the workload. Utilization and occupancy cover the time inside the window.
- **Exact and estimated.** `result.stochastic` is true when any replication drew a random number. Without draws every replication repeats the first one, and every estimate is exact (`low` equals `high`). With draws, a share that every replication observed as 100% gets the one-sided 95% bound `0.05^(1/n)` to 100% over `n` replications, and a share of 0% the bound 0% to `1 − 0.05^(1/n)`.
- **Random streams.** Each host, component, routing policy and workload in each replication draws from its own `xoshiro128**` generator, whose 128-bit state is the MurmurHash3 of the seed, the replication and the element.
- **Where requests end.** Every arrival inside the window ends as completed (`observed`), lost (`lost`: rejected, dropped by a connector, aborted, failed, or consumed without reaching the completion output), or still in the system at the horizon (`pending`), so `arrivals = observed + lost + pending`. Each component also reports `waitingAtEnd`, its queue at the horizon; `blocked`, the part of each job's occupied time that was not processing; and `blockedBy`, what held it: the callee of a blocking call or the connector of a blocked write.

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

Each workload's outcome card lists its output milestones with their on-time counts, or *Not applicable* for a milestone whose request classes exclude the workload. An arrival is deadline-eligible once the run includes its full deadline window. The tables under **All measurements** give each milestone's full counts and latency distribution.

### Read the result summary

The summary's rules hold for any arrival pattern; [`result-findings.mjs`](../js/architecture-studio/result-findings.mjs) computes them and its [tests](../scripts/tests/architecture-studio-findings.test.js) pin each one on a model small enough to check by hand. A number the run did not measure reads *Unavailable*.

**The outcome card** gives one of five verdicts: *Deadline met*, *Deadline missed*, *No miss observed*, *Undecided*, or *No verdict* when no request arrived or none had its full deadline window. Below the headline come the observed completions, the latency line, the on-time count among eligible requests, completed against offered throughput, and failed output checks. The headline depends on whether the run drew random numbers:

- A run without randomness is exact and states counts, such as "All 8 requests finished within 1,000 ms." A miss reads "{late} of {eligible} requests missed the {deadline} deadline ({share} on time)." With a target below 100%, the headline reads "{on time} of {eligible} requests finished within {deadline} ({share}, target {target})."
- A run with randomness states the share with its 95% confidence interval over runs. Without one it says why: a single run is too few ("22.5% of 80 requests finished within 1,200 ms (1 run, too few for a confidence interval).") and runs that all gave the same share leave no variation to estimate from ("22.5% of 640 requests finished within 1,200 ms, the same share in each of 8 runs."). The verdict is *Deadline met* when the whole interval reaches the target, *Deadline missed* when it lies below the target or a request missed a 100% target, and *Undecided* otherwise. The length of a run is never evidence.
- A run with randomness, a 100% target, and no miss is *No miss observed*: "All 640 requests finished within 1,200 ms in 8 runs." The observation is certain. With every run at 100%, the tightest distribution-free lower bound on the mean on-time share is `0.05^(1/n)`, so the card adds "With randomness in the design, 8 runs bound the miss rate below about 31% at 95% confidence."
- An undecided target below 100% with no miss names the runs that would settle it, `ceil(ln 0.05 / ln target)` (59 for 95%), with a **Set runs to 59** button, or says that it exceeds the 200 runs an experiment allows.

The latency line reads "Mean 841 ms · 95% within 841 ms · worst 841 ms · deadline 1,200 ms" and leaves out the 95% value below 20 completed requests. Requests still in the system at the end are counted in the headline.

**Findings** use the vocabulary of the Architecture Tradeoff Analysis Method. They are listed in this order:

- **Risk**: a decision with an observed harmful consequence under the tested workload. A missed target; an overload, where offered load (arrival rate times mean holding time, per lane for a host) reaches capacity, with the queue left at the end; lost requests by cause; downtime; unrouted dispatches and unreachable outputs. A full waiting queue and a connector that drops items also name the tradeoff point: "a larger waiting capacity loses fewer requests and makes the admitted ones wait longer."
- **Longest wait**, a risk while any workload misses its target and a sensitivity point otherwise. It names the element where requests wait longest and the cause: "Requests wait 71.6 ms on average at alerts before processing starts." While that component spends more of each request blocked in calls than processing, the finding follows the blocked time to the callee that held it, up to eight calls, and targets the last one. Otherwise it says how the component's holding time splits between processing and time blocked in its calls, and names each callee with its share. Its remedy is the replication tactic for that component, such as **Replicate alerts**.
- **Sensitivity point**: when nothing is overloaded, the one component, host, or link with the largest occupancy or utilization `u`, which saturates when arrivals grow by `1/u`: "Compute has the least headroom: it saturates when arrivals grow by a factor of 1.40." Its remedy opens the property that sets it, such as **Set processing lanes on Compute**. No utilization threshold decides a risk.
- **Nonrisk**: a met target, stated with what it was tested under: the runs, the simulated time, the rate, the empty start, and the requests left in the system. With randomness and no miss, it states the observation with its bound and the advice to add runs or state a share. A nonrisk is withheld while requests of that workload are still in the system.
- **Note**: for example, that each workload sends a single request, so nothing competes for a component; give the workload a rate to see waiting.

**Keep as baseline** holds the current outcomes for the page session. After the next run of the same design, each outcome card adds *Compared with baseline*: on-time share, mean latency, 95% within, and completed throughput, before and now. **Clear baseline** drops it. Opening another design clears the baseline.

**Test sensitivity** reruns a copy of the design whose periodic and stochastic workloads arrive 20% more often, without changing the document, and lists each outcome next to the tested one under **With 20% more arrivals**. The comparison clears with the results.

**Limits of the evidence** closes the summary: the estimates are only as good as the modeled assumptions, a passing run describes the tested workload only, and the measurements cover the simulated time from an empty start, so they are not long-run averages.

For example, in **Interplanetary Relay**, run the design and choose **Keep as baseline**. The outcome reads *No miss observed*, and the findings name alerts as the place with the longest wait and Compute as the host with the least headroom. Choose **Set processing lanes on Compute**: Deployment opens with *Processing lanes* focused. Change 4 to 3 and run again. The outcome now reads *Deadline missed* with 22.5% on time, *Compared with baseline* shows the on-time share fall from 100% to 23% and the mean latency rise from 841 ms to 1,739.6 ms, and the longest wait moves to decoder4 and becomes a risk.

In **Results → Execution sequences**, choose an original request and replication, or move between retained executions with **Previous** and **Next**. The sequence starts at the workload arrival and groups component lifelines by their deployed device. Each arrow names its connector when available and shows elapsed time from the arrival to the receiving handoff. A leg time measures from the component’s send to that handoff and can include waiting, connector delay, and physical transport. Outputs without a receiver appear on the emitting lifeline. Admission and processing details remain in the event trace. The **Message timeline** shows the same events and can open the editable attachment. **Back to request** returns to the exact message you opened. Printing includes the text timeline.

The simulator retains at most 128 executions overall from the first eight replications, with up to eight early arrivals per workload per replication, and at most 64 messages per execution. A result indicates when it has omitted executions or messages. A different sample can show a different probabilistic outcome. Only the full-run tables aggregate experiment results.

Availability and time to failure or repair can describe a host or a service’s structural readiness. Structural readiness asks whether a path is available through up hosts. A ready path can still lose a request to admission, routing, its deadline, or a functional assertion. Instances on a host share its failure process. The finite exact service analysis covers up to six faultable hosts with independent exponential clocks per physical host. Simulated mission reliability counts runs without a readiness loss, simulated time to first failure is restricted to the horizon, and observed mean repair time includes completed outages with separate censoring counts. Run energy includes warm-up and drain. Observation-window energy covers the same time interval as measured utilization. Every declared up host draws its idle power, including a pre-provisioned host with no replica yet.

The model uses bounded open workloads, fixed allocations, locally guarded state, and explicit emitted events. Service demands, power, and availability assumptions come from the authored model. Autoscaling is outside the simulator’s supported semantics. Model results give formative feedback under supplied assumptions. The research basis, independent oracles, and limits of the evidence are recorded in the [implementation crosswalk](superpowers/specs/2026-11-28-architecture-studio-evidence.md).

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
