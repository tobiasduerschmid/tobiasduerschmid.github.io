# Stargazer English performances

The three films play continuous dialogue masters. The approved English script is
`scripts/stargazer-english.json`. Each entry names the Drama 3 voice, the actual
prompt, the performance ID, its start on the film clock and the edited duration
in seconds. An `original` flag identifies a performance kept from the earlier
cut. The standalone game passages and their archived auditions have separate
recordings.

Search the JSON by spoken phrase or clip ID. Each turn keeps its direction
with the words. The fields serve different purposes.

* `direction` describes what the character wants the listener to understand
  and how the feeling changes. Read it alongside the turns on either side.
* `focus` names the words to bring forward in speaking order. A slash
  separates successive accents.
* `weight` sets the relative emphasis. Use 1 for a connecting line, 2 for
  a thought that changes direction, and 3 for a turning point. A whispered
  line can carry a 3.
* `prompt` contains the words and bracketed acting cues for this turn.
  Carry changes to the notes into this field when recording the next take.
  Leave the dialogue intact so captions continue to match.
* `passage` groups turns recorded together. Within a film, join the prompts
  with that passage name in script order, separated by a single space. Send
  the result to Drama 3 once, then split the recording at the pauses. Leave
  each breath on just one side of a cut.

For Captain Minho Ko, use Fish Audio Drama 3 with the original English
reference in `scripts/narration_speech/voices/drama3-jules/`. This is the
same voice used in the game and crew interviews. Keep the recorded pitch.
On `crossing-1`, keep “No closer” at the pitch of the preceding order.
Let the short pause and clear diction give the warning its authority.
Listen for the warmth he gives Sophia before he turns to command the bridge.
On `theories-3`, let the crew hear the three steps of his warning on
“spiders”, “light” and “flies”. On `past-the-rings-1`, let “breakfast”
carry the fear he has been holding back. His daughter can hear it.

## Direct a conversation

Sophia's opening through “to find out” is one reading (`counting-primes`).
Keep the smile in her count and let the discovery build through “eleven”.
Her prediction and the returning flash share `recognizing-the-star`. Restore
the pause for the eleven flashes when placing the answer. Record her probe
proposal and its explanation together as `probe-cameras`. In `a-way-through`,
keep the same warmth in both replies to her father. Place his intervening
line back between them when listening to the edit.

Listen from the end of the previous thought through the beginning of the next.
If a character continues speaking, record the passage together first. Keep that
take as a reference even if the individual lines need different lengths. When
a single line works especially well, keep the audio and match the pickup to
the register, distance, breath and pace at its end. Play both options at their
actual levels and gaps. Silence added by a comparison player can hide a bad
join.

Choose the one word or contrast that changes the listener's understanding.
Give it time or a change in inflection. Let supporting lines carry less weight.
A discovery can be almost inaudible. Save raised voices for a real change in
the situation. Check the emphasis in the recording before directing another
take. A capitalized word can be spelled out by the voice model.

* Sophia recalls an extraordinary night with a smile. Give “forever” weight
  while keeping her voice clear. Carry her excitement through “one star”
  and let it build until “patterns”. Then slow down so the listener can
  count along. At the probe launch, keep the breath between a lifetime
  of waiting and “Now.”
* Minho takes care of people. Give him a clear limit on “no closer,” a moment
  of doubt at the window and a small release on “No. It doesn’t.” His voice
  can settle even as the stakes rise.
* Malik hopes somebody wanted them to come. Leave space for the distance to
  sink in on “twelve years.” Keep his cockpit readback steady so the impact
  breaks the rhythm. Write Malik in captions and Maleek in the spoken prompt,
  with a long, stressed second syllable. Check every occurrence by ear.
* Mara knows the equipment. “Myself” matters because she personally tested
  the backup. “Together” is a promise to a colleague. Keep her British voice
  consistent across the bridge and radio shots.

## Rebuild the approved edit

Use the edited mono 24 kHz WAVs from the voice master archive. Filenames are
the performance IDs from the script, including their zero-based suffixes.
Drama 3 can give different inflections for identical prompts. Retain those
source files for the next edit.

```sh
uv run scripts/join_stargazer_english.py /path/to/edited-wavs /path/to/review
```

This creates three M4A files and their matching `film-recordings.mjs` in the
review directory. Check the decoded tracks, including the last syllable before
each cut, in the film with music and effects. Compare every altered transition
with the previous version. Replace the approved files in `assets/voidbound/film`
and the digest table in `js/voidbound` together.

For a changed reading, align the edited audio after the last timing change.
Update `js/voidbound/film-readings.mjs` for Stargazer and Eyes on the Star,
or `js/voidbound/cold-plates-lines.mjs` for Cold Plates. Word marks are in
centiseconds, detailed mouth cues in milliseconds. In Cold Plates, `lasts`
is the shared edit slot. Use `spokenFor` when the voice extends into available
silence. Check that the caption is still present, the next voice has room
and any change in caption timing is reflected in both language versions.

Check the animated lips on P, B and M, breaths after a closed mouth, pupil
and head timing, and the points at which the listener reacts to new information.
For example, the first flash, the diagnosis, the mirror reveal and the jump
count must still agree with picture and sound. Regenerate the lights on the
Captain’s log and Kite’s core from the finished masters.

```sh
uv run scripts/measure_kite_voice.py
node --test --test-concurrency=4 scripts/tests/stargazer-*.test.js scripts/tests/voidbound*.test.js
```

The effects assembly in `scripts/join_voidbound_tracks.py` deliberately leaves
these three dialogue masters alone.
