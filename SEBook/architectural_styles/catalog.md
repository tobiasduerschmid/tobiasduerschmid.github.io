---
title: Catalog of Architectural Styles
layout: sebook
---

# Reading the Catalog
{: #reading-the-catalog }

An architectural style is a description of architectural elements, their relations, and constraints on their structure and behavior that result in well-known quality attribute trade-offs. The [Architectural Styles](/SEBook/architectural_styles/index.html) chapter explains what that means and why constraints are the source of a style's value. This catalog is the reference that goes with it: one short entry per style, so that you can look up a style by name, see what it allows, and compare it with the style it is most easily confused with.

Every entry answers the same questions:

* **Elements:** which component types and [connector types](/SEBook/architecture/connectors.html) the style uses.
* **Constraints:** the rules that make it this style and not another.
* **Promotes and costs:** the quality attributes the constraints buy, and what they cost.
* **Choose it when:** the situation the style fits.
* **Compared with:** how it differs from its nearest neighbor in the catalog.

Three styles have chapters of their own: [Pipes and Filters](/SEBook/architectural_styles/pipes_and_filters.html), [Publish-Subscribe](/SEBook/architectural_styles/pubsub.html), and [Layers](/SEBook/architectural_styles/layers.html). Their entries here are short and point to those chapters.

## How the Styles Are Grouped

The groups follow the families of *Documenting Software Architectures*, which sorts component-and-connector styles by their computational model {% cite Clements2010 %}:

* **Data flow:** computation is driven by data moving from component to component.
* **Call-return:** a component invokes a service of another and, in the basic form, waits for the result.
* **Event-based:** components interact through asynchronous events or messages.
* **Repository:** components interact through a shared store of data.

Two more groups collect styles that cut across these families: **layers and tiers**, which restrict *which* components can talk to each other, and **control and edge** styles, which are built around a feedback loop with the physical world. A real system usually combines several styles, for example client-server between a browser and a web application, and a shared repository behind it.

| Group | Styles |
| --- | --- |
| [Data flow](#data-flow-styles) | [Pipes and filters](#pipes-and-filters), [Batch sequential](#batch-sequential), [Workflow](#workflow), [Fork and join](#fork-and-join) |
| [Call-return](#call-return-styles) | [Call-return](#call-return), [Main program and subroutines](#main-program-and-subroutines), [Object / abstract data type](#object-abstract-data-type), [Client-server](#client-server), [Peer-to-peer](#peer-to-peer), [Service-oriented](#service-oriented), [Broker](#broker), [Microservices](#microservices), [Component-based assembly](#component-based-assembly) |
| [Layers and tiers](#layers-and-tiers) | [Strict layers](#strict-layers), [N-tier](#n-tier), [Three physically separate tiers](#three-physically-separate-tiers) |
| [Event-based](#event-based-styles) | [Publish-subscribe](#publish-subscribe), [Implicit invocation](#implicit-invocation), [Asynchronous messaging](#asynchronous-messaging), [Brokered worker](#brokered-worker), [Model-View-Controller](#model-view-controller) |
| [Repository](#repository-styles) | [Shared repository](#shared-repository), [Blackboard](#blackboard), [Data-triggered](#data-triggered), [Shared variables](#shared-variables) |
| [Control and edge](#control-and-edge-styles) | [Process control](#process-control), [Industrial edge](#industrial-edge) |

## Styles in Architecture Studio

[Architecture Studio](/SEBook/tools/architecture-studio) offers each of these styles as a *style profile*. Claiming a style for part of a design and binding components to the style's roles (filter, server, subscriber, and so on) lets the Studio check the wiring against the style's rules. Each entry below ends with the rule the Studio checks, because a checked rule is often stricter or narrower than the style's general idea. A design that passes the check is consistent with the style's structure; whether it delivers the qualities the style promises still has to be shown, for example with a run against a quality attribute scenario.

# Data Flow Styles
{: #data-flow-styles }

In data flow styles, components transform data, and connectors carry the output of one component to the input of the next {% cite Clements2010 %}. The styles differ in *how much* data moves at once and in the shape of the paths.

### Pipes and Filters
{: #pipes-and-filters }

Filters transform streams of data and pass them on through pipes; filters share no state and do not know their neighbors. The style promotes reuse, recombination, and throughput through parallel filters, and costs latency (every item passes every stage) and interactivity. See the [Pipes and Filters](/SEBook/architectural_styles/pipes_and_filters.html) chapter.

* **Compared with batch sequential:** a filter starts producing output while its input is still arriving; a batch stage waits for its whole input.
* **Studio check:** roles source, filter, and sink; only queued or pipe connections from source to filter, filter to filter, and filter to sink; no cycles.

### Batch Sequential
{: #batch-sequential }

* **Elements:** processing stages that each read a complete batch of input and write a complete batch of output; the connector is the hand-over of the whole batch, often a file.
* **Constraints:** a stage starts only after the previous stage has finished its entire batch.
* **Promotes and costs:** simple, independent stages that are easy to rerun and to schedule at quiet times. Latency is long: no result appears until the last stage has processed the whole batch.
* **Choose it when:** work arrives in bulk and results are needed periodically, not immediately, for example a nightly payroll run or end-of-day bank settlement.
* **Compared with pipes and filters:** the same chain of transformations, but with the whole batch as the unit of transfer instead of an incremental stream. Garlan and Shaw describe batch sequential as the case where each filter treats its input as one single entity, so the pipes no longer carry a stream {% cite Garlan1993 %}.
* **Studio check:** a *gate* component must be able to collect items without emitting anything in one state and release the batch in another state; producers feed the gate, and the gate feeds a consumer.

### Workflow
{: #workflow }

* **Elements:** tasks (steps) and the data flow connectors between them, from one or more inputs to one or more results.
* **Constraints:** every task lies on a directed path from an input to a result; paths can branch and join.
* **Promotes and costs:** the process is explicit, so it is easy to trace where a request is and which step failed. The latency of a path is the sum of the times of its steps, and a change in the process means changing the paths.
* **Choose it when:** the work is a defined sequence of business or processing steps, such as order handling (check stock, take payment, ship, invoice).
* **Compared with pipes and filters:** a workflow is organized around the *process* and its branches; pipes and filters is organized around *transforming a stream* through independent filters.
* **Studio check:** roles source, step, and sink, where steps can be components or connectors; only data flow connectors (no calls); every step must be reachable from a source and reach a sink.

### Fork and Join
{: #fork-and-join }

* **Elements:** a fork that splits one request into branches, the branch components that work in parallel, and a join connector that waits for all branches of the same request.
* **Constraints:** one output of the fork reaches at least two distinct branches; the join releases a result only after every branch of that request has arrived.
* **Promotes and costs:** latency becomes that of the slowest branch instead of the sum of all branches. It needs more resources at once, because the branches run in parallel. One slow or lost branch holds up or loses the whole request.
* **Choose it when:** a request consists of independent parts, such as querying several suppliers for a price or rendering the tiles of an image in parallel.
* **Compared with workflow:** a workflow can contain a fork and a join, but fork and join is about *parallelism within one request*, and its join waits for every branch.
* **Studio check:** the fork's branches must leave from the same output through a broadcast or queued connection; at least two branches feed a [Join](/SEBook/architecture/connectors.html#join) connector, which releases to a sink.

# Call-Return Styles
{: #call-return-styles }

In call-return styles, components provide services that other components invoke; the invoking component typically waits until the service has completed, like a procedure call in a program {% cite Clements2010 %}. The styles differ in who can call whom, how components find each other, and what sits between them.

### Call-Return
{: #call-return }

* **Elements:** callers, callees, and a call connector that carries a request and returns the result.
* **Constraints:** a caller invokes a callee and waits for its answer before it continues.
* **Promotes and costs:** the control flow is easy to follow and to debug, because each call has one known receiver and a result. The caller's response time includes the callee's, and if the callee fails, the call fails too.
* **Choose it when:** a component needs a result before it can continue, and the callee is fast and reliable enough to wait for.
* **Compared with client-server:** call-return is the general family. Client-server adds an asymmetry: clients start every interaction, and servers provide services to clients they do not know in advance.
* **Studio check:** callers reach callees only through a blocking call or a call-return connector.

### Main Program and Subroutines
{: #main-program-and-subroutines }

* **Elements:** a main program and the subroutines it calls, which can call lower subroutines.
* **Constraints:** calls form a hierarchy, usually without cycles; every call is synchronous.
* **Promotes and costs:** the classic structure of a single program: simple to understand and to test step by step. Control is centralized in the main program, so changes to the order of steps touch it, and all components run in one thread of control unless something else is added.
* **Choose it when:** the system is a single program with a clear top-level procedure, such as a command-line tool or a batch job.
* **Compared with object / abstract data type:** subroutines are organized around *steps*; objects are organized around *data* and the operations that protect it {% cite Garlan1993 %}.
* **Studio check:** the main program calls subroutines through blocking calls, subroutines can call lower subroutines, and the call graph has no cycles.

### Object / Abstract Data Type
{: #object-abstract-data-type }

* **Elements:** objects (instances of abstract data types), each hiding its state behind operations; connectors are method or procedure calls.
* **Constraints:** an object is responsible for the integrity of its state, and clients use only its operations, never its representation.
* **Promotes and costs:** modifiability: the representation can change without changing clients. To call an object, a client must know its identity, so replacing an object means changing its callers, and objects shared by several clients can cause surprising side effects {% cite Garlan1993 %}.
* **Choose it when:** the main difficulty lies in data with rules that must always hold, such as an account balance that must never go negative.
* **Compared with main program and subroutines:** both use calls, but here state and the operations on it are bundled, and no central program drives the order of calls.
* **Studio check:** clients call the object; the object must offer an operation that stores state and a separate operation whose output depends on that state.

### Client-Server
{: #client-server }

* **Elements:** clients, servers, and a request/reply connector.
* **Constraints:** clients initiate all interactions and know the server they call; servers respond to requests from clients they do not know in advance. A server can itself be the client of another server {% cite Clements2010 %}.
* **Promotes and costs:** a shared service can be maintained, secured, and scaled in one place, and replicated servers improve scalability and availability. Without replication, the server is a single point of failure and a possible bottleneck.
* **Choose it when:** many users or programs need the same service or data, as in web applications or database access.
* **Compared with peer-to-peer:** client-server is asymmetric (clients ask, servers answer); in peer-to-peer every component both asks and answers.
* **Studio check:** clients call servers through a blocking call or a call-return connector.

### Peer-to-Peer
{: #peer-to-peer }

* **Elements:** peers, usually instances of the same component type, connected by call-return connectors that can carry complex two-way protocols.
* **Constraints:** any peer can request services from and provide services to other peers; there is no central server, and connections can change at run time {% cite Clements2010 %}.
* **Promotes and costs:** availability and scalability, because there is no single point of failure and every new peer adds capacity. Finding other peers, keeping shared data consistent, and trusting other peers all become harder.
* **Choose it when:** resources are spread across many equal participants, as in file sharing or some messaging and video-call systems.
* **Compared with client-server:** the same request/reply connectors, but symmetric: each peer acts as both client and server.
* **Studio check:** at least two peers, and each peer both sends to and receives from another peer.

### Service-Oriented
{: #service-oriented }

* **Elements:** service providers with published interfaces, service consumers, and optionally a registry where providers advertise and consumers look them up; *Documenting Software Architectures* also lists an enterprise service bus and orchestration servers as typical intermediaries {% cite Clements2010 %}.
* **Constraints:** consumers use providers only through their published interfaces; providers are deployed independently and can belong to different organizations.
* **Promotes and costs:** interoperability across platforms and organizations, integration of legacy systems, and replacing a provider without stopping consumers. Every call crosses the network, and intermediaries add latency and their own points of failure.
* **Choose it when:** independently built systems, often of different organizations, must work together, such as a travel site that books with airline and hotel systems.
* **Compared with microservices:** both build systems from services. Service-oriented architecture emphasizes integration through published interfaces and shared infrastructure; microservices emphasize small services that one team owns, deploys, and scales on its own, each with its own data.
* **Studio check:** clients call providers; a registry, if present, receives lookups from clients and can receive registrations from providers.

### Broker
{: #broker }

* **Elements:** clients, a broker, and services; the broker receives each request, finds a suitable service, forwards the request, and returns the result {% cite Buschmann1996 %}.
* **Constraints:** clients do not call services directly; every request goes through the broker.
* **Promotes and costs:** location transparency: services can move, be added, or be replaced without changing clients. Every request takes an extra hop, and the broker must itself be fast and available, or it becomes the bottleneck.
* **Choose it when:** clients should not know where services run, or which of several implementations will answer, as in remote-object middleware.
* **Compared with brokered worker:** a broker *forwards requests to services* and returns their results to the caller; a brokered worker intermediary *hands work items to a pool of workers*, and the producer does not wait for a result.
* **Studio check:** clients reach the broker and the broker reaches the service; a direct path from a client to a service inside the claimed part of the design bypasses the broker and breaks the style.

### Microservices
{: #microservices }

* **Elements:** small services, each owning one business capability and its own data, usually reached through an API gateway.
* **Constraints:** each service is deployed and scaled independently; other services use it only through its interface, never through its database.
* **Promotes and costs:** teams can change, deploy, and scale their services independently. In return, calls cross the network, data is spread over many stores, and testing and operating the whole system is much harder. See the [overview in Architectural Styles](/SEBook/architectural_styles/index.html#the-modern-paradigm-distributed-and-domain-driven-styles).
* **Choose it when:** many teams must deliver independently and parts of the system have very different scaling needs; for a small team, the operational cost usually outweighs the benefit.
* **Compared with service-oriented:** see [Service-oriented](#service-oriented).
* **Studio check:** a gateway reaches at least two services of different types; services can call each other and a shared downstream store.

### Component-Based Assembly
{: #component-based-assembly }

* **Elements:** typed, reusable components with explicit ports, connected through explicit connectors; a component can itself be an assembly of smaller components.
* **Constraints:** components interact only through their ports and the connectors attached to them, so a component can be replaced by any other with the same ports.
* **Promotes and costs:** reuse and replaceability. It says little about the *shape* of the system, so on its own it gives few quality guarantees; most designs combine it with another style.
* **Choose it when:** the system is built from parts that will be reused or exchanged, such as plug-ins or product-line variants.
* **Compared with object / abstract data type:** objects interact by calling each other's methods directly; components interact through explicit ports and connectors of any type.
* **Studio check:** at least two components, and each one is connected to at least one collaborator.

# Layers and Tiers
{: #layers-and-tiers }

Layers and tiers both restrict *who can use whom* to neighbors in an ordering. They differ in what is being ordered: layers group code, tiers group running components, and physical tiers also put each group on its own hardware. *Documenting Software Architectures* insists on keeping the two apart: a layer groups implementation units, and a tier groups runtime elements {% cite Clements2010 %}.

### Strict Layers
{: #strict-layers }

The system is divided into layers ordered by abstraction, and each layer can use only the layer directly below it. The style promotes modifiability, portability, and reuse of layers, and costs performance because a request passes through every layer. See the [Layers](/SEBook/architectural_styles/layers.html) chapter.

* **Compared with N-tier:** layering is a *module* style about allowed-to-use dependencies in code; N-tier is a *runtime* grouping of components. Several layers often run inside one tier.
* **Studio check:** the Studio checks a runtime projection of layering: presentation, application, and data roles, where requests can go only to the same layer or to the adjacent lower one, and presentation reaches data only through application. To check the static module dependencies instead, the Studio's architecture review has a separate check.

### N-Tier
{: #n-tier }

* **Elements:** runtime components grouped into tiers, typically presentation, application logic, and data; connectors between components of adjacent tiers.
* **Constraints:** a component communicates only with components in its own tier or an adjacent tier {% cite Clements2010 %}. The tiers are logical groupings: several tiers can run on the same machine.
* **Promotes and costs:** each tier can change on its own, and the user interface never depends directly on the data store. Every request crosses each tier boundary, and a change such as a new field that is shown to users and stored touches all three tiers.
* **Choose it when:** a client-server application has distinct presentation, business rules, and data handling, as most business web applications do.
* **Compared with three physically separate tiers:** the same grouping and the same adjacency rule, but without a requirement about where the tiers run.
* **Studio check:** the same rules as strict layers, with roles presentation, application, and data, each of which can contain several components; tiers can share a host.

### Three Physically Separate Tiers
{: #three-physically-separate-tiers }

* **Elements:** the three tiers of N-tier, each deployed on its own hosts.
* **Constraints:** the N-tier adjacency rule, plus: no host runs components of two different tiers.
* **Promotes and costs:** each tier can be scaled, secured, and maintained on its own hardware, for example a database server behind a firewall that only application servers can reach. Every request crosses the network between tiers, which adds latency and network failure modes.
* **Choose it when:** the tiers have different scaling or security needs, such as many web servers in front of a few database servers.
* **Compared with N-tier:** physically separate tiers are N-tier plus a deployment constraint. A design can satisfy N-tier and still fail this style if, for example, the application and the database run on the same machine.
* **Studio check:** the N-tier rules, plus the hosts of the three tiers must not overlap.

# Event-Based Styles
{: #event-based-styles }

In event-based styles, components communicate through asynchronous events or messages: the sender does not wait while a receiver handles what it sent {% cite Clements2010 %}. The styles differ in how many receivers an event reaches and whether the sender knows them.

### Publish-Subscribe
{: #publish-subscribe }

Publishers announce events to a channel (a topic), and every component subscribed to that kind of event receives it. Publishers and subscribers do not know each other. The style promotes extensibility and run-time flexibility (adding a subscriber changes nothing else), and costs predictability: the order and timing of reactions are hard to know, and a sender does not learn whether anyone received its event. See the [Publish-Subscribe](/SEBook/architectural_styles/pubsub.html) chapter.

* **Compared with implicit invocation:** implicit invocation is the form of publish-subscribe in which subscribing means registering a *procedure* to be called; in other forms, events are simply routed to the receiving components, which decide what to do with them {% cite Clements2010 %}.
* **Studio check:** every publisher sends to a channel and the channel delivers to every subscriber, through queued or [publish-subscribe](/SEBook/architecture/connectors.html#publish-subscribe) connections; the channel can be a publish-subscribe connector itself.

### Implicit Invocation
{: #implicit-invocation }

* **Elements:** components whose interfaces offer both procedures and events, and a binding that associates announced events with registered procedures {% cite Garlan1993 %}.
* **Constraints:** a component announces an event instead of calling another component; the system calls every procedure registered for that event. The announcer does not know which components will react.
* **Promotes and costs:** reuse and evolution: a new component joins by registering for events, without changes to the announcer. The announcer gives up control: it cannot know which handlers run, in which order, or when they are finished, which makes the system harder to reason about and test.
* **Choose it when:** many independent tools or modules must react to the same occurrences, such as editor plug-ins reacting to "file saved", or GUI handlers reacting to clicks.
* **Compared with publish-subscribe:** implicit invocation is the procedural form of publish-subscribe, usually within one program; publish-subscribe more often names the distributed form with topics and message infrastructure.
* **Studio check:** announcers reach handlers through a publish-subscribe or broadcast connector; handlers can call back to the announcer.

### Asynchronous Messaging
{: #asynchronous-messaging }

* **Elements:** producers, consumers, and a message queue between them; *Documenting Software Architectures* calls the event-based variant with one receiver per message *point-to-point messaging* {% cite Clements2010 %}.
* **Constraints:** a producer puts a message into the queue and continues; a consumer takes messages when it is ready. Each message goes to one consumer.
* **Promotes and costs:** the queue absorbs bursts and decouples the speed and availability of producer and consumer: the producer can keep working while the consumer is slow or briefly down. The queue's capacity and its rule for a full queue decide whether messages are lost or producers are slowed, and the producer does not get a result back.
* **Choose it when:** work can be done later than it is requested, such as sending confirmation e-mails or processing uploaded files.
* **Compared with publish-subscribe:** a queued message goes to *one* consumer; a published event goes to *every* subscriber.
* **Studio check:** producers send into a queue connector (queued, [message queue](/SEBook/architecture/connectors.html#message-queue), or [competing consumers](/SEBook/architecture/connectors.html#competing-consumers)), and the queue feeds consumers.

### Brokered Worker
{: #brokered-worker }

* **Elements:** producers, an intermediary (the broker), and a pool of workers.
* **Constraints:** producers hand work only to the intermediary, which passes each item to one worker of the pool; producers do not know the workers.
* **Promotes and costs:** scalability: workers can be added as the load grows, without changing producers, and a failed worker's share can go to the others. The intermediary adds a hop and must itself keep up with the whole load.
* **Choose it when:** many independent work items must be processed and the amount of work varies, such as image thumbnails, video transcoding, or build jobs.
* **Compared with asynchronous messaging:** asynchronous messaging connects producers to consumers through a queue; brokered worker adds the explicit choice of *which* worker gets each item. Compared with [broker](#broker): see there.
* **Studio check:** every producer submits to the intermediary and the intermediary delivers to every worker, by queue, call, dispatch, or competing consumers.

### Model-View-Controller
{: #model-view-controller }

* **Elements:** a model that holds the data and its rules, views that present it, and controllers that turn user input into changes of the model.
* **Constraints:** the model does not depend on views; when it changes, it notifies its views, which then show the new state.
* **Promotes and costs:** new views can be added without changing the model, and the model can be tested without a user interface. Update chains between model and views can be hard to trace, and many small notifications can cost performance. See the [Model-View-Controller](/SEBook/designpatterns/mvc.html) chapter for the design-level pattern.
* **Choose it when:** the same data is shown in several ways or edited from several places, as in most interactive applications.
* **Compared with publish-subscribe:** the model-to-view notification is a small publish-subscribe relationship, but MVC also fixes the roles of the participants and the direction of updates.
* **Studio check:** the controller updates the model; the model notifies each view through a notification connector; a view can query the model and pass input to the controller.

# Repository Styles
{: #repository-styles }

In repository styles, components interact through a store of shared data instead of directly. The styles differ mainly in who starts an interaction: in a pure shared-data system the accessors do; when the repository notifies its accessors of changes, the system follows the blackboard style {% cite Clements2010 %}.

### Shared Repository
{: #shared-repository }

* **Elements:** one or more data stores and the data accessors that read and write them; the connector is data reading and writing, often transactional {% cite Clements2010 %}.
* **Constraints:** accessors exchange data only through the store; the store keeps the data persistent and controls concurrent access.
* **Promotes and costs:** producers and consumers of data stay independent of each other, and the data survives the programs that use it. The store becomes a shared dependency: a change to its schema affects every accessor, and it can become a bottleneck or a single point of failure.
* **Choose it when:** several components need the same persistent data, as in most business applications built around a database.
* **Compared with blackboard:** in a shared repository, accessors decide when to read; in a blackboard, changes to the store trigger the components.
* **Studio check:** exactly one store; writers and readers send to it; the store must offer an operation that stores a value and a separate read whose result depends on the stored state.

### Blackboard
{: #blackboard }

* **Elements:** a shared blackboard holding the current state of a solution, and independent knowledge sources that contribute to it {% cite Garlan1993 %}.
* **Constraints:** knowledge sources interact only through the blackboard; the state of the blackboard decides which knowledge source acts next.
* **Promotes and costs:** independent experts can be added or improved separately, and the system can make progress on problems with no fixed algorithm. The overall flow of control is hard to predict and to test, and the board is a shared bottleneck.
* **Choose it when:** a problem is solved step by step by different kinds of expertise in no fixed order, as in speech recognition or some planning and sensor-fusion systems.
* **Compared with data-triggered:** both react to data changes; a blackboard coordinates independent knowledge sources toward one solution, while data-triggered rules derive further data from changes in a store.
* **Studio check:** one board and at least two knowledge sources; knowledge sources post to the board, and the board notifies them.

### Data-Triggered
{: #data-triggered }

* **Elements:** a data store and rules that are triggered when data in the store changes; rules can write derived data back.
* **Constraints:** behavior follows from changes to the data, not from explicit calls between components. Garlan and Shaw call such a repository an *active database* {% cite Garlan1993 %}, and database triggers are the familiar mechanism {% cite Clements2010 %}.
* **Promotes and costs:** new rules can be added without changing the code that writes the data. Chains of triggers (a rule's write triggers another rule) are hard to follow, can loop, and make performance hard to predict.
* **Choose it when:** consistency rules or derived data must follow every change, regardless of which program made it, such as recomputing an order total whenever an order line changes.
* **Compared with shared repository:** in a shared repository the store is passive; here the store's changes drive the computation.
* **Studio check:** exactly one store, which announces changes to rules through a notification connector and stores facts that rules can write back.

### Shared Variables
{: #shared-variables }

* **Elements:** components running on one machine and variables in memory that they all read and write.
* **Constraints:** communication happens only through the shared variables, which requires a shared address space, so all components run on the same device.
* **Promotes and costs:** access is as fast as possible, with no messages to send. Every component depends on the meaning of every shared variable, and concurrent writes need locks or other coordination, which brings race conditions and deadlocks if done wrong.
* **Choose it when:** components on one device must exchange data at very high rates, such as threads in an embedded controller or a game engine.
* **Compared with shared repository:** the same idea without persistence or a database's access control, and limited to one device.
* **Studio check:** the shared repository rules, plus writers, readers, and the store must run on the same host.

# Control and Edge Styles
{: #control-and-edge-styles }

These styles are organized around a loop with the physical world: sensors measure, software decides, actuators act.

### Process Control
{: #process-control }

* **Elements:** a sensor that measures a process, a controller that compares the measurement with a set point and decides, and an actuator that acts on the process (the plant).
* **Constraints:** the components form a feedback loop: measurements flow to the controller, commands flow to the actuator, and the effect on the plant shows up in the next measurement {% cite Garlan1993 %}.
* **Promotes and costs:** the process stays near its set point despite disturbances. The loop's timing decides how well it works: a slow loop reacts late, and an aggressive one oscillates.
* **Choose it when:** software must keep a physical quantity at a target, such as temperature in a building, speed in a cruise control, or pressure in a pipeline.
* **Compared with pipes and filters:** both pass data along a chain, but process control closes the chain into a loop through the physical world, which a pipeline forbids.
* **Studio check:** roles sensor, controller, actuator, and plant, with every link of the loop present.

### Industrial Edge
{: #industrial-edge }

* **Elements:** sensors near machines, an edge node close to them, a cloud service, and optionally local actuators.
* **Constraints:** sensor data reaches the edge before the cloud; the edge and the cloud run on separate devices; local commands come from the edge, not the cloud.
* **Promotes and costs:** local reactions stay fast and keep working when the connection to the cloud is lost, and less raw data crosses the network. The edge node is more hardware to install, secure, and update, often in many places.
* **Choose it when:** machines need reactions within milliseconds or must keep running offline, while long-term analysis happens in the cloud, as in factory monitoring.
* **Compared with process control:** the edge node often runs a process control loop locally; industrial edge adds the split between local reaction and remote analysis, and the deployment rule that keeps them on separate devices.
* **Studio check:** sensors send to the edge and the edge to the cloud; edge and cloud run on separate hosts; an actuator, if present, receives commands from the edge.

# Architectural Styles Catalog Quiz
{: #architectural-styles-catalog-quiz }

{% include quiz.html id="architectural_styles_catalog" %}
