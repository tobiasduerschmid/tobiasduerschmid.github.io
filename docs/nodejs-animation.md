# Node.js narrated introduction

The Node.js reference page embeds a roughly nine-minute introduction with
synthetic Fish Audio Drama 3 speech and no music. Its typography, gold stickers,
outlined objects, and terminal graphics follow the song videos. The player now
uses distinct light and dark palettes that follow the site's theme. Artwork
uses responsive HTML and CSS so code remains readable at narrow widths.

## Teaching sequence

Runtime versus language; JavaScript declarations and function syntax; the same
file read with blocking and non-blocking APIs; callback values and error handling;
promises and await; a small HTTP server; modules and npm; an output prediction.

The first two cues say what Node.js is for and what the student will be able to
do: follow short Node programs and predict the order of their output, which the
final prediction tests. Every snippet begins with a concrete purpose. The
narration then explains new syntax, follows actual values, and traces output. A
single `note.txt` containing `Hello from disk.` carries through the blocking,
callback, and promise examples. The sequence pretrains syntax before tracing
execution, holds the example constant while contrasting I/O behavior, and ends
with a retrieval prompt (`prediction: true`, so the player holds for the
learner, and five seconds of silence). Both success and failure paths are
worked examples, not just labels. It explicitly distinguishes passing from
calling a function, concurrent I/O from parallel JavaScript, a callback from an
asynchronous call (a callback is called by the code it is passed to, not
necessarily later), and suspending an async function from blocking its thread.
These choices follow the pedagogical-advisor skill's multimedia, cognitive-load,
and retrieval guidance.

Terms are defined where they are first spoken: runtime, parameter and argument,
synchronous and blocking, callback and event loop (in the non-blocking scene,
where the ready callback first appears), asynchronous and concurrency, promise,
module and package. Each cue carries a `delivery` and at most two `phrasing`
tags (see [Directing the voice](narration-format.md#directing-the-voice)).

## Sources and outputs

See [the shared format](narration-format.md). Spoken `say` cues and teaching
text live in the YAML; diagrams, code/animation state, and renderer settings
live separately in `_data/narration_visuals/nodejs.json`.


- `_data/narrations/nodejs.yml`: narration, purpose and prerequisite context for
  each snippet, visual descriptions, voice, pronunciations, and pauses.
- `_data/explainers/nodejs_timing.json`: actual measured cue times and speech fingerprint.
- `assets/audio/nodejs-basics.mp3`: Drama 3 voice `drama3-female6`, 24 kHz mono,
  48 kbps MP3. Only the compressed file is published, not the working WAVs.
- `assets/narration/nodejs-basics.txt`: plain, pronunciation-adjusted TTS input.
- `assets/narration/nodejs-basics.vtt`: captions with code names preserved.
- `_includes/nodejs-animation*.html`, `css/nodejs-animation.css`, and
  `js/nodejs-animation-art.js`: Node.js-specific structure and poses.
- `_includes/narrated-explainer*.html`, `css/narrated-explainer.css`, and
  `js/narration-player.js` and `js/narration-transport.js`: shared player (including its full-screen button),
  code presentation, and transcript.

Native audio is the sole playback clock. Seeking derives the complete visual state
from that clock; it does not replay accumulated timers. Nothing autoplays. Native
controls provide keyboard operation, reduced motion disables travel, and the full
transcript includes the code and visual descriptions. Without JavaScript, native
audio and the transcript still work. Print exposes the transcript, not the player.
No player preferences are persisted and no custom keyboard shortcuts are added.

Each cue has a semantic `pose`, a short conceptual `step` and `note`, and optional
one-based `focus` lines. Poses do not depend on cue indexes, so inserting an
explanation cannot silently shift the graphics to the wrong concept. The shared
code include renders the same source shown in the transcript. `alternate_code`
supports the inline callback and the terminal-to-JavaScript package example.
Rouge highlights complete snippets at build time, preserving multiline syntax
before splitting into numbered lines. The transcript uses the same highlighter
without line numbers. Syntax colors stay separate from the gold execution marker,
follow the selected theme, and become monochrome in print.
Graphics distinguish file work, the JavaScript thread, and ready callbacks, and
use labels and shapes in addition to color. Motion represents progress or transfer,
not decoration. Reduced motion jumps directly to the complete teaching state.

## Regenerating speech

Set up a Drama 3 server and the rendering environment as described in
[Speech engines](narration-format.md#speech-engines), then run:

```sh
python scripts/render-explainer-narration.py --topic nodejs
bundle exec jekyll build --incremental
```

The renderer caches individual cues under `~/.cache/sebook-narration/nodejs`.
Editing one cue only synthesizes that cue again. It regenerates audio, captions,
the plain script, and the timing manifest together. Listen to the cues it lists
for review before publishing. The narration is synthetic, not a recording of a
human speaker; no model is shipped to the browser.

The required `--topic` argument discovers any ID under `_data/narrations/`;
outputs follow its declared media paths, with `_data/explainers/<topic>_timing.json`.
Run `npm ci` before compilation and `node scripts/narration.js check` after
rendering. See `docs/narration-format.md` for speech fingerprint semantics.

Pronunciation substitutions affect only speech and the downloadable TTS script.
Captions, visual labels, and code retain the proper technical spellings.
`Javascript` prevents eSpeak from splitting the camel-case name into two stressed
words; `Node JS`, `NPM`, `UTF`, and `lib UV` keep letter groups together rather than
over-stressing each isolated initial. `Jason` supplies the usual pronunciation of
JSON in the spoken file name. Check phonemes as well as speech when adjusting
these entries: many phonetic-looking respellings produce identical phonemes.

## Revision of the narration (December 2026)

The script was revised with the other narrations after the instructor's review
of the quality-attribute-scenarios lesson (video-narration skill, section 1a). No
scene or cue was added, removed, or reordered, and every pose and code focus
stays with its cue. What changed and why:

- **Orientation.** The lesson used to start with a question and a definition.
  It now says, by the end of the second cue, what it is about and what the
  student will be able to do (predict the order of a Node program's output).
- **Terms before use.** "Callback" was spoken a scene before it was defined, and
  "asynchronous" and "event loop" were never defined; "Sync" was never expanded;
  Express and npm were named without saying what they are. Each is now defined
  where it first appears.
- **Callback versus asynchronous.** A callback is defined as "a function you
  pass to other code, and that code decides when to call it", without "later",
  so it stays consistent with the point that a callback is not automatically
  asynchronous; the closing rule is about *ready* callbacks. The steps of the
  non-blocking run are told in their real order (Next prints while Node is still
  reading; the thread is free only after the program ends).
- **Named confusions.** The finished read is introduced as the interruption a
  student might expect, then refuted; the awaited code is compared with the
  blocking version it resembles; try/catch is linked to the callback's
  `if (error)`.
- **The prediction no longer answers itself.** The question cue used to say that
  zero delay is "not an interruption", and the scene's note and takeaway stated
  the answer on screen. The cue now only asks, is marked `prediction: true`, and
  the scene text asks the student to reason about which code is running and
  which callback is only ready. The player hides the scene's takeaway until the
  next cue.
- **Wording.** Fragments, semicolon pairs, and slogans became full sentences;
  heard ambiguities were fixed ("Read it from top to bottom", "every other
  user's request", "the parameter name", "records"). `res.end` is now written as
  code in the captions and spelled for the voice by a pronunciation entry.
- **Cut.** "These examples use the CommonJS module style" (an unexplained aside)
  and the description of the empty arrow-function parameters in the prediction
  scene. The unused `node:` pronunciation entries were removed.

The script grew from 1,306 to 1,367 spoken words (about 5%), and the default
0.55 s pause became 0.7 s between cues. The audio has not been re-rendered or
listened to at the time of this revision.

## Verification

```sh
node --test scripts/tests/nodejs-narration.test.js
node --test scripts/tests/explainer-narration.test.js
node --test scripts/tests/code-highlight.test.js
A11Y_INTERACTIVE_CHECKS=1 npx playwright test tests/nodejs-animation.spec.js
WCAG_AUDIT_URL_FILTER='^/SEBook/tools/nodejs.html$' \
  npx playwright test tests/wcag22-complete-audit.spec.js \
  --grep 'page audit matrix'
```

The browser checks cover transport, forward and backward seeking, output order,
callback outcomes, every narrated pose, narrow-screen reflow, dark mode, reduced
motion, print, the no-JavaScript fallback, and scoped accessibility checkpoints.
Node tests execute the worked examples to verify their stated outputs as well as
checking audio, script, caption, and timing consistency. They do not replace listening to the audio or manual
assistive-technology review.
