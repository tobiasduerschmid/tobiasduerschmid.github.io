# Follow a request through contention

Separate processing time, queue wait, blocking and network transit on the critical path. Look at offered arrivals, rejections, lost and pending requests alongside the latency of completions.

- A deeper queue can absorb a short burst when it drains before the next burst. It adds no service capacity and may increase tail latency. Check waitingAtEnd, rejected work and deadline success.
- For sustained saturation consider reducing work per request or increasing parallel capacity. Replicas sharing one busy host can still contend for its lanes. Verify dispatch, placement and any serial downstream stage. A named data connector can require explicit replica bindings.
- For a blocked caller inspect blockedBy to identify what holds its logical execution place. The processor lane is released between local tasks. A queued handoff can free the caller earlier. Preserve the original completion obligation with a branch observation and check queue overflow.
- For a link, compare fixed delay with payload transfer time. Changing bandwidth has little effect on fixed delay.

For an energy budget compare all hosts' joules over the same window and report useful completions. Lower energy after dropping more work can be a service regression. If computing joules per completion, identify the denominator and avoid attributing shared energy to one workload.

## Discriminate between plausible causes

Consider an uplink between two devices. A 1,000-byte frame at 1 Mbps takes 8 ms to serialize. With 5 ms fixed latency, an isolated transfer takes 13 ms. Doubling bandwidth saves 4 ms of serialization for that frame while the 5 ms remains. End-to-end savings may differ once queued transfers and downstream waiting change. Compare the link direction and request payload with the actual DSL.

For a burst, inspect the largest backlog and when it drains. The final queue can be empty even after earlier rejections. For sustained overload compare offered work per second with processing demand and capacity. A policy that drops expensive jobs can make completed jobs look faster. Preserve the eligible population and compare timely completions and loss.

For a cache hypothesis, compare hit and miss paths under a stated repetition pattern. A 90% hit rate still puts the 95th percentile among misses when all misses are slower. Check freshness and memory separately. Distinguish assumed branch probabilities from an observed hit rate.
