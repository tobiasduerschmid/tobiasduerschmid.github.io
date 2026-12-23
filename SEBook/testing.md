---
title: Software Testing
layout: sebook
---
When we build high-quality software, testing is an essential and widely used quality assurance activity. While other techniques like static analysis, model checking, and code reviews are valuable, testing is often the main activity of industry-standard quality assurance.

# Test Classifications

## Regression Testing
As software evolves, we must ensure that new features don't inadvertently break existing functionality. This is the purpose of regression testing: the repetition of previously executed test cases. In a modern agile environment, these tests are often automated in a Continuous Integration (CI) pipeline that runs them every time the code changes.

## Black-Box and White-Box
When we design tests, we usually adopt one of two mindsets. 
**Black-box testing** treats the system as a "black box" where the internal workings are invisible; tests are derived strictly from the requirements or specification, so that they don't depend on details of the implementation. In contrast, **white-box testing** requires the tester to be aware of the inner workings of the code, deriving tests directly from the implementation to ensure high code coverage.

## The Testing Pyramid: Levels of Execution
A good testing strategy requires a mix of tests at different levels of abstraction. The *testing pyramid* describes the usual mix: many fast unit and component tests at the base, fewer integration tests in the middle, and only a few slow system tests at the top.

These levels include:

* **Unit Testing**: The execution of a complete class, routine, or small program, written by one programmer or team, in isolation.
* **Component Testing**: The execution of a class, package, or larger program element that involves the work of several programmers or teams, often still in isolation.
* **Integration Testing**: The combined execution of multiple classes or packages to ensure they work correctly in collaboration.
* **System Testing**: The execution of the software in its final configuration, including all hardware and external software integrations.

# Interactive Tutorials

Three browser-based tutorials let you practice these ideas on live code:

* **[Testing Foundations](/SEBook/testing/testing-foundations-tutorial)**: assertions, equivalence partitions, boundary values, oracle strength, and testing behavior rather than implementation.
* **[Test-Driven Development (TDD)](/SEBook/testing/tdd-tutorial)**: Red-Green-Refactor with pytest, katas (short practice exercises), and AI-assisted TDD. Builds on Testing Foundations.
* **[Test Doubles](/SEBook/testing/test-doubles-tutorial)**: stubs, spies, mocks, fakes, the `unittest.mock` API, the "patch where the system under test (SUT) looks the name up" pitfall, and when *not* to use a double. Builds on Testing Foundations and TDD.

# Test Quality and Test Design

Before choosing a tool or chasing a coverage number, ask whether the tests are good evidence. Two pages of this chapter answer two separate questions:

* **[Test Quality](/SEBook/testing/testquality.html)** explains how to evaluate a whole suite: oracle strength, fault-revealing power, coverage limits, mutation testing, flakiness, and maintainability.
* **[Writing Good Tests](/SEBook/testing/goodtests.html)** gives a practical recipe for individual tests: behavior-focused names, small fixtures, strong assertions, systematic input selection, deterministic execution, and TDD as a rhythm of small verified steps.

# Testability

See [Testability](/SEBook/quality_attributes/testability.html) for the design choices that make software easier or harder to test.

## Practice

{% include flashcards.html id="testing_overview" %}

{% include quiz.html id="testing_overview" %}
