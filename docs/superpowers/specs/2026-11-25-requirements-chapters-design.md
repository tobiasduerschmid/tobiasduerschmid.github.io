# Proposal: SEBook chapters on Requirements Elicitation and Precise Requirements Specification

**Status:** proposal for review. Nothing has been built. **Date:** 2026-11-25.

## 1. Summary

- Both books are strongest exactly where the SEBook is empty: `SEBook/requirements.md` has blank **Requirements Specifications** and **Requirements Elicitation** sections, and no chapter teaches elicitation, language defects, requirement templates, or glossaries.
- **Pohl & Rupp** supply the vocabulary and checklists: sources, Kano, elicitation technique families, the five language traps, the five-step template, quality criteria, glossary rules, conflict types.
- **Hull, Jackson & Dick** supply the practice: "ask for purpose, not functions", use scenarios as goal hierarchies, interview tips, boilerplates with performance and operating conditions, writing pitfalls, acceptance criteria ("What will convince you…?"), and M/D/B value ranges.
- I propose two standalone sub-chapters under **Requirements**, read in process order: **Requirements Elicitation** → **Precise Requirements Specification** → the existing **User Stories** chapter.
- Recommended depth: **practice-first**. Each chapter teaches 4–6 skills deeply with worked and flawed examples. The books' longer taxonomies go into compact reference tables.
- One running example across both chapters: **HelpQueue**, an office-hours queue for a large CS course. It starts in elicitation as a TA's solution-shaped request ("We need a Discord bot for office hours") and becomes the material to specify.

## 2. What each source offers

| | Pohl & Rupp, *Requirements Engineering Fundamentals*, 2nd ed. (Rocky Nook, 2015) | Hull, Jackson & Dick, *Requirements Engineering*, 2nd ed. (Springer, 2005) |
|---|---|---|
| Nature | Official IREB CPRE Foundation Level study guide (syllabus v2.2). Definitions, taxonomies, checklists. | Systems-engineering text (rail, defense, aviation examples). Process, writing practice, traceability, DOORS. |
| Most relevant | §1.2 communication; §1.4–1.5 requirement types; §2 system and context boundaries; §3 elicitation; §4.5–4.7 quality criteria and glossary; §5 natural-language requirements; §7 validation and negotiation | §1.8 problem vs. solution domain; §2.3.2 acceptance criteria; §4 writing and reviewing requirements; §5 requirements in the problem domain; §7.3 satisfaction arguments |
| Less relevant here | §6 requirements models (the SEBook UML chapters cover this), §8 management, §9 tools | §2 generic process model, §3 modelling methods, §6 solution domain, §7 (beyond 7.3), §8 management, §9 DOORS |
| Caveats | IREB has revised the syllabus since this edition (to my knowledge, the v3 line from 2020), so check terms against the current syllabus if certification wording matters. The five language traps are grounded in Bandler & Grinder's NLP "meta-model" (§5.1): teach them as a practical defect checklist, not as a model of perception. Some claims are stronger than their single citation supports, e.g. that prototypes are "the most effective method" to find requirement errors (§7.5.5). | Dated in places (2005; the DOORS 7 chapter). Examples need translating to software that students know. The PDF's text layer scrambles some lists (e.g. §4.11), so I checked those against the rendered pages. |

**What I read:** Pohl & Rupp §1.1.2–§5 in full; §7.1–7.3 and §7.5.4–7.6 in full; the rest from the table of contents and headings. Hull et al. §1.3, §1.7–1.8, §2.3, all of §4 and §5, and §7.3 in full; the rest from the table of contents. I also read the CS130 Lecture 1 slides (*Intro & Requirements*, 2027 folder) and the existing SEBook requirements, user-story, quality-attribute, use-case, and GenAI chapters, to fit the new chapters to what is already taught.

## 3. The skills, ranked

Ranked by how much they matter to CS130 students, who already write user stories and Given/When/Then criteria but have never interviewed a stakeholder. Locators: **P&R** = Pohl & Rupp section; **H** = Hull et al. section and book page.

### 3.1 Elicitation skills

| # | Skill (what a learner can do) | Sources | SEBook today |
|---|---|---|---|
| G1 | Turn a solution-shaped request into the need behind it: ask for purpose ("What do you want to be able to do?"), then keep asking "why" | H §5.1 (pp. 87–88), §1.8 traffic-lights example (p. 17), §5.5.2 (pp. 99–100); P&R §1.3 | Requirements vs. design is covered; the questioning skill is not |
| G2 | Find every stakeholder group, including indirect ones, record them in a stakeholder table, and name surrogates for groups you cannot reach | H §5.4.1 category checklist (pp. 90–92); P&R §3.1.1–3.1.2 | — |
| G3 | Use all three source types: stakeholders, documents (laws, standards, bug reports), and systems in operation (legacy, competitors); record each requirement's source | P&R §3.1; H §5.5.2 (pp. 99–103) | — |
| G4 | Draw the system boundary and the context boundary, and keep a list of gray-zone scope decisions | P&R §2.1–2.3; H §5.4.3 (p. 95) | Use-case chapter covers only the notation |
| G5 | Match technique to the kind of knowledge (conscious, subconscious, unconscious; Kano's satisfiers, dissatisfiers, delighters) and to project risks; combine techniques | P&R §3.2, §3.3.1 | — |
| G6 | Plan, run, and debrief an interview: prepare in the stakeholder's language, step through their work, ask how a requirement could be demonstrated, ask about constraints and importance, turn notes into single requirements quickly, play them back | H §5.5.2 interview tips (pp. 99–100), §4.4 key-requirement question (p. 76); P&R §3.3.2 | — |
| G7 | Elicit with use scenarios: build a goal hierarchy back from the end goal, phrase steps as "able to …", ask "what can go wrong here?" to find exceptions and missing steps | H §5.4.2 (pp. 92–95), §5.5.2 (p. 101) | Use-case descriptions exist as notation, not as an elicitation method |
| G8 | Surface tacit knowledge by observing or apprenticing, and question the current process instead of copying it | P&R §3.3.5 | — |
| G9 | Use prototypes and workshops deliberately, knowing their failure modes (over-detail, stakeholders designing, a prototype mistaken for the product) | H §5.5.2 (pp. 102–103); P&R §3.3.6, §7.5.5 | — |
| G10 | Classify a stakeholder conflict (data, interest, value, relationship, structural), choose a resolution technique, and record the resolution | P&R §7.2, §7.6 | — |

### 3.2 Specification skills

| # | Skill (what a learner can do) | Sources | SEBook today |
|---|---|---|---|
| S1 | Classify a statement as a functional requirement, a quality requirement, or a constraint; keep quality requirements separate but linked | P&R §1.4–1.5; H Table 4.3 | Lecture 1 slide; `quality_attributes.md` |
| S2 | Write at the right layer: stakeholder requirements as capabilities ("The <stakeholder type> shall be able to …"), system requirements as abstract functions, both free of design | H §1.8 Table 1.4 (p. 16), §4.8 (pp. 80–81) | Requirement vs. design is covered; the layering is not |
| S3 | Spot and repair the five language traps (nominalization, nouns without a reference index, universal quantifiers, incompletely specified conditions, incompletely specified process verbs and passive voice) using the question each trap raises | P&R §5.1 | — |
| S4 | Spot and remove writing pitfalls: rambling, let-out clauses ("if that should be necessary"), several requirements joined by "and", speculation, vague words ("usually", "normally"), vague terms ("user friendly", "flexible"), wishful thinking ("100% reliable", "never fail") | H §4.11 (pp. 85–86) | Smells exist for quality attributes only |
| S5 | Build a requirement from a template: obligation (shall/should/will/may), activity type (autonomous, user interaction, interface), process verb, objects, then conditions ("if" for logical, "as soon as" for temporal); add performance and operating conditions with boilerplates | P&R §5.2; H §4.8–4.9 (pp. 80–83), Table 4.4 | Only the user-story template |
| S6 | Make conditional behavior complete: list every case in a decision table; split compound requirements by operating mode | P&R §5.1.4, §4.5.4; H §4.11 "nightmare" example (12 requirements hidden in one, 4 modes) | — |
| S7 | Control vocabulary with a glossary: define nominalized terms, synonyms, and homonyms; one owner; use is obligatory | P&R §1.2, §4.7 | — |
| S8 | Make every requirement verifiable: ask "What will convince you that this requirement has been satisfied?", record acceptance criteria and the verification method, state negotiable quantities as M/D/B (mandatory, desired, best) values | H §5.5.3–5.5.4 (pp. 105–106), §4.5 Fig. 4.1, §4.7 (pp. 77–80); P&R §4.6 | Given/When/Then in `userstories.md`; scenario + metric in `quality_attributes.md` |
| S9 | Review requirements against explicit criteria (atomic, unique, unambiguous, complete, consistent, verifiable, feasible, necessary, design-free, traceable) with a one-page checklist and perspective-based reading (user, architect, tester); find first, fix later | P&R §4.5–4.6, §7.3, §7.4.2, §7.5.4, §7.5.6; H §4.11 | — |
| S10 | *(Stretch)* Write a satisfaction argument showing why lower-level requirements meet a higher one, including domain assumptions that can expire | H §7.3 (pp. 133–137; the New York subway stopping-distance case) | — |

### 3.3 Left out on purpose

Prioritization, traceability, versioning, change control, and requirement metrics (P&R §8, H §7–8) form a coherent third chapter, *Requirements Management*, if you want one later. Requirement models (P&R §6) are already covered by the SEBook UML chapters. These two chapters only link to them.

## 4. Where the chapters fit

- **Files:** `SEBook/requirements/elicitation.md` and `SEBook/requirements/specification.md`. This follows the `testing.md` + `testing/` pattern. `userstories.md` stays where it is.
- **Nav:** add both pages under **Requirements** in `_data/sebook_nav.yml` and `_data/CS130_nav.yml`, before User Stories.
- **`SEBook/requirements.md`:** the two empty stubs become short overviews that link to the new chapters. The specification overview presents formality as a spectrum: user stories → structured natural language (new chapter) → quality-attribute scenarios → UML models → formal specifications (the TLA+ and PlusCal tutorials under `SEBook/verification/`). No other page deep-links to these headings (checked with grep), so restructuring them is safe.
- **Cross-links instead of re-teaching:** Given/When/Then and INVEST (`userstories.md`), measurable quality scenarios (`quality_attributes.md`), use-case notation (`uml_use_case_diagram.md`), the product owner's role (`process/scrum.md`), and AI agents needing precise targets (`development_practices/genAI.md`).
- **Fit with the course:** Lecture 1 lists "identifying what the user really needs and describing clear specifications of these requirements" as a durable skill. These are exactly the two chapters.

## 5. Chapter A: Requirements Elicitation

**Title:** Requirements Elicitation. "Gathering" suggests requirements lie around waiting to be picked up. Pohl & Rupp's chapter on system boundaries opens with the opposite claim: requirements "do not simply exist, they have to be elicited". The chapter uses that contrast as its hook. **Length:** about 4,000–5,000 words, a 20–25 minute read. **Prerequisite stated at the top:** the requirements vs. design section of `requirements.md`.

**Learning objectives.** After reading, a learner can:

1. explain why "What should the system do?" tends to produce solutions, and rephrase it as a purpose question;
2. build a stakeholder table that includes at least two non-user groups and a surrogate for a group that cannot be reached;
3. mark the system boundary, the context boundary, and one gray-zone decision for a described system;
4. classify needs as dissatisfiers, satisfiers, or delighters, and pick a technique that can surface each one, with a reason;
5. critique an interview transcript (solution-first, leading, and closed questions; missing "why"; no play-back) and rewrite two of its questions;
6. derive capability and exception requirements from a use scenario;
7. classify a stakeholder conflict and justify a resolution technique.

**Outline** (9 top-level headings, so the floating nav stays on one row):

| `#` heading | Content | Sources |
|---|---|---|
| **Why Elicitation** | Requirements must be drawn out. The communication gap: implicit background knowledge; written text carries less redundancy and feedback than conversation. The question ladder from "What do you want the system to do?" to "What do you want to be able to do?". Introduces HelpQueue through a TA's request: "We need a Discord bot for office hours." | P&R ch. 2 intro, §1.2; H §5.1 |
| **Sources: who and what to ask** | Stakeholder category checklist adapted to software: direct and indirect users (remote students), TAs, instructor, accessibility office, campus IT (single sign-on), whoever answers for student privacy, maintainers. Stakeholder table (role, interest, expertise, availability, surrogate). Documents (course policy, privacy law, accessibility standards) and systems in operation (the whiteboard sign-up sheet, an existing Discord channel). Missed stakeholders return later as change requests. | H §5.4.1; P&R §3.1 |
| **Scope: system and context** | System boundary, context boundary, gray zone (does HelpQueue send notifications itself or through existing channels? Does it authenticate users or rely on campus sign-on?). Draw the scope slightly wider than the system at first. | P&R §2; H §5.4.3 |
| **Choosing Techniques** | Three kinds of knowledge mapped to Kano categories, with a HelpQueue example of each (dissatisfier: the queue never loses a request; satisfier: an accurate wait estimate; delighter: grouping duplicate questions). A one-table reference for the five technique families (survey, observation, creativity, document-centric, support): what each finds, what it misses, what it costs. Combine techniques against risk. | P&R §3.2–3.3 |
| **Interviews: from wishes to needs** | Before: learn the domain and its words, pick the scenarios to walk through. During: open questions, the "why" ladder, "How could we demonstrate this?", "What can go wrong?", constraints, the key-requirement question ("If it didn't do this, would you still want it?"), no judgment. After: single requirements, played back for confirmation. **Worked contrast:** the same TA interview done badly, then well, annotated. **Then practice:** a fresh flawed transcript for readers to critique. A short note on questionnaires: they only confirm what you already suspect. | H §5.5.2, §4.4; P&R §3.3.2 |
| **Scenarios: walking through the work** | Goal hierarchy built back from the end goal; "able to …" phrasing; exception prompts; finding missing steps. Write requirements down even when imperfect ("A job worth doing is a job worth doing badly!"). How scenarios relate to use cases and user stories (links). | H §5.4.2, §5.5.2 |
| **Observation and Prototypes** | Field observation and apprenticing for tacit knowledge; question the current process instead of copying it. Prototypes and workshops with their three failure modes. Brainstorming, including the "brainstorming paradox" (collect what must never happen), for delighters and risks. | P&R §3.3.3–3.3.6, §7.5.5; H §5.5.2 |
| **Agreement: conflicts and confirmation** | Five conflict types with HelpQueue cases: TAs want questions grouped by topic, students want strict first-come order (interest or value conflict); stakeholders disagree whether a 5-second notification is feasible (data conflict). Resolution techniques in a table; record the decision. Close the loop by playing back and walking through requirements with stakeholders. Elicitation continues during agile development (link to Scrum). | P&R §7.2, §7.6, §7.5.3; H §5.5.2 |
| **Practice** | `## Flashcards`, `## Quiz` | — |

**Diagrams** (to be confirmed with the `good-diagrams` and `diagrams` skills while writing): (1) a HelpQueue context diagram showing the system boundary, people, external systems, and a marked gray-zone item. A boundary is spatial, so it earns a figure. (2) A use-scenario goal hierarchy with one exception branch. The Kano categories work better as a table than as the usual curve.

**Practice:** quiz `requirements_elicitation` with about 12 scenario items: pick the next interview question, spot the missing stakeholder, pick the technique for tacit knowledge, classify a conflict, make a gray-zone call. Flashcards `requirements_elicitation` with about 15 cards.

## 6. Chapter B: Precise Requirements Specification

**Title:** Precise Requirements Specification. **Length:** about 4,000–5,000 words. **Prerequisites stated at the top:** requirements vs. design; Given/When/Then from User Stories.

**Learning objectives.** After reading, a learner can:

1. classify statements as functional requirements, quality requirements, or constraints, and as stakeholder or system requirements;
2. find the language traps and pitfalls in a requirement and name the question that repairs each one;
3. rewrite a vague requirement into template form without adding design decisions;
4. complete a conditional requirement with a decision table, and split a compound requirement;
5. write glossary entries that remove a synonym or homonym ambiguity;
6. attach an acceptance criterion and M/D/B values, and judge whether a requirement is verifiable;
7. review a short specification with a one-page checklist from the user, architect, and tester perspectives.

**Outline** (9 top-level headings):

| `#` heading | Content | Sources |
|---|---|---|
| **Why Precision** | Hook: "Students should be notified quickly when it's their turn" and three implementations that all satisfy it. Readers fill gaps with their own assumptions; an AI coding agent does the same silently, so precision is how you get a reviewable result. Precise does not mean long, formal, or designed; templates are a tool, not a rule. | P&R §5.1, §1.2, §5.2 (closing advice); `genAI.md` |
| **Requirement Types** | Functional requirement, quality requirement, constraint. Stakeholder requirements (capabilities, problem domain) vs. system requirements (abstract functions, solution domain), and how the wording differs. Quality requirements stay separate and measurable (link to the quality-attributes chapter instead of repeating it). | P&R §1.4–1.5; H §1.8, §4.8 |
| **Language Traps** | One table: trap → trigger words → question to ask → HelpQueue example → repair. Five traps from Pohl & Rupp, then Hull's pitfalls. Worked repair of one requirement, one trap at a time. | P&R §5.1; H §4.11 |
| **Templates: building a requirement** | The five-step template, built up step by step; boilerplates for performance and operating conditions ("… within <performance> of <event> while <operational condition>"). **Faded practice:** a fully worked requirement, then a half-completed one, then one for the reader to write. | P&R §5.2; H §4.8–4.9 |
| **Complete Conditions** | A decision table for "join the queue" (session open or closed × enrolled or not × already queued or not) exposes missing cases. Hull's 125%-rating requirement split by operating mode. Errors and exceptions are requirements too. | P&R §5.1.4, §4.5.4; H §4.11 |
| **Glossary: one word, one meaning** | What goes in, and the rules (one glossary, one owner, obligatory, agreed, sources recorded). HelpQueue cases: "session" means both a login session and an office-hours session (homonym); "request", "ticket", and "question" name the same thing (synonyms). | P&R §4.7 |
| **Verifiability: how will we know?** | The "What will convince you…?" question; acceptance criteria as an attribute; a requirement that cannot be demonstrated is not a requirement. M/D/B values, e.g. turn notification within [M: 30 s, D: 5 s, B: 1 s]. Attributes: ID, source, priority, verification method. Links to Given/When/Then and quality-attribute scenarios. | H §5.5.3–5.5.4, §4.5, §4.7; P&R §4.6 |
| **Reviewing Requirements** | A one-page checklist that merges both books' criteria into precise yes/no questions. Perspective-based reading: user, architect, tester. Find first, fix later. Optional: an AI model as a second reviewer, with the checklist, not the model, deciding what counts as a defect. Optional stretch: one satisfaction-argument example with a domain assumption. | P&R §4.6, §7.3–7.5; H §4.11, §7.3 |
| **Practice** | `## Flashcards`, `## Quiz` | — |

**Diagrams:** none planned. The content is tabular: trap table, template anatomy, decision table, checklist. Real tables teach this better than figures.

**Practice:** quiz `requirements_specification` with about 12 items that mix the trap types: which traps does this requirement have (multi-select), which rewrite fixes it without adding design, which decision-table row is missing, which acceptance criterion would convince the TA, which glossary entry resolves the ambiguity. Flashcards `requirements_specification` with about 15 cards.

## 7. Calls I made (please check)

1. **Term:** "Requirements Elicitation" as the title, matching the existing stub and Lecture 1, with "gathering" discussed in the opening.
2. **Running example:** HelpQueue (a fictional office-hours queue). It is familiar to every CS student, has real indirect stakeholders (accessibility, privacy), built-in conflicts (fairness vs. efficiency), and a homonym ("session"). Each chapter re-introduces it, so both stay readable on their own.
3. **Book examples kept:** only the vivid ones (Hull's "nightmare" requirement, the boat-lifting requirement, the traffic-lights request). Everything else is translated to software.
4. **"When":** Pohl & Rupp say to avoid "when" because it blurs logical and temporal conditions; the industry EARS syntax uses "When" for triggering events. The chapter follows the books ("if" / "as soon as") and mentions EARS at most in further reading, so readers don't learn two conventions at once.
5. **AI sidebars:** one short subsection per chapter. Specification: precision as the way to steer and check AI output. Elicitation: rehearsing an interview with a simulated stakeholder, whose answers are invented and are not observations of real people. Easy to drop.
6. **Teaching moves:** contrasting cases (vague vs. precise, a flawed vs. an improved interview), worked examples that fade into practice, flawed examples to critique, interleaved quiz items. This is my design synthesis from the pedagogical-advisor guidance, not a validated package.

## 8. Decisions that are yours

1. **Depth.** *Practice-first* (recommended): deep coverage of about 5 skills per chapter, the remaining terms in reference tables. *Syllabus-complete*: every IREB Foundation Level term in these areas (all ~15 elicitation techniques, all resolution techniques). Better for certification-minded readers, but it risks becoming a list of names.
2. **Placement.** *Two sub-chapters* (recommended): standalone pages, separate quizzes and bookmarks, a short `requirements.md`. *Fill the stubs in `requirements.md`*: one long page (about 10,000 words) with a crowded nav.
3. **CS35L:** add the specification chapter to `_data/CS35L_nav.yml` too? CS35L already links User Stories.

## 9. Notes for writing (later)

- Add bibliography entries to `_bibliography/references.bib` (neither book is there yet): Pohl & Rupp 2015 (ISBN 978-1-937538-77-4) and Hull, Jackson & Dick 2005 (Springer; the DOI is probably `10.1007/b138335`, matching the PDF file name, but verify). Cite primary sources such as Kano or Basili only if the text quotes them directly.
- Add every new abbreviation to `_data/glossary.yml`.
- Follow `sebook-authoring` (heading budget, practice tail), `quiz-format` (sparse `option_feedback`, shuffle-safe wording, no "misconception"), and the WCAG, light/dark, and print rules: header rows on every table, speaker labels on transcripts, no color-only highlighting.
- If evidence boxes are wanted (e.g. studies of common mistakes students make in elicitation interviews, or requirement-smell detection), source and verify them separately. I have not checked any such sources in this session.

## 10. Possible follow-ups

- A *Requirements Management* chapter (prioritization, traceability, change control) from P&R §8 and H §7–8.
- An in-class interview role-play: the instructor plays the HelpQueue stakeholder from a hidden "clarification card", then students critique each other's requirements.
- An interactive "requirements clinic" tutorial that flags trap words in learner-written requirements.
