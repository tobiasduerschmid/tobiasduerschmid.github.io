---
name: tactics
description: Choose a quality tactic, check costs and preconditions against the Studio catalog.
---
Start from the stimulus, the promised response and its measure. Locate the cause in the current design. Predict how the proposed mechanism changes that cause, what it costs and which observation would refute the prediction.

Studio supports three replayable rewrites, increase-waiting-capacity, replicate-and-distribute and decouple-blocking. Check their order, target occurrence and effective values after elaboration. Host placement and watchdog configuration are separate modeling choices. Use the supplied catalog when available to distinguish executable changes from conceptual alternatives.

- Use [tactics/availability](references/availability.md) for failures, detection, recovery or shared hosts. A report-only watchdog detects faults without restoring service. If recovery must finish five seconds after a crash and detection takes two, only three remain for recovery and startup.
- Use [tactics/performance](references/performance.md) for contention, timing and energy. Buffering can absorb a burst. Sustained overload requires less demand or more effective capacity.
- Use [tactics/changeability](references/changeability.md) for modifiability, portability or testability. Give a concrete change exercise with an observable limit.

Compare alternatives against the same scenario before combining them. Check what still fails, including costs outside the simulator such as state coordination or stale cache entries. Keep a detection time, completed repair and successful service response distinct.
