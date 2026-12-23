# Stargazer exercise 1, Dead Air, as five places

**Goal:** a student plays Dead Air in five places on the ship, talks to the crew, sets values on the ship's panels and watches the ship respond. Kite names each idea after the student has seen it happen, with a short picture. What is measured, counted, recorded and checked stays as built. Only the views change, plus the one measured setting the owner added: the heartbeat timeout dial.

**Approach:** the exercise contract gains an optional `places` list. With it, the room mounts one generic place view per step: a backdrop, an arrival line, an objective, a list of things as buttons, panels, Kite's panel and a leave button. Without it, exercises 2 to 5 keep the step views they have now. Dead Air supplies its five places and four panels as its own modules. The notebook is a pure projection of the products, the interview and the guide record, and it prints as the study sheet. The concept pictures run in a single shared stage frame. That frame loads the SE Book's narration engine and kits, and Kite's panel poses it by picture id and time.

**Spec:** `docs/superpowers/specs/2026-12-20-stargazer-exercises-design.md`, section 24 including "Settings the student makes with their own hands" and "Kite's explanations have pictures" (these win), then sections 21 to 23. Content: `docs/stargazer-exercises.md` "Exercise 1". The walk this replaces: `docs/stargazer-exercise-1-walk.md`. The contract: "Contract as built" in `docs/superpowers/plans/2026-12-21-stargazer-exercises-2-to-5.md`. Kite's guide: `js/voidbound/guide.mjs` (data shape) and `docs/stargazer-exercise-1-guide.md`, which another worker is writing now.

## Global constraints

- **Shared checkout.** Before writing a file, `find <path> -mmin -10`; if listed and not yours, stop and report. The guide worker owns `guide.mjs`, `guide-view.mjs`, `exercises/dead-air-guide.mjs` and `docs/stargazer-exercise-1-guide.md` until it reports done; B6 waits for that.
- **Never edit:** `crew-*.mjs` (`crew-dialogue.mjs` included: Dead Air changes turns in `listenScenario`), `receiver-*.mjs`, `opening-acting.mjs`, `acting.mjs`, `edit.mjs`, the scene and shader modules (`cabin-*`, `yard-*`, `vista`, `planet`, `wanderer*`, `rescue-*`, `pioneer*`, `shader-program`, `optics`, `portrait-*`, `interview-motion`), `kite-lines.mjs`, `assets/voidbound/**`, `js/architecture-studio/**`. Pictures are read by URL only. No `git add`, commit, stash, branch switch or reset.
- **Tests first in every task:** failing test, see it fail for the right reason, implement, green. Skills: test-design (with `references/playwright.md` for browser tests) and maintainable-code always; wcag-aa-compliance, light-dark-mode and print-light-mode for browser output; asset-creator for SVG panels; cookie-storage-tracker in W4.
- **Recorded lines keep their exact words.** A new or reworded character line is `unrecorded: true`, has a `silent` entry in `scripts/tests/voidbound-recordings.test.js` (reason `'Dead Air as places: on screen as text, recorded with the story script'`) and is listed in section 8.
- **Browser output:** WCAG 2.2 AA; the game tokens of `css/voidbound.css`; every new stylesheet coherent under `html.dark-mode` with an `@media print` light block and `print-light.css` loaded last; no `style=`, no `rem`, `font: inherit` on controls, inherited paragraph size (hints `0.9em`, pills `0.85em`); placeholders define their field; one polite announcement per change; reduced motion honoured; no new key binding beyond native controls. Feedback starts from what the student probably thought, never says "misconception", never jokes; the coach names actions, not answers.
- **Unit tests:** `LANG=en_US.UTF-8 node --test scripts/tests/stargazer-*.test.js scripts/tests/voidbound-recordings.test.js`. Pure modules never touch `document`; a measurement stays under 50 ms.
- **Browser tests, muted, on a scratch build:** `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec jekyll build -d /private/tmp/stargazer-adv/site`, then `/private/tmp/stargazer-adv/playwright.muted.config.js`:
  ```js
  const base = require('/Users/tobiasduerschmid/Projects/tobiasduerschmid.github.io/playwright.config.js');
  module.exports = { ...base, testDir: '/Users/tobiasduerschmid/Projects/tobiasduerschmid.github.io/tests',
    use: { ...base.use, launchOptions: { ...(base.use?.launchOptions ?? {}), args: [...(base.use?.launchOptions?.args ?? []), '--mute-audio'] } } };
  ```
  and `PLAYWRIGHT_SERVE_BUILT_SITE=1 JEKYLL_PORT=4483 npx playwright test -c /private/tmp/stargazer-adv/playwright.muted.config.js <spec>`. Never ports 4000, 4393–4395, 4471, 4472, 4481 or 46420. Any manual check uses a Chromium with `--mute-audio`.

## Review focus

Five student-facing failure modes, each pinned by tests:

1. **The student is lost.** There is no obvious next thing to do, a thing is found only by pointing at a picture, or more than about 40 words come before the first action. Pinned by A1 `every place lists its things as buttons in reading order`, A1 `no place says more than 40 words before its first action`, A1 `the exercise stays under 900 words on its right path`, and W5 `a keyboard walk through all five places`.
2. **A setting accepts a wrong value, or refuses a right one without saying why.** Pinned by B2 `the alarm refuses the unmeasurable count, the failure-time count and every limit but 10, with the reason`, and W5 `wrong alarm settings are refused on the panel`.
3. **A number on screen has no measurement behind it.** This covers the timeout dial especially: a too-short timeout must show no invented cost. Pinned by B1 `the longest wait follows the timeout as the Studio simulates it`, B1 `the drill uses the design's own timeout`, B3 `the dial shows only the measured wait and power; the short-timeout cost is called argued`, and B4 `the student's row of the table is their own design`.
4. **A place gives away what the student is about to find.** For example, the breaker panel labels which controller hangs on which rail, or a picture shows the design before the plan. Pinned by B5 `the ledger walks the five places without a gap`, C2 `no picture opens before its concept's beat is done`, and B3 `the breaker panel shows loads, not wiring`.
5. **Exercises 2 to 5 break.** Pinned by A1 `an exercise without places mounts the step views` and by W5, which runs `stargazer-exercise-2` to `-5` and `stargazer-shared` unchanged and green.

---

## 1. The place model (contract item 32)

A **place** is one step of the exercise shown as a location on the ship. It has a backdrop picture, an arrival line, the one objective, the things that can be examined or operated, the panels those things open, its beats in order (each with Kite's lines), and a leave button. The student can leave when the step is done, as `exercise-loop.mjs stepDone` already decides.

An exercise supplies its places as data in `content.places`, five of them, one per step id in order. It supplies its panels as `entry.panels`, an object of mount functions. An exercise without `places` is mounted with the present step views, so exercises 2 to 5 run unchanged until they are rebuilt.

```js
content.places = [{
  id, step, name,                    // 'bridge', 'listen', 'Bridge'; `name` is the rail's label
  backdrop: { scene },               // 'bridge' | 'blackout' | 'core': the opening film's stills (section 7)
  arrival, objective,                // one sentence each, on-screen text
  things: [{ id, label, opens, shownWhen?(products, view) }],   // reading order; `opens` = a talk id, a panel id, 'console', 'instrument' or 'notebook'
  talks?: { [talkId]: { speaker, turns: [turnId] } | { speaker, script: [scriptLine] } },
  beats: [{ id, thing, kite: { todo?, showed? }, concept?, done(products, view) }],   // in order
  leave: { label },
}];
entry.panels = { [panelId]: (container, ctx) => ({ update?(), focus?(), dispose() }) };
```

- `scriptLine = { id, speaker, text, unrecorded, answer: { kind: 'say' | 'choose' | 'write' | 'pick-runs' | 'pick-conditions', … } }` is a crew line that asks the student something. The answer writes the products through `ctx.change`, exactly as the step views do now.
- A beat's `kite.todo` is said while the beat is open. Its `kite.showed` is said once the beat is done. `concept` names the guide concept whose background and picture are offered after `showed`.
- `place-model.mjs stopsFromPlaces(places)` turns the beats into the guide's `stops` (`{ id, step, target: thing, todo, showed, concept, done }`), so Kite's words have one source. Kite's three settings (full, instructions, off) behave as `guide.mjs` defines them.
- **Contract checks** (`exercise-contract.mjs`, `contractProblems`):
  - five places with the step ids in order;
  - unique thing ids within a place, and every `opens` resolvable;
  - an arrival and an objective of one sentence each, Kite's lines of at most two sentences, a leave label;
  - every crew text in a talk script either recorded or `unrecorded: true`.
  - With `places`, the checks of `words.*Intro`, `card.mode` built in, and `design.plan.kind` built in are skipped: the places replace those views.

**Mounting.** `exercise-workspace.mjs` passes `views = content.places ? placeViews(content) : { listen: renderListen, … }`. `placeViews` maps every step id to `renderPlace`. The room keeps its rail (labelled with place names), the toolbar and the leave flow. Continue becomes the place's leave button. While a place is shown, the Now line is replaced by the objective and a "Where are we?" button. That button answers from `guide.mjs problemNow`, or from the Now line when Kite's guide is off.

## 2. Exercise 1's five places

**How words are counted.** Counted: everything on screen on the right path, meaning every character's line, narration, instruction, label, status and feedback a student who decides right reads, and each instrument sentence. Not counted: the handbook, Kite's backgrounds and follow-ups, the pictures' descriptions, and the notebook's pages, which repeat words already shown or hold the student's own. Lines on wrong paths are listed separately, at 30 words or fewer each. "Before acting" means the arrival, the objective and Kite's first line, which are read before the first press.

Recorded lines are marked (R). New lines a character says are marked (new: to record). Narration and labels are on-screen text only. `{…}` is filled from the student's own design or runs.

### 2.1 Bridge (step listen, backdrop `bridge`)

```text
[arrival] The bridge, on reserve air. Mara is on the intercom from engineering.
[objective] Set the life-support alarm so a test can tell when the air is in danger.
[kite todo, beat ask-crew] The alarm needs the crew's numbers. Ask them first.
[things] Captain Minho Ko · Intercom: Mara Chawla · Life-support panel · Notebook
```
Before acting: 37 words.

**Beat ask-crew.** The student sees the bridge still with the things list beside it. They press a person. A talk panel opens with that person's portrait (`assets/voidbound/portraits/<id>.webp`) and their opening line. The student asks by pressing a question button. The reply appears; a recorded reply plays its clip. Every reply with evidence is pinned automatically, and the notebook adds it, so "the notebook writes itself". Done when the `air-need` and `coast` turns are heard.

```text
[captain, R] Twenty-four people are breathing from the reserve. I've shut the cabin doors to keep the pressure up.
[student, R] If one rail fails again, what must still work?
[captain, R] At least one oxygen controller must stay on when either rail fails. One can serve all 24 of us. We can't wait for a manual restart.
[student, R] What went dark during the jump?
[mara, new: to record] Both oxygen controllers stopped when rail A tripped. Rail B stayed live.
[student, R] How long do the fans keep the air moving without a command?
[mara, R] The fans coast for ten ticks after their last command. Then the air stops moving. That's how long a controller has to reach them after a rail fails.
[status, once per new clue] Added to your notebook.
```
Mara's last sentence counts from the failure. That fits her picture of the ship, and the panel will refuse it. `listenScenario` sets `air-need.requires = []`, `coast.requires = ['outage']`, and replaces `outage`'s reply and evidence with the new line, marked `unrecorded`. The `deck`, `drill`, `wiring` and `budget` turns are removed from Dead Air's copy of the scenario. Goals become engineer `[['outage'], ['coast']]` and captain `[['air-need']]`.

**Beat set-alarm.** The panel is described in section 3. The student sets three things: the failure the test causes, what the alarm counts from, and the number of ticks. Then they press Arm. Until `air-need` is heard, the failure row shows its who-knows line instead of settings; until `coast` is heard, the count rows do the same. A refusal names the first wrong row. Each Arm press writes `card.stimulus` and `card.measure` as `{ choice, correct, tries }` with the existing choice ids. A changed row adds one try. A right count with a wrong number is saved as `from-last-command` with `correct: false`.

```text
[panel] Life support · Alarm
[panel row] Test against: Rail A fails · Either rail fails · Primary's program stops
[panel row] Count ticks: Since the fans' last command · Since a rail failed · No count: ring when the air stops
[panel row] Ring after: − 10 ticks +
[panel] Arm the alarm
[status] Armed: either rail, 10 ticks after the fans' last command.
[kite showed] That alarm is a quality attribute scenario: a failure to survive, and a measure a test can fail.
```
Wrong path (status, role=status):
```text
[who knows, failure row] The captain knows what the crew must live through.
[who knows, count rows] Mara knows how long the fans coast.
[refused rail-a] Refused. Rail B can fail too, and a test of rail A alone would pass a design that loses the air when rail B goes.
[refused program-stop] Refused. That was yesterday's drill, and it passed. Last night a power rail failed.
[refused air-moves] Refused. "When the air stops" names nothing to count and no limit, so no test can fail it.
[refused from-failure] Refused. The fans start coasting at their last command, which came before the rail failed. Counted from the failure, the air could stop before the alarm rings.
[refused ticks > 10] Refused. The fans coast 10 ticks. At {n}, the air would stand still for {n − 10} ticks before the alarm rings.
[refused ticks < 10] Refused. The fans still turn until 10 ticks have passed. At {n}, the alarm rings while the air still moves.
```

**Beat name-quality.** Kite asks, and the student presses one of four buttons. Feedback for the wrong choices is the existing `card.quality` feedback with "card" read as "alarm". `concept: 'scenario'` is offered after it (picture P1).

```text
[kite todo, new: to record] Which quality does this alarm protect?
[choices] Availability · Performance · Energy · Testability
[feedback right] Right: the air must keep being commanded when a part fails. That is availability.
[leave] Go to engineering
```

### 2.2 Engineering (step diagnose, backdrop `blackout`)

```text
[arrival] Engineering. Mara has reset rail A's breaker, and the fans turn again.
[objective] Find out what stops the air when rail A trips.
[kite todo, beat bet] Mara has a bet. Take a side, then pull the breaker.
[things] Mara Chawla · Breaker panel · Air instrument · Loop schematic (after the run) · Notebook
```
Before acting: 32 words.

**Beat bet.** The student presses Mara. She opens with her recorded greeting and her bet, and the student takes a side by pressing one of three buttons. This saves `diagnose.prediction`. Its feedback waits for the run, as now.

```text
[mara, R] The spare came on during yesterday's drill. I need to know what was different this time.
[mara, new: to record] I bet that if rail A trips again, the spare takes over.
[choices] You're right: the spare takes over · The fans coast ten ticks, then the air stops · The air stops at once
```

**Beat pull-a.** The breaker panel shows rail A's handle and rail B's handle with a "locked out" tag, plus a lamp row for the loads: primary controller, spare controller, air sensor, fans. The lamps do not say which rail feeds them. The student presses "Pull rail A". The lamps that lose power go dark, and the air instrument plays the run of the design as found on its strip. Its pause control and its table are as built. This saves `diagnose.ranBroken = true` and raises `task-done:run-broken`.

```text
[panel] Pull rail A
[instrument] Rail A fails at tick 10. No controller has power. The fans coast until tick 18, and the air stops from tick 19 until tick 34, after rail A returns at tick 30.
[bet right] Both controllers lose power together. No command reaches the fans, so they coast for ten ticks and stop.
```
Wrong path: the existing prediction feedback, with "the instrument shows" kept.

**Beat loop-part.** The loop schematic appears. It is drawn as a loop with each part labelled by its role. The student presses the part rail A took out. This saves `diagnose.questions['loop-part']` with the existing choice ids.

```text
[kite todo, new: to record] Cabin air runs in a loop. Mark the part rail A took out.
[schematic] Sensor: air sensor · Controller: oxygen controllers · Actuator: fans · Plant: cabin air
[feedback right] Right. Rail A took out the part that decides, so no command reaches the fans: the loop is open.
```
Afterwards `concept: 'process-control'` is offered (P3).

**Beat shared.** Mara asks, and the student answers from four buttons with the existing blocker ids. Afterwards `concept: 'shared-cause'` is offered (P4). The fault-isolation card arrives, as now.

```text
[mara, new: to record] So what took both controllers out?
[choices] They share rail A, so one fault stops both · The spare starts too slowly · The fans coast too briefly · There is only one controller
[feedback right] Right. Redundancy depends on what the copies share, not on how many there are.
[kite showed] What you watched has a name: fault isolation.
[leave] Go to the software bay
```

### 2.3 Software bay (step design, backdrop `core`)

```text
[arrival] The software bay. Kite has the design console up, showing only where each part runs.
[objective] Keep the air moving whichever rail fails.
[kite todo, beat plan] Tell me your plan in one line before anything changes.
[things] Kite · Design console · Controller rack (after the plan) · Air instrument (after the plan) · Notebook
```
Before acting: 33 words.

**Beat plan.** The design console is Architecture Studio in mission mode. It shows only the Deployment view (`console.visibleAtStart`) and stays locked. The student presses Kite and completes the existing two blanks. Pressing "Tell Kite" commits the plan to `design.plans` and raises `plan-committed`, which brings back Run and the result card as the reveal data says. A plan can be revised; the first plan stays on record.

```text
[plan] The second controller runs on: rail A · rail B
[plan] because: the two controllers would no longer share a power rail · that computer has more free capacity · a spare there would take over faster · two controllers are safer than one
[button] Tell Kite
[kite showed, new: to record] Plan noted. The rack and the air instrument are live.
[kite, console reveal run, reworded: silent] Run cuts each rail in turn. The result card says whether the air holds.
```

**Beat plug.** The controller rack is described in section 3. The student moves a controller's plug to the other rail. The change goes to the Studio frame, and the instrument redraws for the cut on its two buttons, "Cut rail A" and "Cut rail B". After the first `studio-run`, the warm spare's row is revealed in the Studio, so a student can also make the move in the console. Done when the design meets the card (task `move-spare`).

```text
[status] Second controller moved to rail {B}.
[instrument] Rail A fails at tick 10. The spare on rail B takes over and commands the fans at tick 16, 6 ticks after the cut and 8 after the last command. The air never stops.
[readout] Longest wait: 8 ticks (limit 10) · Power: 4 W
[kite, console reveal warm spare, reworded: silent] This row is the warm spare. Its host is the rail it runs on.
[kite showed, new: to record] The air holds on either cut. Two copies help only when no single fault reaches both.
```
Afterwards `concept: 'redundancy'` is offered (P5). A plan that gave another reason gets the existing `why` question here.

**Beat readiness.** The student flips the switch between "Warm spare" and "Both decide". This is the `readiness` control, applied to the frame. Done when `controlsChosen` holds `readiness`, as now.

```text
[kite todo, new: to record] Now choose how ready the second controller is kept.
[status] Kept ready as: both decide. Longest wait 2 ticks, power 6 W.
[kite showed, new: to record] Both decide: almost no wait, more power. Warm spare: a wait, less power. Which you keep is your decision.
```

**Beat timeout.** The dial appears with "Warm spare" and is absent with "Both decide". Moving it redraws the longest wait from the Studio run. The values were measured on the current code: timeout 2 gives 6 ticks, 3 and 4 give 8, 5 and 6 give 10, 7 and 8 give 12. Power is 4 W throughout. This beat is not required for Design to be done, but the dial's value is saved in `design.controls.timeout`. The cost of a short timeout is not measured, so the instrument shows nothing for it and Kite says so.

```text
[kite todo, new: to record] The heartbeat timeout is how long the spare waits on a silent primary. Try a few.
[status] Heartbeat timeout {5} ticks. Longest wait {10} ticks, power 4 W.
[kite showed, new: to record] Shorter looks free here, but a late heartbeat would wake the spare while the primary still runs. The simulator never delays a heartbeat, so that cost is argued, not measured.
[leave] Report to the captain
```
Wrong path: at 7 or 8 ticks the status adds "The fans would wait {12} ticks, past their 10." Afterwards `concept: 'heartbeat'` is offered (P6).

### 2.4 Bridge again (step decide, backdrop `bridge`)

```text
[arrival] The bridge. The captain wants it from you before Kite builds it.
[objective] Answer the captain. Your answers become the decision record.
[kite todo] Answer with your own numbers.
[things] Captain Minho Ko · Notebook
```
Before acting: 26 words.

The captain's talk is a script. Each answer writes the record exactly as `step-decide.mjs` does now: `draftRecord`, `recordProblems` and `complete`, which appends the sheet and writes the review. The notebook's table page opens beside the talk at the second question.

```text
[captain, new: to record] Mara says the air holds now. What did you change?
[button] Tell him  →  {decision of the student's option}
[captain, new: to record] Is there another way that holds?
[kite] Here is every design, measured on the same two cuts.
[button] Show him the table
[captain, new: to record] What does your way cost us?
[field label] Your answer, with a number from your row
[number chips] {8 ticks} · {4 W}
[button] Answer
[captain, new: to record] How do you know it works?
[choices] {the runs from runChoices, e.g. Cut rail A on your design}
[captain, new: to record] When would you change your mind?
[checkboxes] {revisit labels the design does not survive}
[button] Answer
[captain, new: to record] Then that's the plan. Kite, build exactly that.
[kite showed] Your answers are a decision record now, in your notebook.
[leave] Go to the drill
```
- The cost field's placeholder is the existing one ("What your design gives up against the other design that meets the card"). Pressing a chip inserts its number at the caret.
- A cost without a number gets the existing `askForNumber` once (wrong path).
- The evidence feedback is the existing `record.evidence`.
- Afterwards `concept: 'trade-off'` is offered (P7), then `concept: 'decision-record'` (P8).

### 2.5 The drill (step guard, backdrop `blackout`)

```text
[arrival] Engineering, an hour later. Kite has built your design, and Mara wants a drill.
[objective] Make sure the ship runs what you decided.
[kite, R] I started the spare on rail A, because that computer has more free capacity. I ran yesterday's drill and the spare took over.
[things] Kite · Notebook · Mara Chawla · Breaker panel · Air instrument
```
Before acting: 46 words. That is over the limit, and only because Kite's recorded line is 22 words. A1's word-limit test allows a recorded line to exceed it and reports the excess. Tobias decides.

**Beat broken-line.** The notebook opens on the record page. Each line has a "Mark" button. This saves `guard.brokenLine`, using the existing prompt and feedback.

```text
[kite todo] Which line of your decision record does Kite's patch break?
[feedback right] Your decision put the copies on different rails so that one fault cannot stop both. The patch puts them back on one rail.
```

**Beat mara-drill.** The student presses "Watch Mara's drill", and Mara runs the `drill` check. It is saved as `{ checkId: 'drill', passed: true }`, which the products allow today.

```text
[mara, new: to record] My drill first: I stop the primary's program.
[button] Watch Mara's drill
[status] Passed. The spare took over.
```

**Beat pull.** The breaker panel is in test mode. Kite asks his recorded question, and the student chooses a check. The weak check passes and the panel replays the stimulus it missed. The right check fails, and "Ask Kite to repair" appears. Kite's recorded correction and the repair line follow. Afterwards `concept: 'as-built'` is offered (P9). The exercise then ends with the existing passage `restored`, whose survey buoy is what we find out about the star.

```text
[kite, R] Which check should I run before we go live?
[panel] Pull rail B · Pull each rail in turn
[status right] Failed on rail A: no controller has power until the rail returns.
[instrument] {replay of the missed cut on Kite's patch}
[button] Ask Kite to repair
[kite, R] You caught a shared power rail. I put the spare back on rail B and cut each rail in turn. A command reached the fans within 6 ticks both times.
[status] Kite's repair passed: with each rail cut in turn, the fans got their next command within 8 ticks of the last one. Kite counts his ticks from the cut.
[leave] Dead Air is done. Continue to the bridge.
```
Wrong path: the existing `weakPassed` and `chooseAnother`. The panel's labels are the existing check labels with "Cut" read as "Pull". "Stop the primary's program" is Mara's drill and is not offered again. A pull of the shared rail alone is not offered, because it is not a check Guard has. Tobias decides (risk 3).

**Word count (right path, rule above, placeholders as written):** Bridge 266, Engineering 259, Software bay 301, Bridge again 142, Drill 215, total 1,183. **That is over 900.** About 200 of those words are recorded lines and about 90 are instrument sentences. B5's word test reports the count and fails above 900. Before B5 closes, the worker cuts in this order:
1. the "Added to your notebook" status, which becomes the polite announcement only;
2. Kite's lines after the plan;
3. the rack status lines, which become announcements only (shown in the instrument's line);
4. the readout labels.

If the count is still over 900, the remainder is listed for Tobias. Recorded words cannot be cut without dropping the line.

## 3. The panels

Every panel is native HTML controls (radio groups in `<fieldset>`, `<button aria-pressed>`, `<input type="range">` with − and + buttons) over a decorative SVG faceplate (`aria-hidden`) in the game palette. Labels sit on what they name, every value shows its unit, and one `role="status"` line says what changed. Tab follows reading order, arrows move within a group or range, Enter or Space presses; a drag on the rack equals choosing the socket. Panels do not print; the notebook does.

| Panel (module) | Shows | Operated by |
|---|---|---|
| Life-support alarm (`panels/life-support-panel.mjs`, pure judge `alarm-setting.mjs`) | A faceplate with three rows (Test against, Count ticks, Ring after) and an Arm key. A readout window shows the armed setting or the refusal. A row whose source is not yet heard shows its who-knows line in place of controls. | Radio groups for the first two rows. A range from 1 to 30 with − and + buttons for ticks, its value shown as "{n} ticks". The Arm button. |
| Breaker panel (`panels/breaker-panel.mjs`) | Two breaker handles, A and B, and a lamp row for primary controller, spare controller, air sensor and fans: lit, or dark with the word "off". No wiring is drawn. In Engineering rail B carries a "locked out" tag. In the drill the panel offers the Guard checks. | `<button>` "Pull rail A". In test mode, one button per offered check. |
| Controller rack (`panels/controller-rack.mjs`) | Two controller units, each with a plug and two sockets (rail A, rail B). A two-position switch: Warm spare or Both decide. The heartbeat timeout dial (shown only with Warm spare), from 2 to 8 ticks, its needle mirroring the value. | One radio group per unit (socket), dragging a plug, a radio switch, and a range with − and + for the dial. |
| Loop schematic (`panels/loop-schematic.mjs`) | The four roles drawn as a loop with arrows. Each part is a button labelled "Role: thing". | Buttons. |
| Notebook (`notebook-view.mjs`) | Pages: Clues (crew quotes and run sentences, in the order met); Alarm (the scenario card); Designs (the quality impact table and the quality sheet rows); Decision record; Concepts (each opened concept's text and picture still). | A `<dialog>` with a page list (buttons) and headings. "Print the notebook" prints all pages in the light palette as the study sheet, with the stills (section 5). |

**How each setting reaches the design.** All Studio-bound settings use the mission handle's `apply` (`exercise-studio.mjs apply(model)`), through `entry.design` builders, and then `assess` as `step-design.mjs` does today.

| Setting | Builder | Why this way |
|---|---|---|
| Rail per controller | `applySimple(design, 'primary' or 'spare', rail)` | In the Studio the spare's host is a field under the tactic's replica row: three steps, and unusable at 375 px. The rack is one press. The Studio field stays available once revealed. |
| Readiness | `applyControl(design, 'readiness', value)` | It is a change of structure (a warm-spare tactic against two authored controllers and a queue) that no single Studio field makes. |
| Heartbeat timeout | new `applyControl(design, 'timeout', ticks)` | It lives in the watchdog type's `watch.timeoutMs`, a type the student must not edit. Only this value is let through recognition. |
| Alarm and breakers | none | These are the card and the checks, not the design. |

## 4. Rule 6 as a design: nothing hidden in a picture

- The backdrop is a CSS background of the place element (`.place[data-scene]`). It is decoration, and the arrival line is its text. Nothing on it can be pressed.
- Every place renders `<nav aria-label="Things here"><ul>` with one `<button>` per thing, in reading order: people, then panels, then instruments, then the notebook. A thing that becomes available is added in place, announced once, and never reorders the others.
- Kite's panel targets things by their ids. "Show me" focuses the thing's button, never a point on the picture.
- Tests: `every place lists its things as buttons in reading order` (A1, data), and in W5 the keyboard walk reaches every thing with Tab alone, with `elementFromPoint` on the backdrop returning no control.

## 5. Concept pictures

**Hosting: one shared stage frame.** The alternative was drawing with the kits directly into the game's page. The frame wins:

- The engine and kits bring global CSS and globals (`Timeline`, `SongKit`, `WallKit`) that would collide with the game's page.
- The frame loads only when a background opens, so the bridge stays light.
- `video-narration-stage.js` already mirrors the host's `dark-mode` class; a still is one `seek`; the page loads `print-light.css`.

**How it is built.** `games/stargazer/concepts.html` has its own `<head>` with `ai-training-opt-out-meta.html`, the narration stage's styles (`song-video-fonts.css`, `song-video-stage.css`, the arch and quality-scenarios kit css, `video-narration-stage.css`, `print-light.css`), `#narration-storyboard` and `#narration-timing` JSON built by Liquid from `_data/stargazer_concepts.yml` (one scene per picture, one cue per step), a stage element mirroring `_includes/video-narration-stage-element.html` (`data-theme="drafting-room" data-dust="off" data-lettering="yield"`), and the unchanged scripts: `js/song-video/timeline.js`, `kit.js`, the wall, UML, arch and quality-scenarios kits, the new choreography `js/video-narration/stargazer-concepts.js` (`SongChoreographies['stargazer-concepts']`, calling only `ArchKit`, `ScenarioKit`, `UMLKit`, `WallKit`), `rounded-surfaces.js`, `scene.js`, `video-narration-marks.js`, `video-narration-stage.js`. `games/stargazer/concepts.json` (layout null) gives the game the same data. `js/voidbound/concept-picture.mjs`, `mountConceptPicture(container, { pictureId, reducedMotion, onDone }) → { play(), pause(), step(±1), replay(), dispose() }`, makes the frame (`aria-hidden`, `inert`), waits for `VideoNarrationStage.ready` and drives `seek` with `requestAnimationFrame` from `start` to `end`. Its controls are Play/Pause, Previous step, Next step and Replay; the description is a `<p>` in the parent named by `aria-describedby`; reduced motion seeks to `settle` once; the place pauses its own animations meanwhile; "Watch the lesson" links to the SE Book.

**Pictures for exercise 1.** The guide worker's concept list was not written yet, so these follow the coordinator's list. B6 renames the ids to the guide's when it lands. All pictures are in the drafting-room blueprint. Each label sits on its object.

| Id | Opens after | Moves, in order (time) | Settled still | Text description | Reuses | Watch the lesson |
|---|---|---|---|---|---|---|
| P1 `scenario` | Alarm armed | The six part stations of the scenario narration draw in, in the order source, stimulus, artifact, environment, response, response measure (0–6 s). Each fills with the alarm's words. A gauge rises with a line at 10 ticks, counted from a "last command" tick (6–10 s). | Six parts filled; gauge at the 10-tick line. | "Six parts of a quality attribute scenario fill in from the alarm you set. A gauge marks the limit: 10 ticks after the fans' last command." | `ScenarioKit.station`, `gauge` | `/SEBook/quality_attributes#specifying-quality-requirements` |
| P2 `views` | Software bay arrival, after the console shows Deployment | Three nodes (Reserve, rail A computer, rail B computer) draw with parts inside (0–4 s). The same parts slide out into a chain: sensor, controller, fans, cabin air, joined by connectors (4–9 s). | Both drawings side by side, named "Deployment view" and "Component-and-connector view". | "The same parts drawn twice: once by where they run, once by who talks to whom." | `UMLKit` nodes and components | `/SEBook/software_architecture#architectural-views` |
| P3 `process-control` | Loop part marked | Loop parts draw. A token circles sensor, controller, fans, cabin air (0–4 s). The controller gets a cross; the token stops at the fans, whose arc slows over ten ticks (4–8 s). | Loop with the controller crossed, an open gap, fans still. | "A process-control loop: the sensor measures, the controller decides, the actuator acts, the cabin air changes. Without the controller the loop is open, and the fans coast to a stop." | `ArchKit.token`, `wire`, `cross` | `/SEBook/architectural_styles/catalog#process-control` |
| P4 `shared-cause` | Shared rail named | One rail line feeds two controller cards (0–3 s). The breaker opens, and both cards turn "down" at the same instant (3–6 s). A tag "one cause" settles on the rail (6–7 s). It does not show a fix. | Two down cards on one open rail. | "Two controllers hang on one rail. When that rail opens, both go down together: one cause reaches both copies." | `ArchKit.card` states | `/SEBook/architectural_tactics#redundancy` |
| P5 `redundancy` | First passing run | Two lanes. Top: two controllers both send a token each cycle. Bottom: one sends, one is idle, tagged "standby" (0–4 s). Each lane's primary is crossed (4–5 s). Top: commands go on. Bottom: a gap, then the spare starts (5–10 s). Tags: "two at work" against "one at work, one idle" (10–11 s). | Both lanes after the takeover, the gap bracketed in the bottom lane. | "Active redundancy: both controllers decide every cycle, so a failure leaves no gap. Passive redundancy: a warm spare waits idle and takes over after a gap." | `ArchKit.token`, `tag`, `card` | `/SEBook/architectural_tactics#active-redundancy` |
| P6 `heartbeat` | Dial moved once | Primary sends a pulse to the watchdog every tick on a ruler (0–3 s). Pulses stop (3 s). The watchdog's counter runs to the timeout (3–7 s), then startup brackets two ticks, and the spare serves (7–10 s). | Ruler with the last pulse, timeout bracket, startup bracket, first command. | "A heartbeat every tick. When the pulses stop, the watchdog waits out the timeout, the spare starts, and only then do the fans get a command." | `ArchKit.stream`, `readout` | `/SEBook/architectural_tactics#heartbeat` |
| P7 `trade-off` | Cost written | A balance draws (0–2 s). Pans: "Availability: 2 ticks" and "Energy: 6 W" for active; then it tips for passive, "8 ticks" against "4 W" (2–7 s). A tag "sensitivity point: the timeout" moves both pans a little (7–9 s). | Balance tipped for passive, both pairs labelled. | "Each design meets the alarm. Active waits less and draws more power; the warm spare waits more and draws less. The timeout moves the wait." | `ArchKit.tradeoff` | `/SEBook/quality_attributes#trade-offs-and-synergies` |
| P8 `decision-record` | Record complete | A record card fills line by line: driver, decision, mechanism, alternative, cost, evidence, reverse if (0–6 s). The "reverse if" line connects to a stamp "both rails fail" (6–8 s). | Full card with the reversal line linked. | "A decision record holds the decision with its reasons, its cost and the evidence. Its last line says what would make you reverse it." | `ScenarioKit.card` rows | `/SEBook/software_architecture#definitions-of-software-architecture` |
| P9 `as-built` | Repair passed | Two deployment drawings: "as decided" and "as built" (0–3 s). The as-built spare slides onto rail A and is marked "changed" (3–5 s). A check cuts rail A then rail B on both drawings; as-built goes down on rail A (5–9 s). | Both drawings, the changed mark, the failed cut. | "The design you decided and the software Kite built differ in one placement. Only a check that cuts each rail shows the difference." | `UMLKit`, `ArchKit.card` states | `/SEBook/software_architecture#the-dichotomy-of-architecture` |

**Rules as tests** (C2 in Node, C3 in the browser): starts only when opened; play, pause, step and replay by keyboard; nothing else animates meanwhile; reduced motion gives one settled still and no frame loop; each label intersects its object at the settle time; no description or Kite sentence inside the frame; both themes pass contrast; every picture has a description; the notebook prints the still; no picture before its "opens after" beat.

**Print.** The notebook's Concepts page holds, for each opened concept, an `<iframe src="/games/stargazer/concepts.html?still=<id>">`. The `still` parameter poses the settle time and forces the light palette. It sits beside the text description. This is risk 2.

## File map

All under `js/voidbound/` unless shown; each task below names its files and what they produce.

- **Group A (place engine):** `place-model.mjs`, `place-view.mjs`, `place-talk.mjs`, `notebook.mjs`, `notebook-view.mjs`, `quality-table-view.mjs` (`tableElement` moved from `step-decide.mjs`), `exercise-contract.mjs` (item 32), `css/voidbound-place.css`, `css/voidbound-notebook.css`, `scripts/tests/stargazer-places.test.js`, `tests/stargazer-places.spec.js`.
- **Group B (Dead Air):** `exercises/dead-air-places.mjs` (new), `exercises/dead-air.mjs`, `exercises/dead-air-design.mjs`, `exercises/dead-air-entry.mjs`, `exercises/dead-air-ledger.mjs`, `exercises/dead-air-guide.mjs` (after the guide worker), `measure.mjs`, `quality-table.mjs`, `alarm-setting.mjs`, `panels/life-support-panel.mjs`, `panels/breaker-panel.mjs`, `panels/controller-rack.mjs`, `panels/loop-schematic.mjs`, `css/voidbound-panels.css`, additions to `scripts/tests/stargazer-logic.test.js`, `stargazer-content.test.js`, `stargazer-ledger.test.js`.
- **Group C (pictures):** `_data/stargazer_concepts.yml`, `games/stargazer/concepts.html`, `games/stargazer/concepts.json`, `js/video-narration/stargazer-concepts.js`, `concept-picture.mjs`, `css/voidbound-concepts.css`, `scripts/tests/stargazer-concepts.test.js`, `tests/stargazer-concepts.spec.js`.
- **Wiring (W):** `exercise-workspace.mjs`, `exercise-room.mjs`, `exercise-flow.mjs`, `design-session.mjs` (new), `step-listen.mjs`, `step-design.mjs`, `step-decide.mjs`, `exercise-kinds.mjs`, `games/stargazer/index.html`, `scripts/tests/voidbound-recordings.test.js`, `tests/helpers/stargazer.js`, `tests/stargazer-adventure-1.spec.js` (replaces `stargazer-exercise-1.spec.js`), `tests/stargazer-exercise-1-studio.spec.js`, `cookies.html`, `docs/stargazer-exercises.md`, `docs/stargazer-exercise-1-walk.md`.

## Parallel groups

- **Group A** owns its files above and `step-decide.mjs` (the `tableElement` import only): A1 to A4.
- **Group B** owns its files: B1 to B6. It codes against section 1's shapes; panels take the room's `ctx`.
- **Group C** owns its files: C1 to C3.
- **Sequential wiring** after all three: W1 to W5.

---

## A1. The place model and contract item 32

**Files:** `place-model.mjs`, `exercise-contract.mjs`, `scripts/tests/stargazer-places.test.js`.

**Produces:**
- `placeOf(content, stepId) → place | null`
- `thingsAt(place, products, view) → [{ id, label, opens }]` (shown, in order)
- `openBeat(place, products, view) → beat | null`
- `stopsFromPlaces(places) → guide stops`
- `beforeActionWords(place, firstKite) → number`
- `placeWords(content, src, { recorded }) → { byPlace: { [id]: n }, total, recordedOver: [{ place, words }] }`. It counts the right-path texts listed by `rightPath(content, src)`, which walks the beats in order with `src`, the ledger's sources.
- `placeProblems(content, entry) → string[]`, wired into `contractProblems`.

**Steps:**
- [ ] Failing tests:
```js
test('an exercise without places mounts the step views', () => { for (const e of [newInstrument, keepWatching, lastLight, buildersMachine]) assert.equal(e.content.places, undefined); assert.deepEqual(placeProblems(newInstrument.content, newInstrument), []); });
test('places follow the five steps and every thing opens something', () => { assert.deepEqual(placeProblems(fixture, fixtureEntry), []); const broken = structuredClone(fixture); broken.places[1].things[0].opens = 'nowhere'; assert.match(placeProblems(broken, fixtureEntry).join(), /nowhere/); });
test('every place lists its things as buttons in reading order', () => { for (const place of deadAir.places) assert.deepEqual(place.things.map(t => kindOrder(t)), [...place.things.map(t => kindOrder(t))].sort((a, b) => a - b)); });
test('no place says more than 40 words before its first action', () => { for (const place of deadAir.places) { const n = beforeActionWords(place, openBeat(place, empty, emptyView).kite.todo); assert.ok(n <= 40 || recordedOpening(place), place.id + ': ' + n); } });
test('the exercise stays under 900 words on its right path', () => { const { total, byPlace } = placeWords(deadAir, ledger.sources()); assert.ok(total < 900, JSON.stringify(byPlace)); });
test('beats become guide stops with one source of words', () => { const stops = stopsFromPlaces(deadAir.places); assert.equal(stops.length, deadAir.places.flatMap(p => p.beats).length); assert.equal(stops[0].target, deadAir.places[0].beats[0].thing); });
```
The fixture is a five-place toy exercise in the test file. The Dead Air tests turn on after B5; until then they are `test.todo`.
- [ ] Run them failing, implement, run them green. Run `stargazer-shared.test.js`: the contract on exercises 2 to 5 is unchanged.

## A2. The place view and talks

**Files:** `place-view.mjs`, `place-talk.mjs`, `css/voidbound-place.css`.

**Produces:**
- `renderPlace(container, ctx) → { update(), missing(), dispose() }`. It reads `placeOf(ctx.exercise, ctx.stepId)` and mounts the backdrop (`<div class="place" data-scene>`), `<p class="place-arrival">`, `<p class="place-objective">` with a "Where are we?" button (popover), the things `<nav>`, a `<section class="place-panel" aria-live="off">` for the opened thing, the Kite slot (`guide-view.mjs` when `content.guide` exists, otherwise `kite-reveal.mjs`'s channel), and the leave button.
- `missing()` points to the open beat's thing.
- `mountTalk(container, { session, speaker, turnIds, autoPin, onHeard, recorded })`. It shows the portrait still and the opening line. Questions are buttons; a reply plays its clip (`cueVoice`) when recorded. `autoPin` calls `session.pin(id)` for a turn with `evidence`. It announces "Added to your notebook" once per new pin.
- `mountScriptedTalk(container, { lines, ctx })` renders one line at a time with its answer control. The answer kinds are `say`, `choose`, `write`, `pick-runs` and `pick-conditions`, and they reuse `choiceQuestion` and the record functions.

**Layout:** from 761 px the backdrop fills the top two fifths (a 16:9 crop per scene, `image-set()` of `<scene>.webp` and `retina/<scene>.webp` in CSS) with things, panel and Kite in two columns below; up to 760 px (375 px included) it is a 30vh banner, everything stacks in reading order, and the Studio frame sits behind "Open the design console".

**Steps:**
- [ ] Failing browser test in `tests/stargazer-places.spec.js`, using a scratch page that mounts the fixture exercise (W5 runs the real one):
  - things are buttons in order;
  - the leave button says what is missing while the step is open;
  - the talk pins evidence on hearing it;
  - the backdrop has no focusable child;
  - axe passes in both themes at 1366 and 375 px.
- [ ] Implement until green.

## A3. The notebook

**Files:** `notebook.mjs`, `notebook-view.mjs`, `quality-table-view.mjs`, `step-decide.mjs` (import only), `css/voidbound-notebook.css`.

**Produces:** `notebookPages(content, entry, products, view, voyage) → [{ id: 'clues'|'alarm'|'designs'|'record'|'concepts', title, items }]`.
- Clues are heard evidence in `session.history` order, then each run's sentence in the order run.
- The alarm page is the card as `withReview`'s `cardScenario` would write it, with the student's choices.
- Designs holds `qualityTable` and `sheetRows`.
- Record holds `recordLines`.
- Concepts holds `voyage.guide.opened` with each concept's text and picture id.

The view is a `<dialog aria-labelledby>` with page buttons, the pages, and "Print the notebook". Print shows every page and the stills, light, with no dialog chrome. It uses `css/voidbound-notebook.css` `@media print` and `print-light.css` last.

**Steps:**
- [ ] Failing unit tests:
```js
test('the notebook writes itself in the order met', () => { const pages = notebookPages(deadAir, entry, products, viewHeard(['air-need', 'outage', 'coast']), voyage); assert.deepEqual(pages[0].items.map(i => i.from), ['air-need', 'outage', 'coast']); });
test('the record page is the record', () => { assert.deepEqual(pageOf('record').items, recordLines(products.decide.record, deadAir)); });
```
- [ ] Failing browser test: the print emulation of the notebook has no dark background, and every text passes AA on white (`print-helpers paletteOf`, `contrast`).
- [ ] Implement until green. `stargazer-exercise-2` to `-5` Decide tests stay green after `tableElement` moves.

## A4. Room in place mode

**Files:** `place-view.mjs` only. The room's own change is W1.

**Produces:** `placeViews(content) → { [stepId]: renderPlace }` for W1, with a unit test that it covers the five step ids.

## B1. Timeout as a measured setting

**Files:** `exercises/dead-air-design.mjs`, `measure.mjs`, `exercises/dead-air-entry.mjs`, tests in `stargazer-logic.test.js`.

**Produces:**
- `TIMEOUT_RANGE = { min: 2, max: 8 }`
- `timeoutOf(design) → ticks`
- `withTimeout(design, ticks) → design`, which sets `watch.timeoutMs` on the watchdog type.
- `recognise` compares types with the watchdog's `timeoutMs` normalised when it lies in range. Out of range, the fixed-part sentence is "Dead Air keeps the heartbeat timeout between 2 and 8 ticks."
- `yesterdaysDrill` uses `timeoutOf(design)`.
- `entry.design.controlValues` returns `{ readiness, timeout }`, and `applyControl(design, 'timeout', n)` is `withTimeout`.
- `kitePatch` and `guardedDesigns` keep the timeout.

**Steps:**
- [ ] Failing tests:
```js
test('the longest wait follows the timeout as the Studio simulates it', () => { const want = { 2: 6, 3: 8, 4: 8, 5: 10, 6: 10, 7: 12, 8: 12 }; for (const [t, wait] of Object.entries(want)) { const d = withTimeout(passive(), +t); assert.equal(recognise(d).optionId, 'passive-redundancy'); assert.equal(measure(d, { stimulusId: 'rail-a' }).longestSilenceTicks, wait); assert.equal(measure(d, { stimulusId: 'rail-a' }).controllerPowerW, 4); } });
test('the drill uses the design\'s own timeout', () => { assert.ok(yesterdaysDrill(withTimeout(passive(), 2)).resumeTick < yesterdaysDrill(withTimeout(passive(), 8)).resumeTick); });
test('a timeout outside the dial is a fixed part', () => { assert.match(recognise(withTimeout(passive(), 12)).fixedPart, /between 2 and 8/); });
test('at the default timeout every measurement is as before', () => { assert.deepEqual(measureAll(passive()), snapshotFromMaster); });
```
`snapshotFromMaster` is recorded in the test from the current code before the change.
- [ ] Implement until green.

## B2. The alarm judge

**Files:** `alarm-setting.mjs`, tests in `stargazer-content.test.js`.

**Produces:** `judgeAlarm({ test, count, ticks }, card, previous) → { stimulus: answer, measure: answer, refusal: text | null, armed: text | null }`.
- `test` maps to the card's stimulus choice ids. `count` is `'last-command' | 'failure' | 'none'`, which map to `from-last-command`, `from-failure` and `air-moves`.
- The answers have the products' shape. `tries` counts only a row whose setting changed since `previous`.
- The texts are section 2.1's, held in `deadAir.places[0].panelText`.

**Steps:**
- [ ] Failing test `the alarm refuses the unmeasurable count, the failure-time count and every limit but 10, with the reason`:
  - `none` gives `measure.choice === 'air-moves'` with the refusal text;
  - `failure` gives `from-failure`;
  - `last-command` with ticks 9 or 11 gives `correct: false` and a refusal naming 9 or 11;
  - ticks 10 gives `correct: true` and `armed`;
  - test `rail-a` gives `stimulus.correct === false`.
  - Also `a right row keeps its first try`.
- [ ] Implement until green.

## B3. The panels

**Files:** `panels/life-support-panel.mjs`, `panels/breaker-panel.mjs`, `panels/controller-rack.mjs`, `panels/loop-schematic.mjs`, `css/voidbound-panels.css`, `exercises/dead-air-entry.mjs` (`panels`). **Skills:** asset-creator for the faceplates.

**Produces:** each `(container, ctx) → { update(), focus(), dispose() }`.
- The life-support panel calls `judgeAlarm` and `ctx.change`.
- The breaker panel takes `mode: 'diagnose' | 'guard'`. In diagnose it sets `ranBroken` and mounts `entry.instrument`. In guard it runs `step-guard.mjs runCheck` for `drill`, `other-rail` and `each-rail`, and keeps `products.guard.checks` as built.
- The rack applies through `ctx.applyDesign(model)`, which W1 wires to the Studio's `apply` and to `assess`, factored out of `step-design.mjs` (see W3).
- The schematic answers `loop-part`.

**Steps:**
- [ ] Failing browser tests on the fixture page: `the alarm panel is operable by keyboard and says what changed`; `the breaker panel shows loads, not wiring` (no rail named beside a controller); `the dial shows only the measured wait and power; the short-timeout cost is called argued` (at 2 ticks: 6 ticks and 4 W, no other number); `the dial has a keyboard equivalent and a visible unit`; `the rack works at 375 px`; axe and contrast in both themes; panels hidden in print.
- [ ] Implement until green.

## B4. The student's own row

**Files:** `quality-table.mjs`, tests in `stargazer-logic.test.js`.

**Produces:** in `qualityTable(entry, studentOptionId, products)`, the row marked `isYours` is measured on `products.design.model` when `entry.design.recognise(model).optionId === studentOptionId`, and on `option.build(startingDesign())` otherwise.

**Steps:**
- [ ] Failing test `the student's row of the table is their own design`: with timeout 2 the passive row reads 6 ticks; the active row still reads 2 ticks.
- [ ] Failing test `exercises 2 to 5 tables are unchanged`, a snapshot from their `finished…` products.
- [ ] Implement until green.

## B5. Dead Air's places, scenario and ledger

**Files:** `exercises/dead-air-places.mjs`, `exercises/dead-air.mjs`, `exercises/dead-air-ledger.mjs`, tests in `stargazer-content.test.js` and `stargazer-ledger.test.js`.

**Produces:**
- `places`, with every text of section 2 written exactly. Characters' new lines carry `unrecorded: true`.
- `listenScenario`: the turn changes of 2.1.
- The ledger rewritten with moments in place order, `where: '<place>:<beat>'`. Vocabulary gains `alarm` (bridge), `heartbeat timeout` (software bay, dial beat), `decision record` (bridge again) and `drill` (opening). `recordedBreaks` keeps only recorded lines still shown that break a rule; the three listed today are no longer shown.

**Steps:**
- [ ] Failing tests:
  - A1's Dead Air tests turned on;
  - `the ledger walks the five places without a gap` (`walkProblems` returns `[]`);
  - `no recorded break is shown`;
  - `every place text is walked` (`unwalkedTexts` returns `[]`);
  - `a student who answers right completes each step` (products after each place's right path make `stepDone` true).
- [ ] Implement. If the word test fails, cut in the order of section 2 and list what remains for Tobias.

## B6. Dead Air's guide on places (after the guide worker reports done)

**Files:** `exercises/dead-air-guide.mjs`.

**Produces:** `stops: stopsFromPlaces(deadAir.places)`. The guide worker's `concepts` and `followUps` are kept. Each concept gets `picture` (C's ids). Concept ids are renamed to the guide's own where they differ, in both C's YAML and the places' `concept` fields.

**Steps:**
- [ ] Failing test `every place beat with a concept names a guide concept with a picture`, plus `guideProblems` green.
- [ ] Implement until green.

## C1. Picture data and stage page

**Files:** `_data/stargazer_concepts.yml`, `games/stargazer/concepts.html`, `games/stargazer/concepts.json`, `scripts/tests/stargazer-concepts.test.js`.

**Produces:** YAML `pictures: [{ id, title, start, end, settle, steps: [{ at, text }], description, reuses, watch: { href, label }, opensAfter }]`. Times run on one track, 2 s apart. The stage page is as section 5 describes.

**Steps:**
- [ ] Failing Node test (reads the YAML with `js-yaml` from `node_modules`):
  - durations between 5 and 12 s;
  - settle inside the picture;
  - a description of one to three sentences;
  - the watch href points to an existing SE Book file and heading (it reads the Markdown and slugifies its headings);
  - ids are unique.
- [ ] Implement until green.

## C2. Choreography

**Files:** `js/video-narration/stargazer-concepts.js`, `css/voidbound-concepts.css`.

**Produces:** `SongChoreographies['stargazer-concepts']`, drawing P1 to P9 as the table says, only through `ArchKit`, `ScenarioKit`, `UMLKit` and `WallKit`. Each picture is drawn only inside its `[start, end]`.

**Steps:**
- [ ] Failing browser test against `concepts.html` on the scratch build:
  - at each settle, each label's box intersects its named object;
  - nothing from another picture is visible;
  - no description sentence appears in the frame's text;
  - the frame has no focusable element;
  - contrast passes with the host light and dark.
- [ ] Failing test that `stargazer-concepts.js` defines no function the kits already export: grep for `function card(`, `function token(` and the like.
- [ ] Implement until green.

## C3. Host in Kite's panel

**Files:** `js/voidbound/concept-picture.mjs`, tests in `tests/stargazer-concepts.spec.js`.

**Produces:** section 5's `mountConceptPicture`.

**Steps:**
- [ ] Failing browser tests:
  - `starts only when opened`;
  - `play, pause, step and replay by keyboard`;
  - `reduced motion shows one still and runs no frame loop` (count `requestAnimationFrame` calls through `page.addInitScript`);
  - `the description is in the parent and named by the region`;
  - `a still prints light`.
- [ ] Implement until green.

## W1. Wiring the room

**Files:** `exercise-workspace.mjs`, `exercise-room.mjs`, `exercise-flow.mjs`, `games/stargazer/index.html`.

- `views = content.places ? placeViews(content) : …`.
- The room in place mode: the rail labels come from `place.name`; Continue is hidden and the place's leave button calls the same handler; the Now line gives way to the objective.
- `services.applyDesign(model)`, `services.notebook`, and `services.picture(conceptId)`.
- The Studio frame mounts in the software bay's console thing with `studioMission`, as Design does now.
- Stylesheets added: `voidbound-place.css`, `voidbound-panels.css`, `voidbound-notebook.css`, `voidbound-concepts.css`, then `print-light.css` last.
- **Test first:** `tests/stargazer-adventure-1.spec.js` `arriving on the bridge shows the things and the objective`.

## W2. Guide and pictures in Kite's panel

**Files:** `exercise-workspace.mjs`.

`guide-view.mjs` is mounted in the place's Kite slot. A concept's "Tell me more" mounts `concept-picture.mjs` when the concept has a `picture`; `opensAfter` is enforced by the guide's own unlocking. **Test first:** `the guide's three settings`. Full shows todo, showed and an offered background with its picture. Instructions shows todo only. Off shows the objective and "Where are we?" only, and the student can still finish.

## W3. Deletions from the step views

**Files:** `step-listen.mjs`, `step-design.mjs`, `design-session.mjs` (new), `exercise-kinds.mjs`, `exercise-contract.mjs`, `exercises/dead-air.mjs`, the `notes: []` lines of exercises 2, 3 and 5.

**Deleted once Dead Air runs on places:**
- `step-listen.mjs`: `renderChosenCard`, `quotesById` and the `'choose-measure'` mode (`BUILT_IN_CARD_MODES = []`).
- `step-design.mjs`: `blanksPlan` and the `'blanks'` kind (`BUILT_IN_PLAN_KINDS = []`), and `design.notes` (its only text was `railBNote`). `assess`, `useDesign` and the restore move to `design-session.mjs` (`createDesignSession({ entry, ctx, studio }) → { assess, use, lastRecognised, fixedPart }`), used by the design step and the rack alike.
- Dead Air's `words` (`listenIntro`, `diagnoseIntro`, `designIntro`, `decideIntro`, `studioGuide`, `railBNote`, `stimulusGroupLabel`) and the card's `ask` texts. The contract stops asking for them when `places` exist.

**Exercises 2 to 5 keep:** `renderListen` with the preface and `entry.views.card`; `renderDiagnose`, `renderDecide` and `renderGuard` whole; `renderDesign` with plans of a view's kind, tasks, controls, simple controls, the help ladder, `why`, payoff, the instrument and fixed-part note, `studioGuide`; the "Crew interviews" frame; the step rail.

**Test first:** `stargazer-shared.test.js`, `stargazer-exercise-2` to `-5` and `contractProblems` for all five stay green.

## W4. Recordings, storage, helpers, docs

- `voidbound-recordings.test.js`:
  - `silent` for every `unrecorded` line in `places` (clip ids `place-dead-air-<place>-<beat>-<n>`);
  - the reworded console reveals;
  - remove expectations for the cut turns `deck`, `drill`, `wiring`, `budget` and the old `outage` reply from Dead Air's wrapper, not from the crew's file.
- `cookies.html`: the `stargazer-voyage` row says it also keeps the heartbeat timeout the student set. (Skill: cookie-storage-tracker. `/settings/` needs no change.)
- `tests/helpers/stargazer.js`:
  - `completeDeadAir` rewritten for places by keyboard;
  - `pinFourQuotes` removed;
  - `finishedDeadAirVoyage` unchanged, since the products are unchanged.
- `docs/stargazer-exercises.md` "Exercise 1": a paragraph on the five places and the dial.

## W5. Browser tests and the walk

`tests/stargazer-adventure-1.spec.js` replaces `stargazer-exercise-1.spec.js`; `stargazer-exercise-1-studio.spec.js` moves to the software bay. All muted.

- [ ] `a keyboard walk through all five places making every decision` (Tab and Enter only; `elementFromPoint` on the backdrop finds no control; ship log and debrief as before).
- [ ] `wrong alarm settings are refused on the panel` (no count, from failure, 9, 11, rail A only, program stop: each with its reason, Listen stays open).
- [ ] `a lost bet` (the existing feedback after the run).
- [ ] `a wrong plan revised` (rail A with "more free capacity", the failing instrument, revise, the first plan kept in notebook and debrief).
- [ ] `the weak drill passes and the right breaker catches the patch` (Mara's drill, "Pull rail B" with the replay, "Pull each rail in turn" fails, the repair).
- [ ] `the dial redraws the longest wait` (2 gives 6, 7 gives 12 with the over-limit status).
- [ ] `reduced motion`, `375 px wide` (no horizontal scroll), `print of the notebook` (light, AA, stills), `the guide's three settings`, axe at every place in both themes, and exercises 2 to 5's specs unchanged.
- [ ] The reader's walk: play once knowing only the ledger, rewrite `docs/stargazer-exercise-1-walk.md` as a table per place (line, what I think, what I expect, change), and change every line where they differ.

## Self-check

- Section 24's ten rules map to sections 1 and 2 (places, act then name, open decisions, word limits, one objective), section 4 (no hunting), Engineering's bet, A3's notebook and the `restored` passage. There is no real timer. The 40-word rule has one recorded excess and the 900-word rule is over (risk 1).
- The owner's settings (alarm, rail plug, readiness, timeout dial, breaker) are all set on panels, none multiple choice. Each has a keyboard equivalent, a value with its unit and a status line. The dial shows only measured numbers.
- The pictures: hosting decided, nine specified, rules as tests, no kit code copied.
- Products, measures and checks are unchanged, apart from `design.controls.timeout` and the drill and the table reading the design's own timeout. No Studio, face or picture file is edited. No commit step.

## 7. Pictures reused and requests for the artist

**Reused, read only:**
- `assets/voidbound/bridge.webp` and `retina/bridge.webp` for the bridge and the bridge again;
- `blackout.webp` and its retina version for engineering and the drill (Mara at her console);
- `core.webp` and its retina version for the software bay;
- `portraits/captain.webp` and `engineer.webp` in the talks.

**Requests for exercises 2 to 5 (not planned here):** (1) the science lab, Sophia's bench with the instrument rack and a data wall; (2) the communications bay, antenna console and signal display; (3) the docking bay control station, without crew; (4) the Builders' machine, an alien control hall with one approachable console; (5) the galley, if a later check-in uses its cooling. Each: `<scene>.webp` at 1672×941 plus retina, no baked-in text, the subject off the centre third, room for an overlaid panel.

## 8. Recorded lines: survive, cut, to record

**Survive unchanged:**
- the captain's opening ("Twenty-four people are breathing…") and `air-need`;
- Mara's opening ("The spare came on during yesterday's drill…") and `coast`;
- the student's questions for `air-need`, `outage` and `coast`;
- Kite's Guard patch, check question and correction;
- the mission bridge line;
- the `restored` passage.

**Cut from Dead Air** (the recordings stay on disk, unused): the `outage` reply; `deck`, `drill`, `wiring` and `budget` with their questions.

**To record** (new, 14 sentences in 13 lines):
1. Mara: "Both oxygen controllers stopped when rail A tripped. Rail B stayed live."
2. Kite: "Which quality does this alarm protect?"
3. Mara: "I bet that if rail A trips again, the spare takes over."
4. Kite: "Cabin air runs in a loop. Mark the part rail A took out."
5. Mara: "So what took both controllers out?"
6. Kite: "Plan noted. The rack and the air instrument are live."
7. Kite: "The air holds on either cut. Two copies help only when no single fault reaches both."
8. Kite: "Now choose how ready the second controller is kept."
9. Kite: "Both decide: almost no wait, more power. Warm spare: a wait, less power. Which you keep is your decision."
10. Kite: "The heartbeat timeout is how long the spare waits on a silent primary. Try a few."
11. Kite: "Shorter looks free here, but a late heartbeat would wake the spare while the primary still runs. The simulator never delays a heartbeat, so that cost is argued, not measured."
12. The captain: "Mara says the air holds now. What did you change?" / "Is there another way that holds?" / "What does your way cost us?" / "How do you know it works?" / "When would you change your mind?" / "Then that's the plan. Kite, build exactly that."
13. Mara: "My drill first: I stop the primary's program."

Kite's short instructions in section 2 marked without (new: to record) are silent guide text; the two reworded console reveals stay silent, as reveals are today.

## Risks

1. **The 900-word limit.** The right path counts about 1,100 words, a fifth of it recorded. B5 cuts silent text first; the rest needs Tobias: shorter recorded lines, or a limit that excludes recorded speech.
2. **Pictures in print.** A printed still is a posed frame of the stage page. If Chromium does not print same-origin iframes reliably, C3's print test fails, and the fallback is the description alone. In that case, a static SVG export of each still is a later task.
3. **The drill's choices.** Guard keeps its three built checks, so the student cannot pull only the shared rail, which Kite's patch line names. If Tobias wants that handle, it is a new check, rail-specific, which changes what is checked.

---

## Decisions after review (2026-12-21). These override the text above.

Made by the coordinating session after reading every line of section 2 as a student. Tobias has not seen them yet and may reverse any of them, so keep each one easy to change (text in data, the new check behind one id).

**D1. How words are counted.** Lines a character speaks, recorded or to record, are dialogue and are counted apart from text to read. The limits are: at most 900 words of silent text on the right path (arrivals, objectives, Kite's silent instructions, labels, statuses, feedback, instrument sentences); at most 400 spoken words, no spoken line over 30 words except a line already recorded; before the first press in a place, at most 40 words of silent text and at most one spoken line. The word test reports all three numbers. Cuts 1 and 3 of section 2 are still made (those statuses become announcements only), because they remove clutter.

**D2. Mara must not hand over the diagnosis on the bridge.** "Both oxygen controllers stopped when rail A tripped" tells the student what Engineering exists to find out, and it turns the bet into a look-up. Replace:
- the reply to "What went dark during the jump?" with: **"The air stopped moving during the jump. Rail A had tripped. Rail B stayed live the whole time."** (to record)
- her bet with: **"I bet it was the jump. Trip rail A again and the spare takes over."** (to record). It follows her recorded opening ("The spare came on during yesterday's drill. I need to know what was different this time."), and it is a wrong idea that fits what she can see.
- the bet's choices with: "You're right: the spare takes over" · "It happens again: the fans coast, then the air stops" · "The air stops at once".
- Until the breaker is pulled, no line, label or lamp caption says that both controllers lost power or that they share anything. The lamps going dark is where the student learns it. The ledger test gets a case for this.

**D3. An alarm set below 10 ticks is a false alarm, not a forbidden number.** Its message: "Too early. At {n} ticks the fans still turn, so the alarm would ring while the air is moving, and a test would fail designs that keep the air moving." Above 10 stays as written. Both keep the panel unarmed.

**D4. The drill's breaker panel has both handles.** The student was promised "you choose which breaker to pull". In test mode the panel offers three drills: "Pull rail A", "Pull rail B", "Pull each rail in turn". This adds one Guard check for Dead Air, id `cut-a`:
- on Kite's patch it fails, so it catches the patch, and "Ask Kite to repair" appears as for the full drill;
- its status: "Failed on rail A: no controller has power until the rail returns. This pull found Kite's patch. The alarm says either rail, so the repair is checked on each.";
- it is saved as `{ checkId: 'cut-a', passed: false, narrow: true }`, the review says the patch was caught with a drill narrower than the scenario, and the rubric gives it the same credit as today's right check minus nothing: the narrowness is feedback, not a penalty;
- "Pull rail B" is today's weak check, unchanged; "Pull each rail in turn" is today's right check, unchanged. Kite's recorded correction ("…cut each rail in turn…") follows either catch.

**D5. Every "Watch the lesson" target must exist.** C1 adds a test that each link's page and anchor exist in the built site; a picture whose anchor is missing links to the page's nearest existing heading, and the report lists it. Do not rename or add headings in the SE Book for this.

**D6. Pictures in print.** If the stage frame does not print reliably, the notebook prints the description alone. That fallback is accepted; say which one shipped.

**D7. Order of work while Kite's guide is still being built.** Another worker is finishing Kite's guide and is editing `guide-*.mjs`, `exercise-workspace.mjs`, `exercise-flow.mjs`, `game.mjs`, `console.mjs`, `exercise-studio.mjs`, `exercise-contract.mjs`, `handbook-cards.mjs`, `exercises/dead-air*.mjs` and the ledger. Until the coordinator says it has finished:
- Group A writes its new files and tests first and leaves `exercise-contract.mjs` (item 32) and the `step-decide.mjs` import for last, checking the file's modification time before each write.
- Group B does B1 to B4 in new files where the plan allows, and does not write `exercises/dead-air*.mjs`, the ledger, `measure.mjs` or `quality-table.mjs` if they changed in the last 10 minutes. B5 and B6 wait for the coordinator's message.
- Group C does C1 and C2. C3 waits for the coordinator's message with the interface of Kite's panel.

**D8. The one-line plan stays as two short choice lists** said to Kite. It is a commitment before acting, not a setting.

**D9. Additions to section 1's place shape, so the word count of D1 can be made (proposed by Group A, accepted).** All optional; a place that uses none of them is valid.
- `beat.kite.todo` and `beat.kite.showed` are each a string (silent guide text) or `{ text, recorded: true }` / `{ text, unrecorded: true }` (Kite speaks it).
- `place.greeting?: { speaker, text, recorded | unrecorded }`: one spoken line shown after the objective on arrival (the drill's recorded Kite line).
- `beat.shows?(src) → [line]`: the right-path texts the beat's panel or instrument shows (statuses, right feedback, instrument sentences, choice labels). A line is a string (silent) or `{ text, speaker, recorded | unrecorded }` (spoken).
- `rightPath(content, src)` walks arrival, objective, greeting, thing labels, then per beat `kite.todo`, its talk, `shows(src)` and `kite.showed`, then the leave label; every item is `{ place, beat, text, spoken, recorded }`.
- `placeWords(content, src) → { byPlace, total, spoken: { byPlace, total }, longSpoken: [...], before: { [placeId]: { silent, spokenLines } } }`.
- **One source for each text.** A panel or instrument must draw the very strings that `shows` returns: the texts live in one table in the exercise's data, the panel renders from it, and `shows` reads it. No sentence is typed twice. A test in Group B fails if a panel shows a right-path text that `shows` does not list.
