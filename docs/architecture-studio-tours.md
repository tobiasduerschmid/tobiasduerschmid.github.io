# Write a guided tour of Architecture Studio

A guided tour plays a short lesson inside the live Studio: a narration in subtitles, the design changing as the
narration says, a ring around the control the narration is about, and after every step a pause in which the student
tries it. The lesson is one YAML file, the **script**. This page describes the script as the code reads it. The
student's side of the tour is in [Architecture Studio: Take the guided tour](architecture-studio.md#take-the-guided-tour).

The first tour is [`_data/studio_tours/first-design.yml`](../_data/studio_tours/first-design.yml), played on
`/SEBook/tools/architecture-studio-tour`. Read it next to this page. The second,
[`_data/studio_tours/plan-for-failure.yml`](../_data/studio_tours/plan-for-failure.yml), played on
`/SEBook/tools/architecture-studio-tour-plan-for-failure`, starts from the design the first one ends with (its version
`queued`, opened as `main`) and teaches availability: a milestone, an availability scenario, a failure model, a heartbeat
watchdog and what it still loses.

## The parts

| Part | File | What it does |
| --- | --- | --- |
| Script | `_data/studio_tours/<id>.yml` | The lesson. Nothing else knows the example |
| Tour page | `SEBook/tools/architecture-studio-tour.md`, `…-tour-plan-for-failure.md` | A Studio page whose front matter names the script |
| Panel and data | `_includes/architecture-studio-tour.html` | The panel's markup, and the script as inline JSON (`data-studio-tour-spec`) |
| Script rules | `js/architecture-studio/tour-spec.mjs` | Pure: checks a script, applies its changes as data, computes the scene at every cue, times the narration, checks the narrated numbers |
| Text edits | `js/architecture-studio/tour-text-edits.mjs` | Applies `add`, `set`, `remove` and `replace` to a design's text |
| Player | `js/architecture-studio/tour-player.mjs` | The timeline: steps, cues, actions, Play, Pause, jumps, seeks. No DOM |
| Host | `js/architecture-studio/tour-host.mjs` | Maps the script's names (views, elements, scopes) to the editor's |
| Targets | `js/architecture-studio/tour-targets.mjs` | Finds the element a highlight names |
| Highlight | `js/architecture-studio/tour-highlight.mjs` | Draws the ring and its caption |
| Forms | `js/architecture-studio/tour-form.mjs`, `tour-form-timing.mjs` | Fills in and saves a Studio form, or Properties' fields that save themselves, for a change with `by`, at a pace a viewer can follow; the pace and its estimate |
| Controls | `js/architecture-studio/tour-controls.mjs` | Does every other action through the Studio's real controls (its `controlPath`), checks they did it, and falls back to the direct call |
| Student's work | `js/architecture-studio/tour-delta.mjs` | What the student changed, kept as operations and laid over every scene. Pure |
| Questions | `js/architecture-studio/editor-tour-confirm.mjs` | The panel's question before a step would lose something of the student's |
| Panel | `js/architecture-studio/editor-tour.mjs` | The panel, its keys, the address, and the wiring of player and Studio |
| Control bar | `js/architecture-studio/editor-tour-bar.mjs` | The narration players' bar in the panel: position line with a segment per step and the section tooltip, main button, back and forward 5 seconds, time, mute |
| Speech | `js/architecture-studio/tour-speech.mjs`, `editor-tour-sound.mjs` | Silent timing, or the recording when the script names one |
| Styles | `css/architecture-studio-tour.css`, `css/narration-control-bar.css` | Panel, chip and ring in light, dark and print; the control bar's shapes, shared with the narration players |
| Replay test | `scripts/tests/architecture-studio-tours.test.js` | Plays every script against the engine |

## Add a tour page

1. Write the script as `_data/studio_tours/<id>.yml`. Its `id` must equal the file name; the replay test checks this.
2. Add a page under `SEBook/tools/` with this front matter and body (the first tour's page is the model):

   ```markdown
   ---
   title: "Architecture Studio tour: <what it teaches>"
   layout: sebook
   permalink: /SEBook/tools/architecture-studio-tour-<name>
   description: <one sentence for search results>
   architecture_studio: true
   tour_menu_label: <the Help menu's link text>
   studio_tour: <id>
   ---

   {% include architecture-studio.html %}

   <script type="module" src="{{ '/js/architecture-studio/editor.mjs' | relative_url }}?v={{ site.asset_version }}"></script>
   ```

   `studio_tour` is what makes it a tour page: the Studio include then adds the panel, the highlight layer and the
   *Skip to tour* link, leaves out the assistant and the start card's tour link, and runs a session that is not saved
   (no stored draft, overlays or Auto-run choice is read or written; Auto-run is on).
3. The page is linked from two places by itself, from every page whose front matter names a script, in the order of
   the script files' names: the Studio's Help menu, by `tour_menu_label` (the script's title when it is left out), and
   the tour panel of every other tour page, under *More guided tours* (before the start and at the end), by the
   script's title. The empty canvas's start card links to the first tour only, the place for a newcomer.
4. A tour that continues another starts from that tour's end: copy the design of the version it continues from into
   `start.design` (the script holds one design, as text), and add a test like *plan-for-failure: starts from the design
   the first tour ends with* to the replay test, so the two cannot drift apart.
5. Run the replay test (below). It picks up every file in `_data/studio_tours/` without being told.

## Where the panel sits, and Full screen

Where the Studio's panels float (wider than 680 px and at least 560 px tall), the tour panel floats over the workspace
just above the bottom row (the design path and the canvas panel), centred in the room left of Properties. It adds
nothing to the bottom row, so the Studio's sheets, canvas, build bar and Properties keep the size they have on the
Studio page (`rowInsets` in `editor-panels.mjs`; the panel's cover goes into `--studio-cover-bottom` instead of
`--studio-inset-bottom`), and Properties reaches down to the bottom row beside the panel. While the narration plays the
panel is compact (step line, subtitle, control bar); a turn's block opens inside it, at most about three fifths of the
room between the rows (`--studio-float-room`), and scrolls beyond that, keyboard reachable, without chaining its
scrolling to the page. What the panel covers of a sheet stays reachable: sheets have that much room and scroll padding
at their end. Bottom centre was kept at every width: a side position would cover Properties or the build bar, which
the tour points at most. Where the panels sit in the flow (a phone, a short window, large text, 200 % zoom), the panel
keeps its place at the end of the workspace as before; Hide tour panel, dark mode and print (no panel) are unchanged.

**Start tour** puts the Studio into its own Full screen mode by pressing its Full screen button
(`editor-tour-full-screen.mjs`), so the page's header, footer and scrolling are out of the way. A tour opened at a step
from the address starts paused and enters the mode on the first Play press. Where the browser refuses its full screen,
the Studio fills the window instead and nothing is said. The student can leave the mode at any time (the Full screen
button, Escape, as the Studio's Escape order has it); the tour goes on in the page and no later Play enters it again.
**Start again** enters it again. **Exit tour** and **Open the Studio** leave it, but only if the tour entered it. Focus
stays on the main button throughout.

## The script

```yaml
version: 1                       # required, always 1
id: first-design                 # lowercase letters, digits, hyphens; equals the file name
title: "Your first design: a bookshop checkout"
summary: Model a small online shop, run it, and fix the two problems the results show.
speech:                          # optional; the same meaning as in _data/narrations/*.yml
  voice: drama3-female6
  speed: 1                       # also scales the silent timing
  pronunciations: { QS-1: Q S one }   # changes only what is spoken, never the subtitle
media:                           # optional; only once the recording exists (see Audio)
  audio: /assets/audio/studio-tour-first-design.mp3
  timing: /assets/narration/studio-tour-first-design-timing.json
given:                           # optional; the example's own numbers (see Checks)
  - { value: 250, unit: milliseconds }
start:
  design: |                      # a whole System text; left out, the tour starts from a blank design
    System "Bookshop checkout" {
      Library { }
      Deployment { }
      Workloads { Experiment { Horizon 70000 ms; Replications 8; Seed 17; } }
    }
  view: requirements             # default architecture
  overlays: []                   # overlays switched on at the start
steps: [...]
```

`checkTour` in `tour-spec.mjs` checks all of this and names the place of the first fault, such as
`steps[2].cues[0].do[1]: Unknown view "types".` A page whose script has a fault shows *This step of the tour could not
be shown.*, offers nothing to play, and logs the fault to the console.

### Steps and cues

A **step** has:

- `id`: lowercase letters, digits and hyphens, unique in the tour. It appears in the address (`#step=<id>`) and in
  the recording's timing, so do not rename it once the audio is rendered.
- `title`: shown in the step line, *Tour step 3 of 9 · Compose the architecture*, and in the Steps list.
- `cues`: one or more.
- `try` or `turn` (exactly one): what the student does when the step ends. `try` is a free text shown under *Your
  turn*; name controls as the screen shows them, and the view they are in when the step does not end there. `turn` is
  a task with checks, questions, or both; see [Turns](#turns).
- `expect` (optional): checks on the design at the step's end; see [Checks](#checks).

A **cue** has:

- `id`: unique in its step, permanent for the same reason.
- `say`: the narration, plain written English. It is the subtitle, sentence by sentence, the step's Transcript, and
  later the spoken text. A subtitle sentence ends at `.`, `!` or `?` before a space, so an abbreviation such as *e.g.*
  splits a sentence in two: write it out (*for example*).
- `do` (optional): a list of actions.
- `pause_after` (optional): seconds of quiet after the cue, 0 or more; 0.55 when left out. It is divided by the
  student's Speed, like the narration.
- `expect` (optional): checks on the design after the cue's actions.
- `opens_turn: true` (optional; only on the last cue of a step with a `turn`): the cue reads the turn's instructions
  aloud. When it starts, the *Your turn* block is shown and the turn's `show` is ringed; the student may work in the
  turn meanwhile without pausing the tour, and the main button reads Continue (it ends the cue and goes on). It is an
  ordinary cue on the timeline (audio, subtitles, seeking). Once the step ends, **Read the task again** in the turn
  plays it once more without moving the tour. With `rules: teaching`, every step with a turn has one, and it names the
  turn's `show`.

Write the narration as the [narration-authoring skill](../.agents/skills/narration-authoring/SKILL.md) says: one idea
per cue, numbers as digits with the unit spelled out (*250 milliseconds*, *95 percent*), and the names of views and
controls as the screen shows them (*the Components view*, *Run simulation*).

### Actions

Each entry of `do` has exactly one action, and may add `at` (any action), `label` (a highlight only), `by` (an action
that presses controls, see [Through the real controls](#through-the-real-controls)) and `unspoken` (see
[The teaching rules](#the-teaching-rules)).

| Action | What it does |
| --- | --- |
| `view: <name>` | Opens a view: `requirements`, `components`, `architecture`, `availability`, `deployment`, `workloads`, `results`, `comparison` or `tactics` (Styles and tactics). It clears the scope and the selection. Presses the view's button |
| `open: { behavior: <type> }` or `open: { connector: <type> }` | Opens a component type's behavior diagram, or a connector type's diagram, in Components |
| `select: <element>` or `select: none` | Selects a diagram element in the open view by pressing its own button on the canvas, or a requirement or scenario by pressing its entry in the Requirements list, and brings it into view |
| `highlight: <target>` or `highlight: none` | Rings a control, field, region, panel or element; `label` adds a caption beside the ring. A highlight lasts until the next one or the end of its step |
| `change: <edit>` or a list of edits | Changes the design of the open version; a list is one change, with one Undo step. See [Changes](#changes-to-the-design) |
| `overlay: { <kind>: on }` or `{ <kind>: off }` | Switches a diagram overlay: `allocation`, `workloads` or `results`. Presses Overlays, then the overlay's checkbox, and closes Overlays |
| `run: simulation` | Presses Run simulation and waits until the results are shown |
| `compare: versions` | Presses the Version control and Compare versions, then starts Run and compare and waits for its table. Needs two versions |
| `press: <target>` | Presses a control (any target, such as `{ control: Tactic catalog }` or `{ port: checkout.charge }`) and changes no scene. A disclosure that is already open is not pressed again |
| `wait: results` | Waits for the results Auto-run brings after a change, without opening Results. Allowed only where the open version has been run with `run: simulation` before, because Auto-run never starts for a version that has never run (a comparison is not a run of the open version). When the student has switched Auto-run off, the tour keeps that choice and runs the design in the background itself, so the wait still ends |
| `wait: <seconds>` | Waits that long (a positive number) |
| `version: { new: <name> }` | Keeps the design as a new version with that name and opens it; the version that was open keeps its name. Presses Menu, New version from this one, types Version name, presses Create version |
| `version: { open: <name> }` | Opens a version. Presses the Version control, then the version's radio button under Versions |

YAML 1.1, which Jekyll reads, turns `on` and `off` into `true` and `false`; both spellings are accepted.

### Targets

An **element** names a part of the diagram: `{ type: Orders }`, `{ component: orders }`, `{ port: orders.mail }`,
`{ connector: send-mail }`, `{ host: ShopServer }` or `{ workload: checkout }`. `select` takes only elements. A
highlighted element is ringed on the canvas, and the canvas brings it into view as it does a selected element.

A highlight may also name something on screen outside the diagram. `tour-targets.mjs` finds it by role and name, never
by a CSS selector the script writes:

| Target | Finds | By |
| --- | --- | --- |
| `{ view: <name> }` | That view's button in the views bar, or the folded *View* button when the bar is folded | The view name, as in `view:` |
| `{ control: "Run simulation" }` | A button, link, switch, checkbox or `summary` (the toggle of Overlays, Steps and the like) | Its accessible name: `aria-labelledby`, `aria-label`, its text, its `title` |
| `{ field: "it works for" }` | A text field, number field, `select`, `textarea` or combobox | Its `<label>`, `aria-labelledby` or `aria-label` |
| `{ region: "Workload outcomes" }` | A region, group, `section` or `fieldset` | `aria-label`, `aria-labelledby`, or a fieldset's `legend` |
| `{ panel: properties }` | A workspace panel: `menu`, `views`, `run`, `build`, `properties`, `path`, `status` or `canvas` | The panel's name in the workspace (`data-studio-float`) |
| `{ path: Workload }` | One step of the design path: its entry in the path's list while the list is open, else the path's summary line (*Step 6 of 8: Workload*) when it names that step; `{ path: summary }` is the summary line whatever it names | The step's label as the path shows it |
| `{ region: "Where the time goes", row: checkout }` | One row of a table in that region; add `cell: <column>` for that row's cell under the column of that header | The row's first cell; the column's header |
| `{ card: Introduce concurrency }` | A card (a list item or article), such as one of the tactic catalog | Its heading (`aria-labelledby`) or `aria-label` |
| `{ requirement: FR-2 }`, `{ scenario: QS-1 }` | That entry of the Requirements list | Its id |

- A name matches when it equals the script's text or starts with it, white space collapsed. `{ control: Version }`
  finds *Version: queued*; `{ control: QS-1 }` finds the button *QS-1 · Performance …*. Write enough of the name to
  make it the first match.
- The first match on screen wins, in page order. *On screen* means laid out and not inside a `hidden` or `inert`
  element; the tour's own panel is never a target.
- A target outside the canvas that lies below or above the visible part of its panel, such as a field low in
  Properties, is shown by scrolling only the panels that scroll it: the panel itself and, where the panels sit in the
  flow of the workspace (a short window, large text, a phone), the workspace, clear of the tour panel that stays in
  view there. For a diagram element the canvas moves its own camera; where the workspace scrolls, the workspace first
  brings the canvas into view. Nothing else scrolls, and focus never moves.
- The reveal happens when the target is ringed, and again when a panel changes size while it is ringed (a subtitle
  growing the tour panel, results arriving), until the student scrolls, presses a key or presses a pointer in the
  Studio. From then on nothing pulls the view back, so a student who paused and scrolled away stays where they are.
- A ring surrounds only the part of its target the student can see: the part inside every ancestor that scrolls or
  clips it, and inside the window. A region taller than its panel is ringed only where the panel shows it; a target
  clipped wholly out of sight (scrolled away in a list, hidden by a squeezed sheet) gets no ring at all, never one in
  the wrong place, and development and test builds log *The guided tour's highlight target is clipped out of sight:*
  once per target. Sheets keep scroll padding for the part the tour panel covers, so a revealed target stops clear of
  it.
- A target that is not on screen gets no ring, and the tour goes on. Development and test builds (the panel carries
  `data-studio-tour-warnings`) log the warning *The guided tour's highlight target is not on screen:* with the target,
  and *The guided tour's highlight is drawn outside the visible workspace:* when a ring, as drawn by `show` or after a
  design change, lies wholly outside the part of the workspace the window shows. The browser test *every highlight of
  the first tour finds its target* plays every step and fails on either warning; copy it for a new tour.
- A Properties field shows only while its element is selected, so `select` first. A control that waits in the Menu
  (see *This view* in the Studio guide) is not on screen at narrower widths: prefer a target the top row keeps.
- A name that occurs twice on screen needs `in`: *Components* is a view's button and the build bar's, so the build
  bar's is `{ control: Components, in: Add to }` (the build bar is the group *Add to …*). A control inside a closed
  disclosure (a card of a closed tactic category) is not on screen until a `press` opens it.

### Changes to the design

A change is written in the Studio's text form, the one *Text* and *Model DSL* show
([Edit as text](architecture-studio.md#edit-as-text)). There are four text edits and two commands.

| Edit | Example | What it does |
| --- | --- | --- |
| `add` + `to` | `add: "Component orders : Orders { WaitingCapacity 32; }"`, `to: System` | Appends statements to a block |
| `set` + `in` | `set: "Mode queue;"`, `in: Connector send-mail` | Replaces the statement with the same keyword in that block, or appends it; refused when the keyword occurs twice there |
| `remove` + `in` | `remove: Allocate orders`, `in: Deployment` | Removes the one statement or block whose header is this text or starts with it followed by a space |
| `replace` + `with` | `replace: "Interval 1000 ms;"`, `with: "Interval 500 ms;"` | Replaces text that occurs exactly once in the design's text; white space need not match |
| `watch` | `watch: { component: mailer, with: heartbeat }` | What *Watch with a watchdog* does: adds a new `heartbeat` or `ping-echo` watchdog for the component |
| `convert` | `convert: { connector: send-mail, to: message-queue }` | What the *Connector type* field does; `to` is `queue`, `call`, `dispatch` or a catalog connector |

- A block is named by its header, the text before its `{`: `System` (the whole design), `Library`, `Deployment`,
  `Workloads`, `Review`, `ComponentType Mailer`, `Component mailer : Mailer`, `Connector send-mail`,
  `Workload checkout`. Nested blocks are joined with ` / `, as in `ComponentType Orders / On place / Outcome`.
- The first segment is looked for among the design's blocks and, when it is not there, one level further in, so
  `ComponentType Mailer` needs no `Library /` in front.
- Each segment must name one block. Where siblings share a header (two `Outcome` blocks of one rule), ` #2` after it
  picks the second.
- `to` or `in` may name `Review` while the design has none; it is created.
- A component type's purpose and responsibilities are statements like any other, first in the type:
  `Purpose "…";` and `Responsibility does "…";` (or `knows`, `decides`).
- The text form needs a host for every component. A change that adds components adds their `Allocate` lines too, and a
  host when there is none yet: the first tour adds `Host Host1 { Lanes 1; MeanFailure never; MeanRepair never;
  IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }`, the host the Studio makes when a student places a component.
- A list applies its text edits one after another to the text, and parses the text only before a command and at the
  end, so the steps in between need not be designs: the first tour's deployment step removes `Host1` and its
  `Allocate` lines and adds three hosts in one change.
- In the browser the result is committed through the Studio's own edit function, so validation, Undo and stale
  results are the Studio's. An edit that cannot be applied, or a result the Studio refuses, is a fault of the script:
  the replay test reports it, and in the browser the step says *This step of the tour could not be shown.* and Continue
  goes on to the next step.

#### Showing a change through a form: `by`

A `change` may carry `by`, which says how the Studio shows it being made: through its own form, as a student would.

```yaml
- change:
    add: 'Requirement FR-1 { Title "A customer can place an order and receives a confirmation mail"; }'
    to: Review
  by:
    open: { control: "+ Functional requirement" }      # the control that opens the form
    fill:                                               # its fields, in order, by their labels
      - { field: Title, text: A customer can place an order and receives a confirmation mail }
    submit: { control: Save functional requirement }    # the control that saves it
    submit_at: Saving it                                # optional: the words at which it is saved
  at: We press
```

- `open` and `submit` are targets as a highlight names them; each `fill` entry names a field by its label as the
  screen shows it and gives `text` to type or `choose`, the text an option of a select starts with. Write the label in
  full: a name also matches a longer label it starts with, so *Response* would find *Response measure*.
- The text edit stays the source of truth: scenes, the replay test and the number check use it and ignore `by`. Write
  the edit so it says exactly what the form saves; the first tour's requirement and quality attribute scenario do.
- `submit_at` (optional) names words of the cue's narration, after the change's own `at`, at which the form is saved,
  so the save happens as the narration says it; without it the form is saved as soon as it is filled in.
- In the browser the tour presses `open`, rings each field and types its text a few characters at a time on the tour's
  clock (all at once under *reduce motion*), then rings and presses `submit`. Pause holds the typing. Everything it
  presses or types is the tour's, not a student's change. Typing needs no focus (the value is set and its input event
  sent), so the tour moves none: the focus the opening form or the save takes goes straight back to where it was, and
  K and Space keep working in the tour panel. Focus the student moved elsewhere stays there.
- A requirement form with the student's unsaved edits stays theirs: the tour opens no form then, applies the change
  as written, and leaves the student's form and text as they were.
- The student closing the tour's form while it is filled in (its Cancel, during a pause) is a change of theirs: the
  tour pauses as for any other, and Continue plays the cue again.
- A scene that is restored (the start of a step after a jump or `#step=`, or of a cue after Continue) is shown
  directly, typed into no form; only a cue as it plays fills its form in.
- When a target or field is missing, the form refuses to save (a required field left empty), or the saved design
  differs from the edit's, a form left open is cancelled with its own Cancel and the edit is applied as written, so the tour stays right; development and test builds warn *The guided tour's form did
  not make the change, so the script's change is applied:*, which the first tour's walk test fails on. Where the
  Studio puts a new element on the canvas is its own choice: the comparison leaves the layout out.

##### Fields that save themselves: `by` without `submit`

Properties has no form that is saved as a whole: each field saves itself when the student presses Enter in it, and a
choice or a press does what it does at once. A `by` without `submit` drives such controls. The first tour makes the
type Orders this way:

```yaml
- change:                                          # the starter type the press adds
    add: |
      ComponentType Component1 {
        Port receive Input Event;
        Port send Output Event;
        On receive { Outcome { Probability 1; Duration 10 ms; Emit send; } }
      }
    to: Library
  by:
    open: { control: Define a component type }      # a press alone makes this change
  at: We press
- change: { replace: "ComponentType Component1 {", with: "ComponentType Orders {" }
  by:
    fill:                                           # the field is on screen already: no open
      - { field: Component type ID, text: Orders }
  at: we name it
- change: ...
  by:
    open: { control: Add responsibility }
    fill:
      - { field: Responsibility, in: New responsibility, text: has the card charged for each order }
      - { press: Add responsibility }               # a control pressed between fields
      - { field: Kind, in: New responsibility, choose: Decides }
```

- Each field the tour types into is saved with Enter, as a student saves it there (in a one-line field of a form that
  leaves Enter alone, that is the browser's submission of the form, which saves Properties). Only the whole text is
  announced to the field, so a field that saves a short while after the last keystroke never saves a part of it.
- `{ press: <name> }` presses the control of that name, ringed first. A disclosure that is already open (a `summary`
  of an open `details`, or a control with `aria-expanded="true"`, such as Elements while its box is open) is not
  pressed again, so it stays open; `open` follows the same rule.
- `in: <name>` (on a field or a press) looks for it inside the region, group or fieldset of that name, as
  `{ region }` finds one. Use it where a label recurs: each port of a type has its own *Port ID*, in the group
  *Input port receive* or *Output port send*, and the new responsibility's fields are in *New responsibility*.
  Properties is drawn anew after every save, so a group named after a port is named after its new ID once renamed.
- `open` may be left out when the fields are on screen already, and `fill` when the press makes the change. A
  `submit_at` needs `submit`.
- Split a long making into several changes, each with its own `at`, so what is typed keeps pace with what is said:
  every change is checked on its own, and each is one or more Undo steps, as the student's own would be.
- A press that takes focus (Define a component type puts it in the new type's name, Add responsibility in the new
  row) gives it straight back, as with a form. An empty new responsibility stays open when focus leaves Properties
  altogether, so it survives that.
- The rule for a student's own unsaved requirement form is the same: the tour then presses nothing and applies each
  change as written.

##### Each field on its words: `at` in `fill`, `look`, and targets to press

- Every entry of `fill` may carry its own `at`: the entry is ringed and done when the narration reaches those words, or
  as soon as the entry before it has finished, if that is later; entries never overlap. The first entry's words may be
  the action's own (`at: We press` on both), each later entry's come after the one before, and `submit_at` after them
  all. So a long form is one cue whose narration goes through it field by field.
- `{ look: <name> }` rings a field, control or group of an open form by its name and holds it 0.8 s without changing it
  (*Stimulus workload stays at Link later*).
- `{ press: <name> }` presses a control by its name; `{ press: <target> }` presses any target, such as a port on the
  canvas, `{ press: { port: checkout.charge } }` (its button is named *charge Out · Event, output on checkout*), a
  diagram element (the button that selects it), a `summary` or `{ scenario: QS-1 }`.
- `{ close: <name> }` presses a disclosure only while it is open, to close what the tour opened (Overlays after its
  checkbox, so the popover does not stay over the Studio).
- An entry may add `unspoken: <reason>` to leave its control unnamed by the narration (see the teaching rules).

#### Through the real controls

Every action that the Studio offers a control for presses that control in sight (rule W4 of the
[teaching design](superpowers/specs/2026-12-08-architecture-studio-tour-teaching-design.md)): ringed, held 0.8 s and
pressed, at the pace of [the editing](#pace-of-the-editing). Each action's path is its `controlPath` in
`tour-spec.mjs` (the Actions table says which controls); an action may give its own path with `by`, written as for a
change, where the script wants another (*Open styles and tactics* in the design path rather than the Menu):

```yaml
- view: tactics
  by:
    open: { control: Open styles and tactics }
    fill:
      - { press: Tactic catalog, at: open Tactic catalog }
  at: We press Open styles and tactics
- compare: versions
  by:
    open: { control: Version }
    fill:
      - { look: Versions, at: Its list shows }
      - { press: Compare versions, at: We press Compare versions }
      - { press: Run and compare, at: press Run and compare }
  at: We press the Version control
```

- A view's button that the top row has folded into its *View: …* button is pressed through that button. A view that
  waits in the Menu needs a `by` that opens the Menu.
- The last press of `run` and `compare` starts what they start, and the tour waits for it: Run simulation is pressed
  and its results awaited; Run and compare is ringed and held, and the comparison starts through the Studio's own
  function behind that button, so its runs stay quiet in the status lines as the tour's and the tour hears when its
  table is shown.
- After the presses the tour checks that they did what the action means (the view is open, the element selected, the
  overlay switched, the version made from the design that was open, or opened), comparing designs without canvas
  positions. When a control cannot be found or the presses did something else, the action is done by the Studio's
  direct call, and development and test builds warn *The guided tour's controls did not do the action, so it is done
  directly:*.
- While a requirement form holds the student's unsaved edits, the tour presses nothing; every action is done directly.
  A form the tour itself is filling in is the tour's, not the student's draft (`studentHasDraft` in `editor-tour.mjs`).
- Focus goes back after every press, choice and Enter; where the pressed control's view closed, to the tour's main
  button. Entries done at once after a seek keep giving focus back for a second, since the form they open may draw a
  moment later while the tour is paused.
- A turn's `complete` that runs, compares or makes or opens a version does so through the same presses, at the same
  pace, without words to wait for.

### Timing

- A step plays its cues in order. A cue starts its narration and its first action together; each action without `at`
  starts when the one before it has finished.
- `at: "<words>"` starts the action when the narration reaches those words. They must occur in the cue's `say`, after
  the previous anchor of the same cue.
- A cue ends when its narration has ended and its actions have finished, then waits `pause_after`.
- Without a recording, a cue lasts its word count / (2.6 × `speech.speed`) seconds, at least 1.5, and the time is
  spread over the words by their length, so anchors land near their words. With a recording, a cue lasts from its
  `start` to its `speech_end` in the timing file, and anchors and subtitle sentences fall on their words as the
  recording says them (its `words`); only words the transcript missed are placed by length.
- The panel's Speed (0.75×, 1×, 1.25×, 1.5×, 2×, 2.5×) scales the narration, never a simulation run. Runs and
  comparisons take as long as they take: the player waits for them. A change takes effect at once, in the cue that
  plays (`setSpeed`): the cue's time runs at the new rate from that moment, so the rest of its narration (the
  recording's playback rate), its subtitles and anchors, the typing and holds of a form, its waits and its pause all
  follow, paused or not, in a turn being finished and while a run is awaited; nothing is played again or skipped.
- The page shows the length, *9 steps, about 8 minutes* for the first tour: the silent narration time and every
  `pause_after`, without runs or the typing into forms.

### Pace of the editing

A change with `by`, and every action through its controls, is made one action at a time, slow enough to follow (`tour-form-timing.mjs`; every time scales with
the Speed setting): the control is ringed and held 0.8 s before its first keystroke or press; a press that opens
something is followed by 0.6 s; a chosen option shows for 0.6 s; text is typed at 13 characters a second, one character
at a time, at most 3.5 s per field (a longer text is typed faster to fit); a finished field is held 0.5 s before it is saved or the next one starts; a form saved as a whole looks at its
save control for 0.8 s and, with `submit_at`, waits for those words; a `look` is its 0.8 s hold alone. A view whose
button is folded into *View: …* takes one press more than the timeline counts. Under reduced motion the holds stay and each text
is set at once. A cue lasts its narration or its actions, whichever ends later, so editing may run past the speech;
the next cue then waits, with the subtitle still shown, and an action whose `at` words came while the previous one
still ran starts as soon as it ends.

The teaching rule that a cue's editing ends at most one second after its speech is checked at 1×. Every hold, typing
step and wait is on the cue's time, as the narration is, so at any Speed both shrink by the same factor and the margin
does too: at 2.5× an editing that ends 1 s after the speech at 1× ends 0.4 s after it.

### The timeline and seeking

The panel's time, position line and back and forward buttons use one **timeline** of the whole tour, in milliseconds
at 1× (`tourTimeline` in `tour-spec.mjs`): every cue lasts its narration (as the speaker measures it: the recording's
`start` to `speech_end`, or the silent estimate) or its actions, whichever ends later, then its `pause_after`; the
cues follow one another through all steps, and the student's turns take no time. Within a cue, `cueSchedule` places
each action as the player starts it (an action with `at` on its words, the others after the one before), takes
`wait: <seconds>` as that long, an action that presses controls as long as its presses and editing
(`formSchedule`), each fill entry with an `at` no sooner than its words and a form no shorter than its `submit_at`
words, and runs, comparisons and results themselves as instant. The cue's time runs at the student's speed, so the narration, the
pauses, the waits and the editing all scale with it. The page states the tour's length from this timeline as it is
before the recording arrives (*about 9 minutes*); the replay test checks that the recording's timeline is less than a
minute from it, so the stated minutes are never more than one away from the bar's.

The position line has a segment per step and the narration players' section tooltip (the markup of
`_includes/narration-player-controls.html`, its presentation in `css/narration-control-bar.css`): hovering the line
shows *Step 5 of 9 · Describe the load* and the time under the pointer, following it; focus on the line shows it at the
line's value and each key's move takes it along. It sits above the line, never over its thumb, inside the line's width
at both ends; moving onto it keeps it, leaving the line or Escape hides it, and it is hidden in print. It is no live
region and the slider is not described by it, so a screen reader hears only the slider's own value text.

A seek (`player.seek(ms)`, `player.skip(±5000)`) goes to a place on it (`timelinePlace`: a step, a cue and an offset;
a step boundary is the later step's start) and leaves the Studio as the script has it there: it stops whatever plays
(narration, a run being waited for, a form being filled in: its waits are let go and it takes no more focus), shows
the cue's scene with every action that has started by then applied as data (`sceneWithin`), and plays the rest of the
cue from that offset. An action that works through controls and has not ended by then is not in the scene: it is
played again from where it was, at once up to there (even while paused): its opener pressed, its fill entries that
had ended done at once, and the entry under way ringed and gone on with from its place in it, a field from the
character it had reached (a look still up is ringed again). So a seek into the middle of a long form shows the form
with the fields said so far filled in and the one being said still being typed. The player plays on from that offset: the recording from that far into its stretch,
the subtitle being said then, the remaining actions at their times, what is left of a numeric wait and of the pause.
Everything else the tour had on screen at that moment comes from the scene (see [Scenes](#scenes)): what it had
selected, with its Properties, and what it had opened and not yet closed. A step chosen from Steps, Replay step,
Previous step, a reload with `#step=` and Continue after a turn show their scene the same way, through one function
(`show` in `editor-tour.mjs`). A paused tour stays paused there; from a turn, a change of the student's or a fault, the seek plays, as Continue
does. The student's work is kept (see below). Forward never passes the end of the step it moves in (in a turn, the
next step): it shows the step's end scene and its turn. Before Start nothing seeks; in a turn the arrow keys do
nothing, so no key press leaves it.

### The student's work

Anything the student does stays in the tour until they undo it or change it (`tour-delta.mjs`). The player keeps it as
operations on the project (its versions and their designs): each names its spot by keys, never by position (a record
of a list by its `id`, a version by its `name`, a rule by its `input`; a list without such keys is one value), with
the tour's value there when the student changed it (`base`). It is taken when the tour is about to take the design
(Continue, a seek, Replay step, Previous step, a step chosen): the difference between the design on screen and the
tour's own design at that moment (the turn's end scene, or the cue's scene with the actions done so far) with the kept
work laid over it, folded into what is kept (`mergeDelta`).

Every scene the tour shows, forwards or backwards, is the scene with the kept work laid over it (`applyDelta`):
- an operation applies only where the scene still has its `base` and its parent exists; where the tour changed that
  spot itself, the tour wins for that scene, and the operation is kept for the others, so seeking back before the
  tour's change shows the student's value again;
- a record the student added is the same record as the scene's with the same kind and id, never a second one; a
  connection is also the same as one that joins the same two ports, and takes the script's id. The student's fields
  stand, except those the tour changed in that record after it first made it. A merged design that no longer reads as
  valid keeps the tour's record;
- a version the tour makes later is a copy of the open one, so it carries the student's earlier work too; a version
  that existed when the student changed something keeps to its own work. Versions are part of the project, so a
  version the student makes is kept like any other record;
- the canvas layout is part of the delta only where the student moved something;
- which version is open is never kept (each scene opens its own), and a version the student made shows only from the
  place in the tour where they made it;
- what the tour has written of a change it is still making (a form whose fields save themselves, field by field) is
  the tour's, never the student's: at the spots that change makes, the design the tour showed counts
  (`changeInFlight()` on the player says which change is in flight);
- where the student's work over a scene leaves a design that does not read (a component of a type they deleted or
  renamed), that work is set aside for that scene, record by record and the latest first, and kept for the others. A
  renaming of one of the tour's records goes as one: where the tour has changed that record or refers to it, its own
  name comes back. The panel says what it could not combine (*This part of your design could not be combined with the
  tour's here, so the tour's is shown: the name Order for the type Orders.*). Should the Studio still refuse the
  scene, it shows the tour's own scene and says so; a step is never lost to the student's work.

The script's changes then run on that design, and a change shown through a form is checked against the change made on
it. Where the student's work is in the way (a text edit no longer finds its text, the Studio refuses the result), the
tour's own design wins for the rest of that scene, and development and test builds warn.

While anything is kept, the panel says *Your changes are kept.* with **Put the tour's design back**, which asks first
and then forgets the kept work; **Start again** with work kept asks too, and starts from the tour's own design. Where
the kept work that applies to the scene changes anything but requirements, scenarios, the title, purposes and
responsibilities, the panel says *Your design differs from the tour's, so your numbers can differ from the ones you
hear.*: the recording says the results of the tour's own design; screen readers hear it once, when it becomes true.
A requirement form with the student's unsaved edits would be lost when a scene is shown, so every step that shows one
asks first (*Discard it and go on* or *Keep editing*); a form the tour itself is filling in is not the student's and
asks nothing. Every question in the panel pauses the tour and starts with focus on the answer that loses nothing.

### Scenes

For the start of every cue and the end of every step, `tourScenes` in `tour-spec.mjs` computes a **scene** by applying
the actions before it as data: the project (all versions), the open view and scope, the selection, the overlays, the
highlight, and three facts about results:

- `ran`: a simulation has been run at all (`run: simulation` or `compare: versions`).
- `fresh`: the results on screen describe the design as it is. A run, a comparison or `wait: results` makes them
  fresh; a change or a version made or opened makes them stale.
- `ranVersions`: the versions `run: simulation` has run, the only ones `wait: results` may wait on.
- `compared`: the versions the last comparison shows (the reference first), or null; a change of one of them clears
  it, as it clears the comparison in the Studio.

Two facts about what is open:

- `selection`: what a `select` chose, and, as the Studio selects it, what a press of its controls made (a change with
  `by` that adds one element: Define a component type, Add Checkout, two ports pressed, Add Host, Add Workload, a saved
  requirement or scenario; the
  automatic host the first component brings is not selected). A rename keeps the element selected under its new name;
  a removed one, or another view, leaves nothing selected. Showing the scene selects it again, so its Properties show.
- `opened`: the controls the tour pressed and has not closed, in order (`openedAfter`): every press of a named control
  (an action's `press`, an opener, a `fill` press), until a `{ close }` names it, a press of *Close X* closes X (a box's
  own close button), the view changes, or a `select` chooses another element (Properties is drawn for it). A form saved as a whole closes what was opened for it. Showing the scene
  presses again, at once and for real, those that are disclosures (a `summary`, or a control that says whether it is
  expanded, such as Components, Ports, *Arrival window and request class*, Overlays) and are closed now
  (`reopenScene` in `tour-form.mjs`, which also presses a selected entry of the Requirements list); a press that made something is in the scene's design already and is not
  repeated.
- The ring is the scene's `highlight`. A ringed target that is not on screen yet (results that arrive after the scene
  is shown) is ringed when it appears, and one the Studio draws anew (a list rendered again) is found again.

Every step has two end scenes: `end`, after its last cue, where its turn is shown, and `after`, `end` with the turn's
`complete` applied, where the next step starts. Without a `complete` they are the same.

The player shows a scene for Continue at the end of a step, for Replay step and the Steps list, for Continue after
the student took over, and for a page opened at `#step=<id>`. Showing a scene whose results were fresh runs the
simulation again in the background (or compares again, for a scene that shows the comparison), so a later cue finds
its results. A scene that cannot be shown is the same fault as a change that cannot be applied.

## Turns

A step's `turn` is what the student does when the step ends: a **task** with checks, one or more **questions**, or
both (`tour-turns.mjs` checks it; `editor-tour-turn.mjs` shows it in the panel).

```yaml
turn:
  task: Give Payment its rule.                 # the heading; required unless the turn is only questions
  steps:                                       # optional: numbered how-to lines
    - Select the card Payment.
    - Under it works for, type 250 and press Enter.
  show: { type: Payment }                      # optional: ringed while the turn is open (any highlight target)
  checks:                                      # optional: each a sentence and an expect entry (see Checks)
    - say: Payment works for 250 milliseconds.
      value: design.types.Payment.handlers.0.outcomes.0.durationMs
      equals: 250
  records: ["ComponentType Payment"]           # what the task is about: <Kind> <id>
  complete:                                    # the task's result; required with checks
    - { replace: "Duration 10 ms;", with: "Duration 250 ms;" }
  ask:                                         # optional: one or more questions
    - question: Will 95 percent of orders be confirmed in time?
      kind: prediction                         # optional
      options:                                 # two to four
        - text: "No. Many orders will wait behind the one before them."
          feedback: Your reasoning expects orders to overlap. The run will test it.
          best: true                           # exactly one option
          resolved: "The run agrees: 63 of 483 orders were on time."   # every option of a prediction, only there
```

- **`records`** kinds: `Requirement`, `Scenario`, `ComponentType`, `Component`, `Allocate` (a component's host),
  `Connector`, `Host`, `Workload` (in the version open at the turn) and `Version`.
- **`complete`** takes the edits a `change` takes (consecutive edits are one change, so the texts between them need
  not be designs), and `run: simulation`, `compare: versions`, `version: { new: <name>, from: <name> }` (`from`
  optional: the version opened first) and `version: { open: <name> }`. The scene after the step is its last cue's
  scene plus `complete`, so every later scene contains the task's result.
- **The panel** shows the task, its steps, the checklist with *Done* or *Open* in words beside each sentence, the line
  *Continue finishes what is still open.* (except in the last step's turn, where the tour ends: its `complete` is never
  played, and its checks only tell the student how far they got), and each question as a group of radio buttons with the chosen answer's
  feedback below it (*Best answer.* or *Not the best answer.*, then the feedback). A prediction shows only the
  feedback, no mark, until the open version has run; then it says whether the run supports the answer, and the
  option's `resolved` line. Checks are read again on the live Studio whenever the design changes, a run's results come
  and a comparison is shown; each check that turns Done is said once, politely. Continue is always enabled. The block
  scrolls when it is taller than its room.
- **Continue** (and anything else that leaves the turn forwards: Forward, a seek or a step chosen later in the tour):
  with every check Done, the student's records stand (a record of theirs with the same kind and id as the tour's is
  the same record; a connector on the same two ports takes the script's id). With a check Open, the tour replaces the
  records the task is about with its own: Continue shows the turn's scene with the student's work but those records,
  makes `complete` through the Studio as the tour's own actions (a change applied, a run, a version, a comparison),
  and the status line says *The tour finished what was still open:* with the open checks' sentences. Nothing else of
  the student's work is touched. The work is taken against the turn's own scene, so what the student made in the turn
  is an addition of theirs: it stays at every later place and on seeking back, and where `complete` makes the same
  record, theirs is that record. While the tour finishes a turn, the Studio's reports of changes during one of its own
  presses, runs and comparisons are that action's, not the student's. A run or comparison that does not finish (Cancel,
  a failure) takes the tour back to the turn with all of the student's work and says *The run did not finish, so the
  tour waits in this turn. Continue tries again.*; a change of the student's while the tour finishes (paused, or between
  its actions) takes it back to the turn too, keeping that change.

The replay test proves for every turn of every tour: `complete` applies (and every version after it is valid); every
check holds on the scene after it; for a task with checks, at least one check fails on the scene before it; a
question has exactly one best answer and feedback on every option, and a prediction `resolved` on every option
(checkTour refuses anything else).

## Checks

### `expect`

A step's `expect` is checked on the design at the step's end (the scene of its turn, before `complete`); a cue's on the
design after its actions. A turn's checks are the same entries, each with a `say`. The language is `tour-expect.mjs`'s.
Each entry is one of:

| Entry | Holds when |
| --- | --- |
| `{ value: <path>, equals: <number or text> }` | the value at the path is exactly that |
| `{ value: <path>, about: <number>, within: <number> }` | the value is a number that close to it |
| `{ value: <path>, exists: true }` (or `false`) | there is (or is not) anything at the path |
| `{ scenario: QS-1, is: Met }` | the scenario's check reads so (`Met`, `Missed`, `Ready to run`, `Needs mapping`, …), as the Requirements view shows it |
| `{ run: current }` (or `stale`, `none`) | the open version has run and its results describe it (`stale`: it ran, then changed; `none`: it never ran) |
| `{ compared: [main, queued, lanes] }` | every one of these versions is in the comparison shown last |

A `value` or `scenario` entry may add `version: <name>`: it then reads that version's design, and that version's
results as the last comparison ran them when the comparison shows it (else a kept run of it under its own settings).
So a figure of `main` is checked while `queued` is open: `{ value: run.workloads.customers.onTime, version: main,
equals: 63 }`. Without `version`, an entry reads the open version.

A path starts with `design.` (the model), `run.` (the engine's simulated result) or `project.` (the versions; it takes
no `version`). Its segments are separated by dots. On a record a segment is a field; on a list it is one of:

- `length`: `design.types.length`;
- a record's `id` (a version's `name`): `run.workloads.checkout.onTime`, `design.instances.mailer.host` (the host a
  component runs on), `design.hosts.ShopServer.slots` (a host's Processing lanes), `project.versions.lanes` (with
  `exists: true`: a version exists);
- a position, counted from 0, where no record has that id: `design.types.Payment.handlers.0.outcomes.0.durationMs` (a
  type's first rule's duration), `design.types.Payment.inputs.0.id` (its first input port's id);
- a match, written right after the list's name: `design.connections[from=checkout.mail, to=mailer.mail]` is the
  connection between those two ports, whatever its id, so `….id` and `….mode` read its id and its Connector type
  (`call` for Blocking call, `queue` for Queued).

An entry that reads the open version's `run.` or a scenario without `version` needs a scene whose results are fresh,
so a figure is never checked, or narrated, before something on screen produced it. The replay reads another version's
results only where the scene's comparison shows it.

### Narrated numbers

`narrationNumberFaults` in `tour-spec.mjs` accounts for every number a `say` states, and the replay test fails on any
it cannot:

- A **measured** number equals an `equals` or `about` value in its own cue's `expect`, or in its step's when the cue
  has none. The word after the number sets the scale: *seconds* (or *second*) compares with milliseconds, *percent*
  or `%` with a fraction, *milliseconds* as written. So *3.5 seconds* needs `about: 3500`, *45 percent* needs
  `about: 0.45`. The number itself must be the expected value, not a rounding of it; let `within` hold the engine's
  spread.
- A **given** number is one the example states, such as a processing time. It is listed once under `given` with the
  unit that follows it in the narration, `{ value: 250, unit: milliseconds }`, and counts only where that unit follows
  it directly.
- The unit may follow after a space, a hyphen or nothing: *7-second* reads as 7 *second*, *500ms* as 500 *ms*.
- Thousands may be written with commas (*1,000 milliseconds*). Digits inside a name such as `QS-1` or `FR-1` are not
  numbers.
- One gap remains: a wrong figure that happens to equal a given with the same unit passes.

### The teaching rules

A script that declares `rules: teaching` at its top is checked against the rules of the
[teaching design](superpowers/specs/2026-12-08-architecture-studio-tour-teaching-design.md) by the replay test
(`teachingRuleFaults` in `tour-spec.mjs`); each fault names its step, cue and action:

- every action other than a cue's first has an `at` (W1);
- the narration names what each action rings or presses, as the script names it: a highlight's target, and each
  control of the action's path (its opener, every fill entry, its save control), case and a trailing unit in brackets
  (*Interval (ms)*) aside; a port by its own name, a row by its first cell, a view by its button's name. An action or
  fill entry may opt out with `unspoken: <reason>` (W2);
- at the pace above, no action or fill entry still runs when its own words come (W1), and no cue's editing ends more
  than one second after its speech at 1× (W3; `editingOverrunMs`), with the silent timing.

### The replay test

```sh
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/architecture-studio-tours.test.js
```

For every script in `_data/studio_tours/` it checks that the script is valid and its `id` is its file name; that
every change applies and every version of every scene is a valid design; that the design can run at every
`run: simulation`, `wait: results` and `compare: versions`; that every `expect` holds, on fresh results; that every
turn's checks hold after its `complete` and at least one fails before it; that every narrated number is accounted for; that a script with `rules: teaching` keeps them; and, once the script names `media`, that the recording speaks the script as it is.
For `first-design` it also checks the nine step ids in order and that the narration, with every `pause_after`, takes
300 to 1200 seconds; for `plan-for-failure`, its eight step ids, 480 to 720 seconds, and that `start.design` is the
design the first tour's version `queued` ends with. A last test checks that every script has a tour page and every tour
page names a script.

The browser checks of the first tour are in `tests/architecture-studio-tour.spec.js`: every highlight finds its
target at 1440 × 900, the last step offers *Open the Studio* and *Start again*, and the first run shows *63 of 483*
and *Missed* as the narration says. Behaviour tests there inject their own small scripts with `routeTourScript`
(`tests/helpers/architecture-studio.js`) rather than depend on the first tour's wording. The second tour's browser
checks are in `tests/architecture-studio-tour-plan-for-failure.spec.js` (`openTour(page, { path })` opens another tour
page): every highlight and form, the crashing mailer's run, each turn's checks against the student's work with the
real controls (a wrong value stays Open, the right one turns Done), its questions' feedback, the *More guided tours*
links and the Help menu.

## Audio

A tour plays with silent timing until its script names a recording under `media`. The recording is rendered from the
script with the narrated lessons' pipeline; how to render it, where the files go, and how the replay test keeps it in
step with the script are in [Spoken narration for Architecture Studio tours](architecture-studio-tour-audio.md). Add
`media` only after the files exist. The panel then shows a **Sound** switch, and the tour keeps the recording's timing
with the sound off. When the recording cannot be played, the tour goes on with subtitles and says so once.
