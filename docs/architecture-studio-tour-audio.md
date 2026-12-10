# Spoken narration for Architecture Studio tours

A guided tour (`_data/studio_tours/<id>.yml`) plays silently until its script
names audio: each cue then lasts its word count at 2.6 words per second. Its
speech is rendered with the same pipeline as the narrated lessons
([Shared narration format](narration-format.md#speech-engines)), so voice,
pronunciations, Whisper checks and the per-cue cache work the same way.

## Render

Validate first; this loads no speech engine and writes nothing:

```sh
python3 scripts/render-explainer-narration.py --tour first-design --check
```

Then render with a running Drama 3 server forwarded to port 8000:

```sh
NODE_PATH=<main checkout>/node_modules LANG=en_US.UTF-8 \
uv run --no-project -p 3.12 --with numpy --with scipy --with soundfile \
  --with pyloudnorm --with num2words --with mlx-whisper \
  python scripts/render-explainer-narration.py --tour first-design
```

`--tour` reads the tour script through `scripts/tools/studio-tour-narration.mjs`,
which checks it with the tour's own rules (`checkTour`) and prints it in the
renderer's storyboard shape: a step is a scene, a cue keeps its `id`, `say` and
`pause_after`, and the script's `speech` block gives `voice`, `speed` and
`pronunciations`. Nothing is written under `_data/narrations/`, so the lesson
compiler never sees a tour. Run the exporter alone to see what will be spoken:

```sh
node scripts/tools/studio-tour-narration.mjs first-design
```

## Files

| File | Contents |
| --- | --- |
| `/assets/audio/studio-tour-<id>.mp3` | the whole tour, 24 kHz mono, 48 kbps, like every narration |
| `/assets/narration/studio-tour-<id>.vtt` | captions, one per cue, in the written text |
| `/assets/narration/studio-tour-<id>.txt` | the spoken text sent to the engine |
| `/assets/narration/studio-tour-<id>-timing.json` | per step and cue: `start`, `end`, `speech_end`, `words` (when each word was heard) and the speech fingerprints |

These are the defaults. A `media` block in the script overrides any of them, and
its presence is what makes the page play the audio:

```yaml
media:
  audio: /assets/audio/studio-tour-first-design.mp3
  timing: /assets/narration/studio-tour-first-design-timing.json
```

The timing file is a static file under `/assets/`, fetched when the tour starts,
not site data: a file in `_data/studio_tours/` would be listed as a tour.
Add the `media` block only after the files exist.

## Silence around every cue

The player seeks to a cue and stops it by position, so every cue's stretch of
the MP3 starts with a 0.15 s lead of silence (a seek never clips the first
word) and ends with a 2 s guard (`tourAudioGaps` in the exporter). The speaker
stops the recording 0.2 s after `speech_end`, reading the position every 40 ms
and on every `timeupdate`; even a poll a second late at 1.5x stays inside the
guard. The pauses the student hears between cues are the script's
`pause_after`, kept by the player's clock, not the silence in the file.

The MP3 has no gapless header, so it decodes about 46 ms later than the samples
it was made from, in browsers too. The renderer measures that delay on the
decoded file and moves every time in the timing file by it (`codec_delay`).
After rendering, and with `--check` when the files exist, it decodes the MP3
and fails unless every cue's lead and guard are silent (below -60 dBFS) and the
guard is 2 s long; `--check` then needs numpy, scipy and soundfile:

```sh
uv run --no-project -p 3.12 --with numpy --with scipy --with soundfile \
  python scripts/render-explainer-narration.py --tour first-design --check
```

## Edit and render again

The cache in `~/.cache/sebook-narration/studio-tour-<id>/` keys each clip by the
voice and the spoken words, so after an edit only the changed cues are
synthesized; the MP3, captions and timing are rebuilt from the cached clips.
Re-record one cue whose take slipped with `--retake <step>/<cue>`, for example
`--retake run/missed`. Cue ids need only be unique within their step: the step
id tells cues of the same name apart, and a cue id used twice in one step fails
the check with its place.

The timing file carries the speech fingerprint of the whole tour and one per
cue. `scripts/tests/architecture-studio-tours.test.js` fails for a tour with
`media` when a cue has no rendered audio, when a cue's `say` or `pause_after`
changed (it names that step and cue), or when the voice, speed, pronunciations
or order of cues changed. The message gives the render command. Do not edit the
timing file by hand to silence it.

## In the browser

`audioSpeaker` in `js/architecture-studio/tour-speech.mjs` has the interface of
`silentSpeaker`. It plays a cue from its `start` to its `speech_end` at the
tour's speed, and while the recording is heard the cue's time is the
recording's: the player hands it the cue's time (`follow`), which it holds
until the recording plays, sets to `currentTime − start` on every poll (40 ms)
and `timeupdate`, and holds while the element waits for data (`waiting`,
`stalled`) or does not move. So a recording that starts late, waits for data
or is paused keeps the subtitles and anchors on its words, and the cue is done
when the recording reaches `speech_end`; muted, it plays all the same, with the
same timing. A recording that does not move at all for 2 s while it should
play is given up: the rest of the cue keeps silent time and the fallback is
reported (`'stalled'`). It is stopped 0.5 s after `speech_end`, by a timer for
the moment the recording reaches that point at its current rate (armed again
when the position, the rate, a pause or a seek moves it) and by the polls, so
the stop does not wait for a poll; only a page too busy to run any timer stops
it late, and the 2 s guard absorbs (2 − 0.5) / speed of that: 1.5 s at 1×,
0.6 s at 2.5×. A change of Speed plays the rest of the cue at the new rate at
once. Nothing sets `preservesPitch`, so the browser keeps the voice's pitch at
every speed. A seek
speaks a cue `from` a point in it: the recording plays from `start` plus that
offset; a cue sought past its `speech_end` plays nothing. `measure(cue)`
gives a cue's duration and words without playing it, for the tour's timeline. A cue's `words` are `[character offset in say,
start, end]` in seconds from the cue's start, from Whisper's word times on the
chosen take (cached beside the clip); the player puts every `at:` anchor, every
`submit_at` and every subtitle sentence on its word as spoken, and spreads time
by word length only between words the transcript missed. When the file fails to load, a cue has no rendered
stretch, or the browser refuses to play (autoplay rules after a reload), the
cue keeps time silently and `onFallback` is called once, for the status line.

## Speech server

Drama 3 runs on the maintainer's GPU host, reached through `NARRATION_TTS_SSH`
in the untracked `.env.local`. Before starting a server, check whether one
already answers (`curl 127.0.0.1:8000/health` through the tunnel). Another
session's server can be used as it is; leave it running. Stop only a server you
started yourself.
