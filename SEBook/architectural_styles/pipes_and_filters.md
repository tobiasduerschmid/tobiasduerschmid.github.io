---
title: Pipes & Filters
layout: sebook
---

# Overview

In software architecture, data flow styles describe systems where the primary concern is the movement and transformation of data between independent processing elements. The *pipe-and-filter* architectural style is the foundational style in this category. 

In this style, streams of discrete data are transformed step by step. The UNIX operating system popularized the style in the 1970s. In UNIX, developers could chain command-line tools together to perform complex tasks. The style treats a software system much like a chemical processing plant, where fluid flows through pipes and is refined by various filters. Modern applications of this style go far beyond the command line. They include signal-processing systems, the request-processing architecture of the Apache Web server, compiler toolchains, financial data aggregators, and distributed map-reduce frameworks.

The narrated lesson follows a student newspaper's game-day photos from a batch script to a line of filters, then through the style's rules and the trade-offs they bring.

{% include narration.html topic="pipes_and_filters" %}

Unix shell scripting is the cleanest everyday example. A command such as `cat access.log | grep "500" | sort | uniq -c` is a small pipe-and-filter architecture: each command reads a text stream, transforms it, and writes another text stream. The pipe (`|`) is not a collection of filters. It is the connector that buffers and forwards the output stream of one filter into the input stream of the next filter.

## Elements and Constraints {#structural-paradigms-elements-and-constraints}
As defined by Garlan and Shaw, an architectural style provides a vocabulary of design elements and a set of strict constraints on how they can be combined {% cite Garlan1993 %}. The pipe-and-filter style is restricted to two primary element types and specific interaction rules.

**The Elements**
1.  **Filters (Components):** A *filter* is the primary computational component. It reads streams of data from one or more input ports, applies a local transformation (enriching, refining, or altering the data), and produces streams of data on one or more output ports. An important feature of a true filter is that it computes *incrementally*; it can start producing output before it has consumed all of its input.
2.  **Pipes (Connectors):** A *pipe* is a connector that carries the data streams in one direction. Pipes preserve the sequence of data items and do not alter the data passing through them. They connect the output *port* of one filter to the input *port* of another.
3.  **Sources and Sinks:** The system boundaries are defined by data *sources* (which produce the initial data, like a file or sensor) and data *sinks* (which consume the final output, like a terminal or database).

**The Constraints**
To get the quality attributes that the style promises, the architecture must follow strict rules:
*   **Strict Independence:** Filters must be completely independent entities. They cannot share state or memory with other filters.
*   **Agnosticism:** A filter must not know the identity of its upstream or downstream neighbors. It operates like a "simple clerk in a locked room who receives message envelopes slipped under one door... and slips another message envelope under another door" {% cite Fairbanks2010 %}.
*   **Topological Limits:** Pipes can only connect filter output ports to filter input ports (pipes cannot connect to pipes). While pure *pipelines* are strictly linear sequences, the broader pipe-and-filter style allows for directed acyclic graphs (such as tee-and-join topologies, where a stream is split into copies and later merged) {% cite Clements2010 %}. 

These constraints separate the code inside a filter from the configuration that wires filters together. The architecture might require a noise-reduction filter to run before an edge-detection filter, but the edge-detection filter itself should not know that the upstream neighbor is noise reduction. That ignorance is what lets the same filter be reused in a different pipeline later.

## CRC Cards

The Class, Responsibility, Collaborator (CRC) cards below adapt the four pipeline roles from Buschmann et al. {% cite Buschmann1996 %}, p. 56. They describe component responsibilities, whether implemented as objects, functions, or processes. Responsibilities and collaborators are separate lists, not row-by-row pairs. A filter works through pipes rather than naming its neighboring filters.

<pre><code class="diagram-crc">
@startuml
caption: Filters own transformations; pipes own transfer and coordination; sources and sinks connect the pipeline to its environment.
layout auto
card "Data Source" as Source {
  responsibility: Supply the input stream to the pipeline
  collaborator: Pipe
}
card Filter {
  responsibility: Obtain input from an incoming pipe
  responsibility: Transform the input data
  responsibility: Send results to an outgoing pipe
  collaborator: Pipe
}
card Pipe {
  responsibility: Carry data between adjacent stages
  responsibility: Buffer data between active stages
  responsibility: Coordinate active readers and writers
  collaborator: Data Source
  collaborator: Filter
  collaborator: Data Sink
}
card "Data Sink" as Sink {
  responsibility: Consume the final output stream
  collaborator: Pipe
}
@enduml
</code></pre>

Buffering and synchronization belong to the active-pipeline case (see Push, Pull, and Active Pipelines below). When an active component calls a passive one directly, the pipe abstraction can be implemented by that call instead of a separate buffer.

## Quality Attribute Trade-offs
Architectural choices are about managing quality attributes. The pipe-and-filter style promotes some quality attributes and inhibits others.

**Quality Attributes Promoted:**
*   **Modifiability and Reconfigurability:** Because filters are completely independent and do not know their neighbors, developers can easily exchange, add, or recombine filters to create entirely new system behaviors without modifying existing code. This allows for the "late recomposition" of networks (rewiring existing filters into new pipelines).
*   **Reusability:** A well-designed filter that does exactly "one thing well" (e.g., a sorting filter) can be reused across many different applications.
*   **Testability:** A filter with explicit input and output streams can often be tested in isolation by feeding it a known stream and checking the resulting stream. This benefit is strongest when filters avoid hidden dependencies on shared databases, global state, or wall-clock time.
*   **Performance (Concurrency):** Because filters process data incrementally and independently, they can be deployed as separate processes or threads executing in parallel. Data buffering within the pipes naturally synchronizes these concurrent tasks.
*   **Simplicity of Analysis:** The overall input/output behavior of the system can be mathematically reasoned about as the simple functional composition of the individual filters {% cite Bass2012 %}.

**Quality Attributes Inhibited:**
*   **Interactivity:** Pipe-and-filter systems are typically transformational and are poorly suited to interactive, event-driven user interfaces that need cyclic feedback loops.
*   **Performance (Data Conversion Overhead):** To achieve high reusability, filters must agree on a common data format (often a simple format that every filter can read, like ASCII text). This forces every filter to parse and unparse the data again, which adds computational overhead and latency.
*   **Fault Tolerance and Error Handling:** Because filters are isolated and share no global state, error handling is recognized as the "Achilles' heel" (the weakest point) of the style. If a filter crashes halfway through processing a stream, it is difficult to resynchronize the pipeline, and the entire process often has to be restarted. 

The performance profile is worth saying carefully: pipe-and-filter can improve **throughput** because active filters can run in parallel, but it often hurts **latency** because data must be encoded into the shared pipe format and decoded again at each stage. The same constraint that makes `grep` reusable everywhere (text streams in, text streams out) also forces repeated parsing.

## Implementation and Code-Level Mechanics
To implement the style in source code, developers use *architecture frameworks* and specific control-flow mechanisms.

**Push, Pull, and Active Pipelines**
Buschmann et al. categorize the runtime dynamics of pipelines into different execution models {% cite Buschmann1996 %}:
1.  **Push Pipeline:** Activity is initiated by the data source, which "pushes" data into passive filters downstream.
2.  **Pull Pipeline:** Activity is initiated by the data sink, which "pulls" data from upstream passive filters.
3.  **Active (Concurrent) Pipeline:** The most common case, where every filter runs in its own thread of control. Filters actively pull from their input pipe, compute, and push to their output pipe in a continuous loop, so the filters can run in parallel.

**Architectural Frameworks (The UNIX `stdio` Example)**
Building an active pipeline from scratch requires managing complex concurrency locks. To avoid this, developers rely on architecture frameworks. Nearly every programming language comes with such a framework; for C, it is the UNIX Standard I/O library (`stdio`). By providing standardized abstractions (like `stdin` and `stdout`) and relying on the operating system to handle process scheduling and pipe buffering, `stdio` is a direct bridge between procedural programming languages (like C) and the concurrent, stream-oriented needs of the pipe-and-filter style {% cite Taylor2009 %}.

In object-oriented languages like Java, developers often *hoist* the style directly into the code (make the style visible in the code's structure) using an *architecturally-evident coding style*. This is achieved by creating an abstract `Filter` base class that implements threading (e.g., via the `Runnable` interface) and a `Pipe` class that encapsulates thread-safe data transfer (e.g., using `java.util.concurrent.BlockingQueue`).

### Divergent Perspectives
The literature disagrees on several points about how to apply the pipe-and-filter style:

**1. Incremental Processing vs. Batch Sequential (The Sorting Paradox)**
One disagreement is about the boundary between the *pipe-and-filter* style and the older *batch-sequential* style. The literature insists that true pipe-and-filter requires *incremental processing* (data flows continuously). In contrast, a batch-sequential system requires a stage to process *all* its input completely before writing any output. 
However, in practice, many developers implement "pipelines" using filters like `sort`. The paradox is that it is mathematically impossible to sort a stream incrementally; a `sort` filter must consume the entire stream before it can output the first element, because the last input element might be the smallest. The literature disagrees on whether a non-incremental filter only creates a "degenerate" pipeline or turns the system into a batch-sequential architecture that loses all concurrent performance gains.

**2. Platonic vs. Embodied Styles (The Shared State Debate)**
Textbooks present the *Platonic* (idealized) form of the pipe-and-filter style: filters must *never* share state or rely on external databases, and they must only communicate via pipes. However, practitioners note that in real systems, *embodied* styles (the style as it is implemented in actual code) often violate these constraints. For example, it is common to see a hybrid architecture where filters interact via pipes, but also query a shared repository (a database) to enrich the data stream. Academics argue that this "violates a basic tenet of the approach". Pragmatists argue that it is a necessary heterogeneous adaptation, even though it removes the style's guarantees of filter independence and simple mathematical predictability.

**3. Tackling the Error Handling Liability**
The literature disagrees on how to make up for the inherent lack of error handling in pipelines. Traditional pattern catalogs suggest passing "special marker values" down the pipeline to resynchronize filters after a failure, or relying on a single error channel (like `stderr`). However, newer architectural methods propose changing the style's topology. Lattanze suggests introducing *broadcasting filters*: filters with event-casting mechanisms (like observer-observable patterns) that asynchronously broadcast errors to an external monitor {% cite Lattanze2008 %}. This change turns a pure data-flow architecture into a hybrid of event-driven and data-flow styles, to meet enterprise reliability requirements.

# Pipes and Filters Quiz and Flashcards
{: #pipes-and-filters-review-and-practice }

Use these flashcards and quiz questions to practice identifying true pipe-and-filter constraints, comparing execution models, and evaluating the style's effects on modifiability, throughput, latency, testability, and error handling.

{% include flashcards.html id="architectural_style_pipes_filters" %}

{% include quiz.html id="architectural_style_pipes_filters" %}
