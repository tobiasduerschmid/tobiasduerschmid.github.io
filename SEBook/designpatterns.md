---
title: Design Patterns
layout: sebook
---

<link rel="stylesheet" href="/css/song-video.css">
<link rel="stylesheet" href="/css/print-light.css">

**Start with the song.** *Same Shape, Not the Same* is a four-and-a-half-minute musical about why two patterns can have the same class diagram and still be different patterns. An intern's first pull request calls an order's status a Strategy; the review comes back: that's State. Then three rounds put look-alike patterns side by side, each pair played by twins in the same costume: Strategy and State, Adapter and Façade, Observer and Mediator. Each pattern shows its structure as a UML diagram on a food-delivery app and names the price its rival pays, and each ruling decides by the problem a pattern solves, not by its boxes. Near the end, the song's bridge asks when a pattern is worth its cost at all. It ends with a six-question pop quiz, sung as call and response: think of your answer before the crowd shouts it, or turn on the player's quiz pauses to stop before each answer. Captions are on by default.

Before you press play, predict: two designs have the same class diagram, a class that holds an interface with three implementations. In one, the caller picks how to split a restaurant bill; in the other, an order moves itself from placed to cooking to on the way. Which is Strategy, which is State, and what tells you, if not the boxes?

{% include song-video.html song=site.data.songs.same_shape_not_the_same id="design-patterns-song" %}

# Overview

**Learning goal:** Given a proposed change, identify what varies, compare a pattern with a simpler design, and explain both the benefit and the new cost. The examples assume familiarity with interfaces, inheritance, and object composition; recognizing a class diagram alone is not the goal.

In software engineering, a design pattern is a ==common, acceptable solution to a recurring design problem that arises within a specific context==. The concept did not originate in computer science, but rather in architecture. Christopher Alexander, an architect who pioneered the idea of *pattern languages*, defined a pattern (*A Pattern Language*, 1977): **"Each pattern describes a problem which occurs over and over again in our environment, and then describes the core of the solution to that problem, in such a way that you can use this solution a million times over, without ever doing it the same way twice"**.

In software development, design patterns refer to medium-level abstractions that describe structural and behavioral aspects of software. They sit between low-level language **idioms** (like how to efficiently concatenate strings in Java) and large-scale **architectural patterns** (like Model-View-Controller or client-server patterns). Structurally, they deal with classes, objects, and the assignment of responsibilities; behaviorally, they govern method calls, message sequences, and execution semantics. 

## Anatomy of a Pattern
A true pattern is more than simply a good idea or a random solution; it requires a structured format to capture the problem, the context, the solution, and the consequences. While various authors use slightly different templates, the fundamental anatomy of a design pattern contains the following essential elements:

* **Pattern Name**: A good name is important, because it becomes a handle (a short label) that we can use to describe a design problem, its solution, and its consequences in a word or two. Naming a pattern increases our design vocabulary, allowing us to design and communicate at a higher level of abstraction.
* **Context**: This defines the recurring situation or environment in which the pattern applies and where the problem exists.
* **Problem**: This describes the specific design issue or goal you are trying to achieve, along with the constraints symptomatic of an inflexible design.
* **Forces**: This outlines the trade-offs and competing concerns that must be balanced by the solution.
* **Solution**: This describes the elements that make up the design, their relationships, responsibilities, and collaborations. It specifies the static structure and the run-time behavior of the participating classes and objects.
* **Consequences**: This explicitly lists the results, costs, and benefits of applying the pattern, including its impact on system flexibility, extensibility, portability,  performance, and other quality attributes.

## GoF Design Patterns

The GoF (Gang of Four) design patterns, named after the four authors of the book *Design Patterns* (Gamma, Helm, Johnson, and Vlissides), are organized into three categories based on the *type of design problem* they address:

The full GoF catalog contains 23 patterns (5 creational, 7 structural, 11 behavioral). The lists below cover the subset we treat in detail in this chapter; the remaining GoF patterns (Prototype; Bridge, Decorator, Flyweight, Proxy; Chain of Responsibility, Interpreter, Iterator, Memento, Template Method) are equally important and worth studying from the original catalog.

**Creational Patterns** address the problem of *object creation* (how to instantiate objects in a flexible, decoupled way):
* [**Factory Method**](/SEBook/designpatterns/factory_method.html): Defines an interface for creating an object but lets subclasses decide which class to instantiate, deferring creation to subclasses.
* [**Abstract Factory**](/SEBook/designpatterns/abstract_factory.html): Provides an interface for creating families of related objects without specifying their concrete classes.
* [**Builder**](/SEBook/designpatterns/builder.html): Separates step-by-step construction of a complex object from the representation being built.
* [**Singleton**](/SEBook/designpatterns/singleton.html): Ensures a class has only one instance while providing a controlled global point of access to it.

**Structural Patterns** address the problem of *class and object composition* (how to assemble objects and classes into larger structures):
* [**Adapter**](/SEBook/designpatterns/adapter.html): Converts the interface of a class into another interface clients expect, letting classes work together that otherwise couldn't due to incompatible interfaces.
* [**Composite**](/SEBook/designpatterns/composite.html): Composes objects into tree structures to represent part-whole hierarchies, letting clients treat individual objects and compositions uniformly.
* [**Façade**](/SEBook/designpatterns/facade.html): Provides a unified interface to a set of interfaces in a subsystem, making the subsystem easier to use.

**Behavioral Patterns** address the problem of *object interaction and responsibility* (how objects communicate and distribute work):
* [**Strategy**](/SEBook/designpatterns/strategy.html): Defines a family of algorithms, encapsulates each one, and makes them interchangeable, letting the algorithm vary independently from clients that use it. Selection can happen during construction or later at runtime.
* [**Observer**](/SEBook/designpatterns/observer.html): Establishes a one-to-many dependency between objects, so that when one object (the subject) changes state, all its dependents are notified and updated automatically.
* [**Command**](/SEBook/designpatterns/command.html): Encapsulates a request as an object, allowing invokers (the objects that trigger requests) to be configured with different actions and supporting undo, queuing, logging, and macro commands.
* [**State**](/SEBook/designpatterns/state.html): Encapsulates state-based behavior into distinct classes, allowing a context object to dynamically alter its behavior at runtime by delegating operations to its current state object.
* [**Mediator**](/SEBook/designpatterns/mediator.html): Encapsulates how a set of objects interact by introducing a mediator object that centralizes complex communication logic.
* [**Visitor**](/SEBook/designpatterns/visitor.html): Represents operations over a stable object structure as separate visitor objects, making new operations easier to add without changing element classes.

These categories help practitioners narrow down which pattern might apply: if the problem is about *creating* objects flexibly, look at creational patterns; if it is about *structuring* relationships between classes, look at structural patterns; if it is about *coordinating behavior* between objects, look at behavioral patterns.

### Beyond the GoF: PLoP-era extensions

The Pattern Languages of Program Design (PLoP) series, edited by Coplien, Schmidt, and others, formalized many additional patterns that complement the GoF catalog. The most widely adopted is the [**Null Object**](/SEBook/designpatterns/null_object.html) pattern, written up by Bobby Woolf in PLoP3 (1998): provide a substitute object that has the same interface as a real collaborator but does nothing meaningful. Null Object combines naturally with [Strategy](/SEBook/designpatterns/strategy.html) (Null Strategy), [State](/SEBook/designpatterns/state.html) (Null State), and Iterator (Null Iterator). See *Pattern Compounds* below.

## Code Example: Same Design Shape, Different Syntax

Design patterns are not language features. The same responsibility split can be expressed in Java, C++, Python, or TypeScript, with each language using its own idioms. This tiny action example has the same shape as the Command pattern's request object: a button stores something executable without knowing the concrete operation behind it.

> **Teaching example:** These snippets are intentionally small. They show one reasonable mapping of the pattern roles, not a finished architecture to copy unchanged. In production, always tailor the pattern to the concrete context: lifecycle, ownership, error handling, concurrency, dependency injection, language idioms, and team conventions.

<div class="inline-language-switcher" data-language-switcher data-default-language="java">
  <div class="inline-language-tabs" role="tablist" aria-label="Design patterns overview code language">
    <button type="button" role="tab" data-language-option="java" aria-selected="true">Java</button>
    <button type="button" role="tab" data-language-option="cpp" aria-selected="false">C++</button>
    <button type="button" role="tab" data-language-option="python" aria-selected="false">Python</button>
    <button type="button" role="tab" data-language-option="ts" aria-selected="false">TypeScript</button>
  </div>

  <div class="inline-language-panel is-active" data-language-panel="java" role="tabpanel" markdown="1">
```java
interface Action {
    void execute();
}

final class SaveAction implements Action {
    public void execute() {
        System.out.println("Saving document");
    }
}

final class Button {
    private final Action action;

    Button(Action action) {
        this.action = action;
    }

    void click() {
        action.execute();
    }
}

public class Demo {
    public static void main(String[] args) {
        new Button(new SaveAction()).click();
    }
}
```
  </div>

  <div class="inline-language-panel" data-language-panel="cpp" role="tabpanel" markdown="1">
```cpp
#include <iostream>

struct Action {
    virtual ~Action() = default;
    virtual void execute() = 0;
};

class SaveAction : public Action {
public:
    void execute() override {
        std::cout << "Saving document\n";
    }
};

class Button {
public:
    explicit Button(Action& action) : action_(action) {}

    void click() {
        action_.execute();
    }

private:
    Action& action_;
};

int main() {
    SaveAction save;
    Button(save).click();
}
```
  </div>

  <div class="inline-language-panel" data-language-panel="python" role="tabpanel" markdown="1">
```python
from abc import ABC, abstractmethod


class Action(ABC):
    @abstractmethod
    def execute(self) -> None:
        pass


class SaveAction(Action):
    def execute(self) -> None:
        print("Saving document")


class Button:
    def __init__(self, action: Action) -> None:
        self._action = action

    def click(self) -> None:
        self._action.execute()


Button(SaveAction()).click()
```
  </div>

  <div class="inline-language-panel" data-language-panel="ts" role="tabpanel" markdown="1">
```typescript
interface Action {
  execute(): void;
}

class SaveAction implements Action {
  execute(): void {
    console.log("Saving document");
  }
}

class Button {
  constructor(private readonly action: Action) {}

  click(): void {
    this.action.execute();
  }
}

new Button(new SaveAction()).click();
```
  </div>
</div>

## Architectural Patterns

Architectural patterns operate at a higher level of abstraction than GoF design patterns. While GoF patterns deal with classes, objects, and method calls, architectural patterns constrain the overall structure of an entire system. As Taylor, Medvidović, and Dashofy frame it in *Software Architecture: Foundations, Theory, and Practice* (2009): architectural styles are *strategic* while patterns are *tactical* design tools. A style constrains the overall architectural decisions, while a pattern provides a concrete, parameterized solution fragment.

Here are some examples of architectural patterns that we describe in more detail:

* [**Model-View-Controller (MVC)**](/SEBook/designpatterns/mvc.html): The Model-View-Controller (MVC) architectural pattern decomposes an interactive application into three distinct components: a model that encapsulates the core application data and business logic, a view that renders this information to the user, and a controller that translates user inputs into corresponding state updates.

## The Benefits of a Shared Toolbox
Just as a mechanic must know their toolbox, a software engineer must know design patterns well: their advantages, their disadvantages, and precisely when (and when not) to use them.

*   **A Common Language for Communication:** Patterns provide a shared vocabulary for discussing design. Naming "[Observer](/SEBook/designpatterns/observer.html)" or "[Strategy](/SEBook/designpatterns/strategy.html)" identifies a useful starting point, but the team still needs to agree on the participants, contracts, and chosen variation.
*   **Capturing Design Intent:** When you encounter a design pattern in existing code, it communicates not only *what* the software does, but *why* it was designed that way. 
*   **Reusable Experience:** Patterns are abstractions of design experience gathered by expert practitioners. By studying them, developers can rely on tried-and-tested methods to build flexible and maintainable systems instead of solving every known design problem again from scratch.

## Challenges and Pitfalls of Design Patterns
Design patterns are not silver bullets (solutions that fix every problem). Misusing them introduces severe challenges:

*   **The "Hammer and Nail" Syndrome:** Novice developers who just learned patterns often try to apply them to every problem they see. **Software quality is not measured by the number of patterns used.** Often, keeping the code simple and avoiding a pattern entirely is the best solution. As Kent Beck advises: *"Do the simplest thing that could possibly work."* This echoes **Gall's Law** (John Gall, *Systemantics*, 1975): *"A complex system that works is invariably found to have evolved from a simple system that worked. A complex system designed from scratch never works and cannot be patched up to make it work."*
*   **Over-engineering vs. Under-engineering:** Under-engineering makes software too rigid for future changes. However, over-applying patterns leads to over-engineering: premature abstractions that make the codebase unnecessarily complex and hard to read, and that waste development time. Developers must constantly balance **simplicity** (fewer classes and patterns) against **changeability** (greater flexibility but more abstraction).
*   **Implicit Dependencies:** Patterns that introduce callbacks or polymorphic dispatch can make runtime interactions harder to trace. Static dependencies still exist, often through interfaces; not every pattern replaces a static relationship with a dynamic one.
*   **Misinterpretation as Recipes:** A pattern is an abstract idea, not a snippet of code from Stack Overflow. Integrating a pattern into a system is a human-intensive, manual activity that requires tailoring the solution to fit a concrete context. As Bass, Clements, and Kazman note: *"Applying a pattern is not an all-or-nothing proposition. Pattern definitions given in catalogs are strict, but in practice architects may choose to violate them in small ways when there is a good design tradeoff to be had."*

## Common Student Misconceptions

Research on teaching design patterns reveals specific, recurring pitfalls that learners should be aware of:

*   **Learning Structure but Not Intent:** A design-structure-matrix study (an analysis of which parts of a design depend on which) by Cai, Iannuzzi, and Wong (Conference on Software Engineering Education and Training, CSEE&T 2011) found unexpected dependencies in **74% of 85 student submissions** that fulfilled their required functionality {% cite Cai2011DSM %}. This is evidence from one course study, not a universal rate of student errors. The lesson is that *correct behavior is not the same as preserving an intended modular design*. Therefore, review dependencies as well as output.
*   **Ignoring Evolution Scenarios:** The true value of a design pattern is only realized as software evolves, but student assignments, once completed, seldom evolve. Without experiencing the pain of modifying tightly coupled code, it is hard to appreciate why a pattern matters. To internalize the value of patterns, try to imagine concrete future changes (e.g., "What if we need a new type of observer?" or "What if we need to swap the database?") and evaluate whether the design would gracefully accommodate them.
*   **Confusing Patterns with Antipatterns:** Just as patterns represent proven solutions, **antipatterns** represent common *poor* design choices (e.g., Spaghetti Code, God Class, or Lava Flow) that lead to maintainability and security issues. Recognizing antipatterns requires going beyond individual instructions into reasoning about how methods and classes are architected. Students should be exposed to both: patterns teach *what good structure looks like*, while antipatterns teach *what to avoid*.
*   **The "Before and After" Exercise:** An effective technique for internalizing patterns, reported by Astrachan et al. from the first UP (Using Patterns) conference, involves taking a working solution that does *not* use a pattern and then refactoring it to introduce the appropriate pattern. When you compare the "before" and "after" versions (particularly when you extend both with a new requirement), the concrete advantages of the pattern become clear. As the adage goes: *"Good design comes from experience, and experience comes from bad design."*

# Context Tailoring 
It is important to remember that the standard description of a pattern presents an abstract solution to an abstract problem. Integrating a pattern into a software system is a human-intensive, manual activity; patterns are not step-by-step recipes, and they cannot be copied as raw code. Instead, developers must engage in **context tailoring**: the process of taking an abstract pattern and instantiating it into a concrete solution that perfectly fits the concrete problem and the concrete context of their application.

Because applying a pattern outside of its intended problem space can result in bad design (such as the notorious over-use of the Singleton pattern), tailoring ensures that the pattern is an effective tool rather than an arbitrary constraint. 

## The Tailoring Process: The Measuring Tape and the Scissors

Context tailoring can be understood through the metaphor of making a custom garment, which requires two primary steps: using a "measuring tape" to observe the context, and using "scissors" to make the necessary adjustments.

### 1. Observation of Context
Before altering a design pattern, you must thoroughly observe and measure the environment in which it will operate. This involves analyzing three main areas:
*   **Project-Specific Needs:** What kind of evolution is expected? What features are planned for the future, and what frameworks is the system currently relying on?
*   **Desired System Properties:** What are the overarching goals of the software? Must the architecture prioritize run-time performance, strict security, or long-term maintainability?
*   **The Periphery:** What is the complexity of the surrounding environment? Which specific classes, objects, and methods will directly interact with the pattern's participants?

### 2. Making Adjustments
Once the context is mapped, developers must "cut" the pattern to fit. This requires considering the broad design space of the pattern and exploring its various alternatives and variation points. After evaluating the context-specific consequences of these potential variations, the developer implements the most suitable version. **The design decisions and the rationale behind those adjustments must be thoroughly documented**. Without documentation, future developers will struggle to understand why a pattern deviates from its textbook structure.

## Dimensions of Variation

Every design pattern describes a broad design space containing many distinct variations. When tailoring a pattern, developers typically modify it along four primary dimensions:

### Structural Variations
These variations alter the roles and responsibility assignments defined in the abstract pattern, directly impacting how the system can evolve. For example, the Factory Method pattern can be structurally varied by removing the abstract product class entirely. Instead, a single concrete product is implemented and configured with different parameters. This variation trades the extensibility of a large subclass hierarchy for immediate simplicity. 

### Behavioral Variations
Behavioral variations modify the interactions and communication flows between objects. These changes heavily impact object responsibilities, system evolution, and run-time quality attributes like performance. A classic example is the Observer pattern, which can be tailored into a "Push model" (where the subject pushes all updated data directly to the observer) or a "Pull model" (where the subject simply notifies the observer, and the observer must pull the specific data it needs). 

### Internal Variations
These variations involve refining the internal workings of the pattern's participants without necessarily changing their external structural interfaces. A developer might tailor a pattern internally by choosing a specific list data structure to hold observers, adding thread-safety mechanisms, or implementing a specialized sorting algorithm to maximize performance for expected data sets.

### Language-Dependent Variations
Language features and libraries can implement parts of a pattern: functions can play the Strategy role, and a library can manage observer subscriptions. Reusing that code does **not** eliminate context tailoring. It commits you to the library's contracts and variation points, so check whether those fit your required lifetime, notification, error-handling, and concurrency policies. Patterns describe reusable design knowledge; reusable implementations can support that knowledge.

## The Global vs. Local Optimum Trade-off

While context tailoring is essential, it introduces a significant challenge in large-scale software projects. Perfectly tailoring a pattern to every individual sub-problem creates a "local optimum" (the best design for each sub-problem on its own). However, **a large amount of pattern variation scattered throughout a single project can lead to severe confusion due to overloaded meaning**. 

If developers use the textbook Observer pattern in one module, but customized, structurally varied Observers in another, incoming developers might falsely assume identical behavior simply because the classes share the "Observer" naming convention. To mitigate this, large teams must rely on **project conventions** to establish pattern consistency. Teams must explicitly decide whether to embrace diverse, tailored implementations (and name them distinctly) or to enforce strict guidelines on which specific pattern variants are permitted within the codebase.


# Pattern Compounds
Patterns can work together when one design's participants take on roles in another. A recurring combination with its own problem, solution, and consequences is called a **pattern compound** here. Riehle's *Composite Design Patterns* studies such combinations as reusable designs in their own right {% cite Riehle1997Composite %}; merely using several patterns in one program does not establish a compound.

**A pattern compound is a recurring set of patterns with overlapping roles from which additional properties emerge**. Pattern compounds are patterns in their own right, complete with an abstract problem, an abstract context, and an abstract solution. A pattern language is a higher-level framework (like a grammar) that describes how patterns relate to one another. In contrast, a pattern compound concretely unifies the structure and behavior of specific patterns.

## The Anatomy of Pattern Compounds
The core characteristic of a pattern compound is that the participating domain classes take on multiple superimposed roles (roles from several patterns at the same time). By explicitly connecting patterns, developers can use one pattern to solve a problem created by another. The combination has new emergent properties and consequences. 

## Solving Structural Complexity: The Composite Builder
The Composite pattern is well suited for creating unified tree structures, but initializing and assembling this abstract object structure is often difficult. The Builder pattern is designed to construct complex object structures. When the two are combined, the Composite's `Component` plays the role of the Builder's `Product` abstraction, while `Leaf` and `Composite` are the concrete pieces the builder assembles into the resulting tree. 

This compound yields the emergent properties of **looser coupling between the client and the composite structure** and the ability to create different representations of the encapsulated composite. However, as a trade-off, dealing with a recursive data structure within a Builder introduces even more complexity than using either pattern individually.

## Managing Operations: The Composite Visitor and Composite Command
Pattern compounds frequently emerge when scaling behavioral patterns to handle structural complexity:
*   **Composite Visitor:** If a system requires many custom operations to be defined on a Composite structure without modifying the classes themselves (and no new leaves are expected), a Visitor can be superimposed. This yields the emergent property of **strict separation of concerns**, keeping core structural elements distinct from use-case-specific operations.
*   **Composite Command:** A [Composite Command](/SEBook/designpatterns/command.html#macro-command) groups commands behind the same execution interface. Specify child execution order and failure behavior; undo normally reverses that order. Share command objects only when their execution and undo state make sharing safe.

## Communicating Design Intent and Context Tailoring
Pattern compounds also naturally arise when tailoring patterns to specific contexts or when communicating specific design intents.
*   **Null State / Null Strategy:** A valid do-nothing implementation can play a State or Strategy role and a [Null Object](/SEBook/designpatterns/null_object.html) role. A forwarding Decorator (a wrapper that passes each call on to the object it wraps) that adds nothing is different: the wrapped object still performs its behavior. A decorator can itself wrap a Null Object.
*   **Singleton Null Object:** A stateless [Null Object](/SEBook/designpatterns/null_object.html) can be shared. Enforcing a single instance with global access additionally uses [Singleton](/SEBook/designpatterns/singleton.html); sharing an injected instance does not require that pattern.
*   **Singleton State:** A State object with no context-specific data can be shared, optionally through a Singleton. It can still receive the Context as an operation argument. Retaining one Context's data or reference inside that shared object would be unsafe when several Contexts use it; such a change might require separate State instances.

## The Advantages of Compounding Patterns
The primary advantage of pattern compounds is that they **make software design more coherent**. Instead of finding optimized but fragmented patchwork solutions for every individual localized problem, compounds provide overarching design ideas and unifying themes. Because a compound describes a combination of patterns as one design, developers can systematically foresee how the consequences of one pattern become the context of another.

## Challenges and Pitfalls
Pattern compounds also introduce distinct architectural and cognitive challenges:
*   **Mixed Concerns:** Because pattern compounds superimpose overlapping roles, a single class might combine three distinct concerns: its core domain functionality, its responsibility in the first pattern, and its responsibility in the second. This can overload a class and obscure its primary responsibility.
*   **Obscured Foundations:** Tightly compounding patterns can make it much harder for incoming developers to visually identify the individual, foundational patterns at play.
*   **Naming Limitations:** Accurately naming a class to reflect its domain purpose alongside multiple pattern roles (e.g., a "PlayerObserver") quickly becomes unmanageable, forcing teams to rely heavily on external documentation to explain the architecture.
*   **The Over-Engineering Trap:** As with any design abstraction, possessing the "hammer" of a pattern compound does not make every problem a nail. Developers must constantly evaluate whether the resulting architectural complexity is justified by the context.

# Design Patterns and Refactoring

Design patterns and refactoring are closely connected. As Tokuda and Batory demonstrated, refactorings are behavior-preserving program transformations that can automate the evolution of a design *toward* a pattern. The principle is straightforward: **designs should evolve on an if-needed basis**. Rather than speculating upfront about which patterns might be needed, start with the simplest working solution and refactor toward a pattern when code smells (surface symptoms in the code that hint at a deeper design problem) indicate the need.

Code smells are investigation cues, not prescriptions. For each candidate below, identify a concrete change that the pattern would make easier and compare its cost with a smaller refactoring {% cite Kerievsky2004 %}:

| Code Smell | Suggested Pattern | Why |
|------------|-------------------|-----|
| Large `if/else` or `switch` on object state | [State](/SEBook/designpatterns/state.html) | Replace conditional logic with polymorphic state objects |
| Conditional dispatch selecting between alternative algorithms | [Strategy](/SEBook/designpatterns/strategy.html) | Extract varying algorithms into interchangeable objects |
| Large conditional dispatcher routing requests or actions | [Command](/SEBook/designpatterns/command.html) | Replace branch-by-branch dispatch with a configurable map of command objects |
| Complex object creation with many conditionals | [Factory Method](/SEBook/designpatterns/factory_method.html) or [Abstract Factory](/SEBook/designpatterns/abstract_factory.html) | Separate creation logic from usage logic |
| Client tightly coupled to incompatible third-party API | [Adapter](/SEBook/designpatterns/adapter.html) | Translate the foreign interface behind a wrapper |
| Client must orchestrate many subsystem calls | [Façade](/SEBook/designpatterns/facade.html) | Hide coordination behind a simplified interface |
| Many-to-many dependencies between objects | [Mediator](/SEBook/designpatterns/mediator.html) | Centralize interaction logic |
| Hardcoded notification to specific dependents | [Observer](/SEBook/designpatterns/observer.html) | Decouple subject from its dependents |
| Repeated `if (collaborator != null) ...` guards before delegating to a collaborator | [Null Object](/SEBook/designpatterns/null_object.html) | Replace the absent collaborator with a do-nothing object so call sites stay uniform |

The **Rule of Three** (abstract only after you see three similar cases) is a heuristic for delaying speculative abstraction, not a requirement to wait for three implementations. Two known algorithms or one clear framework extension point can justify a pattern; three similar code fragments might still need only an extracted function. Use evidence about likely changes, not a numerical threshold.

**Check your reasoning:** A report exporter has one fixed format and no extension requirement. Later, two clients require different formats while sharing the same report data. Explain what changed, which responsibility could become a Strategy, and which code would still select it. A useful answer identifies formatting as the varying behavior and keeps selection at a configuration boundary; introducing a hierarchy before any variation was needed would require a separate justification.

# Advanced Concepts 
## Patterns Within Patterns: Core Principles
When analyzing various design patterns, you will begin to notice recurring micro-architectures. Design patterns are often built upon fundamental software engineering principles:

*   **Delegation over Inheritance:** Subclassing can lead to rigid designs and code duplication (e.g., trying to create an inheritance tree for cars that can be electric, gas, hybrid, and also either drive or fly). Patterns like [Strategy](/SEBook/designpatterns/strategy.html), [State](/SEBook/designpatterns/state.html), and Bridge solve this by extracting varying behaviors into separate classes and delegating responsibilities to them.
*   **Polymorphism over Conditions:** Patterns frequently replace complex `if/else` or `switch` statements with polymorphic objects. For example, instead of conditional logic checking the state of an algorithm, the [Strategy pattern](/SEBook/designpatterns/strategy.html) uses interchangeable objects to represent different execution paths.
*   **Additional Layers of Indirection:** To reduce strong coupling between interacting components, patterns like the Mediator or Façade introduce an intermediate object to handle communication. While this centralizes logic and improves changeability, it can create long traces of method calls that are harder to debug.


## Domain-Specific and Application-Specific Patterns
The Gang of Four patterns are generic to object-oriented programming, but patterns exist at all levels. 
*   **Domain-Specific Patterns:** Domains such as game development and security have recurring designs that rely on domain assumptions. Those assumptions can make a pattern useful, but do not guarantee fewer costs. Check the domain constraints and failure modes explicitly.
*   **Application-Specific Patterns:** Every distinct software project will eventually develop its own localized patterns: agreed-upon conventions and structures unique to that team. Identifying and documenting these implicit patterns is an important step when a new developer joins an existing codebase, as it improves program comprehension.



# Conclusion
Design patterns are important building blocks of software architecture. However, they are not a substitute for domain expertise or critical thought. Knowing how to implement every pattern does not make an engineer an expert. An expert evaluates trade-offs, observes the context carefully, and knows when the simplest code is the best design.

## Practice

{% include flashcards.html id="design_patterns" %}

{% include flashcards.html id="design_patterns_gof" %}

{% include quiz.html id="design_patterns" %}
