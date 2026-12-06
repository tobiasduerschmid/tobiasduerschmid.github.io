# Trace one outage to recovery

Start with a workload's required service path. Inspect failureAssumptions, including shared hosts, and the run's readiness, service losses and completed repairs. Use read_studio source assumptions for omitted laws. With no relevant failures, propose credible failure and repair assumptions first. A fault-free sample offers little evidence about recovery.

A watchdog suspects a fault after a missed check. Ping/echo tests a round trip through the receiver's queue and handler. Budget the timeout for both trips, waiting and execution. A heartbeat travels one way. Allow for its period and variation in delivery delay. A busy but healthy receiver can trigger unnecessary restarts. Compare these with detection delay and time spent starting up.

Report-only leaves a crash unrepaired. Restart can restore a crashed component on a working host after startup. Neither action repairs an unavailable host. Check the watchdog's own placement. Replicas on one host share that outage. Before recommending separation, verify routing can reach a surviving replica and account for added network delay and energy. Studio dispatch uses its own health information.

Compare readiness with on-time service under the same faults. A path can be ready while individual requests miss their deadline.

## Work the timing and failure cases

- Ping/echo requires a positive timeout shorter than the interval. At 10 ms travel each way, 30 ms worst assumed waiting and 5 ms handling, an echo can take 55 ms. An echo arriving exactly at the timeout counts. A rejection still waits for the timeout. If the bound is credible, an interval of 100 ms and timeout of 60 ms leave 5 ms margin. A crash just after a successful check can cost nearly another interval plus timeout. Inspect queue tails before promising a bound.
- Heartbeat requires a timeout longer than the interval. With a 100 ms period and travel times between 5 and 30 ms, successive arrivals may be 125 ms apart. In Studio the serving component sends immediately and periodically without queueing or processor time. Silence tests liveness. A heartbeat can continue while application work is badly delayed. Contrast this with the queued echo handler.
- The watchdog must itself be serving. After a restart it initially trusts its targets. Check startup grace, overlapping monitors and the configured action. A restart of a healthy component can abort work. A crash discards queued and running work, timers and local state. Starting components reject arrivals. Check lost work and wrong suspicions along with completed repairs, including failures still undetected at the horizon.
- Live dispatch can already exclude a failed component immediately. A watchdog can restore it later. Sampled routing may use stale information. Identify which mechanism accounts for any improvement. Host repair restarts its components. Exact host laws assume independent exponential failure and repair and have limited scope when components can crash.

Readiness is a time fraction. Reliability over an interval asks whether the service remained uninterrupted. Frequent short outages can yield high readiness with poor uninterrupted service. Name the stakeholder's measure before choosing evidence.
