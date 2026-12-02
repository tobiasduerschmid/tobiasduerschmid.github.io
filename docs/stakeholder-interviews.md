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

For stakeholders in different places, put a `scene` on each stakeholder with the same `location` and `backdrop` fields. Omitted fields inherit the scenario setting. The opening uses the scenario backdrop. Choosing a stakeholder, following a lead or returning to a saved session displays that person’s location and loads its illustration. The Mars interview uses a Seattle kitchen, a surface habitat and an orbital relay station. The label shows `location` at regular weight. Mark the word a learner should orient by in Markdown bold, as the Mars interview does with each planet in `'Kitchen in Seattle, **Earth**'`. Quote a location that starts with `**`, because YAML reads a leading `*` as an alias.

To animate a place, keep its backdrop a complete still illustration. Put a transparent SVG of the moving details in a sibling `motion/` directory with the same filename, viewBox and framing. For example, `scenes/earth-kitchen.svg` pairs with `scenes/motion/earth-kitchen.svg`. A beat filmed in that setting uses the same pair of assets. Only the currently visible setting mounts its animated layer. **Pause scenery** freezes the visible effects in place. **Play scenery** continues them from that frame, independently of speech playback. Switching speakers while paused shows the new setting’s still until scenery resumes. Reduced motion selects the still illustration automatically and shows **Scenery paused** in the toolbar.

Each motion SVG links the shared `css/stakeholder-interview-artwork.css` stylesheet with an `xml-stylesheet` instruction. Keep that link relative to the SVG when adding a scene. It lets the transparent weather and prop layers composite over the painting in a light or dark browser frame. The animated speaker has a separate art document so page themes can recolor the controls without changing skin tones or facial details.

Noor’s rover uses the same road coordinates and vehicle model for the moving and parked views. To edit the vehicle or its route, update and run `python3 scripts/render_mars_rover.py`. It regenerates the rover and its gravel turning bays in the two Mars SVGs.

The briefing gives the player time to load each interview backdrop and prepare the cast portraits. When a setting is still loading, the last complete frame stays visible. The new backdrop, portrait and location appear together. The still illustration also stays complete while its optional motion layer loads.

For a vector set with a photographic or rendered background, put that background in `scenes/underlays/<set-name>.webp`. Give it the same aspect ratio and framing as the SVG and leave the corresponding area of the vector artwork transparent. The interview preloads both files and decodes both images before showing the setting. Val’s orbital window uses this arrangement for the Mars terrain.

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

For a separately composed opening shot, set the beat’s `artwork` to a directory such as `/assets/stakeholder-interviews/scenes/opening/seattle-breakfast`. Place the widescreen painting in `3840.webp` (3840 × 2160). The player requests it when that shot opens. A scene with only `vector.svg` displays that drawing. If both are present, the drawing also serves as a fallback when the painting fails to load. A transparent `motion.svg` shares the still’s framing. Trace effects against the finished painting and clip them at objects in front. Each painting keeps its own effects through a dissolve. If its separately drawn fallback loads, the player omits those effects. Use `focus: [56, 74]` to position the shot as percentages on different screens. Optional `move` gives the camera one slow move over the scene: `pan-up` travels the whole painting from its bottom edge to its top, `pan-down` from top to bottom, `zoom-in` pushes toward the focus and `zoom-out` pulls back from it. A pan and a zoom combine, as in `move: pan-down zoom-in`. Pick the move that reveals something, such as rising from a planet to the relay above it. A zoom never enlarges a painting past its own pixels, so it is subtle on very large screens. Without `move` the camera only breathes. Moves stop with **Pause scenery** and are skipped under reduced motion, where the shot rests on its focus. Optional `lighting: sunrise` or `lighting: orbit` sets the color treatment. The camera, weather and foreground figures respect **Pause scenery** and reduced motion. Never animate inside a backdrop still: the browser then redraws the whole detailed picture on every frame. Put every moving object in the motion layer. When something moves behind scenery, as the Seattle ferry passes behind fir trees, mask it in the motion layer with the still's opaque silhouettes. When the still shows a frozen copy for paused scenery, give its root `id="in-motion"` and hide that copy with `@media screen and (prefers-reduced-motion: no-preference) { svg:target .frozen-copy { display: none; } }`; the player uses `…svg#in-motion` while the motion layer is visible, including when it is frozen.

On a first visit, **Start briefing** begins narration. **Next scene** lets a learner read at their own pace, including when a recording is unavailable. The artwork and captions fill the briefing above the playback controls. After the last recording, the final image and caption stay visible for two seconds before the interview opens. **Skip to interviews** leads straight to the crew and opens the Quick notes area. Returning learners with saved progress resume with their last stakeholder. They can replay the opening from **Briefing → Watch opening again** and return to the same notebook draft. Scenarios without an opening begin with the crew.

The scenario chooser opens the selected interview in browser full screen. A direct link enters full screen on the first briefing action or conversation choice. Learners can exit full screen from the toolbar and continue the same interview. Browsers that decline full screen open the exercise in the current window.

Choose an existing song character with `cast` and a registered Drama 3 reference with `voice`. Give each stakeholder a recognizable speaking style. In the concert, Jules, Mira and Ren each have their own original voice reference. A turn can set `gesture` to `chest`, `shrug`, `reassure`, `finger` or `temple`. A neutral opening, an uncertain shrug and a firm correction can have different performances even in the same setting. [Song cast](../js/song-video/opera-cast.js) · [Voice registry](../scripts/narration_speech/voices/)

Give a stakeholder a consistent SE Gym Hero face with the optional `face` property. For example, this excerpt gives Ren silver hair, smile lines and glasses. Use the same appearance and accessory names as the Gym customizer. The interview fits the head onto its song costume, matches the skin on the hands, and keeps its expressions and mouth animated. A student's saved Gym avatar is independent of these authored characters. [Hero appearance options](../js/se-gym-hero-avatar.js) · [Wearable heads](../js/song-video/student-avatar.js)

```yaml
face:
  appearance:
    skin: '#ad7953'
    hairColor: '#b7bdc8'
    hairStyle: side-parted-short
    faceFeature: smile-lines
  accessories: [thin-rectangular-glasses]
```

The student’s voice comes from the separate [student voice list](../_data/interview_student_voices.yml). Its first entry is the default. Choosing a voice under **Your voice** changes how the student's questions and reactions sound across interviews. My Settings exposes the same preference. A question can be rewritten without rerecording the stakeholder's unchanged answer.

- Give each turn a stable ID unique across the entire scenario. The player reserves `intro` and `repeat`. Choose `Open`, `Probe`, `React`, or `Confirm` to control where a prompt appears in the move filter.
- Turn `requires` lists earlier exchanges. Each slot needs one heard source. A nested list names alternative ways to learn the same fact. For example, Ren can respond to a discrepancy that Mira described spontaneously or corroborated after talking to Jules. A prerequisite from another stakeholder creates a lead automatically. Write a short `lead` explaining why the student might follow up, with the answer left open.
- Turn `follows` lists answers from the same person that the question asks about, such as “What do you mean by a pass?”. The question is offered only while one of those answers is the most recent exchange in the whole interview, and it is listed first. Asking anything else, with anyone, ends that moment. Use it for clarifications so they never linger in a later list.
- Optional `speech_gain_db` raises the level of published dialogue and briefing recordings by up to 6 dB, subject to the peak ceiling.
- Turn `asking`, `delivery` and `phrasing` direct the voices and never reach a caption. `asking` and `delivery` are plain words for how the question and the reply are performed, such as `curious, unhurried` or `hurt, voice low and unsteady`. They replace the voice's usual direction for that line. `phrasing` maps a phrase that occurs once in the reply to the same words with Drama 3 directions. A stakeholder's `introDelivery` and `introPhrasing` do the same for the greeting. The render stops and names the turn when a phrase is missing from the reply, occurs twice or overlaps another.
  - **Strength that fits the moment:** how strong a feeling is depends on what is at stake for the speaker, whether it lands now or is being recalled to an interviewer, and who the speaker is. A boundary or a preference is said calmly with its reason, facts are said plainly, and heartbreak or pleading is kept for the one or two peaks of a whole interview. `a little`, `a touch`, `slightly`, `mildly` or `faintly` turns a feeling down for the voice and shows it at about half strength on the face: `[a little firm, kind] But that's where it stops.` Use `<stress>` for the few words a reply turns on and `<emphasis>` elsewhere.
  - **A feeling before the words it colours:** `"Never sent it.": "[sheepish, almost a whisper] Never sent it."`. A direction holds until the next one, so put one wherever the feeling turns, usually at the start of a sentence.
  - **A sound as a tag of its own, where it happens, and only where the take makes it:** the portrait acts every sound tag, so after a render listen for each one and replace a sound the voice did not make with a feeling (`[amused]` for a missing laugh). Tags: `[laughs]`, `[small laugh]`, `[sighs]`, `[groans]`, `[shaky breath]`, `[pause]`, `[long pause]`. A sound and the feeling after it are two tags: `[laughs] [relieved] So I had it backwards.`
  - **A paired tag around the words to change:** `<stress>`, `<forceful>` and `<emphasis>` lean on a word; `<slow>`, `<soft>`, `<whisper>` and `<fast>` change how it is said. Leave a respelled phrase such as `to read` whole.
- **The portrait takes the same cues.** The first feeling a direction names puts that face on for the words that follow, so the face changes with the voice, sentence by sentence. A sound shows too: a laugh shakes the shoulders, a sigh drops them, and the eyes fall in a pause. A stressed word lifts the brows. The feeling a reply ends on stays for a moment after the last word, and then the stakeholder settles back into listening. Read without sound, the face follows the caption on screen: each phrase wears the feeling its words arrive at, and a laugh or a sigh in it shows as a face. Each feeling word belongs to one face ([cue reader](../js/stakeholder-interview/expression-cues.mjs), [faces](../js/stakeholder-interview/scenario.mjs)):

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

  A feeling outranks a manner: `matter-of-fact, weary` wears `weary`. Other words in a direction (“voice cracking”, “counting on his fingers”) are for the voice alone. A direction that names no feeling, and is not a sound, stops the page from loading with the turn's name, because the face would stay behind the voice. A turn without directions keeps the single face named by `emotion`.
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

## What the browser renders

A scenario page loads its own dialogue graph and setting. The [conversation model](../js/stakeholder-interview/conversation.mjs) owns disclosure, search and evidence. The cast is always expanded. The [player](../js/stakeholder-interview/player.mjs) shows every applicable choice in one scrollable list, with unasked lines first. A student can scroll or tab through the list, search for a phrase, or filter by conversation move. Following a lead focuses its exact question in the list. Returning to a person recalls their latest exchange. **Could you say that again?** stays below the list, including at the introduction and with an empty search result. It repeats the displayed stakeholder line and leaves the history, notebook and open leads intact.

The bottom bar keeps **Quick notes** available during the conversation. That field and the full notebook edit the same richly formatted draft. Both accept formatted copy and paste and the note-editing shortcuts for bold, italic, underline, and lists. A complete “As a/an … I want to … So that …” story places each cue on its own line and bolds the cue phrases, preserving the writer’s capitalization. **Notebook** opens a larger writing space with formatting buttons, a formatted copy action, pinned evidence, conversation history, and review. The full notebook is available in plain text and Rich Text Format. The printed notebook includes the draft once.

**Finish and debrief** replaces the notebook with the [debrief](../js/stakeholder-interview/debrief.mjs). It shows the student's pinned quotes and notes, read-only, beside the closing questions. On a phone the evidence stays as a short pane above the questions. The questions stay closed until every stakeholder has answered at least one question, so they cannot prime an interview that has not happened; the debrief names who is still to interview. Answers are saved with the notebook, kept through a reset, included in the download, and printed in full after the notebook.

The [stage](../js/stakeholder-interview/stage.mjs) shows one large song character. With **Read dialogue aloud** enabled, arriving at someone the student has not yet asked anything plays “Hi” in the selected student voice, followed by the stakeholder’s authored introduction. That holds on a later visit and after a reload too. Students can browse the questions during the greeting or select one to start that exchange immediately. Returning to a stakeholder who has answered a question, or recalling an earlier exchange, shows the saved reply. Playback resumes when the student presses **Play**. A browser can refuse sound on a page nobody has clicked yet, as after a reload. The line then stays ready and starts with the student's first click or key press, with no error. A **Play** press that the browser still refuses is reported, and the captions carry the exchange ([playback](../js/stakeholder-interview/speech-playback.mjs)). The shared greeting adds no interview evidence.

The live view shows the location at the upper left and the stakeholder’s name and role at the upper right. Captions along the bottom identify the speaker. Long sentences appear a phrase at a time, and pausing holds the current phrase. When reading without audio, students can step through the question and reply with **Previous caption** and **Next caption**. The same controls let them read a missing recording. **CC** shows or hides captions in either mode and shares the preference with other narrations. Captions default to on, and students can change their size in **My Settings**. The notebook’s **Conversation history** keeps earlier exchanges available for review.

Students can play a single exchange on demand or request a repeat. **Playback speed** uses the saved narration setting for the briefing and both interview speakers. One audio element fetches each dialogue clip as needed. Once the learner has started sound in a visit, a background queue fetches the recordings they are likely to need next into the browser cache, two at a time: nearest first, where asking a question is one step and turning to another person is a step and a half: the current speaker's next questions and the greetings of people not yet spoken with, then the questions those answers would open and other people's first questions, and so on ([conversation model](../js/stakeholder-interview/conversation.mjs) `upcoming`, [queue](../js/stakeholder-interview/speech-preload.mjs)). Each exchange, change of speaker or voice replans the queue. It stays idle with sound off, before any sound has played, and under the browser's data-saver setting. The briefing fetches each beat only when it plays. The portrait follows the stakeholder’s audio clock and blinks while listening when scenery motion is enabled. With reduced motion, the head, eyes, and body stay still while the lips move gently during spoken replies. To change the greeting or repeat prompt, edit the shared lines and render the scenarios that use them. Each line uses one recording per student voice across the cast. [Shared student lines](../_data/interview_prompts.yml)

### Directing a stakeholder’s expression

A reply with spoken directions (`delivery`, `phrasing`) needs nothing more: the face follows them, as described under the scenario fields above. For a reply without directions, set `emotion` beside the turn’s `reply`, or `introEmotion` beside the stakeholder’s `intro`, to any face in that table. Omitted cues default to neutral, and the one face holds for the whole line. A face carries a head and eye posture as well as a mouth and brows, such as lowered eyes for `hurt` and a tilted head for `skeptical`. The stakeholder listens with a relaxed smile during the student’s recording. After a spoken reply the last feeling stays for a moment, and then the face eases back to that smile. A face takes about 0.6 seconds to turn and the head follows more slowly. A cue that arrives mid-turn carries on from the motion already on screen, and the body eases between listening and speaking, so nothing cuts ([portrait](../js/stakeholder-interview/portrait.mjs)). A hand gesture moves the arms and shoulders only: the head and the face belong to the feeling. Keep brows moderate when adding a face, because they move with every sentence. Reduced motion changes the face without moving the head, the eyes or the body, and settles at once.
