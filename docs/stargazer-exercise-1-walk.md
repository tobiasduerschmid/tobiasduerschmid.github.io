# Stargazer exercise 1, Dead Air, as five places: a walk as the student

Played on 21 December 2026 on a scratch build served at `http://127.0.0.1:4477/games/stargazer/`, in a muted Chromium, from the bridge to the end, with Kite's guide on ("Explain and guide"). Twice: by pointer at 1360 by 860, and by keyboard only (Tab, Enter, Space, arrow keys) at 375 by 812. I played as a student who has never seen the game, architecture vocabulary or Architecture Studio, and who knows only the opening film and what the ledger (`js/voidbound/exercises/dead-air-ledger.mjs`) holds at each moment.

At each beat: what I think is going on, what I expect next, what I am asked to do and whether I could tell where, and any word or fact on screen I had not met. The last column is what was changed, in the data where the text lives, where the screen and the student differed. The keyboard walk is `tests/stargazer-adventure-1.spec.js` ("a keyboard walk through all five places"); following Kite alone is `tests/stargazer-guide.spec.js`.

## Before the bridge

| Beat | What I think, what I expect | Asked to do, and where | Not met yet | Change |
|---|---|---|---|---|
| The opening film's bridge line ("…Then both oxygen controllers went dark.") | Both controllers died; the air is in trouble. | Nothing yet. | — | Not ours: the recorded line gives away what the breakers show later (D2). Listed for re-recording; the owner decides its words. |

## 1. Bridge

| Beat | What I think, what I expect | Asked to do, and where | Not met yet | Change |
|---|---|---|---|---|
| Arrival: "The bridge runs on reserve air; Mara calls from engineering." Objective: set the life-support alarm. | The air is on backup; I must set an alarm. | The things are buttons under the objective; Kite's overview asks me to press Next. | "life-support alarm": explained by the objective itself. | None. |
| Kite's overview (one question per place) | Five places, each with a question: a map of the job. | Next, or simply start: any press in the place now dismisses the overview. | — | Was: the overview stayed until Next, and hid every instruction behind it (a student who pressed a person first never saw "Ask them"). Kite now steps aside when the student acts in the place (`guide-view.mjs`). |
| "The alarm needs the crew's numbers. Ask them first." Ring on the captain. | I ask the captain; once he answered, the ring stayed on him, and I did not know to go to Mara. | Unclear after the first answer. | The captain's answer says "either rail fails" before anyone said what a rail is. | Split into two beats: "Ask Mara first." (ring on the intercom), then "Now ask the captain." Mara's reply names rail A and rail B first, so the captain's "rail" is met. |
| Mara: "The air stopped moving during the jump. Rail A had tripped. Rail B stayed live the whole time." | A rail is a power line that can trip; rail A did, rail B did not. | Ask the next question. | "spare" in her opening ("The spare came on during yesterday's drill"): a backup of something; fine for now. | None (D2 holds: nothing says both controllers lost power). |
| Mara: "The fans coast for ten ticks after their last command…" | 10 ticks of grace, counted from the last command. | — | — | None. "Added to your notebook" is an announcement only. |
| The captain's answer | At least one controller must stay on when either rail fails. | — | — | Kite's showed: "Their numbers are in." |
| Life-support panel, before the crew is heard | Rows say who knows instead of controls. | Ask them. | — | None. |
| Panel set and armed | Either rail, since the last command, 10 ticks. | Arm; Kite: "Set the alarm and arm it." | "Test against": read with Kite's "what a test causes", clear enough. | After Arm the answer and the next question were below the fold: the panel now brings its status line into view (focus stays on Arm). |
| Refusals: no count, from the failure, 9 (too early, D3), 11, rail A only, the program stop | Each says why, from my likely reason; Kite: "Read why the panel refused, then change that row." | The row to change is named. | — | None. |
| "Which quality does this alarm protect?" | Availability: the air must keep being commanded. | Choose on the panel. | — | None. |
| Leave: "Go to engineering" | Was gold from the start and looked like the next thing even before anything was done. | — | — | The leave button is plain until the place is done; pressed early it says what is missing and focuses it. |

## 2. Engineering

| Beat | What I think, what I expect | Asked to do, and where | Not met yet | Change |
|---|---|---|---|---|
| Arrival: "Engineering: Mara has reset rail A's breaker, and the fans turn again." | The air is back for now; I am to find what stops it. | Kite: "Mara has a bet. Take a side, then pull the breaker." Ring on Mara. | — | Kite's transition said what engineering is for twice ("Finding out: …" under it): said once now, without the "Finding out" prefix. |
| Mara's bet: "I bet it was the jump. Trip rail A again and the spare takes over." | She thinks the jump was special. I recall the fans coast 10 ticks. | Take a side (three buttons). | — | None. |
| Breaker panel before the pull | Two handles, rail B locked out; four lamps, all on, no wiring drawn. | Kite: "Pull rail A." (was "Pull rail A on the breaker panel.": the ring already says where). | — | None: no label says what hangs on which rail (D2). |
| The pull | Primary and spare controller go dark together: both were on rail A. The instrument shows the air stopping. The bet is settled under the lamps. | — | — | Kite's instrument introduction said "Each line of the instrument"; the instrument shows cells, so "Each cell of the instrument's strip". It used to be dismissed by the very press that showed it, so I never saw it: it now waits for my next action. |
| Loop schematic appears | Sensor, controller, fans, cabin air in a circle. | Kite: "Cabin air runs in a loop. Mark the part rail A took out." | — | None. |
| Mara: "So what took both controllers out?" | They share rail A. | Choose. | — | None. Kite: "What you watched has a name: fault isolation." |

## 3. Software bay

| Beat | What I think, what I expect | Asked to do, and where | Not met yet | Change |
|---|---|---|---|---|
| Arrival, objective "Keep the air moving whichever rail fails." | I will change the design. | Kite: "Tell me your plan before anything changes." Kite spoke of himself as "Kite" in his own panel. | — | Kite's instructions and notes are in the first person now ("Tell me", "my patch", "I say what I built"). |
| Design console | Architecture Studio, Deployment view alone, locked: boxes in boxes. Kite: "a box inside another runs on it." | Nothing to do until the plan. | The Studio's own labels ("site", "LAN", "device", "processing lanes", "Allocation") are not explained; Kite's line is enough to read the picture. The Studio is not ours to change. | The room's Design layout used to take over the place (the Kite column collapsed): the room now names no step in place mode. |
| Kite's plan talk: "Where does the second controller run?" | Second? Engineering's lamps said primary and spare. | — | "second controller" | Kite asks "Where does the spare controller run?", the rack's units are "Primary controller" and "Spare controller", like the lamps. |
| "Plan noted. The rack and the instrument are live." | Where is the instrument? | — | — | The rack holds the air instrument under its controls, so a setting and the run it gives are seen together; Kite: "Plan noted. The controller rack is live." The instrument is no thing of its own. |
| Rack: the spare's plug | I move the spare to rail B; the status says so and comes into view, with the run beneath. | Kite: "Plug in as your plan says, then cut each rail." | — | Kite used to say "The air holds on either cut" before I had cut rail B: the beat now waits for both cuts. |
| Readiness | "Warm spare" was already chosen before I chose anything, so pressing it did nothing and the beat never closed. | — | — | Nothing is chosen until the student chooses; the dial appears with a warm spare they chose. |
| Readiness status | "Longest wait 8 ticks" while the instrument below said 2 ticks (rail B cut). | — | — | "Warm spare: longest wait over both cuts 8 ticks, power 4 W." |
| Kite after readiness | — | — | "active/passive redundancy", which the table on the bridge uses as design names. | Kite's line names them: "Both deciding is active redundancy, a warm spare passive redundancy…" |
| Dial | 2 gives 6 ticks, 7 gives 12 and "past their 10". Kite: the cost of a short timeout is argued, not measured. | Optional. | — | None. |
| After the dial | Kite said "It showed: You said why it passes": a question I never met (it is asked only after a plan with another reason). | — | — | A stop a student never meets is skipped (`skipWhen`), so Kite says what the dial showed. |

## 4. Bridge again

| Beat | What I think, what I expect | Asked to do, and where | Not met yet | Change |
|---|---|---|---|---|
| Arrival: "The bridge: the captain wants your decision before Kite builds it." | I have to defend my design. | Kite: "Answer with your own numbers." | — | Was "wants it from you": now says what. |
| "The air holds now. What did you change?" → Tell him | Pressing it showed nothing: what did I tell him? | — | — | My line appears: "You Passive redundancy on two rails", the name the table uses. |
| "Show him the table" | The notebook's Designs page opens with every design measured. Its type was the browser's serif (the dialog sat outside the body in full screen). | Escape returns me to the captain's next question. | — | The notebook opens in the body and uses the game's type. |
| Cost, evidence, revisit | Chips "8 ticks", "4 W"; my runs listed; reverse if both rails fail. | — | "Cut rail A on …": engineering said "pull"; harmless. | None. |
| "Then that's the plan. Kite, build it." | Done here. | Leave. | — | Kite: "Your answers are now a decision record." |

## 5. The drill

| Beat | What I think, what I expect | Asked to do, and where | Not met yet | Change |
|---|---|---|---|---|
| Arrival: "Engineering, an hour later: your design is built, and Mara wants a drill." | Kite built it; something will be wrong. | Kite: "Mark the line my patch breaks." | — | None. |
| Kite's patch: "I started the spare on rail A, because that computer has more free capacity…" | Rail A again: the shared rail is back. | Mark a line, but the panel showed only labels ("Driver", "Decision"…) and sent me to the notebook. | — | Each line of my own record stands beside its key now. |
| Mara's drill | Kite rang Mara, but said "Watch Mara's drill on the breaker panel." | — | — | Kite rings the breaker panel. |
| "Which check should I run before we go live?" | Pull rail B passes; Kite: "A pass means the pull never caused the failure." Pull each rail fails on rail A. | — | — | After the catch Kite still asked which check, and still said a pass means nothing: a new beat "Ask me to repair it." follows the catch ("Your pull caught my patch."). |
| Repair passed, Kite's correction | Fixed; Kite counts from the cut. | "Dead Air is done. Continue to the bridge." | — | None. |

## At 375 px, by keyboard

- The five places on the rail were squeezed into one row and their names overlapped: the rail now wraps onto as many rows as the names need.
- Kite's sheet at the foot of the screen keeps the step scrollable above it; what he rings is never under it.
- Every thing, panel control, talk answer and the dial work by keyboard alone; the backdrop holds no control, and no place scrolls sideways.

## Kept, for the owner

- Reloading in the middle of a place returns to the same beat with every saved choice; a thing that was open is closed again, and a panel setting not yet armed (the alarm's rows before Arm) starts empty.
- The Studio's own words in the Deployment view (site, LAN, device, processing lanes, Allocation) are not explained in exercise 1.
- The Architecture view now comes back in the software bay once the spare runs on its own rail, not in engineering, which has no console.

## Word counts (D1, `place-model.mjs placeWords`)

899 silent words on the right path (limit 900), 388 spoken (limit 400), no new spoken line over 30 words, and before the first press in each place at most 34 silent words and no spoken line.
