# Architecture Studio: a design as code

Design for a Code view in Architecture Studio that shows any element of a design as a partial code skeleton in Python, C++, Java or TypeScript. Written 2026-12-02. It builds on the usability redesign of 2026-12-01 ([design](2026-12-01-architecture-studio-usability-design.md)) and keeps its model: component types with ports and handlers, connectors built from the six elements Join, Buffer, Distribute, Transfer, Deliver and Reply, style claims, and tactics recorded as rewrites. It names how the watchdog design and the versions design of the same date show in code once they exist.

Lines marked *(author's call)* were filled in by the author and not decided by the user.

## What a student meets today

- **A port is a small square with a name and an event type.** Nothing shows what a component does with it in a program: that an input is something the component handles and an output is something it sends on without knowing the receiver.
- **A connector is a line or a `«connector»` box.** Opening a connector type shows its elements as cards with a derived sentence. What a Buffer that blocks, or a Reply that correlates, looks like in a program is left to the student.
- **A style is a stereotype on a card and a conformance line.** The course chapter on pipes and filters describes an *architecturally-evident coding style*, with a `Filter` base class and a `Pipe` over a blocking queue (`SEBook/architectural_styles/pipes_and_filters.md`). The Studio never shows it.
- **An applied tactic is a row "tactic tactic-1" on the element it changed.** Replicas have no boxes on the canvas, so a student never sees the design the simulator actually runs.
- **The only text form of a design is the Studio dialect** in the DSL tab. It describes the model in the model's own terms.

So a student can build, run and improve a design and still not know what any of it would be in code.

## Goals

1. From any element a student can select, one action shows what that element is in code.
2. The code is for reading and following: names that belong to other elements are links, and every piece of code leads back to its element on the diagram.
3. Connectors, styles and tactics show as real program structure, in a small framework whose classes carry the course's names and that a student can open down to the connector elements.
4. The four languages each read as that language is written.
5. Everything shown is computed from the design document and from the same catalog data the simulator runs. Nothing is stated separately.
6. The elements of the watchdog design (watchdog components, the Watch element, the Heartbeat routine, the ports that connecting a watchdog creates) fit without a new mechanism.

## Non-goals and anti-goals

- **Not a complete or runnable program.** Covering every kind of element matters more than the pieces adding up to something that compiles. No project download, no build files, no `main` that runs. *(User: "it's more important for this to work FROM a model element than that it is complete".)*
- **Not run in this change.** Letting students run the code in the tutorial system's backends is a later design. This one prepares for it (Design, section 8) and builds none of it. *(User: "Later, prepare for it".)*
- **No editing of code** and no way back from code to the design other than navigation.
- **No handler computation.** What a handler computes is the student's program, not the architecture.
- **No simulation in code.** Processing times, probabilities, failure and repair rates, network delay and bandwidth, workloads and experiments are assumptions of the model. They appear as comments only.
- **No comparison of code between versions.**
- **No second vocabulary.** Framework classes use the catalog's names; the Code view uses the words component, port, connector, role and attachment as the rest of the Studio does.
- It must not present a style or a tactic as a label on otherwise unchanged code.
- It must not show code that disagrees with the design or with the connector table of `docs/architecture-studio.md`.
- **No new browser storage.** The language choice lasts for the page session.
- **No change to the document, the DSL or the engine's results.**

## Constraints

- WCAG 2.2 AA on every surface, in light, dark and print. Code text at paragraph size, which on this site means inheriting or `em`, never `rem`. Presentation in CSS modules, no inline styles.
- Syntax colors need AA contrast in both themes, and no information by color alone: the lines of the selected element, and lines added by a tactic or a watchdog, are marked in text as well.
- A new key binding or abbreviation updates `/shortcuts/` and `/glossary/` in the same change.
- Sources stay inside `js/architecture-studio/`, `css/architecture-studio*.css`, the include, the tests and the docs. The framework sources live under `js/architecture-studio/code-frameworks/` *(author's call)*.
- The Studio's unit and browser tests pass before the change and are the regression net.
- CI installs Node only today. See Verification for what that means for the four languages.

## Approaches

| Approach | What it is | Trade-off |
| --- | --- | --- |
| **A. One architectural code model, four printers, hand-written frameworks (chosen)** | A pure module turns the elaborated design into a language-neutral description of classes, members and bindings, each tagged with its model element and its origin. One printer per language writes idiomatic text and records which lines belong to which element. The framework is hand-written source per language. | Links, origin marks and coverage of element kinds are written once. The neutral model must stay at the level of architecture and leave every syntax decision to the printers, or the idioms get flattened. |
| B. Four independent generators | Each language has its own generator from the document. | Each is simple and free in its idiom. The element-to-line mapping and the coverage are written four times and drift; the watchdog later means four changes. |
| C. As A, with frameworks that are executed | Each framework also passes a shared set of connector contract tests in its language. | The strongest guarantee that the code behaves as the connector table says. It needs four toolchains in CI and stable concurrency tests in four languages. |

The user chose A, and later asked that running the code be prepared for. The frameworks are therefore written to be executable, C is done for Python in this change, and the other three languages can follow without changing their frameworks.

Earlier choices, in the order they were made:

- **What a student does with it:** read and follow links, with copy; not download, not read-only. *(User.)*
- **How much:** component shells, wiring, and the mechanism of what the Studio itself defines; handler computation stays a stub. *(Proposed by the author; the user answered that working from every model element matters more than completeness.)*
- **Where:** a Code button that brings the student into a code view; not a section of Properties, not a docked pane. *(User.)*
- **Languages:** each language's own idiom; not one structure with four syntaxes. *(User, after first choosing the other.)*
- **Styles and tactics:** a framework the design's code plugs into; not role interfaces generated per design, not comments. *(User, after first choosing generated structure.)* Lines a tactic added stay marked. *(User.)*
- **The framework:** openable down to the elements; not signatures only. *(User.)*

## Design

### 1. Entering and leaving the Code view

- **Entry.** Every selectable element has a **Code** button in its Properties and an entry in its Actions menu, with the accessible name "Show {element} as code". It is available in Architecture, Deployment, Behavior, the state machine view, the connector view, Library, and for a saved style claim and an applied tactic in Styles and tactics.
- **The view** takes the canvas area, as a component's behavior view and a connector type's view do. Its header has:
  - a heading that names the element, such as "Code for port worker.ping";
  - a **Language** choice of Python, C++, Java and TypeScript, kept for the page session and starting at Python *(author's call)*;
  - **Copy**, which copies the code shown as plain text and announces it;
  - **Show in diagram**, which returns to the element's diagram with it selected;
  - **Back**, which returns to where the student came from.
- **One sentence under the header**, the same in every Code view: the code is a sketch for reading, it leaves out what handlers compute and everything the simulator assumes (times, probabilities, failures, the network), and it is not a complete program.
- **In step with the design.** The view is computed from the document when it opens and after undo or redo. Because it replaces the canvas, no edit happens while it is open.
- **Narrow screens.** Code lines do not wrap *(author's call)*; the code block scrolls sideways inside its own container while the page itself does not.

### 2. What a Code view shows

- **The element's own code, in focus,** inside the least context that makes it readable. Lines of the element are marked with a bar and with a visually hidden "selected element" start and end, so the mark does not rely on color.
- **Design code and framework code are separate blocks** with headings: "Your design" and "Framework: {class}". An element whose meaning is mechanism (a connector element, a routing policy, a Watch) shows the framework class, with the design's parameter values shown where the design's code passes them.
- **Links.** A name that belongs to another model element or to a framework class is a link. Following it moves the Code view to that element and adds a step to Back. Links are real links or buttons with accessible names such as "Code for connector notifications".
- **Origin marks.** A line that exists because of something other than the element's own authoring carries a trailing comment and the same text for assistive technology:
  - `added by tactic-1` for members and bindings a recorded tactic created;
  - `role filter in Pipes and filters` where a style claim decides the base class;
  - `crosses Antenna to Compute` on a line between components on different hosts.
  - Not printed: `added when monitor was connected` for watchdog ports and handlers. The document does not record which ports a connection created (section 7).
- **Derived comments.** Stubs and model assumptions are comments computed from the document, for example `works 820 ms, then emits decoded` or `contact arrives here every 250 ms`. A handler with several weighted outcomes lists them as alternatives in the comment; the code has no random branch, and only what every alternative does is printed as code.
- **Empty elements.** A host with nothing placed on it, and a site or link that carries nothing, has a short Code view that says so.

### 3. What each kind of element shows

"Design" means the design's own code; "framework" means a framework class.

| Element | In focus | Context |
| --- | --- | --- |
| Component type | Its class: base class from its style role or plain `Component`, one method per input port, one typed output per output port, its states | None |
| Component occurrence | The line that creates it, and the lines that bind its ports | The entry point of its host |
| Input port | Its one method, which the wiring binds. Several handlers of the port are branches of that method, in the order the engine tries them | The component class |
| Public input or output of an assembly | The boundary port on the assembly's class | The assembly class |
| Host role of an assembly | The host role parameter and the creation lines that use it | The assembly class |
| Output port | The typed output member, and the places handlers send on it | The component class |
| Handler | Its branch of the port's method, with its guard (state, request class) and derived comment | The component class |
| Outcome | Its lines in the handler's comment and the sends, state change and timers it implies | The handler |
| Local state | The state declaration and every handler guarded by or moving to it | The component class |
| Timer | The line that schedules it and the handler it triggers | The handler |
| Routing attachment | Design: the output declared with its policy. Framework: the policy class, written out | The component class |
| Line connector (queued, blocking call, dispatch) | Design: the binding line. Framework: the class for that line mode, composed from elements as the documentation's table states | The wiring of the scope |
| Connector instance | Design: its creation with its settings and every attachment line | The wiring of the scope |
| Connector type | Framework class for a catalog type. Design class for a customized type, composing element classes in pipeline order | None |
| Connector element | Framework: the element class, written out, with this type's parameters | The connector type's composition |
| Role | The role object of the connector class and the attachments that use it | The connector type |
| Attachment | The one binding line, with the port and the role as links | The wiring of the scope |
| Host | One entry point that creates the components allocated to the host and binds their connectors | None |
| Site, site link, network link | A comment block on the entry points it joins; no code | The host entry points |
| Assembly definition | A class that creates and wires its members and exposes its boundary ports | None |
| Assembly occurrence | Its creation with host role bindings, and its bindings | The enclosing wiring |
| Style claim | Each role with the framework base class and the design classes that extend it; then the rules, each marked "holds in the code because…" or "checked by the Studio" | None |
| Applied tactic | The design's code before and after, with the added and changed lines marked; the framework class the tactic uses | None |
| Workload, experiment | A comment at the port where it arrives and at the output that completes it; no code | The component class |
| Watchdog type | A class that extends the framework watchdog of its method and passes the Watch's interval, timeout and *On failure* | None |
| Watch | Design: the line that passes the Watch's values and the Watch's input. Framework: the watchdog class with the Watch written out | The watchdog class |
| Heartbeat routine | The periodic task begun with the component, under a comment naming the watchdogs whose interval it sends at | The component class |

Rules behind the table *(all author's calls, made after the reviewer's questions)*:

- **The code follows the authored structure.** There is one wiring unit per scope: the top-level system, and each assembly definition's class. Every creation and binding line lives in the wiring of the scope that declares it, and nowhere else. Where the table says "entry point of its host" or "the enclosing wiring", it means these units.
- **Hosts.** Each creation line states its host, or its host role inside an assembly, as an argument. A host's Code view is the top-level wiring reduced to the lines allocated to that host, under the heading of that host, with assembly occurrences listed with their host role bindings. It is a filtered reading of the one wiring unit, not a second copy.
- **A connector whose ends run on different hosts** has its binding lines marked `crosses Antenna to Compute`. The remote end is a platform interface that is named and not written out.
- **Tactics in the authored structure.** The lines a recorded tactic adds or changes are inserted into the wiring unit of the scope its target is declared in, each marked with the tactic. Replicas appear as their own creation lines. For a tactic whose target lies inside an assembly occurrence, the assembly class stays as authored, the occurrence's creation line is marked `changed inside by tactic-2`, and the tactic's own Code view shows the changed members.
- **Replicate and distribute** uses no class of its own: the effective design is ordinary components behind the framework's `Dispatch` with its routing policy, and that is what the code shows.
- **An inline routing policy** is a class in the design's code that fills the framework's policy interface as a stub, with its steps, telemetry and updates as derived comments. Built-in policies are framework classes, written out.
- **Style rules in code.** A rule counts as "holds in the code" only when the framework base class enforces it: a role class derives from the shared `SendsOnlyOver` and lists the connector classes its outputs may be bound over, and binding an output over any other connector fails. `Filter` lists `Queued` and `Pipe`; a role that lists none binds no output to a connector. Topology and placement rules (no cycles, required paths, same or separate hosts) are "checked by the Studio" and link to the style check.
- **Roles belong to occurrences, classes to types.** A component type's class extends a role's base class only when that is true for everything the class does: every occurrence of the type is in the claim with that same role, and every binding of its outputs goes to a member of the claim. Otherwise the class extends `Component`, each creation line states its role in a comment, and the style claim's Code view says why. An assembly's class never takes a role base class. A claim scoped to an assembly applies the same rule inside that assembly's class.
- **A connector that plays a role** (channel, queue, join) is shown in the style claim's Code view with its framework connector class; it needs no base class.
- **A component with roles from two style claims** extends the first claim's base class and names the others in a comment, since three of the four languages have single inheritance.

### 4. The framework

One framework per language, hand-written in the repository, small enough to read. Its layers, and the names in them, are fixed by the Studio's catalogs:

| Layer | Classes |
| --- | --- |
| Components and ports | `Component`, `Input`, `Output` |
| Connector elements | `Join`, `Buffer`, `Distribute`, `Transfer`, `Deliver`, `Reply` |
| Connectors | The three line modes (`Queued`, `BlockingCall`, `Dispatch`) and the eight catalog connectors under the catalog's base names (`Pipe`, `MessageQueue`, `CompetingQueue`, `PublishSubscribe`, `Broadcast`, `CallReturn`, `AsyncCallReturn`), each a composition of element classes. The join connector is `CorrelatedJoin`, after its kind, so that `Join` names the element only. `Join` releases one item of the declared event type when its set is complete, as the engine does. The monitoring connectors `PingEcho` and `Heartbeat` are here too |
| Routing | One class per built-in routing policy, and the interface an inline policy fills |
| Styles | A base class for a role only when its rules restrict what it may send, such as `Filter` or `MicroserviceStore`. Each derives from `SendsOnlyOver` and lists its permitted connector classes. *(User: "Only enforcing ones".)* A role whose profile has only topology, placement or handler-pair rules gets no class: the style claim's Code view lists it and marks its rules "checked by the Studio". A role name shared by several profiles is one class when it enforces the same thing, and is otherwise prefixed with its profile. Which roles enforce something is read from each profile's `allow-routes` rules; a test fails when a role with a base class has no such rule |
| Tactics | None for the three recorded tactics: they add components behind `Dispatch`, change a parameter, or change a connector class in the design's code. The watchdog classes `PingEchoWatchdog` and `HeartbeatWatchdog` of section 7 are here |
| Platform | `Platform` and `Host`, and interfaces that are named and not written out: `Remote` (a remote end of a connector), `Restart` and `Clock` |

- **Compositions come from the engine's data.** Which elements a catalog connector is made of, and with which parameters, is read from `presetElements` and `connectorElements`. A test fails when a framework connector class composes different elements than the engine's preset.
- **Markers.** Each framework source file marks the lines of each class and names the model concept it stands for (an element name, a catalog entry id, a style profile and role, a tactic id). The Code view cuts classes out by these markers, and they are the link targets. The marker syntax is a comment in each language and is not shown.
- **Parameters.** Framework classes take the design's values as constructor arguments. The Code view of an element shows the framework class unchanged next to the design line that passes the values.
- **Readability over robustness.** A framework class shows the mechanism in as few lines as the language allows. It does not handle shutdown, errors outside the connector's contract, or performance. The one sentence under the header covers this.

### 5. The four idioms

| Language | Component and ports | Connector mechanism | Waiting, replies and timers |
| --- | --- | --- | --- |
| Python | A class with one `async def on_<port>` method per input; an output is an `Output[T]` with an awaitable send | A `deque` guarded by an `asyncio.Condition`, and tasks | `await`, `asyncio.wait_for` for a timeout |
| TypeScript | A class with one async method per input; an output is an `Output<T>` | Arrays and promises | `Promise`, `Promise.race` with `setTimeout` for a timeout |
| Java | A class with one method per input, bound as an `Input<T>`; an output is an `Output<T>` field | An `ExecutorService` per component and tasks | `CompletableFuture` with a timeout, a `ScheduledExecutorService` for timers |
| C++ | A class with one plain member function per input; an output is an `Output<T>` member | `std::mutex` and `std::condition_variable_any` around a `std::deque`, `std::jthread` workers | `std::future` with `wait_for` |

Two rows differ from the first draft of this table, and are the author's calls, open to the user: Java uses the framework's `Input<T>` and `Output<T>` and not one interface per port, so that a port reads the same in all four languages; C++ handlers are plain member functions, since nothing overrides or instantiates them. The frameworks need Python 3.11, Java 17 and C++20.

Periodic work (a watchdog's rounds, a Heartbeat routine) and the Watch's timeouts are scheduled on the platform's `Clock` (`now`, `after`, `timeout`) in every language, not on a per-language timer. `Clock` is named and not written out. This states once that a timeout is judged after every delivery due at the same instant, as the engine orders them, and lets the contract tests advance time without sleeping.

What holds in every language:

- **Every model element has exactly one place** in the design's code or the framework. Switching language keeps the element in focus even when its place is a method in Java and a coroutine in Python.
- **Names come from the design,** adapted to the language's naming convention by one function per language, with one rule for a name that is a keyword or collides after adaptation.
- **A design name never yields to a framework class.** Where a design name takes the name of a framework class, the design's code refers to that framework class through one namespace, `studio` (Python `studio.Publisher` after `import studio_framework as studio`, TypeScript `studio.Publisher` after `import * as studio`, Java `studio.Publisher` with the framework in package `studio`, C++ `studio::Publisher`), and only that class; the naming table decides. *(Ruling X2.)*
- **The same things are stubbed and the same things are written out.**

### 6. The architectural code model

A pure module with no DOM access, under `js/architecture-studio/`.

- **Input:** the authored document and its elaboration (`inspectArchitecture`), so that origins from `assemblySourceMap` and `tacticApplications` are available. A draft the engine rejects still has a Code view, built from the document alone.
- **Output:** units. A unit is a class, an entry point or a wiring block. It has members (handler, output, state, composition step, creation, binding, comment, watch, periodic task), and every unit and member carries:
  - the model element it stands for, in the diagram's own item identity, so selection and Find can address it;
  - its origin: authored, tactic application id, style claim id and role, or a host crossing;
  - the model elements it refers to, which become links.
- **Per element kind, one function** says which unit and members are its focus and which unit is its context. That is the table of section 3 as data.
- **A printer per language** takes units and returns text with a line map: for each line, the member it belongs to. Printers own all syntax and idiom decisions and nothing else. One naming table is built per design and language, so a name is the same in every unit.
- **The order in which an input's handlers are tried** is restated in the code model, since the engine does not export it. A test pins the order; a change in the engine's order does not fail that test.
- **A framework reader** returns a framework class as text with its markers resolved into the same line map.
- The view module renders text, line map and links. It holds no knowledge of any element kind.

### 7. Watchdogs and versions

- **Watchdogs** add element kinds and framework classes, and no new mechanism:
  - `PingEchoWatchdog` and `HeartbeatWatchdog` in the tactics layer, with the Watch written out: the round every interval, the judgment of each ping at its timeout, the grace period after a restart, and for heartbeats one timer per watched component. The interval, timeout and *On failure* are passed from the design.
  - `PingEcho` and `Heartbeat` in the connectors layer, composed from the engine's preset elements like every catalog connector.
  - The Heartbeat routine as a periodic task in the watched component's class.
  - `restart` as a call on the platform, named and not written out. It returns the component's startup time, which the grace period needs.
  - A component's mean time to failure and startup time as a comment on its creation line.
- **The code follows the engine where it differs from the watchdog design document:** a round pings only the components outside their grace period.
- **Not built: the mark `added when monitor was connected`.** Connecting a watchdog reuses free ports a student authored and records nothing about the ports it creates, so the document cannot tell the two apart. These ports and the echo handler print as ordinary code. A truthful mark needs a field in the document.
- **Versions.** The Code view shows the open design. The language choice is not per version. The versions feature is not in this repository state.

### 8. Prepared for running later

A later design may let students run a design's code in the tutorial system's backends (Pyodide for Python, the browser C++17 backend, Java through CheerpJ, Node for TypeScript). Three choices in this change keep that step small. None of them is visible to a student now.

- **Frameworks are executable, not only readable.** A framework class is real code that would work if run, within the connector's contract. "Readability over robustness" in section 4 limits what is handled, not whether it runs.
- **A whole-program printer is an addition, not a new model.** The architectural code model already holds what it needs (every unit, every binding, each outcome's duration and sends). It is not built now, and the printers take no mode.
- **All four frameworks are run in tests,** against the connector contracts the engine's tests state (a full pipe blocks its writer, publish–subscribe delivers to matching subscribers, a call–return reply reaches only its caller, a timeout ends the wait) and the watchdog contracts. The cases have the same names in all four suites, and a test fails when a suite lacks one.
- **The printed wiring is executed in tests.** For every example design and its tactic variants, each language's printed code is completed with empty handler bodies and its wiring is built against the framework. This goes beyond the first draft, which checked printed code structurally only.

The C++ framework needs C++20; the browser's C++ backend is C++17, which the later design has to settle.

Open for that later design, and not settled here: whether the C++ and Java backends run threads, how hosts and the network appear in one process, what a default handler body does, and where the student runs and edits the code.

### 8a. Files beside the code (added 2026-12-05)

The user asked for a file and folder view to navigate by. *Your design* is one file per class and one for the system's wiring, named after each language's convention; *Framework* is one folder per layer of section 4 with one file per class the view can show. A file expands to its members. Choosing an entry opens it as a link does, with a step for Back. *(User: one file per class; files expand to members.)* Style claims and tactics are views, not files, and stay in Styles and tactics *(author's call)*. Built in `code-files.mjs` (the tree, pure) and `editor-code-files.mjs` (the list).

### 9. Accessibility

- The code block is a labeled region containing preformatted text. Focus lands on the header's heading when the view opens and returns to the Code button on Back.
- Links inside code are in the tab order and have names that say where they lead. A long class has a "Skip code" link before it *(author's call)*.
- The selected element's lines, origin marks and the split between design and framework are conveyed in text.
- The Code view prints in the light palette with the header's sentence, the element's name and the language.

## Order of work

1. The architectural code model for component types, occurrences, ports, handlers, outcomes, states and timers, with the Python printer, the view, entry points and links. Unit tests and one browser test.
2. Wiring: line connectors, connector instances, attachments, hosts, assemblies. The Python framework's component, element and connector layers, with the composition test against the engine's presets.
3. Routing attachments, style claims with the style layer, applied tactics with before-and-after.
4. The TypeScript, Java and C++ printers and frameworks, one language at a time. Each lands with the coverage test and its compile or type check.
5. Documentation (`docs/architecture-studio.md` gains "Read a design as code"), the accessibility, theme and print pass.

Step 4's three languages touch different files and can be built side by side. The watchdog element kinds were added in this change, after the watchdog feature landed.

## Verification

- **Coverage.** A unit test lists every selectable element kind of the diagram model and fails when a kind has no focus function, or when a printer has no output for a member kind. A new element kind therefore fails the test until it has code in all four languages.
- **Derived, not asserted.** Tests on small hand-checked designs: a renamed port renames its handler; a changed connector type changes the framework class in the wiring; a replication tactic adds marked creation lines and removing it removes them; a style claim changes a base class.
- **Framework against engine.** For every catalog connector and line mode, the framework class's composition equals the engine's preset elements, in all four languages.
- **Frameworks are valid code and run.** `npm run check:architecture-studio-code` type-checks the TypeScript framework with the repository's `tsc`, compiles Java (`--release 17`) and C++ (C++20, warnings as errors), and runs each language's contract tests, each step under a timeout. It runs in CI as its own job, `studio-code-frameworks`, which a deploy does not wait for *(author's call; it changes the workflow file, which is outside the Studio's own folders)*.
- **Printed design code** is checked structurally (every member has lines, every link resolves) and by the execution tests of section 8.
- **Browser tests,** by role and accessible name: open code from a port, follow a link to its connector and on to a Buffer element, switch language and stay on the element, Show in diagram selects it, Copy announces, Back restores the selection.
- The Studio's accessibility run, the complete WCAG audit and the print audit on the Code view; by eye in light and dark, at 320 px and in print.

## Left to the builder

- The syntax coloring: reuse what the site already ships if it meets AA in both themes, or color by the printer's own token kinds. No new dependency without asking. *Built (2026-12-05) as a small tokenizer per language (`code-printers/syntax.mjs`), since the site's Rouge runs only at build time; the colors are the Code view's own tokens.*
- Marker syntax in framework files, module names, and how the view caches text per language.
- Exact wording of derived comments, origin marks, the header sentence and accessible names.
- Naming rules per language for collisions and keywords.
- The idiom details inside each framework class, within section 5.
- Whether Back is a stack or returns to the diagram at once after several links.

## Sources

- G. Fairbanks, *Just Enough Software Architecture*, 2010: the model-code gap and the architecturally-evident coding style.
- P. Clements et al., *Documenting Software Architectures: Views and Beyond*, 2nd ed.: components, connectors, ports, roles and attachments; the style guide whose roles the framework's style layer names.
- L. Bass, P. Clements, R. Kazman, *Software Architecture in Practice*, 3rd ed.: the tactics the framework's tactic layer names.
- F. Buschmann et al., *Pattern-Oriented Software Architecture*, vol. 1: Pipes and Filters, Publisher–Subscriber and its Event Channel variant, as the course chapters use them.
- J. Aldrich, C. Chambers, D. Notkin, "ArchJava: connecting software architecture to implementation", ICSE 2002: ports and connectors as program constructs.
- `SEBook/architectural_styles/pipes_and_filters.md`, `SEBook/architectural_styles/pubsub.md`, `SEBook/architectural_tactics.md`: the course's wording.
- `docs/architecture-studio.md`, sections Connector elements and Connector semantics: the compositions and contracts the framework must match.
