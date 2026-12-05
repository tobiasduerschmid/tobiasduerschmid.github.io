# Architecture Studio floating workspace

4 December 2026 · Proposal for review

Architecture Studio at `/SEBook/tools/architecture-studio` gives students too little room to draw. Stacked rows of controls, guidance and status sit above the canvas, so even in full screen the diagram gets about half the screen. This proposal turns the Studio into a full-window workspace: the canvas fills the space below the site's top bar, and the controls float over it in small panels. Parts are added through a hierarchy of floating boxes that a student drags from. Features, the engine, the model format, and the DSL stay as they are.

Mockups: the [Studio workspace layouts](https://claude.ai/artifact/BgRCDBSc5z24LRnnwK7vwe) design canvas. Its top row, *Chosen direction*, holds the three boards this design describes: the workspace in the book page (clickable), results as a sheet, and the phone layout. Lower rows keep today's layout and the two rejected options for reference.

## What a student meets today

Measured in full screen at 1280 × 800 on the relay example (`master`, 4 December 2026):

| Row above the canvas | Height |
| --- | --- |
| Title, Find, Run, readiness, Full screen | 38 px |
| Six view tabs, Undo/Redo, Fit, Project, Analysis, Model forms | 42 px |
| Design path: header, seven step cards, advice and action | 133 px |
| Diagram header: Diagram/DSL, help, zoom, Reset layout, Overlays, Pan | 40 px |
| Palette: New, Reuse a type, Connectors | 44 px |
| After a run: two status lines | about 60 px |
| Availability view: a two-line description | about 55 px |

The canvas starts at 359 px and gets 400 px of 800. After a run in the Availability view it reaches its 50% minimum, and the workspace scrolls. Outside full screen the site's header, the page title, *Book contents* and the dark-mode switch sit above all of this.

## Goals

1. The canvas gets the whole window below the site's top bar, in the book page as well as in full screen.
2. Every feature stays reachable. The controls used while building (views, adding parts, Run, Undo, zoom) stay visible with labels.
3. Adding parts is fast: categories open boxes of parts that a student drags onto the canvas, several in a row, without reopening anything.
4. A floating panel never hides the element being edited, selected, found, or focused.
5. The workspace stays WCAG 2.2 AA in light, dark and print, from 320 px phones to large screens.

## Non-goals and anti-goals

- **Non-goals:** changes to the engine, the version 1 document, the DSL grammar, or what any analysis computes. Panels that can be moved or resized by dragging. Remembering panel state between visits (no new browser storage).
- **Anti-goals:** a panel covering the focused or selected element; Run, the views, or the add tools hidden behind a menu; a phone user unable to add or edit parts; status that disappears before it can be read; a printout that changes.

## Constraints

- The project rules in `CLAUDE.md`: WCAG 2.2 AA on every page, readable text at paragraph size (inherit or `em`, never `rem`), presentation only in CSS modules under `css/` with base, `html.dark-mode` and `@media print` rules kept together, the AI training opt-out in every page head, and no temporary files committed.
- The skills the Studio's change triggers: `maintainable-code`, `test-design`, `wcag-aa-compliance`, `light-dark-mode`, `print-light-mode`, and `keyboard-glossary-tracker` (new shortcuts go on `/shortcuts/`).
- Tests select by role and accessible name. Keep today's accessible names wherever a control keeps its meaning (*Run simulation*, *Find*, the six view names, *Fit diagram*, *Zoom in*, *Zoom out*, *Undo*, *Redo*, *Full screen*, the menu items), so most of the 41 Studio browser specs need only an extra step to open a menu.
- WCAG 1.4.10 exempts the diagram itself from reflow as two-dimensional content. The panels, menus, boxes, and sheets around it are not exempt and must reflow at 320 px.

## Approaches

Three layouts were mocked up after a survey of canvas editors (Figma, FigJam, draw.io, Excalidraw, tldraw, Miro, Lucidchart, bpmn.io, IcePanel, Eraser), model-and-simulate tools (Simulink, AnyLogic, Node-RED, Unreal Blueprints, Blender nodes, LabVIEW, OMEdit, Insight Maker, NetLogo, AWS Infrastructure Composer, Cloudcraft, Scratch), and UX research (sources at the end).

- **A · Docked workspace.** One top bar; a left panel with the views and a searchable list of parts; Properties docked on the right; a status bar. Canvas 1048 × 724 with nothing selected, 1232 × 724 with the left panel collapsed. This follows the evidence most closely (Figma reverted its floating panels in 2024), but the left panel costs 232 px of width.
- **B · Floating panels (chosen).** The canvas fills the screen; small panels float over it in the corners and edges. The most canvas, at the price of panels covering part of the diagram. Figma's beta testers found floating panels cramped small screens, let designs peek out behind them, and slowed people down. This design answers that with rules that keep the work visible (section 6) and a way to hide the panels.
- **C · Two slim rows.** Two rows of controls on top and a status bar. Canvas 1280 × 680 with nothing selected. Smallest change, but parts to add sit behind menus, and the top row does not fit at the Studio's real 17 px text.

The user chose **B**, and decided two further questions:

1. **The floating workspace applies everywhere.** The book page becomes a full-window workspace; full screen additionally hides the site's top bar. There is one layout to build and test.
2. **Parts are added through a hierarchy of floating boxes.** The left tool bar shows categories; a category opens a box of parts; some entries open a further box. Parts are dragged from the boxes onto the canvas.

## Design

### 1. The workspace fills the window

In the book page the Studio occupies the viewport below the site's top bar: its height is the dynamic viewport height minus that bar, and the canvas fills it edge to edge. The page footer follows below and is reached by scrolling the page. The page header the SEBook layout renders for Studio pages (`studio-page-header` in `_layouts/sebook.html`) moves into the workspace: the page's `h1` stays as the first heading but is visually hidden (*my call*: the design name is the visible title), and *Book contents* with the book's display switches (dark mode, highlights, read aloud) move into the top-left menu.

*Full screen* keeps today's behavior (`js/architecture-studio/editor-full-screen.mjs`): the browser's element full screen where offered, otherwise the workspace covers the window, and Esc leaves it. In this layout it only removes the site's top bar, because the workspace already fills the rest.

### 2. Panels and what each holds

All panels share one look (section 10) and keep 12 px from the edges and from each other.

| Panel | Place | Contents |
| --- | --- | --- |
| Menu and design | top left | A *Menu* button, the design name (opens the Project menu: name, examples, new, open, download, versions), the Version control when a project has two or more versions, *Undo*, *Redo* |
| Views | top centre | The six views as labelled toggle buttons (*Architecture*, *Availability*, *Deployment*, *Workloads*, *Library*, *Results*) |
| Run | top right | *Find*, *Run simulation* with the readiness menu attached, *Cancel simulation* while running, *Full screen* |
| Build bar | left edge | The current view's part categories (section 3), *Search*, and *Text* (the Diagram/DSL switch) |
| Parts boxes | beside the build bar | Level 2 and 3 of the hierarchy (section 3) |
| Properties | right | The selected element's properties (section 4) |
| Design path | bottom left | The path chip (section 7) |
| Status | bottom centre | The status line (section 7) |
| Canvas | bottom right | *Overlays*, *Zoom out*, zoom level, *Zoom in*, *Fit*, a *More* menu (*Reset layout*, the four pan buttons), and *Hide panels* |

The *Menu* holds what today sits in the Project, Analysis, and Model forms disclosures, plus *Book contents*, the display switches, *About this view* (the view descriptions), *Diagram notation*, and *Watch the tutorial*. Its items keep their current names. A menu is less discoverable than a visible label, which NN/g's study measured, so the frequent analysis entry points also appear where students look: the path chip's next action (for example *Open styles and tactics*), and *View results* in the status line.

*Text* sits on the build bar because the top row has no room for a Diagram/Text switch at 1280 px, and editing as text is another way of building (*my call*).

### 3. A hierarchy of parts to add

The palette data already has this structure: `diagram-projection.mjs` groups each view's tools (*New*, *Reuse a type*, *Connectors*, *Public ports*, *Watchdogs*), and `diagram-surface-markup.mjs` already nests the component kinds and the connector catalog behind a disclosure. The hierarchy displays the same data in three levels:

1. **Build bar (level 1).** One labelled button per group of the current view: for the Architecture view *New*, *Types* (the *Reuse a type* group), *Connectors*, and *Public ports* inside an assembly; for Availability *Watchdogs*. A group of one or two tools shows its tools directly on the bar instead of a box, so Deployment shows *Host* (and *Site*), and Workloads shows *Workload* (*my call*).
2. **Parts box (level 2).** Activating a category opens its box beside the bar: a heading, the group's parts as labelled rows (with the existing notes), and a one-line hint. Only one level-2 box is open at a time; activating another category replaces it.
3. **Nested box (level 3).** A row that leads further (*Connector catalog*, *More component kinds*, and in future any subgroup) opens a box to the right of its parent, with each entry's one-line meaning from the catalog.

Placing a part:

- **Drag** a row onto the canvas, or a connector between two ports, as the palette works today (`dragTool` in `diagram-surface.mjs`). Esc during a drag cancels it.
- **Click or Enter** on a row adds the part at once in a free spot of the visible canvas and focuses it, as today (`placeTool`), except that "visible" now means the area the panels leave free (section 6). The part can then be moved with the existing move gesture or move buttons. This is the single-pointer and keyboard alternative WCAG 2.5.7 requires.
- **Several in a row:** a box stays open after a part is placed. It closes with its × button, with Esc (focus returns to its category), or when another category opens (*my call*: there is no pin, because boxes do not close by themselves).
- **Search** opens a box with one field that filters every level of the current view's parts.
- **Faster paths** stay or are added: dragging from a port's + into empty space offers only compatible elements and connects the result (today's *Create connected element*), and double-clicking empty canvas opens the existing *Add component here* choice (today in the canvas's right-click menu) at the pointer, extended to the view's other parts (*my call*).

Boxes are anchored, not movable, so their positions stay predictable for keyboard and screen-reader users (*my call*).

### 4. Properties and actions follow the selection

- **Properties** is a floating card on the right that opens when an element is selected, with the same forms as today's properties panel, and closes with its × button or when nothing is selected. A collapse button shrinks it to its heading, so a student can glance at the canvas behind it (*my call*).
- **Selection toolbar.** A small toolbar appears next to the selected element with its frequent actions from the existing component action menu: *Open behavior* (when the element has one), *Duplicate*, *Delete*, and *More* (*Change component type*, *Apply tactic*, the watchdog action, *Code*). The action menu itself (right-click, Shift+F10, the Menu key) stays.
- The controls that today sit in the diagram header for the selection (*Component settings*, *Actions*, *Properties*, the view's alternate button) move into the card and the toolbar; the *Back* button and the nested-scope title become a breadcrumb at the top of the canvas, below the top panels, while inside an assembly or a behavior.

### 5. Sheets for results, analysis, forms, and text

Results, the analysis views (*Definitions*, *Styles and tactics*, *Compare versions*, *Scalability*, *Architecture review*), *Model forms*, *Model JSON*, and *Text* open as a **sheet**: a scrolling surface between the top and bottom panels, 12 px from the sides. The panels stay where they are. The sheet's heading row holds its title and *Back to the diagram*; the Results sheet also offers *Show on the diagram* (the Results overlay). The canvas controls hide while a sheet is open, because they act on the canvas.

Focus and opening keep today's rules (`openView` and `runSimulation` in `editor.mjs`; *my call*, because about 50 lines in 32 Studio specs rely on them):

- A sheet opened from the menu moves focus to its heading; one opened from the views panel leaves focus on its button.
- *Run simulation* opens the Results sheet as soon as a run starts and leaves focus on Run, where *Cancel simulation* appears while the run lasts.
- *View results* in the status line reopens the Results sheet after a student has gone back to the diagram.

### 6. Keeping the work visible

The panels cover parts of the canvas, so the canvas treats their rectangles as **insets**:

- **Fit** fits the diagram into the area the panels leave free, not the whole canvas.
- **Ensure visible.** When an element receives focus, is selected, is found with *Find*, or is added with Enter, the canvas pans just enough to bring it outside every panel. This also meets WCAG 2.4.11, which fails a focused element hidden entirely behind a panel.
- **Properties** opening pans the selected element clear of the card when it would sit under it.
- **Hide panels** (on the canvas panel, and Ctrl+\ or Cmd+\ while the workspace has focus: *my call*) hides every panel and leaves one *Show panels* button, for looking at the whole diagram or presenting it. Selecting an element while panels are hidden shows only its Properties card.
- **Boxes and menus** may cover the canvas while open; they close with Esc and return focus to their opener.

### 7. Status, guidance, and help

- **Status line.** One persistent, polite live region (`role="status"`) replaces the save-status and run-status rows: for example *Saved · Simulation complete 12:04 · View results*. Messages stay until the next one replaces them, so nothing disappears on a timer (WCAG 2.2.1). Model errors that today appear in the diagnostics alert region stay an alert and appear, until dismissed, as an expanded message above the status line; where a message names an element, a button selects it (*my call*).
- **Design path chip.** The design path's state and next action appear as a chip: the progress of the seven steps, the current step (*Step 7 of 7: Improve*), and the next action as a button. Activating the chip opens today's seven-step overview as a popover above it. This keeps the method visible while the guidance takes one small panel instead of 133 px, in line with the expertise-reversal research (guidance that helps novices slows down experts).
- **View descriptions** move to *About this view* in the menu, and to the empty-canvas card for a view with nothing in it yet.
- **Help buttons** (the existing *?* hints) stay on the panels that own them, for example next to *Run simulation*.

### 8. Keyboard, screen readers, and focus

- **Order.** The DOM order is the reading and Tab order: menu panel, views, run panel, build bar, open boxes, canvas, Properties, design path, status, canvas panel.
- **Moving between panels.** Each panel is a labelled landmark or group, so screen-reader users jump between them by landmark, and a *Skip to canvas* link, visible on focus, comes first in the workspace. No function key is taken over: browsers use F6 for their own address bar, and the project's shortcut rules ask not to hijack browser shortcuts (*my call*).
- **Esc** closes the innermost open thing first: a level-3 box, then its level-2 box, then a menu or popover, then (in the window-covering full screen) the full screen itself.
- **Names and states.** Category buttons carry `aria-expanded` and `aria-controls`; boxes are labelled regions with a heading; view buttons keep `aria-pressed`; icon-only buttons (*Menu*, *Undo*, *Redo*, *Full screen*, zoom) have names that match their tooltips.
- **Targets** are at least 24 × 24 CSS px everywhere, and 44 px on touch layouts.

### 9. Narrow screens and phones

- **When the top row does not fit** (below about 1240 px of workspace width, measured with a container query so it also works when the window is resized: *my call*), the view buttons collapse into one *View: Architecture* menu button in the views panel.
- **Phones (680 px and below):** the top panels merge into one bar (*Menu*, the view menu button, *Run*, *Full screen*); the design path chip sits below it; the build bar becomes an *Add* button at the bottom left that opens a bottom sheet in which the hierarchy is a drill-down list (category, then parts, then nested parts, each with *Back*); the status line sits above the bottom edge. Sheets fill the width. The rest is placed so that the 320 px bars stay one row and the editing controls stay visible (*my call*):
  - The canvas panel holds *Undo*, *Redo* and *Fit*, plus a *More* menu with *Zoom out*, *Zoom in*, *Reset layout*, the pan buttons and *Hide panels*; on touch, pinch zooms.
  - *Find* and the design name (with its Project items) head the *Menu*.
  - Properties opens on demand, as today's narrow drawer does (pinned by "narrow full screen keeps editing controls visible and opens Properties on demand" in `tests/architecture-studio-full-screen.spec.js`): selecting an element shows its selection toolbar with a *Properties* button, which opens the Properties bottom sheet.
- Text stays at paragraph size; no layout shrinks text to fit.

### 10. Visual style, dark mode, and print

- Panels use the Studio's tokens (`--studio-bg`, `--studio-divider`, `--studio-text`, `--studio-accent`, `--studio-emphasis`) so `html.dark-mode` follows. New tokens for the panel radius (12 px), padding, gaps, and shadow get dark values next to their light ones; the dark shadow must stay visible on the dark canvas.
- The canvas keeps its dotted paper.
- Print is unchanged: the panels, boxes, and controls do not print; the existing print summary and printable results do. Print stays in the light palette.
- Panel and box transitions respect `prefers-reduced-motion`.

### 11. What goes away

The stacked control rows (`studio-toolbar`, `studio-primary-bar`, `studio-secondary-bar`), the design path strip, the status rows, the diagram header row and its *Tools* disclosure, the palette row and its phone toggle, the view description paragraph, and the narrow Properties drawer (replaced by the bottom sheet). Their controls move as listed above; none is removed from the product.

## Order of work

A suggested order for the plan, each step leaving the Studio working:

1. The frame: the workspace fills the window in the book page, the page header moves into the menu, and today's rows still render inside it.
2. The panels with their contents (section 2), the status line, and the design path chip; the old rows go.
3. Insets, ensure visible, Fit, and Hide panels (section 6).
4. The build bar and the parts boxes (section 3), replacing the palette row.
5. Properties card and selection toolbar (section 4).
6. Sheets (section 5).
7. Narrow screens and phones (section 9), then the keyboard model (section 8).
8. Documentation: `docs/architecture-studio.md`, `/shortcuts/`, and the Studio tutorial page if its instructions name moved controls.

## Verification

- The existing Studio unit and browser suites pass after their locators open menus where needed. Tests that measure the old rows are rewritten against the new layout.
- New browser specs, by role and name: the workspace fills the viewport below the site bar in the book page; the parts hierarchy opens three levels, places parts by drag, by click, and by Enter, and keeps a box open for several placements; a focused, selected, found, or Enter-added element never lies under a panel; Fit leaves the diagram clear of the panels; Hide panels and Show panels, with the shortcut; the *Skip to canvas* link and the Esc order; sheets open with focus on their heading and *Back to the diagram* returns; the narrow view menu; the phone bottom sheets with drill-down; no horizontal page scroll at 320 px; dark mode.
- `tests/wcag22-complete-audit.spec.js` on the Studio page, including the label-in-name check, and the print audit for the Studio page.
- A walkthrough of the relay example from an empty design to a result, in light and dark, at 1280 × 800, 768 × 1024, and 390 × 844.

## Risks

- **Occlusion**, the reason Figma went back to docked panels. Section 6 is the answer; if testing with students shows panels still get in the way, docking the Properties card on wide screens is the fallback.
- **Discoverability of menu items.** Project, Analysis, and Model forms move behind *Menu*. The path chip and status line surface the frequent ones; usage after release should be watched.
- **The top row at 1280 px** is full. The view menu fallback (section 9) covers smaller widths.
- **Test churn.** Many specs open the Project, Analysis, or Model forms disclosures by their summary text; they need a step that opens *Menu* first.

## Left to the builder

Module structure and names, icons, exact spacing and breakpoints (within the stated rules), how panel rectangles are measured and published to the canvas for insets, animation details, and which existing CSS modules shrink or split.

## Sources

- Figma, "Our approach to designing UI3" (floating panels reverted to fixed): https://www.figma.com/blog/our-approach-to-designing-ui3/ and "Figma 2024: we shipped it, you shaped it": https://www.figma.com/blog/figma-2024-we-shipped-it-you-shaped-it/
- draw.io, Simple mode: https://www.drawio.com/blog/simple-mode-diagrams
- Lucidchart, the new editor: https://lucid.co/blog/announcing-the-next-generation-of-lucidchart
- bpmn.io / Camunda Modeler, context pad: https://docs.camunda.io/docs/components/modeler/desktop-modeler/model-your-first-diagram/
- IcePanel, diagramming and quick add: https://docs.icepanel.io/core-features/diagramming
- Simulink, quick insert and port value labels: https://www.mathworks.com/help/simulink/ug/add-blocks-to-models.html, https://www.mathworks.com/help/simulink/ug/displaying-block-outputs.html
- Node-RED, quick add: https://nodered.org/docs/user-guide/editor/workspace/nodes
- Unreal Engine, dragging from a pin: https://dev.epicgames.com/documentation/unreal-engine/graph-editor-for-the-blueprints-visual-scripting-editor-in-unreal-engine
- NN/g, hidden navigation and discoverability (desktop use 27% hidden vs 48% visible) and icon usability.
- Jensen Harris, "Enter the Ribbon" (labelled commands) and "Giving You Fitts" (the Mini Toolbar).
- Grossman, Dragicevic and Balakrishnan, "Strategies for accelerating on-line learning of hotkeys", CHI 2007.
- Kalyuga, "Expertise reversal effect and its implications for learner-tailored instruction", 2007.
- W3C, Understanding WCAG 2.2: 1.4.10 Reflow, 2.2.1 Timing Adjustable, 2.4.11 Focus Not Obscured (Minimum), 2.5.7 Dragging Movements, 2.5.8 Target Size (Minimum), 4.1.3 Status Messages.

## Additions after approval (2026-12-05)

- **Theme button in the view.** The top-right panel gets a *Dark mode* button beside *Full screen*. It drives the site's existing dark-mode switch (same cookie, no new storage) and stays in step with the switch in the Menu.
- **Higher contrast overall.** Text and muted text at least 7:1 in both themes; every panel, box, sheet, card and field edge at least 3:1 against what it sits on; connector lines at least 4.5:1 on the canvas; the grid stays quiet so the structure stands out. Same palette, stronger lightness steps.
