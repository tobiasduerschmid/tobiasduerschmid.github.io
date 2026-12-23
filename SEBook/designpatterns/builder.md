---
title: Builder Design Pattern
layout: sebook
---

# Context
In software engineering, we often need to construct complex objects step-by-step. Imagine building a vacation planner for a theme park. Park guests can choose a hotel, various types of admission tickets, make restaurant reservations, and book special events. The exact components of each vacation plan will vary widely depending on the guest's needs (e.g., local resident vs. out-of-state visitor). 

# Problem
When an object requires multi-step construction or has many optional parameters, putting all the initialization logic into a single constructor or factory method becomes unwieldy. 
*   **Coupled Construction:** The algorithm for creating the complex object becomes tightly coupled to the parts that make up the object and how they are assembled.
*   **Incomplete Objects:** If construction steps are exposed directly to the client, there's a risk of the client using a partially constructed, invalid object.
*   **Telescoping Constructors:** You might end up with a chain of overloaded constructors, each with one more optional parameter than the last. The longest one takes dozens of parameters, most of which are null or default values for any given instance. (Note: this problem is the primary motivation for the closely related *fluent builder* variant popularized by Joshua Bloch in *Effective Java*. See the variant note below.)

# Solution
The **Builder Pattern** separates the construction of a complex object from its representation so that the same construction process can create different representations. It encapsulates the way a complex object is built and allows it to be constructed incrementally {% cite Gamma1995 %}. A useful way to recognize Builder is to ask what stays fixed: the director can issue the same construction requests while different builders produce different representations.

The pattern involves four main participants:
1.  **Builder:** Specifies an abstract interface for creating the various parts of a `Product` object.
2.  **ConcreteBuilder:** Constructs and assembles the parts by implementing the `Builder` interface. It defines and tracks the internal representation it creates and provides a method for retrieving the finished product.
3.  **Director:** Constructs the object using the abstract `Builder` interface. It dictates the exact step-by-step construction sequence.
4.  **Product:** Represents the complex object under construction.

## UML Role Diagram

<div class="uml-class-diagram-container" data-uml-type="class" data-uml-spec='@startuml
interface Builder {
    + BuildPartA()
    + BuildPartB()
}
class ConcreteBuilder {
    + BuildPartA()
    + BuildPartB()
    + GetResult(): Product
}
class Director {
    - builder: Builder
    + Construct()
}
class Product

Director --> Builder : builder
ConcreteBuilder ..|> Builder
ConcreteBuilder --> Product : creates
callout top of text "Director" : Director: runs the construction steps in order
callout top of text "Builder" : Builder: one method per construction step
callout bottom of text "ConcreteBuilder" : Concrete builder: builds and assembles one representation
callout right of text "GetResult(): Product" : The client collects the finished product from the builder
@enduml'></div>

## UML Example Diagram

<div class="uml-class-diagram-container" data-uml-type="class" data-uml-spec='@startuml
layout compact 1110x876
interface VacationBuilder {
    + build_day(date: String)
    + add_hotel(date: String, hotel_name: String)
    + add_tickets(event_name: String)
}
class PatternslandBuilder {
    - planner: VacationPlanner
    + build_day(date: String)
    + add_hotel(date: String, hotel_name: String)
    + add_tickets(event_name: String)
    + get_vacation_planner(): VacationPlanner
}
class Director {
    - builder: VacationBuilder
    + construct_planner()
}
class VacationPlanner {
    - itinerary: Sequence<?>
    + add_item(item)
    + show_plan()
}

Director --> VacationBuilder : builder
PatternslandBuilder ..|> VacationBuilder
PatternslandBuilder ..> VacationPlanner : creates
callout top of text "Director" : Director: decides which steps a vacation needs
callout bottom of text "PatternslandBuilder" : Concrete builder: assembles a Patternsland plan step by step
callout bottom of text "VacationPlanner" : Product: the complex object being built
callout right of text "get_vacation_planner(): VacationPlanner" : Result: fetched once all steps ran
@enduml'></div>

## Sequence Diagram

This sequence shows who controls what during construction. The director fixes the order of the steps, the concrete builder decides what each step adds to the product, and the client takes the finished product from the builder.

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
participant client: Demo
participant director: Director
participant builder: PatternslandBuilder
participant planner: VacationPlanner
client -> director: construct_planner()
activate director
director -> builder: build_day("August 10")
activate builder
builder -> planner: add_item(...)
activate planner
deactivate planner
deactivate builder
director -> builder: add_hotel("August 10", "Grand Facadian")
activate builder
builder -> planner: add_item(...)
activate planner
deactivate planner
deactivate builder
director -> builder: add_tickets("Patterns on Ice")
activate builder
builder -> planner: add_item(...)
activate planner
deactivate planner
deactivate builder
deactivate director
client -> builder: get_vacation_planner()
activate builder
builder --> client: planner
deactivate builder
client -> planner: show_plan()
activate planner
deactivate planner
callout right of text "construct_planner()" : The client asks the director to run the construction
callout right of text "build_day(\"August 10\")" : The director calls each step through the VacationBuilder interface, in its own order
callout right of text "add_item(...)" occurrence 1 : The concrete builder decides how a step changes the product
callout right of text "get_vacation_planner()" : The client collects the product from the builder, not the director
callout right of text "show_plan()" : Only the finished product is used
@enduml'></div>

## Code Example

This example builds a vacation plan through one specific construction sequence. The director controls the steps; the concrete builder controls the internal representation of the finished plan. A second builder could count hotel nights and tickets instead of recording itinerary text; the director would issue exactly the same requests. The second builder's result might be a booking summary rather than a `VacationPlanner`, so result retrieval belongs to the concrete builder, not necessarily to the shared construction interface. Different directors can also reuse these steps for different itineraries.

The sample only records descriptions; it does not make bookings. Use a fresh builder for each plan, because reusing this mutable builder appends to its existing result. The builder exposes the result without validation, so preventing premature retrieval would require an explicit completion contract. In C++, the returned reference remains valid only while its builder exists.

> **Teaching example:** These snippets are intentionally small. They show one reasonable mapping of the pattern roles, not a finished architecture to copy unchanged. In production, always tailor the pattern to the concrete context: lifecycle, ownership, error handling, concurrency, dependency injection, language idioms, and team conventions.

<div class="inline-language-switcher" data-language-switcher data-default-language="java">
  <div class="inline-language-tabs" role="tablist" aria-label="Builder code language">
    <button type="button" role="tab" data-language-option="java" aria-selected="true">Java</button>
    <button type="button" role="tab" data-language-option="cpp" aria-selected="false">C++</button>
    <button type="button" role="tab" data-language-option="python" aria-selected="false">Python</button>
    <button type="button" role="tab" data-language-option="ts" aria-selected="false">TypeScript</button>
  </div>

  <div class="inline-language-panel is-active" data-language-panel="java" role="tabpanel" markdown="1">
```java
import java.util.ArrayList;
import java.util.List;

final class VacationPlanner {
    private final List<String> itinerary = new ArrayList<>();

    void addItem(String item) {
        itinerary.add(item);
    }

    void showPlan() {
        itinerary.forEach(System.out::println);
    }
}

interface VacationBuilder {
    void buildDay(String date);
    void addHotel(String date, String hotelName);
    void addTickets(String eventName);
}

final class PatternslandBuilder implements VacationBuilder {
    private final VacationPlanner planner = new VacationPlanner();

    public void buildDay(String date) {
        planner.addItem("Day started on " + date);
    }

    public void addHotel(String date, String hotelName) {
        planner.addItem("Hotel '" + hotelName + "' booked for " + date);
    }

    public void addTickets(String eventName) {
        planner.addItem("Tickets purchased for '" + eventName + "'");
    }

    public VacationPlanner getVacationPlanner() {
        return planner;
    }
}

final class Director {
    private final VacationBuilder builder;

    Director(VacationBuilder builder) {
        this.builder = builder;
    }

    void constructPlanner() {
        builder.buildDay("August 10");
        builder.addHotel("August 10", "Grand Facadian");
        builder.addTickets("Patterns on Ice");
    }
}

public class Demo {
    public static void main(String[] args) {
        PatternslandBuilder builder = new PatternslandBuilder();
        new Director(builder).constructPlanner();
        builder.getVacationPlanner().showPlan();
    }
}
```
  </div>

  <div class="inline-language-panel" data-language-panel="cpp" role="tabpanel" markdown="1">
```cpp
#include <iostream>
#include <string>
#include <vector>

class VacationPlanner {
public:
    void addItem(const std::string& item) {
        itinerary_.push_back(item);
    }

    void showPlan() const {
        for (const auto& item : itinerary_) {
            std::cout << item << "\n";
        }
    }

private:
    std::vector<std::string> itinerary_;
};

class VacationBuilder {
public:
    virtual ~VacationBuilder() = default;
    virtual void buildDay(const std::string& date) = 0;
    virtual void addHotel(const std::string& date, const std::string& hotelName) = 0;
    virtual void addTickets(const std::string& eventName) = 0;
};

class PatternslandBuilder : public VacationBuilder {
public:
    void buildDay(const std::string& date) override {
        planner_.addItem("Day started on " + date);
    }

    void addHotel(const std::string& date, const std::string& hotelName) override {
        planner_.addItem("Hotel '" + hotelName + "' booked for " + date);
    }

    void addTickets(const std::string& eventName) override {
        planner_.addItem("Tickets purchased for '" + eventName + "'");
    }

    VacationPlanner& getVacationPlanner() {
        return planner_;
    }

private:
    VacationPlanner planner_;
};

class Director {
public:
    explicit Director(VacationBuilder& builder) : builder_(builder) {}

    void constructPlanner() {
        builder_.buildDay("August 10");
        builder_.addHotel("August 10", "Grand Facadian");
        builder_.addTickets("Patterns on Ice");
    }

private:
    VacationBuilder& builder_;
};

int main() {
    PatternslandBuilder builder;
    Director director(builder);
    director.constructPlanner();
    builder.getVacationPlanner().showPlan();
}
```
  </div>

  <div class="inline-language-panel" data-language-panel="python" role="tabpanel" markdown="1">
```python
from abc import ABC, abstractmethod


class VacationPlanner:
    def __init__(self) -> None:
        self.itinerary: list[str] = []

    def add_item(self, item: str) -> None:
        self.itinerary.append(item)

    def show_plan(self) -> None:
        for item in self.itinerary:
            print(item)


class VacationBuilder(ABC):
    @abstractmethod
    def build_day(self, date: str) -> None:
        pass

    @abstractmethod
    def add_hotel(self, date: str, hotel_name: str) -> None:
        pass

    @abstractmethod
    def add_tickets(self, event_name: str) -> None:
        pass


class PatternslandBuilder(VacationBuilder):
    def __init__(self) -> None:
        self._planner = VacationPlanner()

    def build_day(self, date: str) -> None:
        self._planner.add_item(f"Day started on {date}")

    def add_hotel(self, date: str, hotel_name: str) -> None:
        self._planner.add_item(f"Hotel '{hotel_name}' booked for {date}")

    def add_tickets(self, event_name: str) -> None:
        self._planner.add_item(f"Tickets purchased for '{event_name}'")

    def get_vacation_planner(self) -> VacationPlanner:
        return self._planner


class Director:
    def __init__(self, builder: VacationBuilder) -> None:
        self._builder = builder

    def construct_planner(self) -> None:
        self._builder.build_day("August 10")
        self._builder.add_hotel("August 10", "Grand Facadian")
        self._builder.add_tickets("Patterns on Ice")


builder = PatternslandBuilder()
Director(builder).construct_planner()
builder.get_vacation_planner().show_plan()
```
  </div>

  <div class="inline-language-panel" data-language-panel="ts" role="tabpanel" markdown="1">
```typescript
class VacationPlanner {
  private readonly itinerary: string[] = [];

  addItem(item: string): void {
    this.itinerary.push(item);
  }

  showPlan(): void {
    this.itinerary.forEach((item) => console.log(item));
  }
}

interface VacationBuilder {
  buildDay(date: string): void;
  addHotel(date: string, hotelName: string): void;
  addTickets(eventName: string): void;
}

class PatternslandBuilder implements VacationBuilder {
  private readonly planner = new VacationPlanner();

  buildDay(date: string): void {
    this.planner.addItem(`Day started on ${date}`);
  }

  addHotel(date: string, hotelName: string): void {
    this.planner.addItem(`Hotel '${hotelName}' booked for ${date}`);
  }

  addTickets(eventName: string): void {
    this.planner.addItem(`Tickets purchased for '${eventName}'`);
  }

  getVacationPlanner(): VacationPlanner {
    return this.planner;
  }
}

class Director {
  constructor(private readonly builder: VacationBuilder) {}

  constructPlanner(): void {
    this.builder.buildDay("August 10");
    this.builder.addHotel("August 10", "Grand Facadian");
    this.builder.addTickets("Patterns on Ice");
  }
}

const builder = new PatternslandBuilder();
new Director(builder).constructPlanner();
builder.getVacationPlanner().showPlan();
```
  </div>
</div>

# Consequences

**Benefits:** (GoF lists three.)
*   **Lets you vary a product's internal representation.** Because the product is constructed through an abstract `Builder` interface, changing its internal representation only requires defining a new `ConcreteBuilder`. The `Director`'s construction algorithm stays the same.
*   **Isolates code for construction and representation.** Each `ConcreteBuilder` encapsulates all the code to assemble one kind of product. Clients don't need to know about the classes that make up the product's internal structure, because those classes don't appear in `Builder`'s interface. Once written, the same `ConcreteBuilder` can be reused by different `Director`s.
*   **Gives you finer control over the construction process.** Unlike creational patterns that build products in a single call, Builder constructs the product step by step under the director's control. In this example, the client retrieves the result from the concrete builder after the director completes its work. Whether earlier retrieval is rejected is an API decision, not a guarantee of the pattern.

**Liabilities:**
*   **More Classes:** A separate `Builder` interface and one `ConcreteBuilder` per representation increase the type count.
*   **Director–Builder Coupling:** A `Director` that calls a specific sequence of builder methods is implicitly coupled to that interface.

# Variant: Joshua Bloch's Fluent Builder

The classical GoF Builder shown above uses a separate `Director` to drive a fixed construction algorithm. A widely used variant, popularized by Joshua Bloch in *Effective Java* (Item 2), has no Director: the client itself chains setter-style methods on the builder (`new Pizza.Builder().size(12).cheese().build()`) and finally calls `build()` to obtain the product. This *fluent builder* is one solution to **telescoping constructors**, especially for objects with many optional parameters. It emphasizes readable configuration and validation before returning a product, often an immutable value object. Fluent chaining alone does not demonstrate the GoF separation of construction from representation, and a builder does not automatically make its product immutable. Named creation methods or language-supported named/default arguments can be enough for a simpler object.

# Related Patterns

*   **Abstract Factory** is similar to Builder in that both construct complex objects, but the emphasis differs: Abstract Factory builds *families* of related products and returns each product immediately, while Builder constructs a single complex product step-by-step and returns it only as a final step.
*   **Composite** is a common result of a builder, but the planner above contains a flat list of strings, not a Composite tree. Kerievsky's *Encapsulate Composite with Builder* refactoring (from his 2001 *Refactoring to Patterns* draft, pp. 35–40) addresses clients that create nodes, link them, and validate a tree themselves. Move those assembly responsibilities into intention-revealing builder operations, then verify that the resulting tree and rendered output are preserved. Builder controls construction; Composite describes the resulting recursive structure.

Before rereading, explain how a booking-count builder could reuse `constructPlanner()` without building itinerary strings. Which methods would it implement, and who would retrieve its differently typed result? The key is to keep the director dependent only on the construction operations.
