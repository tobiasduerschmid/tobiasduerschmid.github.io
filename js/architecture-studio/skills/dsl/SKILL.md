---
name: dsl
description: Write or repair model DSL using the complete grammar and executable semantics.
---
Use the canonical System source in the snapshot. If dsl.nextOffset is non-null, call read_studio with source dsl, the same designId and that offset until the needed declaration is complete. A selected projection can use different keywords or omit owners. Use the supplied grammar, or read_studio source language if the grammar is unavailable. A diagnostic about unapplied text needs a correction to that draft.

## Localize the failure

Distinguish syntax, name resolution, architectural validity and behavior. Check delimiters before the first failing token. Resolve names within the owning type, assembly or occurrence. A valid attachment still needs a handler that emits the promised event. Verify the workload's actual completion output.

Use [dsl/transactions](references/transactions.md) to keep dependent edits atomic. Use edit_requirements for structured upserts. Use edit_design for literal replacements in the authored source. Neither edits the saved version. Read back the returned designId before proposing it.

## Event types

A message keeps its event type on every hop. `Event TimedOut Is Failed;` in the Library declares a subtype, and a type may have several parents. A port carries the most general type it accepts. An output connects to an input of its own type or a supertype, never the reverse. `Is Failed;` in an `On` block makes a rule for Failed and its subtypes; the most specific matching rule wins, after the state guard and before the request class. `Emit reply As TimedOut;` sends that type; without `As` the handled message passes on when it fits the output, else the output's type. `Mix T n %;` sets the arriving types, and `Completion e.o Is T;` and `Observe m At e.o Is T` filter by type. Every type that can reach an input needs a rule that matches it, and no type may match two equally specific rules. A type whose parents resolve to different sizes needs its own `EventSize`.

## Verify the effect

A type change affects every occurrence. An ordered tactic can supersede an authored property. Use read_studio source definitions to inspect effective behavior. After a move, verify direction, latency, payload and bandwidth. An omitted Links list uses the site network. An explicit empty list disables physical links. A changed observation point or fewer offers can make a result appear faster while changing the question.
