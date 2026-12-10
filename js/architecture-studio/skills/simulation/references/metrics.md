# Read measures at the right scope

Use read_studio source result with path ["simulated","workloads","0"] for the first workload. Verify its id before interpreting the fields. Select deeper fields as needed. The retained trace can be truncated and only explains the first replication.

- Reconcile arrivals with observed + lost + pending. Latency mean and p95 in ms summarize observed completions. Losing slow requests can make both look better. Throughput counts completions per second in the observation window.
- On-time uses eligible offers with a full deadline window, including lost eligible requests. Finishing exactly at the deadline counts. Only latency and on-time scenario checks allow named milestones. Compare the same output in both runs.
- Readiness is a time fraction. Recovery averages completed repairs in ms. With no completed repairs report insufficient evidence. Scenario percentages use 0 to 100 even when the underlying estimate is a fraction.
- Energy is measured in joules for all hosts during the observation window.

For stochastic runs inspect replication count and available interval bounds. If they straddle the target, describe the uncertainty even if the point estimate passes. An observed p95 alone gives no confidence bound. Repeating deterministic runs adds no evidence.

## Read results by event type

A workload whose mix names two or more types has `byEvent`: one row per arriving type, in mix order, with arrivals, observed, lost, pending, eligible, onTime, deadlineProbability and latency. The rows add up to the workload's counts. Report a type's on-time share with its interval when the overall share hides it. A workload with `completionEvent` counts only an emission of that type or a subtype as completion. `excludedCompletions` counts, by type, the requests that sent only other types at the completion output and never completed; they are among the lost. A milestone with `event` observes only that type. Changing a milestone's type or the completion type changes the question, so do not compare those measures across the change. Reordering a mix offers the same load; changing a share does not.

## Reconcile a result before interpreting it

Suppose 100 offers have a full 200 ms deadline window. Ninety finish in 100 ms and ten are lost. The observed p95 is 100 ms, yet only 90% are on time. A 95% on-time target fails. If those ten were instead offered too late to have a full window, they would be excluded from deadline eligibility. They can still affect other counts. With no eligible offers, report insufficient evidence.

For multiple milestones, count the first observation per original request at each output. Check repeated emissions separately. A fan-out can create many deliveries from one offer. Do not add milestone counts as if they were distinct requests. Inspect request class filters and the modeled path before interpreting a missing observation.

At equal instants, Studio processes failures and lifecycle changes before service finishes, then settlements and feedback, then deliveries and arrivals, then timeouts. A delivery exactly at the deadline qualifies. A crash at a scheduled finish can abort the job. Time is rounded to whole nanoseconds on entry.

When every stochastic replication succeeds, the interval can still admit a material failure rate. Use the reported bounds and the replication count. An all-success sample cannot certify a long-term availability promise. Distinguish the Studio check on the point estimate from how confident a stakeholder should be. Avoid claiming statistical significance from overlapping or disjoint marginal intervals alone.
