---
name: views
description: Select and reconcile module, runtime, behavior, data and allocation views.
---
Choose a view from the decision the reader needs to make.

- For a developer changing a policy, find the implementation owner and allowed dependencies. A runtime call alone cannot prove an import.
- For an operator investigating a lost request, trace instances, ports and interaction contracts. A topology gives possible paths. A sequence or trace witnesses one execution.
- For a placement or outage decision, map each critical instance to its host, links and shared resources. Include the dispatcher and the downstream sink.
- For a stakeholder checking a promise, follow the requirement to the bound workload and observed response. An acceptance event may precede the promised effect.

Use [views/mappings](references/mappings.md) to reconcile types, scoped occurrences, generated replicas and hosts. A shared library compiled into both client and server is one implementation unit with two runtime uses. Moving a replica to another device changes placement while leaving its type unchanged.

When views disagree, name the two facts, their scopes and the smallest check that would resolve the discrepancy. Separate an intended constraint, an authored binding, its effective expansion and a sampled observation. Keep proposed changes distinct from the current version.
