# Choose the delivery contract

- Pipes and filters fit independent transforms of a stream. Trace the source, each transformation and the sink. Check direction and cycles against the chosen profile. A slow sink can block writers or cause drops, depending on the pipe contract.
- A competing queue assigns a job to one consumer. Publish–subscribe sends an event to each matching subscription. Replicating a subscriber can multiply deliveries and side effects. For one decode per frame, inspect how a receiver is selected before adding workers.
- Call–return gives a caller a correlated outcome but holds a logical execution place while waiting. Studio releases the processor lane between local tasks. Replacing the call with publication changes what the caller knows. If the user needs the display updated, keep a separate observed output for that effect.
- Fork–join needs a correlation key and a completion rule. Trace a slow branch, a missing branch and duplicate arrivals for one request. Check which jobs remain pending at the horizon.

In Studio inspect connector protocols, attachments, filters, queue limits and behavior on full buffers. Never infer durable delivery or exactly-once processing from an arrow.

## Read the connector as an ordered contract

Use the connector tables when available. Follow one item through the stages present. At a join, identify the original request and required branches. In a buffer, check whether capacity is shared or per receiver, whether in-transit items count and what a full buffer does. Distribution chooses recipients. Transfer adds delay. Delivery governs rejection, waiting or polling. A reply can hold the sender until settlement. One stage's success says little about later stages.

In a concert system the cue desk can finish as soon as it publishes while the display misses the cue. Measure display and archive separately. With a class filter, verify the offered class, matching subscriptions and excluded attachments. If a later join requires both branches, confirm the configuration can actually send each required class to both. Raising a timeout cannot create a missing branch.

A photo pipeline may branch into resizing and archiving after decoding. A fork is compatible with a broader acyclic flow. Inspect the selected profile's precise rule before marking it illegal.
