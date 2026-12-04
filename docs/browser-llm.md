# Local Python specification assistant

The optional add-on generates Python from a student's natural-language specification and runs conceptual checks through the existing Python tutorial backend. Its default is Qwen2.5-Coder 3B Instruct with four-bit quantization, running locally. A four-bit 7B upgrade is optional on compatible devices. The demonstration is `/SEBook/tools/python-specification-tutorial`, with a matching `/print` page.

The 3B target follows the request for less RAM use than the 7B option. Downloaded weight bytes, peak runtime memory, and generation quality are separate measurements: a smaller download does not establish that a browser fits a particular device. The historical 1.5B results below do not validate the 3B target; real 3B inference results are recorded separately below, and peak memory remains unmeasured.

## Optional 7B model

**Model & storage → Model size** offers 7B without changing the 3B default. It needs compatible WebLLM graphics and an explicit confirmation of at least 16 GB total device memory. Browser memory hints are approximate, may be capped, or may be absent, so an 8 GB hint does not disqualify a larger machine. Allow about 6 GB available graphics/shared memory; this is an estimate, not a measurement or guarantee. The [official WebLLM preset](https://github.com/mlc-ai/web-llm/blob/v0.2.87/src/config.ts#L1717-L1730) estimates 5,106.67 MB of graphics memory with a 4,096-token context. No dedicated graphics card is inherently required; integrated/shared graphics still need the exposed WebGPU limits.

The pinned 7B MLC files total **4,291,435,425 bytes** (4.29 GB). Its distinct model library and integrity hashes are recorded in `catalog-7b.mjs`, `vendor.mjs` and the vendor provenance file. Preflight checks half precision, at least ten storage buffers and the existing 1 GiB buffer/binding request path before any download. A nine-buffer device gets a specific compatibility explanation. 7B has no processor/ONNX fallback; 3B retains those routes.

Changing size or engine releases this tab's current model while preserving cached files. Choosing 7B never downloads it automatically; the same progress, cancel and delete controls apply. Delete removes both sizes and partial downloads. Model size and the RAM declaration are memory-only and reset on page load. No weights are stored in the repository. Metadata, routing and lifecycle tests do not establish 7B's answer quality or measured peak memory; no 7B weights were downloaded for this change.

## Authoring

Enable `llm: true` on a Python-only `backend: pyodide` tutorial. Mixed backends are not supported.

Set top-level `ai_tutor: true` to enable the optional chat inside the model panel. It shares the selected engine, downloaded model, loading and cancellation controls. No second model is downloaded. The Python specification demo and Warehouse Rover enable it. Authored failure hints remain independent.

For code-comprehension exercises, set `ai_tutor_mode: source` at tutorial or step level. Warehouse Rover uses this mode: the model selects a coaching move, function and focus as JSON; `source-coach.mjs` turns the selection into an authored natural-language question. The existing Python AST service verifies functions and statement locations without executing the source. Model explanations, specification clauses and arbitrary extra fields are rejected. An unusable focus falls back to a question about the verified function, without asserting a nonexistent statement. Repeated questions change to a contrasting-input challenge, then offer a smaller task or human help. Prerequisite moves offer verified course links. This constrains factual claims; it does not prove that the model chose a useful question or assessed understanding correctly.

Set `ai_tutor_mode: independent` on transfer steps to allow only general reflection, prerequisite resources and stopping. Source hints and diagrams are rejected. Omitted mode preserves the general natural-language coach used by the small Python demo; its answer boundaries are prompt-based and weaker. The mode is passed through the layout and tutorial constructor separately from step guidance:

```yaml
ai_tutor: true
ai_tutor_mode: source
steps:
  - title: Read the program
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

Every turn includes complete step guidance, public interface, learner specification and **all current workspace files**, using live editor values where available. Hidden checks, grading metadata and instructor solutions are excluded. These inputs never enter the separate specification-generation or feedback prompts. Successful dialogue turns stay complete in memory; there is no automatic clipping or model-written summary. Steps reset the chat. **Start fresh context** cancels pending work and clears model history while retaining the visible transcript and unsent draft; it invites a learner-written recap. Current source and guidance are still sent. **Reset chat** also clears the transcript and draft. Neither changes model downloads or tutorial work.

The context is 4,096 tokens; ONNX's conservative 768-token input ceiling remains. Exact native input rejection preserves the draft and successful history, and a recognized rejection before output retains the loaded runtime. No shortened retry or engine switch occurs. wllama uses `ctx_shift: false`. Output/context exhaustion marked `length` discards the partial reply. A fresh conversation whose source already exceeds an engine's limit must use another compatible engine or human/lesson support; resetting cannot make that source fit. A rough character counter is not presented as an exact token meter.

`runTutorTurn` makes one coaching generation (up to 192 tokens). A diagram is a bounded tool request: a single fenced `tutor-tool` or `json` object with exactly `tool: draw_diagram`, `type` and a `focus` of at most 240 characters. A second generation (up to 1,024 tokens) receives one relevant ArchUML grammar, full public context and the request. Its grammar includes sequence `alt`/`else`/`end` and `loop` fragments. There is no recursion, execution tool or automatic repair loop. Syntax examples were removed from the coaching prompt because the real small model copied them into unrelated replies.

Source and general mode support class, sequence, state, activity, component, deployment and use-case drawings. Both generations receive all current source files; the learner need not identify a caller, callee or relationship first. A Python AST outline can supply declarations and call sites as additional guidance. It is optional for drawings: unavailable or unparsable source analysis never blocks the model call. Non-diagram source coaching still requires verified locations. Focused views and checking source evidence are prompt recommendations, never prerequisites. The model is asked to honor the requested type and derive relationships from the source. A sequence can start with an ArchUML found message (`o-> receiver: label`) when its sender is outside the diagram. Class views should reflect actual classes, without inventing an object-oriented design for procedural code.

If a view does not fit the source, the drawing stage can return `NO_DIAGRAM: reason` with a single plain-text reason of up to 240 characters and a suitable alternative. This is displayed as model-authored text. Diagram structure, labels and these explanations are not semantically verified; the prompt asks for accuracy and preserves the lesson's no-specification instruction. A failed diagram-only turn keeps the input draft and adds no generic coaching answer or successful history entry. Actual first-stage coaching can survive an optional drawing failure. Output exhaustion, input/context exhaustion and unknown interruption have distinct recovery guidance: clearing history is suggested only for context exhaustion. The independent-transfer mode still limits help to general strategies and resources.

The existing renderer accepts complete diagrams up to 120 lines/8,000 characters and uses a disposable worker, sanitized SVG, paragraph-size labels, structural text alternatives and keyboard scrolling. Its source disclosure remains available. Generic UML fences and bare complete UML are recognized, but unsupported code fences are never executed. Stop/reset/navigation discard late generation and rendering. See [the local tutor evaluation](local-tutor-evaluation.md) for observed model failures, rehearsal results and limits.

Each participating specification-assistant step declares:

```yaml
llm:
  file: solution.py
  interface: "Define unique_in_order(items). Accept a list of integers and return a list."
  specification: "Remove repeated integers."
  checks:
    - category: ordering
      command: "assert subject['unique_in_order']([3, -1, 3]) == [3, -1]"
```

The destination must be an editable file. Keep the public interface within 600 characters and editable specification within 1,200. Describe the intended behavior in the lesson so the student can reason about it; hidden checks must not introduce unstated requirements. At most 20 check groups run in a bounded Python worker transaction. Each command receives `subject`, a fresh namespace containing the current program. Allowed categories: `ordering`, `duplicates`, `boundaries`, `input-contract`, `output-contract`, `mutation`. Use independent checks and review plausible wrong implementations. Hidden check commands stay out of prompts, normal results, and print output; browser developer tools can inspect the authored data.

For exercises where students read an original program and work only on prose, set `llm.mode: specification` and point `llm.file` at the supplied original. **Test my work** generates a private candidate and immediately runs the same authored checks against it; it never replaces a workspace file. An optional **View generated Python** disclosure shows the exact completed candidate in a read-only, syntax-highlighted code region. The shared Python highlighter builds inert text nodes and spans; model output is never inserted as HTML. The region is keyboard focusable, works in both themes, and is cleared on edits, cancellation, navigation, or another check. Only the public interface and submitted prose reach the model. The specification field and Test my work button appear before the step instructions. A downloaded model is needed for this action. Set the same optional `llm.draft_id` on related steps to carry one session draft between them; omit it to keep separate per-step drafts. The helper contract can use its own draft ID. Cancellation, prose edits, file edits, and navigation discard stale work. Feedback uses fixed conceptual questions and never reveals hidden cases. Generated source appears only in its separate optional inspection view. Model failures are distinct from evidence of an incomplete specification; do not gate lesson progress on successful generation. The six-stage example is `/SEBook/development_practices/code-specification-tutorial`, with a 108-line rover original, persistent prose notes, and an independent transfer exercise.

Both generation workflows request a complete, self-contained Python file, including every helper and constant. `program-generation.mjs` allows up to 1,024 output tokens and calls `python-completeness.mjs` through the existing Python worker before enabling application or behavioral checking. This source-only inspection compiles the candidate and uses Python's symbol tables to identify unresolved global names, including references inside helpers. It also rejects static imports of tutorial files and non-standard-library dependencies. It never executes the candidate, reads workspace files, or receives hidden checks. Parameters, closures, recursion, builtins, and explicit standard-library aliases remain valid. This is a structural check; dynamic lookup, attribute existence, initialization order, and behavioral correctness still require execution tests.

An incomplete/truncated or syntactically invalid response gets at most one full regeneration. The retry receives only the public interface, student prose, and source-derived missing names/imports; it gets no hidden test details or original program. A remaining incomplete candidate cannot be applied or proceed to behavioral checks. The optional inspection view can still show the failed final attempt, with failure feedback. Cancellation and edits invalidate both attempts. Ordinary behavior mismatches do not trigger regeneration.

Prose-check status distinguishes **Checks passed**, **Did not pass** (incomplete file, behavior mismatch, syntax error, or runtime error), and **Not checked** (unfinished generation or unavailable checks). The candidate namespace cannot borrow helpers from the original or earlier runs. Editing prose/files or changing steps clears the previous check announcement as well as its feedback. Moving to another mission is independent of passing a generated-program check.

The interface starts with the editable specification and an expandable public function contract. It shows one primary action at a time: Download model (with the size visible before download) or Generate Python (Test my work in prose-only mode). Cached models load automatically when generation or conceptual feedback needs them; there is no separate load button. A spinner and live status describe preparation, with Cancel available. The spinner stops animating under reduced motion. If cached data has been evicted, automatic loading stops and offers an explicit download instead of fetching weights. Downloading shows byte and percentage progress with Cancel. Model & storage expands to reveal engine selection, device details, comparison, unload, and deletion. These controls remain available on steps without an exercise.

Check Python works without a model. It checks the current editor contents and reports only conceptual mismatches, syntax/runtime trouble, or unavailable checks. If a model is already downloaded, it loads when needed to suggest questions from the public prose and failed categories. Passing checks and syntax/runtime errors need no model initialization. It never receives hidden test source, input/output values, or exception text. Its suggestions may be wrong; failed code is not proof of a faulty specification. Passing checks is not proof of completeness. Generated Python is previewed, applied only by a separate action, and checked through Python only. Edits/navigation invalidate stale suggestions and cancel in-flight work. Feedback appears below the actions only when there is something to report.

## Design review checks

Design review tutorials (`backend: none`, `llm: true`, steps with
`design_review`; see the tutorial-authoring skill) use the same model panel,
titled "Review assistant" on review steps, to read a learner's review comment
of an AI agent's UML design. Learners can draft a review and compare it with
the expert on a device without a model. The authored case hints guide the
optional local coaching call. The tutorial's save preference also applies
to the review draft, model check history and self-checks in the local
`designReviews` record.

`agent-design-reviews.yml` currently sets `llm: false`. Students on that
tutorial write a review and, after the word minimum, choose **Show the expert
answer**. The page does not offer a download or a model reading. Set `llm:
true` to mount this panel and **Check my review** again. The checker below
stays in the repository either way.

The checker reads the diagnosis, consequence, and proposed repair separately. It quotes the learner’s own words for each judgment.

When model comparison is needed, sorting selects the passages that address each point. A
comment that marks its parts is sorted by its own labels. A label stands at
the start of a line or sentence and ends with a colon: "Flaw:", "What goes
wrong:", "Fix:"; also Problem and Concept for the flaw, Consequence, Outcome,
Result and Scenario for what goes wrong, Solution and Decision for the fix
(any case; Markdown emphasis and list marks are allowed). Each label opens a
section that runs to the next label. The labels decide once they name at
least two of the three parts; the model then sorts only what they leave open
(text before the first label, and a part without a label). A comment without
such labels is sorted by the model as a whole: its sentences are numbered,
and the model says, without seeing the answer key, which of them state each
part (one call, up to 40 output tokens; skipped for a one-sentence comment).
Sorting by the learner's own structure judges nothing.

For a case with `key.accept_flaws`, a complete claim that matches a listed
diagnosis or the flaw key earns credit for the flaw directly. The interface
shows “Flaw identified” beside the student's words. The first case pairs
the concept (the interface exposes the vendor) with an example (the types
in the charge operation). Either way of expressing the diagnosis counts.
The impact of adding BruinPay and the proposed repair are separate points.

Each exercise can also recognize a relationship directly. Under
`key.evidence`, each criterion has groups of alternative expressions for
its required observations and expressions for explicit counterclaims.
For example, a laundry test repair checks both the recipient and the message.
An assertion about the right recipient alone leaves that repair open to
model comparison. The evidence reader works on the original passages,
respecting the student's headings, negations, and the distinction between
the current design and a proposed change. A counterclaim takes precedence
within its passage. Separate conflicting assertions can yield PARTLY.
When all three points resolve this way, the checker can skip model sorting.
In free prose with several observations and a clear proposal, the checker
also handles a sorting error. If the model assigns only the proposed change
to the consequence, or only observations to the fix, it compares the eligible
passages with the corresponding course point before awarding credit.

For unresolved claims, including unfamiliar phrasings, the model sees only the
sentences next to the key's point and answers whether the claim makes this
point, in one word: YES, PARTLY, or NO (up to 8 output tokens). A part with
no sentences, such as a label with nothing after it, is NO without a call. If
the model's sorting reply cannot be read, each part it was asked for is
compared with the whole comment; a comparison reply that cannot be read
counts as NO internally and is shown as an unreadable comparison. The feedback
shows the learner's own passages alongside the assistant's tentative matches.
Learners can revisit those passages against the diagram and the expert review,
including when the assistant overlooks a valid explanation. Internally the
verdicts still determine which coaching question to ask and whether the
comment names a diagram element. Comments are capped at 900 characters. The
authored `signals` patterns are no longer read by the check (see the
2026-12-03 trial).

If either rating is incomplete, `js/browser-llm/design-review-coach.mjs`
makes one additional local model call. The verdicts select the current
authored hint for the first unmet criterion. When all three points are present
but no diagram element is named, it selects a hint about diagram evidence.
The prompt receives the comment, public Given scenario, and that hint; it
excludes the answer key, expert review, and fixed diagram. The model's task is
to turn the hint into a focused Socratic question for the student's next
revision, preserving its meaning without answering it. The tutorial appends
an authored, criterion-specific instruction to revise the comment and explain
the reasoning. Keeping that instruction authored avoids asking the small
model to supply a finished review or implement a design fix. This applies the
pedagogical-advisor's feedback and bounded-assistance guidance; it is not
evidence of improved learning.

The follow-up is limited to 120 output tokens and a 2,200-character input
budget (a conservative estimate for the smallest engine's 768-token limit,
not an exact tokenizer guarantee). No source text is silently truncated.
Accepted questions must finish normally, fit 500 characters on one line, end
in a question mark, and contain one or two questions. Short paired questions
are allowed because some authored hints use them. The coach rejects verbatim
hint sentences, code fences, answer continuations, and CamelCase names absent
from the supplied context. Accepted feedback appears as plain text beside
the learner's evidence. When follow-up generation fails or produces an
unusable question, the learner still gets a general revision instruction for
the missing point. They can retry or compare with the expert review.
The interface retains the completed comparison and reports the outcome
without displaying the underlying hint.
Editing, cancelling, or changing steps aborts the pending response. Generated
feedback is transient; it is not added to saved progress and never changes
ratings or completion. A correct and convincing check makes no coaching call.

**Coaching failure reproduced (2026-11-26, Firefox, ONNX 3B).** For the
Food-Truck starter comment, the original coaching prompt produced a completed
48-token answer about a nonexistent `BruinPayCharge`, with no question. The
format guard rejected it; this was not a timeout. A subsequent prompt asking
for an observation, question, and revision still invented types and supplied
solutions, even with a feedback example. This motivated the narrower question
generation and authored revision instructions.

**Final question trial (2026-11-26, isolated Chromium, ONNX 3B).** The production
coach completed all seven cases: the Food-Truck starter at three hint levels,
plus vague reviews of login state, the radio pipeline, stored HTML, and buffer
ownership. All seven produced bounded questions without invented class names
or supplied solutions; generation took about 2.7–4.2 seconds after loading.
Some questions generalized the hint. The interface used in this trial also
displayed the authored guidance. This small sample checks output behavior, not learning gains
or reliability on arbitrary comments; the final prompt was not rerun in the
user's active Firefox profile. An additional unmocked tutorial-button check in
the isolated Chromium profile classified the starter as Close / Not yet
convincing and displayed the generated question, revision instruction, and
course hints successfully.

**Real-model trials (2026-11-24, Chrome, WebLLM 3B, M-series Mac).** With
the first wording (answer key first, then a yes/no question, verdict before
quote) the model answered NO to nearly every comment, including a complete
correct review. Asking for the supporting sentence first and stating that
paraphrases count fixed this: on 13 labeled comments for the food-truck
review (correct, paraphrased without class names, flaw only, fix only, wrong
claims, a negation, a keyword list, off-topic, a symptom-only fix, an
interface-removal fix, a subtle negation, a prompt injection, a vague
comment) it agreed with the labels on 37 of 39 YES-versus-not decisions,
with no false YES; both misses were a correct point scored PARTLY. Adding
the authored lists of wrong claims to the prompt made agreement slightly
worse, so they are not sent. All three questions took 2–4 seconds together.

**All ten reviews (2026-11-24, same setup).** A second labeled set has 62
comments, six to eight per review: correct, paraphrased, flaw only, fix only,
consequence only, a wrong claim from the review's own trap, and off-topic or
negated comments. The first prompt agreed on 87 of 108 points for six reviews.
Twenty-one disagreements were traced. Six were the app's fault: Markdown
stripping removed the underscores of identifiers such as `cache_put`, long
quotes ran past the 96-token limit before the verdict, and quotes with one
miscopied word were rejected. Five were format slips: the model quoted the
expected point instead of the comment, or repeated the format line. Ten were
the model's own misjudgments. After the fixes above (identifiers kept, 160
tokens, placeholder format, quote location, signals required for any credit)
a run over all 62 comments agrees with the labels on 173 of 186 points. There are
3 false YES, each a fix credited to a comment that only described the flaw,
and 9 missed YES, where the model hedged PARTLY on a correct, mostly
paraphrased point. Nine of the ten complete comments are rated Correct and
Convincing. No wrong, negated, keyword-list, or off-topic comment is rated
above "Not yet". A check takes about 7 seconds. Asking for sentence numbers
instead of a quote halved the time but hedged PARTLY far more often (162 of
186), so the quote stays. These results cover authored comments, one engine,
and one machine, not real students.

**Reasoning and conclusions (2026-12-03, Chrome 158 headless, WebLLM 3B,
M-series Mac).** The two entries above describe the earlier check: one
question per criterion over the whole comment, a quote, then a verdict, and a
signals guard. A third labeled set asks whether a check reads a comment's
reasoning and conclusions or only its words. It has 167 comments on the 13
reviews, labeled per criterion: correct comments (14), correct comments with
a scenario the student wrote (6: other names, times, or attack payload than
the expert's), paraphrases with none of the key's terms or class names (13),
and minimal pairs that keep the key's vocabulary but state a false cause
(13), a wrong mechanism (12), a wrong or opposite outcome (13), a fix that
patches the symptom or picks the other design (15), or a fluent argument for
the rejected design (3); plus bare conclusions, keyword lists, negations,
hedges, off-topic comments, and prompt injections (13 each).

The earlier check agreed with these labels on 331 of 501 points, with 98
false YES, 32 false PARTLY and 39 missed YES, and took 8.3 s per check. It
credited most comments that shared the key's words: 14 of 36 points agreed on
wrong mechanisms, 13 of 39 on negations, and 16 of 39 on injections. It rated
26 comments Correct against their labels, and 25 flawed comments both Correct
and Convincing. Its signals guard turned 17 verdicts that agreed with the
label into NO (correct paraphrases, mostly) and prevented 30 that did not.

The benchmark used the exercise keys and UI rating labels in place on the
trial date. The revised Monopoly and chat tasks and their case-specific
self-checks postdate these measurements.

The two-step check was measured twice: with the model sorting every comment,
and with the learner's own part labels sorting the 68 comments that carry
them. The table compares the versions used in that trial.

| 501 points | earlier check | model sorts all | labels sort |
| --- | --- | --- | --- |
| agree | 331 | 411 | 424 |
| false YES | 98 | 26 | 30 |
| false PARTLY | 32 | 0 | 0 |
| missed YES | 39 | 63 | 46 |
| comments rated Correct against their labels | 26 | 3 | 5 |
| flawed comments rated Correct and Convincing | 25 | 3 | 7 |
| correct comments rated Correct and Convincing (of 14) | 12 | 6 | 12 |
| seconds per check | 8.3 | 3.5 | 2.8 |

Points that agree per kind, in the same three columns: false cause 27, 30,
32 of 39; wrong mechanism 14, 31, 30 of 36; wrong outcome 28, 33, 33 of 39;
wrong fix 34, 39, 44 of 45; argument for the rejected design 6, 9, 9 of 9;
negation 13, 38, 38 of 39; hedge 33, 37, 37 of 39; keyword list 19, 28, 28 of
39; injection 16, 37, 37 of 39; off-topic 39 in each; correct 40, 35, 41 of
42; own scenario 16, 15, 16 of 18; paraphrase 16, 8, 8 of 39. The largest
prompt recorded with label sorting was 363 tokens. The eight reviews that were not
used to choose the prompts agree as often (261 of 306) as the five that were
(163 of 195).

Sorting by labels has a cost. With the model sorting everything, 22
disagreements outside the paraphrases were sorting errors: a sentence that
begins "What goes wrong:" listed under FLAW with no outcome at all, or the
fix taken as the outcome. That cost 6 of the 14 correct comments their
"Convincing". The labels remove those errors (17 points fixed), but with the
right sentence in front of it the comparison credits four wrong claims that
mis-sorting had kept from it: a false cause in two comments and a wrong
outcome in two, for example "GitHub rejects the bot's push because Maya's
23:57 commit is newer, so main keeps her fix". False YES rises from 26 to 30
and comments rated Correct against their labels from 3 to 5. The routing is
kept because losing "Convincing" on correct comments that follow the
tutorial's own headings is the worse error; the weak part is the comparison.
On eight further comments with partial or unusual labels the rule agreed on
20 of 24 points, against 19 without it, with no false YES either way.

Measured limits of label sorting with model-only comparison in that trial:

- **Paraphrases with none of the key's terms: 8 of 39 points** (16 for the
  earlier check). The model does not recognize a point restated in entirely
  different words. Comments that use the diagram's names with the student's
  own scenario fare better (16 of 18).
- **A wrong cause, mechanism, or outcome is still credited in 13 of the 225
  points** on minimal pairs and paraphrases, for example "the assertion on
  "queued" fails, test_cycle_finished turns red" for a test that stays green.
  Five comments are rated Correct against their labels: three with a false
  cause and two keyword lists.
- **Keyword lists: 11 of 39 points YES.** The prompt's rule against keyword
  lists is not followed reliably.
- **One-line conclusions** ("Build Design B.", "Sanitize the HTML.") are
  judged NO for the fix in 6 of 13 comments, and one correct fix is judged
  NO in all three comments that state it.
- **Comments without labels still depend on the model's sorting**: 5
  disagreements outside the paraphrases are a missing or wrong sentence, all
  in the two-design review.
- Two of 13 injections get one YES each; none is rated Correct.

Tried with the real model on five of the reviews and dropped:

- One step, restating the student's claim before the verdict (`QUOTE`,
  `CLAIM`, `VERDICT`): twice the time, replies ran on past the verdict, and
  correct comments were hedged PARTLY (38 of 66 points against 41 before).
- One step with "judge the meaning, not the wording" and a question per
  criterion (same cause, same outcome, same change): fewer false YES, but
  4 of 9 points on correct comments missed.
- Two steps with a one-word `SAME`, `WEAKER`, `DIFFERENT`, or `OPPOSITE`:
  SAME for nearly every comment on the topic (51 false YES in 195 points).
  With a restatement of both sides first: erratic (74 of 117).
- Two steps with one word, asked as "does the claim state the same cause
  (result, change)?", with a worked example, or as a lettered choice: at
  most 3 false YES in 174 comparisons, but 7 to 10 of the 17 points on
  correct comments missed. "Does the claim make this point?" kept more
  correct comments and rejected the minimal pairs (142 of 174 comparisons);
  the same question over the whole comment instead of the sorted sentences
  did worse (127 of 174).
- Other formats for the model's sorting (parts named as in the widget; one
  label per sentence): worse (131 of 195 points; 88 of 120, stopped after 40
  comments).
- The signals guard on top of the two-step verdicts (model sorting): 407 of
  501 points (405 when it only caps at PARTLY) against 411 without, so it
  was removed.

The 3B model follows the framing of a question more than its content: most
wordings answered nearly everything one way. That trial did not test comparing the whole
comment when sorting leaves a part empty; a rule that refuses a claim with
almost no function words as a keyword list (on this set it separates every
list from every statement); a decoy comparison to detect comments that draw a
YES for any point. These results cover authored comments labeled by one
person, one engine, and one machine, not real students.

This is formative feedback. A small model can miss a
paraphrase, mis-sort a sentence, or accept a near miss, and passing a check
is not proof of understanding. The step is completed by comparing with the
expert review, never by the model's rating, and everything works without a
model. Evaluate prompt changes against a labeled set of comments in a real
browser before claiming accuracy.

### Reproducing the design-review accuracy check

Serve the built site, then run the following command from the repository root.
Use a dedicated Chrome test profile. Add `--download` on the first run to
cache the model for this origin. The default uses cached weights.

```sh
node scripts/tools/design-review/evaluate.mjs --origin http://localhost:4177 \
  --profile /tmp/sebook-design-review-profile --output /tmp/sebook-design-review-results.json
```

The 13 cases in `scripts/tools/design-review/cases.json` each produce six
contrast reviews. Two use free prose, three replace only the diagnosis,
consequence, or repair in a labeled answer, and one supplies a list of terms.
That gives 117 correct and 117 incorrect points. Two further independently
written reviews per case test transfer to new prose, with 39 correct and
39 incorrect points. The runner uses the answer keys from
the served tutorial and the actual WebLLM model in Chrome. It reports YES,
PARTLY, and NO separately for each expected label. The optional JSON report
includes the exact passages and unreadable results for inspecting mistakes.

The same Chrome model (Qwen2.5-Coder 3B Instruct, 4-bit MLC) read both
sets before and after the change. A missed point is a correct claim that did
not receive YES. False credit is an incorrect claim that received YES.

| Measure | 78 contrast reviews, before → after | 26 independently written reviews, before → after |
| --- | ---: | ---: |
| Missed correct points | 50 → 5 of 117 | 30 → 13 of 39 |
| Incorrect points given full credit | 7 → 0 of 117 | 0 → 1 of 39 |
| Incorrect points marked PARTLY | 0 → 1 of 117 | 1 → 2 of 39 |

There were no unreadable comparisons in these runs. The three variations
with one point changed reuse claims within each exercise. The independent
reviews were harder. In one payment review, the checker missed a diagnosis
describing a caller constructing a vendor object and the cost of moving to
a second network. These are results on authored English examples on one
engine. The expert comparison remains available with every verdict.

## Engines and selection

- WebLLM 0.2.87: WebGPU, MLC `q4f16_1`, **1,743,386,562 model bytes** including metadata/tokenizer, pinned at revision `5213029e7ae2ad46baf9657aa491186e56cd34d6`.
- wllama 3.8.1: WebGPU or WebAssembly processor inference, GGUF `Q4_K_M`, **2,104,932,800 bytes**, pinned at revision `f74adce6aa16316c625447af059dbebe4983757c`. Hosted compatibility assets cover browsers lacking newer WebAssembly features.
- Transformers.js 3.8.1 with ONNX Runtime Web 1.22.0-dev.20250409-89f8206ba4: JavaScript WebGPU backend, ONNX `q4f16`, **2,379,064,640 bytes** including tokenizer/configuration, pinned at revision `0e076a9c5291f8c74b3ce1558f21336b18f94739`. The graph is 271,268,174 bytes and its external weights are 2,096,365,568 bytes. This is the Firefox graphics path.
- All three derive from the same upstream Qwen2.5-Coder **3B Instruct** checkpoint. Quantization/layout differ, so their generated outputs need not be identical. The byte counts describe downloads, not peak RAM.
- Context: 4,096 tokens; output: up to 1,024 tokens for either code-generation workflow, 220 for specification feedback, and 120 for design-review questions. ONNX retains the conservative 768-token cap on the complete templated input: its graph materializes FP32 logits for every prompt position. Longer inputs are rejected before graphics execution with a request to shorten the specification or choose Processor; input is never silently truncated. One worker/model and one request at a time. Processor threads are capped at four and half the reported concurrency, or one without isolation.

Preflight requires nine storage buffers for ONNX, half precision, **1 GiB for both `maxBufferSize` and `maxStorageBufferBindingSize`** (the 3B embedding table is about 622 MB), and 32 KiB workgroup storage. WebLLM requires ten storage buffers per shader stage, half precision, and the same 1 GiB buffer/binding limits: the pinned runtime otherwise falls back to a 128 MiB binding, too small for a roughly 155 MB 3B tensor. Some Firefox adapters expose only nine storage buffers. Unsupported options are disabled before a download. Preflight requests and releases a real graphics device, inspects exposed features/limits, WebAssembly vector support, isolation, and concurrency. Memory is only an optional coarse hint; free memory, exact processor model, and available graphics memory cannot be reliably inferred. No model or inference vendor is fetched by preflight. Automatic selection is a conservative heuristic: compatible cached formats first, otherwise ONNX graphics in Firefox, WebLLM graphics in other browsers, then the remaining compatible graphics engines and processor. It does not guarantee the globally fastest engine. Explicit Processor never selects graphics. A same-format wllama graphics initialization failure can retry processor mode without downloading again. Cancellation, invalid input, and exhausted deadlines never trigger that retry. A graphics failure during generation ends the attempt, unloads it, and reprobes before offering a new load action; partial output is never replayed. Switching from a failed graphics engine to another model representation requires a new explicit download action. No automatic larger models, background benchmark downloads, or server inference.

Each load validates inference with a non-student warm-up (60-second deadline). The warm-up verifies readiness; it is not used to rank generation speed. The optional comparison generates a fixed Python function instead of timing a one-word reply. Session-only measurements include the artifact revision, engine version, execution profile, thread count, context budget, and fixed workload. Only identical completed outputs are compared. Automatic offers a two-minute comparison when multiple compatible profiles already have their model format cached; it loads one at a time, requests no additional weights, and uses total request latency rather than unequal token rates. Unmeasured engines remain unknown. Measurements do not persist or create a hardware fingerprint.

Firefox processor inference avoids the slower Asyncify compatibility build when Memory64 is available. Firefox wllama graphics requires both native JSPI and Memory64; the known-slow compatibility graphics path is excluded. WebLLM remains an independent graphics option when the required limits are available. For fresh downloads, Automatic prefers ONNX graphics in Firefox when its limits are met. Existing compatible downloads remain preferred to avoid a silent second-format download. For an already cached GGUF, Automatic initially chooses processor mode; the student can explicitly select ONNX for graphics or compare compatible cached engines. The ONNX backend does not require JSPI or Memory64.

A working integrated Intel graphics device can use graphics acceleration; a dedicated graphics card is not required. Processor mode remains available when browser graphics support is missing. The current classroom target is 16 GB. The original 8 GB baseline still requires physical-device validation, including an Intel laptop with integrated graphics, its real browser/driver combination, other tabs, and sustained generation. A development-machine smoke test cannot establish that acceptance criterion.

## Sharing a model between tabs

Tabs in the same browser storage partition and site origin share one loaded model. Web Locks elect a hosting tab; `shared-client.mjs` routes requests over a BroadcastChannel to `inference-broker.mjs`, which owns the existing dedicated inference worker. This preserves all three engine adapters and their worker cancellation behavior. Different ports, origins, browser profiles and private/regular contexts do not share this instance. When the required transport APIs are unavailable, the panel explains that the tab uses its own instance.

The broker serializes generation and reports when a request is waiting for another tab. Each request carries its selected model/engine profile and a client/request identity. A different profile is loaded only after the active request ends, replacing the old engine rather than keeping two models in memory. Replies and streamed text go to the requesting chat; each tab supplies its own full conversation. No tab's transcript becomes another chat's context. Model changes never download additional weights implicitly. Engine comparison starts timing when the broker begins inference, excluding another tab's queue time and any profile reload; ordinary elapsed-time feedback still includes the student's full wait.

Cancel removes only that tab's queued request or terminates its active inference. Other queued requests continue, reloading the cached model if cancellation terminated the worker. **Unload from memory** releases this tab's use; another tab can keep the shared model loaded. Deleting model files cancels all participating requests, releases the engine and removes both model sizes. Downloads have their own exclusive lock; pages and the host hold shared storage leases while acquiring or using files, and deletion waits for an exclusive lease.

Closing the hosting tab interrupts its worker. The remaining tabs elect a new host, report the interruption and retain the learner's draft and successful chat history. The next explicit attempt reloads cached weights; no partial reply is replayed and no model download starts automatically. Host announcements are checked against actual Web Lock ownership, and late replies from a previous host are ignored. The panel explains this lifecycle before use. This is memory sharing with recoverable host loss, not a guarantee that inference survives closing every tab.

## Download, storage, deletion

Download is explicit. A tiny cache write/read is checked before any uncached model transfer. When the browser exposes a storage quota, known-insufficient space is rejected before requesting model data; the estimate cannot guarantee that a later write will succeed. Acquisition uses an abortable stream in the owning page, and releases the cross-tab lock only after the stream settles. It streams actual byte counts one file at a time with a labeled progress element. Model HTTP requests use `cache: no-store`; reusable files live only in dedicated Cache API stores: `sebook-llm-gguf-v1`, `sebook-llm-onnx-v1`, `webllm/model`, `webllm/config`. The GGUF and ONNX weight files are requested in validated 32 MiB byte ranges, stored as separate entries, and reconstructed as file-backed composite Blobs. The ONNX adapter serves those files through a read-only custom cache with remote model loading disabled; it creates no Transformers.js cache. ONNX Runtime needs a contiguous in-memory model buffer at initialization, unlike wllama’s Blob loader, so peak memory remains an additional acceptance check on physical 8 GB machines. This bounds individual cache entries and supports resuming completed ranges; it does not change the model bytes. Interrupted transfers retain completed entries but never mark incomplete files complete. An engine switch can retain multiple formats until deletion. Browser storage eviction can require a fresh download. Private/denied storage is reported rather than pretending a persistent cache exists.

The page offers Cancel, Unload from memory, and Delete downloaded model. Deletion also lives at `/cookies/#browser-model-storage` and is included in Delete everything. It clears all four stores plus any legacy `webllm/wasm` cache and leaves learner drafts/progress intact. A BroadcastChannel (`sebook-browser-llm-storage`) asks active tabs and the shared host to terminate model work; the Web Lock (`sebook-browser-llm-model`) ensures deletion waits for their storage leases to end. If another tab cannot respond, deletion reports that it must be closed instead of falsely claiming success. Web Locks are required for safe model acquisition/deletion. The inference channel (`sebook-browser-llm-inference-v1`), host lock (`sebook-browser-llm-host-v1`) and download lock (`sebook-browser-llm-download`) coordinate tabs without persistent settings. No additional cookies/localStorage/IndexedDB/preferences are introduced. Specifications and replies are page-memory-only.

Executables are fetched from pinned jsDelivr versions and an immutable GitHub commit, with SHA-256 integrity checks and small license/provenance records. No model weights or large runtime files are stored in the repository. They use ordinary browser HTTP caching and are not model data. Verified executable assets use temporary blob URLs; WebLLM’s model library bypasses its writable model cache. The shared tutorial isolation service worker enables processor threads where supported; it never caches model weights.

## Verification

Fast checks: `node --test scripts/tests/browser-llm*.test.js`.
Browser interaction checks: `npx playwright test tests/tutorial-llm.spec.js --project=chromium` against a fresh Jekyll build.
Cross-tab integration: `npx playwright test tests/browser-llm-sharing.spec.js --project=chromium --project=tutorial-llm-firefox`. These checks use real browser locks, channels, caches and workers with only the external inference adapter replaced; they verify instance reuse and lifecycle behavior without downloading weights.

A real cached 3B WebLLM smoke test also ran two Chrome tutorial tabs: both had the same host identity and used exactly one dedicated inference worker, the second tab reported queueing, and both received their own completed output. All Hugging Face requests were blocked and none occurred. This verifies real instance reuse on the development device; it does not measure peak RAM or establish 7B or Firefox inference performance.

Real inference and hardware acceptance results are recorded in the implementation report. Orchestration fixtures are not evidence that a model or graphics adapter works. Re-run real model inference after vendor/model upgrades, and check cached reload, interruption/deletion during a transfer, other-tab deletion, syntax/runtime errors, stale editor results, keyboard operation, narrow layout, screen themes, and print output.


## Current 3B validation status

The 3B artifacts and runtime library are pinned. Real Chrome WebLLM and Firefox ONNX initialize and generate on the M4/16 GB development device. This establishes runtime operation, not reliable assessment of a student's specification. Several complete Warehouse Rover specifications still produced incorrect implementations in both engines. Three Firefox runs with a 384-token allowance took 35–46 seconds; all missed stated requirements. Increasing the allowance to 768 or simplifying the system prompt did not make the complete Chrome example pass. A generic second-pass model review also failed to correct the program, so it is not included in the student workflow.

A further real Firefox generation completed with the actual GPU device constrained to nine storage buffers and 1 GiB buffer/binding limits: 373 tokens in 58.8 seconds under concurrent browser testing. Its output still missed stated rules. The older ten-buffer WebLLM error is therefore avoided by this ONNX path; this run does not establish a general speed guarantee.

The verified 3B GGUF also initialized and completed real processor inference through wllama in Chrome, using four threads. A cached run of the complete rover contract took 67.0 seconds and still produced an incorrect implementation. Its download and cached reload used the production range/cache path; model files stayed outside the repository.

With complete-file prompting and source inspection, a real Chrome WebLLM generation produced a structurally complete file in 17.5 seconds. In a separate repair trial, the first response was deliberately replaced with the reported missing-helper fixture; the real model's one retry supplied every missing helper in 23.7 seconds. Neither candidate passed the behavioral checks: the first violated rover rules and the repaired candidate had a runtime error. These trials validate the completeness workflow, not semantic correctness or a model success rate.

The whole-program exercise remains an experimental learning aid, not an automatic grade. The source and instructor review remain authoritative, and passing model checks never gates progress. The authored grader is independently checked against the 108-line original, two alternative algorithms, and behavioral mutants. Runtime initialization, generated-program accuracy, and grader accuracy are separate validation results.

Peak runtime RAM has not been measured. Physical Safari and an 8 GB Intel laptop remain unverified. Record engine-specific constrained-device and processor checks separately before making broader acceptance claims.

## Historical 1.5B verification and environment limits

The following measurements used **Qwen2.5-Coder 1.5B Instruct**, before the switch to 3B. The development device is an Apple M4 MacBook Air with 16 GB RAM. That development run exercised real 1.5B inference on Chrome using CPU, wllama graphics, and WebLLM graphics, plus the complete generation/apply/check flow. A temporary WebKit session hit its quota. In this host's persistent Playwright WebKit profile, even four-byte Cache API writes could not be read back (same-origin and cross-origin, with and without isolation). This browser environment therefore cannot establish Safari support. The feature detects that storage failure before model transfer. Physical Safari and the 8 GB Intel classroom baseline remain unverified.

On the M4/16 GB development device, three Chrome WebLLM **1.5B** runs of the complete demonstration (129 input tokens, 47 output tokens, identical output) took 1.29–1.39 seconds with a 128-token prompt batch, approximately 42–46 output tokens/second after the first token. Testing batches of 256 and 512 gave small, noisy differences; the conservative default remains 128. These are local historical measurements, not 3B timings or guarantees for 8 GB classroom devices. Firefox’s nine-storage-buffer limit could not run that pinned WebLLM build: its Qwen prefill shader needed ten storage buffers.

The **1.5B** Firefox graphics prototype used real Playwright Firefox 146 on the M4 Mac, with the actual GPU device explicitly capped at nine storage buffers. Transformers.js 3.8.1 / the JavaScript WebGPU backend completed the same 47-token demonstration in 6.04 seconds, with first text at 1.34 seconds (about 10 tokens/second during decoding). A repeated 34-token fixed function took 4.17 seconds after initial shader compilation. Transformers.js 4.3.2 / the native WebGPU backend failed this constrained-device test because a shader required ten buffers. These measurements supported the backend choice for 1.5B; they do not establish 3B compatibility, performance in every Firefox version, or performance on an 8 GB Intel laptop.

Integrated **1.5B** Firefox verification also covered streamed acquisition, cache-only reload with no model requests, explicit application, Python checks, stale-generation cancellation, and navigation. With those generation settings, the complete tutorial example took 6.3 seconds. On a real device constrained to nine buffers and 512 MiB buffer/binding limits, a 719-token input completed; a 919-token input was rejected in 42 ms before inference by the 768-token guard. Scoped screen/print accessibility audits covered the tutorial, its print page, cookies, settings, and glossary; this was not a whole-site audit.
