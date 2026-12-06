# Sequence interactions

A lifeline is an instance. Use participant id: Type even for a component. Reserve --> for a return to the caller of an outstanding synchronous -> call. A separate asynchronous acknowledgment uses ->>. Use loop [condition] or alt [condition] with else [condition] and close the fragment with end.

Keep each arrow label to an operation or event. For a recovery scenario, use a self-message such as worker -> worker : resumeProcessing() only if that operation exists. Put elapsed time, the measured target and any gap in coverage in the caption or surrounding prose. If only host repair was measured, leave backlog completion explicitly unknown.

```archuml-sequence
@startuml
caption: The desk can acknowledge acceptance before the display receives the cue.
participant client: Client
participant desk: CueDesk
participant display: Display
client -> desk : submit cue
desk --> client : accepted
desk ->> display : publish cue
@enduml
```

Read the sequence one message at a time. The first arrow starts a synchronous call. The second ends it. The third is a separate send. To guarantee display before acknowledgment, the desk needs evidence of display first. Merely moving “accepted” lower in the drawing cannot add that evidence to the architecture.

For a missed echo, draw a timeout path as an alternative. Give each branch a condition, keep replies within the branch that issued the corresponding call and mark the action taken on suspicion. A heartbeat originates at the watched component. Omit a preceding ping in that case. If the diagram explains an observed trace, avoid showing unexecuted alternatives as observed events.
