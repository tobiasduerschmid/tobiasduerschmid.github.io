---
title: Connectors
layout: sebook
---

# What a Connector Is
{: #what-a-connector-is }

A component-and-connector view shows a running system as components (the principal computational elements and data stores) and the **connectors** between them. A connector is a runtime pathway of interaction between two or more components {% cite Clements2010 %}. A procedure call, a pipe, a message queue, and an event bus are all connectors.

Beginners tend to draw connectors as plain arrows and to treat them as unimportant wiring. That hides some of the most consequential decisions in a design. "The order service sends the order to the inventory service" can mean that the order service waits for an answer, or that it drops the order into a queue and moves on, or that every interested service gets a copy. Those three designs differ in response time, in what happens when the inventory service is down, and in how easily a new service can be added. The connector determines that difference, which is why architects treat connectors as **first-class elements** with types, properties, and their own documentation, just like components.

## Ports, Roles, and Attachments

Components and connectors meet at their interfaces {% cite Clements2010 %}:

* A **port** is an interface of a component: a point where it can interact with its environment, such as a "requests" port on a client or an "input" port on a filter. A component can have several ports, even several of the same type.
* A **role** is an interface of a connector: it says how a component can take part in the interaction. A pipe has a *writer* role and a *reader* role; a call has a *caller* and a *callee*; a publish-subscribe connector can have many *publisher* and many *subscriber* roles.
* An **attachment** binds a component's port to a connector's role. An attachment is only valid when the port fits the role, for example when the port sends the kind of data the role expects.

A connector need not be binary (connecting exactly two components). A publish-subscribe connector can connect any number of publishers to any number of subscribers, even if the infrastructure underneath uses many point-to-point messages. A connector can also hide a lot of machinery: a call between two machines involves timeouts, error handling, data conversion, and finding the receiver, all of which belong to the connector, not to the components {% cite Clements2010 %}.

## What a Connector Decides

Every connector type answers the same small set of questions. Comparing connectors along them is the quickest way to see what a choice means:

| Question | Typical answers |
| --- | --- |
| **Who waits?** | The sender waits for the receiver to finish (synchronous), or the sender continues at once (asynchronous). |
| **Who buffers?** | Nobody, the receiver's own queue, or a buffer inside the connector. |
| **How many receivers?** | Exactly one, one chosen from several, or every receiver (possibly filtered by interest). |
| **In which order?** | First in, first out, or no guarantee. |
| **What is delivered, and what is lost?** | What happens when a receiver is busy, full, or down: the item is dropped, the sender is blocked, or the connector tries again; and whether the sender ever learns of it. |

Taylor, Medvidovic, and Dashofy describe the services a connector provides in four categories: **communication** (transferring data), **coordination** (transferring control, as a call does), **conversion** (adapting mismatched interfaces or formats), and **facilitation** (mediating interaction, for example by load balancing or concurrency control). Many connectors provide more than one; a procedure call provides both communication and coordination {% cite Taylor2009 %}.

## Connectors and Styles

An [architectural style](/SEBook/architectural_styles/index.html) is largely a choice of connector types. Pipes and filters is defined by its pipes; client-server by its request/reply connectors; publish-subscribe by its event channel; shared repository by its data reading and writing connectors. That is why each entry of the [Catalog of Architectural Styles](/SEBook/architectural_styles/catalog.html) names the connectors it allows, and why changing a connector type can quietly change the style of a design: replace the topic between a publisher and its subscribers with direct calls, and the publisher now depends on every subscriber.

The connector types below are the ones offered by [Architecture Studio](/SEBook/tools/architecture-studio), grouped by how the sender and receiver interact. Each entry describes the general idea first, then what the Studio's type does where it is more specific. In the Studio, a connector type is defined by the steps it executes (buffer, distribute, transfer, deliver, and, for calls, reply), and every connector can add a fixed transfer delay.

# One-Way Connectors
{: #one-way-connectors }

These connectors carry an item from a sender to receivers and return nothing. The sender continues at once and does not learn whether the item was handled. They differ in *who* receives an item.

### Queued
{: #queued }

* **What it does:** hands each item to the receiver and lets the sender continue immediately. The connector itself holds nothing; the item waits in the receiver's own queue until the receiver is ready.
* **Sender and receiver:** the sender never waits and never learns the outcome. The receiver works through its queue at its own pace.
* **Promotes and costs:** the sender's response time no longer includes the receiver's work, so bursts are absorbed and the sender stays responsive. If the receiver's queue is full, the item is rejected and the sender is not told, so items can be lost silently.
* **Use it when:** the sender must not wait and does not need a confirmation, such as sending a notification or a log record.
* **In the Studio:** a *line* rather than a catalog connector. Every connection from the same output gets its own copy of each item, and the receiver's waiting capacity is the only buffer.

### Dispatch
{: #dispatch }

* **What it does:** hands each item to exactly *one* of several receivers, chosen by a routing policy. This is how a load balancer spreads requests over replicas.
* **Sender and receiver:** the sender continues at once. Each receiver sees only its share of the items.
* **Promotes and costs:** throughput and availability, because the load is shared and a failed receiver can be avoided. The quality of the result depends on the policy: a policy that ignores load keeps sending to a slow receiver, while one that relies on load reports can act on outdated reports.
* **Use it when:** several equivalent receivers (replicas) should share a stream of independent items.
* **In the Studio:** a line whose output has a routing policy: capacity aware, round robin, uniform random, weighted random, least outstanding, or least reported queue. Dispatch makes one attempt: an item that no eligible receiver can admit is rejected.

### Broadcast
{: #broadcast }

* **What it does:** delivers a copy of every item to *every* attached receiver, without any filtering.
* **Sender and receiver:** the sender continues at once; each receiver gets every item.
* **Promotes and costs:** every receiver is guaranteed to be offered every item, and receivers do not affect each other: a receiver that is full loses its own copy while the others still get theirs. Every receiver pays for every item, including the ones it does not care about, and the sender cannot tell who lost a copy.
* **Use it when:** every receiver must see every event, such as a configuration change that all replicas must apply, or the fork of a [fork and join](/SEBook/architectural_styles/catalog.html#fork-and-join).
* **In the Studio:** the Broadcast catalog connector, with sender and receiver roles. A receiver that cannot admit its copy drops it.

### Publish-Subscribe
{: #publish-subscribe }

* **What it does:** delivers each published event to every subscriber whose subscription matches it. Publishers and subscribers know only the channel (the topic), not each other {% cite Clements2010 %}.
* **Sender and receiver:** the publisher neither waits nor knows who receives the event. A subscriber receives only the events it subscribed to.
* **Promotes and costs:** extensibility and run-time flexibility: a new subscriber joins without any change to publishers. The cost is predictability: the order and timing of reactions are hard to know, and a mistyped topic name breaks a connection without any error. See the [Publish-Subscribe](/SEBook/architectural_styles/pubsub.html) chapter.
* **Use it when:** an unknown or changing set of components should react to the same kind of event.
* **In the Studio:** the Publish-subscribe catalog connector. A subscription matches on the request class, and a subscriber without a subscription receives every event. A subscriber that cannot take an event loses its copy without affecting the others.

# Buffered Connectors
{: #buffered-connectors }

These connectors hold items in a buffer of their own. The buffer decouples the sender's speed from the receiver's, up to its capacity, and the connector's rule for a full buffer decides whether items are lost or senders slowed.

### Pipe
{: #pipe }

* **What it does:** carries a stream of items from one writer to one reader, in order, through a bounded buffer. It is the connector of the [pipes and filters](/SEBook/architectural_styles/pipes_and_filters.html) style.
* **Sender and receiver:** the writer continues as soon as the pipe accepts an item; when the pipe is full, the writer waits. The reader takes items in the order they were written.
* **Promotes and costs:** no item is lost and order is preserved, and the writer and reader can work in parallel. Because a full pipe blocks its writer, a slow reader slows down every stage before it (back pressure).
* **Use it when:** items must not be lost and order matters, as between the stages of a processing pipeline.
* **In the Studio:** the Pipe catalog connector, with exactly one writer and one reader and a buffer of 8 items by default. A pipe always blocks its writer when full; to drop items instead, use a message queue.

### Message Queue
{: #message-queue }

* **What it does:** holds messages from any number of producers until its one consumer is ready to take them, first in, first out. This is the *point-to-point channel* of messaging systems.
* **Sender and receiver:** a producer continues as soon as the queue accepts its message. The consumer takes messages one at a time when it has room.
* **Promotes and costs:** producers and consumer are decoupled in speed and in time: producers can keep working while the consumer is slow or briefly down, and the messages wait. When the queue is full, either new messages are lost or producers are blocked, so the capacity and the overflow rule are design decisions, not details.
* **Use it when:** work can be done later than it is requested, and one consumer should do it, such as a queue of e-mails to send.
* **In the Studio:** the Message queue catalog connector: up to 64 producers, one consumer, a buffer of 8 by default that drops the new message when full (or blocks producers, if set to). The queue offers the head message to the consumer again every retry interval until the consumer admits it, and a consumer that is down leaves its messages queued.

### Competing Consumers
{: #competing-consumers }

* **What it does:** one queue shared by several consumers; each message goes to exactly one of them, whichever is ready next.
* **Sender and receiver:** producers behave as with a message queue. Each consumer receives a share of the messages, and no message is processed twice.
* **Promotes and costs:** throughput and availability: adding consumers adds capacity without any change to producers, and a failed consumer simply stops taking messages. Messages leave the queue in order, but consumers can *finish* them in any order, so the design must not rely on ordering of results.
* **Use it when:** many independent work items should be spread over a pool of workers, as in the [brokered worker](/SEBook/architectural_styles/catalog.html#brokered-worker) style.
* **In the Studio:** the Competing consumers catalog connector, with the same buffer settings as the message queue. A message is bound to a consumer only when that consumer admits it; if it cannot, the message returns to the head of the queue and the next ready consumer is tried.

# Request-Reply Connectors
{: #request-reply-connectors }

These connectors, which the call-return styles use, carry a request to a callee and a result back to the caller. They differ in whether and how long the caller waits.

### Blocking Call
{: #blocking-call }

* **What it does:** the caller hands work to the callee and can start no other work until the callee has finished.
* **Sender and receiver:** the caller is blocked for the whole call; the callee works on the request as if it were its own.
* **Promotes and costs:** the simplest connector to reason about: when the call returns, the work is done. It ties the caller to the callee: the caller's response time includes the callee's, a busy callee keeps the caller occupied, and a failing callee fails the caller's work too.
* **Use it when:** the caller cannot continue without the callee's work and the callee is fast and reliable, such as a call to a local library or a lookup in a nearby cache.
* **In the Studio:** a line rather than a catalog connector. The call goes to the first connection of the output; there is one outstanding call per caller; a callee that rejects or fails the call fails the caller's handler. The waiting shows in the results as time blocked in calls.

### Synchronous Call-Return
{: #synchronous-call-return }

* **What it does:** the caller sends a request and waits for the *matching* reply, which returns only to that caller. This is the request/reply connector of client-server and, between machines, a remote procedure call.
* **Sender and receiver:** the caller waits; the callee answers through the connector's reply role, and the connector matches each reply to its request.
* **Promotes and costs:** a clear result for every request, plus a defined end: a reply that does not arrive within the reply timeout fails the call instead of leaving the caller waiting forever. The caller's response time still includes the callee's, and the timeout must be chosen with care (see [Timeout](/SEBook/architectural_tactics.html#timeout)).
* **Use it when:** a client needs an answer from a server before it can continue, and the call crosses a process or network boundary where failures must be bounded in time.
* **In the Studio:** the Call-return catalog connector with caller, callee, response, and return roles, a reply timeout of 1,000 ms by default, and an optional reply delay. Compared with a blocking call, the reply is an explicit message from the callee, and the timeout bounds the wait.

### Asynchronous Call-Return
{: #asynchronous-call-return }

* **What it does:** the caller sends a request and continues at once; the matching reply arrives later and is handled as a separate step, like a callback or a promise.
* **Sender and receiver:** the caller is free during the call and can make several calls at once; the callee behaves as in a synchronous call.
* **Promotes and costs:** the caller's waiting time no longer blocks other work, which is how [introduce concurrency](/SEBook/architectural_tactics.html#introduce-concurrency) is often realized. The caller's design becomes harder: it must remember what it was doing when the reply arrives, and cope with replies that come late, out of order, or, after a failure or timeout, not at all.
* **Use it when:** a component makes calls whose results it needs eventually but not immediately, or several independent calls that can run in parallel.
* **In the Studio:** the Call-return catalog connector with the caller set not to wait. The reply arrives at a continuation input of the caller; after a failure or timeout, no continuation arrives.

# Coordination Connectors
{: #coordination-connectors }

### Join
{: #join }

* **What it does:** collects the branches of one original request, such as the results of parallel workers, and releases a single item once every branch has arrived. It closes a [fork and join](/SEBook/architectural_styles/catalog.html#fork-and-join) structure; in messaging systems, this role is called an *aggregator*.
* **Sender and receiver:** each branch delivers its part and continues; the receiver gets one combined item per request.
* **Promotes and costs:** parallel branches can be recombined without the receiver keeping track of which parts have arrived. One missing branch holds up the whole request, so the join needs a timeout, and a request whose branches do not all arrive in time is lost.
* **Use it when:** a request was split into parallel parts whose results must be combined before the work can go on.
* **In the Studio:** the Join catalog connector, with branch and complete roles and one receiver. A set still incomplete after the timeout (1,000 ms by default) is dropped.

# Monitoring Connectors
{: #monitoring-connectors }

Two connectors exist to detect failed components rather than to carry work. Both are explained, with their trade-offs, in [Architectural Tactics](/SEBook/architectural_tactics.html#detect-faults).

### Ping/Echo
{: #ping-echo }

A watchdog sends a ping to each watched component, which answers with an echo; an echo later than the timeout counts as a missed check. See [Ping/Echo](/SEBook/architectural_tactics.html#ping-echo). In the Studio, a ping waits in the component's queue like any request, so a component that is merely busy can be suspected although it has not failed.

### Heartbeat
{: #heartbeat }

Each watched component sends a heartbeat at a fixed interval, and the watchdog suspects a component that stays silent longer than the timeout. See [Heartbeat](/SEBook/architectural_tactics.html#heartbeat). The watchdog does not answer, so a heartbeat check needs half the messages of a ping and its echo.

In the Studio, both monitoring connectors are created by connecting a watchdog to the components it watches; they are not placed on their own.

# Choosing a Connector
{: #choosing-a-connector }

Start from what the sender needs, then from what can happen to an item:

| The sender needs... | ...and the receivers are | Consider |
| --- | --- | --- |
| a result before it can continue | one component | [Synchronous call-return](#synchronous-call-return) or [blocking call](#blocking-call) |
| a result eventually, but not now | one component | [Asynchronous call-return](#asynchronous-call-return) |
| no result, and every item counts, in order | one component | [Pipe](#pipe) |
| no result, and the work can wait | one component | [Message queue](#message-queue) or [queued](#queued) |
| no result, and the work should be shared | several equivalent components | [Competing consumers](#competing-consumers) or [dispatch](#dispatch) |
| no result, and everyone interested should know | an open set of components | [Publish-subscribe](#publish-subscribe) or [broadcast](#broadcast) |
| the parts of a split request combined | the branches of one request | [Join](#join) |

Then ask the connector's questions from [What a Connector Decides](#what-a-connector-decides) against your quality attribute scenarios: what happens to the response time when the receiver is slow, and what happens to an item when the receiver is down? A connector that is right for a notification (drop it if nobody can take it) can be wrong for a payment.

# Connectors Quiz
{: #connectors-quiz }

{% include quiz.html id="connectors" %}
