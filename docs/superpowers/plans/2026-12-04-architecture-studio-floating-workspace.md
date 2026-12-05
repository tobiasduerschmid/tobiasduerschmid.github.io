# Architecture Studio Floating Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Studio into a full-window workspace whose canvas fills the space below the site's top bar, with every control in small floating panels and parts added from a hierarchy of floating boxes.

**Architecture:** Two pure modules (panel geometry, parts hierarchy) carry the logic that can be unit-tested in Node. Thin DOM modules mount the panels, the menu, the parts boxes, and the selection toolbar, and existing modules keep their responsibilities (the surface keeps placement, dragging, and the camera; the editor keeps views and runs). Markup moves within `_includes/architecture-studio.html`; presentation lives in two new CSS modules.

**Tech Stack:** ES modules in `js/architecture-studio/` (no framework), CSS modules under `css/`, Node's test runner for units, Playwright for the browser.

**Spec:** `docs/superpowers/specs/2026-12-04-architecture-studio-floating-workspace-design.md` (mockups: the *Chosen direction* row of https://claude.ai/artifact/BgRCDBSc5z24LRnnwK7vwe)

## Global Constraints

- Work only in the worktree `.claude/worktrees/studio-floating` on branch `feature/studio-floating-workspace`. **No commits until the user asks**: every task ends with the checkpoint below instead of a commit.
- No change to the engine (`*.ts`, `analysis.mjs`), the version 1 document, the DSL grammar, or what any analysis computes.
- No new browser storage: panel, box, and menu state live in module variables.
- Panel, box, sheet, and toolbar transitions sit inside `@media (prefers-reduced-motion: no-preference)`; with reduced motion they appear without animation.
- WCAG 2.2 AA in light, dark, and print, from 320 px to large screens. Targets at least 24 × 24 CSS px (44 px on touch layouts). Color never the only signal.
- Text at paragraph size: inherit, or `em` no smaller than `0.9em` for secondary text and `0.85em` for short labels; never `rem` (the site sets `1rem = 10px`).
- Presentation only in CSS modules using the `--studio-*` custom properties, with base, `html.dark-mode` and `@media print` rules together. JavaScript sets only runtime-computed values (panel insets, the selection toolbar's position).
- Keep these accessible names: *Run simulation*, *Find*, *Cancel simulation*, *Full screen* / *Exit full screen*, *Architecture*, *Availability*, *Deployment*, *Workloads*, *Library*, *Results*, *Undo*, *Redo*, *Fit diagram*, *Zoom in*, *Zoom out*, *Reset layout*, *Overlays*, *Pan left/right/up/down*, every *Add &lt;part&gt;* tool name, the menu items (*Definitions*, *Styles and tactics*, *Compare versions*, *Scalability*, *Architecture review*, *Components*, *Connections*, *Deployment forms*, *Workload forms*, *Model JSON*), the region *Properties*, *Close properties*, *Actions for &lt;label&gt;*, *Back to request*, *Help with simulation*, *Help with diagram connections*.
- Keep every existing `data-studio-*` hook a module queries, unless a task below says it moves or goes.
- Tests select by role and accessible name, wait on conditions (no `waitForTimeout`), and assert spec values only. Each new test fails before its step's code exists.
- Read before editing: `CLAUDE.md`, and the skills `maintainable-code`, `test-design`, `wcag-aa-compliance`, `light-dark-mode`, `print-light-mode`, `keyboard-glossary-tracker`.
- Test setup (once): `SHA=$(git ls-tree HEAD js/ArchUML | awk '{print $3}'); git -C ../../../js/ArchUML archive $SHA | tar -x -C js/ArchUML`; `ln -s /private/tmp/claude-501/-Users-tobiasduerschmid-Projects-tobiasduerschmid-github-io/e90d17ac-d158-45bf-a146-f825ea334e53/scratchpad/fs/site _site`; start the overlay server in the background: `node /private/tmp/claude-501/-Users-tobiasduerschmid-Projects-tobiasduerschmid-github-io/e90d17ac-d158-45bf-a146-f825ea334e53/scratchpad/fs/server.js /private/tmp/claude-501/-Users-tobiasduerschmid-Projects-tobiasduerschmid-github-io/e90d17ac-d158-45bf-a146-f825ea334e53/scratchpad/fs/site $PWD 4660`. It serves the worktree's Studio include, `css/architecture-studio*.css` and every file under `js/architecture-studio/` live; layout files come from the snapshot, which is why no task edits `_layouts/sebook.html`.
- Checkpoint after every task: `LANG=en_US.UTF-8 node --test scripts/tests/architecture-studio-*.test.js` (all pass) and `JEKYLL_PORT=4660 LANG=en_US.UTF-8 npx playwright test --project=chromium tests/architecture-studio*.spec.js --reporter=line` (all pass; baseline 277).

## Review Focus

1. **The window resizes or a tablet rotates while a box, the Menu, or the Properties card is open.** Panels re-measure, insets update, Fit and ensure-visible use the new rectangles, nothing overlaps. Pinned in Task 5.
2. **Text at 200% (browser text size or zoom) on a 1280 px screen.** Top panels grow; the view buttons fold into the *View* menu by measured width, so no two panels overlap and nothing clips. Pinned in Task 9.
3. **A 120-character design name** (the name field's `maxlength`). The top-left panel truncates it with an ellipsis and keeps the full name as the heading's text; it never overlaps the views panel. Pinned in Task 4.
4. **A view with no usable parts** (Workloads before the design has inputs and outputs; a connector type that is still a preset). The bar shows the disabled tool with its reason, or nothing; no empty box opens. Pinned in Task 6.
5. **A dialog while panels float** (*Replace design*, *Delete version*, Find), in the page and in full screen. The dialog sits above every panel, traps focus, and Esc closes it before anything else. Pinned in Task 10.

---

## File map

| File | Responsibility |
| --- | --- |
| `js/architecture-studio/workspace-insets.mjs` (new) | Pure geometry: the largest canvas rectangle free of panels, and the pan that brings a rectangle into it |
| `js/architecture-studio/parts-hierarchy.mjs` (new) | Pure: a view's palette items as bar categories, box entries, and nested boxes |
| `js/architecture-studio/editor-page-chrome.mjs` (new) | Moves the page's *Book contents* and display switches into the Menu; publishes the site bar's height |
| `js/architecture-studio/editor-menu.mjs` (new) | The Menu popover: open, close, Esc, focus return |
| `js/architecture-studio/editor-panels.mjs` (new) | Measures floating panels, publishes their rectangles and CSS insets, *Hide panels* |
| `js/architecture-studio/diagram-parts.mjs` (new) | Renders the build bar and parts boxes, opens and closes boxes, routes place, drag, and choice to the surface |
| `js/architecture-studio/diagram-selection-toolbar.mjs` (new) | The toolbar beside the selected element |
| `css/architecture-studio-workspace.css` (new) | Frame, panels, Menu, status, path chip, sheets, scope panel, selection toolbar |
| `css/architecture-studio-parts.css` (new) | Build bar, parts boxes, phone drill-down sheet |
| `_includes/architecture-studio.html` | Markup moves into panels; old rows go |
| `_includes/head.html` | Loads the two new CSS modules after `architecture-studio-full-screen.css` |
| `js/architecture-studio/editor.mjs`, `diagram-editor.mjs`, `diagram-surface.mjs`, `editor-guide.mjs`, `editor-dsl.mjs`, `editor-problems.mjs`, `editor-find.mjs`, `editor-full-screen.mjs`, `editor-properties-drawer.mjs`, `diagram-context-menu.mjs`, `editor-versions.mjs` | Wiring changes named in each task |
| `css/architecture-studio.css`, `-diagram.css`, `-guide.css`, `-full-screen.css`, `-versions.css` | Rules for removed rows go; rules for moved controls follow them |
| `tests/helpers/architecture-studio.js` | New helpers `openMenu`, `paletteTool`, `showText`, `canvasTool` |
| `scripts/tests/architecture-studio-workspace-insets.test.js`, `scripts/tests/architecture-studio-parts-hierarchy.test.js` (new) | Units |
| `tests/architecture-studio-floating.spec.js`, `tests/architecture-studio-parts.spec.js` (new) | Browser specs for the new layout |
| `shortcuts.html`, `docs/architecture-studio.md` | Task 10 |

Shared type used below: `Rect = { left: number, top: number, width: number, height: number }` in CSS pixels of the client coordinate space.

---

### Task 1: Panel geometry

**Files:**
- Create: `js/architecture-studio/workspace-insets.mjs`
- Test: `scripts/tests/architecture-studio-workspace-insets.test.js`

**Interfaces:**
- Produces: `largestFreeRect(frame: Rect, obstacles: Rect[]): Rect` and `revealDelta(target: Rect, frame: Rect, obstacles: Rect[], margin = 12): { dx: number, dy: number }` (`dx`, `dy` are the screen-pixel camera pan that moves the target, positive right and down).

- [ ] **Step 1: Write the failing tests**

```js
test('with no panels the whole frame is free', ...)
// largestFreeRect({left:0,top:0,width:1280,height:753}, []) deepEquals the frame
test('top, bottom and left panels leave the rectangle between them', ...)
// frame 1280×753; obstacles top {12,12,1256,48}, bottom {12,693,1256,48}, left {12,76,84,280}
// result {left:96, top:60, width:1184, height:633}
test('a panel in one corner does not shrink the frame more than needed', ...)
// frame 1000×600, obstacle {0,0,200,100} → result area is 1000×500 (top 100) or 800×600 (left 200), whichever is larger: {left:200,top:0,width:800,height:600}
test('a target already clear of every panel does not move', ...)
// revealDelta({left:300,top:200,width:180,height:70}, frame 1280×753, the three panels above) → {dx:0, dy:0}
test('a target under the right panel moves left just clear of it, with the margin', ...)
// obstacles [{left:968,top:76,width:300,height:601}]; target {left:1000,top:300,width:180,height:70} → {dx:-224, dy:0}
// (largest free rect is {0,0,968,753}; target right 1180 must end at 968-12=956)
test('a target larger than the free area aligns its top-left corner with the area', ...)
// free area {96,60,400,300} (build it from obstacles), target 600×500 at {0,0} → {dx:108, dy:72}
```

- [ ] **Step 2: Run** `LANG=en_US.UTF-8 node --test scripts/tests/architecture-studio-workspace-insets.test.js`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement both functions.** `largestFreeRect`: clip obstacles to the frame; the candidate x-edges are the frame's and every obstacle's left and right, the candidate y-edges likewise; take the largest-area rectangle between candidate edges that intersects no obstacle (n ≤ 16 panels, so the O(n⁴) scan is fine); ties keep the earliest found. `revealDelta`: free = `largestFreeRect(frame, obstacles)` inset by `margin`; if the target lies inside it, `{0,0}`; otherwise the smallest translation that puts the target inside, or aligns its top-left with the free area's top-left when it is larger.
- [ ] **Step 4: Run** the test file. Expected: PASS.
- [ ] **Step 5: Checkpoint.**

### Task 2: Parts hierarchy

**Files:**
- Create: `js/architecture-studio/parts-hierarchy.mjs`
- Test: `scripts/tests/architecture-studio-parts-hierarchy.test.js`

**Interfaces:**
- Consumes: palette items as `diagram-projection.mjs` produces them: `{ id, label, disabled?: true|string, group?, note?, menu?: 'More component kinds'|'Connector catalog', choices? }`.
- Produces:
  - `partsHierarchy(palette): { categories: Category[] }`, where `Category = { id: string, label: string, heading: string, direct: boolean, choices: PaletteItem[], entries: Entry[] }` and `Entry = { kind: 'tool', tool: PaletteItem } | { kind: 'nested', label: string, tools: PaletteItem[] }`.
  - `locatePart(hierarchy, toolId): { categoryId: string, nested: string | null } | null`.
- Rules (the spec's section 3, made exact):
  - One category per `group`, in order of first appearance. Items without a group form one category with id `elements`, label and heading *Elements*.
  - `id` is the group's label in lower case with each run of other characters as `-` (`new`, `reuse-a-type`, `connectors`, `public-ports`, `watchdogs`).
  - `label` (the bar's text) equals the group, except *Reuse a type* → *Types* and *Public ports* → *Ports*. `heading` (the box's) is always the group.
  - Items with a `menu` become one `nested` entry per menu name, placed where the first item of that menu was; items with `choices` go to `choices` (rendered at the top of the box), never into a nested box.
  - `direct` is true when the category has no `choices`, no `nested` entry, and at most two tools: those tools sit on the bar itself.

- [ ] **Step 1: Write the failing tests** with fixtures copied from the projection's shapes:

```js
test('the Architecture palette gives New, Types and Connectors, with the kinds and the catalog nested', ...)
// fixture: [{id:'component',label:'New component',group:'New'}, 5 × {id:'component-kind:sink'…, group:'New', menu:'More component kinds'},
//   {id:'type:Decoder',label:'Decoder',group:'Reuse a type'}, {id:'new-connectors',label:'New connectors',group:'Connectors',menu:'Connector catalog',choices:[…]},
//   8 × {id:'connector-kind:pipe'…, group:'Connectors', menu:'Connector catalog'}]
// categories.map(c => [c.id, c.label, c.direct]) deepEquals [['new','New',false],['reuse-a-type','Types',false],['connectors','Connectors',false]]
// new.entries deepEquals [{kind:'tool',tool:<New component>}, {kind:'nested',label:'More component kinds',tools:<5 kinds>}]
// connectors.choices.map(c=>c.id) deepEquals ['new-connectors']; connectors.entries[0] is nested 'Connector catalog' with 8 tools
test('Deployment, Workloads and Availability put their one or two tools on the bar', ...)
// [{id:'host',label:'Host'},{id:'site',label:'Site'}] → one category 'elements', direct true
// [{id:'workload',label:'Workload',disabled:'Add an input port first.'}] → direct true, the tool keeps its disabled reason
// two watchdog kinds in group 'Watchdogs' → id 'watchdogs', direct true
test('the Library palette, ungrouped and with a menu, gets an Elements box', ...)
// [component, 7 kinds with menu, assembly, connector-type, connector] → one category 'elements', direct false, entries: tool, nested(7), tool, tool, tool
test('an empty palette gives no categories', ...)  // partsHierarchy([]) → {categories: []}
test('locatePart finds a nested tool and a top-level tool', ...)
// locatePart(arch, 'connector-kind:pipe') → {categoryId:'connectors', nested:'Connector catalog'}; locatePart(arch, 'type:Decoder') → {categoryId:'reuse-a-type', nested:null}; unknown id → null
```

- [ ] **Step 2: Run** `LANG=en_US.UTF-8 node --test scripts/tests/architecture-studio-parts-hierarchy.test.js`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `partsHierarchy` and `locatePart` in `parts-hierarchy.mjs`.
- [ ] **Step 4: Run** the test file. Expected: PASS.
- [ ] **Step 5: Checkpoint.**

### Task 3: The frame and the Menu

**Files:**
- Create: `js/architecture-studio/editor-page-chrome.mjs`, `js/architecture-studio/editor-menu.mjs`, `css/architecture-studio-workspace.css`, `tests/architecture-studio-floating.spec.js`
- Modify: `_includes/architecture-studio.html` (the secondary bar's three popovers move into the Menu), `_includes/head.html`, `js/architecture-studio/editor.mjs` (mount both modules; `openProject` opens the Menu; line 206's menu-closing selector), `js/architecture-studio/editor-versions.mjs` (line 152's form placement still finds its opener), `css/architecture-studio-diagram.css` (lines 1–58 and 737–750, the page header rules), `tests/helpers/architecture-studio.js`, the specs that open Project, Analysis or Model forms

**Interfaces:**
- Produces:
  - Markup: a `<div class="studio-workspace" data-studio-workspace>` wrapping everything inside the section; a Menu panel `<div class="studio-float" data-studio-float="menu">` holding a button named *Menu* (`data-studio-menu-toggle`, `aria-expanded`, `aria-controls="architecture-studio-menu"`) and the popover `<div id="architecture-studio-menu" data-studio-menu hidden>` with sections headed *Project* (the former Project body, keeping `data-studio-project` on the section), *Analysis* and *Model forms* (their buttons unchanged), *Book* (empty slot `data-studio-menu-book`), and *Help* (*About this view*, *Diagram notation*, *Watch the Studio tutorial*).
  - `mountStudioPageChrome(root): void` — moves `.studio-page-header .studio-book-menu` and `#togglesContainer` into `[data-studio-menu-book]`, adds the class `sr-only` to the page's `h1`, and sets `--studio-frame-top` on the section to `#navnav`'s bottom edge (0 when absent), updated by a `ResizeObserver` on `#navnav`.
  - `mountStudioMenu(root): { open(): void, close({ focus = false } = {}): void, isOpen(): boolean }` — toggles on the button; closes on Esc (calling `preventDefault`, focus back to the button), on a press outside the panel, and when a menu item opens a view.
  - Helper `openMenu(studio, item?)` in `tests/helpers/architecture-studio.js`: opens the Menu if closed; with `item`, clicks the button of that name inside it and returns nothing. `newDesign`, `loadExample` and `newVersion` keep their signatures and use it.
- CSS: the section's height is `calc(100dvh - var(--studio-frame-top, 0px))`, its top margin and border go, `#main-content`'s padding on Studio pages goes, and full screen keeps `100dvh`.

- [ ] **Step 1: Write the failing tests** in `tests/architecture-studio-floating.spec.js`:

```js
test('the workspace fills the window below the site bar in the book page', ...)
// 1280×800: studio box equals {x:0, y:<navnav bottom>, width:1280, height:800-<navnav bottom>}; page heading 'Architecture Studio' exists (getByRole('heading', {level:1})) and is not visible to the eye: its box is 1×1
test('the Menu holds the project, the analysis views, the forms and the book', ...)
// openMenu(studio); then visible: button 'Load example', 'Styles and tactics', 'Model JSON', text 'Book contents', checkbox 'Toggle dark mode'
// Esc closes it and focuses button 'Menu'; choosing 'Styles and tactics' closes it and shows heading 'Styles and tactics'
```

- [ ] **Step 2: Run** `JEKYLL_PORT=4660 npx playwright test --project=chromium tests/architecture-studio-floating.spec.js --reporter=line`. Expected: FAIL, no button *Menu*.
- [ ] **Step 3: Implement** the markup move, both modules, the CSS, and the `head.html` line (load `architecture-studio-workspace.css` after `architecture-studio-full-screen.css`). In `editor.mjs`, line 206 closes `[data-studio-menu]` through `menu.close()` instead of `.studio-primary-bar details[open]`; line 616's focus rule becomes "focus moves when the button sits inside `[data-studio-menu]`".
- [ ] **Step 4: Update the helper and the specs.** Every `getByText('Project')`, `'Analysis'`, `'Model forms'` click becomes `openMenu(studio)`; local helpers that open them (`openProject`, `showView` in `architecture-studio.spec.js`, `showProject` in `-versions.spec.js`) call `openMenu`. `-versions.spec.js:301,312,318-327,335,272,473` assert the Project summary: rewrite them against the Menu button and the *Project* section.
- [ ] **Step 5: Run** the floating spec, then the whole Studio browser suite. Expected: PASS.
- [ ] **Step 6: Checkpoint.**

### Task 4: Top and bottom panels, status line, design path chip

**Files:**
- Modify: `_includes/architecture-studio.html`, `js/architecture-studio/editor.mjs` (lines 65–73, 94, 183–184, 266–274, 305–307, 523–592, 736–740), `js/architecture-studio/editor-guide.mjs`, `js/architecture-studio/editor-problems.mjs`, `css/architecture-studio-workspace.css`, `css/architecture-studio-guide.css`, `css/architecture-studio.css` (the notice and toolbar rules), the specs listed in Step 5
- Test: `tests/architecture-studio-floating.spec.js`

**Interfaces:**
- Produces, in place of `.studio-controls`:
  - Menu panel (Task 3) gains the design name `h2[data-studio-title]` (ellipsis, `title` attribute set to the full name by `editor.mjs` line 286), the Version control `[data-studio-version]` and the history group (*Undo*, *Redo*).
  - Views panel `data-studio-float="views"`: the existing `.studio-view-switch` group *Studio views*.
  - Run panel `data-studio-float="run"`: *Find*, *Run simulation* with its hint, *Cancel simulation*, the readiness popover, a theme button *Dark mode* (`data-studio-theme-toggle`, `aria-pressed` true in dark mode, sun/moon icon plus visible text above 1240 px), *Full screen*. The theme button drives the site's existing `#darkModeToggle` checkbox (sets `checked` and dispatches `change`, so the site's cookie and transition logic stay the only storage) and follows it when it changes elsewhere (the relocated switch in the Menu); in full screen it works the same.
  - Status panel `data-studio-float="status"`: one `role="status"` element holding `span[data-studio-save-status]`, `span[data-studio-run-status]`, and a button *View results* (`data-studio-view-results`, hidden until a run has a result and the Results view is not open). The `role` comes off the two spans.
  - Diagnostics panel `data-studio-float="diagnostics"`, above the status line, holding `[data-studio-diagnostics]` (`role="alert"`, hidden when empty). `showProblems` adds, after a problem whose issue has a diagram location, a button *Show &lt;element&gt;* that calls the host's `showDiagramLocation`.
  - Path panel `data-studio-float="path"`: the guide becomes a chip. Its summary reads *Step N of 7: &lt;label&gt;* beside seven progress marks (`aria-hidden`), the next action button stays (*&lt;label&gt;, next step*), and the steps list opens as a popover above the chip. The overview starts closed at every width (the `(max-width: 1023px)` rule in `editor-guide.mjs` line 59 goes).
  - View descriptions: the paragraph each view shows today under its heading leaves the canvas. *About this view* in the Menu opens a popover with the current view's description; a view with nothing in it yet shows the description in an empty-canvas card centred in the free area (it replaces today's empty-architecture prompt and keeps its call to action).
- Panel placement (CSS): menu top-left, views top-centre, run top-right, path bottom-left, status bottom-centre (diagnostics stacked above it), canvas panel bottom-right (Task 5); 12 px from the edges; panels never overlap at 1280 × 800.

- [ ] **Step 1: Write the failing tests:**

```js
test('one status line reports saving and the run, and offers the results', ...)
// after Run simulation: getByRole('status').filter({hasText:'Simulation complete.'}) visible inside the status panel; open Architecture → button 'View results' visible; click → heading 'Results'
test('the design path is a chip that opens its steps', ...)
// text /^Step \d of 7: / visible; button '<label>, next step' visible; steps hidden; click the chip summary → 7 step buttons visible; Esc closes
test('a 120-character design name never overlaps the views', ...)  // Review Focus 3
// set Design name to 'R'.repeat(120) via the Menu, then: menu panel box and views panel box do not intersect; heading 'R…' has title of 120 chars
test('a view’s description lives in About this view and on an empty canvas', ...)
// new design → Deployment: the empty-canvas card shows the Deployment description; Menu → 'About this view' → same text; relay Architecture: no description paragraph on the canvas
test('the Dark mode button switches the theme and stays in step with the site switch', ...)
// click 'Dark mode' → html has class dark-mode, button aria-pressed true, Menu checkbox 'Toggle dark mode' checked; uncheck it in the Menu → class gone, button aria-pressed false; reload → theme kept
test('a problem names its element and shows it', ...)
// break a model (e.g. remove a handler via the JSON view as in -diagnostics.spec.js), Run → alert visible with button /^Show / → click → that element focused on the canvas
```

- [ ] **Step 2: Run** the floating spec. Expected: the four new tests FAIL.
- [ ] **Step 3: Implement** the markup, the status and diagnostics changes, the chip (`editor-guide.mjs` renders the summary text and progress marks; its API `{ update }` stays), and the CSS.
- [ ] **Step 4: Run** the floating spec. Expected: PASS.
- [ ] **Step 5: Update the specs** that encode the old rows: the exact status checks (`-diagram.spec.js:135`, `-lesson.spec.js:17`, `-review.spec.js:40`, `-rewire.spec.js:204,210,213`, `-wire-alignment.spec.js:29`); the guide spec's design-path tests (`-guide.spec.js`, 35 lines: summary, steps, collapse, narrow start state); `-full-screen.spec.js:120-127` (the path starts closed: assert the chip, not the steps).
- [ ] **Step 6: Run** the whole Studio browser suite. Expected: PASS.
- [ ] **Step 7: Checkpoint.**

### Task 5: Canvas panel, scope panel, insets, and Hide panels

**Files:**
- Create: `js/architecture-studio/editor-panels.mjs`
- Modify: `_includes/architecture-studio.html` (the diagram header and its *Tools* disclosure go), `js/architecture-studio/diagram-editor.mjs` (lines 97–105 go; the header hooks move), `js/architecture-studio/diagram-surface.mjs` (`fit`, `placeTool`, `ensureVisible`, `receivesDrop`, the returned object), `js/architecture-studio/editor.mjs` (mount panels, pass obstacles to the diagram), `css/architecture-studio-workspace.css`, `css/architecture-studio-diagram.css` (lines 251–255 and 811–832), `tests/helpers/architecture-studio.js`, `shortcuts.html`
- Test: `tests/architecture-studio-floating.spec.js`

**Interfaces:**
- Consumes: `largestFreeRect`, `revealDelta` (Task 1).
- Produces:
  - Canvas panel `data-studio-float="canvas"`: *Overlays* (`[data-studio-overlays]`, moved), the zoom group, *Fit diagram* (inside `[data-studio-canvas-controls]`, so `editor.mjs` line 195 still hides it off the diagram views), a disclosure *More canvas actions* with *Reset layout* and the four pan buttons, *Help with diagram connections*, and *Hide panels* (`data-studio-hide-panels`).
  - Scope panel `data-studio-float="scope"`, top-left below the menu panel, shown only when it has content. Inside an assembly or a behavior it starts with a breadcrumb `nav` named *Scope*: the parent crumb is the existing Back button (`[data-studio-diagram-back]`, name unchanged, for example *Back to request*), then a separator (`aria-hidden`), then the scope title `h2[data-studio-diagram-title]` as the current crumb (still visually hidden at top level, where there is no breadcrumb). After the breadcrumb: the alternate view button, *Component settings* (its view-specific labels such as *Network settings*), the style status button, the connector contract and preset lines with *Customize*, and *Open Architecture* (`[data-studio-workload-prerequisite]`).
  - The gesture strip (`[data-studio-diagram-status]`, *Create connected element*, *Cancel gesture*) floats above the status line as `data-studio-float="gesture"` while it has content.
  - `mountStudioPanels(root, { onChange(obstacles: Rect[]) }): { obstacles(): Rect[], hide(): void, show(): void, hidden(): boolean }` — measures every visible `[data-studio-float]` element (a `ResizeObserver` on each, a `MutationObserver` on `hidden` and `class`, and window `resize`), calls `onChange` with their client rectangles, and sets `--studio-inset-top` and `--studio-inset-bottom` on the workspace (the lowest top-panel bottom and the highest bottom-panel top, relative to the workspace). *Hide panels* and Ctrl+\ / Cmd+\ (on the workspace, ignored in text fields and with other modifiers) hide every panel except a button *Show panels* (`data-studio-show-panels`), which restores them and takes focus.
  - Surface: new key `setObstacles(rects: Rect[]): void`. `fit` fits into `largestFreeRect(viewport rect, obstacles)`; `placeTool`'s visible frame is that free rectangle; `ensureVisible` pans by `revealDelta`; `receivesDrop` refuses a drop on an obstacle.
  - Helper `canvasTool(studio, name)`: returns the canvas panel's button of that name, opening *More canvas actions* when the name is *Reset layout* or a pan button.

- [ ] **Step 1: Write the failing tests:**

```js
test('Fit keeps the diagram clear of every panel', ...)
// 1280×800 relay: click 'Fit diagram'; every card box (canvas buttons named like instances) intersects no [data-studio-float] box
test('keyboard focus, Find and selection never leave an element under a panel', ...)
// Tab to a card under the canvas panel after panning it there with 'Pan down'/'Pan right'; Find 'alerts' + Enter; each time the focused card's box intersects no panel box
test('Hide panels shows the bare canvas and Show panels brings them back', ...)
// click 'Hide panels' → only button 'Show panels' remains among panels; Ctrl+\ toggles back; focus on 'Show panels' after hiding
test('resizing the window keeps Fit and focus clear of the panels', ...)  // Review Focus 1
// open the Menu and select decoder2, setViewportSize 1024×768, Fit → no card intersects a panel; Menu still open and inside the window
```

- [ ] **Step 2: Run** the floating spec. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the panels module, the surface changes (pass obstacles from `editor.mjs` through `diagram-editor.mjs` to the surface), the markup moves, and the CSS. Add to `shortcuts.html`'s Architecture Studio table the row: Ctrl+\ or Cmd+\ — "Hide or show the floating panels while the workspace has focus."
- [ ] **Step 4: Run** the floating spec. Expected: PASS.
- [ ] **Step 5: Update the specs:** `Tools` uses become `canvasTool` (9 lines: `-code-view`, `-diagram`, `-history`, `-improve`, `-overlays`, `-rewire`); `-overlays.spec.js`'s `openOverlays`; `-history.spec.js:241-264` and `-overlays.spec.js:133-140` (narrow Tools); the free-canvas tests of section 3B in the inventory (`-palette-preview`, `-navigation`, `-component-actions:100-113`, `-nested-visual:228-237`, `-deployment-placement:71-83`, `-rewire:236-237`, `-layout:149-164`): drop points move inside `largestFreeRect`'s area.
- [ ] **Step 6: Run** the whole Studio browser suite. Expected: PASS.
- [ ] **Step 7: Checkpoint.**

### Task 5b: The grid moves with the diagram (added at the user's request on 2026-12-05)

The user asked for the grid to "move with the diagram elements, so that it's a real solid canvas". Today the dots are the viewport's fixed background (`css/architecture-studio-diagram.css` ~310, 21 px spacing), while the cards move through the stage's transform (~319); the camera sets `--diagram-pan-x/y` and `--diagram-scale` on the stage only (`diagram-surface.mjs` `drawCamera` ~186).

**Files:** Modify `js/architecture-studio/diagram-surface.mjs` (`drawCamera`), `css/architecture-studio-diagram.css`; Test: `tests/architecture-studio-floating.spec.js`

**Interfaces:**
- `drawCamera` also sets `--diagram-pan-x`, `--diagram-pan-y` and `--diagram-scale` on the viewport element (the one that paints the grid), or the grid moves to a layer that inherits them; the grid's `background-position` is the pan and its `background-size` is `calc(21px * var(--diagram-scale))`, so a grid dot under a card stays under it while panning, zooming, Fit, and dragging the canvas. Dot radius scales too, clamped so dots stay visible (at least 0.6 px) and never blotchy (at most 1.6 px).
- Print and reduced motion unchanged; no animation added.

- [ ] **Step 1: Write the failing test** `'the grid moves with the diagram when panning and zooming'`: read the viewport's computed `background-position` and `background-size`, and a card's box; click *Pan right* (via `canvasTool`) and *Zoom in*; assert the background position moved by the same x offset as the card (±1 px) and the size equals 21 × the new zoom (±0.5 px).
- [ ] **Step 2: Run** the floating spec. Expected: FAIL (position stays `0px 0px`).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the floating spec, the overlays, history and diagram specs, then the whole Studio suite. Expected: PASS.
- [ ] **Step 5: Look** at the relay example: drag the canvas and zoom; the grid travels with the cards.
- [ ] **Step 6: Checkpoint.**

### Task 5c: Back to the previous view (added at the user's request on 2026-12-05)

The user asked for "a back button to go back to the previous view (not undo, just back in the view stack)". A view here is a place the Studio shows: one of the six views, a sheet (Results, an analysis view, a form, Model JSON), or a nested scope (an assembly, a component's behavior, a connector type). Undo and redo stay design history; this is navigation history only and never changes the design.

**Files:** Create `js/architecture-studio/editor-view-history.mjs`, `scripts/tests/architecture-studio-view-history.test.js`; Modify `_includes/architecture-studio.html` (button in the views panel, before the view group), `js/architecture-studio/editor.mjs` (`openView`), `js/architecture-studio/diagram-editor.mjs` (scope changes), `css/architecture-studio-workspace.css`; Test: `tests/architecture-studio-floating.spec.js`

**Interfaces:**
- `createViewHistory({ limit = 50 } = {}): { visit(place), back(): place | null, peek(): place | null, clear() }` (pure). `place = { view: string, scope: string | null, label: string }`. `visit` ignores a place equal to the current one; `back` pops the current place and returns the previous; the stack drops its oldest entry past `limit`.
- Button `data-studio-view-back`, named *Back to <previous label>* (for example *Back to Results*, *Back to Architecture*, *Back to request behavior*), with a left-arrow icon and the label visible as a tooltip; disabled (`aria-disabled="true"`, still focusable) with the name *Back* when there is no previous place. Activating it opens the previous place through the same code paths as choosing it (`openView`, the scope open), without pushing a new entry, and keeps focus on the button (or on the new view's heading when the button becomes disabled).
- Places come from every navigation: view buttons, the View disclosure, Menu items that open sheets, Run opening Results, *View results*, *Back to the diagram* (Task 8), opening and leaving a nested scope, Find jumping to another view. Loading a design or an example clears the history.
- Keyboard: none added (Alt+Left belongs to the browser).

- [ ] **Step 1: Write the failing unit tests** in `scripts/tests/architecture-studio-view-history.test.js`: visit A, B, C → back returns B, then A, then null; visiting the current place twice keeps one entry; the limit drops the oldest; `peek` names the previous place without popping.
- [ ] **Step 2: Run** them. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the pure module.
- [ ] **Step 4: Write the failing browser test** `'Back returns to the previous view without changing the design'`: relay example; Architecture → Deployment → Menu *Styles and tactics* → Run simulation (Results); press *Back to Styles and tactics* → that sheet's heading shows; *Back to Deployment* → Deployment; *Back to Architecture* → Architecture; the button is then disabled and named *Back*; Undo's state and the design JSON are unchanged throughout. Second test: open decoder1's behavior, then *Back to Architecture* returns to the top level with decoder1 selected.
- [ ] **Step 5: Implement** the wiring, markup and CSS (the button sits at the left end of the views panel and stays visible when the views fold; 24 × 24 minimum, 44 px on touch).
- [ ] **Step 6: Run** the unit test, floating spec, and the whole Studio suites. Expected: PASS.
- [ ] **Step 7: Checkpoint.**

### Task 6: Build bar and parts boxes

**Files:**
- Create: `js/architecture-studio/diagram-parts.mjs`, `css/architecture-studio-parts.css`, `tests/architecture-studio-parts.spec.js`
- Modify: `js/architecture-studio/diagram-surface.mjs` (`attachPalette`, `renderPalette`, the tool-menu helpers at 1032–1050 go), `js/architecture-studio/diagram-surface-markup.mjs` (`diagramToolGroup`, `diagramToolMenu` go; `diagramTool`, `diagramToolChoice` stay), `js/architecture-studio/diagram-editor.mjs` (lines 92–94, 337–341, 366–369, 485–487, 504–512), `js/architecture-studio/diagram-context-menu.mjs` (double-click), `_includes/architecture-studio.html` (the palette frame becomes the build bar panel), `_includes/head.html`, `tests/helpers/architecture-studio.js`, `shortcuts.html`

**Interfaces:**
- Consumes: `partsHierarchy`, `locatePart` (Task 2); the surface's `placeTool(id)`, `dragTool(event, id)` and `choosePalette(id, value)` paths.
- Produces:
  - Build bar panel `data-studio-float="build"` (group named *Add to &lt;view title&gt;*): one button per category (`aria-expanded`, `aria-controls`), or for a `direct` category its tools as `diagramTool` buttons; then *Search*; then *Text* (wired in Task 8, `data-studio-representation-toggle`, `aria-pressed`).
  - A box per open level (`section` labelled by its `h2` heading, `data-studio-float="parts-box"`), beside the bar: choices first (`diagramToolChoice`), then entries as `diagramTool` rows (with notes as visible secondary text) and nested entries as buttons that open the level-3 box to the right. Only one level-2 box at a time. Boxes stay open after a part is placed; they close with their × (*Close &lt;heading&gt;*), Esc (innermost first, `preventDefault`, focus back to the opener), or another category.
  - *Search* opens a box with a field *Search parts* that filters every tool of the current view by label and lists matches as `diagramTool` rows.
  - `mountDiagramParts(container, host): { render(palette): void, focusTool(toolId): boolean, close(): void }`, `host = { place(toolId), drag(event, toolId), choose(choiceId, value), chosen(choiceId) }`. `render` skips an unchanged palette and restores focus by tool id, as `renderPalette` does today.
  - Surface: `attachPalette(container)` mounts the parts module; new key `focusPaletteTool(toolId): boolean` (opens the box from `locatePart`, then focuses the tool); `diagram-editor.mjs`'s `focusPaletteTool` uses it.
  - Double-clicking empty canvas opens the canvas menu (`Canvas actions` → *Add component here*) at the pointer, listing every enabled tool of the current view.
  - Helper `paletteTool(studio, name)`: opens the box (or nested box) that holds the button *Add &lt;name&gt;* and returns it.

- [ ] **Step 1: Write the failing tests** in `tests/architecture-studio-parts.spec.js`:

```js
test('categories open boxes, and the catalog opens a third level', ...)
// relay Architecture: bar buttons 'New', 'Types', 'Connectors', 'Search', 'Text'; click 'Connectors' → region 'Connectors' with combobox 'New connectors' and button 'Connector catalog'; click it → region 'Connector catalog' with button 'Add Pipe'
test('a part placed from a box keeps the box open for the next one', ...)
// open 'Types', click 'Add Decoder' → a new decoder card focused; region 'Reuse a type' still visible; press Enter on 'Add Decoder' again → a second new card
test('dragging a part from a box places it where it is dropped', ...)
// drag 'Add Decoder' to a free canvas point (inside largestFreeRect) → new card's box contains the drop point
test('Esc closes the innermost box first and returns focus to its opener', ...)
// Connectors → Connector catalog; Esc → catalog closed, focus on 'Connector catalog'; Esc → Connectors closed, focus on 'Connectors'
test('Deployment, Workloads and Availability show their parts on the bar', ...)
// Deployment: button 'Add Host' on the bar; Availability: 'Add Ping/echo watchdog' on the bar
test('a view without usable parts opens no empty box', ...)  // Review Focus 4
// new design → Workloads: 'Add Workload' disabled with its reason as description; no region with a box heading
test('Search finds a nested part', ...)  // 'Search' → type 'pipe' → button 'Add Pipe'
test('double-clicking empty canvas offers the view’s parts at the pointer', ...)
// dblclick at a free point → menu 'Add component here' lists 'Decoder'
```

- [ ] **Step 2: Run** `JEKYLL_PORT=4660 npx playwright test --project=chromium tests/architecture-studio-parts.spec.js --reporter=line`. Expected: FAIL.
- [ ] **Step 3: Implement** the parts module, the surface and editor changes, the context-menu double-click, the markup and the CSS module (load it after `architecture-studio-workspace.css`). Update `shortcuts.html`: the Studio row about closing *More component kinds* or the *Connector catalog* panel now reads "In a parts box, Esc closes the innermost box and returns focus to the button that opened it."
- [ ] **Step 4: Run** the parts spec. Expected: PASS.
- [ ] **Step 5: Update the specs** through `paletteTool` (122 lines in 19 specs; `-visual-build.spec.js`'s `add()`), and rewrite the palette layout tests: `-layout.spec.js:82-108,119-129`, `-diagram.spec.js:248-293`, `-guide.spec.js:112-137`, `-history.spec.js` (*Add elements*).
- [ ] **Step 6: Run** the whole Studio browser suite. Expected: PASS.
- [ ] **Step 7: Checkpoint.**

### Task 7: Properties card and selection toolbar

**Files:**
- Create: `js/architecture-studio/diagram-selection-toolbar.mjs`
- Modify: `_includes/architecture-studio.html` (`[data-studio-properties-panel]`, `[data-studio-component-actions]`, `[data-studio-diagram-settings]` move), `js/architecture-studio/diagram-editor.mjs` (`renderSelection` at 318–325; `onZoom`), `js/architecture-studio/diagram-surface.mjs` (new key), `js/architecture-studio/diagram-context-menu.mjs` (the Actions button's new home), `css/architecture-studio-workspace.css`, `css/architecture-studio-diagram.css` (lines 699–733)
- Test: `tests/architecture-studio-floating.spec.js`

**Interfaces:**
- Produces:
  - The Properties card: `[data-studio-properties-panel]` (region *Properties*, heading kept) becomes `data-studio-float="properties"`, floating at the right between the inset lines, with *Close properties* and a collapse toggle *Collapse properties* (`aria-expanded`, keeps only the heading row visible). Opening it calls `surface.reveal(selected)` after the panels re-measure, so the selection ends clear of the card.
  - Surface: new key `boxOnScreen(nodeId): Rect | null` (the card's client rectangle).
  - `mountSelectionToolbar(element, host): { update({ selection, graph, box }): void }`, `host = { openNested(item), duplicate(item), remove(item) }`. The toolbar (`data-studio-float="selection"`, group *&lt;label&gt; actions*) holds *Open behavior* or *Open assembly* (when the element has a nested view), *Duplicate*, *Delete*, and the existing Actions button (*Actions for &lt;label&gt;*), positioned by `--studio-selection-x/y` above the card, or below it when the space above is under a top panel. It hides for edges and non-instance selections. `diagram-editor.mjs` calls `update` on selection changes and from `onZoom` (camera moves).

- [ ] **Step 1: Write the failing tests:**

```js
test('selecting a component opens its Properties card and a toolbar beside it', ...)
// click decoder2 → region 'Properties' visible with 'Instance ID' value 'decoder2'; group 'decoder2 actions' with buttons 'Open behavior','Duplicate','Delete','Actions for decoder2'; the card and decoder2's box do not intersect
test('Duplicate and Delete in the selection toolbar act on the selected component', ...)
// Duplicate → a new card 'decoder5' focused; Delete on it → it is gone; Undo brings it back
test('collapsing the Properties card keeps its heading', ...)
// 'Collapse properties' → 'Instance ID' hidden, heading 'Properties' visible, aria-expanded false
```

- [ ] **Step 2: Run** the floating spec. Expected: FAIL.
- [ ] **Step 3: Implement** the card CSS, the toolbar module, the surface key, and the wiring.
- [ ] **Step 4: Run** the floating spec, then the whole Studio browser suite; update `-code-view.spec.js:216-226` and `-component-actions.spec.js:118-127` for the Actions button's new position. Expected: PASS.
- [ ] **Step 5: Checkpoint.**

### Task 8: Sheets and the Text switch

**Files:**
- Modify: `js/architecture-studio/editor.mjs` (`openView` 192–209; view buttons 607–619; the results renderer), `js/architecture-studio/editor-dsl.mjs` (lines 61–106: the tablist becomes one toggle), `_includes/architecture-studio.html` (each non-diagram panel's heading row; the representation tabs go), `css/architecture-studio-workspace.css`, `tests/helpers/architecture-studio.js`, `shortcuts.html`
- Test: `tests/architecture-studio-floating.spec.js`

**Interfaces:**
- Produces:
  - Every `[data-studio-panel]` other than `diagram`, and the DSL pane, displays as a sheet between `--studio-inset-top` and `--studio-inset-bottom`, 12 px from the sides, scrolling inside. The diagram panel stays rendered beneath and gets `inert` while a sheet is open; the canvas panel hides.
  - Each sheet's heading row gets *Back to the diagram* (`data-studio-sheet-back`), which opens the last diagram view. The Results sheet adds *Show on the diagram*, which calls `diagram.showOverlay('results')` and opens that view.
  - Focus rules stay as today (spec section 5): a sheet opened from the Menu focuses its heading; one opened from the views panel keeps focus on its button; *Run simulation* opens Results and keeps focus on Run.
  - `editor-dsl.mjs`: `[data-studio-representation-toggle]` (*Text*, `aria-pressed`) switches between the diagram and the DSL sheet; the per-scope choice, `beforeSelect` flushing, and `showDiagram()` stay. The arrow-key tab row comes off `shortcuts.html`.
  - Helper `showText(studio, on)`: sets *Text* pressed or not.

- [ ] **Step 1: Write the failing tests:**

```js
test('Results opens as a sheet between the panels and returns to the diagram', ...)
// Run → heading 'Results' inside a sheet whose box lies between the top panels' bottom and the bottom panels' top; button 'Back to the diagram' → canvas visible, focus on view button 'Architecture'
test('Show on the diagram turns on the Results overlay', ...)  // → Overlays has 'Results' checked
test('the canvas behind a sheet cannot be reached with Tab', ...)  // Tab through the sheet never lands on a card
test('Text shows the design as text and back', ...)  // click 'Text' → textbox for the DSL visible, pressed true; click again → canvas
```

- [ ] **Step 2: Run** the floating spec. Expected: FAIL.
- [ ] **Step 3: Implement** the sheet CSS, `openView` and the Back and overlay buttons, the DSL toggle.
- [ ] **Step 4: Update the specs** through `showText` (37 lines in 9 specs; rewrite `-dsl.spec.js:113-115`, the arrow-key test) and the sheet layout tests (`-improve.spec.js:211-223`; the 320 px reflow tests listed in the inventory section 3C keep their assertions).
- [ ] **Step 5: Run** the floating spec, then the whole Studio browser suite. Expected: PASS.
- [ ] **Step 6: Checkpoint.**

### Task 9: Narrow screens and phones

**Files:**
- Modify: `_includes/architecture-studio.html` (the *View* menu; phone copies of *Undo*, *Redo* in the canvas panel and *Find* in the Menu), `js/architecture-studio/editor.mjs` (history and view buttons as lists), `js/architecture-studio/editor-find.mjs` (every `[data-studio-find]`), `js/architecture-studio/diagram-parts.mjs` (sheet mode), `js/architecture-studio/editor-properties-drawer.mjs` (narrow screens, not only full screen), `css/architecture-studio-workspace.css`, `css/architecture-studio-parts.css`, `css/architecture-studio-full-screen.css`
- Test: `tests/architecture-studio-floating.spec.js`, `tests/architecture-studio-parts.spec.js`, `tests/architecture-studio-full-screen.spec.js`

**Interfaces:**
- Produces:
  - A container query on `[data-studio-workspace]` (`container-type: inline-size`): below 1240 px the views panel shows a disclosure *View: &lt;current view&gt;* listing the six view buttons, and hides the segmented group with `display: none`.
  - At 680 px and below: one top bar (*Menu*, the *View* menu, *Run simulation* showing *Run*, *Full screen*); the path chip below it; the canvas panel shows *Undo*, *Redo*, *Fit diagram* and *More canvas actions* (zoom, reset, pan, *Hide panels*); *Find* sits at the top of the Menu. `editor.mjs` and `editor-find.mjs` handle every element with the hook, so the copies stay in step (`aria-disabled`, focus return).
  - `mountDiagramParts` gains sheet mode below 681 px (`matchMedia`): the bar becomes one button *Add* that opens a bottom sheet (`data-studio-float="parts-box"`, dialog-like, heading *Add to &lt;view&gt;*): categories as rows; a category shows its parts with *Back*; a nested entry likewise. Placing a part closes the sheet.
  - `mountStudioPropertiesDrawer` applies below 681 px whether or not full screen is on: selecting shows the selection toolbar plus *Properties*; the card opens as a bottom sheet only on demand.

- [ ] **Step 1: Write the failing tests:**

```js
test('on a narrow window the views fold into one View menu', ...)
// 1024×768: button 'View: Architecture' visible, buttons 'Availability' etc. hidden until it opens; choosing 'Deployment' shows the Deployment view
test('at 200% text the top panels never overlap', ...)  // Review Focus 2
// 1280×800 with page.addStyleTag('html{font-size:200%}') on the studio root's font: no two top [data-studio-float] boxes intersect; scrollWidth ≤ 1280
test('on a phone the editing controls stay visible and Add opens a drill-down', ...)
// 320×720: buttons 'Menu','View: Architecture','Run simulation','Undo','Redo','Fit diagram' in viewport; 'Add' → 'Connectors' → 'Connector catalog' → 'Add Pipe' → card placed, sheet closed; scrollWidth ≤ 320
test('on a phone Properties opens on demand', ...)
// select decoder1 → button 'Properties' in its toolbar, region 'Properties' hidden; click → visible, 'Instance ID' fully in viewport
```

- [ ] **Step 2: Run** the floating and parts specs. Expected: FAIL.
- [ ] **Step 3: Implement** the container query, the phone layout, the parts sheet mode, the drawer change.
- [ ] **Step 4: Rewrite** `tests/architecture-studio-full-screen.spec.js` (tests at lines 15–23, 38, 46, 80–98, 105–117) for the new layout: the workspace fills the screen; the phone view menu replaces the one-row tabs; and the remaining phone geometry tests (`-diagram.spec.js:248-266` at 390 and 320 px, `-hints.spec.js:69-103`).
- [ ] **Step 5: Run** the whole Studio browser suite. Expected: PASS.
- [ ] **Step 6: Checkpoint.**

### Task 10: Keyboard, dialogs, documentation, audits

**Files:**
- Modify: `_includes/architecture-studio.html` (skip link; landmark names), `js/architecture-studio/editor-full-screen.mjs` (Esc ignores an open parts box or the Menu), `css/architecture-studio-workspace.css`, `shortcuts.html`, `docs/architecture-studio.md`, `SEBook/tools/architecture-studio-lesson.md` only if its text names a moved control
- Test: `tests/architecture-studio-floating.spec.js`

**Interfaces:**
- Produces: a link *Skip to canvas* first in the workspace, visible on focus, targeting the canvas region (`id="architecture-studio-canvas"` on `[data-studio-viewport]`); each panel a group or landmark with a name (*Design and menu*, *Studio views*, *Run*, *Add to &lt;view&gt;*, *Canvas*, *Design path*, *Status*); Esc order: level-3 box, level-2 box, Menu or popover, then the window-covering full screen.

- [ ] **Step 1: Write the failing tests:**

```js
test('Skip to canvas moves focus past the panels', ...)  // first Tab in the workspace → link 'Skip to canvas' visible; Enter → focus in region 'Diagram canvas'
test('Esc closes the innermost thing first, full screen last', ...)
// without the Fullscreen API: Full screen, open Connectors → catalog, open Menu? (one at a time): Esc closes the box, then the next Esc leaves full screen
test('dialogs sit above the panels and close first', ...)  // Review Focus 5
// Replace design (after an edit, Menu → New design) and Find, in the page and in full screen: dialog visible and topmost at its centre point (document.elementFromPoint), Tab stays inside, Esc closes the dialog and leaves panels and full screen as they were
```

- [ ] **Step 2: Run** the floating spec. Expected: FAIL.
- [ ] **Step 3: Implement** the skip link, the names, the Esc rule.
- [ ] **Step 4: Update the documentation.** `docs/architecture-studio.md`: the sections that describe the toolbar, palette, Tools, design path, status, Properties and full screen describe the panels instead (the floating workspace, the parts hierarchy, Hide panels, sheets, phones). `shortcuts.html`: confirm the Ctrl+\ row (Task 5) and the parts-box Esc row (Task 6), and remove rows for controls that no longer exist (the representation tab arrow keys, Task 8).
- [ ] **Step 5: Run** the floating spec, the whole Studio unit and browser suites, then `WCAG_AUDIT_URL_FILTER='/SEBook/tools/architecture-studio' JEKYLL_PORT=4660 npx playwright test --project=chromium tests/wcag22-complete-audit.spec.js --reporter=line` and `WCAG_PRINT_AUDIT_URL_FILTER='/SEBook/tools/architecture-studio' JEKYLL_PORT=4660 npx playwright test --project=chromium tests/wcag22-print-audit.spec.js --reporter=line`. Expected: all pass.
- [ ] **Step 6: Look at the result** in the browser preview at 1280 × 800, 768 × 1024 and 390 × 844, in light and dark mode, on the relay example from an empty design to a result, and compare with the *Chosen direction* mockups.
- [ ] **Step 7: Checkpoint.**

### Task 11: Higher-contrast pass (added at the user's request on 2026-12-05)

The user asked for the editor to be "a bit more high contrast overall to make it easier to read and see structure", in both themes. The palette stays the Studio's own (navy, blue accent, white or deep navy surfaces); only lightness moves.

**Files:**
- Modify: `css/architecture-studio.css` (the `--studio-*` tokens in base and `html.dark-mode`), `css/architecture-studio-workspace.css`, `css/architecture-studio-parts.css`, `css/architecture-studio-diagram.css` (card, port, connector, grid colours), other `css/architecture-studio-*.css` only where they hard-code a colour the tokens should own
- Create: `scripts/tests/architecture-studio-contrast.test.js`
- Test: `tests/architecture-studio-floating.spec.js`

**Interfaces:**
- Produces: two new tokens, `--studio-panel-edge` (floating panel, box, sheet and card outlines) and `--studio-line` (connector lines and port outlines), defined in base and `html.dark-mode`; every floating panel, parts box, sheet, Properties card, diagram card, and form field uses them instead of `--studio-divider`.
- Targets (contrast ratios by the WCAG relative-luminance formula), in light and in dark:
  - `--studio-text` and `--studio-muted` on `--studio-bg` and on `--studio-surface`: at least 7:1.
  - `--studio-accent` against `--studio-accent-text`, and `--studio-emphasis-text` on `--studio-emphasis`: at least 7:1.
  - `--studio-panel-edge` against `--studio-bg`, `--studio-surface` and the canvas background: at least 3:1 (structure visible without relying on shadow).
  - `--studio-line` against the canvas background: at least 4.5:1.
  - `--studio-focus` against everything it outlines: at least 3:1, drawn at 2 px or more.
  - Canvas grid dots: visible but quiet, between 1.4:1 and 2:1 against the canvas background (decorative; the cards and lines must stand out from them).
  - Panel shadows stay, but no edge relies on its shadow alone.

- [ ] **Step 1: Write the failing test** `scripts/tests/architecture-studio-contrast.test.js`: read the token values from `css/architecture-studio.css` (and the canvas background and grid colour wherever they are defined) for the base block and the `html.dark-mode` block, compute the ratios, and assert each target above by name (one `test` per target per theme, for example `'light: muted text on the surface is at least 7:1'`).
- [ ] **Step 2: Run** `LANG=en_US.UTF-8 node --test scripts/tests/architecture-studio-contrast.test.js`. Expected: FAIL (today's light divider `#cbd6e1` on white is about 1.5:1, and the new tokens do not exist).
- [ ] **Step 3: Implement** the token values and switch the components to them. Keep print on the light values (`print-light.css` still applies).
- [ ] **Step 4: Add a browser test** in `tests/architecture-studio-floating.spec.js`: `'panels and cards have a visible edge in both themes'` — for the menu panel, a parts box, the Properties card and a diagram card, read the computed `border-color` and the computed background behind them, and assert at least 3:1 in light and after clicking *Dark mode*.
- [ ] **Step 5: Run** the contrast unit test, the floating spec, the whole Studio suites, and the WCAG audit command from Task 10. Expected: all pass.
- [ ] **Step 6: Look** at http://localhost:4660/SEBook/tools/architecture-studio in light and dark at 1280 × 800 with the relay example: structure (panels, boxes, cards, connectors) reads at a glance; nothing looks harsh or neon.
- [ ] **Step 7: Checkpoint.**
