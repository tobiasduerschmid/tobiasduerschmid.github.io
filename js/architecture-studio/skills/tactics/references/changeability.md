# Evaluate a change before choosing a boundary

Pick one representative change, perform or walk through it, then repeat with a nearby variation that could defeat the proposed abstraction.

## Modifiability and extensibility

For a new depth sensor, require one adapter and no edits to image processing. Trace who knows the vendor format, units, timestamps, calibration, error representation and configuration. Hiding only the vendor call leaves coupling if downstream modules branch on vendor codes. Translate at the boundary and test a changed unit and a missing value. If the new sensor has different semantics, establish whether the common contract can represent them before adding a lossy adapter.

For a tax rule change, identify the policy owner and inspect payment and invoice dependencies. Count affected modules, deployments and coordinated changes. Keep staff time separate from code impact. A one-day estimate requires a team and a defined task. A table-driven policy can reduce code edits while increasing validation, rollout and rollback responsibilities.

## Testability

Separate controllability from observability. In the booking example, force a provider timeout through an injectable boundary. Observe whether the booking becomes pending and which request the system sent. A stub can supply the indirect input. A spy can record the indirect output. Verify a second attempt and the final business effect when the first outcome is unknown. A test of internal call order alone can miss an actual duplicate booking.

## Verification

Write a manual scenario naming the developer, change request, starting version, affected artifact, expected modification and allowed impact. Record assumptions about existing interfaces and team knowledge. Validate with a representative change or contract test. Simulation may expose the cost of a remote boundary. A faster simulation cannot establish an easier change.
