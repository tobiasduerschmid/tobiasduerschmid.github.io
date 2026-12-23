---
title: Architectural Styles
layout: sebook
---

# The Vocabulary of Design: Architectural Styles

## Definition
When software engineers design a complex system, they rarely start from nothing. Over decades of practice, designers have observed that certain structural arrangements consistently give better properties for specific problems. The literature calls these recorded lessons from experience *architectural styles*.

Drawing an analogy to building architecture, Dewayne Perry and Alexander Wolf noted that just as the "Gothic style" dictates the use of stone and fluted vaults to evoke a light, airy feel, software architectural styles dictate specific engineering principles and materials. Formally, an architectural style is defined as a vocabulary of design elements (components and connectors) combined with a set of strict constraints on how those elements can be topologically arranged and how they can interact. 

By voluntarily restricting the vocabulary of design alternatives to a relatively small number of proven solutions, architects reduce complexity, enable predictive analysis, and support efficient communication among development teams. If the architect follows the rules of a style strictly, the system can be expected to have the quality attributes that the style promotes, because those qualities follow from the style's constraints {% cite Fairbanks2010 %}.

An architectural style is the **dominant shape** of a system or subsystem. It is like a design pattern at architectural scale: design patterns describe recurring arrangements of classes and objects, while architectural styles describe recurring arrangements of modules, runtime components, connectors, and constraints. Styles are also more language-agnostic. The publish-subscribe style can be implemented in C++, Python, JavaScript, Rust, or a robotics middleware framework; the idea is not tied to object-oriented programming.

The constraints are what give the style its value. If filters in a pipe-and-filter architecture can share arbitrary memory, the system no longer gets the reusability and simple recomposition promised by the style. If lower layers call upper layers, the system no longer gets the portability promised by layering. Style constraints remove some design freedom, but that lost freedom is exactly what makes quality-attribute reasoning possible.

## Divergent Perspectives: Styles vs. Patterns
The literature debates the precise boundary between an *architectural style* and an *architectural pattern*. Some practitioners use the terms interchangeably, but the terms can be distinguished in two ways:

*   **The Problem-Context Distinction:** An *architectural pattern* is generally viewed as a specific solution to a specific recurring problem within a given context (a context-problem-solution triple). In contrast, an *architectural style* is an abstract structural framework independent of any specific design situation. As noted by Taylor et al., styles are *strategic* (e.g., "highly distributed systems"), while patterns are *tactical* (e.g., "separating business logic from data management") {% cite Taylor2009 %}.
*   **The Constraint Focus:** Styles tend to be declarative, focusing on the constraints that must be obeyed (e.g., "pipes only connect to filters"). Patterns tend to be more constructive and specific, showing precise instances of elements interacting to solve a problem.

Architectural tactics sit one level below both: they are single design decisions that each improve one quality attribute, such as adding heartbeat messages for availability or caching for performance. See [Architectural Tactics](/SEBook/architectural_tactics.html) for that toolbox.

## The Ideal vs. The Real: Platonic vs. Embodied Styles
When analyzing real systems, architects must recognize the difference between theoretical blueprints and messy reality. George Fairbanks distinguishes two kinds of styles {% cite Fairbanks2010 %}:
*   **Platonic Styles:** These are the idealized styles found in textbooks and only rarely in source code. If a system strictly adheres to the constraints of a Platonic style, the architect can rely on the quality attributes that follow from those constraints (e.g., reconfiguration of the filters in a pipe-and-filter system). 
*   **Embodied Styles:** Real-world systems rarely adhere perfectly to textbook constraints. An *embodied style* is the messy implementation found in actual source code, where strict constraints are occasionally bent to accommodate performance needs or legacy integrations. While bending these rules is sometimes necessary, architects must be aware that violating a style's constraints degrades the very quality attributes the style was chosen to provide.

## A Taxonomy of Foundational Styles
The literature commonly groups architectural styles by their underlying computational models.

The sections below introduce the main families. For a short entry on each of 27 styles, including the neighbors that are easy to confuse (N-tier and strict layers, client-server and peer-to-peer, publish-subscribe and asynchronous messaging, pipes and filters and batch sequential), see the [Catalog of Architectural Styles](/SEBook/architectural_styles/catalog.html). Because a style is largely a choice of connector types, the [Connectors](/SEBook/architecture/connectors.html) chapter is its companion.

One common student trap is mixing viewtypes (the kinds of elements that a view shows, such as code modules or runtime components). Pipe-and-filter and publish-subscribe are **component-and-connector styles** because their elements are runtime components and connectors. Layered architecture is primarily a **module style** because its elements are code modules organized by allowed-to-use dependencies. This means each style supports different claims: a layered module view can justify modifiability and portability claims, while a runtime publish-subscribe view can justify decoupling and message-flow claims.

### Data Flow Styles: [Pipes and Filters](/SEBook/architectural_styles/pipes_and_filters)
In the *Pipe-and-Filter* style, the system is viewed as a series of transformations applied to streams of data. 
*   **Elements & Constraints:** The components are *filters*, which read data from input ports, apply local transformations, and write to output ports incrementally. The connectors are *pipes*, which are unidirectional, order-preserving channels. An important constraint is that filters must be completely independent; they share no state and do not know which filters are upstream or downstream.
*   **Quality Attributes:** This style promotes *modifiability* and *reusability*, as filters can be treated as black boxes and recombined freely (e.g., Unix shell commands, Yahoo! Pipes). However, it hinders *interactivity* and can suffer from performance overhead if complex data structures must be serialized and parsed between filters.

### Call-Return Styles: Layered and Client-Server
Call-return styles are characterized by hierarchical control flows and synchronous requests.
*   **[Layered Architecture](/SEBook/architectural_styles/layers):** The system is partitioned into horizontal groupings of modules (layers) organized by abstraction. The strict constraint of this style is the *allowed-to-use* relation: a layer can use only the services of the layer immediately below it. Because each layer acts as a "virtual machine" for the layer above it, this style isolates changes and promotes *portability* and *modifiability*. Layering is a module style (see above); it is listed here because, at run time, code in one layer usually calls the layer below it through call-return connectors.
*   **Client-Server:** This style relies on an asymmetric computational flow. *Client* components initiate synchronous requests to *Server* components, which process the requests and return replies. The server does not know its clients before they send a request. This centralization of logic promotes *scalability* and *manageability*. 

### Implicit Invocation: [Publish-Subscribe](/SEBook/architectural_styles/pubsub) and Event-Based
To break the tight coupling of synchronous call-return systems, architects turn to asynchronous, event-driven styles.
*   **Elements & Constraints:** Components do not invoke each other directly. Instead, they *publish* (announce) events to a shared connector (an *event bus*). Other components register as *subscribers* to specific events. The infrastructure routes the events to all interested parties.
*   **Quality Attributes:** Because producers and consumers do not know about each other, the system gains *decoupling* and *evolvability*. However, the cost is unpredictability: architects cannot guarantee the order of event processing, nor can they easily trace the overall flow of computation. This makes debugging and hard real-time guarantees difficult.

## Distributed and Domain-Driven Styles {#the-modern-paradigm-distributed-and-domain-driven-styles}
As internet-scale computing has grown, many systems have moved from traditional topologies to distributed styles.
*   **Service-Oriented Architecture (SOA):** SOA structures a system as a network of interoperable, standalone services communicating over enterprise service buses (ESBs). SOA excels at enterprise-wide integration, but it can suffer from the complexity of its heavy protocols (like SOAP).
*   **Microservices:** Evolving from SOA and strongly influenced by Domain-Driven Design (DDD), the *Microservice* style requires that a large system be broken into small, independent services mapped to specific "bounded contexts" of the business domain. Microservices communicate through lightweight mechanisms (like REST/HTTP), and each service maintains its own data store. This promotes *independent deployability* and *organizational scaling* (e.g., Netflix, Amazon), but it makes operations much more complex, because teams need DevOps automation, container orchestration, and distributed transaction management.

## Heterogeneous Architectures: Combining Styles
Complex systems rarely use a single, pure style. Because every style requires trade-offs, architects combine styles into *heterogeneous architectures* to balance competing quality attributes. 

Styles can be combined in two primary ways:
1.  **Hierarchy (Internal Sub-styles):** A component operating within one style can be internally structured using a different style. For example, a single filter in a Pipe-and-Filter network might internally use a strict Layered architecture.
2.  **Overlays (Concurrent Styles):** A system can use multiple styles across the same components to handle different concerns. For example, the REST (REpresentational State Transfer) architectural style, the foundation of the World Wide Web, deliberately combines several styles: the *Client-Server* style (for separation of concerns), stateless interaction (each request carries all the information the server needs), caching (to reuse earlier responses), the *Layered* style (to allow intermediaries like proxies and caches), and optional *Mobile Code* (code on demand, to allow dynamic client extension), all constrained by a uniform interface {% cite Fielding2000 %}. 

Therefore, treat architectural styles as a vocabulary of trade-offs, not as rigid rules. Choose and combine them deliberately, so that the structure of a system gives it the quality attributes it needs.
