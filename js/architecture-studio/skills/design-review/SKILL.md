---
name: design-review
description: Review responsibilities, contracts, patterns and tradeoffs.
---
Start with the stakeholder decision at risk. Follow a successful request and a plausible failure or change through the actual owners. At each handoff identify who knows the fact, who acts, who can enforce the invariant and how the caller learns the outcome. Use [design-review/ownership](references/ownership.md) when retries, authority or shared state matter.

Compare a small local change with the proposed mechanism. A Strategy helps when policies vary independently. An Adapter can isolate a changing representation. An event can separate publishers and listeners at the cost of indirect control, delivery obligations and uncertain completion. Check which cost the current scenario can tolerate.

Probe one assumption that could reverse the choice. For timing, increase offered demand. For recovery, remove a shared dependency. For a change request, trace the edits and coordinated releases it forces. A dependency count alone cannot identify which decision leaks across the boundary.

Lead with the recommendation, the evidence that supports it and what would change your mind. Distinguish a demonstrated violation from missing evidence. If a simulation can only observe message delivery, propose a separate test for any business guarantee such as a durable reservation.
