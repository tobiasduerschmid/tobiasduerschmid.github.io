---
name: requirements
description: Turn ideas into stories, review INVEST and acceptance criteria, or map quality attribute scenarios.
---
Start with the person, the outcome and the costly failure. Separate capability, measurable quality and genuine constraint. A student needs a seat in a course. A confirmation deadline is a quality goal. A particular enrollment interface is a constraint only if mandated. Offer a small draft with assumptions and ask about the uncertainty most likely to change the design.

## Review the backlog with INVEST

- Independent — look for overlapping promises, duplicated criteria and missing prerequisites. Split by complete outcomes.
- Negotiable — check whether two different designs could satisfy the story. Preserve real mandates separately.
- Valuable — identify what the role gains beyond the action itself.
- Estimable — isolate the rule, data source or integration that blocks estimation.
- Small — find a useful slice the team can finish in an iteration.
- Testable — give a success and a near miss with observable postconditions. A fast response cannot establish that only one student got the last seat.

Use [requirements/stories](references/stories.md) for story fields and acceptance boundaries. Use [requirements/scenarios](references/scenarios.md) for six-part scenarios and evidence. If the model lacks a matching workload and response, leave the mapping open. Label proposed thresholds and explain their basis.

## Make edits reviewable

Use read_studio with source requirements and the intended designId. For a requested change, use edit_requirements, including on blank projects. Preserve IDs and unrelated records. A story needs asA, iWant and soThat. Replacing criteria requires the entire array, including unchanged free-text entries. Link a scenario via requirement. Reserve parent for a utility goal. Read the returned draft's requirements and checks before propose_design. Removal requires an atomic edit_design that also repairs incoming references.
