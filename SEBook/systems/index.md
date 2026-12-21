---
title: Systems
layout: sebook
---

# Systems

Real software does not run as one program on one machine. It runs across processes, machines, data centers, and continents; it stores state that must survive restarts and concurrent access; it communicates through networks that can delay, reorder, or lose messages. **Systems** is the study of the concepts every software engineer needs to reason about programs in this larger setting. The goal is to make sound choices about the parts of the stack that sit below your application, not to become a distributed-systems researcher.

This section covers three foundational topics: networking, data management, and security.

# Practice Across Systems

Use the master flashcard deck when you want a mixed review of networking, data management, and security vocabulary. Use the master quiz to practice choosing systems mechanisms under realistic trade-offs.

{% include flashcards.html id="systems" %}

{% include quiz.html id="systems" %}

# Networking
How computers communicate across networks: the layered model (application / transport / network / link), TCP vs. UDP, DNS, HTTP, TLS, and the operational decisions that follow from each. When to pick which protocol, what each layer does (and does not) guarantee, and how those guarantees shape the applications built on top.

[Read the article](/SEBook/tools/networking.html)

# Data Management
How software stores data reliably: why we use a **DBMS** at all, the **relational model** (tables, primary keys, foreign keys), **SQL** as a declarative query language, the four core **relational-algebra operations** (Join, Selection, Projection, Group-By), **transactions** and the **ACID** guarantees (Atomicity, Consistency, Isolation, Durability), and the **CAP theorem** that governs trade-offs in distributed databases. Also covers the **NoSQL** family of non-relational systems and when to pick one over an RDBMS.

[Read the article](/SEBook/systems/data_management.html)

# Security and Authentication
How to reason about whether a system *is* secure and what *kind* of failure it is when it isn't: the **CIA triad** (Confidentiality, Integrity, Availability), two of the most common web vulnerabilities (**SQL injection** and **cross-site scripting**), the **cryptographic primitives** every web app eventually relies on (symmetric and public-key encryption, digital signatures), **authentication** mechanisms (session cookies, JSON Web Tokens), and the design principles that shape secure systems (**Zero Trust**, **Open Design**, and the **Principle of Least Privilege**). Closes with a four-question template for building a **security plan**.

[Read the article](/SEBook/systems/security.html)
