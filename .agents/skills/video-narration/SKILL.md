---
name: video-narration
description: >-
  Authoring guide for video narrations in the SEBook: narrated lessons played like a video, whose
  every cue is a scene on an animated vector stage built with the song-video engine (the Scrum
  and Module Blood Groups narrations, and any new one). USE THIS SKILL EVERY TIME you create, extend, restructure, or review
  a video narration: `_data/narrations/<topic>.yml` and `_data/narration_visuals/<topic>.json`,
  `<topic>_quizzes.yml`, shared narration compilation, `_includes/video-narration*.html`,
  `_layouts/video-narration-stage.html`, `js/video-narration*.js`, `js/video-narration/<topic>.js`
  choreographies and kits, `css/video-narration*.css`, the stage page under
  `assets/video-narration/`, or a chapter that includes `narration.html` with `kind: video`. Also trigger on
  requests like "make a narrated video lesson about X", "animate this narration", "refine the
  Scrum graphics", "the animation is out of sync with the narration", "text overlaps in the
  video", "full screen / mobile / dark mode looks wrong in the video", "the narration sounds
  robotic / reads like AI text", "make the script more direct / more natural", "add emphasis or
  delivery cues to the voice", or "export the narration as
  notes / a PDF / a handout" (`<topic>_notes.yml`, `_layouts/narration-notes.html`,
  `js/narration-notes.js`). Covers the lesson type, example, narrative arc, the spoken text and how
  the voice delivers it, one
  visual style, overlap and theme rules, animation timing, full screen and mobile, quizzes, the
  printable notes, rendering, and verification. Architecture: docs/video-narration.md.
---

# Authoring video narrations

## Shared student study tools

Video narrations inherit **Pause and predict** and **Search and review** from
the common player. `prediction: true` holds after the spoken prompt and authored
pause until **Reveal explanation**; the settings checkbox can opt out. Do not
change audio timing or implement this gate in a topic choreography. The reader
uses an answer disclosure and print reveals its contents.

They also inherit **closer looks**: an optional, cue-anchored code example
(**See it in code**) for an important or counter-intuitive moment, authored as
`closer_look` on the cue with code in `<topic>_code.yml`; see
[`narration-authoring`](../narration-authoring/SKILL.md#closer-looks-optional-code-at-the-moment-it-helps).
Video lessons need no `languages` entry for it, because the panel carries its
own language select. Keep the picture's top-right band free during a cue that
offers one: the offer sits there, beside the RULE plaque.

Follow [`narration-authoring`](../narration-authoring/SKILL.md#student-study-tools)
and [`docs/narration-study.md`](../../../docs/narration-study.md) for optional
`<topic>_study.yml` companions: question-specific review plus fresh retries,
editable diagram exercises with worked solutions/self-check rubrics, and two
existing cue frames compared under a change request. Stable scene/cue references
are validated at compilation and do not alter the speech fingerprint. Practice
previews render notation; they do not run code or grade design correctness.
Study drafts and marks are session-only and must be described that way.
Verify prediction holds at multiple speeds, manual seeking/opt-out, keyboard
operation, summary-question review/return, both themes, mobile fullscreen, and
printed answers. Keep transport/quiz/study state out of visual renderers.

Read [narration-authoring](../narration-authoring/SKILL.md) first for the shared
versioned format, source ownership, compiler, and audio regeneration workflow.
Speech and teaching text belong in `_data/narrations/<topic>.yml`; animation
configuration and state belong in `_data/narration_visuals/<topic>.json` and
its referenced choreography assets. Use `kind: video`.

A video narration is a 12 to 15 minute, synthetically voiced lesson that plays like a
video, with a knowledge check after each section. It shares its transport,
checks, and reading and print views with the design-pattern lessons. Read
[`docs/video-narration.md`](../../../docs/video-narration.md) for the
architecture, and [`design-pattern-narration`](../design-pattern-narration/SKILL.md)
for rules both lesson types share (cue length, predictions, pronunciation,
section-end silence, no history or attribution in speech).

If you only remember eleven things:

1. **Pick the type by what teaches the idea.** A pattern taught through one
   evolving code example is a design-pattern lesson. A process, practice, or
   architecture taught with pictures is a video narration. Code may appear in
   a video narration whose topic needs it; the Scrum lesson has none.
2. **One running example, chosen with the instructor.** Propose three
   candidates (relatable to UCLA undergraduates, original, able to give every
   concept a concrete moment) and get agreement before writing speech.
3. **Direct, contextual, and exact: a teaching professor talking to one
   student.** Open by saying what the lesson is about, how it connects to what
   students already know, and what they will be able to do. Then show what
   goes wrong without the idea, in a case the audience has lived (a 6:58 p.m.
   dining-hall line) or a real one, and preview the parts. Speak in full
   sentences that lead into each other, and write each cue for what the
   student is wondering at that moment. Put the student into a scene ("It's
   six fifty-eight p.m., and the dining-hall line is out the door") sparingly,
   and only where it makes the lesson more interesting; never as filler or as
   a transition ("Now change sides: you are the architect"). Direct the voice
   so that the important words carry weight. Section 1a has the rules. Game-like touches ("side quests", "level
   up", a character-select screen for roles, a telephone game, a balance)
   only where they clarify. Never trade accuracy for a joke.
4. **Every claim is checkable.** Ground the narration in the lecture and the
   authoritative source (for Scrum, the current Scrum Guide), say where they
   differ ("self-managing, often called self-organizing"; the three Daily
   Scrum questions are what "many teams" use), and record each source in
   `docs/<topic>-narration.md`.
5. **One visual style throughout.** Every cue is a scene on the animated
   stage, in the same materials: paper cards and notes on the wall, dark (or,
   in light mode, white) list cards, badges, stickers, stamps, and the topic's
   kit objects. Draw structured text and diagrams as scenes too (a list card,
   a temple of pillars, a balance, a board with columns and arrows) instead of
   switching to HTML slides or an ArchUML panel mid-video; the player still
   supports those panels, but mixing them breaks the video.
6. **Each picture shows the mechanism the cue names.** Animate what changes (a
   story moving to the Sprint Backlog, a blocker leaving the board, a beam
   tipping), timed to the words that name it. Put each state in words as well
   as color. Text on screen signals; the narration explains.
7. **Nothing overlaps, nothing leaves the stage.** See section 3. Run the
   overlap test after every layout change.
8. **The video follows the site's light or dark mode.** See section 4.
9. **Full screen and phones get the whole lesson.** See section 5.
10. **Quizzes test the topic using only what the narration taught.** Use
    [`pedagogical-advisor`](../pedagogical-advisor/SKILL.md),
    [`cs-tutorial-design`](../cs-tutorial-design/SKILL.md), and
    [`quiz-format`](../quiz-format/SKILL.md): application questions on new
    situations, distractors from real confusions (the Scrum Master as a
    boss), and a summary quiz on a new team. User-story actors are always real
    users, never "the system". Distractors use the lesson's vocabulary as much
    as the key does; the key is never the lone option of its kind (the only
    "Yes", the only action); stems state what a rule says, not its number.
    Before shipping, have a reviewer who sees only the script solve the checks
    without keys: ambiguous items and guessable keys show up at once. Before
    every check, including the summary quiz, finish the speech and hold the
    completed picture for a short viewing pause: set the section's last cue to
    `pause_after: 2.5` or longer (see section 1).
11. **Every narration ships editable, printable notes.** The shared links
    under the video open an editable handout or the PDF print dialog: each
    cue's picture at rest, concise key points, space to type or handwrite,
    each section's knowledge check, and answers at the end. Student writing
    saves locally and appears in print. Pictures come from the current
    narration, never committed stills or PDFs. See section 6.

## 1. The narrative arc

Structure the lesson as the topic's own parts, shown by the `part` strip (for
Scrum: Theory, Roles, Artifacts, Events). Follow one story through them: for
Scrum, one sprint of one team. Ask for a prediction (`prediction: true`,
`pause_after: 4`) only where it helps learning: students can work out the
answer from what the lesson has taught, or their first intuition is likely
wrong. A question they cannot reason about yet (a story fact, a sum, a
consequence asked before its concept) only delays the answer, so state it
instead. The picture asks the question (an empty dashed slot, a "?") and
answers only in the next cue. Close with a
scene that connects the parts and a recap that reuses the earlier pictures'
objects, so recall has visual anchors.

When a term arrives on screen (a quality attribute's card, a pan item, a
rule), the narration says that term as it arrives, and explains it in the
term's own words: "Portability: a new platform changes only the bottom
layers", not "a new device". A metaphor can introduce an idea, but the
recap and trade-off pictures name each quality and its reason plainly, in
the order the picture lists them. An architecture lesson's trade-off is
`ArchKit.tradeoff`: pans colored like the quality cards, each quality with
the rules it follows from and why.

Refer to a rule by its name, never its number, in speech and on screen:
chips, captions, tags, heading strips, notes, and quiz feedback say
"Independence" or "Never up", not "Rule 1" or "Rules 1, 2". Only the rule's
own definition keeps its number: the card where the rule is defined and
the sentence that defines it ("Rule one, independence: ..."). Cards that
show a rule again elsewhere are named only (`ArchKit.rule` without `n`), and
a trade-off item passes `rule` as one name or an array of names.

Write each cue as 30 to 55 spoken words. Give every cue a `visual` that
describes what is on screen, including its words, because it is the screen's
accessible name and the reading view's text for the picture. Update it in the
same edit as the choreography.

**Always leave time to look before a quiz.** Give the last cue of every section
with a knowledge check, including the summary quiz, `pause_after: 2.5` or
longer. Finish all spoken words and complete the picture by `speech_end`, then
hold it visibly through the silence. The player pauses the audio right after
the last word (`speech_end` + 0.35 s), holds the finished picture in silence,
and opens the quiz 0.3 s before the section boundary, so 2.5 s of rendered
silence leaves 2.2 s to inspect the slide at normal speed (1.1 s at 2x). The
ordinary 0.55 s cue pause leaves only 0.25 s and is insufficient. Regenerate
the audio, captions, and timing together; a delayed overlay over ongoing speech
does not provide this pause. Never trim speech or start the next section's
words before the check.

**No sound may reach a check or a prediction from the speech after it.** Audio
a browser has handed to the output keeps playing after `pause()`: a quarter
second or more on Bluetooth headphones, seconds over AirPlay, and twice the
media at 2x. When the player paused 0.3 s before the boundary, learners heard
the next section's first syllable just as the quiz opened (TDD narration, Nov
2026). `js/narration-transport.js` therefore pauses every automatic stop
(knowledge checks and prediction holds) in the silence right after the spoken
words and opens what follows on a timer; keep it that way. Never move a stop
back toward the boundary, never shorten `pause_after` below 2.5 s before a
check, and keep `tests/narration-check-stop.spec.js` asserting that more than a
second of the final silence stays unplayed. An "it stopped before the boundary"
oracle is too weak: it passes while a device's buffer plays the next word.

## 1a. Spoken text and delivery

The narration is a teaching professor talking to one student: direct, in full
sentences, with the context a student needs, and with weight on the words that
matter. This section records the instructor's review of a finished lesson
(Quality attribute scenarios, December 2026), whose first script was accurate
but read as machine-written and sounded robotic. Apply it to every new script
and to every revision. If the `tobias-writing-style` and
`tobias-lecture-design` skills are installed, read them before writing speech:
plain, explicit sentences joined by their reasoning, and a concrete case, a
question, an explanation, then the named principle.

**Write each cue for the student's state of mind at that moment.** Before a
cue, ask what the student knows now, what they are wondering, and what they
need next to see the whole picture. Then say exactly that.

- **Orient the student early.** Within the first cues, say what the lesson
  is about, how it relates to what students already know, and what they will
  be able to do: "So far, you have probably written requirements as user
  stories, which describe what a system should do. This lesson is about
  requirements for how well a system does it."
- **Role-play sparingly, and only where it earns its place.** Putting the
  student into a scene can make a lesson more interesting, and the instructor
  wants it kept where it does: Scrum's opening ("It's six fifty-eight p.m.
  You're starving, and the dining-hall line is out the door") is a situation
  every student has lived, and it gives the whole lesson its problem. Use it
  at most once or twice in a lesson, for a situation students recognize, and
  tell it in full sentences. Do not use it as filler or as a transition ("Now
  change sides: you are the architect."), do not assign the student a part to
  play in someone else's story ("You have a presale code."), and do not
  repeat the device from scene to scene. Tell a real case as what happened to
  the people in it ("fans who had received a presale code joined an online
  queue"). Outside such a scene, address the student about the student ("you
  will be able to", "your team", "take a moment to predict").
- **Context before detail.** Say whose system it is, where the story stands,
  and why the next idea is needed, before the idea. Introduce a real case as
  real ("Let's start with a real case."), and an invented one as invented
  ("Its design and numbers are ours, not Ticketmaster's.").
- **Full sentences that lead into each other.** No label fragments ("The
  response: every request gets an answer.", "Security: bots send ten times
  the traffic."), no series of clipped noun phrases, and no slogan or closing
  aphorism ("Same request, different source, different response."). Join
  sentences with the reasoning between them: "So", "But", "For example,",
  "because". In speech, "So" and "But" sound like a person; keep "Therefore"
  and "However" for one or two formal conclusions. A student should be able
  to repeat a sentence as an explanation.
- **Introduce a framework on a worked draft, never as a list of terms.** One
  cue that defines six parts leaves a student with six names and no picture;
  the instructor's verdict on such an opening was that it is "not entirely
  clear what is being talked about, why, and how this connects". Start from
  the problem the framework solves (the vague requirement nobody can test).
  Show a rough but complete example in one plain sentence, and say that it is
  still rough ("Here is a first draft, which is still vague: on a busy
  morning, fans request tickets from the site, and the site answers them
  quickly."). Name the framework's parts on that example, with a few words on
  each, and say what the parts are for ("Each part answers a question that
  the vague requirement left open."). Then sharpen one part per cue: what it
  is, how the draft's phrase becomes precise, and why a scenario needs it or
  what goes wrong without it. End by setting the finished example in the
  draft's place. Keep the draft in the picture as the thread (the sentence
  with each phrase tagged by its part, then the figure whose slots hold the
  draft's phrases until each is sharpened), so the student always sees which
  part is being worked on and what is left.
- **Each cue hands over to the next.** End on the consequence, or on the
  question the next cue answers ("So why does a scenario need this part?").
  The first cue after a knowledge check re-anchors ("So far, our scenario says
  who sends what."), because the student has just spent a minute on a quiz.
- **Ask real questions, and wait.** A question the student can answer from
  what they know ends its cue, with about 1.2 s of `pause_after`; the next cue
  answers it. A prediction says "Take a moment to predict:".
- **Name the likely confusion**, and say why it is tempting: "That seems too
  obvious to write down.", "It looks testable because it has a number."
- **One idea at a pace a listener can follow.** A 55-word cue that holds six
  parts and three numbers is too dense, even when every word is right. Split
  it, and cut a less important cue elsewhere to keep the lesson's length. Full
  sentences need more words than fragments, so a revision usually removes
  content: decide what the lesson can lose, and do not speed up what stays.
- **Write for the ear.** A phrase that is clear on paper can mean something
  else when heard: "every other event" is heard as every second event (say
  "all its other events"), and "the last condition comes from the real
  presale" is heard as the company's own requirement. Avoid words whose
  pronunciation depends on their grammar ("read", "live", "record",
  "separate", "lead", "estimate"): a listener cannot see which one is meant,
  and the voice may choose the other.
- **Every example must show what its sentence claims.** Do the arithmetic and
  follow the logic as a careful student would. "Nineteen requests are fast and
  the twentieth takes a minute" does not show an average hiding a slow
  request, because that average is far above the two-second target;
  ninety-nine requests at one second and one at a minute does. A conclusion
  must be the conclusion of the example just given, a "because" must give the
  reason, and a definition must not be contradicted by the next example (if
  the source is "who or what causes the event", say why the developer and not
  the promoter is the source of a change).

**Have the script reviewed before you render it.** Give a reviewer who has
not seen your drafts only the script, this section, and the lesson's sources,
and ask for what a critical colleague would find: wrong or overclaimed
statements, steps a student cannot follow by ear, breaks in the flow,
unnatural phrasing, and knowledge checks whose key or feedback rests on
something the narration has not said yet. The review of this lesson's revised
script found fifteen real problems that the author had read past, including
all the examples in the two bullets above. Apply the findings before the
pictures are synced, because each later rewording re-syncs pictures again.

**Direct the voice, sparingly.** A script that is right on paper still sounds
flat when every cue has the same register, no word carries weight, and nothing
leaves time to think. A cue may carry `delivery` and `phrasing`; their format
and their measured effects are in
[`docs/narration-format.md`](../../../docs/narration-format.md#directing-the-voice).

- Give every cue a `delivery` that fits its job, from a small palette that
  recurs through the lesson, so the register changes with the content and
  never at random: a story or an example (`conversational, warm`), a question
  to the viewer (`conversational, curious`), a definition (`clear, calm,
  deliberate`), a mechanism (`calm, explaining`), a conclusion or a reveal
  (`thoughtful, a little slower`), the welcome and the close (`warm,
  welcoming`, `warm, encouraging`). Keep it professional: no acting, sighs,
  or laughs.
- Check the mix before you render. List the cues' `delivery` values in order:
  a lesson that walks through code or a diagram drifts into `calm, explaining`
  for most cues. When one direction covers more than about 45% of the cues, or
  runs for five or more cues in a row, re-read that stretch by job. A scene's
  first cue usually opens a step of the story, a cue that states a rule to
  keep is a definition, a cue that ends on a question is a question, and a cue
  that names a subtle point or a cost is a conclusion. Change a direction only
  where the job differs; three steps of one walk-through may share a register.
- Put weight only on the most important words: at most two tags per cue, each
  on one to three words inside a sentence. Tag the term at its definition,
  the word a contrast turns on ("what" against "how well"), or the answer to
  the question just asked. `<slow>` belongs on the defining phrase of a
  definition or on a requirement quoted as an example. A tag on a long span,
  on every item of a list, or on the same position in every cue adds nothing
  and slows the lesson.
- A pause the student needs is silence in the timeline, not `[pause]`, which
  adds a tenth of a second. End the cue there and set `pause_after`: 0.7 s
  between ordinary cues, about 1.2 s after a question the next cue answers,
  4 s after a prediction, and 2.5 s or more before a check.
- You cannot hear the result, so measure it. Every cue must still be heard as
  written (the renderer's Whisper review), no direction may be read aloud, and
  the lesson must stay within its length. Then ask the instructor to listen to
  the first scene before treating the delivery as settled; say plainly that
  nobody has listened yet.

**Rewording a finished lesson re-syncs every picture.** Check every
`at(cue, 'word')` of a reworded cue against the new sentence, not only the
marks that stop resolving: the word may now be said earlier, about something
else, or be another occurrence (`the2` and `story2` count occurrences within
one cue, so they move silently). A removed cue takes its picture, notes, quiz
references, and test checkpoints with it, and a new cue needs all four. Work
against the new audio's timing or an estimate, never absolute seconds.

## 2. Animation

Write the choreography against narration words: `begin(line)`, `end(line)`,
and `at(line, word)` (`song.mark`). Words are lowercase without punctuation or
apostrophes ("Hopper's" is `hoppers`); hyphenated words split ("built-in" is
`built`, `in`); repeats are `word2`, `word3`. A misspelled mark stops the stage
from building.

- One `picture(from, to)` per cue, or one spanning consecutive cues that share
  a picture (a temple that gains a pillar per cue, a board that fills in). The
  resting pose (0.3 s before a cue ends) must show that cue's whole picture,
  because it is the still image when motion is off. Before a quiz, that whole
  picture must already be present at `speech_end` and stay visible throughout
  the viewing pause; a last-moment reveal at the resting pose is too late.
- A piece the speech names stays in the resting pose, in its end state. An
  animation that moves the metaphor away (a trench coat that drops out of the
  picture, crumbs that fly into a card) leaves the handout and viewers with
  animation off looking at a picture without it. End the move where it can
  stay: the emptied coat beside the stories it hid, the crumbs above the
  story that combines them. Review a filmstrip of each cue (eight frames
  from start to end), not only its resting pose; this is where it shows.
- Leave no dead air: if words between two reveals take more than a few
  seconds, put something on screen for them.
- Stage text is at least 20px in the picture's artwork (18px on the 960x540 stage after the body's 91% scale), and decorative uppercase
  labels at least 17px; prefer fewer, larger words.
- Build on the shared wall kit (`js/video-narration/wall-kit.js`,
  `window.WallKit`, styled by `css/video-narration-wall-kit.css`): cards,
  notes, badges, stickers, labels, arrows, checklists, list cards. A topic
  kit (`scrum-kit.js`, `blood-groups-kit.js`) adds only the topic's own
  objects and loads after the wall kit. An architecture lesson also loads
  the architecture kit (`arch-kit.js`, `window.ArchKit`) between the two:
  components with state classes, wires, queues, code cards, rule plaques,
  quality cards, and travelling tokens. Reuse it before drawing a new
  component or connector. Software structure is drawn with the UML kit
  (`uml-kit.js`, `window.UmlKit`), loaded before the architecture kit: every
  diagram sits in a `frame` that names its view (C&C, module, or allocation)
  and carries a key, with components and ports, «layer» packages, classes,
  nodes, connectors attached port to port, stereotype labels, and notes.
  `diagramNotationProblems` (stage test helpers) checks each frame's view
  and key, and that no note paints over its outline. `textSpillProblems`
  checks every kit: each run of words must lie inside the nearest piece
  that paints a surface (a fill, or a border on all four sides). A part
  that hangs outside its shape on purpose, as `.pf-dial` does, paints its
  own surface. Fix a spill in the kit (`min-width: min-content`, a
  `minHeight`), not by shrinking the words. `attachmentPortProblems`
  checks the C&C attachment rule: a line that ends on a component's
  outline ends at a port (`ends` on `uml.connector`), and a connector drawn
  as a shape, such as a topic, never carries one. Say which end is the
  component at the call site; never infer it from coordinates, which can
  coincide with another picture's shapes.
- A lesson whose topic needs code in several languages draws that code on the
  stage, not in a code panel, so the video keeps one style (the Test-Driven
  Development lesson: Python with pytest, Java with JUnit 5, C++ with
  GoogleTest, TypeScript with Jest). Declare `languages` in the visual
  package's `resources` and keep every card and runner line in
  `<topic>_code.yml` (its `stage` part), which the stage page embeds as
  `#narration-code`. Draw each piece once per language marked
  `data-code-variant` (`ArchKit.code` takes `lines` per language; the song kit
  highlights each language); the stage shows the viewer's language from the
  player's Code control (`data-code-language`), and the notes' stills follow
  the notes' own select. Keep speech and `visual` language-neutral, run every
  stage check in every language (card heights differ: Java is usually the
  tallest), and verify each card and runner line by compiling and running it
  in its framework.
- A piece of the picture may act as a pointer shortcut for a player setting
  (the TDD lesson's runner cards switch the code language): mark it
  `data-stage-choice="code-language"` and `data-stage-value="<language>"`,
  give it a hover style for `is-pointed`, and keep the same setting in the
  player's controls, because the stage is hidden from assistive technology
  and cannot take focus. The play button over the picture hands such clicks
  to the frame (`picture-click`, `VideoNarrationStage.choiceAt`; see
  `docs/video-narration.md`). Test it with a real mouse click at the piece's
  spot, and check that the click neither plays, pauses, nor skips.
- Paper pieces (`card`, `note`, `speech`, `checklist`) are as wide as `w`
  plus padding; `listCard` is exactly `w`. Leave room for a raised, lit card.
- Stamps do not shake the stage, and nothing large changes brightness quickly
  (WCAG 2.3.1).
- The song kit draws confetti behind a picture's content. For a celebration
  that belongs on top, pass `sk.overlay(picture)` as its parent, start it on
  the word it celebrates, and keep the picture up long enough to see it.
- The running example's objects (a photo, a robot, a game screen, a map)
  are finished illustrations, never placeholder shapes: correct
  construction, light from one direction, flat fills with ink, and people
  with real proportions. The notes page copies the whole stage once per
  cue, so keep them light: merge every shape of one paint into one path
  (`ArchKit.shape`), and give tiny copies, such as tokens in a pipe, a flat
  silhouette tier. Count the stage's elements per cue before and after.
- Give each abstract idea one metaphor picture and reuse it wherever the idea
  acts (the TDD lesson: a target painted around the arrow, a smoke alarm's
  test button, game checkpoints, a tightrope above the safety net of tests),
  so the picture, not a bullet list, carries the idea. Make it large where it
  carries the cue. The speech links every metaphor picture to its concept in
  passing, as the picture appears, in words that sound like ordinary speech
  ("it's like a smoke alarm with no battery", "the code's answer came first,
  and the test was drawn around it"); a subtle link is fine, an explanation of
  the picture or an added pause is not. A picture the speech never mentions
  leaves the viewer to guess why it is there. Keep such pictures in a topic art module
  (`js/video-narration/<topic>-art.js`, see `docs/tdd-narration.md`): one
  function per picture, states as classes on its root, moving parts as groups
  with a CSS pivot, and no text, ids, gradients, filters, or clip paths,
  because the notes page copies the stage for every cue.

## 3. No overlaps, no occlusion, visible gaps

Place every element so it neither touches nor hides another:

- Boxes keep a visible gap. Cards, badges, notes, panels, chips, and days in
  a row, a stack, or a grid stand at least 8px apart on the stage (6px after
  the 91% artwork scale). Compute spacing from each box's outer size: paper
  pieces are as wide as `w` plus their padding (a card adds 24px, a badge
  16px, a speech bubble 32px), and a card's height is its text plus 16px. A
  rotated piece (a sticker, a flag, a tilted note) grows its corners, so give
  it more room. A box inside another (a card in its column) fits inside it.
- Nothing covers a heading or a label. A piece that comes forward (the top
  story held up in front of the board) sits below the headings it would hide;
  move it, or fade what it would cover.
- A raised piece (a lit role card lifts 14px and thickens its border) needs
  room for its raised state, not only its resting one.
- No line runs behind text. A label on a line sits in a gap between two line
  segments (the bracket), never on a background mask, which some browsers
  paint under the line.
- A stamp or sticker that judges a card sits beside or below the words it
  judges, never over them.
- Moving pieces end where they cover nothing; if an object leaves ("the Scrum
  Master takes it"), let it leave and say so with a sticker.
- Every word stays inside the stage at every resting pose; long stickers are
  the usual culprits, so keep them short.
- `tests/<topic>-narration.spec.js` poses every cue and checks placement
  twice, with the shared checks in `tests/helpers/video-narration-stage.js`: the overlap test fails on text over text, text covered by a later
  piece (even one letter: a sticker clipping the "g" of "Sprint Backlog"
  counts), or text off the stage; the gap test fails on painted boxes closer
  than the gap without one containing the other. List an intended overlap in
  the test's allowlist with the reason (the gap test allows the top story
  held in front of the board); never weaken the threshold to pass.

## 4. Light and dark mode: no contrast issue in either

The video follows the site's setting, and every text must keep 4.5:1 against
what is painted behind it, in light **and** dark mode, on load **and** after
the viewer switches theme mid-video. Three rules produce that reliably:

1. **Paint only with theme tokens.** The frame mirrors the embedding page's
   `dark-mode` class (`js/video-narration-stage.js`), and
   `css/video-narration-stage.css` defines the `--vn-*` tokens (dark by
   default, light under `html:not(.dark-mode)`) and re-points the song kit's
   `--text` and `--muted`. In stage CSS, surfaces, lines, and text use only
   these tokens. The exceptions are objects that are the same in both modes
   and carry their own contrast: paper pieces with dark ink (cards, notes,
   badges, the phone) and bright fills with dark ink (stickers, flags).
   Accents used as text or lines use their `-ink` tokens, which darken in
   light mode. Pair every surface token with the text token meant for it;
   never put a surface token behind text that stays theme-independent.
2. **Never freeze a computed color.** Any code that copies computed colors
   into inline styles must repaint when the theme class on `<html>` changes.
   `js/song-video/rounded-surfaces.js` does this for Firefox's rounded-border
   fix, which runs only in Firefox, so a stale color there never shows in
   Chrome. Mixed themes on screen (dark cards on the light wall, or white
   cards with pale text) mean a frozen color or a stale stylesheet. The
   repaint follows class changes only, so a piece whose paint changes during
   the video (a pill turning from A to AT) changes it with a state class,
   never a data attribute or inline style; a Blood Groups pill kept its first
   color in Firefox until its group became a class.
3. **Version every asset URL.** The frame loads its own CSS and scripts;
   each URL in the player, the frame layout, and the chapter carries
   `?v={{ site.asset_version }}`. Bump `asset_version` in `_config.yml`
   whenever a video narration's CSS or JS changes, so no viewer combines an old
   stylesheet with a new one.

Verify with tests and eyes, every time, in both modes:

- `every cue's text keeps 4.5:1 contrast in light/dark mode` poses every cue
  in each theme and measures each text against the fills behind it. It reads
  CSS fills only: text drawn over SVG artwork (a letter inside a drop) gets
  the art's fill as its own CSS background, or the test measures it against
  the wall. The matching fill also keeps its contrast where the art is not
  drawn.
- `switching from light to dark (and back) while watching any cue paints it
  like a fresh video` switches theme at every cue, with Firefox's repaint
  forced on, and compares every element's painted colors with a stage loaded
  in that theme. It is the test that catches frozen colors; it failed on the
  old repaint module before the fix.
- Look at contact sheets of every cue in both themes, and switch theme while
  the video plays, in Chrome and Firefox. A token that passes on the wall can
  fail on a structure (light gold ink failed at 4.07:1 on the temple's roof).

## 5. The player, full screen, and mobile

The player's controls must stay at least as good as the music player's, which
shares its modules. Rules that came from review:

- All player preferences (captions and size, speed, volume/mute, landscape,
  predictions, animation, and final-knowledge-check-only) use
  `js/narration-preferences.js` and the shared
  `sebook-narration-preferences` cookie, just like pattern, explainer, and
  case-study players. Use the shared speed choices and control-bar binding;
  never persist or restore these settings in a video-specific renderer.
  The shared lifecycle skips intermediate automatic checks when requested,
  retaining the last authored check, manual review, and independent prediction pauses.
  Animation follows the system reduced-motion preference until the reader
  explicitly chooses on/off; restore that choice without resetting it when
  another narration lacks animated visuals.
- The scene header is a two-level, clickable outline. The part strip's parts
  (Theory, Roles, Artifacts, Events) jump to each part's first scene; under
  it, the current part expands into its scenes (in Roles: Team and
  Developers, Product Owner, Scrum Master) as smaller ovals that jump to each
  scene's start, the current one filled. Give every scene with a `part` a
  short `outline` name, and keep `part` identical to a name in the
  script’s `lesson.parts`.
- **The roadmap is visible from the very first scene, before playback.**
  When a lesson declares `parts`, show its complete clickable part strip on
  every scene, including the introduction and summary. Show the second-level
  scene links too: the current part's scenes when `scene.part` exists, otherwise
  preview the first registered part (for Scrum: Empiricism and Inspect and
  adapt under Theory). Mark only the actual current part and scene with
  `aria-current="step"`; an overview preview has no current marker. Missing
  `scene.part` must never hide navigation or require a fabricated part value
  in the speech storyboard. Verify the opening frame, each jump target,
  inline and mobile fullscreen layouts, and both themes. Reuse the shared
  `narrated-lesson-navigation.html` include and `NarrationPlayer.mount`
  helper used by design-pattern lessons; a jump keeps keyboard focus in the
  destination navigation.
- Every picture has a heading strip: a tag naming the role, artifact, or
  event the picture teaches ("Role · Product Owner"), with the icon that
  stands for it throughout the video, drawn by `picture()` above the scaled
  artwork layer (`.sk-body`, 91%). Name a narrower topic for a cue range when
  a scene changes subject, and draw every piece in the body, never in the
  strip.
- **Play starts full screen.** `_includes/video-narration.html` marks the
  section `data-fullscreen-on-play`, so `js/narration-transport.js` requests
  full screen in the same click or key press that starts playback (a browser
  refuses it later). Pattern, explainer, and case-study players stay inline.
- While a knowledge check is open, the control bar steps aside so the quiz
  has the room; the quiz's own buttons continue the narration, and Esc still
  leaves full screen.
- The compact control bar stays below the picture and captions, including
  outside fullscreen. Inline players also have a synchronized play/pause
  shortcut at the upper left, with space reserved in the header. The timeline separates scenes by
  duration, previews names and timestamps on hover and keyboard seeking, and
  places check dots and code-shaped closer-look markers in one lane. Nearby markers share a choice list
  on narrow screens rather than overlapping touch targets. Single-question checks retain answer feedback
  then Continue narration resumes directly, without results or review screens.
  Multi-question summaries retain results. Fullscreen chrome starts a fresh
  idle period on every entry path; a stationary pointer does not prevent hiding.
- Mobile headers use compact text (at least 16px) and two horizontally
  scrolling navigation rows, retaining the title and task inline. Only on
  touch devices does fullscreen navigation hide with idle playback controls,
  freeing its height for the picture. A tap reveals both without pausing;
  keyboard focus in the header pins them. Desktop navigation stays visible.
- **After the final knowledge-check quiz, transition to the chapter's song
  video when one is present.** Scrum hands off to *Inspect and Adapt: a Scrum
  musical*. Follow the shared [narration-to-song completion rule](../narration-authoring/SKILL.md#transition-from-narration-to-the-chapter-song),
  including final feedback, player pairing, focus, fullscreen verification,
  and **Previous song** restoring the completed narration inside the same
  frame. Preserve fullscreen throughout both transitions, as in a playlist.
- An icon button reads at a glance at its real size. The bar draws the music
  player's centered SVG icons (`_includes/player-icon.html`), so the skip
  buttons hold their "5" inside the circular arrow, as the music player's do.
  Never overlay a digit on an icon font's glyph, whose shapes sit off-center
  in their boxes.
- The code language, when a lesson has code, stays in the bar beside the view
  controls; never move it back behind the settings toggle.
- Space on any player button toggles playback, as in the music player; Enter
  activates the button.

Full screen keeps the two-level navigation **horizontal across the top on
both laptops and phones**, including simulated mobile landscape. Never turn
it into a sidebar. Let each level scroll horizontally when needed instead of
wrapping it into a tall stack or shrinking readable text. The scene number,
label, and both sets of links identify the current scene; the inline title
and task can be visually hidden in fullscreen but remain accessible to screen
readers. Give the picture the space below the navigation. Keep the controls
thin (compact padding and at least 32px targets); overlay them and captions
on the lower picture when needed, rather than reserving large caption bands.
Caption backgrounds must retain contrast in both themes, captions must scroll
at enlarged sizes, and CC must let viewers uncover the artwork. Keep settings,
keyboard focus, and knowledge checks above overlays and independently usable.
Check full screen at 1440x900, 1920x1080, 1024x768, 844x390, 390x844, and
320x568, and the inline player at 320px wide. Everything must also work by
touch (tap the picture to play, double-tap a side to skip).

Full screen works in every browser, so keep it working when you change the
player (`js/narration-transport.js`):

- The transport uses the standard API or Safari's prefixed one. Where neither
  exists (Safari on iPhone), or the browser refuses the request, the player
  fills the viewport itself (`.is-viewport-fullscreen`), Escape and the button
  leave it, and the page behind it is `inert`, so Tab never lands on hidden
  content.
- Style full screen on the player's `.is-fullscreen` class, never on
  `:fullscreen`, which the drawn mode does not match; react to the root's
  `narration-fullscreenchange` event, never to `document.fullscreenElement`
  alone.
- Give every newer CSS feature a fallback in the line before it: `100vh`
  before `100dvh`, a `vh` width before `cqw`/`cqh`. A missing `:has()` or
  container query may only lose polish, never content or a control. Use no
  script API newer than 2022 without a fallback (`findLastIndex` became
  `lastIndexWhere`).
- Test a missing API by deleting both the standard and the prefixed one in an
  init script: Chrome still has `webkitRequestFullscreen`, so removing only
  the standard one tests nothing.

## 6. Editable notes and PDF export

Use the all-kind workflow in
[`narration-authoring`](../narration-authoring/SKILL.md#editable-notes-and-pdf-handouts-for-every-kind).
The shared layout/include are `narration-notes.html`, and
`js/narration-notes.js` owns visual preparation, editing, saving, and print.
The compiler derives `lesson.notes_url`; Jekyll generates the route. Do not
copy the old video-specific notes page or add per-topic lifecycle code.
**Save lesson notes as PDF** opens `notes_url#export`; **Edit lesson notes**
opens the same handout without immediately printing.

Write one to four human-authored bullets per cue in
`_data/explainers/<topic>_notes.yml`, keyed by `<scene.id>-<cue.id>` (only
existing Scrum notes retain the positional fallback). Follow the shared
16-word limit, at-most-half speech word count, no-eight-word-copy rule, and
prediction/term-preservation rules. Bullets are separate from speech and do
not change its fingerprint. Stage-specific rules:

- **Keep the lesson's exact concepts.** Include each taught term, rule,
  number, and timebox; omit jokes and repeated examples. Scrum's topic test
  checks roles, artifacts, commitments, events, and timeboxes. Prediction
  rows retain the question; the next row supplies its answer.
- **The picture is the resting pose, so the resting pose must be complete.**
  A label still entering, a sticker covering a letter, or a piece that
  leaves before the cue ends shows up in print. The overlap test checks
  every resting pose for partly covered text.
- **Notes come from the current narration, never from a stored file.** The
  notes page builds the narration's stage itself, out of view, and copies
  each cue's resting pose into its row (`VideoNarrationStage.still(time)`,
  which writes every animated value into the copy's inline styles). Editing
  the storyboard, timing, choreography, bullets, or quizzes changes the notes
  with nothing to re-render. Do not commit rendered stills or PDFs.
- **A copy must look like the video.** The offscreen master and its copies
  use the stage page's browser-default type metrics. This keeps the master's
  text boxes and blueprint lettering coverage consistent with the video.
  Each copy's slot uses
  `contain: strict`; without containment, Chrome's print shrinks every page
  to fit the 960px stage. A copy is rescaled after it is drawn, so its SVG
  text uses `text-rendering: geometricPrecision`; otherwise Chromium paints
  SVG lettering where the first scale put it.
- **The printed pictures must stay vector graphics.** Chromium's PDF output
  turns tiled gradients, radial gradients, gradients with transparent stops,
  and any gradient of two or more colors in a rounded box that holds text
  into bitmaps. Paint such kit pieces with flat fills (a one-color layer
  over half a box splits it in two), or give the notes' print block a
  vector stand-in, such as the dashed border it draws for dashed arrows and
  wires. A dark-theme rule in a kit's styles needs the
  `html.dark-mode:not(.print-light-mode)` gate, or dark mode prints other
  artwork. The one exception is a walkthrough made of screen recordings
  (`cue.footage`, Studio's concert cues): each row's screenshot is a bitmap
  by nature and prints once, and nothing else in its PDF may be one. The
  notes spec counts the bitmaps against the screenshots the rows show.

Each cue and check has a labeled rich-text field with keyboard help and no
formatting toolbar. Cmd/Ctrl+B, I, U toggle bold, italic, and underline;
Cmd/Ctrl+Shift+7 and 8 toggle numbered and bulleted lists. Keep native
undo/redo and Tab navigation. Student writing autosaves under
`sebook-narration-notes-<topic>` and prints with its safe semantic formatting.
Follow the shared version 2 storage contract and literal migration of old
plain-text notes. The inventory provides per-lesson and bulk deletion; update the
storage skill and disclosures when changing persistence. Each cue starts on
its own printed page, with a full-width picture above its key points and
nearly two inches of ruled writing space. Animated stages print 7.2 inches
wide on Letter and A4. Code, diagrams, and student writing use their content
height and can continue across pages instead of clipping or shrinking.
The code-language select, when present, affects this handout only.

`tests/video-narration-notes.spec.js` checks every row's picture (its
description as its accessible name) and bullets as written; that every
picture shows the paused video's words in the same places; that each check
follows its section and the answers match; that print shows only the lesson
with no content clipped, large pictures, and writing space below; that Chromium's
blank saved PDFs preserve one slide per Letter or A4 page; and that export opens the notes
and print dialog. `scripts/tests/video-narration-notes.test.js` checks Scrum's
terms and bullets. Also run the all-kind `scripts/tests/narration-notes.test.js`
and `tests/narration-notes.spec.js`, including saved writing and deletion.
Inspect both a blank PDF and one with long student notes (`pdftoppm` can
render them). Browser PDF tagging is not a guarantee: check text and reading
order, and do not report a tags test as complete PDF or full-site conformance.

## 7. Render, wire, verify

Render with `scripts/render-explainer-narration.py --topic <topic>` and a
running Drama 3 server (setup and review: `docs/narration-format.md#speech-engines`).
Listen to every cue the renderer lists for review, and to abbreviations,
symbols, and identifiers, which Whisper cannot check (see the
`design-pattern-narration` skill's section 7).
Run `node scripts/narration.js check <topic>`. Regenerate audio after changing
`say`, `delivery`, `phrasing`, pauses, voice, speed, pronunciation rules, or
scene/cue order or IDs.
The speech fingerprint excludes visual descriptions, navigation, and artwork;
those edits need no audio generation. Unchanged spoken cues reuse the per-cue cache. Follow "Adding a video narration" in
`docs/video-narration.md`. Follow the Scrum timing and playback tests for every
quiz boundary: at normal speed, at least two seconds pass after `speech_end`
with the completed picture visible before the quiz opens, and playback stops
before the next section's first word. Include the final summary quiz and
check accelerated playback too. Then look at every cue's resting pose in both
themes (contact sheets of the stage page posed with
`window.VideoNarrationStage.seek(t)`), watch the moving moments mid-cue, and
run the topic's node test, its Playwright spec,
`tests/narration-fullscreen.spec.js`, the notes tests (section 6), and
`tests/wcag22-complete-audit.spec.js` filtered to the chapter, both views, and
the notes page.
