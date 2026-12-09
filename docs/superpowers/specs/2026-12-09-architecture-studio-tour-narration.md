# Narration for first-design, rewritten to explain (2026-12-09)

Owner: "the voiceover should be an explanation of what is happening and why, not just purely an audio description of
what is being typed"; his counter-example: "Under Ports, the starter's receive becomes place, and send becomes charge,
each carrying an Order — is not educational".

## What the narration teaches

1. **Each view answers one question about the design.** A step opens with that question and with why it comes now.
2. **The model of the run.** Step by step the listener learns what the simulation will do with what we enter: a rule
   is executed once per order; a connector's type decides whether the sender waits; a host's lanes decide who takes
   turns; the workload sets everything in motion; the scenario's measure is read off the run.
3. **Reasons for the example's decisions,** each as a question the listener can answer before the tour does.
4. **Where it is done,** once per kind of operation, inside the sentence that gives the reason. Typed values are not
   read out unless the reasoning needs them (50, 250, 600, 900, 1,000, 95, 300 and the results).

Every `say` below is to be used as written. Change words only where a rule check forces it (an anchor, a label, editing
that outlasts speech), keep the meaning, and list each change. Anchors: put each action on the phrase in **bold**
(bold marks anchors only; it is not part of the text). Where no anchor is marked the action is the cue's first.
A ringed or pressed control whose label the text does not say gets `unspoken: the reason, not the label, is spoken`.

Structural changes against the script as it stands:
- `requirements/path-requirements` is folded into `where-things-are` (rings: views, Properties, path, the path's step
  Requirements).
- `types/checkout-responsibility`: nothing is typed. The purpose and the three responsibilities appear at once on the
  marked words; Add responsibility is ringed.
- `architecture/name-and-type`: only the name. The choice of Blocking call moves into `blocking-call`.
- `architecture/hand-over-mail` is folded into that step's `your-turn`.
- `deployment/lanes` is removed; lanes are explained in step 8's turn, where they are used.
- `workload/deadline`: only Completion deadline is ringed.
- `run/verdict`: no ring on the path.
- `improve/new-version`: no ring on the Version control. `improve/what-queued-means`: no action; the ring of the cue
  before it stays.
- `next/tactics`: the catalog is not opened. The path and its button Open styles and tactics are ringed.

Length: about 2,200 words, 13 to 14 minutes with pauses. Do not add words beyond what a rule check needs.

## Step 1 · requirements

**welcome**
In this tour we design the checkout of an online bookshop. A customer places an order, the card is charged, and a
confirmation mail goes out. We build the design, run it, find out why it is too slow, and fix it with one decision.

**where-things-are**
First, the screen. **The row of views** runs along the top; each view answers one question about the design.
**Properties** shows the details of what we select. **The design path** lists the steps of a design and offers the
next one. It starts with **Requirements**: what must the system do?

**functional-requirement**
A functional requirement names one thing the system must do, and says nothing yet about how well. **We press +
Functional requirement** and write ours as **its Title**: a customer can place an order and pay for it. The
confirmation mail is a separate capability and will get its own requirement. **We press Save functional requirement**:
this is FR-1.

**quality-scenario**
How well must it do that? A quality attribute scenario answers in a form that can be tested. **We press + Quality
attribute scenario**. **Its quality attribute** is performance, and it belongs to **the functional requirement** FR-1.
**The source of stimulus** is a customer, and **the stimulus** is what the customer does: place an order. **The
environment** fixes the conditions, because a design can pass on a quiet day and fail on a busy one: one order per
second. **The affected artifact** is the part that must respond, the checkout, and **the expected response** is to
confirm the order. Last, **the response measure**, the part a run can check: Requests on time, **at least 95
percent**, **within a deadline** of 1,000 milliseconds. **Stimulus workload** stays at Link later: nothing produces
orders yet. **We press Save quality attribute scenario**: QS-1.

**scenario-is-the-test** (ring QS-1)
QS-1 is the test this design has to pass. Its card says Needs mapping: it is not yet tied to anything that can run.

**your-turn**
Your turn. The confirmation mail needs its own requirement. Press + Functional requirement, describe the mail in your
own words, and save. The check turns to Done. Continue always works: the tour finishes what is still open.

## Step 2 · types

**types-path** (ring the path's step Component types)
We know what the system must do. What is it made of? The path's second step is **Component types**. A component type
describes one kind of part and how it behaves.

**define-checkout**
**We press Components** in the row of views, and in the path, **Define a component type**. The Studio adds a type with
a starter rule, so that even a new type can run. **Under Component type ID** we name ours Checkout. In Properties,
Enter saves a field.

**checkout-responsibility** (ring Add responsibility; the purpose and three responsibilities appear at once)
Its purpose and responsibilities say what the type is there for. They are added with **Add responsibility**, and
**here they are**. They do not change the run. They keep the design honest: every port and rule should serve one of
them.

**checkout-ports**
A port is where a component takes something in or hands something on. Connectors attach only at ports, so a port's
name should say what passes through it. **We open Ports**. Orders are placed here: **the input port** becomes place.
The type asks for the card to be charged: **the output port** becomes charge. Two ports, named for what they carry.

**checkout-rule**
Now its behaviour. A rule says what happens when something arrives at an input port: how long the component works on
it, and what it sends afterwards. The run executes this rule once for every order. Recording an order is quick, so
**it works for** 50 milliseconds. **With Add output** we give it **a port for the mail**, **and one more**, to say
that **the order is confirmed**. That makes three outputs.

**checkout-rule-reads** (ring Rule for place)
The rule for place now reads as a sentence: when place arrives, it works for 50 milliseconds, then sends charge, mail
and confirmed. Mind the order: confirmed comes last, after the mail. We will meet that again.

**payment-and-mailer**
Two more kinds of parts are needed. New types come from **Elements**, Add Component type, and are filled in the same
way, so **here they are**. **We select Mailer**: **its rule for mail** says that sending a mail takes 600
milliseconds. **We select Payment**: **its rule for receive** is still the starter rule. That one is yours.

**your-turn** (show the type Payment)
Your turn. Charging a card takes a quarter of a second: select Payment and set it works for to 250. Then open Ports and
rename its ports to charge and charged, to match Checkout's charge port. Each check turns to Done.

## Step 3 · architecture

**architecture-path**
Types say what kinds of parts exist. The architecture says which parts this system has, and who talks to whom: **the
path's next step, Architecture**. **We press Architecture** in the row of views.

**instance-of-a-type** (ring the build bar)
A component is one running part of a type, with its own name and its own queue. Components come from the build bar.

**place-checkout**
**We press Components** in the build bar, **then Add Checkout**. The Studio places one component of the type Checkout
and calls it checkout1.

**rename-checkout**
**We press Close Components**. Results are reported by component, so **under Instance ID** we give it a name we will
recognise: **the component checkout**, of the type Checkout.

**place-others**
The components payment and mailer are placed and named the same way, and **here they are**.

**connect-charge**
A connector carries what one component sends to another, from a port that sends to a port that receives. **We press
charge on checkout**, the status line asks for an input port, and **we press charge on payment**. **The Studio calls**
the connector connection1.

**name-and-type** (only the name)
**Under Connector ID** we name it for what it carries: charge-card. More important is its Connector type: what does
the sender do after sending? The Studio starts with Queued: hand over, and go on. Is that right here?

**blocking-call** (ring Connector type; choose Blocking call on the marked words)
No. The checkout may confirm an order only once the card is charged, so it must wait for payment's answer. **We choose
Blocking call** under Connector type: the caller waits until the callee has finished.

**your-turn** (show the port mail on checkout)
Your turn: the mail connector. Our first design does the simple thing and waits for the mailer too, as code that just
calls a send function would. Press mail on checkout, then mail on mailer, name the connector send-mail, and make it a
Blocking call. Three checks turn to Done.

## Step 4 · deployment

**path-defaults** (ring the path's steps Workload, Availability, Deployment)
The path now says **Workload**. It passed over **Availability** and **Deployment**, whose defaults let a design run
early: nothing fails, and everything shares one automatic host. We change the second now, because where a component
runs decides what it has to share.

**deployment-view**
**We press Deployment**. A host is a machine, and **all three components** sit on the automatic one, Host1.

**rename-host**
That is where the shop's own software runs, so **we select Host1** and, **under Host ID**, call it ShopServer. The
components stay on it.

**add-host**
Payment runs at the payment provider, on a machine of its own. **We press Add Host** and call the new host
PaymentServer. MailServer is added the same way, and **here it is**.

**move-payment**
Now each component goes where it belongs. **We select the component payment**, and **under Assigned host** we choose
PaymentServer.

**your-turn** (show the component mailer)
Your turn. The mailer still sits on ShopServer. Select the component mailer, and under Assigned host choose
MailServer. The check turns to Done.

## Step 5 · workload

**workload-path**
The design is complete, and nothing happens in it yet. A workload sets it in motion: where requests arrive, how often,
and when one counts as done. **We press Workloads**, **the path's next step**.

**add-workload**
**We press Add Workload** in the build bar and name it for who causes it: **under Workload ID**, customers. This is the
stimulus of our scenario.

**arrives-and-completes**
**Arrives at** is where each order enters: checkout's port place, which the Studio has already picked. Completes at is
the moment an order counts as done. For the customer that is the confirmation, so **under Completes at** we choose
checkout.confirmed. The time between the two is the order's response time.

**arrival**
How often? Customers keep no schedule, so **under Arrival pattern** we choose Stochastic, random arrivals. **The
Interval** of 1,000 milliseconds is then only an average: one order per second, sometimes two close together.
Remember that.

**deadline** (ring Completion deadline only)
The Completion deadline says how long an order may take and still count as on time: 1,000 milliseconds, as QS-1 asks.

**stop-before**
One detail keeps the count fair. A run lasts 70 seconds, and an order arriving at the very end cannot finish. So **we
open Arrival window and request class**, and **under Stop before** we end the arrivals at 60 seconds.

**link-scenario**
Now the scenario can be tied to the design. **We press Requirements**, **select QS-1**, and **press Edit**. **Under
Stimulus workload** we choose customers: the scenario's stimulus is now this stream of orders. **We press Save quality
attribute scenario**.

**can-be-judged** (ring QS-1, then the path's step Simulate)
**QS-1 now says** Ready to run: its stimulus is the workload, its response the confirmation, its measure the share of
orders on time. The path has reached **Simulate**.

**your-turn** (show Run simulation)
Your turn, in two parts. First predict. One order needs 900 milliseconds of work and may take 1,000. Will 95 percent
be confirmed in time? Choose an answer. Then press Run simulation and see.

## Step 6 · run

**verdict** (ring the Results view, then Quality attribute scenarios)
The run played the workload through the design eight times, each with different random arrivals, so that one lucky
minute cannot decide. **It opened the Results view**. **Under Quality attribute scenarios**, QS-1 is missed: 63 of 483
orders were on time. Not 95 percent. 13.

**where-the-time-goes** (ring the row checkout)
Why? **Where the time goes** shows what the component checkout does with an order. Mean processing is the 50
milliseconds of its own work. Mean blocked in calls is about 850: 250 waiting for payment, 600 waiting for the mailer.
For all that time it cannot take the next order.

**why-orders-wait** (ring the cell Mean waiting)
So every order keeps checkout busy for 900 milliseconds, and orders come once per second, at random. When two arrive
close together, the second waits, and before the queue is empty the next one is there. **Mean waiting** is about 2,200
milliseconds: twice the deadline, before checkout even starts.

**results-overlay**
**We press Architecture**, **open Overlays**, and check Results: an overlay brings the facts of another view onto the
diagram, where the decisions were made. **Beside checkout**: 483 served, wait about 2,200 milliseconds, work 50.

**your-turn** (show the component checkout)
Your turn. The component checkout is blocked for most of every order. Which one decision would you change first, to
meet QS-1? Choose an answer; each tells you what it would do.

## Step 7 · improve

**improve-path** (ring the path's steps Availability, Improve)
The path points at **Availability**, which this tour leaves at its default. **Its last step, Improve**, is open.
Improving a design is an experiment: change one decision, keep everything else, and compare, so that we know what made
the difference.

**new-version**
An experiment needs the original to compare with. A version is a copy of the design that we can change while the
original stays. **We open the Menu**, **press New version from this one**, **name it** for the decision we are about
to make, queued, and **press Create version**.

**select-send-mail**
Which decision? The longest wait is the 600 milliseconds for the mailer. Must the customer wait for the mail? QS-1
asks only that the order is confirmed in time. So **we select the connector send-mail**. **Its Connector type** is
Blocking call: that is why confirmed comes after the mail.

**what-queued-means** (no action)
The other choice is Queued. Then checkout hands the mail over and goes straight on to confirm the order, while the
mail waits in the mailer's own queue.

**your-turn** (show the field Connector type)
Your turn. Make the decision: with send-mail selected, set its Connector type to Queued. The check turns to Done.

## Step 8 · judge

**open-comparison**
Did it work? We do not guess; we compare. **We press the Version control**: its list is where we switch between main
and queued. **Then Compare versions**, **and Run and compare**. Both versions run under the same workload with the same
random arrivals, so any difference comes from our one decision.

**comparison** (ring Quality attributes by version)
Quality attributes by version puts them side by side. The row QS-1 reads Missed for main, and Met for queued, at 100
percent.

**share-and-latency** (ring the row On-time share, then the row Mean latency)
**The row On-time share** goes from 13 percent to 100. **The row Mean latency** falls from 3,082 milliseconds to 370.
Why so much, from one connector? In queued, an order keeps checkout busy for 300 milliseconds instead of 900, so its
queue has time to empty.

**one-decision**
One decision, in a version of its own, judged by a comparison: that is the method. And nothing got worse, as far as
this design measures.

**your-turn**
Your turn: the whole loop, with a rival idea, more capacity. A host's Processing lanes say how many of its components
can work at once. From main, make a version called lanes, give ShopServer two Processing lanes, and compare all three.
Then answer: did the second lane change the result?

## Step 9 · next

**tactics** (ring the design path, then its button Open styles and tactics)
From here on, **the design path** is a loop: change one decision in a new version, run, compare. Decisions known to
work have names: tactics. **Open styles and tactics** lists them, each with what it helps and what it costs. What we
did by hand is one of them: Introduce concurrency.

**what-is-missing**
One requirement is still untested. **We press Requirements**: **FR-2**, the confirmation mail, has no quality
attribute scenario, so nothing measures whether the mail still goes out in time. That, and a mailer that fails, is the
second tour.

**your-turn**
Your turn. Three questions, to answer from memory. Then press Open the Studio and model a small system of your own;
the design path will guide you.
