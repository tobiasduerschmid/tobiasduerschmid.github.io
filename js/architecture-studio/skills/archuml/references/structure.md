# Structure and placement

For runtime structure use components and label each relationship by its contract. Use --> for directed usage, ..> for dependency and -- for a plain link. An arrow here describes a possible relationship. Show the order of actual messages in a sequence instead.

```archuml-component
@startuml
caption: Both consumers depend on delivery from the same broker.
component Broker
component Display
component Archive
Broker --> Display : delivers cues
Broker --> Archive : delivers cues
@enduml
```

For placement use archuml-deployment and declare each host with node "Host" as host <<device>> followed by a braced block containing the deployed component or artifact declarations. Connect hosts with labeled communication paths. For source dependencies use archuml-class with package declarations and ..> arrows.

For a port-level repair, declare ports inside their owning components and use their aliases as the endpoints. Use distinct aliases when several owners have a port with the same human-readable label. Avoid a component-level arrow in addition to a port-level arrow for the same binding. Check the component section of the reference for the direction each port supports.

Make the caption name the inference the diagram supports. In the broker example, sharing a broker is a possible common dependency. Establishing that both consumers fail together would also require a failure model, buffering rules and placement evidence.
