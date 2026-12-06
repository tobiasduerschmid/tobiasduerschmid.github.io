# Story repair and acceptance examples

Treat all example policies as illustrative.

## Diagnose overlap before rewriting prose

The library already has browsable records with titles, authors and subjects. One story offers title or author search. A second offers author or subject search. Both include the same author-search criterion. Estimating them independently counts some behavior twice. The existing records make three useful slices possible. Offer separate title, author and subject searches. Move the author criterion once, preserving its ID if the existing record survives. Shared indexing code can serve all three.

For the author slice, write “As a library reader, I want to find books by author so that I can explore a particular writer's work.” Store only “library reader” in asA, “to find books by author” in iWant and “I can explore a particular writer's work” in soThat. The form supplies the sentence labels.

- Given the catalogue includes works by Octavia Butler and other writers, when the reader searches by author for Octavia Butler, then all matching records and no records by other authors appear. Checking one included title would let an unfiltered listing pass.
- Given the catalogue has no works by the named writer, when the reader searches for that author, then the result is empty and a clear no-match message appears. Distinguish an empty result from a failed search.
- Clarify whether co-authors, name variants or partial matches count only when the decision matters to scope. An invented matching algorithm can accidentally become a requirement.

If a new messaging product cannot yet send messages, a reply depends on earlier work. Combine a small send-and-reply flow or record the prerequisite. Renaming both stories cannot remove it.

## Choose acceptance boundaries

In a travel planner a traveler filters experiences by a maximum budget. With prices of $49, $50 and $51, applying a $50 maximum should keep the first two and exclude the third. The exact boundary reveals a strict-versus-inclusive mistake. Before adding taxes, currency conversion or rounding behavior, check what the stakeholder meant by price.

In the recipe example, confirming an ingredient swap should update the quantities. Saving a customized recipe should preserve the public original. A criterion that only verifies a “Saved” banner misses data corruption. Verify the personal copy after reopening and inspect the unchanged original. Give different triggers separate criteria so a failing observation has a clear cause.

Use Given for relevant state, When for one action or event and Then for independently observable consequences. A free-text criterion is appropriate for an invariant spanning multiple cases, such as preservation of the public recipe. Keep one representation per criterion. Avoid prescribing buttons, queries, internal calls or storage unless they are the actual contract.
