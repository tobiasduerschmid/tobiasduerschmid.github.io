---
name: tutorial-authoring
description: Authoring guide and architecture reference for the SEBook in-browser tutorial system. Use this skill EVERY TIME you create, edit, review, restructure, or extend anything that touches `_data/tutorials/*.yml`, the `_layouts/tutorial.html` / `_layouts/print-tutorial.html` layouts, the `tutorial-*-popup.html` popout windows at the repo root, the `js/tutorial-*.js` runtime (`tutorial-code.js`, `tutorial-quiz.js`, `tutorial-popout-manager.js`, `tutorial-popout-client.js`, `tutorial-refactorings.js`), backend workers (`cpp-worker.js`, `pyodide-worker.js`, `sql-worker.js`, `js/java/workspace.mjs`, `prolog-worker.js`, `haskell-worker.js`, `playwright-compat/*`), the time-travel debugger under `js/debugger/`, the autosave / progress / reset machinery, the in-tutorial quiz / hint / test schemas, the print view, the SE Gym tutorial-progress import/export flows, the `SEBook/<section>/<slug>-tutorial.md` + `SEBook/<section>/<slug>-tutorial/print.md` page-pair convention, the `/SEBook/tutorials` auto-generated index, or any new feature added to the tutorial runtime. Also trigger on requests like "add a new tutorial on X", "add a step to <tutorial>", "convert this lecture into a tutorial", "design a quiz / hint / test for step N", "set up a print view for this tutorial", "add a new tutorial backend", "wire up a new popout window", "add a new YAML field to the tutorial schema", "review this tutorial draft", "audit tutorials for PRIMM / spaced practice / Bloom coverage", or any task that involves the tutorial runtime, schema, or content. **You MUST update this SKILL.md whenever you add, rename, remove, or change the semantics of a tutorial-runtime feature** — new YAML fields, new backends, new popout windows, new test runners, new quiz / hint mechanics, new autosave / reset modes, new debugger capabilities, changed permalink conventions, or any architectural change that an author or future agent needs to know to build or modify a tutorial correctly. Out-of-date schema or architecture notes here cause real downstream bugs (broken tutorials, missing print views, mis-shaped quizzes, lost progress).
---

# SEBook tutorial authoring & architecture

Shared tutorial splitters report the measured pane percentage through
`aria-valuenow`, including responsive layout changes. `_makeDraggable` observes
the pane and its parent with `ResizeObserver`; `TutorialCode.destroy()` disconnects
those observers. Preserve existing drag and keyboard size semantics when changing
this lifecycle. `playwright.smalltalk.config.js` imports shared server/use settings
and runs explicit Chromium, Firefox and WebKit projects; individual deferred
refactoring cases use the production capability helper and remain reported skips.

This is the canonical guide for **building, editing, and extending** the
SEBook in-browser tutorial system. It covers two layers:

1. **Authoring** — how to design a pedagogically sharp tutorial (defaults,
   checklist, advisor skills to consult, what to write where).
2. **Architecture** — how the tutorial runtime, layouts, popouts, backends,
   autosave, debugger, hints, quizzes, and tests fit together so you can edit
   the right file when you change behavior.

> ⚠️ **Keep this file in sync with reality.** If you add a new YAML field, a
> new backend, a new popout, a new test runner, a new quiz type, a new
> autosave mode, a new debugger capability, a new pedagogical convention, or
> a new page-pair convention — **edit this SKILL.md in the same change.**
> Stale architecture docs here have caused real bugs: missing print views,
> tutorials excluded from the index, quizzes that never gate, autosave
> corruption. Update the schema cheatsheet, the checklist, *and* the
> architecture map.

---

## 1. Tutorial design defaults

These are the project's **opinionated defaults** for what a "real" tutorial
looks like. Deviate only with a stated reason.

### Audience

- **CS undergraduates**, primarily UCLA CS 35L / CS 130 students. Assume they
  know one prior language (typically Python or C++) and the basics of the
  command line, but **no** prior exposure to the topic the tutorial teaches.
- Write at a Gen-Z, conversational register: warm, direct, light humor where
  it lands, no condescension. Avoid corporate/textbook tone. Examples should
  be **fun and engaging** — playlists, games, social apps, sports stats,
  music, sneakers, K-pop, anime, memes, food trucks — not banks, payroll, or
  HR forms unless the topic demands it.
- High learning-to-time ratio. Every paragraph and every student-run task
  must earn its place: cut filler, redundant restatements, throat-clearing,
  and tangents. If a sentence doesn't move the student forward, delete it.

### PRIMM is the default tutorial design system

Every step (or near every step) should follow the **PRIMM** cycle —
**Predict, Run, Investigate, Modify, Make** — adapted to fit the topic:

1. **Predict** — give the student code or a scenario *before* running it and
   ask them to predict the output / behavior in writing or in a quiz before
   they execute. Predictions activate prior knowledge and surface
   misconceptions.
2. **Run** — student runs the code as-is. Their prediction either confirms
   or fails. Surprise + comparison is the learning moment.
3. **Investigate** — questions / quiz / inline prompts that force the
   student to *explain why* the code behaves that way. Aim Bloom levels
   **Understand → Analyze → Evaluate**.
4. **Modify** — student makes a small, scoped change to the code (e.g.
   change a parameter, swap an operator, add a branch) and predicts /
   verifies the new behavior.
5. **Make** — student writes new code from scratch (or near-scratch) using
   the concept just practiced. Bloom level **Apply → Create**.

Not every step needs all five moves, but a tutorial that is *only* "Make"
(student writes code from scratch with no prediction) skips the most
effective parts. Conversely, a tutorial that is *only* "Read and Run" skips
the active-learning parts. Aim for each PRIMM phase to appear at least once
across any 3–4 step run.

#### What makes a *good* Predict prompt (vs. box-checking)

The Predict phase is the easiest to author badly. Tutorials are full of
"Predict before you run" headings that ask trivial counting questions
("how many printf calls are there?") or impossible questions ("predict
the runtime in microseconds"). Both fail. A Predict prompt earns its place
only when **all** of these are true:

1. **The student can actually predict it from prior knowledge or careful
   reading.** No magic, no needing to run the code first. If they have to
   guess, the prompt is broken.
2. **It surfaces a misconception or a non-obvious detail.** The reward for
   predicting correctly is the satisfaction of "I called it"; the reward
   for predicting incorrectly is *the gap itself becomes the lesson*. If
   the answer is too obvious, neither reward exists.
3. **The answer is sharp, not vague.** "Predict what happens" is too
   loose; "predict whether output line 3 and line 4 collapse onto the
   same line, and why" is sharp. A sharp answer is something the student
   can commit to in one sentence — and either match or mismatch on running.
4. **It would be plausible to predict wrong.** If 95% of students predict
   the same thing without thinking, the prompt is just retrieval cosplay.
   Good predict prompts have a *trap* — a tempting wrong answer that maps
   to a known misconception.
5. **It's engaging.** The student should actually want to know whether
   they were right. "How many lines are in this output?" — nobody cares.
   "Will pressing Run on this code segfault, succeed silently, or produce
   wrong output?" — students lean in.

A useful template: present **2–4 plausible alternatives** as multiple
choice (or "(a)/(b)/(c)") rather than an open-ended question. The
alternatives let you encode the misconceptions explicitly, and the
"commit to one letter" step forces a decision. Pair the prompt with a
gated `<details>` block that opens *after* the student has committed —
not before — and that uses the prediction-vs-reality gap to teach the
underlying rule.

Bad ("box-checking"):

> ✏️ Predict before you compile: how many lines of output will you see?
> What's the first character?

(Both trivially answered by glancing at the source. No gap, no insight.)

Good (sharp, traps a misconception, gated reveal):

> ✏️ Predict before you compile: mentally delete the `\n` from line 3's
> printf. What does the output look like?
>
> - (a) Identical — printf adds an implicit newline.
> - (b) Lines 3 and 4 collapse onto a single line.
> - (c) Line 3 disappears entirely.
> - (d) Compile error.
>
> Commit to a letter, *then* read the gated reveal.

(Forces the student to confront whether `printf` adds a newline — the
canonical C++→C trap. Three of the four wrong answers map to specific
misconceptions you can address in the reveal.)

If you can't write a Predict prompt that meets all five tests, **don't
add one** — a missing Predict is better than a box-checking one.

Other named pedagogies that are common in this repo and are encouraged when
they fit:

- **Mistake-based familiarization** (Tan & Poskitt 2024) — present buggy
  code and have the student fix it. Excellent for first exposure to a syntax
  family.
- **Productive failure** (Bjork) — ask the student to attempt a problem
  before showing the technique that solves it cleanly.
- **Worked example with fading** — full example → partial scaffold →
  no-scaffold capstone, across consecutive steps.
- **Negative transfer callouts** — explicitly warn when a habit from a
  prior language (`==` from Python, pointers from C, etc.) will mislead.

Cite the pedagogy in a YAML comment above the step
(e.g. `# Pedagogy: PRIMM — Predict before Run, then Modify`) so future
editors preserve intent.

### Examples must demonstrate the *true essence* of the concept

Examples are the single biggest determinant of whether a student learns the
concept or learns a coincidence of the example. Choose with care:

- The example should make the concept **necessary** — there should be no
  shorter, more idiomatic solution that doesn't use the concept being taught.
  If a `for`-loop solves the "Observer pattern" example just as well, the
  example doesn't teach Observer.
- The example should be **minimal** — strip every detail that doesn't
  illustrate the concept. Cognitive load on incidental details is load not
  spent on the concept.
- The example should be **honest** — it should resemble code the student will
  actually write, not a contrived puzzle.
- The example should make **misconceptions visible**. A good example causes
  the wrong mental model to predict the wrong output, so the predict-vs-run
  comparison is informative.
- Re-use the same running example across consecutive steps when possible —
  it amortizes the cognitive cost of learning the domain so attention can
  stay on the concept being layered in.

Bad example (teaches nothing): `class Cat: def meow(self): print("meow")`.
Good example (teaches inheritance + polymorphism): a `Track` subclass
hierarchy where `Audiobook` legitimately needs a different `play()` than
`Song`.

### Let students think — don't let them copy-paste their way through

The tutorial's job is to give the student enough context, instruction, and
worked examples that they can **derive the next step on their own** based on
their background. It is **not** to hand them a solution to paste. Concretely:

- Don't put the solution inline in the step's instructions. Put it in
  `solution.files` / `solution.commands` / `solution.explanation`. The
  solution should be reachable (instructor-mode reveal) but not the path of
  least resistance.
- Don't use TODO-comments that name the exact line they need ("`# TODO:
  call self.notify_observers() here`"). Name the *goal*, not the *fix*.
- Use **multi-layered hints** (see §3.3). The first hint should not contain
  the answer. The last hint may contain a strong nudge but still avoid the
  literal solution code.
- When a step is too hard without a worked example, **scaffold by structure,
  not by content**: provide the function signature, the test list, or a
  partial skeleton with the interesting bits missing — not the whole answer
  with two blanks.
- Prefer prompts like "before you continue, predict ..." / "stop and ask
  yourself ..." over "now type the following:".

### Step structure: required conventions

Every step's YAML and `instructions:` block follow a fixed structural
template so students get the same shape on every step, the print view
renders cleanly, and reviewers can scan a tutorial without re-learning
its layout. Deviating from these is **not** a stylistic choice — match
the template, then put your authorial energy into the *content*.

**1. Step title — Title-Cased noun phrase.** Names the concept the step
teaches, not the action the student performs. Reads like a textbook
chapter.

- ✔ "Your First Repository", "The Indentation Trap", "Reference Semantics"
- ✘ "Add a remote" (imperative), "Adding a Remote" (gerund), "Step 1: …"

**Documented exceptions** (do not normalize away):

- `c.yml` uses a `### Chapter N: <hook>` narrative arc with thematic
  step-titles like "Power Unlocked: …", "Every Hero Has a Weakness".
  The arc is load-bearing for that tutorial — keep as-is.
- `tdd.yml` uses themed step-title prefixes
  `Cycle N — RED: <…>` / `Cycle N — GREEN: <…>` / `Cycle N — REFACTOR: <…>`.
  The RED/GREEN/REFACTOR rhythm is the pedagogy — keep as-is.
- `agent-design-reviews.yml` is a difficulty ladder of four levels
  (`design_review.level`; see "Design reviews" in §3.2). Only its level 1
  steps name the CS 35L concept in the title (`Review N: <Concept> —
  <System>`) and give a `**Review question:**` line. From level 2 on the
  title names only the reviewed system (`Review N: Your Agent's <System>`),
  because finding the concept is the exercise: the opener motivates the
  reviewing skill without naming the concept, and no review question is
  given. Every step states its level in a `**Level N of 4:**` line.

**2. Pedagogy comment above the step.** Every step gets a
`# Pedagogy:` YAML comment immediately above the `- title:` line naming
the PRIMM phase or the named technique driving that step. Pick one:

```yaml
  # Pedagogy: PRIMM — Predict before Run, then Modify
  # Pedagogy: mistake-based familiarization
  # Pedagogy: productive failure (Bjork)
  # Pedagogy: worked example with fading
  # Pedagogy: negative-transfer callout (Python → C)
  - title: "..."
```

A richer multi-line `# Pedagogy:` block (citations, multiple techniques,
phase notes) is fine and even encouraged on steps where the pedagogy is
load-bearing. `# Bloom: <verbs>` comments are *optional* — add them when
they help future editors, but they're not required.

**The rationale stays in the comment.** Student-facing text (instructions,
hints, test names, quiz stems, options, feedback, explanations) never names
the technique or cites learning research. Leave out terms such as retrieval,
spaced review, interleaving, schema, transfer, scaffolding, productive
failure, desirable difficulty, threshold concept, growth mindset, Variation
Theory, PRIMM and Bloom, and statistics about retention. Give the instruction
itself, with at most one plain clause of reason: "Answer from memory before
you scroll up, so you can see what you have forgotten." When a step is hard,
say what to do when stuck (which step to revisit, what an error usually
means) instead of generic reassurance ("that's normal", "every developer
went through this"). Do not state percentages, "most common" or "#1" claims
unless the tutorial cites a source that supports them. Drafts written with
this skill loaded have repeated its own rationale to students; reread new
student text for it.

**3. `instructions:` opens with `### Why this matters` + 🎯 list.** The
first ~10 lines of every step's `instructions:` follow this exact shape:

```markdown
### Why this matters

<one short paragraph — usually 1–2 sentences explaining the transferable
skill and its practical value. Any scenario reference must make sense
before the student knows the exercise>

### 🎯 You will learn to

- <Bloom verb (Apply / Analyze / Evaluate / Create) + concrete behavior>
- <…1–3 items total…>

<rest of the step content — tables, examples, predict prompts, tasks, …>
```

**Motivate the skill, not the assignment.** Apply this to every step's
opener, not just the first step:

- Name the concrete capability or concept and why it is useful beyond this
  exercise. Avoid restating the deliverable ("You will fix this report") or
  generic promises ("This is important in real projects").
- A scenario can make the value concrete, but introduce enough context within
  the opener itself. Assume the reader knows **nothing about the scenario**:
  do not depend on unexplained characters, filenames, domain terms, or details
  introduced elsewhere in the tutorial. Put setup and task requirements later.
- Keep it short: usually **1–2 sentences**. Cut backstory and implementation
  instructions; the following learning-objective bullets supply the actions.
- **Standalone check:** read only the opener, without the task or earlier
  scenario descriptions. Can a learner identify the useful skill and its
  payoff? If not, rewrite it rather than adding a long scenario introduction.

For example, replace "Fix the playlist sorter in `tracks.py` so the app shows
the right order" with "Sorting by several criteria helps you present information
predictably—for example, ordering songs by artist, then title."

The 🎯 emoji is part of the heading. Don't drop it; don't substitute
("You will demonstrate you can", "Goals", "Skills you'll gain"). Don't
duplicate — if the step already had a `> **Learning objective:**`
blockquote or similar, **restructure it into the 🎯 list**, don't keep
both.

**Documented exception:** `c.yml` keeps the `### Chapter N: <hook>`
narrative opener instead of `### Why this matters`. The 🎯 list still
appears, immediately after the chapter intro.

**4. Top-level `learning_objectives:` declared.** Every non-excluded
tutorial (i.e. `exclude_from_index: true` is not set) has a top-level
`learning_objectives:` list of 4–8 Bloom-verb statements. See §3.1 for
schema. Currently authoring-only metadata; runtime ignores it.

### Instructions must be readable and skimmable

Optimize every tutorial's instructions for finding the concept, rule, and next
action quickly. Apply this to the whole path, not just its introductory step.
Use `cs-tutorial-design` for the learning sequence and these encoding rules:

- **Short context paragraphs:** keep one idea per paragraph; retain the reason
  and causal explanation that make the example meaningful. Cut repetition.
- **Bullets for parallel information:** contracts, inputs, results, boundary
  cases, alternatives, and example mappings. Give each item a brief label when
  it helps scanning, such as **Inputs**, **Empty input**, or **Preserve**.
- **Number the tasks:** present genuinely ordered actions as a numbered list,
  with a short bold action word: **Predict**, **Implement**, **Check**, **Explain**.
  Keep prediction before running or revealing feedback. Do not number unrelated
  facts or turn every explanatory sentence into a separate action.
- **Bold selectively:** emphasize the key distinction, constraint, or action,
  not entire paragraphs. Keep code in code spans or fenced blocks beside its
  explanation; formatting must clarify the reasoning, not replace it.
- **Preserve the learning contract:** retain requirements, edge cases, accepted
  approaches, manual self-checks, and the intended amount of scaffolding. Keep
  solutions behind their existing reveal or in `solution:`. Do not make tasks
  easier by leaking the target algorithm during a readability rewrite.
- **Useful humor:** relatable examples may be playful when the metaphor maps
  accurately to the concept. Explain its limit when needed (an unavailable-data
  sentinel is not an actual download). Avoid slang that hides technical meaning.
- **Respect the length budget:** restructure and replace prose rather than
  appending explanations. For a no-growth request, compare instruction word
  counts and check that requirements and exercises have not disappeared.
- **Verify rendered structure:** separate lists and headings with blank lines,
  indent continuation lines correctly, and inspect live and print views.
  Use semantic Markdown; never shrink typography to make instructions fit.

### In-tutorial quizzes are *recall and transfer*, not new content

Quizzes that appear between steps (the `quiz:` block on a step) should be
**recall and integration prompts**, not the place where new material is
introduced. Their job:

- **Retrieval practice** of the concept just taught (Bloom: Remember /
  Understand). These act as a low-stakes check-in.
- **Spaced practice** — *deliberately* re-test a concept from an earlier
  step. The quiz on step 5 should include at least one question covering a
  concept first taught in step 1 or 2. Spaced retrieval is one of the most
  replicated findings in cognitive science (≈2× retention vs. equal-time
  massed study). Without it, ~50% of what was learned today is gone in a
  week.
- **Higher-Bloom coverage**. Don't only ask Remember/Understand. Mix in
  **Apply** (predict the output of a new snippet), **Analyze** (which of
  these implementations breaks if the input grows?), **Evaluate** (which of
  two solutions is better and *why*?), and **Create** (Parsons problems
  that make the student assemble a small program).

Authoring rules for quizzes live in `quiz-format` (see §6 — Other skills to
consult). The two non-obvious traps that bite every author:

- **Per-option `option_feedback` is for misconceptions, not restatement of
  the explanation.**
- **Options shuffle at render time** — never write "Option A" / "the third
  choice" / "the last one" in an explanation; refer to options by their
  *content*.

Read `.agents/skills/quiz-format/SKILL.md` before writing or editing any
`quiz:` block.

**Two formatting conventions that apply to every quiz block:**

- **`title: "Step N — Knowledge Check"`** where `N` is the 1-indexed step
  number. Don't use `"Step N quiz"`, `"Step N recall"`, or topic-named
  variants — the canonical form names the cognitive purpose (a knowledge
  check, not a graded assessment) and is what students see in the print
  view's table of contents.
- **`min_score: 0.8`** on every quiz, no exceptions. Bumping a quiz to
  `0.6` or `0.7` because it's "harder" is a content problem dressed up as
  a threshold one — fix the questions, not the gate.

### Tests should be precise — low false-positive *and* low false-negative

Step `tests:` provide diagnostic feedback and gate advancement only when
`require_tests: true`. For a self-directed refresher such as CS131, set
`require_tests: false` and `require_quiz: false`: students can move on without
running or passing tests and can skip knowledge checks or continue with a low
score. Keep `min_score: 0.8` as the diagnostic pass threshold. Skipping or
continuing after a low score must never record a passed test or quiz.
For direct access to any numbered step, also set `allow_skip_steps: true`.
This opt-in navigation policy leaves tests and quizzes available and preserves
their actual pass records, including when restoring an older gated save.
Tests have two
opposite failure modes you must defend against simultaneously:

- **False positive (test passes on a wrong solution):** the student moves on
  with a broken mental model. Disastrous for learning. Defend by asserting
  *every* observable property the task actually requires — not just one
  string match. If the task is "print all even numbers from 1 to 10",
  asserting `"2" in output` lets `print("2")` pass. Assert presence of every
  expected number *and* absence of odd numbers.
- **False negative (test fails on a correct-but-different solution):** the
  student is told they're wrong when they aren't. Crushes confidence. Defend
  by asserting **only** what the spec actually requires. Don't pin
  whitespace, capitalization, exact wording, ordering (when order isn't
  specified), or specific identifier names unless the task says to.

Concrete heuristics:

- Prefer **set membership / regex / structural assertions** over exact
  equality on free-form output.
- For numeric output, allow tolerance (`abs(a - b) < 1e-6`).
- For multi-line output, normalize whitespace before comparing.
- For "implement function `foo`" tasks, test the *function*, not the
  surrounding script. Import and call it.
- If the task says "use `<construct>`" (e.g. "use a list comprehension"),
  add an AST-level check, not a string regex on `for ... in`.
- When in doubt, write the test, then write **3 plausibly-wrong solutions**
  in your head — the test should reject all 3. Then write **2 alternative
  correct solutions** — the test should accept both.

Pair every test with **multi-layered hints** (see §3.3) so a failing student
gets graduated help, not a wall.

#### Small checks make partial progress visible

Every assessed step should have **small, individually reported checks**, each
covering one meaningful behavior from the task contract. A learner who fixes
one requirement should be able to see that check pass while unfinished
requirements still fail. Split checks by function, branch, output component,
or input partition where these represent separate goals. Do not bundle an
entire exercise into one Boolean conjunction or one assertion script.

- **One reason to fail per check, not one assertion per check.** Several
  examples of the same rule may belong together: just below, at, and above a
  cap can form one boundary check. Separate unrelated rules, such as a match
  reward and a stock update, or addition and multiplication in an evaluator.
- **Name the criterion students can act on.** Use descriptions such as
  "Stock: at or above the supplied capacity" or "Front swap: an empty input".
  Do not put the solution formula, exact assessed type, or algorithm in the
  description. Order checks from simple cases toward combinations and transfer.
- **Preserve coverage when splitting.** Map every stated rule to checks, then
  include representative valid inputs, empty/singleton cases where applicable,
  and boundary neighbors. Retain checks for order, repeated occurrences,
  payload preservation, and type flexibility when the contract requires them.
  An always-passing scaffold check or a compilation-only check is not evidence
  that a behavioral requirement is implemented.
- **Make each check safe on its own.** Do not rely on an earlier assertion's
  short-circuit to guard a partial observation. For example, inspect a Haskell
  list with a complete `case` and return `False` for the wrong shape before
  applying a selected function-valued element. A wrong learner result should
  produce a failed criterion, not an exception in the authored test itself.
- **Avoid both under-fitting and over-fitting.** Assert the full specified
  result for each chosen case; use additional inputs to reject hard-coded
  sample answers. Accept equivalent algorithms, helper names, formatting,
  and allowed types. Check syntax or a declared interface only when the task
  explicitly requires it. Source patterns used for hints are not grading rules.
- **Verify partial progress and correctness independently.** Run the starter,
  the model, at least two independently written correct alternatives, and
  plausible mistakes against the authored checks. Include a runnable partial
  solution that passes its completed criteria and fails its unfinished ones;
  confirm the student UI shows both and updates after a focused correction.
  Do not require every check to fail on the starter when some behavior is
  deliberately supplied. Use the [test-design skill](../test-design/SKILL.md)
  for oracle strength and mutation-style validation.
- **Keep the list useful and fast.** There is no fixed test-count quota.
  Avoid one row per arbitrary literal or duplicate sample, and measure a full
  test run in the real backend. Keep condition-driven hints relevant to each
  failed criterion; YAML anchors may share an identical hint ladder within a
  file when the advice applies to all of those checks.

The legacy regex tutorials in `js/regex-tutorial.js` and
`js/regex-tutorial-advanced.js` define their exercises in JavaScript rather
than tutorial YAML. Their test cases use `shouldMatch` for presence and
`expectedMatches` for the ordered full-match strings an extraction task
requires. The advanced tutorial also supports `matchCount`, `firstMatch`,
and `namedGroups`. Use extraction expectations when the task specifies
individual matches or their boundaries; a boolean match alone cannot verify
those requirements. Live test indicators and final grading must apply the
same expectations while accepting equivalent regex patterns.

Both legacy tutorials use **real Python `re`**, through the locally pinned
Pyodide simulator worker, for live previews and final checks. Enter bare Python
patterns in their controls; code examples use raw strings. Author named groups
as `(?P<name>...)`, named backreferences as `(?P=name)`, and Python accessors
such as `match.group('name')`. String-pattern `\d`, `\w`, and `\s` are Unicode
by default; `(?a)` selects ASCII behavior. For strict whole-input validation,
use `\A`/`\Z` or `re.fullmatch()` in Python code: `$` also matches before a
final newline. Lookbehinds must have fixed width.

The pages load `js/python-regex-client.js`, then
`js/regex-tutorial-python.js`, then their exercise-definition script. The
DOM-free client serializes requests to `js/regex-simulator-worker.js` and
converts Python code-point match spans to JavaScript UTF-16 offsets for
highlighting. It rejects truncated match lists instead of grading partial
results. Startup has a 45-second deadline; each analysis has a three-second
deadline once Python is ready. Cancellation or timeout terminates the active
worker and the next request starts a replacement. The shared tutorial
controller debounces previews by 200 ms, snapshots each submitted pattern,
cancels that exercise's older preview/check on edits, and discards stale
responses before changing highlights or awarding completion. **Stop** cancels
the current preview/check, with accessible loading/error/result messages.
Named-group checks inspect actual Python captures, never source-text spelling.
Each legacy script handles only events from its own exercise IDs, so embedding
both tutorials in a combined course page does not toggle Parsons fragments twice.
Progress keys and exercise identities are unchanged. When changing these
modules, verify all model solutions, Python-only syntax, Unicode highlights,
syntax errors, Stop/retry, timeout/retry, and edits during a pending check in
`tests/regex-tutorial.spec.js`.

### Multi-layered hints

Hints are the project's primary way to keep students unstuck without giving
the answer. Conventions:

- **Three hints minimum** for any non-trivial test. The first is *least*
  revealing.
- **Layer 1 — orientation.** Identify a relevant concept, earlier example,
  or question the learner can investigate. Add direction beyond repeating
  the failed check. No solution code.
- **Layer 2 — diagnosis or plan.** Offer a concrete input to trace, a
  comparison to make, or a way to break the problem down. Name a required
  technique only if selecting it is not itself the learning objective.
- **Layer 3 — incomplete scaffold.** Support the next reasoning step with
  a partial trace, question, or skeleton that leaves meaningful decisions
  to the learner. A full algorithm in prose, exact assessed type, or blank
  requiring only an obvious literal still gives away the answer.
- Read the whole ladder cumulatively: each hint must add useful support,
  and all hints together must still leave the assessed reasoning to the
  learner. Avoid padding, redundant paraphrases, and untaught prerequisites.
  Apply the objective-first review in
  [`cs-tutorial-design`](../cs-tutorial-design/SKILL.md#progressive-hints-that-preserve-learner-work).
  Learner-visible test descriptions follow its
  [test-name guidance](../cs-tutorial-design/SKILL.md#learner-facing-test-names-are-part-of-the-scaffold):
  name the criterion without supplying the answer being assessed.
- **Title style — describe the *content*, not the layer.** "Orient",
  "Strategy", "Skeleton", "Layer 1", "Layer 2", "Layer 3" (and parenthetical
  variants like `Skeleton (you fill in the blanks)`) are author-side
  *intent* labels and **must not appear in the visible `title:`**. Give each
  hint a topical title that names the specific advice — `"Read the failing
  line's expected vs actual"`, `"Value-equality on frozen dataclasses"`,
  `"Fill the blank"` — so the student sees what the hint is *about*, not
  which rung of the ladder it sits on. The escalation is communicated by
  the order of hints in the list, not by their titles. If you find yourself
  reaching for "Orient" / "Strategy" / "Skeleton" as a title, write down
  what the hint actually says and use that instead.
- Use `condition:` to make hints fire only when their trigger is true
  (e.g. `condition: "code_missing: range("` only fires when the student
  hasn't typed `range(`). Conditional hints feel like the tutorial is
  *paying attention* to them and are dramatically more effective than a
  static list.
- Never reveal the literal solution in a hint. Solutions live in
  `solution:` (instructor-mode reveal). Hints lead to thought, solutions
  confirm understanding after the work.

#### Condition-driven progression

Progression comes from `condition:` matching the learner's current code or
output, not from a **Show next hint** button, click count, or elapsed time.
For each failed criterion, distinguish an untouched or missing implementation,
a recognizable partial attempt or misconception, and a more developed attempt.
Attach the advice appropriate to each state. Prefer mutually exclusive
conditions when the hints would otherwise repeat or disclose later scaffolds
prematurely. Scope source patterns to the assessed definition so examples in
`main`, unrelated helpers, and comments do not masquerade as progress.

Exercise each condition with a starter, a plausible partial attempt, and a
different developed attempt; also check that deleting the target definition
still yields useful help. Hints diagnose source patterns; they must not act as
additional grading rules or require one particular correct implementation.
Haskell `code_*` conditions use the existing shared tokenizer to mask line and
nested block comments while preserving string literals, spacing, and line
anchors. `source_*` conditions intentionally inspect the full source instead.

`js/tutor-chat.js` re-evaluates conditions after each failed test run. Preserve
the original **Hints** disclosure and flat hint-card layout; opening the collapsed
panel shows only the applicable advice from failed checks. There is no global three-hint cap,
manual reveal ladder, or stored reveal depth. Authored guidance takes precedence
over generated fallback advice. UML checks retain applicable assertion hint
records alongside authored hints, and an empty hint result does not invent a
naming nudge. Raw assertion failure messages are not displayed in the results;
the results show the authored criterion description and pass/fail status.
Passing checks no longer contribute hints.
When several failed checks share an identical hint body and authored title,
the flat panel shows that advice once, using the first applicable title.
Different fallback titles derived from test descriptions do not duplicate the
advice; distinct explicit hint titles preserve their separate context. The
criterion groups remain available internally, and retesting recalculates both
applicable advice and duplicates from the current results and source.

Keep presentation in `css/tutor-chat.css`. Condition changes and failed-check
coverage are verified by `tests/tutor-hints.spec.js`; authored source profiles
are covered by `scripts/tests/haskell-hint-conditions.test.js`, and C4 model
conditions by `scripts/tests/c4-hint-conditions.test.js`.

### Visuals — create when they earn their place

Most concepts are clearer with one good diagram than three paragraphs of
prose. But every diagram costs the reader cognitive load to parse, and a
bad diagram is worse than no diagram. Decide using the **`good-diagrams`**
skill (`.agents/skills/good-diagrams/SKILL.md`) and pick the right type and
syntax using the **`diagrams`** skill (`.agents/skills/diagrams/SKILL.md`).

Tutorial-specific diagram opportunities:

- **State diagrams** — Git's three-state model, FSMs, lifecycle diagrams.
- **Sequence diagrams** — request/response flows, async callback timelines,
  Observer notify cycles.
- **Class diagrams** — design pattern structure (UML can render live in the
  tutorial via `uml_diagram: true`; see §4.4).
- **Memory / object-graph diagrams** — pointer-aliased structures,
  Python's reference semantics, JS closure capture.
- **Annotated screenshots** — when the IDE / browser DevTools state matters.

NEVER use ASCII art. (See `diagrams` skill.)

Static diagrams in `instructions:` render in the browser into the instruction
pane, so a bare `layout compact` (right after `@startuml`, replacing any
`layout landscape` line) is laid out for the pane's actual width, also in the
instructions popout. Do not give it a size here. Use it when the drawing would
otherwise be scaled down noticeably in the pane, and check the before/after
pictures as described in `sebook-authoring` ("Compact layout in chapters").

Diagrams shown in the Diagram pane (diagram challenges, `x-diagrams` in the
UML design questions tutorial) also take a bare `layout compact`, laid out
for the pane. An `@layout … @endlayout` block of authored `@pos` positions
switches compact off for that diagram (authored positions win), so add one
only when compact cannot meet the bar: with the block removed, render the
diagram at 1100×800 and 700×800 and in the real pane, and keep the block only
if compact shows layout issues, smaller text than the authored drawing, or
more crossings or bends than it. A hub component fanning out through ports
to a column of consumers (event-consumers) now lays out well without one;
component diagrams with several ball-and-socket assemblies between the same
two components, and class diagrams whose look depends on subclasses sitting
under their parents across packages or on a radial arrangement around shared
modules, still need it. When you keep a block, leave no empty bands wider
than the labels and lanes need. A `note:N @pos` line names the note that
starts on source line N, so adding or removing lines above that note
unpins it.

### Length, pacing, and step granularity

- **Each step ≈ 5–15 minutes** of student time. If a step grows beyond
  ~20 min, split it.
- **Each tutorial ≈ 45–120 minutes** total. Longer than that, students
  abandon. Split into a "basics" and an "advanced" tutorial (see
  `git.yml` / `git-advanced.yml`).
- **One concept per step.** If a step's instructions list two new
  concepts, split.
- **Steps are sequential.** Don't assume a student has read step N+1
  before step N — but *do* assume they remember step N-1 (and quiz them
  on N-3 a few steps later, see "spaced practice" above).

---

## 2. Authoring checklist

Use this list every time you create or substantially edit a tutorial.
Skipping items here is what causes "tutorial works fine for me but
students are confused" reports.

### Before drafting

- [ ] **Audience & prerequisites named** in the tutorial description (one
      sentence). What language(s) / concepts must the student already know?
- [ ] **Learning objectives written down** as a list of concrete,
      observable behaviors ("after this tutorial, the student can write a
      Git pre-commit hook that rejects commits without a Jira ID"). Use
      Bloom verbs (Apply, Analyze, Evaluate, Create) — not vague verbs
      like "understand" or "know about".
- [ ] **Running example chosen** — one example carries the whole tutorial
      where possible. Make it fun (music, games, social, sports).
- [ ] **Pedagogy decision per step** — PRIMM phase + any named technique
      (mistake-based, productive failure, worked-example-with-fading,
      negative-transfer callout). Note in YAML comments above each step.
- [ ] **Consult the `cs-tutorial-design` and `pedagogical-advisor`
      project skills** (at
      [`.agents/skills/cs-tutorial-design/SKILL.md`](../cs-tutorial-design/SKILL.md)
      and
      [`.agents/skills/pedagogical-advisor/SKILL.md`](../pedagogical-advisor/SKILL.md)).
      `cs-tutorial-design` covers programming-tutorial pedagogy
      specifically (CLT, PRIMM, worked-examples-with-fading,
      desirable difficulties, growth mindset, paradigm transitions,
      AI-enhanced learning, ready-to-use exercise templates).
      `pedagogical-advisor` covers the broader learning-science lens
      (Mayer's multimedia, ICAP, Variation Theory, UDL, UbD) for
      content that's *not* a tutorial. Read the relevant one and
      mirror its checks against your draft before you commit: PRIMM
      coverage, Bloom mix in quizzes, misconception coverage in
      `option_feedback`, scaffolding fade, spaced practice across
      steps.

### YAML & content

- [ ] Design review steps (`design_review`) use `backend: none` (no files).
      `llm: true` mounts the Review assistant (download and Check my review).
      `agent-design-reviews.yml` sets `llm: false`: students see the word
      count and Show the expert answer, and the judge and coach stay so the
      assistant can be turned back on. Each has a `level`, a lecture-backed design
      question and a scenario (given at levels 1 and 2, written by the learner
      at levels 3 and 4). Level 4 can support approval or a request for
      evidence. Each needs a `key` within the length caps,
      `anchors`, `coach` ladders, a `lesson`, and render-checked
      diagrams. Levels never go down from one step to the next; run
      `scripts/tests/agent-design-reviews-content.test.js`.
- [ ] Optional local specification assistants use top-level `llm: true` only with a single `backend: pyodide`. Each participating step has `llm.file`, public `llm.interface`, starting `llm.specification`, and conceptual `llm.checks`. Keep hidden commands out of ordinary `tests`, prompts, and printed content. Verify manual checking, generation/apply, cancellation, and model deletion; see `docs/browser-llm.md`.


- [ ] `_data/tutorials/<slug>.yml` created with Title-Cased `title`,
      `description`, top-level `learning_objectives:` (4–8 Bloom-verb
      items), and an explicit `backend:`. (See §3.1 for the schema cheat
      sheet.)
- [ ] **Step titles are Title-Cased noun phrases / concept names** — not
      imperatives ("Add a remote"), gerunds ("Adding a remote"), or
      questions. Documented exceptions: `c.yml` (Chapter framing),
      `tdd.yml` (`Cycle N — RED/GREEN/REFACTOR:` prefix).
- [ ] **Every step has a `# Pedagogy:` YAML comment** immediately above
      its `- title:` line, naming the PRIMM phase or the named technique.
- [ ] **No pedagogy talk in student text.** Technique names, learning-research
      claims, and unsourced statistics stay out of instructions, hints, and
      quizzes (see "The rationale stays in the comment" in §1).
- [ ] **Every step's `instructions:` opens with the canonical block:**
      `### Why this matters` + a short paragraph (usually 1–2 sentences)
      motivating the transferable skill and its practical value,
      followed by `### 🎯 You will learn to` + 1–3 Bloom-verb bullets,
      *then* the rest of the step content. Documented exception: `c.yml`
      keeps `### Chapter N: <hook>` instead of `### Why this matters`,
      but still gets the 🎯 list.
- [ ] **Every motivation stands alone:** any scenario reference introduces its
      own minimal context and assumes no knowledge of the exercise. It explains
      why the skill matters, not what task to complete.
- [ ] Each step has `instructions:` (Markdown), zero or one `quiz:`
      block, and either `tests:` *or* a clear "exploratory step" callout.
- [ ] **Quiz `title:` is `"Step N — Knowledge Check"`** (1-indexed); quiz
      `min_score: 0.8`. No exceptions.
- [ ] **C++ tutorials use `backend: cpp`**, `language: cpp`, and an explicit
      `run_file` containing a C++17 program with `main`. Use files for setup
      and solutions, and complete C++ harnesses for automatic checks; do not
      author shell commands or rely on a C++ compiler in the v86 VM.
- [ ] **Shell pipeline tutorials use `backend: shell-pipeline`**, editor
      `files`, and an optional `shell_command` initial value per step (use `""`
      for an empty pipeline). The separate **Shell
      command** box runs against fresh copies of the current editor files;
      do not author `pipeline.sh`, `run_file`, or `setup_commands` for this
      backend. Use `solution.command` and declarative `tests[].shell_pipeline`
      fixtures. Check equivalent commands, changed inputs, boundary and empty
      cases, input preservation, Stop, per-step drafts, Reset, and live/print
      manual placement. Disclose unsupported operating-system commands (§4.6).
- [ ] **Compiler labs use `backend: compiler`** with three declared
      `compiler_files` paths, explicit AST projection, and `tests[].compiler`
      checks. Use different step directories to preserve drafts. Verify every
      expected AST alternative, lexical/syntax counterexamples, and resource-limit
      diagnostics; Run alone never awards completion credit. See §3.5.
- [ ] **TLA+ tutorials use `backend: tla`**, an explicit `.tla` `run_file`,
      an editable `.cfg` file, and `tla.config_file`. Keep lessons single-backend;
      use stable step keys and `reseed: true` for reused filenames. Validate
      starter and solution outcomes with official TLC, including PlusCal
      translation. Distinguish completed model checking, counterexamples,
      incomplete runs, and one chosen behavior. Never equate a successful
      model check with model adequacy or implementation correctness (§4.6).
- [ ] **Progression policy is deliberate.** Self-directed review may use
      `require_tests: false` and `require_quiz: false`; verify skipped checks
      stay unpassed, including after reload and in the instructions popout.
      Use `allow_skip_steps: true` when learners should also be able to jump
      directly to any numbered step; verify older saves keep that access.
- [ ] **Solutions live in `solution:`, not in `instructions:`.**
- [ ] **Hints are multi-layered** (≥3 layers for non-trivial tests),
      with `condition:` where useful, and **never reveal the literal
      solution**.
- [ ] **Tests cover all required behavior** *and* **only the required
      behavior** — see "Tests should be precise" above. Mentally run 3
      wrong solutions and 2 alternative correct solutions against each
      test.
- [ ] **Small checks expose partial progress.** Each assessed step reports
      meaningful criteria separately, with boundary coverage and useful names.
      Run a partial solution to verify that completed criteria pass while
      unfinished criteria fail; verify a focused correction updates the UI.
      Run the model and independent correct/incorrect alternatives in the
      actual backend, and keep the total check time practical.
- [ ] **In-tutorial quizzes**: recall + spaced + higher-Bloom only. Never
      introduce new content in a quiz. Re-quiz at least one earlier-step
      concept by step 5+.
- [ ] **`option_feedback` written for the wrong distractors** that name a
      real misconception (per the `quiz-format` skill). Skip feedback for
      distractors that are obviously wrong — fix or cut the distractor
      instead.
- [ ] Diagrams added where they earn their place; type & syntax chosen
      via the `diagrams` skill; pedagogy checked via `good-diagrams`.
- [ ] Inline object-reference labs use a prepared example key in an
      `instructions:` HTML marker (see §3.4). Verify forward/backward playback,
      future growth without premature content, bounded preparation and responsive
      stepping, source highlights matching the displayed state through loops/calls,
      errors and completion, edited-code tracing, cleanup on step changes, the
      instructions popout, and the print transcript. Lab exploration does not award exercise credit.
- [ ] **`backend: c4` tutorials** (see §4.6 "C4 model"):
      - every `tests[].c4` and `{c4: …}` hint condition is a valid spec §8
        predicate, and every `c4:` block uses only the documented keys;
      - each graded step has an unconditional orienting hint and conditional
        diagnosing hints per test, every conditional hint documented in
        `hint-claims.yml`; a test with one orienting hint by design (a guard,
        or a faded repeat) says why in a YAML comment beside it and is listed
        with that reason in `singleHintTests` of
        `scripts/tests/c4-tutorial-content.test.js`;
      - guard tests are marked `guard` in `expectations.md` and named by a
        `wrong-*` model;
      - at least two correct and several plausible wrong alternatives per
        graded step;
      - every step says what its checks cannot judge;
      - `node --test scripts/tests/c4-tutorial-content.test.js` passes.

### Page wiring (the page-pair convention)

Every real tutorial needs **two `.md` files** under `SEBook/`:

- [ ] `SEBook/<section>/<slug>-tutorial.md` — the live page:
      ```yaml
      ---
      layout: tutorial
      title: "<Tutorial title>"
      tutorial: <yaml-key>
      permalink: /SEBook/<section>/<slug>-tutorial
      ---
      ```
- [ ] `SEBook/<section>/<slug>-tutorial/print.md` — the **print view**
      (required — every real tutorial gets a print view so students can
      study offline / annotate on paper / submit a hard copy):
      ```yaml
      ---
      layout: print-tutorial
      title: "<Tutorial title> — Print View"
      tutorial: <yaml-key>
      permalink: /SEBook/<section>/<slug>-tutorial/print
      ---
      ```
- [ ] **Linked from the relevant SEBook chapter** (e.g. a design pattern
      chapter links its tutorial; a tools chapter links the tools).
- [ ] **Linked from the SE Gym** if the tutorial is a fundamental skill.
- [ ] If this is a **demo / lecture / playground / non-real tutorial**,
      add `exclude_from_index: true` near the top of the YAML so it
      doesn't appear on `/SEBook/tutorials`.

### `/SEBook/tutorials` index

The `/SEBook/tutorials` page is **auto-generated** by scanning
`_data/tutorials/*.yml` and joining each entry to the page that references
it via `tutorial:` front matter (`SEBook/tutorials.md`). You don't add or
remove entries by hand. Things to know:

- Adding `exclude_from_index: true` to a YAML hides that tutorial from the
  index. Use this for demos, lectures, playgrounds, backup files,
  instructor-only walkthroughs.
- Adding a new tutorial automatically lists it once both the YAML *and* a
  page with `layout: tutorial` + matching `tutorial:` key exist.
- Renaming a tutorial's `title` re-sorts it.
- A follow-up tutorial can be listed right after the tutorial it builds on:
  set `index_after: <parent key>` in the front matter of its
  `layout: tutorial` page (not in the YAML). Example:
  `SEBook/architecture/c4-interfaces-tutorial.md` sets `index_after: c4`.
  Several follow-ups of one parent sort by their own titles.

### Verification

- [ ] `bundle exec jekyll build` succeeds with no warnings about your
      new files.
- [ ] Open the live tutorial in a browser. Every step's tests pass for
      the intended solution and fail for at least one plausible wrong
      solution.
- [ ] For a required quiz, code-test success enables Next to open the check
      while the following numbered step stays locked; only passing the quiz
      unlocks that step. Check the same progression in detached instructions.
- [ ] Open the **print view** at `/SEBook/<section>/<slug>-tutorial/print`
      and confirm: instructions render, code blocks have syntax
      highlighting, quiz questions list options with correct ones marked,
      solutions are hidden by default (visible with `?instructor-mode=true`).
- [ ] **Accessibility (WCAG 2.2 AA)** — read
      `.agents/skills/wcag-aa-compliance/SKILL.md` and verify your
      tutorial against the criteria. New components, colored
      diagrams, focus rings, modal popouts — all in scope.
- [ ] **Light & dark mode** — read
      `.agents/skills/light-dark-mode/SKILL.md`. Toggle dark mode on the
      tutorial page and the print view; check every diagram and code
      block.
- [ ] **Storage inventory** — if you added a new persistence key (cookie,
      localStorage, IndexedDB), update `/cookies/` per the
      `cookie-storage-tracker` skill.
- [ ] **Tutorial-system tests** — if you added a new YAML field or
      changed runtime behavior, add or update a Playwright spec under
      `tests/`. Existing examples: `tests/python-tutorial.spec.js`,
      `tests/git-tutorial.spec.js`.
- [ ] **v86 learner path replayed** — the Playwright specs apply
      `solution:` commands, which often rebuild end states directly, so they
      never run the learner's instructed commands. Replay those against real
      Git, as `scripts/tests/git-advanced-tutorial-content.test.js` does:
      each step should fail a check before the learner acts, pass after the
      instructed commands, and hit only the conflicts the step announces.
- [ ] **Combined UML submissions** — for `uml_export_all: true`, decrypt one
      actual download and verify every declared step's diagram is included,
      including unsaved current edits, earlier drafts, and empty missing types.
      Unscoped playground drafts must never enter a tutorial submission.
- [ ] **Prolog query surfaces stay independent.** Run and Debug execute
      the step's `default_query`; free-form queries belong in the Terminal
      view. Check that interpreter drafts, history, and transcript survive
      ordinary Run/Test actions without changing the authored query.
- [ ] **Update this SKILL.md** if you added a new YAML field, new
      backend, new popout, new test runner, new quiz / hint mechanic, new
      autosave mode, new debugger capability, or any architectural change.

---

## 3. Tutorial YAML schema (cheat sheet)

The runtime code is `js/tutorial-code.js` (~11k lines, the unified runtime
across backends). The schema below reflects what that file (and the print
layout, and the popouts) actually consume. **Update this section when you
add a field.**

### 3.1 Top-level fields

**Optional local specification assistant:** `llm: true` enables the exchangeable browser model add-on for Python-only (`backend: pyodide`, no mixed step backends) tutorials. Ordinary tutorials load no inference runtime. Capabilities are checked before downloading; a student must activate Download/Load. Model data is separate from tutorial autosave. See `docs/browser-llm.md` for limits, storage, and verification.


```yaml
title: string                          # Required. Shown in navbar + index
description: string                    # Required. Shown on /SEBook/tutorials
                                       # and as <meta description>

# === Authoring metadata ===
learning_objectives: [string]          # Optional. Bloom-verb statements (Apply,
                                       # Analyze, Evaluate, Create — not "understand"
                                       # or "know about"). Currently authoring-time
                                       # metadata for self-audit; not yet rendered
                                       # to students. The runtime ignores this field.
                                       # Add at the top of each tutorial so authors
                                       # and reviewers can verify Bloom coverage.

# === Index / surface visibility ===
exclude_from_index: boolean            # If true, /SEBook/tutorials hides
                                       # this entry. Set on demos, lectures,
                                       # playgrounds, _backup / _old files,
                                       # and any non-student-facing tutorial.

# === Backend selection ===
backend: v86 | cpp | pyodide | webcontainer | react | prolog | haskell | smalltalk | compiler | shell-pipeline | tla | aadl | c4 | uml-editor | none | multiple
                                       # default: v86

# v86           — full Linux VM (shell, gcc, git, etc.). Most tutorials.
# cpp           — C++17 compiled locally by pinned YoWASP Clang in a module
#                 worker, then executed as WebAssembly through WASI. Uses the
#                 output panel and Run; no shell, VM, SharedArrayBuffer, or
#                 cross-origin isolation is required. Supports mixed cpp /
#                 pyodide tutorials. See §4.6 for limits and §4.8 for checks.
# pyodide       — Python in-browser, no shell; supports `debugger: true`.
# java          — Java 8 in a terminable browser JVM. Supports UML, grading,
#                 an editable test_file and debugger: true. See §4.6.
# shell-pipeline — Single-backend just-bash browser interpreter in a terminable
#                 Worker, with an in-memory filesystem. Run executes the step's
#                 separate command textarea against fresh current editor files.
#                 Text/file commands and shell composition, no Linux VM,
#                 network access, interactive terminal, or debugger. See §4.6.
# compiler      — Regex tokenizer + EBNF parser + declarative AST projection.
#                 Single-backend, disposable local Worker; all complete parse
#                 trees and distinct AST alternatives within explicit bounds.
#                 Reads the three compiler_files from Monaco, with no VM or
#                 execution of the parsed language. See §3.5.
# tla           — Official SANY parser, PlusCal translator, and TLC model
#                 checker through Java 11 in CheerpJ. Single-backend only.
#                 Standard editable .tla/.cfg files; run_file selects the
#                 module and tla.config_file selects the model configuration.
#                 Model checking, counterexamples, and chosen-behavior
#                 exploration have distinct meanings. See §4.6 and
#                 docs/tla-backend.md for runtime and resource boundaries.
# aadl          — Official OSATE validation, instantiation, and flow-latency
#                 analysis through Java 25 in CheerpJ 5 (Java 21 bytecode).
#                 Single-backend only.
#                 Ordinary editable .aadl files; aadl.root selects the fully
#                 qualified system implementation. Automatic validation after
#                 edits is distinct from explicit analysis and exercise checks.
#                 See §4.6 and docs/aadl/ for evidence and limitations.
# c4            — The C4 editor (ArchUMLC4Editor) as the visual surface of one
#                 ordinary YAML tutorial file (c4.file, default design.yml).
#                 Single-backend only; no Run, no output panel. Test My Work
#                 grades tests[].c4 predicates through ArchUMLC4.query. See
#                 §4.6 "C4 model" and the spec in
#                 docs/superpowers/specs/2026-11-08-c4-model-design.md §8, §11.
# webcontainer  — Node.js + npm + dev server (StackBlitz). Needs COOP/COEP.
# react         — React + Vite + live preview iframe + Playwright-compat.
# prolog        — Single-backend Tau Prolog 0.3.4 worker, locally pinned under
#                 js/vendor/tau-prolog/0.3.4/. Run executes default_query against
#                 the step's run_file; the separate Terminal view accepts
#                 free-form goals. Supports the course not/1 alias for \+/1.
# haskell       — Haskell in a hidden, sandboxed runtime frame through the
#                 repository's locally pinned MicroHs WebAssembly runtime.
#                 Uses the output panel rather than a shell, is single-backend
#                 only, and does not require cross-origin isolation.
# smalltalk     — Single-backend native Squeak image in a verified SqueakJS
#                 Worker. System Browser, multiline terminal and Run share one
#                 persistent Workspace. Run evaluates run_command in that image;
#                 it neither boots a new image nor reloads files. Drafts are
#                 excluded until native Accept succeeds. Restart session keeps
#                 accepted code and clears live objects/bindings.
#                 Every individual Boolean check gets a disposable fresh image
#                 loaded from one frozen accepted Program snapshot for its batch.
#                 Only Smalltalk true passes; strings/numbers/errors do not.
#                 Current legacy file saves restore as unaccepted file drafts;
#                 Browser method drafts are session-only until typed persistence
#                 lands. Do not treat a restored generic file draft as accepted.
# uml-editor    — ArchUML visual editor workspace for diagramming tutorials.
#                 The standard instruction panel renders on the left, the UML
#                 editor renders on the right, and `tests[].assertions`
#                 validate the ArchUML model for the current step's `uml_type`.
#                 Later steps automatically show rendered previews of earlier
#                 UML step drafts in the instruction panel (for example, a
#                 state-diagram step shows the class diagram, and a sequence
#                 step shows the class and state diagrams). The step footer
#                 includes a confirmed "Remove All Elements" action that clears
#                 the active step's diagram draft while leaving other diagram
#                 types saved.
# none          — No runtime: nothing boots, there is no Run, OUTPUT, or
#                 setup_commands (rejected). For steps that show authored
#                 diagrams or read-only files, such as design reviews
#                 (`design_review`). Single-backend only. `llm: true` mounts
#                 the local model add-on here too (review checks; Python
#                 specification exercises stay pyodide-only).
#                 `agent-design-reviews.yml` currently sets `llm: false`.
#
# multiple      — explicit marker for a mixed-backend tutorial. Every step
#                 must set `steps[].backend`.
#
# Mixed-backend tutorials may also set `steps[].backend` to override a normal
# tutorial-level default per step. Mixed mode supports `v86`, `cpp`, `pyodide`,
# `react`, `webcontainer`, and `browser` steps, with `browser` serving as the
# in-page Node fallback if WebContainers cannot boot. Keep `haskell`,
# `uml-editor`, `shell-pipeline`, `tla`, `aadl`, `c4`, SQL, Prolog, Java, and debugger tutorials single-backend until
# the runtime explicitly supports those combinations.
# Mixed tutorials with multiple worker backends (such as cpp and pyodide)
# replace the active worker lazily when switching languages, restoring the
# source files mirrored by the host. They do not prewarm the other worker
# backend or keep both language runtimes alive concurrently.
#
# v86 IN MIXED MODE. A mixed tutorial containing at least one `v86` step gets
# a third runtime panel — the xterm terminal — alongside the output and
# preview panels, and `_updateRuntimePanelVisibility` shows exactly one of the
# three per step. The flag driving this is `TutorialCode._mixedNeedsTerminal`
# (set in the constructor when a `v86` step is declared); `config.useTerminal`
# stays FALSE in mixed mode because it selects the single-backend layout
# branches. Consequences for authors:
#   - Supply the VM's setup through `setup_commands_by_backend.v86`, not
#     top-level `setup_commands` (which mixed mode empties). `_initV86` threads
#     that list into `_setupFilesystem`.
#   - v86 steps have NO Run button — the terminal replaces the output panel.
#     Ctrl/Cmd+Enter syncs the buffer to the VM instead of executing.
#   - v86 is deliberately excluded from `_prewarmNextBackend`. Prewarming
#     leaves `config.backend` on the visible backend, which would make the
#     boot path skip its setup batch and flash a loading overlay over an
#     active step, so the first v86 step pays the full boot cost.
#   - `libv86.js` is preloaded by `_loadDependencies` only for single-backend
#     v86 tutorials; `_initV86` lazy-loads it when `window.V86` is absent.
#   - The VM has no C++ compiler: `/usr/bin/gcc` is a wrapper around TinyCC
#     (C only). Use `backend: cpp` for runnable C++ steps; the CS131 refresher
#     alternates cpp and pyodide and no longer needs a VM terminal. Do not
#     present grep/awk source patterns as evidence of C++ behavior.

# === Common feature flags ===
uml_export_all: boolean                # uml-editor only; default false. Replace
                                       # Export UML with Export All UML, bundling
                                       # the distinct steps[].uml_type drafts in
                                       # one <tutorial-id>.uml download. See §4.5.
instructions_footer_include: string   # Optional trusted filename under _includes/.
                                       # Appended after every step's rendered
                                       # instructions by tutorial-step-instructions.html.
                                       # Shared by live and print views; detached
                                       # instructions receive the same rendered HTML.
                                       # Omit for no footer. Use a native details/summary
                                       # include for a collapsed optional reference.
require_tests: boolean                 # If true, student must pass each step's
                                       # tests to advance. Default false.
                                       # NOTE: only steps that actually declare
                                       # `tests:` are gated. A step with no
                                       # `tests:` block is treated as ungated
                                       # — Next is enabled immediately (a quiz,
                                       # if present, opens via clicking Next).
                                       # This makes purely-quiz / summary /
                                       # reflection steps work inside an
                                       # otherwise test-gated tutorial.
require_quiz: boolean                  # Default true. Set false to keep quizzes
                                       # as optional diagnostic practice. They
                                       # still open on Next, with Skip Knowledge
                                       # Check available immediately and Continue
                                       # available after any score. Only scores
                                       # meeting min_score record quizPassed.
                                       # Pair with require_tests: false for
                                       # completely optional checks. Applies to
                                       # TutorialCode backends and the shared
                                       # instructions popout. Print views label
                                       # min_score as an optional practice target.
allow_skip_steps: boolean              # Default false. TutorialCode only: make
                                       # every numbered step selectable from the
                                       # start, including in instruction popouts
                                       # and after restoring older saved progress.
                                       # Does not mark tests or quizzes passed.
                                       # Pair with require_tests: false and
                                       # require_quiz: false for optional practice
                                       # through both numbered steps and Next.
                                       # When required, passing code tests enables
                                       # Next to open the quiz, but the following
                                       # numbered step stays locked until the
                                       # quiz is passed. The same distinction
                                       # applies to instructions popouts.
font_size: integer                     # Optional Monaco/editor font size in px.
                                       # Defaults to 16 so code, terminal input,
                                       # and editor popouts meet the site's
                                       # paragraph-size readability baseline.
cooldown_seconds: integer              # Optional, default 0 (disabled). When
                                       # > 0, every "Test My Work" run starts
                                       # a per-step cooldown of this many
                                       # seconds. While the cooldown is active
                                       # the visible Test button is replaced
                                       # by a disabled timer-icon countdown
                                       # ("⏱ Test My Work (4:32)") and a
                                       # secondary "I'm sure" button that
                                       # re-runs the tests SILENTLY — no
                                       # results panel, no announcer message,
                                       # no TutorChat callback — but a passing
                                       # silent run still unlocks the next
                                       # step. Persisted across reloads via
                                       # localStorage `tutorial-cooldown-<id>`
                                       # (a `{stepIndex: endsAt}` JSON map),
                                       # so refreshing can't bypass the wait.
                                       # Works on every backend (v86, cpp, pyodide,
                                       # webcontainer, react, browser, sql,
                                       # prolog, java, haskell, uml-editor) plus
                                       # the instructions popout. Implementation:
                                       # _buildTestButtonHTML / _runTests /
                                       # _renderTestResults in
                                       # js/tutorial-code.js + the matching
                                       # methods in js/tutorial-uml-editor.js.
                                       # Use to slow down test-spamming on
                                       # homework-style tutorials where
                                       # thinking before retesting is the
                                       # learning goal (e.g. UML modeling,
                                       # design exercises).
linter: boolean | "pyflakes"           # Live diagnostics in Monaco gutter.
debugger: boolean                      # Debugger for pyodide, browser/webcontainer,
                                       # prolog, and haskell (single-backend).
debugger_options: { ... }              # Per-tutorial debugger config
                                       # (snapshot caps, breakpoint behavior).
uml_diagram: boolean                   # Live UML class+sequence diagram pane.
uml_position: left | right | below | bottom-left | bottom-right
uml_class_layout: compact | portrait | landscape  # Default compact: inferred class
                                       # diagrams are laid out for the UML
                                       # pane's size. Inferred sequence
                                       # diagrams are always compact.
uml_default_view: boolean              # Show UML by default (vs. editor).
uml_default_type: class | sequence
git_graph: /path/to/repo               # Path enabling visual commit graph.
git_gutter: boolean                    # +/-/~ markers in Monaco gutter
                                       # vs. HEAD. Requires git_graph.
git_setup: [string]                    # Git init commands (per-tutorial).
make_dag: /path/to/dir | step_dir      # v86 only. Live SVG pane that visualises
                                       # the dependency graph `make -n` would
                                       # walk for the Makefile in <dir>. Use the
                                       # literal value `step_dir` to make the
                                       # graph follow each step's `step_dir`,
                                       # which is useful when every tutorial
                                       # step runs in an isolated project dir.
                                       # Refreshes on Makefile save and after
                                       # every shell command (~80ms debounce).
                                       # Renders:
                                       #   - solid arrow target → prerequisite
                                       #   - dashed arrow for order-only (`|`)
                                       #     prerequisites
                                       #   - red left stripe + pulsing glyph
                                       #     on stale targets (= what
                                       #     `make -n` would rebuild)
                                       #   - dashed border + amber glyph on
                                       #     `.PHONY` targets
                                       #   - flat italic text for source files
                                       # A view toggle (Editor / Make DAG)
                                       # appears top-right of the workspace.
                                       # Click any node to jump to its rule
                                       # in the Makefile.
                                       #
                                       # Per-step `view: make_dag` defaults the
                                       # workspace to the DAG when that step
                                       # opens. Authors typically set it on the
                                       # synthesis / incremental-build steps
                                       # where the graph is most pedagogical.
                                       #
                                       # Implementation: js/make-graph.js
                                       # (parser + renderer) and the
                                       # `_refreshMakeDag` /
                                       # `_renderMakeDagFromText` /
                                       # `_maybeAutoRefreshMakeDag` methods on
                                       # TutorialCode. The dump command
                                       # captures `make -pn`'s "# Files" stanza
                                       # plus PHONY declarations and source
                                       # mtimes into the active directory's
                                       # .makedag_state file.
make_dag_options: { ... }              # Reserved for future per-tutorial
                                       # configuration (e.g. hide_targets_matching
                                       # regex, custom layout direction). The
                                       # MVP uses sensible defaults for all
                                       # styling decisions.
editor_split: boolean                  # Two-pane: tests left, code right.
output_height: "40%" | "320px"         # Override output panel height.
output_position: bottom-left           # Move output below instructions.
run: false                             # Default true. Read-only code tutorials
                                       # (e.g. uml-design-questions): no Run
                                       # button, no OUTPUT panel (the editor and
                                       # any Diagram pane get the height), and
                                       # no Ctrl/Cmd+Enter; _runCurrentFile is a
                                       # no-op. Only the standard Output panel
                                       # goes; terminal, preview, tabbed, and
                                       # git-terminal panels ignore it. Steps
                                       # must not set run_file or ask for Run:
                                       # show a script's output in the step
                                       # text instead. Steps gate on diagram
                                       # challenges or quizzes, not tests.
instructions_width: narrow             # Optional. Start the instructions column
                                       # at max(32%, 26em) instead of 50%
                                       # (.tvm-instructions-panel--narrow in
                                       # css/tutorial.css), side by side only;
                                       # stacked panels (<= 900px) ignore it.
                                       # A width the learner drags to wins.
run_label: string                      # Override Run button label
                                       # (e.g. "Test" for Playwright).

# === Multi-folder projects (TutorialCode backends) ===
shared_files: [file specs]             # Same objects as steps[].files. Every
                                       # step WITHOUT a `files` key uses this
                                       # one array (the page JSON holds the
                                       # codebase once); `files: []` still
                                       # means no files. The print view uses
                                       # it too; pair with
                                       # print_unchanged_files: false so the
                                       # codebase prints once, in the first
                                       # step that shows it, and each later
                                       # such step prints one line ("All N
                                       # starter files are unchanged from
                                       # step K.").
file_tree: boolean                     # Default false. Files sidebar left of
                                       # the editor (a native disclosure above
                                       # it at <=900px) with a WAI-ARIA tree of
                                       # the step's files. Top-level folders
                                       # start expanded; the active file's
                                       # folders expand. The tab strip then
                                       # lists only opened files (+ open_file)
                                       # with close buttons; every step file
                                       # keeps its Monaco model and draft.
                                       # Expansion state is page-session only.
                                       # Default width clamp(11em, 36%, 18em):
                                       # two-level names such as
                                       # scenarios/slow_group_checkout.py fit
                                       # at 1440px; longer ones wrap after an
                                       # underscore (<wbr>), not mid-word.
project_search: boolean                # Default false. "Search files" panel in
                                       # the same sidebar and Ctrl/Cmd+Shift+F
                                       # inside the tutorial: match case, whole
                                       # word, regex; searches current editor
                                       # contents of every step file (TOML,
                                       # Markdown included); at most 500
                                       # results; results open the file at the
                                       # line through revealSource().
# Monaco 0.44 has no TOML grammar: give .toml files `language: ini` and
# `print_language: toml`.

# === Opt-in Pyodide run options (TutorialCode options, not YAML) ===
# Set only by the generated Architecture Studio tutorial
# (js/architecture-studio/code-run-tutorial.mjs + run-page.mjs). Without
# them every Pyodide tutorial runs exactly as before; each has a test of
# both paths in scripts/tests/tutorial-pyodide-run-options.test.js.
#   syncFilesOnRun: true     Run writes every editor file to the worker
#                            before it runs, not only run_file (other
#                            edits otherwise arrive 800 ms after the
#                            last keystroke).
#   testDetails: true        Each check is sent with captureErrors; a
#                            failed row shows the last line of its error,
#                            "AssertionError: " removed (§4.8).
#   interruptibleRuns: true  On worker ready, a one-byte SharedArrayBuffer
#                            is shared (pyodide.setInterruptBuffer; needs
#                            cross-origin isolation). Stop during a Run
#                            sets it to 2 (KeyboardInterrupt); if the run
#                            ends within 2 s the worker is kept and
#                            "Execution stopped." follows its traceback,
#                            otherwise the usual terminate-and-restart.
#                            Stop while files sync, or during checks,
#                            restarts as before. A KeyboardInterrupt that
#                            leaves the run's top level escapes Pyodide's
#                            browser loop as a worker error (the runtime
#                            then restarts the worker), so the program
#                            should turn it into an ordinary error, as
#                            studio_platform.py's `Stopped` does.
#   onRunComplete: fn        Called after each Pyodide Run with
#                            { exitCode, readFile(name) → text | null }
#                            (reads /tutorial/<name> through the worker).

# === Setup / lifecycle hooks ===
setup_commands: [string]               # Run once at tutorial load for
                                       # single-backend tutorials only.
                                       # bash for v86, Python for pyodide,
                                       # serialized `sh` for WebContainer.
                                       # Readiness waits for every command;
                                       # timeout or nonzero exit rejects setup.
                                       # Unsupported by the cpp and haskell backends;
                                       # put required definitions in files.
setup_commands_by_backend:             # Mixed-backend tutorials only.
  pyodide: [string]                    # Run once when that backend first
  react: [string]                      # initializes. Usually empty for React.
  webcontainer: [string]               # Awaited, serialized shell commands in
                                       # the WebContainer. A failure rejects
                                       # backend readiness instead of silently
                                       # continuing in the browser fallback.
  browser: [string]                    # Reserved for browser fallback setup.
post_fileload_setup: [string]          # Run after files are synced.
user_command_listener: string | null   # JS callback name for command events
                                       # (used by git-playground).

# === Autosave / progress / reset ===
autosave_type: files | commands-and-files | none | false    # default: files
reset_type:    files | commands                       # default: files
progress_version: integer | null                     # opt-in stable lesson identity
legacy_step_keys: [string]                           # original unversioned lesson order
# Versioned progress requires a unique, stable `key` on EVERY step. Keep keys
# when editing titles or moving lessons; do not reuse a removed lesson's key.
# autosave: what is persisted to localStorage between visits.
#   files                 — current contents of every editor.
#   commands-and-files    — also replay saved solution commands on restore.
#   none / false          — no persistence. (Demos / lectures.)
# reset:    what "Reset Step" replays.
#   files                 — restore step's starter files only.
#   commands              — also replay setup_commands + prior solution
#                           commands to restore VM state.
# C++ tutorials use file autosave/reset; they do not replay shell commands.

# === Test runner (per backend) ===
pytest: boolean                        # Treat test_*.py as a pytest suite
                                       # (pyodide only).
playwright:                            # React tutorials only.
  enabled: boolean
  test_files: [string]                 # Globs for test specs.
  app_files: [string]                  # Files included in the preview.
  timeout: number                      # ms.
  reset_between_tests: boolean

# === Mode flags ===
instructor_mode: boolean               # Always show solutions, hints,
                                       # answers. Set on lecture configs.
disable_quiz: boolean                  # Skip all quizzes (lectures).

# === Print view ===
print_unchanged_files: boolean         # Default true. false prints a one-line
                                       # note instead of a starter file whose
                                       # content equals the previous step's
                                       # file at the same path. Use it when
                                       # every lesson reseeds a whole repository.
                                       # Steps on `shared_files` get one note
                                       # for the whole codebase, not one per
                                       # file (scripts/tests/
                                       # tutorial-print-shared-files.test.js).
```

### 3.2 Step fields (`steps:` is a list)

A participating Python step may set:

```yaml
llm:
  file: solution.py
  interface: "Define the public function signature and input domain."
  specification: "The student's editable starting prose."
  checks:
    - category: ordering
      command: "assert subject['function_name'](...) == ..."
```

`file` must name a Python file in the step. Without `mode`, generated Python can be previewed and applied to that editable file, and Check Python checks its current contents without a model. Set `mode: specification` for prose-only exercises: `file` identifies the supplied original for stale-work detection; Test my work generates and checks a candidate without applying it, with a 1,024-token implementation allowance in both generation workflows. The editable specification and action appear before the instructions. After complete generation, an optional **View generated Python** disclosure shows the exact checked candidate in a keyboard-focusable, read-only, syntax-highlighted region. Reuse `ObjectReferenceCode.highlight` for inert text-node rendering and provide light/dark token colors in the component stylesheet. Clear the preview on edits, cancellation, navigation, and a new check so it never represents an older draft. Never expose hidden checks in this view. Reuse an optional `llm.draft_id` across related steps to share one page-session draft; omit it for separate per-step drafts. Use a different ID for a helper contract. Enable the exercise on initial reading steps when students should start their draft there. This action requires a downloaded model. The original and hidden tests never reach the model. Only submitted prose and the public interface are sent. Use source-backed conceptual feedback, distinguish model errors from specification errors, and never require students to repair generated Python or pass model checks to continue. `interface` is public (maximum 600 characters); `specification` is session-only, editable up to 1,200 characters. Check commands execute with `subject` containing a fresh execution of the current file or, in specification mode, the private candidate. At most 20 check groups are accepted. Categories are `ordering`, `duplicates`, `boundaries`, `input-contract`, `output-contract`, or `mutation`; describe a concept, never a concrete hidden case. The adapter returns only categories plus `checked`/`syntax`/`runtime`/`unavailable` status. Checks do not award ordinary tutorial test credit. The print view includes public specification/interface only. Hidden means absent from normal UI/feedback, not secret from developer tools. Manual Check Python needs no model download; Test my work needs a downloaded model.


```yaml
steps:
  - title: string                            # Required. Shown in nav.
                                             # Inline Markdown is supported
                                             # in the visible heading for code
                                             # spans/emphasis; keep the plain
                                             # text descriptive for nav labels.
    estimated_minutes: 12                    # Optional. The step bar shows
                                             # "<title> · about 12 minutes"
                                             # under the step buttons. Count
                                             # the whole step: reading, work,
                                             # and its checks.
    backend: v86 | cpp | pyodide | react | webcontainer | browser
                                             # Optional per-step backend
                                             # override. Inherits the
                                             # tutorial-level backend when
                                             # omitted. Mixed tutorials use
                                             # this for author-controlled
                                             # backend changes; students do
                                             # not choose the backend at
                                             # runtime.
    max-time: number                         # Optional timed-practice limit
                                             # in minutes for this step,
                                             # including its knowledge-check
                                             # quiz. Supports decimals for
                                             # demos/tests, but real tutorials
                                             # should use humane whole-minute
                                             # values. Runtime controls let
                                             # learners add time while keeping
                                             # the countdown visible.
    lockout-time: number                     # Optional timed-practice
                                             # lockout duration in minutes
                                             # after the countdown reaches 0.
                                             # Default: 60.
    instructions: |                          # Required. Markdown.
      Multi-paragraph step instructions.
      Code blocks Rouge-highlighted.

    files:                                   # Starter files for this step.
      - path: string                         # e.g. "/tutorial/main.py"
        content: |
          # File content
        language: python                     # Monaco language id.
        smalltalk_format: filein | doit       # Smalltalk only. Default: filein.
                                             # Omitted language + .st infers
                                             # Smalltalk; explicit other languages
                                             # are resources and never execute.
        pane: editor | tests | preview       # Which Monaco pane to load
                                             # the file into. default: editor.
        print_language: python               # Override syntax highlight in
                                             # the print view.
        persistent: true                     # Keep current editor content when
                                             # Reset Step reloads starter files.
                                             # Useful for design notes shared
                                             # with a later coding exercise.
        reseed: true                         # Give this step its own version of
                                             # the file. First entry uses this
                                             # starter; revisits restore the
                                             # learner's draft for this step.
                                             # Same-named files without reseed
                                             # keep shared cross-step edits
                                             # (e.g. an evolving TDD program).
                                             # Reset Step explicitly restores
                                             # the current step's starter.
        readonly: true                       # Monaco read-only (also in popouts)
                                             # with "This file is read-only in
                                             # this tutorial." Run and tests still
                                             # use the file; popout edits and any
                                             # refactoring that would touch it are
                                             # refused. Keeps evidence line
                                             # numbers stable.
    readonly: true                           # Step level: every file of this step
                                             # is read-only. Derived per step by
                                             # TutorialCode._isReadOnlyFile(path).

    diagram_challenge:                       # Optional design question answered
                                             # from the code, then with an authored
                                             # agent diagram. See "Diagram
                                             # challenges" below this block.
      mode: code-first                       # code-first (default) | plan-first |
                                             # diagram-first: the reply, its diagram,
                                             # and the questions from the start; no
                                             # attempt from the code, no lock-in
                                             # (`attempt`, `budget_minutes`, and
                                             # `predict_view` do not apply).
      budget_minutes: 7                      # Soft nudge in Part A; never a limit.
      min_score: 0.8                         # Default 0.8; see §4.8.
      predict_view: false                    # code-first: Part A also asks which
                                             # view to request (class, component,
                                             # sequence); the expert's view is the
                                             # first reply diagram's `type`.
      attempt:                               # Part A requirements, each optional:
        hypothesis: true                     #   a sentence before choices appear
        evidence_pins: 1                     #   "Pin this line" locations needed
        view_wish: true                      #   a sentence: what should a view show?
      questions:                             # Quiz subset: single | multiple only
        - id: receivers                      # (no Parsons). `id` is required and
          type: multiple                     # unique across the whole challenge.
          diagram: events                    # Optional: the reply diagram that
                                             # answers it. Part B shows "Open its
                                             # view: Q1 · <label>" and the pane
                                             # labels that diagram "Q1 · …".
          question: "Markdown"
          options: ["Markdown", "..."]       # Authored order; never shuffled.
          correct_indices: [2, 3]            # single: correct_index
          option_feedback: {0: "..."}        # Sparse, as in quizzes (quiz-format).
          explanation: "..."
      plan:                                  # plan-first only, one per question:
        - for: receivers                     #   the question id it plans for; the
                                             #   card shows that question's whole
                                             #   stem and asks which view to request
          options: ["A component diagram of ...", "No diagram: read ..."]
          correct_index: 0
      reply:
        contrast:                            # Optional poorly fitting view, shown
          request: "..."                     # and answered (one final check)
          diagram: {id, type, label, source} # before the main reply appears.
          question: {id, type: single, question, options, correct_index}
        request: "..."                       # "You asked:" (Markdown)
        summary: "..."
        diagrams:                            # ArchUML sources; tabs when several.
          - {id: events, type: component, label: "Order events", source: "...",
             links: [{text: "Notifications", path: services/notifications/consumers.py, line: 25}]}
                                             # Optional code links: a label whose text
                                             # equals `text` is underlined; a click
                                             # (or its button in "Code links") opens
                                             # path:line. Also on contrast.diagram.
                                             # `type` is class | component | sequence.
                                             # A package diagram (a module view) is
                                             # `type: class` with `package Name` nodes;
                                             # its text alternative then begins "UML
                                             # package diagram" (js/uml-auto-describe.js).
        evidence:                            # Buttons opening the file at the line.
          - {text: "Markdown", ref: "deploy/broker.toml:31"}
        files_read: [deploy/broker.toml]
        left_out: "..."
        label: "Prepared in advance by an AI coding agent ..."
      follow_up: [questions]                 # New questions, timed separately.
      evidence_check:                        # Optional, graded, after follow_up:
        graded: false                        #   practice: asked, not scored, and
                                             #   not needed to leave the stage. Use
                                             #   it where the code is optional
                                             #   (diagram-first steps).
        claim_question: {...}                #   capstone only
        prompt: "..."                        #   what to check in the code
        question: {...}
      debrief:
        hidden_by: "..."                     # Also the results card's last column.
        find_in_code: "..."
        view_shows: "..."
        consolidation_prompt: "..."          # A required sentence before Finish.
        mechanism_question: {...}            # Graded single choice.

    design_review:                           # Optional review of an AI agent's
                                             # design. See "Design reviews" below.
      level: 2                               # Authoring metadata, 1 to 4: how much
                                             # support the step gives (see "Design
                                             # reviews"). The widget ignores it; the
                                             # content test enforces the ladder.
      min_words: 25                          # Own words before Compare (default 20);
                                             # intact starters do not count. Size it
                                             # for the shortest invited response.
      request: "..."                         # Markdown: the prompt to the agent.
      story: "..."                           # Markdown user story (L01 format).
      acceptance_criteria: ["Given …, when …, then …"]
      reply: "..."                           # Markdown: the agent's own summary.
      given: "..."                           # Markdown: the scenario to trace. At
                                             # levels 3 and 4 it starts "**You write
                                             # it.**" (or holds "**You write the
                                             # scenario:**") and gives no scenario.
      task: "..."                            # Optional Markdown prompt above the
                                             # comment box (default: find the flaw,
                                             # trace the Given, propose a fix).
      scaffold: "..."                        # Text prefilled into an empty comment:
                                             # the headings of the parts the task
                                             # asks for, one per line ("Flaw:",
                                             # "What goes wrong:", "Fix:"), which
                                             # the check sorts the comment by. Only
                                             # level 1 may supply sentence starters.
      previous_scaffold: "..."               # Former scaffold with a supplied answer.
                                             # Keep its labels and student additions
                                             # when checking restored drafts.
      diagrams: [{id, type, label, source}]  # The agent's ArchUML diagrams; tabs.
      key:                                   # The answer key. Model comparisons use plain text.
                                             # One plain statement each: one cause,
                                             # one outcome, one change. The model
                                             # compares the learner's sentences
                                             # with it directly.
        flaw: "..."                          # Each ≤ 320 characters.
        consequence: "..."
        fix: "..."
        accept_flaws: ["..."]                # Optional complete, equivalent diagnoses.
                                             # See the comparison rules below.
        accept_fixes: ["..."]                # Optional; joined with "; " ≤ 220 chars.
        evidence:                            # Optional, one entry per authored criterion.
          flaw:
            required: [["pattern", "alternative"]]  # Every group needs a match.
            contrary: ["opposing claim"]     # A recognizable incompatible assertion.
                                             # consequence and fix have the same shape.
      anchors: [{label, pattern}]            # Diagram evidence the coach can ask for.
      part_labels:                           # Optional visible names by criterion.
        flaw: "Concept"
        consequence: "Scenario"
        fix: "Decision"
      self_check:                            # Optional post-comparison checklist.
        flaw: "linked the choice to a diagram element"
        consequence: "compared the measurements with both deadlines"
        fix: "identified a requirement that would change my decision"
      coach:                                 # Guidance for the local assistant.
        flaw: ["orient", "diagnose", "scaffold"]  # One rung per review attempt.
        consequence: [...]
        fix: [...]
      wrong_claims: [{patterns: [regex], note}]  # Shown while the flaw is unmet.
      lesson:                                # Shown after Compare (Markdown).
        principle: "..."                     # "Lesson learned: <principle>"
        definition: "..."
        ask: "**Ask:** ..."
        flaw: "..."
        fix: "..."
        more: "..."                          # Optional.
      annotated: {label, type, source}       # Optional diagram with callouts,
      fixed: {label, type, source}           # and the corrected design; both
                                             # become tabs after Compare.

    # Smalltalk uses api.normalizeProgram in js/smalltalk/fresh-runner.js.
    # Ordered files load with run_file last once when a live/fresh image starts;
    # run_command is then evaluated in the persistent live image by Run. Missing
    # run_command reports successful loading. Keep runner/check selector names
    # stable across refactors. TutorialAdapter composes Workspace + FreshRunner;
    # TutorialAdapter.getWorkspace() exposes the accepted Program/draft owner.
    # run({acceptDrafts,signal}) evaluates in that Workspace; Accept and Run
    # rejects stale drafts before accepting, chains native commit revisions,
    # and never executes the entry after a failed acceptance. Earlier successful
    # draft commits remain accepted if a later draft fails. runTests forwards
    # its signal to independently owned fresh leases and reports batch revision.
    # onProgress({phase,index,total,result?}) reports zero-based running/complete
    # check progress. Result rows contain passed, error and a display-only value
    # (text/className/optional booleanValue), never a disposed image's handle.
    # Only native Boolean true passes. Visible feedback distinguishes false,
    # non-Boolean answers, native errors, cancellation and stale accepted code.
    # Author checks directly in tests[].command, outside editable source helpers;
    # describe every required behavior, including return identity when tested.
    # Stop recovery failures remain visible and block reuse until a successful
    # Workspace recovered event (including terminal Restart) repairs the gate.
    # A recovered event cannot dismiss a still-pending later recovery attempt.
    # TutorialCode also announces recovery errors through a scoped alert region.
    # Successful Reset/Apply Solution clears current-step drafts after accepted
    # replacement; failed replacement and ordinary Restart preserve drafts.
    # progress.js encodes accepted Program and Draft[] separately under the
    # existing progress record's smalltalk_workspace:{version:1,steps:{[stepKey]:
    # {program,drafts}}}. Both full and targeted saves use native snapshots,
    # preserving generated definitions/removals instead of declared-file filters.
    # Restore decodes accepted source/drafts before Workspace/view creation.
    # Legacy declared-file overrides become drafts, never accepted code.
    # Legacy keys use the same workspace-path normalizer (including /tutorial/).
    # Alias choice prefers the exact canonical key, then stable code-unit order.
    # Conflicting source stays in the original files record for export; warnings
    # recur while unresolved aliases remain. Transient migratedLegacyFiles is
    # held only by the adapter's step map and excluded from encoded progress;
    # a successful save removes only original keys with matching migrated text.
    # Explicit deleteSavedProgress clears remembered steps before current reset.
    # Disabling Auto-save with No keeps both disk and live/session work.
    # Unvisited malformed/future records retain source-only data plus optional
    # invalid:string quarantine reason; decode warns and loads the starter,
    # retaining valid drafts. A new version1 envelope cannot promote quarantine.
    # No live images/objects/bindings/handles/checkpoints/undo history are saved.
    # Existing Auto-save preference, quota status, deletion and whole-record
    # SE Gym transfer apply; there is no second persistence key/cache.
    # TutorialCode mounts Browser/Inspector views around the adapter's Workspace.
    # Its dynamic loader loads source-views.js before browser.js; Browser owns
    # the composed raw source, draft and accepted-change presentation module.
    # FreshRunner.create({host}) shares the adapter's RuntimeHost;
    # dispose aborts only its own withFreshSession leases. Without host, create
    # acquires/owns verified assets and dispose owns host cleanup. All fresh work
    # uses exclusive host.withFreshSession, never host.stop('fresh').
    run_command: string                      # Optional Smalltalk entry expression.
    shell_command: string                    # shell-pipeline only: initial text;
                                             # omit or use "" to start empty
                                             # for its separate Shell command
                                             # textarea; may contain pipelines
                                             # and multiple shell statements.
                                             # Run reads this editable command,
                                             # not run_file or the active file.
    smalltalk_target:                         # Optional initial target and Lesson code destination.
      kind: class                            # EntityRef, passed to Browser.navigate.
      className: SEBookCounter
      side: instance                         # instance | class
    open_file: string                        # Which file to focus on load.
    run_file: string                         # Which file the toolbar Run button
                                             # executes. In Pyodide tutorials
                                             # with top-level `pytest: true`, a
                                             # pytest-named file (`test_*.py` or
                                             # `*_test.py`) is run through
                                             # `pytest.main([path, "-v"])` and
                                             # the toolbar label changes to
                                             # "Test".
                                             # In C++ tutorials, Run compiles
                                             # this translation unit as C++17
                                             # and executes its main function
                                             # on every run. Current workspace
                                             # files are available as includes
                                             # under /tutorial. Use an explicit
                                             # workspace-relative entry, e.g.
                                             # main.cpp; opening another file
                                             # does not change the Run target.
                                             # In Haskell tutorials, Run syncs
                                             # every workspace file, derives the
                                             # module name from `run_file` (or
                                             # the active `.hs` file), imports
                                             # that module, and invokes `:main`.
                                             # Prefer the conventional
                                             # `Main.hs` / `Main` entry point.
    run_files: [string]                      # Pyodide + `pytest: true` only:
                                             # run all listed pytest files from
                                             # the toolbar Test button. Use this
                                             # when a step intentionally gives
                                             # students multiple test files to
                                             # read/run together. Keep
                                             # `run_file` as the primary debug
                                             # target if the tutorial debugger is
                                             # enabled; `run_files` only changes
                                             # the toolbar pytest run.
    view: editor | git_graph | uml_diagram | make_dag # Override default pane visible.
                                             # `make_dag` requires a top-level
                                             # `make_dag:` config; opens the
                                             # live Make dependency graph.
    run_file: string                         # Which file the ▶ Run button
                                             # executes. Defaults to the active
                                             # editor file. For multi-file
                                             # steps (e.g. webcontainer Node
                                             # projects with a separate test
                                             # file) set this to the entry
                                             # point — e.g. `main.js`.
    test_file: string                        # webcontainer (with browser-
                                             # sandbox fallback) only. When
                                             # set, an inline `✓ Test` button
                                             # appears next to `▶ Run` in the
                                             # output panel. Clicking it
                                             # spawns `node <test_file>` and
                                             # streams stdout/stderr to the
                                             # same output panel as the Run
                                             # button. The argv input is
                                             # ignored during test runs.
                                             # Useful for lectures with a
                                             # driver + test pair, e.g.
                                             # `run_file: main.js` +
                                             # `test_file: __tests__/foo_test.js`.
                                             # Independent of the gate-style
                                             # ✓ Test My Work button (which
                                             # uses the `tests:` block) — set
                                             # only one to avoid two test
                                             # buttons on screen.
    has_args: boolean                        # pyodide / webcontainer
                                             # only. Show a command-line argv
                                             # field next to the Run button.
                                             # Pyodide passes it as `sys.argv`,
                                             # webcontainer appends it to the
                                             # `node <run_file>` invocation as
                                             # `process.argv.slice(2)`.
    tla:                                     # tla backend only; optional at root
      config_file: Model.cfg                 # and step. Step config overrides
                                             # root. run_file selects the .tla
                                             # entry. Both files use ordinary
                                             # files/autosave/solution handling.
    aadl:                                    # aadl backend only; optional at root
      root: Rover_Budget::Loop.budget         # and step. Step overrides tutorial.
                                             # Complete workspace is submitted;
                                             # run_file is not the analysis root.
    c4:                                      # c4 backend only; optional at root
      file: design.yml                       # and step. The step's c4 merges over
      view: containers of registration       # the tutorial's key by key; scaffolds
      profile: novice                        # and checks merge by sub-key. Keys:
      scaffolds: {sentenceFrames: false}     # file, view, profile, scaffolds,
      checks: {display: on-request}          # checks, locked_fields, reveal,
      locked_fields: [requirements]          # read_only. Scaffold and check keys
      reveal: on-request                     # are the editor's camelCase option
      read_only: false                       # keys; any unknown key stops the
                                             # tutorial with an author error.
    default_query: string                    # prolog only. Authored goal used by
                                             # Run and Debug, independent of the
                                             # Terminal prompt and history.
                                             # Write a goal without the ?- prompt;
                                             # its final period is optional.
                                             # An absent/empty goal makes Run
                                             # consult the entry file only.
    default_args: string                     # webcontainer only. Initial
                                             # value the argv field shows on
                                             # step load. Useful so the first
                                             # ▶ Run still demonstrates
                                             # something meaningful before the
                                             # student types.
    args_placeholder: string                 # webcontainer only. Hint shown
                                             # when the argv field is empty
                                             # (default `Program args...`). It
                                             # says what the arguments are
                                             # ("Numbers to left-pad, separated
                                             # by spaces"); never an example
                                             # value. Put a working example in
                                             # `default_args` instead.
    args_title: string                       # webcontainer only. Tooltip /
                                             # aria-label for the argv field
                                             # (default
                                             # `Command-line arguments
                                             # (process.argv)`).
    args_label: string                       # webcontainer only. Short label
                                             # rendered before the argv input
                                             # (default `argv:`).
    step_dir: /absolute/path                 # v86 / webcontainer only. When
                                             # this step opens, drop the user's
                                             # interactive terminal into the
                                             # specified directory. v86 injects
                                             # `cd` into its persistent shell;
                                             # WebContainer first validates an
                                             # absolute path under `/tutorial`
                                             # with an awaited, bounded command,
                                             # then uses it for background runs
                                             # and restarts the interactive
                                             # shell there. Used by
                                             # multi-step build / Make tutorials
                                             # where the terminal should stay in
                                             # the active project directory. For
                                             # tutorials that isolate steps in
                                             # separate directories, set a unique
                                             # `step_dir` per step and use
                                             # top-level `make_dag: step_dir` if
                                             # the Make DAG pane should follow.
                                             # Implementation:
                                             # TutorialCode._runStepDir.
                                             # NOTE: do NOT try to do this via
                                             # a `cd` line in setup_commands —
                                             # that batch runs in a subshell
                                             # and the PWD does not propagate
                                             # back to the user's terminal.
    uml_type: class | sequence | state | component | deployment | usecase | activity
                                             # uml-editor backend only: selects
                                             # the editor diagram type for this
                                             # step. Drafts autosave per type;
                                             # later steps render earlier
                                             # saved/current UML drafts below
                                             # the instructions for reference.
    commands: [string]                       # Example commands shown to
                                             # student (display only).

    tests:                                   # One reported row per criterion;
                                             # step gate when require_tests.
      - description: "One behavior this verifies"
        command: |                           # The assertion code.
          # bash for v86: `test -f /tutorial/foo.py`
          # python for pyodide: `output = __run_capture('/tutorial/x.py');
          #   assert "expected" in output`
          # cpp: complete C++17 harness with its own main; include current
          #   learner files using /tutorial as the include root. Exit 0 passes.
        shell_pipeline:                      # shell-pipeline backend only;
                                             # use this instead of command.
          files: { access.tsv: "fixture text" } # Override frozen editor files.
          expected_stdout: "expected output"  # Required, including line endings.
          comparison: exact                  # exact (default) | count-lines |
                                             # ranked-counts; see §4.8.
          preserve_files: [access.tsv]        # Optional unchanged source paths.
        tla:                                 # tla backend only; instead of command.
          status: complete                   # complete | counterexample
          reason: exhausted-state-space      # Optional checker outcome reason.
          invariant: 'count \in 0..2'         # Optional trusted TLA+ expression;
                                             # requires model_config when present.
                                             # Alternatively, property: '<>done'
                                             # checks a temporal expression.
                                             # Never supply both fields.
          model_config: |                    # Trusted instructor configuration.
            SPECIFICATION Spec
            CHECK_DEADLOCK FALSE
        aadl:                                # aadl backend only; instead of command.
          fixture: rover-budget-v1            # Fixed resolved-model exercise contract.
          criterion: complete-budget         # connected-flow | complete-budget |
                                             # tight-bound. See §4.6; not regex grading.
        c4:                                  # c4 backend only; instead of command.
          exists:                            # Exactly one spec §8 predicate: one
            relationship: {from: web, to: api, uses: enrollment-api.submit-plan}
                                             # assertion (exists | absent | count |
                                             # every+satisfies | checks | view |
                                             # same_as_seed) over one query. Full
                                             # vocabulary and the guard pattern:
                                             # §4.6 "C4 model".
        signature:                           # Haskell only; optional explicit
          name: canAffordPizza                # top-level declaration in run_file.
          type: "Double -> Double -> Bool"    # Compiler-resolved exact monomorphic type.
                                             # Keep command as a Boolean check;
                                             # use "True" for declaration/type checking
                                             # with successful compilation.
        assertions:                          # uml-editor backend only:
                                             # structural checks against the
                                             # current ArchUML source. Each
                                             # assertion has `kind`/`type`:
                                             # element|class|state|participant,
                                             # member, relation|transition|message,
                                             # or class_consistency.
                                             # Common fields: id/name,
                                             # owner, text/member, from, to,
                                             # label_contains. `*_contains`,
                                             # `*_contains_any`, and camelCase
                                             # equivalents match identifiers,
                                             # labels, members, endpoints, or
                                             # message labels by normalized
                                             # case-insensitive substring.
                                             # `naming_hint` adds a
                                             # student-facing hint to the
                                             # shared tutorial Hints panel
                                             # only when the assertion finds
                                             # a same-kind candidate with
                                             # non-matching naming (for
                                             # example, a method on the right
                                             # class with the wrong operation
                                             # name).
                                             # `element_type_any` accepts
                                             # alternatives such as interface
                                             # or abstract class. `is_abstract`
                                             # on member assertions requires a
                                             # `{abstract}` operation or an
                                             # operation declared by an
                                             # interface (an abstract class alone
                                             # does not make an operation abstract).
                                             # `requires_arguments: true`
                                             # on member assertions requires
                                             # an operation signature with
                                             # parentheses, e.g. `method()`,
                                             # so attributes with similar
                                             # names do not satisfy operation
                                             # checks.
                                             # `argument_type` /
                                             # `argument_type_any` on member
                                             # assertions requires a parameter
                                             # typed as that class/interface,
                                             # accepting forms such as
                                             # `state: PlayerState`,
                                             # `PlayerState state`, or
                                             # `PlayerState`.
                                             # `relation_type_any` accepts
                                             # semantic types such as
                                             # aggregation or composition.
                                             # `source_multiplicity` /
                                             # `target_multiplicity` and their
                                             # `_any` variants check the
                                             # semantic relation endpoints;
                                             # aggregation/composition
                                             # multiplicities follow the UML
                                             # owner-to-part direction even
                                             # when the textual spelling is
                                             # reversed.
                                             # `relation_type_for_target_type`
                                             # maps target element types to
                                             # required relation types, e.g.
                                             # interface: realization and
                                             # abstract class: generalization.
                                             # State-diagram consistency can
                                             # reference concrete class-diagram
                                             # state names with `class_role`,
                                             # `from_class_role`, and
                                             # `to_class_role` (roles: normal,
                                             # jail/prison, bankrupt). Use
                                             # `label_min_length` for minimum
                                             # relation/transition label
                                             # length, and `optional: true`
                                             # for a relation that only fails
                                             # if it is present but malformed.
                                             # Class-diagram consistency uses
                                             # `kind: class_consistency` with
                                             # `check: abstract_methods_implemented`
                                             # to require every concrete
                                             # subclass to implement inherited
                                             # abstract/interface operations.
                                             # Sequence-diagram consistency
                                             # uses `kind: sequence` with
                                             # checks such as player_object,
                                             # state_objects,
                                             # messages_between_player_and_states,
                                             # state_change_between_state_calls,
                                             # state_change_argument_is_next_state,
                                             # call_labels_have_argument_lists,
                                             # and called_methods_exist.
                                             # Class generalization /
                                             # realization and aggregation /
                                             # composition arrows use UML
                                             # semantics, so reversed textual
                                             # spellings still satisfy the
                                             # conceptual from/to endpoints
                                             # when the arrowhead/diamond is
                                             # on the correct UML end.
        hints:                               # Multi-layered, see §1.
          - text: "Layer 1 hint (orientation)"
          - text: "Layer 2 hint (strategy)"
            condition: "code_missing: range("
          - text: "Layer 3 hint (skeleton)"
            condition: "output_missing: 42"

    quiz:                                    # See `quiz-format` skill.
      title: "Step N quiz"
      min_score: 0.8                         # Fraction to pass / advance.
      shuffle: true                          # Default true.
      shuffle_questions: false               # Optional. Use for deliberate
                                             # difficulty ramps while keeping
                                             # answer-option shuffling.
      shuffle_options: true                  # Optional. Defaults to the
                                             # `shuffle` value.
      questions:
        - type: single | multiple | parsons
          difficulty: basic | intermediate | advanced | expert
          question: "Markdown..."
          options: ["A", "B", "C", "D"]
          correct_index: 1                   # single
          correct_indices: [0, 2]            # multiple
          optional_indices: []               # multiple — bonus-only
          option_feedback:                   # SPARSE hash, by index.
            0: "Misconception note for 0"
          explanation: "General explanation"
          # Parsons only:
          lines: ["line1", "line2", "line3"]  # one correct order
          interchangeable: [[[1], [2]]]      # optional: runs of line indices
                                             # that may appear in any order
                                             # (quiz-format schema.md →
                                             # "Other valid orders")
          distractors: ["unused1", "unused2"]

    solution:                                # Instructor-mode reveal target.
      files: [{ path, content, language }]
      command: string                        # shell-pipeline only: replace the
                                             # step's separate command draft.
      commands: [string]                     # Bash to replay solution state.
                                             # Unsupported by cpp, haskell, and
                                             # shell-pipeline; use solution.files
                                             # or shell-pipeline solution.command.
      explanation: |                         # Markdown — *why* this works.
        Walk-through of the solution and the trade-offs.
```

#### Diagram challenges

`diagram_challenge` steps run in four states, all reached through the
widget in the step's instructions (a `diagram-first` step starts in
**locked**: the diagram opens with the step, the stepper has no first
phase, Part B is the only pass through the questions, and the last stage is
"Review your answers", not a comparison): **exploring** (Part A from the code, or
the plan in `plan-first`) → **locked** (the confirmed lock-in shows the reply
card and opens its diagram maximized in the Diagram pane; Part B repeats the
questions, prefilled from Part A in code-first) → **follow-up** (new
questions, then the evidence check) → **done** (comparison and debrief).
A `reply.contrast` question comes first in the locked state; its one check
reveals the main reply. **Finish the challenge** grades the mechanism
question and passes the step once the consolidation sentence is written and
the score reaches `min_score`. Every graded part can be checked again until
then; a pass is permanent. A stage is left only after each of its groups
was checked with at least one answer right (`canAdvance`): with every answer
right the button is the primary **Continue to …** / **Show the comparison**;
otherwise a secondary **Skip to …**, and at nothing right no button at all.
A wrong answer gets "Not correct yet" and a pointer to the diagram and the
evidence notes (the code, in the evidence check); the "You can change an
answer and check again" line hides at full marks. The follow-up's heading,
hint, and buttons are plural for several new questions.

- **Orientation.** A stepper (`<ol aria-label="Challenge progress">`) at the
  top names the phases (From the code / Plan, With the diagram, New
  question(s) or Evidence check, Compare): the current one has
  `aria-current="step"`, finished ones a check mark and ", done". After
  lock-in **Part A folds** into a closed `<details>` under its heading
  ("Your locked answer: 2 lines pinned, Fairly sure"), and the reply's
  **Evidence (n)** and **Files read (n)** lists are closed `<details>`.
  When the step is ready (`tvm:stepchange`), a challenge past lock-in (a
  reload, a return to the step) opens its diagram maximized and scrolls its
  live part's heading to the top of the column.
- **Pins.** "Evidence you pinned (1 of 2)" counts toward `evidence_pins`;
  each pin shows its line's text and a dot in the editor margin
  (`setEditorLineMarks`). Besides **Pin this line**, the editor's context
  menu (**Pin line as evidence**) and Ctrl/Cmd+Alt+P pin the cursor line
  while Part A is open (`addEditorLineAction`; listed on `/shortcuts/`). Rules, grading, timing, and the record live in
`js/tutorial-diagram-challenge-core.js` (`DiagramChallengeCore`, unit tested
by `scripts/tests/diagram-challenge-core.test.js`); the DOM lives in
`js/tutorial-diagram-challenge.js` (`DiagramChallenge`). Spec: §9.1 and §16
of `docs/superpowers/specs/2026-11-20-uml-design-questions-tutorial-design.md`.

- **Markdown.** `_includes/tutorial-diagram-challenge.html` (called by
  `tutorial-step-instructions.html` after the step's Markdown) renders every
  Markdown field with `markdownify` into inert
  `<template data-diagram-challenge-md="…">` elements keyed by field
  (`q:<id>:stem`, `q:<id>:o:<i>`, `:f:<i>`, `:x`, `p:<id>:…` for plan
  entries, `reply:request`, `reply:evidence:<i>`, `contrast:request`,
  `evidence:prompt`, `debrief:<field>`), plus the challenge as JSON with
  `<`, `>`, and `&` escaped. The live page, the instructions popout, and the
  widget all use that one server-rendered host; nothing is rendered with
  `marked`. Options render inline in labels, so keep them one paragraph.
- **Timing.** Active time only: the step must be shown and the document
  visible (`visibilitychange`, `pagehide`). Part A's clock runs until
  lock-in; Part B's and the follow-up's until their first check. Times are
  stored to a tenth of a second and appear only on the comparison panel, as
  a secondary line labelled "your experience, not an experiment", with a
  **Hide times** toggle; there is no running clock and no ratio.
- **Comparison.** Part A versus Part B's first attempt versus the key per
  question (found, missed, extra), option feedback for every wrongly
  answered option, confidence calibration, the view prediction or plan
  versus the expert's choice, and the debrief. A plan-first step ends with
  the **results card**: one table row per code-first challenge of the
  tutorial, from its saved record, with "What hid the answer" from
  `debrief.hidden_by`.
- **Diagram pane.** Before lock-in the Diagram view is disabled with
  "Lock in your answer to see the agent's diagram."; every step change hides
  the pane (the widget's `destroy`). The reply opens it with
  `showAuthoredDiagrams(diagrams, {layout: 'maximized'})`: the diagram gets
  the whole workspace, Files steps aside, and OUTPUT shrinks to its Run bar.
  A diagram opens whole (Fit) when its labels are legible there, else at
  the widest zoom step at which they are at least 12 px, scrolled to its
  top-left corner (see `js/tutorial-diagram-pane.js` in §4.5).
  Opening a file (tree, search, an evidence note), Run, or project search
  returns to split view, where Files is a closed drawer; the Editor view
  restores everything. After a reload the diagrams load with `open: false`
  and open maximized once the step is ready (see **Orientation**).
- **Locked answers** stay visible: browsers draw a disabled, checked control
  faintly, so after lock-in each chosen option's row (answers, confidence,
  view, plan; also the popout) gets a frame, bold text, and a neutral
  **Your answer** tag with an empty text alternative (not a check mark,
  which reads as "correct"). Instructor keys (`--key` fieldsets) get the
  frame without the tag. The native controls keep their checked and
  disabled states.
- **Instructor mode** runs the student flow (type, tick, lock in), never
  locks and saves nothing. The toolbar's **Solution** button calls
  `applySolution()`, which calls
  `DiagramChallenge.showAnswerKeysWithin(stepContentEl)`: the step's
  challenges switch to the answer-key view (every panel, keys, expert view,
  debrief) and announce "Answer keys shown." The print
  view prints the challenge between the step's files and its solution
  (`_includes/tutorial-diagram-challenge-print.html`): the questions, then
  the reply card titled "Shown after you lock in" with each diagram as a
  `language-uml-<type>` code block and the evidence list; keys and debriefs
  sit in an instructor-only `.step-solution` block. The results card prints
  from this browser's saved progress when a record exists.
- **Questions.** A question earns its place when its answer is spread over
  several modules, a view shows it at a glance, and it asks what the design
  causes or what to change in it (the three tests of
  `docs/superpowers/specs/2026-11-21-uml-design-questions-redesign.md` §9.1).
  Lookups in one file fail them. A first step can be a small challenge
  instead of a tool drill: it introduces Files, Search files, and pinning
  while a real question is answered.
- **Authoring.** Use stable step `key`s (records are keyed by
  `_draftStepKey`); `progress_version` keeps reloads with a step hash
  restoring progress. Follow `quiz-format` for every question (sparse
  `option_feedback`, no position references, no telegraphed keys).
  `_data/tutorials/diagram-challenge-demo.yml` exercises every field.

#### Design reviews

A `design_review` step practices the L14 design review: the learner reads an
AI agent's design (its diagrams open maximized in the Diagram pane; with no
step files the pane is `codeless`, so there is no Editor view or "Code
beside diagram"), writes a review comment, and reveals the expert review
once the comment has `min_words` words of its own. Revealing completes the
step (the gate under `require_tests`, like a passed diagram challenge),
shows the lesson, adds the `annotated` and `fixed` diagrams as tabs, and
offers a self-check.

`llm: true` also mounts the Review assistant: **Download model** and
**Check my review**, which reads the comment on the device and can coach
from the authored `coach` hints. `agent-design-reviews.yml` sets `llm:
false`, so that tutorial shows the word count and **Show the expert
answer** only. Nothing is downloaded and no model reads the comment. The
judge, evidence reader, and coach stay in `js/browser-llm/`; set `llm:
true` to put the assistant back in the student view. Revealing the expert
review does not require a model either way.

- **Files:** `_includes/tutorial-design-review.html` renders the case
  (request, story, criteria, reply, Given) as HTML, the lesson into inert
  templates, and the spec as escaped JSON; `js/tutorial-design-review.js`
  (`DesignReview.initFrom/destroyWithin/showExpertReviewsWithin`) owns the DOM;
  `js/tutorial-design-review-core.js` (`DesignReviewCore`) the rules (word
  counts, records, coaching ladders, wrong-claim notes);
  `js/browser-llm/design-review-judge.mjs` and `design-review-evidence.mjs` the criterion readings and
  `js/browser-llm/design-review-coach.mjs` the separate follow-up coaching;
  `css/tutorial-design-review.css` both themes and print;
  `_includes/tutorial-design-review-print.html` the print block (case,
  diagrams, writing area; expert review and key in the instructor block).
- **The checking stage only classifies, in two steps.** *Sorting* decides
  which sentences state the flaw, the outcome, and the fix. A label at the
  start of a line or sentence that ends with a colon ("Flaw:", "What goes
  wrong:", "Fix:"; also Problem and Concept for the flaw; Consequence,
  Outcome, Result and Scenario for what goes wrong; Solution and Decision for
  the fix; any case, Markdown emphasis and list marks allowed) opens a section
  that runs to the next label. Once a comment labels at least two of the
  three parts, its labels decide, and the model sorts only what they leave
  open: text before the first label, and a part without a label. A comment
  with fewer labels is sorted by the model as a whole (numbered sentences,
  `FLAW:` / `OUTCOME:` / `FIX:` lines, no key in the prompt; skipped for a
  one-sentence comment).
  *Comparing:* a key may list complete diagnoses in `accept_flaws`. A
  whole claim matching one of these examples or that key's `flaw` earns
  credit for the flaw. The examples do not establish the outcome or fix.
  A key can also recognize a reasoning step through `evidence.flaw`,
  `evidence.consequence`, or `evidence.fix`. Each array inside `required`
  holds alternative regular expressions for one observation. Every observation
  needs support. Write patterns for a relationship the learner asserts, such
  as who received a message or who owns a resource. List explicit opposing
  claims under `contrary`. The reader normalizes case, splits camel case and
  hyphens, and preserves the original passage for display. Labelled passages
  belong to their own criterion. In unlabelled prose, proposals and rejected
  alternatives need special care. An incompatible claim excludes its passage
  as support, and conflicting passages can yield PARTLY. A list of terms
  alone earns no credit. All three determinations can be made before sorting.
  In unlabelled prose with a clear proposal and multiple observations, a
  model selection consisting entirely of the other kind of passage is
  reconsidered. The replacement passages still need to satisfy the course point.
  For unresolved claims, including new phrasings, the model sees only those
  sentences next to the key's point and answers "Does the claim make this
  point?" with one word: YES, PARTLY, or NO. A part with no sentences,
  including a label with nothing after it, is NO without a call. An unreadable
  sorting reply compares the open parts with the whole comment; an unreadable
  comparison counts as NO and is listed in `unread`. The evidence shown to the
  learner is their own sentences, so the check displays no model-written
  text. The old `signals` vocabulary counts are retired. Display each tentative match with
  the learner's own evidence and distinguish an unreadable reply from an
  unmatched passage. Internal ratings still select coaching and use
  `anchors` to check for diagram evidence. Comments are capped at 900
  characters. Both prompts fit the ONNX 768-token input budget.
- **Author for the check.** Prefill every comment box with the headings of
  the parts its task asks for (`scaffold`), each on its own line, and name the
  same headings in the `task`: a heading left empty counts as an empty part,
  and a heading outside the label list ("Views:") belongs before the first
  label. Keep each `key` point one plain statement of one cause, one outcome,
  or one change, because the model compares the learner's sentences with it
  directly. A flaw key should state the minimum idea that answers the
  question. Put illustrative class names and change-impact traces in the
  expert lesson when they go beyond the diagnosis. For a decision task
  those same three slots can cover a design
  mechanism, the evidence against the criteria, and a decision with a
  condition for reconsidering it. `part_labels` supplies the displayed names
  and `self_check` supplies a tailored reflection for each part. Both use
  the stable `flaw`, `consequence`, and `fix` keys. Keep the comment's
  headings within the supported sorting labels listed above.
- **Evaluate changes to the check.** Run the real Chrome benchmark in
  `scripts/tools/design-review/evaluate.mjs` against a served build.
  `cases.json` provides separate correct and incorrect claims for all 13
  exercises. It generates free-form reviews, lists, and pairs that change
  one part at a time. A second set uses independently written correct and
  incorrect reviews. Inspect false credit, missed credit, and partial matches
  separately and use fresh prose when testing further changes. The procedure, baseline, and measured limitations are
  recorded in `docs/browser-llm.md`. The ratings are formative. Completing
  a step requires comparison with the expert review.
- **Incomplete checks get a separate Socratic coaching call.** The widget
  supplies the current `coach` rung for each criterion (the existing attempt
  ladder); the coach selects the first unmet criterion. If every criterion is
  YES but the comment names no diagram element, it asks for diagram evidence.
  The prompt contains only the comment, public `given`, and that one hint:
  never the key, expert review, or fixed diagram. It asks the model to rephrase
  the hint as a focused question for the next revision, preserving its meaning
  without answering it. The tutorial appends an authored instruction to revise
  the relevant part of the comment and explain the reasoning. Real 3B trials
  found that asking the model to write this revision instruction itself often
  elicited a solution. The pedagogical-advisor's feedback and bounded-assistance
  guidance informs this division. Complete checks skip the generation. Input
  is limited to 2,200 characters without truncation; output to 120 tokens.
  Accept only completed, single-line questions of at most 500 characters that
  end in a question mark, with one or two questions (some course hints use a
  short pair). Reject code fences, answer continuations, and CamelCase names
  absent from the prompt context. Reject questions that repeat a sentence
  from the selected hint. Keep the authored hint ladder in the coaching
  input. The student sees the generated question and revision instruction.
  If generation fails or the question is unusable, keep the completed check
  visible and show the general revision instruction for the missing criterion.
  Offer retry or expert comparison. Render feedback as plain text.
  Editing, cancellation, or navigation aborts pending feedback; generated text is transient and never affects ratings,
  the comparison gate, or saved progress. Cover the two-stage flow and its
  fallback/cancellation paths in `tests/agent-design-reviews.spec.js` and
  `scripts/tests/design-review-coach.test.js`.
- **Model add-on:** `llm: true` on `backend: none` mounts the panel (titled
  "Review assistant" on review steps). It dispatches `tvm:llm-state` on the
  tutorial root (`reviewState()`: usable, busy, unavailable) and exposes
  `reviewDesign({spec, review, hints, onCriterion, onCoaching})`, returning the
  guarded judgement with optional `coaching: {status, text, reason}`.
  `llm: false` (the current `agent-design-reviews.yml` setting) omits the
  panel, the download, and Check my review. The widget then offers only
  **Show the expert answer** after the word count.
- **Authoring:** tie each review to a decision the learner can defend from
  the story and diagram. Guided fault-finding cases can isolate one defect.
  If a second observation genuinely violates a criterion, acknowledge it in
  the expert review or revise the example. Distinguish an agent's assertion
  from independent evidence, especially for timing or delivery guarantees.
  Limit the request, story, criteria, reply and Given to 190 words in total.
  Keep claims that help the learner evaluate the decision. Draw the deciding fact in
  notation where UML has it (a visibility, a type, a message on the time
  axis, a guard, a boundary); keep notes for the agent's rationale. Coach
  rungs orient, diagnose, then scaffold, and must not add up to the answer.
  End `lesson.more` with a `**When the agent's choice is right:**` line where
  a real condition exists. Validate with
  `scripts/tests/agent-design-reviews-content.test.js`; render-check every
  diagram (straight arrows, no crossings).
- **Levels (`design_review.level`):** the steps of a review tutorial form a
  ladder that removes support, and levels never go down.
  1. *Guided:* the title names the concept, the instructions give its
     `**Review question:**`, the Given is a concrete scenario, and the comment
     starts from a `scaffold` or sentence starters.
  2. *Find the concept:* the title names only the system and no review
     question is given. The Given is still concrete; the task asks for the
     concept, the flaw, what goes wrong, and the fix.
  3. *Write the scenario:* the `given` starts "**You write it.**" and the
     learner writes a scenario that breaks a criterion. Write `key.consequence`
     and the consequence rungs of `coach` without the names and times of one
     particular scenario; put the expert's own scenario into `lesson.flaw` as
     "**A scenario that breaks it:**". The first steps of this level may keep
     a scenario in a `<details markdown="1">` block of the `task`.
  4. *Decide:* two diagrams (two views of one design, or two sound designs).
     Ask which view answers each question and what evidence it supplies.
     For two designs, have the learner approve the recommendation, request
     changes, or request evidence, and state what would change that decision.
     The expert diagrams can annotate both proposals. Use case-specific
     labels and self-checks when diagnosis and repair would presume the outcome.
  The `instructions_footer_include` of `agent-design-reviews.yml`
  (`_includes/agent-design-review-questions.html`) lists the review questions
  of all lectures in a collapsed block under every step; add a line when a
  review uses a concept it does not list. A knowledge check must not explain
  the concept of a later review, and a spaced item points back to an earlier
  one.

### 3.3 Hint conditions

`condition:` syntax (evaluated against the student's current code or last
test output):

- `code_contains: <substring>` — fires when the source contains the substring.
- `code_missing: <substring>` — fires when the source does **not** contain it.
- `code_matches: <regex>` — fires when comment-stripped source matches a
  JavaScript regular expression (plain pattern or `/pattern/flags`).
- `code_not_matches: <regex>` — fires when that source does not match.
- `pipeline_state: empty|syntax-error|unsupported` — shell-pipeline only;
  selects feedback from parse-only analysis of the checked command.
- `pipeline_matches: <regex>` — shell-pipeline only; matches a bare JavaScript
  regex against actual stage names joined by ` | ` (for example `cut | sort | uniq`).
  Quoted arguments, comments, redirects, and nested substitutions do not add
  outer stages. Literal quoted names and executable paths are recognized.
  Multiple statements, control flow, dynamic command names, and compound
  commands decline stage matching and use ordinary task feedback. Conditions
  select optional advice only; they never gate or grade solutions.
- `output_contains: <substring>` — fires when the captured output contains it.
- `output_missing: <substring>` — fires when the output does **not** contain it.
- `{c4: <predicate>}` — `c4` backend only; a YAML map, not a string. Fires when
  the §8 predicate holds on the snapshot of the last Test My Work run
  (`_evaluateC4Hint`). It is false when the design could not be read, when the
  predicate names an id, view, or scenario the model lacks (silently; never an
  author error), and on any page without the C4 adapter. An invalid predicate
  (unknown key, malformed selector) is false and logs an author error. Use it
  to diagnose structure; it never grades. Any other map condition is false.

Combine multiple hints with different conditions to form a **graduated
help ladder** that responds to the student's actual mistake.
For `shell-pipeline`, TutorChat's source is the separate current shell command,
not the text data open in Monaco. Conditions guide feedback; they must not
replace the behavior-based checks or require one particular solution spelling.
For `v86`, the terminal replaces the output panel, so `output_contains` never
fires and `output_missing` always does; test-command `echo` diagnostics are not
shown either. `code_*`/`source_*` read only the step's open editor file. Hints
about repository state should be unconditional and self-diagnosing ("If
`git status` says …, run …").

### 3.4 Inline value and object-reference labs (Python and C++)

**Use an object-reference lab when a mistaken model of identity or sharing
would change the learner's prediction and the diagram can reveal why.** Use it
for assignment mistaken for copying, mutation confused with rebinding, nested
members assumed independent, parameters or loop names mistaken for caller or
container slots, equality mistaken for identity, shared defaults across calls,
and class state confused with instance state. Choose the learner's likely
reasoning error first; a matching language keyword is not sufficient.

Apply an editorial test before embedding:

- State the competing predictions and the visible reference that distinguishes
  them. A correct printed result alone can be consistent with a wrong model.
- Check that the compact view actually displays that distinction. Primitive
  identities have separate cards too: verify that shared uses reach one card
  and equal-but-distinct values remain separate. Do not rely on equal displayed
  values alone to establish sharing.
- Replace a redundant static walkthrough of the same state rather than stacking
  prose, code, a snapshot, and another full lab. Keep a later independent task
  or a different object shape as transfer practice.
- Teach one contrast at a time. Start with append versus explicit assignment;
  use `+=` versus `+` as later synthesis. Avoid combining receiver rebinding,
  nested helpers, replacement construction, and returning an instance in a
  first member lesson. Neutral titles should not give away the prediction.

Place the lab beside the relevant explanation in `instructions:`, before the
independent task. Use this teaching sequence:

1. Ask for a prediction about an intermediate relationship and the eventual
   output: which two expressions reach one object, or which slot will move?
2. Give one inspection goal, such as following both list slots or comparing the
   caller's name with the local parameter after assignment. Use **Forward** and
   **Back** to compare specific states. Clicking through is not the learning goal.
3. Offer one controlled code change and ask for a new prediction **before editing**
   because edits retrace automatically. Put that prompt in `variation`, separately from the prepared answer.
   Put the changed case's reason and output in `variation_explanation`, revealed
   only through **Check the suggested change**. The visible **Try one change**
   prompt stays available while editing; reset closes the answer disclosure.
4. Return to the independent task in the tutorial editor. Explain on first use
   that the lab has its own editor. A worked lab does not complete the tutorial's
   task or replace its tests, quiz, or independent transfer question.

For copying, distinguish independence from the source from sharing *inside* a
deep copy. For a mutable default, compare an earlier returned alias with the
parameter on the next call: the compact view omits function/default-storage
edges, so explain definition-time retention in prose rather than claiming that
edge is drawn. A short later prediction about repeated construction or loop
binding can check transfer without adding a lab to every Python lesson.

The selection rationale and review of each previous placement are recorded in
`docs/object-reference-teaching-review.md`; research provenance, study limits,
and lecture-slide mappings are in `docs/object-reference-pedagogy-research.md`.
Treat Python-specific language traps inferred from the lecture/documentation
separately from empirically observed student models. Do not claim that the
examples are validated interventions or that all targets are the most frequent
errors without corresponding learner evidence.

An `instructions:` Markdown block can embed a prepared, editable lab:

```yaml
instructions: |
  Predict which references change, then step through the example.

  <div data-object-reference-example="shared_slots" data-object-reference-editor="inline"></div>
```

The marker is ordinary authored HTML, not a new step field or a code fence.
Place it beside the concept it explains. Prepared definitions live in
`_data/object_reference_examples.yml` (Python) and
`_data/object_reference_cpp_examples.yml` (C++), keyed by example name, with `title`,
`code`, `prediction`, and `explanation`. Optional `variation` contains the
controlled-edit question; optional `variation_explanation` supplies its separate
answer disclosure. Both are plain text like the other prose fields. Keep the
question free of its answer and specify that it starts from the prepared code.
Printing an unchanged prepared example includes both the variation and its
answer. Printing arbitrary edited code omits prepared explanations and variation
feedback, so an old answer cannot describe a new program. Generated
`_data/object_reference_labs.json` adds `trace` using the same language producer
as the browser lab. `language: cpp` selects C++; omitted `language` defaults to
Python. The build invokes `scripts/build-object-reference-cpp-traces.mjs` for
trusted authored C++ snippets, using the shared instrumenter/header and native
Clang; browser edits execute with the pinned Clang/WASI worker. The generated data is exposed at
`/assets/object-reference-labs.json` by `object-reference-lab-examples.json`.
Keep source definitions and generated traces synchronized after editing code:
run `python3 scripts/build-object-reference-traces.py`, then validate with
`python3 scripts/build-object-reference-traces.py --check`. New examples must
complete without trace errors or omitted state.
The chapter include `{% include object-reference-lab.html example="shared_slots" %}`
embeds that same record directly in a static SEBook page; use the HTML marker
inside tutorial YAML because its content is not processed as a Liquid template.

Every lab has one always-visible **Python code** or **C++ code** editor beside the diagram.
It combines editing, language-appropriate syntax highlighting, line numbers, and a marker for
the operation represented by the displayed state. The old `data-object-reference-editor="inline"` and include
`editor="inline"` options remain harmless compatibility attributes; omitting
them no longer hides the editor. Do not add a separate read-only source pane.

The Python tutorial currently uses eight inline labs across seven lessons:

| Step key | Example | Mental-model contrast |
| --- | --- | --- |
| `lists` | `shared_slots` | A changed inner object versus a replaced outer-list slot. |
| `members` | `member_sharing` | Distinct instances can share a member; mutation differs from replacing one attribute. |
| `classes` | `class_attributes` | Class lookup and mutation do not create an instance attribute; assignment can. |
| `copies` | `shallow_copy` | Shallow members stay shared; deep copying separates source state but preserves internal aliases. |
| `equality` | `identity_equality` | Equal list values do not imply shared identity or shared mutation. |
| `calls-defaults` | `parameter_rebinding` | Caller and parameter have separate bindings; return supplies the call-site assignment. |
| `calls-defaults` | `mutable_default` | Separate omitted-argument calls can reuse one list, including an earlier returned result. |
| `loops` | `loop_rebinding` | A loop name is a binding to an object, not an alias for a container slot. |

The Python chapter uses these same eight records beside their relevant concepts.
The primitive-only `names_rebinding` and combined `returned_member_alias` scenes
were removed from the teaching set; nested-call and primitive-display behavior
remain covered by runtime tests. The comprehension lesson uses a short
prediction contrasting repetition, repeated evaluation of a name, and repeated
list construction rather than another widget.

The unified editor supports automatic retracing and forward/backward playback.

The lab shows recorded scopes, objects, and references alongside editable
source code. **Forward**, **Back**, and **Play** use one filtered timeline without executing
the program again. The Python tracer marks definition-only bookkeeping with
`skipPlayback: true`; the controller omits those stops and numbers the visible
steps consecutively. Raw traces retain every recorded event. Skip ordinary
function/class headers and class-entry/exit scaffolding, but keep executable
class-body assignments, called bodies, function returns, and errors. Potentially
effectful defaults, decorators, bases, and annotations stay visible conservatively.
Definitions still execute; skipping a playback stop does not bypass Python code.
Edits automatically record the current code after 650 ms without further input,
using a fresh disposable language worker (Pyodide or C++ Clang/WASI); it does
not execute the tutorial editor's files or change its runtime. Prepared examples work without starting that
worker. There is no separate trace button; editing is the execution trigger.
Each update reruns
the whole program and restores the same visible step number, clamping to the
last available step if the successful trace is shorter. This is not execution
continuation or source-line matching: a control-flow change can change which
statement that step describes. Syntax/runtime errors retain the requested
position through correction; explicit Back/Forward/Play select a new position.
**Restart** returns to step 1 without changing the current code. **Restore original
code** restores the prepared source and trace at step 1. There is no Stop button;
a new edit cancels the previous run, and execution retains its time limit.

Typing stays enabled during loading/execution. A new edit cancels the pending
debounce and terminates the old worker; worker identity guards reject stale
messages. Do not execute during IME composition. Restore original code cancels
queued/running work. Restart during an update selects step 1 when it is ready. Dispose queued work
as well as workers when instructions unmount or the page is left. Do not steal
focus, selection, or editor scroll on an automatic result while it is focused.
Each producer's additive `visualizedLine` supplies the source location represented
by that snapshot, separately from its raw event's `line`. For Python, ordinary pre-line
events highlight the previously completed operation in that frame; call entry highlights
the call site that bound its arguments; resuming a caller highlights its call or
assignment. Return, exception, and error events identify their own source line.
Python's passive declaration bookkeeping is excluded from highlights.
C++ observes completed declaration and expression statements, maps function entry
to the definition line, and observes return before evaluating its expression.
Return-expression effects appear in nested calls or the next completed caller
statement; expanded macros retain their invocation line. See
`docs/object-reference-cpp.md` for the producer's timing and lifetime details.
Initial states have no marker, and final states retain the last represented
source line; errors retain their producer's source mapping.
The editor, status label, and printed source excerpt all use `visualizedLine`.
Ordinary status labels say `Line N`, or `Before first statement` when no operation
has run; the shared entry caption says `Entering a scope · Line N` without
assuming a call site, and return/error labels retain their description. Keep
raw events, `line`, and `skipPlayback` unchanged so source metadata does not alter
recorded scopes, values, or filtering. Object IDs are diagram identities, not
memory addresses. Collection timing is not represented as a guarantee.
Bounded source, execution, output, and graph
limits report incomplete traces rather than silently presenting them as complete.

The diagram consumes language-independent storage snapshots. Each binding has
`name`, `target`, and optional `semantics`: `value` names appear inside their own
storage card; `reference` names are labeled aliases inside that same card;
`object-reference` names each have a separate pointer box and arrow. Omitted
semantics means object-reference for older embeds. Do not draw a pointer arrow
for a C++ reference alias. The renderer never chooses semantics from a type name.
Each object has `id`, `type`, optional `value`, `entries`, `note`, and `hidden`.
Entries with `target` are reference slots; entries with `value` are contained
value cells. Optional `displayLabel` supplies a producer-selected label without
changing an entry's stable `label` identity. `hidden` omits incidental objects
only from the diagram; Reference details retains the full recorded state.

The Python producer explicitly emits object-reference semantics, marks its
incidental function/module/empty-class objects hidden, and labels `__class__`
edges. **Every visible Python data identity has one card, including strings,
numbers, Boolean values, and None.** Never inline Python primitives at each use
or merge equal literals: both hide sharing. For `t = "draft"; row = [t]`, the
name and slot point to the same string card. Member reference buttons focus the
target card. Language-specific presentation policy belongs to the producer.

The separate `/SEBook/tools/cpp-parameter-passing-lab.html` walkthrough compares
value copies, reference aliases, pointers passed by value, explicit copy-in/out,
macro precedence, repeated evaluation, name capture, and Python argument binding.
Copy-in/out is labeled a simulation; it is not a native C++ parameter mode.
Use defined macro examples: `(++x) * (++x)` has undefined behavior, not a portable
numeric output. Macro expansion states retain their invocation's source line.
See `docs/object-reference-cpp.md` for supported syntax, lifetime handling,
diagnostics, and bounds; do not present this observer as a general C++ debugger.
Both languages share renderer, replay, accessible descriptions, and print history.
C++ workers report `ready` after loading and `running` before execution; loading,
compilation, and execution have separate deadlines and cancellation stays owned
by the lab controller.

`js/object-reference-graph.js` loads its pinned local ELK 0.12.0 API and worker;
the ESM adapter isolates its API from Monaco’s AMD loader. No extra script tag
is needed in embeddings. Text-sized cards and fixed member
ports feed layered placement and orthogonal routing. Compare horizontal and
vertical layers with the external-channel planner; retain its synchronous path
for very narrow panes or optimizer failure. Shared targets may share stems, independent crossings
use bridges, and cycles keep their real direction. Never shrink diagram text to
fit. A scrollable diagram must remain keyboard accessible.
Arrowheads use fixed user-space dimensions with their tips exactly on the target
border; trim the painted shaft underneath the head to prevent endpoint blobs.
Keep card/edge clearance large enough for heads and crossing bridges. Smooth
bridges inherit the owning reference's stroke and selection/change state, with
background clearance around their arches. Name arrows use measured model ports
at rest so hidden print snapshots retain correct geometry, and displayed ports
during motion. Verify actual painted geometry in both themes, including selected
and changed references, not just the route's abstract endpoint coordinates.

The controller supplies the filtered playback steps through
`graph.setTimeline(steps)`. A `ReferenceTimeline` plans bounded windows of at most
24 steps, 32 identities, and 96 reference variants. It measures each identity's
largest future card and alias area, retaining distinct target/port-position
variants. Each preparation compares three ELK worker candidates: RIGHT with NETWORK_SIMPLEX,
RIGHT with balanced BRANDES_KOEPF, and DOWN with NETWORK_SIMPLEX. Also consider
synchronous channel layouts in neighbor and birth order. Render only the current
objects, names, values, and edges; future reservations never appear as content.

Prepare each candidate's states in forward order. Projection aligns card tops
across the reservation; `compactTimelineScene` can remove empty coordinate bands
when the space saving outweighs movement. Keep measured node intervals rigid,
protect 10px around route points, and cap vacant bands at 24px. Apply the same
ordered axis mapping to nodes and route points so ports, orthogonality, and
crossing order survive; never move an individual card independently of its route.
Compare projected and compacted frames using panel footprint plus a soft
surviving-card movement cost. Footprint is
`max(availableWidth, scene.width) * scene.height`, favoring shorter arrangements
that use the available width. Card tops, not alias-row origins, are motion anchors;
existing cards may move inside a window when layout improves. Score each routed
candidate's chosen frames for footprint, movement, visible crossings, and wire
length. References that never coexist must not count as a visible crossing.
These weights and bounded compaction are engineering adaptations, not a verbatim
implementation or performance guarantee from the research in the architecture note.

Preparation yields between measurements and scored states when its 4 ms work
slice is spent; one operation can exceed that scheduling budget. A timeline caches
plans for up to eight windows with three width/text-metric configurations each, and the
renderer retains up to 512 completed geometry scenes. Ordinary steps retrieve
prepared frames without rerunning ELK or compaction. Keep an empty initial state
immediately available while preparation runs. Replacing a trace or disposing its
owner invalidates pending work; obsolete results cannot commit. Changed text
metrics, width, invalidation, or cache eviction can require fresh preparation. An
over-budget state or measured union of port-position variants uses previous
positions for incremental placement, with new objects seeded near neighbors.
Correct ports and obstacle clearance take priority over continuity. While plans
remain cached and geometry/width are unchanged, content-only changes and
Back/Forward restore the same positions. See `docs/object-reference-layout.md` for
research evidence, scoring details, limits, fallback behavior, and the geometry
and latency verification contract.
The resizable native textarea scrolls independently and follows the execution
line without changing selection. `js/object-reference-code.js` owns the inert,
aria-hidden syntax mirror and line-number gutter; the textarea remains the only
editable/accessibility source. Native typing, selection, undo, IME, and Tab
navigation are preserved. Editing clears the old source marker while retaining
the desired playback position and the previous diagram, reference details, and
output. Status text explicitly identifies this as the previous run until the
replacement is ready; playback controls are disabled meanwhile. Pending code
must not print an older program’s states. Completion replaces the screen state
and print history together.

The graph rounds orthogonal bends and uses small arrowheads. Measure candidates
in an inert, invisible container; keep the old diagram mounted until the complete
replacement is ready. Reject stale layout results. Reuse unchanged cards and
paths, skip identical graph states (such as output-only steps), and do not fade
surviving objects. Position changes animate for 420 ms with attached arrow
endpoints. Track names by `(scope, name)` independently of their target object;
retain their label/path nodes across rebinding and animate pointer origins with
the names. Animate cards independently: identical start/end card coordinates
must not produce card motion. New elements can enter, while interrupted motion
continues from the actual displayed frame. Match route bends by normalized arc
length when connector shapes have different numbers of bends.

Reserve a stable annotation line for screen-only Added/Changed object badges.
Highlight changed data, new objects, and redirected/new name or member references
separately with a static glow; adding an alias must not mark its object as changed.
Compute cues against the previously requested step, not the last committed
diagram: rapid steps can reject intermediate layouts, while motion still starts
from the displayed frame. A same-step re-render (resize) keeps its cues.
Clear cues on an unchanged next state without changing geometry. Print omits these
transient comparison cues. Either the system or SEBook
reduced-motion preference requires still frames. Observe preference changes and
settle any active card/SVG transition immediately; a site override cannot enable
animation while the OS requests reduced motion. Static print uses immediate geometry. Test actual intermediate frames as well as rest.
Keep mirror/input font metrics identical; tokens may change color, not glyph
width. Forced-colors mode uses plain native input text and a gutter marker.
Syntax is a lexical aid (f-string interiors stay string-colored), not a parser.

Edits and playback are local to the mounted lab. They add no saved-progress
fields, storage keys, tests, or completion credit. Ordinary tutorial files,
assessments, and progress retain their existing behavior. The print view includes
syntax-highlighted code and the same object cards and routed arrows for each
visible playback state, with a text alternative. `js/object-reference-print.js`
owns printable history and prewarms static layouts for histories of at most 300
object snapshots. Static graphs share one `ReferenceTimeline` per history so a
window's measurement and layout work is reused across its snapshots. Larger
histories prepare when print is visible, avoiding a large hidden DOM for edited
programs.
An inert measuring container supplies real print text metrics even when the
history is hidden. A complete synchronous channel layout covers immediate native
Print while the compact layout is calculated. Programmatic autoprint awaits
`ObjectReferencePrint.prepareAll()`. Print graphs have no animation and release
their resize observers on history replacement/unmount.
Printable diagrams cap at 160mm to preserve readable type on A4/Letter. Test
actual PDFs, font/spacing changes, and print-media geometry, not screenshots alone.
The dedicated tutorial print page shows this history on screen as well as paper;
print always uses the light palette, including from a dark live session.

---

### 3.5 Compiler labs and reusable chapter embeds

`backend: compiler` uses the ordinary tutorial editors, file autosave, Reset,
Solution, hints, progress, and printable lesson files. It has no shell, debugger,
setup commands, or solution commands. Each Run creates a disposable Worker;
Stop or the four-second deadline terminates it. Run is independent of grading.
The interactive result remains in the main tutorial; output detaching is not
offered because the text-only output transport cannot retain the tree selector.
Instructions and grammar/source-file popouts remain available. The tokenizer
file uses the shared rules-table editor; its JSON model remains the autosave
and solution format, and it does not open in a raw-code popout.
Every tokenizer row has a leading native drag handle with an insertion marker.
Move up/down buttons remain the keyboard, touch, and assistive-technology
alternative. A drop moves all fields together through the existing file model;
cancellation does not modify it. Reordering announces the new position and
focuses the moved row's name. Preserve hidden settings and Reset/Solution sync.
The three file tabs display **Tokenizer rules**, **Grammar (EBNF)**, and
**Source**, keeping per-step persistence paths out of the editing controls.
The source also has a persistent labeled textarea bound to its file model, so
editing the grammar or tokenizer does not hide the source. Desktop compiler
layout places instructions above the work area, with source/rules left and syntax-tree
results right; splitter axes rotate with this layout. Smaller screens stack
the same controls in document order. Editing an input marks existing results as
out of date once; Run replaces the notice and the results together.

Each step may select its three files (defaults are the same root filenames):

```yaml
compiler_files:
  tokens: compilers/01/tokens.json
  grammar: compilers/01/grammar.ebnf
  source: compilers/01/source.txt
tests:
  - description: "An identifier retains its complete lexeme"
    compiler:
      source: "score42"
      tokens: [{type: NAME, value: score42}]
    hints: [{text: "Compare the first character with later characters."}]
```

The optional step field `compiler_focus: tokens` shows the token stream directly
and omits trees for a tokenizer lesson. By default, results show one syntax-tree
view, Previous/Next controls for distinct alternatives, and a secondary Tokens
disclosure. Do not ask beginning learners to distinguish representations or edit
projection policies; keep the activity on token boundaries and grammar grouping.

The JSON file contains `{tokenRules, ast?, startRule?}`; grammar/source are text.
Token rules are ordered `{name, pattern, skip?}` records. Patterns are Unicode
JavaScript regular-expression bodies without `/` delimiters. Longest complete
matching prefix wins (including inside alternation/lazy quantifiers); order
breaks ties. No zero-width tokens, anchors, lookaround, word boundaries, or
backreferences. Authors escape backslashes in the JSON file; learners enter
raw regex bodies in the table's Regex cells. The table provides token names,
skip flags, and add/remove/reorder controls. Supplied AST/start-rule settings stay
under the hood; table edits preserve them and other configuration metadata.

EBNF supports `name = sequence | alternative ;`, quoted token lexemes, named
tokens/nonterminals, grouping `()`, optional `[]`, repetition `{}`, empty
sequences, and `#`/`//` comments. All input must be consumed. Consuming direct
and indirect left recursion is supported, including the lecture's ambiguous
`expr = expr operator expr | IDENTIFIER | LITERAL_NUM`. Cycles that can recur
over the same span and nullable repetition are rejected because they permit
unbounded derivations. Alternatives enumerate all parses, not ordered choice.

AST policy is explicit: `discardTokens` removes punctuation; `inlineRules`
collapses a rule with one retained child; `foldRules: {sum: left, power: right}`
constructs `BinaryExpression` nodes from alternating operand/operator sequences.
The operator lexeme is `value`; ordered operands are `children`. Plain token
leaves keep their type/value. EBNF scaffolding is flattened in parse trees;
without projection, a grammar does not uniquely specify abstract syntax.

Each `tests[].compiler` accepts optional `source` (otherwise the source file),
`tokens` (complete ordered type/value pairs), `ast` (exactly one AST matching
the supplied type/value/children pattern), `asts` (complete unordered set of
patterns), or `error` (required diagnostic stage). `{}` checks full acceptance.
Omitted AST fields are unconstrained; source spans are ignored. A syntax-error
check cannot pass on invalid tokenizer/grammar configuration. Use one criterion
per check with normal graduated hints. A batch snapshots all three files;
edits, cancellation, or navigation cannot award credit to stale work.

`js/compiler-lab-core.js` exposes `CompilerLabCore.compile(config)` and CommonJS
`require`, with no DOM, tutorial, persistence, network, or source evaluation.
It returns `tokens`, all `parseTrees`, distinct `asts`, `astParseTreeIndices`,
first-tree aliases `parseTree`/`ast`, `ok`, `incomplete`, and `diagnostics`.
Limits include cumulative intermediate parser storage as well as work and final
forest size. They return `ok:false,incomplete:true` with empty tree arrays; never
describe an exhausted search as complete. Native regex execution needs the disposable
Worker watchdog in `js/compiler-lab-client.js`; core operation counts alone
cannot bound it. `js/compiler-tutorial-adapter.js` owns file/check adaptation;
`js/compiler-tutorial-editor.js` binds the rules table and persistent source
field to the existing file models and responds to Reset/Solution changes. `js/compiler-lab-view.js` owns
shared rule tables, connected record cards, Previous/Next tree controls,
alternative selectors, and complete structural text. `css/compiler-lab.css` owns both
themes, reflow, and light print presentation.
On desktop, tutorial results omit the standalone result margin and output top
padding: the pane header and result controls already provide separation. Compact
navigation margins retain clearance for focus indicators. Preserve readable tree
cards and their intrinsic spacing so the five-node expression tree
fits beside the source and grammar; mobile and print spacing remain independent.

Outside tutorials, load the client and view scripts plus the compiler CSS
before `print-light.css`, then use `{% include compiler-lab.html
config=page.compiler_lab %}` or `CompilerLabView.mount(host, config)`.
The chapter playgrounds use `ast: 'auto'` and omit `startRule`, so replacing a
grammar starts from its first production without retaining old rule-name
dependencies. Auto mode compacts a complete recognized arithmetic tree; other
structures retain all named productions and token leaves. Explicit policies
remain supported and are still used by tutorial grading.
`CompilerLabView.render(host, result, {focus: 'tokens'})` renders an already
computed result in token-focused mode; omit the third argument for syntax trees.
Standalone mounts can set `config.focus` to the same value.
`CompilerLabView.markStale(host)` adds one update notice to existing results;
repeated edits do not produce repeated live announcements.
`CompilerLabView.createRulesEditor(host, settings, {onChange})` returns
`getValue()`, `setValue(settings)`, and `destroy()`; programmatic `setValue`
does not emit a change. Chapter tokenizer settings are initially collapsed.
JSON markers under `[data-compiler-lab]` auto-initialize; dynamic owners call
`destroyWithin` before replacement and `initFrom` afterward. Inline edits are
session-only. See `docs/compiler-lab.md` for limits, examples, and lecture mapping.

## 4. Architecture map

### Optional browser language-model add-on

- `_includes/tutorial-llm.html` and `css/tutorial-llm.css` own semantic controls and theme/print styling; `js/browser-llm/view.mjs` updates state and measured download progress. The panel starts with the specification and expandable function requirements. Show one primary action (download or generate); keep **Check Python** usable without a model. Cached models load automatically before generation or conceptual feedback, with a spinner beside the live preparation status; reduced motion stops its animation. No separate load action is needed. Automatic loading is cache-only: eviction returns to explicit download. Cancel, edits, and navigation stop preparation as well as generation. Byte/percentage download progress and Cancel stay beside the primary action. Engine selection, device details, comparison, unload, and deletion live in the native **Model & storage** disclosure, which remains accessible on non-exercise steps. Generated code requires explicit application, and feedback is revealed only when present.
- `program-generation.mjs` requests a complete self-contained file, then invokes `python-completeness.mjs` via `inspectLlmProgram` before application or behavioral checks. The non-executing Python inspection catches unresolved global names and static imports of external/tutorial modules while allowing builtin and explicit standard-library names, closures, and recursion. At most one regeneration receives public prose/interface and source-derived diagnostics only; never send hidden cases, original source, or behavioral failures to repair prompts. Remaining incomplete files cannot be applied or behaviorally checked. The read-only inspection may show the rejected final attempt. Keep the context limit at 4,096 tokens; structural completeness does not prove runtime correctness.
- `specification-exercise.mjs` reports prose-check outcomes as **Checks passed**, **Did not pass** (behavior mismatch, syntax/runtime failure), or **Not checked** (unfinished generation or unavailable checks). Missing generated helpers are rejected before behavioral checking; the original and earlier runs cannot supply them. Clear the previous check status when prose/files change or the learner changes steps. Continuing a mission is not evidence of passing a generated-program check.
- `tutorial-addon.mjs` owns session-only specification state, explicit code application, and cancellation on edits/navigation. `js/tutorial-llm.js` bridges revision snapshots and bounded checks into the existing Python worker ownership. `tutorial-code.js` only calls lifecycle hooks and excludes simultaneous ordinary tests during these checks.
- `capabilities.mjs` probes without model fetches; `runtime.mjs` selects an adapter, owns one worker and origin-wide model lock, and requires activation before a new format download.
- `storage.mjs` streams files into the exact vendor data caches and coordinates complete/partial deletion across tabs. No learner draft is stored with model data. `/cookies/` and Delete everything use the same deletion API.
- `worker.mjs` lazily imports WebLLM/wllama/ONNX adapters with pinned hosted runtimes after acquisition. The fixed model, immutable URLs, byte counts, and executable integrity are in `catalog.mjs` and `js/vendor/browser-llm/provenance.json`. Do not silently substitute a larger model or fetch a second format to benchmark it.
- `js/pyodide-worker.js` accepts opt-in `captureOutput` on silent `runCode` requests and returns at most 16 KiB of stdout; ordinary silent requests still discard it. This carries only the structured check summary.
- `checks.mjs` sees hidden commands; `prompts.mjs` sees only public interface/specification and allowlisted conceptual categories. Generated code is never automatically applied or executed. Failures do not prove that prose is wrong.


### 4.1 Layouts

Tutorial, instruction-popout, and print layouts load
`js/keyboard-shortcut-labels.js`. In instruction Markdown, use
`<kbd><abbr data-platform-modifier title="Control" data-no-tooltip="true">Ctrl</abbr>+Enter</kbd>`
for a platform-aware primary-modifier hint. The helper shows `⌘` with the
expansion `Command` on Apple platforms, including dynamically inserted steps;
other platforms retain `Ctrl`. This changes labels only, not key bindings.

- **`_layouts/tutorial.html`** (~700 lines) — the live, interactive layout.
  Wires `TutorialCode` (from `js/tutorial-code.js`), injects the parsed YAML
  config as JSON, sets up the navbar (Reset, Solution in instructor mode,
  Print, Read Aloud, Dark mode toggle), and instantiates the Monaco editor
  + chosen backend. Read Aloud stops when `document` receives
  `tvm:stepchange` (`detail: { stepIndex }`). `TutorialCode` dispatches it
  once per committed step load, after the readiness barrier; superseded and
  failed loads do not dispatch. `UMLTutorialEditor.loadStep` dispatches the
  same event. Page scripts that react to navigation listen for this event.
  The Read Aloud button follows the player state: `updateBar()`, which runs
  on every player change, renders it as **Stop** (`.is-reading`) while
  speech plays or is paused and as **Read Aloud** otherwise. Its `aria-label`
  starts with the visible label (WCAG 2.5.3), and its tooltip changes with
  it. Speech starts asynchronously, so a click handler must not set the
  label itself. The reading-state colors live in `css/tutorial.css`;
  `_layouts/sebook.html` follows the same pattern ("Stop Reading", styled in
  `css/sebook-theme.css` for both themes). `tests/read-aloud-button.spec.js`
  covers both layouts.
- **Confirmation dialogs** — `_includes/confirmation-dialog.html` loads the
  shared `js/confirmation-dialog.js` and `css/confirmation-dialog.css` once per
  page, including when the UML editor also uses it. Tutorial Reset, UML
  Reset/Empty/Example, Remove All Elements, and disabling Auto-save use
  `SebookConfirmation.confirm({ title, message, confirmLabel, cancelLabel?, trigger? })`.
  It returns a Promise that resolves true only after explicit confirmation.
  The custom HTML dialog uses the modal top layer inside the active fullscreen
  element (or body), makes the background inert, focuses Cancel/No first,
  confines Tab, and restores trigger focus when dismissed. Escape and backdrop
  clicks cancel without closing the underlying fullscreen view. Disabling
  Auto-save still turns saving off immediately; only Yes deletes saved work.
  Keep the already-confirmed `UMLEditor.resetCurrentDiagram({confirm:false})`
  path synchronous, and snapshot Undo only when the reset is confirmed.
  Dialog styling covers both themes and hides dialogs/backdrops in print;
  no browser `confirm()` or new persistence keys are used.
- **`_layouts/print-tutorial.html`** — the static, printable
  view. Renders every step's instructions, files (Rouge-highlighted),
  quizzes (with correct answers visibly marked), and solutions (hidden
  unless `?instructor-mode=true` is in the URL). Starter and solution files
  without `language` (or `print_language`) print as escaped `<pre>` text, so
  file text such as `List<String>` or `<script>` appears literally; keep
  escaping any raw `file.content` that `_includes/tutorial-print-content.html`
  emits (`scripts/tests/tutorial-print-content.test.js`). The Print button on the
  live tutorial redirects to `<live-permalink>/print?autoprint=1` (preserving
  `?instructor-mode=true` if set).
  On narrow screens, authored UML figures retain their measured readable width
  in keyboard-scrollable containers; do not apply the generic responsive-image
  `max-width: 100%` rule to those SVGs. Paper printing still fits diagrams to the
  page. Print surfaces remain light even when the saved site theme is dark.
  Each printed ArchUML diagram (instruction fences and diagram-challenge
  replies alike) is named by `UMLAutoDescribe.describe(type, source)`, the
  same text alternative the live Diagram pane uses. Production builds
  pre-render them with that name (`_plugins/uml_static.rb`). In development
  builds the deferred bundle's own auto-init draws every fenced block before
  `js/uml-auto-describe.js` loads, bypassing its `renderAll` and
  `applySvgAccessibility` wrappers; the describer then names those figures
  from `UMLShared.figureSource(container)`, which the bundle records for each
  figure it draws. `tests/uml-design-questions-tutorial.spec.js` checks every
  printed name.
  Authored ArchUML wrappers can supply contextual captions with
  `data-uml-caption`; a nonblank attribute overrides a leading `caption:` in
  the diagram source. Check that these captions remain visible in live and
  print views, especially when they explain omitted classes or operations.

For `shell-pipeline` only, live and print layouts evaluate the instruction
string through the existing `liquid` filter before `markdownify`. This supports
shared fenced manual references such as
`{{ site.data.shell_command_manuals.sed }}` and its `awk` counterpart;
keep the reference immediately before the first example using the command.
The rendered instruction HTML also reaches the ordinary instruction popout.
The print view includes a command writing area (empty when `shell_command` is
empty or omitted) and renders
`solution.command` inside the existing instructor-only solution block.

Both layouts load pinned Mermaid 11.16.0 followed by `js/mermaid-theme.js`.
Use `SebookMermaid.render(root)` after Markdown is in the DOM; do not initialize
Mermaid separately or override the shared palette. This helper returns a
Promise that settles after rendering. The print layout renders its static
fences on `DOMContentLoaded`, opens its instructional disclosures, and awaits
that Promise before `autoprint=1` opens the print dialog. Live prediction
reveals remain closed. Its existing `print-light-mode` policy also applies
to the diagrams.

The live, instructions-popout, and print layouts also load
`js/object-reference-graph.js`, `js/object-reference-code.js`,
`js/object-reference-print.js`, then
`js/object-reference-lab.js`, plus `css/object-reference-lab.css` for the inline
labs in §3.4. Load their stylesheet
before `css/print-light.css`. Dynamic instruction rendering calls
`ObjectReferenceLab.destroyWithin(root)` before replacing its content, then
`ObjectReferenceLab.initFrom(root)` after inserting the Markdown HTML. The
initializer returns a Promise and renders lookup/mount failures inside the
affected lab. Main step readiness and automatic printing await that Promise;
printing opens newly mounted explanation disclosures after initialization.
Tutorial destruction disposes active lab resources. Page hiding cancels a
pending run and pauses replay while retaining controls for browser history
restoration. In the instructions popout, navigation/progress snapshots refresh
the controls and test panel without replacing an unchanged step's HTML; this
preserves edits and replay position. A changed step index or instruction body
disposes the prior lab and initializes the new content.

For Mermaid instruction fences, a leading `%% caption: ...` line becomes a
visible figure caption and the image's accessible name. Add `accTitle:` and
`accDescr:` after the diagram directive to describe its structure and meaning;
the helper preserves Mermaid's description on the outer image role so assistive
technology can reach it. Keep a useful prose explanation next to the figure.
When a fence is inside a disclosure, write `<details markdown="1">` so the
print view's Kramdown parser processes its Markdown as well as the live view.
The image wrapper becomes keyboard focusable when it overflows horizontally;
a resize observer updates this after resizing, printing, or opening a reveal.
Its rendered SVG exposes the measured width through `--mermaid-intrinsic-width`
for the shared diagram stylesheet.

Tutorial presentation is stylesheet-owned:

- The live layout loads `css/tutorial.css`, `css/tutor-chat.css`,
  `css/uml-diagram.css`, and then `css/print-light.css` so print remains
  light even when the live tutorial is in dark mode.
- The print layout owns its static print presentation in
  `css/tutorial-print.css` and also loads `css/print-light.css`.
- Root popout windows share `css/tutorial-popouts.css`; generated UML/Python
  workspaces use `css/uml-python-workspace.css`.
- Do not put static `<style>` blocks or `style="..."` attributes in tutorial
  layouts, popout HTML, or tutorial Markdown. Use CSS classes for authored
  presentation and initial hidden states; JS may toggle classes or set only
  genuinely computed runtime values such as pane sizes, progress widths,
  pan/zoom transforms, or user-derived CSS custom properties.
- On screens at or below 900 CSS pixels wide, `css/tutorial.css` uses normal
  document flow: the navbar, instructions, quizzes, editor, and output remain
  reachable by scrolling the page. Instruction and quiz regions grow with
  their content; code and output retain usable minimum work areas. Preserve
  that reflow at high zoom and at 320 by 256 CSS pixels rather than trapping
  content below fixed-height chrome. Desktop panes and print keep their
  separate layout rules.
- Active file tabs reveal themselves by changing only their own tab strip's
  horizontal scroll. Avoid `scrollIntoView` here: it can move the document
  away from the lesson on initial load when the editor is below the fold.

### 4.2 Page-pair convention

Every real tutorial has two `.md` files in `SEBook/`:

```
SEBook/<section>/<slug>-tutorial.md                # layout: tutorial
SEBook/<section>/<slug>-tutorial/print.md          # layout: print-tutorial
```

Both reference the same `tutorial: <key>` front matter. `<key>` is the
filename of `_data/tutorials/<key>.yml` (without `.yml`). The directory
form for `print.md` is required so the print view sits at a clean URL
(`.../foo-tutorial/print`).

A follow-up tutorial gets its own pair in the same section, with its own
`tutorial:` key. For example, `SEBook/architecture/c4-interfaces-tutorial.md`
and `c4-interfaces-tutorial/print.md` (key `c4-interfaces`) sit beside the C4
tutorial's pair. The live page adds `index_after: c4` (see §4.3).

### 4.3 The `/SEBook/tutorials` auto-index

Source: `SEBook/tutorials.md` (`permalink: /SEBook/tutorials`,
`layout: sebook`). The page iterates `site.data.tutorials`, joins each
entry to a page in `site.html_pages` with matching `tutorial:` and
`layout: tutorial`, drops anything where the YAML has
`exclude_from_index: true`, sorts alphabetically by title (a page with
`index_after: <parent key>` front matter sorts right after that parent), and renders a
card grid. **No manual list to maintain.** New tutorial → new YAML + new
page-pair → automatic listing.

### 4.4 Popout and generated-workspace windows

Six standalone `.html` files at the repo root, each a separate window that
synchronizes with the main tutorial via `BroadcastChannel` (see
`js/tutorial-popout-client.js` and `js/tutorial-popout-manager.js`):

- `tutorial-instructions-popup.html` — step instructions + quiz.
  While it is open, the main window's instructions panel shows the
  instructions rail (below) with **Bring instructions back**.
  Optional quizzes carry `allowSkip` in `quiz-show`; `quiz-skipped` requests
  navigation from the main runtime without recording a passed quiz. The main
  runtime accepts skip requests only for the current step when
  `require_quiz: false`. The final optional check offers Finish Review;
  `quiz-review-finished` mirrors the acknowledgment to the popout without
  claiming all tests or knowledge checks passed. Every step load in the main
  runtime posts `quiz-hide` before its `step-change`, because the popout's
  `step-change` handling never closes a mirrored knowledge check; choosing a
  step while a quiz is open therefore shows that step in both windows.
  The popout's **← Back to Step** posts `request-back-to-step`, and the main
  runtime then leaves its own knowledge check (`_hideStepQuiz`), so a
  reattached instructions panel shows the step. While a timed-practice step
  is locked, `_renderTimedPracticeLockout` posts `quiz-hide` and a
  `step-change` whose `stepData` is the practice break (without the countdown
  that only the main window updates), with `lockedOut: true`. Instructions
  snapshots carry the same view, so a popout opened during the break shows it.
  The popout then offers only Previous. The next ordinary step load clears it.
  Instructions snapshots and navigation messages include `hasQuiz` so Next opens the knowledge check
  on every visit, including a previously passed final quiz. Saved `quizPassed`
  records remain completion evidence for unlocks and timed practice; they do
  not suppress quiz entry in either window.
  A step's diagram challenge appears there read-only (version 1): the
  questions with the main window's current answers, disabled, under
  "Answer this diagram challenge in the main tutorial window." and a button
  that closes the popout. Instructions snapshots, `step-change`, and
  `nav-state` carry `challengeRecords` (the records map of §4.7) and
  `nextLockedLabel`; the popout re-renders the challenge when the records
  change. Next in the popout runs the same `_requestNextStep` as the main
  window.
- `tutorial-output-popup.html` — stdout / stderr / preview iframe. Prolog's
  Run output remains detachable; its separate Terminal view and query
  history stay usable in the main tutorial. The main Output mode then shows
  a detached-output notice and a Reattach Output control.
- `tutorial-debugger-popup.html` — shared debugger UI for enabled backends.
- `tutorial-pane-popup.html` — single editor pane (test or code file).
- `tutorial-tab-popup.html` — single code file in Monaco.
- `tutorial-graph-popup.html` — Git commit graph (SVG).

Popouts and the print layout have their own `<head>`, so each includes
`_includes/ai-training-opt-out-meta.html` (the site-wide AI training opt-out)
right after its `<title>`. A new popout must include it too;
`tests/ai-training-opt-out.spec.js` fails for any built page without it.

The tab and pane editor popouts share `js/popout/shared-editor.js`. Both can
receive more than one initial snapshot before Monaco finishes loading. Their
bootstrap starts the editor only once: the tab uses the newest pending file
snapshot, while the pane queues snapshot application until its one editor is
ready. Keep that guard when changing snapshot or Monaco-loading behavior so
duplicate editors and stale initial content do not appear.

The graph popout keeps its scroll region inert and out of the accessibility
tree while the disconnected overlay is present. A graph snapshot or update
reveals a named, keyboard-focusable region and hides the overlay; keep those
state changes together when changing the popout's message handling.

Each popout listens for state-snapshot, state-update, and step-change
messages on the BroadcastChannel and re-renders accordingly.

React preview iframes in both the main tutorial and
`tutorial-output-popup.html` deliberately omit the sandbox
`allow-same-origin` token. Their `srcdoc` therefore has an opaque origin and
learner code cannot read or mutate the tutorial page's DOM or browser storage.
Keep preview refresh and hot reload on the existing `postMessage` boundary;
do not restore direct parent access to iframe globals or documents.
Repository-authored assertion commands and results are the exception to that
public transport: `js/react-assertion-broker.js` creates a private
`MessageChannel` before learner scripts execute. The host accepts only the
first transferred port from a freshly-created preview `WindowProxy`, and every
preview rebuild replaces the iframe element so an older learner realm cannot
race the next handshake. The same channel carries Playwright-compat commands;
the assertion broker captures the agent's temporary command function before
learner code runs and deletes the global hook. Preview reset callbacks return
the replacement frame and port so `js/playwright-compat/runner.js` can adopt
both before constructing its next broker. Learner-authored Playwright spec
source is evaluated only in a fresh, dedicated worker created from a `data:` URL,
which the HTML Standard assigns a unique opaque origin. The host fetches the
repository-owned runner source, transfers a private `MessagePort` before any
learner code executes, and uses a host-thread watchdog to terminate the worker
when synchronous spec loading or a test callback exceeds its configured bound.
Reset requests, preview commands, and results use only that capability port;
success, failure, bootstrap errors, and watchdog expiry all close the port and
terminate the worker. Keep the `data:`-URL origin boundary: a same-origin worker
would regain access to origin-scoped storage such as IndexedDB. Never move
assertion commands, request ids, or results back onto public worker/window
messages; learner code can observe and forge public message traffic.
Each Playwright-compat test owns a disposable preview broker. A per-test timeout
settles the result but cannot synchronously cancel arbitrary learner promises,
so disposing that broker must make every later command from the losing chain
reject before it posts to the shared session port. Keep this boundary when
adding Playwright-shaped APIs; otherwise a delayed action from a timed-out test
can mutate the freshly reset preview used by the next test.

Preview preparation succeeds only after the same generation has reported its
initial render and supplied its private assertion broker. Do not substitute a
fixed delay or treat a deadline as success. `_rebuildReactPreview` callbacks
receive an error on timeout, replacement, cancellation, or destruction; callers
must handle it. Its optional fourth argument accepts `{signal, timeoutMs, testRun}`
(default deadline: ten seconds). Internal assessment rebuilds set `testRun: true`;
an external refresh cancels the active test. Saves defer preview patches while
tests own the document, then apply the current source after the run releases it.
Closing the broker rejects its pending React
assertions immediately, releasing their timers and listeners.
Playwright `run` also accepts an `AbortSignal`; abort terminates its worker and
pending commands. The host cancels on step navigation and destruction. Learner
Test and Test My Work share the preview exclusively, and results from changed
source snapshots cannot award credit. `freshPreview: true` means the caller has
already supplied a fresh preview: skip only the first redundant reset, retaining
isolation between subsequent tests. Do not reuse live application state to save
startup work.

`uml-python-workspace.html` is a separate generated-code workspace opened by
the UML editor's "Generate Python" action. It receives a one-shot
`postMessage` payload (`archuml-generated-python`) from the UML editor, then
boots the standard `TutorialCode` runtime with the `pyodide` backend,
Monaco, linter, live UML inference (`uml_diagram: true` in the right
Output/UML tab panel), and time-travel debugger enabled around the generated
`archuml_generated.py` file. It does not use URL payloads or add persistent
storage; it uses a short-lived `sessionStorage` key
(`archuml-generated-python-payload`) only to bridge the one-time
cross-origin-isolation reload. The editor also seeds, and the workspace may
mirror, the same temporary payload in `window.name` so the popup can boot when
COOP detaches the opener during that transition, then removes both copies as
soon as the workspace starts. Any
detached panes it opens reuse the normal `ttsync-<path>` tutorial popout
channel.

**Architecture Studio exercises are not tutorials.** An exercise in which students
repair a given architecture runs in the Studio itself, from
`_data/studio_exercises/<id>.yml` on a page with `studio_exercise: <id>`. It follows
this skill's rules for student text (step openers, `# Pedagogy:` comments, hints,
knowledge checks, a print page) but has its own format, runtime and replay test:
see [`docs/architecture-studio-exercises.md`](../../../docs/architecture-studio-exercises.md).

**Runtime-generated Architecture Studio tutorial.** The Studio's "Write and
run in Python" opens `/SEBook/tools/architecture-studio-run`, which builds a
`pyodide` tutorial in the browser from the design, on the
`uml-python-workspace.html` precedent; what the page and its generated config
contain is specified in
`docs/superpowers/specs/2026-12-05-architecture-studio-write-and-run-design.md`.
The runtime has no Studio-specific path: the program's files
(`studio_framework.py`, `studio_platform.py`, `studio_checks.py`, the design's
classes, `system.py`, `main.py`, the authored `design.arch`, `expected_results.json`) are
written to `/tutorial/` with the ordinary `write` message, Run sends `main.py`
through the ordinary `run` message, and each handler check is an ordinary
Pyodide test `command`. The platform drives the whole system on its own
simulated-time asyncio loop inside that run, setting Pyodide's browser loop
aside only for the run and restoring it afterwards, so later scripts in the
same worker see the browser loop as usual. Contracts the generated tutorial
relies on: the worker's working directory is `/tutorial` (set once at worker
start; `main.py` runs the experiment compiled from the authored DSL and reads
`expected_results.json` by relative path, and `__file__` is not defined for a `run`), and `/tutorial` must be on
`sys.path`, so the config carries the usual setup command
`import sys; sys.path.insert(0, '/tutorial')` (check commands add it
themselves). `scripts/tests/pyodide-worker.test.js` runs a generated program,
a check and a stub through the production worker and guards that ordinary
scripts afterwards behave exactly as in a fresh worker. The config comes from
the pure `js/architecture-studio/code-run-tutorial.mjs` (`buildRunTutorial`,
`runTutorialId`, `typeSignatures`, `carriedFiles`; unit tests in
`scripts/tests/architecture-studio-code-run-tutorial.test.js`): one step per
component type with handlers, then "Run the system"; every step lists the whole
program (type files editable, everything else `readonly`), `open_file` is the
step's type file, `run_file` is `main.py`, `tests` are the type's handler checks
(the final step's are every handler check, then the full-run comparison),
`solution.files` the reference solution; top level `backend: pyodide`,
`requireTests`, `autosaveType: files`, `debugger`, `linter`, `fileTree`,
`disableQuiz`. The page (`SEBook/tools/architecture-studio-run.html` +
`js/architecture-studio/run-page.mjs`) receives the design DSL by `postMessage`
(`run-handover.mjs`), keeps it in `sessionStorage`
(`architecture-studio-run-payload`) for reloads of that tab (read only on a reload or
the isolation reload, so a copy inherited from the opener is never taken), runs the engine in
the Studio's `worker.mjs`, and before the first open of a changed design copies
the files of unchanged types from the most recent earlier tutorial of the same
design name (index `architecture-studio-run-designs`) into the new
`tutorial-progress-<id>`. Print is a copy the page builds on `beforeprint`
(instructions, editable files, last output, last comparison). The config sets
the opt-in options `syncFilesOnRun`, `testDetails` and `interruptibleRuns`
(§3.1); the page adds `onRunComplete`, reads `comparison.json` (written by
`main.py` after each compared run, removed at its start) and shows it as a
table (Metric, Python run, Simulator, Verdict, Reason).
`tests/architecture-studio-run.spec.js` covers the page.

### 4.5 JavaScript runtime

- **`js/monaco-loader.js`** — shared local Monaco loader for tutorial and UML
  chapter editors. Load it before `tutorial-code.js`; the tutorial calls
  `SEBookMonaco.load()` after its xterm prerequisites, then registers its
  additional language grammars and themes as before. Chapter labs start in
  Python by default and expose Python/Java/C++/TypeScript with the built-in language grammars.
  Chapter language tabs follow the shared `js/sebook-code-preferences.js`
  preference (`sebook-code-language`); code drafts remain in memory.
  This preference does not change a tutorial step’s authored language or backend.
  Chapter hosts use `loadLanguages(ids)` to await their lazy tokenizers before
  creating editors. It warms each grammar once with Monaco's public colorizer;
  tutorial `load()` keeps its existing custom-language registration sequence.
  Chapter editors also refresh visible model tokens with `colorizeModelLine`
  after edits, language switches, and scrolling so highlighting does not wait
  for Monaco's idle background tokenization. Chapter editor height follows
  Monaco's content height (including wrapped lines and the host border), so
  edits, language changes and narrow screens do not require internal scrolling.
  Chapter labs turn off Monaco's own TypeScript validation; `js/source-check.js`
  reports syntax and semantic problems as markers instead, checking each source
  as its own module (forced module detection). This is configured by the
  chapter adapters, not the shared tutorial loader.

- **`js/uml-live.js`** — shared source-to-UML client for tutorials and SEBook
  chapter labs. Load it before `tutorial-code.js`. `createClient()` owns lazy
  analyzer loading, per-client worker queues, local fallback, SVG text
  measurement, atomic SVG replacement and accessible descriptions; dispose it when the
  tutorial is destroyed. The tutorial supplies source snapshots, hide flags,
  layout preference and stale-result guards, then applies its own colors and
  zoom. Rendering uses an off-screen staging copy, so `render()` sizes a bare
  `layout compact` for the target's content box (its max-height when it has one)
  through the lazily loaded `js/archuml-compact-pane.js`; the staging geometry
  sent to the worker is unchanged for every other layout.
  ArchUML remembers finished compact drawings in memory (`UMLCompactMemo`, 32
  entries, keyed by the parsed diagram, colors, pane and a text-measurement
  fingerprint), so a repeated compact render does not search again.
  `uml-worker.js` swaps in the page's measured text widths for each render and
  must extend `UMLShared.textMeasurementFingerprint` with that table for the
  same span; otherwise the worker serves drawings sized for other widths.
  Chapter controls in `uml-code-lab.js` expose Python/Java/C++/TypeScript.
  Load `js/uml-view-controls.js` with `css/uml-view-controls.css` on every
  inference host. Native **Design focus** / **Implementation details** buttons
  select a projection of the current raw analysis through synchronous
  `client.project(result, {language, view})`; view changes never edit source,
  rerun inference, or change grading inputs. Tutorials and chapter labs start in
  Implementation details. Tutorial introductions explain that students match this view and use Design focus as a reference.
  Tutorial viewers omit the repeated help paragraph; chapter controls retain it.
  Design focus maps primitive types and omits empty no-argument constructors
  and no-result suffixes in class diagrams. Constructors with parameters or
  behavior remain visible; sequence calls and control flow remain intact.
  Python names hide privacy/dunder markers while retaining UML visibility and
  internal snake_case; constructors use their owning class's name.
  Unknown types are not no-result types. Fullscreen shares the current selection.
  The pure projection belongs to `js/uml-diagram-views.js`; recognized type and
  member-name positions change, including sequence reply types and method labels.
  Design focus also projects recognized conditions, loops and assignments into
  common SEBook pseudocode through `js/uml-expression-views.js`
  (`UMLExpressionViews.projectSequence`, `projectExpression`, `projectLoop`).
  UML does not prescribe an expression language; these labels are a book convention.
  List types use `Sequence<T>`; recognized sequence values use square brackets
  and ordinary string values use double quotes. Opaque literals retain source notation.
  Analyzers may attach `sequenceLoopConstants` for bounded static folding of
  supported literal values and arithmetic. Design focus uses proven iterable
  values without executing code or unrolling loops. Mutation, uncertain bindings,
  or conflicting/unknown occurrences of the same raw loop header retain the name.
  Keep this evidence with raw results across workers and popouts; Implementation
  details and grading continue to use the original source expressions.
  Protocol behavior, relations, control flow, warnings and source maps retain their meaning.
  Boxed Java primitives preserve nullability; C++ unsigned integers preserve the
  nonnegative constraint. Equivalent-looking views do not prove equivalent code.
  `uml-popup.html` receives raw results plus `language`, `diagramView`, and
  `classLayout` on the existing `uml-sync-*` channel; `uml-view-change` synchronizes
  selection back to the host. The generated Python workspace uses these same
  controls. No new persistence key, completion rule, or YAML option is added.
  **Source links.** Inferred diagram elements link back to their code
  (`js/uml-source-links.js`; contract in `docs/uml-code-labs.md` "Source
  links"). The analyzers return `classDiagramSources` / `sequenceDiagramSources`
  (per-line `{ file, startLine, endLine }`) beside the syntax. Clicking a class,
  member, relationship, lifeline or message in the pane, the fullscreen viewer
  (which closes first) or `uml-popup.html` (which posts `uml-source-reveal`)
  runs `_revealUMLSource`: it opens the file's tab and marks the lines with a
  gutter bar and a frame until the next highlight or edit, without moving
  focus. Only files open in the step's editor link (`revealableFiles` travels
  in `uml-update`). A collapsed "Code locations" list below each diagram gives
  the same links as buttons for keyboard users. Python, Java and
  JavaScript/TypeScript provide ranges; C++ diagrams do not link yet. No YAML
  option is needed.
  TypeScript uses the compiler AST, supplied-file symbols and type checker in
  `uml-analyzer-js.js`. Both worker and main-thread fallback load the pinned
  local compiler and ES2022 declaration map `lib-map.js` from
  `js/vendor/typescript/5.9.3/`; imports never fetch files and code never executes.
  The checker infers missing field and method return types, including declared
  fields initialized from typed constructor parameters and getters returning
  those fields. It uses `noImplicitAny` and `strictNullChecks`; assignments only
  in an ordinary initializer method do not infer an untyped field. There is no
  handwritten type solver. Explicit annotations retain precedence. Inferred
  `any`, `unknown`, unresolved type parameters and partial unknowns are omitted;
  resolved unions, collections and nominal identities remain visible. ES2022
  built-ins are supported; DOM and unsupplied package types are unavailable.
  Type enrichment preserves canonical class names and changes class-member
  display only, after relationship classification. Sequence identity, calls
  and reply evidence retain their existing rules. Keep the compiler and
  declaration map pinned together with provenance, licenses and checksums.
  Syntax diagnostics include file/line/column and clear on a corrected edit.
  Python live analysis obtains missing field and method return types from
  pinned `browser-basedpyright` 1.40.2 through `js/uml-python-types.js`.
  `uml-worker.js` awaits that evidence before calling the synchronous Python
  structural extractor with `options.inferredTypes`; the extractor retains
  explicit annotations, relationships and sequence-analysis rules. For example,
  an annotated parameter can determine a stored field's type and an unannotated
  getter's return type. Inferred `Any`, `Unknown`, `Unbound` and unresolved type
  variables, including partial unknowns, leave the type blank; fully resolved
  unions remain visible. This is static type inference, not execution or runtime
  enforcement. Python worker startup and type-analysis failures reject analysis
  and remain visible; the shared client does not use a main-thread structural
  fallback for Python. Other languages retain their existing local fallback.
  Keep the library in its versioned local vendor snapshot with provenance,
  licenses and checksums; the adapter verifies the worker digest before execution.
  Source is never sent to a remote checker. No YAML
  option or persistence key is added. See `docs/python-uml-type-inference.md`
  for the dependency decision and the distinction between return types and
  sequence return identity.
  Both hosts use the same
  `uml-worker.js` and analyzers. The worker and fallback load
  `uml-sequence-diagnostics.js` before analyzers. Analysis returns
  `sequenceWarnings: [{code, message}]` separately from blocking `errors`.
  Known approximations (recursion/depth truncation, unresolved calls, deferred
  execution, unsupported syntax, ambiguous dispatch, and control-flow gaps)
  include a warning note in sequence syntax, so tutorials, popouts, and exports
  retain it. Python excludes unresolved free functions and known primitive receivers
  from object-call warnings, while still traversing receiver/argument expressions.
  Shadowed builtin names and uncertain reassignment retain member-call warnings.
  Chapter labs also announce warnings in their status region.
  Warnings also remain in the brief and verbose accessible descriptions. A work
  limit returns a blocking sequence error with no partial sequence; expression
  traversal and calls count toward the budget as well as statements. Distinct
  allocations in repeated Java/TypeScript invocations get distinct lifelines.
  Java binds actual object arguments; Java/TypeScript/C++ joins retain a definite
  receiver only when the considered paths agree, otherwise warning with `identity`.
  Bounded return summaries preserve receiver/parameter identity through local
  aliases and agreeing returns guarded by supported side-effect-free conditions.
  Fields, fallthrough, differing origins, loops, exception flow, and deferred or
  unsupported constructs supply no summary evidence. C++ requires borrowed
  pointer/reference returns and borrowed parameters for parameter aliases;
  value copies are not assumed to alias their source.
  Java syntax preview can select a unique fixed-arity match. In a Java tutorial,
  matching compiler bindings resolve overloads and varargs for that revision.
  The receiver still needs sufficient evidence to identify a runtime implementation.
  Python/TypeScript class classification retains inherited behavioral methods.
  `js/uml-return-summaries.js` owns the shared bounded origin analysis; adapters
  own syntax/scoping and call resolution. Return identity does not prove purity.
  Keep calls and conditional fragments visible: identity evidence is not a runtime trace.
  C++ branch snapshots include object-field bindings. Java/TypeScript/C++ loop
  headers preserve initialization, check, body, increment, and recheck order.
  TypeScript logical operands and ternaries use conditional fragments. Java
  finally follows try/catch; Java/TypeScript switch selectors are evaluated first.
  Python/TypeScript capture receiver and argument identities in evaluation order.
  Python short-circuit state joins warn when field identities disagree; loop targets
  discard stale bindings. Java handles multiple local declarators and places else-if
  predicate calls inside the preceding false branch, including unbraced nested bodies.
  C++ direct/list initialization preserves borrowed references; nested blocks propagate
  abrupt completion. Unsupported value copies, nested allocation expressions, and
  approximate continuation after conditional/loop exits retain warnings.
  Recursion warnings do not claim that termination has been proved impossible. See `docs/uml-code-labs.md` for the contract.
  Worker operations have a ten-second deadline. A timeout terminates the
  worker and runs the newest queued edits in a replacement; timed-out work
  never retries on the main thread. Java parameter, enum, and statement
  parsing must advance through incomplete editor input, including array
  dimensions written after parameter names.
  Sequence calls to known instances preserve the named receiver, even when
  several objects share a class; self-calls stay on the current lifeline.
  Java and TypeScript preserve known object identity through simple reference
  declarations and assignments; bindings are scoped to each followed method.
  TypeScript also binds supplied arguments and isolates branch scopes; receiver
  identity survives a join only when all considered paths agree. Uncalled
  callbacks are skipped, and finally calls follow try/catch alternatives.
  Diagram text alternatives distinguish separate fragments with equal guards
  and preserve unspecified multiplicities rather than inventing a bound.
  Python also propagates aliases, supplied object arguments and per-owner field
  bindings; fresh allocations stay distinct and proven returned aliases retain identity.
  Its call walk includes predicate/iterable calls and preserves short-circuit evaluation;
  a guard method call appears before the corresponding `alt`/`opt` choice.
  Constructor arguments and chained receivers are visited before their consumers.
  Python nullable annotations (`Optional[T]`, `T | None`, supported quoted and
  qualified forms) infer `0..1`; optional collections still describe many
  elements. A direct field assignment from an annotated Python parameter carries
  that parameter's multiplicity; repeating the same field annotation adds no
  information. Keep wider or otherwise necessary field annotations, and preserve
  explicit method return contracts in tutorial examples. Java nested/qualified generic wrappers and C++ ownership wrappers
  preserve the contained relationship's multiplicity. For associations and
  shared aggregation, field types constrain targets per source object only;
  Java/C++/TypeScript leave the reverse multiplicity unspecified rather than
  imposing one owner. Authored targets must not invent that ownership bound.
  Fields sharing a target retain separate relationships/cardinalities with role labels when needed;
  Python and TypeScript union annotations retain all known alternatives.
  Java reference-array allocation creates slots, not owned elements: an
  initialized `Part[]` stays an association with many-valued multiplicity.
  Supplied-source symbol resolution handles imports, aliases and scoped names,
  with distinct diagram identifiers for colliding declarations. Unresolved or
  ambiguous references never select an unrelated same-named type or object.
  Python `try`/`else`/`finally` retains cleanup calls and pending transfers;
  calls after a guard exit stay on the continuing path. Python, Java and
  JavaScript/TypeScript sequence expansion stops after 2,000 statement visits
  (C++ allows 5,000), with a diagnostic and no partial sequence;
  class inference remains available. Inference remains
  bounded: unavailable sources, dynamic dispatch, exact exception paths and
  domain ownership semantics still need review. See
  `docs/uml-code-labs.md#inference-limits` before using inferred text as a grading oracle.
  `uml-analyzer-cpp.js` uses Java's lightweight parser/inference approach for
  C++ classes, access sections, ownership hints, and a bounded call walk from
  free `main()`. Supply headers and source files together via `uml_files`;
  `.cpp/.cc/.cxx/.c++/.C/.hpp/.hh/.hxx/.h` select C++. Includes/macros are not
  expanded, templates are not instantiated, and code is never executed.
  The editor detects C++ for the C++-specific extensions as well; ambiguous
  `.h` retains the existing C grammar unless the file specifies `language: cpp`.
  The shared UML editor include waits for its selected diagram renderer at
  startup; a missing optional type must not block the available types.
  The previous-step diagram preview applies the shared accessible description
  and read-only image role after rendering, keeping keyboard scrolling available.

- **Shell pipeline modules** — after `tutorial-code.js`, the live layout loads
  `tutorial-shell-command.js` and then `tutorial-shell-pipeline.js`. The first
  owns the accessible per-step command textarea, command revisions, draft
  restoration, and invalidation of stale completion credit. The backend adapter
  installs TutorialCode methods, snapshots the command plus editor model
  contents/versions, and lazily imports `shell-pipeline-client.mjs`.
  The client owns the terminable `shell-pipeline-worker.mjs`; the worker uses
  `shell-pipeline-runtime.mjs` for fresh virtual filesystems and
  `shell-pipeline-grading.mjs` for generic output/preservation checks.
  `shell-pipeline-hints.mjs` uses the interpreter's public `transform().ast`
  API in the worker to analyze a single pipeline without executing it. A
  check batch caches that analysis with its command snapshot; TutorChat
  evaluates structural conditions only for that same source. The shared
  hints module evaluates conditions on the main thread without importing
  the interpreter there. Malformed/unrecognized conditions fail closed.
  `_data/shell_command_manuals.yml` supplies both chapter/tutorial references
  and the worker's `man cut` / `man sed` / `man awk` adapter via `config.shellManuals`.
  `css/tutorial-shell-pipeline.css` owns presentation in both themes; the
  ordinary tutorial runtime retains controls, tests, hints, and progression.
  Bundle the pinned `just-bash/browser` entry locally with
  `npm run build:shell-lab`; see `docs/shell-pipeline-compatibility.md` for
  supported commands and the dependency audit boundary.

- **Compiler lab modules** — `compiler-lab-core.js` is the independent regex,
  EBNF, and AST engine. `compiler-lab-worker.js` and `compiler-lab-client.js`
  isolate and bound each request. `compiler-tutorial-adapter.js` snapshots the
  three editor files and assesses declarative checks. `compiler-tutorial-editor.js`
  binds the rules table and persistent source field to those file models. `compiler-lab-view.js`
  renders tokens and every distinct tree for both tutorial and chapter hosts.
  Compiler print views parse the authored tokenizer JSON with the
  `compiler_settings` Liquid filter and render `compiler-rules-static.html` as
  a read-only token table, for both starter and solution files. The
  `compiler-file-label.html` include gives those files the same human-readable
  names as the editor tabs, without exposing JSON paths or projection settings.
  The chapter fallback uses the same table, so regexes and token order
  come from the original settings instead of a second authored copy.
  The tutorial runtime owns controls, draft persistence, and progression;
  these modules do not duplicate those responsibilities. See §3.5.

- **`js/tutorial-code.js`** — the unified tutorial runtime. Editor
  management, file I/O, test execution, autosave / restore, step
  progression, quiz gating, debugger sync. Where most behavioral changes go.
  For mixed-backend tutorials, the runtime resolves the active backend as
  `step.backend || backend || "v86"`, initializes each supported backend
  lazily, and runs supported `setup_commands_by_backend[backend]` entries
  when that backend boots. Later eligible backends may prewarm in the
  background. When a tutorial mixes multiple worker backends, such as `cpp`
  and `pyodide`, changing language terminates the previous worker, invalidates
  its readiness, initializes the requested worker, and restores the host's
  mirrored source files. The other worker backend is not prewarmed: replacing
  an active interpreter in the background would lose state and increase memory
  pressure. Compiler files and ordinary Python setup must therefore be
  reconstructible when revisiting a language. The active
  backend is switched before step file sync, Run, Test My Work, Reset, and
  Solution application. Mixed runtime UI keeps both the output panel and React
  preview panel in the DOM, toggling the inactive one with `hidden` so it is
  not exposed to assistive tech. Theme changes always update editors and
  terminals, but rebuild the React preview only when the active backend is
  `react`. `usePreview` records mixed-tutorial capability, so it must not cause
  Python, Markdown, or other active-step files to execute in the hidden React
  frame. Existing single-backend tutorials keep using
  top-level `setup_commands`.
  Backend initialization and restart promises are cached only while pending;
  successful, failed, invalidated, and superseded transactions must all release
  their cache entries. Background prewarming passes immutable loading-display
  options into its own initializer instead of mutating a shared suppression
  flag, so overlapping foreground initialization always retains its loading
  state. Fatal worker events carry the failed backend identity. If that backend
  is visible, the runtime reconstructs it immediately; if it is parked behind
  another mixed-backend step, the runtime invalidates it and rebuilds it lazily
  when the learner returns. Never infer the failed worker from the currently
  visible panel.
  WebContainer boot and shell-command handshakes are bounded. Module, boot, or
  workspace-initialization failure tears down any partial or late runtime before
  selecting the browser fallback. Authored WebContainer setup failures do not
  fall back because doing so would silently skip required tutorial state.
  WebContainer initialization owns an abort signal across module loading, boot,
  workspace creation, terminal startup, and global setup. Disposal rejects that
  initialization immediately, releases boot/setup deadlines, and kills late
  processes or runtime instances. Intentional cancellation never selects the
  browser fallback; generation checks also prevent an obsolete failure or
  asynchronous teardown from replacing a newer runtime.
  Global setup, first-visit step setup, background shell work, and `step_dir`
  validation share one serialized command queue; each call awaits process exit
  and output drain, rejects on timeout or nonzero status, and leaves the queue
  usable after failure. Do not reintroduce fire-and-forget terminal writes or
  fixed delays for lifecycle commands.
  WebContainer Node entry files are normalized within the tutorial workspace
  and passed to `node` relative to the active `/tutorial` working directory
  (including a validated `step_dir`). Reject paths that escape that workspace;
  WebContainer's mounted filesystem does not reliably resolve host-style
  absolute `/tutorial/...` entry arguments. Prefix root-level filenames that
  begin with `-` so Node cannot interpret learner file names as CLI options.
  Live UML rendering depends on `UMLShared.applySvgAccessibility` from the
  ArchUML bundle. The hook must put `role="img"`, a usable accessible name,
  and an SVG `<title>` on each rendered SVG; `js/uml-auto-describe.js` wraps it
  to replace both the fallback name and title with a model-specific description.
  Figures the bundle drew before the describer loaded (its auto-init of fenced
  blocks) are described from `UMLShared.figureSource` instead (see §4.1).
  Step navigation is one serialized transaction with a single coalesced
  pending destination: the first idle `loadStep()` still updates its UI
  synchronously, rapid later requests discard intermediate destinations, and
  only the latest request may commit visited/hash/autosave/timer state.
  `start()` returns the initial lifecycle promise: it must not resolve until
  the selected step (including any saved-progress restoration), prompt, and
  loading state are ready. Callers may safely perform initial UML or other
  derived-view refreshes in `start().then(...)`; do not detach the `loadStep()`
  or restore chain from that promise. Initialization and restoration failures
  render the runtime's visible error state and reject this promise; layout
  entry points that intentionally start in place must catch that rejection
  after letting the runtime own its user-facing error message.
  The live UML pane (`uml_diagram: true`) cannot analyze while
  `_suppressAutoSave` is set, which `loadStep()` holds until the step is
  ready. A `_refreshUMLDiagram()` call in that window records
  `_umlRefreshPending`; the step-ready callback runs it through
  `_flushPendingUMLRefresh()` once suppression is lifted, and a saved-work
  restore refreshes from `_applySavedFiles` instead. The first visit, every
  step change, and a reload must show the diagram without Refresh; this is
  pinned by `tests/tutorial-uml-initial-render.spec.js`.
  Run is likewise one atomic transaction acquired before backend initialization or
  file sync; the inline `test_file` action, Run button, popout, and
  Ctrl/Cmd+Enter requests share that guard and both execution buttons remain
  disabled until the identity-matched transaction settles. Every backend must
  settle it on success, failure, Stop, or timeout.
  React hot reload sends source and style patches into the opaque-origin
  preview with `postMessage`; the parent runtime must not inspect frame globals
  such as `Babel`. The preview announces its generation as ready only after its
  ordered Babel script end-marker and initial React render have settled; until
  then the parent retains only the latest source/style patch for that generation.
  Repository-authored React `tests[].command` checks execute inside that preview
  through the private capability port installed by
  `js/react-assertion-broker.js`. The broker receives only a restricted `frame` facade
  (`contentDocument` and `contentWindow` for the preview itself), stripped
  learner `code`, an `assert` helper, and the learner `files` map. Never pass
  parent DOM nodes, storage, or other host-page capabilities through it. Keep
  the broker script before Babel and every learner-authored script in the
  generated `srcdoc`; its closed-over port is the trust boundary that keeps
  commands and results invisible to learner `message` listeners while still
  allowing interactive assertions to click and inspect the live React DOM.
  Timed practice is opt-in per step with `max-time` (minutes) and optional
  `lockout-time` (minutes, default 60). The countdown remains visible in the
  step nav while the step or quiz is active; at one minute or less it uses a
  heartbeat animation unless the site/OS reduced-motion preference is active.
  Active timed steps include a learner control to add five minutes while the
  countdown remains visible. If a step reaches its lockout screen, that step
  stays locked until the cooldown ends; students may still revisit earlier
  unlocked steps while waiting.
  The runtime stores deadlines and lockout windows in
  `localStorage["tutorial-time-practice-<id>"]` so refreshing the page does
  not reset an attempt. Older stored `timerDisabled` entries are ignored and
  removed on the next load so stale state cannot hide the countdown. When time
  expires, only that step is locked until the lockout ends.
  `applySolution()` returns a Promise; tests and runtime code that reveal
  solutions must await it before running step tests or advancing state, and it
  must wait for any active first-visit `setup_commands` chain before it mutates
  files or runs solution commands. In v86, it also uses a no-op shell prompt
  barrier before applying the solution; keep that barrier when editing this
  path so setup input cannot race with solution input. Setup and visible
  solution batches may contain multi-command Git workflows, so keep their
  timeouts long enough for the shell prompt to return instead of resolving
  against a partially applied repository state. Dynamic Bootstrap tooltips in
  this runtime intentionally wait 1 second before showing on pointer hover to
  keep dense tutorial chrome from flashing incidental boxes during cursor
  travel; keyboard focus still shows them immediately because focus is
  deliberate navigation. When keyboard focus leaves a tooltip trigger, hide
  its tooltip immediately without a fade so it cannot cover the next focused
  control. Preserve the hover grace period when the pointer is travelling
  from a trigger into its tooltip, and keep Escape dismissal available.
  `js/monaco-focus-exit.js` supplies the Escape-to-leave-editor behavior
  promised by the Monaco accessibility labels in both the main tutorial and
  code popouts. Monaco's suggestion, find, rename, parameter-hint, and snippet
  interfaces handle Escape first; otherwise focus moves to the next page
  control. Code popouts place a Close window button after the editor so that
  focus has a visible destination there.
  Monaco default syntax languages and accessible language labels share the
  `BACKEND_EDITOR_LANGUAGES` mapping in `js/tutorial-code.js`; keep both values
  together when adding a backend so SQL and other editors announce the right language.
  SQL `tests[].command` snippets execute in a disposable copy of the live
  SQLite database. `db`, `__run_query(sql)` (first result as row objects), and
  `__exec(sql)` all use that copy; changes are discarded on success or failure.
  `__read_file(path)` reads the current editor file. Execute that source inside
  the check: do not grade only an instructor query or require a prior Run.
  `__assert_result(db.exec(__read_file('query.sql')), expected)` compares one
  actual result set with `{columns: ['name'], values: [['Mango']]}`. It checks
  column order and labels (case-insensitively), cell types, NULLs, row counts
  and duplicate multiplicity. Row order is ignored unless `ordered: true`;
  optional `tolerances: {avg_gpa: 0.005}` allows declared numeric rounding in
  that column only (default tolerance is 1e-9). The comparator lives in
  `js/sql-test-helpers.js`, loaded by `js/sql-worker.js`. It accepts equivalent
  SQL syntax; it does not parse query text. For data changes, execute the
  learner's script first, then inspect stored rows and constraints in the copy.
  Author restartable practice scripts that reset only their own practice tables
  so a mistaken live Run does not corrupt later examples. The SQL tutorial's
  six-step query core is about 35 minutes; two data-change extensions remain in
  the same tutorial after the core. Its versioned keys deliberately recheck
  legacy completions while preserving drafts from the old, weaker graders.
  C++, Pyodide, SQL, and Prolog worker messages are bounded RPCs: every
  callback is released by a response, timeout, termination, or `destroy()`.
  Global and per-step setup reject readiness when their command exits nonzero,
  and worker file sync resolves only after the worker acknowledges the write;
  callers must propagate those rejections instead of presenting a half-ready
  step or a false saved state. The output-panel Stop action terminates a wedged
  worker, reruns global setup, restores all Monaco files, reruns the active
  step setup, and only then re-enables Run (returning focus there when Stop was
  keyboard-activated). Execution timeouts use the same restart path, so an
  infinite learner program does not require a page reload.
  Pyodide classifies `SystemExit` inside Python using the actual exception's
  `code`: no value/`None` means success, integer codes retain their value, and
  other values print an exit reason and fail. An outer assertion or runtime
  error remains a failure even if its traceback mentions `SystemExit`; never
  infer success from exception-message text. This applies to both learner runs
  and silent instructor checks, including nested pytest failure reports.
  C++, Python, SQL, Prolog, and Haskell initialization belongs to its specific worker: cancelling
  that worker immediately settles its boot promise and clears the boot timer.
  Late events and superseded restart stages cannot change the newly selected
  language, replay files into it, or leave its Run control disabled.
  SQL and Prolog share the tracked initializer, including setup completion and
  fatal-worker recovery. Python Git setup checks ownership before each request
  and continuation. Request timeout recovery must check that its original worker
  is still active after notifying the caller, because that callback may replace
  the runtime. Haskell errors after readiness terminate the failed executor and
  settle outstanding requests rather than invoking an already-settled boot promise.
  Browser-backend learner code runs in a fresh opaque-origin `data:` Worker,
  with repository-owned Node/module/fs/argv/server mocks. Host HTTP-client
  requests are routed to that Worker while a server step remains active. Every
  normal, stopped, failed, or timed-out completion terminates the exact Worker
  and clears callback/timer references before notifying callers. Keep the
  host-owned deadline: Worker termination is what prevents a synchronous
  learner infinite loop from freezing the tutorial page.
- **`js/tutorial-hero-celebration.js`** — shared test-pass celebration used
  by every `TutorialCode` backend and the `uml-editor` backend. After a
  visible gate-style test run passes all tests, it clones the saved SE Gym
  hero from the layout's `#quiz-avatar-tpl`, applies the user's
  `localStorage['se-gym-hero-avatar']` customization via `HeroAvatar`, shows
  the short "You aced this, keep going!" speech bubble in the test panel, and
  fires the site-wide confetti. The helper returns without rendering when no
  saved hero exists or reduced motion is active; keep new backends calling
  this shared helper after their common all-pass renderer instead of adding
  backend-specific celebration code.
  The test panel is the named `tutorial-test-results` inline-size container;
  `css/tutorial.css` stacks the hero and bubble according to that panel's
  width, including after desktop splitter resizing. Scroll the panel in the
  next animation frame so the hero's added height and result-control resizing
  are included in the destination. Keep the avatar and readable bubble within
  the panel width. A temporary `ResizeObserver` keeps the active celebration
  visible when the panel or its scroll frame resizes; removing/replacing the
  celebration disconnects it.
- **Multi-folder navigation (`file_tree`, `project_search`)** — the layout
  loads `js/tutorial-file-tree.js` and `js/tutorial-project-search.js` (both
  also `module.exports` for `node --test`) before `tutorial-code.js`, with
  `css/tutorial-file-tree.css` and `css/tutorial-project-search.css`, only when
  either flag is set. `TutorialFileTree.buildTree(paths)` is pure (folders
  before files, alphabetical); `mount(host, {paths, activePath, label, onOpen})`
  returns `{setPaths, setActive, revealPath, destroy}` and implements the
  WAI-ARIA treeview keys (roving tabindex, arrows, Home/End, Enter/Space,
  type-ahead). `TutorialProjectSearch.search(entries, query, {matchCase,
  wholeWord, regex})` returns `{results: [{path, line, column, preview,
  matchStart, matchLength}], truncated, error}` (500-result cap, regex errors
  are messages, never exceptions). An entry is a file `{path, content}` or a
  diagram `{path, content: <ArchUML source>, kind: 'diagram', diagramId,
  label}`; a diagram is searched only in what its drawing shows
  (`diagramText(source)`: names, stereotypes, members, message and connector
  labels, guards, notes; not `@startuml`/`@enduml`, the `@layout` block,
  keywords, or aliases), and its results carry `kind`, `diagramId`, `label`.
  `textMatches(text, query, options)` applies the same rules to one string.
  `mount(host, {getFiles, onOpen, onOpenDiagram, onReset})` returns
  `{open, close, isOpen, destroy}` and owns a head (the Search files button
  and one search row: the labelled field with its option toggles inside it,
  native checkboxes named Match case, Whole word and Regular expression drawn
  as `Aa`, `ab`, `.*`, and a close button), then the "Project search" region
  with a polite status count ("N results in M files and K diagrams.") and the
  results, and Escape-to-opener. On wide screens the head is sticky at the
  top of the Files sidebar, and the open sidebar widens to
  `clamp(11em, 42%, 22.5em)` while search is open (host class
  `tutorial-project-search-host--open`). While search is open,
  `revealSource` expands the tree without scrolling the sidebar
  (`revealPath(path, {scroll: false})`), so the results and the button stay
  in view. Results group by file, then under a "Diagram:
  <label>" heading per diagram (`onOpenDiagram(diagramId, query, options)`);
  `onReset()` runs when the query or options change or the panel closes.
  `_projectSearchFiles()` returns the step files followed by the pane's
  `authoredDiagramSearchEntries()`, which is empty until a diagram is loaded,
  so search never reveals a diagram before a challenge's lock-in (or the
  main reply while a contrast question is pending).
  `TutorialCode.hasProjectFile(path)` says whether a path is a file of the
  current step (an open model or a declared step file).
  **`js/tutorial-source-links.js`** (`TutorialSourceLinks`, loaded on every
  tutorial page with `css/tutorial-source-links.css`): `findSourceReferences(
  text, isProjectFile)` and `parseSourceReference` are pure (unit tested by
  `scripts/tests/tutorial-source-links.test.js`); `linkSourceReferences(root,
  isProjectFile, onOpen)` turns each code span that is exactly `path:line` or
  `path:line:column` of a project file into a button named "Open <path> at
  line <n>" (code styling kept, underlined). The diagram challenge applies it
  to every Markdown block and labeled paragraph it shows (never inside labels
  or legends); step instructions do not use it yet, because a step's files
  load after its instructions render and the instructions popout mirrors
  them without a runtime. In TutorialCode,
  `_openTabs` holds the opened tabs (`_tabPaths`, `_openFileTab`, `_closeTab`);
  a file shown only by a programmatic switch is a transient tab until the
  learner switches away. `revealSource(path, line, column = 1)` opens the tab,
  expands the tree, places the cursor, highlights the line for two seconds
  (`.tvm-source-reveal-line`), and focuses the editor. Ctrl/Cmd+Shift+F is a
  capture-phase listener on the tutorial root. Listeners of these optional
  components use `_lifecycleEvents`, aborted by `destroy()`.
  `_setFileNavigatorDrawer(asDrawer)` turns the sidebar into a drawer
  (class `tvm-file-sidebar--drawer`; styles in `css/tutorial-file-tree.css`):
  on wide screens it starts closed as a narrow vertical **Files** handle (the
  `<summary>`, raised above the instructions splitter's grab area) and opens
  into the usual column; leaving drawer mode opens the column again. Narrow
  screens keep the disclosure as the learner left it. `_openFileTab`,
  `_runCurrentFile`, and `_openProjectSearch` call
  `_notifyCodeRequested(reason)` (`'open-file'`, `'run'`, `'search'`), which
  forwards to an optional `_onCodeRequested(reason)` hook.
- **`js/tutorial-diagram-pane.js`** — prototype mixin loaded after
  `tutorial-code.js` on every tutorial page (with
  `css/tutorial-diagram-pane.css`). `showAuthoredDiagrams([{id, label, type,
  source}])` renders authored ArchUML sources (class, sequence, state,
  component, deployment, usecase, activity) in one persistent pane beside the
  editor, which stays visible; several diagrams become a tablist.
  `hideAuthoredDiagrams()` hides and clears it and removes the Diagram view;
  `setDiagramPaneAvailable(false, reason)` keeps the Diagram button with
  `aria-disabled` and a visible reason that is its accessible description.
  The pane is created on first use as a third `.tvm-editor-body` child after a
  divider (`.tutorial-diagram-pane-divider`, styled with the editor-pane
  divider; the pane wires it itself because its orientation follows the
  layout), stacks below the editor at <=900px (where the divider is hidden),
  and has a one-row toolbar: `−  75%  +  Fit  100%`, then **Code links**,
  **Code beside diagram** and **Full screen** as icons with their names
  beside them (the names are visually hidden, with a tooltip, when the pane
  is narrower than 58em; a container query). The pane owns the drawing's
  size: the canvas has `data-uml-fit="off"`, so ArchUML adds no Fit
  control, and `--tutorial-diagram-zoom` multiplies the readable width (100%,
  where the smallest text has the paragraph size). Every diagram it draws (a
  new `showAuthoredDiagrams` call or another tab) opens in its opening view:
  Fit when the whole drawing's smallest label is at least 12 px on screen,
  else the widest zoom step at which it is, scrolled to the top-left. Fit
  shows the whole drawing (never above 100%; class
  `tutorial-diagram-pane__canvas--fitted`, which stops the canvas scrolling)
  and follows the pane's size; 100% shows reading size; each is
  `aria-disabled` while it is the current view. The shown zoom (`75%`) is the
  accessible description of Zoom in and Zoom out. While fitted, a hint floats
  over the pane's lower edge (maximized only, on wide screens) and a click on
  the drawing shows the clicked part at reading size, centered as far as
  scrolling allows, with focus on the drawing so the arrow keys scroll it. The
  zoom buttons step through 50, 75, 100, 125, 150, 200, 250 and 300% from the
  drawing's current size (Zoom in from Fit goes to the first step above the
  fitted size), keep the middle of the view in place, and Zoom out goes back
  into Fit instead of below it; in Fit, Zoom out is `aria-disabled`. A mouse
  or pen drag on a drawing larger than the pane pans it (cursor `grab`,
  `grabbing` while dragging; class `--pannable` / `--panning`); a press that
  moves more than 4 px is a drag and its click is swallowed, so it never
  zooms or opens a code link. Touch keeps native scrolling. The scrollable drawing is a
  focusable region named by `UMLAutoDescribe.describe`; the SVG is hidden
  from assistive technology. It never reuses the live UML viewer's
  `.tvm-diagram-*` classes.
  The workspace view toggle is built from `_workspaceViews()` and
  `_ensureWorkspaceViewButton(view)`; `_setView` sets `aria-pressed`, ignores
  `aria-disabled` views, and calls `_onWorkspaceViewChanged(view)`.
  Diagram-challenge steps decide when to call these (no YAML key of its own).
  `showAuthoredDiagrams(diagrams, {layout, open})`: `layout: 'maximized'`
  gives the Diagram view the whole workspace (class
  `tutorial-diagram-workspace--maximized` on `.tvm-workspace`): the editor
  is hidden, so is the Files sidebar on wide screens (narrow screens keep its
  disclosure above the stacked pane), and a standard OUTPUT panel collapses
  to its bar so Run stays visible (tabbed or terminal panels keep their
  size). The pane's `_onCodeRequested` hook returns a maximized diagram to
  split when the learner opens a file, presses Run, or opens project search.
  While the Diagram view is shown, in either layout, Files is a drawer
  (`_setFileNavigatorDrawer(true)`), closed by default, so in split view the
  code and the diagram share the space; the Editor view ends the drawer and
  shows Files and OUTPUT as the tutorial built them. In split view a
  workspace narrower than 64em (1280 px with the instructions open; the
  editor split inactive) is stacked (class
  `tutorial-diagram-workspace--stacked`, a grid on wide screens): the code
  above, the diagram below, both at the workspace's width, Files a column on
  the left; the horizontal divider's drag or Up/Down keys set
  `--tutorial-diagram-code-size`. A wider workspace keeps them side by side
  (Left/Right on the divider). A `ResizeObserver` re-decides as the
  workspace resizes. The pane's **Code beside diagram** button
  (`aria-pressed`) toggles between split and maximized.
  `open: false` loads the diagrams and enables the view without switching
  to it; drawing waits until the view is first shown.
  **Code links:** a diagram's optional `links: [{text, path, line}]` mark
  every SVG `<text>` whose whitespace-collapsed content equals `text`
  (class `tutorial-diagram-pane__link`: underline, pointer). Each `path:line`
  of a project file inside a label (a note's citation) becomes a linked
  `<tspan>` too. A single click on a linked label calls
  `revealSource(path, line)`, which returns a maximized diagram to split,
  instead of the Fit-view click-to-zoom that a click elsewhere on the
  drawing does. There is no double-click action. The SVG is `aria-hidden`,
  so a "Code links" `<details>` in the toolbar opens a list over the drawing
  (absolutely positioned under the bar, so it never takes the drawing's
  height) with one button per link (citations deduplicated); Escape closes
  it and returns focus to its summary, and a press outside closes it. The fit hint mentions the underlined names only
  when the drawing has links.
  **Search hits:** `revealDiagramText(diagramId, query, options)` shows the
  Diagram view in its current layout (keeping the Files drawer open when
  search was open), selects the tab, frames every matching label (a
  `rect.tutorial-diagram-pane__hit-box` with a 2px outline behind it, the
  text bold), zooms to the first at reading size, and announces "N labels
  marked in <label>."; `clearDiagramTextHighlights()` removes the marks,
  which also go when another diagram is drawn.
  **Find in diagram:** Ctrl/Cmd+F while focus is in the pane, or in the
  workspace outside the code editor and text fields while the Diagram view
  is shown, opens a find bar (`role="search"`) for the shown drawing:
  every match framed, the current one with a 4px outline, a polite
  "N of M" / "No matches" status, Enter / Shift+Enter and Next / Previous
  match buttons that zoom to the current match, optional Match case and
  Regular expression checkboxes (patterns go through project search's
  `textMatches`; an invalid one shows project search's
  `patternError` message in the status and marks nothing), and
  Escape (or Close find) that clears the marks and returns focus. Monaco
  keeps its own Ctrl/Cmd+F; Ctrl/Cmd+Shift+F stays project search.
  **Pinch zoom:** `wheel` events with `ctrlKey` over the canvas (trackpad
  pinch, Ctrl/Cmd+wheel; listener `{passive: false}`) zoom continuously by
  `exp(-deltaY * 0.01)` (one event capped at 50 px), between Fit and 300%,
  holding the drawing point that was under the pointer when the gesture
  began; zooming down to the fitted size enters Fit. Wheel events without
  `ctrlKey` scroll.
  In the UML design questions tutorial, each diagram's links live in a
  sidecar `tutorial_sources/uml-design-questions/diagrams/<name>.links.yml`;
  `build_yaml.py` emits them under `x-diagram-links` as `&l_<name>`, used as
  `links: *l_<name>` next to `source: *d_<name>`
  (`scripts/tests/test_uml_design_questions_links.py` holds each link to its
  drawing and to the code).
- **`js/tutorial-design-review.js`**, **`js/tutorial-design-review-core.js`**
  and **`js/browser-llm/design-review-judge.mjs`** — the design review
  (§3.2 "Design reviews"). The layout loads the first two, and
  `css/tutorial-design-review.css` before `print-light.css`, only when a step
  has `design_review`; the print layout loads the stylesheet, and the
  instructions popout loads all three and mounts the review read-only
  (`DesignReview.initFrom(root, {readOnly: true, records})`, re-rendered when
  `reviewRecords` change). `TutorialCode` owns the records
  (`_designReviewRecords`, `_storeDesignReviewRecord`, `_resetDesignReview`)
  and mounts the widget with the step (`_mountDesignReviews`, part of the
  readiness barrier); `destroyWithin` saves a pending draft and hides the
  Diagram pane. The judge is pure and unit tested
  (`scripts/tests/design-review-judge.test.js` and `design-review-evidence.test.js`); so are the rules
  (`scripts/tests/design-review-core.test.js`) and the gate
  (`scripts/tests/tutorial-design-review-gate.test.js`). The browser flow is
  `tests/agent-design-reviews.spec.js`. While `llm` is false those tests
  check the student view (word count, Show the expert answer, no download
  and no model reading). The model-check cases in that file run when `llm`
  is true, with the model stubbed at `runtime.generate`.
- **`js/tutorial-diagram-challenge-core.js`** and
  **`js/tutorial-diagram-challenge.js`** — the diagram challenge (§3.2).
  The layout loads both, and `css/tutorial-diagram-challenge.css` before
  `print-light.css`, only when a step has `diagram_challenge`; the print
  layout and the instructions popout load them too. A combined course page
  (`sebook-combined`) that embeds such a tutorial loads them through
  `_includes/tutorial-diagram-challenge-embedded-assets.html` (set by
  `sebook-combined-entry.html` as `combined_has_diagram_challenges`), with
  a screen-only dark palette for the print block and each results card
  read from its own tutorial's record (`data-diagram-challenge-tutorial`).
  Its page needs `uml_code_labs: true` so the course page loads ArchUML.
  `DiagramChallenge.initFrom(root, {runtime, records, onRecord(key, record),
  instructorMode, readOnly, onReturn})` returns a Promise that joins the
  step readiness barrier; `destroyWithin(root)` runs before the step's
  `innerHTML` is replaced (step load, timed-practice lockout, `destroy()`),
  pauses the clock, emits the final record, and hides the Diagram pane.
  `renderResults(root, {records})` fills print results cards.
  `DiagramChallengeCore.createSession(spec, record)` owns the state machine,
  grading (`{id, correct, found, missed, extra}`), `score()`, the timers
  (`ActiveTimer`), `serialize(now)`, and record sanitizing;
  `isPassed(record)` and `summarize(spec, record)` serve the runtime and the
  results card. The runtime adds `currentEditorLocation()` (`{path, line}`
  of the shown file, for **Pin this line**),
  `addEditorLineAction({id, label, keys, run})` (a context-menu item and key
  binding on the code editors that runs with the cursor's `{path, line}`;
  returns a remover), `setEditorLineMarks(owner, [{path, line}])` (margin
  dots on the files' models, class `tvm-editor-line-mark`),
  `projectLineText(path, line)`, and
  `currentStepHasDiagramChallenge()` (the Reset confirmation text). To show
  one diagram's tab the widget calls the pane's `revealDiagramText(id, '')`
  and then `clearDiagramTextHighlights()`.
- **`js/tutorial-quiz.js`** — shared quiz renderer (used by main page and
  the instructions popup). `single` / `multiple` / `parsons` types,
  `min_score` gating, `option_feedback` rendering. The tutorial layout uses
  `_plugins/tutorial_quiz_markdown.rb` (`with_quiz_markdown`) to pre-render question,
  option, feedback, and explanation Markdown through Jekyll/Rouge. The quiz's
  `renderedMarkdown` lookup preserves each fenced block's declared language and
  raw source, survives shuffling, and travels to popouts in the rendered quiz HTML.
  Runtime-only quiz data without this lookup retains the supplied Markdown fallback.
  `css/tutorial-quiz-code.css` owns quiz token colors for light/dark/print and keeps
  block code transparent inside the existing bordered code box.
  A final check (`isFinalQuiz`) speaks of completing the tutorial; a host that
  finishes otherwise passes `finalWords` (`gate`, `passed`, `status`), as an
  Architecture Studio exercise does for its Finish button.
  Optional checks use `allowSkip` and `onSkip`; `onPass` remains reserved for
  passing results. Skip is available while answering and returns on Try Again;
  results replace it with Continue/Finish Review so a passing score cannot be
  discarded through the skip action. Main and popout use the same engine so feedback, skip,
  low-score continuation, and keyboard focus behave consistently. Tutorial quiz answer
  options expose scoped shortcuts: visible option labels (`A`, `B`, `C`, …)
  and number keys (`1`, `2`, `3`, … through `9`) select/toggle the matching
  currently visible answer while the quiz has focus. For multiple-answer
  questions, `Enter` submits once at least one answer is selected and the
  Submit Answer button is enabled. Visible hints label that key as `Return`
  on Apple platforms. After question feedback appears, focus moves to the
  next-question button so `Enter` / `Return` activates the native button. On
  quiz results, focus moves to the active result action (`Continue` or
  `Try Again`) so the same native key activation works there. The shortcut
  hint appears at the bottom of active non-Parsons quiz questions and hides
  after the question is answered. Parsons questions number their shuffled
  lines; number keys move matching lines, `Space` moves the focused line, and
  `Enter` / `Return` checks the order before focus moves to the next-question
  button.
  Both `mount` and `attach` accept an optional `onAnswer({ card, isCorrect })`
  callback, called once per graded answer after feedback is visible. It observes
  the existing single/multiple/Parsons grading result without changing scores or
  advancing the quiz. Narrations use it to offer segment replay after mistakes.
  Focused feedback buttons retain native Enter activation; the next-question
  shortcut must not intercept another action such as Re-listen to segment.
  Parsons answers are graded by `window.ParsonsGrading`
  (`js/parsons-grading.js`), which accepts the authored order plus every
  order allowed by the question's `interchangeable` groups. The same module
  grades `_includes/quiz.html` and the SE Gym, so every host page that loads
  `tutorial-quiz.js` must load `parsons-grading.js` before it
  (`scripts/tests/parsons-grading-hosts.test.js` enforces this).
- **`js/tutorial-popout-manager.js`** / **`js/tutorial-popout-client.js`** —
  popout lifecycle and IPC.
- **`js/object-reference-lab.js`** — reusable inline Python lab controller.
  `initFrom(root)` mounts named or inline-JSON examples; `destroyWithin(root)`
  stops workers/playback and releases views before instruction replacement.
  `js/object-reference-graph.js` owns graph layout, rendering, and textual state
  descriptions. Its `ReferenceTimeline` reserves future geometry in bounded
  playback windows; the controller supplies the filtered trace with
  `graph.setTimeline(steps)`, and print graphs share a timeline per history.
  `js/object-reference-code.js` owns the unified native editor and
  shared Python syntax presentation. `js/object-reference-print.js` reuses those
  graph and syntax renderers for static
  printable history and releases its resources with the lab.
  `js/object-reference-worker.js` runs the bounded
  `js/object-reference-tracer.py` with the locally pinned Pyodide runtime in a
  worker separate from the tutorial backend. Worker lifetime and cancellation
  belong to the individual lab, not to the tutorial's main debugger.
- **`js/tutorial-refactorings.js`** — Monaco refactoring helpers
  (rename, extract, inline) used by the refactoring tutorials and the SEBook
  UML code labs. Hosts call `attach({ monaco, editors, getActiveFileName,
  getWorkspace, applyEdits })`; `applyEditsToModels(monaco, edits, modelFor)`
  applies a plan as one undoable step per model. Python analysis comes from
  `js/python-ast-service.js` (`SEBookPythonAst`), the page's single client for
  `js/python-ast-worker.js`. Load it before this module on every host page
  (tutorial layout, both tutorial popups, `uml-python-workspace.html`).
  Extract accepts selections that start in the first statement's
  indentation (whole lines selected from column 1), not only selections that
  start on its first token.

  **Designing steps for the refactoring tools.** When a step asks learners
  to make a change with these tools, shape the starter code to fit their
  limits:
  1. An extracted method is called through `self`, so Extract refuses only
     names its class already uses: a sibling method (including the method
     being extracted from) or a `self.` attribute. Locals and other objects'
     attributes (`client.charge`) do not block a helper named `charge`, so a
     vendor SDK may share verbs with our interface. An extracted free
     function is called by bare name, so locals and module names block it.
  2. Move Method needs a parameter typed as the target class and does not add
     imports to the target file. Extracted helpers should take only
     unannotated locals or built-in types.
  3. Rename rewrites only the active file. A method rename must start on the
     `def` line; started from a call site it renames only the calls.
  4. Move Method leaves a forwarding method in the source class, and moving
     the same lines from a second caller creates a duplicate method. Graders
     must accept both.

  Pin each taught tool path with a test that replays it through the real
  engine and runs the step's own tests on the result;
  `scripts/tests/information-hiding-tool-paths.test.js` is the pattern.
- **`js/debugger/*.js`** — time-travel debugger: `sync.js`,
  `ui-render.js`, `editor-attach.js`, `main.js`, `worker-extension.js`.
  Browser-backend Stop is a hard cancellation: `browser-channel.js`
  terminates the dedicated learner-runtime worker immediately, settles the
  controller on the next microtask, and generation-guards that completion so
  it cannot close a newer debug session. The next run always creates a fresh
  worker. Keep that host-owned termination path; a cooperative message cannot
  interrupt learner code that is stuck in a synchronous infinite loop.
  Breakpoint gutter clicks use `editor-attach.js`'s shared hitbox helper,
  which centers the pointer target on the visible Monaco breakpoint dot and
  is reused by the main editor and popout editors. Empty breakpoint hitboxes
  also paint the shared hover-preview glyph so students can discover where
  breakpoints can be added; keep that math aligned with the glyph-offset CSS
  variables in `js/debugger/debugger.css`. Keyboard users create source
  breakpoints with the shared File/Line/Add form under Code Breakpoints;
  `addBreakpoint` validates a known file and a positive integer line and is
  idempotent, so submitting an existing breakpoint never removes it. Lines
  beyond the current file remain pending as the learner edits the file.
  `ui-render.js` owns the form, native history controls, and panel interaction
  snapshots used by the Python controller and synchronized language/popout
  views. Draft inputs and focus survive panel refreshes; editable values,
  variable expanders, stack frames, and section headings use native buttons.
  Start hands focus to the Debug tab; ending a session returns toolbar focus
  to Debug. Function-key stepping is scoped to an active debugger's panel,
  toolbar, or editor. File-tab activation restores focus after rebuilding the
  tabs, and arrow navigation keeps one tab stop per file-tab group. These
  changes reuse existing storage families and add no key bindings. Escape
  exits the focused Monaco pane through an editor-scoped `addAction`; do not
  replace it with a global `addCommand`, which can target a hidden split pane.
  Python Test My Work synchronizes current editor files before grading, so it
  does not depend on the background autosync debounce or a preceding Run.
  If a debugger tutorial loads in a
  webview without cross-origin isolation / `SharedArrayBuffer`, `main.js`
  still renders a fallback Debug tab and toolbar Debug button with reload /
  full-browser guidance so the debugger affordance is discoverable instead of
  silently disappearing.
- **`js/tutorial-uml-editor.js`** — lightweight backend for UML-modeling
  tutorials (`backend: uml-editor`). It reuses the standard tutorial
  instruction chrome on the left and `_includes/uml-editor.html` as the
  right-side workspace editor. The workspace has the viewport's height: the
  editor is a flex column whose controls keep their natural height, whose canvas
  row takes the rest (at least 320px), and which scrolls rather than clips on a
  short screen. The inline hidden-source canvas minimum
  (`--uml-pg-hidden-source-canvas-min`, 620px on content pages) is 0 here and in
  fullscreen, and the editor's `<section>` bars ignore the site's generic section
  margin. Keep the canvas and Properties fully visible at 1366×768 with the Quick
  tips dismissed. Step `tests[].assertions` inspect the current
  ArchUML source for elements, members, relations, transitions, and messages.
  Test results show the authored criterion descriptions and pass/fail status,
  without exposing precise assertion failure messages. The separate **Hints**
  disclosure retains guidance matched to the learner's current diagram.
  The step footer exposes a confirmed "Remove All Elements" action that
  replaces the current step's active diagram draft with an empty ArchUML
  document; it does not clear drafts saved for other diagram types.
- **UML homework grading** — class/state/sequence assertions use the same
  public ArchUML parsers as the renderer, on the same layout-free source
  (`UMLShared.extractLayoutMetadata`): inline `@pos`, `@layout` route bends, and
  callouts written by the visual editor never become part of a name, so moving
  an element cannot change a grade. Cross-diagram checks and previous-diagram
  previews read `UMLEditor.sourceForDiagramType(type)`, the same active/session
  draft source used by exports; localStorage is only the fallback for a type
  without a retained session draft. Failed autosaves must not make checks or
  previews use an older saved diagram. No storage keys or schema change.
  Notes cannot supply model evidence;
  sequence arrows retain semantic direction and response messages are excluded
  from call checks. `class_consistency` also supports `state_roles`,
  `state_operations`, `state_ownership`, and `state_inheritance`. These infer the
  state abstraction from Player's relationship, require distinct concrete roles
  within its hierarchy (normal, jail/prison, bankrupt), accept transitive
  realization/inheritance, and infer turn operations shared by Player and the
  abstraction plus state-changing operations typed with that abstraction.
  `abstract_methods_implemented` checks compatible declared signatures and
  inherited concrete implementations; only interface operations are implicitly
  abstract. `kind: state_consistency` checks nonempty labels on every transition.
  Sequence checks use object IDs separately from classifier types, check call
  arity and known lifeline argument types, and consult the saved state graph.
  An abstract trace interpreter checks coherent paths through `alt`, `opt`,
  `loop`, `break`, and `critical`; loop analysis honors numeric iteration bounds
  and skips repeated abstract cycles. Break termination is scoped to its enclosing
  fragment. Guarded alternatives include a no-match path unless an unconditional
  operand or unlabeled `else` covers it.
  It requires a turn/change/turn witness on at least one path and consistent
  state changes on all shown paths. Other fragments report the need for manual
  review, rather than receive a false automatic pass. Tests remain advisory;
  drafts, navigation, autosave, and cooldown policy are unchanged. Arbitrary
  expression typing and the meaning of prose guards/conditions require human
  review; do not represent structural success as full UML/domain validation.
- **Shared UML editor behavior** — `_includes/uml-editor.html` keeps Undo/Redo
  histories per diagram type alongside each type's session draft. Switching
  types must not clear another draft's history. Shared renderer previews,
  including Earlier Diagrams, start fitted to their viewing pane without moving
  focus; the corner control restores reading size. Keyboard activation of an
  element palette button creates the element directly on either an empty or
  populated canvas; pointer activation can retain placement mode. Use-case
  system Properties expose membership checkboxes while preserving the member
  elements and their relationships when membership is removed. Composite-state
  edits preserve nested declarations, pseudostate kinds, and state actions.
  A state's Properties set its **Kind** (`<<choice>>`, `<<junction>>`,
  `<<history>>`, `<<deepHistory>>`, `<<fork>>`, `<<join>>`, `<<terminate>>`;
  any other `<<name>>` is a stereotype drawn above the name), its entry / do /
  exit actions, and its internal transitions (`trigger [guard] / effect`). The
  panel writes a declared state's behaviour inside its block and an undeclared
  one's as named rows (`Idle : entry / start()`), so a state mentioned only by
  transitions stays in its region. A composite's Sub-states list adds the
  region's own `[*] --> First` and `Last --> [*]`.
  The textarea is rendered line for line and a sequence source is framed with
  `@startuml` as it is typed, because ids such as `rel:N`, `seqmsg:N` and
  `frag:N` are source line numbers: never trim or reflow the text between the
  textarea and the renderer. Edits that remove or move lines go through
  `rewriteSourceLines` (in `js/ArchUML/diagram-editor/text/te-read.js`), which
  carries line-keyed layout to the surviving lines; resolve every line-based id
  before the first removal. Fragments and activation bars are selected as kinds
  `fragment` and `activation`, whatever hitbox was used. Every visual edit is
  one operation through the text adapter, and one undo step: a refused
  operation writes nothing, so it leaves undo and redo as they were.
  Property and advanced-sequence field commits preserve the native Tab/click
  destination. Retained controls must refresh their models and committed-value
  baselines after renames, endpoint edits, or source-line shifts; container
  changes must read the current declaration. Structural selectors rebuild their
  dependent controls and restore focus. Advanced sequence disclosures retain
  their open state, and cleared timeline rows retain their insertion order.
  Page hiding/suspension flushes the focused field and pending autosave; theme
  rerenders preserve focused form drafts and the preceding action's status.
  Draft diagnostics are nonblocking and never discard or rewrite invalid or
  incomplete work. Current checks cover unclosed sequence fragments, excess
  operands for `opt`, `loop`, `break`, and `neg`, direct self-generalization,
  and sequence lifelines whose id is a sequence keyword (`actor`, `ref`, `alt`,
  …), which turn their own messages into declarations or fragments. New
  lifelines never receive a keyword id (the Actor default is `user`), and
  renames to a keyword are refused with a reason.
  They ignore note content and do not claim complete UML validation. Keep the
  same behavior in tutorials and standalone editor pages; no tutorial YAML
  option, progress credit, or new persistence key is added by these controls.
  Its **Callouts** panel (`js/uml-editor-callouts.js`, with presentation in
  `css/uml-editor-callouts.css`) creates, edits, and removes ArchUML teaching
  callouts for all seven UML types. Properties offers **Add teaching callout**
  for the current selection,
  and element/relationship context menus offer **Add callout**, selecting the
  clicked target and focusing the explanation. `js/uml-editor-callout-drag.js`
  lets learners drag existing callouts to the nearest element or label; the drop
  chooses the preferred side and updates the ordinary source directive in one
  undo step. Escape cancels a drag. Clicking a callout or pressing Enter/Space
  opens its editor; target/position selectors provide a non-drag alternative.
  The panel also lists visible labels, relationship
  start/middle/end targets, and SVG symbols. Targets are captured before canvas
  edit overlays are installed so shape/text occurrences match the renderer.
  Callouts remain ordinary source directives and use the existing undo, draft,
  autosave, and export paths. Removing a callout leaves its source line blank
  to preserve line-based layout identities. Callout controls are hidden in print;
  ArchUML's callout stylesheet owns the printed diagram's light palette.
  The drawing interaction is the **diagram editor module** in the ArchUML
  submodule, `js/ArchUML/diagram-editor/` (manifest `manifest.json`, groups
  `core` and `text`; `_includes/diagram-editor-scripts.html` loads them and
  links `js/ArchUML/css/diagram-editor.css` before them). The include mounts it:
  `ArchUMLDiagramEditor.mount({ root, canvas, adapter, host, env, elements })`
  makes the session (`de-mount.js`) with the classic surface
  (`de-surface-classic.js`: hit layer, palette, empty-canvas actions, keys,
  pointer driver), and `ArchUMLDiagramEditor.createTextAdapter` makes the
  **text adapter** (`text/te-*.js`), the only code that rewrites ArchUML text;
  every canvas edit is one of its operations and reaches the textarea through the
  host's `setDocument`. The include keeps only the host: page markup, the
  type and layout selects, the textarea, undo/redo, autosave, export, full
  screen, and the forms (Properties pane, class editing bar, sequence and
  line-model panels, callouts wiring), which read `session.selection()` and change
  the document only through the text adapter's operations. Module presentation
  reads `--uml-edit-*` custom properties with light fallbacks;
  `css/tutorial-uml-editor.css` maps their dark values under
  `#uml-playground-wrap` (no `@import`). `window.UMLEditor.observeOperations(listener)`
  returns `stop` and calls `listener(operation, { type, before, after })` after
  each write (the gesture corpus records these); production code has no other
  test hook.
  The module's contract with every host is `tests/diagram-editor-contract.spec.js`
  (two sessions on one page built with `setContent`, a recording fake adapter and
  host): sessions share no selection, tool, key, or id (generated ids start with
  the session's `idPrefix`); the module touches no storage, cookie, network,
  clipboard, or global beyond `ArchUMLDiagramEditor` and
  `ArchUMLDiagramEditorParts`; every change reaches the document as an adapter
  operation; and `session.destroy()` cancels the session's pending `env.schedule`
  timers and removes its listeners, hit layer, palette buttons, and status text.
  The **gesture corpus** (`tests/uml-editor-corpus.spec.js`) stays as the UML
  editor's characterization suite after the refactor. It runs in the `chromium`
  project on the platform that recorded it (each fixture's `platform` names the
  operating system and the browser version, because drawn coordinates depend on
  fonts) and is skipped elsewhere with that reason. A fixture is recorded again
  only for a behaviour change the user approved, one gesture at a time, with
  `rerecorded: { date, reason }` in it and the seal renewed in the same change;
  never to make a refactor pass.
  **Moves without a drag** (WCAG 2.5.7; stage A1, `tests/uml-editor-non-drag-moves.spec.js`):
  an element's menu offers **Move…** (after Edit properties), and a line's menu
  **Add a bend**, **Move bend n…**, **Remove bend n**, and **Straighten** (after
  Edit relation; never on a sequence message, whose drag moves or retargets it).
  A menu opens by right-click, by the **⋯** button beside the one selected element
  or line (`role="button"`, "Actions for ‹label›", not a tab stop, 26 CSS px at
  every zoom, placed clear of every hit target by `geometry.actionButtonPlace`),
  or by Shift+F10 or the Menu key on a focused diagram item; while a menu is open a
  `contextmenu` event aimed at its item or at it opens nothing. While a move runs,
  the tool status line gives the instruction and Cancel shows; the pointer moves
  the preview and a click places it; arrow keys step it (10 px, Shift 1 px, exact,
  never snapped) and Enter places it, taken before the item's own nudge; Escape,
  Cancel, or a press outside the canvas cancels; a new drawing (typing, Undo, a
  type switch) ends it with "The drawing changed, so the move was cancelled."
  The include mounts the session with `bendNumbers: true`, so the selected line's
  bends show their numbers. The moves reuse the drag's own session
  (`session.startPlacing`, Task 25b), so they write exactly what the drag writes;
  every existing drag, nudge, menu item, and the tab order stay as they were.
- **UML editor reference edits** — renaming either classifier preserves its
  relationship endpoints. Reference edits share the properties panel's tokenizer,
  including namespace separators (`::`) and both multiplicity quote styles.
  Member types inside angle- and square-bracket generics follow type renames.
  Sequence lifeline renames also update bare object arguments in message calls,
  including state-change arguments, while leaving quoted text and method names
  intact. Explicit lifeline declarations supply classifier types even after
  earlier messages introduced the object implicitly; `Player: Player` remains
  an explicitly typed instance in both the renderer and the editor.
  Dotted identifiers are independent unless they identify an actual component
  port; deleting or renaming `A` must preserve a separately declared `A.Part`.
  Port edits keep a component body's form, because ArchUML splits a one-line
  body on `;` and a multi-line body on newlines. Connectors may name a port by
  its bare alias (`b_db --> db_in`), and ArchUML resolves that alias before any
  component name, so deleting or renaming a port updates those connectors too.
- **UML editor relation identity** — class, deployment, freeform, and activity
  routes carry source-line ids (`rel:N`); sequence messages carry `seqmsg:N`.
  State and component routes are numbered `edge-N` in parse or drawing order and
  use-case routes `usecase:N` in parser order, so the editor resolves those to
  the one relation line whose endpoints (and, between the same pair, label)
  match the drawn route: bare port aliases map to `Owner.alias`, and each state
  `[*]` to its numbered pseudostate. Lines drawn without a route id, such as a
  class generalization tree's, are numbered by the route collector and resolve
  to the one relation without a named route whose ends include every element
  the line touches, so a subclass's branch is its generalization while the
  shared trunk matches none. A connection that matches no single line, such as
  the implicit activity flow into a decision or that trunk, is explained in
  Properties and kept by Delete instead of editing another line. After a
  relation is created, its own route is selected once the diagram is drawn.
  Activity continuation flows (`--> [guard] Target`) keep their implicit
  source; flow guards stay guards on every edit, and Properties names the field
  **Guard** when the guard is the flow's visible text.
- **UML class quick editing** — placing a classifier returns to selection mode
  so its header can immediately be double-clicked to rename it. The inline field
  overlays the name, preserves references, and restores the rendered name when
  an empty or duplicate identifier is rejected. Class diagrams expose a persistent
  **Class editing** bar: selecting one classifier enables **Rename class**,
  **Add attribute**, and **Add method** without a menu. Right-clicking a classifier
  also offers **Add attribute** and **Add method** for that class. Double-clicking
  an existing member edits its exact signature, including visibility and modifiers;
  matching is scoped to the class body and handles attributes/methods rendered in
  a different order from source. Empty edits and Escape restore the original row,
  and stale edits cannot overwrite a changed source or another diagram type.
  Member entry uses a visible signature label and Add/Cancel buttons; Enter
  submits and Escape cancels.
  Pending entries do not modify source and are cancelled when the target or
  diagram changes. Commits reuse the existing class declaration, undo, autosave,
  and export paths. Controls use `css/tutorial-uml-editor.css`, including dark
  mode and print rules. This adds no YAML option or persistence key.
- **UML editor history and safe edits** — new edits after Undo discard the redo
  branch; resetting a selected layout and changing layout mode are undoable.
  Activity labels and Venn set references preserve explanatory text and contents.
  Sequence branch insertion remaps source-indexed label positions, and fragments
  cannot move beyond `@enduml`. Member string defaults retain quoted delimiters.
- **UML editor fullscreen and focus** — the shared editor requests browser
  fullscreen for its wrapper. A dedicated sticky exit row remains visible above
  the scrollable controls; Escape exits even from editor inputs. Browser
  `fullscreenchange` events synchronize controls and restore focus. Fixed-position
  editing menus and inline fields belong to the wrapper so they remain usable in
  the browser top layer. Canvas pointer capture transfers focus before SVG handlers
  suppress native focus, so F and Delete apply to the clicked editor target.
  Undo, Redo, and Delete require editor focus. Undo/Redo, arrow nudges, and F2
  restore focus synchronously so they cannot steal a subsequent focus choice. Escape cancels a pending palette
  or class/route drag before exiting fullscreen; right-button gestures do not drag.
  At narrow widths, stacked panes retain a usable canvas height and scroll inside
  the fullscreen wrapper; palette rows do not shrink over one another.
  Tooltips render within the fullscreen element and dismiss on button activation
  so they cannot remain over the next control. After fullscreen focus restoration,
  the tooltip controller's `dismissAccessibleTooltips()` clears obsolete help;
  subsequent deliberate hover or keyboard focus still opens it.
  Draft diagnostics occupy a row above the canvas, never a column beside it.
  With Snap enabled, dragging nodes aligns nearby centers/edges within four
  screen pixels; grid placement remains the fallback and manual route editing
  is unchanged.
- **Shared UML fit/restore view** — the ArchUML bundle automatically adds one
  top-right control to overflowing diagram viewports,
  except authored tutorial instruction figures: the main lesson pane, its
  detached instructions window, and the print view call
  `UMLShared.renderAll({ root, fit: 'readable' })`.
  This fits each figure only while its smallest label remains paragraph-sized;
  narrower panes keep the drawing readable and keyboard-scrollable. The root
  limits this policy to the current instructions. An explicit `data-uml-fit`
  on an authored wrapper or fenced block's `pre` survives figure replacement
  and overrides the diagram type's policy, which overrides the host default.
  Use `data-uml-fit="auto"` for a reference whose whole-diagram overview is
  part of the exercise, as with the suggested daily-digest sequence diagram.
  Its Restore control returns the reader to the scrollable, readable view.
  Already drawn figures (including static builds) also receive the host default
  unless they carry their own policy. Paper printing still fits drawings to the page.
  The shared UML editor/playground, live
  tutorial viewers, and their fullscreen/popout counterparts opt out with `data-uml-fit="off"` because they own zoom and pan.
  Their view selector starts in Implementation details and omits the long help
  paragraph (`showHelp: false`); tutorial introductions explain that Design focus
  is a reference and Implementation details is used for target comparisons.
  Fit changes it to Restore and temporarily scales the SVG to the
  full pane dimensions independently of page/lesson scroll position. Its container
  shrinks with the SVG so following content has no reserved blank gap; Restore
  recovers the diagram's own scrolling. Controls and
  hover/focus/long-press help stay outside image semantics and exported SVG.
  A toolbar row keeps the button clear when the drawing reaches the top-right
  corner; when the fitted drawing leaves a side gutter, the button uses that
  gutter and the row collapses. Diagram containers add no vertical padding.
  Ordinary renderer updates retain fit mode. Styles live
  in `js/ArchUML/css/diagram-view.css`, imported by `css/uml-diagram.css`.
  No tutorial YAML, stored preference, or new keyboard shortcut is required.
- **`_includes/uml-editor.html`** also owns UML editor export actions. The
  `uml_export_all: true` tutorial flag passes the distinct step `uml_type` values
  as the include's `export_types`. **Export All UML** snapshots the live active
  textarea plus earlier in-memory drafts, falling back only to that tutorial's
  scoped autosave keys. Missing types remain empty strings. It downloads one
  `<tutorial-id>.uml`; the Monopoly homework includes class, state, and sequence.
  `js/uml-export.js` owns serialization and encryption for both formats. Version 2
  uses `format: "sebook.archuml.encrypted"`, outer `tutorialId`, and encrypted
  JSON `{tutorialId, diagrams: {<type>: <ArchUML source>}}`; there is no outer
  `diagramType`. It retains PBKDF2/SHA-256 (200,000 iterations, 16-byte salt)
  and AES-GCM-128 (12-byte IV). Other pages retain version 1 single-diagram
  exports with `diagramType` and encrypted `{diagramType, archuml}`. Serialization
  happens before asynchronous encryption, preserving the clicked snapshot even
  if a student edits or navigates while it runs. No storage schema/key changes.
  The "Generate Python" toolbar action reads the saved class-diagram and
  sequence-diagram ArchUML drafts for the editor instance, generates a
  Python module with classes, attributes, operations, and sequence-derived
  method bodies, opens `uml-python-workspace.html`, and hands the generated
  code to that Pyodide tutorial workspace with `postMessage`. Sequence
  features that do not map cleanly to Python (guards, loops, `par`,
  `critical`, `ref`, `neg`, found/lost messages, activation markers, notes,
  create/destroy) are preserved as helper calls or structured comments
  instead of being dropped.
- **Backend runtime adapters** — `js/pyodide-worker.js` (Python),
  `js/cpp-worker.js` (C++17 module worker using pinned local YoWASP Clang
  and the browser WASI shim; its `check` message runs `-fsyntax-only` for
  `js/source-check.js` without linking or running), `js/sql-worker.js`, `js/java/workspace.mjs` (Eclipse compiler and browser JVM), `js/prolog-worker.js`,
  `haskell-runtime-frame.html` + `js/haskell-worker.js` (a sandboxed Haskell
  frame through `js/vendor/microhs/mhs-embed.js`, the local, pinned MicroHs
  WebAssembly runtime),
  `js/tutorial-tla.js` + `js/tla/{client,controller,model}.mjs` (the TLA+
  tutorial boundary, bounded private-port requests, and state exploration;
  `tla-runtime-frame.html` + `js/tla/frame.js` run the official Java tools
  through CheerpJ in a disposable opaque-origin data-URL frame),
  `js/tutorial-aadl.js` + `js/aadl/{client,controller,model,assessment}.mjs`
  (the AADL tutorial boundary, source freshness, bounded execution, and resolved
  evidence checks), `js/aadl/{view,diagram,diagram-projection}.mjs` (presentation
  and pure scope projection), and `js/aadl/runtime-session.mjs` with
  `js/aadl/frame.js` and `aadl-runtime-frame.html` (official OSATE through
  CheerpJ; see `docs/aadl/`),
  `js/playwright-compat/runner.js` (in-browser Playwright for React; host-side
  preview proxy plus an opaque-origin, terminable learner-spec worker),
  `js/pyodide-git.js` / `js/pyodide-unix.js` (POSIX mocks).

Third-party code that executes in the tutorial page or a same-origin worker is
fail-closed. Page and preview scripts use exact versions plus Subresource
Integrity; dynamic cross-origin loads are accepted only when their URL has an
entry in `CDN_INTEGRITY`. Monaco 0.44.0 is served as the complete reviewed
`min/vs` tree under `js/vendor/monaco-editor/0.44.0/`, because its AMD loader
fetches modules, workers, CSS, translations, and its font transitively.
Pyodide 0.27.0 loads the reviewed core under
  `js/vendor/pyodide/0.27.0/`; both Python workers must import that local
`pyodide.js` and pass the same directory as `indexURL` so the Wasm, stdlib,
lock file, and glue script stay same-origin. That directory also owns the
lockfile-complete `pytest` and `hypothesis` wheels required by current
tutorial setup plus the exact `pyflakes` linter wheel. A new tutorial-level
`loadPackage()` dependency requires vendoring its entire lockfile closure;
otherwise the local index correctly fails instead of executing a mutable
remote package. The Python worker retains its pyflakes helper in a separate
Python namespace, outside learner globals. Run/Test clears learner globals;
that cleanup must not remove diagnostics or let learner variable names replace
the linter's imports. The helper lives until its worker is terminated.
Classic workers, whose `importScripts()`
API has no native SRI parameter, must load any remaining remote scripts through
`js/vendor/worker-script-integrity.js`; that adapter verifies pinned SHA-256
bytes before evaluating them, and SQL also supplies a verified Wasm binary.
Prolog loads the unchanged Tau Prolog 0.3.4 core and lists module from
`js/vendor/tau-prolog/0.3.4/`, with its upstream license and `SHA256SUMS`.
Its startup does not request a CDN. Verify that snapshot and the worker's real
language behavior with `node --test scripts/tests/prolog-worker.test.js`.
C++ loads YoWASP Clang `22.0.0-git20542-10` from
`js/vendor/yowasp-clang/22.0.0-git20542-10/` and the WASI execution shim from
`js/vendor/browser-wasi-shim/0.4.2/`. Both are local pinned snapshots with
licenses and `SHA256SUMS`; the compiler snapshot includes Clang/LLVM/LLD and
the WASI C/C++ headers and libraries. `scripts/vendor_cpp_runtime.py` records
the upstream archive integrities and reproduces the local gzip-resource loader
adaptation; compiler binaries are unchanged. The cold compiler download is
approximately 26 MB compressed. Student source is compiled locally, never sent
to a remote compilation service. YoWASP's upstream repository is archived;
future dependency changes require an explicit vendor review, not an assumption
of continuing upstream releases.
Never add a direct remote `importScripts()` call or a floating CDN version.
The root `coi-serviceworker.js` adds COOP/COEP to explicitly marked isolated
document navigations and adds COEP to same-origin dedicated/shared worker main
scripts. Keep both response paths: cross-origin isolation is recursive, so an
isolated document cannot start a worker whose own response omits COEP.

WebContainer has a separate, explicit trust boundary: the repository owns a
reviewed single-file `@webcontainer/api` wrapper under
`js/vendor/webcontainer/`, but that wrapper connects to StackBlitz's
cross-origin, versioned headless runtime and sends the WebContainer workspace
to it. The remote frame cannot execute in the tutorial page's origin, but it is
still a third-party processor of tutorial files; do not describe this backend
as fully local or fully vendored.

When updating a dependency, replace its whole versioned snapshot or refresh
its digest, verify the vendor `SHA256SUMS`, and run
`scripts/tests/runtime-supply-chain.test.js` plus the affected real-backend
tutorial tests.

The v86 engine and BIOS are repository-owned artifacts verified by
`vm/setup.sh`. VM regeneration takes its Alpine image digest, exact top-level
APK versions, TinyCC commit, and artifact hashes from `vm/build-inputs.env`;
do not restore `latest`, branch-head clones, mutable image tags, or `master`
URLs. The complete installed Alpine runtime closure must match
`vm/apk-runtime.lock`; refresh that lock only in a reviewed VM dependency
update. Repositories and generated file metadata remain live inputs, so the
rootfs is not claimed to be byte-for-byte reproducible.

The guest `/init` remains PID 1 and supervises an interactive login shell.
Each shell starts with `setsid -c` on `/dev/ttyS0`, giving Bash its own session
and controlling terminal so Ctrl+C interrupts its foreground job. Ctrl+D on
an empty input line ends input for commands such as `cat`; it is not a general
interrupt. Keep this behavior after shell restarts and in published snapshots.
`scripts/tests/v86-shell-control.test.js` checks both startup paths, interruption,
end-of-input, and file preservation before and after a shell restart.
Exiting that shell, including through `set -e` enabled by sourcing a learner's
script, starts a fresh shell without discarding the guest filesystem or
panicking the kernel. Shell-local learner variables and options reset normally.
`tutorial-code.js` installs its environment/history settings, command-recording
hook, current listener, Git prompt hook, and authored `step_dir` in ordered
`/etc/profile.d/tutorial-*.sh` files, which Alpine reloads for each login shell.
Each update atomically replaces one file and sources it in the current shell;
initial setup, clock synchronization, terminal sizing, and learner commands are
not replayed on shell restart. Persist only runtime-owned shell initialization
there; tutorial setup commands may have destructive or non-idempotent effects.
The Git prompt hook starts its asynchronous FIFO notifier inside a subshell,
keeping it out of the learner shell's job table. Redirecting notifier output
alone does not suppress Bash's job-completion notices. Preserve normal job
control and Ctrl+C; Git refreshes must not print notices, change command
history, or inject serial commands while the learner types or recalls input.
Prompt-triggered refreshes request fresh Git state over RPC if a pushed update
was missed; cached rendering alone is not a recovery mechanism. RPC returns the
state directly, avoiding a shared-file race. Opening the graph requests fresh
state immediately; pushed updates cancel redundant prompt refreshes. Commands
finishing during a refresh schedule one follow-up instead of being dropped.
Transport failures preserve the
last valid graph; a successful empty response clears it for a missing repository.
This image upgrade also invalidates older initial/step VM reset caches through
`V86_SNAPSHOT_CACHE_VERSION`, including cold-boot caches without an asset
validator, so restoring a cache cannot bring back the old PID 1 learner shell.
Saved learner source and tutorial progress remain in their existing stores.

Silent v86 shell work is serialized as one physical Readline input line, using
base64-decoded `eval` to preserve the current shell's directory, exports, and
hooks without recording individual setup lines or heredoc bodies in history.
Each operation emits a separate completion record with its exit status; only
that executed record followed by the shell prompt completes the request. Echoed
input, wrapped lines, and prompt-like command output are not completion signals.
A nonzero final status rejects the request. A deadline rejects active and queued
work and keeps serial output muted; new serial requests and prompt redraws stay
blocked until VM reset clears the failed transport state. Boot forwards setup
rejections to its readiness promise instead of hanging.

First-visit terminal loading spans file synchronization, step setup, entry-state
snapshotting, post-fileload setup, and the authored step directory. Its opaque
loading surface keeps the terminal hidden and inert, and input remains gated
through that full transaction. Success and failure release the loading owner;
only a successful prompt-readiness check enables terminal input. Preserve learner
history across step changes; clearing all history is reserved for initial boot.
Reset waits for active step preparation before restoring the VM, so it cannot
abandon setup's readiness promise and leave the terminal loading indefinitely.
Snapshot cache version 8 invalidates earlier VM reset snapshots that may retain
leaked setup history or pending serial input. Saved learner source and progress
remain in their separate stores; the storage inventory and controls are unchanged.

The v86 VM includes `mandoc` and version-matched manuals for coreutils, Bash,
grep, sed, gawk (`man awk` also works), findutils, diffutils, Git, and Make.
`man [` uses the coreutils `test` manual, which documents bracket syntax.
Git includes its command, configuration, and guide pages, so both
`man git-commit` and `git help gitignore` work. Section selectors such as
`man 1 date` and `man 5 gitignore` are supported. The
`/usr/local/bin/man` launcher delegates to `/usr/bin/man -c -T ascii`, printing
into terminal scrollback or a pipe. ASCII output keeps punctuation readable
through the VM serial display, which handles bytes individually; default
UTF-8 output would show broken bullets in pages such as `git status --help`.
The VM shell has no controlling terminal, so
mandoc's normal pager setup would stop its process group before displaying a
page. Keep this launcher when rebuilding the VM; changing `PAGER` alone does
not bypass that job-control setup.
Upstream pages stay compressed; unused Info manuals and Bash HTML/ancillary
documentation are removed. Shell-only commands (`cd`, `set`, `export`, `local`,
`return`, `exit`, `source`, `read`, `shift`, `break`, `continue`, `help`, `type`) have
small preformatted `cat1/<command>.0` pages generated from the installed Bash
`help -m` during the build. They are compressed by the initrd archive rather
than individually because mandoc does not discover gzipped cat pages without
an index. For commands shared with coreutils, such as `echo`, `help echo`
describes the Bash implementation while `man echo` describes GNU coreutils.
This remains a curated command collection, not all Linux manuals; in
particular, do not install GCC documentation for the VM TinyCC wrapper.
After staging the external `bzImage`, the build removes the redundant guest
`/boot` kernel, initramfs, map, and config. These are not used by v86 direct
kernel boot and can otherwise fill the guest RAM disk during extraction,
silently omitting later command binaries. Snapshot generation rejects the
kernel's `Initramfs unpacking failed:` diagnostic even if a shell appears.

`vm/build-rootfs.sh` stages and validates both boot artifacts before replacing
the published pair. A successful rebuild deliberately deletes the old v86
save-state and its manifests because a snapshot embeds the kernel, initrd,
emulator/BIOS bytes, and memory configuration. After serving the rebuilt
files, run `make vm-snapshot`: `vm/build-snapshot.js` publishes
`state.bin.gz` atomically, writes `vm/dist/SNAPSHOT_INPUTS` with every
compatibility hash/configuration value, and writes `vm/dist/SHA256SUMS` for the
release artifacts. Never restore or commit only part of that set;
`scripts/tests/runtime-supply-chain.test.js` rejects package, kernel/module,
snapshot-input, or checksum drift.

### 4.6 Backends — what each supports

| Feature                | v86 | cpp | pyodide | webcontainer | browser | react | prolog | haskell | uml-editor | compiler | shell-pipeline | tla | aadl | c4 | java | none |
|------------------------|-----|-----|---------|--------------|---------|-------|--------|---------|------------|----------|----------------|-----|------|----|------|------|
| Shell terminal         | ✅  | ❌  | ❌      | ✅           | ❌      | ❌    | ❌     | ❌      | ❌         | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Compiled languages     | C   | C++17 | ❌    | (npm only)   | ❌      | ❌    | ❌     | ✅      | ❌         | ❌ | ❌ | ❌ | ❌ | ❌ | Java 8 | ❌ |
| `git`                  | ✅  | ❌  | mocked  | ✅           | ❌      | ❌    | ❌     | ❌      | ❌         | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Debugger / recorded history | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | State traces | ❌ | ❌ | ✅ | ❌ |
| Live preview iframe    | ❌  | ❌  | ❌      | ✅           | ❌      | ✅    | ❌     | ❌      | ❌         | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Playwright tests       | ❌  | ❌  | ❌      | ❌           | ❌      | ✅    | ❌     | ❌      | ❌         | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| UML assertion tests    | ❌  | ❌  | ❌      | ❌           | ❌      | ❌    | ❌     | ❌      | ✅         | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| C4 model predicates (`tests[].c4`) | ❌  | ❌  | ❌      | ❌           | ❌      | ❌    | ❌     | ❌      | ❌         | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| `pytest`               | ❌  | ❌  | ✅      | ❌           | ❌      | ❌    | ❌     | ❌      | ❌         | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Linter                 | ✅  | ❌  | ✅      | ✅           | ✅      | ✅    | ❌     | ❌      | ❌         | ❌ | ❌ | ❌ | OSATE validation | C4 consistency checks (Problems panel) | Eclipse compiler diagnostics | ❌ |
| Regex / EBNF / AST checks | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Separate Bash command box / fixture checks | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| TLA+ model checking / behavior exploration | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Resolved architecture / flow-latency analysis | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |

Mixed-backend tutorials support `v86`, `cpp`, `pyodide`, `react`, `webcontainer`,
and `browser`. They are for author-controlled backend switches between steps,
not for debugger flows or terminal-first Node labs.

#### Java programming tutorials

Set `backend: java` and provide the active lesson's Java source files in `files`.
Set `run_file` to the source containing the entry point when `open_file` opens a
different type. Run, compiler diagnostics, and Test My Work read the current Monaco
drafts, including edits made since the last Save. The Eclipse compiler targets
Java 8. A source construct can appear in a syntax preview even when the compiler
rejects it at that language level.

The tutorial opens before the JVM finishes warming. The UML worker updates a
local Tree-sitter preview on edits to watched files. After editing pauses, compiler
bindings refine call targets for the same source revision. Open tabs, diagnostics,
symbol navigation, and rename use the current lesson's workspace. `debugger: true`
enables the Java debugger. Ordinary Run and Test use uninstrumented classes.
The main and split editors offer definition, references, hover, completion and
compiler-checked rename. The workspace keeps authored filenames fixed. Type and
constructor rename are unavailable. Breakpoints, step into/over/out and
exception stops run against instrumented bytecode. Watches inspect variables,
fields and array elements. Recorded history is read-only and bounded.
Stop terminates the execution worker. A later Run opens a fresh workspace with
the current editor contents.

Set `test_file` to a learner-editable source with its own main method to enable
the Output pane's Test button. It runs that file with Java assertions enabled.
Test My Work separately runs the authored checks and owns lesson credit.

Each `tests[].command` may supply a complete Java harness with a
`public static void main(String[] args)` in `__Test`. Existing source constraints
`source_must_contain` and `source_must_not_contain` still apply. Project classes
are compiled once per source snapshot and checks run with isolated application
classes. Navigation, Stop, and edits during a check prevent stale credit. See
`js/java/tutorial.mjs`, `js/java/workspace.mjs`, and `tools/java-workspace/`.

#### AADL architecture modeling

`aadl` is a single-backend workspace using the pinned official OSATE Java
libraries (Java 21 bytecode) through CheerpJ 5 / Java 25 in the browser. The runtime
bundle and supported analyses are documented in `docs/aadl/`; official core
validation does not imply that every desktop annex or analysis plug-in is present.

Use ordinary `files` entries ending in `.aadl`, with `language: aadl` when an
explicit language is needed, plus `aadl: {root: Rover_Budget::Loop.budget}` at tutorial or
step level. The step root overrides the tutorial default. The workspace submits
all editor files, not just `run_file`. The root field in the result pane is a
transient selection: it is not written into authored configuration or persisted
as a new preference, and step loading, Reset, and Apply Solution restore the
authored root. No shell setup or solution commands are supported. Keep lessons
single-backend and provide source replacements in solutions.

`js/aadl/language.mjs` registers case-insensitive Monaco lexical highlighting
before editor models are created. It colors core/property keywords, comments,
strings, numbers, common units, and connection/property operators. This is a
presentation aid, not a second parser or a source of semantic validity; OSATE
remains authoritative for diagnostics and the resolved diagram.
File and pane popouts await the same module in their separate browser context
before creating AADL models. The shared extension map also recognizes `.aadl`;
do not duplicate the tokenizer in a popout or the general language registry.

After committed step loading, saved-file restoration, Reset, Apply Solution,
and ordinary edits, the controller schedules validation/instantiation after
1,200 ms. Programmatic restore retains saved completion; student edits, root
changes, Reset, and Apply Solution invalidate exercise credit. The Run action
and Ctrl/Cmd+Enter request analysis. **Test My Work** performs one analysis for
the captured submission and applies every criterion to that result. Automatic
validation never awards credit. Source/root identity and the step-load sequence
are checked before publishing completion; Stop, edits, navigation, destruction,
and stale or incomplete results cannot produce a passing exercise record.

The architecture pane separates diagnostics, the resolved hierarchy/port graph,
and actual latency evidence. The simplified **AADL architecture overview** uses
local ELK layout; it is not complete standard graphical notation. Root and
interior views retain connection-reference boundary segments. Deployment shows
actual bindings separately. Model details provide equivalent component, feature,
connection, and binding tables. Feature-group drawing currently reports an
explicit unsupported-view state; scopes above seven nodes keep complete tables
and ask for a smaller visual scope. Diagram limits do not redefine AADL validity.
Only a rendered drawing exposes the keyboard-scrollable region. Empty,
loading, and explanatory fallback states leave status and model details
available without a diagram tab stop. Resize-only layout keeps the current
drawing in place until the replacement is ready.
There is no text-output popout for this pane. Source buttons use official source
locations and are disabled on stale models. Activating one opens the reported
file through the host's `_setActiveFile` and `_renderTabs`, selects the reported
range (engine end columns are inclusive), and focuses the editor. Adapters reuse
that host API rather than defining their own file activation.
`tests/tutorial-source-locations.spec.js` serves a fixed engine result through
the client adapter so this path runs without the hosted Java runtime.
Direct workspace printing uses
light-palette tables for the selected scope; ordinary tutorial print pages retain
the authored instructions and files.

Narrow panes use a vertical ELK layout with top/bottom ports and wrapped labels
at the inherited paragraph size. Resizing reflows the current resolved snapshot
without rerunning OSATE. The three-component teaching model fits 320 px and
600 px viewports; more complex scopes can still require horizontal scrolling.
Access connections preserve valid component endpoints and their access kind.

The first exercise contract is deliberately specific: `tests[].aadl` has
`fixture: rover-budget-v1` and `criterion: connected-flow`, `complete-budget`,
or `tight-bound`. These require the resolved sensor → control → actuator response
path in `Rover_Budget::Loop.budget`. The timing criteria retain the supplied
4 ms source, 8–12 ms control, 6 ms sink, and explicit zero-delay connections.
`complete-budget` needs complete OSATE evidence of 18–22 ms;
lessons that retain the original requirement also set
`required_upper_bound_ms: 25` on that criterion so changing the requirement cannot
satisfy the exercise. Omit that optional field only when the lesson permits a
different requirement.
`tight-bound` additionally requires a 0–22 ms end-to-end requirement that is
satisfied at equality. Removing a path or contributor, or receiving a smaller
number from absent latency properties, does not satisfy these checks. Do not
reuse this fixture identifier for a different exercise model or describe these
checks as general schedulability, behavioral, or safety proof.

`js/aadl/model.mjs` owns request/result limits and validation; the host adapter
does not inspect source syntax. Completed sessions may retain immutable language
services for a warm next request, while per-request model resources remain
isolated. Ordinary source/root edits supersede the result promise without
restarting engine initialization or overlapping Java operations. While an old
request drains, only the latest queued snapshot is retained. Startup and active
request deadlines belong to that engine work and are not extended by edits.
Stop, reset/navigation, and destruction still terminate active startup/work;
idle Stop preserves the loaded engine. Progress reports verified artifact counts,
Java/language/service initialization stages, and elapsed startup time every
15 seconds. Do not invent a percentage for JVM initialization. Actual-engine
browser tests restore normal Chromium background scheduling, which Playwright
otherwise disables. Timeout/runtime errors remain unassessed. Exercise and renderer unit
tests use recorded official results; actual engine tests are separately needed
to validate the browser transport, model isolation, and current source revisions.

#### C4 model

`c4` is single-backend. `js/tutorial-c4.js` (`TutorialC4.install`) mounts the
C4 editor on each step visit with the step's effective `c4` configuration and
binds it to the Monaco model of `c4.file`, an ordinary tutorial file
(`language: yaml`), so autosave, Reset, `solution.files`, `reseed`, progress
keys, popouts, and print need nothing new and no storage key is added. The
editor runs with `sourceEditor: false` and host undo: its splices land in the
model through `pushEditOperations` under a `writing` guard (one undo step each,
no echo), and canvas Undo/Redo call the model's `undo`/`redo`. Splices that do
not give the editor's text are logged as a console error and replaced by the one
splice that does; the adapter never calls `setValue`, which would clear the
learner's undo history. Programmatic
model text (restore, Reset, Show Solution) reaches the editor as
`setText(text, {reason: 'external'})`; YAML typed on the YAML surface reaches
it after a 250 ms pause. A visible switch labelled **Visual** / **YAML** above
the editor chooses the surface (`aria-pressed`). The tutorial loads the C4
core, renderer, and editor scripts, `css/c4-editor-theme.css`, and
`css/tutorial-c4.css` only when `backend: c4`. The editor mounts with
`size: 'fill'`, so its canvas takes the workspace pane's height below the
toolbar (the inspector and panels follow in the editor's own scroll), and with
`outline: 'collapsed'` when the workspace column is narrower than 60em, so the
drawing gets the column's width (`_c4OutlineStart`; `docs/c4-editor.md`,
"Layout by width"). Up to 900px of viewport width the workspace uses document
flow, and `css/tutorial-c4.css` gives the canvas its regular height.

- **Configuration** (`c4:` at tutorial and step level, §3.2): `read_only` maps
  to the editor's `readOnly` and also makes the YAML surface read-only;
  `locked_fields` (dotted paths, `*` = one key or index) maps to `lockedFields`.
  A YAML-surface edit that changes a locked part (the editor's
  `touchesLockedPath` rule, compared with the last readable text) is undone,
  and a status line names the path in the editor's `lockedSentence` wording
  ("Locked: requirements.FR-22 or a part of it is given by the task, so your
  change was undone here."). Only the locked node (`lockedNodeOf`) is put back,
  so other edits typed in the same pause stay. When the locked node was removed
  or reshaped and cannot be put back alone, the text returns to the last
  readable text and the message names the other edits undone with it. The
  status line clears on the next accepted edit and on a surface switch.
- **Display modes** (`checks.display`): `live`, `on-request` (the editor's
  Check now), `after-submit`. Test My Work and Ctrl/Cmd+Enter (anywhere in the
  editor, or on the YAML surface) run the step's tests in every mode, never
  Check now. The editor routes Ctrl/Cmd+Enter and Ctrl/Cmd+S through its host
  contract (`onRequestCheck`, `onRequestSave`; `docs/c4-editor.md`), so the
  adapter has no key listener of its own. Under `after-submit` the step controls
  show **Submit for review** beside Test My Work, which stays disabled with a
  visible reason until Submit for review (the tutorial's button, the popout's,
  or the editor's own Problems-panel button, which reaches the adapter as
  `onSubmitForReview`) has run in this step visit; `_runTests` refuses the run
  as well. After that the shared controls follow (`_testControlsHTML`), so the
  failed-run cooldown and its "I'm sure" button apply as on every other step.
- **UML-notation views are editable** (spec
  `docs/superpowers/specs/2026-11-12-c4-uml-view-editing.md` §8). Wherever the
  editor is editable, its code (`code of …`), dynamic (`dynamic …`), deployment
  (`deployment …`), and interfaces (`interfaces of …`) views are edited on the
  canvas, as C4-notation views are. Each canvas edit is one `design.yml`
  splice under host undo, so `js/tutorial-c4.js` is unchanged, and **no YAML
  key was added**: a step that opens `dynamic enroll` or `code of policy` gets
  an editable canvas.
  - `read_only: true` still shows the listbox and navigation only.
  - **Locks bind the canvas** as they bind the forms. A canvas edit that would
    change a locked part is refused, and the refusal names the drawn thing
    (the editor's `lockedSentence`). `locked_fields: [layout]` fixes a drawing.
  - **Display modes bind the canvas too.** While a step withholds its checks
    (`on-request` before Check now, `after-submit` before Submit for review),
    the canvas marks which ends a step can have, as the scenario form's pickers
    do. It refuses the others with the general sentence only
    (`step/not-available`), with no reason and no offer. After the checks are
    released, a refusal gives its own code and sentence (`step/no-relationship`,
    for example); the novice profile still gets no "declare a relationship"
    offer.
  - **Predicates are unchanged.** No predicate reads `layout`, and none was
    added. `scripts/tests/c4-tutorial-layout-metamorphic.test.js` asserts that
    adding layout entries to every graded model changes no result. The content
    test and the hint-claim audit also run on models made on the canvas (for
    step 8, `alternatives/step-8/correct-3-canvas-two-replies.yml`).
  - The canvas cannot write what the model cannot hold, such as an invalid
    step from a pasted draft. A step that asks the learner to paste such text
    sends them to the YAML surface, as step 8 does.
- **Grading**: `_runTestsC4` freezes the file text, loads it once, and evaluates
  each `tests[].c4` with `ArchUMLC4.query.evaluate(design, predicate,
  {seedModel, checksConfig})`; `seedModel` is parsed from the step's authored
  starter for `c4.file`, so `same_as_seed` has the same baseline after reload,
  Reset, and Show Solution. Unreadable YAML gives `?` results with "Fix the
  YAML errors first". A selector or id naming a view, scenario, or element the
  learner's model lacks is a learner failure (`false` with the core's message,
  "No view named who-decides yet"), never an author error. Only those
  missing-selector messages (a view, scenario, or environment not named yet, or
  a saved view whose selector names nothing) reach the learner as a detail
  line; every other core message stays hidden, because it can serialise the
  predicate or name the target, so a check shows its description and mark. An invalid predicate
  (unknown key, malformed selector) fails only its own check with a plain
  learner line and logs the author message to the console; a check that throws
  fails alone too. A run whose design text changed before its results were
  shown is discarded with a visible notice ("The design changed while it was
  being checked…"); one from an earlier step load is dropped silently
  (`_discardStaleC4Run`).
- **Hints**: `condition: {c4: <predicate>}` (§3.3) goes from
  `js/tutor-chat.js` to `_evaluateC4Hint(predicate)`, which reads the last
  run's snapshot; a run clears the previous snapshot first, so a run that
  fails before freezing the design leaves every `c4` condition false. Tests
  whose result is `null` (`?`) get no authored or fallback hints: TutorChat
  asks the backend's `_hintForUncheckedTests()` for one card instead, shown
  once, which for C4 is "Fix the YAML errors first" while the design cannot be
  read (and nothing after a run that could not check at all). Backends without
  that hook, such as AADL, keep their hints for `?` results.
  `_renderTestResults` calls TutorChat through `_showFailureHints`, which logs
  a hint failure and continues, so credit, the popout's results, and the
  cooldown still follow.
- **Instruction figures**: ```` ```c4 ```` fences render in the step pane, in the
  instructions popout, and in the print view (which preloads the C4 scripts for
  `backend: c4`, describes the C4 figures the bundle draws before the describer
  loads, and awaits the drawing before `autoprint=1` prints). The popout loads
  the ArchUML bundle and `uml-auto-describe.js` only when a step has an ArchUML
  block, and the C4 core and renderer before them only when the snapshot's
  `backend` is `c4`; fences wait without their class while the scripts load,
  so `UMLShared.renderAll()` (wrapped by the describer) draws them with their
  description. It draws every ArchUML fence type, not only C4 (spec §16).
- Tests: `scripts/tests/c4-tutorial-adapter.test.js` (adapter, vm),
  `scripts/tests/c4-hint-conditions.test.js` (hint conditions with the real
  core, adapter, and TutorChat), the C4 cases of `tests/tutor-hints.spec.js`,
  `tests/c4-tutorial.spec.js` (built page), and
  `tests/c4-tutorial-uml-editing.spec.js` (step 8 edited on the canvas of its
  dynamic view, built page); content:
  `scripts/tests/c4-tutorial-content.test.js`.
- **Hint truth**: a hint must never state what is false of the learner's
  model. The content test audits this. Every conditional hint needs an entry
  in `scripts/tests/fixtures/c4-tutorial/<slug>/hint-claims.yml`:
  - `claims` lists what the text states about the model, each as a §8
    predicate that `holds` or `fails`;
  - `states_nothing` instead gives the reason for advice-only or "if"-hedged
    text.

  Each claim must be true on every graded model on which the hint shows
  (its test fails and its condition holds). The "Hints shown" column of
  `expectations.md` must list exactly the hints shown for each failing test.
  When you edit a hint, update both files. A condition that holds more widely
  than the text's claim fails the audit. To say "only this kind of finding is
  left", use `checks: {max_errors: 0, disable: [<rule>]}`.

##### C4 predicate vocabulary (`tests[].c4` and `{c4: …}` conditions)

Spec §8 of `docs/superpowers/specs/2026-11-08-c4-model-design.md` is
normative; the key tables live in `js/ArchUML/c4/c4-query.js`
(`ASSERTIONS`, `QUERIES`, `FILTERS`). Every map is strict: an unknown key is
an author error with a "did you mean" suggestion.

- **Assertions** (exactly one per predicate):
  - `exists: <query>`, `absent: <query>`;
  - `count: <query>` with one of `equals`, `at_least`, `at_most`;
  - `every: <element filter>` with `satisfies: <element filter>`;
  - `checks: {max_errors, max_warnings, rules, categories, disable}`;
  - `view: {view: <selector>, shows, hides, max_elements}` (`shows` and `hides`
    take ids or element filters);
  - `same_as_seed: <element filter>`, or
    `same_as_seed: {interface: <interface filter>, part: all | syntax}`.
- **Queries** (exactly one): `element`, `relationship`, `responsibility`,
  `step`, `requirement`, `interface`, `operation`.
  - `step: {scenario, from, to, in_fragment, reply}` matches one step of a
    scenario. `scenario` is required. `in_fragment` is
    `alt | par | opt | loop | break` at any depth. `reply: true` uses the
    reply classification that `xlevel/scenario-step` uses. The C4 tutorial's
    step 8 grades the `alt` branch with it.
  - `requirement: {id, kind, text_any}` matches entries of `requirements:`.
    Use it to guard a requirement count, so an emptied `requirements:`
    section cannot make `rdd/uncovered-requirement` pass vacuously.
- **Filters**:
  - *Element*: `id`, `type`, `kind`, `name`, `name_any`, `in`, `parent`,
    `external`, `technology` (`present | absent`), `technology_any`,
    `stereotype`, `pattern`, `pattern_role`, `style`, `owns_any`,
    `has_responsibility`, `responsibilities_at_least`, `provides_interface`.
  - *Relationship*: `from`, `to`, `description_any`, `technology`,
    `technology_any`, `connector`, `derived` (`include | exclude | only`),
    `in_view`, `uses`, `uses_interface` (`present | absent | whole`),
    `requests`.
  - *Responsibility*: `of`, `id`, `kind` (`know | do | decide`), `text_any`,
    `refines`, `leaf`.
  - *Interface*: `id`, `of`, `in`, `name_any`, `style`, `has_operation`,
    `used_by`.
  - *Operation*: `id`, `of`, `syntax_any`, `purpose`, `side_effects`,
    `restrictions`, `errors_at_least`, `examples_at_least`, `realizes`,
    `realizes_any`, `realizes_at_least`, `input_has_field`,
    `output_has_field`. `restrictions` and `errors_at_least` count the
    interface's entries too.
  - *Field*: `name_any`, `type`, `type_any`, `meaning`, `unit`, `format`,
    `constraints`, `values` (`present | absent | meaningful`), `unit_any`.
- **Interface predicates**:
  - `uses: enrollment-api.submit-plan` matches a use of that operation;
    `uses: enrollment-api` matches any use of the interface.
  - `uses_interface: whole` finds a relationship that names a whole interface
    instead of one operation.
  - `realizes: <id>` holds when the operation realizes the responsibility
    directly, or covers every direct refinement of it.
  - `realizes_any` matches only the ids written in `realizes`, so use it in
    hint conditions.
  - `same_as_seed: {interface: {id: …}, part: syntax}` compares only the
    syntactic view: style, technology, version, each operation's id, syntax,
    input, and output, and each type's fields with their type, required flag,
    allowed values (without meanings), and constraints. Meanings stay
    editable.
- **Text matching**: `name_any`, `owns_any`, `text_any`, `description_any`,
  `technology_any`, `syntax_any`, and `unit_any` are case-insensitive
  substring matches after folding whitespace and hyphens. Use them for name
  lookups with a documented synonym set and in hint conditions. Grade
  allocation, refinement, and interface semantics structurally: seeded ids,
  `refines`, `of`, element types, relationships, presence and counts, and
  `checks:` over named rules. The one exception is `unit_any` for a fixed
  domain unit whose accepted spellings the step documents.
- **No vacuous passes**:
  - Every referenced id must resolve, or the predicate fails ("unknown element
    policy").
  - `every` over an empty set fails.
  - A `checks:` predicate applies the step's `c4.checks` configuration first
    (severity overrides, `disable`), then its own filters. The content test
    rejects one whose selected rules have none at the asserted severity.
  - Problems-panel diagnostics never award credit on their own; only a
    `checks:` test does.
  - A `checks.ignore` entry in `design.yml` cannot pass a `checks:` test,
    because the tutorials set `checks.honorFileIgnores: false`.

##### Writing C4 steps: tests, hint ladders, and guards

- **One reason to fail per test.** Write a description that names the
  criterion, not the answer. For example, write "Relationships: every
  relationship says what it asks for", not the description the learner should
  write. Group related tests with a short label prefix ("Kept parts:",
  "Names:").
- **A hint ladder on every test.** Hints belong to their test (`tests[].hints`),
  so a learner only sees advice about the checks that failed.
  - The first hint is unconditional and orients: where to look and what to
    compare.
  - Later hints are conditional (`condition: {c4: <predicate>}`) and diagnose
    the structure that is wrong ("Your relationship names the whole
    Enrollment API…"). They may also scaffold the next decision.
  - A test may keep one orienting hint by design: a guard whose one hint says
    what to undo, or a check that repeats, later in the step, a decision the
    learner just made with a full ladder (fading). Say why in a YAML comment
    beside the test and list it with the reason in `singleHintTests` of the
    content test, which fails on any other test without a conditional hint.
  - Keep the conditions of one ladder mutually exclusive where their advice
    would contradict.
  - Never give the target text. Never use the word "misconception". Write
    "C4 model" in lowercase in learner-facing text.
- **Reachability and truth.** The content test requires every conditional
  hint to show on at least one graded model whose test fails (or to be
  allow-listed with a reason in `unreachableHints`). The claim audit
  ("Hint truth", above) checks that it is true wherever it shows. A hint that
  names a missing id is silently false, never an author error.
- **Guard tests** protect a part the step supplies, so they pass on the seed
  by design. The content test exempts them from "the seed fails" and instead
  requires a `wrong-*` model whose header names the guard as failing. Mark the
  test `guard` in `expectations.md`. Three patterns:
  - A *kept-part check* that a seeded element or relationship survives, for
    example `exists: {relationship: {from: registration, to: billing}}`.
  - A *seed comparison*: `same_as_seed: {id: coordinator}`, or, for a given
    syntactic view whose meanings the learner completes,
    `same_as_seed: {interface: {id: enrollment-api}, part: syntax}`. The
    baseline is the step's authored starter, not anything stored, so it is
    the same after reload, Reset, and Show Solution. Locks
    (`locked_fields`) are a convenience; grading never relies on them.
  - A *`checks:` guard* that passes vacuously on a seed with no findings of
    the selected rules, and fails as soon as the learner's own addition
    raises one. An example is "no `rdd/no-reason` or `c4/vague-relationship`
    warning" in the C4 tutorial's step 5. Pair it with a targeted test of the
    step, since the guard alone would pass on an untouched seed.
- **Graded models.** The content test grades each step's solution, seed,
  `alternatives/step-N/*.yml` (at least two correct alternatives with renamed
  ids, synonyms, or relationships declared one level deeper; and plausible
  wrong models: keyword-stuffed text on the wrong element, a deleted target, a
  DECIDE moved to the coordinator), and `models/step-N-reference-*.yml`.
  - Each alternative's first line states its expected results
    (`# WRONG (why): must fail T2 (reason)`, or `# CORRECT (…): must pass T1`).
  - `expectations.md` is the oracle table: each test's role, the results
    model by model, and the hints shown.
  - Every `locked_fields` path must name a part of the seed, and the solution
    and correct alternatives must leave it unchanged.
- **What the checks cannot judge.** Every step says it in its instructions
  (for example whether a purpose is true, or whether an error list is
  complete) and has one reasoning check: a knowledge-check item or an Explain
  prompt.

##### The C4 tutorials and their page pairs

| Tutorial | YAML | Live page | Print view |
|---|---|---|---|
| The C4 Model in Practice (9 steps, about 91 minutes) | `_data/tutorials/c4.yml` | `SEBook/architecture/c4-tutorial.md` | `SEBook/architecture/c4-tutorial/print.md` |
| Describe an interface (4 steps, about 30 minutes; learning objective 7) | `_data/tutorials/c4-interfaces.yml` | `SEBook/architecture/c4-interfaces-tutorial.md` | `SEBook/architecture/c4-interfaces-tutorial/print.md` |

Both pages follow §4.2. The interface tutorial's page sets
`index_after: c4`, so `/SEBook/tutorials` lists it right after the C4
tutorial. Its step 2 shows the guard pattern: the given syntactic view of the
Enrollment API is locked syntax leaf by syntax leaf in `locked_fields`, and
graded by `same_as_seed` with `part: syntax`. Steps 1 and 4 are quiz-only
steps (`min_score: 0.8`) with a `read_only` editor. Both tutorials share the
fixtures layout under `scripts/tests/fixtures/c4-tutorial/<slug>/`.

#### TLA+ and PlusCal

`tla` is single-backend and uses the official SANY parser, PlusCal translator,
and TLC checker through a dedicated Java 11 runtime in CheerpJ. TLC still has its own executable-specification and finite-state
requirements; browser memory and time are bounded. Do not promise theorem
proving, unbounded verification, arbitrary Java module overrides, or a desktop
TLC debugger session. See `docs/tla-backend.md` for the deployment contract.

Use ordinary `files` entries with `language: tlaplus` for `.tla` and
`language: plaintext` for `.cfg`. Set `run_file: Model.tla` on each step and
`tla: {config_file: Model.cfg}` at tutorial or step level; a step overrides the
tutorial default. Every configuration is visible and editable. Put finite
constant assignments, `SPECIFICATION` (or `INIT`/`NEXT`), and selected
`INVARIANT`/`PROPERTY` declarations there. Explanations must identify any
fairness assumptions, disabled deadlock check, constraints, or omitted
properties that affect the conclusion. Standard file drafts, Reset, solution
files, stable keys, and print views apply. No shell setup is needed.

The workspace separates **Check every reachable state**, **Explore one
behavior**, and **Check syntax / translate PlusCal**. Checking and exploration
translate PlusCal automatically; generated TLA+ is derived output, not the
authoritative editable source. Counterexample navigation shows named values
and changes, plus liveness loops when present. This is state/behavior
inspection, not the shared call-stack debugger. Exploring one path and
evaluating an operator at one state never establish universal properties.
Operator watches require a live exploration session; completed counterexamples
retain values for inspection after their checking JVM is released.
An interrupted or incomplete check does not establish a pass. Results from
older editor text are stale and must be checked again.
**Show source for this message** and **Show this step in the source** reveal
locations exactly as the AADL source buttons do, switching to the reported
file when another one is open.

Optional declarative checks use `tests[].tla: {status: complete}` or
`{status: counterexample, reason: invariant}`. Reasons currently include
`exhausted-state-space`, `invariant`, `deadlock`, `liveness`, and `property`.
Only completed checker outcomes can be assessed; errors, incomplete runs,
and cancellation remain unassessed. Status/reason-only checks use the learner's
configuration and can be bypassed by weakening or removing its property.

For exercise feedback, supply `tests[].tla.invariant` or `property`, plus
`model_config`. These expression fields are mutually exclusive: `invariant`
checks every reachable state; `property` checks a temporal property of behaviors.
Both require a nonempty instructor
configuration. `js/tla/assessment.mjs` creates an unused
`SEBookTutorialCheck[2…].tla` module extending the learner entry and defining
`SEBookProperty`; a separate trusted `.cfg` appends `INVARIANT SEBookProperty`
or `PROPERTY SEBookProperty` as appropriate.
All semantic work stays in the official translator and TLC, including PlusCal
in the extended learner module. Generated check files do not replace editor
files. A trusted `model_config` alone is also supported for other property
configurations. Each test runs against a fresh JVM. The shared **Test My Work**
panel provides result-specific plain-text feedback; no new custom feedback
YAML fields are introduced. Incomplete or stale checks never award credit.

`_data/tutorials/pluscal.yml` is the ten-lesson C-style introduction: playlist
states and invariant construction, ticket interleavings and atomicity, temporal
truth and weak fairness, response-formula construction, a bounded-upload
capstone, and scoped evidence. Worked examples fade to repair and construction;
the design rationale and source mapping live in `docs/pluscal-tutorial-design.md`.
Exploratory lessons have no code grade. Authored checks use independent state
and temporal requirements, with separate reachability witnesses for success and
exhausted failure in the capstone. The formula-writing lesson compares both
implication directions over its fixed positive/negative behavior fixture; this
is not unrestricted temporal equivalence. Its selected configuration is assessed
separately where configuration editing is the task. Early guard/label repairs
have explicit edit scopes; their terminal-state invariants alone do not prove
termination. Hints use the existing `source_matches` condition to retain the
PlusCal algorithm inside the TLA+ comment; whole-source absence checks must be
anchored absolutely even when inner definition patterns use multiline anchors.
Version 2 uses new stable lesson keys so prior short-introduction completion
does not credit the expanded lessons; the shared runtime preserves legacy drafts.
The companion `_data/tutorials/tla.yml` combines explicit TLA+ actions and
exploration/reflection with optional bound, concurrent-completion, and eventual-
completion checks. Its reference constant configuration is explicit in the
instructions. Both use `require_tests: false`,
`require_quiz: false`, and `allow_skip_steps: true`. Even trusted properties
do not establish model adequacy: consider vacuous repairs that remove the
behavior the exercise intended to model.

`scripts/tests/tla-tutorial-content.test.js` runs the authored starters and
solutions against the pinned official tools, with negative invariant and
liveness cases. Set `JAVA_BIN` to a Java 11+ executable for those checks.
Browser tests must separately verify runtime startup, Stop, stale results,
the editable configuration, keyboard-only state navigation, and print output.

`shell-pipeline` interprets the separate **Shell command** textarea with the
pinned just-bash browser bundle. Current editor files seed a fresh in-memory
filesystem for each Run; relative paths and the initial working directory use
`/home/student`. Shell-created files, variables, functions, options, and directory
changes do not survive the next Run and never write back to editor models.
Put dependent statements in the same command. Use `autosave_type: files`,
`reseed: true` for lesson-local input files, and stable step keys for drafts.
`setup_commands`, `run_file`, and solution command replay are unsupported;
`solution.command` replaces the command textarea without executing it.

This backend supports the shell chapter's verified text/file commands and
pipeline/redirection syntax, not arbitrary Linux programs. Networking,
compilers, archives, real job control, and an interactive stdin terminal are
unavailable. `&` executes sequentially and `wait` is a no-op. Disclose the
pinned option limits (`tail -f`, `tac -s`, `tee -i`, interactive file prompts,
`mkdir -m`, and `bash -n/-x/-v`) and link the Linux tutorial for those exercises.
See `docs/shell-pipeline-compatibility.md` for the exact contract and alternatives.
Stop terminates the worker; the next request creates a new one. Execution is
bounded to two seconds, 1,000 commands, 32 KiB output, and 1 MiB file contents,
with a four-second host deadline per execution and separate 15-second startup
deadline. This is inspectable formative feedback, not secure exam grading.

`cpp` compiles a C++17 translation unit and runs its `main` function on every
Run; it does not reuse a binary from a previous successful compile. Current
workspace files are synced beneath `/tutorial`, which is also the include
root. Author a named `run_file`, normally `main.cpp`, and `language: cpp` for
the editor. Compilation uses the pinned local YoWASP Clang module worker;
the resulting WebAssembly executes in a fresh WASI program instance. Every
request starts with a fresh compiler filesystem assembled from the in-memory
source mirror, so a compile failure cannot execute an old program.

This backend uses the output panel, with compiler diagnostics and program
output, rather than a shell terminal. It requires no VM, `SharedArrayBuffer`,
or cross-origin isolation. There is no interactive stdin control, shell
command interface, or promise of arbitrary operating-system libraries. The
pinned WASI C++ library does not support exception handling, so compilation
uses `-fno-exceptions`; do not author `throw`, `try`, or `catch` exercises for
this backend. Classes, references, strings, streams, and local headers are
available. Use starter files and `solution.files`; `setup_commands`,
per-backend setup commands for `cpp`, and `solution.commands` are unsupported.
Compilation and execution share a 30-second host deadline for each Run or
automatic check.
Output is capped at 256 KiB per request, and the generated student program's
WebAssembly memory is capped at 128 MiB; the compiler itself has separate
memory requirements. Stop and deadline expiry terminate the worker; restart
restores the current editor files before Run becomes available again. This
compiler workspace adds no persistence beyond ordinary tutorial autosave.

The CS131 refresher alternates `cpp` and `pyodide` workers lazily, preserving
edited source in the host while replacing the active language worker. Its
Point exercise checks actual resulting coordinates; explanations still need
manual review. Other C++ exploration steps can run their programs and compare
the observed behavior with the lesson's manual review prompts. A successful
Run proves that one program executed, not that every exercise requirement was
verified; keep automatic `tests:` separate from that exploratory feedback.

A mixed tutorial that declares a `v86` step renders the terminal as a third
`.tvm-runtime-panel`, keyed off `TutorialCode._mixedNeedsTerminal`. That flag
also pulls xterm into `_loadDependencies` and starts the terminal in
`start()`; the panel is re-`fit()` each time it becomes visible, because xterm
measures a hidden container as zero columns. See §3.1 for the authoring
consequences (per-backend setup commands, no Run button, no v86 prewarm).

`prolog` is a single-backend worker mode. Run consults the step's `run_file`
(falling back to the active editor file) as source text in a fresh session,
then executes that step's `default_query`. It never reads the separate
Terminal prompt or command history. An absent or empty `default_query`
loads the program without submitting a goal. Prolog `files[].path`, `solution.files[].path`,
`open_file`, and `run_file` accept either workspace-relative paths (`main.pl`)
or absolute paths below `/tutorial/` (`/tutorial/main.pl`). The constructor
normalizes these to one relative editor identity without mutating the supplied
configuration. The two spellings may be mixed across references to the same
file; paths escaping `/tutorial/` are rejected. This keeps Run, tests, and
solution application from looking up different editor models or writing
`/tutorial//tutorial/...` paths. A bare source string such as `ready.` is never
treated as an implicit URL. Import list predicates explicitly with
`:- use_module(library(lists)).`. The worker installs the course compatibility
clause `not(Goal) :- \+ Goal.` before consulting learner code. Core terms,
unification, backtracking, recursion, arithmetic, negation, cut, and collections
use the real interpreter. This is a bounded educational environment, not full
SWI-Prolog: it does not supply SWI-specific constraint libraries
or host file/terminal access. Interactive queries display at most 100 answers;
each answer has a 100,000-inference budget, with the shared host watchdog and
Stop/restart path also active. Limits must be reported, not described as proof
of finite failure. No new persistence keys are used.

`haskell` is deliberately a single-backend mode. A hidden
`sandbox="allow-scripts"` iframe owns a persistent, serialized MicroHs REPL
session and loads the locally pinned, single-threaded MicroHs 0.16.6.0
WebAssembly runtime. Each expression is deserialized into fresh runtime values;
compiled combinator syntax and type information may be reused. The local bundle embeds the unchanged
upstream Wasm bytes through `Module.wasmBinary`, followed by the unchanged
upstream JavaScript loader; see `js/vendor/microhs/README.md` for the pinned
hashes and packaging recipe. Keep it self-contained so the opaque-origin
frame does not depend on CORS-enabled Wasm fetches. The
parent page talks to that frame through the Worker-like, namespaced
`postMessage` proxy in `TutorialCode`; keep the source, origin, and namespace
checks intact. Do not add Haskell to mixed-backend dispatch or enable the
cross-origin-isolation service worker for it; MicroHs does not use
`SharedArrayBuffer` or worker threads. Before each Run, the runtime syncs all
workspace files and invokes `:main` in the module derived from `run_file` (or
the active `.hs` path). Use `Main.hs` as the conventional entry point.
`js/haskell-worker.js` retains imports and compiled code only after successful
compilation. It compares complete workspace file bytes before each request,
including files written by learner IO; changed inputs trigger MicroHs's own
content-hash/dependency validation through `:reload`. The snapshot is bounded
at 1 MiB and 128 filesystem entries. Symlinks, oversized workspaces, and
unreadable entries disable reuse and fall back to reload. Scope changes remove
old imports; compiler/runtime errors invalidate reuse. Never cache expression
results or mutable top-level runtime values. MicroHs 0.16.6's `TranslateMap`
contains `Exp` syntax, and `translateWithMap` deserializes it anew per expression.
Normal requests finish when a request-specific REPL prompt appears on its own
line. This avoids compiling a second Haskell expression solely for completion;
ignore the marker inside its echoed `:set prompt=...` command. Reset the normal
prompt before the next request. Compiler zero-delay yields and adapter completion
callbacks use a `MessageChannel` task queue: timers are throttled in the hidden
sandbox and can exhaust an otherwise finite program's execution deadline. The
initialization hook replaces the pinned loader's `safeSetTimeout` only for a
zero delay, preserves `callUserCallback`, and leaves positive waits such as idle
input polling unchanged. Keep real task boundaries so Stop and incoming messages
can run; microtasks alone would starve them. The hook checks these internal
loader globals, just as the Asyncify stack hook below checks its pinned ABI.
Verify scheduling through `tests/haskell-scheduling.spec.js`, which restores
Chromium's normal background throttling; default Playwright launch flags mask
this failure. Haskell boot uses the shared worker-initialization owner so
termination clears the boot timer and rejects readiness; messages from a replaced
frame cannot settle a newer startup. Test pass/fail and live-debug completion still
use qualified `Prelude.putStrLn` markers. Author
`files[].path`, `solution.files[].path`, and
`run_file` as workspace-relative paths such as `Main.hs` or `Helpers/Math.hs`;
the host adds `/tutorial/` when syncing files. Absolute `/tutorial/...` paths
are not a supported Haskell authoring form. Haskell `setup_commands` and `solution.commands` are
intentionally unsupported; express setup and solutions through workspace files.

#### Prolog query interpreter

Every `backend: prolog` tutorial automatically offers **Output** and
**Terminal** view buttons, following the Haskell interaction model.
`js/prolog/interpreter.js` owns the accessible query transcript, inline `?-`
prompt, and bounded, page-session-only command history. Its light, dark, and
print presentation shares `css/tutorial-interpreter.css` with Haskell; `TutorialCode`
loads and disposes the component with the tutorial.

- **Run** and **Debug** use the step's authored `default_query` and designated
  `run_file`. **Test My Work** also checks that designated entry file. These
  actions never consume the Terminal draft or previous query. Run displays
  ordinary Output; returning to Terminal preserves its draft and transcript.
- Terminal queries use the active Prolog editor file, including
  unsaved changes. Each submission consults that file afresh, so query-created
  facts and bindings do not persist into the next command. Reusable facts and
  rules belong in the editor. An optional trailing period is accepted, and all
  answers are requested automatically within the existing worker limits.
- The existing worker `{ type: 'run', id, path, query }` protocol remains in
  use. While the exclusive interpreter execution transaction is active, its
  `onOutput` callback receives Prolog stdout/stderr for the transcript; other
  execution output follows the normal Output path. Keep interpreter output
  separate from ordinary Run, debugger output, and exercise checks.
- Terminal execution shares the host guard with Run, checks, step loading,
  and the debugger. Stop and timeout use the existing disposable-worker
  recovery path, restoring the current workspace before another query runs.
- Submitted commands and results share a scrolling terminal with a fresh inline
  prompt. Keep the input outside the live log, preserve text selection, and
  let Tab leave the prompt. Enter evaluates; Up/Down recall commands; Ctrl+L
  clears the transcript; Ctrl+C interrupts or cancels unfinished input while
  selected text retains Copy. These Ctrl shortcuts also use Ctrl on macOS.
  Visible Previous query, Next query, Clear transcript, and Stop evaluation controls
  provide pointer alternatives; keep `/shortcuts/` synchronized.
- The history and transcript add no browser storage keys. The Output popout
  remains an Output surface; it has no Prolog query textbox and does not mirror
  the Terminal. The terminal controls are hidden in print.

Keep the Prolog interpreter UI tests, existing Prolog tutorial tests, worker
contract tests, and language-debugger tests passing. Verify default-query Run
remains independent of interpreter edits, active-file queries use fresh source,
history restores unfinished drafts, and errors or Stop permit another query.

#### Haskell expression interpreter

Every `backend: haskell` tutorial automatically offers **Output** and
**Terminal** view buttons; no YAML opt-in is needed. The interpreter is
MicroHs, not GHCi. `js/haskell/interpreter.js` owns the accessible transcript,
inline shell prompt, and bounded, page-session-only history; presentation lives in
`css/tutorial-interpreter.css`, shared with Prolog. Its semantic color variables follow the site's
light/dark theme, including input, transcript, help, and control states.
`TutorialCode` loads both alongside cycle diagnostics.

- Evaluate one-line Haskell expressions, including calls to functions in the
  active `.hs` file, without adding `main`. Use `:type expression` or `:t expression`
  to inspect a type without evaluating its value.
- Each request syncs all editor models (including unsaved changes), validates
  workspace contents, and uses the active file's scope. Unchanged source can
  reuse compilation; every expression still receives fresh runtime values.
  Explicit modules respect their exports;
  a headerless `Main.hs` uses a temporary named module so its definitions are
  available without requiring `main`. Temporary source never replaces learner files.
- Terminal diagnostics explain unprintable function results and offer a conditional
  tuple-versus-curried-arguments hint (for example, `f(9,12)` versus `f 9 12`).
  Tuple arguments remain valid Haskell; never rewrite input or presume function
  arity. Preserve the original error in expandable **Compiler details**.
- Each request starts with fresh module scope. Reusable definitions belong in
  the editor; expression-local bindings use `let … in …`. Other colon commands,
  shell commands, and multiline input are rejected with a diagnostic.
- Worker protocol: `{ type: 'evaluate', id, path, expression, silent: true }`
  returns `{ type: 'run_done', id, exitCode, stdout, stderr }`. Results stay in
  the interpreter transcript, separate from program output and exercise checks.
- Evaluation shares the host execution guard with Run and checks. A paused
  Haskell debug session does not block the terminal: the expression runs in the
  main runtime, separate from the debugger's executor, and does not step or
  change the trace. Names that exist only in the paused call are not in scope.
  Stop and the execution deadline restart the sandbox, then permit another
  expression. Type queries bypass value-demand cycle checks; expression checks
  pass `executeExpression: true` to the cycle analyzer to follow known IO demand.
- Input and output share one scrolling terminal: submitted commands remain in
  the transcript, results follow them, and a fresh inline prompt becomes editable
  when execution completes. Keep the input outside the live log to avoid
  announcing keystrokes, preserve text selection, and let Tab leave the prompt.
  Keep terminal padding and transcript gaps compact without reducing readable
  type or button targets; leave room for focus outlines and let controls wrap.
  At the tutorial’s narrow-screen breakpoint, the interpreter uses natural
  document flow with bounded terminal scrollback so its prompt cannot collapse.
- Enter evaluates; Up/Down recall history; Ctrl+L clears the transcript; Ctrl+C
  interrupts execution or cancels unfinished input (selected text retains Copy).
  These Ctrl shortcuts also use Ctrl on macOS. Visible Previous/Next command buttons
  offer the same history actions. Keep `/shortcuts/` synchronized. No persistence
  keys are added. The terminal controls are hidden in print.
- The help includes local GHCi guidance (`ghci Main.hs`). Do not label the browser
  engine GHCi: that would imply compiler and session capabilities it does not have.

Run `tests/haskell-interpreter.spec.js` for actual compiler protocol and UI coverage,
including modules without `main`, fresh edits, type queries, error recovery, and
isolation from Run and gates. Keep the existing Haskell backend and tutorial suites
passing when changing its integration.

#### Prolog and Haskell debugging

Set `debugger: true` to expose Debug, source breakpoints, stepping, the
variable/stack inspector, recorded history, and synchronized debugger popouts.
The existing Prolog and Haskell tutorial families opt in. These two backends
use `js/debugger/language-channel.js` and cooperative runtime messages, so
neither requires cross-origin isolation or `SharedArrayBuffer`. Do not enable
the isolation service worker solely for their debugger flag.

Each debug session owns a separate Prolog worker or sandboxed Haskell frame.
It receives the current editor files and the same step `run_file` as Run;
Prolog receives the step's `default_query` as one complete goal string,
independently of the Terminal prompt and history. Stop destroys
that executor. Normal Run and Test keep their own runtime and file state.
The host applies a 120-second boot watchdog and a 30-second execution
watchdog by default (`debugger_options.execution_timeout_ms` overrides the
latter). A paused session has no reading deadline. Navigation, restart, and destruction discard old runtime
messages. Output and errors go to the normal output panel.

Prolog traces actual Tau Prolog resolution, including alternative solutions
and variable substitutions. Source highlights identify the owning clause;
they are not imperative line-by-line execution. Watches inspect in-scope
Prolog variables or terms without executing new queries. Conditional
breakpoints accept pure term equality and numeric comparisons. The
interpreter's inference and answer limits remain explicit errors, never false
proof of finite failure. The pinned vendor interpreter is unchanged. Prolog caps traces at 5,000 events
by default (`max_history` or `max_snapshots`, at most 50,000), with the existing
100-answer and 100,000-inferences-per-answer bounds.

Haskell debugging instruments top-level equation alternatives in
`js/debugger/haskell/instrument.js`. MicroHs performs the original pattern
matches in source order; fallbacks record failed matches. The trace exposes
attempts, matching patterns, selected equations, Boolean guards, and `if`
conditions (including conditions in an equation's `where` scope). Equation
breakpoints stop at selection; guard/condition breakpoints stop before the test.
Step Into also visits attempts and failures. Nested local functions and IO
statements have no independent call frames. Explicit module braces, semicolon
declarations, infix equations, and pattern guards produce actionable diagnostics.
Trace events and frames also carry `source_focus`: a semantic `role`, original
`text`, and a one-based Monaco `range` with an exclusive end column. Its columns
count UTF-16 units (a tab occupies one unit), unlike compiler diagnostic columns.
Pattern attempts focus the equation header; selection and return focus the
chosen body; tests focus their condition; local demand focuses the binding RHS.
Known suspended callers focus the application that demanded the current call.
History freezes these spans along with values. Main and detached editors box
the exact span only while its text still matches the editor model. While the
current event is choosing an equation (`call`, `try`, `match`, or `reject`),
and on the selection step itself, the editor lists the call's arguments and
every equation in a view zone and boxes each header. Gutter arrows use a
distinct shape for tried, not matched, matched, and not reached; words in the
list carry the same states. On the selection step the chosen body stays
highlighted beside that list. Monaco hides view zones from the accessibility
tree, so `editor-attach.js` mirrors the equation list as a screen-reader status
outside the editor; keep both copies synchronized and remove the status when
the overlay leaves on the following event.
Haskell does not show the equation list in Variables; that list is the editor
overlay. Variables shows argument bindings and local bindings, including
pattern-binding types. Hovering a pattern or local name
shows its type and current value.
This adds source precision to existing events, not a step for every primitive
arithmetic reduction. Never force values to populate a highlight or preview.

Trace locations map to original source lines. `instrument()` also records each
generated character's source offset (`origins`) and returns `locate(line,
column)`. The worker rewrites compiler diagnostics (`"file": line L, col C`) and
runtime error locations (`"file",L:C`, e.g. from `error`) to the learner's line
and column, matching an uninstrumented Run. MicroHs counts columns in code
points with tab stops every 8 columns; a column inside generated debugger code
keeps only its mapped line rather than a guessed column. Generated code must
stay byte-identical when changing origin tracking; verify every origin names
the same source character.

`js/debugger/haskell/helper-source.js` supplies lazy Haskell observers and the
private GETRAW handshake. Observers reveal values **only when demanded through
the observed call**; never use `show` on arbitrary arguments or traverse lazy
fields to populate the panel. Explicit signatures support Int, Word, Bool, Char,
Float, Double, lists, pairs, and Maybe; unannotated list patterns support list
structure. Unrecognized/custom types, polymorphic fields, and potentially
shadowed Prelude types stay opaque without adding type-class constraints.
Integer is not a primitive Int. Function-valued results remain functions.
An underscore means “not observed yet”, not proof of global unevaluatedness.
`js/debugger/haskell/call-sites.js` also retains supplied argument expressions
for direct saturated calls in an unambiguous same-module scope. Application
markers associate these with actual demanded calls. Literal list/pair syntax
and forwarded pattern bindings appear immediately; arbitrary computations stay
expressions until observed. Previews using source information are labeled
“supplied”, separately from each argument's `observed_repr`. Do not evaluate
source expressions in JavaScript or force Haskell arguments to fill this view.
Ambiguous local scopes, partial applications, and imported callees fall back to
ordinary observations. Source previews and structural copying are bounded.
Argument observations, supplied expressions, pattern bindings, equation status,
and condition outcomes are frozen in each history snapshot. A delayed condition may resume the scope
of a call that already returned; the view labels that explicitly.

`js/debugger/haskell/local-bindings.js` discovers direct simple `where` value
bindings. Their original RHS is wrapped lazily, preserving sharing and scope.
The Local bindings are still recorded. Hovering the name shows the defining
expression until demand, then the observed value. Concrete observers use
explicit local signatures or conservative type-equivalent use contexts; never
add `Show` constraints or guess a numeric type from literals. Unknown types
remain opaque. Binding-demand and binding-result events preserve the owning
call's context, including after its outer result returned; history stays frozen.
Nested local functions, destructuring bindings, and `let` scopes are not exposed
as local value definitions. Binding breakpoints stop on demand, not declaration.

Shared main/popout rendering shows the call stack and descriptive history
entries. Equation arguments and choices appear in the editor overlay through
the selection step. Hovering a name shows its type and value. Haskell hides
Watch. Variables lists argument bindings and local bindings. Arbitrary watch evaluation,
mutation, conditional breakpoints, and exception breakpoints remain unavailable.
See [`docs/haskell-debugger-design.md`](../../../docs/haskell-debugger-design.md)
for the GHCi, Hat, HOOD, and Haskelite research behind these choices.

Ordinary Continue events acknowledge input before MicroHs enters its polling
wait. Initial pauses, stepping, breakpoint sites, and history-limit events remain
deferred until stderr has been captured and Asyncify has unwound. Do not replace
those boundaries with synchronous resumption. Haskell traces stop at 2,000 events by default (`max_history`, at most
10,000). Output produced before a pause is available immediately. The adapter
sets the pinned loader's Asyncify continuation buffer to 256 KiB in
`Module.onRuntimeInitialized`, before its first allocation; this avoids the
upstream 4 KiB buffer's recursive-debug overflow without modifying vendor bytes.
The hook depends on the pinned generated loader's internal ABI and checks it
explicitly. Keep the deep-recursion/Step Out regression when upgrading; prefer
an upstream build-time `ASYNCIFY_STACK_SIZE` setting when rebuilding the bundle.
MicroHs
normally yields between reductions, but a demanded cyclic local alias can
remain inside its indirection-following loop without yielding. Because the
existing compiler needs an iframe rather than a Worker, that pathological
case can also delay the host watchdog and Stop; reloading the page may be
necessary. Do not claim hard cancellation for every Haskell expression.

Both traces are read-only. Step Back and the history slider inspect captured
states; moving forward through that history visits stored events until the
live pause, without repeating output or other effects. Completing execution
keeps the trace available for inspection; Stop or a new session clears it.
Language views and popouts share `ui-render.js` and the native keyboard
controls in `css/debugger-controls.css`. They reuse the existing breakpoint,
section-collapse, and popout storage families; there are no new storage keys.

#### Haskell alias-cycle preflight

Haskell always loads `js/haskell/syntax.js` followed by
`js/haskell/cycle-analysis.js`, independently of the debugger and Python
linter flags. The pure, bounded analyzer recognizes named
value aliases in top-level, `let`, and `where` groups with lexical binding
identity. Self/mutual cycles get source-location diagnostics; productive
constructor recursion and function recursion are not alias cycles.
`js/haskell/cycle-diagnostics.js` owns debounced Monaco markers and the readable,
keyboard-focusable diagnostic region (`css/haskell-diagnostics.css`). It handles
initial files and later edits, resets, solutions and host-mirrored popout edits.
The visual region is hidden when there are no findings; there is no idle message.
An always-mounted live region announces warnings even when the panel first appears.

Warnings alone do not block execution: unused bindings remain lazy. Run and
Debug check the selected entry's `main`; Test My Work checks each Boolean
expression rather than assuming it runs `main`. A proven mandatory demand of
an alias cycle blocks that action with an explanation and leaves controls usable.
Test expressions see only the module's exports; a missing module header exports
only `main`, matching the pinned MicroHs parser.
The MicroHs adapter repeats the same check on raw source before Run, Test, or
debug instrumentation, so direct runtime messages use the same policy.

This is a partial syntax/demand check, **not** a Haskell interpreter, type checker,
or termination proof. It follows value aliases, selected literal Boolean branches,
the first executed `do` action, and a small set of trusted Prelude demand edges.
Evaluating an IO action as a value does not imply running its output effects.
The check does not unfold functions, follow imports, force constructor fields,
prove completion of earlier effects/operands, or analyze general patterns,
guards, case expressions, or numeric-instance demand. Comparison demand requires
a complete literal value on the other side rather than assuming an operand
evaluation order. Imports, custom data/instances and language pragmas disable
the relevant Prelude assumptions. Unsupported equations are opaque; unsupported
module/binding structure or exhausted analysis budgets can yield no diagnostics.
No-warning output must never be described as safe to execute. Source, token,
nesting, demand, displayed-chain and diagnostic-count limits bound analysis cost.

The motivating runtime mechanism is the indirection-following loop in the pinned
MicroHs evaluator (`src/runtime/eval.c`, commit
`9e8f923c614c12f14412e63e329de25ff9309c4f`, around lines 5122–5128): a cyclic
indirection can prevent reaching its normal cooperative yield. Keep dangerous
fixtures static; runtime guard tests include an unrelated compile-error backstop
so removing a guard cannot execute that cycle in a browser. No vendored runtime
bytes or storage keys change.

If you add a backend, update this table.

### Instructions rail (hide / show instructions)

`js/tutorial-instructions-rail.js` (loaded by `_layouts/tutorial.html` for
every backend) adds **Hide instructions** to the step nav bar of both
`TutorialCode` (`_mountInstructionsRail`) and `UMLTutorialEditor`. Hiding
collapses the panel to a rail with **Show instructions**; focus moves to the
rail's button, and Show moves it back to Hide. The choice is global for this
browser: localStorage `tutorial-instructions-hidden` = `1` (removed on Show),
listed on `/cookies/` and toggled on `/settings/`. The same rail replaces the
panel while the instructions popout is open (`setDetached`, from
`_refreshInstructionsDetachedState`), with **Bring instructions back**.
Panel classes: `tvm-instructions-railed` plus one variant,
`tvm-instructions-rail-horizontal` (a 3.5em rail; the `.tvm-hsplitter` is
hidden; a bar above the workspace at <= 900px), `-vertical` (UML below the
instructions: a bar above the UML view), or `-debugger` (popped out of a
debugger tutorial only: the debugger keeps the column under a compact bar,
`js/debugger/debugger.css`; Hide collapses a debugger tutorial's column, debug
views included, to the horizontal rail). Lecture mode keeps the
nav bar with only Hide (`tvm-step-nav-bar--lecture`). Print shows the
instructions regardless. Tests: `tests/tutorial-instructions-toggle.spec.js`.

### 4.7 Autosave / progress storage

Per-tutorial localStorage key: `tutorial-progress-<tutorialId>` →

```json
{
  "step": 0,
  "stepsPassed": [0, 1],
  "quizPassed": [0],
  "stepsUnlocked": [0, 1, 2],
  "stepsVisited": [0, 1],
  "files": { "example.py": { "content": "...", "language": "python" } },
  "stepFiles": { "key:hello": { "Main.hs": { "content": "...", "language": "haskell" } } },
  "shellCommands": { "key:request-counts": "cut -f3 access.tsv | sort | uniq -c" },
  "activeFile": "example.py",
  "progressVersion": 2,
  "stepKeys": ["hello", "references", "functions"]
}
```

The SE Gym page (`/se-gym`) has Import / Export / Delete UI for these
keys. **If you change the persistence schema, also update**:
`js/tutorial-code.js` (the storage code), the SE Gym import/export UI in
`se-gym.html`, the storage inventory at `/cookies/` (per
`cookie-storage-tracker` skill), and this skill.

`progress_version` opts a tutorial into stable lesson identity. The numeric
fields remain available to SE Gym and existing exports; `stepKeys` records the
ordered step `key` values that give those numbers meaning. On restore, records
are mapped by key, so inserted lessons do not inherit unrelated test/quiz passes.
Deep links select the resume step without discarding restored completion records.
Tutorials without this option retain the existing numeric behavior.

For command-based Reset and `commands-and-files` resume, `stepsVisited` must
reflect the restored workspace. Both cached-snapshot and replay paths discard
visited entries after the restored step before saving progress, so opening a
later step runs its setup again. Keep test passes, quiz passes, unlocked steps,
and saved drafts intact. Ordinary navigation within the same workspace retains
its visited entries and does not repeat completed setup.

Python also supplies `legacy_step_keys` for its original 12-step ordering. Before
versioning, both that ordering and the expanded ordering could produce saves.
New-only filenames, indices outside the legacy range, or an active file matching
only one candidate step distinguish them. The legacy one-past-last unlocked
sentinel is not evidence of the expanded ordering. If neither layout is certain,
only records whose positions mean the same lesson in both layouts survive;
resume uses a uniquely matching `open_file`, otherwise the first lesson.
Unversioned saves are also treated conservatively when a legacy lesson was
removed, since its missing file definition cannot identify a newer ordering.
The migration notice describes rechecking without promising optional navigation.
In versioned tutorials with required tests, only a matching test pass unlocks
Next; access to a later lesson does not credit a replacement lesson's tests.
All file overrides, including unknown filenames, remain in storage. An accessible
notice appears in the resumed instructions and popout during that visit, explaining
preservation or the need to recheck uncertain progress. Saving stamps the current
identity metadata, so reload does not migrate a second time. No check becomes
mandatory. Python has no legacy timed-practice/cooldown records to migrate;
reordering other timed tutorials requires separately handling those stores.

Navigation snapshots editor models synchronously before closing or reseeding them.
Session drafts survive step changes independently of Auto-save; Auto-save controls
disk persistence. Shared files remain under `files`; `reseed: true` drafts live under
`stepFiles`, keyed by `key:<step.key>` (or `index:<n>` when no key exists). Use stable
unique step keys when authoring tutorials whose lessons may move. Adding keys to an
already published index-scoped tutorial requires an explicit draft-key migration;
otherwise keep its existing index identities. Empty drafts are valid. Returning to starter
content removes that override; session tombstones prevent older disk edits from
reappearing after a failed write. Full and explicit saves share this snapshot path.
Legacy path-only saves are attributed only to their recorded resume lesson, never
copied to all same-named lesson files. Versioned tutorials resolve that lesson through
the trusted key mapping before choosing a resume fallback; when the recorded lesson
was replaced, its draft stays under `files`, preserved but shown by no reseeded
lesson, so the fallback lesson never opens with another exercise's code. Reset saves the current lesson's starter after
its setup completes, preserving other drafts. Delete clears remembered drafts too.
Smalltalk continues using its native accepted-source/draft owner.

Design review records live in `designReviews` within this same progress
record, keyed like diagram challenge records (`key:<step.key>` or
`index:<n>`), omitted while empty:
`{v: 1, draft, checks: [{verdicts: {flaw, consequence, fix}, ratings:
{correctness, convincingness}, anchors}], passed, revealedDraft,
selfCheck: {flaw, consequence, fix}}`. For a default self-check, each value
is a Boolean. A checked custom criterion stores `{statement: <authored text>}`
and reopens checked only when that text matches the current case. This keeps
old reviews and completion records available when the criteria change.
At most the latest 12 model checks are kept. The model's generated coaching
and the displayed learner passages are transient. Reset Current
Step (after its confirmation) and deleting saved progress clear them; they
travel in instructions snapshots and nav-state as `reviewRecords`.

Diagram challenge records live in `diagramChallenges` within this same
progress record, keyed by `key:<step.key>` (or `index:<n>`); the field is
omitted while no record exists. No new storage key is introduced:

```json
"diagramChallenges": {
  "key:explore": {
    "v": 1, "state": "done", "passed": true, "hideTimes": true,
    "a": { "answers": {"receivers": [0]}, "confidence": "fairly-sure", "view": null,
           "plan": {}, "hypothesis": "...", "evidence": [{"path": "deploy/broker.toml", "line": 13}],
           "viewWish": "...", "seconds": 372.4 },
    "c": { "answers": {"fits": 0}, "checked": {"fits": 0} },
    "b": { "answers": {...}, "checked": {...}, "first": {...}, "attempts": 2, "seconds": 65, "score": 1 },
    "f": { "answers": {...}, "checked": {...}, "first": {...}, "attempts": 1, "seconds": 40, "score": 1 },
    "e": { "answers": {...}, "checked": {...}, "attempts": 1 },
    "d": { "consolidation": "...", "answers": {"mechanism": 0}, "checked": {...}, "attempts": 1 }
  }
}
```

`a` is Part A, `c` the contrast, `b` Part B (`first` feeds the comparison,
`checked` the score), `f` the follow-up, `e` the evidence check, `d` the
debrief. `score` is the latest checked fraction (derived). Restored records
are sanitized against the current challenge; another version starts afresh.
Records are restored in `start()` before the saved step mounts and kept in
memory without Auto-save. Reset Current Step clears only the current step's
record, after its confirmation (which then mentions the challenge's answers
and times); deleting saved progress clears every record. SE Gym's
whole-record import/export carries them unchanged.

Shell pipeline command drafts live in `shellCommands` within this same progress
record, keyed by `key:<step.key>` (or `index:<n>` without a key). No new storage
key is introduced. Navigation and explicit/automatic saves preserve separate
commands per step, including an intentionally empty string; a missing entry
uses `shell_command` or an empty string. Reset Current Step restores that initial command
and files while preserving other lessons. Solution replaces the current draft
with `solution.command`. Command edits increment a revision and clear old test
credit; an in-flight result cannot credit the changed command. SE Gym whole-record
import/export and the existing Auto-save/delete controls cover these drafts.

Unversioned saves also receive a one-time `draftScopeVersion: 1` upgrade for
files that became lesson-local after publication, even when an older save already
contains `stepFiles: {}` or other lesson scopes. Only files in the recorded saved
lesson are eligible, and only when every current declaration of that path uses
`reseed: true`; mixed shared/local paths retain their existing semantics. An existing
local entry, including a null reset, wins. Other scopes and unmatched/conflicting
shared source remain preserved. The marker is saved even if no file matched, so
later navigation or reset cannot reattribute retained source to a different lesson.
This marker records the scope upgrade, not lesson identity: lesson reordering still
requires the stable-key migration described above. Versioned tutorials use only the
trusted lesson mapping and never run this upgrade after a resume fallback.

SE Gym's import/export preserves each progress object, including `stepFiles` and this metadata,
without changing its export envelope. Fresh saves do not show a migration notice.

`TutorialCode.saveProgress()` returns `true` only after `localStorage`
accepts the complete write and returns `false` when persistence is disabled
or the write fails. Auto-save callers route that result through the shared
status reporter: a rejected write shows a visible **Save failed** marker and
announces that the latest changes are not saved, and that warning remains
until a later write succeeds. Never display or broadcast a saved confirmation
without checking the persistence result first.

A separate `tutorial-cooldown-<tutorialId>` localStorage key holds the
"Test My Work" cooldown end timestamps when `cooldown_seconds:` is set
on a tutorial. Shape: `{ "<stepIndex>": <unix-ms-end-time> }`. Stored
under the same prefix family as other tutorial state so the global
"Delete all tutorial state" button on `/cookies/` clears it.

### 4.8 Test execution

- **Shell pipelines** (`shell-pipeline`): `tests[].shell_pipeline` declares
  fresh `files` overrides, required `expected_stdout`, optional `comparison`,
  and optional `preserve_files`. One Test My Work batch freezes the current
  command and all editor file contents. Each criterion executes that unchanged
  command in its own fresh filesystem, with its fixture files overriding the
  snapshot. Relative paths resolve beneath `/home/student`. `exact` (default)
  compares bytes, including line endings. `count-lines` compares count/value
  rows in the authored order while ignoring count padding and allowing an
  optional final newline. `ranked-counts` compares the same counts/values,
  requires numeric nonincreasing counts, and permits any ordering of ties.
  Every mode also requires exit status zero, empty stderr, and unchanged
  contents for each declared `preserve_files` path. Unknown configurations
  reject rather than silently passing. These are output contracts, not command
  text matching: test changed data, suffix/numeric boundaries, duplicates,
  empty input, source preservation, and equivalent correct commands.
  File edits, command revisions, step navigation, and Stop discard stale
  results. Shared result rows, conditional hints, Next gating, and popout
  reporting remain owned by TutorialCode. Run alone never awards test credit.
  Verify with `node --test scripts/tests/shell-pipeline-*.test.js` and
  `npx playwright test tests/shell-pipeline-tutorial.spec.js`, including actual
  worker execution, keyboard access, both themes, narrow layout, and print.
- **Compiler front end** (`compiler`): `tests[].compiler` is declarative, not
  executable assertion code. Check full acceptance, complete token streams,
  one AST, all AST alternatives, or a specific error phase (§3.5). Every check
  uses the frozen current rules in a fresh Worker. Shared test results, hints,
  progression, autosave, and popout reporting remain owned by TutorialCode.
- **bash** (v86 / webcontainer): `command:` is shell. Exit 0 = pass.
- **C++** (`cpp`): every `tests[].command` is a complete C++17 harness
  translation unit with its own `main`, compiled against the current learner
  files. `/tutorial` is the include root, so a harness can include a current
  source or header by its workspace-relative path. When including a learner
  source file that already defines a driver `main`, rename that symbol with
  `#define main learner_main` before the include, then `#undef main` before
  defining the harness entry point. Assert the specified observable behavior
  through learner functions or objects rather than matching source text.
  The check passes only when compilation succeeds and the harness exits with
  code 0. Compilation errors, failed assertions, runtime errors, nonzero exit,
  output exhaustion, or the host deadline fail the check; they must never
  reuse an earlier executable or count partial output as success. Each check
  gets a fresh compiler filesystem and WASI program instance, sharing only
  the current source files with the student's Run. Harnesses are C++ programs,
  not shell commands, JavaScript assertions, or Python fragments. Keep manual
  reasoning prompts separate when code execution cannot assess them.
- **python** (pyodide), opt-in `testDetails` (TutorialCode option): each
  check's `runCode` carries `captureErrors: true`; the worker then adds
  `errorText` (the end of the error message, at most 4 KB) to a failed
  check's `run_done`, and the row shows its last line without the
  `AssertionError: ` prefix (`run.pyodideDetails`). Without the option the
  request and reply are as below and rows show pass/fail only.
- **python** (pyodide): `command:` is Python with the helper
  `__run_capture('/path/to/script.py')` returning captured stdout. Use
  `assert <expected> in output, "<friendly fail message>"`.
  Separately, the toolbar Run/Test button uses step `run_file` by default;
  when a Pyodide pytest step needs that toolbar button to run multiple
  student-facing pytest files, set `run_files: [...]`.
- **Haskell** (`haskell`): each `tests[].command` is a Haskell Boolean
  expression evaluated after the current workspace is synced and the module
  selected by the step's `run_file` (or the active `.hs` file) is imported.
  `True` passes; `False`, a compile error, or a runtime exception fails. Keep
  the expression pure and self-contained, for example
  `doubleAll [1, 2, 3] == [2, 4, 6]`; do not use shell commands or Python-style
  `assert` statements. A workspace-sync failure must render an indeterminate
  result and settle the active test transaction; never leave the test spinner
  or `_testRunInFlight` waiting for a Haskell request that was never sent.
  Each Haskell **Test My Work** batch starts with fresh Output, preserving
  every diagnostic produced in that batch without accumulating errors from
  earlier checks. A subsequent **Run** likewise displays fresh program output.
  An optional `signature: {name, type}` requires an explicit top-level
  declaration in that same `run_file` and the exact expected monomorphic type.
  The host passes this descriptor to `runTest`; the worker owns both checks
  against the synced source. `js/haskell/signature-checks.js` locates the named
  declaration with the shared tokenizer/layout rules; an inferred type,
  expression annotation, local declaration, comment, or string does not count.
  It does not parse or compare types. MicroHs resolves the actual declaration,
  including local, parameterized and imported synonyms, shared-name signatures,
  formatting, comments and redundant parentheses.
  The worker creates a collision-free temporary module beside the learner's
  module. It imports the learner qualified and compares `Data.Typeable.typeOf`
  with the authored expected type in its own Prelude scope, preventing learner
  aliases from changing the expected meaning. `default ()` in this checking
  module rejects generic numeric declarations that could otherwise default to
  Double. It does not change default declarations in the learner module.
  Expected types must be one-line monomorphic types available in Prelude; use
  compiler-supported equivalent forms in the learner's declaration. This gate
  is not suitable for requiring a particular polymorphic/constrained interface.
  Identical signature requests reuse their temporary helper while it remains
  adapter-owned; headerless expression scopes follow the same rule. Scope
  changes defer cleanup until the following operation completes, because MicroHs
  may read a helper while deleting its import. Never unlink the active helper.
  Before reusing or deleting a helper, verify it is a readable regular file with
  the exact source the adapter wrote. An editor write transfers ownership; a
  replacement made through learner IO must also survive reuse and cleanup.
  Choose a new collision-free name when ownership is lost.
  Keep `command: "True"` for a signature-only check so the learner module still
  compiles; retain separate behavioral checks for its actual results. A compiler
  error must fail even when the source contains the expected declaration.
  Pair failures with layered hints distinguishing explicit-interface practice
  from inference. These checks do not measure whether a learner can explain the
  signature. Load `js/haskell/syntax.js` before cycle analysis and declaration
  checking in the runtime frame/worker; the host only needs cycle diagnostics.
- **Prolog** (`prolog`): each `tests[].command` is repository-authored JavaScript
  with `assert(condition, message)`, `await __query(goal)`,
  `await __consult(source)`, and `__read_file(path)`. Each test starts with a
  fresh consult of the same `run_file` used by Run, regardless of the selected
  editor tab. `__query` resolves to the complete list of formatted answers;
  finite failure resolves to `[]`. Syntax/runtime errors, inference exhaustion,
  and more than 100 answers reject and fail the grade; they never return a
  partial list that could masquerade as a passing result. Exactly 100 complete
  answers are valid. Use bounded Prolog goals that compare terms or complete
  `findall`/`sort` results, then assert the success count, instead of coupling
  grades to whitespace in formatted substitutions. Await sequential queries.
  Legacy un-awaited `__query`/`__consult` commands remain supported by the
  existing compatibility rewrite; new commands should explicitly await them.
  Write output is flushed at each completed command, so tests cannot leak
  buffered text into the next Run. `setup_commands` are consulted Prolog
  source, but each Run/Test replaces the session: put required program
  definitions and library imports in the step file.
- **React DOM assertions** (`react`): a plain `tests[].command` runs inside the
  opaque-origin preview through the broker's private `MessageChannel`. It
  receives `frame`, `code`, `assert`, and `files`; `frame.contentDocument`
  refers only to the preview document. Keep commands repository-authored, do
  not add host-page capabilities to this interface, and never expose assertion
  traffic through public window messages.
- **Playwright** (`react`): learner spec files selected by `playwright.test_files`
  run through `js/playwright-compat/runner.js` (a subset of `@playwright/test`).
  Instructor gates use `tests[].playwright`, not `tests[].command`; the latter
  remains a React DOM assertion as described above.
  Reference selectors via `page.getByRole(...)`, `page.getByText(...)`. Its
  locator/action requests and responses share the React assertion broker's
  private capability port; do not add a public-window fallback. Learner spec
  source runs in a fresh opaque-origin dedicated worker, and the host terminates
  that worker if synchronous loading or a test callback exceeds the configured
  Playwright timeout, so an infinite loop cannot freeze the tutorial page.
  Text locators ignore script/style/noscript and document-head source/metadata,
  preserve hidden-text matching, and select the smallest matching element. This
  follows installed Playwright text-selector semantics; role/name queries and
  assertion text extraction have separate behavior.
  Actions retry resolution and actionability within their timeout: pointer
  actions require a visible, enabled, stable target receiving events; text entry
  additionally requires editability. Checked-state actions are idempotent.
  Role locators exclude accessibility-hidden elements by default and honor
  supported ARIA state filters. Array `toHaveText` checks cardinality, order,
  and each element's text; array `toContainText` checks an ordered subsequence.
  Keep compatibility tests against the installed real Playwright API when
  extending this subset; this runner does not implement all Playwright features.
  Results retain `tests` and boolean `results`, with an aligned `details` string
  array for bounded learner-owned failure diagnostics. Render details as escaped
  text, including expected/actual assertion values, without interpreting HTML.
  Cleanup hooks still run after assertion or earlier cleanup failures; retain
  the body error, or otherwise the first cleanup error, as the primary failure.
  **Behavioral checks of learner test suites.** A gate can override `test_files`
  (globs, restricted to that gate), require `min_tests` runnable (non-skipped)
  tests, and select a named test
  with `title` or a zero-based `index`. Ordinary `expected: pass|fail` keeps the
  existing all-tests semantics when neither selector is present.

  Use `app_source: starter` for independently authored app code: the declared
  app files come from the current step's original `files[].content`, even when
  the learner has edited or restored those files. Spec files remain the learner's
  current source. Optional `reference_mutations` build the correct reference
  when the exercise intentionally starts with a buggy app. `mutations` then
  change that reference to one regression or one benign refactor. Each entry
  has `path`, `replace`, and `with`; the exact literal replacement must match
  once, otherwise the gate fails loudly instead of silently using a stale fixture.

  ```yaml
  tests:
    - description: "The suite catches a todo losing its text"
      playwright:
        test_files: ["tests/todo.spec.js"]
        app_source: starter
        min_tests: 1
        expected: some_fail
        mutations:
          - path: "src/App.jsx"
            replace: "setItems([...items, trimmed]);"
            with: "setItems([...items, '']);"
  ```

  A mutation gate first requires the **same complete suite** to pass its correct
  reference. `some_fail` then requires at least one test failure on the mutant;
  `pass` requires every test to survive a benign refactor. Reference results are
  reused only within one assessment run for the same file snapshot and selection.
  Empty suites, skipped selected tests, malformed JavaScript and broken reference
  setup earn no mutation credit. Skips are rejected for every assessment gate,
  including named pass/fail checks without a `min_tests` setting. Grading uses boolean outcomes even though learner diagnostics are available, so a failure that
  occurs only on the mutant is not classified by exception kind. Author valid,
  narrowly targeted mutants and verify them with independent passing solutions
  and inadequate-test counterexamples. This is diagnostic grading, not proof of
  exhaustive coverage or protection against hostile learner code.

  App/spec snapshots are passed into fresh preview/worker runs without rewriting
  Monaco models, draft storage or authored config. One immutable source snapshot
  is used throughout an assessment. An all-Playwright batch prepares previews
  only for actual suite runs and restores the learner preview once at completion,
  including failed checks; cancellation must not replace a newer lesson's preview.
  Direct single-gate calls still restore their preview. Do not bypass the opaque-origin worker or private broker port
  to evaluate learner specs in the host page. Add `reseed: true` to app and spec
  files when adjacent lessons reuse paths for different starter programs. Keep
  existing lesson keys/index identities so saved drafts remain reachable; adding
  new step keys to a published tutorial requires an explicit migration (see 4.7).

  **Python test-writing lessons.** Fetch the repository-owned
  `assets/tutorials/python_test_grading.py` helper in `setup_commands` and import
  `check_suite(test_file, module_name, replacement_source=None,
  expect_failure=False, test_name=None, min_tests=1,
  allowed_mutation_errors=())` in instructor checks.
  Supply a correct reference implementation independent of editable learner
  helpers, then run each narrowly scoped mutant separately. A passing reference
  check is required as well as mutant checks; a source substring or a test-file
  self-check cannot establish oracle strength. `test_name` optionally selects
  an explicitly required test; otherwise learner test names are unrestricted.
  The helper rejects zero collection, skips, collection/setup/teardown errors
  and unrelated runtime exceptions. Mutant credit normally requires an assertion
  failure in the test call phase, classified by the actual Python exception type,
  never traceback text. A narrowly scoped mutant may explicitly allow a known
  observation error: for example, `allowed_mutation_errors=(IndexError,)` when
  removing a required call makes a valid test inspect an empty recording before
  checking its length. Apply that allowance only to the relevant mutant, and
  retain the passing reference check for the same selected tests. It never
  relaxes reference, collection, fixture, or skipped-test checks. Exercise both
  valid alternative assertions and plausible weak oracles in grader regressions.
  It restores the module file in `finally`, clears
  workspace module/bytecode caches between runs, and restores the previous
  bytecode setting. Learner tests still run in the normal Python environment;
  this helper is a diagnostic evaluator, not a hostile-code security boundary.

  **Multi-file repository lessons.** `repo-debugging` keeps a package under
  `helpdesk/` and reseeds every file in every lesson, so each lesson is a new
  commit of one repository; only `code_map.md` (`persistent`, no `reseed`)
  carries the learner's notes forward. Its lesson-specific asset,
  `assets/tutorials/helpdesk_grading.py`, holds the reference package, named
  seeded faults and correct `VARIANTS` (exact single-match edits; a fault may
  build on a variant), and README-rule checks that import the learner's current
  package through its public API, independent of editable test files.
  `suite_detects(file, fault, test_name=None)` and
  `suite_accepts(file, variant=None, test_name=None)` pin the whole package to
  the reference (plus one fault or variant) while `check_suite` runs a learner
  test file, then restore the learner's files; `check_suite` resolves dotted
  module names to nested paths. Accepting a correct variant, such as a correct
  AI patch, catches tests that reject correct code. Starters must equal
  reference plus fault:
  `scripts/tests/test_repo_debugging_graders.py` enforces that, checks the
  diffs shown in instructions against the graded patches, and replays every
  check on alternative and mistaken submissions. Set `sys.dont_write_bytecode
  = True` in setup, because the shared helper clears only the top-level
  `__pycache__`, not a package's. Run pyflakes over every seeded fault:
  with `linter: true`, a fault that leaves an import unused underlines the
  bug for the learner.

- **UML assertions** (`uml-editor`): `tests[].assertions` are structural
  checks against the current ArchUML source. Use `kind: element|class|state|
  participant`, `kind: member`, `kind: relation|transition|message`, or
  `kind: class_consistency` with
  `check: abstract_methods_implemented` to require concrete subclasses to
  implement inherited abstract/interface operations. Other assertions use
  fields such as `id`, `owner`, `text`, `from`, `to`, and `label_contains`.
  For flexible naming, use `id_contains`, `text_contains_any`,
  `from_contains`, `label_contains_any`, or the corresponding camelCase
  variants; matching is normalized and case-insensitive. Element assertions
  can accept multiple element types with `element_type_any`. Add
  `naming_hint` to an assertion when a failing same-kind candidate should
  produce a pedagogical naming nudge in the shared tutorial Hints panel; the
  UML runner only passes that hint to the panel when the model appears to
  contain a plausible candidate with a non-matching name or label, not when the
  element is missing entirely. Member
  assertions can require abstract operations with `is_abstract: true` (an
  interface or abstract-class member counts as abstract even without an
  explicit `{abstract}` marker), and can require an actual operation signature
  with `requires_arguments: true` so `setState()` passes but an attribute like
  `setState: PlayerState` does not. Use `argument_type` or
  `argument_type_any` when a method parameter must be typed as a particular
  class or interface; the checker accepts common UML forms such as
  `state: PlayerState`, `PlayerState state`, or `PlayerState`. Relation assertions can constrain semantic arrow type with
  `relation_type`, `relation_type_any`, or camelCase variants, or map the
  matched target element's type to the required arrow type with
  `relation_type_for_target_type` (for example, `interface: realization` and
  `abstract class: generalization`). They can also require endpoint
  multiplicities with `source_multiplicity`, `target_multiplicity`, or their
  `_any` / camelCase variants. Multiplicity checks use the semantic
  assertion endpoints, so aggregation/composition multiplicities follow the
  whole-to-part relationship even when the ArchUML line is written in the
  reverse textual direction. Keep the tutorial checker aligned with the
  visual UML editor's relation grammar so rendered-valid relationships do not
  fail tutorial assertions because of quote placement or reversed textual
  spelling. State-machine assertions can stay
  consistent with a prior class diagram by using `class_role`,
  `from_class_role`, and `to_class_role`; roles currently resolve concrete
  class names containing `normal`, `jail`/`prison`, or `bankrupt` from the
  saved class-diagram draft. Relation assertions also support
  `label_min_length` and `optional: true` for optional transitions that should
  be checked only when present. Sequence-diagram assertions use
  `kind: sequence` with `check:` values like `player_object`,
  `state_objects`, `messages_between_player_and_states`,
  `state_change_between_state_calls`, `state_change_argument_is_next_state`,
  `call_labels_have_argument_lists`, and `called_methods_exist`;
  `state_change_argument_is_next_state` requires the state-changing call
  between two state turn calls to pass the lifeline receiving the next turn
  call as an argument, and `call_labels_have_argument_lists` requires every
  non-return call label to use plain `methodName(arguments)` syntax without a
  receiver prefix such as `self.` or `state.`. The `called_methods_exist`
  check verifies call message labels against the receiver's class or inherited /
  realized operations in the saved class diagram, while dashed return messages
  are ignored because response values are not class operations. Generalization /
  realization and aggregation / composition assertions follow UML arrow semantics: both
  `Child --|> Parent` and `Parent <|-- Child` satisfy `from: Child` /
  `to: Parent`, and both `Whole o-- Part` and `Part --o Whole` satisfy
  `from: Whole` / `to: Part`.

Failure surfaces inline in `.tvm-test-panel` below the instructions
(green/red/yellow), with all matching `hints[].condition` hints
auto-expanded.

The result list and pass count use the individual `tests:` entries. Assertions
inside one entry share one result: a large conjunction hides which requirement
already works. Author separate entries for separate criteria (see §1, "Small
checks make partial progress visible"); this needs no additional runtime flag.
Shared applicable hints are deduplicated in the flat panel by authored title
and body; this does not merge test results or discard their criterion groups.

Code-test success records `stepsPassed` independently from navigation access.
`_isNextStepLocked` allows a passed step to open its knowledge check, while
`_renderTestResults` adds the following step to `stepsUnlocked` only when no
required quiz remains. Required quizzes unlock it through `_completeQuiz` and
`_advanceAfterQuiz`; popout navigation uses the same host state. Existing saved
visits and explicit step deep links retain their established access behavior.

A design review is a step exercise like a diagram challenge:
`_stepExercisesPassed(index)` requires both kinds when a step has them, and
`_recordExercisePass` records a passed review exactly as a passed challenge.
The review's lock label is "Write your review and compare it with the expert
review to continue".

`_stepGateSatisfied(index, {quiz})` is the one completion gate: under
`require_tests` a step's tests must pass and its diagram challenge must be
passed; under `require_quiz` its knowledge check must be passed unless
`quiz: false` (Next itself opens that check). Steps without tests or a
challenge have nothing to pass, and instructor mode never locks.
`_isNextStepLocked` is `!_stepGateSatisfied(i, {quiz: false})`; the Next
button and the popout's Next share `_requestNextStep`; `_renderTestResults`
and a newly passed challenge unlock the following step only when the full
gate holds. **Challenge completion** is the record's permanent `passed` flag
(`DiagramChallengeCore.isPassed`): `finish()` sets it when the consolidation
sentence is written and the score of Part B's latest attempt, the
follow-up, the evidence check, and the mechanism question reaches
`min_score`. A newly passed challenge records `stepsPassed` for a step
without `tests:` (a step with both needs both), marks timed practice
complete, and re-renders Next. `_timedPracticeStepSolved` asks for the same
evidence whatever `require_tests` says. Unit tests:
`scripts/tests/tutorial-diagram-challenge-gate.test.js`.

**Step bar.** `_renderStepNav` marks a step button `done` (a green ring and
a check badge; " (completed)" in its `aria-label`) when
`_timedPracticeStepSolved` holds: its tests, challenge, and knowledge check
are passed. A step with nothing to pass is never marked. Under the buttons,
`.tvm-step-nav-current` shows the current title and `estimated_minutes`.
`_renderStepControls` puts the lock reason (`_nextLockedLabel`) as text in
`.tvm-next-group` beside Next; CSS shows it only while Next is `disabled`,
so code that toggles `next.disabled` later stays in sync (a disabled button
shows no tooltip). In a narrow column the reason wraps beside Next and the
group shrinks: the bar must not scroll sideways, because a locked first
step has nothing in it that takes focus (WCAG 2.1.1). The instructions
popout and the UML editor backend draw
their own step bars and do not show these yet. Spec:
`tests/tutorial-step-nav.spec.js`.

---

## 5. When you add or change a tutorial-runtime feature

**These changes always require a SKILL.md update in the same commit:**

- New top-level YAML field → schema cheatsheet (§3.1) + checklist (§2)
  if authors must set it.
- New step-level field → step-fields cheatsheet (§3.2).
- New backend → §3.1 backend list, §4.6 capability matrix, the checklist.
- New popout window → §4.4 popout list.
- New test runner → §4.8 test-execution list.
- New quiz type → also update `quiz-format` SKILL.md (cross-skill).
- New hint condition keyword → §3.3.
- New autosave / reset mode → §3.1 + §4.7.
- New persistence key → §4.7 + storage inventory at `/cookies/` per
  `cookie-storage-tracker`.
- New popout IPC message → §4.4.
- Renamed file or moved layout → fix every cross-reference in this
  document.
- Renamed permalink convention or page-pair structure → §4.2 + checklist.

If you're not sure whether a change is "tutorial-runtime", ask: *would an
author building a new tutorial three months from now be surprised if I
didn't write this down?* If yes, write it down here.

---

## 6. Other skills to consult

| When you're working on… | Read this skill |
| --- | --- |
| Anything that reaches the browser (instructions, layouts, popouts, JS-injected CSS, diagrams, modals) | `.agents/skills/wcag-aa-compliance/SKILL.md` — WCAG 2.2 AA is a hard requirement |
| Any color, CSS, SCSS, inline `<style>`, JS-injected stylesheet, or SVG color | `.agents/skills/light-dark-mode/SKILL.md` — light *and* dark mode both required |
| Any new browser-storage key (cookie, localStorage, IndexedDB, Cache API, BroadcastChannel name, Service Worker registration) | `.agents/skills/cookie-storage-tracker/SKILL.md` — the `/cookies/` inventory must stay in sync |
| Authoring a quiz block (`quiz:` inside a step, or any `_data/quizzes/*.yml`) | `.agents/skills/quiz-format/SKILL.md` — `option_feedback` schema, shuffle-safe phrasing, Parsons format |
| Deciding *whether* a diagram earns its place | `.agents/skills/good-diagrams/SKILL.md` |
| Picking a diagram type and syntax (Mermaid / ArchUML / etc.) | `.agents/skills/diagrams/SKILL.md` |
| Pedagogy of a programming tutorial — sequencing, exercise design, paradigm-transition pitfalls, AI-enhanced learning, growth-mindset framing, PRIMM / fading / worked-examples / desirable-difficulties application | `.agents/skills/cs-tutorial-design/SKILL.md` |
| Broader pedagogical lens for non-tutorial content (lectures, slide decks, chapters, exams, rubrics, syllabi) — Mayer's multimedia, ICAP, Variation Theory, UDL, UbD | `.agents/skills/pedagogical-advisor/SKILL.md` |

---

## 7. Quick reference — minimal new-tutorial template

When starting from scratch, use this as a skeleton and fill in. Add YAML
comments above each step naming the PRIMM phase and any pedagogy.

```yaml
# _data/tutorials/<slug>.yml
title: "<Tutorial title>"
description: "<one-sentence student-facing summary>"

backend: pyodide                         # or cpp / v86 / webcontainer / react
require_tests: true
linter: true

setup_commands:
  - "import sys; sys.path.insert(0, '/tutorial')"

steps:
  # =========================================================================
  # STEP 1: <Concept>
  # =========================================================================
  # Pedagogy: PRIMM — Predict before Run, then Modify
  - title: "<Title-Cased Noun Phrase>"
    instructions: |
      ### Why this matters

      One short paragraph (usually 1–2 sentences): motivate the transferable
      skill and its practical value. Introduce any scenario context here;
      assume the reader has not seen the exercise. Save task details for later.

      ### 🎯 You will learn to

      - <Bloom verb (Apply / Analyze / Evaluate / Create) + concrete behavior>
      - <…1–3 items total…>

      ### ✏️ Predict before you run

      What will the snippet below print?

      - (a) <plausible alternative — maps to a misconception>
      - (b) <plausible alternative — maps to a misconception>
      - (c) <correct answer, hidden among the rest>
      - (d) <plausible alternative — maps to a misconception>

      Commit to a letter, *then* read the gated reveal below.

      <details>
      <summary>Reveal</summary>

      <answer + explanation tied to each misconception>

      </details>

    files:
      - path: /tutorial/main.py
        language: python
        content: |
          # starter code with TODO markers naming the GOAL not the FIX
          def greet(name):
              # TODO: return a friendly greeting
              pass

    tests:
      - description: "greet('Tobi') returns a non-empty string containing 'Tobi'"
        command: |
          from main import greet
          out = greet("Tobi")
          assert isinstance(out, str) and out, "greet should return a non-empty string"
          assert "Tobi" in out, "greet should mention the name"
        hints:
          - text: "Re-read the docstring — what's the *shape* of the return value?"
          - text: "You'll need string formatting. f-strings are the cleanest way."
            condition: "code_missing: f\""
          - text: "Skeleton: `return f\"Hello, {...}!\"` — fill in the blank."
            condition: "output_missing: Tobi"

    quiz:
      title: "Step 1 — Knowledge Check"
      min_score: 0.8
      questions:
        - type: single
          question: "Which of these is an f-string in Python?"
          options:
            - '"Hello, %s" % name'
            - 'f"Hello, {name}"'
            - '"Hello, " + name'
            - '"Hello, {name}".format(name)'
          correct_index: 1
          option_feedback:
            0: "That's printf-style formatting (`%s`). Works, but it's the older style — not an f-string."
            2: "String concatenation works but is verbose for many values, and `+` only joins strings (no automatic conversion)."
            3: "`.format()` is the pre-3.6 templating method. Same idea as f-strings but more verbose."
          explanation: "F-strings (PEP 498, Python 3.6+) prefix the literal with `f` and inline expressions in `{ }`. They're the recommended modern style."

    solution:
      files:
        - path: /tutorial/main.py
          content: |
            def greet(name):
                return f"Hello, {name}!"
      explanation: |
        F-strings inline `name` directly into the literal. Returning the
        string keeps `greet` testable (vs. printing) — a habit worth
        building early.
```

Then create the page-pair:

```
SEBook/tools/<slug>-tutorial.md            # layout: tutorial
SEBook/tools/<slug>-tutorial/print.md      # layout: print-tutorial
```

…and you're done. The `/SEBook/tutorials` index will pick it up automatically.

### Smalltalk Browser refactoring and Versions views

`Browser.mount({root,workspace,createEditor,refactorings})` optionally composes
`RefactoringView.mount({root,workspace,refactorings,onApplied})`. TutorialCode loads
`refactorings.js` then `refactoring-view.js` before Browser and injects the native
facade. The Refactor button browses the native catalog; typed text/source, Boolean,
string-list and integer-list controls come from its declared metadata. Preview shows
all native before/after entries, warnings, consequences and the captured revision.
Apply consumes one native token. Changed options require another preview; a changed
accepted revision disables Apply with explicit stale guidance. Modal Cancel/Escape
abandons the token and returns focus to Refactor or the available Browser region.
Late Prepare tokens returned after dismissal/disposal are canceled through the
original facade; late completion never moves focus. Undo/Redo and their explanation follow the
Workspace history event, retaining owned keyboard focus on an available history
action or Browser when an action becomes disabled; recovery resets live handles. No preview/history state is
persisted and no general tutorial textual refactoring machinery is used.

Browser editors display LF-normalized retained native source. Before opening Refactor,
the editor must equal that accepted representation at the captured Workspace revision;
drafts require Accept/Revert first. Browser maps Monaco's UTF-16 boundaries back to
retained native CRLF/CR source, preserving astral code units. Selection actions require
a nonempty selection made before opening the dialog. This map is EOL representation
conversion, not a parser or refactoring implementation.

Versions queries native ChangeSet history for the selected method. Select version
shows native source and query revision. Restore version uses Workspace.commit with
`action:'restoreVersion'`, captured target/source/revision and method protocol; this is
a new accepted edit and ends refactoring Undo history. Captured targets survive later
navigation; existing method drafts require Accept/Revert first. Missing native history remains
unavailable. Refresh Versions after a restore or stale rejection. Source provenance is
never reconstructed from textual edits or external files.

### Smalltalk runtime ownership and recovery

Keep accepted source policy in `js/smalltalk/workspace.js`; public Program contains code,
not image bytes or object state. `SEBookChanges.st` owns native source capture/export and
file rebase, while `SEBookTransactions.st` owns stable mutation IDs and acknowledgment.
`checkpoint.js` retains actual image/filesystem/scheduling state through private host
records. Failed Accept restores that graph, preserves the draft and changes inspector
handle generation. Never replace this recovery with source replay.

`source-watch.js` compares native-rooted source metadata before invoking full native
reconciliation. It is a pinned VM adapter, not a Smalltalk parser. Cold source text is
read from immutable verified assets through bounded byte-range primitives and the native
chunk reader. Keep all adapters, native source inventory, prepared image and manifest
coherent when rebuilding. Ordinary warm Evaluate does not checkpoint or reload code.
`RuntimeHost` budgets each `loadProgram` initialization with `bootMs` (120 seconds
by default), as it loads definitions/overlays and captures the native source baseline.
Asset acquisition and image boot each use the same finite startup budget. Ordinary
foreground requests retain `operationMs` (30 seconds); explicit Run/check retains
`runMs` (60 seconds). Loading remains cancellable; do not increase all request limits
to accommodate initialization.

Fresh grading and raw-file rebase share `RuntimeHost.withFreshSession`; a cancelled
queued job must not stop another job's Worker. Browser and terminal use the one live
Workspace, including its draft/revision events and recovery announcements.

Workspace disposal must abort its own lifetime, including pending boot/recovery and
queued fresh rebase, without reviving an image or stopping a newer owner. Use exact
session cleanup; role-wide stop is reserved for explicit host-wide controls. Accept
clears only the submitted draft token, preserving edits made while acknowledgment is
pending. Native export must consume retained method/comment text, not mutable source
files that learner code may have overwritten after the compiler notification.

Native refactoring ownership lives in `smalltalk/image/SEBookRefactorings.st`: the
catalog's typed, labeled inputs and native constructors form one declaration. The
JavaScript facade in `js/smalltalk/refactorings.js` exposes catalog/prepare/cancel
through the Workspace queue and Apply/Undo/Redo through its acknowledged checkpoint
transaction. Native `primitiveExecute` builds a separate full-image model; only Apply
executes its saved change. Show every affected definition and warnings for changes
outside the selected target package and undiscoverable dynamic sends. There is no
package access-control policy.

Browser current method/comment source, native model ASTs, and native inverse method
changes read the same retained source ledger. Selections are zero-based UTF-16,
end-exclusive; native conversion rejects split surrogate positions. Preview tokens
and native undo/redo are session-only. Successful ordinary Accept operations (including
comments, raw source files, and resources) clear native history at the accepted-program
boundary. Reconciled source or metadata changes from evaluation/background execution
also clear it; object-only evaluation and source inspection preserve it. This policy
is stricter than the upstream manager's comment/recategorization notification filter.
Failed mutations restore native history with the image, live graph, and ephemeral files.

The native catalog declares 24 enabled operations: rename class/method/instance variable/
class variable/temporary/argument; extract method/temporary; inline method/temporary;
move method/local variable definition; pull up or push down method/variable; add/remove/
reorder parameters; add/remove class/method; and create accessors. `splitClass` is listed
but unavailable: native split loses retained values, leaves components uninitialized,
and lacks verified reverse migration for Undo. Keep that reason visible.

Parameter reordering and removal reject complex caller arguments whose evaluation would
move or disappear; first extract those expressions to temporaries. Temporary inlining
accepts immutable immediate literals or a sole immediately following return use. The
inline-method expression option explicitly warns that substitution can repeat or defer
effects. Hierarchy field moves can discard values, and Code Undo cannot recover them.
Class-removal Undo recreates source and metadata, not the original class identity or
obsolete instances. Instance-variable rename retains declaration order and native slot
values through a local native change adapter; it does not promise arbitrary reflective
or retained-activation equivalence.

Native changes and every returned inverse use the existing RB history manager and the
retained source adapters. Cumulative native export stages inherited layouts, installs
methods, removes obsolete methods, and finalizes class definitions in superclass order.
The real-image matrix is in `tests/smalltalk-refactorings.spec.js` and its catalog fixture
files. Catalog fixture success alone does not prove scheduling isolation: production
Apply/Undo/Redo must also satisfy the separately verified native safe-application gate.

The current distribution explicitly defers refactoring: the single frozen
`SEBookSmalltalk.FEATURES.refactorings` capability in verified `protocol.js` is false.
Browser and popup composition hide refactoring actions. Native catalog/preview/cancel
and Apply/Undo/Redo requests fail with `REFRACTORING_UNAVAILABLE`; history remains
queryable for Workspace lifecycle compatibility. The worker skips guard attachment,
the native service skips trusted-code capture, and native notification/definition
overrides remain uninstalled. Class definition Accept retains its validation and
transaction/checkpoint path while executing through the ordinary workspace compiler
with ordinary scheduling. Source, native packages, and capability-gated refactoring
tests remain preserved for a deliberate later release. Do not advertise compound
isolation while this capability is disabled.

`structural-guard.js` and `SEBookStructuralGuard.st` provide that narrow execution
capability. The VM adapter pins the reviewed VM artifact and binds exclusion to the
existing applying transaction and native Process. Pristine cold startup captures
CompiledCode provenance before ready or learner file-in; checkpoint restoration reuses
those original rooted snapshots and must never recapture learner-modified code. Native
class-definition execution admits only the exact validated definition method for that
mutation. Layout-changing operations conservatively reject retained affected receiver
contexts/closures and unsupported representations. Deferred native notifications replay
after the complete change, inside RB manager history suppression. Failure while held
requires full host checkpoint replacement; never release into a partial image. Ordinary
method Accept, terminal Evaluate and raw-file execution retain ordinary scheduling and
do not promise compound isolation. Keep the guard's real-image tests and supported
domain evidence current when changing the VM, compiler, class builder or notification
paths; it is a language-tool capability, not a security boundary against image reflection.

### Smalltalk popups share the current Workspace owner

`Browser.mount` accepts optional `onDetach(target)` and `onDetachFile(path)` hooks.
The visible Detach System Browser action opens the pane shell; Source views offers
Detach source file for raw authored source. `SourceViews.open({path})` selects that
file. `shared-editor.js` reuses Monaco registration and composes the production
Browser, SourceViews, Inspector and RefactoringView against `PopupWorkspace`.
Popup pages load no RuntimeHost and never create an image. Popup Run calls the
opener's existing TutorialCode Run transaction; its output remains in the tutorial.

`js/smalltalk/popup.js` exposes `PopupWorkspace.connect({port,sessionId})` and the
opener-side `PopupWorkspaceOwner.serve`. TutorialPopoutManager authenticates the
handshake against the registered popup WindowProxy, origin and tab session, then
transfers a private MessagePort with a fresh connection identity. Every command
includes request ID, connection session ID, step key and base revision. This
identity is independent of the reload-persistent BroadcastChannel tab nonce.
BroadcastChannel carries theme only for Smalltalk editor popups; generic file-edit,
final file snapshots and apply-refactor-edits never accept Smalltalk code.

The facade mirrors synchronous snapshots/drafts/history and forwards asynchronous
Workspace operations. Draft messages are ordered before Accept. Pending local edits
overlay owner events until their matching acknowledgment, preserving newer typed
source while another accepted-program event arrives. Browser mirrors selected draft
updates and retains a renamed/removed target's original draft and base revision for
recovery. Stale Accept reports changed source; it never silently rebases the target.
Revert explicitly drops that draft and reconciles every subscribed Browser with its
current accepted source, using native navigation fallback for an obsolete target.
Connection teardown preserves already-received draft edits independently of pending
native work, without executing queued Accepts or reviving a disposed Workspace.

Each connection owns only its returned evaluation/inspection handles and prepared
preview tokens. Workspace evaluation and Prepare results include captured native
`sessionId`; inspection already does. Cleanup passes that identity to
`releaseHandles` or `refactoringQuery('cancelRefactoring',payload,{sessionId})`;
Workspace checks it inside its queue so delayed cleanup cannot affect a newer image.
Connection closure releases/cancels both delivered results and results arriving after
close. Closing a connection never disposes Workspace. Workspace disposal emits one
`runtime` event with `detail.type:'disposed'` before clearing subscriptions, letting
the facade reject pending requests. Tutorial step/view disposal and opener pagehide
also disconnect ports. Popup closure restores the detach control's focus where it
still exists. No new persistence keys, native image storage, or shortcuts are added.

### Smalltalk Browser creation and variable references

Browser's Create package form uses the existing Workspace `createPackage` transaction
at its captured revision. The retained Add/remove class and method implementation
uses the native refactoring preview and Apply flow when that capability is enabled.
An empty package is a native `addClass` catalog
target: the catalog supplies `superclassName: Object`, the selected package category,
and an empty immediate-subclass list. Existing-class creation keeps its selected
superclass. Native input defaults populate controls only when the request does not
supply that option; explicit false, empty strings and empty lists retain precedence.
No Browser control parses Smalltalk or owns a second acceptance controller.

`browse({kind:'variables',target,...})` returns native variable descriptors on each
item: `variable:{kind:'instance'|'class',name}` and a `declaringClass` EntityRef.
Reference navigation submits the explicit additive query
`{kind:'variableReferences',target:<class EntityRef>,variable,offset,limit,search?}`.
`search` remains a result-label filter. The native Browser resolves the declaring
instance-slot hierarchy before its compiled-method access scan, and resolves actual
class-pool association identity for class-variable references across both method
sides. Unrelated same-spelled variables are excluded. Results carry native method
targets and a `scope` explanation. Browser Back/Forward uses those targets unchanged.
The print source preview is exposed once when CSS hides its editing control.


### Deferred Smalltalk refactorings

The single production capability declaration is the frozen
`SEBookSmalltalk.FEATURES.refactorings` in `js/smalltalk/protocol.js`; it is currently
`false`. Tutorial and detached Browser composition do not initialize the refactoring
facade or view while disabled. Refactor, Add/remove class and method, Undo/Redo, and
refactoring history controls are not exposed. Their implementation and native tests
remain for future activation; capability-dependent tests declare the deferral
explicitly instead of weakening their assertions.

Create package uses its ordinary Workspace transaction. Native browsing queries,
Back/Forward, class-side navigation, Versions, and method/class/comment source
Accept remain active. Full Smalltalk terminal evaluation and source-file editing
remain the available routes for defining or removing classes and methods. Do not
add a replacement refactoring path or advertise the deferred GUI controls.

### Smalltalk workspace layout

Browser class and method searches use the whole image when submitted with nonempty
text; empty searches remain scoped to the selected package or class/protocol.
Method search respects the current instance/class side and labels image-wide
results with their defining class. Pagination retains that search scope, and
selecting a result restores its package, class, protocol and source context.
The `*` protocol choice lists all methods on the current class side. It is a
Browser navigation target (`allProtocols: true`), translated to an ordinary class
target before native queries; Back/Forward retains this choice. Re-clicking the
selected class, or pressing Enter while its Classes list has focus, reopens the
class definition without discarding method navigation history.

`js/smalltalk/layout.js` owns only transient tutorial layout state. The right-hand
Output / terminal dock starts at 196px on laptop screens and offers Collapse and
Expand; Focus source editor temporarily hides instructions and browsing controls
and collapses the dock. Restore layout preserves the prior dock state. These
actions retain mounted Monaco editors, drafts, selection, terminal history and the
same Workspace/image. Recovery announcements remain outside the collapsible body.
Dock selection controls pane visibility even when the selected output is empty.
Let the existing output pane receive its first result in place.
There is no layout persistence.

Tutorial Browser composition uses compact native Search and Browser tools
disclosures; standalone and detached tools retain their existing composition.
Native queries replace the pane lists while open, with synchronous focus transfer
from the closing tools disclosure. The terminal keeps its expression, Evaluate and
latest result visible; history, Transcript and help are disclosed on demand.
When the Inspector's final slot page hides Next, move keyboard focus to the first
new slot action (or the panel) if Next still owned focus. Preserve focus that the
reader moved elsewhere while the native inspection was pending.
Opening terminal details or an inspected object expands the dock without rebuilding
views. CSS owns geometry, both themes and print. Below 901px wide or 650px high the
workspace returns to document flow; print exposes output even if its dock was
collapsed. At desktop sizes the compact tutorial navbar lets its title and
controls wrap only when they need a second row, preserving editor height.
The shared tutorial navbar measures wrapping after resize notifications finish,
so its compact layout can change the observed height in the next frame.
Preserve paragraph-size controls and heading sizes when changing this
layout, and measure actual unoccluded Monaco rows rather than editor rectangle
height alone (`tests/smalltalk-workspace-layout.spec.js`).
The compact expression editor reserves two complete rendered rows plus Monaco's
top padding and the container borders. Keep its height font-relative with a
64px minimum. The live Smalltalk source and expression editors use the
stylesheet's proportional line height when Monaco mounts, keeping the laptop
row budget consistent across browsers. Check Evaluate and the latest result
remain visible alongside the editor in both themes.

Browser accepts an optional `lessonTarget` from the step's `smalltalk_target`;
Lesson code returns to that native target while preserving drafts. Review drafts
shows the total across all targets and opens SourceViews in its Saved drafts mode.
Edit in Browser resumes a method/class/comment draft; a removed target stays in
the recovery view for editing or download. Cancelling a pending Browser jump
restores the previous selection and history; late replies cannot replace a newer
selection or steal focus. Source identity remains visible in
source-focus mode. On narrow screens, moving to a hidden pane hands keyboard
focus to the next visible list and marks its navigation control current.

The dock's Live terminal and Run output buttons switch full-width views without
remounting either view. Run and Accept and Run reveal Run output; select Live
terminal to resume the unchanged input and live image. Failed solution replacement
reveals Run output so its acceptance error is visible while drafts and accepted
source remain intact. Failed image recovery also reveals Run output so its error
and retry guidance stay visible. Print exposes both views.
In the focused terminal editor, Ctrl+Enter or Cmd+Enter evaluates the entire input;
plain Enter inserts a newline. Smalltalk statement separators are never inserted
or guessed. Multiline evaluation errors retain the native message and offer a
conditional reminder about periods. The editor adapter supplies `focus()` so New
command and history recall return keyboard focus to the input.

History retains up to 100 labeled command/result records (with at most 32 KiB of
Transcript received during each evaluation), and Previous/Next recall the last
100 consecutive-deduplicated submissions, preserving unfinished input. Reuse loads
a command for editing and never executes it. Clear history leaves current input,
live objects, Transcript and the last result intact. Transcript also includes
background output outside a terminal evaluation, bounded to the latest 32 KiB.
History holds text, not native handles. The compact terminal keeps Restart under
Live session help.

Inspectors show snapshots. Refresh rereads the same retained object, replaces
its slots from the first page and releases obsolete child handles only when no
other open panel or current result owns them. Expanded child panels retain their
own snapshots. Restart makes old panels stale and disables Refresh; it cannot
silently replace an old object with a newly evaluated expression.

Smalltalk grading freezes accepted source and reports its revision and excluded
draft count before showing per-check progress. Stop cancels the independent
check image while preserving live terminal bindings. Changed accepted source
invalidates completion credit and produces an explicit rerun notice; navigating
to another step must never paint the old batch's results into that step. Stopped
and discarded batches also broadcast their completion notice to detached
Instructions windows, without inventing failed assertion rows.

### Whole tutorial browser fullscreen

The shared tutorial navbar includes a Full screen / Exit full screen button,
managed by `js/browser-fullscreen.js`. It requests fullscreen on the document
root so instructions, editors, output, diagrams, popout controls, and the navbar
remain available. Browser exits synchronize its label and pressed state. There
is no keyboard shortcut. The same controller supplies the SE Gym workout button;
its optional saved preference is off by default.

Browser LLM lifecycle: preflight requests are revision-guarded in both the view and runtime. Normal `loadStep()` cancels checks before destination preparation starts. GPU backend failures invalidate that candidate and reprobe; cancellation, invalid input, and exhausted deadlines never retry. Each model load runs a bounded non-student warm-up; Automatic can compare already-downloaded alternatives sequentially under a two-minute deadline. Measurements are page-session-only and compare total latency only for identical completed output; no additional weights are downloaded for comparison.

Browser capability rules must match the pinned 3B model and engines: ONNX and WebLLM require 1 GiB buffer and storage-binding capacity. The ONNX FP16 embedding exceeds 512 MiB; WebLLM's 155 MB quantized tensor exceeds its 128 MiB fallback. WebLLM 0.2.87 needs at least ten storage buffers per shader stage; unsupported graphics choices are disabled before model acquisition. Firefox wllama graphics requires native JSPI and Memory64. Processor mode uses wllama’s native Firefox runtime when Memory64 is available; do not force Asyncify there merely because JSPI is absent. The warm-up only checks readiness. Engine comparison times an identical complete Python-function workload, and generation reports elapsed time.


Firefox graphics uses the pinned Transformers.js 3.8.1 / ONNX Runtime Web JavaScript WebGPU backend with the same Qwen checkpoint. Preflight requires shader-f16, nine storage buffers per stage, 1 GiB buffer/binding capacity, and 32 KiB workgroup storage. Do not replace it with the newer native backend without retesting: Transformers.js 4.3.2 exceeded the nine-buffer limit on real inference. The 3B ONNX representation is 2,379,064,640 bytes; its weights use validated 32 MiB ranges in `sebook-llm-onnx-v1`, with a read-only custom cache and no remote loader downloads or extra Transformers cache. Deletion must clear this store too. The full templated ONNX prompt is capped at 768 input tokens before GPU inference because this graph returns FP32 logits for every input position; oversized prompts get an input error rather than truncation or a GPU allocation failure. The initialization buffer adds peak memory; physical 8 GB acceptance is still required. For fresh Firefox downloads Automatic prefers ONNX, while existing compatible cached formats and explicit choices take precedence. Runtime binaries remain pinned, integrity-verified hosted assets outside the repository.

### AI tutor authoring and ArchUML output contract

For a Python-only tutorial, enable the shared local model with `llm: true` and chat with `ai_tutor: true`. Omission/false hides chat. It shares downloaded weights, engine selection, automatic cached loading, cancellation and deletion; no second model is fetched. Authored failure hints remain independent.

**Optional larger model:** Model & storage offers the default four-bit 3B and an explicitly selected four-bit 7B. 7B uses its own pinned MLC artifacts/library (4.29 GB download), compatible WebLLM graphics (shader-f16, ten storage buffers, 1 GiB buffer/binding capacity), and a memory-only confirmation of 16 GB+ total RAM. Allow about 6 GB available graphics/shared memory as an estimate; browser memory hints may be capped or absent, so do not reject a larger device based on an 8 GB hint. 7B has no processor/ONNX fallback. Selecting a model never downloads it; switching releases this tab’s current model, preserves caches and tutorial work, and deletion clears both sizes plus partials. Model selection/confirmation reset on page load. Keep cookies/settings inventories and vendor provenance aligned; no model weights belong in the repository.

**Cross-tab inference:** `shared-client.mjs` uses Web Locks to elect a hosting tab and BroadcastChannel RPC to one `inference-broker.mjs` / dedicated worker. Share within the same origin and browser storage partition; keep a clear per-tab fallback when transport APIs are absent. Each request includes its model/engine profile; serialize requests, report queueing, replace profiles sequentially, route text/results only to the requesting chat, and never mix histories. Stop/Unload cancel or release only that tab’s use. The broker holds a shared model-storage lease; acquisition has a separate exclusive download lock, and deletion takes an exclusive storage lease after invalidating all tabs/queues. Closing the host rejects in-flight work with `HostLostError`; retain the draft and successful history, elect a new host, and reload cached weights on the next attempt without replaying partial output or automatically downloading. Verify announcements against actual lock ownership and fence stale replies. Do not classify host loss as a GPU failure or turn it into a successful optional-diagram reply. Keep cookies/settings inventories aligned and test real two-tab lock/channel/worker behavior in Chrome and Firefox. The panel exposes `plan.sharing`; `runtime.shared` distinguishes Unload’s shared-instance wording. Compare engines from the broker’s first `generating` event, excluding cross-tab queue/profile reload time; ordinary user-facing elapsed time still includes waiting.

```yaml
backend: pyodide
llm: true
ai_tutor: true
ai_tutor_mode: source
steps:
  - title: Explore the behavior
    ai_tutor_instructions: |
      Ask for a prediction and source evidence. Do not write a specification.
    files:
      - path: main.py
        content: "# Supplied source"
  - title: Independent transfer
    ai_tutor_mode: independent
    ai_tutor_instructions: |
      Offer only general reading strategies and prerequisite resources.
```

- **Source coaching:** `ai_tutor_mode: source` at tutorial or step level selects structured coaching, as used by Warehouse Rover. The local model chooses a move/function/focus; `source-coach.mjs` validates it and displays an authored question. The existing Python AST service checks actual functions and statement locations without execution. Arbitrary explanation fields are rejected. An unusable focus becomes a question about the verified function, never an invented statement. Repeated questions become a contrasting-input challenge, then a smaller-task/resource/human-help option. Prerequisite moves link to verified course resources. This guards claims, not the educational quality of the selected move. Do not claim that the app diagnoses mastery or proves learning.
- **Independent transfer:** `ai_tutor_mode: independent` permits only reflection, prerequisite-resource and pause moves. Source hints and drawings are unavailable. Omitted mode preserves the general freeform coach used by the Python specification demo; its answer boundary depends on model compliance and is weaker. Pass the mode through both `_layouts/tutorial.html` and the `TutorialCode` constructor.
- **Every turn:** include complete `ai_tutor_instructions`, public interface, learner specification, all current workspace paths/full contents, and all successful user/assistant turns. Prefer live editor values, otherwise authored content. Never truncate these inputs or silently summarize/drop old reasoning. Hidden `llm.checks`, grading metadata and instructor-only `solution` fields stay out. Tutor context never enters specification-generation or feedback prompts. Step changes reset chat.
- **Context lifecycle:** context is 4,096 tokens and history is memory-only. Native input rejection preserves the draft/transcript; recognized rejection before output keeps the loaded runtime. There is no shortened retry or automatic engine switch. wllama uses `ctx_shift: false`. A reply ending with `length` is not committed as successful history. **Start fresh context** cancels work, clears model history, retains visible messages/unsent draft, and invites the learner's own recap; source/guidance remain. **Reset chat** additionally clears the visible transcript/draft. Both return focus to the input. A fresh prompt may still exceed the engine limit (especially ONNX's 768-token input cap); offer another compatible engine, lesson or TA. Do not show an approximate count as exact tokenizer capacity.
- **Diagram tool:** `tutor-session.mjs` makes one coaching generation (192-token maximum). A single fenced `tutor-tool` or `json` request with exactly `tool: draw_diagram`, supported `type`, and nonempty `focus` of at most 240 characters triggers at most one drawing generation (1,024-token maximum). No execution tool, recursion or automatic repair. Only that second generation gets the selected grammar from `tutor-syntax.mjs`. Do not put complete syntax examples in the coaching prompt: the small model copied them into unrelated replies during real trials.
- **Source-mode diagrams:** honor the requested view; no learner-named caller/callee, preidentified relationship, or Python AST preflight is required. Both generations receive all current source files. An optional Python AST outline supplies declarations/call sites as model guidance; parsing failures do not block a drawing. Focused views and checking source evidence are prompt recommendations, not prerequisites. Do not force class or overview requests into a two-function sequence. Respect explicit negation/stopping. Independent-transfer mode remains separate.
- **Drawing syntax:** prefer fenced `uml-TYPE` with complete `@startuml`/`@enduml`. Types: class, sequence, state, activity, component, deployment, usecase. Sequence found messages use `o-> receiver: label` for an external sender. Activity uses `(*)`, quoted actions and `if "condition" then` / `else` / `endif`, not modern PlantUML `start`/`stop`. If a view is unsuitable (for example, procedural source without classes), the drawing stage may return `NO_DIAGRAM: reason`, a single plain-text reason of up to 240 characters suggesting an alternative. Source-derived labels, relationships and these explanations are model-authored: syntax validation is not semantic validation, and the no-specification boundary is prompt-based for diagrams.
- **Rendering:** `tutor-diagrams.mjs` recognizes typed/aliased fences, generic UML fences and bare complete UML; explicit unrelated code fences are not diagrams. A disposable time-limited worker renders sanitized SVG. The chat canvas opts into ArchUML's readable fit policy, so labels remain paragraph-sized and the diagram is keyboard-scrollable when wider than the conversation. It uses shared theme handling and a structural text alternative, and source is available in a disclosure. Cancel/reset/step changes discard late generation and rendering. An optional drawing failure retains actual first-stage coaching, but a diagram-only failure throws and keeps the draft without a generic replacement answer or successful history entry. Distinguish output-budget exhaustion from input/context exhaustion; do not suggest clearing history for a known output-budget failure. Rendering accepts at most 120 lines/8,000 characters.
- **Verification:** unit tests cover full history/source/privacy, native context-error classification, parsed coaching targets, output limits, tool schema, requested class/sequence/activity views without preparatory work, found messages, cancellation and fallback. Browser tests exercise the full addon with inference-only fixtures, real Python parsing, real UML rendering, links, keyboard use, both themes and narrow panes. Fixtures verify architecture, not LLM capability. Use real cached-model conversations to evaluate pedagogy and document remaining model errors; simulated learners do not establish learning gains. See `docs/browser-llm.md` and `docs/local-tutor-evaluation.md`.
