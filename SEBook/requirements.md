---
title: Requirements
layout: sebook
---

Requirements define the **problem space**. They capture *what* the system must do and what the user actually needs to achieve. We care about them for several key reasons:

* **Defining "Correctness":** A requirement establishes the exact criteria for whether an implementation is successful. Without clear requirements, developers have no objective way to know when a feature is "done" or if it actually works as intended.
* **Building the Right System:** You can write perfectly clean, optimized, bug-free code, but if it doesn't solve the user's actual problem, the software is useless. Requirements ensure the engineering team's efforts are aligned with user value.
* **Traceability and Testing:** Good requirements allow developers to write clear acceptance criteria and enable traceability: the ability to link implemented features back to the requirements that motivated them. This supports impact analysis when requirements change and helps verify that the system delivers what was requested.


# Requirements vs. Design
In software engineering, distinguishing between requirements and design is important for building successful systems. 
Requirements express *what* the system should do and capture the user's needs. 
The goal of requirements, in general, is to capture the exact set of criteria that determine if an implementation is "correct".

In contrast, a design describes *how* the system implements these user needs. 
Design is about exploring the space of possible solutions to fulfill the requirements. 
A well-crafted **requirements specification should never artificially limit this space by prematurely making design decisions**. 
For example, a requirement for pathfinding might be: "The program should find the shortest path between A and B".
If you were to specify that "The program should implement Dijkstra's shortest path algorithm", you would over-constrain the system and dictate a design choice before development even begins.

## Examples

Here are some examples illustrating the difference between a **requirement** (what the system must do to satisfy the user's needs) and a **design decision** (how the engineers choose to implement a solution to fulfill that requirement):

* **Route Planning**
    * **Requirement:** The system must calculate and display the shortest route between a user's current location and their destination.
    * **Design Decision:** Implement Dijkstra's algorithm (or A* search) to calculate the path, representing the map as a weighted graph.

* **User Authentication**
    * **Requirement:** The system must ensure that only registered and verified users can access the financial dashboard.
    * **Design Decision:** Use OAuth 2.0 for third-party login and issue JSON Web Tokens (JWT) to manage user sessions.

* **Data Persistence**
    * **Requirement:** The application must save a user's shopping cart items so they are not lost if the user accidentally closes their browser.
    * **Design Decision:** Store the active shopping cart data temporarily in a Redis in-memory data store for fast retrieval, rather than saving it to the main relational database.

* **Sorting Information**
    * **Requirement:** The system must display the list of available university courses ordered alphabetically by their course name.
    * **Design Decision:** Use the built-in TimSort algorithm in Python to sort the array of course objects before sending the data to the frontend.

* **Cross-Platform Accessibility**
    * **Requirement:** The web interface must be fully readable and navigable on both large desktop monitors and small mobile phone screens.
    * **Design Decision:** Build the user interface using React.js and apply Tailwind CSS to create a responsive, mobile-first grid layout.

* **Search Functionality**
    * **Requirement:** Users must be able to search for specific books in the catalog using keywords, titles, or author names, even if they make minor typos.
    * **Design Decision:** Integrate Elasticsearch to index the book catalog and use its fuzzy matching capabilities to tolerate user typos.

* **System Communication**
    * **Requirement:** When a customer places an order, the inventory system must be notified to reduce the stock count of the purchased items.
    * **Design Decision:** Implement an event-driven architecture using an Apache Kafka message broker to publish an "OrderPlaced" event that the inventory service listens for.

* **Password Security**
    * **Requirement:** The system must securely store user passwords so that even if the database is compromised, the original passwords cannot be easily read.
    * **Design Decision:** Hash all passwords using the bcrypt algorithm with a random salt and a work factor (cost) of 12 before saving them to the database.

* **Real-Time Collaboration**
    * **Requirement:** Multiple users must be able to view and edit the same code file simultaneously, seeing each other's changes in real-time without refreshing the page.
    * **Design Decision:** Establish a persistent two-way connection between the clients and the server using WebSockets, and use Operational Transformation (OT) to resolve edit conflicts.

* **Offline Capabilities**
    * **Requirement:** The mobile app must allow users to read previously opened news articles even when they lose internet connection (e.g., when entering a subway).
    * **Design Decision:** Cache the text and images of recently opened articles locally on the device using an SQLite database embedded in the mobile application.


## Practice: Requirement or Design?

Use the quiz below to practice the boundary: a requirement should describe the outcome the system must satisfy, while a design decision chooses the mechanism used to satisfy it.

{% include quiz.html id="requirements_vs_design" heading_level=3 %}


## Why Does the Difference Matter?

Mixing up requirements and design is a common mistake that leads to misunderstandings. In practice, the two are often developed together and at the same time, but the distinction still matters for three main reasons:

**Avoiding Premature Constraints:**
When you put design decisions into your requirements, you artificially limit the space of possible solutions before development even begins. If a product manager writes a requirement that says, "The system must use an SQL database to store user profiles", they have made a design decision. A NoSQL database or an in-memory cache might have been a much better fit for this specific use case, but the engineers are now blocked from exploring those better options. Sometimes the decision really has been made already, for example because the customer's other systems all use one database. Then it is a genuine **constraint**: a requirement that fixes part of the design. Record it as one, together with its reason (see [Architectural Drivers](/SEBook/software_architecture.html#architectural-drivers)).

**Preserving Flexibility and Agility:**
Design decisions change frequently. A team might start by using one sorting algorithm or database architecture, realize it doesn't scale well, and swap it out for another. If the *requirement* was strictly about the "what" (e.g., "Data must be sorted alphabetically"), the requirement stays the same even when the design changes. This iterative process of alternating between requirements and design helps manage the complexity of what Rittel and Webber termed "wicked" problems {% cite RittelWebber1973 %}: problems where understanding the requirements depends on exploring the solution. If the design was written into the requirement, you now have to rewrite your requirements and change your acceptance criteria just to fix a technical issue.

**Utilizing the Right Expertise:**
Requirements are typically *driven by* the customer or product manager / product owner (the people who understand the business needs). Design decisions are typically *led by* the software engineers and architects (the people who understand the technology). However, effective teams involve users in design validation (through prototyping and user testing) and engineers in requirements discovery (since technical possibilities shape what can be offered).
Mixing the two *without clear awareness* often results in non-technical stakeholders dictating technical implementations, which often leads to poor technical choices.

Requirements keep you focused on delivering **value** to the user. Leaving design out of your requirements allows your engineers to deliver that value in the most **efficient and technically sound** way possible.

<!--
Note that this separation is a useful mental model but not a rigid boundary. Nuseibeh's "Twin Peaks" model shows that requirements and architecture co-evolve -- exploring *how* something might be built often reveals new aspects of *what* is actually needed. This is especially true for quality attribute requirements (performance, security), which cannot be meaningfully specified without considering architectural trade-offs.
-->

# Requirements Specifications

## User Stories

User stories capture functional requirements from the perspective of the person who benefits from them: "As a *role*, I want *goal* so that *benefit*", made testable by acceptance criteria. See [User Stories](/SEBook/userstories.html) for the format, the INVEST criteria, and examples. User stories are not well suited for quality attribute requirements such as performance or availability, which is why the next section introduces a second format.

## Quality Attribute Scenarios

A user story says what a user can do. It says little about *how well* the system must do it. Words like "fast", "reliable", or "easy to change" mean different things to different stakeholders, and no test can pass or fail them. A quality attribute requirement (performance, availability, security, modifiability, and so on) has to be unambiguous and testable. A **quality attribute scenario** achieves that by describing one concrete situation the system must handle and the measurable outcome that counts as success {% cite Bass2012 %}. The narrated lesson [Fast is not a requirement](/SEBook/quality_attributes.html#quality_attribute_scenarios-video) builds such a scenario part by part for a ticket sale.

In its simplest form, a quality attribute requirement needs at least two elements:

* **Stimulus:** an event that the system must respond to (at run time, design time, or implementation time).
* **Response measure:** how the system should respond to the event, stated so that it can be measured.

"Every request should receive a response after at most 200 ms" names a stimulus (a request) and a response measure (at most 200 ms). "Changing the backend database should take less than 1 developer week" does the same for a design-time quality: the stimulus is the change, the measure is the effort.

### The Six Parts of a Scenario

The full form adds four parts that pin down *who* causes the stimulus, *when* it happens, *where* it lands, and *what* the system does about it {% cite Bass2012 %}. Each part answers one question, and each one causes a predictable problem when it is missing or vague.

1. **Source of stimulus:** *Who or what generates the stimulus?* A user, another system, a hardware component, an attacker, or a developer. The source matters because the system can treat stimuli differently depending on where they come from: a request from an authenticated staff member can skip checks that an anonymous request must pass, and a crash inside the system calls for a different reaction than an outage of an external service. *If it is missing,* the architect cannot tell which of these paths to design for.
2. **Stimulus:** *What event arrives?* A request, a fault, an attack, or a request to change the code. For run-time qualities, say how often or how many: "2,000 enrollment requests per minute", not "heavy load". *If it is vague,* every stakeholder imagines a different load, and the team designs for the one they imagine.
3. **Environment:** *Under which conditions does the stimulus arrive?* Normal operation, peak load, overload, startup, or a degraded mode after an earlier failure; for change scenarios, the point in the lifecycle (design time, build time, run time). *If it is missing,* the team usually tests normal operation only, although a target that is easy at normal load can be impossible at peak.
4. **Artifact:** *Which part of the system is stimulated?* Often the whole system, but sometimes a specific component, data store, interface, or module. *If it is too broad,* the scenario hides where the architecture must change: a failed payment database calls for a different response than a failed recommendation cache.
5. **Response:** *What does the system do* (for run-time qualities), or *what do the developers do* (for design-time qualities)? Process the request, detect the fault and recover, or make, test, and deploy the change. *If it is missing,* nobody knows whether a degraded answer, such as a cached result or an error with a retry hint, counts as handling the stimulus.
6. **Response measure:** *How do we decide whether the response was good enough?* Latency, throughput, jitter, or the share of requests that miss a deadline; time to detect a fault, time to repair it, or the percentage of time the system is available; developer effort, calendar time, or the number of modules a change touches. *If it is missing or vague,* the scenario cannot be tested, and the argument about "fast enough" never ends.

Early in a project, you might not know every part yet. Walking through all six anyway is useful, because each part prompts a question that you would otherwise ask only after a failed test or an outage.

### A Worked Example: Course Enrollment

A university's enrollment system struggles every quarter at the moment first-pass enrollment opens. "The system should be fast during enrollment" is the requirement as stakeholders first say it. Here it is as a scenario:

| Part | Concrete value |
| --- | --- |
| Source of stimulus | Students using the enrollment website |
| Stimulus | About 2,000 enrollment requests per minute |
| Environment | Peak load, in the first 15 minutes after first-pass enrollment opens |
| Artifact | The enrollment service |
| Response | Each request either reserves a seat or is rejected with a reason (course full, missing prerequisite) |
| Response measure | 95% of requests receive their answer within 2 seconds; no request is lost |

Read as one sentence: *"In the first 15 minutes after first-pass enrollment opens, students submit about 2,000 enrollment requests per minute; the enrollment service reserves a seat or rejects each request with a reason, and 95% of requests get that answer within 2 seconds, with none lost."*

Each part now steers the design. The environment says the architecture must be judged at peak, not on an average afternoon. The response says that a clear rejection counts as handling a request, so the team does not have to admit every student into a full course to meet the target. The second half of the response measure, "none lost", rules out the easy way to make the first half pass: silently dropping requests when the service is busy.

### Contrasting Scenarios: Availability and Modifiability

The same six parts work for very different qualities. Here are two more scenarios for the same enrollment system:

| Part | Availability scenario | Modifiability scenario |
| --- | --- | --- |
| Source of stimulus | The hardware of the database server | A developer on the registrar's team |
| Stimulus | The primary enrollment database crashes | A request to add a new rule: some courses require junior standing |
| Environment | Normal operation during the enrollment period | Design time, while the current release runs in production |
| Artifact | The enrollment database | The module that checks enrollment eligibility |
| Response | Detect the crash, switch to the replica, notify the on-call operator | Make the change, test it, and deploy it |
| Response measure | Crash detected within 10 seconds, service back within 60 seconds, no confirmed enrollment lost | Done within 3 developer-days, with no code changed outside the eligibility module and its tests |

Two differences are worth noticing. In the modifiability scenario, the response is carried out by *developers*, not by the running system, and the environment is a point in the lifecycle rather than an operating condition. And in the availability scenario, the response measure has three parts, because detection time, recovery time, and lost data are three different ways the system can fail its users.

### General and Concrete Scenarios

The scenarios above are **concrete scenarios**: every part names something in this particular system. A **general scenario** is system-independent: for one quality attribute, it lists the kinds of values each part can take {% cite Bass2012 %}. The general scenario for availability, for example, lists the kinds of faults a component can show: it fails to respond (omission), keeps failing to respond (crash), responds too early or too late (timing), or responds with a wrong value.

General scenarios are a checklist for writing concrete ones. Going through the list of fault kinds for the enrollment database raises questions that the crash scenario does not answer: what if the database answers, but only after 30 seconds? What if a replica returns stale seat counts? Each answer that matters becomes another concrete scenario.

A real system ends up with many concrete scenarios, and they cannot all be the top priority. Architects rank them by how much each matters to the stakeholders and how hard it is to achieve, for example by arranging them in a *utility tree* {% cite Bass2012 %}, so that design effort goes first to the scenarios that are both important and difficult.

### What Makes a Scenario Testable

The response measure is what turns a scenario into a test. The other parts tell you how to set the test up: the source and stimulus say what to generate, the environment says under which conditions, and the artifact says where to observe. The response measure is the pass/fail criterion.

* **Performance:** replay 2,000 enrollment requests per minute against the enrollment service in a peak-load test, record each response time, and check that the 95th percentile is at most 2 seconds and that every request got an answer.
* **Availability:** stop the primary database during a test run (fault injection) and measure how long detection and recovery take, then check that every enrollment confirmed before the crash is still there.
* **Modifiability:** you cannot run a change before someone requests it, but you can review a design against the scenario ("which modules would this rule change touch?") and, when the change arrives, record the effort it actually took.

The numbers in a response measure come from stakeholders, not from the architect's imagination. If you propose a number that nobody has agreed to yet, mark it as a proposal and confirm it, rather than presenting it as a requirement.

[Architecture Studio](/SEBook/tools/architecture-studio) lets you write a scenario in exactly these six parts, link it to a workload, and run a simulation that checks its response measure against a design. Its results also give the longest gap between completions, so a response measure such as "no gap between updates exceeds 200 ms" can be read straight from the run.

### Common Mistakes

* **A response measure that restates the response.** "The system responds quickly" is a response with an adjective, not a measure. Ask: what number, or what observable condition, would make this pass or fail?
* **A design decision in the response.** "The system serves the request from a cache" names a tactic, not an outcome. Keep the scenario about the problem, as in [Requirements vs. Design](#requirements-vs-design), so that the architect can still compare solutions.
* **A stimulus without a rate or size.** "Many users" or "a large file" cannot be reproduced in a test. Give an arrival rate, a count, or a size.
* **Only the normal environment.** The scenarios that break systems happen at peak load, during a failover, or while a deployment is in progress. Write those down explicitly.
* **"The whole system" as the artifact when one part matters.** If only the payment path must survive a crash, say so; otherwise the requirement looks more expensive than it is.
* **Several stimuli in one scenario.** "When the database crashes or the network is slow or traffic doubles" is three scenarios with three different responses. Split it.
* **A statistic that hides the users who suffer.** An average of 1 second allows some requests to take 30 seconds. If the slowest requests matter, specify a percentile or a maximum.

For more examples of weak and strong quality specifications across ten quality attributes, and for the common specification smells, see [Quality Attributes: Specifying Quality Requirements](/SEBook/quality_attributes.html#specifying-quality-requirements). For the design decisions that help a system meet its scenarios, see [Architectural Tactics](/SEBook/architectural_tactics.html#architectural-tactics-overview).

## Formal Requirements Specifications


# Requirements Elicitation

Two old roommates tried to share their Saturday breakfast by message, one in Seattle and one on Mars. A Mars residents’ cooperative has hired your company to build their correspondence software. Interview the two friends and the steward of the relay that carried their messages, then write requirements you could test. [Interview the Earth and Mars stakeholders]({{ '/SEBook/interviews/mars-friends/' | relative_url }}).

A concert cue desk turned green while a performer was still waiting. Interview the crew, compare their accounts, and write a requirement you could test. [Interview the concert crew]({{ '/SEBook/interviews/concert-cues/' | relative_url }}).

{% include quiz.html id="requirements" %}
