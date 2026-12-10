// Contract tests of the Java Studio framework, compiled together with it in its package `studio` and run with `java`.
//
// Each connector class must keep the contract that docs/architecture-studio.md states under "Connector semantics",
// the same cases the Python framework's contract tests check. Every test waits on a condition (a future, a latch, a
// state it polls for), never for a fixed time. Exits with status 1 when a case fails. Run by
// scripts/check-architecture-studio-code-frameworks.mjs.
package studio;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.BooleanSupplier;

public final class StudioFrameworkContract {
    private StudioFrameworkContract() {
    }

    /** An item with a text, and the request class and id connectors read. */
    record Notice(String text, String requestClass, Object requestId) implements Item {
        Notice(String text) {
            this(text, null, 0);
        }
    }

    /** Records what it receives. `hold` keeps it busy with one item, so it cannot admit another, until `free`. */
    static class Recorder extends Component {
        final List<Object> received = Collections.synchronizedList(new ArrayList<>());
        private final CountDownLatch freed = new CountDownLatch(1);
        final Input<Object> onItem = new Input<>(this, received::add);
        final Input<Object> onHold = new Input<>(this, item -> await(freed));

        void hold() {
            admit(onHold, null);
        }

        void free() {
            freed.countDown();
        }

        List<String> texts() {
            synchronized (received) {
                return received.stream().map(item -> ((Notice) item).text()).toList();
            }
        }
    }

    /** Takes `workMs` per item, and records what it took. */
    static class Worker extends Component {
        final List<String> taken = Collections.synchronizedList(new ArrayList<>());
        final Input<Notice> onItem;

        Worker(long workMs) {
            onItem = new Input<>(this, item -> {
                taken.add(item.text());
                Tasks.sleep(workMs);
            });
        }
    }

    static class Asker extends Component {
        final Output<Notice> request = new Output<>(this);
        final List<String> replies = Collections.synchronizedList(new ArrayList<>());
        volatile boolean sent = false;
        final Input<Notice> onStart = new Input<>(this, item -> {
            request.send(item);
            sent = true;
        });
        final Input<Notice> onReply = new Input<>(this, reply -> replies.add(reply.text()));
    }

    /** Replies to each request once `go` opens, after `workMs`; or never, when it does not answer. */
    static class Answerer extends Component {
        final Output<Notice> reply = new Output<>();
        final CountDownLatch go = new CountDownLatch(1);
        final Input<Notice> onRequest;

        Answerer(boolean answers, long workMs) {
            go.countDown();
            onRequest = new Input<>(this, request -> {
                await(go);
                if (!answers) return;
                Tasks.sleep(workMs);
                reply.send(new Notice("re: " + request.text()));
            });
        }

        Answerer(boolean answers, long workMs, CountDownLatch go) {
            onRequest = new Input<>(this, request -> {
                await(go);
                reply.send(new Notice("re: " + request.text()));
            });
        }
    }

    static void wiredCall(Connector call, List<Asker> callers, Answerer callee) {
        for (Asker caller : callers) {
            call.role("caller").attach(caller.request);
            call.role("return_").attach(caller.onReply);
        }
        call.role("callee").attach(callee.onRequest);
        call.role("response").attach(callee.reply);
    }

    // The cases, one method each.

    static void aFullPipeBlocksItsWriterUntilItsReaderTakesAnItem() throws Exception {
        Connector pipe = new Pipe().with("capacity", 1);
        Output<Notice> writer = new Output<>();
        Recorder reader = new Recorder();
        pipe.role("writer").attach(writer);
        pipe.role("reader").attach(reader.onItem);
        reader.hold();
        writer.send(new Notice("a"));
        Thread second = new Thread(() -> writer.send(new Notice("b")));
        second.start();
        until(() -> second.getState() == Thread.State.WAITING);
        check(second.isAlive(), "the pipe holds a until its reader takes it, so the writer of b waits");
        reader.free();
        second.join(5000);
        check(!second.isAlive(), "the writer of b continues once the reader took a");
        until(() -> reader.received.size() == 2);
        equal(reader.texts(), List.of("a", "b"), "the reader gets the items in order");
    }

    static void anItemWaitsForAReaderThatIsNotAttachedYet() {
        Connector pipe = new Pipe();
        Output<Notice> writer = new Output<>();
        Recorder reader = new Recorder();
        pipe.role("writer").attach(writer);
        writer.send(new Notice("early"));
        equal(pipe.shared.held(), 1, "the pipe holds the item while it has no reader");
        pipe.role("reader").attach(reader.onItem);
        until(() -> !reader.received.isEmpty());
        equal(reader.texts(), List.of("early"), "the reader attached later gets it");
    }

    static void aFullQueueThatDropsLosesTheItemOfferedWhileFull() {
        Connector queue = new MessageQueue().with("capacity", 1);
        Output<Notice> producer = new Output<>();
        Recorder consumer = new Recorder();
        queue.role("producer").attach(producer);
        queue.role("consumer").attach(consumer.onItem);
        consumer.hold();
        producer.send(new Notice("kept"));
        producer.send(new Notice("dropped"));  // returns at once: the full queue drops it
        equal(queue.shared.held(), 1, "only the first item is held");
        consumer.free();
        until(() -> queue.shared.held() == 0 && !consumer.received.isEmpty());
        equal(consumer.texts(), List.of("kept"), "the item offered while full is lost");
    }

    static void eachItemGoesToExactlyOneConsumerAndTheConsumersShareTheWork() {
        Connector queue = new CompetingQueue().with("capacity", 8);
        Output<Notice> producer = new Output<>();
        List<Recorder> consumers = List.of(new Recorder(), new Recorder(), new Recorder());
        queue.role("producer").attach(producer);
        for (Recorder consumer : consumers) queue.role("consumer").attach(consumer.onItem);
        for (int index = 0; index < 6; index++) producer.send(new Notice(String.valueOf(index)));
        until(() -> queue.shared.held() == 0 && consumers.stream().mapToInt(each -> each.received.size()).sum() == 6);
        Set<String> received = new TreeSet<>();
        consumers.forEach(each -> received.addAll(each.texts()));
        equal(received, new TreeSet<>(List.of("0", "1", "2", "3", "4", "5")), "every item arrives once");
        check(consumers.stream().allMatch(each -> !each.received.isEmpty()), "every consumer took a share");
    }

    static void anItemBindsOnlyToAConsumerThatAdmitsIt() {
        Connector queue = new CompetingQueue();
        Output<Notice> producer = new Output<>();
        Recorder first = new Recorder();
        Recorder second = new Recorder();
        queue.role("producer").attach(producer);
        queue.role("consumer").attach(first.onItem);
        queue.role("consumer").attach(second.onItem);
        first.hold();
        second.hold();
        producer.send(new Notice("job"));
        second.free();
        until(() -> queue.shared.held() == 0 && !second.received.isEmpty());
        equal(second.texts(), List.of("job"), "the first consumer to have room takes the item");
        equal(first.texts(), List.of(), "a busy consumer is passed over, and the item is chosen again on retry");
    }

    static void inABurstABusySlowConsumerTakesNoSecondItemWhileAFastOneIsFree() {
        Connector queue = new CompetingQueue();
        Output<Notice> producer = new Output<>();
        Worker slow = new Worker(300);
        Worker fast = new Worker(5);
        queue.role("producer").attach(producer);
        queue.role("consumer").attach(slow.onItem);
        queue.role("consumer").attach(fast.onItem);
        for (String text : List.of("a", "b", "c", "d")) producer.send(new Notice(text));
        until(() -> slow.taken.size() + fast.taken.size() == 4);
        equal(slow.taken, List.of("a"), "an item binds only when its consumer admits it");
        equal(fast.taken, List.of("b", "c", "d"), "the fast consumer takes the rest");
    }

    static void aFullBufferThatDropsTheOldestKeepsTheNewestItems() {
        Connector latest = new Connector(new Buffer("shared", 2, "drop-oldest"), new Distribute("one-ready"),
            new Transfer(0), new Deliver("poll", 1));
        Output<Notice> writer = new Output<>();
        Recorder reader = new Recorder();
        new Role(latest, "in", "input").attach(writer);
        new Role(latest, "out", "output").attach(reader.onItem);
        reader.hold();
        for (String text : List.of("a", "b", "c")) writer.send(new Notice(text));
        reader.free();
        until(() -> latest.shared.held() == 0 && reader.received.size() == 2);
        equal(reader.texts(), List.of("b", "c"), "a is displaced by c");
    }

    static void anItemNoSubscriberMatchesSettlesAtOnceAndBlocksNoneBehindIt() {
        Connector channel = new Connector(new Buffer("shared", 4, "block"), new Distribute("matching"),
            new Buffer("receiver", 2, "block"), new Transfer(0), new Deliver("wait"));
        Output<Notice> publisher = new Output<>();
        Recorder urgent = new Recorder();
        new Role(channel, "in", "input").attach(publisher);
        new Role(channel, "out", "output").attach(urgent.onItem, "urgent");
        publisher.send(new Notice("routine", "daily", 1));
        publisher.send(new Notice("fire", "urgent", 2));
        until(() -> !urgent.received.isEmpty() && channel.shared.held() == 0);
        equal(urgent.texts(), List.of("fire"), "only the matching item arrives, and the unmatched one left the buffer");
    }

    static void oneReadyCountsAReceiverBufferWithRoomAsReady() {
        Connector lanes = new Connector(new Buffer("shared", 4, "block"), new Distribute("one-ready"),
            new Buffer("receiver", 2, "block"), new Transfer(0), new Deliver("wait"));
        Output<Notice> writer = new Output<>();
        Recorder first = new Recorder();
        Recorder second = new Recorder();
        new Role(lanes, "in", "input").attach(writer);
        for (Recorder reader : List.of(first, second)) {
            new Role(lanes, "out", "output").attach(reader.onItem);
            reader.hold();
        }
        writer.send(new Notice("job"));
        until(() -> lanes.shared.held() == 0);  // a receiver buffer with room took it, though both readers are busy
        first.free();
        second.free();
        until(() -> !first.received.isEmpty() || !second.received.isEmpty());
        List<String> all = new ArrayList<>(first.texts());
        all.addAll(second.texts());
        equal(all, List.of("job"), "the item reaches one reader");
    }

    static void withEveryReceiverBufferFullTheHeadWaitsInTheSharedBuffer() {
        Connector lanes = new Connector(new Buffer("shared", 4, "block"), new Distribute("one-ready"),
            new Buffer("receiver", 1, "block"), new Transfer(0), new Deliver("wait"));
        Output<Notice> writer = new Output<>();
        Recorder reader = new Recorder();
        new Role(lanes, "in", "input").attach(writer);
        new Role(lanes, "out", "output").attach(reader.onItem);
        reader.hold();
        writer.send(new Notice("a"));
        writer.send(new Notice("b"));
        until(() -> lanes.shared.held() == 1);
        check(lanes.receivers.get(0).buffer().held() == 1, "a fills the receiver buffer, so b waits in the shared one");
        reader.free();
        until(() -> reader.received.size() == 2);
        equal(reader.texts(), List.of("a", "b"), "both arrive in order");
    }

    static void aSettingNoElementTakesIsIgnoredAsTheEngineIgnoresIt() {
        Connector channel = new PublishSubscribe().with("capacity", 3).with("timeoutMs", 5);
        Connector broadcast = new Broadcast().with("retryMs", 5);
        check(channel.shared == null, "publish–subscribe has no shared buffer to take a capacity");
        check(broadcast.deliver.retryMs == null, "a rejecting Deliver takes no retry interval");
        Connector pipe = new Pipe().with("timeoutMs", 5).with("capacity", 2);
        equal(pipe.shared.capacity, 2, "a pipe's capacity is set");
        equal(new Broadcast().with("delayMs", 2.5).transfer.delayMs, 2.5, "a fractional time is kept, not truncated");
    }

    static void matchingSubscribersAndSubscribersWithoutAMatchGetACopy() {
        Connector channel = new PublishSubscribe();
        Output<Notice> publisher = new Output<>();
        Recorder urgent = new Recorder();
        Recorder daily = new Recorder();
        Recorder everything = new Recorder();
        channel.role("publisher").attach(publisher);
        channel.role("subscriber").attach(urgent.onItem, "urgent");
        channel.role("subscriber").attach(daily.onItem, "daily");
        channel.role("subscriber").attach(everything.onItem);
        publisher.send(new Notice("fire", "urgent", 1));
        until(() -> !urgent.received.isEmpty() && !everything.received.isEmpty());
        equal(urgent.texts(), List.of("fire"), "the matching subscriber gets it");
        equal(daily.texts(), List.of(), "a subscriber matching another class does not");
        equal(everything.texts(), List.of("fire"), "a subscriber without a match gets it");
    }

    static void everyReceiverGetsACopyAndABusyOneLosesOnlyItsOwn() {
        Connector channel = new Broadcast().with("delayMs", 1);
        Output<Notice> sender = new Output<>();
        Recorder busy = new Recorder();
        List<Recorder> receivers = List.of(new Recorder(), new Recorder());
        channel.role("sender").attach(sender);
        channel.role("receiver").attach(busy.onItem);
        for (Recorder receiver : receivers) channel.role("receiver").attach(receiver.onItem);
        busy.hold();
        sender.send(new Notice("news"));
        until(() -> receivers.stream().allMatch(each -> !each.received.isEmpty()));
        equal(receivers.stream().map(Recorder::texts).toList(), List.of(List.of("news"), List.of("news")), "each a copy");
        equal(busy.texts(), List.of(), "the busy receiver lost its copy");
    }

    static void theReplyReturnsOnlyToItsCallerWhichWaitsForIt() {
        Connector call = new CallReturn().with("timeoutMs", 500);
        Asker first = new Asker();
        Asker second = new Asker();
        Answerer callee = new Answerer(true, 10);
        wiredCall(call, List.of(first, second), callee);
        first.admit(first.onStart, new Notice("ping")).join();
        until(() -> !first.replies.isEmpty());
        equal(first.replies, List.of("re: ping"), "the caller gets its reply");
        equal(second.replies, List.of(), "the other caller gets nothing");
    }

    static void aCallNotAnsweredInTimeRaises() {
        Connector call = new CallReturn().with("timeoutMs", 20);
        Asker caller = new Asker();
        wiredCall(call, List.of(caller), new Answerer(false, 0));
        timesOut(() -> caller.request.send(new Notice("ping")), "a silent callee times the call out");
    }

    static void theTimeoutCountsFromTheRequestIncludingItsTransfer() {
        Connector call = new CallReturn().with("timeoutMs", 30).with("delayMs", 25);
        Asker caller = new Asker();
        wiredCall(call, List.of(caller), new Answerer(true, 15));
        timesOut(() -> caller.request.send(new Notice("ping")), "25 ms transfer and 15 ms work exceed 30 ms");
    }

    static void anAsynchronousCallerContinuesAndGetsTheReplyLaterAtItsReturnPort() {
        Connector call = new AsyncCallReturn();
        Asker caller = new Asker();
        CountDownLatch go = new CountDownLatch(1);
        Answerer callee = new Answerer(true, 0, go);
        wiredCall(call, List.of(caller), callee);
        caller.admit(caller.onStart, new Notice("ping"));
        until(() -> caller.sent);
        equal(caller.replies, List.of(), "the caller continued before the callee answered");
        go.countDown();
        until(() -> !caller.replies.isEmpty());
        equal(caller.replies, List.of("re: ping"), "the reply arrives later at the return port");
    }

    static void oneReleasePerRequestOnceEveryBranchArrived() {
        Connector join = new CorrelatedJoin().with("timeoutMs", 50);
        Output<Notice> left = new Output<>();
        Output<Notice> right = new Output<>();
        Recorder receiver = new Recorder();
        join.role("branch").attach(left);
        join.role("branch").attach(right);
        join.role("complete").attach(receiver.onItem);
        left.send(new Notice("left", null, 1));
        until(() -> holdsSet(join, 1));
        equal(receiver.received, List.of(), "one branch is not the whole set");
        right.send(new Notice("right", null, 1));
        until(() -> !receiver.received.isEmpty());
        // The document gives the complete role the branches' event type: the join releases one item of it.
        equal(receiver.texts(), List.of("right"), "one item, the one that completed the set");

        left.send(new Notice("late", null, 2));
        until(() -> holdsSet(join, 2));
        until(() -> !holdsSet(join, 2));  // the timeout dropped the incomplete set
        right.send(new Notice("late", null, 2));
        until(() -> holdsSet(join, 2));  // the late branch starts a set of its own
        equal(receiver.received.size(), 1, "a set still incomplete at the timeout is dropped");
    }

    static void aSetIsCompleteWhenEveryBranchArrivedNotWhenEnoughItemsDid() {
        Join join = new Join(1000);
        List<String> branches = List.of("left", "right");
        check(join.arrive("left", new Notice("left", null, 7), branches) == null, "one branch");
        check(join.arrive("left", new Notice("left again", null, 7), branches) == null, "one branch twice is not every branch");
        Object complete = join.arrive("right", new Notice("right", null, 7), branches);
        equal(((Notice) complete).text(), "right", "the set completes once the other branch arrives, with its item");
    }

    /** Replies of a design whose event types form a hierarchy: Stored and Failed are Replies, TimedOut is a Failed. */
    interface ReplyEvent extends Item {
    }

    interface Stored extends ReplyEvent {
    }

    interface Failed extends ReplyEvent {
    }

    interface TimedOut extends Failed {
    }

    /** An event of a hierarchy type, for request `id` of class `requestClass`. */
    record Event(Class<?> type, Object requestId, String requestClass) {
        Item of() {
            return (Item) java.lang.reflect.Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] {type},
                (proxy, method, arguments) -> switch (method.getName()) {
                    case "requestId" -> requestId;
                    case "requestClass" -> requestClass;
                    case "hashCode" -> System.identityHashCode(proxy);
                    case "equals" -> proxy == arguments[0];
                    default -> type.getSimpleName();
                });
        }
    }

    static void branchesOfDifferentEventTypesReleaseOneEventOfTheirJoin() {
        Join join = new Join(1000);
        List<String> branches = List.of("left", "right");
        join.arrive("left", new Event(Stored.class, 3, "photo").of(), branches);
        Object released = join.arrive("right", new Event(TimedOut.class, 3, "photo").of(), branches);
        check(released instanceof ReplyEvent && !(released instanceof Stored) && !(released instanceof Failed),
            "Stored and TimedOut are both Replies, and nothing more specific");
        equal(((Item) released).requestId(), 3, "the released event belongs to the same request");
        equal(((Item) released).requestClass(), "photo", "the released event keeps the request class");
        join.arrive("left", new Event(Failed.class, 4, null).of(), branches);
        Object failed = join.arrive("right", new Event(TimedOut.class, 4, null).of(), branches);
        check(failed instanceof Failed && !(failed instanceof TimedOut), "a TimedOut is a Failed, so the join is Failed");
    }

    interface Large extends Item {
    }

    interface LargeFailure extends Large {
    }

    interface LargeAlarm extends Large {
    }

    interface Odd extends LargeFailure, LargeAlarm {
    }

    interface Even extends LargeFailure, LargeAlarm {
    }

    static void branchesWithNoOneJoinReleaseAnEventOfTheRoleThatDelivers() {
        // Odd and Even are both a LargeFailure and a LargeAlarm, neither of which is the other: no one join.
        Connector join = new CorrelatedJoin().with("timeoutMs", 1000);
        Output<Item> left = new Output<>();
        Output<Item> right = new Output<>();
        Recorder receiver = new Recorder();
        join.role("branch").attach(left);
        join.role("branch").attach(right);
        join.role("complete").attach(receiver.onItem, Large.class);
        left.send(new Event(Odd.class, 5, "photo").of());
        right.send(new Event(Even.class, 5, "photo").of());
        until(() -> !receiver.received.isEmpty());
        Object released = receiver.received.get(0);
        check(released instanceof Large && !(released instanceof LargeFailure) && !(released instanceof LargeAlarm),
            "the complete role carries Large");
        equal(((Item) released).requestId(), 5, "the released event belongs to the same request");
        equal(((Item) released).requestClass(), "photo", "the released event keeps the request class");
    }

    static void aRequestIdUsedAgainStartsASetOfItsOwnWithItsOwnTimeout() throws Exception {
        Join join = new Join(20);
        List<String> branches = List.of("left", "right");
        join.arrive("left", new Notice("first", null, 1), branches);
        check(join.arrive("right", new Notice("first", null, 1), branches) != null, "the first set completes");
        // The first set's timer and this probe share the one timer thread; the probe runs after the timer.
        java.util.concurrent.Future<?> firstTimerFired = Tasks.timers.schedule(() -> { }, 20, TimeUnit.MILLISECONDS);
        join.timeoutMs = 60_000;
        join.arrive("left", new Notice("second", null, 1), branches);
        firstTimerFired.get(5, TimeUnit.SECONDS);
        check(join.arrive("right", new Notice("second", null, 1), branches) != null,
            "the first set's timeout did not drop the second set of the same request id");
    }

    static void aQueuedConnectionGivesEveryReceiverItsCopyAndTheSenderContinues() {
        Output<Notice> output = new Output<>();
        Recorder first = new Recorder();
        Recorder second = new Recorder();
        output.connect(Queued.class, first.onItem);
        output.connect(Queued.class, second.onItem, 300);
        output.send(new Notice("copy"));
        equal(second.texts(), List.of(), "the sender continues before the delayed copy arrives");
        until(() -> !first.received.isEmpty() && !second.received.isEmpty());
        equal(List.of(first.texts(), second.texts()), List.of(List.of("copy"), List.of("copy")), "a copy each");
    }

    static void aDispatchHandsEachItemToOneReceiverByItsRoutingPolicy() {
        Output<Notice> output = new Output<>(null, new RoundRobin());
        List<Recorder> workers = List.of(new Recorder(), new Recorder());
        for (Recorder worker : workers) {
            worker.waitingPlaces = 4;  // as a host running it with queue 4
            output.connect(Dispatch.class, worker.onItem);
        }
        for (int index = 0; index < 4; index++) output.send(new Notice(String.valueOf(index)));
        until(() -> workers.stream().allMatch(each -> each.received.size() == 2));
        equal(workers.stream().map(each -> new TreeSet<>(each.texts())).toList(),
            List.of(new TreeSet<>(List.of("0", "2")), new TreeSet<>(List.of("1", "3"))), "each in turn");
    }

    static void aBlockingCallWaitsUntilTheCalleeHasHandledTheItem() throws Exception {
        Output<Notice> output = new Output<>();
        Recorder callee = new Recorder();
        output.connect(BlockingCall.class, callee.onHold);
        Thread caller = new Thread(() -> output.send(new Notice("work")));
        caller.start();
        until(() -> caller.getState() == Thread.State.WAITING);
        check(caller.isAlive(), "the caller waits while the callee handles the item");
        callee.free();
        caller.join(5000);
        check(!caller.isAlive(), "the caller continues once the callee is done");
    }

    // Style role classes: an output knows its owner, and binding it asks the owner whether it may send over that
    // connector.

    static class Stage extends Filter {
        final Output<String> done = new Output<>(this);
        final Input<String> onTake = new Input<>(this, done::send);
    }

    static class Archive extends Sink {
        final Output<String> written = new Output<>(this);
    }

    static class Lookup extends Callee {
        final Output<String> found = new Output<>(this);
    }

    /** A callee that hands each request to a helper and replies when the helper sends it back. */
    static class Relaying extends Component {
        final Output<Notice> reply = new Output<>(this);
        final Output<Notice> forward = new Output<>(this);
        final java.util.concurrent.atomic.AtomicInteger backs = new java.util.concurrent.atomic.AtomicInteger();
        final Input<Notice> onRequest = new Input<>(this, forward::send);
        final Input<Notice> onBack = new Input<>(this, request -> {
            reply.send(new Notice("re: " + request.text()));
            backs.incrementAndGet();
        });
    }

    /** Sends back what it receives, except an item whose text is `ignored`. */
    static class Echo extends Component {
        final Output<Notice> back = new Output<>(this);
        final String ignored;
        final Input<Notice> onItem = new Input<>(this, item -> {
            if (!item.text().equals(ignored())) back.send(item);
        });

        Echo() {
            this(null);
        }

        Echo(String ignored) {
            this.ignored = ignored;
        }

        String ignored() {
            return ignored;
        }
    }

    /** A callee that sets a timer for each request and replies when it fires. */
    static class Later extends Component {
        final Output<Notice> reply = new Output<>(this);
        final Input<Object> onLater = new Input<>(this, item -> reply.send(new Notice("re: later")));
        final Input<Notice> onRequest = new Input<>(this, request -> after(5, onLater));
    }

    static void wiredCall(Connector call, Asker caller, Input<?> onRequest, Output<?> reply) {
        call.role("caller").attach(caller.request);
        call.role("return_").attach(caller.onReply);
        call.role("callee").attach(onRequest);
        call.role("response").attach(reply);
    }

    static void aCalleeThatRepliesAfterARoundTripThroughAHelperStillAnswersItsCaller() {
        Connector call = new CallReturn().with("timeoutMs", 1000);
        Asker caller = new Asker();
        Relaying callee = new Relaying();
        Echo helper = new Echo();
        wiredCall(call, caller, callee.onRequest, callee.reply);
        callee.forward.connect(Queued.class, helper.onItem);
        helper.back.connect(Queued.class, callee.onBack);
        caller.admit(caller.onStart, new Notice("ping")).join();
        until(() -> !caller.replies.isEmpty());
        equal(caller.replies, List.of("re: ping"), "the reply made after the round trip reaches the caller");
    }

    static void threeCallsOneAfterAnotherThroughAHelperAreEachAnswered() {
        Connector call = new CallReturn().with("timeoutMs", 1000);
        Asker caller = new Asker();
        Relaying callee = new Relaying();
        Echo helper = new Echo();
        wiredCall(call, caller, callee.onRequest, callee.reply);
        callee.forward.connect(Queued.class, helper.onItem);
        helper.back.connect(Queued.class, callee.onBack);
        for (String text : List.of("ping0", "ping1", "ping2")) caller.admit(caller.onStart, new Notice(text)).join();
        until(() -> caller.replies.size() == 3);
        equal(caller.replies, List.of("re: ping0", "re: ping1", "re: ping2"), "each call gets the reply to its own request");
    }

    static void anOutputWithoutItsOwnerCannotCall() {
        new Output<Notice>().connect(BlockingCall.class, new Recorder().onItem);  // a blocking call settles at the sender
        try {
            new CallReturn().role("caller").attach(new Output<Notice>());
            check(false, "an output without its owner was attached as a caller");
        } catch (IllegalArgumentException refused) {
            check(refused.getMessage().contains("new Output<>(this)"), "the refusal says how to make one: " + refused.getMessage());
        }
    }

    static void anItemWithoutARequestIdIsRefusedAtAJoin() {
        Connector join = new CorrelatedJoin();
        Output<Object> left = new Output<>();
        join.role("branch").attach(left);
        try {
            left.send(new Object());
            check(false, "an item that is no Item reached the join");
        } catch (IllegalArgumentException refused) {
            check(true, "refused");
        }
    }

    static void aPollingQueueAsksAgainWithoutBeingToldOfRoom() {
        Connector queue = new MessageQueue();  // Deliver polls every millisecond
        Output<Notice> producer = new Output<>();
        Recorder consumer = new Recorder();
        queue.role("producer").attach(producer);
        queue.role("consumer").attach(consumer.onItem);
        consumer.hold();
        producer.send(new Notice("job"));
        Tasks.sleep(20);
        equal(consumer.admitted(), 1, "a busy consumer admits nothing");
        consumer.waitingPlaces = 1;  // room appears, and nothing signals it
        until(() -> consumer.admitted() == 2);
        consumer.free();
    }

    static void aHandlerThatFailsIsReportedNotLost() {
        List<String> reported = Collections.synchronizedList(new ArrayList<>());
        Thread.UncaughtExceptionHandler before = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, failure) -> reported.add(failure.getMessage()));
        try {
            Component faulty = new Component();
            Input<Object> onItem = new Input<>(faulty, item -> {
                throw new IllegalStateException("this handler fails");
            });
            faulty.admit(onItem, new Notice("x"));
            until(() -> !reported.isEmpty());
            equal(reported, List.of("this handler fails"), "the failure is reported");
        } finally {
            Thread.setDefaultUncaughtExceptionHandler(before);
        }
    }

    static void aRoleClassDerivesDirectlyFromTheSharedBase() {
        check(Filter.class.getSuperclass() == SendsOnlyOver.class, "a filter extends SendsOnlyOver");
        check(Sink.class.getSuperclass() == SendsOnlyOver.class, "a sink extends SendsOnlyOver");
    }

    static void aReplyWhoseWayPassesThroughAPipeStillAnswersEachCall() {
        Connector call = new CallReturn().with("timeoutMs", 1000);
        Connector pipe = new Pipe();
        Asker caller = new Asker();
        Relaying callee = new Relaying();
        Echo helper = new Echo();
        wiredCall(call, caller, callee.onRequest, callee.reply);
        pipe.role("writer").attach(callee.forward);
        pipe.role("reader").attach(helper.onItem);
        helper.back.connect(Queued.class, callee.onBack);
        for (String text : List.of("ping0", "ping1", "ping2")) caller.admit(caller.onStart, new Notice(text)).join();
        until(() -> caller.replies.size() == 3);
        equal(caller.replies, List.of("re: ping0", "re: ping1", "re: ping2"), "each call gets the reply to its own request");
    }

    static void anUnrelatedItemOnTheWayThroughAPipeDoesNotSettleAPendingCall() {
        Connector call = new AsyncCallReturn().with("timeoutMs", 2000);
        Connector pipe = new Pipe();
        Asker caller = new Asker();
        Relaying callee = new Relaying();
        Echo helper = new Echo("ping");  // the call stays pending
        wiredCall(call, caller, callee.onRequest, callee.reply);
        pipe.role("writer").attach(callee.forward);
        pipe.role("reader").attach(helper.onItem);
        helper.back.connect(Queued.class, callee.onBack);
        caller.admit(caller.onStart, new Notice("ping"));
        until(() -> caller.sent);
        callee.forward.send(new Notice("noise"));  // part of no call, on the way the request took
        until(() -> callee.backs.get() == 1);
        Tasks.sleep(100);
        equal(caller.replies, List.of(), "the callee's reply to the noise settles no call");
    }

    static void aCalleeThatRepliesFromATimerStillAnswersItsCaller() {
        Connector call = new CallReturn().with("timeoutMs", 1000);
        Asker caller = new Asker();
        Later callee = new Later();
        wiredCall(call, caller, callee.onRequest, callee.reply);
        caller.admit(caller.onStart, new Notice("ping")).join();
        until(() -> !caller.replies.isEmpty());
        equal(caller.replies, List.of("re: later"), "the reply made by the timer's handler reaches the caller");
    }

    static void aCallReachesSeveralCalleesAtOnce() {
        // Each callee is 300 ms away and the call times out after 500 ms: one after another, the answering callee
        // would hear the request after 600 ms.
        Connector call = new CallReturn().with("timeoutMs", 500).with("delayMs", 300);
        Asker caller = new Asker();
        Recorder busy = new Recorder();
        Answerer answering = new Answerer(true, 0);
        call.role("caller").attach(caller.request);
        call.role("return_").attach(caller.onReply);
        call.role("callee").attach(busy.onItem);
        call.role("callee").attach(answering.onRequest);
        call.role("response").attach(answering.reply);
        busy.hold();
        caller.admit(caller.onStart, new Notice("ping")).join();  // throws if the call timed out
        until(() -> !caller.replies.isEmpty());
        equal(caller.replies, List.of("re: ping"), "the free callee answered within the timeout");
    }

    static void aConsumerThatCannotAdmitOnArrivalReturnsTheItemAndTheNextReadyOneGetsIt() {
        Connector queue = new CompetingQueue().with("delayMs", 100);
        Output<Notice> producer = new Output<>();
        Recorder first = new Recorder();
        Recorder second = new Recorder();
        queue.role("producer").attach(producer);
        queue.role("consumer").attach(first.onItem);
        queue.role("consumer").attach(second.onItem);
        producer.send(new Notice("job"));
        until(() -> queue.shared.waitingCount() == 0);  // the first consumer was chosen; the item is on its way
        first.hold();  // and it is busy by the time the item arrives
        until(() -> !second.received.isEmpty());
        equal(second.texts(), List.of("job"), "the item returned to the head and went to the next ready consumer");
        equal(first.texts(), List.of(), "the busy consumer did not take it");
    }

    /** A shared buffer that holds its forwarder after the first look at the head, until `resume`. */
    static class PausingBuffer extends Buffer {
        final CountDownLatch peeked = new CountDownLatch(1);
        final CountDownLatch resume = new CountDownLatch(1);
        final java.util.concurrent.atomic.AtomicInteger looks = new java.util.concurrent.atomic.AtomicInteger();

        PausingBuffer(int capacity) {
            super("shared", capacity, "drop-oldest");
        }

        @Override
        public Object oldest() {
            int look = looks.incrementAndGet();
            Object item = super.oldest();
            if (look == 1) {
                peeked.countDown();
                await(resume);
            }
            return item;
        }
    }

    /** Records each item it is asked to distribute. */
    static class RecordingDistribute extends Distribute {
        final List<Object> asked = Collections.synchronizedList(new ArrayList<>());

        RecordingDistribute(String to) {
            super(to);
        }

        @Override
        public List<Attachment> choose(List<Attachment> receivers, Object item) {
            asked.add(((Notice) item).text());
            return super.choose(receivers, item);
        }
    }

    static void anItemDisplacedWhileItsForwarderLooksAtItIsNeitherDistributedNorReleased() {
        PausingBuffer shared = new PausingBuffer(2);
        RecordingDistribute everyone = new RecordingDistribute("all");
        Connector channel = new Connector(shared, everyone, new Transfer(0), new Deliver("reject"));
        Output<Notice> sender = new Output<>();
        new Role(channel, "in", "input").attach(sender);
        sender.send(new Notice("a"));
        await(shared.peeked);  // the forwarder has looked at a and not yet taken it
        sender.send(new Notice("b"));
        sender.send(new Notice("c"));  // full: c displaces a, the oldest it holds
        shared.resume.countDown();
        until(() -> shared.looks.get() >= 4 && shared.waitingCount() == 0);  // b and c handed on; it waits again
        equal(everyone.asked, List.of("b", "c"), "the displaced a is not handed on");
        equal(shared.held(), 0, "each place is released once");
        equal(shared.dropped(), 1, "a counts as dropped");
    }

    static void aLineIsOnlyOneOfTheThreeLineModes() {
        Recorder receiver = new Recorder();
        try {
            new Output<Notice>().connect(Pipe.class, receiver.onItem);
        } catch (IllegalArgumentException refusal) {
            return;
        }
        throw new AssertionError("a Pipe was bound as if it were a line mode");
    }

    static class Program extends Main {
        final Output<String> call = new Output<>(this);
    }

    static class Plain extends Component {
        final Output<String> out = new Output<>(this);
        final List<String> received = Collections.synchronizedList(new ArrayList<>());
        final Input<String> onTake = new Input<>(this, received::add);
    }

    /** A connector class of a design: the Studio checks it by its elements, a role class refuses it. */
    static class OwnPipe extends Connector {
        OwnPipe() {
            super(new Transfer(0), new Deliver("reject"));
        }
    }

    static void aFilterBindsItsOutputsOverAPipeOrAQueuedLine() {
        Stage stage = new Stage();
        new Pipe().role("writer").attach(stage.done);
        stage.done.connect(Queued.class, new Stage().onTake);
        equal(stage.done.sinks.size(), 2, "both bindings are made");
    }

    static void aFilterRefusesAnyOtherConnector() {
        Stage stage = new Stage();
        refused(() -> new PublishSubscribe().role("publisher").attach(stage.done), "A Stage may not send over PublishSubscribe.");
        refused(() -> stage.done.connect(Dispatch.class, new Stage().onTake), "A Stage may not send over Dispatch.");
        refused(() -> new OwnPipe().addSender(stage.done, "request"), "A Stage may not send over OwnPipe.");
        equal(stage.done.sinks.size(), 0, "nothing was bound");
    }

    static void aSinkBindsNoOutputToAConnector() {
        Archive archive = new Archive();
        refused(() -> archive.written.connect(Queued.class, new Plain().onTake), "A Archive may not send over Queued.");
        refused(() -> new Pipe().role("writer").attach(archive.written), "A Archive may not send over Pipe.");
    }

    static void aCalleeThatBindsNoOutputStillRepliesToItsCall() {
        Lookup lookup = new Lookup();
        new CallReturn().role("response").attach(lookup.found);
        equal(lookup.found.sinks.size(), 1, "the reply is bound");
        refused(() -> new CallReturn().role("caller").attach(lookup.found), "A Lookup may not send over CallReturn.");
    }

    static void aMainProgramCallsOnlyWhereItWaitsForTheReply() {
        Program program = new Program();
        program.call.connect(BlockingCall.class, new Plain().onTake);
        new CallReturn().role("caller").attach(program.call);
        refused(() -> new AsyncCallReturn().role("caller").attach(program.call), "A Program may not send over AsyncCallReturn.");
        refused(() -> new CallReturn().with("blocking", false).role("caller").attach(program.call),
            "A Program may not send over CallReturn.");
    }

    static void aPlainComponentAndAnOutputWithoutOwnerAreNotRestricted() {
        Plain plain = new Plain();
        plain.out.connect(Dispatch.class, new Plain().onTake);
        new Output<String>().connect(Dispatch.class, new Plain().onTake);
        equal(plain.out.sinks.size(), 1, "bound");
    }

    static void aWeightedDispatchReadsEachWeightFromItsBinding() {
        Output<String> sender = new Output<>(null, new WeightedRandom());
        Plain never = new Plain();
        Plain always = new Plain();
        never.waitingPlaces = 100;
        always.waitingPlaces = 100;
        sender.connect(Dispatch.class, never.onTake, 0, 0);
        sender.connect(Dispatch.class, always.onTake, 0, 2);
        for (int index = 0; index < 20; index++) sender.send(String.valueOf(index));
        until(() -> always.received.size() == 20);
        equal(never.received, List.of(), "a weight of 0 is never chosen");
    }

    // Helpers.

    // Watchdogs: the Watch of each watchdog keeps what docs/architecture-studio.md states under "What a watchdog does",
    // which is what the engine's watchdog runtime does. Time is the platform's clock, here one the test advances by
    // hand, so that no case depends on how fast the machine runs; the monitoring connectors run with real components.

    /** The platform's clock, advanced by the test: same-instant actions in order, and a timeout after the others. */
    static final class ManualClock implements Clock {
        record Due(double when, int phase, long order, Runnable action) {
        }

        private final java.util.PriorityQueue<Due> due = new java.util.PriorityQueue<>(java.util.Comparator
            .comparingDouble(Due::when).thenComparingInt(Due::phase).thenComparingLong(Due::order));
        private long order = 0;
        double time = 0;

        public synchronized double now() {
            return time;
        }

        public synchronized void after(double ms, Runnable action) {
            due.add(new Due(time + ms, 0, order++, action));
        }

        public synchronized void timeout(double ms, Runnable action) {
            due.add(new Due(time + ms, 1, order++, action));
        }

        void advanceTo(double until) {
            while (true) {
                Due next;
                synchronized (this) {
                    if (due.isEmpty() || due.peek().when() > until) break;
                    next = due.poll();
                    time = next.when();
                }
                next.action().run();
            }
            synchronized (this) {
                time = until;
            }
        }
    }

    /** Records each restart with its time, and gives each component its startup time. */
    static final class FakePlatform implements Platform {
        final ManualClock clock = new ManualClock();
        final List<String> restarts = Collections.synchronizedList(new ArrayList<>());
        final Map<String, Double> startupMs = new java.util.HashMap<>();

        public Host host(String name) {
            throw new UnsupportedOperationException("no hosts here");
        }

        public Clock clock() {
            return clock;
        }

        public Restart restart() {
            return component -> {
                String name = ((Watched) component).name;
                restarts.add((long) clock.now() + " " + name);
                return startupMs.getOrDefault(name, 0.0);
            };
        }
    }

    /** A watched component, known by its name, with a heartbeat output. */
    static class Watched extends Component {
        final String name;
        final Output<Object> heartbeat = new Output<>(this);

        Watched(String name) {
            this.name = name;
        }
    }

    /**
     * Its pings reach no connector: each watched component answers after the delay the test gives it, or never. The
     * answer is scheduled once the ping is on its way, after the Watch has scheduled its judgment, as a real echo is.
     */
    static final class ScriptedPingEchoWatchdog extends PingEchoWatchdog {
        final Map<String, Double> answersAfter = new java.util.concurrent.ConcurrentHashMap<>();
        final FakePlatform fake;

        ScriptedPingEchoWatchdog(FakePlatform platform, double intervalMs, double timeoutMs, String onFailure) {
            super(Object::new, intervalMs, timeoutMs, onFailure);
            this.platform = platform;
            this.fake = platform;
        }

        @Override
        public void sendPing(Check check) {
            Double delay = answersAfter.get(((Watched) check.component).name);
            if (delay != null) fake.clock.after(0, () -> fake.clock.after(delay, () -> echoed(check)));
        }
    }

    /** A heartbeat watchdog wired to the components' heartbeat outputs through its Heartbeat connector. */
    static HeartbeatWatchdog heartbeatWatchdog(FakePlatform platform, List<Watched> watched, double intervalMs, double timeoutMs,
                                               String onFailure) {
        HeartbeatWatchdog watchdog = new HeartbeatWatchdog(intervalMs, timeoutMs, onFailure);
        watchdog.platform = platform;
        Heartbeat beat = new Heartbeat();
        beat.role("watchdog").attach(watchdog.takeIn());
        for (Watched component : watched) beat.role("monitored").attach(component.heartbeat);
        return watchdog;
    }

    /** Heartbeats from `component` reach the watchdog at each of `times`. */
    static void beats(FakePlatform platform, HeartbeatWatchdog watchdog, Component component, double... times) {
        for (double time : times) platform.clock.after(time - platform.clock.now(), () -> watchdog.heard(component));
    }

    static void aPingEchoWatchdogRestartsAComponentWhoseEchoIsMissingAtTheTimeout() {
        FakePlatform platform = new FakePlatform();
        ScriptedPingEchoWatchdog watchdog = new ScriptedPingEchoWatchdog(platform, 1000, 200, "restart");
        Watched worker = new Watched("worker");
        watchdog.watch(worker);
        watchdog.began();
        platform.clock.advanceTo(199);
        equal(platform.restarts, List.of(), "no restart before the timeout");
        platform.clock.advanceTo(999);
        equal(platform.restarts, List.of("200 worker"), "restarts");
        check(watchdog.suspected().contains(worker), "the worker is suspected");
    }

    static void aPingEchoWatchdogDoesNotRestartAComponentThatAnswersInTime() {
        FakePlatform platform = new FakePlatform();
        ScriptedPingEchoWatchdog watchdog = new ScriptedPingEchoWatchdog(platform, 1000, 200, "restart");
        Watched worker = new Watched("worker");
        watchdog.watch(worker);
        watchdog.answersAfter.put("worker", 50.0);
        watchdog.began();
        platform.clock.advanceTo(5000);
        equal(platform.restarts, List.of(), "restarts");
        equal(watchdog.suspected(), Set.of(), "suspected");
    }

    static void anEchoThatArrivesExactlyAtTheTimeoutIsInTime() {
        FakePlatform platform = new FakePlatform();
        ScriptedPingEchoWatchdog watchdog = new ScriptedPingEchoWatchdog(platform, 1000, 200, "restart");
        Watched worker = new Watched("worker");
        watchdog.watch(worker);
        watchdog.answersAfter.put("worker", 200.0);
        watchdog.began();
        platform.clock.advanceTo(3000);
        equal(platform.restarts, List.of(), "restarts");
    }

    static void theGracePeriodOfTheStartupTimePreventsARestartLoop() {
        FakePlatform platform = new FakePlatform();
        platform.startupMs.put("worker", 300.0);
        ScriptedPingEchoWatchdog watchdog = new ScriptedPingEchoWatchdog(platform, 100, 50, "restart");
        Watched worker = new Watched("worker");
        watchdog.watch(worker);
        watchdog.began();
        platform.clock.advanceTo(500);
        // Restarted at 50; no ping until 350, the end of its startup; the round at 400 misses again at 450.
        equal(platform.restarts, List.of("50 worker", "450 worker"), "restarts");
    }

    static void reportOnlyNeverRestartsAndTrustsAgainAfterTheNextEcho() {
        FakePlatform platform = new FakePlatform();
        ScriptedPingEchoWatchdog watchdog = new ScriptedPingEchoWatchdog(platform, 100, 50, "report");
        Watched worker = new Watched("worker");
        watchdog.watch(worker);
        watchdog.began();
        platform.clock.advanceTo(160);
        check(watchdog.suspected().contains(worker), "suspected after a missed check");
        watchdog.answersAfter.put("worker", 10.0);
        platform.clock.advanceTo(260);
        equal(watchdog.suspected(), Set.of(), "trusted after the next echo");
        equal(platform.restarts, List.of(), "restarts");
    }

    static void severalWatchedComponentsAreJudgedIndependently() {
        FakePlatform platform = new FakePlatform();
        ScriptedPingEchoWatchdog watchdog = new ScriptedPingEchoWatchdog(platform, 1000, 200, "restart");
        Watched answering = new Watched("answering");
        Watched silent = new Watched("silent");
        watchdog.watch(answering);
        watchdog.watch(silent);
        watchdog.answersAfter.put("answering", 20.0);
        watchdog.began();
        platform.clock.advanceTo(999);
        equal(platform.restarts, List.of("200 silent"), "restarts");
        equal(watchdog.suspected(), Set.of(silent), "suspected");
    }

    static void aHeartbeatWatchdogRestartsAComponentSilentForLongerThanTheTimeout() {
        FakePlatform platform = new FakePlatform();
        Watched worker = new Watched("worker");
        HeartbeatWatchdog watchdog = heartbeatWatchdog(platform, List.of(worker), 100, 250, "restart");
        watchdog.began();
        beats(platform, watchdog, worker, 0, 100, 200);
        platform.clock.advanceTo(449);
        equal(platform.restarts, List.of(), "no restart before the timer runs out");
        platform.clock.advanceTo(600);
        equal(platform.restarts, List.of("450 worker"), "restarts");
    }

    static void aHeartbeatWatchdogRestartsAComponentItNeverHeardFromAfterItsTimeoutAndItsStartupTime() {
        FakePlatform platform = new FakePlatform();
        platform.startupMs.put("worker", 300.0);
        Watched worker = new Watched("worker");
        HeartbeatWatchdog watchdog = heartbeatWatchdog(platform, List.of(worker), 100, 250, "restart");
        watchdog.began();
        platform.clock.advanceTo(1000);
        // Its timer runs out at 250; after the restart it waits the startup time and the timeout: 250 + 300 + 250.
        equal(platform.restarts, List.of("250 worker", "800 worker"), "restarts");
    }

    static void aHeartbeatWatchdogDoesNotRestartAComponentWhileItsHeartbeatsArrive() {
        FakePlatform platform = new FakePlatform();
        Watched worker = new Watched("worker");
        HeartbeatWatchdog watchdog = heartbeatWatchdog(platform, List.of(worker), 100, 250, "restart");
        watchdog.began();
        beats(platform, watchdog, worker, java.util.stream.IntStream.rangeClosed(0, 20).mapToDouble(step -> step * 100.0).toArray());
        platform.clock.advanceTo(2000);
        equal(platform.restarts, List.of(), "restarts");
        equal(watchdog.suspected(), Set.of(), "suspected");
    }

    static void reportOnlyNeverRestartsAndTrustsAgainAfterTheNextHeartbeat() {
        FakePlatform platform = new FakePlatform();
        Watched worker = new Watched("worker");
        HeartbeatWatchdog watchdog = heartbeatWatchdog(platform, List.of(worker), 100, 250, "report");
        watchdog.began();
        beats(platform, watchdog, worker, 0, 600);
        platform.clock.advanceTo(550);
        check(watchdog.suspected().contains(worker), "suspected after its timer ran out");
        platform.clock.advanceTo(600);
        equal(watchdog.suspected(), Set.of(), "trusted after the next heartbeat");
        equal(platform.restarts, List.of(), "restarts");
    }

    /** A watched component with a heartbeat output, whose sends the test counts. */
    static class Beating extends Component {
        final Output<Object> heartbeat = new Output<>(this);
        final List<Object> sent = Collections.synchronizedList(new ArrayList<>());

        Beating() {
            heartbeat.sinks.add(sent::add);
        }
    }

    /** Counts the heartbeats offered to it, without carrying them. */
    static final class CountingHeartbeat extends Heartbeat {
        final java.util.concurrent.atomic.AtomicInteger offered = new java.util.concurrent.atomic.AtomicInteger();

        @Override
        public void offer(Object item, Output<?> sender) {
            offered.incrementAndGet();
        }
    }

    /** A heartbeat connector from the component's heartbeat output to a watchdog with the interval. */
    static CountingHeartbeat countingHeartbeat(Beating component, double intervalMs) {
        CountingHeartbeat beat = new CountingHeartbeat();
        beat.role("watchdog").attach(new HeartbeatWatchdog(intervalMs, 2 * intervalMs, "restart").takeIn());
        beat.role("monitored").attach(component.heartbeat);
        return beat;
    }

    static void aHeartbeatRoutineSendsAtOnceAndEveryIntervalOfItsWatchdogUntilItStops() {
        FakePlatform platform = new FakePlatform();
        Beating component = new Beating();
        component.platform = platform;
        CountingHeartbeat beat = countingHeartbeat(component, 100);
        List<Integer> counts = new ArrayList<>();
        component.began();
        component.sendHeartbeats(component.heartbeat, Object::new);
        for (double time : new double[] {0, 99, 100, 250}) {
            platform.clock.advanceTo(time);
            counts.add(beat.offered.get());
        }
        component.stopped();
        platform.clock.advanceTo(1000);
        counts.add(beat.offered.get());
        equal(counts, List.of(1, 1, 2, 3, 3), "heartbeats sent by each time");
    }

    static void aHeartbeatOutputAttachedToTwoWatchdogsBeatsAtTheIntervalOfEach() {
        FakePlatform platform = new FakePlatform();
        Beating component = new Beating();
        component.platform = platform;
        CountingHeartbeat fast = countingHeartbeat(component, 100);
        CountingHeartbeat slow = countingHeartbeat(component, 250);
        component.began();
        component.sendHeartbeats(component.heartbeat, Object::new);
        platform.clock.advanceTo(500);
        equal(List.of(fast.offered.get(), slow.offered.get()), List.of(6, 3), "heartbeats to each watchdog");
    }

    static void aHeartbeatOutputAttachedToNoWatchdogSendsNothing() {
        FakePlatform platform = new FakePlatform();
        Beating component = new Beating();
        component.platform = platform;
        component.began();
        component.sendHeartbeats(component.heartbeat, Object::new);
        platform.clock.advanceTo(1000);
        equal(component.sent, List.of(), "heartbeats sent");
    }

    /** A watched component whose ping handler answers with an echo. */
    static class Answering extends Component {
        final Output<Object> echo = new Output<>(this);
        final Input<Object> ping = new Input<>(this, item -> echo.send(new Object()));
    }

    static void pingEchoCarriesAPingToEachWatchedComponentAndItsEchoBackToTheWatchdog() {
        FakePlatform platform = new FakePlatform();
        List<Check> checks = Collections.synchronizedList(new ArrayList<>());
        PingEchoWatchdog watchdog = new PingEchoWatchdog(Object::new, 1000, 200, "restart") {
            @Override
            public void sendPing(Check check) {
                checks.add(check);
                super.sendPing(check);
            }
        };
        watchdog.platform = platform;
        Output<Object> ping = new Output<>(watchdog);
        Answering first = new Answering();
        Answering second = new Answering();
        PingEcho watch = new PingEcho();
        watch.role("watchdog").attach(ping);
        watch.role("report").attach(watchdog.takeIn());
        for (Answering component : List.of(first, second)) {
            watch.role("monitored").attach(component.ping);
            watch.role("answer").attach(component.echo);
        }
        watchdog.began();
        equal(checks.stream().map(each -> each.component).toList(), List.of(first, second), "pinged");
        until(() -> checks.stream().allMatch(each -> each.echoed));
        platform.clock.advanceTo(200);
        equal(watchdog.suspected(), Set.of(), "suspected");
    }

    static void heartbeatCarriesEachHeartbeatToTheWatchdogFromItsSender() {
        List<Component> heardFrom = Collections.synchronizedList(new ArrayList<>());
        HeartbeatWatchdog watchdog = new HeartbeatWatchdog(100, 250, "restart") {
            @Override
            public void heard(Component component) {
                heardFrom.add(component);
                super.heard(component);
            }
        };
        watchdog.platform = new FakePlatform();
        Beating first = new Beating();
        Beating second = new Beating();
        Heartbeat beat = new Heartbeat();
        beat.role("watchdog").attach(watchdog.takeIn());
        for (Beating component : List.of(first, second)) beat.role("monitored").attach(component.heartbeat);
        watchdog.began();
        second.heartbeat.send(new Object());
        until(() -> heardFrom.size() == 1);
        first.heartbeat.send(new Object());
        until(() -> heardFrom.size() == 2);
        equal(heardFrom, List.of(second, first), "heard from");
    }

    static void await(CountDownLatch latch) {
        try {
            latch.await();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
    }

    /** Wait until `condition` holds, for at most 5 seconds. */
    static void until(BooleanSupplier condition) {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (!condition.getAsBoolean()) {
            if (System.nanoTime() > deadline) throw new AssertionError("a condition never held");
            java.util.concurrent.locks.LockSupport.parkNanos(200_000);  // look again shortly, without spinning a core
        }
    }

    static boolean holdsSet(Connector connector, Object requestId) {
        synchronized (connector.join) {
            return connector.join.sets.containsKey(requestId);
        }
    }

    static void check(boolean holds, String what) {
        if (!holds) throw new AssertionError(what);
    }

    static void equal(Object actual, Object expected, String what) {
        if (!actual.equals(expected)) throw new AssertionError(what + ": expected " + expected + ", got " + actual);
    }

    static void timesOut(Runnable call, String what) {
        try {
            call.run();
        } catch (CallFailed failed) {
            check(failed.getCause() instanceof TimeoutException, what + ": failed for another reason: " + failed);
            return;
        }
        throw new AssertionError(what + ": the call returned");
    }

    static void refused(Runnable binding, String message) {
        try {
            binding.run();
        } catch (IllegalArgumentException refusal) {
            equal(refusal.getMessage(), message, "the refusal names the class and the connector");
            return;
        }
        throw new AssertionError("bound, though it should be refused: " + message);
    }

    interface Case {
        void run() throws Exception;
    }

    public static void main(String[] arguments) {
        Map<String, Case> cases = new java.util.LinkedHashMap<>();
        cases.put("a full pipe blocks its writer until its reader takes an item", StudioFrameworkContract::aFullPipeBlocksItsWriterUntilItsReaderTakesAnItem);
        cases.put("an item waits for a reader that is not attached yet", StudioFrameworkContract::anItemWaitsForAReaderThatIsNotAttachedYet);
        cases.put("a full queue that drops loses the item offered while full", StudioFrameworkContract::aFullQueueThatDropsLosesTheItemOfferedWhileFull);
        cases.put("each item goes to exactly one consumer and the consumers share the work", StudioFrameworkContract::eachItemGoesToExactlyOneConsumerAndTheConsumersShareTheWork);
        cases.put("an item binds only to a consumer that admits it", StudioFrameworkContract::anItemBindsOnlyToAConsumerThatAdmitsIt);
        cases.put("in a burst a busy slow consumer takes no second item while a fast one is free", StudioFrameworkContract::inABurstABusySlowConsumerTakesNoSecondItemWhileAFastOneIsFree);
        cases.put("a full buffer that drops the oldest keeps the newest items", StudioFrameworkContract::aFullBufferThatDropsTheOldestKeepsTheNewestItems);
        cases.put("an item no subscriber matches settles at once and blocks none behind it", StudioFrameworkContract::anItemNoSubscriberMatchesSettlesAtOnceAndBlocksNoneBehindIt);
        cases.put("one-ready counts a receiver buffer with room as ready", StudioFrameworkContract::oneReadyCountsAReceiverBufferWithRoomAsReady);
        cases.put("with every receiver buffer full the head waits in the shared buffer", StudioFrameworkContract::withEveryReceiverBufferFullTheHeadWaitsInTheSharedBuffer);
        cases.put("a setting no element takes is ignored as the engine ignores it", StudioFrameworkContract::aSettingNoElementTakesIsIgnoredAsTheEngineIgnoresIt);
        cases.put("matching subscribers and subscribers without a match get a copy", StudioFrameworkContract::matchingSubscribersAndSubscribersWithoutAMatchGetACopy);
        cases.put("every receiver gets a copy and a busy one loses only its own", StudioFrameworkContract::everyReceiverGetsACopyAndABusyOneLosesOnlyItsOwn);
        cases.put("the reply returns only to its caller, which waits for it", StudioFrameworkContract::theReplyReturnsOnlyToItsCallerWhichWaitsForIt);
        cases.put("a call not answered in time raises", StudioFrameworkContract::aCallNotAnsweredInTimeRaises);
        cases.put("the timeout counts from the request, including its transfer", StudioFrameworkContract::theTimeoutCountsFromTheRequestIncludingItsTransfer);
        cases.put("an asynchronous caller continues and gets the reply later at its return port", StudioFrameworkContract::anAsynchronousCallerContinuesAndGetsTheReplyLaterAtItsReturnPort);
        cases.put("one release per request once every branch arrived", StudioFrameworkContract::oneReleasePerRequestOnceEveryBranchArrived);
        cases.put("a set is complete when every branch arrived, not when enough items did", StudioFrameworkContract::aSetIsCompleteWhenEveryBranchArrivedNotWhenEnoughItemsDid);
        cases.put("branches of different event types release one event of their join", StudioFrameworkContract::branchesOfDifferentEventTypesReleaseOneEventOfTheirJoin);
        cases.put("branches with no one join release an event of the role that delivers", StudioFrameworkContract::branchesWithNoOneJoinReleaseAnEventOfTheRoleThatDelivers);
        cases.put("a request id used again starts a set of its own with its own timeout", StudioFrameworkContract::aRequestIdUsedAgainStartsASetOfItsOwnWithItsOwnTimeout);
        cases.put("a queued connection gives every receiver its copy and the sender continues", StudioFrameworkContract::aQueuedConnectionGivesEveryReceiverItsCopyAndTheSenderContinues);
        cases.put("a dispatch hands each item to one receiver by its routing policy", StudioFrameworkContract::aDispatchHandsEachItemToOneReceiverByItsRoutingPolicy);
        cases.put("a blocking call waits until the callee has handled the item", StudioFrameworkContract::aBlockingCallWaitsUntilTheCalleeHasHandledTheItem);
        cases.put("a filter binds its outputs over a pipe or a queued line", StudioFrameworkContract::aFilterBindsItsOutputsOverAPipeOrAQueuedLine);
        cases.put("a filter refuses any other connector", StudioFrameworkContract::aFilterRefusesAnyOtherConnector);
        cases.put("a sink binds no output to a connector", StudioFrameworkContract::aSinkBindsNoOutputToAConnector);
        cases.put("a callee that binds no output still replies to its call", StudioFrameworkContract::aCalleeThatBindsNoOutputStillRepliesToItsCall);
        cases.put("a main program calls only where it waits for the reply", StudioFrameworkContract::aMainProgramCallsOnlyWhereItWaitsForTheReply);
        cases.put("a plain component and an output without owner are not restricted", StudioFrameworkContract::aPlainComponentAndAnOutputWithoutOwnerAreNotRestricted);
        cases.put("a weighted dispatch reads each weight from its binding", StudioFrameworkContract::aWeightedDispatchReadsEachWeightFromItsBinding);
        cases.put("a consumer that cannot admit on arrival returns the item and the next ready one gets it", StudioFrameworkContract::aConsumerThatCannotAdmitOnArrivalReturnsTheItemAndTheNextReadyOneGetsIt);
        cases.put("an item displaced while its forwarder looks at it is neither distributed nor released", StudioFrameworkContract::anItemDisplacedWhileItsForwarderLooksAtItIsNeitherDistributedNorReleased);
        cases.put("a callee that replies after a round trip through a helper still answers its caller", StudioFrameworkContract::aCalleeThatRepliesAfterARoundTripThroughAHelperStillAnswersItsCaller);
        cases.put("three calls one after another through a helper are each answered", StudioFrameworkContract::threeCallsOneAfterAnotherThroughAHelperAreEachAnswered);
        cases.put("an output without its owner cannot call", StudioFrameworkContract::anOutputWithoutItsOwnerCannotCall);
        cases.put("an item without a request id is refused at a join", StudioFrameworkContract::anItemWithoutARequestIdIsRefusedAtAJoin);
        cases.put("a polling queue asks again without being told of room", StudioFrameworkContract::aPollingQueueAsksAgainWithoutBeingToldOfRoom);
        cases.put("a handler that fails is reported, not lost", StudioFrameworkContract::aHandlerThatFailsIsReportedNotLost);
        cases.put("a role class derives directly from the shared base", StudioFrameworkContract::aRoleClassDerivesDirectlyFromTheSharedBase);
        cases.put("a reply whose way passes through a pipe still answers each call", StudioFrameworkContract::aReplyWhoseWayPassesThroughAPipeStillAnswersEachCall);
        cases.put("an unrelated item on the way through a pipe does not settle a pending call", StudioFrameworkContract::anUnrelatedItemOnTheWayThroughAPipeDoesNotSettleAPendingCall);
        cases.put("a callee that replies from a timer still answers its caller", StudioFrameworkContract::aCalleeThatRepliesFromATimerStillAnswersItsCaller);
        cases.put("a request reaches several callees at once", StudioFrameworkContract::aCallReachesSeveralCalleesAtOnce);
        cases.put("a line is only one of the three line modes", StudioFrameworkContract::aLineIsOnlyOneOfTheThreeLineModes);
        cases.put("a ping/echo watchdog restarts a component whose echo is missing at the timeout", StudioFrameworkContract::aPingEchoWatchdogRestartsAComponentWhoseEchoIsMissingAtTheTimeout);
        cases.put("a ping/echo watchdog does not restart a component that answers in time", StudioFrameworkContract::aPingEchoWatchdogDoesNotRestartAComponentThatAnswersInTime);
        cases.put("an echo that arrives exactly at the timeout is in time", StudioFrameworkContract::anEchoThatArrivesExactlyAtTheTimeoutIsInTime);
        cases.put("the grace period of the startup time prevents a restart loop", StudioFrameworkContract::theGracePeriodOfTheStartupTimePreventsARestartLoop);
        cases.put("report only never restarts and trusts again after the next echo", StudioFrameworkContract::reportOnlyNeverRestartsAndTrustsAgainAfterTheNextEcho);
        cases.put("several watched components are judged independently", StudioFrameworkContract::severalWatchedComponentsAreJudgedIndependently);
        cases.put("a heartbeat watchdog restarts a component silent for longer than the timeout", StudioFrameworkContract::aHeartbeatWatchdogRestartsAComponentSilentForLongerThanTheTimeout);
        cases.put("a heartbeat watchdog restarts a component it never heard from after its timeout and its startup time", StudioFrameworkContract::aHeartbeatWatchdogRestartsAComponentItNeverHeardFromAfterItsTimeoutAndItsStartupTime);
        cases.put("a heartbeat output attached to two watchdogs beats at the interval of each", StudioFrameworkContract::aHeartbeatOutputAttachedToTwoWatchdogsBeatsAtTheIntervalOfEach);
        cases.put("a heartbeat watchdog does not restart a component while its heartbeats arrive", StudioFrameworkContract::aHeartbeatWatchdogDoesNotRestartAComponentWhileItsHeartbeatsArrive);
        cases.put("report only never restarts and trusts again after the next heartbeat", StudioFrameworkContract::reportOnlyNeverRestartsAndTrustsAgainAfterTheNextHeartbeat);
        cases.put("a heartbeat routine sends at once and every interval of its watchdog until it stops", StudioFrameworkContract::aHeartbeatRoutineSendsAtOnceAndEveryIntervalOfItsWatchdogUntilItStops);
        cases.put("a heartbeat output attached to no watchdog sends nothing", StudioFrameworkContract::aHeartbeatOutputAttachedToNoWatchdogSendsNothing);
        cases.put("ping/echo carries a ping to each watched component and its echo back to the watchdog", StudioFrameworkContract::pingEchoCarriesAPingToEachWatchedComponentAndItsEchoBackToTheWatchdog);
        cases.put("heartbeat carries each heartbeat to the watchdog from its sender", StudioFrameworkContract::heartbeatCarriesEachHeartbeatToTheWatchdogFromItsSender);
        int failed = 0;
        for (Map.Entry<String, Case> entry : cases.entrySet()) {
            // Each case runs on a thread of its own, so that one that hangs fails instead of stopping the run.
            CompletableFuture<Void> running = CompletableFuture.runAsync(() -> {
                try {
                    entry.getValue().run();
                } catch (Exception failure) {
                    throw new java.util.concurrent.CompletionException(failure);
                }
            }, Tasks.pool);
            try {
                running.get(20, TimeUnit.SECONDS);
                System.out.println("ok - " + entry.getKey());
            } catch (Throwable failure) {
                failed += 1;
                Throwable cause = failure instanceof java.util.concurrent.ExecutionException ? failure.getCause() : failure;
                System.out.println("not ok - " + entry.getKey() + ": " + (failure instanceof TimeoutException
                    ? "did not finish within 20 seconds" : cause));
            }
        }
        System.out.println(cases.size() - failed + " of " + cases.size() + " Java contract cases passed.");
        System.exit(failed == 0 ? 0 : 1);
    }
}
