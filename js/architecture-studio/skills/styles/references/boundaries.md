# Check the boundary against a change

A module layer restricts dependencies. A physical tier groups deployed elements. Name the allowed direction and any bypass rule, then trace one dependency and one runtime call separately. A call through an interface can run in the opposite direction from a source dependency.

For client–server identify who initiates a request and who owns the service contract. For peers check which participants can act in both roles. For a shared repository identify the authority for each update, concurrency assumptions and the effect of a schema change or an outage.

Splitting a service can isolate releases or scale one hot operation independently. Test the claim by tracing a representative change through consumers, shared data and deployment. Account for remote latency, partial failure and coordination. A new process boundary buys little if both sides still update the same schema and must ship together.

## Probe the proposed boundary

When porting a game to a handheld device, put the platform-specific input driver behind a stable input abstraction. If gameplay still imports a controller-specific event type, the dependency escapes through the interface. Moving that driver to another host leaves the dependency intact. Trace parameter types, errors, configuration and construction as well as calls.

For a replicated service, list writes as well as reads. Which replica assigns identifiers or resolves concurrent changes? Two services that share a data owner through a contract can evolve differently from two writers coupled to the same tables. An adapter can hide representation changes, but a unit or meaning change needs an explicit conversion rule. Use a migration and rollback example to test the boundary.

Before proposing a network split, compare a module boundary within one process on the same change task. Independent deployment is useful only if old and new versions can coexist during rollout. Simulated timing can price the extra hop. It cannot establish release independence.
