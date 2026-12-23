# User Stories video narration

The narration at the top of `SEBook/userstories.md`, *Build the right thing*,
teaches user stories through one student team's campus lost-and-found app. It
follows three parts: why teams write user stories, what each part of a story
means, and how the six INVEST criteria show where a story will cause trouble.
It is a video narration (`docs/video-narration.md`). Script:
`_data/narrations/user_stories.yml`; visual package:
`_data/narration_visuals/user_stories.json`; checks:
`_data/explainers/user_stories_quizzes.yml`; notes:
`_data/explainers/user_stories_notes.yml`; artwork:
`js/video-narration/user-stories.js` (entry), `user-stories-kit.js`,
`user-stories-art.js`, and one module per group of scenes
(`user-stories-motivation.js`, `-anatomy.js`, `-invest.js`, `-ready.js`,
`-guidelines.js`), on the wall kit and the story kit, on the `story-wall` backdrop it shares with
the Scrum lesson and with the chapter's song. The final knowledge check
continues to that song, *Invest in Your Stories*.

## Teaching design

**Audience and aim.** UCLA upper-division computer science undergraduates
who can build a small app but have never written requirements. After the
lesson a student can (1) explain why a team writes small, informal stories
from the user's point of view; (2) name what the role, the action, the goal,
and the acceptance criteria each tell the team; (3) find which INVEST
criterion a story misses, say what that costs the team, and choose the fix;
and (4) treat INVEST as guidelines whose answers depend on context. The
evidence is the checks: every section check and the summary quiz ask for
these on products the lesson never showed.

**Running example.** Reunite, a campus lost-and-found app, chosen with the
instructor over a pickup-game finder and a study-group finder. It is original
to this lesson and repeats no example of the chapter, the song, or another
lesson. It was chosen because its three kinds of users want different things
from the same app, which is what the role of a story is for: the student who
lost an item (stressed, on the move), the student who found one (between
classes, thirty seconds to spare), and the desk worker (a box of forty water
bottles and a line of people).

**Arc.** The first sentence says what the opening is for ("the problem that
user stories solve"), and then the learner is in the user's place: you lose
your student ID forty minutes before a midterm, the app offers a search box
over a list of found items, and you learn later that the ID was handed in
four minutes after your last search and sat at a desk all day. The app worked
as its requirement said ("item search"); nobody had asked who would use it or
why. The narration then turns to the team, where the learner will be as a
software engineer. One story, the **alert story**, runs through the rest:

- It is written one part at a time. The team's first action keeps the old
  feature ("I want to search the found items"); testing that action against
  the goal ("so that I can get it back as soon as possible") replaces it with
  an alert. That is the lesson's demonstration of what the goal is for.
- Two teammates build the three-line card, one alert the next morning, one
  within a minute, and both can claim to have built it. Acceptance criteria
  close the question, and what they do not list (proving the ID is yours)
  falls outside the story and gets its own card.
- It returns in INVEST: as the unavoidable dependency that is written on the
  card (Independent), as a shorter criterion that passes without helping
  anyone (Valuable), and as the story whose dependency has shipped
  (guidelines). The card for proving ownership returns as the story nobody
  can size (Estimable).

**Voice.** The script is written to be heard once, by a student who is
meeting requirements for the first time, in the instructor's lecture voice:

- Every cue is made of full sentences, and its first sentence picks up the
  thought the previous cue ended on. A scene that follows a knowledge check
  starts by saying where the lesson is now ("A user story is one sentence
  with three parts", "The team keeps writing stories, and soon the wall is
  full of cards").
- Reasons are said where a rule is stated ("This matters because the team
  wants to build the most valuable story first"), with the instructor's own
  connectives: Therefore, However, Fortunately, For example, That means.
- The opening puts the student into one scene they recognize (a lost ID
  forty minutes before a midterm), told in full sentences, and says what the
  scene is for before it begins. After it, the script addresses the student
  as the student they are and the software engineer they will be, and
  assigns no part to play: the first version's "Now switch seats: you're on
  the team" is gone. The video-narration skill allows such a scene once or
  twice in a lesson, never as filler or as a transition.
- Questions are real questions that the next sentence answers or the learner
  predicts ("Why did the team build a search box?", "Would any user notice
  if the team dropped it?").
- A doubt a student is likely to have is answered when it arises ("This
  short card is not enough to build a feature, and it is not meant to be").
- The script was rewritten to these rules after the instructor heard the
  first version. A reviewer who read it against the instructor's writing and
  lecture style proposed 29 rewordings, most of which added a missing reason
  or said a step the picture shows; and a reader who saw only the new script
  again answered every check.

**Delivery.** Every cue says how it is performed, with the `delivery` and
`phrasing` fields of the narration format (`docs/narration-format.md`):

- `delivery` is chosen by the cue's job, so that cues do not all sound the
  same: `conversational, warm` for the story, `conversational, curious` for
  a cue that asks the viewer something, `clear, calm, deliberate` for a
  definition, `calm, explaining` for a mechanism, and `thoughtful, a little
  slower` for a conclusion or the answer to a prediction. The opening cue
  keeps the voice's own direction.
- `phrasing` leans on at most two phrases per cue, each one to three words
  long: `<stress>` on the words the cue turns on ("who", "why", "define the
  scope"), `<emphasis>` on a second key term, and `<slow>` on the one
  defining phrase of a definition ("in any order", "useful by itself").
- A cue that no check follows ends with a pause of 0.7 seconds.

These choices follow an audition of 48 clips rendered with the lesson's
voice (four sentences, six variants, two takes). Measured against the
undirected take: a tag makes a short phrase 15 to 45% longer and up to two
semitones higher, a long phrase hardly changes, and three tags in one cue
dilute each other; an opening direction shifts the register a little;
`[pause]` adds less than a tenth of a second, so a real pause is a cue
boundary with `pause_after`; and no direction changes the pace, which Drama 3
copies from the voice's reference clip. In the rendered lesson the tagged
phrases are 20% longer than the same words untagged (median of 72 phrases),
and the voice speaks 170 words per minute, against about 173 in the first
version. A word that ends a clause before a colon did not respond to any tag
("the role is empathy: ..."), so that sentence was reworded to end on the
word ("The role serves one purpose: empathy."). Nobody has judged the result
by ear yet; the measurements only show that the directions take effect.

**Each INVEST criterion** gets the same three beats, so the six can be
compared: its definition and what it protects, a card from Reunite's wall
that misses it, and the fix. Each example card is built to miss only the
criterion it shows:

| Criterion | Card that misses it | Why only this criterion | Fix shown |
|---|---|---|---|
| Independent | "Build the report screen" and "Save reports to the database" | Split by layers, so each waits for the other. (The chapter files the same split under Independent and notes that neither half is valuable alone; the narration speaks only of the waiting, to keep the two criteria apart.) | One thin slice through every layer; and, for the alert story's dependency that cannot be avoided, a "Depends on" line on the card |
| Negotiable | "... pick the drop-off desk from a dropdown list ..." | A screen layout is a design decision; the story is otherwise valuable, small, familiar work, and checkable | State the need ("say where I left it"); the conversation finds a better design (the nearest desk, one tap); a truly required technology is a constraint outside the story |
| Valuable | "As a developer, I want a script that fills the app with sample items ..." | Names no technology, is small, sizable, and checkable; only developers gain | Treat it as a task inside a story that needs it |
| Valuable | The alert story with the criterion "Then I get an alert that says Your item was found" | The check passes, but the criteria stop short of the goal | Extend the criterion to the goal (name the pickup desk) |
| Estimable | "... check that someone claiming an item really owns it ..." | The rule exists and is objective, so the story stays testable; the team just does not know it | Ask the people who know; for a technical unknown, a spike; for a card that is too big, split |
| Small | "... manage the lost-and-found box" | Three familiar pieces of work hidden in one word | Split into stories that are each still valuable; combine crumbs |
| Testable | "... reporting it to be quick and easy ..." | Building one form costs about the same under any reading, so it stays estimable | A Given, When, Then criterion with a number |

**Metaphors.** Each idea has one picture, reused wherever the idea acts, and
the speech links it in passing: a user story is an index card; scope is a
dashed frame around what the acceptance criteria list; the goal is a flag an
action reaches or stops short of; INVEST is a row of six lamps that keeps its
place through all its scenes, a check arriving on each letter as its scene
ends; splitting by layers against slicing a cake straight down; a design
decision stamped "How?"; a dial that wanders in fog until the unknown is
cleared; a sprint box, several stories in a trench coat, and crumbs; Given,
When, Then panels that end in Pass; a lens (INVEST as guidelines) and a
balance (Smaller against Still valuable). The INVEST pictures are the
song's, so the video and the song share them.

**Predictions.** Three, each answerable from what the lesson has taught or
against a likely first intuition: which of two builds the three-line card
asked for (both: the card leaves it open); whether a passing check means you
can go and get your ID (no: the criterion stops short of the goal); and
whether the alert story is independent once its dependency has shipped (yes:
the card is the same, the situation changed).

**Checks.** Every section except the opening and the INVEST overview ends
with one check on a product the lesson never showed. The summary quiz asks
eight questions about a campus gear desk app. Several carry a surface cue
that points the wrong way (a staff member's role on a card that helps only
developers; a dependency that has shipped), so they test the criterion and
not the keyword. A reviewer who saw only the script solved every check
without the keys; the items it marked as guessable were rewritten (a second
option with a number in the Testable check, plausible wrong reasons in place
of strawmen).

### Where each check's answer is taught

| Check | Key rests on | Each wrong option is rejected by |
|---|---|---|
| `why` | `why/conversation` (a promise to talk; details from a conversation) | `why/feature_list` (a list names pieces of the app), `why/benefits` (not a contract) |
| `role` | `role/who`, `role/empathy` | `role/who` ("a user" hides three kinds of users), `role/real_user` (a real user or customer, not the system) |
| `goal` | `goal/circular` (a real goal names what the person is trying to achieve) | `goal/circular` (a weak goal repeats the action), `goal/want` and `goal/so_that` (the action is what the software does; the goal is behind it) |
| `criteria` | `criteria/scope`, `criteria/line` (what is not listed is outside the story) | the same two cues |
| `independent` | `independent/layers` | `independent/depends` (writing it down is for a dependency that cannot be avoided), `independent/any_order` |
| `negotiable` | `negotiable/dropdown`, `negotiable/better` | `negotiable/better` (a database, an algorithm: all of that is how), `negotiable/no_design` (the story captures what the user needs) |
| `valuable` | `valuable/reach` | `valuable/reach` (criteria set the scope), `valuable/value` (useful by itself) |
| `estimable` | `estimable/proof` | `estimable/spike` (a spike is for a technical unknown; split a card that is too big) |
| `small` | `small/crumbs` | `small/crumbs` (don't cut too far), `small/manage` (splitting is for a story that hides several) |
| `testable` | `testable/number` | `testable/vibe`, `criteria/line` (criteria describe what the user sees, never how the code works) |
| `guidelines` | `guidelines/good_enough`, `independent/depends` | `guidelines/lens` (not a law, no grade), `independent/depends` (don't hide it) |
| summary 1 to 8 | `why/definition`; `role/*`; `criteria/given_when_then` and `criteria/line`; `negotiable/better`; `valuable/developer`; `estimable/spike`; `guidelines/flip` and `guidelines/tradeoff`; `guidelines/tradeoff` | the cues listed for the matching section check |

## Sources

The narration states ideas without naming sources, as every narrated lesson
does. This table is where each comes from, for maintainers. "L130" is CS 130
Lecture 1, *Introduction & Requirements* (slide numbers of the 2027 deck);
"L35" is CS 35L Lecture 1, *Introduction & User Stories*, which holds the same
user-story slides. Both decks and the chapter were read for this lesson. The
books and articles are cited as the chapter cites them (its `{% cite %}` keys)
and were not re-read here, so they are given without page numbers.

| Scene / cue | What the lesson says | Source |
|---|---|---|
| `intro/twist`, `intro/seats` | A system can be built right and still not be the right system; requirements are how a team finds out what to build | L130 slide 45 ("Requirements elicitation ensures we build the right system"), slide 46 (requirements analysis: what should be built; testing: did we build the right system) |
| `why/feature_list` | A list of features leaves out who needs each one and why | Chapter, "Format" (the story structure identifies the who and the why) |
| `why/definition` | A user story is a small, informal description of a requirement from the user's point of view; it describes functionality | L130 slide 49 ("User Stories are an Informal Description of Requirements from the User's Perspective"); chapter intro; chapter, "What to do when the user really needs the specific technology" (stories document requirements that concern functionality) |
| `why/conversation` | The card is a promise to talk; details come from a conversation | Chapter intro (placeholders for a conversation) and "Negotiable" (card, conversation, confirmation; the card is a token promising a conversation), citing `cohn2004user` and `Wake2003INVESTinGoodStories` |
| `why/benefits` | The user's view, flexibility, and a trail from tasks and commits back to stories | L130 slide 57, "Benefits of User Stories": user-centricity, flexibility and agility, traceability of requirements (tasks linked to the story in commit messages or pull requests) |
| `role/*` | Name a specific role, not "a user"; the role lets the team understand whom it builds for | Chapter, "Format", "Be specific about the actor"; `cohn2004user` on user roles. Empathy as the purpose of the role is the lesson's emphasis, requested by the instructor |
| `role/real_user` | The role is a real user or customer, never the system or the developer | Chapter, "Valuable" (value to the customer, purchaser, or user, not the development team); L130 slide 49 uses "As an airline", a customer, which is why the narration says "user or customer" |
| `goal/want`, `goal/so_that` | "I want" holds the main requirement; "so that" holds the goal | L130 slide 49 (As a [user role], I want [to perform an action], so that [I can achieve a goal]); chapter, "Format" |
| `goal/circular` | A "so that" that repeats the action explains nothing | Chapter, "Common mistakes in user stories" ("So that..." is circular or merely restates the feature) |
| `criteria/*` | Acceptance criteria define the scope of a story, in Given, When, Then form; testable outcomes, not implementation | L130 slides 50 and 51 ("Acceptance Criteria Define the Scope of a User Story using the Given ... When ... Then Format"; pre-condition, action, post-condition); chapter, "Acceptance Criteria" (specific enough to be testable, not prescriptive about implementation) |
| `invest/*` | Six criteria: Independent, Negotiable, Valuable, Estimable, Small, Testable | L130 slide 52; chapter, "INVEST"; `Wake2003INVESTinGoodStories` |
| `independent/*` | Developed and released in any order; an unavoidable dependency is referenced explicitly; splitting by layers creates dependencies; slice vertically | L130 slide 52 (including "depends on user story 4"); chapter, "Independent" (flexible prioritization; Example 2, technical splitting; "Independence is not always achievable"), citing `cohn2004user` |
| `negotiable/*` | The need without design decisions; a required technology is a constraint | L130 slides 47, 48 (requirements and design decisions; premature constraints block better options), 52, 54 ("HTTPS is a design decision, not a user need"); chapter, "Negotiable" and "What to do when the user really needs the specific technology" |
| `valuable/value`, `valuable/developer` | Value to a user, useful on its own; developer-only work is not a story | L130 slide 52; chapter, "Valuable" (Example 2 and the quick check on structured logging) |
| `valuable/thin`, `valuable/reach` | A story whose acceptance criteria stop short of its goal is not valuable | L130 slide 55 ("Only seeing an enroll button is not valuable. The scope defined by the acceptance criteria is too small."); chapter, "Valuable", Example 1, and the FAQ on acceptance criteria deciding INVEST |
| `estimable/*` | A rough estimate, good enough to plan; missing domain knowledge is fixed by a conversation, missing technical knowledge by a time-boxed spike, too big by splitting | L130 slide 52; chapter, "Estimable" (the three barriers and their fixes), citing `cohn2004user` |
| `small/*` | Fits in one sprint; split into stories that are still valuable; too small is a problem too | L130 slide 52 ("cannot be split into smaller user stories that still satisfy other INVEST criteria"), slide 53; chapter, "Small" (compound stories, "manage" as a signal, the "bag of leaves") |
| `testable/*` | Confirmed by acceptance criteria written beforehand; vague words cannot be tested; quantify | L130 slides 52 and 56; chapter, "Testable" (weasel words, quantify adjectives, Given / When / Then) |
| `guidelines/*` | INVEST depends on context; Small and Valuable trade off; good enough beats perfect; a card can miss more than one criterion | Chapter, "INVEST" (the note on context-dependence) and FAQ ("Is there often a tradeoff between Small and Valuable?"); L130 slide 56 (one story missing two criteria) |
| `summary/limits` | Qualities of the whole system and the logic of safety-critical systems need other kinds of requirements | L130 slides 58, 59, "Limitations of User Stories" (formal requirements, safety-critical systems, quality attribute requirements); chapter, "Limitations" |

### Where the lesson differs from the lecture and the chapter, on purpose

- **Examples.** The lesson uses none of the lecture's or the chapter's
  stories. The instructor's four "Which INVEST criterion is violated?" stories
  (course-tool integration, HTTPS, the enroll button, handwriting
  recognition) stay available for class; the enroll-button idea (criteria too
  small for the goal) is taught with the alert that does not say where the
  item is.
- **One criterion per card.** The lecture's fourth story misses two criteria
  at once (Testable and Estimable). The lesson's cards each miss one, so the
  criteria can be told apart, and it says in `guidelines/good_enough` that a
  card may miss one criterion "or even two".
- **Independent.** The lesson shows the dependency that comes from splitting
  by layers and the order dependency that cannot be avoided. It leaves out the
  chapter's overlap dependency (two stories that promise the same behavior).
- **Left out.** The purchaser's value as distinct from the user's, IRACIS,
  story mapping, splitting patterns beyond "split into stories that are each
  still valuable", the Quality User Story framework, and research on user
  stories in practice. The chapter covers what it needs of these.
- **No history or attribution in speech.** The origin of the format and of the
  acronym is not narrated.

## Verification notes

- The reviewer's blind solve, and the changes it led to, are summarized under
  "Checks" above.
- `scripts/tests/user-stories-narration.test.js` holds the lesson's teaching
  contract (parts, cue length, predictions, checks, notes, wiring);
  `tests/user-stories-narration.spec.js` poses every cue in both themes and
  runs the stage's placement and contrast checks.
- Every cue's resting pose shows its whole picture, because the notes handout
  and viewers with animation off see only that pose. A piece that the
  animation moves away stays in the picture in its end state: the emptied
  trench coat beside the stories it hid, the crumbs above the story that
  combines them.
- The handout prints the pictures as vector graphics. This is the first
  narration to use the story kit's lamps, cake, dial, trench coat, and
  criterion panels, whose gradients print as bitmaps; their flat stand-ins
  are in the print block of `css/video-narration-notes.css`, and the lesson's
  own pieces have theirs in the print blocks of its stylesheets.
