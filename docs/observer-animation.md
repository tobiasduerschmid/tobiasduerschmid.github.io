# Observer narrated UI example

The Observer chapter starts with an approximately 13-minute narration about a text editor. Document
is the concrete Subject; Preview, CharacterCount, and SaveButton are concrete
Observers. Learners choose Python, Java, C++, or TypeScript before playing and can
switch code without changing the narration position.

## Learning sequence

The lesson follows the structure of a pattern description, and each scene shows
its part (Context, Problem, Solution, Consequences). It establishes the UI state and
the context, examines a conditional-heavy model as the problem, explains
four roles in an ArchUML class diagram, implements each responsibility, traces
notification and detachment, weighs consequences, and judges applicability. It
keeps the UI example constant to make the responsibility change visible. Code
marks and role hatching follow each spoken cue. Prediction prompts precede the
coupling explanation, trace result, and transfer explanation. Each has six seconds
of silence; learners can pause for longer. Cues marked `prediction: true` hide the
section takeaway until the explanation, including when seeking backwards.

The initial code sits beside an ArchUML diagram of DocumentBefore's direct
references to the three concrete UI classes. Narration, caption, and the section's
quiz feedback explain why domain classes should avoid those dependencies: UI
widgets and presentation rules tend to change more often than the domain model.
The corresponding widget is highlighted in both representations. On narrow
screens, the diagram follows the code and remains keyboard-scrollable.
Implementation sections show the solution's six actual classes beside the code,
highlighting the class being discussed. The runtime trace keeps that structure
visible and shows the changing widget state below it.

Each section ends with one question; the final summary recalls all four parts and
ends with a six-question summary quiz on a new example (a live sports app). The standalone
player mounts the existing `SebookQuiz` renderer from `js/tutorial-quiz.js`, so
answer shuffling, misconception feedback, retry, and keyboard operation match
tutorial quizzes. Audio pauses at the boundary; the learner can answer or skip,
then continue. Previous and Next move directly between scenes, skipping any open
check; they do not open checks themselves. Seeking and scene selection also remain
available for review. Answers
stay in memory for the current page only. Language selections use the shared
SEBook preference (`sebook-code-language`); no playback history is saved.

## Revision of the narration (December 2026)

The spoken script was revised with the other narrations after the instructor asked for speech
that is direct, gives context, uses full connected sentences, and directs the voice. The scenes,
cue ids, and cue order are unchanged; the visual package needed no change.

- **Orientation.** The introduction now names the tempting design (the document updates every
  view itself), says that the lesson shows why it breaks and how Observer fixes it, and says what
  students will be able to do. Its first cue says that the document holds the text and each view
  reacts in its own way, which the introduction's check relies on.
- **Predictions are no longer answered early.** The problem scene no longer says what a word-count
  panel would cost before asking it, and its answer cue now gives the answer first, then the
  misconception (blaming the if statements), then the reason (UI changes more often than the
  domain model). The formal problem statement moved to the first Solution cue, where it re-anchors
  after the check. The consequences scene uses an invented spell checker as its extension example,
  so the transfer scene's word-count prediction stays open, and the transfer scene now returns to
  the word-count panel from the problem.
- **Explanations corrected or made concrete.** The trace no longer says the views start empty
  because attaching sends no update (the document is empty too); pull is described as asking the
  Document, not the abstract Subject; the synchronous calls are explained by the loop waiting for
  each update; the Subject and the Concrete Subject are told apart; lifetimes use the closed pane
  that stays attached and the C++ dangling pointer; and the two signs of the context get an
  instance.
- **Wording.** Label fragments in the summary became sentences, cues hand over to the next, and
  words whose pronunciation depends on grammar ("present", "separate", "content") are gone. The
  `UML` pronunciation entry was removed (no longer spoken); `C++` gained one.
- **Voice.** Every cue has a `delivery` from a small palette and at most two `phrasing` tags.
  Every section's last cue holds at least 2.5 s before its check; ordinary cues pause 0.7 s.
- **Cut.** The language-selector sentence, the "no recursive edits" assumption in speech (it stays
  in the complete-examples note), and some caveats were shortened to keep the length near the
  original (1832 words, about 1798 before).
- Quiz feedback that rested on things the narration never says (the Strategy and State contexts,
  "synchronous" before it is taught, "dispatch") now rests on what it says.

## Sources

See [the shared format](narration-format.md). Spoken `say` cues and teaching
text live in the YAML; diagrams, code/animation state, and renderer settings
live separately in `_data/narration_visuals/observer.json`.


- `_data/narrations/observer.yml`: language-independent speech, visual
  descriptions, and scene sequence.
- `_data/narration_visuals/observer.json`: `resources.diagrams` stores each
  diagram’s label, description, caption, and source; keyed scene/cue state
  selects diagrams and semantic focus targets.
- `_data/explainers/observer_code.yml`: four equivalent examples and mappings
  from semantic focus keys to one-based source lines. `example_order` assembles
  complete runnable examples without the earlier conditional-heavy version.
- `_data/explainers/observer_quizzes.yml`: one question per scene ID. Questions
  are separate from speech so editing feedback does not invalidate audio.
- `_data/explainers/observer_ui.yml`: the editor states shared by the player and
  the static reading steps.
- `_data/explainers/observer_timing.json`: generated cue boundaries and speech fingerprint.
- `assets/audio/observer-pattern.mp3` and `assets/narration/observer-pattern.*`:
  generated compressed speech, captions, and pronunciation-adjusted script.
- `_includes/observer-editor-illustration.html` and `css/observer-narration.css`: the
  illustrated editor. The player, reader, and print views are the shared narrated
  pattern lesson (`docs/narrated-pattern.md`), discovered from the shared narration specification.

`NarrationPlayer` owns the shared playback and knowledge-check lifecycle.
The pattern renderer (`js/narrated-pattern.js`) derives visual state from the
current cue. `narrated-explainer-code.html` and `css/narrated-explainer.css` share Rouge
highlighting and the theme. Light and dark palettes follow `html.dark-mode`,
including diagram, controls, code, focus markers, and quiz feedback.
Text accents use the site's UCLA navy in light mode and its light-blue companion
in dark mode; gold-filled controls retain dark icons.

## Reading and printing

`/SEBook/designpatterns/observer/read/` is the self-paced HTML lesson. Every cue
has its explanation, marked code, highlighted ArchUML diagram, and illustrated
editor state where applicable. It has no audio or playback controls. Each section
ends with one question and an expandable answer. The language selector updates
all examples. Links between the player, reader, and print view carry the selected
language and theme in their URLs, including when copied or opened in another tab.
The reader's section list is collapsible to keep the first step near the top.

`_includes/narrated-pattern-reading.html` supplies the reader, the chapter's
transcript, and `/SEBook/designpatterns/observer/print/`. Browser printing from
the chapter uses this same content. Print is always light, includes the selected
language and answer explanations, and removes navigation and controls. Without
JavaScript, all four languages and all visualizations are still available.

ArchUML diagrams are rendered during the Jekyll build. The player clones the
completed diagram for the current reading step, preserving its geometry while
changing class emphasis. Sizing is applied synchronously before painting; cue
changes do not rerun diagram layout or briefly display an intermediate zoom.
These pages opt into `static_uml: true` so local development builds also include
their diagrams without JavaScript.
ArchUML's readable-size calculation compares screen-space transforms for the root
SVG and its labels. Firefox reports their `getCTM()` transforms in inconsistent
coordinate spaces, which otherwise makes repeated fitting alternate sizes.
`js/narrated-pattern-document.js` owns language visibility and view-link preferences on all
three surfaces. It loads before the player adapter so the initial cue uses the
shared `SEBookCodePreferences` language. A valid `?language=` view link selects
and saves that language across the SEBook. Choosing a language in a
selector updates the chapter tabs and any existing URL language
parameter, so reloading keeps the new choice. Both `ts` in chapter tabs and
`typescript` in this lesson map to the same preference. It does not load the audio player. The player groups language
and transport controls in a compact wrapping toolbar without reducing type or
control sizes. Native audio, script, and caption downloads
remain available in the narrated version.

## Scope of the examples

Widget fields represent UI state; actual toolkit rendering and input-event
wiring are omitted. Attach each object once, detach only registered objects,
use one thread, keep registrations stable during notification, and do not edit
recursively from `update`. Notifications are synchronous, in registration order;
an exception stops the loop. Attaching does not initialize a view. The simple
example strings avoid differences in Unicode length semantics. C++ registrations
use non-owning pointers and must end before the corresponding widgets are destroyed.
These are stated teaching assumptions, not guarantees of the Observer pattern.

The review keeps these limits explicit instead of expanding the example into a
production event framework. Role definitions precede implementation details, and
the state-ordering question asks learners to reason about a concrete mismatch
between a callback argument and stored state. These changes support explanation
and retrieval; their effect on learning has not been measured with students.

## Regeneration and checks

Render with a Drama 3 server, as described in
[Speech engines](narration-format.md#speech-engines):

```sh
python scripts/render-explainer-narration.py --topic observer
bundle exec jekyll build
node --test scripts/tests/observer-narration.test.js scripts/tests/nodejs-narration.test.js scripts/tests/code-highlight.test.js
A11Y_INTERACTIVE_CHECKS=1 npx playwright test tests/observer-animation.spec.js tests/nodejs-animation.spec.js
npx playwright test --project observer-firefox
```

Run language checks with Python 3, a Java compiler/runtime, a C++17 compiler, and
Node.js with TypeScript stripping. Missing language toolchains are reported as
skipped tests; a release check should execute all four. Also type-check the complete
TypeScript example with `tsc --strict --noEmit`; stripping does not type-check.
Serve audio with byte-range support to test seeking (Jekyll's server or the deployed
site), since Python's basic `http.server` does not implement media ranges.
Use a full Jekyll build after storyboard changes so the page's embedded data is refreshed.
The static UML build needs Playwright's Chromium. If it is not installed, set
`PLAYWRIGHT_CHROME_EXECUTABLE` to an installed Chrome executable for the build
and browser tests.
The `observer-firefox` project also requires `npx playwright install firefox`.

Tests check actual UI state for empty text, an edit, and a later edit after
detachment; speech/source consistency; all language and cue mappings; section
checkpoints; reversible seeking; theme, mobile, print, and no-JavaScript behavior;
stable diagram dimensions across animation frames; all static reading steps;
and accessibility at the diagram, code, quiz, and reading states. Automated checks do not
replace listening to changed speech or a manual assistive-technology review.
