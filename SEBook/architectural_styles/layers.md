---
title: Layers
layout: sebook
---


# Overview

The narrated lesson follows a student team porting its game to a handheld console. The team starts from a "big ball of mud" (code without a clear structure) and learns the rules of the layered style and the trade-offs they bring. The sections below go deeper.

{% include narration.html topic="layered_style" %}

## What Layering Is {#the-essence-of-layering}
The *layered architectural style* is one of the oldest and most commonly used styles in software engineering {% cite Bass2012 %}. Layering goes back to Edsger Dijkstra’s 1968 design of the T.H.E. operating system, which introduced the idea that software could be structured as a sequence of abstract virtual machines. 

A *layer* is a cohesive grouping of modules that together offer a well-defined set of services to other layers {% cite Bass2012 %}. This style is a direct application of the principle of *information hiding*. By organizing software into an ordered hierarchy of abstractions (with the most abstract, application-specific operations at the top and the least abstract, platform-specific operations at the bottom), architects create boundaries that contain the effects of change {% cite Rozanski2011 %}. Each layer acts as a *virtual machine* (or abstract machine) for the layer above it and shields higher levels from the low-level implementation details of the layers below {% cite Taylor2009 %}.

The TCP/IP stack is a familiar layered example: application protocols such as HTTP use transport protocols such as TCP or UDP, which use internet protocols such as IPv4 or IPv6, which use link-layer technologies such as Ethernet or Wi-Fi. Some operating systems use a similar abstraction ladder: user interface, file management, input/output, memory management, and hardware abstraction.

## Elements and Constraints {#structural-paradigms-elements-and-constraints}
The layered style belongs to the *module* viewtype; it dictates how source code and design-time units are organized, rather than how they execute at runtime. 

**Elements and Relations**
The primary element in this style is the *layer*. The fundamental relation that binds these elements is the *allowed-to-use* relation, which is a specialized, strictly managed form of a dependency. Module A is said to "use" Module B if A's correctness depends on a correct, functioning implementation of B {% cite Clements2010 %}.

**Topological Constraints**
To achieve the quality attributes of the style, architects must enforce strict topological rules. The defining constraint of a layered architecture is that the *allowed-to-use* relation must be strictly unidirectional: usage flows only downward {% cite Clements2010 %}. 
*   **Strict Layering:** In a purely strict layered system, a layer is only allowed to use the services of the layer *immediately* below it. This topology models a classic network protocol stack (like the OSI 7-Layer Model).
*   **Relaxed (Nonstrict) Layering:** Because strict layering can introduce high performance penalties by forcing data to traverse every intermediate layer, application software often uses *relaxed layering*. In a relaxed system, a layer is allowed to use *any* layer below it, not only the next lower one. 
*   **Layer Bridging:** When a module in a higher layer accesses a nonadjacent lower layer, it is known as *layer bridging*. Occasional bridging is permitted for performance optimization. However, excessive layer bridging is an *architectural smell* (a sign of a design problem) that destroys the low coupling of the system and, with it, the portability that the style was meant to provide.
*   **The Golden Rule (never up):** Under no circumstances is a lower layer allowed to use an upper layer. The narrated lesson calls this rule *never up*. It is the one rule that no form of layering relaxes. Upward dependencies create cyclic references, which invalidate the layering and turn the architecture into a "big ball of mud".

The strict-vs-relaxed distinction is a trade-off, not a moral ranking. Strict layering maximizes dependency discipline because every layer depends only on the layer directly below it. Relaxed layering allows a higher layer to skip intermediate layers for performance or convenience, but each skip exposes the higher layer to more low-level detail and makes later replacement harder.

The module view below contrasts the three kinds of use. As in the narrated lesson, each layer is a UML package stereotyped «layer», and every arrow is a dashed dependency: «allowed to use» marks a use the strict rule permits, «bridge» marks a documented skip to a lower layer, and the upward arrow marks the use that the *never up* rule forbids. The video draws a bridge in amber and a forbidden use in red, struck by a cross; here each kind is named on its arrow.

<div class="uml-class-diagram-container" data-uml-type="class" data-uml-caption="Each layer can use the one below it, a documented bridge can skip a layer, and no use is allowed to point up." data-uml-spec='@startuml
package Presentation <<layer>> @pos(60, 0)
package Domain <<layer>> @pos(20, 160)
package "Data access" as DataAccess <<layer>> @pos(60, 320)
package Infrastructure <<layer>> @pos(60, 480)
Presentation ..> Domain : «allowed to use»
Domain ..> DataAccess : «allowed to use»
DataAccess ..> Infrastructure : «allowed to use»
Presentation ..> DataAccess : «bridge»
Infrastructure ..> DataAccess : forbidden: never up
@enduml'></div>

## CRC Card for a Layer

Buschmann et al. summarize an intermediate layer with one Class, Responsibility, Collaborator (CRC) card {% cite Buschmann1996 %}, p. 34. The card represents a subsystem role, not a requirement to implement an entire layer as one class. Its responsibilities and collaborators are independent lists.

<pre><code class="diagram-crc">
@startuml
caption: In strict layering, Layer J serves the layer above while relying only on the layer immediately below.
layout auto
card "Layer J" as LayerJ {
  responsibility: Offer services to Layer J+1
  responsibility: Implement services at its abstraction level
  responsibility: Delegate lower-level work to Layer J-1
  collaborator: Layer J-1
}
@enduml
</code></pre>

Layer J+1 is a client of this role, not a service provider that Layer J calls. That is why the lower layer is the collaborator listed here. The top and bottom layers are boundary cases: the top serves the application or user, and the bottom has no lower software layer within this decomposition.

#  Quality Attribute Trade-offs
Every architectural style is a ready-made set of constraints designed to produce specific quality attributes. The layered style has the following trade-offs:

*   **Promoted Qualities: Modifiability and Portability.** Layers promote modifiability, because changes to a lower layer (e.g., swapping out a database driver) are hidden behind its interface and do not spread to higher layers. They promote portability by isolating platform-specific hardware or operating-system dependencies in the bottommost layers. Furthermore, well-defined layers promote *reuse*, as a reliable lower layer can be used across multiple different applications.
*   **Inhibited Qualities: Performance and Efficiency.** The layered style inherently introduces a performance penalty. If a high-level service relies on the lowest layers, data must be transferred through multiple intermediate layers, and it is often transformed or buffered again at each boundary {% cite Buschmann1996 %}. 
*   **Development Constraints:** A layered architecture can complicate Agile development. Because higher layers depend on lower layers, teams often face a "bottleneck" where upper-layer development is blocked until the lower-layer infrastructure is built. This makes feature-driven vertical slices (features built through all layers at once) more difficult to coordinate without early up-front design.

Because layered architecture is primarily a module style, it does **not** automatically justify availability claims. A lower layer is not "down" while an upper layer is "up" in the module view; modules are pieces of code before deployment. Availability must be analyzed from runtime components, deployment topology, failure modes, and recovery tactics. Layering can still influence availability indirectly, but the module view alone cannot prove it.

## Code-Level Mechanics: Managing the Upward Flow
A recurring dilemma in layered architectures is managing asynchronous events. If a lower layer (like a network sensor) detects an error or receives data, how does it notify the upper layer (the UI) if upward uses are strictly forbidden? 

To maintain the integrity of the hierarchy, architects use *callbacks* or the [*Observer*](/SEBook/designpatterns/observer.html)/[*Publish-Subscribe*](/SEBook/architectural_styles/pubsub.html) pattern. The lower layer defines an abstract interface (a listener). The upper layer implements this interface and passes a reference (the callback) down to the lower layer. The lower layer can then trigger the callback without ever knowing the identity or existence of the upper layer, so the dependency still points only downward.

## Divergent Perspectives and Modern Evolution

**1. The Layers vs. Tiers Confusion**
Many developers confuse *layers* and *tiers* and use the terms interchangeably. The literature clarifies that *layering* is a *module style* detailing the design-time organization of code based on levels of abstraction (e.g., presentation layer, domain layer). In contrast, a *tier* is a *component-and-connector* or *allocation* style that groups runtime execution components, often (but not necessarily) on separate hardware (e.g., an application server tier vs. a database server tier) {% cite Keeling2017 %}. A single runtime tier frequently contains multiple design-time layers.

**2. Technical vs. Domain Layering**
Historically, architects implemented *technical layering*: grouping code by technical function (e.g., UI, Business Logic, Data Access). However, as systems grow large, technical layering becomes hard to maintain, because a single business feature requires changes in every technical layer. More recent work recommends adding *domain layering*: vertical slices or modules, each mapped to one bounded context of the business (a part of the domain with its own model, e.g., Customer Management vs. Stock Trading), that cut through the technical layers {% cite Lilienthal2019 %}.

**3. The Infrastructure Inversion (Clean and Hexagonal Architectures)**
In traditional layered systems, the *Infrastructure Layer* (databases, logging, UI frameworks) is placed at the very bottom, so the core business logic depends on technical infrastructure. Newer styles reverse this. The *Hexagonal Architecture (Ports and Adapters)*, the *Onion Architecture*, and the *Clean Architecture* invert the traditional dependencies by placing the *Domain Model* at the center of the architecture, decoupled from technical concerns. The UI and databases are pushed to the outermost layers as pluggable "adapters". This separation of concerns can reduce technical debt, and it lets developers test the business logic in isolation from the physical environment.

# Layers Quiz and Flashcards
{: #layers-review-and-practice }

Use these flashcards and quiz questions to check whether you can distinguish layers from tiers, reason about strict and relaxed layering, identify dependency-rule violations, and explain the quality-attribute trade-offs of layered architecture.

{% include flashcards.html id="architectural_style_layered" %}

{% include quiz.html id="architectural_style_layered" %}
