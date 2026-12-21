# Voidbound Intro Rewrite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Voidbound's opening film with the approved "star that counts" script, re-time the film to the new recordings, and show the star's count, the collector and the planet under construction.

**Architecture:** The script lives in `js/voidbound/narrative.mjs`; one recording per scene is rendered from it and from `scripts/voidbound-cast.mjs`. Everything else in the film is keyed to those recordings. A new module, `js/voidbound/count.mjs`, is the single schedule of the star's dims; sound, captions and pictures all read it.

**Tech Stack:** ES modules, WebGL 2 shaders, a software canvas fallback, Jekyll; Python renderers run with `uv`; Fish Audio Drama 3 on the GPU host; Unreal Editor 5.9 with MetaHuman Animator; `node --test` and Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-voidbound-intro-design.md`

**Execution:** chosen by Tobias on 2026-12-20: Opus workers, audio first, then the graphics; Codex ("ASTRA") builds the new pictures and textures directly in the repository. One background Opus worker at medium effort for Task 1 and one for Tasks 2 and 3; Task 4 is ASTRA's and can run alongside them, because its files are separate. The orchestrating session reviews each hand-back against the files, reruns the tests and watches the film before starting the next.

## Global Constraints

- The script's words are fixed. A word may be cut or changed only by Tobias.
- The opening runs about four minutes and at most 4 minutes 10 seconds (250 s): the sum over scenes of handle before, recorded duration and handle after.
- The alien pattern never uses an Earth-like interval: no beat of 1 s or 0.5 s, and no on-screen or spoken tempo in seconds, days or years.
- Counted dims are gentle and slower than three per second, and do not pulse when "Reduce motion" is on.
- The film tells the whole story in three modes: with sound, read silently, and with reduced motion; and on three picture paths: WebGL, the software player, and stills.
- Nothing the player can read or hear says Hana, Kim, sister, Busan, Wanderer or "planetary scientist".
- WCAG 2.2 AA, light and dark, print in the light palette, no inline styles: read the project skills named in `CLAUDE.md` before the matching change.
- No commits, staging, stashing or branch switches. Voidbound is untracked in the main checkout and other sessions edit it: before writing a file, check that nobody else changed it in the last ten minutes.
- Each rewritten test must fail on the old behaviour for the right reason before it passes (read `.agents/skills/test-design/SKILL.md`).

## Review Focus

1. **Reduce motion is on.** The star and the bridge light stay steady, and the story still reads because the narration and captions name the numbers. Test in Task 4.
2. **WebGL is unavailable.** The software player's scenes 6 and 7 do not show the old painted window with a different view. Test in Task 4.
3. **The viewer seeks, replays or pauses inside a count.** The dims resume at the right place and freeze on pause, because they are a pure function of the voice time. Test in Task 2.
4. **The film ends.** The playable bridge and the interviews, which share the bridge clock, show steady light. Test in Task 2.
5. **A phone-width screen.** The collector and the planet under construction stay inside the crop in scene 7. Test in Task 4.

---

## Scene table

From Task 1's hand-back, checked by the orchestrating session on 2026-12-20: the game's script matches the spec word for word (480 words) and the opening runs 248.5 s.

| # | Title | Picture | Scene id | Lines | Seconds |
|---|---|---|---|---|---|
| 1 | A star that counts | `lost` | `lost` | 4, all narration; `count: [2, 3, 5, 7, 11]` | 27.5 |
| 2 | Who is counting? | `yard` | `shipyard` | 4, all narration | 38.0 |
| 3 | One last sunrise | `departure` | `preface` | 3, two narration | 23.0 |
| 4 | Private channel | `signal` | `distress` | 2 | 11.2 |
| 5 | Twelve seconds | `jump` | `crossing` | 5, opens with "Then let's go and ask." | 29.3 |
| 6 | Under another sun | `bridge` | `arrival-dark` | 5; `count: [2, 3, 5]`; silences of 1.2, 1.6 and 2.5 s before Sophia's three lines | 23.7 |
| 7 | They're building a planet | `bridge` | `builders` | 6 | 22.1 |
| 8 | A finished world | `orders` | `charter` | 5 | 15.7 |
| 9 | Reserve air only | `blackout` | `air-loss` | 4, recording reused | 16.6 |
| 10 | Meet Kite | `core` | `kite` | 3, recording reused | 17.2 |
| 11 | Keep the crew breathing | `bridge` | `your-watch` | 3 | 24.1 |

Narration lines carry `narration: true`. The old scene `assignment` is gone; `motion.mjs` and `vista.mjs` still test for it, and `motion.mjs` still treats `preface` as the first scene (Task 4's files).

State after Task 1: `render_voidbound.py --check` passes; 11 of 83 unit tests fail, all because they pin the old script or the old facial-acting bundle (tests 29, 68 to 76 and 78). The effects stem still follows the old timeline. Nobody has listened to a take; the names "Ko" and "Minho" need a human ear. A speech server and tunnel were left running for retakes.

---

### Task 1: Script and recordings (done)

**Files:**
- Modify: `js/voidbound/narrative.mjs`, `js/voidbound/voyage.mjs`, `js/voidbound/crew-dialogue.mjs`, `js/voidbound/acting.mjs` (the word key for clip `intro-3-captain`), `scripts/voidbound-cast.mjs`, `scripts/render_voidbound.py`
- Regenerate: `assets/voidbound/speech/*.mp3`, `assets/voidbound/speech/takes.json`, `js/voidbound/opening-cues.mjs`, `js/voidbound/speech-cues.mjs`
- Minimal edits so nothing references a missing scene or line: `js/voidbound/edit.mjs`, `foley.mjs`, `prologue.mjs`, `opening-acting.mjs`, `receiver-actor.mjs`, `closeup.mjs`
- Create: `js/voidbound/count.mjs` with the exports listed under Task 2 and a placeholder schedule, so the picture work can start; add `count: [2, 3, 5, 7, 11]` to scene 1 and `count: [2, 3, 5]` to scene 6 in the prologue data

**Interfaces:**
- Produces: the prologue's scene ids and line positions (scene table above); a flag on narration lines in `narrative.mjs`; `openingAudio[id] = { duration, starts }` for every scene; recorded word onsets in `openingPerformances['<id>-<line>'][1]`, in hundredths of a second.
- Scene 6 is recorded as three Sophia lines, "Two.", "Three. Wait." and "Five. Dad, it's dimming the room.", with silences of about 1.2 s, 1.6 s and 2.5 s before them for the light to dim two, three and five times.

- [ ] **Step 1:** Put the eleven scenes and the spoken-line changes outside the intro into the data files, word for word from the spec.
- [ ] **Step 2:** Write a direction for every new line; narration is an even, explanatory read.
- [ ] **Step 3:** Render through the Drama 3 server on the GPU host and clear every take listed for review.
- [ ] **Step 4:** Run `uv run scripts/render_voidbound.py --check`. Expected: `Checked N crew performances`.
- [ ] **Step 5:** Run `uv run scripts/align-voidbound.py`.
- [ ] **Step 6:** Report scene ids, durations, the total, and the tests that now fail.

### Task 2: Re-time the film

**Files:**
- Modify: `js/voidbound/count.mjs` (replace the placeholder schedule; keep the exports), `js/voidbound/edit.mjs` (handles and camera marks per scene), `opening-acting.mjs` and `acting.mjs` (who is on camera, reactions, per-line direction), `receiver-actor.mjs`, `closeup.mjs`, `prologue.mjs` (captions), `foley.mjs` (sound captions, score entrance), `score.mjs`, `scripts/render_voidbound_foley.py`, `scripts/voidbound-metahuman/opening.py`
- Regenerate: `assets/voidbound/foley.mp3`, `assets/voidbound/opening-performances.json`
- Test: `scripts/tests/voidbound.test.js`

**Interfaces:**
- Consumes: everything Task 1 produces.
- Produces, in `js/voidbound/count.mjs`:
  - `export const beat = 0.43` (seconds from the start of one dim to the start of the next within a group)
  - `export const dimLength = 0.24` (seconds one dim lasts)
  - `export function dims(shot)` takes a prologue scene object and returns the ascending start times, in seconds on that scene's voice clock, of every dim it shows; `[]` for a scene without a `count` array and for `undefined`.
  - `export function dimming(shot, voiceTime)` returns 0 at full light and up to 1 at the deepest point of a dim.
- Scene 1 shows groups of 2, 3, 5, 7 and 11. The first three start at the recorded onsets of "twice", "three" and "five"; the last two follow at the same beat with a rest of 0.9 s between groups, under the narration, and are cut off at the scene's end.
- Scene 6 shows groups of 2, 3 and 5, each ending 0.25 s before the onset of Sophia's "Two", "Three" and "Five".

- [ ] **Step 1: Write the failing tests** in `scripts/tests/voidbound.test.js`:
  - `the star dims in groups of two, three and five as the narrator names them`: the group sizes of `dims(scene 1)` begin 2, 3, 5; each group's first dim is within 0.5 s after the onset of its word; dims inside a group are `beat` apart.
  - `Sophia counts each group only after the bridge light has finished it`: in scene 6 the last dim of each group ends before the onset of "Two", "Three", "Five".
  - `the count is slower than three dims a second and uses no round beat`: `1/beat < 3`, and `beat` is neither 1 nor 0.5.
  - `the count resumes exactly after a seek and never runs outside its two scenes`: `dimming` is a pure function of its arguments; it is 0 between groups, greater than 0 inside a dim, and 0 for every scene without a `count` array and for `undefined`.
  - `no face is on camera while Sophia narrates`: `coverage(shot)` holds no cut whose lines include a narration line.
  - `a narration caption shows one sentence at a time`: each sentence of a narration line gets its own caption, starting at the recorded onset of its first word.
  - `the opening runs no longer than four minutes ten seconds`: the sum over prologue scenes of `lead + duration + tail` is at most 250 s.
  - Rewrite the tests that pin the old script (near lines 625 to 812) to the new lines, keeping what each one protects: every on-screen line has its own performance, a listener does not mouth the speaker's words, the jump clock follows the spoken numbers.
- [ ] **Step 2:** Run `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 node --test scripts/tests/voidbound.test.js`. Expected: the new tests fail because `count.mjs` does not exist or the film still has the old keying.
- [ ] **Step 3:** Implement `count.mjs` and re-key handles, camera marks, coverage, reactions and captions to the new scenes. Generalise the shipyard's sentence-by-sentence captions to every narration line. Narration scenes hold on the ship, the yard and the sunrise; Mara, the captain, Iris and Sophia are on camera for their spoken lines as the current film does.
- [ ] **Step 4:** Sound. Add a soft synthesized pulse at every time in `dims()` to the effects stem, with a sound caption for viewers who cannot hear it ("Star dims twice", "Light dims five times"); remove the radio crackle that preceded the old first line of scene `lost`; let the score play from the first scene. Run `uv run scripts/render_voidbound_foley.py`.
- [ ] **Step 5:** Facial acting. Update the directions in `scripts/voidbound-metahuman/opening.py` for the lines now on camera and run the three commands in `docs/voidbound-metahuman.md` under "Regenerate the prologue" with the editor at `/Users/Shared/Epic Games/UE_5.9`. If no MetaHuman project can be found on this machine, skip the solve and report it: the film falls back to mouth timing.
- [ ] **Step 6:** Run the unit tests again. Expected: all pass, except failures already listed in the orchestrator's brief as unrelated.

### Task 3: Text outside the film

**Files:**
- Modify: `js/voidbound/prologue.mjs` (cover text), `js/voidbound/game.mjs` (ship log, panel titles), `js/voidbound/voyage.mjs` (recaps, reunion summary, recording titles), `js/voidbound/studio-model.mjs`, `js/voidbound/studio.mjs`, `games/voidbound/index.html`, `games/voidbound/interview/index.html`, `scripts/tools/voidbound-classroom/*`, `docs/voidbound-metahuman.md`
- Test: `scripts/tests/voidbound.test.js`, `tests/voidbound.spec.js`

**Interfaces:**
- Consumes: the spec's section "What changes outside the intro", which gives the new wording.

- [ ] **Step 1: Write the failing tests:**
  - Unit, `nothing the crew says or the log shows names the old cast or ship`: no string exported by `narrative.mjs`, `voyage.mjs` or `crew-dialogue.mjs` matches `/\bHana\b|\bKim\b|Busan|Wanderer|sister|planetary scientist/`.
  - Playwright, replacing the checks near lines 97 to 170 of `tests/voidbound.spec.js`: the cover reads "A star twelve light-years away is counting in prime numbers"; the scene headings are the eleven titles in order; scene 1's caption is labelled "Sophia Ko · Astronomer"; reading silently shows every line of a scene in order; the ship log names "Sophia Ko", "Minho Ko" and "First Light".
- [ ] **Step 2:** Run them. Expected: fail on the old text.
- [ ] **Step 3:** Apply the wording from the spec. Internal names the player never sees may stay.
- [ ] **Step 4:** Run both suites (`PLAYWRIGHT_SERVE_BUILT_SITE=1` with its own `JEKYLL_PORT`, against a scratch build). Expected: pass.

### Task 4: The three new pictures (ASTRA)

Owner: Codex, working directly in the main checkout from the brief Tobias pastes in. While it runs, no other worker edits the files below. The orchestrating session reviews the result against this task and the spec.

**Files:**
- Modify: `js/voidbound/earth.mjs` (the star in scene 1), `js/voidbound/scene-sun.mjs`, `planet.mjs`, `drift.mjs`, `console-light.mjs` (bridge), `js/voidbound/vista.mjs` and `motion.mjs` (pass the voice time and scene id to the passes), `js/voidbound/flight-effects.mjs` and `earth-fallback.mjs` (software player), `css/voidbound-workspace.css` (plates), `scripts/render-voidbound-stills.mjs`
- Regenerate: `assets/voidbound/retina/*.webp`, `assets/voidbound/flight/lost.webp`
- Create: `assets/voidbound/collector.webp` and `assets/voidbound/forge.webp` (seamless 1254 by 1254 tiles), `assets/voidbound/builders.webp` (1672 by 941 window view for the software player)
- Test: `tests/voidbound-count.spec.js` (a new file, so it never collides with Task 3's edits)

**Interfaces:**
- Consumes: `dims`, `dimming`, `beat`, `dimLength` from `js/voidbound/count.mjs`, read-only; the `count` array on prologue scenes.
- Produces: a uniform `count` (0 to 1) set from `dimming(shot, voiceTime)` on the Earth and bridge passes; `assets/voidbound/collector.webp`, `forge.webp` and `builders.webp`.

- [ ] **Step 1: Write the failing Playwright tests:**
  - `the star is darker during a dim than between groups`: in scene 1, the star's pixels at a time inside a dim are darker than at a time between two groups.
  - `the bridge darkens with the count and is steady afterwards`: in scene 6 the window's sun is darker inside a dim; on the playable bridge two samples a beat apart are equal.
  - `reduced motion shows a steady star and a steady bridge`: with "Reduce motion" on, two samples a beat apart are equal in scenes 1 and 6.
  - `the software player shows the builders' sky`: with WebGL unavailable, scene 7's plate is the new window view, not the painted Earth-like window.
  - `a phone keeps the collector and the new planet in frame`: at 375 by 812, scene 7 shows both.
- [ ] **Step 2:** Run them. Expected: fail, the pictures are unchanged.
- [ ] **Step 3:** Scene 1: multiply the star's light by `1 - 0.7 * count`.
- [ ] **Step 4:** Scene 6: apply `count` to the sun in the window, its glare on the rocks and the deck light, at no more than a 20 percent change in the deck's brightness, only inside scene 6.
- [ ] **Step 5:** Scene 7: draw the collector as a lattice of flat plates in front of part of the sun, and turn the ringed body into a planet under construction: dark crust, glowing seams, and rock falling into it along lanes. The finished ocean world below stays as it is.
- [ ] **Step 6:** Fallbacks: a darkening draw for the star in the software player, a window view for scenes 6 and 7 in place of the painted one, and re-rendered stills.
- [ ] **Step 7:** Run the Playwright tests and the scoped WCAG audit for the game page. Expected: pass.

### Task 5: Review of the whole film (orchestrating session)

- [ ] Watch the opening with sound, silently and with reduced motion, in light and dark, at desktop and phone width; listen for the names.
- [ ] Check the running time against 250 s and the script against the spec, word for word.
- [ ] Report to Tobias with the address to watch it, what was not verified, and the lines that would need his ear.

---

## Change of 2026-12-20: the planet-building scene leaves the intro

After watching the first cut, Tobias said "the building a planet thing should come later. Skip that part of the intro." He then asked to shorten the explanation of primes. The spec is updated: ten scenes, 33 lines, 418 words. He also confirmed by ear that "Ko" and "Minho" sound right.

### Task 6: Cut the scene from the film (the Task 2 and 3 worker)

**Files:** `js/voidbound/narrative.mjs`, `scripts/voidbound-cast.mjs`, `js/voidbound/edit.mjs`, `opening-acting.mjs`, `acting.mjs`, `foley.mjs`, `score.mjs`, `voyage.mjs`, `scripts/render_voidbound_foley.py`, `scripts/voidbound-metahuman/opening.py`, `scripts/tests/voidbound.test.js`, `tests/voidbound.spec.js`; regenerate the scene 7 recording, `opening-cues.mjs`, `speech-cues.mjs`, `foley.mp3`, `opening-performances.json`.

**Interfaces:**
- Produces: a prologue of ten scenes without the id `builders`. Scene `charter` is titled "A break in the clouds" and has five lines: Iris, "Captain, look down. Those clouds are casting shadows."; the captain, "Iris, release the survey buoy. Let's get a look beneath those clouds."; then the three existing lines about the fans in their current positions.

- [ ] **Step 1:** Change the tests first: the scene headings are the ten titles in order; no exported player-facing string matches `/planet under construction|power plant|finished world|building a planet/i`; the running-time test still holds. Run them. Expected: fail on the current film.
- [ ] **Step 2:** Remove the scene and every reference to it, change scene `charter` as above, and change the mission recaps to the wording in the spec.
- [ ] **Step 3:** Record the two changed lines of scene `charter` and the shortened primes line of scene `shipyard` ("Nothing in nature produces the primes in order. That takes arithmetic. So the whole world asked who was counting.") and its next line without "because from Earth a star is a single point of light", rebuild both scene masters, and run the aligner. `uv run scripts/render_voidbound.py --check` passes.
- [ ] **Step 4:** Re-render the effects stem, since every later scene moves about 22 s earlier, and prune the facial-acting bundle of the removed and changed lines.
- [ ] **Step 5:** Run the unit tests and the Voidbound Playwright spec. Expected: pass.

### Task 4, amended (ASTRA)

The window shows the lattice in front of the star and never a planet under construction: the ringed body returns to what it was, `assets/voidbound/builders.webp` is regenerated without it, `forge.webp` is not used, and the tests in `tests/voidbound-count.spec.js` that mention the new planet are changed to match.

### Task 7: Rename the game to "Who Is Counting?" (the Task 2 and 3 worker)

Tobias, 2026-12-20, in the forked session: "Let's call it Who Is Counting?". Global constraint added: nothing the player can read says Voidbound.

**Files:** `js/voidbound/prologue.mjs` (title card), `js/voidbound/narrative.mjs` (scene 2 is now titled "So we built a ship"), `games/voidbound/index.html` (page title, header, description), `games/voidbound/interview/index.html`, menu and credits text in `js/voidbound/game.mjs` and the page templates, `scripts/tools/voidbound-classroom/*`, `docs/voidbound-metahuman.md`, `scripts/tests/voidbound.test.js`, `tests/voidbound.spec.js`.

- **The address changes too** (Tobias, in the forked session: "no change the address too"). The game moves from `/games/voidbound/` to `/games/who-is-counting/`, with its interview page at `/games/who-is-counting/interview/`: move `games/voidbound/` to `games/who-is-counting/` and update every reference to the old address (site navigation and index pages, `tests/voidbound.spec.js`, the address string in `tests/voidbound-count.spec.js`, the classroom kit, the cookies and settings pages if they name the path, docs). No redirect from the old address: the game is untracked and unpublished. My call, to confirm with Tobias.
- Internal names stay: `js/voidbound/`, `css/voidbound*.css`, `assets/voidbound/`, script and test file names, CSS class names, storage keys and code identifiers.
- The title ends in a question mark: the page title reads "Who Is Counting? | A software architecture adventure", and no sentence that embeds the title ends up with doubled punctuation.

- [ ] **Step 1:** Change the tests that assert the title, and add one: the title card and the page header read "Who Is Counting?" and no visible text on the game page or its interview page contains "Voidbound". Run them. Expected: fail.
- [ ] **Step 2:** Change the text. Run the unit tests, the Voidbound Playwright spec and the scoped accessibility audit. Expected: pass.

### Task 8: Show the speaker (the Task 2 and 3 worker)

Tobias, 2026-12-20: "I want to see the characters when they are speaking (most of the time)". This reverses the earlier rule, which was mine, that no face is on camera during narration.

**Files:** `js/voidbound/opening-acting.mjs` (who is on camera), `acting.mjs`, `attention.mjs` (where she looks), `closeup.mjs`, `scripts/voidbound-metahuman/opening.py` (directions for the lines now on camera), `scripts/tests/voidbound.test.js`.

**Rule:** the person speaking is on camera for every line, narration included, except where the picture itself is the point:
- the count and the overshoot inside the jump ("Ten seconds. Eleven. Twelve." and "Thirteen. Captain, we're still accelerating!");
- scene 3's roll call, where the picture cuts to Mara, Iris and the captain as Sophia names each of them, silent and listening, and returns to her for "And you are our software architect."

In scene 1 Sophia is placed so the star stays visible beside her, and she glances up at it during the run of numbers. While narrating she speaks to the listener.

- [ ] **Step 1:** Replace the test "no face is on camera while Sophia narrates" with: every prologue line outside the exceptions above has a cut that shows its speaker; during the roll call the cuts show Mara, Iris and the captain in the order they are named; in scene 1 her placement leaves the star's position uncovered. Run it. Expected: fail on the current film.
- [ ] **Step 2:** Change the coverage and her gaze. Lines without a solved facial performance use mouth timing.
- [ ] **Step 3:** Run the unit tests and watch scenes 1 to 3 in the preview. Expected: pass, and her mouth moves with her words.

### Task 9: The star is mid-count on arrival (the Task 2 and 3 worker)

Tobias, 2026-12-20: "Make the star not start at the first prime when they land but some other later prime that Sophia knows."

Scene `arrival-dark` (Under another sun): `count: [7, 11]`. After the captain's "Is this the right star?" the light dims seven times; Sophia says "Seven. Wait. Next is eleven."; it dims eleven times; she says "Eleven. Dad, it's dimming the room." Each group ends 0.25 s before the onset of "Seven" and of "Eleven".

**Files:** `js/voidbound/narrative.mjs`, `js/voidbound/count.mjs` (anchor words), `scripts/voidbound-cast.mjs`, `js/voidbound/foley.mjs` (sound captions "Light dims seven times", "Light dims eleven times"), `scripts/render_voidbound_foley.py`, `opening-acting.mjs`, `scripts/tests/voidbound.test.js`; regenerate the scene's recording, cues, mouth timing and the effects stem.

- [ ] **Step 1:** Change the scene 6 tests to the new groups and words: group sizes 7 and 11, each ending before its word. Run. Expected: fail.
- [ ] **Step 2:** Change the data and anchors, record the two lines, rebuild, re-render the stem. Unit tests and the recordings check pass; the opening stays at or under 250 s.

### Task 10: Apply Tobias's own script edit (the Task 2 and 3 worker)

On 2026-12-20 at 15:28 Tobias edited `docs/who-is-counting-opening-script.md` himself and said "apply my changes", "fix any mistakes I made" and "Yes I cut some lines". That file is now the reference for the script's words: 10 scenes, 40 lines, 413 words (he then asked for "My name is Sophia Ko." back, now her first line). Seven typing slips are already corrected in it. The spec's script block is a copy.

What changed: scene 1 opens with her as a child on "the one night that changed our world forever" and no longer has her introduction by name; scene 2 loses "That takes arithmetic." and merges the telescope's limit and the decision into "Curious and also scared…"; scene 3 has new wording for the roll call, "alive and well", and Mara's line; "Dad," is gone from scene 4 and scene 6 ends "Eleven. We are finally here."; scene 7 is a single line, Mara's "Captain, it's Mara. The fans of our vents just turned off."

**Files:** the same as Tasks 2, 6 and 9: `js/voidbound/narrative.mjs`, `scripts/voidbound-cast.mjs`, `count.mjs` (anchors unchanged: "twice", "three", "five", "Seven", "Eleven"), `edit.mjs`, `opening-acting.mjs`, `acting.mjs`, `foley.mjs`, `narration-cues.mjs`, `scripts/render_voidbound_foley.py`, `scripts/voidbound-metahuman/opening.py`, both test files; regenerate recordings, cues, mouth timing, the effects stem and the facial bundle.

- [ ] **Step 1:** Add a unit test that the game's opening equals the script file, scene by scene: titles, places, speakers, narration flags and words. Change the tests that pin cut or changed lines. Run. Expected: fail.
- [ ] **Step 2:** Apply the words. Record only the lines marked NEW in the delivery sheet, with its tags and pacing; keep the published takes of the others.
- [ ] **Step 3:** Re-key scene 7, now one line with the fans winding down before it, and every index that the cuts moved (camera marks, who is on camera, sound captions, the roll call cutaways).
- [ ] **Step 4:** Unit tests, the recordings check, the Voidbound Playwright spec; running time at or under 250 s; refresh the preview.

### Task 11: The shutter dims the light, not the star (the reviewer)

Tobias, 2026-12-20: "The star itself should not fade just the device dims it but it should dim all the light that origines from that sun outwards physically accurate". This replaces my earlier cap of a 20 percent change in the deck's brightness.

**One rule for every picture path** (WebGL, the software player, the interview frame; scene 1, scene 6 and ordinary play):
- The star's own surface never changes. Where the sun's disc shows between the plates it is exactly as bright closed as open.
- The plates are opaque. `blocked` is the fraction of the disc they hide at full closure, one named constant shared by all scenes, 0.5 to start with; the fraction hidden at any moment is `blocked * count`, and it has to agree with what the drawn lattice actually covers.
- Everything lit by that sun falls by that same fraction at the same moment: the ocean world's day side and its atmosphere rim, the ringed moon, the rocks' lit faces and glints, the hull, and the sunlight on the deck, chair and consoles.
- Light the camera makes from the sun's image (bloom, glare, flare, spikes) is computed from what is still visible, so it shrinks with the covered part.
- Nothing else changes: other stars and the nebula, console screens and instrument lights, the night side, emergency lighting.
- From Earth (scene 1) the star is one unresolved point: its total light falls by the same fraction, and its saturated core stays white.
- Dims stay at 0.43 s apart, under three a second, and steady with "Reduce motion".

**Files:** `js/voidbound/scene-sun.mjs` (the shared constant and transmission), `earth.mjs`, `planet.mjs`, `drift.mjs`, `console-light.mjs`, `flight-effects.mjs`, `interview-motion.mjs`, `tests/voidbound-count.spec.js`; re-render the stills in the open state.

- [ ] **Step 1:** Replace the "changes gently" assertions with physical ones, and run them to see them fail: uncovered disc pixels keep their brightness between open and closed; three sun-lit samples (ocean day side, a rock highlight, a deck reflection) each fall by `blocked` at full closure, within a tolerance; a console screen and a patch of star field do not change; in scene 1 the light summed around the star falls by `blocked` while its brightest pixel stays saturated.
- [ ] **Step 2:** Implement the rule from one transmission function. Run the six count tests, the Voidbound spec and the unit tests.

### Task 12: The pilot is Idris Bell (the Task 2 and 3 worker)

Tobias, 2026-12-20: "Iris has changed to be a black man now. Re-record all of her -> his audio", then the name: "Idris Bell".

- A voice lab first: three male voices, two lines each, in `tmp/voidbound-pilot-voice/`; Tobias picks by ear.
- Then the chosen voice replaces `drama3-mira` for the pilot, and his 12 recordings are redone: `bridge-2`, `intro-2-pilot`, `orders`, `lost-ack`, `intent`, and his lines in `distress`, `crossing`, `arrival-dark`, `decoded` and `inbound`.
- The name changes wherever the player reads or hears it: the caption "Idris Bell · Pilot", `voyage.mjs`, Sophia's roll call ("Mara Voss is our chief engineer. Idris Bell is our pilot."), the captain's "All hands, brace for the jump. Idris, take us through.", Mara's interview reply ("Idris can tell you how many he meant to send."), mission recaps and any other text. Each spoken line that changes is re-recorded in its own voice by the method already approved for it.
- `docs/who-is-counting-opening-script.md` is being edited by Tobias: do not write to it. Until he says he has finished, the script test stays red.
- Tests first for the name: no exported player-facing string says "Iris".

### Task 13: Tobias's second script edit (the Task 2 and 3 worker)

At 16:40 on 2026-12-20 Tobias finished editing `docs/who-is-counting-opening-script.md` again and said "apply my changes". The file now has the pilot's name, Idris, and is 39 lines and 382 words. The only change against the game is in the last scene (id `your-watch`): Mara's line is now "We built this ship together. We'll fix her together." and Kite's line is cut, so the film ends on Mara.

- [ ] Record Mara's shortened line (short tag, her voice), remove Kite's line and everything keyed to it (camera marks, who is on camera, the facial bundle entry, sound), rebuild the scene and the effects stem.
- [ ] The script-equals-file test passes again; unit tests, the recordings check and the Voidbound Playwright spec pass; report the running time.

### Task 14: Tobias's script of 17:23 (the Task 2 and 3 worker)

"I updated the script. check it and then re-render audio", then "one more update saved". The file is 39 lines and 435 words; typing slips are corrected in it and scene 3 is retitled "One last sunset".

What changed against the game:
- **Scene 1:** "My name is Sophia Ko." is gone again; four sentences are reworded; the count now runs "until 157".
- **Scene 2:** new sentence "I became an astrophysicist to find out!"; "dim a star" replaces "build something like this".
- **Scene 3:** the roll call gives each person's reason for going (Idris, Mara, the captain, then the player), and Mara's line is about the sunset. The cutaways follow the new order.
- **Scene 4:** Sophia's line is new. **Scene 5:** the captain opens with "Let's go and find out."; "Thirteen. Captain, we're still accelerating!" is replaced by "Captain, a rock just hit our ship!", so the jump clock stops at twelve and the film no longer overshoots.
- **Scene 6:** Idris's report and the captain's question are reworded.

The count's limit becomes 157 everywhere: one constant in `js/voidbound/count.mjs`, imported by `scene-sun.mjs` in place of 8191, and the unit test for play follows 157 with 2.

- [ ] Tests first: the script-equals-file test already fails; change the jump-clock test (it stops at twelve; no "Thirteen"), the roll-call order test, and the count-limit test. Run. Expected: fail.
- [ ] Record the lines marked NEW in the delivery sheet, rebuild the scenes, re-key the jump (clock, sound, camera), the roll call and the arrival, regenerate cues, mouth timing and the effects stem.
- [ ] Unit tests, recordings check, both Playwright specs; running time at or under 250 s; refresh the preview.

### Task 15: The ship is the Stargazer (the Task 2 and 3 worker)

Tobias, 2026-12-20: "rename the ship the 'stargazer'". Everything the player reads or hears says "the Stargazer" where it said First Light; as a call sign and in captions it is "Stargazer". Global constraint added: nothing the player can read or hear says First Light.

- Script file and spec are updated (39 lines, 426 words). Sophia's naming sentence becomes "We assembled her on the lunar base and named her the Stargazer."; the clause about a telescope's first view is gone because it explained the old name. Record it.
- Other spoken lines: the hidden recording "Stargazer, Earth Control. You're clear to leave orbit. Everyone down here is counting with you." and any other line that says the name.
- Text: the cover ("aboard the Stargazer"), the scene captions, the ship log ("Research vessel Stargazer"), panel titles, the Studio project title and owner, page descriptions, the interview page, the classroom kit, docs, tests.
- Test first: no exported player-facing string says "First Light".

**Task 15, extended:** Tobias then said "the whole game should become 'stargazer'". The game's title is **Stargazer** everywhere it was "Who Is Counting?": the title card, the page title ("Stargazer | A software architecture adventure"), the header, descriptions, the interview page, menu and credits text, the classroom kit, docs and tests. The address follows the title: move `games/who-is-counting/` to `games/stargazer/` and update every reference (site navigation, cookies and settings pages, both Playwright specs, the stills script, the classroom kit, docs). No redirect. Internal names keep `voidbound`. Tests first: the title card and header read "Stargazer", and no visible text on the game page or its interview page contains "Who Is Counting" or "First Light".
