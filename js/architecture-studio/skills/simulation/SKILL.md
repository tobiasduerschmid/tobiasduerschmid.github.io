---
name: simulation
description: Design controlled experiments, explain conflicting measures or assess uncertainty.
---
Identify the workload, stimulus, response and measure. Check read_studio source requirements for scenario mappings. On a blank design or missing path, explain the missing input or observable output and keep targets provisional. Do not simulate an unrelated workload to answer the question.

## Run a controlled comparison

Use the current result if it covers the question. Otherwise call simulate_design on baseline. Predict which measure should change and why. For a design experiment, use edit_design to create a separate draft, simulate its returned designId, then use read_studio source comparison on that ID. This requires both results and equal experiment settings. Hold workload, response, observation window, seed and replications fixed. A load sweep changes the environment, so compare matched designs at each load.

Use [simulation/metrics](references/metrics.md) to check eligibility, loss, pending work, interval bounds and milestones. Report the measured difference with units, the tradeoff and the largest remaining uncertainty. Only propose a draft when a change is requested.

## Challenge a surprising speedup

For sequential stages taking 4, 12 and 6 ms, a reported drop from 22 to 10 ms could mean the middle stage disappeared. Verify visited stages, filters, joins and response obligations. For parallel branches follow the critical path. With an arrival mix, compare each event type's row, not only the overall share: a workload can meet its target while one type misses it. Use a targeted trace to explain one request, then check aggregate evidence. A trace can be truncated and may cover only the first replication.
