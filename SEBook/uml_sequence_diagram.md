---
title: "UML Sequence Diagrams"
layout: sebook
uml_code_labs: true
static_uml: true
---

{% include narration.html topic="uml_sequence_diagram" %}

> **Want to practice?** Write code that matches target diagrams in our interactive tutorial: [UML Sequence Diagrams in Python](/SEBook/tools/uml-sequence-diagram-python.html).
{: #interactive-tutorials}

# Unlocking System Behavior with UML Sequence Diagrams

## Introduction: The "Who, What, and When" of Systems

Imagine walking into a coffee shop. You place an order with the barista, the barista sends the ticket to the kitchen, the kitchen makes the coffee, and finally, the barista hands it to you. This entire process is a *sequence of interactions* happening over *time*.

In software engineering, we need a way to visualize these step-by-step interactions between different parts of a system. This is exactly what **Unified Modeling Language (UML) Sequence Diagrams** do. They show us *who* is talking to *whom*, *what* they are saying, and in *what order*.

### Learning Objectives

By the end of this chapter, you will be able to:

1.  Identify the core components of a sequence diagram: Lifelines and Messages.
2.  Differentiate between synchronous, asynchronous, and return messages.
3.  Model conditional logic using **ALT** and **OPT** fragments.
4.  Model repetitive behavior using **LOOP** fragments.

-----

## Part 1: The Basics (Lifelines and Messages) {#part-1-the-basics--lifelines-and-messages}

We start with only the two most basic building blocks: the participants that communicate and the messages they exchange.

### 1\. Lifelines (The "Who")

A lifeline represents an individual participant in the interaction. It is drawn as a box at the top (with the participant's name) and a dashed vertical line extending downwards. Time flows from top to bottom along this dashed line.

### 2\. Messages (The "What")

Messages are the communications between lifelines. They are drawn as horizontal arrows. UML 2 distinguishes three main arrow styles, described in chapter 4 of *UML Distilled* {% cite Fowler2003 %} and in *The Unified Modeling Language Reference Manual* {% cite Rumbaugh2004 %}:

  * **Synchronous Message** <span class="uml-sym" data-diagram="sequence" data-sym="->"></span>: solid line with **filled (triangular) arrowhead**. The sender blocks until the receiver responds, like calling a method and waiting for it to return.
  * **Asynchronous Message** <span class="uml-sym" data-diagram="sequence" data-sym="->>"></span>: solid line with **open (stick) arrowhead**. The sender fires the message and continues immediately, like posting an event to a queue or invoking a callback you don't wait for.
  * **Return Message** <span class="uml-sym" data-diagram="sequence" data-sym="-->"></span>: **dashed** line with open arrowhead. Represents control (and often a value) returning to the original caller. Return arrows are optional in UML 2: include them when the returned value is important, omit them when a synchronous call obviously returns.

> **⚠ Common mistake:** Students often confuse the filled vs. open arrowhead, treating both as synchronous. For a **solid message line**, a filled head means a synchronous call and an open head means an asynchronous message. A dashed reply can also have an open head, so read the line style together with the arrowhead.

The callouts below explain the arrow semantics. A filled circle at the sending end marks a **found message**: its sender is outside the scope of the interaction {% cite OMG2017UML %}.

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
participant client: Client
participant server: LibraryServer
client -> server: findBook()
server --> client: book
client ->> server: reserveBook()
o-> server: availabilityChanged
callout right of edge 1 end : Synchronous call: the sender waits for completion
callout left of edge 2 end : Reply: returns control and any results
callout right of edge 3 end : Asynchronous message: the sender continues at once
callout right of edge 4 start : Found message: its sender is outside this interaction
@enduml'></div>

### Visualizing the Basics: A Simple ATM Login

Let's look at the sequence of a user inserting a card into an ATM.

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
actor customer: Customer
participant atm: ATM
participant bank: BankServer
customer -> atm: insertCard()
activate atm
atm -> bank: verifyCard()
activate bank
bank --> atm: cardValid
deactivate bank
atm --> customer: promptPIN
deactivate atm
callout right of edge 2 end : Synchronous call: the sender waits for completion
callout left of edge 3 end : Reply: returns control and any results
callout right of element actbar:7 : Execution specification: while this behavior runs
callout left of shape line occurrence 1 : Lifeline: one participant; time runs downward
callout top of text "ATM" : Participant type: its class or other type
callout top of text "atm:" : Participant name: which individual this is
@enduml'></div>

**Notice the flow of time:** Message 1 happens first, then 2, 3, and 4. The vertical dimension is strictly used to represent the passage of time.

Edit the code below to update the diagram. Each lab starts in the **Implementation details** view. Before editing, switch to **Design focus** and compare the two views: does abstracting a reply type change who sends it or when it returns? Both views describe the current code and preserve call order and participant identity. A missing type is not evidence that a call returns nothing. The [class-diagram type mapping](/SEBook/uml_class_diagram.html#model-types-and-source-types) explains the shared vocabulary.

The diagram sketches possible calls from source without running the code; edits are not saved. Each language has its own example and edits.

Design labels use a shared pseudocode convention: logical `and`, `or`, and `not`, collection iteration as `for each … in …`, and recognized assignments as `:=`. Loop conditions and updates retain their order; a do-while loop explicitly runs before testing. Equality variants and bitwise operators remain when changing them would require more semantic information. UML permits different expression languages; these labels are not executable Object Constraint Language (OCL) {% cite OMG2017UML %}. A guard states a Boolean condition, not an action to perform: source conditions with side effects need further design work.

{% include uml-code-lab.html example="message_order" %}

> **Stop and Think:** If the ATM sent an alert to your phone about a login attempt but didn't wait for you to reply before proceeding, what type of message arrow would represent that alert? *(Think about your answer before reading on.)*

<details>
<summary><i>Reveal Answer</i></summary>
An asynchronous message, represented by an open/stick arrowhead, because the ATM does not wait for a response.
</details>

-----

## Part 1.5: Activation Bars and Object Naming

Now that you understand the basic elements, let's add two important details that appear in real-world sequence diagrams.

### Activation Bars (Execution Specifications)

An **activation bar** (also called an execution specification) is a thin rectangle drawn on a lifeline. It represents the period during which a participant is **actively performing an action or behavior** (for example, executing a method). Activation bars can be nested across software lifelines and within a single lifeline (e.g., when an object calls one of its own methods). Human actors are usually shown as initiators or recipients, not as executing software behavior, so they normally do not need activation bars.

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
actor passenger: Passenger
participant station: Station
participant train: Train
passenger -> station: requestStop()
activate station
station -> train: addStop()
activate train
train --> station: stopScheduled
deactivate train
station --> passenger: confirmation
deactivate station
train -> train: openDoors()
activate train
deactivate train
passenger -> station: requestClose()
activate station
station -> train: closeDoors()
activate train
train --> station: doorsClosed
deactivate train
station --> passenger: confirmation
deactivate station
callout right of element actbar:7 : Execution specification: while this behavior runs
callout right of text "openDoors()" : Self-call: a message to the same participant
@enduml'></div>

The blue bars show when each object is actively processing. Notice how the `Station` is active from when it receives `requestStop()` until it sends the confirmation, and how the `Train` has separate execution bars for `addStop()`, `openDoors()`, and `closeDoors()`.

{% include uml-code-lab.html example="self_calls" %}

### Object Naming Convention

Lifelines in sequence diagrams represent specific **object instances**, not classes. The standard naming convention is:

`objectName : ClassName`

- If the specific object name matters: <span class="uml-sym" data-diagram="sequence" data-sym="head-named" data-label="myCart : ShoppingCart"></span>
- If only the class matters: <span class="uml-sym" data-diagram="sequence" data-sym="head-anon" data-label=": ShoppingCart"></span> (anonymous instance)
- Multiple instances of the same class get distinct names: <span class="uml-sym" data-diagram="sequence" data-sym="head-multi" data-label="server[i] : Server"></span>

This is different from class diagrams, which show classes in general. Sequence diagrams show **one particular scenario** of interactions between concrete instances. Returning an existing object by reference does not create another instance: a later call still belongs to that object's lifeline. When the code lab's analyzer cannot establish which object a call returns, it keeps the receiver symbolic instead of choosing an existing instance by type alone.

{% include uml-code-lab.html example="message_receivers" %}

### Consistency with Class Diagrams

When you draw both a class diagram and a sequence diagram for the same system, they must be **consistent**:
- Every message arrow in the sequence diagram must correspond to a method defined in the receiving object's class (or a superclass).
- The method names, parameter types, and return types must match between the two diagrams.

---

## Part 2: Adding Logic with Combined Fragments {#part-2-adding-logic--combined-fragments}

Real-world systems rarely follow a single, straight path. Things go wrong, conditions change, and actions repeat. UML uses **Combined Fragments** to enclose portions of the sequence diagram and apply logic to them.

Fragments are drawn as large boxes surrounding the relevant messages, with a tag in the top-left corner declaring the type of logic, such as <span class="uml-sym" data-diagram="sequence" data-sym="frag-opt"></span>, <span class="uml-sym" data-diagram="sequence" data-sym="frag-alt"></span>, <span class="uml-sym" data-diagram="sequence" data-sym="frag-loop"></span>, or <span class="uml-sym" data-diagram="sequence" data-sym="frag-ref"></span>.

Common fragment syntax in sequence diagrams:

- Optional behavior: <span class="uml-sym" data-diagram="sequence" data-sym="frag-opt"></span>
- Alternatives with guarded branches: <span class="uml-sym" data-diagram="sequence" data-sym="frag-alt"></span>
- Repetition: <span class="uml-sym" data-diagram="sequence" data-sym="frag-loop"></span>
- Parallel branches: <span class="uml-sym" data-diagram="sequence" data-sym="frag-par"></span>
- Early exit: <span class="uml-sym" data-diagram="sequence" data-sym="frag-break"></span>
- Critical region: <span class="uml-sym" data-diagram="sequence" data-sym="frag-critical"></span>
- Interaction reference: <span class="uml-sym" data-diagram="sequence" data-sym="frag-ref"></span>

### 1\. The OPT Fragment (Optional Behavior) <span class="uml-sym" data-diagram="sequence" data-sym="frag-opt"></span>

The `opt` fragment is equivalent to an `if` statement without an `else`. The messages inside the box only occur *if* a specific condition (called a guard) is true.

**Scenario:** A customer is buying an item. *If* they have a loyalty account, they receive a discount.

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
participant checkout: CheckoutSystem
participant pricing: PricingEngine
checkout -> pricing: calculateTotal()
activate pricing
pricing --> checkout: subtotal
deactivate pricing
opt [hasLoyaltyAccount == true]
  checkout -> pricing: applyDiscount()
  activate pricing
  pricing --> checkout: discountedTotal
  deactivate pricing
end
callout right of text "OPT" : Opt: runs only when its guard is true
callout left of text "[hasLoyaltyAccount == true]" : Guard: must be true to run this fragment
@enduml'></div>

*Notice the `[hasLoyaltyAccount == true]` text. This is the **guard condition**. If it evaluates to false, the sequence skips the entire box.*

### 2\. The ALT Fragment (Alternative Behaviors) <span class="uml-sym" data-diagram="sequence" data-sym="frag-alt"></span>

The `alt` fragment is equivalent to an `if-else` or `switch` statement. The box is divided by a dashed horizontal line. The sequence executes *at most one* of the divided sections: the one whose guard condition is true.

**Scenario:** Verifying a user's password.

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
participant system: System
participant db: Database
system -> db: checkPassword(user, password)
activate db
db --> system: isCorrect
deactivate db
alt [password is correct]
  system -> db: recordLogin(user)
  activate db
  deactivate db
else [password is incorrect]
  system -> db: recordFailedAttempt(user)
  activate db
  deactivate db
end
callout right of text "ALT" : Alt: at most one guarded branch runs
callout left of text "[password is correct]" : Guard: must be true to choose this branch
@enduml'></div>

{% include uml-code-lab.html example="alternatives" %}

### 3\. The LOOP Fragment (Repetitive Behavior) <span class="uml-sym" data-diagram="sequence" data-sym="frag-loop"></span>

The `loop` fragment represents a `for` or `while` loop. The messages inside the box are repeated as long as the guard condition remains true, or for a specified number of times.

**Scenario:** Pinging a server until it wakes up (maximum 3 times).

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
participant app: App
participant server: Server
loop [up to 3 times]
  app -> server: ping()
  activate server
  server --> app: ack
  deactivate server
end
callout right of text "LOOP" : Loop: repeats while the guard allows
callout left of text "[up to 3 times]" : Loop bound: at most this many times
@enduml'></div>

-----

{% include uml-code-lab.html example="loop_boundary" %}

## Part 3: Putting It All Together (Interleaved Practice)

To understand how these elements work together, look at them in one larger system. Combining several fragment types in one diagram makes you decide which fragment fits each step.

**The Scenario: A Smart Home Alarm System**

1.  The user arms the system.
2.  The system checks all windows.
3.  It loops through every window.
4.  *If* a window is open (ALT), it warns the user. *Else*, it locks the window.
5.  *Optionally* (OPT), if the user has SMS alerts on, it texts them.

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
actor user: User
participant hub: AlarmHub
participant sensor[i]: WindowSensor
participant sms: SmsGateway
user -> hub: armSystem()
activate hub
loop [for each window]
  hub -> sensor[i]: getStatus()
  activate sensor[i]
  sensor[i] --> hub: status
  deactivate sensor[i]
  alt [status == "Open"]
    hub ->> user: warn()
  else [status == "Closed"]
    hub -> sensor[i]: lock()
    activate sensor[i]
    deactivate sensor[i]
  end
end
opt [smsEnabled == true]
  hub -> sms: sendText("Armed")
  activate sms
  deactivate sms
end
deactivate hub
callout left of text "LOOP" : Loop: repeats while the guard allows
callout right of text "ALT" : Alt: at most one guarded branch runs
callout right of text "OPT" : Opt: runs only when its guard is true
@enduml'></div>

-----

## Part 4: Combined Fragment Reference

The three fragments above (opt, alt, loop) are the ones this chapter's examples use, but UML defines additional fragment operators:

| Fragment | Meaning | Code Equivalent |
|----------|---------|-----------------|
| <span class="uml-sym" data-diagram="sequence" data-sym="frag-alt"></span> **ALT** | Alternative branches (mutual exclusion) | `if-else` / `switch` |
| <span class="uml-sym" data-diagram="sequence" data-sym="frag-opt"></span> **OPT** | Optional execution if guard is true | `if` (no else) |
| <span class="uml-sym" data-diagram="sequence" data-sym="frag-loop"></span> **LOOP** | Repeat while guard is true | `while` / `for` loop |
| <span class="uml-sym" data-diagram="sequence" data-sym="frag-par"></span> **PAR** | Parallel execution of fragments | Concurrent threads |
| <span class="uml-sym" data-diagram="sequence" data-sym="frag-critical"></span> **CRITICAL** | Critical region (only one thread at a time) | `synchronized` block |
| <span class="uml-sym" data-diagram="sequence" data-sym="frag-break"></span> **BREAK** | Early exit from the rest of the enclosing fragment (its operand is performed instead of the remaining messages) | `break` / early return |
| <span class="uml-sym" data-diagram="sequence" data-sym="frag-ref"></span> **REF** | Reference to another sequence diagram by name | Function / subroutine call |

> **When to use `ref`:** When a shared interaction (e.g., login, authentication, checkout) appears in many sequence diagrams, draw it *once* as its own diagram and reference it from others with a `ref` frame. This is the sequence-diagram equivalent of factoring out a function.

---

## Part 5: From Code to Diagram

Translating between code and sequence diagrams is an important skill. Let's work through a progression of examples.

### Example 1: Simple Method Calls

<div class="inline-language-switcher" data-language-switcher data-default-language="java">
  <div class="inline-language-tabs" role="tablist" aria-label="Simple method calls code language">
    <button type="button" role="tab" data-language-option="java" aria-selected="true">Java</button>
    <button type="button" role="tab" data-language-option="cpp" aria-selected="false">C++</button>
    <button type="button" role="tab" data-language-option="python" aria-selected="false">Python</button>
    <button type="button" role="tab" data-language-option="ts" aria-selected="false">TypeScript</button>
  </div>

  <div class="inline-language-panel is-active" data-language-panel="java" role="tabpanel" markdown="1">
```java
class Register {
    public void method(Sale sale, int cashTendered) {
        sale.makePayment(cashTendered);
    }
}

class Sale {
    public void makePayment(int amount) {
        Payment payment = new Payment(amount);
        payment.authorize();
    }
}

class Payment {
    Payment(int amount) { }

    void authorize() { }
}
```
  </div>

  <div class="inline-language-panel" data-language-panel="cpp" role="tabpanel" markdown="1">
```cpp
class Payment {
public:
    explicit Payment(int amount) { }

    void authorize() { }
};

class Sale {
public:
    void makePayment(int amount) {
        Payment payment(amount);
        payment.authorize();
    }
};

class Register {
public:
    void method(Sale& sale, int cashTendered) {
        sale.makePayment(cashTendered);
    }
};
```
  </div>

  <div class="inline-language-panel" data-language-panel="python" role="tabpanel" markdown="1">
```python
class Payment:
    def __init__(self, amount: int) -> None:
        pass

    def authorize(self) -> None:
        pass


class Sale:
    def make_payment(self, amount: int) -> None:
        payment = Payment(amount)
        payment.authorize()


class Register:
    def method(self, sale: Sale, cash_tendered: int) -> None:
        sale.make_payment(cash_tendered)
```
  </div>

  <div class="inline-language-panel" data-language-panel="ts" role="tabpanel" markdown="1">
```typescript
class Payment {
  constructor(amount: number) { }

  authorize(): void { }
}

class Sale {
  makePayment(amount: number): void {
    const payment = new Payment(amount);
    payment.authorize();
  }
}

class Register {
  method(sale: Sale, cashTendered: number): void {
    sale.makePayment(cashTendered);
  }
}
```
  </div>
</div>

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
participant register: Register
participant sale: Sale
participant payment: Payment
register -> sale: makePayment(cashTendered)
activate sale
create payment
sale --> payment: <<create>>
activate payment
deactivate payment
sale -> payment: authorize()
activate payment
deactivate payment
deactivate sale
callout right of text "payment: Payment" : Creation: this participant begins here
callout left of text "&lt;&lt;create&gt;&gt;" : Creation message: creates the new participant
@enduml'></div>

Notice how the `Payment` constructor call becomes a `create` message in the sequence diagram. The `Payment` object appears at the point in the timeline when it is created.

### Example 2: Loops in Code and Diagrams

<div class="inline-language-switcher" data-language-switcher data-default-language="java">
  <div class="inline-language-tabs" role="tablist" aria-label="Loop code language">
    <button type="button" role="tab" data-language-option="java" aria-selected="true">Java</button>
    <button type="button" role="tab" data-language-option="cpp" aria-selected="false">C++</button>
    <button type="button" role="tab" data-language-option="python" aria-selected="false">Python</button>
    <button type="button" role="tab" data-language-option="ts" aria-selected="false">TypeScript</button>
  </div>

  <div class="inline-language-panel is-active" data-language-panel="java" role="tabpanel" markdown="1">
```java
import java.util.List;

class Item {
    int getID() { return 0; }
}

class SaleLine {
    final String description;
    final int total;

    SaleLine(String description, int total) {
        this.description = description;
        this.total = total;
    }
}

class B {
    void makeNewSale() { }

    SaleLine enterItem(int itemId, int quantity) {
        return new SaleLine("", 0);
    }

    void endSale() { }
}

class A {
    private final List<Item> items;
    private int total;
    private String description = "";

    A(List<Item> items) {
        this.items = items;
    }

    public void noName(B b, int quantity) {
        b.makeNewSale();
        for (Item item : getItems()) {
            SaleLine line = b.enterItem(item.getID(), quantity);
            total = total + line.total;
            description = line.description;
        }
        b.endSale();
    }

    private List<Item> getItems() {
        return items;
    }
}
```
  </div>

  <div class="inline-language-panel" data-language-panel="cpp" role="tabpanel" markdown="1">
```cpp
#include <string>
#include <vector>

class Item {
public:
    int getID() const { return 0; }
};

struct SaleLine {
    std::string description;
    int total;
};

class B {
public:
    void makeNewSale() { }

    SaleLine enterItem(int itemId, int quantity) {
        return {"", 0};
    }

    void endSale() { }
};

class A {
public:
    explicit A(std::vector<Item> items) : items(items) { }

    void noName(B& b, int quantity) {
        b.makeNewSale();
        for (const Item& item : getItems()) {
            SaleLine line = b.enterItem(item.getID(), quantity);
            total = total + line.total;
            description = line.description;
        }
        b.endSale();
    }

private:
    const std::vector<Item>& getItems() const {
        return items;
    }

    std::vector<Item> items;
    int total = 0;
    std::string description;
};
```
  </div>

  <div class="inline-language-panel" data-language-panel="python" role="tabpanel" markdown="1">
```python
from dataclasses import dataclass


class Item:
    def get_id(self) -> int:
        return 0


@dataclass
class SaleLine:
    description: str
    total: int


class B:
    def make_new_sale(self) -> None:
        pass

    def enter_item(self, item_id: int, quantity: int) -> SaleLine:
        return SaleLine(description="", total=0)

    def end_sale(self) -> None:
        pass


class A:
    def __init__(self, items: list[Item]) -> None:
        self._items = items
        self._total = 0
        self._description = ""

    def no_name(self, b: B, quantity: int) -> None:
        b.make_new_sale()
        for item in self._get_items():
            line = b.enter_item(item.get_id(), quantity)
            self._total = self._total + line.total
            self._description = line.description
        b.end_sale()

    def _get_items(self) -> list[Item]:
        return self._items
```
  </div>

  <div class="inline-language-panel" data-language-panel="ts" role="tabpanel" markdown="1">
```typescript
class Item {
  getID(): number {
    return 0;
  }
}

type SaleLine = {
  description: string;
  total: number;
};

class B {
  makeNewSale(): void { }

  enterItem(itemId: number, quantity: number): SaleLine {
    return { description: "", total: 0 };
  }

  endSale(): void { }
}

class A {
  private total = 0;
  private description = "";

  constructor(private readonly items: Item[]) { }

  noName(b: B, quantity: number): void {
    b.makeNewSale();
    for (const item of this.getItems()) {
      const line = b.enterItem(item.getID(), quantity);
      this.total = this.total + line.total;
      this.description = line.description;
    }
    b.endSale();
  }

  private getItems(): Item[] {
    return this.items;
  }
}
```
  </div>
</div>

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
participant a: A
participant b: B
a -> b: makeNewSale()
activate b
deactivate b
loop [more items]
  a -> b: enterItem(itemID, quantity)
  activate b
  b --> a: description, total
  deactivate b
end
a -> b: endSale()
activate b
deactivate b
callout right of text "LOOP" : Loop: repeats while the guard allows
callout left of text "[more items]" : Loop condition: repeat while this is true
@enduml'></div>

The `for` loop in code maps directly to a `loop` fragment. The guard condition `[more items]` is a Boolean expression that describes when the loop continues.

### Example 3: Alt Fragment to Code

Given this sequence diagram:

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
participant a: A
participant b: B
participant c: C
o-> a: doX(x)
activate a
alt [x < 10]
  a -> b: calculate()
  activate b
  deactivate b
else [else]
  a -> c: calculate()
  activate c
  deactivate c
end
deactivate a
callout left of edge 1 start : Found message: its sender is outside this interaction
callout right of text "ALT" : Alt: at most one guarded branch runs
callout right of text "[else]" : Else: runs when no other guard is true
@enduml'></div>

Equivalent code in four languages:

<div class="inline-language-switcher" data-language-switcher data-default-language="java">
  <div class="inline-language-tabs" role="tablist" aria-label="Alt fragment code language">
    <button type="button" role="tab" data-language-option="java" aria-selected="true">Java</button>
    <button type="button" role="tab" data-language-option="cpp" aria-selected="false">C++</button>
    <button type="button" role="tab" data-language-option="python" aria-selected="false">Python</button>
    <button type="button" role="tab" data-language-option="ts" aria-selected="false">TypeScript</button>
  </div>

  <div class="inline-language-panel is-active" data-language-panel="java" role="tabpanel" markdown="1">
```java
class A {
    private final B b;
    private final C c;

    A(B b, C c) {
        this.b = b;
        this.c = c;
    }

    public void doX(int x) {
        if (x < 10) {
            b.calculate();
        } else {
            c.calculate();
        }
    }
}

class B {
    void calculate() { }
}

class C {
    void calculate() { }
}
```
  </div>

  <div class="inline-language-panel" data-language-panel="cpp" role="tabpanel" markdown="1">
```cpp
class B {
public:
    void calculate() { }
};

class C {
public:
    void calculate() { }
};

class A {
public:
    A(B& b, C& c) : b(b), c(c) { }

    void doX(int x) {
        if (x < 10) {
            b.calculate();
        } else {
            c.calculate();
        }
    }

private:
    B& b;
    C& c;
};
```
  </div>

  <div class="inline-language-panel" data-language-panel="python" role="tabpanel" markdown="1">
```python
class B:
    def calculate(self) -> None:
        pass


class C:
    def calculate(self) -> None:
        pass


class A:
    def __init__(self, b: B, c: C) -> None:
        self._b = b
        self._c = c

    def do_x(self, x: int) -> None:
        if x < 10:
            self._b.calculate()
        else:
            self._c.calculate()
```
  </div>

  <div class="inline-language-panel" data-language-panel="ts" role="tabpanel" markdown="1">
```typescript
class B {
  calculate(): void { }
}

class C {
  calculate(): void { }
}

class A {
  constructor(
    private readonly b: B,
    private readonly c: C,
  ) { }

  doX(x: number): void {
    if (x < 10) {
      this.b.calculate();
    } else {
      this.c.calculate();
    }
  }
}
```
  </div>
</div>

> **Quick Check:** Try translating this code into a sequence diagram before checking the answer:
> ```java
> public class OrderProcessor {
>     public void process(Order order, Inventory inv) {
>         if (inv.checkStock(order.getItemId())) {
>             inv.reserve(order.getItemId());
>             order.confirm();
>         } else {
>             order.reject("Out of stock");
>         }
>     }
> }
> ```
>
> <details>
> <summary><i>Reveal Answer</i></summary>
>
> <div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
> participant proc: OrderProcessor
> participant inv: Inventory
> participant order: Order
> proc -> inv: checkStock(itemId)
> activate inv
> inv --> proc: inStock
> deactivate inv
> alt [inStock == true]
>   proc -> inv: reserve(itemId)
>   activate inv
>   deactivate inv
>   proc -> order: confirm()
>   activate order
>   deactivate order
> else [inStock == false]
>   proc -> order: reject("Out of stock")
>   activate order
>   deactivate order
> end
> callout right of text "ALT" : Alt: at most one guarded branch runs
> callout left of text "[inStock == true]" : Guard: must be true to choose this branch
> @enduml'></div>
> </details>

---

## Real-World Examples

These examples show sequence diagrams for real systems. For each diagram, trace through the arrows top-to-bottom and narrate what is happening *before* reading the walkthrough.

---

### Example 1: Google Sign-In (OAuth2 Login Flow) {#example-1-google-sign-in--oauth2-login-flow}

**Scenario:** When you click "Sign in with Google", three systems exchange a precise sequence of messages defined by OAuth 2.0, an open standard that lets an app access your Google account on your behalf without seeing your Google password. This diagram shows that flow. It illustrates how return messages carry data back and why the *ordering* of messages matters.

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
participant B: Browser
participant A: AppBackend
participant G: GoogleOAuth
B -> A: GET /login
activate A
A --> B: 302 redirect to accounts.google.com
deactivate A
B -> G: GET /authorize (clientId, scope)
activate G
G --> B: 200 auth form
deactivate G
B -> G: POST /authorize (credentials)
activate G
G --> B: 302 redirect with authCode
deactivate G
B -> A: GET /callback?code=authCode
activate A
A -> G: POST /token (authCode, clientSecret)
activate G
G --> A: accessToken
deactivate G
A --> B: 200 session cookie
deactivate A
callout top of text "A: AppBackend" : Lifeline header: name, then type
callout right of edge 1 end : Synchronous call: the sender waits for completion
callout right of text "accessToken" : Reply: returns control and any results
@enduml'></div>

**What the UML notation captures:**

1. **Three lifelines, one flow:** `Browser`, `AppBackend`, and `GoogleOAuth` are the three participants. The browser carries the messages between your app and Google, which is why OAuth feels like a chain of redirects.
2. **Solid arrows (synchronous calls):** Every `->` means the sender blocks and waits for a response before continuing. The browser sends a request and waits for the redirect before proceeding.
3. **Dashed arrows (return messages):** The `-->` arrows carry responses back: the auth code, the access token, and the session cookie. Return messages always flow back to the caller.
4. **Top-to-bottom = time:** Reading vertically, you reconstruct the complete OAuth handshake in order. Swapping any two messages would break the protocol, and the diagram makes these ordering dependencies visible.

---

### Example 2: DoorDash (Placing a Food Order) {#example-2-doordash--placing-a-food-order}

**Scenario:** When a user submits an order, the app charges their card and notifies the restaurant. But what if the payment fails? This diagram uses an `alt` fragment to model both the success and failure paths explicitly.

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
participant app: MobileApp
participant os: OrderService
participant pg: PaymentGateway
participant rest: Restaurant
app -> os: submitOrder(items, paymentInfo)
activate os
os -> pg: charge(amount, card)
activate pg
pg --> os: chargeResult
deactivate pg
alt [chargeResult.approved]
  os -> rest: notifyNewOrder(items)
  activate rest
  rest --> os: estimatedTime
  deactivate rest
  os --> app: confirmed(orderId, eta)
else [chargeResult.declined]
  os --> app: error(chargeResult.reason)
end
deactivate os
callout left of edge 6 end : Reply: returns control and any results
callout left of text "[chargeResult.approved]" : Guard: must be true to choose this branch
callout right of text "ALT" : Alt: at most one guarded branch runs
callout right of edge 2 end : Synchronous call: the sender waits for completion
callout top of text "app: MobileApp" : Lifeline header: name, then type
@enduml'></div>

**What the UML notation captures:**

1. **Charge once, then branch on the response:** The `charge()` call is issued *before* the `alt` fragment, and `chargeResult` is returned to `OrderService`. The `alt` then branches on the *content* of that response, so `charge()` is called only once. Putting the `charge()` inside both branches would imply a double charge attempt, which would be an architectural bug.
2. **`alt` fragment (if/else):** The dashed horizontal line inside the box divides the two branches. Only one branch executes at runtime. When you see `alt`, think `if/else`.
3. **Guard conditions in `[ ]`:** `[chargeResult.approved]` and `[chargeResult.declined]` are Boolean guards. Make them mutually exclusive if the intended choice must be deterministic. An `alt` selects at most one eligible branch; without a true guard or `else`, it can select none.
4. **Different paths, different participants:** In the success branch, the flow continues to `Restaurant`. In the failure branch, it returns immediately to the app. The diagram makes both paths equally visible, so readers do not see only the "happy path" (the case in which everything succeeds).
5. **Why `alt` and not `opt`?** An `opt` fragment has only one branch (if, no else). Because we have two explicit outcomes (success and failure), `alt` is the correct choice.

---

### Example 3: GitHub Actions (CI/CD Pipeline Trigger) {#example-3-github-actions--cicd-pipeline-trigger}

**Scenario:** In a continuous integration and continuous deployment (CI/CD) pipeline, a developer pushes code, GitHub triggers a build, tests run, and deployment happens only if tests pass. This diagram uses `opt` for conditional deployment, a self-call for internal processing, and asynchronous messages for work that continues after the push returns.

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
actor dev: Developer
participant gh: GitHub
participant build: BuildService
participant deploy: DeployService
dev -> gh: git push origin main
activate gh
gh ->> build: triggerBuild(commitSha)
activate build
gh --> dev: pushAccepted
deactivate gh
build -> build: runTests()
activate build
deactivate build
build ->> gh: reportResults(testResults)
deactivate build
activate gh
opt [all tests passed]
  gh -> deploy: deployToStaging(artifact)
  activate deploy
  deploy --> gh: stagingUrl
  deactivate deploy
end
gh ->> dev: notify(testResults)
deactivate gh
callout right of edge 2 end : Asynchronous message: the sender continues at once
callout right of text "runTests()" : Self-call: a message to the same participant
callout left of text "OPT" : Opt: runs only when its guard is true
callout bottom of text "pushAccepted" : Reply: returns control and any results
@enduml'></div>

**What the UML notation captures:**

1. **Self-call (`build -> build`):** A message from a lifeline back to itself models an internal call (here, `BuildService` running its own test suite). The arrow loops back to the same column.
2. **`opt` fragment (if, no else):** Deployment only happens if all tests pass. There is no "else" branch. On failure, the flow skips the `opt` block and continues to the notification.
3. **Asynchronous messages for long-running work:** `git push` returns as soon as GitHub accepts the commits (`pushAccepted`); the developer does not wait for the build. `triggerBuild`, `reportResults`, and `notify` use open arrowheads because their senders continue at once. None of them is a reply: a reply answers a synchronous call.
4. **Notification after the fragment:** `gh ->> dev: notify(testResults)` is outside the `opt` box, so it is sent whether or not deployment occurred. Top-to-bottom ordering guarantees that tests finish before GitHub deploys or notifies the developer.

---

### Example 4: Uber (Real-Time Driver Matching) {#example-4-uber--real-time-driver-matching}

**Scenario:** When a rider requests a trip, the matching service offers the ride to drivers until one accepts. This diagram shows a `loop` fragment whose guard checks each driver's response, without an `alt` fragment inside.

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
participant rider: RiderApp
participant match: MatchingService
participant driver: DriverApp
participant notif: NotificationService
rider -> match: requestRide(location, rideType)
activate match
loop [no driver has accepted]
  match -> driver: offerRide(request)
  activate driver
  driver --> match: response
  deactivate driver
end
match -> notif: notifyRider(driverId, eta)
activate notif
notif ->> rider: driverAssigned(eta)
deactivate notif
deactivate match
callout left of edge 3 end : Reply: returns control and any results
callout top of text "rider: RiderApp" : Lifeline header: name, then type
callout left of text "LOOP" : Loop: repeats while the guard allows
@enduml'></div>

**What the UML notation captures:**

1. **`loop` fragment:** The matching service repeats the offer-cycle until a driver accepts (the loop guard `[no driver has accepted]` checks the response). `loop` models iteration, like a `while` loop. In practice, this loop also has a timeout (e.g., a maximum number of attempts before cancellation), which would tighten the guard condition.
2. **Offer once per iteration, branch on the response:** The diagram shows a single `offerRide(request)` per loop iteration. The driver's `response` is either `accepted` or `declined`/`timeout`. The loop guard then decides whether to continue. Sending the same offer twice inside an `alt` would mistakenly model two separate offers for what is really one driver interaction.
3. **Flow continues after the loop:** Once a driver accepts, the loop guard becomes false and execution exits, then the notification is sent. Messages *outside* a fragment are unconditional.
4. **`DriverApp` as a participant:** The driver's mobile app is a lifeline like any other. This shows that sequence diagrams can include mobile clients, web clients, and backend services in the same way.

---

### Example 5: Slack (Real-Time Message Delivery) {#example-5-slack--real-time-message-delivery}

**Scenario:** When you send a Slack message, Slack first saves (persists) it and then broadcasts it to all subscribers of that channel. This diagram shows this fan-out delivery (one message sent to many recipients) with a `loop` fragment.

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
participant sender: SlackClient
participant ws: WebSocketGateway
participant msg: MessageService
participant notif: NotificationService
participant subscriber[i]: SlackClient
sender -> ws: sendMessage(channelId, text)
activate ws
ws -> msg: persist(channelId, text, userId)
activate msg
msg --> ws: messageId
deactivate msg
ws -> notif: broadcastToChannel(channelId, message)
activate notif
loop [for each online subscriber]
  notif -> ws: deliver(userId, message)
  activate ws
  ws ->> subscriber[i]: messageReceived
  deactivate ws
end
deactivate notif
ws --> sender: ack(messageId)
deactivate ws
callout right of text "messageReceived" : Asynchronous message: the sender continues at once
callout left of text "LOOP" : Loop: repeats while the guard allows
callout left of text "ack(messageId)" : Reply: returns control and any results
@enduml'></div>

**What the UML notation captures:**

1. **Sequence before the loop:** The `persist` call and its `messageId` reply happen exactly once, before the broadcast. The diagram makes this ordering explicit: a message is saved before it is delivered to anyone.
2. **`loop` for fan-out delivery:** Each online subscriber receives their own delivery. The lifeline `subscriber[i] : SlackClient` uses a selector (`[i]`): each iteration delivers to one recipient client, distinct from the original `sender`. The asynchronous arrow `->>` shows that the gateway *pushes* the message to the client; it is not a return value. If 200 subscribers of the channel are online, the loop body executes 200 times.
3. **`ack` after the loop:** The original sender receives their acknowledgment (`ack(messageId)`) only after the broadcast completes. This reply is outside the loop, so it is unconditional and happens once. Note that `ack` returns to `sender`, while delivery flows to `subscriber[i]`. Distinguishing these two lifelines is essential to model fan-out correctly.
4. **`WebSocketGateway` as the central hub:** All messages flow in and out through the gateway. The diagram shows this hub topology clearly. Every arrow touches `ws`, which reveals the gateway as the architectural bottleneck.

---

## Chapter Summary

Sequence diagrams help you understand the dynamic, time-based behavior of a system.

  * **Lifelines** and **Messages** establish the basic timeline of communication.
  * **OPT fragments** model "maybe" scenarios (if).
  * **ALT fragments** model "either/or" scenarios (if/else).
  * **LOOP fragments** model repetitive scenarios (while/for).

By mastering these fragments, you can model nearly any procedural logic within an object-oriented system before writing a single line of code.

### End of Chapter Exercises (Retrieval Practice)

To solidify your learning, attempt these questions without looking back at the text.

1.  What is the key difference between an `ALT` fragment and an `OPT` fragment?
2.  If you needed to model a user trying to enter a password 3 times before being locked out, which fragment would you use as the outer box, and which fragment would you use inside it?
3.  Draw a simple sequence diagram (using pen and paper) of yourself ordering a book online. Include one `OPT` fragment representing applying a promo code.

## Practice

Test your knowledge with these exercises, and answer each one from memory before you look back at the chapter. These diagrams are rendered dynamically to ensure you can recognize UML notation in any context.

{% include flashcards.html id="uml_sequence_diagram_examples" %}

{% include quiz.html id="uml_sequence_diagram_examples" %}

*Pedagogical Tip: If you find these questions hard, that is a good sign. Recalling an answer with effort is what makes your understanding last. Come back to them tomorrow, because [spacing out practice and mixing topics](/blog/evidence-based-study-tips-for-college-students/) helps you remember more.*
