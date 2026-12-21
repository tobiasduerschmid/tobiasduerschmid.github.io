---
title: "UML Use Case Diagrams"
layout: sebook
---

# UML Use Case Diagrams

## Learning Objectives

By the end of this chapter, you will be able to:

1. **Identify** the core elements of a use case diagram: actors, use cases, system boundaries, and associations.
2. **Differentiate** between include, extend, and generalization relationships between use cases.
3. **Translate** a written description of system requirements into a use case diagram.
4. **Evaluate** when use case diagrams are appropriate versus other UML diagram types.

---

## 1. Introduction: Requirements from the User's Perspective

Before diving into the internal design of a system (class diagrams, sequence diagrams), we need to answer a fundamental question: **What should the system do?** Use case diagrams capture the requirements of a system **from the user's perspective**. They show the functionality a system must provide and which types of users interact with each piece of functionality.

A *use case* refers to a particular piece of functionality that the system must provide to a user, similar to a user story. Use cases are at a **higher level of abstraction** than other UML elements. While class diagrams model the code structure and sequence diagrams model object interactions, use case diagrams model the system's goals from the outside looking in.

> **Concept Check:** Before reading further, try to list 4-5 things a user might want to do with an online bookstore. What types of users might there be? Write your answers down, then compare them to the examples below.

---

## 2. Core Elements

### 2.1 Actors

An **actor** represents a role played by a user, or any other system, that interacts with the *subject* of a use case (UML 2.5.1 §18.2.1) {% cite OMG2017UML %}. The spec's primary notation is a stick figure with the role name below, but it defines **three** equivalent notations: a stick figure (Figure 18.6), a class rectangle with the keyword `«actor»` (Figure 18.7), or a custom icon that conveys the kind of actor (for example, a screen-and-keyboard icon for a non-human external system, Figure 18.8). Any of the three can be used for any actor; the choice is stylistic, not semantic.

Key points about actors:
- An actor is a **role**, not a specific person. One person can play multiple roles (e.g., a university professor might be both an "Instructor" and a "Student" in a course system).
- A single user can be represented by **multiple actors** if they interact with different parts of the system in different capacities.
- Actors are always **external** to the subject. They interact with it but are not part of it.

> **⚠ Roles, not job titles.** Name actors for the *role* they play in this system, not for their position in a company (guideline G65) {% cite Ambler2005 %}. Good names: *"Customer"*, *"Instructor"*, *"Support Agent"*. Bad names: *"Senior VP of Sales"*, *"Junior CSR"* (customer service representative). Job titles change when the human resources (HR) department reorganizes; roles describe what the system cares about. The same rule applies to user stories: **user-story actors must always be real users, never "As a system".**

> **Non-human actors exist.** An actor can be an *external system* (a payment gateway, an email provider) or even *Time itself*. Modeling guidelines recommend introducing a *Time* actor for use cases triggered on a schedule (e.g., payroll, monthly statements, and nightly batch jobs) {% cite Ambler2005 Seidl2015 %}. With this convention, the diagram shows what initiates every use case.

### 2.2 Use Cases

A **use case** is behavior the system performs with its actors that yields a result those actors value. Use cases are drawn as **ovals (ellipses)** containing the use case name.

- Use case names should describe a goal using a **verb phrase** (e.g., "Place Order", not "Order" or "OrderSystem").
- There will be one or more use cases per kind of actor. It is common for any reasonable system to have many use cases.

### 2.3 Subject (System Boundary)

The rectangle drawn around the use cases is called the **subject** in the UML 2.5.1 specification. However, many textbooks and tools use the term "system boundary", and the spec acknowledges it (§18.1.4: "A subject (sometimes called a *system boundary*)...") {% cite OMG2017UML %}. The subject represents the system (or component, or class) that *realizes* the contained use cases. The subject's name appears at the top of the rectangle. Actors are placed **outside** the subject, and use cases are placed **inside**.

### 2.4 Associations

An **association** is a line drawn from an actor to a use case, indicating that the actor participates in that use case.

### Putting the Basics Together

Here is a use case diagram for an automatic train system (an unmanned people-mover like those found in airports):

<div class="uml-class-diagram-container" data-uml-type="usecase" data-uml-spec='@startuml
actor Passenger
actor Technician
usecase "Ride" as UC1
usecase "Repair" as UC2
rectangle "Train System" {
  UC1
  UC2
}
Passenger -- UC1
Technician -- UC2
callout left of text "Passenger" : Actor: an outside role, played by a user or system
callout right of text "Ride" : Use case: valued behavior the system performs
callout top of text "Train System" : System boundary: the subject of these use cases
callout bottom of edge 1 middle : Association: this actor participates in the use case
@enduml'></div>

Reading this diagram: A **Passenger** can **Ride** the train, and a **Technician** can **Repair** the train. Both are roles (actors) external to the system.

---

## 3. Use Case Descriptions

A use case diagram shows *what* functionality exists, but not *how* it works. To capture the details, each use case should have a written **use case description** that includes:

- **Name:** A concise verb phrase (e.g., "Normal Train Ride").
- **Actors:** Which actors participate (e.g., Passenger).
- **Entry Condition:** What must be true before this use case begins (e.g., Passenger is at station).
- **Exit Condition:** What is true when the use case ends (e.g., Passenger has left the station).
- **Event Flow:** A numbered list of steps describing the interaction.

**Example: Normal Train Ride**

| Field | Value |
|-------|-------|
| **Name** | Normal Train Ride |
| **Actors** | Passenger |
| **Entry Condition** | Passenger is at station |
| **Exit Condition** | Passenger has left the station |

**Event Flow:**
1. Passenger arrives and presses the request button.
2. Train arrives and stops at the platform.
3. Doors open.
4. Passenger steps into the train.
5. Doors close.
6. Passenger presses the request button for their final stop.
7. Doors open at the final stop.
8. Passenger exits the train.

> **Concept Check:** Look at the event flow above. What would a *non-functional* requirement for this system look like? (Hint: Think about timing, safety, or capacity.) Non-functional requirements are not captured in use case diagrams. They are typically captured as Quality Attribute Scenarios (see the Requirements chapter).

---

## 4. Relationships Between Use Cases

Use cases rarely exist in isolation. UML defines three types of relationships between use cases: **inclusion**, **extension**, and **generalization**. Each is drawn as a dashed or solid arrow between use cases.

**Notation Rule:** For include and extend arrows, the arrows are **dashed with an open arrowhead** (UML 2.5.1 §18.1.4) {% cite OMG2017UML %} and point in the **reading direction** of the verb. The relationship label is written in **guillemets** (the quotation marks « and »). The spec uses `«include»` and `«extend»`; this chapter uses the ASCII shorthand `<<include>>` / `<<extend>>` throughout, which the spec allows where guillemets are not available (Annex C). Use the **base form** of the verb (e.g., `«include»`, not `«includes»`).

### 4.1 Inclusion (`<<include>>`)

A use case can **include** the behavior of another use case. This means the included behavior always runs as part of the including use case. Think of it as mandatory sub-behavior that has been factored out because multiple use cases share it.

<div class="uml-class-diagram-container" data-uml-type="usecase" data-uml-spec='@startuml
actor Customer
usecase "Purchase Item" as UC1
usecase "Track Packages" as UC2
usecase "Login" as UC3
rectangle "E-Commerce" {
  UC1
  UC2
  UC3
}
Customer -- UC1
Customer -- UC2
UC1 ..> UC3 : <<include>>
UC2 ..> UC3 : <<include>>
callout bottom of text "&lt;&lt;include&gt;&gt;" occurrence 2 : Include: the included behavior always runs as part of the including use case
@enduml'></div>

Reading this diagram: Whenever a customer **Purchases an Item**, they **always** Login. Whenever they **Track Packages**, they also **always** Login. The Login behavior is shared, so it is factored out into its own use case and included by both.

**Arrow direction:** The arrow points **from the including use case to the included use case** (from "Purchase Item" to "Login").

### 4.2 Extension (`<<extend>>`)

An `<<extend>>` relationship inserts extra behavior into a base use case at an extension point. The insertion happens when the extend condition is true. If an extend has no condition, UML treats that condition as true, so the extension always runs. A condition is what makes the extra behavior optional. The diagram can show the condition in a note attached to the arrow, but it does not have to (UML 2.5.1 §18.1.4). Therefore, an `<<extend>>` arrow without a note can still have a condition, for example one stated in the use case description.

**Extension points (optional).** A base use case can declare specific named *points* inside its flow where extensions can plug in. The `<<extend>>` relationship can name which point it attaches to, and an optional `{condition}` note on a dashed comment line states when the extension fires. Guideline G83 advises skipping extension points on diagrams unless the flow is genuinely ambiguous {% cite Ambler2005 %}. The detail usually fits better inside the textual use case description than on the picture.

<div class="uml-class-diagram-container" data-uml-type="usecase" data-uml-spec='@startuml
actor Customer
usecase "Purchase Item" as UC1
usecase "Log Debug Info" as UC2
rectangle "E-Commerce" {
  UC1
  UC2
}
Customer -- UC1
UC2 ..> UC1 : <<extend>>
callout right of text "&lt;&lt;extend&gt;&gt;" : Extend: inserted when its condition holds
@enduml'></div>

Reading this diagram: This `<<extend>>` has no condition, so debug logging is inserted whenever a purchase reaches the extension point. To make logging optional, add a condition; the extension then runs only when that condition is true. The base use case does not mention the extension. The arrow points from the extension to the base.

**Arrow direction:** The arrow points **from the extending use case to the base use case** (from "Log Debug Info" to "Purchase Item"). This is the opposite direction from `<<include>>`.

### 4.3 Generalization

Just like class generalization, a **specialized use case** can replace or enhance the behavior of a generalized use case. Generalization uses a **solid line with a hollow triangle arrowhead** pointing to the generalized (parent) use case.

<div class="uml-class-diagram-container" data-uml-type="usecase" data-uml-spec='@startuml
usecase "Synchronize Data" as UC1
usecase "Synchronize Wirelessly" as UC2
usecase "Synchronize Serially" as UC3
rectangle "Sync System" {
  UC1
  UC2
  UC3
}
UC2 --|> UC1
UC3 --|> UC1
callout left of shape polygon occurrence 2 : Generalization: a more specific kind of the parent
@enduml'></div>

Reading this diagram: "Synchronize Wirelessly" and "Synchronize Serially" are both specialized versions of "Synchronize Data". Either can be used wherever the general "Synchronize Data" use case is expected.

> **Concept Check:** Without looking at the diagrams above, answer: Which direction does the `<<include>>` arrow point? Which direction does the `<<extend>>` arrow point? What arrowhead style does generalization use?
>
> <details>
> <summary><i>Reveal Answer</i></summary>
> <code>&lt;&lt;include&gt;&gt;</code> points from the <b>including</b> use case to the <b>included</b> use case. <code>&lt;&lt;extend&gt;&gt;</code> points from the <b>extending</b> use case to the <b>base</b> use case. Generalization uses a <b>solid line with a hollow triangle</b>.
> </details>

---

## 5. Include vs. Extend: A Comparison

Students often confuse `<<include>>` and `<<extend>>`. Here is a direct comparison:

| Feature | `<<include>>` | `<<extend>>` |
|---------|--------------|-------------|
| **When it happens** | The included behavior always runs as part of the including use case | **When its condition is true.** No condition means the extension runs |
| **Arrow direction** | From base (including) use case **to** included use case | From extending use case **to** base (extended) use case |
| **Analogy** | Like a function call that always executes | Like a hook that runs when its condition is true |
| **Example** | "Purchase Item" always includes "Login" | "Purchase Item" can be extended by "Apply Coupon" |

---

## 6. Putting It All Together: Library System

Let's read a complete use case diagram that combines all the elements we have learned.

<div class="uml-class-diagram-container" data-uml-type="usecase" data-uml-spec='@startuml
actor Customer
usecase "Loan Book" as UC1
usecase "Borrow Book" as UC2
usecase "Check Identity" as UC3
rectangle "My Library" {
  UC1
  UC2
  UC3
}
Customer -- UC1
Customer -- UC2
UC1 ..> UC3 : <<include>>
UC2 ..> UC3 : <<include>>
callout left of text "Customer" : Actor: an outside role, played by a user or system
callout top of text "My Library" : System boundary: the subject of these use cases
callout right of text "Loan Book" : Use case: valued behavior the system performs
callout bottom of text "&lt;&lt;include&gt;&gt;" occurrence 2 : Include: the included behavior always runs as part of the including use case
@enduml'></div>

### System Walkthrough

1. **Actors:** There is one actor, **Customer**, who interacts with the library system.
2. **Use Cases:** The system provides three pieces of functionality: Loan Book, Borrow Book, and Check Identity.
3. **Associations:** The Customer can Loan a Book or Borrow a Book.
4. **Inclusion:** Both Loan Book and Borrow Book **always** include checking the customer's identity. This shared behavior is factored out rather than duplicated.

> **Think, then discuss with a classmate:** In plain English, describe what this use case diagram says. What would happen if we added an `<<extend>>` relationship from a new use case "Charge Late Fee" to "Loan Book"?

---

## Real-World Examples

These three examples show use case diagrams applied to modern platforms. Pay close attention to the direction of arrows and the distinction between `<<include>>` (always happens) and `<<extend>>` (sometimes happens). Students often confuse these two relationships.

---

### Example 1: GitHub (Repository Collaboration) {#example-1-github--repository-collaboration}

**Scenario:** A shared codebase has three types of actors: contributors who submit code, maintainers who review and merge, and an automated continuous integration (CI) bot. CI checks are mandatory before merging, so this is an `<<include>>`, not an `<<extend>>`.

<div class="uml-class-diagram-container" data-uml-type="usecase" data-uml-spec='@startuml
actor Contributor
actor Maintainer
actor "CI Bot" as CI
usecase "Create Pull Request" as UC1
usecase "Review Code" as UC2
usecase "Merge Pull Request" as UC3
usecase "Run CI Checks" as UC4
usecase "Authenticate" as UC5
rectangle "GitHub Repository" {
  UC1
  UC2
  UC3
  UC4
  UC5
}
Contributor -- UC1
Maintainer -- UC2
Maintainer -- UC3
CI -- UC4
UC1 ..> UC5 : <<include>>
UC3 ..> UC4 : <<include>>
callout left of element CI : Actor: an outside role, played by a user or system
callout top of text "GitHub Repository" : System boundary: the subject of these use cases
callout left of text "Create Pull Request" : Use case: valued behavior the system performs
callout right of text "&lt;&lt;include&gt;&gt;" occurrence 2 : Include: the included behavior always runs as part of the including use case
@enduml'></div>

**Reading the diagram:**

1. **`CI Bot` as a non-human actor:** Actors don't have to be people. Any external role that interacts with the system qualifies (e.g., automated services, payment providers, and external APIs). The CI bot initiates the `Run CI Checks` use case just as a human would trigger any other.
2. **`<<include>>` (Create Pull Request → Authenticate):** You cannot create a pull request (PR) without being logged in. This is mandatory, unconditional behavior, so `<<include>>` is correct. The arrow points *from the base* toward the included behavior.
3. **`<<include>>` (Merge PR → Run CI Checks):** A maintainer cannot merge without CI passing. The checks run automatically as part of every merge, so they are not optional. This is another `<<include>>`.
4. **What is NOT shown:** There is no `<<extend>>` here. Use `<<extend>>` when extra behavior is inserted only under a condition. This workflow has no such conditional addition.
5. **Modeling simplification:** In reality, every action in this diagram requires authentication on GitHub, so `Review Code` and `Merge Pull Request` would each `<<include>>` `Authenticate` too. We show authentication only on `Create Pull Request` to keep the diagram readable. Do not read this as "review and merge are unauthenticated". Real diagrams often face the same trade-off between completeness and clarity.

---

### Example 2: Airbnb (Accommodation Booking) {#example-2-airbnb--accommodation-booking}

**Scenario:** Guests search and book; hosts list properties; payment is handled by an external service. Leaving a review extends the booking flow when the guest chooses to write one. This is an `<<extend>>` with that condition.

<div class="uml-class-diagram-container" data-uml-type="usecase" data-uml-spec='@startuml
actor Guest
actor Host
actor "Payment Service" as PS
usecase "Search Listings" as UC1
usecase "Book Accommodation" as UC2
usecase "Process Payment" as UC3
usecase "Leave Review" as UC4
usecase "List Property" as UC5
rectangle "Airbnb Platform" {
  UC1
  UC2
  UC3
  UC4
  UC5
}
Guest -- UC1
Guest -- UC2
Guest -- UC4
Host -- UC5
PS -- UC3
UC2 ..> UC3 : <<include>>
UC4 ..> UC2 : <<extend>>
callout left of text "Host" : Actor: an outside role, played by a user or system
callout top of text "Airbnb Platform" : System boundary: the subject of these use cases
callout right of text "&lt;&lt;include&gt;&gt;" : Include: the included behavior always runs as part of the including use case
callout left of text "&lt;&lt;extend&gt;&gt;" : Extend: inserted when its condition holds
callout left of text "Search Listings" : Use case: valued behavior the system performs
@enduml'></div>

**Reading the diagram:**

1. **`<<include>>` (Booking → Payment):** Every booking always processes payment. There is no booking without payment. The arrow points *from* `Book Accommodation` *toward* `Process Payment`.
2. **`<<extend>>` (Review → Booking):** A review is inserted into booking when its condition holds (here, when the guest chooses to write one). The diagram omits that condition text. The arrow points *from* `Leave Review` *toward* `Book Accommodation`, the opposite direction from `<<include>>`.
3. **`Payment Service` as an external actor:** The payment provider lives outside the Airbnb platform boundary. Showing it as an actor with an association to `Process Payment` makes the external dependency visible in the requirements model.
4. **Arrow direction summary:** `<<include>>` points *toward* the included behavior, which always runs as part of the including use case. `<<extend>>` points *toward* the base use case that receives the extension when the condition is true. Both use dashed arrows; only the direction differs.

---

### Example 3: University LMS (Canvas-Style Learning Platform) {#example-3-university-lms--canvas-style-learning-platform}

**Scenario:** In a learning management system (LMS), students submit assignments and view grades; instructors grade and post announcements. Both roles require authentication for sensitive operations. An email notification extends the announcement flow when the instructor chooses to send one.

<div class="uml-class-diagram-container" data-uml-type="usecase" data-uml-spec='@startuml
actor Student
actor Instructor
usecase "Submit Assignment" as UC1
usecase "Grade Submission" as UC2
usecase "View Grades" as UC3
usecase "Post Announcement" as UC4
usecase "Authenticate" as UC5
usecase "Send Email Notification" as UC6
rectangle "Learning Management System" {
  UC1
  UC2
  UC3
  UC4
  UC5
  UC6
}
Student -- UC1
Student -- UC3
Instructor -- UC2
Instructor -- UC4
UC1 ..> UC5 : <<include>>
UC2 ..> UC5 : <<include>>
UC6 ..> UC4 : <<extend>>
callout left of text "Student" : Actor: an outside role, played by a user or system
callout top of text "Learning Management System" : System boundary: the subject of these use cases
callout right of text "&lt;&lt;extend&gt;&gt;" : Extend: inserted when its condition holds
callout bottom of text "&lt;&lt;include&gt;&gt;" occurrence 2 : Include: the included behavior always runs as part of the including use case
callout left of text "Submit Assignment" : Use case: valued behavior the system performs
@enduml'></div>

**Reading the diagram:**

1. **Multiple use cases sharing one `<<include>>` target:** Both `Submit Assignment` and `Grade Submission` include `Authenticate`. This is the real value of `<<include>>`: one shared behavior, referenced from many places and maintained in one spot. If authentication changes, you update it once.
2. **`<<extend>>` for a conditional notification:** `Send Email Notification` extends `Post Announcement`. The email is inserted when the instructor chooses to send one. That choice is the condition; the diagram does not spell the condition out.
3. **Role separation:** Students and Instructors have distinct, non-overlapping primary interactions. A student cannot grade; an instructor is not shown submitting assignments. The diagram communicates the access control model at a glance.
4. **`Authenticate` has no actor association:** `Authenticate` is never triggered directly by an actor. It is always triggered by another use case (`<<include>>`). This is correct, because actors initiate top-level use cases, not shared sub-behaviors.

---

## ⚠ Common Use Case Diagram Mistakes

| # | Mistake | Fix |
|---|---|---|
| 1 | **`<<include>>` and `<<extend>>` arrows pointing the wrong way** | Remember (UML 2.5.1 §18.1.4) {% cite OMG2017UML %}: `<<include>>` points *from base (including) → included*; `<<extend>>` points *from extension → base (extended)*. They are opposite directions. |
| 2 | **Actors named with job titles instead of roles** (*"VP of Sales"*) | Name the *role* (*"Sales Rep"*). Roles describe what the system cares about; titles change with HR. |
| 3 | **Missing actor on use cases**: a use case with no initiator | Every top-level use case must be triggered *by someone* (actor, external system, or `Time`). If nobody triggers it, why is it in the diagram? |
| 4 | **Functional decomposition via `<<include>>`**: breaking every internal step into its own use case | Use cases are *user-visible goals*, not functions. If your diagram contains "validate input" or "query database" as use cases, you are modeling the design instead of the requirements. |
| 5 | **Modeling the graphical user interface (GUI)**: use cases like *"Click Save button"* or *"Open menu"* | Use cases describe *what* the user wants to achieve, not *how* they click through the UI. "Save draft" is a use case; "click the floppy-disk icon" is not. |

## 7. Active Recall Challenge

Grab a blank piece of paper. Without looking at this chapter, try to draw the use case diagram for the following scenario:

1. A **Student** can **Enroll in Course** and **View Grades**.
2. A **Professor** can **Create Course** and **Submit Grades**.
3. Both Enroll in Course and Create Course always include **Authenticate** (login).
4. **Export Transcript** extends **View Grades** when the student asks for a transcript.

After drawing, review your diagram against the rules in sections 2-4. Check: Are your arrows pointing in the correct direction? Did you use dashed lines for include/extend?

---

## 8. Interactive Practice

Test your knowledge with these exercises, and answer each one from memory before you look back at the chapter.

### Knowledge Quiz
{% include quiz.html id="uml_use_case_diagram_examples" %}

### Retrieval Flashcards
{% include flashcards.html id="uml_use_case_diagram_examples" %}

*Pedagogical Tip: If you find these questions hard, that is a good sign. Recalling an answer with effort is what makes your understanding last. Come back to them tomorrow, because [spacing out practice and mixing topics](/blog/evidence-based-study-tips-for-college-students/) helps you remember more.*
