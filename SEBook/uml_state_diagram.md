---
title: "UML State Machine Diagrams"
layout: sebook
static_uml: true
---

{% include narration.html topic="uml_state_diagram" %}

<div class="uml-class-diagram-container" data-uml-type="state" data-uml-spec='@startuml
layout compact
[*] --> Created
Created --> Paid : payment_received
Paid --> Shipped : item_dispatched
Shipped --> Delivered : delivery_confirmed
Created --> Cancelled : customer_cancels, payment_timeout
Paid --> Refunded : return_initiated
Delivered --> [*]
Cancelled --> [*]
Refunded --> [*]
callout left of edge 1 start : Initial pseudostate: execution starts here and moves on
callout right of text "Created" : State: waiting, doing work, or meeting a condition
callout right of text "payment_received" : Trigger: an event that may fire this transition
callout right of edge 4 end : Transition: the move to the target state
callout right of edge 7 end : Final state: this region has completed
@enduml'></div>

# UML State Machine Diagrams

## 🎯 Learning Objectives
*By the end of this chapter, you will be able to:*
1. **Identify** the core components of a UML State Machine diagram (states, transitions, events, guards, and effects).
2. **Translate** a behavioral description of a system into a syntactically correct UML state machine diagram.
3. **Evaluate** when to use state machines versus other behavioral diagrams (like sequence or activity diagrams) in the software design process.

---

## 🧠 Activating Prior Knowledge
Before we dive into the formal UML syntax, let's connect this to something you already know. Think about a standard vending machine. You can't just press the "Dispense" button and expect a snack if you haven't inserted money first. The machine is always in one of several *conditions*: "Waiting for Money", "Waiting for Selection", or "Dispensing". 

In software engineering, we call these conditions **States**. The rules that dictate how the machine moves from one condition to another are called **Transitions**. If you have ever written a `switch` statement or a complex `if-else` block to manage what an application should do based on its current status, you have informally programmed a state machine.

---

## 1. Introduction: Why State Machines?

Software objects rarely react to the exact same input in the exact same way every time. Their response depends on their current context or *state*. 

UML State Machine diagrams provide a visual, rigorous way to model this lifecycle. They are particularly useful for:
* Embedded systems and hardware controllers.
* UI components (e.g., a button that toggles between 'Play' and 'Pause').
* Game entities and AI behaviors.
* Complex business objects (e.g., an Order that moves from *Pending* -> *Paid* -> *Shipped*).

We first break the state machine down into its smallest parts and then look at a complete system.

---

## 2. The Core Elements

### 2.1 States
A **State** represents a condition or situation during the life of an object during which it satisfies some condition, performs some activity, or waits for some event.
* **Initial pseudostate** <span class="uml-sym" data-diagram="state" data-sym="[*]"></span>: Where execution of this region starts. The machine does not stay here. Drawn as a solid black circle.
* **Regular State** <span class="uml-sym" data-diagram="state" data-sym="regular"></span>: Represented by a rectangle with rounded corners.
* **Final State** <span class="uml-sym" data-diagram="state" data-sym="final"></span>: Completion of the enclosing region, represented by a solid black circle surrounded by a hollow circle (a bullseye). When all top-level regions complete, the state-machine behavior completes; this does not itself destroy the context object.

### 2.2 Transitions
A **Transition** is a directed relationship between two states. It signifies that an object in the first state will enter the second state when a specified event occurs and specified conditions are satisfied. 

Transitions are labeled using the following syntax:
`Event [Guard] / Effect`

* **Event:** The trigger that causes the transition (e.g., `buttonPressed`).
* **Guard:** A boolean condition that *must* be true for the transition to occur (e.g., `[powerLevel > 10]`).
* **Effect:** An action or behavior that executes during the transition (e.g., `/ turnOnLED()`).

<div class="uml-class-diagram-container" data-uml-type="state" data-uml-spec='@startuml
[*] --> Locked
Locked --> Unlocked : badgeRead [authorized] / releaseLock()
Unlocked --> [*] : sessionEnded
callout left of edge 1 start : Initial pseudostate: execution starts here and moves on
callout left of text "badgeRead" : Trigger: an event that may fire this transition
callout right of text "[authorized]" : Guard: must be true when the event is handled
callout left of text "releaseLock()" : Effect: behavior run when the transition fires
callout right of edge 3 end : Final state: this region has completed
@enduml'></div>

### 2.3 Internal Activities

States can have **internal activities** that execute at specific points during the state's lifetime. These are written inside the state rectangle:

- **`entry /`**: An action that executes every time the state is entered.
- **`exit /`**: An action that executes every time the state is exited.
- **`do /`**: An activity that starts after entry, can complete while the state remains active, and is aborted if still running when the state exits.

<div class="uml-class-diagram-container" data-uml-type="state" data-uml-spec='@startuml
[*] --> Idle
Idle --> Processing : requestReceived / logRequest()
Processing --> Idle : complete
Processing --> [*] : fatalError / shutDown()
state Idle {
  entry / clearBuffers()
  do / waitForRequest()
  exit / logTransition()
}
state Processing {
  entry / startTimer()
  do / processData()
  exit / stopTimer()
}
callout left of text "entry / clearBuffers()" : Entry: runs whenever the state is entered
callout right of text "do / processData()" : Do: ongoing activity; aborted if the state is exited
callout right of text "exit / stopTimer()" : Exit: runs whenever the state is exited
@enduml'></div>

Internal activities are particularly useful for modeling embedded systems, UI components, and any object that needs to perform setup/teardown when entering or leaving a state.

> **Quick Check:** What is the difference between an `entry/` action and an effect on a transition (the `/ action` part of `Event [Guard] / Effect`)? Think about *when* each executes. The entry action runs every time the state is entered regardless of which transition was taken, while the transition effect runs only during that specific transition.

### 2.4 Composite States (Advanced)

A **composite state** is a state that contains a nested state machine inside it. Hierarchical (composite) states originate in Harel's statecharts {% cite Harel1987 %} and were already present in UML 1.x; UML 2 formalized and extended their semantics to avoid the "spaghetti" (a tangle of crossing transitions) of a flat state machine with dozens of transitions. When an object is in a composite state, it is simultaneously in *exactly one* of the nested substates.

**Example:** A downloadable video has a high-level `Active` state that contains substates `Buffering`, `Playing`, and `Paused`. From any substate, a `stop()` event exits the entire composite state.

This avoids drawing a separate `stop` transition from every substate. One transition at the composite level covers all of them. *The Unified Modeling Language Reference Manual* describes composite states as the primary tool for managing state-machine complexity {% cite Rumbaugh2004 %}.

### 2.5 Choice Pseudostate (Advanced)

A **choice pseudostate** (drawn as a small diamond, `<>`) is a branch point where the next state depends on a runtime condition evaluated *inside the transition*. Use it when a single event could lead to several outcomes and the decision belongs on the transition rather than in the state itself.

**Compare to guards:** A guard is evaluated *before* the transition fires; a choice pseudostate is evaluated *during* the transition, after some computation has happened. In most introductory models, guards are sufficient. Use the choice pseudostate only when the branching logic is non-trivial.

---

## 3. Case Study: Modeling an Advanced Exosuit

To see how these pieces fit together, let's model the core power and combat systems of an advanced, reactive robotic exosuit (like something you might see flying around in a superhero movie). 

When the suit is powered on, it enters an *Idle* state. If its sensors detect a threat, it shifts into *Combat Mode*, deploying repulsors. However, if the suit's arc reactor drops below 5% power during combat, it must immediately override all systems and enter *Emergency Power* mode to preserve life support.

<div class="uml-class-diagram-container" data-uml-type="state" data-uml-spec='@startuml
[*] --> Idle
Idle --> CombatMode : threatDetected [sysCheckOK] / deployUI()
CombatMode --> Idle : threatNeutralized / retractWeapons()
CombatMode --> EmergencyPower : when(powerLevel &lt; 5%) / rerouteToLifeSupport()
EmergencyPower --> [*] : manualOverride()
callout left of text "[sysCheckOK]" : Guard: must be true when the event is handled
callout right of text "when(powerLevel &lt; 5%)" : Change event: fires when the condition becomes true
callout left of text "deployUI()" : Effect: behavior run when the transition fires
@enduml'></div>

### Deconstructing the Model

1. **The Initial Transition:** The initial transition starts at the solid circle and enters `Idle`; no trigger is written on this transition.
2. **Moving to Combat:** To move from `Idle` to `CombatMode`, the `threatDetected` event must occur. Notice the guard `[sysCheckOK]`; the suit will only enter combat if internal systems pass their checks. As the transition happens, the effect `/ deployUI()` occurs.
3. **Cyclic Behavior:** The system can transition back to `Idle` when the `threatNeutralized` event occurs, triggering the `/ retractWeapons()` effect.
4. **Critical Transitions:** The transition to `EmergencyPower` uses the change event `when(powerLevel < 5%)`, which occurs when that condition becomes true while `CombatMode` is active. A guard alone would be tested only when its transition is triggered; it would not watch for a later change in power level {% cite OMG2017UML %}. Once in this state, the only way out is a `manualOverride()`, leading to the Final State (system shutdown).

---

## Real-World Examples

The exosuit above introduces the syntax. Now let's see state machines applied to three modern systems. Each example highlights a different aspect of state machine design.

---

### Example 1: Spotify (Music Player States) {#example-1-spotify--music-player-states}

**Scenario:** A track player has distinct states that determine how it responds to the same button press. Pressing play (`playButton`) does nothing when you are *already* playing, but it causes a transition back to `Playing` when the player is `Paused`. This context-dependence is exactly what state machines model.

<div class="uml-class-diagram-container" data-uml-type="state" data-uml-spec='@startuml
layout square
[*] --> Idle
Idle --> Buffering : playTrack(trackId)
Buffering --> Playing : bufferReady
Buffering --> Idle : loadError / showErrorMessage()
Playing --> Paused : pauseButton
Paused --> Playing : playButton
Playing --> Buffering : skipTrack(nextId) / clearBuffer()
Playing --> Idle : stopButton
callout right of text "pauseButton" : Trigger: an event that may fire this transition
callout left of text "Playing" : State: waiting, doing work, or meeting a condition
callout left of text "loadError / showErrorMessage()" : Transition label: event, then the effect after /
@enduml'></div>

**Reading the diagram:**

1. **`Buffering` as a transitional state:** When a track is requested, the player cannot play immediately, because it must buffer first. The `bufferReady` event arrives once enough data has loaded and triggers the transition to `Playing`; until it (or `loadError`) arrives, the player stays in `Buffering`.
2. **Error handling via effect:** If loading fails, `loadError` fires and the effect `/ showErrorMessage()` executes before returning to `Idle`. One transition models both the return to `Idle` and the error message for the user.
3. **`skipTrack` resets the buffer:** Skipping while playing triggers `/ clearBuffer()` as a transition effect, moving back to `Buffering` for the new track. Making side effects explicit in the diagram (rather than hiding them in code comments) is a key UML best practice.
4. **No final state:** A music player runs indefinitely, so this object's lifecycle has no end. Omitting the final state is the correct choice here, not an oversight.

---

### Example 2: GitHub (Pull Request Lifecycle) {#example-2-github--pull-request-lifecycle}

**Scenario:** A pull request (PR) moves through a well-defined set of states from creation to merge or closure. Guards prevent premature merging, because merging broken code has real consequences in a real system.

<div class="uml-class-diagram-container" data-uml-type="state" data-uml-spec='@startuml
[*] --> Open
Open --> ChangesRequested : reviewSubmitted [hasRejection]
ChangesRequested --> Open : pushNewCommit
Open --> Approved : reviewSubmitted [allApproved] / notifyAuthor()
Approved --> Merged : mergePR [ciPassed] / closeHeadBranch()
Open --> Closed : closePR()
ChangesRequested --> Closed : closePR()
Merged --> [*]
Closed --> [*]
callout right of text "[ciPassed]" : Guard: must be true when mergePR is handled
callout left of text "reviewSubmitted" : Trigger: an event that may fire this transition
callout right of text "closeHeadBranch()" : Effect: behavior run when the transition fires
callout right of edge 8 end : Final state: this region has completed
@enduml'></div>

**Reading the diagram:**

1. **Guards on the same event:** Both `Open → ChangesRequested` and `Open → Approved` are triggered by `reviewSubmitted`. The guards `[hasRejection]` and `[allApproved]` select which transition fires. The same event can lead to different states; the guard decides which one.
2. **Cyclic path (ChangesRequested → Open):** After a reviewer requests changes, the author pushes new commits, sending the PR back to `Open`. State machines can loop. Objects do not always progress linearly.
3. **Guard on merge (`[ciPassed]`):** When `mergePR` occurs, this guard must be true for the transition to `Merged`. Passing the continuous integration (CI) checks alone does not trigger the transition.
4. **Two final states:** Both `Merged` and `Closed` are terminal states. Every PR ends one of these two ways. Multiple final states are valid and common in business process models.

---

### Example 3: Food Delivery (Order Lifecycle) {#example-3-food-delivery--order-lifecycle}

**Scenario:** Once placed, an order moves through a sequence of states from the restaurant's kitchen to the customer's door. Unlike the PR lifecycle, this flow is mostly linear. The diagram below shows the simplest case, in which the only cancellation path fires when the restaurant declines a freshly placed order. (A production system would also model customer-initiated cancellation from `Confirmed` and `Preparing`; we omit those arrows here to keep the happy path, the normal flow in which everything succeeds, readable.)

<div class="uml-class-diagram-container" data-uml-type="state" data-uml-spec='@startuml
[*] --> Placed
Placed --> Confirmed : restaurantAccepts()
Placed --> Cancelled : restaurantDeclines() / refundPayment()
Confirmed --> Preparing : kitchenStart()
Preparing --> ReadyForPickup : foodReady()
ReadyForPickup --> InTransit : driverPickedUp()
InTransit --> Delivered : driverArrived() / notifyCustomer()
Delivered --> [*]
Cancelled --> [*]
callout right of text "refundPayment()" : Effect: behavior run when the transition fires
callout left of text "restaurantAccepts()" : Trigger: an event that may fire this transition
callout left of text "InTransit" : State: waiting, doing work, or meeting a condition
callout right of edge 8 end : Final state: this region has completed
@enduml'></div>

**Reading the diagram:**

1. **Early exit with effect:** `Placed → Cancelled` fires if the restaurant declines, triggering `/ refundPayment()`. The effect makes the business rule explicit: every cancellation must trigger a refund.
2. **The happy path is visually obvious:** `Placed → Confirmed → Preparing → ReadyForPickup → InTransit → Delivered` flows in a clear left-to-right, top-to-bottom reading. A new engineer on the team can understand the order lifecycle in 30 seconds.
3. **Effect on delivery (`/ notifyCustomer()`):** The customer gets a push notification the moment the driver marks the order delivered. Transition effects tie business actions to the precise moment a state change occurs.
4. **Two terminal states:** `Delivered` and `Cancelled` both lead to `[*]`. An order always ends. Unlike a server or a music player, a delivery order has no indefinitely running lifecycle.

---

## ⚠ Common Mistakes in State Machines

| # | Mistake | Fix |
|---|---|---|
| 1 | **Confusing event and guard**: writing `powerLow` as a state or as a guard instead of as an event trigger | An *event* is something that happens externally (`powerLow()` was received); a *guard* is a condition evaluated when the event fires (`[battery < 5%]`). The label syntax is `Event [Guard] / Effect`, in that order. |
| 2 | **No initial state**: forgetting the solid black circle and entry transition | For these simple machines, show the default starting point. UML permits at most one initial pseudostate per region; regions entered through other explicit paths need not have one. |
| 3 | **Dangling states**: states that cannot be reached or cannot be left | Trace every state: is there a path from the initial transition to it? Is there a way out (or is it a final state)? Both directions must be answered. |
| 4 | **Overlapping guards**: two transitions on the same event with guards that can be simultaneously true | Guards on the same event must be mutually exclusive (e.g., `[x > 0]` and `[x <= 0]`). Otherwise the machine is non-deterministic. |
| 5 | **Using a state machine for something that is not stateful**: modeling a sequence of steps with no branching based on past events | If the object reacts the same way to the same input regardless of history, it does not need a state machine. Use an activity or sequence diagram instead. |

## 🛠️ Retrieval Practice

To help these concepts move from working memory into long-term memory, answer these questions without looking back at the text:

1. What is the difference between an **Event** and a **Guard** on a transition line?
2. In our exosuit example, what would happen if `threatDetected` occurs, but the guard `[sysCheckOK]` evaluates to `false`? What state does the system remain in?
3. *Challenge:* Sketch a simple state machine on a piece of paper for a standard turnstile (which can be either *Locked* or *Unlocked*, responding to the events *insertCoin* and *push*). 

*Self-Correction Check:* If you struggled with question 2, revisit Section 2.2 to review how Guards decide whether a transition fires.

## Practice

Test your knowledge with these exercises, and answer each one from memory before you look back at the chapter.

{% include flashcards.html id="uml_state_diagram_examples" %}

{% include quiz.html id="uml_state_diagram_examples" %}

*Pedagogical Tip: If you find these questions hard, that is a good sign. Recalling an answer with effort is what makes your understanding last. Come back to them tomorrow, because [spacing out practice and mixing topics](/blog/evidence-based-study-tips-for-college-students/) helps you remember more.*
