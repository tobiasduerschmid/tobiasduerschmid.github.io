---
title: Software Architecture
layout: sebook
---

# Introduction: Defining the Intangible

## Definitions of Software Architecture

The question "What is software architecture?" has many answers. Software engineering has not committed to a single, universal definition. Instead, the literature contains a "scatter plot" of over 150 definitions, each of which highlights specific aspects of the discipline {% cite Clements2010 %}. However, as the field has matured, most definitions have converged on two prevailing paradigms: the *structural* and the *decision-based*.

**The Structural Paradigm**
The earliest and most influential definitions view architecture through a structural lens. Dewayne Perry and Alexander Wolf originally proposed that architecture is analogous to building construction, formalized as the formula: **Architecture = {Elements, Form, Rationale}** {% cite Perry1992 %}. This established that architecture consists of processing, data, and connecting elements organized into specific arrangements (topologies). 

This definition evolved into the modern industry standard, which states that a software system's architecture is ==**"the set of structures needed to reason about the system, which comprise software elements, relations among them, and properties of both"**== {% cite Bass2012 %}. This structural view holds that architecture has multiple dimensions. A system is not defined by a single structure, but by a combination of *module structures* (how code is divided), *component-and-connector structures* (how elements interact at runtime), and *allocation structures* (how software maps to hardware and organizational environments) {% cite Bass2012 %}.

**The Decision-Based Paradigm**
In contrast, a different definition moves the focus of architecture away from "drawing boxes and lines" and towards *decision-making*. In this view, software architecture is defined as **"the set of principal design decisions governing a system"** {% cite Taylor2009 %}. An architectural decision is deemed *principal* if its impact is far-reaching. This perspective implies that architecture is more than the end result. It also includes the rationale, context, and compromises that stakeholders made as the software system evolved.

These two definitions are complementary, but they answer different questions. The structural definition treats architecture as a snapshot: a set of models that can be studied to predict properties of the system. The decision-based definition treats architecture more like a history: the record of consequential choices and the rationale behind them. In practice, useful architecture documentation needs both. A component diagram can show that a payment service publishes events to a broker; an architecture decision record (a short document that records one decision and its rationale) explains *why* the team chose asynchronous events instead of direct calls.

Architecture is not documentation for its own sake. Architecture is the part of the design we capture so that we can reason about consequences before the full system exists: Will this system meet its latency target? Can we add a new sensor without rewriting the image-processing code? What happens if a node fails? Which teams must coordinate to change this interface?

**Divergent Perspective: The Architecture vs. Design Debate**
A recurring debate within the literature is the precise boundary between *architecture* and *design*. Grady Booch famously noted, "All architecture is design, but not all design is architecture" {% cite Booch2005 %}. However, the industry has historically struggled to define where architecture ends and design begins, often relying on the flawed concept of "detailed design". 

The literature strongly criticizes the notion that architecture is simply design *without detail*. Asserting that architecture represents a "small set of big design decisions" or is restricted to a certain page limit is dismissed as "utter nonsense" {% cite Clements2010 %}. Architectural decisions can be very detailed (e.g., mandating specific XML schemas, thread-safety constraints, or network latency limits). 

Instead of differentiating by detail, the literature suggests differentiating by *context and constraint*. Architecture establishes the boundaries and constraints for downstream developers. Any decision that must be fixed in advance to achieve the system’s business or quality goals is an *architectural design*. Everything else is left to the discretion of implementers and should simply be termed *nonarchitectural design*. This terminology removes the phrase "detailed design" entirely.

## Architectural Drivers

Architectures are shaped by **architectural drivers**, also called **architecturally significant requirements**. A requirement becomes architecturally significant when changing it would plausibly change the architecture. These drivers are usually high in both importance and difficulty: they matter to stakeholders, and they cannot be satisfied by a small localized implementation choice.

Three kinds of drivers matter most:

* **High-level functional requirements:** the major capabilities the system must provide. At architecture time, these are broad capabilities such as "the system shall allow users to book flights", not every low-level user story for every screen.
* **Constraints:** design decisions that have already been made, for business or technical reasons, and that the architecture has to accept. "The system shall use MySQL, because the customer standardizes on it" is one.
* **Quality attribute requirements:** how well the system must perform its functions, stated so that it can be measured, for qualities such as performance, availability, security, interoperability, modifiability, and testability.

All three are requirements, but they leave the architect different amounts of freedom {% cite Bass2012 %}. A functional requirement or a quality attribute requirement says what the system shall achieve and leaves open how. A constraint has already made part of the design decision for us. "The system shall store customer data durably" leaves the design open; "the system shall store customer data in the organization's existing PostgreSQL cluster" is a constraint.

Attribute-Driven Design (ADD) turns those drivers into an iterative design loop: choose a quality attribute to improve, select a part of the system to refine, sketch candidate designs, analyze the effects on the target quality and on competing qualities, and iterate. The output is a design that becomes more deliberate each time a driver forces a trade-off, rather than a perfect first architecture.

## Architectural Views

No single diagram can answer every architectural question. Different views expose different structures, and each structure supports different reasoning. Structural views fall into three categories: **module** views show how the code is organized, **component-and-connector** views show what runs and how it interacts, and **allocation** views show how the software maps to its surroundings, such as machines, files, and teams {% cite Bass2012 Clements2010 %}. The table compares the views you will use most:

| View | Main elements | Relations | Best for reasoning about |
| --- | --- | --- | --- |
| Module view | Source files, packages, libraries, layers, classes | imports, uses, depends on, allowed-to-use | maintainability, changeability, information hiding |
| Data view (a module view of the data) | entities, tables, records, schemas | keys, references, ownership | data structure, persistence, semantic consistency |
| Component-and-connector view | runtime components, such as processes, services, brokers, and data stores, and the connectors between them | calls, publishes, subscribes, message flows, protocols | runtime communication, performance, availability, inter-component bottlenecks |
| Allocation view | software elements, and the machines, networks, folders, or teams they are assigned to | allocated to: runs on, is stored in, is developed by | what stops when one machine fails, network delay, security, who builds what |
| Behavioral view | objects, components, states, messages over time | temporal order, causal flow, transitions | protocols, complex interactions, performance bottlenecks, race conditions |

The allocation view you will meet most often is the **deployment view**, which shows the machine each component runs on. A behavioral view is not a fourth category: it takes elements from the other views and adds time. When one quality depends on several views at once, architects collect the relevant parts in a **quality view**; a reliability view, for example, shows the replicas and how the system switches between them {% cite Bass2012 %}.

The module view and the component-and-connector view are especially easy to confuse. A **module** is a design-time unit of code. A **component** in software architecture is an independently deployable runtime unit: something that can execute for a prolonged period, such as a process, service, worker, or broker. The books define the term more widely, for any computing element or data store that is present at run time {% cite Clements2010 %}. A shared C++ library might appear once in the module view and be compiled into both a client executable and a server executable in the runtime view. That means the two views are related, but they are not the same view.

> **Terminology note:** The [C4 model](/SEBook/architecture/c4#abstractions) calls this independently deployable runtime unit a *container* and uses *component* for a part of one container that is never deployed on its own.

This distinction matters because each view supports only some claims. A layered module view can justify claims about modifiability or portability because it shows dependency direction. It cannot, by itself, justify claims about availability because modules do not fail independently at runtime. Availability has to be reasoned about from runtime components, deployment, faults, recovery behavior, and monitoring.

In a component-and-connector view, the lines between components deserve as much attention as the boxes. A **connector** decides whether the sender waits, who buffers, how many components receive an item, and what happens when a receiver is busy or down. The [Connectors](/SEBook/architecture/connectors.html) chapter explains these decisions and the common connector types.

## The Dichotomy of Architecture

The architecture of a software system is not one single truth; it inevitably splits over time. Every software system has two architectures: the architecture it was *supposed* to have, and the architecture it *actually* has.

**Prescriptive vs. Descriptive Architecture**
The architecture that exists in the minds of the architects, or is documented in formal models and UML diagrams, is known as the *prescriptive architecture* (or *target architecture*). It describes the system *as-intended* or *as-conceived*. It is the prescription for construction: it establishes the rules, constraints, and structural blueprints for the development team.

However, in practice, development teams do not always execute this prescription perfectly. As code is written, a new architecture emerges: the *descriptive architecture* (or *actual architecture*). This is the architecture *as-realized* in the source code and physical build artifacts. 

A common misperception among novices is that the visual diagrams and documentation *are* the architecture. The literature refutes this: representations are merely pictures, whereas the *real* architecture consists of the actual structures present in the implemented source code {% cite EelesCripps2009 %}.

**Architectural Degradation: Drift and Erosion**
Ideally, the prescriptive architecture (the plan) and the descriptive architecture (the code) would remain identical. In practice, due to developer sloppiness, tight deadlines, a lack of documentation, or the need to aggressively optimize performance, developers often introduce structural changes directly into the source code without updating the architectural blueprint {% cite Taylor2009 %}.

This discrepancy between the as-intended plan and the as-realized code is known as *architectural degradation*. This degradation manifests in two distinct phenomena:
*   **Architectural Drift:** This occurs when developers introduce new principal design decisions into the source code that are not covered by the prescriptive architecture, but which do not explicitly violate any of the architect's established rules {% cite Taylor2009 %}. Drift subtly reduces the clarity of the system over time.
*   **Architectural Erosion:** This occurs when the actual architecture begins to deviate from and directly violate the fundamental rules and constraints of the intended architecture. 

If a system's architecture is allowed to drift and erode without reconciliation, the descriptive and prescriptive architectures diverge completely. When this happens, the system loses its conceptual integrity (one consistent set of design ideas), technical debt accumulates in the source code, and the system eventually becomes unmaintainable. At that point, it needs a complete architectural recovery or overhaul {% cite Taylor2009 %}.

{% include quiz.html id="software_architecture" %}
