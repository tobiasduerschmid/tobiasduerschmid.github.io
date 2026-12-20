# Narrated diagram case studies

`_includes/narrated-case-study.html` presents a case as diagram snapshots, short
narration cues, and decisions. `js/narrated-case-study.js` supplies only
`NarratedCaseStudyVisuals.createRenderer`. `NarrationPlayer` owns the same
playback, step navigation, knowledge checks, replay, and continuation used by
every narration. `NarrationQuiz` delegates grading to `SebookQuiz`.

Use a static SEBook page with `static_uml: true` and the common entry point:

```liquid
{% include narration.html topic='therac25' %}
```

Use `kind: case-study` in `_data/narrations/<topic>.yml`. Speech (`say`),
evidence, source links, and checkpoints stay readable there; diagrams and
visual state live in `_data/narration_visuals/<topic>.json`. See the
[shared format](narration-format.md) for the complete envelope and commands.
The include selects the case-study adapter and its styles automatically.
Render audio with `scripts/render-explainer-narration.py`; the generated
`<topic>_timing.json` must match the speech fingerprint. Visual-only edits do
not require speech generation. Serve with byte-range support for audio seeking.

## Compiled storyboard contract

This example shows the resolved runtime shape consumed by the adapter. In
author files, move diagrams to JSON `resources.diagrams` and diagram references
to keyed scene/cue visual state; keep prose in YAML and use `say` instead of
`text`, with stable scene and cue IDs. Do not author this merged representation.

```yaml
title: A case-study title
description: What the learner will investigate.
audio: /assets/audio/example.mp3
captions: /assets/narration/example.vtt
script: /assets/narration/example.txt
voice: drama3-female6
speed: 1
pronunciations: {}
diagrams:
  first_evidence:
    type: component # ArchUML component, sequence, or state
    label: Short accessible figure name
    description: Complete textual reading of the relationships and evidence.
    caption: What this snapshot establishes, with any scope limits.
    source: |
      @startuml
      component "Input" as Input
      component "Shared state" as State
      Input --> State : records selection
      @enduml
scenes:
  - id: observation
    label: Observe
    title: What can we infer from the symptom?
    purpose: Separate an observation from an explanation.
    evidence: Teaching reconstruction based on published history.
    sources:
      - title: Descriptive source title
        url: https://example.org/source
    diagram: first_evidence
    cues:
      - text: The spoken narration, also shown verbatim as text.
        step: Inspect the observation
        note: A short, complementary interpretation.
        visual: The evidence currently shown in the diagram.
        pause_after: 0.55
      - text: Which observation would distinguish the explanations?
        step: Make a prediction
        note: Choose a test before seeing its result.
        visual: The same evidence, without the next result.
        prediction: true
    checkpoint:
      question: Which action gives discriminating evidence?
      options:
        - Reproduce the relevant sequence while varying one condition.
        - Treat one successful attempt as proof of correctness.
      correct_index: 0
      explanation: Explain why the action answers the causal question.
      option_feedback:
        1: One successful attempt does not rule out a timing-dependent failure.
```

`cue.diagram` may override `scene.diagram`. Every cue must resolve to one
diagram. A scene may omit a checkpoint; narration then continues through the
boundary. `scene.takeaway` is optional and is hidden on a prediction cue. Avoid
putting a solution in *any* earlier cue, caption, note, or takeaway of the scene
that asks the question. Put the next evidence in the next scene, after the
decision. Source links and evidence-status text are shown near each scene's
figure and repeated in the readable version.

Checkpoints are single-answer questions using the existing quiz fields. Provide
feedback for each incorrect option. Avoid referring to option letters: the quiz
engine shuffles choices. All prose fields above are plain text in the reading
version; do not depend on inline Markdown formatting. Diagram sources are
authoring data, never student code exercises.

## Interaction contract

- **Next step** and **Previous step** pause audio and move one cue at a time.
  At the last cue, **Knowledge check** opens that scene's decision. The
  next scene stays hidden until explicit continuation or review navigation.
- During playback, each checkpoint pauses the media clock. An incorrect answer
  shows its own feedback and the explanation. The existing quiz supports retry,
  deliberate continuation, or an explicitly labeled skip. Continuing resumes
  narration only if playback opened the checkpoint; silent study stays silent.
- Scene selection, the seek slider, and previous/next scene controls remain
  available for review. This is guided practice, not a locked assessment.
- In text-only lessons, **Review this scene** returns to the evidence without
  discarding the current answer feedback. No new custom key bindings are added;
  the shared quiz's documented keys work only while it has focus.
- **Read at my own pace** pauses audio and opens the full transcript. It warns
  that later findings appear there. Answers require opening a native details
  element. Without JavaScript, the full reading version (and, for a narrated
  case, the native audio player) remains available. Printing shows the full
  reading version, including answers, in light mode. Printing restores the
  earlier disclosure state afterward.

The reading include is the source of static ArchUML geometry for the player.
The adapter clones the current cue's figure and rewrites its identifiers, so
seeking does not require replaying prior frames. Only the visible cue changes;
there are no timed transitions beyond the existing audio clock. Reduced-motion
users therefore receive the same evidence and controls.

## Text-only case studies

A case study can ship before its narration audio exists, as the Hugging Face
case on the Security chapter did before its narration was rendered. Omit the `media` block from
`_data/narrations/<topic>.yml` and keep `speech`: the speech fingerprint still
identifies the text that later audio must match. The include then renders no
audio element, transport, narration speed, or download links, and its
introduction invites self-paced study. The include places a hidden full-screen
button in the settings row. The shared player selects a text-only session
through `NarrationTransport.mount`. **Next step**, **Previous step**, scene review,
full screen, and every decision behave as in the narrated player; the reading
version, print view, and lesson notes are unchanged.
`node scripts/narration.js check` reports the lesson as text only, and fails
if a stale timing file remains.

Adding the `media` block switches the player to the shared audio transport.
Until the audio and timing are rendered, the page shows only the reading
version and `node scripts/narration.js check` fails, so add the media block
and render the audio in the same change.

## Verification

After building the site and generating narration, run the focused case-study
browser tests with interactive accessibility checks:

```sh
A11Y_INTERACTIVE_CHECKS=1 PLAYWRIGHT_SERVE_BUILT_SITE=1 npx playwright test tests/narrated-case-study.spec.js --project=chromium
```

Also run the narration-source/timing tests for the topic and the scoped complete
page audit. Inspect a component, sequence, and state scene at normal text size
on desktop and a narrow viewport in both themes. Check the current narration,
decision feedback, focus order, diagram descriptions, no-JavaScript reading,
and print output. Keep screenshots and reports outside the repository.

## Revision of the Therac-25 narration (December 2026)

The Therac-25 script was revised for teaching and for the voice, after the instructor's
review of narration style (see the video-narration skill, section 1a).

- **Orientation.** A new first cue, `orientation/purpose`, says why the case matters (six
  accidents with massive overdoses, 1985 to 1987, with deaths and serious injuries) and what the
  student will do: follow the investigations at two hospitals the way they would debug a program.
  The old first cue began with the machine and never named the stakes or the goal.
- **Stakes stated, within the record.** The Tyler scene now says that both patients later died, and
  the Yakima scene says that a patient received a massive overdose and why the field-light position
  is dangerous (no metal target in the beam path). Both facts come from the Leveson and Turner
  pages listed in the scenes' sources.
- **A picture for the turntable.** The first Yakima cue describes the turntable and its
  field-light position, but it used to show the position-checking chain, which the narrator reaches
  only in the next cue. It now shows `turntable_positions`: the turntable and the part each of its
  three positions puts into the beam path (beam spreading, the metal target, the field light), so
  the picture shows why a beam in the field-light position meets no target. The facts are in Leveson
  and Turner's sidebar on turntable positioning, which the scene now lists as a source. The speech
  is unchanged.
- **Re-anchoring and hand-overs.** The first cue after every knowledge check restates the answer
  just checked before it adds the next step.
- **Named misconceptions.** Timing bugs need no second processor; a delay does not repair a race;
  a clear status does not show that a check ran; the wraparound alone did not cause the Yakima
  overdose; some books call the code defect a fault.
- **Predictions that do not answer themselves.** The reproduce, diagnosis, and wraparound
  predictions no longer state their answer; the report prediction no longer shares its key's
  wording. Checkpoint wording that rested on terms the narration never says ("progression",
  "oracle", "saturating", "causality and incorrectness") was replaced.
- **Words for the ear.** Grammar-dependent words (read, record, separate, invalid) and label lists
  were removed; "print screen" became "print dialog". `SET` has a pronunciation entry; the unused
  entries for routine names were removed.
- **Voice.** Every cue has a `delivery` from a small palette (`serious, calm` wherever harm is
  described), at most two `phrasing` tags, and `pause_after` 0.7 s, 1.2 s after the open question
  in `missing_check/cue-1`, and 4 s on the twelve predictions, each of which ends a scene with a
  knowledge check.
- **Cut.** Rarely needed detail: the "ready indication" aside, the machine's pause message, the
  list of 256 byte values, and the scope sentence at the end of the Yakima repair prediction.

## Revision of the Hugging Face 2026 narration (December 2026)

The `huggingface2026` script (Security chapter) was revised for teaching and for the voice, after
the instructor's review of narration style (see the video-narration skill, section 1a).

- **Orientation.** The first cue now says that the case applies the chapter's principles, who
  Hugging Face is, and what the student will decide (which permissions and boundaries should have
  contained the agents).
- **One chain a listener can follow.** The six-hop `chain/staircase` cue was split: `staircase`
  follows the path to the Hub, and a new cue, `chain/takeover`, follows it inside Hugging Face.
  `components/draw` now names each numbered connector aloud, so later cues that say "connector
  four" can be followed by ear.
- **Predictions that match their checks.** Every prediction says "Take a moment to predict" and
  asks what its checkpoint asks: what *using* the tokens gave (finding them was only a secret),
  which component besides the Hub is on the attack surface (the checkpoint question changed to
  match), and which attributes were violated at Hugging Face.
- **Feedback rests on what was said.** Facts that checkpoint feedback relied on are now spoken: the
  draft pull request's code ran in test automation, agent traffic crashed OpenAI's own proxy, and
  an alert fired in late June while the evaluations kept running. Feedback that cited unspoken
  details (the agents' knowledge of the rules, "the HDF5 trick", a cluster-access tool) was
  reworded.
- **Order of explanations.** The blast radius is introduced with the compromised worker, and least
  privilege follows as the way to shrink it; the corrected threat model now follows its reason.
- **Facts kept apart from proposals.** Boundaries A to C are called teaching proposals, with the
  note that OpenAI later made a similar change at A; the transfer system is called invented.
- **Words for the ear.** Label fragments ("Knowledge: ...", "Rule C: ...") became sentences, and
  grammar-dependent words (read, record, live, separate) were removed. Unused pronunciations
  (HDF5, Jinja2, METR) were removed.
- **Voice.** Every cue has a `delivery` (`serious, calm` for the attack chain and the blast
  radius), at most two `phrasing` tags, and `pause_after` 0.7 s, 1 s at the end of the layered
  recap, and 4 s on the ten predictions, each of which ends a scene with a knowledge check.
- **Cut.** The speech no longer mentions the shared proxy credentials, the reduced safeguards of
  the evaluations, or the template engine by name (the closer look keeps it). The lesson has
  27 cues and about 1,400 words, an estimated 8% longer than before.

## Revision of the Cloudflare 2019 narration (December 2026)

The `cloudflare2019` script was revised for teaching and for the voice, after the instructor's
review of narration style (see the video-narration skill, section 1a).

- **Orientation.** A new first cue, `understand_service/purpose`, says that this is a real outage,
  what the student will do (restore the service first, then locate, explain, and repair the
  cause), and how the case differs from the bugs students have fixed: the work gave correct
  answers and still cost far too much. The old opening assigned the student a part ("Imagine you
  are helping investigate") and named no goal.
- **Both oracles named.** The scene `define_oracles` now teaches what an oracle is and names the
  functional and the resource oracle; the resource oracle and the budget arithmetic moved into a
  new cue, `define_oracles/budget`, so no cue holds the definition, the counting rule, and the
  formula at once.
- **The model's shape and its defect explained.** The teaching task now says it copies the shape
  of the rule's core pattern (two parts that accept any characters, then an equals sign), and
  `trace_search/cue-1` says why the two skips overlap. Later cues name the defect as overlapping
  skips, a term the student has heard explained.
- **Predictions that match their checks.** Every prediction says "Take a moment to predict" and
  asks what its checkpoint asks; the reproduce prediction now asks a question at all. Tempting
  wrong answers are named (stopped means absent; find the exact cause before acting).
- **Re-anchoring.** The first cue after every knowledge check restates the answer just checked.
  The closing recap follows the lesson's actual order: contain, locate, reproduce, explain,
  repair and verify.
- **Accuracy.** Checked against the postmortem by the reviewer: a single-rule rollback was too
  slow because the WAF's rules had to be rebuilt, and broken access to internal tools delayed the
  global termination; the team had dismissed an attack by 14:00; the rule passed the WAF's test
  suite (the "positive and negative tests" in the old script were the recovery checks). The
  27-minute outage and the 45 minutes without the WAF are now given as different intervals, and
  the budget (linear) is contrasted with the work (roughly quadratic), including 561 checks
  against a budget of 132.
- **Words for the ear.** The WAF pronunciation is now `W A F`: the old entry made "the web
  application firewall, abbreviated WAF" sound as the name said twice. "present" (the model's
  answer) became "found", "allocations" became "splits", and "record(s)", "separate", and "CPU
  use" were removed.
- **Checkpoints.** Keys that were conspicuously the longest, most hedged option were shortened, and
  their distractors given plausible reasons (reproduce, diagnose, repair, harden, transfer); a key
  that relied on "request workers" before they were introduced was reworded.
- **Voice.** Every cue has a `delivery` (`serious, calm` for the outage, the containment decision,
  and the missing barriers), at most two `phrasing` tags, and `pause_after` 0.7 s, and 4 s on the
  twelve predictions, each of which ends a scene with a knowledge check.
- **Cut.** The synthetic-monitor definition, the merge and build times (13:31, 13:37), the
  profile definition, and the spoken caveats that the diagrams and captions already carry. The
  lesson has 30 cues and about 1,800 words (1,790 before), an estimated 6 to 8% longer than the
  793 s before, because of the longer pauses.
