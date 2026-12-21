---
title: "UML Component Diagrams"
layout: sebook
static_uml: true
---

<div class="uml-class-diagram-container" data-uml-type="component" data-uml-spec='@startuml
component WebApp {
  portout "api" as wa_out
}
component APIGateway {
  portin "http" as gw_in
  portout "auth" as gw_auth
  portout "data" as gw_data
}
component AuthService {
  portin "verify" as auth_in
}
component DataService {
  portin "query" as ds_in
  portout "db" as ds_out
}
component Database {
  portin "sql" as db_in
}
wa_out --> gw_in : HTTPS
gw_auth --> auth_in : gRPC
gw_data --> ds_in : gRPC
ds_out --> db_in : SQL
callout top of text "WebApp" : Component: replaceable part; offers and needs services
callout bottom of element WebApp.wa_out : Port: a distinct interaction point
callout top of text "HTTPS" : Protocol: the rules this connector uses
callout bottom of edge 1 middle : Connector: a link these parts use to communicate
@enduml'></div>

# UML Component Diagrams

> **New to UML?** The narrated lesson below builds a component diagram step by step, with a knowledge check after each section. The rest of this chapter goes deeper and adds practice.

{% include narration.html topic="uml_component_diagram" %}

## Learning Objectives

By the end of this chapter, you will be able to:

1. **Identify** the core elements of a component diagram: components, interfaces, ports, and connectors.
2. **Differentiate** between provided interfaces (lollipop) and required interfaces (socket).
3. **Model** a system's high-level architecture using component diagrams with appropriate connectors.
4. **Evaluate** when to use component diagrams versus class diagrams or deployment diagrams.

---

## 1. Introduction: Zooming Out from Code

So far, we have worked at the level of individual classes (class diagrams) and object interactions (sequence diagrams). But real software systems are made up of larger building blocks (services, libraries, modules, and subsystems) that are assembled together. How do you show that your system has a web frontend that talks to an API gateway, which in turn connects to authentication and data services?

This is the role of **UML Component Diagrams**. They operate at a **higher level of abstraction** than class diagrams, showing the major deployable units of a system and how they connect through well-defined interfaces.

| Diagram Type | Level of Abstraction | Shows |
|-------------|---------------------|-------|
| **Class Diagram** | Low (code-level) | Classes, attributes, methods, inheritance |
| **Component Diagram** | High (architecture-level) | Deployable modules, provided/required interfaces, assembly |
| **Deployment Diagram** | Physical (infrastructure) | Hardware nodes, artifacts, network topology |

> **Quick Check:** Think about a web application you have used or built. What are the major "pieces" of the system? (e.g., frontend, backend, database, authentication service). These pieces are what component diagrams model.

---

## 2. Core Elements

### 2.1 Components

A **component** is a modular part of a system that encapsulates its contents. Another component can replace it when the replacement offers and needs compatible services. Think of it as a "black box" with a contract for the services it provides and the services it requires.

In UML, a component is drawn as a rectangle with a small component icon (two small rectangles) in the upper-right corner. In our notation:

<div class="uml-class-diagram-container" data-uml-type="component" data-uml-spec='@startuml
component Frontend
component Backend
component Database
callout right of text "Backend" : Component: replaceable part; offers and needs services
@enduml'></div>

Examples of components in real systems:
- A web frontend (React app, Angular app)
- A REST API service
- An authentication microservice
- A database server
- A message queue (Kafka, RabbitMQ)
- A third-party payment gateway

### 2.2 Interfaces: Provided and Required

Components interact through **interfaces**. UML distinguishes two types:

**Provided Interface (Lollipop) <span class="uml-sym" data-diagram="component" data-sym="provide"></span>:** An interface that the component **implements and offers** to other components. Drawn as a small circle (ball) connected to the component by a line. "I provide this service."

**Required Interface (Socket) <span class="uml-sym" data-diagram="component" data-sym="require"></span>:** An interface that the component **needs from** another component to function. Drawn as a half-circle (socket/arc) connected to the component. "I need this service."

<div class="uml-class-diagram-container" data-uml-type="component" data-uml-spec='@startuml
component OrderService {
  provide "IOrderAPI" as p1
  require "IPayment" as r1
  require "IInventory" as r2
}
callout left of element OrderService.p1 : Provided interface: services this part offers
callout right of element OrderService.r1 : Required interface: services this part needs
@enduml'></div>

Reading this diagram: `OrderService` **provides** the `IOrderAPI` interface (other components can call it) and **requires** the `IPayment` and `IInventory` interfaces (it depends on payment and inventory services to function).

### 2.3 Ports

A **port** is a named interaction point on a component's boundary. Ports organize a component's interfaces into logical groups. They are drawn as small squares on the component's border.  

- **<span class="uml-sym" data-diagram="component" data-sym="portin"></span>** An incoming port (receives requests), usually placed on the left edge.
- **<span class="uml-sym" data-diagram="component" data-sym="portout"></span>** An outgoing port (sends requests), usually placed on the right edge.

<div class="uml-class-diagram-container" data-uml-type="component" data-uml-spec='@startuml
component PaymentService {
  portin "processPayment" as ps_in
  portout "bankAPI" as ps_out
}
callout left of element PaymentService.ps_in : Port: a distinct interaction point
@enduml'></div>

Reading this diagram: `PaymentService` has an incoming port `processPayment` (where other components send payment requests) and an outgoing port `bankAPI` (where it communicates with the external bank).

### 2.4 Connectors

**Connectors** are the lines between components (or between ports) that show communication pathways. The UML specification defines two kinds of connectors (*ConnectorKind*: `assembly` or `delegation`) {% cite OMG2017UML %}:

- **Assembly Connector** <span class="uml-sym" data-diagram="component" data-sym="-->"></span> Joins a **required** interface (socket, §2.2) on one component to a matching **provided** interface (ball) on another (see §4 for the ball-and-socket "snap"). This is the standard way to connect two components in UML. In a simplified diagram (no ball-and-socket drawn), authors often use a plain solid arrow between components or ports as shorthand for the same idea.
- **Delegation Connector** A connector inside a *composite* component that forwards an external port to a port on an internal sub-component (used in white-box views, not shown in this chapter).
- **Dependency** <span class="uml-sym" data-diagram="component" data-sym="..>"></span> A dashed arrow indicating a "uses" or "depends on" relationship. It is *not* a connector in the strict UML sense, but it is commonly drawn on component diagrams for cross-cutting uses (such as logging, which many components need).
- **Plain Link** <span class="uml-sym" data-diagram="component" data-sym="--"></span> An undirected association between components.

> **Quick Check:** Without looking back, name the two types of interfaces in component diagrams and their visual symbols. What is the difference between a provided and required interface?
>
> <details>
> <summary><i>Reveal Answer</i></summary>
> <b>Provided interface</b> (lollipop/ball): the component offers this service. <b>Required interface</b> (socket/half-circle): the component needs this service from another component.
> </details>

---

## 3. Building a Component Diagram Step by Step

Let's build a component diagram for an online bookstore, one piece at a time. Building it step by step lets you see how each element is added.

### Step 1: Identify the Components

An online bookstore might have: a web application, a catalog service, an order service, a payment service, and a database.

<div class="uml-class-diagram-container" data-uml-type="component" data-uml-spec='@startuml
component WebApp
component CatalogService
component OrderService
component PaymentService
component Database
callout right of text "OrderService" : Component: replaceable part; offers and needs services
@enduml'></div>

### Step 2: Add Ports and Connect Components

Now we add the communication pathways. The web app sends HTTP requests to the catalog and order services. The order service calls the payment service. Both services query the database.

<div class="uml-class-diagram-container" data-uml-type="component" data-uml-spec='@startuml
component WebApp {
  portout "catalog" as wa_cat
  portout "orders" as wa_ord
}
component CatalogService {
  portin "http" as cs_in
  portout "db" as cs_db
}
component OrderService {
  portin "http" as os_in
  portout "pay" as os_pay
  portout "db" as os_db
}
component PaymentService {
  portin "charge" as ps_in
}
component Database {
  portin "sql1" as db_in1
  portin "sql2" as db_in2
}
wa_cat --> cs_in : REST
wa_ord --> os_in : REST
os_pay --> ps_in : gRPC
cs_db --> db_in1 : SQL
os_db --> db_in2 : SQL
callout right of text "gRPC" : Protocol: the rules this connector uses
callout bottom of element OrderService.os_pay : Port: a distinct interaction point
callout top of text "WebApp" : Component: replaceable part; offers and needs services
@enduml'></div>

### Reading the Complete Diagram

1. **WebApp** has two outgoing ports: one for catalog requests and one for order requests.
2. **CatalogService** receives HTTP requests and queries the Database.
3. **OrderService** receives HTTP requests, calls PaymentService to charge the customer, and queries the Database.
4. **PaymentService** receives charge requests from OrderService.
5. **Database** receives SQL queries from both the CatalogService and OrderService.
6. The labels on connectors (`REST`, `gRPC`, `SQL`) indicate the communication protocol.

---

## 4. Provided and Required Interfaces (Ball-and-Socket)

The ball-and-socket notation makes dependencies between components explicit. When one component's **required interface** (socket) connects to another component's **provided interface** (ball), this forms an **assembly connector**: the two pieces "snap together" like a ball fitting into a socket.

<div class="uml-class-diagram-container" data-uml-type="component" data-uml-spec='@startuml
component ShoppingCart {
  require "IPayment" as r1
}
component PaymentGateway {
  provide "IPayment" as p1
}
r1 --> p1
callout bottom of edge 1 middle : Assembly: joins a required interface to a provided one
@enduml'></div>

Reading this diagram: `ShoppingCart` requires the `IPayment` interface, and `PaymentGateway` provides it. The connector shows that the dependency is satisfied: the shopping cart can use the payment gateway. If you wanted to swap in a different payment provider, you would only need to provide a component that satisfies the same `IPayment` interface.

This is the essence of **loose coupling**: components depend on interfaces, not on specific implementations.

---

## 5. Component Diagrams vs. Other Diagram Types

Students sometimes confuse when to use which diagram. Here is a comparison:

| Question You Are Answering | Use This Diagram |
|----------------------------|-----------------|
| What classes exist and how are they related? | **Class Diagram** |
| What are the major deployable parts and how do they connect? | **Component Diagram** |
| Where do components run (which servers/containers)? | **Deployment Diagram** |
| How do objects interact over time for a specific scenario? | **Sequence Diagram** |
| What states does an object go through during its lifecycle? | **State Machine Diagram** |

**Rule of thumb:** If you can deploy it, containerize it, or replace it independently, it belongs in a component diagram. If it is an internal implementation detail (a class, a method), it belongs in a class diagram.

> **Note on UML 2 changes:** In UML 1.x, a *component* was defined narrowly as a physical, replaceable part of a system, often modeled as a deployed file (DLL, JAR, EXE). UML 2 generalized the concept: a component is now a **modular unit with contractually specified provided and required interfaces**, and the spec covers both *logical* components (business or process components) and *physical* components (EJB, CORBA, COM+, .NET, WSDL components). The physical *files* that implement a component are now modeled separately as **artifacts** and shown on deployment diagrams {% cite OMG2017UML %}. Older textbooks and diagrams you encounter in practice might still mix component and artifact. Be aware of the distinction when reading legacy UML.

## ⚠ Common Component Diagram Mistakes

| # | Mistake | Fix |
|---|---|---|
| 1 | **Drawing internal classes as components**: putting every class in a rectangle with the component icon | Components are *architectural modules* (services, libraries, subsystems). Classes belong in class diagrams. A rule of thumb: if you'd never deploy it separately, it's not a component. |
| 2 | **Confusing lollipop and socket**: putting the ball on the consumer and the socket on the provider | Ball (lollipop) = **provided** ("I offer this"). Socket (half-circle) = **required** ("I need this"). The ball fits *into* the socket. |
| 3 | **Omitting protocol labels** on connectors | Labels like `HTTPS`, `gRPC`, `SQL` turn a generic "arrow" into a concrete architectural statement. A reviewer can spot synchronous-versus-asynchronous and firewall concerns at a glance. |
| 4 | **Mixing deployment nodes with components** | Components live on nodes; they are not the same thing. Use a deployment diagram when you want to show *where* things run. |
| 5 | **Too many components on one diagram** | Apply the 7±2 rule of working memory {% cite Miller1956 %}, which *The Elements of UML 2.0 Style* applies to diagram readability {% cite Ambler2005 %}. If you need more than ~9 components, split into multiple diagrams by subsystem. Architecture diagrams give an overview; they are not exhaustive catalogs. |

> **Terminology note:** In the [C4 model](/SEBook/architecture/c4#abstractions), a separately deployed component such as a service or a database is a *container*, and a C4 *component* is a part of one container that is never deployed on its own.

---

## 6. Dependencies Between Components

Like class diagrams, component diagrams can show **dependency** relationships using dashed arrows. A dependency means one component *uses* or relies on another. Unlike an assembly connector, it does not explicitly connect a required interface to a provided interface; it does not by itself measure coupling strength or architectural importance.

<div class="uml-class-diagram-container" data-uml-type="component" data-uml-spec='@startuml
component OrderService
component Logger
component MetricsCollector
OrderService ..> Logger : uses
OrderService ..> MetricsCollector : reports to
callout right of edge 1 middle : Dependency: the client relies on the supplier
@enduml'></div>

Here, `OrderService` depends on `Logger` and `MetricsCollector` for cross-cutting concerns, but these are not core architectural connections; they are auxiliary dependencies.

---

## Real-World Examples

These three examples show component diagrams for well-known architectures. Notice how each diagram abstracts away class-level details entirely and focuses on deployable modules and their interfaces.

---

### Example 1: Netflix Streaming Service Architecture {#example-1-netflix--streaming-service-architecture}

**Scenario:** When you open Netflix and press play, your browser sends requests to an API gateway, which routes them to three specialized backend services. This diagram shows a simplified model of the high-level communication structure of that system.

<div class="uml-class-diagram-container" data-uml-type="component" data-uml-spec='@startuml
component "WebClient" {
  portout "api" as wc_out
}
component "APIGateway" {
  portin "https" as gw_in
  portout "content" as gw_content
  portout "auth" as gw_auth
  portout "recs" as gw_rec
}
component "AuthService" {
  portin "verify" as auth_in
}
component "ContentService" {
  portin "stream" as cs_in
}
component "RecommendationEngine" {
  portin "suggest" as re_in
}
wc_out --> gw_in : HTTPS
gw_auth --> auth_in : gRPC
gw_content --> cs_in : gRPC
gw_rec --> re_in : gRPC
callout top of text "HTTPS" : Protocol: the rules this connector uses
callout bottom of element APIGateway.gw_in : Port: a distinct interaction point
callout top of text "WebClient" : Component: replaceable part; offers and needs services
@enduml'></div>

**Reading the diagram:**

1. **Ports organize communication surfaces:** `APIGateway` has one incoming port (`https`) and three outgoing ports (`auth`, `content`, `recs`). The ports make explicit that the gateway *routes*: one input, three outputs.
2. **`APIGateway` as a hub:** All external traffic enters through a single point. The gateway authenticates the request, then routes to the right backend service. The component diagram makes this routing topology visible at a glance, without reading any code.
3. **Protocol labels (`HTTPS`, `gRPC`):** Labels communicate the *type of coupling*. The browser uses HTTPS (encrypted, firewall-friendly); internal service-to-service calls use gRPC (binary, low-latency). Different protocols communicate different architectural decisions.
4. **What is deliberately NOT shown:** How `ContentService` stores video, how `AuthService` checks tokens, what database `RecommendationEngine` uses. Component diagrams show the *boundaries* between modules, not the internals. This is the right level of abstraction for architectural communication.

---

### Example 2: E-Commerce Microservices Backend {#example-2-e-commerce--microservices-backend}

**Scenario:** A mobile app communicates through an API gateway to the `OrderService`. The `OrderService` depends on an internal `PaymentService` through a formal `IPayment` interface, so the payment provider can be swapped without changing `OrderService`.

<div class="uml-class-diagram-container" data-uml-type="component" data-uml-spec='@startuml
component "MobileApp" {
  portout "gateway" as app_out
}
component "APIGateway" {
  portin "http" as gw_in
  portout "orders" as gw_orders
}
component "OrderService" {
  portin "api" as os_in
  portout "db" as os_db
  require "IPayment" as os_req
}
component "PaymentService" {
  provide "IPayment" as ps_prov
}
component "OrderDB" {
  portin "sql" as db_in
}
app_out --> gw_in : HTTPS
gw_orders --> os_in : REST
os_db --> db_in : SQL
os_req --> ps_prov
callout top of text "PaymentService" : Component: replaceable part; offers and needs services
callout bottom of element APIGateway.gw_in : Port: a distinct interaction point
callout top of shape circle : Assembly: joins a required interface to a provided one
callout bottom of text "HTTPS" : Protocol: the rules this connector uses
@enduml'></div>

**Reading the diagram:**

1. **Provided interface (ball, `IPayment`):** `PaymentService` declares that it *provides* the `IPayment` interface. The implementation (Stripe, PayPal, or an in-house processor) is hidden behind the interface.
2. **Required interface (socket, `IPayment`):** `OrderService` declares it *requires* `IPayment`. The connector from the socket to the ball (`os_req --> ps_prov` in the diagram source) is the **assembly connector**: the socket snaps into the ball, satisfying the dependency.
3. **Substitutability:** Because `OrderService` depends on an *interface*, you could swap `PaymentService` for a `MockPaymentService` in tests, or switch from Stripe to PayPal in production, without changing a single line in `OrderService`. The diagram makes this architectural quality *visible*.
4. **`OrderDB` is a component:** Databases are deployable units and belong in component diagrams. The `SQL` label distinguishes this connection from REST/gRPC connections at a glance.

---

### Example 3: CI/CD Pipeline Architecture in GitHub Actions {#example-3-cicd-pipeline--github-actions-architecture}

**Scenario:** In this continuous integration and continuous delivery (CI/CD) pipeline, a developer pushes code; GitHub triggers a build; the build pushes an artifact and optionally deploys it. Slack notifications are a cross-cutting concern, so they are modeled with a dependency (dashed arrow), not a port-based connector.

<div class="uml-class-diagram-container" data-uml-type="component" data-uml-spec='@startuml
component "GitHub" {
  portout "events" as gh_ev
}
component "BuildService" {
  portin "webhook" as bs_in
  portout "artifact" as bs_art
  portout "deploy" as bs_dep
}
component "ArtifactRegistry" {
  portin "push" as ar_in
}
component "DeployService" {
  portin "trigger" as ds_in
}
component "SlackNotifier" {
  portin "notify" as sn_in
}
gh_ev --> bs_in : webhook
bs_art --> ar_in : push image
bs_dep --> ds_in : trigger deploy
BuildService ..> SlackNotifier : build status
callout top of text "BuildService" : Component: replaceable part; offers and needs services
callout bottom of element BuildService.bs_in : Port: a distinct interaction point
callout right of text "build status" : Dependency: BuildService relies on SlackNotifier
callout top of text "push image" : Connector label: what this link carries
@enduml'></div>

**Reading the diagram:**

1. **Primary connectors (solid arrows):** The core data flow: GitHub triggers builds, builds push artifacts, and builds trigger deployments. These are the main communication pathways of the pipeline.
2. **Dependency (dashed arrow, `BuildService ..> SlackNotifier`):** Slack is a *cross-cutting concern*: the build reports status to it, but Slack is not part of the core build pipeline. A dashed arrow signals "I use this, but it is not a primary architectural interface." If Slack is down, the pipeline still builds and deploys.
3. **Ports vs. no ports:** `SlackNotifier` has a `portin`, but `BuildService` reaches it via a dependency arrow without a named port. This is a modeling choice: the diagram records a dependency without showing the required/provided interface connection. It does not imply that the integration lacks a contract.
4. **The whole pipeline in 30 seconds:** Push → build → artifact + deploy → notify. A new engineer can read the complete CI/CD flow from this diagram without opening a YAML config file. That is the main benefit of component diagrams.

---

## 7. Draw It from Memory {#7-active-recall-challenge}

Grab a blank piece of paper. Without looking at this chapter, try to draw a component diagram for the following system:

1. A **MobileApp** sends requests to an **APIServer**.
2. The **APIServer** connects to a **UserService** and a **NotificationService**.
3. The **UserService** queries a **UserDatabase**.
4. The **NotificationService** depends on an external **EmailProvider**.

After drawing, review your diagram:
- Did you use the component notation (rectangles with the component icon)?
- Did you show ports or interfaces where appropriate?
- Did you label your connectors with communication protocols?
- Did you use a dashed arrow for the dependency on the external EmailProvider?

---

## 8. Practice

Test your knowledge with these exercises.

{% include flashcards.html id="uml_component_diagram_examples" %}

{% include quiz.html id="uml_component_diagram_examples" %}

*Tip: Answer each question from memory before revealing the answer, so you can see what you have forgotten. Then try the questions again tomorrow, as these [study tips](/blog/evidence-based-study-tips-for-college-students/) recommend.*
