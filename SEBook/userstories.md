---
title: User Stories
layout: sebook
---

<link rel="stylesheet" href="/css/song-video.css">
<link rel="stylesheet" href="/css/print-light.css">

**Start with the narrated lesson.** *Build the right thing* follows a student team's campus lost-and-found app through one story. It shows why a feature that works as specified can still fail the person who needs it, what each part of a user story (the role, the action, the goal, and the acceptance criteria) tells the team, and how the six INVEST criteria (explained below) show where a story will cause trouble. For each criterion, the lesson shows a broken story card from the team's wall, what it costs the team, and its fix. After its last knowledge check, the lesson continues to the song.

{% include narration.html topic="user_stories" %}

**Try it before you go on.** Pick an app you used today and write one user story for it, with one acceptance criterion in the Given / When / Then form. Then check your story against the six INVEST criteria: which one is it weakest on, and how would you change the story?

**Then the song.** *Invest in Your Stories* is a five-minute music video that reviews the same ideas with new examples: why a perfectly working app can still be the wrong thing, the "As a / I want / so that" format with its acceptance criteria, each INVEST criterion with a broken story and its fix, and Given / When / Then. It ends with a seven-question pop quiz. Every idea gets its own section below. Captions are on by default.

Before you press play, predict: *"As a student, I want the website to support HTTPS so that my data is safe."* Which INVEST criterion does this story break, and how would you rewrite it?

{% include song-video.html song=site.data.songs.invest_in_your_stories id="user-stories-song" narration="user_stories-video" %}

User stories are a ==popular format to specify requirements in a light-weight, informal way==, particularly in projects following [Agile processes](/SEBook/process.html) {% cite lucassen2016use %}.
Each user story is a high-level description of a software feature written from the perspective of the end-user.

User stories are placeholders for a conversation between the technical team and the "business" side to ensure both parties understand the why and what of a feature.

# Format

User stories follow this format:

---
**==As a==** [user role], 

**==I want==** [to perform an action] 

**==so that==** [I can achieve a goal]

---

For example:

> (*Smart Grocery Application*):  **As a** home cook, **I want to** swap out ingredients in a recipe **so that** I can accommodate my dietary restrictions and use what I already have in my kitchen.

> (*Travel Itinerary Planner*):  **As a** frequent traveler, **I want to** discover unique, locally hosted activities **so that** I can experience the authentic culture of my destination rather than just the standard tourist traps.

This structure helps the team identify the "what", the "who", and (most importantly) the "why".

The main requirement of the user story is captured in the *I want* part.
The *so that* part primarily clarifies the goal the user wants to achieve. While it should not prescribe implementation details, it can implicitly introduce quality constraints or dependencies that shape the acceptance criteria.

**Be specific about the actor.** Avoid generic labels like "user" in the *As a* clause. Instead, name the specific role that benefits from the feature (e.g., "job seeker", "hiring manager", and "store owner"). A precise actor clarifies *who* needs the feature and *why*, helps the team understand the context, and keeps stories from becoming so vague that they could apply to anyone. If you find yourself writing "**As a** user", ask: *which* user?

# Acceptance Criteria

While the story itself is informal, we make it actionable using *Acceptance Criteria*. They define the boundaries of the feature and give the team a checklist to determine whether a story is "done".
Acceptance criteria define the scope of a user story.

They follow this format:

---
**==Given==** [pre-condition / initial state]

**==When==** [action]

**==Then==** [post-condition / outcome]

---

For example:

> (*Smart Grocery Application*):  **As a** home cook, **I want to** swap out ingredients in a recipe **so that** I can accommodate my dietary restrictions and use what I already have in my kitchen.
> * **Given** the user is viewing a recipe's ingredient list, **when** they select a specific ingredient, **then** a list of viable alternatives should be suggested.
> * **Given** the user selects a substitute from the alternatives list, **when** they confirm the swap, **then** the recipe's required quantities and nutritional estimates should recalculate and update on the screen.
> * **Given** the user has modified a recipe with substitutions, **when** they save it to their cookbook, **then** the customized version of the recipe should be stored in their personal profile without altering the original public recipe.

These acceptance criteria add clarity to the user story by defining the specific conditions under which the feature should work as expected. They also help to identify potential edge cases and constraints that need to be considered during development. The acceptance criteria define the scope of conditions that check whether an implementation is "correct" and meets the user's needs. Therefore, ==acceptance criteria must be specific enough to be testable but should not be overly prescriptive about the implementation details, so that they do not constrain the developers more than needed to describe the true user need==.

Here is another example:

> (*Travel Itinerary Planner*):  **As a** frequent traveler, **I want to** discover unique, locally hosted activities **so that** I can experience the authentic culture of my destination rather than just the standard tourist traps.
> * **Given** the user has set their upcoming trip destination to a city, **when** they browse local experiences, **then** they should see a list of activities hosted by verified local residents.
> * **Given** the user is browsing the experiences list, **when** they filter by a maximum budget of $50, **then** only activities within that price range should be shown.
> * **Given** the user selects a specific local experience, **when** they check availability, **then** open booking slots for their specific travel dates should be displayed.

# INVEST

To evaluate if a user story is well-written, we apply the INVEST criteria:

* **Independent**: Stories should not depend on each other so they can be implemented and released in any order.
* **Negotiable**: They capture the essence of a need without dictating specific design decisions (like which database to use).
* **Valuable**: The feature must deliver actual benefit to the user, not only to the developer.
* **Estimable**: The scope must be clear enough for developers to predict the effort required.
* **Small**: A story should be small enough that the team can complete it within a single iteration and estimate it with reasonable confidence.
* **Testable**: It must be verifiable through its acceptance criteria.

**Important:** ==The application of the INVEST criteria is often *context-dependent*==. 
For example, a story that is quite large to implement but cannot be effectively split into separate user stories can still be considered "small enough". In contrast, a user story that is objectively faster and easier to implement can be considered "*not* small" if splitting it up into separate user stories that are still valuable and independent is more elegant. 
Similarly, a user story that is "independent" in one set of user stories (because all its dependencies have already been implemented) is "*not* independent" in a set of user stories that still contains one of its dependencies, because that dependency has *not* been implemented yet. 
Understanding that the INVEST criteria depend on context is essential for evaluating user stories. 

We will now look at these criteria in more detail below.

## Independent

*An **independent** story does not overlap with or depend on other stories, so it can be scheduled and implemented in any order.*

**What it is and Why it Matters**
The "Independent" criterion states that user stories should not overlap in concept and should be schedulable and implementable in any order {% cite Wake2003INVESTinGoodStories %}. An independent story can be understood, tracked, implemented, and tested on its own, without requiring other stories to be completed first.

This criterion matters for several fundamental reasons:
* **Flexible Prioritization:** Independent stories allow the business to prioritize the backlog based strictly on value, rather than being constrained by technical dependencies {% cite Wake2003INVESTinGoodStories %}. Without independence, a high-priority story might be blocked by a low-priority one.
* **Accurate Estimation:** When stories overlap or depend on each other, their estimates become entangled. For example, if paying by Visa and paying by MasterCard are separate stories, the first one implemented bears the infrastructure cost, making the second one much cheaper {% cite cohn2004user %}. This skews estimates.
* **Reduced Confusion:** By avoiding overlap, independent stories reduce places where descriptions contradict each other and make it easier to verify that all needed functionality has been described {% cite Wake2003INVESTinGoodStories %}.

**How to Evaluate It**
To determine if a user story is independent, ask:
1. **Does this story overlap with another story?** If two stories promise some of the same user-visible behavior (e.g., both include searching a library catalogue by author), their scope overlaps. This makes it unclear which story owns that behavior {% cite Wake2003INVESTinGoodStories %}. Sharing implementation code alone does not mean the stories overlap.
2. **Must this story be implemented before or after another?** If so, there is an order dependency. While less harmful than overlap (the business often naturally schedules these correctly), it still constrains planning {% cite Wake2003INVESTinGoodStories %}.
3. **Was this story split along technical boundaries?** If one story covers the UI layer and another covers the database layer for the same feature, they are interdependent and neither delivers value alone {% cite cohn2004user %}.

**How to Improve It**
If stories violate the Independent criterion, you can improve them using these techniques:
* **Combine Interdependent Stories:** If two stories are too entangled to estimate separately, merge them into a single story. For example, instead of separate stories for Visa, MasterCard, and American Express payments, combine them: "A company can pay for a job posting with a credit card" {% cite cohn2004user %}.
* **Partition Along Different Dimensions:** If combining makes the story too large, re-split along a different dimension {% cite Wake2003INVESTinGoodStories %}. For example, replace overlapping catalogue-search stories covering "title or author" and "author or subject" with separate stories for title search, author search, and subject search. Check that each delivers a useful result without requiring another new story; the worked example below makes that context explicit.
* **Slice Vertically:** When stories have been split along technical layers (UI vs. database), re-slice them as vertical "slices of cake" that cut through all layers. Instead of "Job Seeker fills out a resume form" and "Resume data is written to the database", write "Job Seeker can submit a resume with basic information" {% cite cohn2004user %}.

### Examples of Stories Violating the Independent Criterion

**Example 1: Overlap Dependency**

**Context:** A library catalogue already lets readers browse book records containing titles, authors, and subjects. The team is adding searches of these existing records, one field at a time.

> Story A: *"**As a** library reader, **I want to** search for books by title or author **so that** I can find a particular book or works by a writer I know."*
> * **Given** the catalogue contains books with "gardening" in their titles, **When** I search titles for "gardening", **Then** I see those book records and no records whose titles lack that word.
> * **Given** the catalogue contains books by Octavia Butler, **When** I search by that author, **Then** I see her book records and no records by other authors.
>
> Story B: *"**As a** library reader, **I want to** search for books by author or subject **so that** I can discover reading that matches my interests."*
> * **Given** the catalogue contains books by Octavia Butler, **When** I search by that author, **Then** I see her book records and no records by other authors.
> * **Given** the catalogue contains books tagged with the subject "astronomy", **When** I search by that subject, **Then** I see those book records and no records without that subject.

* **Negotiable:** Yes. Neither story dictates a search algorithm, database, or service boundary.
* **Valuable:** Yes. Each helps readers find books they want to read.
* **Estimable:** Overlap complicates estimation: both stories include author search, so the team must decide which one covers that work.
* **Small:** Assume the team can complete either story within an iteration using the existing catalogue.
* **Testable:** Yes. The acceptance criteria specify which book records each search should return.
* **Why it violates Independent:** Both stories promise the same author search, even repeating its acceptance criterion. This is an *overlap dependency* {% cite Wake2003INVESTinGoodStories %}: implementing either story completes part of the other, leaving duplicated scope to track and estimate.
* **How to fix it:** Replace the overlapping stories with three complete searches:

1. **Title search:** "**As a** library reader, **I want to** search for books by title **so that** I can locate a particular book."
2. **Author search:** "**As a** library reader, **I want to** search for books by author **so that** I can find works by a writer I want to read."
3. **Subject search:** "**As a** library reader, **I want to** search for books by subject **so that** I can discover books about a topic that interests me."

Move each corresponding acceptance criterion to its new story, including the author criterion only once. Each story covers the complete interaction from entering a query to seeing matching book records, including a clear message when none match.

**Why this split works:** Each search uses records that already exist and delivers its own useful result. A reader can find a book by title even if author and subject search never ship; the same holds for each of the other searches. The team can implement and release them in any order. They can reuse search code, but none requires another search story to be completed first. Include any shared setup work in the estimate for whichever story is scheduled first.

**Independence is not always achievable.** In a new messaging system, replying to an in-app message requires a working way to send and read messages. Splitting those actions into separate stories does not remove that dependency or make each part independently valuable. If combining them is too large and no alternative split preserves both independence and value, document the dependency and use it when scheduling and estimating the stories. ==**Aim for independent, valuable stories; when that is not possible, make the dependencies explicit.**==

**Example 2: Technical (Horizontal) Splitting**
> Story A: *"**As a** job seeker, **I want to** fill out a resume form **so that** I can enter my information."*
> * **Given** I am on the resume page, **When** I fill in my name, address, and education, **Then** the form displays my entered information.
>
> Story B: *"**As a** job seeker, **I want** my resume data to be saved **so that** it is available when I return."*
> * **Given** I have filled out the resume form, **When** I click "Save", **Then** my resume data is available when I log back in.

* **Negotiable:** Yes. Neither story mandates a specific technology, database, or framework. The implementation details are open to discussion.
* **Valuable:** No. Neither story delivers value on its own. A form that does not save is useless, and saving data without a form to collect it is equally useless.
* **Estimable:** Yes. Developers can estimate each technical task.
* **Small:** Yes. Each is a small piece of work.
* **Testable:** Yes, though the horizontal split makes end-to-end testing awkward.
* **Why it violates Independent:** Story B is meaningless without Story A, and Story A is useless without Story B. They are completely interdependent because the feature was split along technical boundaries (UI layer vs. persistence layer) instead of user-facing functionality {% cite cohn2004user %}.
* **How to fix it:** Combine into a single vertical slice: "**As a** job seeker, **I want to** submit a resume with basic information (name, address, education) **so that** employers can find me." This cuts through all layers and delivers value independently {% cite cohn2004user %}.

> **Quick Check:** Consider these two stories for a music streaming app:
> * Story A: *"**As a** listener, **I want to** create playlists **so that** I can organize my music."*
> * Story B: *"**As a** listener, **I want to** add songs to a playlist **so that** I can build my collection."*
>
> Are these stories independent? Why or why not?
>
> <details>
> <summary><i>Reveal Answer</i></summary>
> They are <b>not independent</b>, because they have an <i>order dependency</i> (the less harmful form, compared to overlap dependency) {% cite Wake2003INVESTinGoodStories %}. Story B requires playlists to exist (Story A). There are two valid approaches: (1) <b>Combine them:</b> "As a listener, I want to create and populate playlists so that I can organize my music." (2) <b>Accept the dependency:</b> Since order dependencies are less harmful than overlap dependencies, the team can keep both stories separate and simply ensure Story A is scheduled first. The business often naturally handles this ordering correctly {% cite Wake2003INVESTinGoodStories %}.
> </details>

## Negotiable

*A **negotiable** story captures the essence of a user's need without locking in specific design or technology decisions; the details are worked out collaboratively.*

**What it is and Why it Matters**
The "Negotiable" criterion states that a user story is not an explicit contract for features; rather, it captures the essence of a user’s need, leaving the details to be co-created by the customer and the development team during development {% cite Wake2003INVESTinGoodStories %}. A good story **captures the essence**, not the details (see also ["Requirements Vs. Design"](/SEBook/requirements#requirements-vs--design)).

This criterion matters for several fundamental reasons:
* **Enabling Collaboration:** Because stories are intentionally incomplete, the team is forced to have conversations to fill in the details. Ron Jeffries describes this through the three C’s: *Card* (the story text), *Conversation* (the discussion), and *Confirmation* (the acceptance tests) {% cite cohn2004user %}. The card is merely a token promising a future conversation {% cite Wake2003INVESTinGoodStories %}.
* **Evolutionary Design:** High-level stories define capabilities without over-constraining the implementation approach {% cite Wake2003INVESTinGoodStories %}. This leaves room to evolve the solution from a basic form to an advanced form as the team learns more about the system’s needs.
* **Avoiding False Precision:** Including too many details early creates a dangerous illusion of precision {% cite cohn2004user %}. It misleads readers into believing the requirement is finalized, which discourages necessary conversations and adaptation.

**How to Evaluate It**
To determine if a user story is negotiable, ask:
1. **Does this story dictate a specific technology or design decision?** References to "MongoDB", "HTTPS", "REST API", or "microservice" invite a check: is that technology required by an existing constraint, or is it merely a proposed implementation?
2. **Does the story allow different technical designs that satisfy the same user need?** If it rules out otherwise suitable solutions by mandating a particular database, framework, or service boundary without a necessary constraint, it is over-constrained.
3. **Does the story prescribe internal implementation steps?** Requiring a particular algorithm, class structure, or sequence of service calls can lock in technical decisions before the team fully understands the business goals {% cite cohn2004user %}.

**How to Improve It**
If a story violates the Negotiable criterion, you can improve it using these techniques:
* **Focus on the "Why":** Use "So that" clauses to clarify the underlying goal, which allows the team to negotiate the "How".
* **Specify What, Not How:** Replace technology-specific language with the user need it serves. Instead of "use HTTPS", write "keep data I send and receive confidential".
* **Define Acceptance Criteria, Not Implementation Steps:** Define the outcomes that must be true, rather than the database queries, method calls, or service interactions used to produce them.
* **Leave Technical Design Open:** Keep choices about databases, frameworks, algorithms, and service boundaries open while the team clarifies the user need {% cite cohn2004user %}. Document genuine technical constraints separately so the team knows which choices are fixed and which remain negotiable.

### Examples of Stories Violating the Negotiable Criterion

**Example 1: The Technology-Specific Story**
> *"**As a** subscriber, **I want** my profile settings saved in a MongoDB database **so that** they load quickly the next time I log in."*
> * **Given** I am logged in and I change my profile settings, **When** I log out and log back in, **Then** my profile settings are still applied.

* **Independent:** Yes. Saving profile settings does not depend on other stories.
* **Valuable:** Yes. Remembering user settings is clearly valuable.
* **Estimable:** Yes. A developer can estimate the effort to implement settings persistence.
* **Small:** Yes. This is a focused piece of work.
* **Testable:** Yes. You can verify that settings persist across sessions.
* **Why it violates Negotiable:** Specifying "MongoDB" is a design decision. The user does not care where the data lives. The engineering team might realize that a relational SQL database or local browser caching is a much better fit for the application’s architecture.
* **How to fix it:** *"**As a** subscriber, **I want** the system to remember my profile settings **so that** I don’t have to re-enter them every time I log in."*

**Example 2: The Architecture-Specific Story**
> *"**As a** student, **I want to** register for courses through a separate registration microservice **so that** I can secure a place in my chosen classes for the upcoming semester."*
> * **Given** I am eligible to enroll in a course with an available seat, **When** I request registration, **Then** I am enrolled in the course and it appears in my schedule.

* **Independent:** Yes, assuming the course catalog and student accounts already exist and no other pending story is needed to support enrollment.
* **Valuable:** Yes. Registering for courses is clearly valuable to the student.
* **Estimable:** Yes, assuming the team understands the enrollment rules and the existing system it must integrate with.
* **Small:** Yes, if the scope is limited to enrolling in one available course and fits within an iteration.
* **Testable:** Yes. You can verify that an eligible student's registration results in enrollment and an updated schedule.
* **Why it violates Negotiable:** Requiring a "separate registration microservice" chooses an architecture before the team has evaluated the alternatives. The student's need is to secure a place in a course. A module in the existing application or a separately deployed service could both meet that need. Without an established technical constraint requiring a separate service, the story should leave that decision to design discussions {% cite cohn2004user %}.
* **How to fix it:** *"**As a** student, **I want to** register for courses with available seats **so that** I can secure a place in my chosen classes for the upcoming semester."* Keep the acceptance criterion about successful enrollment; decide service boundaries, communication protocols, and frameworks during technical design.

> **Quick Check:** *"**As a** restaurant owner, **I want** customers to scan a QR code at their table to view the menu on their phone **so that** I don't have to print physical menus."*
>
> Does this story satisfy the Negotiable criterion?
>
> <details><summary><strong>Reveal Answer</strong></summary> No, unless an established constraint requires QR codes. "Scan a QR code" makes a technical decision about how customers access the digital menu. The owner's actual need is for customers to access the menu without physical copies; a QR code, a web address, or a table-mounted tablet could each serve that goal. A negotiable version: <i>"As a restaurant owner, I want customers to access the menu digitally at their table so that I can eliminate printed menus."</i> </details>

### What to do when the user *really needs* the specific technology?
Sometimes the required solution does indeed have to conform to the specific technology that the customer is using in their organization. 
In software engineering we call this a "technical constraint". 
In these cases, user stories are usually not the ideal format to specify such requirements, since these technical constraints are often cross-cutting and should be included in the design of many different independent features.
User stories are a mechanism to document requirements that primarily concern the functionality of the software. 
Other kinds of requirements, especially those that can't be declared "done", should use different kinds of requirements specifications. 


## Valuable

*A **valuable** story delivers tangible benefit to the customer, purchaser, or user, not only to the development team.*

**What it is and Why it Matters**
The "Valuable" criterion states that every user story must deliver tangible value to the customer, purchaser, or user, not only to the development team {% cite Wake2003INVESTinGoodStories %}. A good story focuses on the external impact of the software in the real world: if we frame stories so their impact is clear, product owners and users can understand what the stories bring and make good prioritization choices {% cite Wake2003INVESTinGoodStories %}.

This criterion matters for several fundamental reasons:
* **Informed Prioritization:** The product owner prioritizes the backlog by weighing each story's value against its cost. If a story's business value is unclear because it is written in technical jargon, the customer cannot make intelligent scheduling decisions {% cite cohn2004user %}.
* **Avoiding Waste:** Stories that serve only the development team (e.g., refactoring for its own sake, adopting a trendy technology) consume iteration capacity without moving the product closer to its users' goals. The IRACIS framework is a useful check for value: does the story **I**ncrease **R**evenue, **A**void **C**osts, or **I**mprove **S**ervice? {% cite Wake2003INVESTinGoodStories %}
* **User vs. Purchaser Value:** It is tempting to say every story must be valued by end-users, but that is not always correct. In enterprise environments, the *purchaser* might value stories that end-users do not care about (e.g., "All configuration is read from a central location" matters to the IT department managing 5,000 machines, not to daily users) {% cite cohn2004user %}.

**How to Evaluate It**
To determine if a user story is valuable, ask:
1. **Would the customer or user care if this story were dropped?** If only developers would notice, the story likely lacks user-facing value.
2. **Can the customer prioritize this story against others?** If the story is written in "techno-speak" (e.g., "All connections go through a connection pool"), the customer cannot weigh its importance {% cite cohn2004user %}.
3. **Does this story describe an external effect or an internal implementation detail?** Valuable stories describe what happens on the edge of the system (the effects of the software in the world), not how the system is built internally {% cite Wake2003INVESTinGoodStories %}.

**How to Improve It**
If stories violate the Valuable criterion, you can improve them using these techniques:
* **Rewrite for External Impact:** Translate the technical requirement into a statement of benefit for the user. Instead of "All connections to the database are through a connection pool", write "Up to fifty users should be able to use the application with a five-user database license" {% cite cohn2004user %}.
* **Let the Customer Write:** The most effective way to ensure a story is valuable is to have the customer write it in the language of the business, rather than in technical jargon {% cite cohn2004user %}.
* **Focus on the "So That":** A well-written "so that" clause forces the author to articulate the real-world benefit. If you cannot complete "so that [some user benefit]" without referencing technology, the story is likely not valuable.
* **Complete the Acceptance Criteria:** A story can *appear* valuable but have incomplete acceptance criteria that leave out essential functionality, which makes the delivered feature useless.

### Examples of Stories Violating the Valuable Criterion

**Example 1: Incomplete Acceptance Criteria That Miss the Value**
> *"**As a** travel agent, **I want to** search for available flights for a client's trip **so that** I can find the best option for them."*
> * **Given** the travel agent enters a departure city, destination city, and travel date, **When** they click "Search", **Then** a list of available flights for that route is displayed.
> * **Given** the search results are displayed, **When** the travel agent selects a flight from the list, **Then** the booking page for that flight is shown.

* **Independent:** Yes. Searching for flights does not depend on other stories.
* **Negotiable:** Yes. The story does not prescribe a search algorithm, database, or integration protocol. The team is free to decide how to build the search.
* **Estimable:** Yes. Building a flight search with results display is well-understood work with clear scope.
* **Small:** Yes. A single search-and-display feature fits within a sprint.
* **Testable:** Yes. The given acceptance criteria can be translated into an unambiguous test with concrete steps and clear testing criteria.
* **Why it violates Valuable:** The story *text* promises real value ("find the best option"), but the acceptance criteria do not mention it. Since acceptance criteria define which implementations of the user story are accepted, these acceptance criteria would accept an implementation that lacks the main functionality. A list of flight names and times is useless to a travel agent who needs to compare **prices, layover durations, and total travel time** to recommend the best option to a client. Without this comparison data, the agent cannot accomplish the goal stated in the "so that" clause. The feature technically works (flights are displayed and can be selected), but it does not solve the user's actual problem. This illustrates why ==acceptance criteria must capture the **essential functionality** that delivers the value promised by the story. A story can *appear* valuable based on its text, but if its acceptance criteria leave out the information or capability that makes the feature genuinely useful, the delivered feature might not provide real value to the user==. In this example, the acceptance criteria should help the developers understand what information is needed for the user to find the best option. Since the developers could pick any random subset of attributes, their selection might not be what the user really needs to see. Therefore, our acceptance criteria should clearly communicate what the user really needs.
* **How to fix it:** Add acceptance criteria that capture the comparison capability essential to the agent's real goal: *"**Given** the search results are displayed, **When** the travel agent views the list, **Then** each flight shows the ticket price, number of stops, layover durations, and total travel time so the agent can compare options side by side."*

> **Quick Check:** *"**As a** backend developer, **I want to** migrate our logging from printf statements to a structured logging framework **so that** log entries are in JSON format."*
>
> Does this story satisfy the Valuable criterion?
> 
><details> <summary><i>Reveal Answer</i></summary>
No. While this story might make it easier for developers to deliver more value to the user in the future due to better maintainability, it does not directly deliver value to a <i>user</i> of the system. We consider a user story valuable only if it meets the need of a <i>user</i>.</details>


**Example 2: The Developer-Centric Story**
> *"**As a** developer, **I want to** refactor the authentication module **so that** the codebase is easier to maintain."*
> * **Given** the authentication module has been refactored, **When** a developer deploys the updated module, **Then** all existing authentication endpoints return identical responses.

* **Independent:** Yes. Refactoring the auth module does not depend on other stories.
* **Negotiable:** Yes. The story does not dictate a specific technology, language, or design decision. The team is free to choose how to improve maintainability.
* **Estimable:** Yes. A developer can estimate the effort of a refactoring task.
* **Small:** Yes. Refactoring a single module can fit within a sprint.
* **Testable:** Yes. You can verify the refactored module passes all existing authentication tests.
* **Why it violates Valuable:** The story is written entirely from the developer's perspective. The user does not care about internal code quality. The "so that" clause ("the codebase is easier to maintain") describes a developer benefit, not a user benefit {% cite cohn2004user %}. A product owner cannot weigh "easier to maintain" against user-facing features.
* **How to fix it:** If there is a legitimate user-facing reason (e.g., performance), rewrite the story around that benefit: *"**As a** registered member, **I want to** log in without noticeable delay **so that** I can start using the application immediately."*

## Estimable

*An **estimable** story has a scope clear enough for the development team to make a reasonable judgment about the effort required.*

**What it is and Why it Matters**
The "Estimable" criterion states that the development team must be able to make a reasonable judgment about a story's size, cost, or time to deliver {% cite Wake2003INVESTinGoodStories %}. While precision is not the goal, the estimate must be useful enough for the product owner to prioritize the story against other work {% cite cohn2004user %}.

This criterion matters for several fundamental reasons:
* **Enabling Prioritization:** The product owner ranks stories by comparing value to cost. If a story cannot be estimated, the cost side of this equation is unknown, making informed prioritization impossible {% cite cohn2004user %}.
* **Supporting Planning:** Stories that cannot be estimated cannot be reliably scheduled into an iteration. Without sizing information, the team risks committing to more (or less) work than they can deliver.
* **Surfacing Unknowns Early:** An unestimable story is a signal that something important is not understood: the domain, the technology, or the scope. Recognizing this early prevents costly surprises later.

**How to Evaluate It**
Developers generally cannot estimate a story for one of three reasons {% cite cohn2004user %}:
1. **Lack of Domain Knowledge:** The developers do not understand the business context. For example, a story saying "New users are given a diabetic screening" could mean a simple web questionnaire or an at-home physical testing kit. Without clarification, no estimate is possible {% cite cohn2004user %}.
2. **Lack of Technical Knowledge:** The team understands the requirement but has never worked with the required technology. For example, a team asked to expose a gRPC API when no one has experience with Protocol Buffers or gRPC cannot estimate the work.
3. **The Story is Too Big:** An epic (a story too large to implement in one iteration), like "A job seeker can find a job", encompasses so many sub-tasks and unknowns that it cannot be meaningfully sized as a single unit {% cite cohn2004user %}.

**How to Improve It**
The approach to fixing an unestimable story depends on which barrier is blocking estimation:
* **Conversation (for Domain Knowledge Gaps):** Have the developers discuss the story directly with the customer. A brief conversation often reveals that the requirement is simpler (or more complex) than assumed, making estimation possible {% cite cohn2004user %}.
* **Spike (for Technical Knowledge Gaps):** Split the story into two: an investigative *spike* (a brief, time-boxed experiment to learn about the unknown technology) and the actual implementation story. The spike itself is always given a defined maximum time (e.g., "Spend exactly two days investigating credit card processing"), which makes it estimable. Once the spike is complete, the team has enough knowledge to estimate the real story {% cite cohn2004user %}.
* **Disaggregate (for Stories That Are Too Big):** Break the epic into smaller, constituent stories. Each smaller piece isolates a specific slice of functionality, which reduces the cognitive load and makes estimation feasible {% cite cohn2004user %}.

### Examples of Stories Violating the Estimable Criterion

**Example 1: The Unknown Domain**
> *"**As a** patient, **I want to** receive a personalized wellness screening **so that** I can understand my health risks."*
> * **Given** I am a new patient registering on the platform, **When** I complete the wellness screening, **Then** I receive a personalized health risk summary based on my answers.

* **Independent:** Yes. The screening feature does not depend on other stories.
* **Negotiable:** Yes. The specific questions and screening logic are open to discussion.
* **Valuable:** Yes. Personalized health screening is clearly valuable to patients.
* **Small:** Yes. A single screening workflow can fit within a sprint, once the scope is clarified.
* **Testable:** Yes. Acceptance criteria can define specific screening outcomes for specific patient profiles.
* **Why it violates Estimable:** The developers do not know what "personalized wellness screening" means in this context. It could be a simple 5-question web form or a complex algorithm that integrates with lab data. Without domain knowledge, the team cannot estimate the effort {% cite cohn2004user %}.
* **How to fix it:** Have the developers sit down with the customer (e.g., a qualified nurse or medical expert) to clarify the scope. Once the team learns it is a simple web questionnaire, they can estimate it confidently.

**Example 2: The Unknown Technology**
> *"**As an** enterprise customer, **I want to** access the system's data through a gRPC API **so that** I can integrate it with my existing microservices infrastructure."*
> * **Given** an enterprise client sends a gRPC request for user data, **When** the system processes the request, **Then** the system returns the requested data in the correct Protobuf-defined format.

* **Independent:** Yes. Adding an integration interface does not depend on other stories.
* **Negotiable:** Partially. The customer has specified gRPC, which is normally a technology choice that would violate Negotiable. However, in this case the customer's existing microservices infrastructure genuinely requires gRPC compatibility, making it a hard constraint rather than an arbitrary design decision. The service contract and data schema remain open to discussion.

> **Note:** Not all technology specifications violate Negotiable. When the customer's existing infrastructure genuinely requires a specific protocol or format, that constraint is a *hard requirement*, not an arbitrary design choice. The key question is: could the user's goal be met equally well with a different technology? If a gRPC customer cannot use REST, then gRPC is a requirement, not a design decision {% cite cohn2004user %}.
* **Valuable:** Yes. Enterprise integration is clearly valuable to the purchasing organization.
* **Small:** Yes. A single service endpoint can fit within a sprint, once the team understands the technology.
* **Testable:** Yes. You can verify the interface returns the correct data in the correct format.
* **Why it violates Estimable:** No one on the development team has ever built a gRPC service or worked with Protocol Buffers. They understand *what* the customer wants but have no experience with the technology required to deliver it, making any estimate unreliable.
* **How to fix it:** Split into two stories: (1) a time-boxed spike ("Investigate gRPC integration: spend at most two days building a proof-of-concept service") and (2) the actual implementation story. After the spike, the team has enough knowledge to estimate the real work {% cite cohn2004user %}.

> **Quick Check:** *"**As a** content creator, **I want** the platform to automatically generate accurate subtitles for my uploaded videos **so that** my content is accessible to hearing-impaired viewers."*
>
> The development team has never worked with speech-to-text technology. Is this story estimable?
> 
>  <details> <summary><i>Reveal Answer</i></summary>
No. The team lacks the technical knowledge required to estimate the effort. This is the "unknown technology" barrier. To fix the story, split it into a time-boxed spike (<i>"Spend two days evaluating speech-to-text APIs and building a proof-of-concept"</i>) and the actual implementation story. After the spike, the team will have enough experience to estimate the real work.</details>

## Small

*A **small** story is a manageable chunk of work that can be completed within a single iteration. It is not so large that it becomes an epic and not so small that it loses meaningful context. A user story should be as small as it can be while still delivering value.* 

**What it is and Why it Matters**
The "Small" criterion states that a user story should be appropriately sized **so that** it can be comfortably completed by the development team within a single iteration {% cite cohn2004user %}. Stories typically represent at most a few person-weeks of work; some teams restrict them to a few person-days {% cite Wake2003INVESTinGoodStories %}. If a story is too large, it is called an *epic* and must be broken down. If a story is too small, it should be combined with related stories.

This criterion matters for several fundamental reasons:
* **Predictability:** Large stories are notoriously difficult to estimate accurately. The smaller the story, the higher the confidence the team has in their estimate of the effort required {% cite cohn2004user %}.
* **Risk Reduction:** If a large story spans an entire sprint (or spills over into multiple sprints), the team risks delivering zero value if they run into an unexpected problem. Smaller stories keep a steady, continuous flow of delivered value.
* **Faster Feedback:** Smaller stories reach a "Done" state faster, meaning they can be tested, reviewed by the product owner, and put in front of users much sooner to gather valuable feedback.

**How to Evaluate It**
To determine if a user story is appropriately sized, ask:
1. **Is it a compound story?** Words like *and*, *or*, and *but* in the story description (e.g., "**I want to** register *and* manage my profile *and* upload photos") often indicate that multiple stories are hiding inside one. A compound story is an "epic" that aggregates multiple easily identifiable shorter stories {% cite cohn2004user %}.
2. **Can it be split while still being valuable?** If a user story can be split into separate stories that are still *valuable*, then this is often a good idea. If the smaller parts would not each be valuable, we still consider the larger user story "small".
3. **Is it a complex, uncertain story?** If the story is large because of inherent *uncertainty* (new technology, novel algorithm), it is a complex story and should be split into a spike and an implementation story {% cite cohn2004user %}.

**How to Improve It**
The approach to fixing a story that violates the Small criterion depends on whether it is too big or too small:

*Stories that are too big:*
* **Split by Workflow Steps (CRUD, short for create, read, update, and delete):** Instead of "**As a** job seeker, **I want to** manage my resume", split along operations: create, edit, delete, and manage multiple resumes {% cite cohn2004user %}.
* **Split by Data Boundaries:** Instead of splitting by operation, split by the data involved: "add/edit education", "add/edit job history", "add/edit salary" {% cite cohn2004user %}.
* **Slice the Cake (Vertical Slicing):** Never split along technical boundaries (one story for UI, one for database). Instead, split into thin end-to-end "vertical slices" where each story touches every architectural layer and delivers complete, albeit narrow, functionality {% cite cohn2004user %}.
* **Split by Happy/Sad Paths:** Build the "happy path" (successful transaction) as one story, and handle the error states (declined cards, expired sessions) in subsequent stories.


### Examples of Stories Violating the Small Criterion

**Example 1: The Epic (Too Big)**
> *"**As a** traveler, **I want to** plan a vacation **so that** I can book all the arrangements I need in one place."*
> * **Given** I have selected travel dates and a destination, **When** I search for vacation packages, **Then** I see available flights, hotels, and rental cars with pricing.
> * **Given** I have selected a flight, hotel, and rental car, **When** I click "Book", **Then** all reservations are confirmed and I receive a booking confirmation email.

* **Independent:** Yes. Planning a vacation does not overlap with other stories.
* **Negotiable:** Yes. Service boundaries and the implementation of booking integrations are open to discussion.
* **Valuable:** Yes. End-to-end vacation planning is clearly valuable to travelers.
* **Estimable:** Partially. A developer can give a rough order-of-magnitude estimate ("several months"), but the hidden complexity within this epic makes the estimate too unreliable for sprint planning. Violations of Small often cause violations of Estimable, since epics contain hidden complexity {% cite cohn2004user %}.
* **Testable:** Yes. Acceptance criteria can be written, though they would need to be much more detailed once the epic is broken into smaller stories.
* **Why it violates Small:** "Planning a vacation" involves searching for flights, comparing hotels, booking rental cars, managing an itinerary, handling payments, and much more. This is an epic containing many stories. It cannot be completed in a single sprint {% cite cohn2004user %}.
* **How to fix it:** Disaggregate into smaller vertical slices: "**As a** traveler, **I want to** search for flights by date and destination **so that** I can find available options", "**As a** traveler, **I want to** compare hotel prices for my destination **so that** I can choose one within my budget", etc.

**Example 2: The Micro-Story (Too Small)**
> *"**As a** job seeker, **I want to** edit the date for each community service entry on my resume **so that** I can correct mistakes."*
> * **Given** I am viewing a community service entry on my resume, **When** I change the date field and click "Save", **Then** the updated date is displayed on my resume.

* **Independent:** Yes. Editing a single date field does not depend on other stories.
* **Negotiable:** Yes. The storage and update mechanisms are open to discussion.
* **Valuable:** Yes. Correcting resume data is valuable to the user.
* **Estimable:** Yes. Editing a single field is trivially estimable.
* **Testable:** Yes. Clear pass/fail criteria can be written.
* **Why it violates Small:** This story is *too small*. The administrative overhead of writing, estimating, and tracking this story card takes longer than actually implementing the change. Having dozens of stories at this granularity overwhelms the team with disconnected details, a situation that Wake calls a "bag of leaves" {% cite Wake2003INVESTinGoodStories %}.
* **How to fix it:** Combine with related micro-stories into a single meaningful story: "**As a** job seeker, **I want to** edit all fields of my community service entries **so that** I can keep my resume accurate." {% cite cohn2004user %}

> **Quick Check:** *"**As a** job seeker, **I want to** manage my resume **so that** employers can find me."*
>
> Is this story appropriately sized?
>
> <details> <summary><i>Reveal Answer</i></summary>
No. It is too big (an epic). "Manage my resume" hides multiple stories: create a resume, edit sections, upload a photo, delete a resume, and manage multiple versions. The word "manage" is often a signal that a story is a compound epic. Split it by CRUD operations ("I want to create a resume", "I want to edit my resume", "I want to delete my resume") or by data boundaries ("I want to add/edit my education", "I want to add/edit my work history", "I want to add/edit my skills"). </details>

## Testable

*A **testable** story has clear, objective, and measurable acceptance criteria that allow the team to verify definitively when the work is done.*

**What it is and Why it Matters**
The "Testable" criterion dictates that a user story must have clear, objective, and measurable conditions that allow the team to verify when the work is officially complete. If a story is not testable, it can never be considered "Done". 

This criterion matters for several important reasons:
* **Shared Understanding:** It forces the product owner and the development team to align on the exact expectations. It removes ambiguity and prevents the dreaded "that's not what I meant" conversation at the end of a sprint.
* **Proving Value:** A user story represents a slice of business value. If you cannot test the story, you cannot prove that it successfully delivers that value to the user.
* **Enabling Quality Assurance:** Testable stories allow QA engineers and developers practicing Test-Driven Development to write their manual or automated test cases before a single line of production code is written.

**How to Evaluate It**
To determine if a user story is testable, ask yourself the following questions:
1. **Can I write a definitive pass/fail test for this?** If the answer relies on someone's opinion or mood, it is not testable.
2. **Does the story contain "weasel words"?** Weasel words sound meaningful but cannot be checked objectively. Look out for subjective adjectives and adverbs like *fast, easy, intuitive, beautiful, modern, user-friendly, robust,* or *seamless*. These words are warning signs that the story lacks objective boundaries.
3. **Are the Acceptance Criteria clear?** Does the story have defined boundaries that outline specific scenarios and edge cases?

**How to Improve It**
If you find a story that violates the Testable criterion, you can improve it by replacing subjective language with quantifiable metrics and concrete scenarios:
* **Quantify Adjectives:** Replace subjective terms with hard numbers. Change "loads fast" to "loads in under 2 seconds". Change "supports a lot of users" to "supports 10,000 concurrent users".
* **Use the Given/When/Then Format:** Borrow from Behavior-Driven Development (BDD) to write clear acceptance criteria. Establish the starting state (*Given*), the action taken (*When*), and the expected, observable outcome (*Then*).
* **Define "Intuitive" or "Easy":** If the goal is a "user-friendly" interface, make it testable by tying it to a metric, such as: "A new user can complete the checkout process in fewer than 3 clicks without relying on a help menu."

### Examples of Stories Violating the Testable Criterion

Below are two user stories that are not testable but still satisfy (most) other INVEST criteria.

**Example 1: The Subjective UI Requirement**
> *"**As a** marketing manager, **I want** the new campaign landing page to feature a **gorgeous and modern** design, **so that** it appeals to our younger demographic."*
> * **Given** the landing page is deployed, **When** a visitor from the 18-24 demographic views it, **Then** the design looks **gorgeous and modern**.

* **Independent:** Yes. It doesn't inherently rely on other features being built first.
* **Negotiable:** Yes. The framework and rendering approach used to build the page are open to discussion.
* **Valuable:** Yes. A landing page to attract a younger demographic provides clear business value.
* **Estimable:** Yes. Generally, a frontend developer can estimate the effort to build a standard landing page independent of what specific definition of "gorgeous and modern" is used. 
* **Small:** Yes. Building a single landing page easily fits within a single sprint.
* **Why it violates Testable:** "Gorgeous", "modern", and "appeals to" are completely subjective. What one developer thinks is modern, the marketing manager might think is ugly. 
* **How to fix it:** Tie it to a specific, measurable design system or user-testing metric. *(e.g., "Acceptance Criteria: The design strictly adheres to the new V2 Brand Guidelines and passes a 5-second usability test with a 4/5 rating from a focus group of 18-24 year olds.")*

**Example 2: The Vague Performance Requirement**
> *"**As a** data analyst, **I want** the monthly sales report to generate **instantly**, **so that** my workflow isn't interrupted by loading screens."*
> * **Given** the database contains 5 years of sales data, **When** the analyst requests the monthly sales report, **Then** the report generates **instantly**.

* **Independent:** Yes. Optimizing or building this report can be done independently.
* **Negotiable:** Yes. The team can negotiate *how* to achieve the speed (e.g., caching, database indexing, background processing).
* **Valuable:** Yes. Saving the analyst's time is a clear operational benefit.
* **Estimable:** Yes. A developer can estimate the effort for standard report optimizations (query tuning, caching, indexing, pagination) regardless of the specific latency threshold that will ultimately be defined. The implementation work is predictable even though the acceptance threshold is not. Example 1 above is similar: the effort to build a landing page does not depend on the specific definition of "modern".
* **Small:** Yes. It is a focused optimization on a single report.
* **Why it violates Testable:** "Instantly" is subjective. Does it mean 100 milliseconds? Two seconds? Zero perceived delay? Without a quantifiable threshold, QA cannot write a definitive pass/fail test, and the developer cannot know when to stop optimizing.
* **How to fix it:** Replace the subjective word with a quantifiable service level indicator. *(e.g., "Acceptance Criteria: Given the database contains 5 years of sales data, when the analyst requests the monthly sales report, then the data renders on screen in under 2.5 seconds at the 95th percentile.")*


**Example 3: The Subjective Audio Requirement**
> *"**As a** podcast listener, **I want** the app's default intro chime to play at a **pleasant volume**, **so that** it doesn't startle me when I open the app."*
> * **Given** I open the app for the first time, **When** the intro chime plays, **Then** the volume is at a **pleasant** level.

* **Independent:** Yes. Adjusting the audio volume doesn't rely on other features.
* **Negotiable:** Yes. The exact decibel level or method of adjustment is open to discussion.
* **Valuable:** Yes. Improving user comfort directly enhances the user experience.
* **Estimable:** Yes. Changing a default audio volume variable or asset is a trivial, predictable task (e.g., a 1-point story). The developers know exactly *how* much effort is involved.
* **Small:** Yes. It will take a few minutes to implement.
* **Why it violates Testable:** "Pleasant volume" is entirely subjective. A volume that is pleasant in a quiet library will be inaudible on a noisy subway. Because there is no objective baseline, QA cannot definitively pass or fail the test. 
* **How to fix it:** *"Acceptance Criteria: The default intro chime must be normalized to -16 LUFS (Loudness Units relative to Full Scale)."*

## How INVEST supports agile processes like Scrum

The INVEST principles matter because they guide teams toward high-quality, actionable user stories that align with Agile goals and principles of processes like [Scrum](/SEBook/process/scrum.html). 
By ensuring stories are **Independent** and **Small**, teams gain the scheduling flexibility needed to implement and release features in any order within short iterations. 
If user stories are not independent, it becomes hard to always select the highest value user stories. 
If they are not small, it becomes hard to select a Sprint Backlog that fits the team's velocity.  
**Negotiable** stories promote essential dialog between developers and stakeholders, while **Valuable** ones ensure that every effort translates into a meaningful benefit for the user. Finally, stories that are **Estimable** and **Testable** provide the clarity required for accurate sprint planning and objective verification of the finished product. In 
[Scrum](/SEBook/process/scrum.html) and [Extreme Programming (XP)](/SEBook/process/xp.html), user stories are estimated during the Planning activity. 

## FAQ on INVEST

### How are Estimable and Testable different?

**Estimable** refers to the ability of developers to predict the size, cost, or time required to deliver a story. This attribute relies on the story being understood well enough and having a clear enough scope to put useful bounds on those guesses.

**Testable** means that a story can be verified through objective acceptance criteria. A story is considered testable if there is a definitive "Yes" or "No" answer to whether its objectives have been achieved.

In practice, these two are closely linked: if a story is not testable because it uses vague terms like "fast" or "high accuracy", it becomes nearly impossible to estimate the actual effort needed to satisfy it.
But that is not always the case.

Here are examples of user stories that isolate those specific violations of the INVEST criteria:

 **Violates Testable but not Estimable**
**User Story:** *"**As a** site administrator, **I want** the dashboard to feel **snappy** when I log in **so that** I don't get frustrated with the interface."*

*   **Why it violates Testable:** Terms like "snappy" or "fast" are subjective. Without a specific metric (e.g., "loads in under 2 seconds"), there is no objective "Yes" or "No" answer to determine if the story is done. 
*   **Why it is still Estimable:** The developers know the dashboard and its tech stack well. Regardless of how "snappy" is ultimately defined, they can estimate the effort for standard front-end optimizations (lazy loading, caching, query tuning) that would improve perceived responsiveness. The implementation work is predictable even though the acceptance threshold is not. For all reasonable interpretations of "snappy", the implementation effort is roughly the same, because these techniques are well understood and often available in libraries. 
Note: Depending on your personal experience with web development, you might evaluate this example as not estimable. That would also be a valid judgment. In that case, check out the Subjective UI Requirement Example above for another example.

 **Violates Estimable but not Testable**
**User Story:** *"**As a** safety officer, **I want** the system to **automatically identify every pedestrian** in this complex, low-light video feed **so that** I can monitor crosswalk safety without reviewing hours of footage manually."*

*   **Why it violates Estimable:** This is a "research project". Because the technical implementation is unknown or new, developers cannot put useful bounds on the time or cost required to solve it.
*   **Why it is still Testable:** It is perfectly testable; you could poll 1,000 humans to verify if the software's identifications match reality. The outcome is clear, but the effort to reach it is not.
*   **What about Small?** This user story also violates Small, because it is a very large feature that would span multiple sprints. However, even if we broke it into smaller pieces, each piece would still be unestimable due to the technical uncertainty. The Estimable violation is the root cause here, not the size.


### How are Estimable and Small different?

While they are related, **Estimable** and **Small** focus on different dimensions of a user story's readiness for development.

#### **Estimable: Predictability of Effort**
Estimable refers to the developers' ability to provide a reasonable judgment regarding the size, cost, or time required to deliver a story.
*   **Requirements**: For a story to be estimable, it must be understood well enough and be stable enough that developers can put "useful bounds" on their guesses. 
*   **Barriers**: A story can fail this criterion if developers lack domain knowledge or technical knowledge (requiring a "technical spike" to learn), or if the story is so large (an epic) that its complexity is hidden.
*   **Goal**: It ensures the Product Owner can prioritize stories by weighing their value against their cost.

#### **Small: Manageability of Scope**
Small refers to the physical magnitude of the work. A story should be a manageable chunk that can be completed within a single iteration or sprint.
*   **Ideal Size**: Stories typically represent at most a few person-weeks of work, and some teams restrict them to a few person-days {% cite Wake2003INVESTinGoodStories %}. 
*   **Splitting**: If a story is too big, it should be split into smaller, still-valuable "vertical slices" of functionality. However, a story shouldn't be so small (like a "bag of leaves") that it loses its meaningful context or value to the user.
*   **Goal**: Smaller stories provide more scheduling flexibility and help maintain momentum through continuous delivery.

#### **Key Differences**
1.  **Nature of the Constraint**: **Small** is a constraint on **volume**, while **Estimable** is a constraint on **clarity**.
2.  **Accuracy vs. Size**: While smaller stories tend to get more accurate estimates, a story can be small but still unestimable. For example, a story that is really a "Research Project" might start with a very small amount of work (reading one document), but because the outcome is unknown, it remains impossible to estimate the time required to actually solve the problem. A time-boxed spike limits the time spent investigating, not the time needed to solve the problem.
3.  **Predictability vs. Flow**: Estimability is necessary for **planning** (knowing what fits in a release), while Smallness is necessary for **flow** (ensuring work moves through the system without bottlenecks).


### Is there often a tradeoff between Small and Valuable?
Yes! 
When writing user stories this is a common trade-off to consider. 
The more valuable a user story is, the larger it becomes.
When considering this trade-off, the best advice is to think of valuable as a binary dimension. Once a user story adds some reasonable value to the user, we consider it valuable. 
Therefore, writing the smallest user stories that are still valuable is often a good approach. Keep splitting a story only as long as each part stays valuable. 
A user story *can* become too small when writing and estimating it takes more time than implementing it. 
Then it should be combined with other user stories even if the smaller user story is still somewhat valuable.
Whether a user story is "good" or "bad" is not a binary criterion, but a spectrum. 
Aiming to reasonably improve user stories is a desirable goal, but in a practical setting, "good enough" is often sufficient while "perfect" can be a waste of time.


### Is INVEST evaluated primarily on the main body of the user story or the acceptance criteria?
Since acceptance criteria define what counts as a correct implementation of the requirement, they are the decision driver for INVEST.
The main body can be seen as a short summary. However, for INVEST, the acceptance criteria usually "overrule" the main body of the user story. 

<!--

### Should bug reports be user stories?
    
Mike Cohn explicitly advocates for this unified approach, stating that the best method is to consider each bug report its own story {% cite cohn2004user %}. If a bug is large and requires significant effort, it should be estimated, prioritized, and treated exactly like any other typical user story {% cite cohn2004user %}. However, treating every minor bug as an independent story can cause administrative bloat. For bugs that are small and quick to fix, Cohn suggests that teams combine them into one or more unified stories {% cite cohn2004user %}. On a physical task board, this is achieved by stapling several small bug cards together under a single "cover story card", allowing the collection to be estimated and scheduled as a single unit of work {% cite cohn2004user %}.

From the [Extreme Programming (XP)](/SEBook/process/xp) perspective, translating a bug report into a narrative user story addresses only the process layer; the technical reality is that a bug is a missing test. Kent Beck argues that problem reports must come with *test cases* demonstrating the problem in code {% cite beck2004XPExplained %}. 
When a developer encounters or is assigned a problem, their immediate action must be to write an automated unit or functional test that isolates the issue {% cite beck2004XPExplained %}. In this paradigm, a bug report is fundamentally an *executable specification*. Writing the story card is merely a placeholder; the true confirmation of the defect's existence—and its subsequent resolution—is proven by a test that fails, and then passes {% cite beck2004XPExplained %}. 

-->

## Common mistakes in user stories

**Acceptance criteria omit an essential step, yet the story is claimed to be “Valuable”**
For example, a user story about blocking a user whose acceptance criteria include “given I have blocked a user” but never specify how the user actually performs the block.

**Dependent stories are claimed to be “Independent”**
For example, a story for creating a post and a story for liking a post are marked independent, even though liking requires a post to exist.
Similarly, a story for logging in and a story for creating or liking a post are marked independent, even though the latter presupposes authentication.

**“So that...” is circular or merely restates the feature**
For example, “As a user, I want to like/unlike a post on my feed so that I can engage and interact with the content.”
*Engage* is only a synonym for like/unlike, and *content* is only a synonym for post, so the rationale explains nothing. A good “so that” states the underlying motivation, for example, “so that I can signal approval to the author”.

**Acceptance criteria are missing the key assertion**
For example, “Given I am on the login screen, when I enter the correct email and password and click Login, then I should be redirected to the home screen.”
Being redirected to the home screen does not confirm a successful login. The criterion should also assert that the user is authenticated (for example, that their name appears in the header or that they can access protected content).

# Applicability
User stories are ideal for iterative, customer-centric projects where requirements might change frequently. 

# Limitations
User stories can struggle to capture non-functional requirements like performance, security, or reliability, and they are generally considered insufficient for safety-critical systems like spacecraft or medical devices.

<!-- 
# User Stories in Practice

## Adoption and Prevalence

User stories have become the dominant requirements notation in agile software development. In a survey of 182 practitioners followed by 21 semi-structured interviews, Lucassen et al. found that 94% of respondents use Scrum, and of those, 99% employ user stories—prompting one interviewee to observe: "For me, user stories and Scrum are interconnected" {% cite lucassen2016use %}. Multiple independent empirical studies confirm this dominance: Kassab's longitudinal survey of requirements engineering practices found that user stories have become the most commonly used requirements notation in agile projects {% cite kassab2015changing %}, and Wang et al. corroborated this finding in their study of requirements engineering practices in agile development {% cite wang2014role %}. A systematic literature mapping of 186 peer-reviewed studies found that research on user stories grew exponentially between 2014 and 2021, reflecting their rising industrial adoption {% cite amna2022systematic %}.

The Connextra template—"As a \<role\>, I want \<goal\>, [so that \<benefit\>]"—is the de facto industry standard. In the Lucassen et al. survey, 59% of respondents use this exact template, and an additional 10% use it without the optional "so that" clause, totaling roughly 70% adoption. Overall, 85% of practitioners use *some* template {% cite lucassen2016use %}.

## Perceived Effectiveness: What the Evidence Shows

Despite their popularity, the question of whether user stories actually improve software development outcomes was, until recently, supported only by anecdotal evidence. Lucassen et al.'s survey provides the first rigorous empirical data on practitioner perceptions {% cite lucassen2016use %}:

- **61%** of respondents agree that user stories increase their productivity; **68%** agree that user stories increase the quality of their work deliverables. Only 8–9% perceive user stories as detrimental on either dimension.
- Using a **template** further increases perceived quality for 54% and productivity for 53% of respondents.
- Respondents are more ambivalent about **quality guidelines**: only 40% agree that quality frameworks further increase productivity, and 48% agree they further increase quality.

Qualitative follow-up interviews reveal that practitioners do not claim user stories make them *faster* or produce *technically better* code. Instead, ten interviewees independently reported that user stories enable developing **the right software** {% cite lucassen2016use %}. User stories require more upfront work—decomposing requirements into small, comprehensible chunks—but this decomposition forces all stakeholders to think and talk about the details of a requirement, building a common understanding of what the end-user expects. As the literature notes, identifying the right requirements early can prevent defects that cost 10–200 times as much to correct later in the development lifecycle {% cite lucassen2016use %}.

Five interviewees additionally noted that stakeholders *enjoy* working with user stories, describing them as fostering a pleasant workplace {% cite lucassen2016use %}. This affective dimension—rarely measured in requirements engineering research—suggests user stories contribute to team morale beyond their functional role.

## The Role of INVEST in Practice

The INVEST criteria (Independent, Negotiable, Valuable, Estimable, Small, Testable) are the most widely recognized quality guidelines for user stories {% cite Wake2003INVESTinGoodStories %}. In the Lucassen et al. survey, 23.5% of practitioners use INVEST, 33% follow self-defined quality guidelines, and 39.5% use no quality guidelines at all {% cite lucassen2016use %}. Strikingly, interviewees who did *not* use quality guidelines reported that this was not a conscious decision—they were simply **unaware** that structured guidelines like INVEST existed {% cite lucassen2016use %}.

The data reveals a statistically significant relationship between INVEST adoption and practitioner perceptions. Practitioners who use INVEST are substantially more positive about user stories than those who use no quality guidelines (chi-square tests for independence are statistically significant for four of six Likert-scale items) {% cite lucassen2016use %}:

| Statement | INVEST users (agree) | No guidelines (agree) |
|---|---|---|
| User stories increase my productivity | **74%** | 49% |
| User stories increase work deliverable quality | **77%** | 62% |
| Templates further increase quality | **72%** | 47% |
| Quality guidelines further increase quality | **84%** | 25% |

This pattern holds across all six effectiveness statements: INVEST users consistently report higher perceived benefits. Practitioners with self-defined (informal) guidelines fall between the INVEST and no-guidelines groups on most measures {% cite lucassen2016use %}.

Interviewees emphasized two nuances about how INVEST should be applied in practice {% cite lucassen2016use %}:

1. **INVEST is not a checklist.** Three interviewees described how the six characteristics become *internalized* by the team over time. Rather than mechanically checking each criterion, team members raise concerns when a story violates INVEST during discussion.
2. **INVEST is most valuable for inexperienced teams.** Two interviewees reported using INVEST primarily as a training tool for new product owners and development teams. After two to three months of practice, stakeholders develop sufficient intuition that the explicit framework becomes less necessary.

The relationship between expertise and perception is confirmed quantitatively: practitioners with beginner-level experience agree that user stories increase productivity at a rate of 32%, compared to 77% for experts—a statistically significant difference {% cite lucassen2016use %}.

## User Story Quality and Project Outcomes

Beyond perceptions, a growing body of evidence links user story quality to measurable project outcomes. Scott, Tõemets, and Pfahl conducted a time series analysis of 3,414 user stories from six open-source agile projects, measuring quality using the QUS framework and AQUSA tool {% cite scott2021empirical %}. Using Windowed Time Lagged Cross Correlation (WTLCC), they found an inverse relationship between user story quality and three performance variables:

- A **decrease in user story quality** is associated with an **increase in the number of bugs** after 1–13 weeks in short-to-medium projects and after 17–30 weeks in long-duration projects.
- **Rework frequency** increases after 1–3 weeks in short projects and after 18–28 weeks in long projects following a quality decrease.
- **Delayed issues** increase after 1–3 weeks in short projects and after 7–20 weeks in long projects {% cite scott2021empirical %}.

The effect propagates at different time lags depending on project duration: short-duration projects exhibit faster propagation, while long-duration projects show effects weeks or months later {% cite scott2021empirical %}. The correlation values range from *r* = −0.77 (APSTUD, bugs) to *r* = −0.83 (COMPASS, delays), indicating medium-to-large effect sizes {% cite scott2021empirical %}. This is correlational evidence—the authors explicitly note their data-driven approach does not support causal inference—but the consistency of the pattern across six independent projects is notable.

Complementary evidence comes from Hallmann, who proposes and partially validates a structural model linking user story quality to project success, mediated by shared mental models {% cite hallmann2020 %}. The model hypothesizes that higher user story quality increases the shared mental model between authors and developers (H1), that developer experience independently contributes to this shared understanding (H2), and that a stronger shared mental model supports project success (H3). Preliminary evaluation using 66 user stories from an automotive-sector Scrum project found that semantical quality (the percentage of domain-relevant keywords) has the strongest indicator loading (0.997) for the user story quality construct {% cite hallmann2020 %}. While the full causal chain remains to be validated—the study explicitly acknowledges this is a work-in-progress model—it provides a theoretical framework for *why* well-written user stories matter: they enable a shared understanding that reduces rework and supports accurate estimation.

## Interventions: Can Quality Be Improved?

When the QUS framework and AQUSA tool were introduced in a multiple case study with three software product organizations over two months, Lucassen et al. found that intrinsic user story quality improved—fewer violations of QUS quality criteria were observed after the intervention {% cite lucassen2016improving %}. However, practitioner *perceptions* of quality showed only marginal improvement without reaching statistical significance, and the researchers could not identify significant changes in project-level metrics such as velocity or defect counts {% cite lucassen2016improving %}.

Molenaar and Dalpiaz extended this line of research through canonical action research with four agile teams in a large Dutch organization {% cite molenaar2025improving %}. They introduced a lightweight one-pager of 14 guidelines derived from QUS criteria and tracked user story quality across three phases: a 19-sprint baseline, 6 sprints with the intervention, and 6 sprints after removing it (to test retention). Across all teams, the percentage of high-quality user stories (no violations) increased from 74% at baseline to 79% during the intervention, with partial retention at 76% afterward. Atomicity violations—where a single story bundles multiple features—showed the clearest improvement, declining from 21% to 14% {% cite molenaar2025improving %}. However, the study also revealed a critical tension: practitioners explicitly disagreed with guidelines about omitting technical details from stories, arguing that including implementation context saves time by reducing the number of clarification meetings needed {% cite molenaar2025improving %}.

## User Stories vs. Use Cases: Experimental Evidence

In a controlled experiment with 118 undergraduate students, Dalpiaz and Sturm compared user stories and use cases as starting points for deriving static conceptual models (UML class diagrams) {% cite dalpiaz2020conceptualizing %}. User stories led to more complete and more correct conceptual models than use cases, with statistically significant differences (T-test, *p* < 0.05) and intermediate effect sizes (*g* > 0.5) for the more complex case study {% cite dalpiaz2020conceptualizing %}. The authors attribute this to the repetitions and conciseness inherent in user stories: each story isolates a single requirement, making it easier for analysts to identify entities and relationships. Students in both experimental groups also expressed a clear preference for user stories (Wilcoxon test, statistically significant with intermediate effect size) {% cite dalpiaz2020conceptualizing %}.

## Common Quality Issues
- **The NFR Blindspot**: Practitioners systematically omit non-functional requirements (NFRs)—such as usability, security, and performance—because these constraints often do not fit neatly into the standard functional template {% cite lauesen2022quality %}. Mike Cohn notes that forcing NFRs into the "As a... I want..." format often results in untestable statements like "The software must be easy to use" {% cite cohn2004user %}.
- **Rationale Hazard**: While specified rationale ("so that...") is essential for requirements quality {% cite lucassen2016improving %}, practitioners often fill this field in unjustifiably to satisfy templates. This forced inclusion of "filler" goals can directly lead to unverifiable requirements that obscure true business objectives {% cite lauesen2022quality %}.
- **Ambiguity**: Ambiguity manifests across lexical, syntactic, semantic, and pragmatic levels {% cite amna2022ambiguity %}. When analyzed collectively, vague stories often lead to severe cross-story defects, including logical conflicts and missing dependencies {% cite amna2022ambiguity %}.

## Process Anti-Patterns
- **Story Smells**: Watch for adding unplanned features, committing to technical design decisions before understanding the user's goal, and detailing work long before implementation {% cite cohn2004user %}. For example, prescribing a database, framework, or service boundary without a necessary constraint can close off suitable solutions prematurely.

## Automation and LLMs
Recent advancements in Large Language Models (LLMs) have introduced new capabilities for requirement engineering:
- **Syntactic Maturity**: LLMs like GPT-4o excel at generating well-formed, atomic, and grammatically complete user stories, often outperforming novice analysts in following strict templates {% cite sharma2025llm %}.
- **The Convergence Gap**: While LLMs achieve high coverage of standard requirements, they exhibit a "convergence vs. creativity" trade-off. They tend to converge on predictable patterns and may miss novel or domain-specific nuances that human analysts provide {% cite quattrocchi2025llm %}.
- **The Power of Prompting**: The quality of automated generation is highly sensitive to prompt design. Using a "Meta-Few-Shot" approach—combining structural rules with explicit positive and negative examples—can push LLM success rates significantly higher, even surpassing manual human generation in semantic accuracy {% cite santos2025chatgpt %}.
--> 

## Practice

{% include flashcards.html id="user_stories" %}

{% include quiz.html id="user_stories" %}


# Acknowledgements
Thanks to Allison Gao for constructive suggestions on how to improve this chapter.
