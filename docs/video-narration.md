# Video narrations

Video narrations use the shared [study tools](narration-study.md), including
learner-controlled prediction pauses and searchable cue review. Optional study
companions add question-specific review/retries and authored practice. These
interactions belong to the common player, not topic choreographies.

A video narration is a narrated lesson with one screen that shows, cue by
cue, an animated stage drawn with the song-video engine. It plays like a
video, with the music player's controls, and shares its transport, one
knowledge check per section, and the reading and print views with the
design-pattern lessons. The screen can also show a structured-text slide, an
ArchUML diagram, or code, for lessons whose storyboard defines `slides`,
`diagrams`, or `languages`; a lesson that animates should draw its structured
text and diagrams on the stage too, so the whole video keeps one style. The
first lesson is Scrum (`SEBook/process/scrum.md`), animated in all 49 cues on
the story wall; Module Blood Groups (`SEBook/designprinciples/blood-groups.md`)
is animated on an architectural blueprint, as are the three architectural
styles in `SEBook/architectural_styles/`: Publish-Subscribe (`pubsub.md`),
Layers (`layers.md`), and Pipes and Filters (`pipes_and_filters.md`). Each of
those teaches its style as motivation, rules, and consequences; their teaching
design and sources are in `docs/publish-subscribe-narration.md`,
`docs/layered-style-narration.md`, and `docs/pipes-and-filters-narration.md`.
Quality attribute scenarios (`SEBook/quality_attributes.md`) is drawn on the
same blueprint: it follows a real ticket presale, shows quality attributes as
the load-bearing walls of a floor plan, and builds a six-part scenario in one
recurring figure (`docs/quality-attribute-scenarios-narration.md`). Its
choreography is split into one scene module per part of the lesson, all
called from one entry point.
Test-Driven Development (`SEBook/testing/tdd.md`) is animated on the test
bench, the backdrop for testing and quality assurance (a lab notebook page
on a laboratory bench, with sketches of experiments and test tubes in the
cycle's colors, as the blueprint is architecture's and the post-it wall is
process's), and draws its code on the stage in four languages
(`docs/tdd-narration.md`). User Stories (`SEBook/userstories.md`) returns to
the story wall, which it shares with Scrum and with its chapter's song: it
follows one story of a campus lost-and-found app from a feature list to a
card with acceptance criteria, then through the six INVEST criteria, and
splits its choreography into one module per group of scenes
(`docs/user-stories-narration.md`).

Use a video narration for a topic that is explained with pictures and
structured text rather than one evolving code example (processes,
architectures, team practices). A design-pattern lesson
(`docs/narrated-pattern.md`) remains the right type for a pattern taught
through four-language code.

The versioned authoring contract and a complete minimal example are in
[`narration-format.md`](narration-format.md). Use the shared compiler and
`narration.html` entry point for every new lesson.

## Files

| File | Role |
|---|---|
| `_data/narrations/<topic>.yml` | Readable speech (`say`), scene order, teaching text, navigation, and lesson metadata. |
| `_data/narration_visuals/<topic>.json` | Separate renderer settings, slides, diagrams, language metadata, and scene/cue visual state. |
| `_data/explainers/<topic>_quizzes.yml` | One check per scene id (a scene without an entry has none), or `questions:` for the summary. |
| `_data/explainers/<topic>_timing.json` | Written by the renderer: cue times, each cue's `speech_end`, and the speech fingerprint. |
| `site.data.video_narrations` | Compiled compatibility view; metadata comes from the script’s `lesson` and the visual package’s `presentation`. Do not create a second registry file. |
| `_includes/narration.html`, `_includes/video-narration.html` | Public entry point and video adapter; pass `topic` to `narration.html`. |
| `_includes/narrated-lesson-navigation.html` | Shared two-level roadmap, visible from the opening frame. |
| `_includes/video-narration-reading.html` | Every cue with its panels: reading and print views, the transcript, and the source the player copies from. |
| `_includes/video-narration-slide.html` | One cue's slide (layouts below). |
| `_layouts/video-narration-stage.html`, `css/video-narration-stage.css` | The animation frame's page, and the stage's light and dark tokens. |
| `_layouts/narrated-pattern-reader.html` | Reading and print views of both lesson types (`video_narration: true`). |
| `js/video-narration.js` | The player adapter: panels per cue, copies settled panels, poses the stage. |
| `js/video-narration-stage.js` | Inside the frame: turns cues into song lines, builds the choreography, `seek(time)`. |
| `js/narration-player.js` | Shared by every kind: playback lifecycle, section checks, replay, continuation, and roadmap/step navigation. Visuals come from `VideoNarrationVisuals.createRenderer`; diagram copies use `NarrationDiagram`. |
| `css/video-narration.css` | The screen, panels, and slide layouts, in both themes and print. |
| `js/video-narration/wall-kit.js`, `css/video-narration-wall-kit.css` | The materials every animated lesson draws with (`WallKit`): paper cards, notes, badges, speech bubbles, checklists, list cards, frames, arrows, slots, balances, and each picture's heading strip (`topicTag`) over its scaled body. Class names keep the `sk-` prefix. |
| `js/video-narration/uml-kit.js`, `css/video-narration-uml-kit.css` | Software structure in UML notation and ArchUML's palette (`UmlKit`), loaded between the wall kit and the architecture kit: diagram frames whose tab always names the view (`cmp C&C view`, `pkg Module view`, `deployment Allocation view`; `fullName` spells it out, as in `Component-and-connector (C&C) view`, on a lesson's first frame of that view) and whose key explains the symbols (including the `forbidden`, amber «bridge», and `association` glyphs); components with ports; packages and «layer» packages with module chips; classes and interfaces; deployment nodes; connectors (flow, link, dependency, realization, association; `tone: 'amber'` for a documented bridge, never for a forbidden use) attached port to port; stereotype labels; and dog-eared notes (`callout`) whose dotted anchor line can bend around shapes (`via`). Elements are paper pieces in both themes, lines and frames follow the stage's tokens, and a frame's sheet is a tinted film over the blueprint. `diagramNotationProblems` in `tests/helpers/video-narration-stage.js` checks every frame's view and key, and that no note paints over its outline; `textSpillProblems` checks, in every kit, that no words spill out of the card, tag, label, or shape they are written on; `attachmentPortProblems` checks that every line ending on a component's outline ends at a port, and that no port sits on a topic, which is a connector. |
| `js/video-narration/arch-kit.js`, `css/video-narration-arch-kit.css` | The architecture lessons' shared materials (`ArchKit`), built on the wall kit, beside the UML kit: components as cards whose state (down, changed, new, same, busy, crashed) is a class plus an icon and words, wires, message queues, code cards with diff and gutter tags, rule plaques (numbered only where the rule is defined, elsewhere named only, since every other reference names a rule; `parts` splits one rule into named parts), promoted and inhibited quality cards, trade-offs (`tradeoff`: the wall kit's balance with pans colored like the quality cards, each quality with the rules it follows from, as name chips on their own line, and why), tokens that travel along a path, readouts, topics (the publish-subscribe connector, drawn as a channel in the connectors' ink with its «topic» name as a label, never as a component), and a code-search result; `ArchKit.shape` builds path data for circles and boxes, so a detailed illustration draws one path per paint. |
| `js/video-narration/<topic>.js`, `<topic>-kit.js`, `css/video-narration-<topic>.css` | The topic's choreography and its own objects, loaded only in its frame after the wall kit (and, for an architecture lesson, after the architecture kit). |
| `_includes/video-narration-stage-element.html` | The stage element, shared by the stage frame and the notes: topic, theme, and the sheet lettering a theme may print. |
| `_data/explainers/<topic>_notes.yml` | Key points per cue for the printable notes. |
| `_layouts/narration-notes.html`, `_includes/narration-notes.html`, `css/video-narration-notes.css`, `js/narration-notes.js` | Shared editable handout for every narration kind: settles visuals, saves student writing locally, and prints. |
| `_includes/narration-note-visual.html`, `_includes/narration-note-editor.html` | Reuse each kind's visuals and provide labeled rich-text fields with semantic print content. |
| `js/narration-note-rich-text.js` | Shared sanitization and keyboard/paste editing; preserves native undo history. Storage and export stay in the notes lifecycle. |
| `_includes/video-narration-stage-assets.html` | The stage's styles, data, and scripts, shared by the stage frame and the notes. |

## The player

The lesson plays like a video. The video holds the scene's header (number,
part strip, title, and task), then a frame (`.vn-frame`) with the screen, the
captions (the narration text, on by default), and a control bar; below the
video come the cue's step and note and the scene's takeaway. The complete
clickable part strip stays visible on every scene, including the opening frame
before playback and the summary. Each part jumps to its first scene. The
second-level outline shows the current part's scenes; an overview without a
`part` previews the first registered part's scenes without marking either a
part or a scene as current. The control bar is the one every narration
shares (`_includes/narration-player-controls.html`, see
`docs/narration-format.md`), which is the music player's: position; play,
back and forward 5 seconds, previous and next scene, and time; the code
language when there is code, mute, volume, captions (CC), settings (scene,
speed, caption size, landscape in full screen, and this player's "Animate
visuals" and knowledge check), and full screen. The compact bar stays at the
bottom in both modes, with checks and closer looks sharing one marker lane.
Outside fullscreen, a synchronized play/pause shortcut sits at the upper left
beside the scene header. Settings open above the bottom bar.

For a continuous demonstration, set `demonstration: true` in the script's
`lesson` metadata. Use descriptive cue headings and omit task prompts,
checkpoints, and prediction cues. The playback, captions, transcript, and
print views are available. The player skips the study controls.

On phones the header uses smaller text (at least 16px), two horizontally
scrolling navigation rows, and a compact title and task. In touch fullscreen
the header hides with the playback bar and releases its height to the picture.
A tap reveals both without pausing; keyboard focus in navigation keeps them
visible. Desktop fullscreen navigation remains visible during playback.

The controls behave like the music player's because they reuse its modules
through `js/narration-player-controls.js`:
`js/song-video/controls-visibility.js` (controls hide after 3 seconds of
playback in full screen and return on pointer, key, or tap),
`js/song-video/gestures.js` (click the picture to play or pause, double-click
its left or right half to skip 5 seconds; only a video narration has this
picture control), and `js/song-video/keyboard.js` (K or Space, the arrow
keys, 0 to 9, C, and F). They find the video, control bar, and settings
through the song player's class hooks, which the shared includes add beside
their own classes. Keys typed in a knowledge check stay with the quiz.

The final quiz retains its feedback and results until **Continue to song**
replaces the narration surface with the chapter's explicitly paired song
inside the same player frame. **Previous song** restores the completed
narration with playback paused. Both directions keep fullscreen active, as
in the playlist; inline transitions replace the frame contents without
scrolling to another player. Scrum pairs its song include
with `narration="scrum-video"`; the shared lifecycle and fullscreen transitions
are documented in `docs/narration-format.md`.

Starting playback from the play button, the picture, or K/Space also enters
full screen: the video narration's section carries `data-fullscreen-on-play`,
and the shared transport requests full screen inside that click or key press.
Pausing, or leaving full screen, does not stop or restart anything else; the
next play enters full screen again. Other narration players play inline.

Full screen keeps a horizontal, two-level roadmap across the top on laptops
and phones. Each level scrolls sideways when its labels do not fit; it never
becomes a sidebar or shrinks the text. The inline scene title and task remain
available to screen readers, while the roadmap identifies the fullscreen scene.
The 16:9 picture fills the space below the roadmap. Compact controls overlay
its bottom edge, and captions sit just above the controls on an opaque,
theme-aware background. Long or enlarged captions scroll within the overlay;
the CC button can reveal any artwork beneath them. A knowledge check replaces
the picture and overlays. Where the browser has no element full screen (iPhone
Safari) or refuses it, the shared transport draws the full screen itself: the
video fills the viewport, the page behind it is inert, and the button or
Escape returns. Both modes set `.is-fullscreen` on the video and send a
`narration-fullscreenchange` event, which the full-screen layout and the
control-visibility timer follow.

On touch screens held upright, the shared control bar
(`js/narration-player-controls.js`) rotates the inner `.vn-surface`
clockwise into landscape, in every narration player. It leaves the device's orientation
unlocked, works in both native and viewport fullscreen, and stops rotating
when the phone turns sideways. The **Landscape in full screen** checkbox in
settings lets viewers use portrait instead; its choice lasts for this page
visit. The layout uses the measured surface dimensions (including visual viewport
resizing), so a rotated phone gets the same horizontal roadmap and compact
controls as a sideways one. Settings
open in a bounded, scrollable panel without shrinking the picture. Knowledge
checks keep a visible fullscreen exit for touch users.

## Compiled storyboard

The following illustrates the **runtime** shape, not an authoring file. Put
readable scene fields and `say` in the YAML; put `show`, panel references, and
highlights in the JSON package, keyed by stable scene/cue IDs. The compiler
merges them and maps `say` to `text`.

A scene declares the panels it may show, and `show` lists the ones its cues
show by default; a cue may override `show` with one or two panels.

```yaml
- id: increment
  part: Artifacts            # one of lesson.parts; omit for intro and summary
  animation: true            # the animated stage is available
  slide: artifacts           # a key of `slides`; a cue may switch with `slide:`
  diagram: item_lifecycle    # a key of `diagrams`; a cue may switch with `diagram:`
  show: [animation]
  cues:
    - text: …                # speech and captions
      visual: …              # the screen's accessible name; the reading view's animation text
      show: [diagram, slide] # two panels sit side by side where the screen is wide
      slide_reveal: 3        # show the first three items
      slide_focus: increment # mark one item (border, fill, aria-current)
      diagram_focus: ProductBacklog
      diagram_steps: 0       # show the first n steps of a stepped diagram
```

Slide layouts (`_includes/video-narration-slide.html`): `cards` (default), `steps`
(numbered), `pillars` (`roof` and `base` around the items), and `table`
(`columns`, then `cells` per item; the first cell heads its row). Keep item text
to short phrases: the narration explains, the slide signals.

Code panels work as in the pattern lessons: the storyboard lists `languages`,
`default_language`, and `example_order`, `<topic>_code.yml` holds the blocks, a
scene names its `code` block, and cues name a `focus` key. The language control,
complete examples, and code panel appear only for lessons with `languages`.

An animated lesson can instead draw its code on the stage, so the video keeps
one style. The stage page embeds `<topic>_code.yml` (`#narration-code`), and a
kit draws each code piece once per language, marking each copy
`data-code-variant="<language>"`. `js/video-narration-stage.js` sets the
stage's `data-code-language` from the shared code-language preference (the
player's Code control) and keeps following it; `css/video-narration-stage.css`
shows only the matching copies. The notes' own language select relabels the
stills it copied. The architecture kit's code cards take one `lines` list per
language for this (`ArchKit.code`), and the song kit highlights Python, Java,
C++, TypeScript, and JavaScript (`SongKit.highlight(language, line)`). The
Test-Driven Development lesson draws all its code this way.

A piece of the picture can also be a control: mark it `data-stage-choice`
(the setting it picks; `code-language` is the one a player applies) and
`data-stage-value` (the value). The player's play button covers the
picture, so its click gesture (`js/song-video/gestures.js`) first dispatches
a cancelable `picture-click` event; `js/video-narration.js` asks the frame
for the control under the point (`VideoNarrationStage.choiceAt`, which counts
only a control the picture shows now) and, for a code language, sets the
bar's Code select, so the preference, its announcement, and the stage follow
as they do for the select. A claimed click neither toggles playback nor
counts toward a double-click skip. Pointing at a control marks it
`is-pointed` (`VideoNarrationStage.point`) for a hover style. The stage is
hidden from assistive technology, so a picture control is only a pointer
shortcut: the same setting must also be in the player's controls. The TDD
lesson's runner cards switch the code language this way.

## The animated stage

The stage runs in a same-origin frame (`/assets/video-narration/<topic>.html`,
layout `video-narration-stage`), so the song-video engine keeps its own
`Timeline` and styles away from the chapter, as the song player does. The frame
loads when the screen comes near the viewport. `js/video-narration-stage.js`
presents the narration to `SongScene.build` as a song: each scene a section,
each cue a line `<scene>-<n>` whose `marks` estimate when each word is spoken,
in proportion to the characters and pauses before it within the cue's speech.
A repeated word is keyed `word2`, `word3`, and so on.

The choreography registers `window.SongChoreographies[<topic>]` and draws only
for cues that show the animation. It may name cues by their stable script ids
(`scene/cue`) by reading the storyboard, as the blood-groups choreography does,
so reordering the script never misplaces a picture. It uses the song kits (`kit.scene`,
`kit.sticker`, `kit.stamp`, `kit.confetti`, `StoryKit.card`) plus its own kit;
every pose is a function of narration time. The visual package’s `presentation.animation` lists the
stage theme and the styles and scripts the frame loads. Two themes have
narration palettes for both modes in `css/video-narration-stage.css`: the
`story-wall` (Scrum) and the `drafting-room` blueprint, a cyanotype sheet by
night and a whiteprint by day. The blueprint's title block prints the
optional `sheet_title` and `sheet_subtitle` of `presentation.animation`.
A narration's backdrop holds still: the stage element carries
`data-dust="off"`, so the blueprint draws none of the dust that drifts
through a song's lamplight, and a theme must not add small moving points
(`tests/video-narration-backdrop.spec.js`). Its sheet lettering also yields
(`data-lettering="yield"`): a title-block word, dimension figure, or section
mark that any part of the picture covers or touches hides until the stage
clears, so no fragment reads as a label (`js/song-video/drafting-room.js`,
checked at every cue's rest by the same spec). On the light blueprint the
accent ink is UCLA Blue and lit outlines UCLA Darker Blue.

The stage follows the site's light or dark mode: `js/video-narration-stage.js`
mirrors the embedding page's `dark-mode` class onto the frame and keeps
following it. `css/video-narration-stage.css` holds the `--vn-*` tokens, dark
by default and light under `html:not(.dark-mode)`, re-points the song kit's
`--text` and `--muted`, and repaints the story wall in daylight. A topic's
artwork paints surfaces, lines, and text only with these tokens. The song
kit's confetti sits behind a picture's content; `ScrumKit.overlay(picture)`
gives a celebration a layer on top.

The parent player poses the stage at the narration time on every frame while
the animation is shown. With "Animate visuals" off (the default under
reduced motion), each cue shows one still picture, posed 0.3 s before the cue
ends. Until the frame is ready, or if it fails, a poster in the panel shows the
cue's visual description. The frame is `aria-hidden`; the screen's accessible
name is the cue's `visual`, and the reading and print views describe each
animated cue in words.

## Editable notes and PDF export

Every narration kind uses the same notes page. The shared `narration.html`
entry point supplies **Save lesson notes as PDF** and **Edit lesson notes**
links styled as buttons directly beneath the player, before its tips and
transcript. Jekyll generates the `narration-notes` layout/include at the compiler's
`lesson.notes_url`: `lesson.views`, or `lesson.chapter` minus a trailing
`.html`, followed by `/notes/`. Export appends `#export`. New lessons need no
hand-authored notes route. The old `video-narration-notes` layout/include are
compatibility wrappers; `js/narration-notes.js` owns the shared lifecycle.
See [the shared format](narration-format.md#editable-lesson-notes-and-pdf-export)
for the notes schema, editable fields, local storage, and all-kind tests.

For an animated video, the page loads the stage styles and scripts
(`_includes/video-narration-stage-assets.html`, the same list the stage frame
uses) and builds the stage once, out of view. For each cue it calls
`VideoNarrationStage.still(time)` at the cue's resting time: the stage poses
there, and a copy of it keeps the pose because every animated value is
written into the copy's inline styles, and ids are renamed per copy. The copy
replaces the row's description of its picture, which is what shows without
scripts. Both the offscreen master and its copies use the stage page's default
font size and line height so the blueprint's lettering yields to the same
text boxes as in the live video. After the fonts and pictures are ready, the
shared script opens the print dialog when `#export` is present. Its own button
prints again.

Each row pairs the picture with the cue's key points from
`_data/explainers/<topic>_notes.yml`, a labeled editable field, and ruled lines;
each section's check
from `<topic>_quizzes.yml` follows as a row with room to answer, and the
answers, with each wrong option's feedback, close the notes. Notes keys use
`<scene.id>-<cue.id>`; only the existing Scrum file uses the legacy positional
fallback. Each input autosaves under `sebook-narration-notes-<topic>`, with
deletion available in Browser storage. Labeled rich-text fields use the
keyboard shortcuts documented in the shared format, without a formatting
toolbar. Their print mirrors retain safe formatting and semantic lists, so
student writing remains readable and can flow across pages. Old plain-text
notes load literally and upgrade on the first edit.

In print only the lesson remains. Each cue starts on its own page, with a
large picture above its key points and nearly two inches of ruled writing
space. Stage pictures print at a fixed 7.2in (the stage at 0.72), fitting
both Letter and A4. Checks follow their section, then the answers close the
handout. Code, diagrams, and student writing can continue across pages
instead of clipping or shrinking to preserve a page count.
The ruled lines are bordered spans, so they print without background
graphics; the pictures keep their colors with `print-color-adjust: exact`.
The notes always use the light palette, including when the site or operating
system prefers dark mode. Print CSS keeps the live HTML text and SVG artwork
as vector graphics: it disables filters and shadows, omits the decorative
plaster and ruled-paper textures and the blueprint's graph grid, draws
dashed connectors as dashed borders, and gives confetti a solid paper color.
Code panels print with dark text on light paper; filled stickers and controls
use light tints or outlines. Arrows and balance beams retain their strokes.
The slide content and layout are preserved. Kit paint
that must print stays flat where Chromium's PDF output would make a bitmap:
tiled gradients, gradients with transparent stops, radial gradients, and any
gradient of two or more colors in a rounded box that holds text (the Blood
Groups AT paint is a one-color layer over the right half of an A fill), and
wavy text decorations (a code smell's squiggle prints as a dotted border).
Stills lay out SVG text with geometric precision: Chromium otherwise keeps
SVG glyph positions from the scale a still was first drawn at, and a still is
rescaled after it is drawn. The notes
tests inspect every object in the generated PDF for raster images (including
images inside patterns and soft masks), and compare the light/dark PDF drawing
streams so a theme preference cannot change the printed artwork.
PDF export uses the browser's support for accessible HTML, including whatever
tagging it provides. Verify the saved file's text and reading order; the
presence of tags alone is not proof of PDF or full-site conformance.

## Adding a video narration

1. Write `_data/narrations/<topic>.yml` (`kind: video`), its companion
   `_data/narration_visuals/<topic>.json`, and optional quizzes. Follow
   `docs/narration-format.md`; discovery and registration are automatic.
2. Validate with `python3 scripts/render-explainer-narration.py --topic <topic> --check`,
   then render with a running Drama 3 server (`docs/narration-format.md#speech-engines`)
   and review the cues the renderer lists. Run `node scripts/narration.js check <topic>`
   after rendering.
3. For animation, add `assets/video-narration/<topic>.html` (front matter
   `layout: video-narration-stage`, `topic`, `sitemap: false`), the choreography,
   its kit, and its stage CSS, and list them under `presentation.animation`
   in the visual package. Data-only slides need no stage page or choreography.
4. In the chapter, set `static_uml: true` if a diagram is used and add
   `{% include narration.html topic="<topic>" %}`. It selects the adapter and
   loads its styles, including `presentation.styles`, before `print-light.css`.
5. Add `read.html` and `print.html` under the script’s `lesson.views` path with
   `layout: narrated-pattern-reader`, `video_narration: true`, `topic`, and
   `{% include video-narration-reading.html topic=page.topic %}`.
6. Add the chapter to `tests/narration-fullscreen.spec.js`, and copy
   `scripts/tests/scrum-narration.test.js` and `tests/scrum-narration.spec.js`.
7. Write one to four concise key points per cue in
   `_data/explainers/<topic>_notes.yml`, keyed by stable scene and cue IDs.
   The shared generator supplies the notes page and both chapter links.
   Run the common notes tests and the video still/print checks. Inspect a
   blank handout and one containing long student writing; do not add a
   per-topic copy of the notes layout, script, or page.

The `video-narration` skill covers how to author a lesson that teaches well.

### Animated articles

An animated blog post sets `video_narration` to its lesson ID. The blog post layout turns
its featured image into a play button. Activating it starts the animation
and audio in that same spot. The standalone `blog-video` layout uses the
same image and player. Both pass `article=true` to `narration.html` for a
compact transport with section navigation and captions. Settings include
a link to the transcript and visual descriptions. On narrow portrait screens,
article graphics reflow around the headline. A wide diagram retains its
geometry and reveals larger labels below it on the same narration cues.
In fullscreen the picture, captions, and controls each have their own row.
The picture fits the remaining space as caption size or phone orientation changes.
The video and read-aloud player use the same MP3 and captions. Keep the
compiled scene starts aligned with the chapter times in `_data/blog_audio/`.
The blog narration tests compare those starts and every caption interval.

The `blog-essay` stage draws the `essay_beats` in each scene's visual state.
`from` and `to` are inclusive, one-based cue numbers. Each cue belongs to one
beat. Write its title as the point a reader should remember, then show the
evidence, decision, or worked step that makes that point visible. Give each
item and optional takeaway (`signal`) a cue or estimated word mark. An
item's optional `detail_at: {cue, word}` can reveal its explanation later.
The stage uses those marks as the latest useful reveal times. It brings
crowded labels forward within the slide, budgeting for their text at 2×
and for both states of a diagram that changes in place. Keep titles and
labels short enough to read together before the slide ends.
To point to a related article, give the signal a `link` with a site-relative
`href` and a `caption` matching the title as spoken in the signal's cue.
The callout links to that page throughout the slide. The spoken title also
becomes a link while its caption is on screen. Focusing either link pauses
the narration.
Use `collection` for peer examples, `sequence` for
ordered steps, and `orbit` when a process returns to its starting point.
A beat can arrange shared illustrations or name a
topic-specific SVG figure. In a figure, `data-be-item` identifies the
zero-based item whose cue reveals a group. A group with `data-be-move` moves
from the given horizontal and vertical offsets to its drawn position.
A path with `data-be-trace` draws its stroke when its enclosing item appears.
With reduced motion, the complete stroke appears alongside the item.
Use `data-be-exit` with an item index to retire a state when the next one appears.
Keep each cue's visual description up to date with the artwork for the
reading and print views.
