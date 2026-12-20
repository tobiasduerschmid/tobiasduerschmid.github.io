# State narrated lesson

The State chapter opens with an approximately 12-minute narration built on the
shared player in `docs/narrated-pattern.md`. Its example is a video game's
companion dog: Following, Fetching, and Napping react differently to
`throwBall()`, `whistle()`, and `tick()`, and the dog naps when its energy runs
out. Game companions keep gaining behaviors, so adding states is the realistic
change the pattern is chosen for.

## Learning sequence

The narration follows the structure of a pattern description, and each scene
shows its part (Context, Problem, Solution, Consequences):

1. What the lesson is about and what students will be able to do, the dog's two
   reactions to one throw, and how a pattern is described.
2. Context: a UML state machine of the dog, guarded transitions included, and
   the warning that the pattern's context is not its Context role.
3. Problem: the mode-checking `DogBefore`, beside a table of reactions by state
   and input. Each method is one column; a prediction asks what a forgotten
   zoomies branch does (the `else` branches treat it as napping), and a final
   cue states the problem and its four forces.
4. Solution: the abstract roles Context, State, and Concrete State.
5. to 7. Each role in code: `DogState`, `Dog`, and the three state classes. Each
   class is one row of the table; the energy guard stays as a data check.
8. Collaborations: a sequence diagram that reveals one message group per cue,
   so the second `throwBall()` is predicted before it is shown.
9. Consequences, then applicability (including State versus Strategy and
   stacking effects), then a transfer task: adding a Zoomies state changes only
   the transition into it.
10. A summary that recalls all four parts, followed by a six-question summary
    quiz on a new example (a video player).

Section checks ask about the pattern, not the dog. The example is original: it
borrows the shape of GoF's TCPConnection, Head First's every-state-answers-
every-action idea, Nystrom's game states, and Kerievsky's step-by-step
refactoring without reusing their examples.

## Revision of the narration (December 2026)

The spoken script was revised for the instructor's December 2026 feedback (see
`.agents/skills/video-narration/SKILL.md`, section 1a): direct, contextual,
full sentences, and directed delivery.

- **Orientation.** The first cue now says what the lesson is about, and a new
  cue `intro/goals` connects it to mode checks written with if statements and
  says what students will be able to do. `intro/cue-3` names the four parts and
  says the lesson follows them.
- **Denser cues split.** `problem/cue-5` (79 words) now only answers the
  prediction, naming the branch (`tick`) whose `else` makes a zoomies dog snore;
  the new `problem/forces` states the problem and explains "forces". The summary
  became `summary/cue-1` (context, problem, solution) and `summary/tradeoff`
  (consequences and the close).
- **Accuracy at the pattern level.** State-driven transitions and passing the
  Context are presented as this lesson's design ("the three collaborations of
  our design", "here each Concrete State picks the next"), because the chapter
  treats Context-driven transitions as an equally valid choice. State versus
  Strategy is told apart by intent (a stage in the object's life against an
  interchangeable algorithm), not by who calls the setter, as the chapter says.
- **Named confusions and reasons.** The energy check in Fetching is explained
  against the expectation that the pattern removes every if statement; the
  "never half changed" benefit says why (a state spread over several fields);
  the cost of a new request is compared with the first design (one new method),
  which the `consequences` check relies on; an enum switch is preferred for a
  few stable states because the compiler or type checker reports a missing case.
- **Wording.** Label fragments ("The solution:", "Context: …"), slogans, and
  heteronyms ("read", "live", "lead") were removed; "shared" is no longer used
  before the shared state objects are explained; every scene re-anchors after
  its knowledge check.
- **Cut for length:** the step-by-step refactoring tip, creating a new state
  object per transition, extracting a method as an alternative, and the spoken
  note about the language selector.
- **Voice.** Every cue has a `delivery` from the shared palette and at most two
  `phrasing` tags; 0.7 s between cues, 6 s after both predictions, and 2.5 s
  (3 s for the problem) before every knowledge check.

The lesson now has 40 cues and about 1,720 spoken words (was 37 and 1,649).
The knowledge checks for `context` and the first summary question no longer
rely on Observer, which the lesson does not teach.

## Sources

See [the shared format](narration-format.md). Spoken `say` cues and teaching
text live in the YAML; diagrams, code/animation state, and renderer settings
live separately in `_data/narration_visuals/state.json`.


- `_data/narrations/state.yml`: speech, scenes, parts, and teaching text.
- `_data/narration_visuals/state.json`: diagrams and renderer state.
- `_data/explainers/state_code.yml`: the four-language examples.
- `_data/explainers/state_quizzes.yml`: section checks and the summary quiz.
- `_data/explainers/state_ui.yml`: the companion panel states and the table of
  reactions, which is also the test oracle for both designs.
- `_includes/state-companion-panel.html`, `_includes/state-behavior-table.html`,
  and `css/state-narration.css`: the topic illustrations.

## Regeneration and checks

Render with a Drama 3 server, as described in
[Speech engines](narration-format.md#speech-engines):

```sh
python scripts/render-explainer-narration.py --topic state
```

For a Kokoro render (an unregistered voice ID), note that espeak-ng 1.52 truncates data paths longer than 160 bytes and then reports a
missing `phontab` under `/Users/runner/...`. If the environment lives under a
long path, copy `espeakng_loader/espeak-ng-data` to a short directory and point
`espeakng_loader.get_data_path` at it; phonemizer resolves symlinks, so a link
is not enough.

`node --test scripts/tests/state-narration.test.js` checks the storyboard,
marks, timing, and quizzes, and runs both designs in every language against the
table of reactions. Python 3, a JDK, clang++ (C++17), and Node.js with type
stripping are needed for the language checks; missing tools are skipped.
`tests/state-narration.spec.js` covers the player, reader, print view, themes,
mobile layout, and accessibility.
