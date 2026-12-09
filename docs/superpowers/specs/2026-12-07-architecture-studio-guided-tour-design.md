# Architecture Studio: guided tour

Date: 2026-12-07. Status: proposed; Tobias asked on 2026-12-07 to build it once the design and plan are ready, with a
review after each step.

Companion design: [type-first modeling flow](2026-12-07-architecture-studio-type-first-flow-design.md). The tour is
built after that change, because it shows the Types view and the new design path.

## Intent

A student who opens the Studio for the first time should learn its method by watching the real tool being used on a
system they already understand, one step at a time, and by trying each step before the next one starts.

The lesson is a script, not code. An instructor changes the narration, the example, the timing and what is shown by
editing one YAML file. Audio is added later without touching the script's structure or the player.

## Goals

1. A tour runs inside the live Studio, on a page of its own, driven by one YAML file.
2. The file holds everything about the lesson: narration, the starting design, timed changes to the design, and other
   events (open a view, select an element, switch an overlay, run the simulation, highlight a control).
3. A tour panel shows the step, the current narration as a subtitle, and the controls. A highlight marks the control
   or diagram element the narration is about.
4. Every step ends in a pause. The student uses the whole Studio freely, then presses **Continue**.
5. It works without audio now, timed by reading speed, and with audio later.
6. The first tour, *Your first design: a bookshop checkout*, has nine steps and six to eight minutes of narration.
7. A tour cannot drift from the tool unnoticed: a unit test replays every tour and checks the numbers its narration
   states.

## Non-goals

- Rendering speech. This design fixes the contract that lets the existing renderer's output drop in; producing the
  audio is a later task.
- A recorded video, a quiz, a certificate, or saved progress.
- A tool for writing tours. The author edits YAML and uses the Studio's own text view to copy design text.
- A moving cursor or simulated typing. Changes to the design are applied as data.
- Replacing the narrated Studio lesson (the call–return and publish–subscribe video). It stays.

## Anti-goals

- The tour changes or loses a student's own draft, versions or preferences.
- Narration that no longer matches what the tool shows: a renamed control, a number the engine no longer produces.
- Motion that cannot be paused, narration without text, or focus pulled away from where the student works.
- A player that knows the bookshop. Everything about the example lives in the YAML file.

## Approaches

| Approach | How the script acts | Trade-off |
| --- | --- | --- |
| Robot | Presses real controls, found by their visible names, and types into fields | Most faithful, but slow to play and to write, breaks with every renamed label, and the design at a step can only be reached by replaying every press |
| Director | Changes the design as data and highlights the control a student would use | Robust, fast to jump between steps, and checkable without a browser, but menus never open on screen |
| **Both (chosen)** | Design changes are data. Views, scopes, selection, overlays and Run go through the Studio's own functions, so the screen shows what a student's press would show | Two kinds of action to document |

The third was chosen. Because every design change is data, the design at any step is computed, not replayed. That
gives three things: Continue can put the tour's design back, a student can jump to any step, and a unit test can run
every tour headlessly.

## The parts

| Part | File | Responsibility |
| --- | --- | --- |
| Tour script | `_data/studio_tours/<id>.yml` | The lesson. Nothing else knows the example |
| Tour page | `SEBook/tools/architecture-studio-tour.md` | A Studio page with `studio_tour: <id>` in its front matter |
| Panel markup and data | `_includes/architecture-studio-tour.html` | The panel's HTML and the script as inline JSON; included by the Studio include when the page names a tour |
| Script rules | `js/architecture-studio/tour-spec.mjs` | Pure. Checks a script, applies design changes, computes the scene at every cue, estimates timing |
| Player | `js/architecture-studio/tour-player.mjs` | The timeline: steps, cues, actions, play, pause, jump. No DOM; it talks to a host, a clock and a speaker |
| Targets | `js/architecture-studio/tour-targets.mjs` | Finds the element a highlight names |
| Tour UI | `js/architecture-studio/editor-tour.mjs` | The panel, the highlight, keys, and the wiring between player and editor |
| Speakers | `js/architecture-studio/tour-speech.mjs` | Silent timing now; recorded audio when the script names it |
| Styles | `css/architecture-studio-tour.css` | Panel and highlight in light, dark and print |
| Editor seam | `js/architecture-studio/editor.mjs` and the modules it mounts | A session that is not saved, and the functions the tour calls |

The script reaches the browser the way narration data does: inline JSON in the page,
`<script type="application/json" data-studio-tour-spec>`, written with `jsonify` and with `</` escaped.

## The tour page and the student's own work

- The tour has its own URL, `/SEBook/tools/architecture-studio-tour`. A later tour gets its own page.
- On a tour page the Studio runs a **session that is not saved**. It does not read the stored draft, never writes it,
  and does not read or write the stored overlay and Auto-run choices. Auto-run is on. The save status reads *The
  tour's design is not saved in this browser.*
- The assistant (ThinkMate) is off on a tour page: its button and panel are not there, and none of its stored data
  (spending ledger, preferences, keys) is read or written.
- A student's draft in the Studio is therefore untouched, whatever happens in the tour. The one way to leave data
  behind is the student's own: opening the Python run page from the Code view hands the design over as it does in the
  Studio.
- The page opens paused, showing the tour's title, its summary, *9 steps, about 8 minutes*, and **Start tour**.
  Nothing plays before that press.
- The current step is kept in the address as `#step=<id>`, so a reload or a shared link opens that step, paused at
  its start. No storage is used.
- **Exit tour** is a link to the Studio.
- The Studio's Help menu gains *Take the guided tour* above *Watch the Studio tutorial*. The start card's link
  changes from *Watch the tutorial* to *Take the guided tour*.
- Pop-out Studio windows opened from a tour page show no tour panel.

## The script

```yaml
version: 1
id: first-design
title: "Your first design: a bookshop checkout"
summary: Model a small online shop, run it, and fix the two problems the results show.
speech:                      # same meaning as in narration files
  voice: drama3-female6
  speed: 1
  pronunciations: { ms: milliseconds }
# media:                     # added when the audio exists
#   audio: /assets/audio/studio-tour-first-design.mp3
#   timing: studio_tour_first_design      # _data/explainers/<key>_timing.json
start:
  design: |                  # a complete System text; omitted means a blank design
    System "Bookshop checkout" {
      Library { }
      Deployment { }
      Workloads { Experiment { Horizon 70000 ms; Replications 8; Seed 17; } }
    }
  view: requirements
  overlays: []
steps:
  - id: types
    title: Define the component types
    cues:
      - id: orders-type
        say: >-
          The shop has three kinds of parts. Orders takes an order, has the card charged,
          has a confirmation mail sent, and then confirms.
        do:
          - view: types
          - change:
              add: |
                ComponentType Orders {
                  Port place Input Order;
                  Port charge Output Order;
                  Port mail Output Order;
                  Port confirmed Output Order;
                  On place { Outcome { Probability 1; Duration 50 ms; Emit charge; Emit mail; Emit confirmed; } }
                }
              to: Library
          - select: { type: Orders }
            at: "takes an order"
          - highlight: { panel: properties }
            label: What Orders does, as a sentence
        pause_after: 0.6
    try: >-
      Change how long Payment works and watch its card. Then add a rule of your own.
    expect:
      - { value: types.length, equals: 3 }
```

### Steps and cues

- A tour is a list of **steps**. A step has an `id`, a `title`, one or more **cues**, a `try` text for its pause, and
  optional `expect` checks.
- A cue has an `id`, the narration `say`, an optional list `do` of actions, and an optional `pause_after` in seconds
  (0.55 when omitted, as in narration files).
- Ids are lowercase, unique within their list, and permanent: a rendered audio file refers to them.
- `say` is plain written English. It is the subtitle and, later, the text that is spoken. `speech.pronunciations`
  changes only what is spoken.

### Actions

Each entry of `do` is a map with exactly one action, plus the optional keys `at` and `label`.

| Action | Meaning |
| --- | --- |
| `view: <name>` | Open a view: `requirements`, `types`, `architecture`, `availability`, `deployment`, `workloads`, `results`, or `comparison` |
| `open: { behavior: <type> }` or `{ connector: <type> }` | Open a type's diagram inside Types |
| `select: <element>` or `select: none` | Select a diagram element in the open view |
| `highlight: <target>` or `highlight: none` | Mark a control or element; `label` adds a short caption beside it |
| `change: <edit>` or a list of edits | Change the design; a list is one edit to the student, with one undo step |
| `overlay: { <kind>: on }` or `off` | Switch a diagram overlay: `allocation`, `workloads` or `results` |
| `run: simulation` | Press Run and wait until its results are shown |
| `compare: versions` | Open Compare versions, run the comparison and wait until its table is shown; needs two versions |
| `wait: results` or `wait: <seconds>` | Wait for the results that Auto-run brings after a change, or for a time. `wait: results` is only allowed where the open version has been run before; otherwise nothing would ever arrive, and the script must use `run: simulation` |
| `version: { new: <name> }` or `{ open: <name> }` | Keep the design as a version, or open one |

An **element** is one of `{ type: Orders }`, `{ component: orders }`, `{ port: orders.mail }`,
`{ connector: send-mail }`, `{ host: ShopServer }`, `{ workload: checkout }`.

A **target** is an element, or one of:

- `{ view: types }`: that view's button, or the folded *View* button when the bar is folded;
- `{ control: "Run simulation" }`: the visible button, link, switch or checkbox with that accessible name;
- `{ field: "it works for" }`: the visible form control with that label, in Properties or a sheet;
- `{ region: "Workload outcomes" }`: the visible region or group with that accessible name;
- `{ panel: properties }`: one of the workspace panels `menu`, `views`, `run`, `build`, `properties`, `path`,
  `status`, `canvas`.

Targets are found by role and name, never by CSS selector. A name matches when the accessible name equals the given
text or starts with it. A target that is not on screen gets no highlight and the tour goes on; development and test
builds log a warning.

### Changes to the design

A change is written in the Studio's own text form, the one the *Text* switch and *Model DSL* show. There are four
text edits and two commands.

| Edit | Example | Meaning |
| --- | --- | --- |
| `add` + `to` | `add: "Component orders : Orders { WaitingCapacity 32; }"`, `to: System` | Append declarations to a block |
| `set` + `in` | `set: "Mode queue;"`, `in: "Connector send-mail"` | Replace the statement with the same keyword in that block, or add it |
| `remove` + `in` | `remove: "Emit mail"`, `in: "ComponentType Orders / On place / Outcome"` | Remove the statement or block that starts with this text |
| `replace` + `with` | `replace: "Interval 1000 ms;"`, `with: "Interval 500 ms;"` | Replace text that occurs exactly once; white space is not significant |
| `watch` | `watch: { component: mailer, with: heartbeat }` | What *Watch with* does: `heartbeat` or `ping-echo` adds a new watchdog |
| `convert` | `convert: { connector: send-mail, to: message-queue }` | What the *Connector type* field does; `to` is a line (`queue`, `call`, `dispatch`) or a catalog connector |

- A block is named by the text before its `{`, such as `Library`, `Deployment`, `Workloads`, `Review`,
  `ComponentType Mailer`, `Component mailer : Mailer` or `Workload checkout`. `System` is the whole design. Nested
  blocks are joined with ` / `. The first name is looked for at the top level of the design and, if it is not there,
  one level below, so `ComponentType Mailer` needs no `Library /` in front.
- A path segment must match one block. Where several siblings have the same header (two `Outcome` blocks of one
  rule), ` #2` after the header picks the second.
- `to` and `in` may name `Review` when the design has none yet; it is created. `Library`, `Deployment` and
  `Workloads` are part of every design.
- The text form needs a host for every component. A change that adds a component also adds its `Allocate` line, and
  the host if there is none yet, as the Studio does when a student places a component.
- The edit is applied to the printed text of the open version, the result is parsed, and the design is committed
  through the editor's ordinary edit function. So validation, undo and stale results are the Studio's own.
- A command calls the same function the Studio's control calls.
- An edit that cannot be applied, or a result that does not parse, is an error of the script. The replay test finds
  it; in the browser the tour stops with *This step of the tour could not be shown.* and offers the next step.

### Timing

- A step plays its cues in order.
- A cue starts its narration and runs its actions in order. An action without `at` starts when the one before it has
  finished; the first starts with the cue. An action with `at: "<words>"` starts when the narration reaches those
  words, which must occur in the cue's `say` after the previous anchor.
- A cue ends when its narration has ended and its actions have finished, plus `pause_after`.
- Without audio, narration lasts `words / (2.6 × speech.speed)` seconds, at least 1.5 s, and word times are spread
  over that span by word length. With audio, a cue lasts from its `start` to its `speech_end` in the timing file,
  and word times are spread the same way.
- The subtitle shows the sentence being spoken, so it stays within two or three lines. The whole text of the step is
  in the panel's *Transcript*.
- The speed control (0.75×, 1×, 1.25×, 1.5×) scales narration time and, later, the audio. It does not shorten a
  simulation run.

### Scenes: the state the tour can always return to

For the start of every cue, `tour-spec.mjs` computes a **scene**: the project text (all versions), the open view and
scope, the selection, the overlays that are on, the highlight, whether a simulation has been run (`ran`), and whether
the results on screen describe the design as it is (`fresh`: a run, a comparison or awaited results came after the
last change). It does so by applying the actions before that cue as data.

The player uses scenes for four things.

- **Continue** at the end of a step shows the next step's first scene. If the student changed anything during the
  pause, their changes are set aside and the status line says *The tour's design is back.*
- **Replay step** and the **Steps** list show a step's first scene and play from there.
- **Taking over.** If the student edits the design or changes the view while the tour plays, the tour pauses and
  says *Paused, because you changed something. Continue puts the tour's design back.* Continue shows the current
  cue's scene and plays that cue again. Selecting, hovering, zooming and panning do not pause the tour.
- **Reload.** The page opens at the scene of the step named in the address.

Showing a scene whose results were fresh runs the simulation again in the background, so the results a later cue
shows are there.

### The pause at the end of a step

- The panel shows the step's `try` text under the heading *Your turn* and the primary button **Continue**.
- The whole Studio is usable: every view, the Menu, Properties, Run.
- Focus is not moved. If focus was on the panel's play button, that button is now *Continue*.
- The last step has no Continue. It offers **Open the Studio** and **Start again**.

### Checks in the script

`expect` lists what must hold for the design at the end of a step. The replay test evaluates it.

- `{ value: <path>, equals: <number|text> }` or `{ value: <path>, about: <number>, within: <number> }` reads the
  design or the run. Paths start with `design.` or `run.`; a list of records is addressed by `id`, for example
  `run.workloads.checkout.onTime` or `run.instances.mailer.availability.uptime.mean`. `run` is the engine's
  `simulated` result.
- `{ scenario: QS-1, is: Met }` reads the scenario check.

Every number a `say` text states is checked, in one of two ways.

- A **measured** number equals an `equals` or `about` value in the `expect` of its own cue, or of its step when the
  cue has none. The unit that follows it sets the scale: *seconds* compares with a value in milliseconds, *percent*
  with a fraction.
- A **given** number is one the design itself states. It is listed under `given` with its unit, as in
  `{ value: 250, unit: milliseconds }`, and counts only where that unit follows it directly in the narration.

An `expect` that reads the run or a scenario is only allowed where the scene's results are fresh, so the narration
never states a figure that nothing on screen produced. Numbers inside identifiers such as `QS-1` are not checked.
One gap remains by design: a wrong figure that happens to equal a given with the same unit passes.

## The panel

```
+------------------------------------------------------------------+
| Step 6 of 9 · Run the design                    Tour: Your first… |
|                                                                  |
| Every order waits for the confirmation mail, so only 76 of 495   |
| orders are confirmed within one second.                          |
| =================================--------                        |
|                                                                  |
| [<] [ Pause ] [Replay step] [Steps v] [1x v] [Transcript v]  Exit |
+------------------------------------------------------------------+
```

- A region named *Guided tour*, at the bottom centre of the workspace, above the status line. In reading and tab
  order it comes where it is seen, just before the status line, like the Studio's other panels. A second skip link,
  *Skip to tour*, follows *Skip to canvas*, so Pause is always two key presses away.
- Contents: the step line (*Step 6 of 9 · title*), the subtitle, a progress line for the step, and the controls
  *Previous step*, **Play / Pause** (which reads *Start tour* before the first press and **Continue** at the end of a
  step), *Replay step*, *Steps* (a list of all steps, the current one marked), *Speed*, *Transcript* and *Exit tour*.
  A *Sound* switch appears only when the script names audio.
- *Hide tour panel* shrinks it to a chip, *Tour: step 6 of 9*, with Play / Pause beside it.
- The workspace counts the panel as one of its panels: a diagram fits the area the panels leave free, and a focused
  or selected element scrolls clear of it.
- *Hide panels* leaves the tour chip on screen.
- Where panels stop floating (a short window, large text, a phone), the tour panel keeps its place in the order and
  stays in view at the bottom of the window while the workspace scrolls. A focused control is never hidden behind it.
- Text is paragraph size. The subtitle is the largest text in the panel.

### The highlight

- A ring drawn around the target's box, with the optional `label` in a small caption beside it, inside the
  workspace. It does not take pointer events, so the control under it can be pressed.
- It follows its target when the layout changes or the canvas moves.
- An element target outside the visible canvas is first brought into view, as a selected element is.
- The ring has at least 3:1 contrast against light and dark surfaces. It is a shape and a caption, so it does not
  rely on color.
- A design change made while a highlight shows pulses the ring once. With reduced motion there is no pulse and the
  ring appears without animation.
- The highlight ends with the next `highlight` action, with `highlight: none`, or with its step.

### Keys

- Space and K toggle Play / Pause while focus is inside the tour panel, as in the narration player. There are no
  page-wide single keys.
- Escape keeps its Studio meaning and never exits the tour.
- The keys are added to `/shortcuts/`.

### Screen readers

- While no audio plays, each subtitle sentence is announced politely. While audio plays, the subtitle is not
  announced.
- A step change and the start of a pause are announced in the panel's status: *Step 6 of 9: Run the design.* and
  *Your turn.* followed by the `try` text.
- Tour edits pass no notice to the Studio's status line, so each change is announced once, by the narration.

## Audio, later

- The script's `speech` block and each cue's `id`, `say` and `pause_after` mean what they mean in
  `_data/narrations/*.yml`. A step corresponds to a scene.
- When audio exists, the script names it under `media`: one MP3 for the tour and a timing file in the shape
  `scripts/render-explainer-narration.py` writes (per cue `start`, `end`, `speech_end`).
- The audio speaker plays a cue by seeking to its `start` and stopping at its `speech_end`.
- If the audio fails to load, the tour continues with silent timing and says so once in its status.
- The renderer reads `_data/narrations/<id>.yml` today. Pointing it at a tour script, or exporting a tour's cues for
  it, belongs to the audio task.

## The editor seam

`editor.mjs` mounts the tour like its other modules, `mountStudioTour(root, host)`, only when the Studio root carries
`data-studio-tour`. Nothing is put on `window`.

The host gives the tour what it needs and nothing more:

| Function | Meaning |
| --- | --- |
| `show(scene)` | Replace the project without asking and without moving focus, clear history, results and the comparison choice, open the scene's view and scope, set selection and overlays, and run in the background if the scene says a run happened |
| `apply(design)` | Commit a design as an ordinary edit; returns whether it was accepted |
| `design()` and `project()` | The open design and the whole project |
| `openView(name)`, `openScope(location)`, `select(location)` | Navigation and selection, without moving focus. The script's view names are mapped to the Studio's keys here (`deployment` is the Deployment diagram, not the Deployment forms sheet) |
| `setOverlay(kind, on)` | Switch an overlay |
| `run()` | Press Run; resolves when its results are shown, rejects when the run fails or is cancelled |
| `compare()` | Open Compare versions and run the comparison; resolves when its table is shown |
| `results()` | Resolves when the results are current |
| `newVersion(name)`, `openVersion(name)` | Versions, without the confirmation a student gets |
| `elementFor(location)` | The DOM element of a diagram element, for the highlight |
| `onStudentChange(listener)` | Called for an edit or a view change that the tour did not make |

Four things the editor does not have today are added for this: a session that is not saved (it gates the draft, the
overlay and Auto-run choices, and the assistant), a way to learn that results are current, a way to switch an overlay
off from code, and a way to select a diagram element without moving focus.

## The first tour

**Learner.** A second-year student who knows components and connectors from the lecture and has not used the Studio.

**Objective.** After the tour the student can model a small system by following the design path, read whether a
quality attribute scenario is met and why, and change one design decision to meet it.

**Example.** A bookshop's checkout. An order is taken, the card is charged, and a confirmation mail is sent. Three
component types: `Orders` (50 ms), `Payment` (250 ms), `Mailer` (600 ms). One order per second on average, at random
times. The scenario QS-1: 95% of orders are confirmed within one second.

**Why this example.** Everyone has ordered something online. The slow mail gives a real reason for the first design
decision (must the customer wait for the mail?), and a crashing mail service gives a real reason for a watchdog.

**How the steps teach.** Each step shows one idea on the real tool and then hands over. The hand-over tasks fade:
early ones name the control to change, the last ones name only the goal. The first run is preceded by a prediction,
because intuition is likely wrong here: 50 + 250 + 600 ms is less than a second, yet most orders are late.

| # | Step | What the tour does | What the student sees and hears | Your turn |
| --- | --- | --- | --- | --- |
| 1 | Say what the system must do | Opens Requirements; adds the requirement FR-1 and the scenario QS-1 | A design starts from what a customer needs and how well it must work; the scenario is the test the design must pass | Add a requirement of your own |
| 2 | Define the component types | Opens Types; adds Orders, Payment and Mailer one at a time; selects each so its rule shows as a sentence | A type says what it receives, how long it works and what it sends; the path chip moves on | Change Payment's time and watch its card; add a rule |
| 3 | Compose the architecture | Opens Architecture; places `orders`, `payment`, `mailer` (on the automatic host `Host1`, as the Studio does); connects `charge` and `mail` as blocking calls; selects a connector | Components are instances of types; a connector's type says who waits for whom | Select the mail connector and read what *Blocking call* means for each side |
| 4 | Deploy it | Opens Deployment; replaces the automatic host with `ShopServer`, `PaymentServer` and `MailServer`, one component on each; switches the *Allocation* overlay on in Architecture, then off | Components need machines; the overlay shows another view's facts on the diagram | Give ShopServer a second processing lane |
| 5 | Describe the load | Opens Workloads; adds `checkout` (one order per second, deadline 1 s) and the observation `mailed`; links QS-1 to it | A workload says how the system is used and what response is needed | Halve the time between orders |
| 6 | Run it | Asks for a prediction, pauses four seconds, presses Run; opens Results; switches the *Results* overlay on in Architecture | 76 of 495 orders on time, QS-1 missed. Orders is held 900 ms per order: 250 ms waiting for Payment, 600 ms for the Mailer | Find what holds Orders up. Would a second lane on ShopServer help? Try it |
| 7 | Improve one decision | Makes a new version `queued`, so the design so far stays as version `main`; changes the mail connector to *Queued*; runs Compare versions | 495 of 495 on time, QS-1 met, mean 371 ms. The mail goes out about 1.4 s after the order. One decision changed, and the comparison shows its effect | Double the load. Which component is the next bottleneck? |
| 8 | Plan for failure | Opens Availability; gives `mailer` a mean time to failure of 20 s and a startup time of 2 s; runs; adds a heartbeat watchdog; runs; shows the watchdog in Deployment | Without a watchdog the Mailer is up 45% of the time and 219 of 495 mails go out. With it: up 87%, back after 3.5 s on average (1.5 s to notice, 2 s to start), 418 mails | Mails that arrive while the Mailer is down are still lost. Find a connector that keeps them, and check how many go out |
| 9 | Where to go next | Opens the design path; shows *Improve* and the Menu's *Styles and tactics* | The path is a loop: requirement, change, run, compare | Open the Studio and model a system of your own. Suggested: a photo upload with thumbnails |

The numbers come from the engine as it is on 2026-12-07, with the experiment *Horizon 70000 ms, Replications 8, Seed
17*, the workload *poisson, Interval 1000 ms, Until 60000 ms, Deadline 1000 ms* and the observation
*mailed At mailer.sent, Deadline 5000 ms*:

| Design | Orders on time | Mean response | Mails sent | Mailer up |
| --- | --- | --- | --- | --- |
| Both connectors are blocking calls | 76 of 495 (15.4%) | 3,091 ms | 495 | – |
| Mail connector is *Queued* | 495 of 495 | 371 ms | 495 | – |
| Mailer fails, no watchdog | 495 of 495 | 371 ms | 219 | 44.9% |
| Mailer fails, heartbeat watchdog | 495 of 495 | 371 ms | 418 | 87.3% |
| The same with a message queue (step 8's task) | 495 of 495 | 371 ms | 462 | 87.3% |

The script states these numbers and lists each one under `expect`.

Two findings from trying the example, which shaped it:

- A ping/echo watchdog with its default 200 ms timeout restarts the Mailer needlessly, because a ping waits behind a
  600 ms mail job. The tour uses a heartbeat watchdog. The ping/echo effect is a good topic for a later tour.
- The scenario metric *recovery* does not count a component's repairs, so the tour reads availability from the
  component's results, not from a second scenario.

The narration is written when the script is built, following `narration-authoring` for speech text and
`cs-tutorial-design` and `pedagogical-advisor` for the teaching. Numbers are written as digits with the unit spelled
out (*250 milliseconds*), because students compare the subtitle with the screen.

## Constraints

- Project rules in `CLAUDE.md`: WCAG 2.2 AA on every page, readable text at paragraph size (no `rem` for text),
  presentation in CSS modules only, light, dark and print coherent, the AI-training opt-out on every page.
- No new browser storage. The tour page reads and writes none of the Studio's keys.
- Nothing plays before the student presses Start. Everything that moves can be paused.
- The page works at 320 CSS pixels wide. On a phone a highlight whose target is folded into a menu is skipped; the
  subtitle still says what happens.
- The tour panel and the highlight do not print.
- The engine and the document model are not changed.

## Left to the builder

- Markup and CSS of the panel and the highlight, and how the UI module is split.
- How the text edits find blocks: with the text form's own syntax module or a small scanner of braces, strings and
  comments.
- How the editor reports that results are current, and how the unsaved session is passed to the modules that store
  preferences.
- The exact wording of the narration, within the step table above.
- How the browser test moves through time: by the browser's clock control or by jumping between steps. No test-only
  switch is added to the product.

## Verification

- Unit tests for the script rules: every action and edit form, each error with the place it names, scenes, timing,
  word anchors.
- Unit tests for the player with a fake clock, host and speaker: play, pause, end-of-step pause, Continue, replay,
  jump, taking over, a failed run, a cue that waits for results.
- A unit test that replays every file in `_data/studio_tours/`: every change applies, every design is valid, every
  run is possible where the script runs, every `expect` holds, every `at` occurs in its `say`, and the first tour's
  estimated narration is between five and ten minutes.
- Browser tests on the tour page: nothing plays before Start; a step plays, highlights its targets and pauses;
  Continue puts the tour's design back after an edit; an edit during play pauses the tour; a reload opens the step
  in the address; every highlight of the first tour finds its target at desktop size; the stored draft is the same
  before and after.
- The WCAG audit, the print audit and the opt-out check on the tour page; `/shortcuts/` lists the keys.
