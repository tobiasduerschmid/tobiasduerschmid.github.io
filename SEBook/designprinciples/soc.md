---
title: Separation of Concerns
layout: sebook
---

# A Motivating Story

Imagine you have been hired to build a digital version of **Monopoly**. You start cheerfully: you model players, the board, properties, dice rolls, and community-chest cards, all in one sprawling `Game` class. The UI calls into `Game`. `Game` calls back into the UI. Players are drawn directly from inside the turn logic.

Two weeks in, the designer comes by and says:

> *"Actually, some customers want to play in the terminal. Others on a tablet. And the live-casino team wants a glitzy 3D wheel-of-fortune version that runs the exact same game logic."*

You open your editor, and your heart sinks. The rules for landing on a property are buried inside the code that draws the board. The dice-roll logic directly pops up a JavaScript dialog. Removing the UI would remove the game. Adding a second UI means rewriting the entire game engine twice.

This is a **design principle problem**, not a programming skill problem. The code mixes together things that should be independent: *what the game is* (rules, state, transitions) and *how the game is shown* (buttons, colors, animations). Because they are tangled, neither can change without breaking the other.

The principle you need is called **Separation of Concerns** (SoC).

# The Principle

> *Systems should be divided into distinct sections, or **concerns**, where each section addresses a separate, specific goal, purpose, or responsibility. The goal is to make the system easier to develop, maintain, and evolve.*

A **concern** is any single aspect of a system's functionality or behavior that a developer might reason about independently: how data is stored, how a user clicks a button, how a password is hashed, how errors are logged, how a network packet is parsed. Separation of Concerns says: **give each such aspect its own dedicated place in the code, and keep the places from knowing more about each other than they absolutely must**.

This course treats SoC as the **most important general design principle** in software engineering. Almost every other principle you will meet (e.g., modularity, information hiding, the SOLID principles, Model-View-Controller or MVC, layered architecture, and microservices) is a more specific refinement of this one idea.

## Where the Name Comes From

The term was coined by **Edsger W. Dijkstra** in his 1974 note *["On the Role of Scientific Thought" (EWD 447)](https://www.cs.utexas.edu/~EWD/transcriptions/EWD04xx/EWD447.html)*. Dijkstra was reflecting on what makes scientific thinking effective and wrote:

> *"Let me try to explain to you, what to my taste is characteristic for all intelligent thinking. It is, that one is willing to study in depth an aspect of one's subject matter in isolation for the sake of its own consistency, all the time knowing that one is occupying oneself only with one of the aspects. We know that a program must be correct and we can study it from that viewpoint only; we also know that it should be efficient and we can study its efficiency on another day… It is what I sometimes have called **'the separation of concerns'**, which, even if not perfectly possible, is yet the only available technique for effective ordering of one's thoughts."*

Two things are worth noticing about this quote:

1. **Dijkstra admits it is never perfect.** No decomposition separates every concern completely. SoC is a matter of degree, not a property that a system either has or lacks.
2. **He frames it as a thinking tool, not a coding tool.** The reason SoC matters in code is that code has to be reasoned about by you, by your teammates, and by your future self at 2am with a bug report. Working memory is small (humans can hold only ~4 interacting elements at once). If everything depends on everything, no one can ever hold "the part that matters" in their head.

# Why It Matters

Separation of Concerns is not a style preference. It directly changes outcomes a team cares about.

1. **Local reasoning.** You can understand one concern without keeping the others in mind. When you read the `render()` function, you don't need to simultaneously remember how the database schema works.
2. **Parallel work.** If three developers can pick three concerns, they can work without constantly interfering with each other's changes. Conway's Law (a system's structure tends to mirror the communication structure of the team that builds it) causes fewer problems when concerns are well separated.
3. **Independent evolution.** When a concern changes (e.g., a new UI framework, a new database, or a new authentication provider), only that concern's code needs to change, *if* the seams (the boundaries between concerns) were drawn well.
4. **Testability.** Concerns with clean interfaces can be tested in isolation, often with fakes/stubs for the rest.
5. **Reusability.** A concern with no hidden dependencies can be lifted out and used elsewhere. The Monopoly game engine above, once separated from its UI, can power a command-line interface (CLI), a web app, and a casino live-stream at the same time, all from one shared copy of the game logic.

In contrast, the symptoms of poor SoC are predictable and painful: the *God Class* that grows indefinitely; the *Shotgun Surgery* where one change forces edits in ten files; the "fragile base class" where touching anything breaks something unrelated. Industry studies have found that these modularity problems are a major source of **technical debt** (the extra future work caused by shortcuts taken now) and future maintenance cost. The price is paid months to years after the bad decomposition, which is why students often underappreciate it the first time around *(Cai et al., 2013, CSEE&T)*.

# Canonical Examples

SoC shows up at every level of abstraction. Spotting it in familiar places makes it concrete.

## Example 1: Web Pages (HTML, CSS, JavaScript) {#example-1--web-pages-html-css-javascript}

The most familiar example on the web:

| Language   | Concern               | Question it answers                           |
|------------|-----------------------|-----------------------------------------------|
| **HTML**   | Structure / content   | *What* is on the page?                        |
| **CSS**    | Presentation / style  | *How* should it look?                         |
| **JavaScript** | Behavior / interaction | *What should happen* when the user acts? |

Because of this split, you can restyle a page by swapping its CSS file instead of rewriting the page. You can audit a page's accessibility by focusing on its HTML semantics alone. Each language specializes, and together they compose.

**Violation:** Inline `style="color: red"` attributes, `<font>` tags, and `onclick="lots of logic here"` mix presentation and behavior back into structure. They *work*, but they undo the benefits of the separation.

## Example 2: The Monopoly Game (Two Layers) {#example-2--the-monopoly-game-two-layers}

For the motivating story at the top of this chapter, the fix for the Monopoly tangle is to split the code into two distinct layers:

<div class="uml-class-diagram-container" data-uml-type="class" data-uml-spec='@startuml
layout portrait
class TerminalUI <<presentation>>
class WebUI <<presentation>>
class Casino3DUI <<presentation>>

class Game <<application>>
class Board <<domain>>
class Player <<domain>>
class PropertyCard <<domain>>

TerminalUI --> Game : calls
WebUI --> Game : calls
Casino3DUI --> Game : calls

Game *-- Board : owns
Game *-- Player : manages
Board *-- PropertyCard : contains

note top of TerminalUI
  Presentation layer:
  displays state and collects input.
end note

note right of Game
  Application layer:
  implements the rules.

  Has no idea which UI exists.
  Exposes getters, commands,
  and change-callbacks.
end note
@enduml'></div>

* **Presentation Layer**: *displays* information and *collects* input (e.g., positions on the board, dice animations, buttons, and fonts).
* **Application Layer**: *implements* rules and behavior (e.g., what happens when Mohamed lands on Royce Hall, what a community-chest card does, and whose turn it is).

The Application Layer **doesn't even know a UI exists**. It just exposes three kinds of interaction:

<div class="inline-language-switcher" data-language-switcher data-default-language="java">
  <div class="inline-language-tabs" role="tablist" aria-label="Application layer interaction code language">
    <button type="button" role="tab" data-language-option="java" aria-selected="true">Java</button>
    <button type="button" role="tab" data-language-option="cpp" aria-selected="false">C++</button>
    <button type="button" role="tab" data-language-option="python" aria-selected="false">Python</button>
    <button type="button" role="tab" data-language-option="ts" aria-selected="false">TypeScript</button>
  </div>

  <div class="inline-language-panel is-active" data-language-panel="java" role="tabpanel" markdown="1">
```java
// 1) Getters: pull current state
game.getCurrentBalance(player);

// 2) Commands: forward user intent
game.buyProperty("Royce Hall", mohamed);

// 3) Callbacks: push state changes back
game.onBalanceChanged((player, newBalance) ->
    ui.updateBalance(player, newBalance)
);
```
  </div>

  <div class="inline-language-panel" data-language-panel="cpp" role="tabpanel" markdown="1">
```cpp
// 1) Getters: pull current state
game.getCurrentBalance(player);

// 2) Commands: forward user intent
game.buyProperty("Royce Hall", mohamed);

// 3) Callbacks: push state changes back
game.onBalanceChanged([&ui](const Player& player, int newBalance) {
    ui.updateBalance(player, newBalance);
});
```
  </div>

  <div class="inline-language-panel" data-language-panel="python" role="tabpanel" markdown="1">
```python
# 1) Getters: pull current state
game.get_current_balance(player)

# 2) Commands: forward user intent
game.buy_property(name="Royce Hall", player=mohamed)

# 3) Callbacks: push state changes back
game.on_balance_changed(lambda p, new: ui.update_balance(p, new))
```
  </div>

  <div class="inline-language-panel" data-language-panel="ts" role="tabpanel" markdown="1">
```typescript
// 1) Getters: pull current state
game.getCurrentBalance(player);

// 2) Commands: forward user intent
game.buyProperty("Royce Hall", mohamed);

// 3) Callbacks: push state changes back
game.onBalanceChanged((player, newBalance) => {
  ui.updateBalance(player, newBalance);
});
```
  </div>
</div>

With this split, three UIs can drive the *same* engine. A *headless* test suite (one without any real UI) can drive the engine too, by registering a fake "UI" that records what the engine told it. That means you can test the game rules without clicking through a UI.

## Example 3: Model–View–Controller (MVC) {#example-3--modelviewcontroller-mvc}

[MVC](/SEBook/designpatterns/mvc.html) is the most famous application of SoC to user-facing software *(Dobrean & Dioşan, 2019, SEKE)*:

| Component      | Concern                                                         |
|----------------|-----------------------------------------------------------------|
| **Model**      | Domain data and the rules that govern it                         |
| **View**       | Rendering the Model to the user                                  |
| **Controller** | Translating user input into Model mutations                      |

The Model does not know who is rendering it. The View does not know where the data came from. The Controller does not know how the View paints pixels. Each can change without dragging the others with it.

**Famous violation:** The "Massive View Controller" anti-pattern on iOS, where `UIViewController` subclasses grow into 2,000-line monsters that do networking, parsing, caching, validation, navigation, *and* view layout. This smell is widespread enough in iOS codebases to have its own name. It happens because developers forget that MVC is a *separation* of concerns and not only a naming convention *(Dobrean & Dioşan, 2019)*.

## Example 4: Layered Architecture {#example-4--layered-architecture}

Classical enterprise systems separate by layer:

<div class="uml-class-diagram-container" data-uml-type="class" data-uml-spec='@startuml
layout portrait
class PresentationLayer <<layer>>
class BusinessLogicLayer <<layer>>
class DataAccessLayer <<layer>>
class Database <<storage>>

PresentationLayer --> BusinessLogicLayer : uses
BusinessLogicLayer --> DataAccessLayer : uses
DataAccessLayer --> Database : reads and writes

note right of PresentationLayer
  UI screens and API endpoints.
  It translates user requests into
  application operations.
end note

note right of BusinessLogicLayer
  Rules, policies, and workflows.
  This layer decides what the
  system is allowed to do.
end note

note right of DataAccessLayer
  SQL, ORM mapping, caching,
  and repository logic.
end note

note right of Database
  Persistent data store.
  Postgres, MongoDB, or another
  database can sit behind the
  data-access interface.
end note
@enduml'></div>

Each layer depends only on the one below it. This means you can swap Postgres for MongoDB by rewriting only the Data Access Layer, provided its *interface* (the methods the Business Logic calls) stays the same.

## Example 5: Compilers (Lexer / Parser / Code Generator) {#example-5--compilers-lexer--parser--code-generator}

A compiler is one of the cleanest real-world examples:

* **Lexer**: turns raw source text into tokens. Concern: *"what characters cluster into a meaningful word?"*
* **Parser**: turns tokens into an abstract syntax tree (AST). Concern: *"what grammatical structure do these tokens form?"*
* **Semantic analyzer**: checks types and scopes.
* **Code generator**: emits target machine code from the AST.

Each stage receives a data structure, does one job, and emits a new data structure. You can replace the code generator (x86 → ARM) without rewriting the lexer. You can reuse the lexer in a syntax-highlighting IDE plugin without shipping the code generator.

## Example 6: Operating Systems {#example-6--operating-systems}

Modern operating systems separate *kernel-space* concerns (memory management, scheduling, device drivers) from *user-space* concerns (your apps) with a hard protection boundary. Your text editor does not (and cannot) decide how CPU cycles are scheduled. This separation is enforced by hardware.

## Example 7: Microservices {#example-7--microservices}

A microservice architecture separates concerns into independently deployable services, each owning its data and responsibilities *(Zhong et al., 2024, IEEE TSE)*. Refactoring microservices to better match concerns (e.g., when a single service implements two unrelated concerns) is a common and non-trivial design task. This suggests that getting SoC right is still hard at the architectural level.

# Related Concepts

Students often confuse SoC with closely related concepts. The table below shows how they differ.

| Concept                  | What it says                                                                                      | Relationship to SoC                                                                 |
|--------------------------|---------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------|
| **Modularity**           | Split a system into independent work units (modules).                                              | SoC tells you *on what axis* to split; modularity is the physical splitting.         |
| **[Information Hiding](/SEBook/designprinciples/informationhiding.html)** | Hide each design decision likely to change behind a stable interface.                              | SoC identifies *which* concerns to isolate; Information Hiding says *how* to encapsulate them. |
| **[Single Responsibility (SRP)](/SEBook/designprinciples/solid.html)**    | A class should have one reason to change (serve one actor).                                        | SRP is SoC applied at the *class* level.                                              |
| **High Cohesion**        | Elements within a module should belong together functionally.                                      | SoC promotes cohesion: a well-separated concern is by definition cohesive.            |
| **Low Coupling**         | Different modules should depend on each other as little as possible.                                | SoC promotes low coupling: separate concerns share only a narrow interface.           |

**Cohesion and coupling are the metrics; SoC is the principle that drives you toward good values of those metrics.**

# Achieving SoC

Knowing the principle does not yet tell you how to apply it. These recurring mechanisms enforce separation in real code:

1. **Modules, namespaces, packages.** The crudest and most basic tool: putting things in different files and folders already gives you some separation.
2. **Interfaces and abstract types.** Define *what* one layer needs from another as a contract, not a concrete class. Pure SoC.
3. **Dependency inversion.** The high-level concern depends on an abstraction it *owns*; the low-level detail implements the abstraction. This lets you swap implementations.
4. **[Layered architecture](/SEBook/architectural_styles/layers.html).** Strict "depends-only-downward" rules between layers.
5. **Events and callbacks.** The Application Layer doesn't call the UI; instead, the UI *subscribes* ([Observer pattern](/SEBook/designpatterns/observer.html)). The Subject (the observed object, here the Application Layer) never knows the concrete subscriber.
6. **[MVC](/SEBook/designpatterns/mvc.html) / MVVM / MVP family.** Structural patterns (Model-View-Controller, Model-View-ViewModel, and Model-View-Presenter) that formalize common UI-domain separations.
7. **Aspect-oriented programming (AOP).** For **crosscutting concerns** (logging, security, transactions) that naturally touch every module, AOP lets you declare them in one place and weave them across the codebase *(Marin et al., 2009)*.

## Crosscutting Concerns

Some concerns do not fit into any single module. **Logging** happens in every service. **Authorization** happens on every request. **Transactions** wrap many different operations. These are called **crosscutting concerns** and they are SoC's hardest case.

The symptoms are **tangling** (logging code mixed into business logic) and **scattering** (the same logging code copy-pasted across every module) *(Marin et al., 2009, AutoSwEng)*. Traditional object-oriented (OO) decomposition can't cleanly express these concerns because classes don't cut across each other.

Solutions include:

* **Decorators / middleware** (e.g., Express middleware, Python decorators, and Java filters): wrap a function in code for an independent concern.
* **Aspect-oriented programming**: declare "every method matching pattern X gets logged" in one aspect file.
* **Dependency injection containers** that transparently inject concerns.

Don't let the existence of crosscutting concerns convince you SoC has failed. It only means some axes cut *perpendicular* to the module axis. Good systems handle both.

# Anti-Patterns

Learning to *see* poor SoC is half the skill. Common violations include:

* **God Class / Large Class.** One class with 50+ methods that touches everything. A clear warning sign that no decomposition is happening.
* **Massive View Controller.** Specific to iOS/UIKit: controllers that do networking, parsing, view configuration, and navigation all at once. Generalizes to any UI framework *(Dobrean & Dioşan, 2019)*.
* **Business logic in templates.** `<% if (user.getDiscount() > 0.3 && user.subscription.isActive()) %>` embedded in HTML. The view now makes business decisions.
* **SQL in UI code.** The button's click handler runs raw `SELECT * FROM...`. The moment the database changes, so does the button.
* **Stored-procedure monoliths.** All business logic lives in the database as stored procedures. The application becomes a thin UI-shell, but now the database is a single point of contention and cannot be swapped.
* **Feature envy.** Class A constantly reads and writes Class B's fields. It is "envious" of B, because the concern really belongs to B.
* **Scattered crosscutting.** Every method starts with 5 lines of logging and 10 lines of permission checks.

## Predict-Before-You-Read

Before reading the analysis, look at each snippet below and silently answer: *which concern is leaking into which?*

**Snippet A:**
```python
import sqlite3


def render_user_profile(user_id):
    conn = sqlite3.connect("users.db")
    row = conn.execute("SELECT name, email FROM users WHERE id=?", (user_id,)).fetchone()
    print(f"<h1>{row[0]}</h1><p>{row[1]}</p>")
```
> *Analysis:* Data-access (`sqlite3`), domain rules (none, but there should be), and presentation (`<h1>`, `print`) are all in one function. Three concerns, zero separation.

**Snippet B:**
```typescript
type User = { name: string };

const button = document.querySelector<HTMLButtonElement>("#load-users");
button?.addEventListener("click", async () => {
  const res = await fetch("/api/users");
  const users = await res.json() as User[];
  if (users.length > 100 && localStorage.getItem("premium") !== "true") {
    alert("Upgrade to premium!");
    return;
  }
  const list = document.getElementById("list");
  if (list) {
    list.innerHTML = users.map(user => `<li>${user.name}</li>`).join("");
  }
});
```
> *Analysis:* This click handler does networking, a business rule ("premium users can see >100"), and DOM (Document Object Model) rendering. Three concerns. If tomorrow the rule changes to "premium users can see >200", you have to find this click handler, and it is not where anyone would look.

**Snippet C:**
```python
# Presentation
def render_user_profile(user_id, user_service, renderer):
    user = user_service.get_user(user_id)
    renderer.show_profile(user)
```
> *Analysis:* Presentation calls out to a service for data and delegates display. Data and domain live behind `user_service`; presentation details live behind `renderer`. Each can change without the other.

## Common Misconceptions

* **"Just make everything private."** Visibility modifiers are a tool, not the principle. A God Class with private fields is still a God Class.
* **"SoC means one file per class."** File count is not a measure of separation. A folder of 50 tightly coupled classes is still one giant tangle.
* **"SoC is the same as SRP."** SRP is SoC applied specifically to classes and the actors that change them. SoC is broader. It applies at every scale: functions, classes, modules, services, architectures, and even disciplines (e.g., user-experience designers vs. backend teams).
* **"SoC means no dependencies."** Concerns always interact at their boundary. The principle is about *narrow, intentional* interaction, not *no* interaction.

# When NOT to Apply SoC

Applied mindlessly, SoC *creates* complexity instead of managing it:

* **Throwaway scripts.** A 30-line automation script doesn't need a Presentation Layer.
* **Single-variant systems.** If there will only ever be one UI and one database for all time, some of the seams add work without any benefit.
* **Premature abstraction.** Splitting `Game` into seven interfaces before you know the domain will usually split along the *wrong* lines. Wait until real change requests show you where the seams belong.
* **Performance-critical inner loops.** Sometimes the indirection between concerns has measurable cost. In a hot loop (a loop that runs very often), you can deliberately merge concerns for speed (and comment *loudly* about why).
* **Artificial splits.** If two "concerns" always change together, they are really one concern with a misleading name. Splitting them can add coordination and maintenance overhead to each change.

A useful rule: **the right number of abstractions is the smallest number that lets the system change gracefully.** Beyond that, every extra layer adds cost without benefit.

# A Five-Step Method

When you look at code you need to structure (or restructure), this is the working procedure:

1. **Enumerate the concerns.** What distinct aspects does this code address? Don't stop at two; try for five. Be suspicious of words like "and" in your descriptions ("parses the input **and** logs it **and** updates the cache").
2. **Identify axes of change.** Which concerns change for different reasons, on different timelines, because of different stakeholders?
3. **Draw the seams.** Where is the narrowest interface you could draw between two concerns? The ideal seam passes through a small number of method signatures, not many shared fields.
4. **Name the boundary.** `UserService`, `ReportRenderer`, `PaymentGateway`. Good names make good seams visible.
5. **Verify by simulating change.** Ask: *"If the database changes, how many files must I touch? If the UI changes, how many? If the pricing rule changes, how many?"* Each answer ideally points to a small, well-named subset.

# Summary

* **Separation of Concerns** divides a system into distinct sections, each addressing a separate goal.
* Coined by **Dijkstra (1974)** as a general *thinking* technique, it is the parent principle for most modern software design ideas.
* Benefits: local reasoning, parallel work, independent evolution, testability, reusability.
* Universal examples: HTML/CSS/JS, MVC, layered architectures, compilers, operating systems, microservices.
* Achieve it via modules, interfaces, layers, events, decorators, and AOP.
* Beware **crosscutting concerns**, because they need special mechanisms.
* Don't over-apply it; premature or artificial separation creates its own pain.
* Related to, but distinct from, modularity, information hiding, SRP, and high cohesion / low coupling.

## Further Reading

* Edsger W. Dijkstra. *["On the Role of Scientific Thought" (EWD 447)](https://www.cs.utexas.edu/~EWD/transcriptions/EWD04xx/EWD447.html)*. 1974.
* GeeksforGeeks. *[Separation of Concerns (SoC)](https://www.geeksforgeeks.org/software-engineering/separation-of-concerns-soc/)*.
* Yuanfang Cai, Rick Kazman, Ciera Jaspan, Jonathan Aldrich. "Introducing Tool-Supported Architecture Review into Software Design Education". *CSEE&T 2013*.
* Marius Marin, Arie van Deursen, Leon Moonen, Robin van der Rijst. "An Integrated Crosscutting Concern Migration Strategy and its Semi-Automated Application to JHotDraw". *Automated Software Engineering, 2009*.
* Dragoş Dobrean, Laura Dioşan. "Model View Controller in iOS Mobile Applications Development". *SEKE 2019*.
* Chenxing Zhong et al. "Refactoring Microservices to Microservices in Support of Evolutionary Design". *IEEE TSE 2024*.

# Practice

Test your understanding below. Answer from memory before you scroll back up, so you can see what you have forgotten. If you get stuck, reread the matching section and try again tomorrow.

## Reflection Questions

1. Pick a codebase you are currently working on. List three concerns that are *currently* separated and one concern that is currently *tangled*. What would it take to untangle it?
2. Is "separation of concerns" the same as "splitting code into files"? Argue both sides in two sentences each.
3. Explain why logging is almost always a crosscutting concern, but *billing* rarely is.
4. A teammate says, "We only have one database, so we don't need a Data Access Layer." When is this argument fair, and when is it dangerous?

## Knowledge Quiz

{% include quiz.html id="design_principle_soc" %}

## Retrieval Flashcards

{% include flashcards.html id="design_principle_soc" %}

*Tip: If you're stuck, explain each concept out loud to an imaginary friend before you look at the answer, because producing an explanation yourself helps you remember it better than rereading.*
