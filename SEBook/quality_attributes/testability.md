---
title: Testability
layout: sebook
---

**Testability** is defined as the degree to which a system or component can be tested via **runtime observation**. It determines how hard it is to write effective tests for a piece of software. Testability is an essential design-time concern that developers often ignore, although **testing can account for 30% to 50% of the cost of developing a system** {% cite Bass2012 %}.

#  Controllability and Observability
Testability is the combination of two measurable metrics: **controllability** and **observability**.

*   **Controllability** measures how easy it is to provide a component with specific inputs and bring it into a **desired state** for testing. If you cannot force the software into a specific scenario or condition, creating an effective test is impossible.
*   **Observability** measures how easily one can see the behavior of a program, including its outputs, quality attribute performance, and its **indirect effects on the environment**. Tests rely on observability to verify whether functionality conforms to the specification.

A major challenge occurs when a system depends on external components, such as a booking system interacting with a **Global Distribution System (GDS)**, the shared system through which travel agencies book airline flights. In these cases, developers must control **indirect inputs** (responses from external services) and observe **indirect outputs** (requests sent to external services). Verifying these requires specific design patterns to maintain controllability and observability without actually "buying flights" during every test run.

# Designing for Testability
Designing testable software requires proactive architectural decisions. Many principles that improve other qualities, such as **changeability**, also improve testability.

*   **[SOLID Principles](/SEBook/designprinciples/solid.html):** Smaller pieces of functionality, as mandated by the **[Single Responsibility Principle](/SEBook/designprinciples/solid.html#single-responsibility-principle)**, are much easier to test. The **[Interface Segregation Principle](/SEBook/designprinciples/solid.html#interface-segregation-principle)** reduces effort by creating smaller interfaces that are easier to mock or stub. Finally, the **[Dependency Inversion Principle](/SEBook/designprinciples/solid.html#dependency-inversion-principle)** makes it easier to inject test doubles, because modules depend on abstractions (interfaces) instead of concrete implementations.
*   **[Test Doubles](/SEBook/testing/testdoubles.html):** To address controllability of inputs, developers use **[test stubs](/SEBook/testing/testdoubles.html#test-stub)** to provide pre-coded answers. To observe indirect outputs, **[test spies](/SEBook/testing/testdoubles.html#test-spy)** or **[mock components](/SEBook/testing/testdoubles.html#mock-object)** are used to verify that the correct messages were sent to external systems.
*   **Architectural Tactics:** Testable designs **minimize cyclic dependencies**, which otherwise prevent components from being tested in isolation. They also provide ways to manipulate configuration settings easily and ensure all component states can be accessed by the test.

# Testing Quality Attributes
Testability extends beyond functional correctness to include the verification of **quality attribute scenarios**.

*   **Reliability:** Systems like **Netflix** test reliability by "killing" random services (a controllability challenge) and observing how the rest of the system is impacted (an observability challenge). This often involves **fault injection** via test stubs.
*   **Performance:** Developers can inject **latencies** into connectors or components to analyze the impact on the whole process. This often includes **stress testing** to see how the system behaves at its limits.
*   **Security:** This is tested by simulating attacks, such as **malicious input injection** or unauthorized requests, and measuring the time it takes for the system to detect or repair the breach.
*   **Availability:** Because observing 99.9% uptime over a year is impractical, developers inject faults in rare, high-load situations and **mathematically extrapolate** the system behavior to estimate long-term availability.

# Increasing Test Coverage
Because specifying the expected output for every input is costly (the **oracle problem**), advanced techniques are used to increase coverage.

*   **Monkey Testing:** This involves a "monkey" that **randomly triggers system events** (like UI clicks) to see if the system crashes or hits an undesirable state. While good for finding runtime errors, it cannot identify logic errors because it doesn't know what the correct output should be.
*   **Metamorphic Testing:** This samples the input space and checks if **essential functional invariants** hold true. For example, in a search engine, a query for "A AND B" should never return more results than a query for "A" alone {% cite Barr2015Oracle %}.
*   **Test-Driven Development (TDD):** In TDD, developers **write the test first**, implement the minimum code to pass it, and then refactor. Because every new line of production code is written in response to a failing test, the resulting design tends to be testable and modular. (TDD does *not* guarantee 100% coverage on its own. Untested branches and edge cases still slip through unless the test list itself is exhaustive.)

# Domain-Specific Testability
The approach to testability varies with the **risk profile** of the domain.

*   **Web Applications:** Testing is often visual and challenging to automate, requiring frameworks like **Selenium or Playwright** to simulate user clicks and assert element visibility.
*   **Spacecraft Software (NASA):** In high-stakes environments where a failure is unacceptable, testability is essential, because faults must be detected on Earth before launch. NASA employs **rigorous formal design reviews**, restricts language constructs (e.g., **no recursion**), and only trusts software that has been "tested in space".
*   **Startups:** For small teams, testability is a tool for **value proposition evaluation** (checking whether customers want the product). Startups often use "Wizard of Oz" approaches, in which a human secretly performs part of the system's work, to evaluate a concept before building it.

# Testability Quiz and Flashcards
{: #testability-review-and-practice }

Use these flashcards and quiz questions to check whether you can reason about controllability, observability, test doubles, fault injection, metamorphic testing, and the design choices that make software easier or harder to test.

{% include flashcards.html id="quality_attribute_testability" %}

{% include quiz.html id="quality_attribute_testability" %}
