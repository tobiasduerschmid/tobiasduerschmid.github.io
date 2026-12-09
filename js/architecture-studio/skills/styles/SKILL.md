---
name: styles
description: Choose a style or diagnose role, connector and scope violations using Studio profiles.
---
Choose the interaction or boundary that matters. For a saved claim, identify its profile and version, root or assembly occurrence, members, boundary and role bindings. Inspect expanded connections, including generated replicas. Suggested roles are hypotheses. Confirm that each binding fulfills its role.

Use the supplied profile definitions when available. Test a discriminating case such as two ready receivers, a prohibited bypass or a missing role. Check the declared open or closed scope before treating an external edge as a violation. Explain which check failed and show the specific route. Avoid widening the scope or changing a label just to silence a diagnostic.

Use [styles/coordination](references/coordination.md) for delivery, fan-out, pipelines or joins. Use [styles/boundaries](references/boundaries.md) for services, tiers, layers and shared data. A direct call from presentation to storage can bypass a required application tier. Compare restoring that intermediary with relaxing the rule, including the resulting dependency and latency.

Several styles can coexist. Name their scopes and boundary contract. A structural check establishes only the checked rules. Confirm timing, independent deployment and business guarantees with appropriate separate evidence.
