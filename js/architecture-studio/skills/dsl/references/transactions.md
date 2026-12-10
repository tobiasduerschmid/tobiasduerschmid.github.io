# Plan a valid, reviewable change

Start with the shortest literal excerpt that selects exactly one occurrence. Include an enclosing declaration or neighboring text when a property occurs more than once. Preserve whitespace and units. Each replacement sees the result of the previous one, so two overlapping finds can invalidate each other. Re-read the candidate before a second edit if the serializer may have normalized its text.

Keep dependent edits in one atomic call. When adding a component, define or reuse a type, match port directions and event types, bind the occurrence to a host, and supply all required attachments. Verify a workload can reach the desired output. When renaming an event type, also follow its parents, `EventSize` keys, `Is` guards, `As` sends, `Mix` entries and `Completion` and `Observe` filters. When adding a rule for a subtype, check that every type reaching the input still has exactly one most specific rule. When renaming, follow references through exposed assembly ports, connection endpoints, workload observations, role assignments and tactic targets. Check for name collisions in the specific scope.

For a failed validation, identify the first violated rule and its path. A failed call did not partially apply. Correct the request against the same source design. For a successful call use the returned designId for any further edit. Do not assume candidate numbers increase for a duplicate design.

Keep independent changes easy to review. State when a partial selection would break a binding or invalidate the evidence. Report the measured effect for the exact candidate that ran. A different selection needs its own check.
