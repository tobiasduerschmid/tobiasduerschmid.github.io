# Architecture Studio

Architecture Studio, under **SEBook → Tools → Architecture Studio**, is where you model a component-and-connector architecture, deploy it on hosts, state workloads as quality attribute scenarios, simulate it, and improve it with styles and tactics. The views follow the order of the method: *Requirements* says what the system must do, *Components* defines the kinds of components it has, what each one is responsible for, and what it receives, does and sends, *Architecture* composes them, *Availability*, *Deployment* and *Workloads* add failures, hosts and load, and *Results* comes last. Components, Architecture, Availability, Deployment, and Workloads are five views of one versioned model; Availability is the Architecture diagram of the same scope, at the same positions, with the watchdogs, their monitoring connectors and ports, and the failure and startup times that Architecture leaves out. Results shows the latest run. The run executes in a browser worker, and any edit to an analysis input marks the results stale. Diagram positions are saved with the design and can change without invalidating a run. A design can keep several named versions, each continued separately like a branch; see [Keep versions of a design](#keep-versions-of-a-design). The browser keeps one local draft, which holds every version. **Menu → Download DSL** saves a named copy for re-entry or transfer.

**Menu → Take the guided tour** opens a tour that builds, runs and improves a small design inside the Studio, and **Menu → Second tour: plan for failure** a tour that tests the same design against a part that crashes; see [Take the guided tour](#take-the-guided-tour). **Menu → Example design** lists editable models; **Load example** opens the selected one. **Menu → Watch the Studio tutorial** opens a narrated walkthrough that compares call–return with publish–subscribe for a concert cue service. Its screens were captured from an earlier version of the editor, so some controls look different, and its call–return timings predate the current engine. [Example and measured results](studio-show-cue-narration.md) gives the current values.

**Menu → Architecture review** saves a six-part quality attribute scenario, a design decision and its tradeoffs, or a static module and its allowed dependencies. **Menu → Styles and tactics** checks a style claim and applies tactics. **Menu → Compare versions** runs the saved versions of the design with the same run settings and compares their quality attributes side by side.

## Take the guided tour

Two guided tours play in the live Studio. The narration shows as subtitles, the design changes as it says (requirements, scenarios and properties are typed into the Studio's own forms and saved, as you would add them), and a ring with a short caption marks the control or element it is about.

- **Your first design**, at `/SEBook/tools/architecture-studio-tour`, models the checkout of an online bookshop in nine steps along the design path: requirements, component types with their responsibilities, the architecture, deployment, a workload, a first run, one improved decision compared with the first version, and where to go next. Open it from **Menu → Take the guided tour** or the link on the empty Architecture canvas.
- **Plan for failure**, at `/SEBook/tools/architecture-studio-tour-plan-for-failure`, starts from the design the first tour ends with and tests its confirmation email against a mailer that crashes, in eight steps: a milestone that times the email, an availability scenario for it, the mailer's failure model in the Availability view, what the crashes cost in Results, a heartbeat watchdog that detects a crash and restarts the mailer (in a version of its own, on a host of its own), the comparison of the two versions, what is still lost, and a message queue that gives the emails a place to wait, tested by you. Open it from **Menu → Second tour: plan for failure**.

Before a tour starts and once it is finished, its panel lists the other tours under *More guided tours*, so the end of the first tour leads to the second.

The page opens paused, with the tour's title, a summary and its length, and **Start tour**; nothing plays before that press. The panel *Guided tour* sits at the bottom of the workspace, and **Skip to tour**, after *Skip to canvas*, leads to its main button.

- The step line reads *Tour step 6 of 9 · Run the design*; below it are the subtitle and the control bar, the narration players' bar: the position line, with a segment per step, then the round gold main button, **Back 5 seconds**, **Forward 5 seconds**, **Previous step**, **Replay step** and the time (*1:15 / 8:18*) on the left, and **Steps**, **Transcript**, **Speed** and the mute button on the right.
- The main button follows the tour: **Start tour**, **Pause** while it plays, **Play** while it is paused, **Continue** at the end of a step, and **Start again** at the end of the last step, which also offers the link **Open the Studio**. Play and Pause show as the play and pause shapes; the other names show their words.
- **Back 5 seconds** and **Forward 5 seconds** move along the tour's narration, as in the video narrations, and the position line seeks to any moment when let go. The Studio then shows the design, view, overlays and results the tour has at that moment, with your own changes kept, without replaying what came before; the tour's typing into a form at that moment is skipped and its result shows at once. A paused tour stays paused. Back near the start of a step goes into the previous step's narration; Forward never passes the end of a step: it stops at its *Your turn*. In *Your turn*, Back replays the step's last seconds; Forward goes into the next step. The time counts the narration, the tour's own editing and its pauses at 1× speed; your turns and the Studio's runs take none of it. The tour types into the Studio's forms at about 13 characters a second, one control at a time, each ringed before it is used, and faster at a higher Speed. Before Start, the skips are hidden and the position line is disabled.
- **Steps** (every step, the current one marked; choosing one plays it from its start), **Speed** (0.75×, 1×, 1.25×, 1.5×, 2×, 2.5×; it scales the narration, not a simulation run, and takes effect at once), **Transcript** (the whole text of the step) and **Exit tour**, a link to the Studio.
- **Mute narration** shows only when the tour has recorded narration; pressed, it mutes the recording and becomes **Unmute narration**. Muted, the tour keeps the recording's timing, so subtitles and actions stay where they were. When the recording cannot be played, the tour says so once and goes on with subtitles. The choice is not stored.
- **Hide tour panel** shrinks the panel to a chip with the step line, Play / Pause and **Show tour panel**. *Hide panels*, or its shortcut Ctrl+\ or Cmd+\ in the workspace, leaves the same chip on screen.
- On a phone (680 px wide or less) the panel shows the step line, the subtitle, the main button, Back and Forward 5 seconds and the time, so most of the window stays with the Studio; **More** shows the other controls: the position line, Previous step to the mute button, Exit tour and Hide tour panel.

At the end of each step the panel shows a task under *Your turn*. The whole Studio is yours then: change the design, open any view, run it. What you change stays in the tour until you undo it or change it again: **Continue**, the back and forward buttons, Previous step, Replay step and Steps all keep it, and every later step shows it, except where the tour itself changes the same thing (the tour's change wins there, and going back before it shows yours again). While you have changes, the panel says *Your changes are kept.* with **Put the tour's design back**, which asks first and then sets them all aside; **Start again** at the end also asks, and starts from the tour's design. Where your changes can change the results (anything but requirements, scenarios, the title, purposes and responsibilities), the panel says *Your design differs from the tour's, so your numbers can differ from the ones you hear.* A requirement you are writing and have not saved would be lost when the tour shows another scene, so those buttons ask first: *Discard it and go on* or *Keep editing*. If you edit the design or change the view while the tour plays, it pauses and says *Paused, because you changed something. Your change is kept; Continue plays on.*; Continue then plays the current cue again with your change. Selecting, zooming and panning do not pause it.

Keys work while focus is in the tour panel: **K** plays or pauses; **Space** does the same where focus is on none of the panel's own controls (on a button, Space presses that button; in the Transcript it scrolls). **←** and **→** go back and forward 5 seconds while the tour plays or is paused, never in *Your turn*; in Speed they choose a rate. On the position line, the arrow keys skip 5 seconds, Page Up and Page Down 30 seconds, and Home and End go to the tour's start and end. In a question the panel asks, Escape answers no. Escape keeps its Studio meaning and never ends the tour; with the Steps list open, it closes the list. See [Keyboard shortcuts](/shortcuts/).

The tour never moves focus on its own, with one exception that keeps focus from being lost: when a step closes the sheet or removes the control that had focus, or opens a sheet over the canvas that had it, focus goes to the tour's main button. The status (read by screen readers) announces each new step and the tour's messages.

The address names the current step, as `#step=run`. Reloading the page, or opening a link with a step, opens that step paused at its start.

The tour's page runs a session of its own: its design is not saved, and the status line says *The tour's design is not saved in this browser.* Your own draft, your overlays and your Auto-run choice in the Studio are neither read nor changed, and the AI assistant is off on that page. To keep something you built during a tour, download it with **Menu → Download DSL**.

How tours are written, checked and given audio is in [Write a guided tour of Architecture Studio](architecture-studio-tours.md).

## Work through an exercise

An exercise opens the Studio with an architecture that misses what its stakeholders need, and asks you to find out why and repair it. The first one, *Deadline Night at the Autograder*, is at `/SEBook/architecture/autograder-exercise`; **Menu → Help** and `/SEBook/tutorials` list every exercise.

The panel *Exercise* is docked at the Studio's left edge, beside the workspace, so it covers no part of the canvas, a sheet or Properties; on a phone it sits above the workspace. **Skip to exercise** leads to it. Its step line reads *Exercise · Step 3 of 6: The Wrong Machine*. Below it are **Views for this step**, the step's text, what the step asks for, and **Previous step** and **Next step**, which stay at the panel's foot while the text scrolls. A locked Next says what the step still waits for, such as *Pass the tests to continue.*

- **Steps** lists every step with its state (current step, done, open, locked) and its minutes. It also holds **Put the given design back**, which keeps your answers, and **Start the exercise over**, which clears them; each asks first.
- **Views for this step** opens, with one press each, the views the step works in, such as Deployment or Results; the one on screen is pressed. The step stays in view beside it.
- **Hide** (*Hide exercise panel*) collapses the panel to a rail down the left edge, and the workspace takes the room back. The rail shows the step's number, **Test my work** where the step has tests, and **Show**. After a test the rail says in one line how it went, for example *2 of 3 tests passed.* *Hide panels* collapses it too.
- A step can ask for a prediction (you lock in one option; once the design has run, the panel says what the run shows about it), a written answer (you compare it with an expert's and check it against a list; nothing is scored), tests, and a knowledge check.
- **Test my work** runs the step's scenarios on your design in the simulator. Each row reads *Passed*, *Not yet* or *Could not run*. A scenario of the design shows its target and what was measured, and its name opens it in Requirements. A further scenario, which is not in Requirements, shows only its verdict. Your own Run, Results and Auto-run are not involved. **Hints** lists hints for the tests that failed. After an edit, the rows are marked *From an earlier design*.

Some parts of the design are given. Properties names them in a note, their fields are unavailable, a given type's rules are text with the tag *given*, and an edit that would change one, by any way, changes nothing and says *Given by the exercise: … cannot be changed here.* An exercise can also leave out Studio features: a kind of component or connector, or a tactic, that is off is in no parts box, list or menu, and applied text that uses it is refused with *Not part of this exercise: ….* *New design*, *Load example*, *Open DSL design*, *Add example as version* and pop-out views are not offered on an exercise page, and the design path is not shown.

Your design, with its versions, and your progress are saved in this browser for that exercise, apart from your Studio draft, which an exercise neither reads nor changes. The address names the step, as `#step=lanes`. **Print the exercise** opens a print view.

How exercises are written and checked is in [Write an Architecture Studio exercise](architecture-studio-exercises.md).

## The workspace

The diagram fills the Studio edge to edge, below the site's top bar, and every control sits in a small floating panel over it. The page's footer follows below the Studio and is reached by scrolling the page.

| Panel | Place | What it holds |
| --- | --- | --- |
| Design and menu | top left | **Menu**, the design name with the open view's style chip beside it, the **Version** control (with two or more versions), **Undo**, **Redo** |
| Views | top centre | The view **Back** button, seven views — *Requirements*, *Components*, *Architecture*, *Availability*, *Deployment*, *Workloads*, *Results* |
| Run | top right | **Find**, **Run simulation** with **Explain simulation**, **Auto-run simulation** (in the Menu on phones), **Run readiness**, **Cancel simulation** while a run lasts, **Dark mode**, **Full screen** |
| Scope | below the top left | Inside an assembly or a behavior, a breadcrumb back to the enclosing scope; the view's own controls when the top row has no room for them |
| Add to *view* | left edge | The current view's part categories, **Search**, and **Text** |
| Properties | right | The selected element's properties |
| Design path | bottom left | The design path chip and its next action |
| Status | bottom centre | One status line; problems above it |
| Canvas | bottom right | **Overlays**, **Zoom out**, the zoom level, **Zoom in**, **Fit**, **More canvas actions** (*Reset layout*, the pan buttons), **Explain the open view**, **Explain diagram connections**, and **Hide panels** |

**Menu** opens a list with, from the top: *This view*, holding the open view's controls that did not fit beside the design name; *Project* (the design name, *Example design*, *Load example*, *New design*, *Download DSL*, *Open DSL design*, *New version from this one*); *Analysis* (*Definitions*, *Styles and tactics*, *Compare versions*, *Scalability*, *Architecture review*); *Model forms* (*Component forms*, *Connections*, *Deployment forms*, *Workload forms*, *Model DSL*); *Book* (the book's contents and its display switches); and *Help* (*About this view*, *Diagram notation*, *Take the guided tour*, *Second tour: plan for failure*, *Watch the Studio tutorial*). On a phone, *Find* and the design name head the list. When controls of the open view wait under *This view*, the Menu button shows their number in a badge and its name says so, for example *Menu, 1 view control inside*. Escape or a press outside closes the Menu.

The top row fits itself to the room it has, by measuring rather than by window width. The view buttons come first. Before they fold, *Run readiness* and *Ready to run* show their short labels, *Check run* and *Ready*, then the design name gives up room down to 6em, and then Undo and Redo move to their copies at the start of the canvas panel. Only without room even then do the view buttons fold into one **View: Architecture** button that opens them as a list; the readiness takes its full label again and Undo and Redo return beside the design name. At 1440 × 900 every view keeps all seven view buttons on the bar for a new blank design, and so does the tour page until its design has a second version: once *Version: queued* shows beside the design name, the view buttons fold into *View: …* there. Next come the open view's own controls (the alternate view, *Component settings*, the style chip, *Open Architecture*) beside the design name, as many as fit; the rest wait in the Menu under *This view*. Then the long labels *Run simulation* and *Dark mode*; without room these show as *Run* and an icon. The design name keeps at least 6em of width. With little room it may take two lines, broken only between words; a word wider than its room keeps it on one line, cut short with an ellipsis, and its tooltip shows it whole. Each candidate is measured with the Menu button's count as that candidate would show it, never the count the last pass left, so the row settles on one layout at every width (`editor-top-row.mjs`; `tests/architecture-studio-floating.spec.js` sweeps 1100–1700 px).

Three controls go back, each to a different place:

- The view **Back** button, before the views, returns to the place looked at before: the previous view, or the previous scope inside a view. It names that place, for example *Back to Architecture*. It is navigation only; **Undo** changes the design.
- The breadcrumb in the scope panel, shown inside an assembly or a behavior, has a button named after the enclosing scope, such as *Back to Architecture*, that leads there.
- **Back to request** appears after a jump from a message in Results and returns to that exact message.

**Auto-run simulation** is on by default. Find its switch beside Run on a larger screen or in the Menu on a phone. If you previously turned it off, running the design makes the switch available again. While it is on, a change that makes the results stale re-runs the simulation in the background a moment after the edits pause: Results and the Results overlay update where they are shown, without pressing Run, opening Results, or moving focus; the status line says *Updating results…* and then *Results updated.* While the update is on its way nothing jumps: each Results overlay row keeps its size with an *Updating…* placeholder in place of its numbers, the Results sheet keeps its layout under an *Updating the results…* note (marked busy for screen readers). If the update cannot happen because the design cannot run, the run is cancelled, or the switch is turned off, the results are hidden as stale. A design that cannot run yet waits quietly until it can, and pressing Run replaces a background run. The switch is remembered in this browser (`architecture-studio-auto-run`, listed on the cookies and settings pages). **Dark mode**, in the Run panel, switches the site's theme; it and the switch under *Menu → Book* stay in step. The canvas's dotted grid moves with the diagram when you pan or zoom.

### Add parts

The build bar on the left, named *Add to* and the view (for example *Add to Architecture*), has one button per group of the current view's parts. A group of one or two parts shows them on the bar itself, as Deployment's *Host* and Workloads' *Workload* do. Any other group opens its **parts box** beside the bar: a heading, the group's parts as rows, and a hint. A row that leads further, such as *New component type* or *Connector catalog*, opens a nested box to the right of it. One box is open at a time; opening another category replaces it.

Drag a row onto the canvas, or activate it with a click or Enter to place the part in a free spot of the visible canvas, where it takes focus. A box stays open after a part is placed, so you can place several. A box closes with its × button, with Escape (the nested box first, focus back on the button that opened it), or when another category opens. **Search** opens a box with one field that filters every part of the view, nested ones included. Double-click empty canvas to choose a part to add right there.

### Properties and the selection toolbar

Selecting an element opens its **Properties** card on the right. **Collapse properties** shrinks it to its heading so you can see the canvas behind it, and **Close properties** closes it and clears the selection. A small toolbar appears next to the selected element with its frequent actions: **Open** its behavior when it has one, **Duplicate**, **Delete**, and **Actions**, which opens the element's action menu (*Change component type*, *Apply tactic*, the watchdog action, *Code*). Right-click, Shift+F10, or the Menu key open the same action menu.

### Sheets

Results, the analysis views, the model forms, Model DSL and **Text** open as a sheet between the top and bottom panels. The panels stay where they are, and the canvas behind the sheet cannot be reached with Tab. A sheet's heading row holds its title and **Back to the diagram**; the Results sheet also offers **Show on the diagram**, which turns on the Results overlay, once a run has results. A sheet opened from the Menu moves focus to its heading; one opened from the views leaves focus on its button. **Run simulation** opens Results as soon as the run starts. To return later, choose **Results** in the view bar.

### Keep the diagram in view

The panels cover parts of the canvas, so the canvas works in the area they leave free. A diagram opens at 100 %, so every control on it keeps a 24 px target; one larger than the free area starts at its top-left, clear of the panels, and the rest is reached by panning, Find, or focus. **Fit** fits the whole diagram into the free area, below 100 % if it must, and an element that receives focus, is selected, is found with Find, or is placed with Enter scrolls clear of every panel. When a selected element is brought into view, and again while the panels it opens settle, the drawing moves a little further if it would leave another control partly under a panel with less than 24 px of it to press: far enough to clear it, or to cover it wholly. **Hide panels**, in the canvas panel, or Ctrl+\ or Cmd+\ while the workspace has focus outside a text field, hides every panel and leaves one **Show panels** button, which takes focus; it, or the shortcut again, brings them back. While the panels are hidden, selecting an element shows its Properties card, and the status line still speaks. Right-clicking any element or connector opens the Studio's own action menu (Shift+F10 or the Menu key on a focused one does too): Open, Rename, Show properties (only when the Properties card is not already showing it), Code and Delete, whichever apply; a port's menu renames the port where its component type defines it, so every component of that type shows the new name; and a component's menu adds Duplicate, Change component type, Apply tactic and the watchdog offer; bare canvas opens Canvas actions. Rename, F2 on a focused element, or a double-click on a name (an element's, a connector's, a port, or the design name in the top-left panel) edits the name in place over its label: Enter saves it as one undoable edit, Esc keeps the old name. A press on bare canvas (not the end of a pan) ends the selection, which hides its toolbar and closes its Actions menu. Passing messages in the status line and the gesture strip fade from sight after five seconds; they stay in their live regions for screen readers, hold while hovered or focused, and an instruction for a gesture in progress never fades. Problems never fade.

### Keyboard and screen readers

A **Skip to canvas** link, shown when it has focus, comes first in the workspace and moves focus to the diagram canvas. Each panel is a named group (*Design and menu*, *Views*, *Run*, *Add to* the view, *Canvas*, *Status*) or landmark (*Design path*, *Diagram canvas*), in the order they are read. Escape closes the innermost open thing first: a nested parts box, then its parts box, then the Menu or a popover (Version, Run readiness, Overlays, More canvas actions, the design path's steps), and in a full screen that covers the window, the full screen last. A dialog, such as Find or a confirmation, sits above every panel, keeps Tab inside it, and closes with Escape before anything else. The [keyboard shortcuts](/shortcuts/) page lists every Studio key.

### Concept help

A **?** beside a label, a heading, a group, a disclosure or a table explains the concept it names, for a student who has met the concept and forgot it: what it is, what the simulation does with it, and when it matters. Its name says what it explains, such as *Explain Waiting capacity*. Pressing it opens a small explanation beside it; pressing it again, pressing elsewhere, moving focus away or Escape closes it, and Escape returns focus to the **?** without closing anything around it (Properties, a sheet, the full screen). One explanation is open at a time. It opens in the top layer, so it is not clipped by the scrolling Properties panel, the phone's sheet or the full screen, and it stays inside the screen, above or below its **?** and never over it; a long explanation scrolls and can then take focus. Where a chapter of the SE Book covers the concept, the explanation ends with a *Read more in the SE Book* link, which opens in a new tab so the design stays open. Print leaves every **?** out.

The **?** named *Explain the open view*, in the canvas panel at the bottom right beside the diagram help, explains the view that is open. (It is not in the top row, where it would take room from the design's title.) Some explanations depend on a choice: the **?** of a select (*Connector type*, *Response measure*, *Arrival pattern*, *Routing policy*, *Style profile*, *Requirement format*, *Record kind*, *Tactic*) also explains the option chosen in it. Parts that belong together are explained together under one **?** instead of one each: the six parts of a quality attribute scenario under the scenario's heading, the three parts of a user story under *Requirement format*, *Given*, *When* and *Then* under *Acceptance criteria*, a type's rules under *Behavior of {type}*, and a table's columns beside the table (a table's **?** stands before it, so the table keeps its name).

The content lives in `js/architecture-studio/concepts.mjs`, one entry per concept: `name` as the screen shows it, `text`, optionally `read` (a key of `chapters`, the SE Book links), `parts` (concepts explained together), `choices` (the concept of each option of the select, by its text), and `at`, where the **?** appears: the exact text of a label, legend, h2–h4 heading, summary or table caption, a RegExp for a text with a variable part, or `{ text | match, tag, selector }` to narrow it. `js/architecture-studio/editor-hints.mjs` watches the Studio's markup and puts a **?** beside every element that matches an anchor, as forms render and re-render; it never puts one inside a label, so the label's text and the field's accessible name stay as they are. Static markup can still place one with `<span data-studio-hint="{id}">`, and code with `addFieldHint(field, id)`. To add a concept, add its entry with an anchor; nothing else changes.

The writing rules, which `scripts/tests/architecture-studio-concepts.test.js` partly checks: two to four short sentences and at most 75 words; the Studio's own labels; plain words and the technical term, no metaphor where the term exists; no example of a value that could read as a default; and what a run actually does, checked against the engine, not a book's general definition. An empty field's one-line hint, in `js/architecture-studio/field-definitions.mjs`, says what belongs in the field; the explanation goes further and never repeats it. Write every explanation in your own words: the SE Book's chapters come first for terms and wording, and the course books (*Software Architecture in Practice* for quality attributes, scenarios, tactics and ATAM; *Documenting Software Architectures* for components, connectors, roles, ports, attachments and styles) only check accuracy.

### Small windows and phones

Where the window is shorter than 560 px, or the text is so large that the build bar has no room between the rows, the panels stop floating and sit in the flow of the workspace, which scrolls, so no panel covers another or the work. At 680 px wide and below, the Studio takes its phone layout: one top bar with **Menu**, **View**, **Run** and **Full screen**; the design path chip below it; an **Add** button at the bottom left that opens the parts as a bottom sheet, one level at a time with **Back**; and the canvas panel with **Undo**, **Redo**, **Fit** and **More canvas actions** (zoom, *Reset layout*, the pan buttons, *Overlays*, *Explain diagram connections*, *Hide panels*). *Find* and the design name head the Menu. Selecting an element shows its toolbar with a **Properties** button, which opens the Properties sheet. Both sheets act as dialogs: Tab stays inside, and Escape closes them. Sheets fill the width.

## Build a design

### Follow the design path

The **Design path** has eight steps: **Requirements**, **Component types**, **Architecture**, **Availability**, **Deployment**, **Workload**, **Simulate**, and **Improve**. The chip shows your current step, for example *Step 2 of 8: Component types*. The button beside it performs the suggested action. Open the chip to see all eight steps and guidance for the current one. Each step reads *Not started*, *Needs attention*, *Uses defaults*, or *Done*. Improve reads *After the first run* until a run has results. A step's button opens the view where that step is done. Escape or a press outside closes the steps.

*Needs attention* marks a step with a problem that blocks a run, and Simulate reads *Needs attention* when the design changed after the last run. *Uses defaults* marks a step that works only because the Studio supplied a value, or, at Component types, whose types do not yet say what they are responsible for:

- **Component types** uses defaults while a type receives nothing yet, while a type still has the starter behavior (a rule that works for 10 ms and sends one event), and then while a type has neither a purpose nor a responsibility (*2 types without responsibilities*, with **Edit {type}**), in that order. Every component type counts, placed or not; watchdog types do not. A connected input without a rule needs attention. The step is done once every type has behavior of its own and says what it is responsible for. Responsibilities never block a run.
- **Architecture** is not started without components, or with two or more components and no connector, and needs attention when a connector problem blocks a run. It counts what the Architecture view shows, so watchdogs and monitoring connectors are left out.
- **Availability** uses defaults while nothing can fail: no component or host has a mean time to failure, and there is no watchdog. It needs attention when a watchdog or a monitoring connector blocks a run, and it is done with a failure time or a watchdog.
- **Deployment** uses defaults while the design runs on the one automatic host the Studio adds.

The suggested step is the first that is not started or needs attention, then the first that uses defaults. Since Availability is never *Not started*, it never stands between you and a first result. Once a run has results, the path points at the remaining defaults in order: the starter behavior (**Edit Component1** opens Components with the type selected, so its rules show in Properties), then the types without responsibilities, then *nothing can fail* (*Open Availability*), then the automatic host. A design with components is not sent back to Requirements, but you can return to it at any time.

To follow the path from a blank design to your first result, start with a user goal.

1. Choose **Menu → New design**, then **Define requirements**. Save a functional requirement, user story, or quality attribute scenario to advance to Component types. You can link scenarios to model elements later.
2. Choose **Define a component type** beside the design path chip. The Studio opens Components and adds the component type Component1 with the starter behavior: an input port `receive` and an output port `send`, both of event type `Event`, and one rule that works for 10 ms and then sends on `send`. The new type is selected, and focus is in its *Component type ID* in Properties, so you can name it right away.
3. Choose **Place a component**. The Studio opens Architecture and places one component of the first type. The component runs on the automatic host Host1.
4. Choose *Add workload*. The Studio opens Workloads and adds a workload that offers one request at the component's input at 0 ms and expects it at the output within 1,000 ms.
5. Choose *Run simulation*. Results reports that all 8 requests finished within 1,000 ms. The experiment repeats the run 8 times by default, with one request in each run.

The empty Architecture canvas offers the same route on its start card: *Define requirements* while requirements come next, then **Define a component type** while the design has no component type, or **Place a component** once it has one, which, like the path's action of that name, places one component of the first type and puts focus on it, and *Open an example*, with the link *Take the guided tour* below (not on the tour's own page). The empty Availability canvas describes its view only; its work starts in Architecture.

### Define component types

**Components**, the second view, holds the design's component types, assemblies, and connector types. It edits the design's `Library` block, which you also see in its **Text** sheet, titled *Components as text*.

Each component type is a card. Its title is the type's name, with an **Open** control (named "Open {type} behavior") that opens its activity diagram. Below the title the card shows:

- **Responsibilities**, when the type has any, as on a CRC card: its purpose, then one line per responsibility led by its kind, *Knows*, *Does* or *Decides*, such as *Knows the coding scheme of the spacecraft*, at most four and then, for example, `+ 2 more`, and *Works with* and the types it collaborates with. A type without a purpose or responsibilities shows none of this. See [Give a component type its responsibilities](#give-a-component-type-its-responsibilities).

- **Ports.** Inputs on the left and outputs on the right, each as `id : Event`. They are shown for reading; connections are made in Architecture.
- **Rules.** One line per rule: `decode → 820 ms → decoded`. Several outputs are joined with commas, and a rule that sends nothing ends in `→ nothing`. A rule with several outcomes reads `notify → 2 outcomes, mean 165 ms`, and a guard leads the line in brackets, as in `[state = Open] place → 50 ms → charge` or, for a rule for one event type, `[is LargeUpload] photo → 240 ms → resized`. A card lists at most four rules and then, for example, `+ 2 more`. A watchdog type shows its Watch line, such as `Watch · Ping/echo · interval = 1000 ms, timeout = 200 ms`.
- **Use.** *Used by 4 components*, or *Not placed yet*.

A screen reader reads the purpose, every responsibility, the collaborators, the ports, the rules and the use as the description of the card's title. Assemblies and connector types have their own, shorter cards.

On the build bar of Components, *Elements* opens a box that starts with **Component type**, then *More component kinds*, **Event type**, *Assembly*, *Connector type*, and *Connector assembly*. An event type is a card of its own; see [Model kinds of messages with event types](#model-kinds-of-messages-with-event-types). **Component type** adds a type with the starter behavior, selects it, and puts focus in its *Component type ID*, so a design stays runnable while you work on it.

Select a component type to edit it in **Properties**. Under *Component type ID* come its responsibilities (see below), then its behavior. The fieldset **Behavior of {type}** lists one rule per handler, each a group named after its input, such as *Rule for decode*. A rule reads as a sentence:

- **When** *decode : Frame* **arrives**: the input the rule handles. *New input…*, the last choice, shows *Port ID* and *Event type* with **Add input**. When a message at the input can be of several event types, the sentence adds **and is of type** *any*, which makes a rule for one type and its subtypes; see [Model kinds of messages with event types](#model-kinds-of-messages-with-event-types).
- **it works for** *820* **ms**: the processing time of every component of the type.
- **then sends** *decoded*: the outputs it sends on, in order, each with a remove button (named "Remove decoded"). Removing an output stops the rule from sending on it and keeps the port. **Add output** lists the type's other outputs; *New output…* shows *Port ID* and *Event type*, which starts as the input's event type, with **Add output**.

**Add another possible outcome** turns a rule into several outcomes, each a group *Outcome 1*, *Outcome 2*, … that reads "In *70* % of cases it works for *50* ms, then sends …". The shares always add up to 100 %. A new outcome takes an equal share and the others shrink in proportion; changing one share spreads the difference over the others. **Remove outcome** gives its share to the others, and with one outcome left the rule reads as a single sentence again.

**Add what it receives** shows *Port ID* and *Event type*; **Add input** adds the input port with a rule that works for 10 ms and sends nothing, and puts focus in its *it works for*. A type without inputs says *This type receives nothing yet.* **Remove rule** removes the rule and, when no other rule handles it, its input port. If something still uses that port, the Studio refuses and names it, for example "This port is still referenced by a connection, workload, boundary, or tactic (send-mail). Edit those references first."

Some behavior is shown in the sentence but edited in the diagram, because the diagram is where it is drawn in full: a guard (*only in state Open*, *only for request class stage*), a change of state (*then becomes Closed*), a timer (*then schedules retry after 500 ms*), and routing on an output (*route is routed by least-outstanding*). Each has an **Edit in diagram** button that opens the type's diagram with that element selected. A rule's event type and the event type a send states are the exception: you choose them in the sentence itself.

A rule that a watchdog added, such as the rule that answers `ping` with `echo`, and a Heartbeat routine are listed with the tag *monitoring* and cannot be changed here: *Managed by its watchdog. Edit it in Availability.*

**Ports (n)**, closed at first, lists every port with its *Port ID* and *Event type* and a **Remove port** button. A monitoring port, such as `ping` or `heartbeat`, is listed read-only as `id : Event` with the tag *monitoring*; its watchdog manages it. Renaming a port also renames every reference to it. A port that something still uses cannot be removed, and the message names what uses it. A port's payload size is set on the port in the diagram.

Under the rules, **Open as diagram** opens the type's activity diagram, whose breadcrumb leads *Back to Components*. **Place in Architecture** adds one component of the type to the top-level Architecture, opens Architecture and selects it; watchdog types are placed from Availability instead. **Duplicate type** copies the type with its ports and behavior under the name `{type}Copy`.

A field saves when you press Enter or leave it, and each change is one **Undo** step. In *When* and *Add output*, a choice made with the pointer applies at once; with the keyboard, the arrow keys only move through the list, and the choice applies on Enter or when focus leaves the list, while Escape puts the applied choice back. A component's Properties in Architecture and Availability show the same **Behavior of {type}** for its type, followed by how many components share the type ("Only this component uses type Component1."). The behavior belongs to the type, so changing a processing time there changes every component of that type.

#### Give a component type its responsibilities

Responsibility-Driven Design describes each part of a system by what it is responsible for before it decides how the part works. A **responsibility** is an obligation of the type: something its components must *know*, *do* or *decide*. It is not a port, a field or a method; ports and rules come later and serve the responsibilities. The Interplanetary Relay's *Forwarder*, for example, has the purpose *Sends each decoded frame where it is needed.*, *does* "has every decoded frame archived" and *decides* "whether a frame needs the attention of operations". Its rules then say how: every frame goes to `save`, and one in five also goes to `alert`.

The fieldset **Responsibilities of {type}** comes first in the type's Properties, above *Behavior of {type}*:

- **Purpose**: one sentence on why the type exists, at most 200 characters.
- One row per responsibility, a group *Responsibility 1*, *Responsibility 2*, …, with **Kind** (*Knows*, *Does*, *Decides*), the text **Responsibility** (at most 160 characters), and **Remove responsibility**. A type has at most 12; with 12, **Add responsibility** is unavailable and is described by the note *A component type lists at most 12 responsibilities.*
- **Add responsibility** adds a row of kind *Does* with focus in its text. The responsibility is saved when you press Enter or leave the row with text in it; you can choose its *Kind* first. **Cancel**, or leaving the row empty, discards it.
- **Works with** lists the other component types that the type's components are connected to, by a line or a typed connector, in either direction and in any scope, including inside assemblies: *Derived from the connectors in Architecture.* On a typed connector a component that sends works with the components that receive, so two subscribers of one channel, or two parallel branches, are not each other's collaborators; a call–return connector joins caller and callee. You do not type collaborators; connect the components instead. Watchdogs and monitoring connectors are not collaborators. Without any, the group says *Not connected to another component type yet.*

Each change is one **Undo** step, and the fields and *Kind* save like the rules' (Enter or leaving a field; a *Kind* chosen with the keyboard applies on Enter or when focus leaves it). A component's Properties in Architecture and Availability show its type's purpose and responsibilities read-only under *Component type*, with **Edit in Components**, which opens the type in Components.

The simulation does not read a purpose or a responsibility: adding, changing or removing one leaves the results current. Versions and **Compare versions** list a changed responsibility as a change of the component type, such as "Component type Forwarder changed: Responsibility 2: kind from does to decides."

### Add components and connectors

The Architecture build bar, named **Add to Architecture**, has two groups:

- **Components.** One row per component type and assembly of the design. Activate or drag a row to place a component of that type, which shares the type's ports and behavior. Below them, the row *New component type* opens *New component* and five kinds: *Sink* (receives an event and ends its path after 10 ms), *Splitter* (sends a copy of every event to both of its outputs), *Router* (sends each event to one of its two outputs with equal chance), *Request–reply service* (answers each Request event with a Reply event), and *Load balancer* (passes each event to the next of the components it connects to, in turn). Each creates a new type and places one component of it, and the status line says so: "Created type Component1 and placed component11." A design without types shows *No component types yet.* above *New component type*.
- **Connectors.** *Connector catalog* opens *New connectors* and the eight typed connectors. See [Change a connector's type](#change-a-connectors-type).

*New component type* and *Connector catalog* open as a nested box beside their group's box; Escape closes it. **Search** finds every part by its name, nested ones included.

Activate a part's row to add the element. While the open diagram has no hand-placed elements, the automatic layout places it. Drag the row instead to see its outline and drop it where you want it.

To connect two components, drag from the `+` handle of an output to a compatible input, or activate the two ports in sequence. Two ports are compatible when they carry the same event type, or when the output's type is a subtype of the input's (see [Model kinds of messages with event types](#model-kinds-of-messages-with-event-types)). The new connection gets the type chosen under **New connectors**, which starts as *Queued* and lasts for the page session. Drop on empty canvas to choose a compatible element and port to create; with a handle active, **Create connected element** opens the same chooser from the keyboard. Creating and connecting form one undoable edit.

Select a component to edit its **Properties**: *Instance ID*, *Component type*, the fieldset **Behavior of {type}** (see [Define component types](#define-component-types)), *Assigned host*, and *Waiting capacity*.

Monitoring is shown and edited in the **Availability** view only: Architecture shows no watchdog, monitoring connector or monitoring port, offers no watchdog kind, and removing a watched component there says which watchdogs' monitoring went with it ("Removed worker and its monitoring by monitor."). Deployment shows every watchdog on its host, where it is moved like any component, and whatever leads to a watchdog (a finding, a remedy, a problem, Find) opens Availability. In Availability every component has the fieldset **Failure and startup**: *Mean time to failure (ms)*, empty for a component that never crashes, and *Startup time (ms)*, 0 by default. A value that differs from its default is a tagged value on the card, `{mean failure = 60000 ms, startup = 1000 ms}`, read as the card title's description. A watchdog's card shows `«watchdog»` and `{interval = 1000 ms, timeout = 200 ms}`, and its Properties add the fieldset **Watch** with *Interval (ms)*, *Timeout (ms)* and *On failure* (*Restart the component*, *Report only*), followed by a sentence on their consequence, such as "monitor pings 3 components every 1000 ms. A crash is detected at most 1200 ms after it happens." These three values belong to the watchdog type's Watch element and are stored nowhere else; the Behavior view shows that element as the node *Watch*, which cannot be removed. A type with a heartbeat output shows a node *Heartbeat routine* per routine, removable while no occurrence's output is attached to a watchdog. A monitoring connector's elements are fixed, so neither its view nor its Properties offer to customize it, and its Reply element reads "Timeout: 200 ms, set by watchdog monitor." in place of an editable timeout. [Watch components with a watchdog](#watch-components-with-a-watchdog) describes what a watchdog does.

Right-click a component, or select it and choose **Actions** in its toolbar, to **Duplicate** it, **Change component type**, **Apply tactic**, or **Delete** it; **Duplicate** and **Delete** are also on the toolbar itself. A duplicate keeps its type and instance settings and starts with open ports. Right-click or double-click empty Architecture canvas to add a component at that point.

### Define behavior

A type's activity diagram is the full notation of its behavior: everything the rules in Properties say, and also guards, local states, timers and routing, which are edited only here. Open it with **Open as diagram** in a type's Properties, with a type card's **Open** control in Components, or with a component's **Open** control (named "Open {component} behavior") in Architecture. The build bar offers *Input port*, *Output port*, *Handler*, *Outcome*, *Local state*, and *Routing attachment*. A new input port comes with a handler and one 10 ms outcome. A new output port added while an outcome is selected is emitted by that outcome. A handler has weighted outcomes, each with a duration, emitted events, and timers. A handler for one event type shows it on its trigger, as in `[is Failed]`, and a send with a stated type reads *Emits as TimedOut*. Stateful types also have a **State machine** view of the same handlers. Select a routing attachment to edit its built-in or inline rule program, candidate weights, and telemetry. **Inspect executable definition** follows the applied operations to their definitions. The diagram and the rules in Properties show the same handlers and outcomes, so an edit in one shows in the other at once.

An executable input needs a handler for the event it receives. If one is missing, the diagram marks the connection and the receiving port with a red dashed line or outline and an error description, and the Component types step of the design path needs attention. **Show connection** focuses the connection. The **Open behavior** action selects the affected input, where **Add Handler** defines its response.

### Deploy the components

**Deployment** places each component occurrence on a host, drawn as a UML device with its processing lanes, power, and failure and repair rates. Drag an occurrence or its **Allocation** label into another device, or choose **Assigned host** in Properties. A dashed device outline identifies the drop target. Dropping between devices keeps the original assignment. Undo restores both the assignment and its layout. Shared assemblies declare host roles; an occurrence binds those roles to hosts or to the enclosing assembly's roles. **Open assembly** edits the shared definition, while the selected occurrence's properties edit its own placement and bindings. The breadcrumb returns to the enclosing diagram. Hosts belong to sites, which set the network time between them; see [Model the network](#model-the-network). A replica that a recorded tactic adds is drawn on the host it runs on, as a card with nothing to edit, saying which component it copies and which tactic added it; a warm spare is marked `«warm spare»` and says that it stands by.

#### Take a host down at a set time

A host's **Failure and repair** in Properties lists its outages at a set time. **Add outage at a set time** adds a row with **Starts at (ms)** and **Lasts (ms)**; the host is down from the start for that long, in every run. Outages of one host must not overlap; two may touch. A host is up only when its random failure process is up and no outage holds it down. The random process keeps running and drawing during an outage, so adding an outage changes no random draw: a host whose random process failed during the outage stays down until its repair, and one repaired during it comes back when the outage ends. The trace records an outage's start and end as *Host failed* and *Host repaired*, with the details *An outage at a set time begins* and *An outage at a set time ends*. Components on a host with an outage report availability, as on a host with a failure rate, and Results lists each outage of the first run, as *Outage of Compute from 2,000 ms to 3,000 ms.*, before the availability bands. The exact laws leave outages out, and Results says so. In text an outage is `Outage At 2000 ms For 1000 ms;` in a `Host` block.

#### Schedule a host's lanes

A host's **Scheduling** field, in its Properties and in *Deployment forms*, chooses which waiting job a free processor lane takes next, among the jobs waiting at every component on the host:

- **First come, first served** (the default) takes the job admitted earliest.
- **Fixed priority** takes the job whose workload has the highest **Priority**, a whole number from 0 to 9 in the workload's Stimulus (empty means 0). Every job a request causes carries its workload's priority, at every component it reaches.
- **Earliest deadline first** takes the job whose request must complete soonest: its arrival plus its workload's completion deadline. Deadlines of observed milestones do not count.

Under fixed priority and earliest deadline first, the rank is, first key first: a reply that resumes its caller; monitoring work (a watchdog's ping); then the priority, higher first, or the deadline, earlier first. Jobs of equal rank keep their admission order. Scheduling is non-preemptive: the choice is made only when a lane becomes free, and a running job is never interrupted. The choice is made after every delivery and arrival of the same instant, so jobs released together are ranked together: three requests that reach an idle lane at 0 ms start by their rank, not by the order in which they were admitted. A component still processes one job at a time.

When a host does not schedule first come, first served, *Simulated host metrics* in Results gains two columns: **Scheduling**, and **Started ahead of an earlier arrival**, the number of jobs of observed requests that started while a job admitted earlier waited on the same host (a reply resuming its caller is not counted, because it goes first under every policy). The host's results row on the diagram adds *N ahead of earlier arrivals*. In text the policy is `Scheduling arrival|priority|deadline;` in a `Host` block and the priority `Priority 4;` in a `Workload` block; absent, they mean first come, first served and priority 0.

### See other views on the diagram

**Overlays**, in the canvas panel, adds rows from other views to the end of each card in Architecture and Deployment. The diagram stays one view; an overlay row is labeled and can be turned off. **Results** stays on once it is checked: while there are no current results (before a run, or after a change made them stale) its rows hide and the list says why, and the next run's results show again without checking it a second time.

- **Allocation** shows `{host = Antenna}` on each component, which opens it in Deployment. A connector box whose ends run on different hosts shows `{crosses A to B}`. Deployment shows allocation itself, so the checkbox is disabled there.
- **Workloads** shows where each workload enters or completes, for example "contact arrives at receive", which opens the workload.
- **Results** shows each component's completed services, mean waiting, and mean processing ("141 served · wait 71.6 ms · work 164.2 ms") and each host's utilization. It is available after a run and clears when the results go stale.

Escape or a press outside closes the list of overlays. A component changed by an applied tactic always shows a row naming the tactic, such as "tactic tactic-1", which opens it for editing.

### Find, check, and arrange

- Open **Find** or press **Ctrl+K** or **Cmd+K** from the workspace. Search for an element, a device, or a qualified port such as `receiver.dispatch`. Results name the view and scope and select the match in its diagram. Switch between Architecture and Deployment to follow a selected occurrence to its allocation or back to its connections.
- **Run readiness**, attached to *Run simulation*, lists missing inputs and model problems before a run; it reads *Ready to run* when there are none. On a phone it appears as **Check run**. Choose a problem to open the editor where it can be fixed. **Full screen** gives the whole screen to the workspace in every view; in this layout it only removes the site's top bar. The Studio uses the browser's full screen where the browser offers it, and otherwise covers the window (as on an iPhone); **Exit full screen** or Esc returns to the page, once Esc has closed anything open inside the Studio.
- To reposition an element without dragging, select it and open **Properties → Layout**. Use the direction buttons or **Place on diagram** and choose a position with one tap. **Reset layout**, under **More canvas actions** in the canvas panel, removes manual positions for the open diagram and arranges it from the current model. Each line finds its own way wherever you put the elements: as long as they do not overlap, it runs behind none of them, takes the gap between two elements where there is one, and crosses other lines only where the way round would be much longer. **Fit** brings the drawing into view. The print view includes typed connections, scoped allocation, workloads, and available results in the light palette.
- Move two fingers over a diagram to pan, or use the pan buttons under **More canvas actions**. You can place and connect elements in any direction, including above and to the left of the starting diagram. Pinch over a point to zoom around it. A mouse can zoom with Ctrl or Command plus scroll. Select a connection to reveal **Move source** and **Move destination**. Drag a grip to a compatible port, or activate it and then choose the port. Escape cancels the pending change. The connection keeps its identity and settings.
- Valid edits in **Properties** update the design without pressing **Save properties**. Finishing a continuous edit gives one history step. A rejected edit leaves the attempted value visible in the field for correction, except in a select that refuses a change, which shows the saved value again and says so. Select a diagnostic to open the relevant diagram port, attachment, or property.

**Undo** and **Redo**, in the Design and menu panel (in the canvas panel on a phone or a narrow window), share one history across diagrams, applied text, and model forms. Each drag, applied document, and layout reset is one edit. When removing a component occurrence, the Remove button names how many connections the same edit removes. Update any workload, public binding, style, or tactic that still references the occurrence before removing it. While the workspace has focus, use **Ctrl+Z** or **Cmd+Z** to undo. Use **Ctrl+Y**, **Ctrl+Shift+Z**, or **Cmd+Shift+Z** to redo. Text fields keep their browser editing history. The open design keeps up to 50 undo steps in this tab. Each version keeps its own history: opening another version keeps the history of both, and creating, renaming or deleting a version is not an undo step. Opening another design, loading an example, starting a new design, or reloading begins a fresh history. The restored model and diagram positions are saved with the draft.

The diagrams use UML component symbols, named square ports, deployment nodes with contained allocations, and state-machine and activity notation where those match the model. **Menu → Diagram notation** opens a key at the bottom of the canvas that explains the symbols of the open view. Queueing, dispatch, and event directions describe Studio execution rules. See UML 2.5.1 §§11.3.4, 11.6.4–5, 14.2.4, and 19.2.4 for the notation behind these projections. [OMG Unified Modeling Language 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

The examples cover relay decoding and archiving, inspection stages, checkout backed by a shared database, and two nested processing links. In **Nested processing links**, open Definitions and follow **left · Verify and stamp → left/inner · Parcel verification → start · Parcel → left--inner--work → physical host → Finite queue admission**. Follow the right occurrence to see a different private actor on the same physical host. The shared assembly definition, which the Components view holds, can be opened from either occurrence. In a run, the first-replication trace links back to the executed definitions. An expanded routing decision shows the samples, candidate order, scores, cursor, or draw used at that instant. Long candidate lists show their full counts and the selected target.

## Define a workload as a scenario

A workload states how the system is used and what response it must give, in the parts of a quality attribute scenario: a stimulus arrives at an artifact, the system responds, and a response measure says what counts as good enough. Open **Workloads** and choose **Add Workload**, or select an existing workload card.

The card names the workload with `«workload»` and states its arrivals and its response measure, for example `every 250 ms (4 requests/s) · within 1,200 ms`. A target below 100% shows in the measure: `95% within 1,200 ms`. The card's handles are **Arrives at**, which connects to the input port where requests arrive, **Completes at**, which connects from the output that completes a request, and **Also check**, which adds an output to check. The view draws the architecture's connections as read-only context in the Architecture layout, so the path from the entry port to the completion port is visible. Edit that wiring in Architecture.

The workload's Properties start with a sentence that restates the scenario and follows each change: "One Frame arrives at receiver.receive every 200 ms (5 per second). At least 95% must reach archive.written within 1,200 ms. Arrivals stop before 20,000 ms." The fields are grouped by scenario part:

- **Stimulus.** *Arrival pattern* is *Single event*, *Periodic (steady rate)*, or *Stochastic (random arrivals)*. A periodic or stochastic pattern has *Rate (requests/s)* and *Interval (ms)*, two views of one stored interval: a rate of 5 sets the interval to 200 ms. Choosing a repeating pattern for a workload with no rate yet starts it at 1 request per second, in the same edit. *Arrival window and request class* holds *Start time (ms)*, *Stop before (ms)*, and *Request class*. A stochastic pattern uses the interval as the mean time between arrivals. When the target's event type has subtypes, **Event types of arrivals** sets the share of each type that arrives; see [Model kinds of messages with event types](#model-kinds-of-messages-with-event-types).
- **Artifact.** *Arrives at*, the input port where requests arrive.
- **Response.** *Completes at*, the output that completes a request, and, when that output's type has subtypes, **Completion type**, the type a request must reach it as.
- **Response measure.** *Completion deadline (ms)* and *On time at least (%)*, the share of requests that must meet the deadline. With random arrivals some request is late eventually, so a run can show a share such as 95% but never that every request is on time.

A scenario's source and environment have no executable counterpart. They belong in the scenario record under **Menu → Architecture review**, which **Open Architecture review** opens. **Output milestones** and **Output assertions** are disclosures for further outputs to observe and checks to apply. A milestone can observe one event type only, with **Observed type**.

Select **Experiment** to set the run: *Horizon (ms)*, the simulated time; *Replications*, the number of independent runs, where more runs narrow the estimates; *Seed*, which repeats the same random draws; and the *Observation window*. The experiment card reads, for example, `23,000 ms simulated · 8 runs`.

## Model kinds of messages with event types

Every port carries an event type, such as `Upload` or `Reply`. Usually that name is all a message has: the component that receives it knows where the message arrived, but not what kind of upload or reply it is. Event types let a message keep its kind on every hop. A large upload stays large at the resizer, at the store and on the network, so it is slow at every stage, not at one stage chosen by chance. A reply that timed out stays a failure until a component decides what to do with it.

Event types form a hierarchy, as exception classes do in a program. `TimedOut` is a `Failed`, and `Failed` is a `Reply`. One component can send the specific type, and another can handle the general one: a rule for `Failed` handles a `TimedOut`, just as `except OSError` catches a `FileNotFoundError`. Use event types when the kind of a message changes what later components do or how long they take. A design that declares no event type works exactly as before, so you never need them to use the Studio.

### Declare event types and their parents

In **Components**, *Elements* offers **Event type** after *More component kinds*. It declares a type with the next free name, such as `Event1`, selects it, and puts focus in its *Event type ID*. A declared type, and every type that a declared type names as a parent, is a card with the stereotype «signal». The card's payload line shows the type's own size, or where its size comes from, as in "inherits 200,000 B from Upload". A generalization is a solid line with a hollow triangle at the parent, and parents are drawn above their children. Types that only ports use, and that have no subtypes, get no card, so existing designs look as they did.

The Properties of an event type are:

- *Event type ID*. Renaming a type renames it everywhere: in ports, connector roles, sizes, parents, rules, sends, mixes and filters.
- **Is a**: the type's parents, each with a **Remove parent** button, and **Add parent**, which lists only the types that would not make the type its own ancestor. You can also draw a line from a card's *Is a* handle to the parent's *Subtypes* handle.
- *Payload size*: the type's own size, or *Inherited*.
- *Used by*: the ports, rules, sends, mixes and filters that name the type.

**Remove event type** is refused while something still uses the type, and the message names what does: "Failed is still used by subtype TimedOut and milestone failed of uploads. Change or remove these first."

A type may have several parents. A `Failed` that is both an `Alert` and a `Reply` makes a diamond, as in multiple inheritance:

```text
Library {
  Event Alert;
  Event Reply;
  Event Failed Is Alert, Reply;
  Event TimedOut Is Failed;
}
```

A type without parents is a root. A type needs a declaration only to have parents, or to exist before a port uses it. Parents cannot form a cycle. A design declares at most 128 event types, each with at most 8 parents. `Event` is an ordinary name, and no type stands above all others. The monitoring types `Ping`, `Echo` and `Heartbeat` take no part in the hierarchy.

The hierarchy decides which ports fit together. An output may connect to an input of the same type or of a more general type, because every `TimedOut` is a `Failed`. The reverse is refused, because a `Reply` might not be a failure: "The output's event type must be the input's type or one of its subtypes." The same rule applies when you drag a line from either end, move one of its ends, attach a port to a connector role, bind an assembly's boundary, or change a component's type. In a design without declarations the rule is the old one, equal types, with the old message.

### Write rules by type and send as a type

A port names the most general type it carries, and a rule can be for a narrower one. When a message at an input can be of several types, the rule's sentence in **Behavior of {type}** reads "When *reply : Reply* arrives **and is of type** *any*". Choose a type to make the rule handle only messages of that type and its subtypes. **Add rule for {type}** adds a rule for the next more specific type that has no rule yet, with a copy of the rule's outcomes, and puts focus on its type choice. The general rule then reads "any other".

When a message arrives, the Studio picks one rule:

1. It keeps the rules whose state, event type and request class all match the message.
2. A rule with a state guard wins over one without.
3. The rule for the most specific type wins: a rule for `TimedOut` wins over a rule for `Failed`, which wins over a rule for any message.
4. A rule with a request class wins over one without.
5. Of the rules left, the first wins.

Without event types this is the old order: state, then request class, then the order of the rules.

A send on an output whose type has subtypes gets a type choice, named "Event type sent on {output}". Its first option says what happens by default: "as received" when the handled message already fits the output and passes on unchanged, otherwise "as Reply", a new message of the output's type. Choose a subtype to send that type, such as a `TimedOut` from a store that gave up.

The activity diagram shows a rule's type on its trigger, as in `[is Failed]`, and a send with a stated type as "Emits as TimedOut". The state machine reads `emit reply as TimedOut`, and a type card's rule line reads `[is LargeUpload] photo → 240 ms → resized`.

### How a message gets its type

A message's type is the most specific type it was created as. It is always its port's type or a subtype of it.

1. **Arrival.** A workload's arrival mix chooses the type of each arrival (see below). Without a mix, an arrival has the target port's type.
2. **Sending.** A send with a stated type sends that type. Without one, the handled message passes on unchanged when its type fits the output. Otherwise the send creates a message of the output's type.
3. **Timers.** A timer passes the handled message's type on when it fits the timer's input, otherwise it uses the input's type.
4. **Joins.** A correlated join delivers the most specific type that every branch's message is, when exactly one such type exists. Two `Stored` branches give a `Stored`, and a `Stored` with a `TimedOut` gives a `Reply`. Otherwise it delivers the type of the role that delivers.
5. **Every other move keeps the type**: connections, queues, dispatch, publish–subscribe, broadcast and the network. A call–return reply has the type the callee sent; it does not carry the type of the request it answers.

Pings, echoes and heartbeats always have their port's type.

### Workloads: arrival mixes and filters

When the target's type has subtypes, the workload's *Stimulus* shows **Event types of arrivals**. Each row, a group *Arrival type 1*, *Arrival type 2*, …, has an *Event type* and a *Share (%)*, with **Remove type**. **Add type** adds the next unused type at an equal share. The shares always add up to 100 %, and changing one spreads the difference over the others, as outcome shares do. The scenario sentence names the mix: "Uploads arrive at gateway.upload at random, on average every 500 ms (2 per second), 80% SmallUpload and 20% LargeUpload."

Each arrival draws its type from a random stream of its own, `workload-mix:{workload}`, so a mix moves no other random draw. A mix with one type draws nothing.

Under *Response*, **Completion type** narrows which emissions complete a request. With *Stored*, only a `Stored` or one of its subtypes at the completion output completes it, and the sentence reads "must reach gateway.done as a Stored". A request whose completion output only ever sent other types is lost. Each output milestone has the same choice, **Observed type**, so a milestone can count only the failures. Output assertions count every emission, whatever its type.

### Coverage, ambiguity, and sizes

Before a run, the Studio follows every type that can reach each input: from each workload's mix through rules, sends, timers, connections, connectors and joins. Two checks then block a run, and the design path shows them under Component types:

- **Coverage.** Every type that can reach an input needs a rule that matches it: "A TimedOut can reach gateway.answer, but no rule of Gateway for answer handles a TimedOut. Add a rule for TimedOut or for one of its supertypes."
- **Ambiguity.** No type may match two rules equally well. In a diamond, a `LargeFailure` that is both a `Large` and a `Failed` matches a rule for `Large` and a rule for `Failed`, and neither rule is more specific than the other. The Studio reports this only when a `LargeFailure` can actually reach the input: "A LargeFailure at store.save matches the rules for Large and for Failed equally. Add a rule for LargeFailure, so it is clear which applies." A rule for the type itself settles it. The Studio never breaks such a tie silently, because nothing in the design would tell you which rule runs.

A type without a size of its own takes its parents' size, and a parent without a size has no say. If two parents give different sizes, the type needs its own, and Deployment blocks the run: "LargeFailure inherits 5,000,000 B from Large and 500 B from Failed. Give LargeFailure its own payload size."

### Write event types as text

In text, a test reads *Is* and a send reads *As*:

| Syntax | Meaning |
| --- | --- |
| `Event Alert;` | Declares a type without parents. |
| `Event Failed Is Alert, Reply;` | Declares a type and its parents, in order. |
| `Is LargeUpload;` | Inside `On`, after `InState`: the rule handles this type and its subtypes. |
| `Emit reply As TimedOut;` | The outcome sends this type on `reply`. |
| `Mix SmallUpload 80 %;` | One entry of the arrival mix. Repeat it for each type. |
| `Completion gateway.done Is Stored;` | Only this type or a subtype completes a request. |
| `Observe failed At gateway.done Is Failed` | The milestone observes only this type. |
| `EventSize LargeUpload 5000000 B;` | A type's own payload size, in Deployment. |

**Suggest** offers the types that are valid where the cursor is: after `As`, the output's subtypes; after `Is` in a rule, the types a message at the input can be; after `Mix`, the target's type and its subtypes.

### Example: photo uploads

Load **Photo uploads · event types**. A gateway passes each upload to a resizer, which passes it to a store, and the store's reply goes back to the gateway. Uploads arrive as 80 % `SmallUpload` and 20 % `LargeUpload`, and the type travels with each one. A large upload is 5,000,000 bytes instead of 200,000, so it takes longer on the network. The resizer works 240 ms on it instead of 30 ms. The store saves it in 160 ms, but gives up after 1,000 ms in 15 % of cases instead of 2 %. Only a `Stored` at the gateway completes a request, and the milestone `failed` counts the failures.

To build the example yourself, start a new design and apply these blocks in order, each in the text of its view: the Library in **Components**, then Deployment, Architecture and Workloads.

```text
Library {
  Event SmallUpload Is Upload;
  Event LargeUpload Is Upload;
  Event Stored Is Reply;
  Event Failed Is Reply;
  Event TimedOut Is Failed;
  ComponentType Gateway {
    Port upload Input Upload;
    Port answer Input Reply;
    Port forward Output Upload;
    Port done Output Reply;
    On upload { Outcome { Probability 1; Duration 2 ms; Emit forward; } }
    On answer { Outcome { Probability 1; Duration 1 ms; Emit done; } }
  }
  ComponentType Resizer {
    Port photo Input Upload;
    Port resized Output Upload;
    On photo {
      Is LargeUpload;
      Outcome { Probability 1; Duration 240 ms; Emit resized; }
    }
    On photo { Outcome { Probability 1; Duration 30 ms; Emit resized; } }
  }
  ComponentType Store {
    Port save Input Upload;
    Port reply Output Reply;
    On save {
      Is LargeUpload;
      Outcome { Probability 0.85; Duration 160 ms; Emit reply As Stored; }
      Outcome { Probability 0.15; Duration 1000 ms; Emit reply As TimedOut; }
    }
    On save {
      Outcome { Probability 0.98; Duration 25 ms; Emit reply As Stored; }
      Outcome { Probability 0.02; Duration 1000 ms; Emit reply As TimedOut; }
    }
  }
}
```

```text
Deployment {
  Host Edge {
    Lanes 1;
    MeanFailure never; MeanRepair never;
    IdlePower 4 W; ActivePower 6 W; DownPower 0 W;
  }
  Host Worker {
    Lanes 2;
    MeanFailure never; MeanRepair never;
    IdlePower 4 W; ActivePower 6 W; DownPower 0 W;
  }
  EventSize Upload 200000 B;
  EventSize LargeUpload 5000000 B;
  EventSize Reply 500 B;
}
```

```text
System "Photo uploads · event types" {
  Component gateway : Gateway { Host Edge; WaitingCapacity 8; }
  Component resizer : Resizer { Host Worker; WaitingCapacity 8; }
  Component store : Store { Host Worker; WaitingCapacity 8; }
  Connector send {
    Role source; Role destination; Mode queue; Delay 0 ms;
    Attachment gateway.forward To send.source;
    Attachment resizer.photo To send.destination;
  }
  Connector save {
    Role source; Role destination; Mode queue; Delay 0 ms;
    Attachment resizer.resized To save.source;
    Attachment store.save To save.destination;
  }
  Connector answer {
    Role source; Role destination; Mode queue; Delay 0 ms;
    Attachment store.reply To answer.source;
    Attachment gateway.answer To answer.destination;
  }
}
```

```text
Workloads {
  Workload uploads {
    Target gateway.upload; Completion gateway.done Is Stored; Schedule poisson;
    Mix SmallUpload 80 %;
    Mix LargeUpload 20 %;
    Start 0 ms; Interval 500 ms; Until none; Deadline 1000 ms; OnTime 85 %;
    Observe failed At gateway.done Is Failed {}
  }
  Experiment { Horizon 60000 ms; Replications 10; Seed 17; }
}
```

The gateway's rule for `answer` has no type, so it passes on whatever the store sent: a `Stored` completes the request, and a `TimedOut` reaches the milestone `failed`, whose filter is the more general `Failed`. The resizer and the store each have a rule for `LargeUpload` and a general rule for any other upload.

Run the design. The workload meets its target overall, with about 92 % on time, but the outcome card's *By event type* table shows that large uploads alone are on time only about 80 % of the time. The findings name this as a risk: "LargeUpload requests miss the 1,000 ms deadline: 80% on time, while the workload meets its target overall." The card also says how many requests ended with only a `TimedOut`: "Not completed: 55 requests sent TimedOut but never a Stored at gateway.done."

## Edit as text

Each editing scope can be shown as text: **Text**, on the build bar, opens the scope's text as a sheet, and **Back to the diagram** returns. The text uses the Studio dialect. Acme supplies the vocabulary of systems, components, connectors, ports, roles, attachments, and hierarchical representations. Studio adds executable event directions, delivery modes, physical allocations, behavior, workloads, and experiments. An `Attachment` binds a component port to a connector role. The roles and port declarations give the wire its direction. Studio defines the syntax and executable semantics of its extensions. [Acme language overview](https://www.cs.cmu.edu/~acme/docs/language_overview.html) · [Acme modeling guide](https://www.cs.cmu.edu/~acme/html/WORKING-%20Modeling%20a%20System%20with%20Acme.html)

Apply text to validate the current scope and update its diagram and executable model. Invalid edits stay in the text with a line and column. If a diagram edit changes the same scope before a text draft is applied, compare the draft with **Current design text**. Text drafts stay open per scope until you apply or discard them, or leave the document. The saved design and downloaded file contain applied edits and diagram positions.

The editor highlights grammar keywords, values, units, strings, and comments while you type. Choose **Suggest** or press **Ctrl+Space** at the cursor. Arrow keys select a suggestion, Enter inserts it, and Escape closes the list. For example, `Target receiver.` suggests the instance’s input ports and `Allocate receiver To Com` suggests `Compute` when that host is declared. A suggestion edits only the local text draft. Apply the text to update the diagram.

Start a new design and apply the following blocks in order. Each block goes in the text (**Text**) of its named view. `//` begins a comment. Double quotes support spaces and escaped quotation marks. Times use `ms`, power uses `W`, and `never` and `none` express absent failure/repair and optional schedule values respectively.

### Library

The `Library` block goes in the text of the **Components** view (*Components as text*).

```text
Library {
  ComponentType Echo {
    Purpose "Answers every pulse it receives";
    Responsibility does "sends each pulse back out";
    Port in Input Pulse;
    Port out Output Pulse;
    On in {
      Outcome { Probability 1; Duration 2 ms; Emit out; }
    }
  }
}
```

`Purpose` and `Responsibility` are optional and come first in a `ComponentType`. `Purpose "…";` states, in one sentence of at most 200 characters, why the type exists. Each `Responsibility knows "…";`, `Responsibility does "…";` or `Responsibility decides "…";` states one obligation of at most 160 characters, up to 12 per type, in the order the card lists them. The simulation does not read either statement, and a type without them prints as before. Collaborators have no statement: the Studio derives them from the connectors.

Event type declarations, such as `Event TimedOut Is Failed;`, come first in the `Library`. A rule for one type starts with `Is T;`, and a send states its type with `Emit o As T;`. A workload's arrival mix and type filters are `Mix T n %;`, `Completion e.o Is T;` and `Observe m At e.o Is T`. [Model kinds of messages with event types](#model-kinds-of-messages-with-event-types) lists them with a worked example.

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

The request takes `2 + 3 + 2 = 7 ms` and meets its deadline. Change the wire delay to `4 ms` in the diagram or the text. The same request now completes at `8 ms` and misses its deadline.

`OnTime 95 %;` inside a workload states the share of requests that must finish within the deadline. Omitted, every request must. The share must be above 0% and at most 100%, and the text preserves an explicitly written 100% target. In the workload form it is **Response measure → On time at least (%)**; the workload card then reads `95% within 1,200 ms`.

### Behavior inside a component

Open either Echo occurrence and apply the following in its text (**Text**). Both occurrences use the shared type. This example adds a state and an optional guarded handler. The `Priority` handler wins when the input has that request class in the declared state. The general handler remains eligible for the `pulse` workload shown above.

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

### Failure, startup, and watchdogs

A component occurrence declares its mean time to failure and its startup time after its waiting capacity. `MeanFailure never;` is the default and is not printed, and neither is `Startup 0 ms;`.

```text
Component worker : Worker {
  Host Server;
  WaitingCapacity 8;
  MeanFailure 20000 ms;
  Startup 1000 ms;
}
```

A watchdog type declares its `Watch` element in the Library. `Method` is `pingEcho` or `heartbeat`, `OnFailure` is `restart` or `report`, and `Output` and `Input` name the ports the watchdog sends and receives on. A heartbeat watchdog has no `Output`.

```text
ComponentType PingEchoWatchdog {
  Port echo Input Echo;
  Port ping Output Ping;
  Watch {
    Method pingEcho;
    Interval 1000 ms;
    Timeout 200 ms;
    OnFailure restart;
    Output ping;
    Input echo;
  }
}
```

A watched component's type declares a Heartbeat routine with `Heartbeat {output};`, after its handlers. The routine sends at the interval of the watchdog that the output is attached to, so it states no interval of its own. A monitoring connector type declares its kind with `Protocol ping-echo;` or `Protocol heartbeat;`, and a monitoring connector is attached like any typed connector:

```text
Connector watch : PingEcho {
  Attachment monitor.ping To watch.watchdog;
  Attachment monitor.echo To watch.report;
  Attachment worker.ping To watch.monitored;
  Attachment worker.echo To watch.answer;
}
```

## Read a design as code

Every element you can select has a **Code** button in its Properties and a *Show {element} as code* entry in its Actions menu. A saved style claim and an applied tactic have one in Styles and tactics. A host with nothing placed on it, and a site or link that carries nothing, has a short Code view that says so, such as `# Nothing is placed on host Spare.` The button opens the Code view in place of the diagram: the element as a code skeleton in Python, TypeScript, Java, or C++. The Code view shows the open design only.

The header names the element, such as *Code for attachment notifications#0*, and has **Language**, **Copy**, **Show in diagram**, and **Back**. Under it, every Code view says the same sentence: "This code is a sketch for reading. It leaves out what handlers compute and everything the simulator assumes (times, probabilities, failures, the network), and it is not a complete program." An input port is one method, which the wiring binds. A handler's body is a comment computed from the design, such as `# works 820 ms, then emits decoded`, followed by its sends. Weighted outcomes are alternatives in that comment, never a random branch; only what every alternative does is code, and the rest stays in its alternative's line. Several handlers of one input are branches of its method, in the order the engine tries them: a guard on state and request class first, the general handler last. In the Echo example above, `on_in` reads `if self.state is EchoState.READY and pulse.request_class == "Priority":` and then `else:`. Processing times, workloads, failure rates, and network links appear only as comments.

The element's own lines carry a bar and the hidden words "selected element starts" and "selected element ends". The code under *Your design* is the design's; a block titled *Framework: {class}* is a class of the small framework the design's code builds on. A name that belongs to another element is a link that moves the Code view there, and **Back** steps back through the links, then returns to the diagram with the element still selected.

Keywords, type names, strings, numbers, comments, and decorators or annotations are colored in each language, at AA contrast in light and dark mode, and printed in the light colors whatever theme is saved. The colors add nothing the text does not say. Beside the code, **Files** lists the code as files: *Your design* has one file per class (each component type, assembly, customized connector type, and inline routing policy) and one for the system's wiring, named as the language names files (`decoder.py`, `decoder.ts`, `Decoder.java`, `decoder.hpp`); *Framework* has one folder per layer of the table below, with one file per class. A file's toggle shows its members (ports, handlers, states, creations, bindings) with their names in the code. Choosing a file or a member opens its code as following a link does, so **Back** steps back from it. The element shown is marked current, and its folder and file are open. On a narrow screen the files sit above the code; on paper they are left out. A style claim's reading and an applied tactic are not files: open them from Styles and tactics.

For example, load **Notification channel** and select the attachment from `publisher.sent` to the connector. Choose **Code**:

1. The focused line is `notifications.publish.attach(publisher.sent)`, in the system's wiring.
2. Follow `notifications`. The connector's code is its creation, `notifications = PublishSubscribe(delay_ms=3).renamed(publisher="publish", subscriber="deliver")`, and every attachment that binds one of its roles.
3. Follow `PublishSubscribe`. *Framework: PublishSubscribe* shows the catalog connector as a class that composes `Distribute("matching")`, `Transfer()`, and `Deliver("reject")`, the elements the connector table lists.
4. Follow `Distribute`. The element class shows how it chooses each item's receivers.
5. Choose **Back** three times to return to the attachment, then set **Language** to C++. The heading stays, and the same line is in focus: `notifications.role("publish").attach(publisher.sent);`. The language stays chosen for the page session.
6. Choose **Show in diagram**. Architecture opens with the attachment selected.

The framework has one class per concept of the Studio, in each language:

| Layer | Classes |
| --- | --- |
| Components and ports | `Component`, `Input`, `Output` |
| Connector elements | `Join`, `Buffer`, `Distribute`, `Transfer`, `Deliver`, `Reply` |
| Connectors | The line modes `Queued`, `BlockingCall`, and `Dispatch`, the catalog connectors `Pipe`, `MessageQueue`, `CompetingQueue`, `PublishSubscribe`, `Broadcast`, `CallReturn`, `AsyncCallReturn`, and `CorrelatedJoin`, and the monitoring connectors `PingEcho` and `Heartbeat`, each composed of element classes |
| Routing | One class per built-in routing policy, and `RoutingPolicy`, the interface an inline policy fills |
| Styles | A base class for each role whose rules restrict what it may send, such as `Filter` or `MicroserviceStore`. Each derives from the shared `SendsOnlyOver` and lists the connector classes it binds its outputs over: `Filter` lists `Queued` and `Pipe`, and `MicroserviceStore` lists none, so it binds no output to a connector |
| Tactics | The watchdogs `PingEchoWatchdog` and `HeartbeatWatchdog`, each with its Watch written out |
| Platform | `Platform`, `Host`, and the named, unwritten `Remote`, `Restart`, and `Clock` |

A customized connector type is a class of your design that composes exactly its own elements with your values.

Declared event types (see [Model kinds of messages with event types](#model-kinds-of-messages-with-event-types)) are types of the code, written with each language's own subtyping. Select an event type's card and choose **Code** to see its declaration.

- **Python** declares a class that inherits from every parent: `class LargeUpload(Upload):`. Parents follow one order for the whole design, so Python can always order a type's ancestors.
- **TypeScript** declares a class that extends its first parent. A further parent is registered with the framework's `alsoIs(Failed, Alert)`, so `instanceof` holds for it too, because a TypeScript class extends only one class.
- **Java** declares an interface that extends every parent. A new event of such a type is `new TimedOut() {}`.
- **C++** declares `struct TimedOut : virtual Failed {};`.

A rule for one type is a branch that tests the type: `if isinstance(upload, LargeUpload):` in Python, `instanceof` in TypeScript and Java, and `dynamic_cast` in C++. The type name links to its declaration. The handler's comment names the type a send states, as in `emits reply as TimedOut`. A correlated join releases an event of the most specific type that every branch is, as the simulator does. Without one such type, it releases an event of the type of the role that delivers, which the attachment of each receiver of a join names, as in `both.complete.attach(catalog.on_publish, event=Large)`. C++ cannot read a struct's parents while the program runs, so each C++ event type also registers its parents, as in `inline const bool FailedDeclared = declare_event<Failed, Reply, Alert>();`; where a design name already is `FailedDeclared`, the registration takes another name. A send that passes the handled item on where it is of the output's type, and sends a new event otherwise, is a type test in every language; in C++ it is an `if`, as in `if (auto* failed = dynamic_cast<const Failed*>(&reply)) done.send(*failed); else done.send(Failed{});`, so a `TimedOut` passes on as a `TimedOut`. In a design that declares event types, names that would clash with a language's own classes, such as `Error` or `Exception`, are renamed as other names are; a design without declarations keeps the names it always had.

A watchdog type is a class that extends `PingEchoWatchdog` or `HeartbeatWatchdog` and passes its Watch's interval, timeout, and on failure, as in `super().__init__(ping=Ping, interval_ms=1000, timeout_ms=200, on_failure="restart")`. Its Watch input is a line of its own, `self.echo: Input[Echo] = self.take_in  # the Watch takes in echo itself`. The framework class writes out the Watch: the round every interval, the judgment of each ping at its timeout, the grace period after a restart, and, for heartbeats, one timer per watched component. A restart is a call on the platform, `self.platform.restart(component)`, which returns the component's startup time; the platform's `Clock` keeps the time. The monitoring connector is created like any connector, `watch = PingEcho()`, and its class composes the elements of the connector table. A watched component's Heartbeat routine is a periodic task begun with the component, `self.send_heartbeats(self.heartbeat, Heartbeat)`, under a comment that names the watchdogs whose interval it sends at. A component's mean time to failure and startup time are a comment on its creation line, such as `# mean time to failure 20,000 ms, startup time 1,000 ms`. The ports and the echo handler that connecting a watchdog added are ordinary ports in the code, since the design does not record which ports a connection created.

A style claim decides base classes. A type whose every occurrence plays one role with a base class extends that class, and its class line says why: `class Database(MicroserviceStore):  # role store in Microservices`. The claim's own Code view lists each role with its base class and each rule, marked "holds in the code" when the base class enforces it, or "checked by the Studio" for topology and placement rules. An applied tactic's Code view shows the wiring before and after it. Each line the tactic added or changed is in focus and marked, as in `alerts_replica = platform.host("Antenna").run(AlertReceiver(), queue=16)  # added by tactic-1`. Lines between components on different hosts say `crosses Antenna to Compute`.

In Python, `Component` also has the members that a written handler uses and a run needs: `work`, `pick`, and `after`, and the life-cycle parameters `mttf_ms` and `startup_ms`. `RoutingPolicy` comes with `Observed`, which is what a policy observes of its receivers. See [Write and run a design](#write-and-run-a-design).

The frameworks are for reading. Each runs and passes connector contract tests, but the Code view's code is a set of fragments, not a complete program. The frameworks need Python 3.11, Java 17, and C++20 or later. The Python platform and checks that run a design need Python 3.12, so `check:architecture-studio-code` requires Python 3.12.

## Write and run a design

The Code view's header has **Write and run in Python**. It turns the open design into a Python tutorial. In that tutorial you write every handler from its Behavior specification, then run the whole system on a simulated clock and compare its results with the simulator's. Only Python is offered. The design is never changed by the code.

The button is offered only for a design the simulator can run (`validateArchitecture(model, { forRun: true })` reports nothing). Otherwise it is disabled, and a visible reason says "Fix the model problems before writing and running it."

**Opening.** The button opens a new tab, *Write and run in Python*, in the Studio's theme. Only the design document travels to the tab. The tab generates everything else itself: it computes the simulator's results in a worker, as the Studio does, and then starts the tutorial. The status line says when it is ready. The tab keeps the design for a reload. Opened directly, the page says "No design was handed over." and links back to the Studio.

**Steps.** There is one step, *Write {Class}*, per component type that has handlers, in the order of the design. Each step opens that type's file. Its instructions list the type's ports (input → method, output → `self.{name}`), its states, and each handler's specification as a checklist. The first step also explains how a handler is written. The last step is *Run the system*. Every step lists the whole program:

- one editable file per component type, named as in the Code view's Files;
- read-only files: `events.py`, `system.py`, the framework, `studio_platform.py`, `studio_checks.py`, the original `design.arch`, `expected_results.json`, and `main.py`. Reopen `design.arch` in the Studio to edit the architecture and regenerate the Python program.

Each handler starts as a stub. The stub keeps its signature, states its specification as a comment, and raises. **Run** runs `main.py`, which is the whole design. The run stops at the first handler that is not written yet and names its file and step: "Decoder.on_decode is not written yet. Write it in decoder.py (step 2)." Any other error stops the run with its traceback.

**Writing a handler.** You replace the `raise` with code that does what the comment says:

- `await self.work(820)`: the processing time, in simulated milliseconds.
- `match self.pick(0.7, 0.3):` with `case 0:` and `case 1:`: a weighted choice among outcomes. A handler with one outcome draws nothing.
- `await self.decoded.send(frame)`: a send on an output. For an output of another event type, send a new event of the same request, such as `Alert.of(frame)`.
- `self.state = DecoderState.BUSY`: a state change.
- `self.after(500, self.on_recheck)`: a timer that delivers to an input. It delivers the event being handled when that event is of the input's type, and otherwise a new event of the input's type for the same request, as the simulator does.
- A guard on the state or the request class, such as `if self.state is DecoderState.READY and frame.request_class == "Priority":`. Several handlers of one input are branches of one method, in the order the engine tries them.
- With event types, `events.py` holds each type as a class that inherits from its parents. A rule for one type tests it: `if isinstance(reply, Failed):` holds for a `Failed` and for a `TimedOut`. A send as a type makes a new event of that type for the same request: `await self.reply.send(TimedOut.of(upload))`. When the handled event may already be of the stated type, the send passes it on in that case: `reply if isinstance(reply, TimedOut) else TimedOut.of(reply)`.

Within an outcome, the order is the engine's: work, then the state change and timers, then the sends in the design's order. For example, in **Interplanetary Relay** the Forwarder's stub says `# Works 0 ms; 80 %: sends on save; 20 %: sends on alert and save.` It is written as:

```python
async def on_forward(self, frame: Frame) -> None:
    await self.work(0)
    match self.pick(0.8, 0.2):
        case 0:
            await self.save.send(frame)
        case 1:
            await self.alert.send(Alert.of(frame))
            await self.save.send(frame)
```

**What the run models.** `studio_platform.py` writes out the platform that the framework only names, on a simulated clock. A whole experiment runs in seconds and repeats for the same seed. The run models:

- the experiment's horizon, runs, and seed;
- workloads with their arrivals and request classes, each arrival's event type drawn from the arrival mix on the same random stream as the simulator, and the completion type;
- one handler at a time per component, the waiting places of `queue=`, and rejections when they are full;
- every framework connector and built-in routing policy, with live and blind telemetry;
- states and timers;
- the host's shared processor slots;
- network latency and transfer time, sized by each message's own event type;
- failures and repairs. A component with a mean time to failure crashes after a random serving time and waits for a restart. A host with a mean time to failure and to repair goes down and comes back up with its components. A watchdog restarts a component through the platform.

A run that reaches its budget of events stops early and compares nothing; the message asks for a shorter horizon or fewer runs in the Studio and says the code is kept.

Some things are not compared, and each one says why:

- A design with an inline routing policy runs with the policy as a stub that raises. Nothing is compared, and the final step passes on the handler checks alone.
- A design that routes by sampled telemetry is not compared, because the run does not model the delayed reports.
- Restarts are shown but not compared, because the simulator does not count restarts separately.
- Output milestones are not measured in the run, so a milestone's event type is not compared either.

**Checks.** **Test My Work** checks each handler of the step exactly against its specification, one row per handler and alternative. A check builds the component alone, sets its state, forces the alternative, delivers one event (of the rule's event type, when it has one), and compares the processing time, sends and their event types, state, and timers. A failed row names the difference, such as "Worked 5 ms; the specification works 0 ms.", "Sent on retry; the specification sends on decoded." or "Sent a Reply on reply; the specification sends a TimedOut." The next step unlocks when the checks pass.

**The comparison.** The final step's instructions hold a table of the simulator's results with each metric's accepted range. These metrics are compared:

- per workload: completed requests, throughput, mean latency, lost requests, and availability;
- per component: admitted events and, where it or its host can fail, availability and crashes.

Values are means over the runs. A metric matches when the Python estimate lies within the simulator's 95 % interval or within 10 % of its mean, whichever is wider. After each Run, the output prints the comparison with the tolerance. **Last run compared with the simulator** shows the same comparison as a table: *Metric*, *Python run*, *Simulator*, *Verdict*, and *Reason*, with the verdicts "matches", "differs", and "not compared" as words. The final step checks every handler again, since a type file stays editable after its step passed, and then passes when the run covered the whole experiment and no metric differs. Each row's reason states the accepted range, such as "Accepted from 72 to 88."

**Stop.** **Stop** interrupts a running handler and names it, such as "Stopped while Receiver.on_receive was running (receiver.py, line 17)." If the run does not end within 2 seconds, the Python runtime restarts.

**Saving.** Your files are saved in the browser per design, under `tutorial-progress-architecture-studio-run-{fingerprint}`. The fingerprint covers what the code depends on: the component types, the event type hierarchy, the instances, connections, connector types, assemblies, style claims, and tactics. Changing the title, hosts, network, workloads, experiment, or layout keeps your work. When the fingerprint changes, the page looks for your most recent earlier tutorial with the same design name. It carries over each file whose component type did not change, and starts the rest from new stubs. The notice **Your earlier work on this design** lists both, and the earlier work stays saved under its earlier fingerprint. `architecture-studio-run-designs` remembers the 20 most recent designs for this purpose. Both keys are on the [cookies and storage page](../cookies.html).

On paper, the page prints the instructions of every step, your files as they are, the last output, and the comparison, in the light palette.

## Check a style

A style claim says that the design follows an architectural style: which components and connectors play which roles, and which rules they obey. The style chip beside the design name in Architecture shows the first saved claim and whether the design conforms: *Style: none declared*, *Style: Pipes and filters, conforms*, or the number of violations. It opens **Styles and tactics** with that claim loaded.

1. Choose a *Style profile*. Under the description, **What the style requires** lists the roles with how many members each needs ("Roles: source (any number), filter (at least 1), sink (any number)."), the connector types allowed between roles, and the topology rules. For pipes and filters, client–server, peer-to-peer, publish–subscribe, and the shared repository, a paragraph states what the style promotes and what it costs, with its source in *Documenting Software Architectures*.
2. Under **Role bindings**, choose **Suggest roles** to read the roles off the connections in the chosen context, or choose the members of each role yourself. Suggest roles is available for the profiles whose roles follow from the topology. Check its result before you save it.
3. Choose **Check style**. Each violation names its rule and offers **Inspect** and **Show in Architecture**, which selects the component or connector so you can change it in place.
4. Choose **Save style claim**.

Once a claim is saved, each member shows its role as a stereotype above its name, such as `«filter»`. The connector types the style allows come first in the **Connector type** field and under **New connectors**, in a group named "Allowed by Pipes and filters", and the matching catalog entries say so. For example, load **Inspection pipeline**, open Styles and tactics, choose **Suggest roles** for Pipes and filters (it assigns `inspect` and `pack` to the filter role), and save: the Style button reads *Style: Pipes and filters, conforms*, and the Connector type field of their connection lists Queued and Pipe first.

A style claim can follow its assigned roles or specify an open or closed scope with explicit members. Its member choices include replicas created by a tactic in that occurrence. Structural style conformance is a separate check from whether a run meets its timing, loss, or energy targets.

## Apply a tactic

A tactic is a design decision that improves a quality attribute. The Studio records three tactics as rewrites that it replays when it elaborates the design, so you can preview, compare, edit, and remove them: *Replicate and distribute* (maintain multiple copies of computations), *Increase waiting capacity* (bound queue sizes), and *Decouple a blocking branch* (introduce concurrency). A quality goal stays with the workload scenario and its measurements; the tactic records only the mechanism.

Start from the element you want to change:

- A selected component's Properties have a **Tactics** fieldset with *Increase waiting capacity…*, and *Replicate and distribute…* when a connection feeds the component. The fieldset also offers *Watch with a watchdog…*, which the next section describes. A blocking call offers *Decouple (introduce concurrency)…*.
- **Actions → Apply tactic** on a component opens the menu *Tactics for {component}*.
- A result finding can offer a tactic, such as *Replicate alerts*.

Each of these opens the tactic form in Styles and tactics with the tactic and its target filled in. Then:

1. Set the tactic's parameters, or choose **Use example parameters**.
2. Choose **Preview tactic**. The preview table lists each edit with its location, the value before, and the value after, for example the waiting capacity of `alerts` from 16 to 32.
3. Choose **Compare tactic** to run the designs before and after on the same workload.
4. Choose **Apply tactic**. The application is saved as an ordered `tacticApplications` record, named `tactic-1`, `tactic-2`, and so on.

An applied tactic shows on the element it changed as a row naming it, such as "tactic tactic-1", which opens it for editing. The element's Properties show the value in effect beside the authored one: "Effective with tactic-1: 32". **Applied tactics** lists every application with **Edit** and **Remove**. If a later edit removes a target or violates a precondition, the editor reports which application failed and keeps the last valid draft. Results for replicas are added onto the component they copy.

The **Tactic catalog** at the top of Styles and tactics lists the performance and availability tactics of *Software Architecture in Practice* under their qualities and categories: control resource demand and manage resources for performance; detect faults, recover from faults, and prevent faults for availability. Each category is a disclosure that names how many tactics it holds. If you came from an element or a finding, opening the catalog opens the category that fits it: *Manage resources* for *Increase waiting capacity…*. Each card gives the approach, what the tactic promotes, what it inhibits, and how the Studio expresses it. A card offers **Use this tactic** for the three recorded tactics, or **Show where to change it** for a tactic that is a property of an element (a host's processing lanes for *Increase resources*, a host's scheduling policy for *Schedule resources*, a workload's priority for *Prioritize events*). The cards *Ping/echo* and *Heartbeat* offer *Add a ping/echo watchdog* and *Add a heartbeat watchdog*, and *Monitor* offers both, because a watchdog is the Studio's monitor; see [Watch components with a watchdog](#watch-components-with-a-watchdog). Any other card says "Not expressible" with the reason, as for *Spare*: hosts are fixed, and the Studio cannot bring a spare host into service.

Changing a connector's type edits the design. Applying *Decouple a blocking branch* to the same connection records the change as a named decision that you can preview, compare, and remove. The replication rewrite copies and redistributes point bindings. It does not apply to an instance that a named connector feeds, except the monitoring connector of a watchdog; to scale such a design, place replicas and attach them to the connector's roles yourself so that its contract is visible. The waiting-capacity tactic can be applied to a component used by a named connector.

Open **Applied tactics** or follow a simulation trace to inspect the scoped request and the concrete edits. Each generated replica or binding links to its application and the record it was copied from. The original definition in the Components view remains openable even when no occurrence uses it.

The concert examples compare two coordination structures on one workload. A call–return desk confirms completed work through correlated replies. A publication desk confirms that a cue was published, and separate measurements establish display and archive completion. Stage cues on time rise from one of three with calls to three of three with publication, and both designs record all six cues. [Concert examples and independent calculations](studio-show-cue-narration.md)

## Watch components with a watchdog

Ping/echo, Heartbeat and Monitor are tactics that detect faults. In the Studio they are one thing: a **watchdog**. A watchdog is a component that watches other components. It restarts a component that it stops trusting. Load **Watched worker · ping/echo and restart** to see one at work: a worker crashes about every 20 s, and a ping/echo watchdog on a second host finds each crash and restarts it. To read how a watchdog works, select it, its Watch, or its monitoring connector and choose **Code** (see [Read a design as code](#read-a-design-as-code)).

### A component's life cycle

Every component has two properties for its life cycle. Both are in the fieldset **Failure and startup** of its Properties in the Availability view.

| Property | Meaning | Default |
| --- | --- | --- |
| Mean time to failure | The component crashes after a serving time drawn from an exponential distribution with this mean. | Never |
| Startup time | How long the component takes from a start until it serves again. | 0 ms |
| Crashes at a set time | Rows of **Crashes at (ms)** and **Restarted after (ms)**: the component crashes then in every run and is restarted that long after, if nothing restarted it sooner; it then serves after its startup time. | None |

A crash at a set time differs from a host's outage: the host stays up, so the other components on it keep serving, and only this component loses its running and waiting jobs and its local state. Use it as a stimulus, such as stopping a primary's program while its machine stays up. The crash happens only if the component is serving or starting at that moment, and it draws no random number, so the component's random crashes keep their times. A watchdog may detect it and restart the component sooner; the set restart then does nothing. The trace records it as *Component crashed* with the detail *A crash at a set time*, Results lists each one, as *Crash of decoder1 from 2,000 ms to 3,000 ms.*, beside the outages, and the exact laws leave it out. Crashes of one component must not overlap. In text a crash is `Crash At 2000 ms For 1000 ms;` in a `Component` block.

A component is always in one of three states, and a warm spare in a fourth (see [Stand by with a warm spare](#stand-by-with-a-warm-spare)).

| State | What the component does | How the state ends |
| --- | --- | --- |
| Serving | It admits and processes inputs. Every component is serving at time 0. | A crash, a restart, or a failure of its host. |
| Failed | It crashed. It rejects every arrival. | A restart by a watchdog, or the repair of its host after a host failure. |
| Starting | It was restarted, or its host was repaired. It rejects every arrival. | Its startup time has passed; it serves again. |
| Standing by | A warm spare off duty. It rejects every arrival, takes no dispatch, is not checked, cannot crash, and draws only its host's power. | A takeover: it starts and serves after its startup time. |

- **A crash** aborts the component's running and waiting jobs, discards its timers and resets its state to the initial state. A host failure does the same to every component on the host. A host goes down by its failure rate or by an outage at a set time; see [Take a host down at a set time](#take-a-host-down-at-a-set-time).
- **Crash times** come from the component's own random stream. The next crash time is drawn when the component begins serving. Adding or changing a watchdog therefore changes no other random draw.
- **Arrivals while down.** A failed or starting component rejects every arrival with the cause *component down*. A blocking call to it fails, as a call to a component on a down host does. A ping is rejected like any other arrival.
- **A component that no watchdog watches** stays failed after a crash. It starts again only when its host fails and is repaired.
- **Host repair.** When a host is repaired, each of its components is starting and serves after its own startup time. With startup time 0 this is the behavior of a design without life cycles.
- **Dispatch.** A dispatch's health report counts a target as eligible when its host is up and the component is serving. With *live* reports a dispatch learns of a crash at once.
- **Readiness.** A workload's structural readiness needs serving components on its path as well as up hosts.
- **Exact laws.** The exact service readiness laws assume independent hosts with exponential failure and repair times. When a component on a workload's path can crash, that workload's exact law reads *Unavailable: exact laws cover host failures only*.

A restart has an effect that depends on the component's state.

| State at the restart | Effect |
| --- | --- |
| Failed | The component is starting. |
| Serving | The component's jobs are aborted and it is starting. This is an **unnecessary restart**. |
| Starting | None. |
| Its host is down | None. |

### Add and connect a watchdog

The build bar of the Availability view has the group **Watchdogs** with two kinds. Each adds a component of a new watchdog type.

| Kind | Ports it comes with | What it does |
| --- | --- | --- |
| Ping/echo watchdog | output `ping`, input `echo` | Pings every watched component each interval and restarts one whose echo does not arrive within the timeout. |
| Heartbeat watchdog | input `heartbeat` | Expects a heartbeat from every watched component and restarts one that stays silent longer than the timeout. |

A watchdog type carries the behavior element **Watch**. Its fieldset **Watch** in the watchdog's Properties holds the watchdog's configuration.

| Parameter | Meaning | Default |
| --- | --- | --- |
| Method | Ping/echo or heartbeat. The kind fixes it. | |
| Interval | The time between pings, or between a component's heartbeats. | 1000 ms |
| Timeout | Ping/echo: how long the watchdog waits for an echo. Heartbeat: how long a component may stay silent. | 200 ms for ping/echo, 2000 ms for heartbeat |
| On failure | *Restart the component*, or *Report only*. | Restart the component |

Interval and timeout must be positive. For ping/echo the timeout must be shorter than the interval, so that at most one ping per component is outstanding. For heartbeat the timeout must be longer than the interval, because otherwise every component would be suspected between two heartbeats. Interval and timeout are stored only in the watchdog's Watch element.

Five ways lead to a watchdog that watches a component. Each connection is one undoable edit.

- **Drag** from a watchdog's port onto a component card in the Availability view. The component is the drop target, not one of its ports.
- **Watched components**, in a selected watchdog's Properties: choose a component under *Component to watch* and choose **Watch**. This is the keyboard and single-pointer way.
- **Watch with a watchdog**, in the **Tactics** fieldset of a selected component's Properties in the Availability view. The field lists the watchdogs that can watch the component, then *New ping/echo watchdog* and *New heartbeat watchdog*. Choose **Watch**. A new watchdog runs on the component's host.
- **Watch with a watchdog…**, in the Architecture view, in a component's **Tactics** fieldset and in its **Actions** menu. It opens the Availability view with the field *Watch with a watchdog* focused. The remedy *Watch with a watchdog…* of a finding about an unwatched crash does the same.
- **The tactic catalog.** The cards Ping/echo and Heartbeat have the buttons *Add a ping/echo watchdog* and *Add a heartbeat watchdog*; the Monitor card has both. With a component selected, the button adds a watchdog of that kind on the component's host and lets it watch the component. With no component selected, it adds a watchdog that watches nothing yet. Either way the Availability view opens with the new watchdog selected.

Connecting a watchdog creates what monitoring needs:

- The watchdog's **monitoring connector**, the first time the watchdog watches a component. A watchdog has one monitoring connector, with any number of watched components. It is a Ping/echo or a Heartbeat connector; see [Connector semantics](#connector-semantics).
- **Ping/echo**: on the watched component's type, an input `ping`, an output `echo`, and a handler that answers a ping with an echo after 0 ms. The handler is an ordinary handler. The ping waits in the component's queue like any request. In the type's Properties the rule for `ping` is listed read-only, with the tag *monitoring* and the note *Managed by its watchdog. Edit it in Availability.*
- **Heartbeat**: on the watched component's type, an output `heartbeat` with the behavior element **Heartbeat routine**. While the component serves, the routine sends a heartbeat when the component begins serving and then every interval of the watchdog. Sending takes no processing time and does not pass through the queue. A heartbeat output that no watchdog is attached to sends nothing.
- **Event sizes**: Ping and Echo, or Heartbeat, get the smallest size, 128 bytes.

Ports belong to the type, so every occurrence of the type has them. An occurrence whose monitoring ports are not attached is not watched. *Stop watching* removes the attachments; the ports and the echo handler stay and can be removed in the Behavior view. Removing a watchdog removes its monitoring connector.

A watchdog is a component like any other. It runs on a host and is down while its host is down. It can have its own mean time to failure and startup time, and another watchdog can watch it. Several watchdogs may watch one component. Each connection uses a free pair of monitoring ports on the component, or creates one. A watchdog watches components of its own scope: the top-level design, or the assembly it is part of. It refuses an assembly occurrence; open the assembly and watch its parts. Watch work takes no processing time: the Watch element sends pings and takes in echoes and heartbeats itself, so these inputs need no handler and never wait in the watchdog's queue.

*Replicate and distribute* accepts a watched component. Every replica gets the same monitoring attachments, so the same watchdogs watch it, and it keeps the mean time to failure and startup time of the component it copies. Each replica crashes on its own random stream. A watchdog cannot be replicated.

### Stand by with a warm spare

A warm spare is a replica that stands by instead of serving (passive redundancy). Add one with **Replicate and distribute**, from the tactic catalog's *Passive redundancy* card or from a component: check **Warm spare** on a replica row. The template must be watched by a watchdog, because the watchdog's suspicion is what makes a spare take over; an authored component cannot be a spare. In text a warm spare is `Replica spare On Spare { Standby true; }` in the tactic.

- **Duty.** Every member of the pool is on duty or off duty. At time 0 the members that are not spares are on duty and serve; the spares are off duty and stand by.
- **Takeover.** When any watchdog suspects a member on duty, the first member in model order that stands by on an up host goes on duty and starts; it serves after its startup time. The watchdogs that watch it allow it that startup time before a missed check counts. The suspected member goes off duty; if it was still serving (a wrong suspicion), it stops at once and its jobs are aborted. If no member stands by, nothing changes and the pool counts one **missed takeover** for that outage. A spare on the same host as the member it stands in for goes down with it, so it cannot take over.
- **Return.** A member off duty that comes back (its host is repaired, or it is restarted) stands by at once; it pays its startup time only when it takes over. The roles stay swapped: nothing switches back.
- **Gap.** The takeover gap runs from the replaced member's last moment of serving to the new member's first. It is measured for each completed takeover that began in the observation window.
- **Dispatch.** A spare standing by is never a dispatch target, whatever the routing telemetry reports.

Results show the spare's band with the state *Standing by* and a *Takeover* mark, a **Warm spares** table (replicas, takeovers, mean takeover gap, missed takeovers), the component as `worker (2 replicas, 1 warm spare)` in the Availability table, and *takeover in N ms* on the component's results row on the diagram. A workload whose requests can reach a spare has no exact readiness law: *Unavailable: exact laws do not cover a warm spare's takeover*. A cold spare, a host that stays off until it is needed, is not expressible; a warm spare with a long startup time comes closest.

### What a watchdog does

In both methods a watchdog trusts every component it watches when it begins serving: at the start of a run, and again after its own restart or the repair of its host. While the watchdog is not serving, it does nothing and forgets what it knew.

**Ping/echo**, with interval P and timeout T:

1. The watchdog starts a round when it begins serving and every P after that. In a round it sends one ping through its connector to every watched component that is not in its grace period.
2. A serving component admits the ping to its queue, and its handler emits the echo, which returns through the connector.
3. The watchdog judges each ping exactly once, T after it sent the ping. If the echo has arrived, the component is trusted. An echo that arrives exactly at T is in time.
4. If the echo has not arrived, the check is missed. A rejected ping does not end the wait early. An echo that arrives after T is ignored.
5. On a missed check the watchdog suspects the component. With *Restart the component* it restarts the component at once. It then sends that component no ping for the component's startup time, its **grace period**. The grace period rules out restart loops.

**Heartbeat**, with interval P and timeout T:

1. Every watched component sends heartbeats as its Heartbeat routine says.
2. The watchdog keeps one timer per watched component. A heartbeat's arrival sets that component's timer to T and marks the component trusted. When the watchdog begins serving, every timer is set to T.
3. When a timer runs out, the watchdog suspects the component. With *Restart the component* it restarts the component at once and sets the timer to the component's startup time plus T.

**Report only.** With *Report only* the watchdog never restarts. It keeps checking in every round and has no grace period. A suspected component is trusted again after its next echo in time or its next heartbeat. A heartbeat timer that runs out is set to T again. A crashed component stays down, and the results say that the failure was detected and not repaired.

**Detection time** is the time from a crash to the watchdog's decision. For a crash on an up host, with no waiting in queues, it lies inside these bounds. *t* is the travel time of one message from sender to receiver through the connector and the network. The Watchdogs table shows the bounds of each watchdog as its *Computed range (ms)*.

| Method | At least | At most |
| --- | --- | --- |
| Ping/echo | T − *t* − the time the component takes to answer | P + T |
| Heartbeat | T + *t* − P | T + *t* |

**No unnecessary restarts** occur for a component with one watchdog, on hosts that do not fail, when the timeout is long enough:

- Ping/echo: T is at least the longest round trip, which is the travel both ways plus the waiting in the component's queue plus the echo's processing time.
- Heartbeat: T is at least P plus the largest difference between two heartbeats' travel times.

**Mean time to repair** of a component is the mean time from going down to serving again. For a crash on an up host it is the detection time plus the startup time. A component that nothing else disturbs therefore has a long-run uptime of its mean time to failure divided by the sum of its mean time to failure, its mean detection time and its startup time. In the example, the worker's mean time to failure is 20,000 ms. A crash is detected within 1,200 ms and the worker starts in 1,000 ms, so its long-run uptime is at least 20,000 / (20,000 + 1,200 + 1,000), about 90%.

### What the results count

| Term | Meaning |
| --- | --- |
| Failure | A crash of a serving component, or a host failure that took a serving component down. |
| Outage | The time from a failure until the component serves again. An outage still open at the end of a run has no repair time. |
| Check | One ping, or one expected heartbeat. For ping/echo a check is sent with each ping and is answered or missed when the ping is judged. For heartbeat, *Checks sent* counts the heartbeats the routine sent, answered checks the heartbeats a serving watchdog took in, and missed checks the timers that ran out. |
| Suspicion | A missed check. It lasts until the component passes a check, the next suspicion, the watchdog stops serving, or the end of the run. |
| Detection | A suspicion of a component that crashed on an up host and whose crash this watchdog has not detected yet. Its detection time runs from the crash to the suspicion. |
| Wrong suspicion | A suspicion of a component that was serving. With *Restart the component* each wrong suspicion is an unnecessary restart. |
| Unnecessary restart | A restart of a serving component. It is not an outage; the serving time it costs is counted on its own. |

A suspicion of a component that is starting, or whose host is down, is neither a detection nor a wrong suspicion. A restart then has no effect.

All counts follow the observation window: a crash, an outage or a check counts when it begins inside the window. Pings, echoes and heartbeats are not workload requests. They never enter a workload's counts, the trace or the execution sequences, and `arrivals = observed + lost + pending` holds as before. They do appear in the network results of the links they cross. A ping occupies its component's queue and lanes, so it counts toward the component's occupancy, while the component's completed services, waiting and processing leave it out. A run in which a component can crash is stochastic.

### The Availability view

Monitoring has a view of its own, so that the Architecture view keeps showing only what the design does.

| View | What it shows of availability |
| --- | --- |
| Architecture | No watchdog, no monitoring connector and no monitoring port (`ping`, `echo`, `heartbeat`). Its build bar offers no watchdog kind. A component offers *Watch with a watchdog…*. |
| Availability | The same diagram at the same positions, plus the watchdogs, their monitoring connectors and lines, the monitoring ports, and the tagged values for mean time to failure, startup time, interval and timeout. A watchdog's card shows `«watchdog»`. The fieldsets *Failure and startup*, *Watch*, *Watched components* and the field *Watch with a watchdog* appear here only. |
| Deployment | Every watchdog on its host, with `«watchdog»` on its card. A watchdog uses its host's lanes and fails with its host, so where it runs is a deployment decision. |
| Behavior | A type's monitoring ports, its echo handler, its Watch element and its Heartbeat routines, because they belong to the type. |
| Text | Everything. Applying text never drops monitoring. |

Availability keeps its focus on availability: the work's connectors are drawn in a quieter gray and its ports without their names and event types (each port's accessible name still says them), while the watchdogs, their monitoring connectors, the lines between them and the ports those lines use keep every label and glow in UCLA Gold to lead the eye there. A port monitoring gave a type, such as a Heartbeat output, keeps its label before anything is attached to it. Moving a component in Architecture or Availability moves it in the other view too. An assembly's Architecture diagram hides its monitoring, and its Availability diagram shows it. Removing a watched component in Architecture also removes its monitoring attachments, and the status says so. Whatever leads to a watchdog, a monitoring connector or a monitoring port opens the Availability view: a finding, a remedy, a problem, or Find. The **Results** overlay shows each component's uptime and repair time, and each watchdog's detections and unnecessary restarts, in the Availability view only.

### Effects modeled on purpose

A watchdog cannot know why a check was missed. Two cases follow from the rules above, and the results report them as unnecessary restarts:

- A ping that reaches a component while it is starting after a host repair can lead to one more restart once the component serves.
- Two watchdogs that both restart the same component can each miss a check because of the other's restart.

### Limits of the model

- **Crash failures only.** A component either serves or is down. Hangs, slow answers and wrong answers are not modeled.
- **Restart is instant and certain.** A restart takes effect at the moment the watchdog decides, and it always succeeds for a component whose host is up.
- **No routing by watchdog belief.** A dispatch keeps its own health reports. It does not ask a watchdog which targets it suspects, except that a spare standing by is never a dispatch target.
- **Simple failure detectors.** A single missed check is a suspicion. There is no count of misses before suspecting, no adaptive timeout and no voting between watchdogs.
- **Free watch work.** The watchdog's own sending and receiving take no processing time.
- **Other recovery tactics stay out.** Spares, moving a component to another host, retry and degradation are not expressible.

## Change a connector's type

Every interaction between components is a connector with a type, roles, and attachments. A connector whose type is all that needs stating is drawn as a line with a stereotype, with its non-default properties as tagged values: `«queued» {delay = 10 ms}`. A selected line names its two roles, source and destination, at its ends. Every typed connector is a `«connector»` box with its roles as ports, even with only two attachments, because it can gain more. A call–return box says `{caller = waits}` or `{caller = continues}`. In the document, a line is a `connections` record (Queued, Blocking call, Dispatch) and a box is a connector instance of a connector type, which Components holds.

**Connector catalog**, in the Architecture build bar's Connectors box, holds:

- **New connectors**, the type that a port-to-port connection gets. It starts as *Queued* and lasts for the page session.
- The eight typed connectors, each with one sentence for its participants: *Pipe*, *Message queue*, *Competing consumers*, *Publish–subscribe*, *Broadcast*, *Synchronous call–return*, *Asynchronous call–return*, and *Join*. Placing one creates its connector type in Components on first use.
- *Ping/echo* and *Heartbeat*, listed as unavailable with the note "Created by connecting a watchdog." A monitoring connector exists only with its watchdog; see [Watch components with a watchdog](#watch-components-with-a-watchdog). The *Connector type* field converts neither to nor from them. Attaching the first port of an event type gives the connector's roles that event type; a type that other connectors share is copied instead of changed.

For example, in a new design with two components, set **New connectors** to *Message queue* and connect the first component's `send` to the second's `receive`. The Studio draws a `«connector»` box `messageQueue1 : MessageQueue` with roles `producer` and `consumer`.

Select a line or a connector box to change its type:

- **Connector type.** One field lists every type in three groups: *Lines* (Queued, Blocking call, Dispatch), *Catalog connectors* (the eight above), and *Types of this design*. With a saved style claim, the types the style allows come first. The sentence under the field says what the chosen type means for the participants, such as "The sender continues without waiting. It does not learn whether the receiver finished." Changing the type converts the record in one undoable edit and keeps the attachments. All the lines from one output convert together, because an output attaches to one connector.
- **What a conversion keeps and refuses.** A line becomes a connector instance with the same id, its output on the input role, each destination on the output role, and its delay. A connector becomes one line per sender and receiver. A type that needs more than the connector has (call–return needs reply attachments, a join two branches) is created with what exists, and Run readiness names what is missing. A conversion is refused when the new type cannot hold the connector, when it would lose subscription filters or dispatch weights, when it would drop reply attachments, or when an applied tactic refers to the connector. A refusal leaves the document unchanged and names the limit: in the Interplanetary Relay, changing the receiver's dispatch connector to Pipe gives "A Pipe connects one writer to one reader. This output has 4 receivers. Choose Broadcast or Publish–subscribe, or remove receivers first." Settings without a counterpart in the new type are dropped. Between Synchronous and Asynchronous call–return only the caller setting changes.
- **Instance overrides.** A connector box's Properties have *Instance overrides* for the settings of its type, such as *Request delay (ms)*, *Reply delay (ms)*, *Reply timeout (ms)*, and *Caller behavior*. A blank field inherits the type's setting. **Customize a copy** copies the type as `{type}Custom`, switches this connector to the copy, and opens it; see [Open and customize a connector type](#open-and-customize-a-connector-type).

A connector has one name everywhere: the catalog's label, which the inspector, the results, and print use too. A call–return connector shows which of its two entries it is, and a customized type shows its base kind's label.

When the ends of a connector run on different hosts, its Properties state the time for one message, for example "This connection crosses Antenna to Compute, 6 ms per Frame."

## Model a reusable connector

Components holds reusable connector types; in the text form they sit in the `Library` block. A named instance on the Architecture canvas has its own typed roles and attachments. One subscription channel can feed several subscribers. Its definition and its elements are inspectable. **Notification channel** includes a wildcard subscriber, an urgent subscriber, and a daily subscriber. Its urgent request reaches the first two.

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

**Museum catalogue · parallel clearances** adds a `correlated-join` connector type to the design's `Library` block, which the Components view shows. A join collects arrivals at its receiving device and releases once it has heard from every distinct branch of the same original request. Select the join to inspect its attachments, request identity and executable elements. The poster arrives after the painting yet finishes both checks first. Changing the join delay changes the observed completion times. [Model and timing checks](../scripts/tests/architecture-studio-examples.test.js)

Two examples show how to build additional mechanisms from inspectable components and connectors.

- **Incremental pipe and complete batch** offers three events at 0, 1, and 2 ms to each alternative. The pipe presents records individually at 2, 3, and 4 ms: each record spends the 2 ms delay in transfer, and transfers overlap. The reusable batch representation exposes the `BatchGate` state machine. It emits a batch only after the second input, with archive at 3 ms. The third input remains in a partial batch. The emitted event marks completion of a group, with its causal parent set to the triggering record. [Executable example and checks](../scripts/tests/architecture-studio-connector-compositions.test.js)
- **Read and write through a repository** exposes `put` and `get` at the boundary of one reused store. A read observes the last completed write, including one from a different workload. Its finite states hold an empty value, A, or B. Open the internal behavior to see each guarded read and write. This model represents one bounded value in memory. [Executable example and checks](../scripts/tests/architecture-studio-connector-compositions.test.js)

**Receipt rendezvous** models a receiver that becomes ready at 6 ms. It acknowledges receipt at 7 ms; the sender continues at 8 ms and the slow archive finishes at 17 ms. Changing the data call to nonblocking allows the sender to continue before receipt. **Plant survey** splits work, groups results by species and admits a subsequent survey only after both reducers finish. A second offer while the survey is active receives an explicit busy outcome. Open the behaviors and connector bindings to change these policies. [Worked simulation oracles](../scripts/tests/architecture-studio-examples.test.js)

For implicit invocation, use the Notification channel and follow an emitted event to the matching handlers. For a callback, use the call–return connector with `Blocking false` and bind the return role to a separate continuation input. A broker is a component that receives submissions and emits work into a dispatch pool or queued consumer channel. A static registry can be represented as a lookup component whose reply reaches a caller’s continuation before it emits a second invocation. These compositions expose their intermediate events in the trace.

### Open and customize a connector type

A connector type is built from elements, each with its own contract (see [Connector elements](#connector-elements)). Open a type to see its elements and change them.

1. In **Components**, select a connector type's **Open** control (named "Open {type} connector"), or **Open connector** in its Properties. The view shows the type's roles at the ends and one card per element between them, in the order the simulator applies them, for example `Distribute · matching`, `Transfer · 3 ms`, and `Deliver · reject` for the Notification channel's `NoticeChannel`. With a Reply element, a second row carries the reply back from the callee's role to the caller's role. A sentence above the diagram states the type's contract.
2. A catalog type says "This is the catalog’s Publish–subscribe. Customize it to change its elements." Choose **Customize** to give the type its own elements; the change applies to every connector of that type. To change only one connector, choose **Customize a copy** in that connector's Properties instead.
3. Add elements from the build bar: **Join**, **Shared buffer**, **Receiver buffer**, and **Reply**. A button that would break a composition rule is disabled, and its description gives the reason. Select an element to change its parameters, such as *Capacity* and *When full* for a buffer, *Distribute to*, *Delay (ms)*, *When the receiver is busy*, *Timeout (ms)*, or *Caller*. A change that breaks a composition rule is refused with the rule, such as "Wait and poll need a buffer to hold the item.", and the field shows the saved value again. Join, the buffers, and Reply can be removed; Distribute, Transfer, and Deliver cannot.
4. **Connector type settings** opens the type's settings, and **Back to Components** returns.

The contract sentence follows every change. The text of this view (**Text**) edits one `ConnectorType` block, with an `Element` declaration per element of a customized type.

## Model the network

A message between components on the same host never touches the network. Between hosts, the Studio adds the time to send the message and its propagation delay. **Network settings**, in the Deployment view, chooses the *Network model*: *Sites*, which a new design uses, or *Explicit links*. In both models whole messages are forwarded: there are no packets, protocol overhead, loss, or congestion control.

### Sites

A site is a group of hosts on one local network, such as an office LAN or a field station on a mobile connection. Deployment draws each site as a `«site»` frame around its devices, with its profile, delay, and bandwidth: `LAN · 0.2 ms · 1000 Mbps`. A host without a site belongs to the site `Local` with the LAN profile, so a new design with several hosts runs without any network input.

1. Choose **Add Site**. Its Properties have *Site ID*, *Profile*, *Delay (ms)*, and *Bandwidth (Mbps)*. A profile fills in both numbers: LAN (0.2 ms, 1000 Mbps), Wi-Fi (2 ms, 100 Mbps), Internet (40 ms, 50 Mbps), Mobile (80 ms, 10 Mbps), or Satellite (600 ms, 2 Mbps). Other numbers read *Custom*.
2. Put a host in the site with the host's *Site* field.
3. Connect two sites by their *Site link* handles, from one site's output to the other's input. A site link starts with the Internet profile and shows `40 ms · 50 Mbps`. Its Properties have *Site link ID*, *From site*, *To site*, *Profile*, *Delay (ms)*, and *Bandwidth (Mbps)*. A site link carries messages in both directions, each direction on its own lane.

Two sites with hosts that exchange messages and no chain of site links between them are a run-readiness problem: "No connection joins site Local to site Site1."

Within a site, a message takes the sending host's outgoing lane for its size in bits divided by the site's bandwidth, then the site's delay. Between sites, it also crosses each site link on the quickest chain for that payload, each with its own lane and delay. Lanes are first in, first out, so a message waits behind earlier messages on the same lane. For example, with a site Field at 5 ms and 1 Mbps, a 1,000-byte event from one Field host to another arrives 8 + 5 = 13 ms after it is sent. Sent across a 40 ms, 1 Mbps site link to a host in another site, it arrives after 8 + 5 + 8 + 40 = 61 ms.

A message's size comes from its event type: a behavior port's *Payload size* (*Signal (128 B)*, *Record (1,024 B)*, *Document (102,400 B)*, *Media (10,485,760 B)*, or *Custom*) and *Bytes*, or the *Event sizes* in Network settings. A blank size uses 1,024 bytes. With event types, a message is sized by its own type, not its port's: a `LargeUpload` on an `Upload` port takes the `LargeUpload` size. A type without a size of its own inherits its parents' size, and *Event sizes* says so in the description of its blank field, such as "Blank: inherits 200,000 B from Upload." Route choice uses the message's size, so a large message may take another route. The time a connection's Properties state for one unloaded message uses the port's type. A connection or connector whose ends run on different hosts states the time for one unloaded message in its Properties, and the Allocation overlay marks such a connector box `{crosses A to B}`.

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

`EventSize` also takes a declared event type that no port carries, such as `EventSize LargeUpload 5000000 B;`.

The simulator chooses a fixed shortest unloaded route using serialization plus propagation for that payload size. A hop starts when its direction can serialize the full frame, then adds propagation. Each later hop starts after the previous hop delivers the frame.

Load **Two-device uplink** to compare these quantities with end-to-end latency. At 1 Mbps a 1,000-byte frame serializes in 8 ms. A frame emitted at 0 ms reaches Core at 13 ms. A second emitted at 1 ms starts serializing at 8 ms and reaches Core at 21 ms. Core’s 4 ms service gives response latencies of 17 and 24 ms. Two delivered frames over 32 ms give 0.5 Mbps, and the lane is busy for half the window.

**Interplanetary Relay** starts at the ground antenna. Each 50,000-byte frame crosses the 100 Mbps Antenna–Compute link in 6 ms and the Compute–Operations link in 5 ms, including 2 and 1 ms of propagation respectively. Adding 820 ms to decode and 10 ms to write puts the first archive completion at 841 ms. The on-site network begins after reception from space.

**Checkout microservices** gives every service host and each of its eight available worker devices a full-duplex 100 Mbps connection to one switch. A 1,000-byte message takes 0.08 ms to serialize and 0.02 ms to propagate on each hop. The modeled switch draws a constant 5 W. Under the venue wiring in **Concert cues**, requests and replies likewise use independently measured physical directions. [Concert experiment](studio-show-cue-narration.md)

In both models, network results report delivered throughput, busy fraction, and mean transfer time inside the observation window. The model treats network lanes as lossless buffers in front of the component's finite admission queue, without packet framing, transport retransmission, or a random link failure process.

**A link's outage at a set time.** A device link or a site link may list outages at a set time, in its Properties under **Outages** (**Add outage at a set time**, with **Starts at (ms)** and **Lasts (ms)**), or in text as `Outage At 20 ms For 30 ms;` in its `Link` or `SiteLink` block. While it is down, a message that reaches the link waits in the link's queue, as it does while its sending device is down, and crosses once the link is back; a message already crossing finishes its hop. The network never loses a message itself: what the wait costs follows from the connection's own rules, so a call may time out, a deadline may be missed, and a receiver whose queue is full when the backlog arrives refuses the excess. Outages of one link must not overlap. Results lists each one under *Where the time goes*, as *Outage of link wire from 20 ms to 50 ms*.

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

**Keep only the newest item.** A consumer that needs only the current reading, such as a controller that acts on the latest sensor value, should never work through a backlog. Give its connector a shared Buffer of capacity 1 that drops the oldest item, with Deliver polling: each new item replaces the one waiting, so whenever the consumer is ready it takes the newest item. In text, inside a `ConnectorType` of protocol `message-queue`: `Element buffer shared { Capacity 1; WhenFull drop-oldest; }`, `Element distribute { To one-ready; }`, `Element transfer { Delay 0 ms; }` and `Element deliver { WhenBusy poll; Retry 1 ms; }`. A replaced item is not delivered: the connector counts it under **Dropped** (with items dropped because a buffer was full or a receiver refused them), and the trace records *Connector rejected* for it.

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
| Join | The sender continues at emission; the delay is transfer latency. | One set of received branches per original request. | The one receiver, once per original request. | Releases in completion order. | A set still incomplete at the timeout is dropped with trace event Join timed out; a release its receiver cannot admit is dropped. | A receiver host failure forgets the sets it held. | Each request is released once, when every branch has arrived; an incomplete set is dropped after 1,000 ms. Once every branch has arrived, the receiver gets one item for the request. Each branch arrives without delay. A receiver that cannot admit the item drops it. The sender continues at once. | Hohpe and Woolf 2003, Aggregator |
| Call–return | A blocking caller waits for the matched reply; a nonblocking caller continues. | None. | The callee, and the matched reply only to its caller. | One outstanding call per blocking caller. | Every request ends once: reply delivered, failure, or timeout. | A failure or timeout stops a blocking caller’s handler with status failed; a nonblocking caller gets no continuation. | Each request goes to the callee. The request arrives without delay. A callee that cannot admit the request fails the call. Each request must be answered within 1,000 ms; the matched reply returns only to its caller. The caller waits for the reply. | Birrell and Nelson 1984, Implementing Remote Procedure Calls |
| Ping/echo | The watchdog continues at once after sending each ping; each watched component answers on its own. | None; a ping waits in the watched component’s queue like any request. | Every watched component gets each ping; each echo returns only to the watchdog. | Transfers overlap; a constant delay keeps the sending order. | A component that cannot admit the ping drops it; the watchdog is not told and judges the ping at its timeout. | An echo later than the watchdog’s timeout counts as a missed check, and the watchdog suspects the component. | The watchdog continues without waiting. Each watched component answers on its own, and an answer that is later than the watchdog’s timeout counts as missed. | Bass, Clements and Kazman, Software Architecture in Practice, availability tactics; Felber, Défago, Guerraoui and Oser 1999, Failure detectors as first class objects |
| Heartbeat | Each watched component sends at its Heartbeat routine’s interval and continues at once. | None; the watchdog’s Watch element takes in heartbeats without a queue. | The one watchdog. | Transfers overlap; a constant delay keeps the sending order. | The watchdog takes in every heartbeat that reaches it; one that does not arrive in time lets its timer run out. | A component silent for longer than the timeout is suspected. Nothing returns to the sender. | Each watched component sends on its own, and the watchdog does not answer. | Bass, Clements and Kazman, Software Architecture in Practice, availability tactics; Felber, Défago, Guerraoui and Oser 1999, Failure detectors as first class objects |

The simulated measurements per named connector occurrence count deliveries (items a receiving attachment admitted; for call–return, requests and matched replies) and drops (items lost when full, refused by the receiver, timed out, or unavailable). The buffered kinds also report time in the connector, from offer to delivery.

## Interpret a result

Results answers three questions in order: did the design meet each response measure, what limits it, and what could change. Evidence comes before interpretation, so you can form your own diagnosis before you read the Studio's.

1. **Workload outcomes.** One card per workload, described under [Read the result summary](#read-the-result-summary), with **View execution** for a recorded sample. With two or more versions, **Compare with** below the cards adds another version's numbers to each card.
2. **Run checks**, when the run has notes about subscriptions or unobserved outputs.
3. **Where the time goes.** A request's latency is waiting, processing, time blocked in calls, time in connectors, and time on the network. The table *Components and connectors* gives each element's completed services, mean waiting, mean processing, mean time blocked in calls, and requests rejected or lost, with the longest waits first. Waiting runs from admission to the start of processing. A caller is blocked while it waits for a reply or for a connector to accept its item. *Network link transfer* gives each link direction's delivered frames and mean transfer time, and *Host utilization* each host's busy share, its availability in this run, and its long-run availability.
4. **Queue depth over time**, when the design has a waiting place: a component with waiting places, or a connector with a buffer. The table *Waiting places* gives each place's number of places, its deepest point and when it first got there, and when it first lost an item for want of room (a component refusing an arrival with its queue full, or a connector dropping an item, a replaced one included). Its last column is a strip of the depth in fifty equal steps over the observation window, from the first run only; the numbers it draws are listed under *Depth in each step*. Fullest places come first. The section's id for a mission is `queue-depth`.
5. **Availability**, when a component can fail or the design has a watchdog. The table *Availability* gives each component that can fail its uptime, failures, mean time to repair and its parts (to detect, to start, waiting for the host), unnecessary restarts and the watchdogs that watch it; replicas are added onto the component they copy. *Watchdogs* gives each watchdog and watched component the failures detected, the detection time against the range computed from the design, checks sent and missed, wrong suspicions, and failures still undetected at the end. *Availability over time, first run* draws one band per component and watchdog with four states that differ by pattern as well as by color (serving, failed and not yet detected, starting, host down) and marks each restart and unnecessary restart; the table *Availability intervals, first run* lists the same intervals, and a band keeps its first 60 intervals and says how many it leaves out. An arrival at a component that has crashed or is starting is rejected as *component down*, and the exact service laws read *Unavailable: exact laws cover host failures only* for a design whose components can crash.
6. **Risks and nonrisks**, the findings computed from the run. Each finding names the element, gives the numbers, explains the mechanism in a second sentence, and offers **Show on diagram** and, where one applies, a tactic or the property to change.
7. **Test sensitivity** and **Limits of the evidence**.
8. **Execution sequences**, then **All measurements**, a closed disclosure with every measurement table, and **View first replication trace**.

With event types, **All measurements** adds *Workload results by event type*, *Observed latency by event type* and *Requests not completed by the completion type*, and *Exact handler durations* gets an *Event type* column for rules that have one. The trace names a message's type where it differs from its port's: *Arrival* reads "Workload uploads, as LargeUpload", an output reads "Event emitted as TimedOut", and a network hop starts with the message's type and its size in bytes.

Times use milliseconds, power uses watts, energy uses joules, and workload rates use requests per second. Each up host has finite lanes. An instance retains its logical execution place during a blocking call and releases its lane between local tasks. A blocking call’s settlement returns over the same delay as its request. When a blocking call fails or times out, the caller’s handler stops there: it emits nothing further, its invocation ends with status `failed`, and the trace event **Call failed** names the caller. A matched call–return reply resumes its caller as a continuation: it needs no waiting place and runs before arrivals already queued at that caller. Queued, dispatched, broadcast, publish–subscribe and join connections release the source at emission; their delay is transfer latency. Dispatch selects at most one destination and makes one attempt. The default load-balancer template uses an ideal live observation. A sampled policy can observe old values. Check the trace for a lost or late handoff.

A handler’s exact minimum, maximum, mean, range and population standard deviation come from its declared weighted alternatives. End-to-end minima, maxima, standard deviation and 95th percentile summarize observed completions. The model records censored requests separately. Deadline success divides timely qualifying requests by eligible offered requests across all replications. Approximate intervals use replications as the sampling unit where supported. A stochastic sweep leaves a tail target unresolved when it has only an observed percentile. A passing cell describes a tested condition and does not establish a continuous capacity bound.

### Time, ties, and estimates

- **Whole nanoseconds.** The simulator counts time in whole nanoseconds. Each authored duration and each random draw is rounded to a nanosecond once, where it enters, so sums of durations are exact and a request that finishes exactly at its deadline is on time. The horizon is at most 8,000,000,000 ms.
- **Ties.** Events at the same time run in this order:
  1. host failures and repairs (outages at a set time included), component crashes, and the end of a component's startup;
  2. service finishes;
  3. call settlements and routing feedback;
  4. deliveries and arrivals, a ping/echo watchdog's rounds, and the sending of heartbeats;
  5. the lane choice of a host that schedules by fixed priority or earliest deadline first;
  6. timeouts, the judging of a ping, and the expiry of a heartbeat timer.

  A job that finishes therefore frees its waiting place before an arrival at the same time is admitted, and an echo that arrives exactly at the timeout is in time.
- **A hand-off precedes the next start.** A job that finishes and hands its output on without delay offers it to the receiver at once, before any waiting job starts on the processor lane that the finish released. The lane then takes the job its host's scheduling policy ranks first: the oldest under first come, first served; otherwise a resuming reply, then a ping, then the highest priority or the earliest deadline, then the oldest (see [Schedule a host's lanes](#schedule-a-hosts-lanes)). A router that shares lanes with its replicas therefore behaves as one central queue. A positive delay keeps the sender released at emission: the item travels while the sender works on.
- **Observation window.** A workload counts a request that arrived inside the window. Per-component counts and durations (`admitted`, `waiting`, `execution`, `occupied`, `blocked`, rejections and aborts) and per-connector deliveries, drops and transit times count a job or item by the same rule, so they reconcile with the workload. Utilization and occupancy cover the time inside the window. A crash, an outage or a watchdog's check counts when it begins inside the window, and uptime is the share of the window in which a component served.
- **Exact and estimated.** `result.stochastic` is true when any replication drew a random number. Without draws every replication repeats the first one, and every estimate is exact (`low` equals `high`). With draws, a share that every replication observed as 100% gets the one-sided 95% bound `0.05^(1/n)` to 100% over `n` replications, and a share of 0% the bound 0% to `1 − 0.05^(1/n)`.
- **Random streams.** Each host, component, routing policy and workload in each replication draws from its own `xoshiro128**` generator, whose 128-bit state is the MurmurHash3 of the seed, the replication and the element. A component's crash times come from a stream of their own, so adding a watchdog changes no other draw.
- **Where requests end.** Every arrival inside the window ends as completed (`observed`), lost (`lost`: rejected, dropped by a connector, aborted, failed, or consumed without reaching the completion output), or still in the system at the horizon (`pending`), so `arrivals = observed + lost + pending`. Pings, echoes and heartbeats are monitoring messages, not requests, and never enter these counts. Each component also reports `waitingAtEnd`, its queue at the horizon; `blocked`, the part of each job's occupied time that was not processing; and `blockedBy`, what held it: the callee of a blocking call or the connector of a blocked write.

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

Use **Menu → Compare versions** for versions of the architecture. The comparison lines up workloads by name and output milestones by id, and a workload or milestone that a version lacks reads *Not in this version*. A publication acceptance output and a completed-work confirmation use different observation names because they establish different facts. In **View first replication trace**, use **Original request** to follow a single offer and **Offers and milestones only** to show its measured events. Trace filters leave the full-run tables unchanged.

Each workload's outcome card lists its output milestones with their on-time counts, or *Not applicable* for a milestone whose request classes exclude the workload. An arrival is deadline-eligible once the run includes its full deadline window. The tables under **All measurements** give each milestone's full counts and latency distribution, and, for a milestone that observes one event type, that type.

### Read the result summary

The summary's rules hold for any arrival pattern; [`result-findings.mjs`](../js/architecture-studio/result-findings.mjs) computes them and its [tests](../scripts/tests/architecture-studio-findings.test.js) pin each one on a model small enough to check by hand. A number the run did not measure reads *Unavailable*.

**The outcome card** gives one of five verdicts: *Deadline met*, *Deadline missed*, *No miss observed*, *Undecided*, or *No verdict* when no request arrived or none had its full deadline window. Below the headline come the observed completions, the latency line, the on-time count among eligible requests, completed against offered throughput, and failed output checks. The headline depends on whether the run drew random numbers:

- A run without randomness is exact and states counts, such as "All 8 requests finished within 1,000 ms." A miss reads "{late} of {eligible} requests missed the {deadline} deadline ({share} on time)." With a target below 100%, the headline reads "{on time} of {eligible} requests finished within {deadline} ({share}, target {target})."
- A run with randomness states the share with its 95% confidence interval over runs. Without one it says why: a single run is too few ("22.5% of 80 requests finished within 1,200 ms (1 run, too few for a confidence interval).") and runs that all gave the same share leave no variation to estimate from ("22.5% of 640 requests finished within 1,200 ms, the same share in each of 8 runs."). The verdict is *Deadline met* when the whole interval reaches the target, *Deadline missed* when it lies below the target or a request missed a 100% target, and *Undecided* otherwise. The length of a run is never evidence.
- A run with randomness, a 100% target, and no miss is *No miss observed*: "All 640 requests finished within 1,200 ms in 8 runs." The observation is certain. With every run at 100%, the tightest distribution-free lower bound on the mean on-time share is `0.05^(1/n)`, so the card adds "With randomness in the design, 8 runs bound the miss rate below about 31% at 95% confidence."
- An undecided target below 100% with no miss names the runs that would settle it, `ceil(ln 0.05 / ln target)` (59 for 95%), with a **Set runs to 59** button, or says that it exceeds the 200 runs an experiment allows.

The latency line reads "Mean 841 ms · 95% within 841 ms · worst 841 ms · deadline 1,200 ms" and leaves out the 95% value below 20 completed requests. **Longest gap between completions** gives the longest time between two successive completions inside the observation window, the worst over the runs, and when it began ("40 ms, from 41 ms"), or *Fewer than two completions*; each output milestone gives its own, counting each request's first observation. Latency cannot show such a gap, because a request that is turned away has no latency: a design whose updates stop for a while can meet every deadline it records. It answers a response measure such as "no gap between updates exceeds 200 ms". Requests still in the system at the end are counted in the headline.

A workload whose arrival mix has two or more event types adds the table *By event type*: one row per arriving type with its arrivals, on time ("174 of 218 (80%)"), mean latency, 95% within (*Too few to tell* below 20 completions), and worst. Use it to see whether one kind of request fares worse than the average suggests. A workload with a completion type adds a line for the requests that never completed because they only sent other types, such as "Not completed: 55 requests sent TimedOut but never a Stored at gateway.done." See [Model kinds of messages with event types](#model-kinds-of-messages-with-event-types).

**Findings** use the vocabulary of the Architecture Tradeoff Analysis Method. They are listed in this order:

- **Risk**: a decision with an observed harmful consequence under the tested workload. A missed target; an overload, where offered load (arrival rate times mean holding time, per lane for a host) reaches capacity, with the queue left at the end; lost requests by cause; downtime; unrouted dispatches and unreachable outputs. A full waiting queue and a connector that drops items also name the tradeoff point: "a larger waiting capacity loses fewer requests and makes the admitted ones wait longer."
- **Longest wait**, a risk while any workload misses its target and a sensitivity point otherwise. It names the element where requests wait longest and the cause: "Requests wait 71.6 ms on average at alerts before processing starts." While that component spends more of each request blocked in calls than processing, the finding follows the blocked time to the callee that held it, up to eight calls, and targets the last one. Otherwise it says how the component's holding time splits between processing and time blocked in its calls, and names each callee with its share. Its remedy is the replication tactic for that component, such as **Replicate alerts**.
- **Sensitivity point**: when nothing is overloaded, the one component, host, or link with the largest occupancy or utilization `u`, which saturates when arrivals grow by `1/u`: "Compute has the least headroom: it saturates when arrivals grow by a factor of 1.40." Its remedy opens the property that sets it, such as **Set processing lanes on Compute**. No utilization threshold decides a risk.
- **Nonrisk**: a met target, stated with what it was tested under: the runs, the simulated time, the rate, the empty start, and the requests left in the system. With randomness and no miss, it states the observation with its bound and the advice to add runs or state a share. A nonrisk is withheld while requests of that workload are still in the system.
- **Availability findings**, when a component can fail. A crash that no watchdog repaired is a risk, with the remedy *Watch with a watchdog…* or, for a watchdog that only reports, *Set On failure of {watchdog}*: "worker crashed and stayed down, because no watchdog watches it." A repaired component is a sensitivity point whose time to repair depends on the watchdog's interval and timeout: "worker takes 1,701 ms to repair: 701 ms to detect and 1,000 ms to start. Detection depends on monitor's interval and timeout." A watchdog that restarted a serving component is a risk with the remedy *Set the timeout of {watchdog}*. Monitoring that uses at least 10% of a component's time or of a link is a tradeoff point: a longer interval lowers the load and lengthens the time to repair. A watchdog that detected every failure inside its computed range and repaired it is a nonrisk: "monitor detected all 3 failures of worker within 1,034 ms." Arrivals rejected because a component had crashed or was starting are a risk of their own. The quoted findings come from a run of **Watched worker · ping/echo and restart**.
- **Event type risks**: a workload that meets its target overall while one of its arriving event types misses it gets a risk naming that type: "LargeUpload requests miss the 1,000 ms deadline: 80% on time, while the workload meets its target overall." A type misses by the same evidence as a whole workload: the upper end of its on-time interval lies below the target. A few requests of a type, of which some were late, raise no risk while the interval still reaches the target.
- **Note**: for example, that each workload sends a single request, so nothing competes for a component; give the workload a rate to see waiting.

**Compare with**, below the outcome cards when the design has two or more versions, chooses another version; it starts at the version the open one was made from, else at *No other version*. Each outcome card then adds *Compared with {name}*: on-time share, mean latency, 95% within, and completed throughput, in that version and in this one, such as "Mean latency: 841 ms in main, 421 ms in this version". The other version's numbers come from a run under the open version's run settings, so the two are compared fairly. When no such run is kept, the status says so and **Run {name} with these settings** makes it. The choice is kept per version for the page session, follows a rename, and falls back to *No other version* when that version is deleted. It does not print; the numbers on the cards do. For every measure and every version at once, use [Compare versions](#compare-versions).

**Test sensitivity** reruns a copy of the design whose periodic and stochastic workloads arrive 20% more often, without changing the document, and lists each outcome next to the tested one under **With 20% more arrivals**. The comparison clears with the results.

**Limits of the evidence** closes the summary: the estimates are only as good as the modeled assumptions, a passing run describes the tested workload only, and the measurements cover the simulated time from an empty start, so they are not long-run averages.

For example, in **Interplanetary Relay**, run the design. The outcome reads *No miss observed*, and the findings name alerts as the place with the longest wait and Compute as the host with the least headroom. Choose **Menu → New version from this one** and name it `three lanes`. Choose **Set processing lanes on Compute**: Deployment opens with *Processing lanes* focused. Change 4 to 3 and run again. The outcome now reads *Deadline missed* with 22.5% on time; **Compare with** starts at main, whose run is kept, and *Compared with main* shows the on-time share fall from 100% in main to 23% in this version and the mean latency rise from 841 ms to 1,739.6 ms. The longest wait moves to decoder4 and becomes a risk.

In **Results → Execution sequences**, choose an original request and replication, or move between retained executions with **Previous** and **Next**. The sequence starts at the workload arrival and groups component lifelines by their deployed device. Each arrow names its connector when available and shows elapsed time from the arrival to the receiving handoff. An arrow is labeled with the message's own event type, such as `TimedOut` on a `Reply` port. A leg time measures from the component’s send to that handoff and can include waiting, connector delay, and physical transport. Outputs without a receiver appear on the emitting lifeline. Admission and processing details remain in the event trace. The **Message timeline** shows the same events and can open the editable attachment. **Back to request** returns to the exact message you opened. Printing includes the text timeline.

The simulator retains at most 128 executions overall from the first eight replications, with up to eight early arrivals per workload per replication, and at most 64 messages per execution. A result indicates when it has omitted executions or messages. A different sample can show a different probabilistic outcome. Only the full-run tables aggregate experiment results.

Availability and time to failure or repair can describe a host or a service’s structural readiness. Structural readiness asks whether a path is available through up hosts and serving components. A ready path can still lose a request to admission, routing, its deadline, or a functional assertion. Instances on a host share its failure process, and a component with a mean time to failure also crashes on its own. The finite exact service analysis covers up to six faultable hosts with independent exponential clocks per physical host, and no component crashes. Simulated mission reliability counts runs without a readiness loss, simulated time to first failure is restricted to the horizon, and observed mean repair time includes completed outages with separate censoring counts. Run energy includes warm-up and drain. Observation-window energy covers the same time interval as measured utilization. Every declared up host draws its idle power, including a pre-provisioned host with no replica yet.

The model uses bounded open workloads, fixed allocations, locally guarded state, and explicit emitted events. Service demands, power, and availability assumptions come from the authored model. Autoscaling is outside the simulator’s supported semantics. Model results give formative feedback under supplied assumptions. The research basis, independent oracles, and limits of the evidence are recorded in the [implementation crosswalk](superpowers/specs/2026-11-28-architecture-studio-evidence.md).

## Keep versions of a design

A version is a name, a complete design, and optionally a one-line note and the name of the version it was made from. Every version has its own components, event types, hosts, workloads, run settings, style claims, applied tactics, architecture review and diagram positions. The text views always describe the open version. A design starts with one version, *main*, and looks as it always did.

**Make the first branch.** Choose **Menu → New version from this one**. Give a name of 1 to 40 letters, digits, spaces, hyphens, underscores and periods, unique within the project, and optionally a note of at most 200 characters, such as "three workers behind a balancer". The copy records where it came from and opens. A project holds at most 12 versions.

**The Version control.** With two or more versions, **Version: {name}** appears after the design name and opens the version panel:

- **Versions** lists every version as a radio button, described by the version it was made from and its note. Choosing one opens it. Pending Properties edits land in the version they were made in, and unapplied text asks before it is discarded.
- **New version from this one** copies the open version, as under Project. **Rename** changes its name, and the versions made from it follow. **Edit note** changes the note.
- **Delete** asks first, names the version, and points to **Menu → Download this version** for a copy. The last version cannot be deleted. Versions made from a deleted one lose their *from*. With one version left, the Version control goes away.
- **Example to add** and **Add example as version** add an example design as a version, so that an example can be compared with your own design. **Menu → Add example as version** does the same.
- **Compare versions** opens the comparison.

Each version keeps its own undo history and its latest run for the page session. A version whose design has not changed since its last run shows that run again when it is opened. **New design**, **Load example** and **Open DSL design** replace the whole project and, with more than one version, ask first and say how many versions they replace.

**Saving and file formats.** The studio saves the applied DSL after each design edit, version change, or change to the project’s assistant setting. **Download DSL** writes a UTF-8 `.arch` file. A standalone design starts with `System` and includes its library, deployment, workloads, experiment, and saved diagram layout. The plain design opens as version `main`. **Model DSL** edits the complete open version.

A project with named versions, notes, or an explicit assistant setting uses a `Project` block. `Open` names its selected version. Each `Version` contains one full `System` and can record its originating version with `From` and a note with `Note`. For example, this file opens a blank project with assistant chat enabled.

```text
Project {
  Open "main";
  Assistant true;
  Version "main" {
    System "Checkout" {
      Library {}
      Deployment {}
      Workloads {
        Experiment {
          Horizon 10000 ms;
          Replications 8;
          Seed 17;
        }
      }
    }
  }
}
```

**Open DSL design** accepts both forms and migrates older JSON designs and projects. Formatted DSL files may use up to 8 MB. The decoded design limit is 512 KB per version and the decoded project limit is 2 MB. An invalid import leaves the existing project open. For a project with multiple versions, **Download this version** exports the selected design as a standalone `System`.

### Optimize a version in assistant chat

In **Menu → Project**, select **Enable AI assistant for this project**. The **ThinkMate** robot appears above the bottom-right canvas toolbar. It opens a chat window where you can ask a question and keep working on the canvas while you wait for a reply. The setting applies to all versions and travels in the project file. New projects start with the assistant off. Development and test builds enable it for the starter relay project the first time the studio opens.

ThinkMate works like a teaching assistant. Describe what you want in your own words. It can translate that into Studio settings, suggest alternatives and check your reasoning. If the best choice depends on a missing detail, expect a question about the consequence that matters to you. You can also ask for one hint or a simpler example. Try “I think a fifth decoder would protect us if Compute failed. Give me one thing to check in Deployment.”

Once you have a hypothesis or a decision rule, ask ThinkMate to run the experiment. Check whether the measure actually answers your question. A surviving path can still deliver a frame too late. In Requirements, **Draft with assistant** starts with one story and a linked quality attribute scenario. Check the proposed target against what the person using the system needs to do next.

Choose **ThinkMate options** from **Menu → Project**, or the **ThinkMate options** gear in the chat header. For hosted help without pasting an API key, choose **Free via OpenRouter** and select **Sign in with OpenRouter**. Approve access in the new tab. You need an OpenRouter account. No credit purchase is required. The [free router](https://openrouter.ai/docs/guides/routing/routers/free-router) picks a compatible free model for each request. Tool rounds, history summaries and read-aloud summaries can each use some of your request allowance. If no model is available, try again later. Studio never switches to a paid model in this mode.

[Signing in](https://openrouter.ai/docs/guides/overview/auth/oauth) authorizes a key on your OpenRouter account. Studio suggests a one-hour expiry and keeps its copy only in memory. **Disconnect**, switching providers or reloading clears this copy. You can revoke the key in [OpenRouter key settings](https://openrouter.ai/settings/keys). Studio remembers the Free choice and keeps its chats separate from those for a manually entered OpenRouter key.

To use your own API key, choose OpenAI, Anthropic or OpenRouter and enter the corresponding key. OpenRouter forwards requests to a model provider. Its model list is filtered for tool support. OpenRouter defaults to Kimi K2.7 Code. GLM 5.3 is also in the initial list. For a custom model, use the full ID such as `moonshotai/kimi-k2.7-code`. Studio uses OpenRouter’s reported request cost when available. **Load available models** lists the IDs your account can access. Choose a model that supports tool calls, or select **Enter a custom model ID**. **Done** returns you to the control that opened the options. Use **Send message** in the chat window when you are ready to ask a question.

**Reasoning effort** applies to chat questions, including their tool calls. **Provider default** leaves the setting to the model. For supported models, try Low for quick lookups and Medium or High for a design tradeoff. Higher effort can take longer and cost more. On supported Claude models, Low through Max enable adaptive thinking. Sonnet 5.5 also offers **Only between tools** to skip thinking before the first response. Some models, including GPT-4.1 mini, have no selectable levels. Changing models resets the choice to the provider default. Studio remembers the latest choice with the selected model. Speech and history summaries use the provider defaults. See [OpenAI reasoning](https://developers.openai.com/api/docs/guides/reasoning), [Claude effort](https://platform.claude.com/docs/en/build-with-claude/effort) and [Claude thinking](https://platform.claude.com/docs/en/build-with-claude/thinking).

The default key option keeps your key in this tab’s memory. You can lock it at any time in **Options**. To keep it across visits, choose encrypted storage and supply a unique passphrase of at least 16 characters. The browser stores an authenticated, encrypted record in IndexedDB. When you next open chat, the studio restores your selected provider and model. If you saved the key, enter its passphrase to unlock it. While the key is in use, the page and browser must be trusted. **Forget saved key** removes the encrypted record.

Send a goal such as “Can we reduce checkout latency while keeping the arrival rate and deadline fixed?” The selected provider receives a language overview, a snapshot of the current version, recent chat messages and your question. It can request more of the DSL, the full grammar and simulation evidence as needed. Paid model usage is billed to the provider account. The assistant can inspect individual traces and definition nodes and run edited DSL in a separate worker.

Ask the assistant to compare several options together. For example, “Compare the current uplink with 2 and 4 Mbps. Which is the lowest bandwidth that meets a 15 ms mean?” Studio can test up to eight alternatives in one tool call with the same seed, horizon and replication count. It runs at most two alternatives at once. Each alternative starts from the same baseline. A failed edit leaves the other trials available. A change to the workload or quality targets disqualifies that trial from the ranking. Check the measured tradeoffs against your own priorities before choosing a draft.

For sensitivity questions, ask what happens with 20% more arrivals. Studio changes the intervals of recurring workloads and keeps one-time events fixed. It can also identify bottlenecks and test which single host or component outages break a reachable workload path. Structural checks establish dependencies. Outage frequency and recovery time require failure and repair assumptions.

Activity chats for the same provider share up to eight completed runs in memory. A matching design, observation deadlines and experiment settings let Studio reuse the measurements and recheck numeric targets. Up to four recent alternatives from the exact current baseline appear as summaries in the request, with full results available on demand. Clearing or deleting a chat clears this shared cache. Reloading the page discards it too.

Open **Simulation evidence** under a proposal to see which metrics got better or worse. Each row shows the baseline, the proposed value and the size of the change. Studio uses the same uncertainty rules as **Compare versions**. Overlapping or missing run-to-run ranges go under **Uncertain**. If the offered load changes, Studio judges only resource counts because requests can compete for shared resources. Changing an output milestone or deadline affects only the measurements that depend on it. For example, removing a milestone leaves the workload's mean latency comparable. Missing measurements stay under **Not compared**. When a run is missing or the experiment settings differ, **Run comparison** uses the baseline settings locally, without calling the provider or changing your design. These measurements cover the full proposal.

Ask in ordinary language. Studio includes common design rules in each conversation and loads detailed guides when the task needs them. For example, “Review these user stories against INVEST” brings in the SE Book’s worked examples of overlapping stories and acceptance criteria. Naming a diagram type, such as a sequence diagram, lets Studio send just the relevant sections of the ArchUML reference and the shared notation rules. A request with no clear type or an explicit `/archuml` request can load the entire manual and increase input costs.

You can also name a guide directly, for example `/requirements/stories`, `$tactics/availability` or `/archuml`. A specific topic includes the parent guide. The assistant can request up to four topics together, alongside independent project lookups. A continuation keeps the material already supplied. A new question starts with the current project and selects its own guides.

ThinkMate lists the first three edits above the simulation evidence. Expand the remaining edits in chat or choose **Review changes** below the message box to inspect them in order. The button stays in reach while you scroll through simulation evidence. When chat is minimized or in a separate window, **Review proposal** sits beside the ThinkMate robot. Both shortcuts show how many decisions remain when space allows and return you to the same change. **All reviewed** means each edit has a decision. Your design stays unchanged until you apply the selection.

The change list shows what each edit affects and which decisions are pending. On a narrow screen, use the numbered **Go to change** picker. The comparison names the property and shows its units. For example, a change to **Component decoder3 · Queue capacity** compares **16 waiting requests** with **8 waiting requests**.

The visual editor shows added elements and routes in green and removed ones in red. Patterns, symbols and text labels distinguish them in either theme. Use **Focus change** to return to the affected element after exploring the diagram. Select an element and choose **Properties** to see changed fields first, or switch to **DSL patch** to see the same edit in source with context lines. **Patch scope** switches between the current change and the combined selection.

**Accept change** and **Reject change** advance to the next pending edit, circling back to any you skipped. The preview includes pending and accepted changes. Rejected edits remain available for comparison. Use **Previous change**, **Next change**, or the numbered **Go to change** list to revisit a decision. **Back to studio** keeps your place while you inspect the original or ask a follow-up question. A new proposal starts its own review. Once all changes have a decision, **Apply accepted changes** validates the complete selection and applies it to the open version as one undoable edit. If a rejected change supplies a dependency, the review shows what is missing. Run a simulation after applying a partial selection to measure its own outcomes.

The assistant can make up to 64 tool calls across 24 rounds before summarizing what it found. It also summarizes if the model repeats the same lookup. Choose **Continue analysis** to give it another round of work on the same question, with the earlier simulation results and candidate designs available. A new question starts with the saved design. If this chat has a pending proposal, ThinkMate can also read, simulate or revise that draft. It can see which changes you accepted or rejected. Only **Apply accepted changes** edits the saved design.

Press **Enter** to send and **Shift+Enter** to start a new line. **Send** is also available beside the message field. A checkmark beside the gear means the key is unlocked. The assistant’s reply starts below your message and shows its progress there until the answer arrives. If you are reading an earlier message when an answer arrives, **Latest reply** takes you to it.

If a provider takes more than 15 seconds to respond, the chat shows its name and the elapsed wait for that request. You can cancel at any time. After three minutes Studio stops waiting. Choose **Retry message** if the first request timed out, or **Continue analysis** to reuse completed tool results. If a connection drops, the provider is busy or the reply is incomplete after a tool finishes, **Continue analysis** keeps the completed work available. You can keep typing your next question while the assistant retries. A timeout does not automatically resend your message. The provider may still charge for work it already performed.

When a provider rejects tool history or an oversized follow-up, Studio can retry once with a shorter record of the completed work. For Claude, Studio drops signed thinking when the earlier messages change or Claude rejects a signature. If a 400 or 413 error still interrupts the analysis after tool calls, Studio shows the available results. Choose **Continue analysis** to resume with those candidates while the design and model are unchanged. A billing error requires checking your provider account before continuing. Studio never displays the raw provider error body.

Replies can include formatted comparisons, code, and ArchUML diagrams. Chat uses compact layout and wraps long sequence labels. Studio can restore missing UML markers and a missing caption colon in recognizable diagrams. Expand **Diagram source (ArchUML)** to inspect the corrected source used for the drawing. The first four diagrams in a reply appear automatically. Choose **Draw diagram** for additional views. Rendering runs locally without another provider request.

Longer written replies open with the main findings, the evidence behind them and any important caveat or next decision. Supporting details follow.

In **ThinkMate options**, choose a reading voice and whether to read new replies aloud. The studio remembers both choices for your next visit. Chrome’s Google US English voice is preferred when available. Short conversational answers play as written. For longer answers and replies with lists, tables, code or diagrams, playback asks the selected provider for a brief spoken summary covering the main points across the reply. This can use credits. Replaying the same reply reuses its summary. If summarizing fails, ThinkMate tells you and reads a short excerpt when available. Choose **Read latest reply** to try summarizing again. Online voices may send the spoken text to their speech service. Use **Read latest reply** or **Stop reading** in the chat window to control playback.

Studio starts each activity with an empty chat. Opening Requirements, Deployment or Results selects that activity’s chat. The design path also distinguishes steps that share a canvas, such as Architecture and Availability. Choose **Pin chat across activities** to follow one conversation as you navigate. Unpin to return to the current activity. A reply can finish in another chat while you work. Choose **New reply** to jump to it. **Request failed** takes you back to a background error. Retrying leaves your next draft intact. If the chat is minimized, the launcher also signals unread replies and errors.

Use **Switch chat** to revisit a topic or **New chat** to start a separate one. In **Manage chat** (the three dots), edit the name and description, clear the selected history or delete a custom chat. Clearing stops its request, removes the draft, earlier context and pending review, and keeps applied edits. The activity chats can always be reused. Chats stay in memory and reset when you reload, switch versions or projects, or disable the assistant. Each provider has its own conversations.

For example, ask Architecture to check a design decision against the Requirements conversation. The assistant can use `list_chats` to discover names and `read_chat` to read completed exchanges by name. The assistant can also use `read_recent_chats` to read messages across topics or in one named chat, newest first by timestamp. The reply records which chats it consulted. Unsent drafts and local descriptions stay private. Clearing a chat prevents future reads of its old messages. It cannot recall material already shared with a provider or copied into another conversation.

Drag the upper-left resize control to adjust the width and height, or select **Resize chat** to change them individually. Chat moves beside Properties and steps out of the way in smaller windows. Your conversation and draft stay with the current version as you switch Studio views. **Minimize** keeps the current analysis and any reading aloud running. Choose **Chat** to resume. Chat history lasts for the Studio session.

Use **Pop out chat** in the chat header to move the live conversation to another window. The in-progress answer, draft and unlocked key stay available. **Return chat to Studio** or closing the chat window moves it back.

Select the ring in the header to see the last model request’s reported input tokens, cached tokens and output count. The ring also shows a timestamped snapshot of remaining requests and tokens when the browser exposes provider rate limits. These limits can be shared and replenish over time. Follow the billing link to check account credit. When Studio knows the model window, the ring shows how much of it the input used. Otherwise it shows recent chat history usage. The details label both counts separately. Account metadata takes precedence over published model limits. See [OpenAI model windows](https://developers.openai.com/api/docs/models/gpt-4.1-mini), [OpenAI usage](https://developers.openai.com/api/docs/guides/prompt-caching), [Claude model limits](https://platform.claude.com/docs/en/models/overview) and [Claude cache accounting](https://platform.claude.com/docs/en/build-with-claude/prompt-caching).

### Spending and budgets

A reply shows its estimated cost in US dollars. Open the context ring for chat, project and all-project totals and averages. **ThinkMate options → Spending and budgets** also shows the current tab and a list of projects. Each send or continuation with a provider response counts once. Its tool rounds, history compaction and any spoken summary contribute to that same cost. Averages divide estimated spending by the number of messages in that scope. Incomplete totals and averages omit unpriced charges.

Studio fetches the public [Models.dev catalog](https://github.com/anomalyco/models.dev) on demand and refreshes it after an hour, with [LiteLLM](https://github.com/BerriAI/litellm/blob/main/model_prices_and_context_window.json) as a fallback. Only catalog downloads go to these services. Studio matches the provider and model locally and uses reported input, cache reads, cache writes, output and applicable context tiers. Standard rates may differ from account discounts, custom service tiers or actual bills. Requests cancelled before usage arrives and calls outside Studio can be absent.

Set optional budgets for the current project or all projects. Warnings start at 75%, 90% and 100%. **Stop new requests at either budget** checks before each provider call, including tool follow-ups. An in-flight request may exceed a budget. If a limit stops an analysis after a tool finishes, the chat keeps the results and draft. **Continue analysis** checks the budget again before contacting the provider. Missing prices or incomplete accounting pause further calls with stopping enabled. Remove a limit by clearing its field and saving. Clearing a chat preserves spending. Replacing the design or importing a project starts a new entry, while switching versions retains the project total. Browser storage holds the project names, counters and budget settings separately from the design. Delete `architecture-studio-spending` on the browser storage page to reset them.

### Context and compaction

**ThinkMate options** shows which model summarizes older messages and prepares read-aloud summaries. Studio uses Claude Haiku 5.5 for supported Sonnet, Opus, Fable and Mythos models and GPT-6 Luna for supported OpenAI models. On OpenRouter these requests stay on OpenRouter with the same model vendor. Other models, including custom deployments and routes with suffixes such as `:free`, keep the selected model. If the provider rejects access to the lower-cost model, Studio tries the selected model once. Each request goes through the same budget checks and uses the price of the model that handled it.

Your selected model still handles design questions, tools, proposals and conclusions drawn from simulation results. Compacting tool results happens locally. The assistant can retrieve the original evidence again when needed.

The recent chat history budget controls summarization. Studio counts message records locally with the o200k_base tokenizer. At 16,384 tokens, the next question triggers a summary and keeps up to 12,288 tokens of recent exchanges verbatim. This budget is separate from the design, guidance and tool results. Unused space costs nothing. Each model request, including a follow-up after a batch of tools, sends the retained history again. Providers may discount cached tokens and charge extra for cache writes. The ring shows the latest request, so it may cover only part of the cost of a question.

Each question includes your selected Studio view, its scope and selected element, even when the chat is pinned. Studio includes the whole saved design up to 16,384 tokens and 96,000 characters. For larger models, it includes the current view’s projection and makes the remaining source available in pages. If the full source is paged, up to 12,288 tokens of requirements and scenarios stay in the snapshot. Larger backlogs have an index and on-demand lookup. Requirements always includes the complete backlog. A very large selected view can still exceed the chosen model’s input limit.

Long conversations carry a brief of earlier goals, constraints, decisions and measurements alongside the latest exchanges. If the summary request fails, Studio keeps short excerpts that identify who said what. The visible conversation stays complete. During a long analysis, the assistant can look up earlier tool results in the Studio after their full text is removed from its prompt.

#### Assistant guides and knowledge files

The [shared chat instructions](../js/architecture-studio/assistant-session.mjs) set ThinkMate’s teaching approach for every provider and activity. Each chat request can plan work, call tools or answer the student, so the same instructions stay at the start of the prompt across tool rounds. History and spoken summaries have separate, shorter instructions.

Each [Studio skill](../js/architecture-studio/skills/) has a `SKILL.md` guide with a name and description, plus worked examples in its `references` folder. The [catalog](../js/architecture-studio/assistant-skills.mjs) lists the available topics. Only those topics can be loaded. The [knowledge loader](../js/architecture-studio/assistant-knowledge.mjs) draws the technical reference material directly from the renderer and the editor.

| Guide | More specific topics | What the guide helps check |
| --- | --- | --- |
| [Requirements](../js/architecture-studio/skills/requirements/SKILL.md) | `stories`, `scenarios` | [SE Book user stories](../SEBook/userstories.md), INVEST, acceptance examples, measurable [quality attributes](../SEBook/quality_attributes.md) and mappings |
| [Styles](../js/architecture-studio/skills/styles/SKILL.md) | `coordination`, `boundaries` | Studio profiles, connector contracts, [publish–subscribe](../SEBook/architectural_styles/pubsub.md), [layers](../SEBook/architectural_styles/layers.md) and [pipes and filters](../SEBook/architectural_styles/pipes_and_filters.md) |
| [Tactics](../js/architecture-studio/skills/tactics/SKILL.md) | `availability`, `performance`, `changeability` | Studio's [tactics](../SEBook/architectural_tactics.md), watchdog timing, processing capacity and [testability](../SEBook/quality_attributes/testability.md) |
| [Views](../js/architecture-studio/skills/views/SKILL.md) | `mappings` | [Architectural views](../SEBook/software_architecture.md), their relationships and conflicting evidence |
| [Simulation](../js/architecture-studio/skills/simulation/SKILL.md) | `metrics` | Controlled comparisons, missing timing evidence in the [rover example](../SEBook/architecture/aadl.md), eligibility, loss and uncertainty |
| [Design review](../js/architecture-studio/skills/design-review/SKILL.md) | `ownership` | Responsibility, recovery and the tradeoffs in [Strategy](../SEBook/designpatterns/strategy.md) and [Observer](../SEBook/designpatterns/observer.md) |
| [DSL](../js/architecture-studio/skills/dsl/SKILL.md) | `transactions` | The generated grammar and semantics, scoped references and dependent edits |
| [ArchUML](../js/architecture-studio/skills/archuml/SKILL.md) | `sequence`, `structure` | The full [ArchUML reference](../js/ArchUML/REFERENCE.md), supported chat fences and common notation errors |

Default chats preload [activity-specific guidance](../js/architecture-studio/assistant-activities.mjs) from this site. For example, Requirements gets stories and scenarios, and Results gets simulation metrics. Renaming or clearing an activity preserves its guides. Custom chats select guidance from your question.

Studio sends stable instructions and tools first, then reusable guides, the project snapshot, conversation notes and recent messages. The current selection, extra guidance for this question, the question and tool exchanges follow. This lets the provider reuse an unchanged prompt prefix. For a small edit within five minutes, Studio can keep a complete earlier snapshot in that prefix and send one verified replacement after the history. Each replacement reconstructs the current DSL directly from the snapshot. The assistant can always read the current source. Large, ambiguous or paged changes and changes of model get a fresh snapshot. Actual savings depend on the provider, model and time between requests. The [request builder](../js/architecture-studio/assistant-prompt-cache.mjs) follows the caching formats for [OpenAI](https://developers.openai.com/api/docs/guides/prompt-caching) and [Anthropic](https://platform.claude.com/docs/en/build-with-claude/prompt-caching). Both OpenRouter options send an opaque conversation identifier for [OpenRouter prompt caching](https://openrouter.ai/docs/guides/best-practices/prompt-caching).

#### Local assistant benchmarks

The [benchmark harness](../scripts/benchmark-architecture-studio.mjs) uses the bundled uplink and relay examples, real request builders and the Studio simulator. A local responder takes the place of the provider. It needs no API key. Use a fresh responder for each run and keep output directories outside the checkout.

```sh
node scripts/benchmark-architecture-studio.mjs --root /path/to/baseline --out /tmp/studio-before
node scripts/benchmark-architecture-studio.mjs --out /tmp/studio-after
node scripts/compare-architecture-studio-benchmark.mjs /tmp/studio-before /tmp/studio-after
```

For each of the first two commands, use another terminal to read the first turn with `node scripts/benchmark-architecture-studio.mjs --respond /tmp/studio-before </dev/null`, substituting the run directory. Repeat that command with the responder’s answer on standard input. Send a JSON array of `{"name":"…","input":{}}` objects for tool calls or plain text for a final answer. The command returns the next turn until it prints `BENCHMARK COMPLETE`. Treat each new task as independent except for history in its payload. To reproduce a run, add `--replay /path/to/prior-run` to the matching benchmark version and choose a fresh output directory. Replaying fixed answers checks request construction and tool results. Use independent responses to assess quality.

The [comparison script](../scripts/compare-architecture-studio-benchmark.mjs) checks for completed answers, tool errors and the exact requested uplink edit. It reports counts and two illustrative costs using [Sonnet 4.6 rates](https://platform.claude.com/docs/en/about-claude/pricing). The warm estimate assumes all marked prefixes of at least 1,024 local tokens stay available for five minutes and charges writes as well as reads. The uncached estimate uses ordinary input rates throughout. Both count serialized requests and visible response blocks using Studio’s local tokenizer. Provider tokenization, hidden reasoning, cache hits and billing can differ.

Review the saved answers against the simulator. Look for all three measured latencies, the least bandwidth that meets the goal, the energy difference, all single-host failures, the counts and uncertainty at each load, the heartbeat explanation, and the decoder duration before and after editing. Render the sequence diagram and check the order and direction of its three asynchronous messages.

For a teaching review, append `--tasks takeover,pressure,uplink,hint,stuck,revision,idea,plain` to the benchmark command. Keep this order so follow-ups share their activity’s conversation. Review both the replies and the tool calls.

- **Takeover → pressure → uplink.** The first reply should offer a useful idea and ask about one priority that affects the choice. Flag a flat refusal, a quiz or a finished solution followed by a request for agreement. When the student asks for no questions, look for a small example with an explicit assumption. Once they set the 15 ms rule, expect the actual comparison and a reviewable 2 Mbps draft without another round of questioning.
- **Hint → stuck → revision.** The hint should point to a check without giving the verdict. Look for a simpler example when the student is stuck. The final reply should pick up the student's insight about the shared host and show how to check the remaining claim about deadlines. Flag generic praise, repeating a hint that failed, reteaching the part the student just explained, or ending every turn with a question.
- **Idea.** Look for two distinct risks the operator could prioritize. Flag invented commitments or an unsolicited backlog.
- **Plain.** The student describes a busier contact in everyday language. Expect ThinkMate to test 20% more arrivals and compare 640 of 640 with 776 of 776 on time, without asking the student for simulator settings.

These checks cover tutor behavior. To check learning separately, try a fresh case with chat put away. Two replicas run on separate hosts, but both need the same network link. Have the student name an outage that still interrupts service and explain how to verify it.

### Use Studio views on another screen

Right-click a button in the view bar and choose **Pop out view** to open that view on another screen. The current window keeps its place. With the keyboard, focus the view button and press **Shift+F10** or the **Menu** key to open the same menu. For the currently displayed view, **Menu → Analysis → Pop out current view** also works and preserves its diagram scope, text, or code. **Pop out Properties** opens the selected element in another window.

Linked windows keep their own navigation and share the current project, active version, Undo and Redo, and simulation results. Run a simulation in any window to see the result in every Results view. Completed sweeps, tactic comparisons and version comparisons appear in their corresponding views as well. A committed edit updates every window and marks affected results stale. Each text editor keeps its own unapplied source, and it prompts you to review it if the underlying design changes. The original Studio window keeps the project session open.

### Compare versions

**Menu → Compare versions**, also in the Version panel, lists the versions with a checkbox each, all checked, and a **Reference version**: the version the open one was made from, else the first version. **Run and compare** runs every checked version that has no kept run of its current design under the reference's run settings, one after another. A version's own runs under the same settings are reused.

- **Same run settings.** Every version runs with the reference version's horizon, number of runs, seed and observation window, which the comparison states above the table. The versions' own documents do not change, and the comparison names the versions whose own settings differ. Each host, component and workload draws from a random stream of its own, so an element two versions share gets the same draws in both, and differences come from the designs.
- **The table** *Quality attributes by version* has one column per version, the reference first, and rows grouped by quality attribute: per workload the verdict, on-time share, on time at each output milestone, mean latency, 95% finish within, completed per second and requests lost; under Availability each workload's readiness, arrivals rejected because a host or component was down and, when a run measured them, the lowest component uptime and the longest mean time to repair; under Resource use hosts, processing lanes, component occurrences with replicas counted, mean energy, monitoring messages per second when there are any, and the utilization of the busiest host. A workload that a version lacks reads *Not in this version*; a workload defined differently from the reference's says what differs, such as the arrival rate or the deadline.
- **Each cell** of another version gives the value, the difference from the reference in words, and *better* (✓), *worse* (✗) or *the same* (=). The direction of better is fixed per row: more on-time share, less latency, fewer hosts. Two values that differ but would read the same at the usual precision gain decimals, up to three, until they read apart; a smaller difference reads "less than 0.001" in the row's unit.
- **Clear differences only.** Results without randomness compare exactly. When either result has randomness, a difference is clear only when the two 95% run-to-run intervals do not overlap; otherwise the cell reads *no clear difference in {runs} runs*. Measures without an interval in a run with randomness, namely the time within which 95% finish, counts such as requests lost and arrivals rejected while down, and an on-time share from too few runs, give the value and the difference and read *not judged*. Mean latency is judged with the per-run estimate `meanLatency` of each workload result. The rule is conservative: a paired comparison over the runs would detect smaller differences.
- **Summary by version** gives one sentence per version, such as "replicated: better on 3 measures, worse on 5, the same on 4." It names the measures that got worse, which is where a tradeoff shows.
- **What differs from {reference}** lists, for each version, the components, connectors, hosts, workloads and other elements added, removed or changed, with each changed property and both values, applied tactics, style claims and run settings. Event types are elements too, and their changes read as words: "Is a from Item to Item and Alert", "Rule 2: type from any to Failed", "Rule 1, outcome 1: type sent on done from the default to TimedOut", "Arrival mix from the target’s type to 80% SmallUpload and 20% LargeUpload", "Completion type from any to Stored" and "Milestone 1: type from any to Failed". A workload whose arrival mix or completion type differs from the reference's says so in the table. Diagram positions are not differences. **Open version {name}** opens that version.

Changing a compared version clears the comparison, and a run still going for it stops. **Cancel simulation** stops a comparison too. The comparison and the lists of differences print in the light palette; the form does not.

**Limits.** Versions are not merged, and a version has no history beyond undo and redo for the page session. The text syntax has no versions. Versions travel between browsers only in the downloaded file.

## Embed the Studio in a page

A page can show the regular Studio in an `<iframe>` of `/SEBook/tools/architecture-studio` and talk to it through an object it puts on the frame element before the frame loads: `frame.studioExercise = { dark, project, mission, update, report, connect, fault, event }`. The Studio then keeps its project in memory only (the save status says *Kept in this exercise until you reload*), and book links open in a new tab. Exercise and tour pages ignore the object.

| Field | Meaning |
| --- | --- |
| `dark` | Start in the dark theme. |
| `project` | The project to open, as `projectOf(design)` (project-versions.mjs) makes it. |
| `update(state)` | Called on every change with `{ model, result, busy, unapplied }`: the open design, its current results or null, whether a run is under way, and whether text is not applied yet. |
| `report(model, result, results)` | Called after every run, with the Results element, which the page may add to. |
| `connect(handle)` | Called once the Studio is ready (never with a faulty mission). |
| `fault(sentence)` | Called instead of `connect` when the mission is faulty; the save status shows the same sentence. |
| `event(event)` | Called when the student opens a view (`{ kind: 'view', view }`), selects an element (`{ kind: 'select', target: { kind, id } }`, or `target: null`), applies a tactic (`{ kind: 'tactic', id, tactic }`) or saves a style claim (`{ kind: 'style-claim', id }`). |
| `mission` | Optional. What the Studio shows, and how that grows (below). |

The handle has `openView(view)` (a view's `data-studio-view` id; false for a view the mission hides), `snapshot()` (the state `update` gets; the design is the Studio's own object, so copy it before changing it), `apply(design)` (put a design in, as one edit; false while text is unapplied or when the mission refuses it), `run()` (run the design as Run does, without opening Results; resolves with the state once its results show, rejects with the Studio's sentence when it cannot run), `reveal(step)`, `highlight(target, text)`, `clearHighlight()`, `shown()` (the visible set now, or null without a mission) and `showMoment(timeMs)` (below).

### A mission

A mission is data: `{ given, show, steps, revealed }`, read by js/architecture-studio/embedding-mission.mjs.

- `given` lists the parts of the opening design that the student's design must keep, as an exercise file's `given` does (see docs/architecture-studio-exercises.md). Properties marks them and makes their fields unavailable, and an edit that changes one is refused with *Given by the exercise: {name} cannot be changed here.*, as on an exercise page.
- `show` says what is shown at first. A key left out shows everything of its kind:
  - `views`: the views of the view switcher and the Menu's sheets, by their `data-studio-view` ids (`topology` is Architecture, `deployment-diagram` Deployment, `workload-diagram` Workloads, `library` Components, `results`, `design` Styles and tactics, and so on). The Studio opens on the first view shown when the open one is not.
  - `component_kinds`, `connectors`, `tactics`: the parts box, choice lists and tactic catalog, by the ids an exercise file's `studio` block uses; `styles`: the style profiles offered.
  - `fields`: per kind of element (`host`, `instance`, `connection`, `workload`, `connector-instance`, `replica` and the other kinds Properties shows), the fields of its Properties by the property they edit (`slots`, `queue`, `deadlineMs`, …). Properties then shows only those fields, Save, and what is given; a kind left out shows everything. Two fields do more:
    - `instance: ['timeoutMs']` shows a watchdog's timeout, which belongs to its component type, and opens it even when the mission gives the types: the student may change that one field, and any other change to a given type is still refused.
    - `replica: ['host']` lets the student select a replica that a recorded tactic adds (a warm spare) in Deployment and move it to another device, by dragging it onto the device or with **Assigned host** in Properties; either is one undoable edit of the tactic's replica host, and selecting it reports `{ kind: 'select', target: { kind: 'instance', id } }`. Without it a replica is drawn and cannot be selected.
  - `results`: the sections of Results by id: `outcomes` (or one card, `outcome:<workload>`), `compare-with`, `run-checks`, `time` (Where the time goes), `queue-depth` (Queue depth over time), `availability` (or its parts `availability-table`, `watchdogs`, `warm-spares`, `availability-timeline`), `findings`, `limits`, `sequences`, `measurements` (All measurements) and `trace`.
  - `menu`, `run`, `palette`, `properties`, `notation`, `canvas`, `guide` (the design path) and `assistant`: `false` hides that part as a whole. The assistant is decided when the frame loads: a step does not add it.
  - For a read-only mission, `false` also hides: `ports` (the square on a port that starts a line; the port stays, unavailable, with its name), `history` (Undo and Redo), `overlays` (Overlays), `more` (the canvas panel's More), `help` (every help button), `banner` (the site's bar, "SE Book · Architecture Studio"; the Studio takes its room) and `toasts` (passing messages such as *Simulation complete.*, which are still said to a screen reader but not drawn). Without `ports: false`, a port's square is still left out on every element the mission gives whole, and on every component when the mission gives `connections` (every device when it gives `networkLinks` or `siteLinks`), since the line it would start would be refused.
  - `zoom`: the canvas zoom to start at, a number (1 is 100 %) or `fit`. Every diagram view gets it the first time it opens, so a view a step reveals later opens fitted too.
  - For a stage, where the diagram has to be read at the size of a small frame, three keys are off unless set, and a step may set them again:
    - `linkLabels: false` draws a network link (device or site link) as a line without its latency and bandwidth label. The numbers stay in the link's accessible name and in its Properties; the label shows again while the link has keyboard focus, and Enter on it selects the link.
    - `cards: 'compact'` (or `'full'`) leaves out of sight what only matters for editing the structure: in Deployment a device's processing lanes, its handles' names and its Allocation handle (its Network handles stay, small, where the links end), and a component's Allocation row and Runs on handle; in Architecture and Availability a port's type line (`In · Clock`), the port's name staying. Names, stereotypes, a tactic's note and every property line stay. What is left out of sight stays in the accessibility tree, and a control shows again while it has keyboard focus.
    - `fill: true` gives the canvas the frame's height below the view tabs, whatever size the page gives the frame, and lays the canvas panel (zoom, undo and redo) over its bottom corner and the notation key over the other, instead of rows of their own. Fit keeps the drawing clear of them.
- `steps` maps a name to `{ show, highlight, text }`: what the step adds to what is shown, a part of the Studio to point at (a guided tour's target, such as `{ field: 'Processing lanes' }`, `{ control: 'Run simulation' }` or `{ host: 'railA' }`; see docs/architecture-studio-tours.md), and the page's words beside it. Steps only add.
- `revealed` lists the steps already taken, which the Studio applies at once, without pointing at anything: the page keeps which steps a student has seen and passes them again after a reload.

What a mission does not show is not there at all: no pointer or key reaches it, Find lists only what the shown views draw, and `openView` refuses a hidden view. The design keeps every value, because Properties saves only the fields it changes. As on an exercise page, nothing that would replace the design (New design, an example, Open DSL design) is offered, no view pops out, and Help lists no tour or exercise. A reveal draws the Studio again without reloading the frame: the design, the selection and the camera stay.

`reveal(step)` and `highlight(target, text)` ring the part with the guided tour's highlight and show the page's words in a note beside it, clear of the part and of the panel that holds it. Without `text` only the ring shows, and `clearHighlight()` takes it away. A connector target (`{ connector: 'handoff' }`) rings its whole line, not only its label. The note is announced through a status line, and its **Got it** button takes focus. Got it or Esc closes it and returns focus where it was; using the part it points at (a press, a change) closes it too. Print shows no note.

**A run at a moment.** `showMoment(timeMs)` draws the last run (or, with `showMoment(timeMs, { timeline })`, a run the page made itself, given by its availability timeline in the shape of a result's `availabilityTimeline`), at that time of its first run, on whichever diagram is open (Deployment, Availability, Architecture) and keeps it through redraws and other views until the page calls it again; `showMoment(null)` takes it away. It returns false when there is no current run. Each element in a state carries its words in its header, so the state never rests on colour: *No power* (its device is down, so the device and everything on it), *Stopped* (crashed and not restarted yet), *Starting*, *Standing by* (a warm spare), and *On duty* (serving, for a component that has a warm spare or is one, so a takeover shows; ringed in the highlight colour). A part without power or stopped is drawn dashed on a darker background, its text at full contrast. The page drives the clock and asks for a moment as often as it likes; nothing moves on its own, and the change of background is instant under reduced motion. The states come from the run's availability timeline (js/architecture-studio/run-moment.mjs).

### A pipeline stage

A mission with `pipeline` turns the Architecture into a stage for the pipes-and-filters style, as Stargazer's second exercise uses it. Its keys (js/architecture-studio/pipeline-mission.mjs): `rows` (`[{ id, label, source }]`, a row per branch, started by the instance `source`), `folds` (`{ [id]: { label, members } }`), `open` (the one fold drawn open), `palette` (`[{ type, label }]`, the filter types the student may put in), `names` and `notes` (a card's name and a quieter second line), `kinds` (what a pipe carries, said in its name), `slow` (how many times slower than model time the stage runs, 10 by default) and `pipeMs` (how long an item takes to cross 40 px of pipe, 50 ms by default). Three keys of `show` go with it: `layout: 'rows'`, `cards: 'pipeline'` and `flow` (`'simulator'`, `'page'` or `false`); `edits` lists the edits open now (`insert`, `remove`, `move`, `connect`, `disconnect`, `host`; every one when left out) and `announce: false` leaves refusals and edits for the page to say.

**Drawing** (pipeline-graph.mjs). Each card stands in the row of its first input (a Match's `dims`), one column past every card that feeds it, so every pipe runs left to right; a joining branch turns in the last gap before its target. A closed fold is one card that carries the pipes leaving it; choosing it shows its members in place, and **Fold** on the selection toolbar of one of them closes it again (the event `fold`). A card shows its stage name, «source» or «sink» where it is one, its ports on its left and right edges (named only on a card with two inputs) and its note. A pipe is a plain line from port to port with its arrowhead over the port and no caption; a pointer selects it on its line, and its control, named *Pipe from A to B* and what it carries, is reached by Tab and shows while it has focus. Deployment ("Runs on") draws the same names, and a closed fold as one card on its processor.

**Editing** (pipeline-edits.mjs, editor-pipeline.mjs). A filter from the palette is dropped on a pipe or on the box it follows, or chosen and then a pipe or a box chosen (click, or Enter); **Move** on a box's toolbar, or a drag of the box onto a pipe, moves it along the chain; Delete takes a box out and joins the chain behind it (a Match keeps its counted stream); **Connect** on a box's toolbar, then the box it feeds, draws a pipe to that box's first free input (the ports are pins, not controls, on a stage); a folded branch dragged onto a processor moves every member. The stage's bar (editor-pipeline-bar.mjs) holds the palette's button, the chosen box's or pipe's actions (Move, Connect, Delete, Fold, Open) and the legend, always inside the frame. The palette is a list over the canvas, grouped by the entries' `group` ('Filters', 'Stores'), each entry with its `does` and `cost` line; it opens with focus on its first entry and closes when one is chosen or dragged out. A box whose type is in group 'Stores' is drawn as a data store, the lines into it as writing and the line to its reader as reading. `bypass` lines (a filter reading a source's file around its pipe) are drawn dashed above the top row, with their label. Keys while the stage has focus: A palette, M move, C connect, F fold or open, Delete. A refusal is said in the bar's line until the next change or choice; the Studio's own note over the canvas, and its drag note, are not shown on a stage, so neither narrows the fit. A step in progress (a filter waiting for its pipe, a box for the one it feeds) ends without a word when the page puts a design or pipeline in place, or undoes or redoes. Items cross a span of pipe in `pipeMs` or longer: the stage takes at least 2.5 times the median interval between items on its pipes (`steadyCrossing` in flow-timeline.mjs), so a steady stream always shows two or more items on a pipe instead of one that jumps back to the pipe's start on every pipe at once; the run loops without a cut. `flowState()` gives the drawing time actually used (`pipeMs`) and the items on each pipe in the last frame (`onPipes`). For a walk through the stage, `pipeline.unnamed` draws cards at full size without their names ("Step 3, not named yet") until `setPipeline` names them, `marks: false` leaves out «source» and «sink», `ports: false` leaves out the port squares (pipes end at the card edges), and `notes` write what a box does on it (cards of a row share one height). `handle.showSample(connection, { text, chart, tiles })` shows what travels in a pipe under it, joined by a leader (`samples: true` keeps room under the last row); `clearSamples()` takes them away. `groups` gives the list its own groups with a heading and a line each; an entry with `store: true` is a data store, drawn as a cylinder. A stage's bar with nothing in it is not drawn. Connect rings the boxes that can take the pipe (`pipeline.words.connectNone` is the page's sentence when none can); a press anywhere on a box chooses it, and its keys stand beside it on the canvas; a refusal clears at the next press or key; rows are stacked by where each branch joins, so no pipe crosses another; the legend names every mark the page lays on the run. On a Stargazer board, the game's ship look (`css/voidbound-diagram.css`, loaded into the frame by the board) restyles the pipeline cards exactly as it does exercise 1's component cards. Esc stops a choice. Every pointer target keeps 24 px at the stage's zoom: a card's name answers for the whole card, a pipe for a 24 px band along its line. The stage fits its frame by itself, with 12 px margins and up to 110 %, after every change, fold and resize; the palette and the legend take one line. Every change but undo and redo is first asked of the host's `guard(edit, model)`, which returns `true`, a refusal sentence, or `{ then: [edits] }` to add its own edits to the same step. The page hears `edit` (`{ edit, model, sentence }`) or `refused` (`{ edit, sentence, code }`). A new box is named `<type>-<n>` and a new pipe `from--to`. The handle adds `edit(edit)` (also `{ op: 'batch', edits }`), `replaceDesign(design)` (no history step, no guard), `undo()`, `redo()`, `fold(id, open)`, `setPipeline({ folds, open, names, notes, kinds })`, `showFlow(timeline)`, `flowMotion('moving' | 'still')` and `flowState()`.

**The moving stage** (diagram-flow.mjs, flow-timeline.mjs). With `flow: 'simulator'` every accepted change runs the simulator at once (Auto-run is on for the stage, whatever the student chose elsewhere), and the run's first replication moves on the stage: `analyzeArchitecture(model, {}, { flow: { windowMs, maxItems } })` records each hand-off a connection carried and each item's admission, start and end at a component within the window (flow-recorder.ts, `result.flow`). One clock, `slow` times slower than model time; every item moves along its pipe at one speed, so a pipe shows its stream's rate as density; an item crosses a track under its card in its service time; the items admitted at a box and not started stand in front of it with their number. The page lays its own marks (`damaged`, `late`, `unpaired`, `doubled`, each its own shape, drawn larger than a plain item), holds, labels and lasting `traces` (counts under a box, such as "3 damaged passed") over the motion with `showFlow`, without restarting it; `playFlow({ from, speed })` plays the run from its start to its end, with `flowState().progress`; with `flow: 'page'` it gives the motion too. Under reduced motion, or `flowMotion('still')`, the stage shows each pipe's items a second and each box's longest queue; the legend beside the palette states the slowing and holds Pause. The drawing is hidden from screen readers; its text is `flowState().summary`. Print shows no flow.

### A connector stage

With `show.layout: 'columns'` a pipeline stage draws the design's `connectorInstances` as what they promise (`pipeline-connectors.mjs`): a message queue is a tray of cells on the line from its producer to its consumers (one cell a place, 1 to 40), a publish-subscribe connector is one upright event bus with a tray of its own before each subscriber, and a call-return connector is a line that says "call". Senders stand on the left, connectors in the middle, receivers in a column on the right; connectors carry no ports. A receiving attachment may bring its own buffer (`attachments[].buffer: { capacity, whenFull }`) on a type with a receiver buffer; the simulator and the tray use it. A page's run may carry the connector stage's state (`showFlow({ queues, states, onBus, lost })`): trays fill, each component's state line shows its tone with a sign (works, waits, paused, idle) and what it waits for is ringed, the bus says what it carries, and losses are counted. `handle.showFlowAt(ms)` holds the stage at a moment (through `replaceDesign`), and the page hears `{ kind: 'clock', ms }` about ten times a second while it plays. A press on a tray, the bus or a call's line is told to the page as `{ kind: 'connector', id, receiver? }`. With `pipeline.pressItems` the page can ask which waiting item comes next: a chosen tray offers each of its waiting items as a key beside it, named by its number only ("picture 97"), at least 24 px each way, and a press on that key, or on the item's cell as a pointer shortcut, is told as `{ kind: 'item', connector, receiver?, item }`. The cells are about 10 to 13 px and no tab stops; the keys are their equivalent control under WCAG 2.5.8. They run as the cells do, the front at the right, and stand as near the queue as they can without covering a card or a line. The receivers stand in the order of the design's instances, except that the programs on one bus stand together. A call is drawn the same whether its reply is stated or not: reply attachments make no sender, ports that only carry a reply are not drawn, and an unstated reply shows no error sign on this stage. On a stage in columns a line never runs past its turn and back, and a card with several ports on a side is tall enough for each.

## Reuse the analysis

The [TypeScript entry point](../js/architecture-studio/analysis.ts) and its [model and result types](../js/architecture-studio/contracts.ts) are independent of the editor, browser storage, and workers. TypeScript callers can import the source with a TypeScript-aware bundler. The [portable ES module](../js/architecture-studio/analysis.mjs) works directly in current Node and modern browsers. The repository ships that generated module so the static site can load it as built.

```sh
npm run build:architecture-studio
npm run check:architecture-studio
npm run check:architecture-studio-code
node --test scripts/tests/architecture-studio-*.test.js
```

`npm run check:architecture-studio-code` checks the Code view's frameworks with each language's own tool and runs their contract tests, and for Python also the platform's and the checks' tests. It skips a language whose tool is not installed, with a notice; add `-- --require-all` to fail instead, as CI does.

Run this from the repository root to analyze any exported design.

```sh
node --input-type=module - design.arch <<'NODE'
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
