# Architecture Studio: type-first modeling flow

> **Note (2026-12-08).** As built, the view is named *Components* on screen (internal key `library`; this document's
> "Types view" is that view). Component types carry `Purpose` and `Responsibility` statements in the model and in the
> text form. The keyboard shortcuts page (`/shortcuts/`) gained rows for the sentence form's keys. The body below is the
> design as approved and is not rewritten.

Date: 2026-12-07. Status: proposed, waiting for approval.

Companion design: [guided tour](2026-12-07-architecture-studio-guided-tour-design.md). The tour is built after this
change, because its second step shows the Types view described here.

## Intent

A student should model in the order the course teaches: say what the system must do, decide which kinds of parts
exist and what each one does, compose them into an architecture, then look at availability, deployment and load, and
read the results last.

Today the Studio works against that order in two ways.

1. A component type only comes into being as a side effect of *New component* in Architecture. The view that holds
   the types, *Library*, is the sixth of seven, and its cards show a name and nothing else.
2. Saying "when `decode` arrives, work 820 ms, then send `decoded`" means wiring four boxes in an activity diagram
   (input port, handler, outcome, output port). Behavior is the fourth step of the design path.

This change makes types the second step and lets a student state a type's behavior as a sentence.

## Goals

1. The views read Requirements, Types, Architecture, Availability, Deployment, Workloads, Results.
2. The design path reads Requirements, Component types, Architecture, Availability, Deployment, Workload, Simulate,
   Improve. It stays at eight steps.
3. A component type can be defined completely (name, ports, behavior) without opening a diagram.
4. The Types view shows what every type receives, does and sends at a glance.
5. Architecture offers the design's own types first when a student adds a component.
6. Saved designs, the text form, the engine and all results are unchanged.

## Non-goals

- No change to the document model, the engine (`analysis.ts`, `analysis.mjs`) or the text form. The `Library` block
  keeps its name, so every saved design and every `.arch` file opens as before.
- The activity diagram and the state machine of a type stay. They remain the place for guards, local states, timers
  and routing.
- Connector types and assemblies in the Types view work as they do in Library today.
- No change to Requirements, Deployment, Workloads, Results, versions, the assistant or the Code view beyond the
  renamed view and the reordered path.
- The guided tour is a separate design.

## Anti-goals

- Two editors that can disagree. The sentence form and the diagram are two views of the same handler and outcome
  records. An edit in one shows in the other at once, and both go through the same edit functions.
- Lost capability. Everything a type can express today stays expressible and stays visible. What the sentence form
  cannot edit, it still shows.
- A forced order. The path suggests the next step. Every view stays open at any time, and a design built in another
  order is as valid as before.

## Approaches

Three ways to make behavior easier were considered.

| Approach | What the student does | Trade-off |
| --- | --- | --- |
| **Rules on the type (chosen)** | Reads and edits each rule as a sentence in Properties; the type card shows the rules | One more editor to keep in step with the diagram; solved by sharing the records and edit functions |
| A wizard | *New component type* opens three dialog steps: name, ports, behavior | Good the first time only. Every later edit is back in the diagram, so students learn two ways |
| A simpler diagram | Handler and outcome merge into one action box | Stays pure UML, but a rule still means placing and wiring boxes |

The first was chosen because it serves both the first definition and every later edit, and because the type card can
show the same sentences. Tobias has not confirmed this choice yet; the approaches were shown to him on 2026-12-07 and
this document is what he approves.

## Design

### 1. Views

- The view button *Library* is renamed **Types** and moves to second place, after Requirements.
- Internal names stay: the view key `library`, the view object `{ kind: 'library' }`, `data-studio-view="library"`
  and the `Library` block of the text form. Only what a student reads changes: the button, the diagram title, the
  breadcrumb (*Back to Types*), the guide, the Menu, Find, tooltips, status messages, the assistant's activity
  labels and the docs.
- Wording that means the view or what it holds changes with it: *Create a type in Types first.*, the group *Types of
  this design* in the *Connector type* field (today *Library types*), *Component types* and *Assemblies* as the
  headings of the two model forms (today *Component library* and *Assembly library*).
- Wording that names the block of the text form keeps *Library*: the Model DSL help, the text reference, error
  messages of the parser, and the docs' sections on the text form.
- The same order applies wherever views are listed: the view bar, the folded *View:* list, the phone *View* list, the
  view menu of a pop-out window, and the documentation.
- The Types view's **Text** switch still shows and edits the `Library { … }` block. Its heading says *Types as
  text*.

### 2. The Types view

Each component type is drawn as a card with three parts.

```
+----------------------------------------------+
| Payment                    component type  [Open] |
| [] charge : Order          charged : Order [] |
|----------------------------------------------|
| charge -> 250 ms -> charged                   |
| Used by 1 component                           |
+----------------------------------------------+
```

- **Ports.** Inputs on the left, outputs on the right, each as `id : Event`, in the port notation of Architecture.
  The ports are not connectable here and carry no `+` handles.
- **Rules.** One line per handler: `input → time → outputs`.
  - One outcome: `charge → 250 ms → charged`. Several outputs are joined with commas. No output reads `→ nothing`.
  - Several outcomes: `notify → 2 outcomes, mean 165 ms`, the wording Properties uses today.
  - A guard leads the line in brackets: `[state = Open] place → 50 ms → charge`.
  - At most four lines are shown; the rest reads `+ 2 more`.
  - A watchdog type shows its Watch line with the tags it has today, such as `Watch · heartbeat, timeout 2000 ms`.
- **Use.** `Used by 3 components`, or `Not placed yet`.

The card's accessible description reads the ports and rules as text. Assemblies and connector types keep today's
cards.

The build bar of the Types view leads with **Component type**, then *More component kinds*, then *Assembly*,
*Connector type* and *Connector assembly* as today. Adding a component type selects it, opens Properties and puts
focus in the name field.

A new component type starts with the starter behavior that *New component* gives a type today (an input `receive`,
an output `send`, both of event type `Event`, and one rule of 10 ms that sends `send`). Today the Library's tool
creates an empty type and opens its diagram; that changes. A design therefore stays runnable at every step, and the
path keeps flagging the starter as *Uses defaults*.

### 3. Behavior as sentences

Selecting a component type in the Types view shows this in Properties, under the *Component type ID* field.

```
Behavior of Payment

  When  [charge : Order      v]  arrives
     it works for  [250] ms
     then sends    [charged x]  [Add output v]
     [Add another possible outcome]            [Remove rule]

  [Add what it receives]

  > Ports (2)

  [Open as diagram]  [Place in Architecture]  [Duplicate type]
```

**A rule is a handler.** The list has one rule per handler of the type, in handler order.

- *When … arrives* is a select of the type's input ports, shown as `id : Event`. Its last option, *New input…*,
  reveals a port ID field and an event type field.
- *it works for … ms* is the outcome's service time.
- *then sends* lists the outcome's emitted outputs as removable chips, in emission order, followed by *Add output*:
  a select of the type's other outputs, with *New output…* as its last option (port ID and event type; the event type
  starts as the input's).
- Removing a chip stops the rule from sending on that output. It does not delete the port.

**Several outcomes.** *Add another possible outcome* turns the rule into a list of outcomes. Each reads *In [70] % of
cases it works for [N] ms, then sends …*. Shares are percentages and must add to 100; changing one redistributes the
rest as the diagram's outcome field does today. A new outcome takes an equal share (one of two gets 50%, one of three
a third) and the others shrink in proportion. Removing an outcome gives its share to the others in proportion, and
removing all but one returns the rule to the single form.

**What the sentence form shows but does not edit.** A rule with any of these shows it as a plain clause with an
*Edit in diagram* button that opens the type's diagram with that element selected:

- a guard: *only in state Open*, *only for request class stage*;
- a state change: *then becomes Closed*;
- a timer: *then schedules `retry` after 500 ms*;
- routing on an output it sends: *`route` is routed by least-outstanding*.

**Monitoring rules.** A rule on a monitoring port (the `ping` rule a watchdog added) and a Heartbeat routine are
listed with the tag *monitoring* and are read-only, with the note *Managed by its watchdog. Edit it in
Availability.*

**Adding and removing rules.**

- *Add what it receives* adds an input port and its rule: 10 ms, sending nothing. The new rule's port ID field takes
  focus.
- *Remove rule* removes the handler. If no other rule uses its input port, the port goes too. If that port is
  attached to a connector, the Studio refuses and names the connector, as removing the port does today.
- A type without inputs shows *This type receives nothing yet.* above *Add what it receives*.

**Ports.** The *Ports* disclosure, closed by default, lists every port with its direction and event type, and lets
the student rename or remove a port under today's rules. Payload size stays where it is: on the port in the diagram.

**Actions.**

- *Open as diagram* opens the type's activity diagram, as *Open* does today. Its breadcrumb reads *Back to Types*.
- *Place in Architecture* adds one component of the type to the top-level Architecture, opens Architecture and
  selects the new component.
- *Duplicate type* is today's action.

**One implementation, two places.** The same rule list replaces the fieldset *Behavior of {type}* in a component's
Properties in Architecture and Availability, including the sentence that says how many components share the type.
The separate *Processing time for {input} (ms)* fields go, because the rule's time field is the same value.

**Edits.** Every rule edit changes the same handler and outcome records the diagram changes, and is committed
through the editor's one edit function, so validation, undo, autosave and stale results behave the same. Where the
diagram's own edit functions do the whole job (an outcome's time, removing an emitted output, a share, renaming a
port with its references), they are used. The rest (adding an output to an outcome, a new port with a chosen name and
event type, an outcome with its share, removing a rule with its port) is composed from them in one new module and
committed once. A field commits when it loses focus or on Enter, like other Properties fields. Each action of the
student is one undo step.

### 4. Adding components in Architecture

The Architecture build bar changes from *New*, *Types*, *Connectors* to two groups.

- **Components.** One row per component type and assembly of the design; activating or dragging a row places a
  component of that type. Below them, the nested row **New component type** holds today's *New component* and the
  five kinds (*Sink*, *Splitter*, *Router*, *Request–reply service*, *Load balancer*). Each creates a type and places
  one component of it, as today, and the status line says so: *Created type Component1 and placed component1.*
  With no types in the design, the box says *No component types yet.* above that nested row.
- **Connectors.** Unchanged.

*Search* keeps finding every part by its label.

The start card on an empty Architecture canvas offers *Define requirements*, **Define a component type** (opens
Types, adds a type and selects it) and *Open an example*. When the design has types but no components, the second
button reads **Place a component** and opens the Components box. The tutorial link under the buttons is untouched
here; the tour design changes it.

Availability keeps its own bar. Its watchdog group is unchanged.

### 5. The design path

Eight steps. The chip still reads *Step N of 8: label*.

| # | Step | Not started | Needs attention | Uses defaults | Done |
| --- | --- | --- | --- | --- | --- |
| 1 | Requirements | no requirement or scenario | – | – | as today |
| 2 | Component types | no component type | a rule is missing for an attached input | a type still has the starter behavior | every type has its own behavior |
| 3 | Architecture | no component, or two or more components and no connector | a connector problem blocks a run | – | components placed and connected |
| 4 | Availability | – | a watchdog or monitoring problem blocks a run | nothing can fail | a component or host has a failure time, or a watchdog exists |
| 5 | Deployment | as today | as today | as today | as today |
| 6 | Workload | as today | as today | – | as today |
| 7 | Simulate | as today | as today | – | as today |
| 8 | Improve | as today (locked until a run) | | | |

Status lines, advice and actions for the changed steps:

- **Component types.**
  - Not started: *no component types yet*. Advice: *Say which kinds of parts the system has. A component type
    states what it receives, how long it works, and what it sends.* Action **Define a component type**: opens Types
    and adds one.
  - Uses defaults: *N types on the starter behavior*, with today's advice. Action **Edit {type}**: opens Types
    with the type selected, so its rules show in Properties. It no longer opens the diagram.
  - Needs attention: today's behavior problems, with their own actions.
  - Done: *N component types*. Advice: *Each component type sets how its components process what they receive.*
    Action *Open Types*.
  - Starter behavior is checked on every component type of the design, placed or not. Watchdog types do not count.
  - A component type without any rule also reads *Uses defaults*: *{type} receives nothing yet.* with the action
    **Edit {type}**.
- **Architecture.**
  - Not started, no component: *no components yet*. Advice: *Place a component of each type the system needs.*
    Action **Place a component**: places one of the first component type. With no type in the design, step 2 is
    not started either and comes first.
  - Not started, no connector: today's *no connectors yet* with its advice and its action on the first output port.
  - Needs attention: today's connector problems.
  - Done: *N components, M connectors*. Action *Open Architecture*.
- **Availability.**
  - Uses defaults: *nothing can fail*. Advice: *No component or host fails in this design. Give one a mean time to
    failure to see how the design copes.* Action *Open Availability*.
  - Needs attention: a run-blocking problem on a watchdog type's Watch element, a Heartbeat routine or a monitoring
    connector, with its own action. Such a problem counts here and no longer under Architecture.
  - Done: *N failure times, M watchdogs*. Action *Open Availability*. A failure time is a mean time to failure on a
    component in any scope or on a host.

The next step is chosen as today: the first step that is not started or needs attention, then the first that uses
defaults, then Improve. So Availability never blocks the way to a first result. After a first run the path points at
the remaining defaults in order: starter behavior, then availability, then the automatic host.

The rule that keeps Requirements out of the suggestions once a design has components stays.

The walk from a blank design to a first result becomes: *Define requirements* → **Define a component type** →
**Place a component** → *Add workload* → *Run simulation*.

### 6. Documentation and the assistant's knowledge

- `docs/architecture-studio.md`: the opening paragraph, the workspace table, *Follow the design path*, a new section
  *Define component types* before *Add components and connectors*, *Add components and connectors* (the build bar),
  *Define behavior* (the diagram as the full notation), and every mention of the Library view.
- `js/architecture-studio/skills/**`: every mention of the Library view and of the path order.
- `/shortcuts/` and `/glossary/` need no change: there is no new key and no new term.
- The narrated Studio lesson is a recording of an older editor and stays as it is.

## Constraints

- Project rules in `CLAUDE.md`: WCAG 2.2 AA on every page, readable text at paragraph size (no `rem` for text),
  presentation in CSS modules only, light, dark and print coherent.
- The rule editor must work in the phone Properties sheet at 320 CSS pixels wide without horizontal scrolling. The
  sentence wraps; controls keep 24 px targets.
- Each control in a rule has a visible label and an accessible name that contains it. A rule is a group named for
  its input, for example *Rule for charge*.
- No new browser storage.
- Pop-out Studio windows keep working with the renamed and reordered view.
- No engine change, so `npm run build:architecture-studio` is not needed unless a `.ts` file is touched.

## Left to the builder

- Markup and CSS of the type card and the rule list, and how they split into modules.
- How a long port list or rule line is cut short on the card.
- Wording of secondary help text not fixed above.
- Whether *New input…* and *New output…* reveal their fields inline or in a small popover.
- Which existing tests are rewritten and which are replaced. Behavior no longer covered by a test after the build bar
  and the path change must get a test again.

## Verification

- Unit tests for the path: each changed step in each state, and the next-step order.
- Unit tests for the rule lines of a type (one outcome, several, guard, no output, more than four, watchdog type).
- Unit tests for rule edits: change time, add and remove an output, add an outcome, add and remove a rule, refusal
  on an attached port, monitoring rule read-only.
- A browser test that walks the new path from a blank design to a first result using only the sentence form.
- A browser test that an edit in the sentence form shows in the diagram and the other way round.
- The existing Studio suites, the WCAG audit of the Studio pages, the print audit and the opt-out check.
