# From a goal to a six-part check

## Translate a population target without losing requests

Consider a product search during peak traffic. The source is a shopper. The stimulus is submission of a product query. The environment is Friday peak with 10,000 concurrent users. The artifact is product search. The response is the matching results becoming visible. The measure is at least 95% within 200 ms and at least 99% within 500 ms. Those numbers illustrate a negotiation. In another system, justify proposed budgets from the user's next action, a known limit, current evidence or a stated assumption.

Represent the two targets as separate scenario IDs linked to the same functional requirement. Keep the same input and response in both. Each uses metric on-time, with threshold 95 and deadlineMs 200, or threshold 99 and deadlineMs 500. Preserve the workload's original deadline. Studio can observe extra deadlines. A 95th percentile among completed responses can look good while the system drops many requests. Ask whether the promise covers all eligible offers or only successful responses.

Concurrency alone does not define an arrival rate. Ask for the request mix, pacing or measured peak rate before assuming one workload. If the only output means “query accepted,” the model cannot yet measure visible results. Keep the conceptual artifact and response and identify the missing output. Map workload to an existing stimulus and target input. Omit milestone for completion or select an existing named observation for latency or on-time. Inspect checks on the candidate. Needs mapping, Needs target and Insufficient evidence demand different remedies.

## Match each claim to evidence

- A checkout target of 99.95% successful responses over every rolling 30 days excludes specified maintenance. A single time fraction of readiness misses the request denominator, rolling windows and exclusion rule. Preserve the actual requirement and explain what additional records a manual check needs.
- A rover surviving a dust storm, sending a beacon every six hours and resuming normal operations within one hour has distinct obligations. Separate them. Host energy over a window cannot establish battery charge under reduced solar input or a successful restart.
- “Add one sensor adapter without changing depth-image processing” is a precise structural constraint. Use manual verification with a sample adapter and a review of changed modules. A count of simulated messages would measure something else.
- “Minimize modifications” can rank designs even before a pass threshold is agreed. State the change task and what counts as effort. Keep it as a preference until the stakeholder chooses a limit.

Specify population, units, observation window, inclusivity, exclusions and a rationale. Preserve strict inequalities in prose when the automatic check is inclusive. Document the gap. Never silently weaken a promise to obtain a green check.
