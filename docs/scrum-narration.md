# Scrum video narration

The narration at the top of `SEBook/process/scrum.md` teaches Scrum's theory,
roles, artifacts, and events by following one sprint of a student team. It is
the first video narration (`docs/video-narration.md`). Storyboard:
`_data/narrations/scrum.yml`; checks: `scrum_quizzes.yml`; artwork:
`js/video-narration/scrum.js` and `scrum-kit.js` with
`css/video-narration-scrum.css`.

## Sources

See [the shared format](narration-format.md). Spoken `say` cues and teaching
text live in the YAML; diagrams, code/animation state, and renderer settings
live separately in `_data/narration_visuals/scrum.json`.


The narration states ideas without naming sources (as the narrated lessons
do); this is where each comes from, for maintainers.

| Claim in the narration | Source |
|---|---|
| Scrum is the most popular way agile teams work | CS 130 lecture 16, slide 3, citing the State of Agile 2024 report (63% of agile teams use Scrum). |
| Plan everything up front versus a loop of plan, build, show, improve | Lecture 16, title slide (waterfall versus agile development). |
| Empiricism; problems too complex for analysis alone | Lecture 16, slide 5; Scrum Guide 2020, "Scrum Theory". |
| Transparency, inspection, adaptation and how they depend on each other | Lecture 16, slides 6 to 9; Scrum Guide 2020. "Inspection without transparency is misleading" and "inspection without adaptation is pointless" paraphrase the guide. |
| Cross-functional and self-managing (self-organizing in the lecture); no sub-teams or hierarchies; three accountabilities | Lecture 16, slides 10 to 12; Scrum Guide 2020, "Scrum Team". The guide's 2020 term is self-managing; the lecture says self-organized. |
| The Developers' four accountabilities | Lecture 16, slide 13; Scrum Guide 2020, "Developers". |
| The Product Owner: maximizes value, one person, talks with customers, writes and orders stories, checks acceptance criteria, answers questions | Lecture 16, slide 14; Scrum Guide 2020, "Product Owner". |
| Three traps for Product Owners and their fixes | Lecture 16, slides 15 and 16 (Hajdarevic, The Role of Product Owners: an empirical investigation). |
| The Scrum Master: coach, effective and timeboxed events, removes impediments, shields the team; not a product or project manager | Lecture 16, slides 17 to 19 (Noll, Razzak, Bass, and Beecham, A Study of the Scrum Master's Role, PROFES 2017); Scrum Guide 2020, "Scrum Master". |
| The tension between internal and external quality | Lecture 16, slide 20. |
| Product Backlog: emergent, ordered, single source of work, user stories with acceptance criteria, refinement, Product Goal | Lecture 16, slide 22; Scrum Guide 2020, "Product Backlog". |
| Sprint Backlog: why, what, how; by and for the Developers; scope renegotiated, Sprint Goal fixed | Lecture 16, slide 23; Scrum Guide 2020, "Sprint Backlog". |
| Increment: stepping stone, additive, verified, usable; Definition of Done; unfinished work returns to the Product Backlog | Lecture 16, slide 24; Scrum Guide 2020, "Increment" and "Definition of Done". |
| Sprint: fixed timebox, usually two to three weeks, at most a month, back to back, contains the other events, no changes that endanger the Sprint Goal | Lecture 16, slide 4 (two to three weeks); Scrum Guide 2020, "The Sprint" (one month or less). |
| Sprint Planning's three topics, planning poker, tasks of a day or less | Lecture 16, slide 26; Scrum Guide 2020, "Sprint Planning". |
| Daily Scrum: fifteen minutes, standing, same time and place, the three questions many teams use, not a status report | Lecture 16, slide 27; Scrum Guide 2020, "Daily Scrum" (same time and place; the 2020 guide no longer prescribes the three questions, so the narration says "many teams"). |
| Sprint Review: inspect the outcome with stakeholders, working session with live demos, Product Owner assesses value, Product Backlog adjusted | Lecture 16, slide 28; Scrum Guide 2020, "Sprint Review". |
| Sprint Retrospective: individuals, interactions, processes, tools, and the Definition of Done; most helpful changes | Lecture 16, slide 29; Scrum Guide 2020, "Sprint Retrospective". |
| User stories focus on features, so qualities slip through; put quality checks in the Definition of Done | Lecture 16, slides 41 and 42 (Rahman, Cysneiros, and Berry, SAC 2024). |

The lecture's scaling section (SAFe, Scrum of Scrums, Conway's law) and its
research on team effectiveness are not narrated; the chapter text covers
scaling.

## The example

Hall Hopper, a student team's app that shows tonight's dining-hall menus and a
crowd meter for each hall, was chosen with the instructor over a co-op mobile
game and a study-group finder. Its sprint gives every Scrum element a concrete
moment: the Product Owner talks with students and dining staff, a data
agreement with the legal office is the impediment, the Sprint Review turns
student feedback into backlog items, and a screen-reader user's feedback leads
the retrospective to change the Definition of Done. The intro shows the
finished app, whose crowd levels are words as well as bars; the sprint's first
version shows a colored dot only, which is the gap the review uncovers and the
new backlog item fixes. The top story's acceptance criterion therefore says
"Then every hall shows how crowded it is", which the dot meets, so that the
story is rightly Done and the gap is one that nobody checked for. The hall names
are invented.

The summary quiz uses a new team (a study-room booking app), so the checks test
Scrum rather than recall of the example.

Every section with a quiz ends with `pause_after: 2.5` on its last cue,
including the summary. The audio finishes all words, then holds the final
picture in silence. The shared player opens the check 0.3 seconds before the
section boundary, leaving about 2.2 seconds to inspect the picture at normal
speed (1.1 seconds at 2x) without starting the next section's speech. Keep the
audio, captions, and timing manifest together when regenerating this pause.

## The pictures

Every cue is a scene on the animated stage, in one visual language: paper
cards and notes on a team-room wall, list cards, role badges, stickers, and a
few objects for ideas, such as empiricism's pillars holding up a temple, a
balance weighing internal against external quality, and a board whose
columns and arrows trace a backlog item. The recap reuses those objects. The
wall follows the site's light or dark mode.

## Revision of the narration (December 2026)

The spoken script was revised to the rules in the video-narration skill, section
1a, after the instructor's review of the Quality attribute scenarios lesson. The
scenes, cue ids, and their order are unchanged; the choreography's word anchors,
the notes, and the knowledge checks were carried along.

- **Orientation and the opening.** The dining-hall scene stays (the instructor's
  own example of role-play worth keeping), told in full sentences, and its cue
  now ends on what the student will know by the end; the second cue sets Scrum
  against planning everything up front.
- **Full sentences instead of labels.** "Pillar one, transparency:", "Artifact
  two:", "Topic one:", "Player one:", "Prediction time.", "Quick recap." and
  similar fragments became sentences; closing slogans ("Great teams balance
  both.", "That's empiricism, built right into the calendar.") became
  consequences.
- **Re-anchoring.** The first cue after each knowledge check says where the
  story stands (the roles after the theory, "someone has to decide what is worth
  building", "After the roles come the artifacts, which make the work visible").
- **Examples said, not only shown.** The wrong-hall bug (inspection), pairing up
  on the meter (Daily Scrum), and the Product Owner's verdict (Sprint Review).
- **Reasons and misconceptions.** Why the Scrum Master is mistaken for a boss
  ("despite the title"), why the Daily Scrum looks like a status report, why the
  photos can be dropped but the Sprint Goal stays (the goal is about crowds), and
  why the goal stayed locked (no changes that endanger it). The retrospective's
  question about the screen-reader problem is now a real question with a pause.
- **Accuracy.** The Developers have four accountabilities, as the Scrum Guide
  says, not three; the third speed of learning is "over many sprints toward the
  Product Goal"; qualities "often" slip through user stories; the Definition of
  Done is named as the Increment's commitment, and the summary pairs each
  artifact with its commitment.
- **Predictions.** Both say "take a moment to predict" and no longer ask the
  student to pause the video, because the player holds every prediction.
- **By ear.** "live data", "lives on the wall", and "close it" (words whose
  pronunciation depends on grammar) were replaced; the pronunciation entry
  `timeboxed` went with its last use.
- **Voice.** Every cue has a `delivery` from a small palette and at most two
  `phrasing` tags; pauses are 0.7 s between cues, 1.2 s after a question the next
  cue answers, 4 s after a prediction, and 2.5 s before every check.
- **Length.** About 2,150 spoken words, up from 2,027 (+6%), because full
  sentences need more words; "standing keeps it short", "the subject of this
  lesson", and the dean joke's punch line were cut to keep the lesson near its
  former length.
- **Pictures and checks.** Sticker texts follow the speech ("The team balances
  both", "Much bigger than expected", "Hands-on demo", "Every item, from now on",
  "Toward the Product Goal"); the acceptance criterion on screen no longer
  contradicts the colored-dot meter. The `increment` check now asks whether a
  mockup counts (the prediction already asks about failing tests), and the
  `sprint_review` and `daily_scrum` checks no longer rest on the retrospective,
  which comes later.
