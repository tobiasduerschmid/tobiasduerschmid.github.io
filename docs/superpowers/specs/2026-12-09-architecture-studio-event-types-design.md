# Architecture Studio: event types as a lattice

Date: 2026-12-09. Status: proposed, waiting for approval.

## Intent

A component's rules react to *where* a message arrives (its input port), to the component's state, and to the
request class the workload stamped on the whole request. Nothing about an individual message survives the hop to the
next component. "20 % of uploads are large" or "2 % of payments fail" can only be drawn again, independently, at
every component. That loses the dependencies that make such details matter:

- a large upload is slow at *every* stage, so stage times are correlated and the end-to-end tail is longer than
  independent draws suggest;
- a failed payment must send the checkout down its failure path every time, not with an independent probability;
- a large message also takes longer on the network.

This change lets a message carry its **event type**, and lets event types form a **generalization hierarchy** in which
a type may have several parents. One component can send a specific type (`TimedOut`). Another can check a more general
one (`Failed`). Workloads and outcomes still produce types with probabilities, so the model stays probabilistic, while
the type travels with the message and keeps the detail. A design that declares no hierarchy behaves exactly as today.

For students this connects the Studio to ideas they meet elsewhere: an exception handler that catches a superclass
(`except OSError`, `catch (IOException e)`), UML signals that specialize other signals, using a more specific type
where a general one is expected, and the diamond problem of multiple inheritance.

## Decisions made in conversation

1. Kinds belong to event types, not to independent message properties and not to the request class (user, choice
   between the three).
2. Kinds are hierarchical: a more specific type set in one component can be checked at a more general level in another
   (user).
3. Event types form a lattice-like structure, not an enum (user).

## Approaches considered

| Approach | Why not |
| --- | --- |
| Flat kinds per event type (an enum; the first kind is the default) | A rule cannot check "any failure" across `TimedOut` and `Invalid`, and two aspects of one message need combined kinds. Superseded by decision 2. |
| Independent message properties (`size`, `status`), inherited by every descendant | A second concept beside event types, and implicit inheritance surprises: a small acknowledgement inherits "large" and its payload size unless every outcome resets it. |
| Let outcomes rewrite the request class | Publish–subscribe audiences and milestone filters read the class, so labelling a message `error` would also change who receives it. |
| A hierarchy of kinds inside each event type, ports keeping flat types | The hierarchy would exist twice (types for ports, kinds for messages), and a `TimedOut` output still could not feed a `Failed` input. |
| **Chosen: event types themselves form the hierarchy** | A kind *is* a more specific event type. Ports declare the most general type they carry, messages carry their most specific type, and rules, connections, workloads and measures all read the same order. |

## Concepts

- **Event type.** As today, the name a port carries (`Upload`, `Reply`). Every name used by a port, a connector role,
  a declaration or a parent is an event type.
- **Parent.** A direct generalization: `TimedOut` is a `Failed`, `LargeFailure` is a `Large` and a `Failed`. A type may
  have several parents. Cycles are not allowed. A type without parents is a root.
- **Order.** `t ≤ u` ("`t` is a `u`") when `t = u` or a parent of `t` is a `u`.
- **Can occur together.** Types `a` and `b` can occur together when some type `t` has `t ≤ a` and `t ≤ b` (their meet
  is not empty).
- **Join.** The join of a set of types is the one most specific type that every member is: the unique minimal element
  among their common ancestors. It may not exist.
- **A message's type.** The most specific event type the message was created as. It is always `≤` the type of the port
  it travels on.

The declared order is a partial order. The Studio uses three lattice operations on it: *is a*, *can occur together*
(meet not empty) and *join*. It does not require the order to be a complete lattice and never adds types the student
did not declare. Where a join is not unique the Studio falls back as stated below; where only a meet would decide a
rule choice, it asks the student for a rule.

`Event` stays an ordinary name; the starter type uses it. There is no named top type. The monitoring types `Ping`,
`Echo` and `Heartbeat` take no part in the hierarchy.

## Model

All new fields are optional, omitted when unused, and never written for a design that does not use them.

| Field | Meaning |
| --- | --- |
| `eventTypes?: { id: string; parents: string[] }[]` (top level) | Declarations. A type needs one only to have parents, or to exist before a port uses it. The array order is the printing order. At most 128 declarations and 8 parents each. |
| `eventSizes` (unchanged shape) | Keys may now be any event type. A type without its own size takes its parents' resolved size. |
| `Handler.event?: string` | The rule handles only messages whose type is this type or a subtype. Omitted: any message the input accepts. |
| `Outcome.emitAs?: Record<string, string>` | For an output listed in `emit`, the type this outcome sends on it. |
| `Workload.mix?: { event: string; share: number }[]` | The types of arriving messages. The shares are fractions that sum to 1. Omitted: the target port's type. |
| `Workload.completionEvent?: string` | Only an emission of this type, or a subtype, at the completion output completes a request. |
| `WorkloadObservation.event?: string` | The same filter for an output milestone. |

## Semantics

### Compatibility follows the order

| Check | Rule (was: equal types) |
| --- | --- |
| Connection | output type `≤` input type |
| Named connector attachment | member output `≤` input-direction role; output-direction role `≤` member input |
| Connector type phase | input role `≤` output role |
| Assembly boundary | public input `≤` the inner input it binds; inner output `≤` the public output |
| Change component type | allowed when every connection stays valid under these rules |
| Monitoring ports (`Ping`, `Echo`, `Heartbeat`) | exact names, unchanged |

Every place that compares event types uses one shared, direction-aware test: the validators, drag-to-connect markers,
port and element choosers, reconnect, attachment endpoint lists, *Create connected element* candidates, change type,
catalog connectors (`carries`), and Suggest in the text editor. With no hierarchy the test is equality, and refusal
messages keep today's wording.

### A message's type

1. **Arrival.** With two or more `mix` entries, one draw per arrival on the replication stream
   `workload-mix:<workload id>`, so no other draw moves. One entry gives that type. No `mix` gives the target port's
   type.
2. **Emission** on output `o`, while handling a message of type `k`: `emitAs[o]` when set; otherwise `k` when
   `k ≤ type(o)`, because the message moves on unchanged; otherwise `type(o)`, a new message of the port's type.
3. **Timer** delivery to local input `i`: `k` when `k ≤ type(i)`, otherwise `type(i)`.
4. **Join connector.** The continuation's type is the join of the branches' types when it exists, otherwise the
   type of the role that delivers it. The engine already delivers the last branch's message, so it must also keep
   the types of the earlier branches.
5. **Every other move keeps the type.** This covers connections, dispatch and routing, buffers, publish–subscribe,
   broadcast, competing consumers and the network. Call–return requests and replies also keep it: a reply's type is
   set by the callee's outcome.
6. Pings, echoes and heartbeats carry their port's type.

### Rule choice

For a message of type `k` at input `i` of a component in state `s`, for a request of class `c`:

1. **Candidates.** The rules for `i` that match on all three guards:
   - state guard absent or `s`;
   - request class guard absent or `c`;
   - event guard absent or a type that `k` is.
2. If any candidate has a state guard, keep only those that do.
3. Keep the most specific event guards. Drop a candidate when another candidate's event guard is a proper subtype of
   its own. A rule without an event guard is less specific than any rule with one.
4. If any remaining candidate has a request class guard, keep only those that do.
5. Take the first in authoring order.

Without event guards, this is exactly today's order: state, then request class, then authoring order.

Step 3 can leave two different event guards, for example a `LargeFailure` matched by a rule for `Large` and a rule for
`Failed`. Validation forbids that for every type that can reach the input (see below), so a run never depends on step
5 to break such a tie.

### Network size

A transfer carries the resolved size of the message's type:

1. the type's own size;
2. otherwise the resolved size of its parents;
3. otherwise the default size.

If two parents resolve to different sizes, the type must state its own. Route choice and serialization are unchanged.

### Measures

- **Completion.** With `completionEvent`, an emission at the completion output completes a request only when its type
  is a `completionEvent`. A request that never completes is lost as today. The result also counts, by type, the requests
  that ended after emitting only excluded types at the completion output (`excludedCompletions`).
- **Milestones.** With `event`, only emissions of that type are observed.
- **Assertions** count every emission, as today.

## Validation

**Edit-blocking**, like every structural rule today. The Studio refuses an edit that breaks one of these:

- **Declarations:** valid and unique ids, known parents, no cycles, the limits above, and no monitoring types.
- **Rule guards:** `Handler.event` is a known type that can occur together with the input's type. Guards are unique by
  (input, state, event, request class).
- **Sends:** each `emitAs` key is listed in `emit`, and each value is `≤` that output's type.
- **Mix:** types are `≤` the target's type and distinct, shares are positive and sum to 1, and there are at most 16
  entries.
- **Filters:** `completionEvent` and an observation's `event` can occur together with the output's type.
- **Compatibility:** every check in the table above.

**Run-blocking** (`forRun`). These show in Problems and on the design path, under Component types, or under Deployment
for sizes:

- **Coverage.** This applies to the same inputs as today's missing-handler check: those a connection, connector or
  workload delivers to. Every type that can reach such an input must have a rule that matches it. With no hierarchy,
  this is exactly today's check.
- **Ambiguity.** At each input, step 3 of rule choice must leave one event guard for every combination of:
  - a type that can reach it;
  - a state the component can be in;
  - a request class its rules name, or any other class.

  The message names the type and both rules, and suggests adding a rule for that type.
- **Sizes.** A type whose parents resolve to different sizes must state its own.

"Can reach" comes from a sound data-flow analysis over the elaborated design:

- **Sources.** Types start at workload targets: the mix, or the target port's type.
- **Flow.** They flow through rules. Rule 2 of *A message's type* applies to every outcome with positive probability,
  ignoring state and class guards. They also flow through timers, connections and connectors.
- **Joins** contribute the join of every combination of the branches' possible types, falling back to the role type.
- **Termination.** The analysis repeats until nothing changes. The sets are finite, so it terminates.

With no hierarchy, every input's set is its own type.

## Results

| Field | Content |
| --- | --- |
| `SimulatedWorkload.byEvent` | Present when a workload's mix has two or more types. One row per arriving type, in mix order: arrivals, completed, lost, pending, eligible, on time (with the workload's interval rules), and latency (mean, p95 from 20 completions, worst). |
| `SimulatedWorkload.excludedCompletions` | See *Measures*. |
| `SimulatedObservation.event`, `ExactHandler.event` | Echo the filter or guard. |
| `ExecutionMessage.sentAs` | The message's type, when it differs from its port's type. |

**Screen.**

- The outcome card shows a compact *By event type* table when `byEvent` exists, and a line for excluded completions.
- *All measurements* has the full tables.
- An execution sequence arrow is labelled with the message's type.
- Trace details name the type when it differs from the port's: "Event emitted as TimedOut", "Network hop: TimedOut,
  200 bytes …". The rejection text names the type when the input has event guards. For a design without a hierarchy,
  every string is unchanged.

**Finding.** A workload can meet its target overall while one of its arriving types misses it. That workload gets a
risk naming the type: "LargeUpload requests miss the 1,200 ms deadline: 62 % on time, while the workload meets its
target overall."

**Definitions.** The kernel's `state` axiom states the new rule order. A new `event-order` axiom defines *is a*, the
join, and how a message gets its type.

## Editing

### Components view

- **Which types appear.** Event types that are declared, or that have a declared child, appear as cards with the
  stereotype «signal».
  - Each card shows a payload line: its own size, or "inherits 2,000 B from Upload".
  - A generalization is a solid line with a hollow triangle at the parent.
  - Types that only ports use and that have no children do not appear, so existing designs look unchanged.
- **Adding a type.** The Elements box adds **Event type** after *Component type*. It declares a type with the next
  free name, selects it, and puts focus in its *Event type ID*.
- **Layout.** Parents above children, layered by depth, in a band of their own. The project's diagram rules apply:
  - straight edges;
  - no crossings where the order allows it;
  - no line through an unrelated card.
- **Properties of an event type:**
  - *Event type ID* renames the type everywhere: ports, connector roles, sizes, parents, rules, sends, mixes and
    filters.
  - *Is a* shows the parents as chips with **Remove**. **Add parent** lists the types that would not create a cycle.
  - *Payload size* is the type's own size, or the inherited value as its description.
  - *Used by* lists ports and rules.
  - **Remove event type** is refused while anything still uses the type, and the refusal names it.
  - Like every element, it has **Code** and *Show as code*.
- The text sheet (*Components as text*) lists `Event` declarations first.

### Rules (Behavior of {type}) and the activity diagram

- **Type choice.** When the input's type has subtypes, or other types that can occur together with it, the sentence
  reads "When *reply : Reply* arrives *and is of type* [any ▾]". The choice applies like the other rule fields, as one
  Undo step.
- **Add rule for a type** adds a rule for the same input:
  - guarded by the first type that has no rule of its own;
  - with a copy of the general rule's outcomes;
  - with focus on its type choice.

  The general rule's sentence then reads "any other".
- **Send type.** A send on an output whose type has subtypes gets "as [default ▾]". The default option says what will
  happen: "as received" when the handled types pass through unchanged, otherwise "as Reply".
- **Activity diagram:**
  - the trigger guard lists `is Failed` beside the state and class clauses;
  - an emission edge reads `Emits as TimedOut`;
  - the state-machine notation reads `emit reply as TimedOut`.
- **Type cards** in Components show the guard in the rule line: `[is Failed] reply → 2 ms → retry`.

### Ports and network settings

- A port's *Event type* offers the known types. Free text still makes a new type, as today.
- The port's payload size edits that type's size, as today, and shows an inherited value.
- The network settings' event size list includes declared types and shows inherited sizes.

### Workloads

- **Stimulus.** When the target's type has subtypes, *Event types of arrivals* lists rows of a type and a share in %.
  - The shares always sum to 100 %, with the spreading rules of outcome shares.
  - Rows are added with **Add type** and removed with **Remove type**.
  - The scenario sentence adds ", 80 % SmallUpload and 20 % LargeUpload".
- **Response.** *Completes at* gains "of type [any ▾]", and each output milestone gains the same choice.

### Text dialect

```text
Library {
  Event Stored Is Reply;
  Event Failed Is Reply;
  Event TimedOut Is Failed;
  Event SmallUpload Is Upload;
  Event LargeUpload Is Upload;
  ComponentType Store {
    Port save Input Upload;
    Port reply Output Reply;
    On save {
      Is LargeUpload;
      Outcome { Probability 0.9; Duration 400 ms; Emit reply As Stored; }
      Outcome { Probability 0.1; Duration 2000 ms; Emit reply As TimedOut; }
    }
    On save {
      Outcome { Probability 0.99; Duration 40 ms; Emit reply As Stored; }
      Outcome { Probability 0.01; Duration 900 ms; Emit reply As TimedOut; }
    }
  }
}
Workloads {
  Workload upload {
    Target gateway.upload; Completion gateway.done Is Stored; Schedule poisson;
    Mix SmallUpload 80 %;
    Mix LargeUpload 20 %;
    Start 0 ms; Interval 200 ms; Until none; Deadline 1200 ms;
    Observe failed At gateway.done Is Failed;
  }
}
Deployment {
  EventSize Upload 2000 B;
  EventSize LargeUpload 5000000 B;
}
```

| Syntax | Meaning |
| --- | --- |
| `Event X;` | Declares a root type. |
| `Event X Is A, B;` | Declares parents. |
| `Is T;` in `On` | A rule guard. |
| `Emit o As T;` | A send of type `T`. |
| `Mix T n %;` (repeated) | One entry of the arrival mix. |
| `Completion e.o Is T;` | A completion filter. |
| `Observe m At e.o Is T` | A milestone filter. |

The keywords split by direction: a test reads *is*, a send reads *as*. Printing is unchanged for designs without these
fields, and Suggest offers the types valid at each position.

### Versions and Compare versions

- Event types are elements of their own: "Event type TimedOut added (is Failed)", "Event type LargeUpload: payload from
  2,000 to 5,000,000 bytes".
- New paths read as words: "Rule 2 for reply: type from any to Failed", "Outcome 1 sends reply as TimedOut".
- Workload changes name "arrival mix" and "completion type".

### Code view and *Write and run*

- **Declaring the hierarchy.** Each language declares the hierarchy with its own subtyping:
  - **Python:** classes with multiple inheritance. Parents follow one global order, so a method resolution order always
    exists.
  - **Java:** interfaces, plus classes to instantiate.
  - **TypeScript and C++:** an equivalent, chosen by the builder.
  - Names follow the existing naming rules, which must also avoid clashes such as Java's and TypeScript's `Error`.
- **Handlers:**
  - A guard is a subtype test: `if isinstance(reply, Failed):`.
  - A send *as* a type constructs that type: `TimedOut.of(request)`.
  - A pass-through send passes the message on.
  - An event type element has its own Code view: its declaration.
- **Python platform.** It draws the mix per arrival on its own stream and sizes each transfer by the resolved type
  size. A join's continuation takes the join of the branches' types, and completion and milestones are filtered by type.
  `Request` and `_Event.of` carry the type.
- **Handler checks.** A check delivers an event of the rule's guard type and compares the sent types. It already
  compares type names, so a wrong type reads "Sent a Reply; the specification sends a TimedOut".
- **Fingerprint and runtime.** The run's fingerprint and the runtime literal include `eventTypes`.
- **Unchanged designs.** Code generated for a design without a hierarchy stays byte-identical. Framework classes may
  grow.

### ThinkMate

- The text grammar carries the new syntax, so the assistant reads and writes it.
- Its generated reference and its *dsl* and *simulation* guides explain:
  - event types and parents;
  - rules by type and sends as a type;
  - mixes and filters;
  - `byEvent`.
- Experiment canonicalization includes an observation's `event`.

### Example

A new example, **Photo uploads · event types**, with numbers for the builder to choose:

- Uploads arrive as 80 % SmallUpload and 20 % LargeUpload, which differ in size.
- A resizer and a store work longer on a LargeUpload.
- The store replies Stored or TimedOut, and a large upload times out more often.
- The gateway retries a Failed once.

Its result shows the *By event type* table, the risk for large uploads, and the excluded completions. Like every
example, it must pass every test that enumerates examples, including the Python run agreement.

### Docs

`docs/architecture-studio.md` gets a new section, *Model kinds of messages with event types*, covering:

- event types and parents;
- rules by type and sends as a type;
- how a message gets its type;
- ambiguity and sizes;
- the example.

It also updates these sections:

- Define component types and Define behavior;
- Define a workload;
- Edit as text;
- Model the network;
- Interpret a result;
- Read a design as code and Write and run;
- Keep versions.

## Constraints

- **Backward compatibility.** Every design that declares no event type and uses none of the new fields keeps
  identical results, random draws, traces, execution samples, text, generated design code, validation and messages.
  Before merging, every existing example's `AnalysisResult` is checked once to be deep-equal to the current engine's.
  Permanent tests pin the properties that guarantee it: an unused declaration changes no result, and a one-entry mix
  draws nothing.
- **Determinism.** The same seed gives the same results.
- **Site rules.** WCAG 2.2 AA, paragraph-size text, presentation in CSS modules, and light, dark and print.
- **No new storage, and no new keyboard shortcuts.**
- **Build.** The engine builds from the `.ts` sources into `analysis.mjs`, and `npm run check:architecture-studio`
  passes.

## Non-goals

- Routing policies that choose by type. Use a component with typed rules and separate outputs instead.
- Explicit types on timers, and assertions filtered by type.
- Data fields on messages, or durations computed from sizes.
- Abstract types, a named top type, or completing the order to a full lattice.
- Request classes in the hierarchy.
- Generalizing the monitoring events.

## Anti-goals

- Any change, visible or numeric, for a design that does not use the hierarchy.
- A rule choice the student cannot explain from what the Studio shows. This is why ambiguity is an error and not a
  silent tie-break.
- Generalization diagrams that cross or cannot be read.
- Having to learn the hierarchy to keep using the Studio as before.

## Left to the builder

- Exact wording of labels, help lines and messages, following the field-hint and terminology rules.
- Details of the hierarchy's layout, within the diagram rules above.
- Module boundaries inside the engine. Suggested: `event-types.ts` for the order, sizes and join, and `event-flow.ts`
  for the reachable-types analysis.
- Per-language idioms in the Code view.
- The example's numbers.

## Verification

- **Unit tests:**
  - order, join, *can occur together*, and resolved sizes;
  - each rule of *A message's type*;
  - rule choice, including the unchanged order without event guards;
  - every validation message;
  - the data-flow analysis, including the no-hierarchy case;
  - the text round trip and version differences;
  - code printing and handler checks;
  - Python run agreement on the new example.
- **Parity:** every existing example is deep-equal to the current engine's result, as described under *Constraints*.
- **Browser:**
  - editing event types, rules, sends, mixes and filters;
  - the result table and the finding;
  - the activity diagram and the hierarchy;
  - the screen, print and dark-mode accessibility audits.

## Calls made after the builder review

These calls settle the builder's questions. They are my calls, made for the user to check.

1. **"Can reach" follows rule choice.**
   - The analysis applies the five steps of rule choice for every state the component can be in, and for every request class that a guard of that input names, plus any other class.
   - A type that a more specific rule always takes therefore does not leak through a general rule.
   - Probabilities still count only as positive or zero.
2. **A reply carries only its own type.**
   - A caller's rule for a matched reply sees the reply's type. It does not see the type of the request it answers.
   - The example has no retry that would need the request's type.
   - Carrying the request's type to the reply is a non-goal of this change.
3. **A parent without a size has no opinion.**
   - Size resolution skips parents that resolve to no size.
   - `LargeFailure Is Large, Failed` takes `Large`'s size when only `Large` has one.
   - Only two parents with different resolved sizes conflict.
4. **Routes use the message's size.**
   - Route choice is today's algorithm, applied to the message's resolved size, so a large message may take another path.
   - Deployment's per-connection estimates and `messageTransit` keep using the port's type.
5. **`excludedCompletions` is keyed by the excluded type emitted at the completion output.**
   - A request counts once, under the type of its first excluded emission, and only if it never completed.
