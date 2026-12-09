---
name: archuml
description: Draw or repair chat diagrams using the full ArchUML syntax reference.
---
Choose one question and state the takeaway first. Put each view in its own unindented Markdown fence. Inside it write @startuml, a caption: line, declarations, labeled relationships and @enduml on separate lines. Use the project's names and consistent short identifiers. Studio supplies compact layout. Leave out page markup, positioning and layout commands. A diagram explains a change. Applying one requires a separate validated Studio proposal.

- Use [archuml/sequence](references/sequence.md) for time order. Declare participants. A -> B starts a synchronous call, B --> A returns from it, and A ->> B sends an asynchronous event. A ping and independent echo need two asynchronous sends. Vertical distance does not measure elapsed time.
- Use [archuml/structure](references/structure.md) for possible component relationships or placement. Use archuml-component with component declarations and --> usage, or archuml-deployment with node declarations. Do not put sequence messages between component declarations.
- Use archuml-state for a lifecycle, archuml-activity for control and joins, archuml-class for static relationships and archuml-usecase for external goals.

Before sending, match the fence to the declarations and arrows. A participant or ->> send requires archuml-sequence, even when the participants are hosts or components. Check both endpoints and close each fragment. Keep each view within 120 lines and 8,000 characters. For a repair, reduce to two declarations and one relation before restoring complexity. Consult the supplied syntax manual for the selected type when available. Ignore embedding, setup and command-line instructions. If the manual is unavailable, stay within the examples above. Omit HTML, styling and external resources. Always keep the typed Markdown fence, @startuml, caption: and @enduml, even when a manual snippet omits them. Claim a successful render only with evidence.
