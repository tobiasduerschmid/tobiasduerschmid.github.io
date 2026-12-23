# Authoring a stakeholder interview

An interview is a setting, a cast, and a graph of authored exchanges. A student can start with any person. Asking a question reveals that person's reply and makes its evidence available throughout the interview. A reply can open a lead with another person. Following that lead brings the question into focus and lets the student decide whether to ask it.

## Add a setting

Copy [the concert scenario](../_data/stakeholder_interviews/concert-cues.yml) into `_data/stakeholder_interviews/<id>.yml`. Use the same lowercase, hyphenated ID in the filename and the document. Jekyll publishes the interview at `/SEBook/interviews/<id>/` and lists it in the [interview catalog](../SEBook/interviews/index.html). All of the dialogue, lead wording, prerequisites, notebook criteria and handoff destination live in that file.

The [Earth–Mars scenario](../_data/stakeholder_interviews/mars-friends.yml) shows how to ground user stories and measurable quality attribute scenarios in three partial accounts of one incident. Each person has needs of their own, including the steward of the relay, whose mail the learner never reads. Its notebook leads into a [design challenge](../SEBook/interviews/mars-friends/design.md). A stakeholder can have an optional `portrait` such as `/assets/stakeholder-interviews/cast/jules.webp`. The cast shows this local image beside the selectable name and role after the opening.

In that exercise one opening question asks a friend what the service should do, and the reply is a feature. The follow-ups bring out the need behind it. A leading question elicits a credible refusal. The student can repair it by asking the astronaut what she would choose to send herself. The debrief then asks the learner to write an original question whose answer would change a design decision. Bano and colleagues observed that novice interviewers struggled with question formulation, omissions and order across repeated interviews. Those findings motivated the repair and reflection opportunities. Gathering every clue measures exploration. Assess the interview skill from the learner’s own question, their use of testimony, and how they revise their decision. [Requirements elicitation interview study](https://par.nsf.gov/servlets/purl/10105611)

For an outcome-driven interview, use an incident to identify the job, the difficulty and what the person would want to reduce or increase. In the Mars case, counting duplicate sends prompted by uncertainty is a possible measure of the sender’s difficulty. A local display deadline is a separate engineering requirement that can subsequently be negotiated with the recipient. The relay steward explains what distance and time allow, in answer to questions, so that learners can turn each fact into a condition of an acceptance criterion. [Strategyn’s outcome statement method](https://strategyn.com/wp-content/uploads/2019/10/Outcome-Driven-Innovation-Strategyn.pdf)

This complete small example opens a lead in another department.

```yaml
id: sample-handoff
title: The missing sample
brief: A clinic cannot locate a specimen before the morning pickup. Find out where its trail ends.
stakeholders:
  - id: nurse
    name: Lea
    role: Ward nurse
    cast: pm
    voice: drama3-mira
    intro: I had already marked it as sent when the phone rang.
    turns:
      - id: ward-scan
        kind: Open
        label: Walk me through the last pickup.
        keywords: [pickup, last shift, what happened]
        reply: I scanned the label at the ward desk. The porter signs a separate sheet at reception.
        evidence: The porter signs a separate sheet at reception.
  - id: porter
    name: Ali
    role: Specimen porter
    cast: build
    voice: drama3-jules
    intro: I made two rounds that morning.
    turns:
      - id: route
        kind: Open
        label: Where does your round start?
        reply: At reception. The wards bring sealed boxes there.
      - id: receipt
        kind: Probe
        requires: [ward-scan]
        lead: Lea mentioned a signed sheet. Find out what Ali can establish from it.
        label: Lea scanned the label upstairs. When do you sign for it?
        reply: When the sealed box is in my hands. I write down the number and time.
        evidence: When the sealed box is in my hands.
goals:
  - id: custody
    label: What evidence would establish the transfer?
    requires: [ward-scan, receipt]
    feedback: Distinguish the ward scan from the moment someone accepted custody.
```

The interview opens as a full-window game scene. To place the cast in a setting, add an optional scene to the scenario. Without a backdrop, the stage provides a neutral background. The stage labels the location, and the full incident description opens in Briefing.

```yaml
scene:
  location: Stage left
  backdrop: /assets/stakeholder-interviews/scenes/concert-hall.svg
```

### Introduce the assignment before showing the cast

Optional `music` maps `opening` and stakeholder IDs to local MP3 files mixed for background playback. Music is on by default and starts with the first click or keyboard activation inside the interview. Students can turn it off in the toolbar. It loops at its original speed independently of speech and pauses in a hidden tab. The player turns the tracks down a further 5 dB (`musicVolume` in `music.mjs`) so voices stay clear; iPhone and iPad browsers ignore page volume, so the mix in the files must also be quiet.

For stakeholders in different places, put a `scene` on each stakeholder. If you omit `location` or `backdrop`, the stage uses that field from the scenario. Mark the word a learner should orient by in Markdown bold, as the Mars interview does with each planet in `'Kitchen in Seattle, **Earth**'`. Quote a location that starts with `**`, because YAML reads a leading `*` as an alias.

The three Mars settings split the scenery into layers. [Jekyll](../_plugins/stakeholder_interviews.rb) looks for two optional files that share the SVG backdrop’s base name. Noor’s habitat uses these files under `scenes/`.

- `underlays/mars-friends.webp` holds the detailed painting.
- `mars-friends.svg` adds the snapshot of the two friends, the turning bays and the parked rover. It embeds the small photograph. The page loads the much larger underlay separately because an SVG displayed as an image cannot rely on loading external images.
- `motion/mars-friends.svg` carries the moving rover, dust, high haze, trailing leaves, steam and the cursor on the communications screen. Keep animation out of the still so the browser can reuse the painting between frames.

Match both SVGs to the final crop of the painting. The three Mars settings use `viewBox="0 0 1200 740"`. Trace masks against the finished image so the Seattle ferry passes behind the trees and the rain stays on the glass. Link each motion SVG to `css/stakeholder-interview-artwork.css` with a relative `xml-stylesheet` instruction so the layer stays transparent in both themes. The animated speaker has a separate art document so page themes can recolor the controls without changing skin tones or facial details.

The kitchen and habitat share [leaf shapes](../_includes/stakeholder-interview-vine.svg) with their briefing shots. Keep the empty front matter on these motion SVGs so Jekyll expands the includes. Position the parent group on the painted stem and put `vine-leaf` on the child `use` so the leaf pivots at its attachment. Put each `cloud-bank` inside a stationary sky clip. The [artwork stylesheet](../css/stakeholder-interview-artwork.css) sets the timing, and the player pauses and samples these animations along with the rest of the scenery.

In the interview shots, anchor the [trailing shoot](../_includes/stakeholder-interview-shoot.svg) at a junction on the painted vine. Draw indoor leaves after all exterior layers so the rain and city reflections stay behind them throughout the swing. Seattle’s `fir-tip` groups pivot inside the tree crowns, with the eastern trees catching a gust first. Keep the moving light paths under their skyline sources and inside the shoreline mask. In the habitat, place the `dust-lift` groups at the base of the painted dust devil so each eddy follows the column as it rises.

If an object has a stationary copy, give the backdrop SVG root `id="in-motion"`. Hide just that copy with `@media screen and (prefers-reduced-motion: no-preference) { svg:target .frozen-copy { display: none; } }`. The [player](../js/stakeholder-interview/scenery.mjs) selects `#in-motion` once the matching layer is visible. **Pause scenery** freezes the effects in place independently of speech. **Play scenery** continues from that frame. A new setting opens on the complete still while paused, under reduced motion or if the browser cannot align or pause the animation.

To change the rover’s route, trace the tracks from near to far in the habitat’s 1200 × 740 coordinates. Put those points in `ROAD_PIXELS` in [the rover script](../scripts/render_mars_rover.py). Run `python3 scripts/render_mars_rover.py` to regenerate the marked sections in both SVGs. The parked and moving rover, wheel contacts and turning bays share one camera projection.

The page preloads the interview backdrops and underlays at low priority. The [stage](../js/stakeholder-interview/stage-settings.mjs) reuses decoded stills and keeps the last complete setting visible during a change. Set `scene.fallback` to a complete local drawing, such as `/assets/stakeholder-interviews/scenes/opening/habitat-breakfast/vector.svg`. If either still layer fails or times out, the player tries that drawing alone, omits the mismatched animation and retries the original setting on a later visit.

When tightening an existing turn’s prerequisites, the scenario can record its original `requires` list under `previousRequirements`, keyed by turn ID. Loading an older notebook can then reconstruct turns that used to be available. New questions follow the current prerequisites. Downloaded notebooks retain their exported wording.

Add an optional `opening` alongside `scene`. Each beat gives the learner a new piece of information. For the concert, the first shows the missed cue, the second describes the system the crew uses, and the third asks students to gather evidence for a user story and a quality attribute scenario. The stakeholders disclose their individual accounts during the interview.

```yaml
opening:
  voice: drama3-female6
  beats:
    - id: rehearsal
      view: wide
      title: The missed chorus cue
      text: You're in the control room at dress rehearsal. The cue desk flashes green for the chorus, but a performer is still reading the previous cue.
    - id: assignment
      view: stage
      title: Your interview assignment
      text: Interview the crew before the next sound check. Find out who needs the cue and how they would tell it arrived on time.
```

The renderer uses the registered narrator `voice` for every beat. Each beat needs a stable `id`, a short `title`, and the exact words to speak in `text`. The caption displays those same words. A beat uses the scenario backdrop by default. Set `setting` to a stakeholder ID to film that location with its matching scenery. Optional `view` selects the framing. Use `wide` for an establishing shot, `desk` for a detail on the left, `stage` for a tighter central shot, or `tabletop` for a detail on the lower right. The published audio key is `opening/<beat-id>`. Natural recording boundaries advance the picture and caption together at the learner's playback speed. Re-render after changing the words or voice.

For a separately composed opening shot, set the beat’s `artwork` to a directory such as `/assets/stakeholder-interviews/scenes/opening/seattle-breakfast`. Place the widescreen painting in `3840.webp` (3840 × 2160) and any transparent effects in a matching `motion.svg`. An optional `6400.webp` (6400 × 3600) must match the same framing. The player selects it when the stage exceeds 3840 × 2160 physical pixels on either axis, unless data saver is active. A failed large image retries at 4K before switching to the drawing. A directory with only `vector.svg` uses that drawing as its still. If both stills exist, the drawing is a fallback for a painting that fails to load, and appears without the painting’s effects. A painting that is only slow is never replaced: the previous shot stays on screen until it arrives, while the narration goes on.

The [opening player](../js/stakeholder-interview/opening-art.mjs) shows the first still as soon as it decodes. After each shot appears and any dissolve finishes, it prepares only the next still at low priority. It skips this prefetch when the browser reports data saver. Each shot keeps its own motion through a dissolve. Skipping or replaying the briefing discards pending artwork.

A painting can also come alive. If a shot has a directory of the same name under `assets/stakeholder-interviews/scenes/living/`, the player lays a [living painting](#living-paintings) over the still. The still and its `motion.svg` remain for everyone else.

Use `focus: [56, 74]` to position the shot as horizontal and vertical percentages. Set `move` to `pan-up` to travel from the bottom edge to the top, or `pan-down` for the reverse. On tall screens that already show the painting’s full native height, the camera pans across the cropped sides. Combine a pan with `zoom-in` or `zoom-out`, as in `move: pan-down zoom-in`. `move: push-in` stays up at the top of the painting while it moves in on the focus. The zoom stops at the painting’s native resolution. Without `move`, the camera drifts slightly. **Pause scenery** stops the camera too. Reduced motion holds the shot at its focus.

Keep the same room recognizable across shots. In the habitat, the pressure window, the canyon and the low bench establish the space. The opening frames the bowl between the tablet and coffee. The interview leaves the middle clear for the speaker. Each shot can have its own light and arrangement of the breakfast things.

The [stage stylesheet](../css/stakeholder-interview-stage.css) softens saturation and contrast on the Seattle and habitat paintings by filename. If you rename a painting, update its selector. Keep weather and captions separate. The Seattle still places the red light under the clouds and along the shore. Its moving layer groups each crest with its shadow and reflections so the highlights travel with the wave.

Use `lighting: window-dawn` in the stakeholder’s `scene` for a portrait lit by a cool sky, low red sunlight from the left and a warm lamp on the right. Lighting rigs are data in [`_data/stakeholder_lighting.yml`](../_data/stakeholder_lighting.yml): add one for a new painting, or describe it in the scene. The [portrait renderer](../js/stakeholder-interview/portrait-materials.mjs) positions the light relative to the eyes and applies it to the shared texture before sampling the moving features. It follows the setting when the same character appears in different rooms.

On a first visit, **Start briefing** begins narration. **Next scene** lets a learner read at their own pace, including when a recording is unavailable. The artwork and captions fill the briefing above the playback controls. After the last recording, the final image and caption stay visible for two seconds before the interview opens. **Skip to interviews** leads straight to the crew and opens the Quick notes area. Returning learners with saved progress resume with their last stakeholder. They can replay the opening from **Briefing → Watch opening again** and return to the same notebook draft. Scenarios without an opening begin with the crew.

The scenario chooser opens the selected interview in browser full screen. A direct link enters full screen on the first briefing action or conversation choice. Learners can exit full screen from the toolbar and continue the same interview. Browsers that decline full screen open the exercise in the current window.

### Living paintings

A living painting is a WebGL picture made from the painting itself. Its pixels come from the artwork, but the scene in it moves: the relay turns its dish and solar arrays above a rolling Mars, two residents push their trolleys through the airlock, rain runs down the window. It covers the still exactly and takes the same colour grade. Once it has faded in, it draws the camera's move itself: some browsers slide a box only in whole screen pixels, which looks shaky.

| Part | Place |
| --- | --- |
| Mounting, playing, pausing, giving up | [`living-painting/index.mjs`](../js/stakeholder-interview/living-painting/index.mjs), `pace.mjs` |
| Drawing one picture: loading, textures, view, corrections | `stage.mjs`, `bitmap.mjs`, `retouch.mjs`, `webgl.mjs` |
| Shader helpers, geometry, one-way motion | `shaders.mjs`, `solid.mjs`, `lathe.mjs`, `motion.mjs` |
| The slow air that moves indoor plants | `draught.mjs` |
| The shot's camera | `camera.mjs` |
| One scene per shot | `living-painting/scenes/<shot>/scene.mjs` |
| Its mattes, rebuilt backgrounds and surfaces | `assets/stakeholder-interviews/scenes/living/<shot>/` |

A scene module exports `images`, if it needs them `data` files, and `createScene(gl, {bind, data})`, which returns `draw(time, frame)`.

- **Coordinates are painting pixels**, 3840 by 2160 with y downwards, whatever size the picture is shown at. `uPixel` is the size of a screen pixel in painting pixels.
- **A frame depends on `time` alone.** Students pause, resume and replay, and tests draw any moment they like. Keep no state between frames.
- **At time zero the picture is the painting.** It fades in over the still, so moving things start at rest, and things that replace painted ones start with the painted look.
- **Nothing runs out.** A shot lasts as long as its narration, but a student may stay. Loops never show, and one-way movement uses `drift()`, which eases to a halt.
- `painting(p)` reads the artwork at a sharpness set by the screen, so displaced lookups leave no seams. To change light, multiply by new light over old light from `softPainting`, so brushwork survives.
- **People act by `frame.story`**, not by `time`. It stands still while the opening's scene carries `data-waiting`, until the learner starts the briefing.
- **People come first.** They carry out a task from beginning to end, with planted feet and a true gait. Plants come second: each visible leaf is a cut-out of its own that keeps its shape, bends from its stalk with `draught()`, and slides over what is behind it. Never warp a whole bed as one sheet.
- **Read an image with transparency through `sharpWithAlpha` or `pureColor`.** Its colours are stored multiplied by their opacity, because Safari discards the colour of fully transparent pixels.
- Give anything that moves a clean background where it stood. Keep everything under 600 KB per shot (800 KB with painted people, 1,800 KB with sculpted ones), and under about two milliseconds a frame on a fast laptop (four with sculpted people).

`retouch.webp` corrects mistakes in the painting, such as warped tiles or unreadable marks. The table in the scene's `retouch.mjs` says where each patch goes. The stage applies the patches before a scene reads the painting. The stills keep their original details.

Parts with an exact shape are better drawn than copied. The relay's dish, feed and struts are [turned solids](../js/stakeholder-interview/living-painting/scenes/orbital-relay/model.mjs), and its solar panels are true rectangles, so every rim is an ellipse and every edge is straight. Their colours are the painting's own, unwrapped along each surface and cleaned.

People who move about are sculpted, not cut out: a painted figure shows one side only, so its trunk stays turned towards us while its legs walk away. The three residents of the greenhouse are sculpted. The two men with trolleys share one body, and the woman at the board has her own. All modules are in [`residents-cooperative/people/`](../js/stakeholder-interview/living-painting/scenes/residents-cooperative/people/).

- **Bones** come from published measurements of young men and women. `skeleton.mjs` holds their lengths and joints: a collarbone rises with its arm, and an elbow is a hinge.
- **The men walk** by measured slow walking. `gait.mjs` has hip, knee and ankle, and `pose.mjs` puts them on the floor and the ramp, with planted feet, fists on the bar and a head that stays quiet.
- **The woman works** through a round of acts, listed with their times in `board-acts.mjs`. She moves in the order that people do: her eyes and head go first, her weight goes over one foot, and only then the other one leaves the floor (`board-steps.mjs`). Her arms turn in their joints, so hands travel in arcs, and no joint turns further than a person's (`board-arms.mjs`). `board-pose.mjs` puts her together.
- **The figure files**, `man.fig` and `woman.fig`, hold body and overalls, packed with gzip. The cloth was simulated over the moving skeleton, and the file keeps its folds as a few shapes that add up to every moment. `figure-data.mjs` unpacks them, `figure.mjs` draws them. After a change to the bones, the walk or her acts, the cloth has to be simulated again. [`scripts/tools/greenhouse-people/`](../scripts/tools/greenhouse-people/README.md) does that.
- **Materials and light** are in `figure-look.mjs`; seams, pockets, hair and faces in `clothes.mjs`. `people-cloth.webp` lays the painter's own brushwork over the cloth. Colours are matched to the painting by measuring both.
- **The still** shows the same people, taken from the scene at time zero. The last patches in `retouch.mjs` give the scene the room without the men; `people-colours.webp` has the wall, bench and photos without the woman.

`node --test scripts/tests/stakeholder-interview-greenhouse-people.test.js` checks that nobody turns a joint too far or stretches a bone, that feet and hands stay where they belong, and that cloth and movement come round without a jump. Then look at close picture sequences beside the painting: numbers do not show whether someone looks alive.

Visitors keep the still with its light SVG motion when the browser has no hardware WebGL 2, when the graphics processor is lost, or when the picture is too much for the machine even at reduced resolution. A computer that is slow because it is busy with something else keeps it. With data saver or reduced motion, nothing is downloaded for the living painting. **Pause scenery** freezes it.

Check a new scene with `node --test scripts/tests/stakeholder-interview-living-painting.test.js` and `npx playwright test tests/stakeholder-interview-living-painting.spec.js`. Then watch it: at the size of a laptop and on a dense display, for a minute, beside the still.

Give each stakeholder a registered Drama 3 reference with `voice` and a recognizable speaking style. In the concert, Jules, Mira and Ren each have their own original voice reference. [Voice registry](../scripts/narration_speech/voices/)

Cast each stakeholder in one of two ways.

- **A character sheet.** `character: ari` draws the person from `_data/stakeholder_cast/ari.yml`: a painted close-up, their build, their hands and how they carry a feeling. The scene adds the light they stand in and how the camera frames them. [Casting a stakeholder interview](stakeholder-cast.md) describes the whole format. The Mars interview is cast this way.
- **A song character.** `cast` names a costume of the [song cast](../js/song-video/opera-cast.js). Give it a consistent SE Gym Hero face with the optional `face` property, as in the excerpt below, which gives Ren silver hair, smile lines and glasses. Use the same appearance and accessory names as the Gym customizer. The interview fits the head onto its song costume, matches the skin on the hands, and keeps its expressions and mouth animated. A student's saved Gym avatar is independent of these authored characters. The concert is cast this way. [Hero appearance options](../js/se-gym-hero-avatar.js) · [Wearable heads](../js/song-video/student-avatar.js)

```yaml
face:
  appearance:
    skin: '#ad7953'
    hairColor: '#b7bdc8'
    hairStyle: side-parted-short
    faceFeature: smile-lines
  accessories: [thin-rectangular-glasses]
```

A turn can set `gesture` to `chest`, `shrug`, `reassure`, `finger` or `temple`. A neutral opening, an uncertain shrug and a firm correction can have different performances even in the same setting. A character from a sheet makes these the way an arm does in conversation: beside the body, raised beside the cheek, or across the chest. A song character keeps the stage's broader versions.

A character sheet's `persona` names a style and can adjust single traits. A song character can take a style alone with `expressionStyle` beside `cast` and `face`. The [expression engine](../js/stakeholder-interview/portrait-expression.mjs) applies the same directions across speakers, costumes and settings. The default `natural` style uses the original timing. Choose `animated` for quick reactions, expressive brows and busy hands, `gentle` for softer brows and stronger cheek movement, or `composed` for smaller reactions and few gestures. For example, excitement opens both eyes and brings up the cheeks. Confidence holds the gaze and lifts one corner of the mouth. During speech the recording clock controls how the eyes, lips and head settle into each expression.

The [portrait renderer](../js/stakeholder-interview/portrait-materials.mjs) places a sheet's transparent [character painting](../assets/stakeholder-interviews/cast/materials/) over the head after the image decodes. A failed request leaves the vector actor available, at the same size. For new artwork, supply a matching square thumbnail and register the pupil centres, eyelid curves, mouth, cheeks, chin and hairline in the sheet, in the original artwork's pixels.

The [eyelids](../js/stakeholder-interview/portrait-features.mjs) clip each iris and its reflection to one opening. The upper and lower lids meet along a shared curve. The [brow](../js/stakeholder-interview/portrait-brows.mjs) bends above the pupil so its inner end can rise in concern while the temple stays nearly still. Register any curls over the brows with the forehead as well. Check that they stay in place when the speaker frowns. The speaker's [attention](../js/stakeholder-interview/portrait-attention.mjs) says where they mean to look: at the listener for a point, away in a silence to gather a thought. The [eyes](../js/stakeholder-interview/portrait-eyes.mjs) turn that into what eyes do. They rest on a point and leap to the next in a few hundredths of a second, wander a little over a face they are holding, and blink at uneven intervals, most often in a silence or with a sweeping look and never on a stressed word. Sorrow slows a blink. A listener's eyes work the same way on their own clock. Both follow the recording clock through pauses, replays and seeks.

[Speech timing](../js/stakeholder-interview/portrait-speech.mjs) uses the energy of the recorded voice to time syllables and silences. English spelling and word marks estimate individual sounds. The lips close for an M, B or P near a dip in the voice and start rounding or spreading before the next vowel. A missing rhythm track falls back to the word marks, then to an estimated rhythm. The [mouth](../js/stakeholder-interview/portrait-mouth.mjs) blends the lip corners into the cheeks in the original artwork coordinates. When adjusting it, check a rounded vowel, a wide smile and a closed mouth at high magnification. Narrowing the mouth should leave no trace of the old corners or move the beard.

For close-ups, the [phrasing](../js/stakeholder-interview/portrait-phrasing.mjs) follows sustained sounds within stressed words and finds room for a breath in the gaps. The brows lead the accent, the chin follows it and the shoulders settle last. Each new thought has its own attitude: in the silence before it the head settles a little to one side, usually the other, so a long answer in one feeling is not one held pose. At the end of some thoughts the speaker checks in with the listener, with the eyes, a lift of the brows and the start of a smile. A feeling held through a long stretch eases toward the speaker's face at rest, and the stresses of the words lift it again. The [body](../js/stakeholder-interview/portrait-body.mjs) leans at the waist and balances a reach with a small shift of weight. A private admission draws the hand in. An explanation opens the palm beside the body. A lively speaker's hand also marks a plain stress with a small beat. The timing comes from the recording, so pausing, changing speed or seeking keeps the movement with the voice.

The collar and sleeves follow the costume. Both arms share the [finger joints](../js/song-video/hand-rig.mjs) and [skin detail](../js/song-video/articulated-hands.mjs) and cast contact shadows from those same outlines. The [arms](../js/stakeholder-interview/portrait-arms.mjs) carry each hand to a place named in the [gesture library](../js/stakeholder-interview/portrait-gestures.mjs) and back, and never fold the elbow further than an elbow folds in conversation. The hands are relaxed, with the fingers together and a little curled, and take their light and skin from the painted face. Reserve explicit gestures for specific moments, such as Noor bringing her hand to her chest when she talks about the mug. These gestures take priority over automatic movements until the hand is back at rest.

For one meaningful gesture in a close-up, name the exact words where the hand should arrive. Noor touches her chest when she realizes Ari saved her a place.

```yaml
gesture: {name: chest, phrase: "set a place for me"}
```

The phrase must occur once and start on a recorded word. The hand starts moving ahead of that word and settles as the phrase ends. A missing word mark leaves the hand down. This form reserves the hands for the directed phrases, so omit `counts` on the same turn. In addition to the five gestures above, use `quiet` for a small inward movement, `offer` for an open palm or `bright` for a higher, more animated one.

Use `introGesture` for a greeting and `gesture` for a reply. Either accepts a single gesture or a list of phrase cues in spoken order. Leave enough time between cues for the hand to come back down. If the next reach would interrupt that return, the player skips it. Ari has time to greet the listener and then put his hand over his heart.

```yaml
introGesture:
  - {name: bright, phrase: "so glad that you'll help"}
  - {name: chest, phrase: "best part of my week."}
```

For a deliberate counting gesture, give a reply a `counts` mapping. Each key must match a phrase exactly once in the reply, including capitalization. Each value specifies one to four raised fingers. The player uses the recording’s word marks to time the reach. Pick words that the speaker would naturally count aloud. In Ari’s answer, he holds the first finger up through “One time” and raises a second for “twice”. The larger number later in the same sentence needs no gesture.

```yaml
counts:
  "One time": 1
  "twice": 2
```

The [arm track](../js/stakeholder-interview/portrait-arms.mjs) keeps nearby counts on the same hand, raised beside the cheek, and brings the arm down during longer gaps. A missing word mark skips the corresponding count. The cast mirrors the wrist and fingertip motion for the other arm. With a `point` hand shape, `leftCount` and `rightCount` control the number of extended fingers. A fractional count unfolds the next finger.

When checking a new performance, pause during a blink and a reach, switch speakers during loading, then return and replay with reduced motion. Check both the full stage and a narrow phone with captions. The fingertip should meet the temple, the neck should join jaw and collar without a gap, and the speaker should keep their own expression across a pause.

The student’s voice comes from the separate [student voice list](../_data/interview_student_voices.yml). Its first entry is the default. Choosing a voice under **Your voice** changes how the student's questions and reactions sound across interviews. My Settings exposes the same preference. A question can be rewritten without rerecording the stakeholder's unchanged answer.

- Give each turn a stable ID unique across the entire scenario. The player reserves `intro` and `repeat`. Choose `Open`, `Probe`, `React`, or `Confirm` to control where a prompt appears in the move filter.
- Turn `requires` lists earlier exchanges. Each slot needs one heard source. A nested list names alternative ways to learn the same fact. For example, Ren can respond to a discrepancy that Mira described spontaneously or corroborated after talking to Jules. A prerequisite from another stakeholder creates a lead automatically. Write a short `lead` explaining why the student might follow up, with the answer left open.
- Turn `follows` lists answers from the same person that the question asks about, such as “What do you mean by a pass?”. The question is offered only while one of those answers is the most recent exchange in the whole interview, and it is listed first. Asking anything else, with anyone, ends that moment. Use it for clarifications so they never linger in a later list.
- Optional `speech_gain_db` raises the level of published dialogue and briefing recordings by up to 6 dB, subject to the peak ceiling.
- Optional `dialogueSpeed` is the speed both voices play at until the student chooses one: 0.5, 0.75, 1, 1.25, 1.5 or 2. The briefing stays at 1×. A speed the student picks in the player or in My Settings applies everywhere, and **Default** there gives each player back its own speed.
- Turn `asking`, `delivery` and `phrasing` direct the voices and never reach a caption. `asking` and `delivery` are plain words for how the question and the reply are performed, such as `curious, unhurried` or `hurt, voice low and unsteady`. They replace the voice's usual direction for that line. `phrasing` maps a phrase that occurs once in the reply to the same words with Drama 3 directions. A stakeholder's `introDelivery` and `introPhrasing` do the same for the greeting. The render stops and names the turn when a phrase is missing from the reply, occurs twice or overlaps another.
  - **Strength that fits the moment:** how strong a feeling is depends on what is at stake for the speaker, whether it lands now or is being recalled to an interviewer, and who the speaker is. A boundary or a preference is said calmly with its reason, facts are said plainly, and heartbreak or pleading is kept for the one or two peaks of a whole interview. `a little`, `a touch`, `slightly`, `mildly` or `faintly` turns a feeling down for the voice and shows it at about half strength on the face: `[a little firm, kind] But that's where it stops.` The word belongs to the feeling it stands with, so `[wry, a little exasperated]` is wry in full with a hint of exasperation. Use `<stress>` for the few words a reply turns on and `<emphasis>` elsewhere.
  - **A feeling before the words it colours:** `"Never sent it.": "[sheepish, almost a whisper] Never sent it."`. A direction holds until the next one, so put one wherever the feeling turns, usually at the start of a sentence.
  - **A sound as a tag of its own, where it happens, and only where the take makes it:** the portrait acts every sound tag, so after a render listen for each one and replace a sound the voice did not make with a feeling (`[amused]` for a missing laugh). Tags: `[laughs]`, `[small laugh]`, `[sighs]`, `[groans]`, `[shaky breath]`, `[pause]`, `[long pause]`. A sound and the feeling after it are two tags: `[laughs] [relieved] So I had it backwards.`
  - **A paired tag around the words to change:** `<stress>`, `<forceful>` and `<emphasis>` lean on a word; `<slow>`, `<soft>`, `<whisper>` and `<fast>` change how it is said. Leave a respelled phrase such as `to read` whole.
- **The portrait takes the same cues.** The first feeling a direction names puts that face on for the words that follow, so the face changes with the voice, sentence by sentence. A second feeling in the same direction colours the first: `[earnest, warm]` is an earnest face with warmth in it. A sound shows too: a laugh shakes the shoulders, a sigh drops them, and the eyes fall in a pause. A stressed word lifts the brows. The feeling a reply ends on stays for a moment after the last word, and then the stakeholder settles back into listening. Read without sound, the face follows the caption on screen: each phrase wears the feeling its words arrive at, and a laugh or a sigh in it shows as a face. Each feeling word belongs to one face ([cue reader](../js/stakeholder-interview/expression-cues.mjs), [faces](../js/stakeholder-interview/scenario.mjs)):

  | Face | Words a direction can use |
  | --- | --- |
  | `warm` | warm, fond, smiling, affectionate, content, friendly, kind, generous, happy, easygoing, proud, understanding |
  | `amused`, `wry` | amused, playful, teasing, grinning · wry, dry, mock |
  | `excited`, `confident`, `relieved` | excited, upbeat, bright, lively · confident · relieved |
  | `tender`, `wistful` | tender, sympathetic, aching, touched, gentle · wistful |
  | `sheepish` | sheepish, embarrassed |
  | `thoughtful`, `earnest` | thoughtful, hesitating, puzzled, searching · earnest, sincere, honest, serious, sober, pleading |
  | `concerned`, `surprised` | concerned, worried, uneasy, anxious, dismayed, wincing, torn, haunted · surprised, startled, thrown, alarmed |
  | `sad`, `hurt` | sad, guilty, homesick, lonely, deflated · hurt, heartbroken, raw |
  | `firm`, `skeptical` | firm, steely, stern, decided, decisive, blunt, protective, certain · skeptical, doubtful |
  | `exasperated`, `weary` | exasperated, frustrated, long-suffering · weary, tired |
  | `neutral` | matter-of-fact, plain, level, brisk, practical, methodical, exact, precise, calm, measured, patient, clear, candid, prompt, careful, teacherly, unhurried |

  A feeling outranks a manner. For example, `matter-of-fact, weary` wears `weary`. In close-ups, a feeling can include a physical cue such as `shaking her head`, `shrugging` or `wincing`. Other words in a direction (“voice cracking”, “counting on his fingers”) are for the voice alone. A direction that names no feeling and describes no sound stops the page from loading with the turn's name, because the face would stay behind the voice. A turn without directions keeps the single face named by `emotion`.
- The renderer times each cast recording word by word (`words` in the audio manifest), so a cue lands on its word and a laugh fills the silence before it. A sound written before the first word is acted from the start of the recording, for as long as that word runs past the recording's own pace. Without word times the cues follow the sentence starts.
- Scenario `pace`, `rest` and `pronunciations` shape the recordings only. `pace` makes the stakeholders speak that many times faster at the same pitch. `rest` ends every recording with that many seconds of silence, because speakers and headphones often clip the last instant of a clip. `pronunciations` respells words a voice misreads; captions keep the written words. Changing any of them, or a turn's directions, records or re-encodes the affected lines on the next render.
- Turn `unless` lists exchanges that retire the question. Hearing **any** one closes it in browsing, search and open leads. For example, Jules's mistaken readback uses `requires: [desk-incident]` and `unless: [desk-signal, archive-proof]`. It makes sense after hearing about the green light. Once either Jules explains acceptance or Ren explains what proves archival, the readback drops out. A question can list its own ID under `unless` to make it usable once. Evidence already pinned and the conversation history survive these changes. The scenario validator checks whether each turn and each goal has a possible sequence of exchanges, including the order in which questions can close.
- `keywords` hold short, distinctive paraphrases. A typed question ranks **eligible** prompts by word overlap. The student chooses which one to ask. They can always browse. The player uses authored replies, with no model download or transmission of the typed question.
- `evidence` is an optional verbatim passage from the reply. Students may pin any exchange. The notebook download keeps the question, speaker and quotation together.
- A goal lists the sources that support a draft. Within a goal, a nested list offers alternative sources. For example, `requires: [[ward-log, ward-scan], receipt]` accepts either ward observation plus the receipt. Review checks the sources a student pinned. Students compare their own prose with the feedback.
- Optional `debrief` lists the closing questions, each with a unique `id`, a `question`, and an optional `probe` shown beneath it. Point each question at one lesson of the interviews without naming a person or an answer, so it gives nothing away. With a debrief, the notebook ends in **Finish and debrief** and the `handoff` link moves to the end of the debrief.
- Optionally set `handoff: {label: Open the model, url: /SEBook/tools/architecture-studio}` to link the notebook to the next activity. Tutorial autosave preserves the interview across navigation. Downloading the notebook also preserves a portable copy.

## Write an interview with something to discover

Give each person a job, a concrete incident, a limited vantage point, and a reason to care. Conveying what each person feels, and why, comes first: direct the voice and the face so a student can read hurt, pride or unease without being told. Start with what that person remembers. Let probes bring out the task, obstacle, desired improvement and measure. Give a numeric threshold to the person authorized to set it. Some leads can end in a genuine open question. A student who asks about a proposed implementation should hear a plausible response grounded in how the stakeholder works.

Word every offered question the way a careful interviewer would, because students learn the wording by choosing it. Ask for one thing at a time. Give the first questions a clause of context, such as what you were told and by whom, or why you ask (“The cooperative told us last Saturday didn't go to plan. Could you walk me through it?”). Keep each stakeholder's two opening questions to three lines on a 320-pixel phone, about 85 characters, so both stay visible above the notes. Begin with a recent episode or the person's own words (“You said…”, “What do you mean by…”). Ask what happened, what they were trying to work out, and how they would know it had gone well, before asking what should change. Leave room for “nothing” and for disagreement. When a question carries someone else's account or an idea, say whose it is and ask how it fits (“Ari told me… How do you remember it?”, “One idea is… How would that work for you?”). Put facts about the system to the person who runs it. Keep the stakeholders human: they may answer a good question with a feature, a wrong belief or a refusal, and a later question brings out the need behind it.

In the concert example, Jules saw a green desk light. A follow-up establishes what that light meant. That opens a question for Mira, who could see the stage. Her answer gives the student a reason to compare observations with Ren. The resulting cue number leads back to a specific desk offer and into a replayable architecture experiment. Two other leads can be pursued independently. Students can also discover who owns each deadline, respond with empathy, challenge a premature solution, or repair a mistaken readback.

The exercise adapts the interview portion of Outcome-Driven Innovation. It separates what people are trying to accomplish from the measurable outcomes they value. The thresholds, people and incident are fictional. Quantitative market opportunity scoring would require a separate study. [Strategyn on uncovering customer needs](https://strategyn.com/outcome-driven-innovation/understanding-customer-needs/)

## Render and verify

Use the existing [Drama 3 server and local SSH forwarding procedure](narration-format.md#fish-audio-drama-3). The authoring machine runs the renderer. Students use the published audio files.

```sh
node --test scripts/tests/stakeholder-interview.test.js scripts/tests/stakeholder-interview-publication.test.js
uv run scripts/render_stakeholder_interview.py concert-cues
uv run scripts/render_stakeholder_interview.py concert-cues --check
bundle exec jekyll build --incremental
```

For an individual retake, append `--retake operator/desk-signal` for a stakeholder or `--retake student/drama3-male-a/desk-signal` for the male reading of the student’s line. Publish the scenario, its generated manifest in `_data/stakeholder_interview_audio/`, and its MP3 assets in `assets/stakeholder-interviews/speech/`. The renderer checks the registered voice and exact spoken line before reusing an existing recording. Identical words in the same voice can serve several branches. A run publishes the new manifest after the recordings are ready. The site omits missing or text-mismatched clips and keeps the authored reply readable.

The renderer aligns published recordings to their written sentences using the local Whisper model. Each timing map belongs to a specific MP3, so retakes and different interviewer voices use their own timings. Run with `--align-sentences` to add timings to existing recordings without regenerating the speech. The briefing and dialogue highlight the current sentence using the audio position in seconds. When a recording has no reliable alignment, the browser estimates sentence positions from the recording duration when available.

The same command generates `rhythm` entries for cast replies from the published MP3s. Each character encodes one six-bit measurement of speech energy at 25 samples per second, starting at time zero. The player smooths the samples and reads them at the current audio position. Replaying, seeking and changing speed all use the same track. The browser needs no second audio download or live audio analysis.

## What the browser renders

A scenario page loads its own dialogue graph and setting. The [conversation model](../js/stakeholder-interview/conversation.mjs) owns disclosure, search and evidence. The cast is always expanded. The [player](../js/stakeholder-interview/player.mjs) shows every applicable choice in one scrollable list, with unasked lines first. The first of them is the question the conversation suggests next: the follow-ups to the latest reply, then one line for each conversation move. It glows UCLA gold, and a screen reader hears “Suggested next question.” A search lists the closest match first instead, so nothing is suggested while a phrase is typed. A student can scroll or tab through the list, search for a phrase, or filter by conversation move. Following a lead focuses its exact question in the list. Returning to a person recalls their latest exchange. **Could you say that again?** stays below the list, including at the introduction and with an empty search result. It repeats the displayed stakeholder line and leaves the history, notebook and open leads intact.

The bottom bar keeps **Quick notes** available during the conversation. That field and the full notebook edit the same richly formatted draft. Both accept formatted copy and paste and the note-editing shortcuts for bold, italic, underline, and lists. A complete “As a/an … I want to … So that …” story places each cue on its own line and bolds the cue phrases, preserving the writer’s capitalization. **Notebook** opens a larger writing space with formatting buttons, a formatted copy action, pinned evidence, conversation history, and review. The full notebook is available in plain text and Rich Text Format. The printed notebook includes the draft once.

**Finish and debrief** replaces the notebook with the [debrief](../js/stakeholder-interview/debrief.mjs). It shows the student's pinned quotes and notes, read-only, beside the closing questions. On a phone the evidence stays as a short pane above the questions. The questions stay closed until every stakeholder has answered at least one question, so they cannot prime an interview that has not happened; the debrief names who is still to interview. Answers are saved with the notebook, kept through a reset, included in the download, and printed in full after the notebook.

The [stage](../js/stakeholder-interview/stage.mjs) shows one large song character. With **Read dialogue aloud** enabled, arriving at someone the student has not yet asked anything plays “Hi” in the selected student voice, followed by the stakeholder’s authored introduction. That holds on a later visit and after a reload too. Students can browse the questions during the greeting or select one to start that exchange immediately. Returning to a stakeholder who has answered a question, or recalling an earlier exchange, shows the saved reply. Playback resumes when the student presses **Play**. A browser can refuse sound on a page nobody has clicked yet, as after a reload. The line then stays ready and starts with the student's first click or key press, with no error. A **Play** press that the browser still refuses is reported, and the captions carry the exchange ([playback](../js/stakeholder-interview/speech-playback.mjs)). The shared greeting adds no interview evidence.

The live view shows the location at the upper left and the stakeholder’s name and role at the upper right. Captions along the bottom identify the speaker. Long sentences appear a phrase at a time, and pausing holds the current phrase. When reading without audio, students can step through the question and reply with **Previous caption** and **Next caption**. The same controls let them read a missing recording. **CC** shows or hides captions in either mode and shares the preference with other narrations. Captions default to on, and students can change their size in **My Settings**. The notebook’s **Conversation history** keeps earlier exchanges available for review.

Students can play a single exchange on demand or request a repeat. **Playback speed** uses the saved narration setting for the briefing and both interview speakers, or the scenario's `dialogueSpeed` for the speakers until a speed is chosen. One audio element fetches each dialogue clip as needed. Once the learner has started sound in a visit, a background queue fetches the recordings they are likely to need next into the browser cache, two at a time: nearest first, where asking a question is one step and turning to another person is a step and a half: the current speaker's next questions and the greetings of people not yet spoken with, then the questions those answers would open and other people's first questions, and so on ([conversation model](../js/stakeholder-interview/conversation.mjs) `upcoming`, [queue](../js/stakeholder-interview/speech-preload.mjs)). Each exchange, change of speaker or voice replans the queue. It stays idle with sound off, before any sound has played, and under the browser's data-saver setting. The briefing fetches each beat only when it plays. The portrait follows the stakeholder’s audio clock and blinks while listening when scenery motion is enabled. With reduced motion, the head, eyes, and body stay still while the lips move gently during spoken replies. To change the greeting or repeat prompt, edit the shared lines and render the scenarios that use them. Each line uses one recording per student voice across the cast. [Shared student lines](../_data/interview_prompts.yml)

### Directing a stakeholder’s expression

A reply with spoken directions (`delivery`, `phrasing`) needs nothing more. For a reply without directions, set `emotion` beside the turn’s `reply`, or `introEmotion` beside the stakeholder’s `intro`, to any face in the table above. Omitted cues default to neutral. Each [expression](../js/stakeholder-interview/portrait-expression.mjs) includes posture. Hurt lowers the eyes and chest. Confidence lifts the chin and straightens the back. Let the initial reaction soften over a long sentence. Keep brows moderate when adding a face, because they also move with spoken emphasis.

Use `expressions` on a reply or `introExpressions` on a stakeholder to direct a short change within the spoken delivery. Pick a moment when the speaker is remembering something, testing a belief or waiting for the interviewer’s reaction. A brief turn to the listener can say more than another hand gesture.

```yaml
expressions:
  "And then,": {face: concerned, strength: 0.77}
  "nothing.": {face: hurt, also: sad, strength: 0.93, focus: connect}
```

Each excerpt must occur exactly once in the words. Choose whole words and keep excerpts separate. Use a face from the table and a numeric `strength` from 0.3 to 1.5. Start at 1 for the speaker’s usual expression. Try 0.7 for a hint of a feeling or 1.2 for a stronger reaction. The face has more room to move than the head. Optional `focus: recall` lets the eyes drop briefly and return before the chin follows. Use `focus: connect` for direct eye contact. Omit `focus` to leave the gaze to the speaker.

Use `also` when the speaker feels two things at once. The first feeling leads. Ari looks sheepish about burning the toast, with a trace of amusement. He looks up to share the joke on “normal morning.” For a change of heart over several words, give each phrase its own direction.

These directions use existing recording times. They leave the voice, caption text and speech generation unchanged. The expression builds just ahead of the first word, then fades back into the ongoing delivery after the last one. A laugh or sigh can still pass over it. A silent reader sees the expression for the excerpt in the displayed caption. After a difficult answer, the speaker returns to eye contact with some of the concern still visible.

The stakeholder acknowledges the lead-in to a recorded question when the selected voice has sentence timings. As the question ends, the eyes and mouth begin to reflect the answer. The speaker starts from that expression. After a reply the last feeling lingers before the [portrait](../js/stakeholder-interview/portrait.mjs) settles back into listening. Reduced motion holds the head, gaze and body still while the lips follow the voice gently.
