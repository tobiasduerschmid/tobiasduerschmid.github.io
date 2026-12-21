---
title: Tools
layout: sebook
---

# Practice Across Tools

Use the combined flashcard deck below when you want a mixed review of the standalone tools material, then use the combined quiz to practice choosing and applying the right command, language feature, or workflow.

{% include flashcards.html id="tools" %}

{% include quiz.html id="tools" %}

# Shell Scripting

[Shell Scripting](/SEBook/tools/shell.html) teaches the command line as a composable programming environment: files, processes, redirection, pipes, scripting, exit codes, and regular-expression-powered text processing. The [Shell Scripting Tutorial](/SEBook/tools/shell-tutorial) turns those ideas into hands-on practice inside a Linux environment.

# Regular Expressions

[Regular Expressions](/SEBook/tools/regex.html) teaches Python's `re` syntax for searching, extracting, and validating text. The [basic RegEx tutorial](/SEBook/tools/regex-tutorial.html) introduces matching, character classes, anchors, and repetition, while the [advanced RegEx tutorial](/SEBook/tools/regex-tutorial-advanced.html) extends the work to groups, lazy quantifiers, and lookarounds.

The [Python RegEx Simulator & Debugger]({{ '/SEBook/tools/regex-simulator.html' | relative_url }}) lets you try your own patterns, inspect matches and captured groups, and investigate candidate starting positions with Python's `re` engine.

# Python

[Python](/SEBook/tools/python.html) is the scripting and automation language used throughout many SEBook examples, with emphasis on syntax, data structures, functions, modules, and idiomatic problem solving. The [Python Essentials Tutorial](/SEBook/tools/python-tutorial) builds fluency, and the [Python Debugging Tutorial](/SEBook/tools/python-debugging) practices debugger-driven fault localization.

[C++ Parameter Passing Lab](/SEBook/tools/cpp-parameter-passing-lab.html){: .sebook-reading-link} uses editable
storage diagrams to compare value copies, reference aliases, pointer parameters,
explicit copy-in/copy-out, macro expansion, and Python argument binding.

# Node.js

[Node.js](/SEBook/tools/nodejs.html) introduces JavaScript on the server: modules, asynchronous callbacks, event loops, package management, HTTP servers, and Express-style routing. The [Node.js Essentials Tutorial](/SEBook/tools/nodejs-tutorial) gives the same concepts a live coding path.

# React

[React](/SEBook/tools/react.html) teaches component-based UI construction: props, state, event handlers, conditional rendering, lists, and the mental model behind one-way data flow. The [React Essentials Tutorial](/SEBook/tools/react-tutorial) practices those ideas in a browser app.

# Git

[Git](/SEBook/tools/git.html) explains version control from the everyday commands up through the object model, branching, merging, rebasing, blaming, bisecting, stashing, and submodules. The [Git tutorial](/SEBook/tools/git-tutorial), [Advanced Git tutorial](/SEBook/tools/git-advanced-tutorial), [Visual Git tutorial](/SEBook/tools/git-visual-tutorial), and [Git playground](/SEBook/tools/git-playground) provide progressively more interactive practice.

# Java

[Java](/SEBook/tools/java.html) reviews Java for students coming from C++, Python, or JavaScript, focusing on classes, references, collections, interfaces, exceptions, and static typing. The [Java tutorial](/SEBook/tools/java-tutorial) provides a guided path through those differences.

# C Programming

[C Programming](/SEBook/tools/c.html) covers compilation, memory, pointers, arrays, structs, strings, and the places where C deliberately exposes machine-level details. The [C for C++ Programmers Tutorial](/SEBook/tools/c-tutorial) gives a focused warm-up for using C in systems and build-tool exercises.

# Make and Makefiles

[Makefiles and GNU Make](/SEBook/tools/make.html) explain dependency-based builds, targets, prerequisites, recipes, variables, automatic variables, and pattern rules. The [Make and Makefiles Tutorial](/SEBook/tools/makefile-tutorial) practices building and testing small C projects.

# Playwright

[The Playwright Tutorial](/SEBook/tools/playwright-tutorial) teaches end-to-end browser testing for React applications: navigating, interacting, asserting visible behavior, designing strong user-path oracles, and using the Spec Card to plan tests before coding.

# UML Tools

[The UML Editor](/SEBook/tools/uml-editor), [UML Playground](/SEBook/tools/uml-playground), and [ArchUML syntax reference](/SEBook/tools/uml-reference.html) support live diagram authoring. The [UML Class Diagrams in Python](/SEBook/tools/uml-class-diagram-python) and [UML Sequence Diagrams in Python](/SEBook/tools/uml-sequence-diagram-python) tutorials connect code to diagrams.

# Architecture Studio

Use [Architecture Studio]({{ '/SEBook/tools/architecture-studio' | relative_url }}) to edit a component architecture and simulate how it responds to workloads and host failures.

In an [Architecture Studio exercise]({{ '/SEBook/tutorials' | relative_url }}#architecture-studio-exercises) you repair a given architecture that misses what its stakeholders need. The first one is {% assign first_exercise_page = site.html_pages | where: "layout", "sebook" | where: "studio_exercise", "autograder-deadline" | first %}[Deadline Night at the Autograder]({{ first_exercise_page.url | relative_url }}).

# Supplemental Tooling

[Haskell](/SEBook/tools/haskell.html) explains pure expressions, types, recursion, higher-order functions, laziness, and persistent data through worked examples. Its three interactive tutorials turn those concepts into practice: [Expressions, Types, and Recursion](/SEBook/tools/haskell-tutorial), [Functions and Laziness](/SEBook/tools/haskell-functions-tutorial), and [Data and Persistent Programs](/SEBook/tools/haskell-data-tutorial).

[Prolog: Queries to Programs]({{ "/SEBook/tools/prolog-tutorial" | relative_url }}) develops the lecture skills used in CS 131 quizzes and exams through new scenarios: predict bindings and proof order, repair rules, then construct recursive list and route relations. Its fourteen steps include Parsons problems (putting given lines of code in the right order), graduated hints, optional checks, and independent programming tasks. Plan three sittings. [Prolog Lists and Search]({{ "/SEBook/tools/prolog-search-tutorial" | relative_url }}) offers further practice, including arithmetic, collected answers, and a playlist-search challenge beyond the main path.

[The Spec Card](/SEBook/tools/spec-card) is a fillable planning tool for end-to-end tests. Additional focused tutorials and demos, including [SQL](/SEBook/tools/sql-tutorial) and time-travel debugger demos for [Python](/SEBook/tools/debugger-demo) and [Node.js](/SEBook/tools/debugger-node-demo), support narrower practice paths when a course or lesson calls for them.
