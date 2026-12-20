# Quality attribute scenarios video narration

The narration at the top of `SEBook/quality_attributes.md` teaches why quality attributes are the
load-bearing walls of an architecture and how to write a six-part quality attribute scenario. It
follows a real event, the November 2022 presale for Taylor Swift's Eras Tour on Ticketmaster, and
then writes scenarios for a ticket site of the lesson's own. It is a video narration
(`docs/video-narration.md`).
Script: `_data/narrations/quality_attribute_scenarios.yml`; visual package:
`_data/narration_visuals/quality_attribute_scenarios.json`; checks:
`_data/explainers/quality_attribute_scenarios_quizzes.yml`; notes:
`_data/explainers/quality_attribute_scenarios_notes.yml`; artwork:
`js/video-narration/quality-scenarios.js` (entry point), one scene module per part of the lesson
(`quality-scenarios-motivation.js`, `-parts.js`, `-qualities.js`, `-practice.js`),
`quality-scenarios-kit.js` (the six-part figure, scenario cards, requirement slips, gauges) and
`quality-scenarios-art.js` (the phone, the floor plan, people and bots), on the architecture kit,
the UML kit, and the wall kit, styled by `css/video-narration-quality-scenarios.css`,
`css/video-narration-quality-scenarios-art.css`, and, for pieces that only one scene module draws,
`css/video-narration-quality-scenarios-scenes.css`, on the `drafting-room` blueprint.

The six parts of a scenario keep one identity wherever they appear (`ScenarioKit.PARTS`): the
same order, names, and icons, in three pairs on three papers (source and stimulus on gold,
environment and artifact on violet, response and response measure on cyan), which are also the
lesson's three scenes about the parts and the recap's three pairs. Within a pair, parts differ by
shape and icon, never by color alone. The six-part figure follows the standard figure of the
scenario form (Bass, Clements, and Kazman 2013, Figure 4.1). A requirement as someone wrote it is
a typewritten slip whose flaw is underlined and named in words; a scenario is a card with six
rows.

Tests: the lesson is one of the architecture lessons in
`scripts/tests/architectural-style-narrations.test.js` and
`tests/architectural-style-narrations.spec.js` (with its own parts), and is listed in
`tests/narration-fullscreen.spec.js` and `tests/narration-navigation.spec.js`.

## Teaching design

- **Audience and goal.** Senior undergraduates who have built software in teams but have not yet
  had to defend a design against quality requirements. After the lesson, a student can (1) explain
  why quality attributes, unlike features, are decided by a system's structure, (2) explain why a
  quality word such as "fast" cannot be tested, (3) name the six parts of a scenario, the question
  each answers, and what goes wrong without it, (4) complete or repair a scenario for a new system,
  and (5) say what scenarios are used for (comparing designs, ranking, and testing a system before
  and during operation).
- **Running example.** The instructor asked for a real-world example. The lesson opens with the
  Eras Tour presale, using only figures from Ticketmaster's own statement: about 1.5 million
  invited fans, 3.5 billion total system requests (four times the previous peak), about 15% of
  interactions with issues, passcode validation errors that emptied carts, and over 2 million
  tickets sold that day. Every feature existed; what fell short was how well the features worked
  under that traffic, which is the lesson's definition of a quality attribute.
- **What is real and what is ours.** The statement does not say what the company's requirements,
  capacity plans, or architecture were. From the cue `words/scenario` on, the narrator therefore
  says that the ticket site, its design, and its numbers are the lesson's own ("ours, not
  Ticketmaster's"), and every architecture picture from `context/artifact` on is tagged "Our
  design, for illustration". The lesson never grades the real sale against its own thresholds and
  never names a cause for the real errors. The 600,000 fans in `words/untestable` are the lesson's
  arithmetic (40% of 1.5 million), and the thresholds (95% within 2 seconds, all within 30) are
  proposals, as the narration says.
- **The metaphor.** Features are furniture and quality attributes are load-bearing walls (the
  lecture's image). The floor plan is the one metaphor picture; it returns where the idea acts
  (`walls`, `changes/two_families`, `summary/recap_walls`). The speech states the mapping in
  plain words: features are the furniture, which "hardly depends on the structure", and quality
  attributes are the load-bearing walls, "which hold the building up". "Hardly" is deliberate:
  how cheaply a feature can be added is itself modifiability, which the next cue names as a wall.
- **Order.** Motivation (what the lesson is about, next to user stories; the presale; the
  definition of a quality attribute; furniture and load-bearing walls, with Twitter's rebuild as
  the real case of changing a quality late, and the trade-offs between qualities; a quality word
  that nobody can test). Six parts (a first draft of the scenario and the six parts named on it;
  stimulus and source; environment and artifact; response and response measure, and who decides
  the numbers; the finished sentence in the draft's place, and as a test). Any quality (availability, in two cues: the situation, then the response
  and its measure; modifiability, where developers carry out the response). Pitfalls (several
  stimuli; a number without a situation; a scenario mistaken for a feature). In practice (a quality
  as a collection of scenarios, ranked in a utility tree; service level objectives, load tests, and
  fault injection). Recap (the walls; a check of each part; the habit).
- **One thread through the six parts.** The first version opened the segment with one cue that
  defined all six parts over the bare figure, and the instructor could not tell "what is being
  talked about, why, and how this connects". The segment now starts from the vague requirement
  ("the site must handle high demand"), retells it as a first draft that is still vague ("on a
  busy morning, fans request tickets from the site, and the site answers them quickly"), and
  names the six parts on that draft: four describe the situation and two the expected outcome,
  and each part answers a question that the vague requirement left open. Every later cue sharpens
  one part of the draft, and the last scene sets the finished sentence in the draft's place. The
  pictures carry the same thread: the draft sentence with each phrase tagged by its part, then
  the six-part figure whose slots hold the draft's phrases until each is sharpened, with the
  part's question in the heading of its cue.
- **Each part with its reason and its mistake.** Every part is taught as the question it answers,
  its value in the worked scenario, why a design needs it, and the mistake that makes it useless:
  a stimulus without a number ("high demand"); a missing source (fans and bots treated alike); a
  missing environment (tested only in the kindest one); "the whole site" as the artifact; a design
  decision in the response; and a vague word or a bare average in the response measure, followed
  by its own cue on who decides the numbers (the stakeholders; until they agree, the numbers are
  proposals). The response and the response measure are told apart in one sentence ("The response
  says what happens, and the response measure says how well.").
- **Stimulus versus environment.** Students confuse the two when a performance scenario's
  environment only repeats its load, and the draft's "busy morning" invites exactly that (busy
  because of the fans?). The environment cue therefore asks "busy, but with what?" and answers
  that the fans are the stimulus, so the environment says what else is true. The lesson keeps them apart: the stimulus is the fans' requests
  (how many, how fast), and the environment is the state the system is already in (every service
  healthy, the site at its daily peak with every other event on sale). The prediction tests exactly
  this: a night test with the full stimulus on an idle system has the right stimulus and the
  kindest environment. Its answer states the lesson of that example first (a test counts only in
  the environment the scenario names) and only then the general rule about a missing environment.
- **Predictions.** Three, each answerable from what was taught or aimed at a likely wrong
  intuition: what the night test shows (environment), what is wrong with a response that names
  servers and a cache (a solution, not an outcome), and who carries out the response of a
  modifiability scenario (the developers). Each pauses four seconds, is answered by the next cue,
  and has a neutral heading until then.
- **The worked scenarios obey the lesson's own rules.** After a review found that an earlier draft
  put the retry tactic into a response, the responses name only outcomes (operators are alerted,
  every cart is kept, the checkout recovers). The modifiability change is a lottery sale, which
  needs code; an earlier draft lowered a ticket limit, which an administrator could change in a
  setting, so "the developers respond" would have marked the better answer wrong.
- **Vocabulary.** "Part" is reserved for the six parts of a scenario; pieces of a system are
  "components" or "piece". Quality requirements are "often called non-functional", and the lesson
  says why that name misleads.
- **Checks.** Every section ends in a check on a new system (a bike-share app, a food-delivery app,
  a video-call app, a campus parking app, an online exam platform, a bank, a streaming service, a library site, a
  payment kiosk, a payment team, a transcript download, a tutoring platform); the summary quiz follows one
  campus shuttle app through motivation, source, stimulus, a design decision in a response,
  environment, a development-time scenario, and averages. Distractors are confusions the narration
  answers: a feature with a number in it, an important feature taken for a load-bearing decision,
  a situation without a measure and a measure without a situation, a system state taken for a
  stimulus, a scenario that forbids its own stimulus, and a design decision offered as evidence. A
  reviewer who saw only the script and the checks without their keys solved every check; the items
  that reviewer could guess from surface cues (the only option with digits, a stem that printed
  its answer) or found ambiguous were rewritten, and the items that repeated a skill were replaced.
  The checks after `whole` and `smells` were written for the revised script (which part of a
  scenario tells a tester where to observe; how a scenario relates to the user story it qualifies).
- **Wording, after the instructor's review.** The first script was accurate, but it cast the
  student in roles ("You have a presale code", "you are the architect"), used label fragments
  ("The response: operators are alerted"), and gave little context. The revision follows the
  rules now recorded in the video-narration skill ("Spoken text and delivery"): the first cue
  places the lesson next to user stories and states its goal; the case is told about the fans,
  and the student is addressed only about the student; sentences are complete and joined by
  their reasoning; the first cue after each check re-anchors; and two cues end on a question that
  the next cue answers. Full sentences need more words, so the revision removed content instead
  of speeding up: the security scenario, the scenario as a guide for design, tactics, and
  architecture evaluation (tactics have their own chapter, `SEBook/architectural_tactics.md`). The
  availability scenario, which one cue had told in 55 words, now takes two.
- **Second review of the wording.** A reviewer who saw only the revised script, the rules, and the
  sources table found sentences that did not hold up for a careful listener, and they were
  reworded: an average that could not have hidden its slow request (twenty requests, one of a
  minute, average above two seconds; now ninety-nine at one second and one at a minute, average
  under two); "every other event", which a listener can hear as every second event (now "all its
  other events"); a missing-environment moral drawn from an example whose scenario did name its
  environment; a source "by convention" that left open why the promoter is not the source; an
  availability scenario that a listener could take for the cause of the real errors (the cue now
  says that the cause is unknown); "the queue barely moved", which went further than the company's
  statement; and a service level objective quoted as a number without a situation, right after
  the lesson called that a flaw (the cue now says it is checked under whatever load the live
  system meets). Most "Therefore" and "However" became "So" and "But", which is how a person says
  them. The reviewer also found five knowledge checks whose key or feedback rested on something the
  narration had not said before that check; they were corrected.
- **Delivery.** Every cue directs the voice (`delivery`, `phrasing`;
  `docs/narration-format.md`, "Directing the voice"). The lesson uses seven deliveries by the job
  of a cue: `warm, welcoming` (the opening), `conversational, warm` (the cases), `conversational,
  curious` (questions and predictions), `clear, calm, deliberate` (definitions), `calm, explaining`
  (mechanisms), `thoughtful, a little slower` (answers and conclusions), and `warm, encouraging`
  (the close). At most two phrases per cue carry a tag: the term at its definition, the word a
  contrast turns on, or the answer to the question just asked. Ordinary cues are followed by 0.7 s
  of silence, a question answered by the next cue by 1.2 s. Nobody has listened to the render:
  Whisper confirms the words, and an audition measured that tagged words come out longer, but
  whether it sounds like a person teaching is the instructor's judgment.
- **Length.** 46 cues in 13 scenes, about sixteen minutes: the new opening of the six-parts
  segment added three cues and replaced one. The instructor decided to keep the sixteen minutes
  instead of cutting content to return to fifteen, so do not trim the lesson for length alone. An earlier draft also covered a cloud region's
  outage, general scenarios, and the real sale held against the lesson's security measure; they
  were cut to keep the lesson near fifteen minutes. General scenarios remain in the chapter text
  (`SEBook/requirements.md`).
- **Speech.** No authors, books, or dates are spoken. Real companies are named where a fact is
  theirs (Ticketmaster, Twitter, Netflix).

## Sources

The narration states ideas without naming sources; this is where each comes from, for maintainers.
"SAiP" is Bass, Clements, and Kazman, *Software Architecture in Practice*, 3rd edition.

| Claim in the narration | Source |
|---|---|
| About 1.5 million fans were invited; bots and fans without codes arrived too; 3.5 billion total system requests, four times the previous peak; about 15% of interactions had issues; fans lost tickets they had carted when the validation of their code failed; some fans waited a long time in the queue; over 2 million tickets sold that day; historically about 40% of invited fans show up | Ticketmaster, "Taylor Swift \| The Eras Tour Onsale Explained", November 19, 2022 (business.ticketmaster.com). The statement gives no visitor count, no capacity plan, and no cause for the passcode errors, and the narration claims none. |
| A quality attribute is a measurable property that indicates how well a system serves its stakeholders | SAiP, chapter 4 (a measurable or testable property of a system that is used to indicate how well the system satisfies the needs of its stakeholders). |
| The same features fit in almost any structure, even one giant room | SAiP, section 4.2 (functionality does not determine architecture; a single monolithic blob would do). |
| Performance depends on how components communicate and share resources; availability on which components have a spare; modifiability on how responsibilities are divided; security on which components may reach which data; these are decisions about structure | SAiP, section 2.1; quality attributes as load-bearing walls: CS 130 lectures and `SEBook/quality_attributes.md`. Availability through spares: SAiP, chapter 5 (redundancy tactics). |
| During one World Cup, about 2,000 tweets per second made Twitter unstable; one large application and its single database were replaced by smaller services; three years later it handled a peak above 140,000 tweets per second | Twitter Engineering, "New Tweets per second record, and how!" (August 2013), read through InfoQ, "Scaling Twitter" (August 26, 2013): peaks of about 2,000 tweets per second around the 2010 World Cup caused major stability problems; the monolithic Ruby on Rails application with a single master MySQL database became JVM services; a peak of 143,199 tweets per second in August 2013. The original post refused automated fetching, so the InfoQ summary is the source that was read. |
| Qualities constrain each other; no design maximizes all of them | SAiP, section 4.3 (quality attributes can never be achieved in isolation). |
| It is meaningless to call a system "fast" or "modifiable" without saying for which load or change | SAiP, section 4.3 (the definitions provided for an attribute are not testable; every system is modifiable with respect to one set of changes and not another). |
| A scenario is one concrete situation plus a measurable outcome, in six parts; the six definitions | SAiP, section 4.4 and Figure 4.1. |
| The source changes how the system should treat a request; bots need a scenario of their own | SAiP, section 4.4 (a request from a trusted user does not undergo the same scrutiny as one from an untrusted user). |
| The environment is the state the system is already in; normal operation, peak load, overload, startup, degraded | SAiP, section 4.4 (the environment acts as a qualifier on the stimulus) and Table 8.1 (operational modes: normal, emergency, peak load, overload); Table 5.3 (startup, degraded operation). |
| The artifact is often the whole system, sometimes one piece | SAiP, section 4.4. |
| The response is carried out by the system for run-time qualities and by the developers for development-time qualities; in a modifiability scenario the source is whoever makes the change, the response is to make, test, and deploy it, and the measure is cost | SAiP, sections 4.4 and 7.1, Table 7.1, Figure 7.1. |
| A design decision does not belong in a scenario, whose purpose is to let you compare such decisions | SAiP, section 4.5 and Figure 4.3 (a tactic is a design decision that influences the response; the designer weighs the trade-offs); `SEBook/requirements.md`, "Requirements vs. Design". |
| An average can hide a slow request (ninety-nine requests at one second and one at a minute average under two seconds); state a percentile and a limit | Beyer et al., *Site Reliability Engineering* (2016), chapter 4 (a simple average can obscure tail latencies; percentiles are preferred to the mean). SAiP's own sample performance scenario (Figure 8.1) uses an average latency of two seconds, so the narration calls an average a weakness, not an error. |
| The numbers in a measure come from the stakeholders, because a stricter measure costs more to build | `SEBook/requirements.md`, "What Makes a Scenario Testable"; SAiP, section 4.3 (achieving one quality affects others, so a stricter target has a cost). |
| A scenario is a test: source and stimulus say what to generate, and so on | `SEBook/requirements.md`, "What Makes a Scenario Testable"; SAiP, section 4.4 (measurable so that the requirement can be tested). |
| Events, faults, and attacks are all stimuli, so the same six parts fit every quality attribute | SAiP, section 4.3 (each community's vocabulary; a denial-of-service attack is claimed by four communities) and section 4.4 (a common form; the book adds that it is occasionally a force-fit, which the narration leaves out). |
| Availability: the stimulus is a fault, and its source can be a component of the system; alert, keep, recover; an availability measure covers detection, repair, and loss | SAiP, section 5.1 and Table 5.3 (internal or external source; notify appropriate entities and recover; time to detect the fault, time to repair). The scenario and its numbers are the lesson's own. |
| Two families: run-time and development-time qualities | SAiP, section 4.3. |
| Several stimuli in one scenario; a number without a situation; blanket claims | `SEBook/requirements.md`, "Common Mistakes"; `SEBook/quality_attributes.md`, "Common Specification Smells". |
| Quality requirements qualify functions; "non-functional" misleads | SAiP, section 4.1 (qualifications of the functional requirements or of the overall product, which is why the narration says "most of them qualify a function") and section 4.3. |
| A quality is a collection of scenarios | SAiP, section 4.4. |
| Rate each scenario by its importance to the stakeholders and its difficulty for the architecture; architects arrange the ratings in a utility tree | The sources differ. SAiP, section 16.4, rates business value and architectural impact; ATAM (Kazman, Klein, and Clements 2000; SAiP, chapter 21) rates importance and difficulty. The narration follows the chapter's wording (`SEBook/requirements.md`: how much a scenario matters to the stakeholders and how hard it is to achieve). The tree's levels (qualities, refinements, scenarios) are on screen. |
| A service level objective is a response measure checked continuously, under whatever load the live system meets: 99% of requests within 100 milliseconds | Beyer et al. 2016, chapter 4 ("99% of Get RPC calls will complete in less than 100 ms"). The narration says "under whatever load the live system meets", because the lesson has just called a number without a situation a flaw. |
| A stimulus can be created on purpose: a load test simulates the fans, and fault injection, like Netflix's Chaos Monkey, shuts down servers | Netflix, Chaos Monkey documentation (netflix.github.io/chaosmonkey): each weekday, it may terminate an instance of each group at a random time between 9 AM and 3 PM. |

References:

- Bass, L., Clements, P., and Kazman, R. (2013). *Software Architecture in Practice*, 3rd ed. Addison-Wesley.
- Beyer, B., Jones, C., Petoff, J., and Murphy, N. R. (2016). *Site Reliability Engineering.* O'Reilly.
- Kazman, R., Klein, M., and Clements, P. (2000). *ATAM: Method for Architecture Evaluation.* CMU/SEI-2000-TR-004.
- Ticketmaster (2022). "Taylor Swift | The Eras Tour Onsale Explained."
- Dürschmid, T., and Kim, M. *CS 130 Software Engineering*, UCLA, software architecture lectures.
