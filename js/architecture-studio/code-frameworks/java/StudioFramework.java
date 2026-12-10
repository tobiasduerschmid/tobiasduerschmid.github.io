// The Studio framework for Java: the classes a design's code builds on.
//
// It is written for reading. Each class shows its mechanism in as few lines as it allows, and leaves out shutdown,
// errors outside a connector's contract, and performance. A component handles its items one at a time on its own
// thread (`ExecutorService`); a connector hands items on in tasks of its own, waits with `CompletableFuture`, and a
// timer runs on a `ScheduledExecutorService`. Items carry the two facts connectors read (`Item`): `requestClass`,
// which a subscriber's match compares, and `requestId`, by which Join groups the branches of one original request.
//
// The classes are the public classes of the package `studio`. A design's code lives in a package of its own that
// imports this one (`import studio.*;`) and names the classes directly, as in `class Decoder extends Component`; a
// design class that takes a framework class's name keeps it, and the design's code then names the framework class in
// full, `studio.Publisher`. Everything a design's code uses is public. This file holds every class, to be read in one
// place; javac wants each public class in a file of its own name, so a build cuts it into one file per class first
// (scripts/lib/java-sources.mjs).
//
// Times are milliseconds as `double`, as the design document gives them: fractions and very long times included.
//
// The Code view of Architecture Studio cuts this file into classes at the lines `region studio:{concept} {Class}`; a
// `studio:uses` mark names an element a connector composes, and a `studio:role` mark a role it offers.
//
// It needs Java 17 or later (records, switch expressions, `Stream.toList`).
package studio;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CancellationException;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/** Where the framework runs work of its own: a pool for tasks, one thread for timers, all daemon threads. */
public final class Tasks {
    private Tasks() {
    }

    public static final ExecutorService pool = Executors.newCachedThreadPool(Tasks::daemon);
    public static final ScheduledExecutorService timers = Executors.newSingleThreadScheduledExecutor(Tasks::daemon);

    public static Thread daemon(Runnable work) {
        Thread thread = new Thread(work);
        thread.setDaemon(true);
        return thread;
    }

    /**
     * Run `work` on its own, so that the caller continues. The call the caller is handling (`Reply.calling`) travels
     * with it, so that everything derived from a request still knows the call it answers.
     */
    public static CompletableFuture<Void> spawn(Runnable work) {
        return CompletableFuture.runAsync(carryingCall(work), pool);
    }

    /** As `spawn`, for work with a result. */
    public static <T> CompletableFuture<T> spawn(java.util.function.Supplier<T> work) {
        Call call = Reply.calling.get();
        return CompletableFuture.supplyAsync(() -> {
            Reply.calling.set(call);
            try {
                return work.get();
            } finally {
                Reply.calling.remove();
            }
        }, pool);
    }

    /** Run `work` after `ms` milliseconds, on the timer thread, with the call the caller is handling. */
    public static void schedule(double ms, Runnable work) {
        timers.schedule(carryingCall(work), nanos(ms), TimeUnit.NANOSECONDS);
    }

    /** `work`, run later with the call that is current now. */
    public static Runnable carryingCall(Runnable work) {
        Call call = Reply.calling.get();
        return () -> {
            Reply.calling.set(call);
            try {
                work.run();
            } finally {
                Reply.calling.remove();
            }
        };
    }

    /** A future that completes after `ms` milliseconds. */
    public static CompletableFuture<Void> after(double ms) {
        return CompletableFuture.runAsync(() -> { }, CompletableFuture.delayedExecutor(nanos(ms), TimeUnit.NANOSECONDS, pool));
    }

    public static long nanos(double ms) {
        return (long) (ms * 1_000_000);
    }

    public static void sleep(double ms) {
        try {
            TimeUnit.NANOSECONDS.sleep(nanos(ms));
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new CancellationException("interrupted");
        }
    }

    /** Wait on `monitor`, which the caller holds, until it is notified. */
    public static void waitOn(Object monitor) {
        try {
            monitor.wait();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new CancellationException("interrupted");
        }
    }
}

// region studio:input-port Input
/** What travels between components. Connectors read the request class and the request id, when an item has them. */
public interface Item {
    default String requestClass() {
        return null;
    }

    default Object requestId() {
        return this;
    }
}

/**
 * An input port of its `owner`: the handler method that takes its items, as in
 * `final Input<Frame> onDecode = new Input<>(this, this::onDecode);`. The field and the method share the port's name
 * (Java keeps fields and methods apart): the wiring binds the field, `decoder1.onDecode`, and the field calls the
 * method.
 */
public final class Input<T> {
    public final Component owner;
    // The framework's own Consumer is a style role, so the JDK's is named in full.
    private final java.util.function.Consumer<T> handler;

    public Input(Component owner, java.util.function.Consumer<T> handler) {
        this.owner = owner;
        this.handler = handler;
    }

    @SuppressWarnings("unchecked")
    public void handle(Object item) {
        handler.accept((T) item);
    }
}
// endregion

// region studio:component Component
/**
 * A component: a handler method and an `Input` per input port, an `Output` per output port. It handles one item at a
 * time, on its own thread. It admits an item while it has room: for the item it handles, and for the waiting places
 * its host gives it. The host that runs it gives it its `platform`, and the platform says when it begins serving
 * (`began`: once the system is built and wired, and after each restart) and when it stops (`stopped`).
 */
public class Component {
    /** The component whose handler is running on this thread. */
    public static final ThreadLocal<Component> handling = new ThreadLocal<>();

    public int waitingPlaces = 0;
    public volatile Platform platform;
    /** The current serving period, or null while the component does not serve. */
    public volatile Object serving;
    private int admitted = 0;
    private final List<CompletableFuture<Void>> waitingForRoom = new ArrayList<>();
    private final ExecutorService turn = Executors.newSingleThreadExecutor(Tasks::daemon);

    public synchronized boolean canAdmit() {
        return admitted <= waitingPlaces;
    }

    public synchronized int admitted() {
        return admitted;
    }

    /**
     * Whether an output of this component may be bound to `connector`. A plain component may send over any
     * connector; a component in a style role narrows this (`SendsOnlyOver`).
     */
    public boolean maySendOver(Connector connector, String phase) {
        return true;
    }

    /**
     * Take an item. Its handler runs after those of the items admitted before it; the future completes when it has.
     * The call whose request is being handed over (`Reply.calling`) goes along with it.
     */
    public synchronized CompletableFuture<Void> admit(Input<?> port, Object item) {
        admitted += 1;
        Call call = Reply.calling.get();
        return CompletableFuture.runAsync(() -> handle(port, item, call), turn);
    }

    /** Take an item if there is room for it now: the future of its handling, or null. */
    public synchronized CompletableFuture<Void> tryAdmit(Input<?> port, Object item) {
        return canAdmit() ? admit(port, item) : null;
    }

    /** A future that completes once the component can admit an item. */
    public synchronized CompletableFuture<Void> room() {
        if (canAdmit()) return CompletableFuture.completedFuture(null);
        CompletableFuture<Void> room = new CompletableFuture<>();
        waitingForRoom.add(room);
        return room;
    }

    /**
     * The platform calls this when the component begins serving: once the system is wired, and after each restart. A
     * serving period begins, and what an earlier one scheduled no longer acts.
     */
    public void began() {
        serving = new Object();
    }

    /** The platform calls this when the component stops serving: it crashed, was restarted, or its host failed. */
    public void stopped() {
        serving = null;
    }

    /**
     * A Heartbeat routine, a periodic task: while the component serves, a heartbeat on `output` to each watchdog the
     * output is attached to, now and then every interval of that watchdog. Sending takes no processing time and passes
     * no queue. An output attached to no watchdog sends nothing.
     */
    public <T> void sendHeartbeats(Output<T> output, java.util.function.Supplier<? extends T> heartbeat) {
        for (Heartbeat connector : output.heartbeats) {
            HeartbeatWatchdog watchdog = connector.listening();
            if (watchdog != null && platform != null) beat(connector, output, heartbeat, watchdog.intervalMs, serving);
        }
    }

    private <T> void beat(Heartbeat connector, Output<T> output, java.util.function.Supplier<? extends T> heartbeat,
                          double intervalMs, Object period) {
        if (serving != period) return;  // it stopped serving: the routine falls silent
        connector.offer(heartbeat.get(), output);
        platform.clock().after(intervalMs, () -> beat(connector, output, heartbeat, intervalMs, period));
    }

    /** A timer: `port` gets an item after `ms` milliseconds. The call being handled goes along with it. */
    public void after(double ms, Input<?> port) {
        Tasks.schedule(ms, () -> admit(port, null));
    }

    /**
     * Run the handler. A failure is reported to the thread's uncaught-exception handler, not lost, and the future of
     * the item's handling fails with it for whoever waits.
     */
    private void handle(Input<?> port, Object item, Call call) {
        handling.set(this);
        Reply.calling.set(call);
        try {
            port.handle(item);
        } catch (RuntimeException | Error failure) {
            Thread.currentThread().getUncaughtExceptionHandler().uncaughtException(Thread.currentThread(), failure);
            throw failure;
        } finally {
            handling.remove();
            Reply.calling.remove();
            released();
        }
    }

    private synchronized void released() {
        admitted -= 1;
        waitingForRoom.forEach(room -> room.complete(null));
        waitingForRoom.clear();
    }
}
// endregion

// region studio:output-port Output
/**
 * An output port of its `owner`. The component sends on it and does not know who receives: the wiring binds
 * receivers, over connectors the owner may send over.
 */
public class Output<T> {
    public final Component owner;
    public final RoutingPolicy routing;
    // The JDK's Consumer, named in full: the framework's Consumer is a style role.
    public final List<java.util.function.Consumer<Object>> sinks = new CopyOnWriteArrayList<>();
    private final Map<Class<? extends Connector>, Connector> lines = new HashMap<>();
    /** The Heartbeat connectors this output is attached to: its Heartbeat routine beats on each. */
    public final List<Heartbeat> heartbeats = new CopyOnWriteArrayList<>();

    public Output() {
        this(null, null);
    }

    public Output(Component owner) {
        this(owner, null);
    }

    public Output(Component owner, RoutingPolicy routing) {
        this.owner = owner;
        this.routing = routing;
    }

    /** Refuse a connector the owner may not send over. */
    public void bindOver(Connector connector, String phase) {
        if (owner != null && !owner.maySendOver(connector, phase)) {
            String over = connector.getClass().getSimpleName();
            throw new IllegalArgumentException("A " + owner.getClass().getSimpleName() + " may not send over " + over + ".");
        }
    }

    public void connect(Class<? extends Connector> line, Input<? super T> receiver) {
        connect(line, receiver, 0, 1);
    }

    public void connect(Class<? extends Connector> line, Input<? super T> receiver, double delayMs) {
        connect(line, receiver, delayMs, 1);
    }

    /**
     * Bind a receiver over a line connector, with the connection's delay and, for a Dispatch, its weight. The
     * connections of one mode share one line of this output, so that a Dispatch chooses among all of them by the
     * output's routing policy.
     */
    public void connect(Class<? extends Connector> line, Input<? super T> receiver, double delayMs, double weight) {
        if (!lines.containsKey(line)) {
            Connector created;
            if (line == Queued.class) created = new Queued();
            else if (line == BlockingCall.class) created = new BlockingCall();
            else if (line == Dispatch.class) created = new Dispatch(routing);
            else throw new IllegalArgumentException(line.getSimpleName() + " is no line: connect takes Queued, BlockingCall or Dispatch.");
            bindOver(created, "request");
            lines.put(line, created);
            sinks.add(item -> created.offer(item, this));
        }
        lines.get(line).add(receiver, delayMs, weight);
    }

    /** Send an item. It returns when every connector bound here lets the sender continue. */
    public void send(T item) {
        for (var sink : sinks) sink.accept(item);
    }
}
// endregion

// region studio:element:join Join
/**
 * Releases one item per original request once every attached branch has arrived; the branches of one request share
 * its `requestId`. The item released is the one that completed the set; where the branches carry different event
 * types, it is a new event of their join, the one most specific interface every branch is, for the same request (with
 * no such interface, of the type of the role that delivers it, or else the item as it is). A branch that arrives twice counts once, and a set still incomplete after
 * `timeoutMs` is dropped.
 */
public class Join implements Element {
    public double timeoutMs;
    public final Map<Object, Map<Object, Object>> sets = new HashMap<>();

    public Join(double timeoutMs) {
        this.timeoutMs = timeoutMs;
    }

    public String slot() {
        return "join";
    }

    /**
     * Add what a branch sent to the set of its request: the item that completed the set, once every one of `branches`
     * has arrived, else null.
     */
    public synchronized Object arrive(Object branch, Object item, List<?> branches) {
        return arrive(branch, item, branches, null);
    }

    /** The same, releasing an event of `fallback`, the type of the role that delivers it, where no one join exists. */
    public synchronized Object arrive(Object branch, Object item, List<?> branches, Class<?> fallback) {
        Object key = ((Item) item).requestId();
        Map<Object, Object> parts = sets.get(key);
        if (parts == null) {
            Map<Object, Object> started = new HashMap<>();
            sets.put(key, started);
            Tasks.schedule(timeoutMs, () -> expire(key, started));
            parts = started;
        }
        parts.putIfAbsent(branch, item);
        if (parts.size() < branches.size()) return null;
        sets.remove(key);
        Class<?> found = joinedType(parts.values());
        Class<?> joined = found == null ? fallback : found;
        if (joined == null || joined == item.getClass() || !joined.isInterface()) return item;
        return eventOf(joined, (Item) item);
    }

    /** A type and every type it is: its superclasses and the interfaces it implements, at any depth. */
    private static Set<Class<?>> typesOf(Class<?> type) {
        Set<Class<?>> found = new HashSet<>();
        Deque<Class<?>> pending = new ArrayDeque<>(List.of(type));
        while (!pending.isEmpty()) {
            Class<?> next = pending.pop();
            if (!found.add(next)) continue;
            if (next.getSuperclass() != null) pending.push(next.getSuperclass());
            pending.addAll(List.of(next.getInterfaces()));
        }
        return found;
    }

    /** The one most specific event type every item is: a subtype of `Item`; null when there is none or more than one. */
    static Class<?> joinedType(java.util.Collection<Object> items) {
        Set<Class<?>> common = null;
        for (Object item : items) {
            Set<Class<?>> types = typesOf(item.getClass());
            if (common == null) common = types;
            else common.retainAll(types);
        }
        common.removeIf(type -> type == Item.class || !Item.class.isAssignableFrom(type));
        List<Class<?>> minimal = new ArrayList<>();
        for (Class<?> type : common) {
            if (common.stream().noneMatch(other -> other != type && type.isAssignableFrom(other))) minimal.add(type);
        }
        return minimal.size() == 1 ? minimal.get(0) : null;
    }

    /** A new event of the event type `type`, an interface, for the request `of` belongs to. */
    static Object eventOf(Class<?> type, Item of) {
        return java.lang.reflect.Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] {type},
            (proxy, method, arguments) -> switch (method.getName()) {
                case "requestId" -> of.requestId();
                case "requestClass" -> of.requestClass();
                case "hashCode" -> System.identityHashCode(proxy);
                case "equals" -> proxy == arguments[0];
                case "toString" -> type.getSimpleName();
                default -> java.lang.reflect.InvocationHandler.invokeDefault(proxy, method, arguments);
            });
    }

    /** Drop the set the timer was started for, not a later set of the same request id. */
    private synchronized void expire(Object key, Map<Object, Object> parts) {
        if (sets.get(key) == parts) sets.remove(key);
    }
}
// endregion

// region studio:element:buffer Buffer
/**
 * An item a buffer holds, with the call whose request it belongs to: one forwarder hands on every item of a buffer,
 * so each item keeps its own call.
 */
public record Held(Object item, Call call) {
}

/**
 * Holds items first in, first out, and counts an item until it is delivered: one buffer shared by all receivers
 * ("shared"), or one per receiver ("receiver"). An item stays here until a receiver can take it. When full, the
 * buffer blocks the sender ("block"), drops the new item ("drop-newest"), or drops the oldest item it still holds
 * ("drop-oldest"). Whoever waits for room waits for `room()`; its forwarder waits on the buffer for an item.
 */
public class Buffer implements Element {
    public final String scope;
    public int capacity;
    public String whenFull;
    private final Deque<Object> waiting = new ArrayDeque<>();
    private int held = 0;
    private int dropped = 0;
    private final List<CompletableFuture<Void>> waitingForRoom = new ArrayList<>();

    public Buffer(String scope, int capacity, String whenFull) {
        this.scope = scope;
        this.capacity = capacity;
        this.whenFull = whenFull;
    }

    public String slot() {
        return scope;
    }

    public Buffer copy() {
        return new Buffer(scope, capacity, whenFull);
    }

    /**
     * Accept an item, or drop one; false when the item itself is dropped. A sender that a full buffer blocks waits
     * for `room()`, as everything else that waits for room here does.
     */
    public boolean put(Object item) {
        while (true) {
            CompletableFuture<Void> room;
            synchronized (this) {
                if (held < capacity) {
                    waiting.addLast(item);
                    held += 1;
                    notifyAll();
                    return true;
                }
                if (whenFull.equals("drop-oldest") && !waiting.isEmpty()) {
                    waiting.removeFirst();  // its place goes to the new item
                    dropped += 1;
                    waiting.addLast(item);
                    notifyAll();
                    return true;
                }
                if (!whenFull.equals("block")) {
                    dropped += 1;
                    return false;
                }
                room = room();
            }
            room.join();
        }
    }

    /** The oldest item it holds, once it holds one. The item stays held. */
    public synchronized Object oldest() {
        while (waiting.isEmpty()) Tasks.waitOn(this);
        return waiting.peekFirst();
    }

    /** Hand on `item` if it is still the oldest. It still counts until `release`. */
    public synchronized boolean take(Object item) {
        if (waiting.peekFirst() != item) return false;
        waiting.removeFirst();
        return true;
    }

    /** An item its receiver refused returns to the head. */
    public synchronized void putBack(Object item) {
        waiting.addFirst(item);
        notifyAll();
    }

    public synchronized int held() {
        return held;
    }

    /** How many items it holds that no receiver has taken yet. */
    public synchronized int waitingCount() {
        return waiting.size();
    }

    /** How many items it dropped because it was full. */
    public synchronized int dropped() {
        return dropped;
    }

    public synchronized boolean hasRoom() {
        return held < capacity;
    }

    /** A future that completes once it has room for one more item. */
    public synchronized CompletableFuture<Void> room() {
        if (hasRoom()) return CompletableFuture.completedFuture(null);
        CompletableFuture<Void> room = new CompletableFuture<>();
        waitingForRoom.add(room);
        return room;
    }

    /** An item it held was delivered or lost: its place is free. */
    public synchronized void release() {
        held -= 1;
        waitingForRoom.forEach(room -> room.complete(null));
        waitingForRoom.clear();
    }
}
// endregion

// region studio:element:distribute Distribute
/**
 * Chooses who receives an item: every receiver ("all"), every subscriber whose match is the item's request class or
 * who matches nothing ("matching"), one ready receiver in turn ("one-ready", nobody while none is ready), or, in a
 * Dispatch, the one its routing policy picks.
 */
public class Distribute implements Element {
    public final String to;
    public final RoutingPolicy routing;
    public int turn = 0;

    public Distribute(String to) {
        this.to = to;
        this.routing = null;
    }

    public Distribute(RoutingPolicy routing) {
        this.to = "routing";
        this.routing = routing;
    }

    public String slot() {
        return "distribute";
    }

    public List<Attachment> choose(List<Attachment> receivers, Object item) {
        if (routing != null) {
            Input<?> chosen = routing.choose(receivers.stream().map(Attachment::port).toList(), item);
            return receivers.stream().filter(each -> each.port() == chosen).limit(1).toList();
        }
        String requestClass = item instanceof Item request ? request.requestClass() : null;
        return switch (to) {
            case "all" -> List.copyOf(receivers);
            case "matching" -> receivers.stream()
                .filter(each -> each.match() == null || each.match().equals(requestClass)).toList();
            case "one-ready" -> nextReady(receivers);
            default -> throw new IllegalStateException("No distribution " + to + ".");
        };
    }

    /** The next receiver in turn that can admit an item now; nobody when none can. */
    private synchronized List<Attachment> nextReady(List<Attachment> receivers) {
        for (int step = 0; step < receivers.size(); step++) {
            int index = (turn + step) % receivers.size();
            if (receivers.get(index).port().owner.canAdmit()) {
                turn = index + 1;
                return List.of(receivers.get(index));
            }
        }
        return List.of();
    }
}
// endregion

// region studio:element:transfer Transfer
/**
 * Adds latency. Transfers of different items overlap, since each item travels in its own task; between two hosts,
 * the platform adds the network's time.
 */
public class Transfer implements Element {
    public double delayMs;

    public Transfer(double delayMs) {
        this.delayMs = delayMs;
    }

    public String slot() {
        return "transfer";
    }

    public Object carry(Object item) {
        if (delayMs > 0) Tasks.sleep(delayMs);
        return item;
    }
}
// endregion

// region studio:element:deliver Deliver
/**
 * What happens when a receiver cannot admit an item: drop it ("reject"), wait until the receiver has room ("wait"),
 * or ask again every `retryMs` ("poll").
 */
public class Deliver implements Element {
    public final String whenBusy;
    public Double retryMs;

    public Deliver(String whenBusy) {
        this.whenBusy = whenBusy;
    }

    public Deliver(String whenBusy, double retryMs) {
        this.whenBusy = whenBusy;
        this.retryMs = retryMs;
    }

    public String slot() {
        return "deliver";
    }

    /** Hand the item to the receiver: the future of its handling, or null when it is dropped. */
    public CompletableFuture<Void> deliver(Input<?> receiver, Object item) {
        while (true) {
            CompletableFuture<Void> handled = receiver.owner.tryAdmit(receiver, item);
            if (handled != null || whenBusy.equals("reject")) return handled;
            untilRoom(List.of(receiver)).join();
        }
    }

    /** What to wait for before asking again: room in one of the receivers ("wait"), or `retryMs` ("poll"). */
    public CompletableFuture<Void> untilRoom(List<Input<?>> receivers) {
        if (whenBusy.equals("poll") || receivers.isEmpty()) {  // with nobody to wait on, look again shortly
            return Tasks.after(retryMs == null ? 1 : retryMs);
        }
        CompletableFuture<?>[] rooms = receivers.stream().map(each -> each.owner.room()).toArray(CompletableFuture[]::new);
        return CompletableFuture.anyOf(rooms).thenApply(room -> null);
    }
}
// endregion

// region studio:element:reply Reply
/** A call that ended without a reply: the callee could not admit it, or it timed out (a `TimeoutException` cause). */
public class CallFailed extends RuntimeException {
    public CallFailed(String message, Throwable cause) {
        super(message, cause);
    }
}

/** One request: who called, when (in nanoseconds), and the reply it waits for. */
public record Call(Component caller, long opened, CompletableFuture<Object> reply) {
}

/**
 * Correlates a reply with its request and returns it only to its caller, which waits for it or continues at once
 * (`callerWaits`). A call not answered within `timeoutMs` of its request times out.
 */
public class Reply implements Element {
    /** The call whose request the running handler is handling; `Component.admit` carries it along. */
    public static final ThreadLocal<Call> calling = new ThreadLocal<>();

    public Double timeoutMs;
    public double replyDelayMs;
    public boolean callerWaits;

    public Reply(double timeoutMs, double replyDelayMs, boolean callerWaits) {
        this.timeoutMs = timeoutMs;
        this.replyDelayMs = replyDelayMs;
        this.callerWaits = callerWaits;
    }

    /** A Reply whose caller waits for as long as the callee takes. */
    public static Reply withoutTimeout() {
        Reply reply = new Reply(0, 0, true);
        reply.timeoutMs = null;
        return reply;
    }

    public String slot() {
        return "reply";
    }

    /** A call from the component whose handler is running. Its request carries the call along (`calling`). */
    public Call open() {
        return new Call(Component.handling.get(), System.nanoTime(), new CompletableFuture<>());
    }

    /** A reply settles the call whose request the replying handler is handling. */
    public void answer(Object reply) {
        Call call = calling.get();
        if (call != null) call.reply().complete(reply);
    }

    /** Wait for a settlement until `timeoutMs` after `since`; it then returns over `replyDelayMs`. */
    public <T> T waitFor(CompletableFuture<T> settled, long since) {
        try {
            T result;
            if (timeoutMs == null) {
                result = settled.get();
            } else {
                long left = Tasks.nanos(timeoutMs) - (System.nanoTime() - since);
                result = settled.get(Math.max(0, left), TimeUnit.NANOSECONDS);
            }
            if (replyDelayMs > 0) Tasks.sleep(replyDelayMs);
            return result;
        } catch (TimeoutException timedOut) {
            throw new CallFailed("The call was not answered in time.", timedOut);
        } catch (ExecutionException failed) {
            throw new CallFailed("The call failed.", failed.getCause());
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new CancellationException("interrupted");
        }
    }

    /**
     * The reply goes to the caller's return port only. A waiting caller resumes once it has arrived; a caller that
     * continued gets it later, or nothing after a timeout.
     */
    public void returned(Call call, List<Attachment> returns) {
        if (callerWaits) returnTo(call, returns);
        else Tasks.spawn(() -> returnTo(call, returns));
    }

    private void returnTo(Call call, List<Attachment> returns) {
        Object reply;
        try {
            reply = waitFor(call.reply(), call.opened());
        } catch (CallFailed failed) {
            if (callerWaits) throw failed;
            return;
        }
        for (Attachment attachment : returns) {
            if (attachment.port().owner == call.caller()) call.caller().admit(attachment.port(), reply);
        }
    }
}
// endregion

// region studio:connector-role Role
/**
 * An input port attached to a connector: the request class it matches, if it names one, its own receiver Buffer, if
 * the connector has them, on a line, its connection's own Transfer, and the event type of the role it attaches to,
 * where a Join needs it.
 */
public record Attachment(Input<?> port, String match, Buffer buffer, Transfer transfer, Class<?> event) {
    public Attachment(Input<?> port, String match, Buffer buffer, Transfer transfer) {
        this(port, match, buffer, transfer, null);
    }
}

/**
 * A role of a connector, offered under its name as the design's code writes it (a Java keyword such as `return`
 * gains a trailing `_`). A sender attaches an output port to an input role, a receiver an
 * input port to an output role; the roles of the reply phase carry a call's replies.
 */
public class Role {
    public final Connector connector;
    public final String direction;
    public final String phase;

    public Role(Connector connector, String name, String direction) {
        this(connector, name, direction, "request");
    }

    public Role(Connector connector, String name, String direction, String phase) {
        this.connector = connector;
        this.direction = direction;
        this.phase = phase;
        connector.roles.put(name, this);
    }

    public void attach(Output<?> sender) {
        if (!direction.equals("input")) throw new IllegalArgumentException("A sender attaches to an input role.");
        connector.addSender(sender, phase);
    }

    public void attach(Input<?> receiver) {
        attach(receiver, null, null);
    }

    public void attach(Input<?> receiver, String match) {
        attach(receiver, match, null);
    }

    /**
     * A receiver of a connector with a Join may name the role's event type (`event`), which the Join releases where
     * the branches' types have no one join.
     */
    public void attach(Input<?> receiver, Class<?> event) {
        attach(receiver, null, event);
    }

    public void attach(Input<?> receiver, String match, Class<?> event) {
        if (!direction.equals("output")) throw new IllegalArgumentException("A receiver attaches to an output role.");
        if (event == null) connector.addReceiver(receiver, match, phase);
        else connector.addReceiver(receiver, match, phase, event);
    }
}
// endregion

// region studio:connector Connector
/** One element of a connector's pipeline, in the place (`slot`) it takes there. */
public interface Element {
    String slot();
}

/**
 * A connector: a pipeline of elements, Join, shared Buffer, Distribute, receiver Buffer, Transfer and Deliver, with
 * Reply around them, and the roles that ports attach to. A setting sets the element parameter it names; one that no
 * element here takes is ignored, as in the engine.
 */
public class Connector {
    public final Join join;
    public final Buffer shared;
    public final Distribute distribute;
    public final Buffer receiver;
    public final Transfer transfer;
    public final Deliver deliver;
    public final Reply reply;
    public final Map<String, Role> roles = new HashMap<>();
    public final List<Output<?>> senders = new CopyOnWriteArrayList<>();
    public final List<Attachment> receivers = new CopyOnWriteArrayList<>();
    public final List<Attachment> returns = new CopyOnWriteArrayList<>();
    private final Set<Buffer> forwarding = new HashSet<>();

    public Connector(Element... elements) {
        Map<String, Element> slot = new HashMap<>();
        for (Element element : elements) slot.put(element.slot(), element);
        join = (Join) slot.get("join");
        shared = (Buffer) slot.get("shared");
        distribute = (Distribute) slot.get("distribute");
        receiver = (Buffer) slot.get("receiver");
        transfer = (Transfer) slot.get("transfer");
        deliver = (Deliver) slot.get("deliver");
        reply = (Reply) slot.get("reply");
    }

    /** The connector with one setting applied, as in `new Pipe().with("capacity", 4)`. */
    public Connector with(String setting, Object value) {
        switch (setting) {
            case "delayMs" -> transfer.delayMs = ((Number) value).doubleValue();
            case "capacity" -> { if (shared != null) shared.capacity = ((Number) value).intValue(); }
            case "overflow" -> { if (shared != null) shared.whenFull = value.equals("drop") ? "drop-newest" : "block"; }
            case "retryMs" -> { if (deliver.whenBusy.equals("poll")) deliver.retryMs = ((Number) value).doubleValue(); }
            case "timeoutMs" -> {
                if (join != null) join.timeoutMs = ((Number) value).doubleValue();
                else if (reply != null) reply.timeoutMs = ((Number) value).doubleValue();
            }
            case "replyDelayMs" -> { if (reply != null) reply.replyDelayMs = ((Number) value).doubleValue(); }
            case "blocking" -> { if (reply != null) reply.callerWaits = (Boolean) value; }
            default -> { }
        }
        return this;
    }

    /** The connector with a role also under the name the design gives it, as in renamed("publisher", "publish"). */
    public Connector renamed(String role, String name) {
        roles.put(name, role(role));
        return this;
    }

    public Role role(String name) {
        Role role = roles.get(name);
        if (role == null) throw new IllegalArgumentException("No role " + name + ".");
        return role;
    }

    public void addSender(Output<?> output, String phase) {
        output.bindOver(this, phase);
        if (phase.equals("request") && reply != null && output.owner == null) {
            throw new IllegalArgumentException("An output that calls must know its component, new Output<>(this), for the reply to return to.");
        }
        if (phase.equals("reply")) {
            output.sinks.add(this::answer);
            return;
        }
        senders.add(output);
        output.sinks.add(item -> offer(item, output));
    }

    public void addReceiver(Input<?> port, String match, String phase) {
        addReceiver(port, match, phase, null);
    }

    public void addReceiver(Input<?> port, String match, String phase, Class<?> event) {
        Buffer own = receiver == null ? null : receiver.copy();
        (phase.equals("request") ? receivers : returns).add(new Attachment(port, match, own, null, event));
    }

    /** A line connector's connection to one receiver; a line class says what it keeps of it. */
    public void add(Input<?> port, double delayMs, double weight) {
        receivers.add(new Attachment(port, null, null, null));
    }

    /** What a sender's `send` does. It returns when the sender may continue. */
    public void offer(Object item, Output<?> sender) {
        if (reply != null) {
            call(item);
        } else if (join != null) {
            if (!(item instanceof Item)) throw new IllegalArgumentException("An item that reaches a join is an Item with the requestId of its request.");
            Tasks.spawn(() -> branch(sender, item));
        } else if (shared != null) {
            if (shared.put(new Held(item, Reply.calling.get()))) keepHandingOn(shared, this::fromShared);
        } else {
            for (Attachment each : chosen(item)) Tasks.spawn(() -> handOver(each, item));
        }
    }

    /** Whether a sender waits here for the reply to its call. */
    public boolean callerWaits() {
        return reply != null && reply.callerWaits;
    }

    /** What a callee's reply does: it settles the call it answers. */
    public void answer(Object reply) {
        this.reply.answer(reply);
    }

    public List<Attachment> chosen(Object item) {
        if (distribute == null) return receivers.isEmpty() ? List.of() : List.of(receivers.get(0));
        return distribute.choose(receivers, item);
    }

    /**
     * One item's way to one receiver: into its own Buffer, if it has one, or else Transfer and Deliver. It returns the
     * future of the item's handling, or null.
     */
    public CompletableFuture<Void> handOver(Attachment to, Object item) {
        if (to.buffer() == null) return carry(to, item);
        if (to.buffer().put(new Held(item, Reply.calling.get()))) {
            keepHandingOn(to.buffer(), () -> inTurn(to.buffer(),
                head -> to.port().owner.canAdmit() ? List.of(to) : List.of(), this::bind, () -> roomIn(List.of(to))));
        }
        return null;
    }

    /** Transfer, then Deliver: the future of the item's handling, or null when it is dropped. */
    public CompletableFuture<Void> carry(Attachment to, Object item) {
        Object carried = (to.transfer() == null ? transfer : to.transfer()).carry(item);
        return deliver.deliver(to.port(), carried);
    }

    /** Keep one task that hands on the items of `buffer`. */
    private void keepHandingOn(Buffer buffer, Runnable handOn) {
        synchronized (forwarding) {
            if (!forwarding.add(buffer)) return;
        }
        // One forwarder serves every item of the buffer, each with its own call (`Held`).
        Tasks.pool.execute(handOn);
    }

    /**
     * One ready receiver in turn takes each item of the shared buffer: a receiver that can admit it, or, when
     * receivers have buffers of their own, a receiver buffer with room. Any other Distribute hands each item to its
     * whole audience at once.
     */
    private void fromShared() {
        if (!distribute.to.equals("one-ready")) atOnce();
        else if (receiver == null) inTurn(shared, this::chosen, this::bind, () -> roomIn(receivers));
        else inTurn(shared, this::nextLane, this::intoLane, this::laneRoom);
    }

    /** What a held item waits for: room in one of the receivers ("wait", "poll"); nothing for "reject". */
    private CompletableFuture<Void> roomIn(List<Attachment> among) {
        if (deliver.whenBusy.equals("reject")) return null;
        return deliver.untilRoom(among.stream().<Input<?>>map(Attachment::port).toList());
    }

    /**
     * Items leave the buffer one at a time, oldest first. While no receiver is ready for the head, it stays held until
     * `waitFor` completes, or is dropped when there is nothing to wait for (Deliver "reject"). An item binds to a
     * receiver only when `bind` says the receiver took it; a refusal puts it back at the head.
     */
    private void inTurn(Buffer buffer, java.util.function.Function<Object, List<Attachment>> choose,
                        java.util.function.BiPredicate<Attachment, Object> bind,
                        java.util.function.Supplier<CompletableFuture<Void>> waitFor) {
        while (true) {
            Held held = (Held) buffer.oldest();
            Object item = held.item();
            Reply.calling.set(held.call());  // what is handed on from here belongs to the item's own call
            List<Attachment> chosen = choose.apply(item);
            CompletableFuture<Void> waiting = chosen.isEmpty() ? waitFor.get() : null;
            if (waiting != null) {
                waiting.join();
                continue;
            }
            if (!buffer.take(held)) continue;  // it was dropped meanwhile
            if (!chosen.isEmpty() && !bind.test(chosen.get(0), item)) {
                buffer.putBack(held);
                continue;
            }
            buffer.release();
        }
    }

    /** The next receiver in turn, in Distribute's rotation, whose own buffer has room. */
    private List<Attachment> nextLane(Object item) {
        synchronized (distribute) {
            for (int step = 0; step < receivers.size(); step++) {
                int index = (distribute.turn + step) % receivers.size();
                if (receivers.get(index).buffer().hasRoom()) {
                    distribute.turn = index + 1;
                    return List.of(receivers.get(index));
                }
            }
            return List.of();
        }
    }

    /** A receiver buffer with room takes the item at once. */
    private boolean intoLane(Attachment to, Object item) {
        handOver(to, item);
        return true;
    }

    /** Room in one of the receiver buffers; with no receiver yet, look again shortly. */
    private CompletableFuture<Void> laneRoom() {
        if (receivers.isEmpty()) return Tasks.after(1);
        CompletableFuture<?>[] rooms = receivers.stream().map(each -> each.buffer().room()).toArray(CompletableFuture[]::new);
        return CompletableFuture.anyOf(rooms).thenApply(room -> null);
    }

    /**
     * Carry the item to the receiver; it binds there only if the receiver admits it on arrival (with "reject", Deliver
     * drops what it cannot admit). False when the receiver refused it.
     */
    private boolean bind(Attachment to, Object item) {
        Object carried = (to.transfer() == null ? transfer : to.transfer()).carry(item);
        if (deliver.whenBusy.equals("reject")) {
            deliver.deliver(to.port(), carried);
            return true;
        }
        return to.port().owner.tryAdmit(to.port(), carried) != null;
    }

    /**
     * Each item leaves the shared buffer for every receiver Distribute chooses; it counts until each copy is
     * delivered, and an item nobody is chosen for is settled at once.
     */
    private void atOnce() {
        while (true) {
            Held held = (Held) shared.oldest();
            if (!shared.take(held)) continue;  // it was dropped meanwhile
            Object item = held.item();
            Reply.calling.set(held.call());  // the copies are handed on with the item's own call
            CompletableFuture<?>[] copies = chosen(item).stream()
                .map(each -> Tasks.spawn(() -> handOver(each, item))).toArray(CompletableFuture[]::new);
            CompletableFuture.allOf(copies).whenComplete((done, failed) -> shared.release());
        }
    }

    /**
     * Each branch is carried to the join at the receiver; once every branch is there, the item that completed the set
     * goes on.
     */
    private void branch(Output<?> sender, Object item) {
        Class<?> roleEvent = receivers.isEmpty() ? null : receivers.get(0).event();
        Object complete = join.arrive(sender, transfer.carry(item), senders, roleEvent);
        if (complete == null) return;
        for (Attachment each : chosen(complete)) deliver.deliver(each.port(), complete);
    }

    /**
     * The request goes out to every callee at once, with its call, which every task and handler started from here
     * carries along: that is how the callee's reply finds this call. The caller then waits for the reply or continues.
     */
    private void call(Object request) {
        Call call = reply.open();
        Call outer = Reply.calling.get();
        Reply.calling.set(call);
        List<CompletableFuture<CompletableFuture<Void>>> handing;
        try {
            handing = chosen(request).stream().map(callee -> Tasks.spawn(() -> handOver(callee, request))).toList();
        } finally {
            Reply.calling.set(outer);
        }
        boolean handed = handing.stream().map(CompletableFuture::join).anyMatch(handled -> handled != null);
        if (!handed) call.reply().completeExceptionally(new IllegalStateException("The callee could not admit the request."));
        reply.returned(call, returns);
    }
}
// endregion

// region studio:line:queue Queued
/**
 * A queued connection: every connection on the output gets its own copy after its own delay, and a receiver that
 * cannot admit it drops it. The sender continues at once.
 */
public class Queued extends Connector {
    public Queued() {
        super(
            new Distribute("all"),  // studio:uses element:distribute
            new Transfer(0),  // studio:uses element:transfer
            new Deliver("reject"));  // studio:uses element:deliver
    }

    /** One link per connection, with the connection's own delay. */
    @Override
    public void add(Input<?> port, double delayMs, double weight) {
        receivers.add(new Attachment(port, null, null, new Transfer(delayMs)));
    }
}
// endregion

// region studio:line:call BlockingCall
/**
 * A blocking call: the caller waits until the callee has handled the item, and the settlement returns over the same
 * delay. Only the output's first connection is called; a callee that cannot admit the call fails it.
 */
public class BlockingCall extends Connector {
    public BlockingCall() {
        super(
            new Transfer(0),  // studio:uses element:transfer
            new Deliver("reject"),  // studio:uses element:deliver
            Reply.withoutTimeout());  // studio:uses element:reply
    }

    @Override
    public void add(Input<?> port, double delayMs, double weight) {
        if (!receivers.isEmpty()) return;
        receivers.add(new Attachment(port, null, null, null));
        transfer.delayMs = delayMs;
        reply.replyDelayMs = delayMs;
    }

    @Override
    public void offer(Object item, Output<?> sender) {
        CompletableFuture<Void> handled = handOver(receivers.get(0), item);
        if (handled == null) throw new CallFailed("The callee could not admit the call.", null);
        reply.waitFor(handled, System.nanoTime());
    }
}
// endregion

// region studio:line:dispatch Dispatch
/**
 * A dispatch: the output's routing policy hands each item to one of the receivers, after that connection's delay;
 * one that cannot admit it rejects it. The sender continues at once, and the policy hears when the receiver is done.
 */
public class Dispatch extends Connector {
    public final RoutingPolicy routing;

    public Dispatch(RoutingPolicy routing) {
        super(
            new Distribute(routing == null ? new CapacityAware() : routing),  // studio:uses element:distribute
            new Transfer(0),  // studio:uses element:transfer
            new Deliver("reject"));  // studio:uses element:deliver
        this.routing = distribute.routing;
    }

    /** One link per connection, with its delay; the routing policy hears its weight. */
    @Override
    public void add(Input<?> port, double delayMs, double weight) {
        receivers.add(new Attachment(port, null, null, new Transfer(delayMs)));
        routing.bound(port, weight);
    }

    @Override
    public CompletableFuture<Void> handOver(Attachment to, Object item) {
        CompletableFuture<Void> handled = super.handOver(to, item);
        if (handled != null) handled.whenComplete((done, failed) -> routing.settled(to.port()));
        return handled;
    }
}
// endregion

// region studio:connector:pipe Pipe
/** Carries items from one writer to one reader in order, and the writer waits while the pipe is full. */
public class Pipe extends Connector {
    public Pipe() {
        super(
            new Buffer("shared", 8, "block"),  // studio:uses element:buffer
            new Distribute("one-ready"),  // studio:uses element:distribute
            new Transfer(0),  // studio:uses element:transfer
            new Deliver("wait"));  // studio:uses element:deliver
        new Role(this, "writer", "input");  // studio:role writer
        new Role(this, "reader", "output");  // studio:role reader
    }
}
// endregion

// region studio:connector:message-queue MessageQueue
/** Holds items from any number of producers until its one consumer is ready, and drops new items while full. */
public class MessageQueue extends Connector {
    public MessageQueue() {
        super(
            new Buffer("shared", 8, "drop-newest"),  // studio:uses element:buffer
            new Distribute("one-ready"),  // studio:uses element:distribute
            new Transfer(0),  // studio:uses element:transfer
            new Deliver("poll", 1));  // studio:uses element:deliver
        new Role(this, "producer", "input");  // studio:role producer
        new Role(this, "consumer", "output");  // studio:role consumer
    }
}
// endregion

// region studio:connector:competing-queue CompetingQueue
/** Holds items from producers and hands each one to the next ready consumer, so the consumers share the work. */
public class CompetingQueue extends Connector {
    public CompetingQueue() {
        super(
            new Buffer("shared", 8, "drop-newest"),  // studio:uses element:buffer
            new Distribute("one-ready"),  // studio:uses element:distribute
            new Transfer(0),  // studio:uses element:transfer
            new Deliver("poll", 1));  // studio:uses element:deliver
        new Role(this, "producer", "input");  // studio:role producer
        new Role(this, "consumer", "output");  // studio:role consumer
    }
}
// endregion

// region studio:connector:publish-subscribe PublishSubscribe
/**
 * Delivers each published event to every subscriber whose match it is, and to every subscriber without a match. The
 * publisher does not wait.
 */
public class PublishSubscribe extends Connector {
    public PublishSubscribe() {
        super(
            new Distribute("matching"),  // studio:uses element:distribute
            new Transfer(0),  // studio:uses element:transfer
            new Deliver("reject"));  // studio:uses element:deliver
        new Role(this, "publisher", "input");  // studio:role publisher
        new Role(this, "subscriber", "output");  // studio:role subscriber
    }
}
// endregion

// region studio:connector:broadcast Broadcast
/** Delivers each event to every receiver at once, and a receiver that cannot take it loses it. */
public class Broadcast extends Connector {
    public Broadcast() {
        super(
            new Distribute("all"),  // studio:uses element:distribute
            new Transfer(0),  // studio:uses element:transfer
            new Deliver("reject"));  // studio:uses element:deliver
        new Role(this, "sender", "input");  // studio:role sender
        new Role(this, "receiver", "output");  // studio:role receiver
    }
}
// endregion

// region studio:connector:call-return CallReturn
/** The caller waits for the matched reply, until it arrives or the call times out. */
public class CallReturn extends Connector {
    public CallReturn() {
        super(
            new Distribute("all"),  // studio:uses element:distribute
            new Transfer(0),  // studio:uses element:transfer
            new Deliver("reject"),  // studio:uses element:deliver
            new Reply(1000, 0, true));  // studio:uses element:reply
        new Role(this, "caller", "input");  // studio:role caller
        new Role(this, "callee", "output");  // studio:role callee
        new Role(this, "response", "input", "reply");  // studio:role response
        new Role(this, "return_", "output", "reply");  // studio:role return
    }
}
// endregion

// region studio:connector:call-return-async AsyncCallReturn
/** The caller continues at once, and each matched reply arrives later at a continuation input on the caller. */
public class AsyncCallReturn extends Connector {
    public AsyncCallReturn() {
        super(
            new Distribute("all"),  // studio:uses element:distribute
            new Transfer(0),  // studio:uses element:transfer
            new Deliver("reject"),  // studio:uses element:deliver
            new Reply(1000, 0, false));  // studio:uses element:reply
        new Role(this, "caller", "input");  // studio:role caller
        new Role(this, "callee", "output");  // studio:role callee
        new Role(this, "response", "input", "reply");  // studio:role response
        new Role(this, "return_", "output", "reply");  // studio:role return
    }
}
// endregion

// region studio:connector:correlated-join CorrelatedJoin
/** Waits until every branch has delivered its part of a request, then releases one item for it. */
public class CorrelatedJoin extends Connector {
    public CorrelatedJoin() {
        super(
            new Join(1000),  // studio:uses element:join
            new Distribute("all"),  // studio:uses element:distribute
            new Transfer(0),  // studio:uses element:transfer
            new Deliver("reject"));  // studio:uses element:deliver
        new Role(this, "branch", "input");  // studio:role branch
        new Role(this, "complete", "output");  // studio:role complete
    }
}
// endregion

// region studio:connector:ping-echo PingEcho
/**
 * The connector of a ping/echo watchdog. Each ping goes to one watched component as a call of its own, and the watchdog
 * continues at once; the component's echo returns to the watchdog only, whose Watch takes it in itself. An echo later
 * than Reply's timeout, the watchdog's, is lost.
 */
public class PingEcho extends Connector {
    private volatile PingEchoWatchdog watching;

    public PingEcho() {
        super(
            new Distribute("all"),  // studio:uses element:distribute
            new Transfer(0),  // studio:uses element:transfer
            new Deliver("reject"),  // studio:uses element:deliver
            new Reply(200, 0, false));  // studio:uses element:reply
        new Role(this, "watchdog", "input");  // studio:role watchdog
        new Role(this, "monitored", "output");  // studio:role monitored
        new Role(this, "answer", "input", "reply");  // studio:role answer
        new Role(this, "report", "output", "reply");  // studio:role report
    }

    /**
     * The watchdog's ping output makes it this connector's watchdog: it watches every component attached to receive
     * pings, and its timeout is Reply's.
     */
    @Override
    public void addSender(Output<?> output, String phase) {
        super.addSender(output, phase);
        if (!phase.equals("request") || !(output.owner instanceof PingEchoWatchdog watchdog)) return;
        watching = watchdog;
        watchdog.uses(this);
        reply.timeoutMs = watchdog.timeoutMs;
        for (Attachment each : receivers) watchdog.watch(each.port().owner);
    }

    @Override
    public void addReceiver(Input<?> port, String match, String phase) {
        super.addReceiver(port, match, phase);
        if (phase.equals("request") && watching != null) watching.watch(port.owner);
    }

    /** Send one ping to one watched component; the watchdog continues at once. */
    public void ping(Check check) {
        Tasks.spawn(() -> carryPing(check));
    }

    private void carryPing(Check check) {
        PingEchoWatchdog watchdog = watching;
        Call call = new Call(watchdog, System.nanoTime(), new CompletableFuture<>());
        Reply.calling.set(call);  // the component's echo settles this call
        boolean handed;
        try {
            handed = chosen(check.ping).stream().filter(each -> each.port().owner == check.component)
                .map(each -> handOver(each, check.ping)).anyMatch(handling -> handling != null);
        } finally {
            Reply.calling.remove();
        }
        if (!handed) return;  // refused: nothing returns, and the Watch judges the ping at its timeout
        try {
            reply.waitFor(call.reply(), call.opened());
        } catch (CallFailed late) {
            return;  // later than the timeout: the Watch has judged it already
        }
        if (returns.stream().anyMatch(each -> each.port().owner == watchdog)) watchdog.echoed(check);
    }
}
// endregion

// region studio:connector:heartbeat Heartbeat
/**
 * The connector of a heartbeat watchdog. Each watched component sends on its own; a heartbeat goes to the watchdog
 * only, whose Watch takes it in itself, without a queue, and does not answer.
 */
public class Heartbeat extends Connector {
    public Heartbeat() {
        super(
            new Distribute("all"),  // studio:uses element:distribute
            new Transfer(0),  // studio:uses element:transfer
            new Deliver("reject"));  // studio:uses element:deliver
        new Role(this, "monitored", "input");  // studio:role monitored
        new Role(this, "watchdog", "output");  // studio:role watchdog
    }

    /**
     * A watched component's heartbeat output: its Heartbeat routine beats here, at the watchdog's interval, and the
     * watchdog watches its component.
     */
    @Override
    public void addSender(Output<?> output, String phase) {
        super.addSender(output, phase);
        output.heartbeats.add(this);
        HeartbeatWatchdog watchdog = listening();
        if (watchdog != null && output.owner != null) watchdog.watch(output.owner);
    }

    /** The watchdog's input: it watches every component attached to send heartbeats. */
    @Override
    public void addReceiver(Input<?> port, String match, String phase) {
        super.addReceiver(port, match, phase);
        HeartbeatWatchdog watchdog = listening();
        for (Output<?> sender : senders) if (watchdog != null && sender.owner != null) watchdog.watch(sender.owner);
    }

    /** The watchdog whose Watch takes in this connector's heartbeats, once it is attached. */
    public HeartbeatWatchdog listening() {
        for (Attachment each : receivers) if (each.port().owner instanceof HeartbeatWatchdog watchdog) return watchdog;
        return null;
    }

    /** A heartbeat travels to the watchdog, which hears it from the sender's component. */
    @Override
    public void offer(Object item, Output<?> sender) {
        for (Attachment each : chosen(item)) Tasks.spawn(() -> beat(each, item, sender));
    }

    private void beat(Attachment receiver, Object item, Output<?> sender) {
        transfer.carry(item);
        if (receiver.port().owner instanceof HeartbeatWatchdog watchdog && sender != null && sender.owner != null) {
            watchdog.heard(sender.owner);
        }
    }
}
// endregion

// region studio:policy-interface RoutingPolicy
/**
 * How a Dispatch chooses the one receiver of an item; an inline policy of a design fills this in. Every receiver
 * counts as eligible here: failures are what the simulator assumes.
 */
public abstract class RoutingPolicy {
    public abstract Input<?> choose(List<Input<?>> receivers, Object item);

    /** Hears that the wiring bound `receiver` with the weight of its connection. Only a policy that weighs uses it. */
    public void bound(Input<?> receiver, double weight) {
    }

    /** Hears that `receiver` finished an item it was given. Only a policy that asks for feedback uses it. */
    public void settled(Input<?> receiver) {
    }
}
// endregion

// region studio:policy:round-robin RoundRobin
/** Each receiver in turn, starting after the last one chosen. */
public class RoundRobin extends RoutingPolicy {
    private int last = -1;

    @Override
    public synchronized Input<?> choose(List<Input<?>> receivers, Object item) {
        if (receivers.isEmpty()) return null;
        last = (last + 1) % receivers.size();
        return receivers.get(last);
    }
}
// endregion

// region studio:policy:uniform-random UniformRandom
/** Any receiver, each as likely as the others. */
public class UniformRandom extends RoutingPolicy {
    @Override
    public Input<?> choose(List<Input<?>> receivers, Object item) {
        if (receivers.isEmpty()) return null;
        return receivers.get(ThreadLocalRandom.current().nextInt(receivers.size()));
    }
}
// endregion

// region studio:policy:weighted-random WeightedRandom
/**
 * Any receiver with a positive weight, as likely as its share of the weights. Each weight is its connection's, which
 * the wiring binds (`connect(Dispatch.class, receiver, delayMs, weight)`).
 */
public class WeightedRandom extends RoutingPolicy {
    private final Map<Input<?>, Double> weights = new HashMap<>();

    @Override
    public synchronized void bound(Input<?> receiver, double weight) {
        weights.put(receiver, weight);
    }

    @Override
    public synchronized Input<?> choose(List<Input<?>> receivers, Object item) {
        List<Input<?>> weighted = receivers.stream().filter(each -> weights.getOrDefault(each, 1.0) > 0).toList();
        double total = weighted.stream().mapToDouble(each -> weights.getOrDefault(each, 1.0)).sum();
        double point = ThreadLocalRandom.current().nextDouble(total > 0 ? total : 1);
        for (Input<?> each : weighted) {
            point -= weights.getOrDefault(each, 1.0);
            if (point < 0) return each;
        }
        return null;
    }
}
// endregion

// region studio:policy:least-outstanding LeastOutstanding
/** The receiver with the fewest items it was given and has not finished; it hears when one is finished. */
public class LeastOutstanding extends RoutingPolicy {
    private final Map<Input<?>, Integer> outstanding = new HashMap<>();

    @Override
    public synchronized Input<?> choose(List<Input<?>> receivers, Object item) {
        Input<?> chosen = null;
        for (Input<?> each : receivers) {
            if (chosen == null || outstanding.getOrDefault(each, 0) < outstanding.getOrDefault(chosen, 0)) chosen = each;
        }
        if (chosen != null) outstanding.merge(chosen, 1, Integer::sum);
        return chosen;
    }

    @Override
    public synchronized void settled(Input<?> receiver) {
        outstanding.merge(receiver, -1, Integer::sum);
    }
}
// endregion

// region studio:policy:least-reported-queue LeastReportedQueue
/** The receiver that reports the shortest queue. */
public class LeastReportedQueue extends RoutingPolicy {
    @Override
    public Input<?> choose(List<Input<?>> receivers, Object item) {
        Input<?> chosen = null;
        for (Input<?> each : receivers) {
            if (chosen == null || each.owner.admitted() < chosen.owner.admitted()) chosen = each;
        }
        return chosen;
    }
}
// endregion

// region studio:policy:capacity-aware CapacityAware
/** The least loaded of the receivers that can admit the item now. */
public class CapacityAware extends RoutingPolicy {
    @Override
    public Input<?> choose(List<Input<?>> receivers, Object item) {
        Input<?> chosen = null;
        for (Input<?> each : receivers) {
            if (each.owner.canAdmit() && (chosen == null || load(each) < load(chosen))) chosen = each;
        }
        return chosen;
    }

    private static double load(Input<?> receiver) {
        return (double) receiver.owner.admitted() / (1 + receiver.owner.waitingPlaces);
    }
}
// endregion

// region studio:platform Platform
/**
 * The platform a design runs on. It is named here and not written out: it gives each host by its name, restarts a
 * component (`restart`), and keeps the time (`clock`).
 */
public interface Platform {
    Host host(String name);

    Restart restart();

    Clock clock();
}
// endregion

// region studio:host Host
/** A host of the platform: it runs a component with `queue` waiting places, and gives it the platform. Named, not written out. */
public interface Host {
    <C extends Component> C run(C component, int queue);

    default <C extends Component> C run(C component) {
        return run(component, 0);
    }
}
// endregion

// region studio:platform:remote Remote
/** The end of a connector on another host, which the platform reaches over the network. Named, not written out. */
public interface Remote {
    void send(Object item);
}
// endregion

// region studio:platform:restart Restart
/**
 * Starting a component again: a service of the platform, named and not written out. It returns the component's startup
 * time in milliseconds, after which it serves again.
 */
public interface Restart {
    double restart(Component component);
}
// endregion

// region studio:platform:clock Clock
/**
 * The platform's time, in milliseconds: named, not written out. `after` runs an action later; `timeout` runs one after
 * everything else due at the same instant, so that what arrives exactly at a timeout is in time.
 */
public interface Clock {
    double now();

    void after(double ms, Runnable action);

    void timeout(double ms, Runnable action);
}
// endregion

// region studio:restriction SendsOnlyOver
/**
 * The base of every style role class: a component whose outputs may be bound only over the connector classes its role
 * class lists (`sendsOver`; none: it binds no output to a connector), and, where the role's routes say so, only where
 * the caller waits for the reply (`waits`, null: either). The check is made where the wiring binds an output; an output
 * bound to nothing may still be declared and sent on. Replying to a call that reached it is always allowed.
 */
public abstract class SendsOnlyOver extends Component {
    private final List<Class<? extends Connector>> sendsOver;
    private final Boolean waits;

    protected SendsOnlyOver(List<Class<? extends Connector>> sendsOver) {
        this(sendsOver, null);
    }

    protected SendsOnlyOver(List<Class<? extends Connector>> sendsOver, Boolean waits) {
        this.sendsOver = sendsOver;
        this.waits = waits;
    }

    public final List<Class<? extends Connector>> sendsOver() {
        return sendsOver;
    }

    public final Boolean waits() {
        return waits;
    }

    @Override
    public boolean maySendOver(Connector connector, String phase) {
        if (phase.equals("reply")) return true;
        if (sendsOver().stream().noneMatch(kind -> kind.isInstance(connector))) return false;
        return waits() == null || connector.callerWaits() == waits();
    }
}
// endregion

// region studio:role:pipes-and-filters/source PipesAndFiltersSource
/** The source role of Pipes and filters: binds its outputs only over Queued or Pipe. */
public class PipesAndFiltersSource extends SendsOnlyOver {
    public PipesAndFiltersSource() { super(List.of(Queued.class, Pipe.class)); }
}
// endregion

// region studio:role:pipes-and-filters/filter Filter
/** The filter role of Pipes and filters: binds its outputs only over Queued or Pipe. */
public class Filter extends SendsOnlyOver {
    public Filter() { super(List.of(Queued.class, Pipe.class)); }
}
// endregion

// region studio:role:pipes-and-filters/sink Sink
/** The sink role of Pipes and filters, Workflow and Fork and join: binds no output to a connector. */
public class Sink extends SendsOnlyOver {
    public Sink() { super(List.of()); }
}
// endregion

// region studio:role:brokered-worker/producer BrokeredWorkerProducer
/** The producer role of Brokered worker: binds its outputs only over Queued, BlockingCall, MessageQueue, CallReturn or
 * AsyncCallReturn. */
public class BrokeredWorkerProducer extends SendsOnlyOver {
    public BrokeredWorkerProducer() { super(List.of(
        Queued.class, BlockingCall.class, MessageQueue.class, CallReturn.class, AsyncCallReturn.class)); }
}
// endregion

// region studio:role:brokered-worker/broker Broker
/** The broker role of Brokered worker: binds its outputs only over Queued, Dispatch, BlockingCall, MessageQueue,
 * CompetingQueue, CallReturn or AsyncCallReturn. */
public class Broker extends SendsOnlyOver {
    public Broker() { super(List.of(
        Queued.class, Dispatch.class, BlockingCall.class, MessageQueue.class, CompetingQueue.class, CallReturn.class,
        AsyncCallReturn.class)); }
}
// endregion

// region studio:role:brokered-worker/worker Worker
/** The worker role of Brokered worker: binds no output to a connector. */
public class Worker extends SendsOnlyOver {
    public Worker() { super(List.of()); }
}
// endregion

// region studio:role:publish-subscribe/publisher Publisher
/** The publisher role of Publish–subscribe: binds its outputs only over Queued or PublishSubscribe. */
public class Publisher extends SendsOnlyOver {
    public Publisher() { super(List.of(Queued.class, PublishSubscribe.class)); }
}
// endregion

// region studio:role:publish-subscribe/subscriber Subscriber
/** The subscriber role of Publish–subscribe: binds no output to a connector. */
public class Subscriber extends SendsOnlyOver {
    public Subscriber() { super(List.of()); }
}
// endregion

// region studio:role:batch-sequential/producer BatchSequentialProducer
/** The producer role of Batch sequential: binds its outputs only over Queued, MessageQueue, CompetingQueue,
 * PublishSubscribe, Broadcast, Dispatch, Pipe or CorrelatedJoin. */
public class BatchSequentialProducer extends SendsOnlyOver {
    public BatchSequentialProducer() { super(List.of(
        Queued.class, MessageQueue.class, CompetingQueue.class, PublishSubscribe.class, Broadcast.class, Dispatch.class,
        Pipe.class, CorrelatedJoin.class)); }
}
// endregion

// region studio:role:batch-sequential/gate Gate
/** The gate role of Batch sequential: binds its outputs only over Queued, MessageQueue, CompetingQueue,
 * PublishSubscribe, Broadcast, Dispatch, Pipe or CorrelatedJoin. */
public class Gate extends SendsOnlyOver {
    public Gate() { super(List.of(
        Queued.class, MessageQueue.class, CompetingQueue.class, PublishSubscribe.class, Broadcast.class, Dispatch.class,
        Pipe.class, CorrelatedJoin.class)); }
}
// endregion

// region studio:role:batch-sequential/consumer Consumer
/** The consumer role of Batch sequential and Asynchronous messaging: binds no output to a connector. */
public class Consumer extends SendsOnlyOver {
    public Consumer() { super(List.of()); }
}
// endregion

// region studio:role:workflow/source WorkflowSource
/** The source role of Workflow: binds its outputs only over Queued, MessageQueue, CompetingQueue, PublishSubscribe,
 * Broadcast, Dispatch, Pipe or CorrelatedJoin. */
public class WorkflowSource extends SendsOnlyOver {
    public WorkflowSource() { super(List.of(
        Queued.class, MessageQueue.class, CompetingQueue.class, PublishSubscribe.class, Broadcast.class, Dispatch.class,
        Pipe.class, CorrelatedJoin.class)); }
}
// endregion

// region studio:role:fork-join/fork Fork
/** The fork role of Fork and join: binds its outputs only over Broadcast or Queued. */
public class Fork extends SendsOnlyOver {
    public Fork() { super(List.of(Broadcast.class, Queued.class)); }
}
// endregion

// region studio:role:fork-join/branch Branch
/** The branch role of Fork and join: binds its outputs only over CorrelatedJoin. */
public class Branch extends SendsOnlyOver {
    public Branch() { super(List.of(CorrelatedJoin.class)); }
}
// endregion

// region studio:role:asynchronous-messaging/producer AsynchronousMessagingProducer
/** The producer role of Asynchronous messaging: binds its outputs only over Queued, MessageQueue or CompetingQueue. */
public class AsynchronousMessagingProducer extends SendsOnlyOver {
    public AsynchronousMessagingProducer() { super(List.of(Queued.class, MessageQueue.class, CompetingQueue.class)); }
}
// endregion

// region studio:role:implicit-invocation/announcer Announcer
/** The announcer role of Implicit invocation: binds its outputs only over PublishSubscribe or Broadcast. */
public class Announcer extends SendsOnlyOver {
    public Announcer() { super(List.of(PublishSubscribe.class, Broadcast.class)); }
}
// endregion

// region studio:role:implicit-invocation/handler Handler
/** The handler role of Implicit invocation: binds its outputs only over BlockingCall, CallReturn or AsyncCallReturn. */
public class Handler extends SendsOnlyOver {
    public Handler() { super(List.of(BlockingCall.class, CallReturn.class, AsyncCallReturn.class)); }
}
// endregion

// region studio:role:data-triggered/store DataTriggeredStore
/** The store role of Data-triggered: binds its outputs only over PublishSubscribe or Broadcast. */
public class DataTriggeredStore extends SendsOnlyOver {
    public DataTriggeredStore() { super(List.of(PublishSubscribe.class, Broadcast.class)); }
}
// endregion

// region studio:role:call-return/caller Caller
/** The caller role of Call–return: binds its outputs only over BlockingCall, CallReturn or AsyncCallReturn. */
public class Caller extends SendsOnlyOver {
    public Caller() { super(List.of(BlockingCall.class, CallReturn.class, AsyncCallReturn.class)); }
}
// endregion

// region studio:role:call-return/callee Callee
/** The callee role of Call–return: binds no output to a connector. */
public class Callee extends SendsOnlyOver {
    public Callee() { super(List.of()); }
}
// endregion

// region studio:role:client-server/client Client
/** The client role of Client–server, Object / abstract data type and Service-oriented: binds its outputs only over
 * BlockingCall, CallReturn or AsyncCallReturn. */
public class Client extends SendsOnlyOver {
    public Client() { super(List.of(BlockingCall.class, CallReturn.class, AsyncCallReturn.class)); }
}
// endregion

// region studio:role:client-server/server Server
/** The server role of Client–server: binds no output to a connector. */
public class Server extends SendsOnlyOver {
    public Server() { super(List.of()); }
}
// endregion

// region studio:role:main-subroutine/main Main
/** The main role of Main program and subroutines: binds its outputs only over BlockingCall or CallReturn, where the
 * caller waits for the reply. */
public class Main extends SendsOnlyOver {
    public Main() { super(List.of(BlockingCall.class, CallReturn.class), true); }
}
// endregion

// region studio:role:main-subroutine/subroutine Subroutine
/** The subroutine role of Main program and subroutines: binds its outputs only over BlockingCall or CallReturn, where
 * the caller waits for the reply. */
public class Subroutine extends SendsOnlyOver {
    public Subroutine() { super(List.of(BlockingCall.class, CallReturn.class), true); }
}
// endregion

// region studio:role:object-oriented/object ObjectOrientedObject
/** The object role of Object / abstract data type: binds its outputs only over BlockingCall, CallReturn or
 * AsyncCallReturn. */
public class ObjectOrientedObject extends SendsOnlyOver {
    public ObjectOrientedObject() { super(List.of(BlockingCall.class, CallReturn.class, AsyncCallReturn.class)); }
}
// endregion

// region studio:role:service-oriented/registry Registry
/** The registry role of Service-oriented: binds no output to a connector. */
public class Registry extends SendsOnlyOver {
    public Registry() { super(List.of()); }
}
// endregion

// region studio:role:service-oriented/provider Provider
/** The provider role of Service-oriented: binds its outputs only over BlockingCall, CallReturn or AsyncCallReturn. */
public class Provider extends SendsOnlyOver {
    public Provider() { super(List.of(BlockingCall.class, CallReturn.class, AsyncCallReturn.class)); }
}
// endregion

// region studio:role:blackboard/board Board
/** The board role of Blackboard: binds its outputs only over PublishSubscribe or Broadcast. */
public class Board extends SendsOnlyOver {
    public Board() { super(List.of(PublishSubscribe.class, Broadcast.class)); }
}
// endregion

// region studio:role:model-view-controller/model Model
/** The model role of Model–View–Controller: binds its outputs only over PublishSubscribe or Broadcast. */
public class Model extends SendsOnlyOver {
    public Model() { super(List.of(PublishSubscribe.class, Broadcast.class)); }
}
// endregion

// region studio:role:microservice/store MicroserviceStore
/** The store role of Microservices: binds no output to a connector. */
public class MicroserviceStore extends SendsOnlyOver {
    public MicroserviceStore() { super(List.of()); }
}
// endregion

// region studio:role:broker/service Service
/** The service role of Broker: binds no output to a connector. */
public class Service extends SendsOnlyOver {
    public Service() { super(List.of()); }
}
// endregion

// region studio:role:industrial-edge/cloud Cloud
/** The cloud role of Industrial edge: binds no output to a connector. */
public class Cloud extends SendsOnlyOver {
    public Cloud() { super(List.of()); }
}
// endregion

/** One ping a ping/echo watchdog sent to one component, in one of its serving periods. */
public final class Check {
    public final Component component;
    public final Object ping;
    public final Object serving;
    public volatile boolean echoed = false;
    public volatile boolean judged = false;

    public Check(Component component, Object ping, Object serving) {
        this.component = component;
        this.ping = ping;
        this.serving = serving;
    }
}

// region studio:watchdog:ping-echo PingEchoWatchdog
/**
 * A ping/echo watchdog: its Watch pings each watched component every `intervalMs` over its PingEcho connector, and
 * judges each ping once, `timeoutMs` after sending it. An echo that has arrived by then, even exactly then, passes the
 * check; otherwise the check is missed and the component is suspected. With onFailure "restart" the Watch restarts it
 * through the platform and sends it no ping for its startup time, its grace period, so that no restart loop follows;
 * with "report" it only reports, keeps pinging every round, and trusts the component again after its next echo in
 * time. The Watch sends and takes in its messages itself: its input has no handler.
 */
public class PingEchoWatchdog extends Component {
    public final double intervalMs;
    public final double timeoutMs;
    public final String onFailure;
    private final java.util.function.Supplier<?> ping;
    private final List<Component> watched = new ArrayList<>();
    private final Set<Component> suspected = new HashSet<>();
    private final Map<Component, Double> grace = new HashMap<>();
    private PingEcho connector;

    public PingEchoWatchdog(java.util.function.Supplier<?> ping, double intervalMs, double timeoutMs, String onFailure) {
        this.ping = ping;
        this.intervalMs = intervalMs;
        this.timeoutMs = timeoutMs;
        this.onFailure = onFailure;
    }

    /** The Watch's input. Its connector hands it each echo with the ping it answers (`echoed`). */
    public <T> Input<T> takeIn() {
        return new Input<>(this, echo -> { });
    }

    public synchronized void uses(PingEcho connector) {
        this.connector = connector;
    }

    public synchronized void watch(Component component) {
        if (!watched.contains(component)) watched.add(component);
    }

    public synchronized Set<Component> suspected() {
        return Set.copyOf(suspected);
    }

    /** When it begins serving, it trusts everyone and starts a round. */
    @Override
    public synchronized void began() {
        super.began();
        suspected.clear();
        grace.clear();
        round(serving);
    }

    /** While it does not serve, it does nothing and forgets what it knew. */
    @Override
    public synchronized void stopped() {
        super.stopped();
        suspected.clear();
    }

    private synchronized void round(Object period) {
        if (serving != period) return;
        Clock clock = platform.clock();
        for (Component component : watched) {
            if (clock.now() < grace.getOrDefault(component, 0.0)) continue;  // in its grace period after a restart
            Check check = new Check(component, ping.get(), period);
            sendPing(check);
            clock.timeout(timeoutMs, () -> judge(check));
        }
        clock.after(intervalMs, () -> round(period));
    }

    /** One ping to one watched component, over the watchdog's PingEcho connector. */
    public void sendPing(Check check) {
        if (connector != null) connector.ping(check);
    }

    /** An echo reached the Watch. One for an earlier serving period, or after the judgment, is ignored. */
    public synchronized void echoed(Check check) {
        if (check.serving == serving && !check.judged) check.echoed = true;
    }

    private void judge(Check check) {
        synchronized (this) {
            if (check.serving != serving) return;
            check.judged = true;
            if (check.echoed) {
                suspected.remove(check.component);
                return;
            }
            suspected.add(check.component);
            if (!onFailure.equals("restart")) return;
        }
        // A restart may make the platform call another watchdog's began, so it is made without holding this lock.
        double startupMs = platform.restart().restart(check.component);
        synchronized (this) {
            grace.put(check.component, platform.clock().now() + startupMs);
        }
    }
}
// endregion

// region studio:watchdog:heartbeat HeartbeatWatchdog
/**
 * A heartbeat watchdog: its Watch keeps one timer per watched component. Each heartbeat that arrives sets that
 * component's timer to `timeoutMs` and trusts it; when the Watch begins serving, every timer is set to `timeoutMs`.
 * When a timer runs out, the component is suspected. With onFailure "restart" the Watch restarts it through the
 * platform and sets its timer to the component's startup time plus the timeout; with "report" it sets the timer to the
 * timeout again and trusts the component after its next heartbeat. The interval is the one its watched components'
 * Heartbeat routines send at.
 */
public class HeartbeatWatchdog extends Component {
    public final double intervalMs;
    public final double timeoutMs;
    public final String onFailure;
    private final List<Component> watched = new ArrayList<>();
    private final Set<Component> suspected = new HashSet<>();
    private final Map<Component, Double> deadline = new HashMap<>();

    public HeartbeatWatchdog(double intervalMs, double timeoutMs, String onFailure) {
        this.intervalMs = intervalMs;
        this.timeoutMs = timeoutMs;
        this.onFailure = onFailure;
    }

    /** The Watch's input. Its connector hands it each heartbeat with its sender (`heard`). */
    public <T> Input<T> takeIn() {
        return new Input<>(this, heartbeat -> { });
    }

    public synchronized void watch(Component component) {
        if (!watched.contains(component)) watched.add(component);
    }

    public synchronized Set<Component> suspected() {
        return Set.copyOf(suspected);
    }

    /** When it begins serving, it trusts everyone and sets every timer to the timeout. */
    @Override
    public synchronized void began() {
        super.began();
        suspected.clear();
        for (Component component : watched) setTimer(component, timeoutMs);
    }

    /** While it does not serve, it does nothing and forgets what it knew. */
    @Override
    public synchronized void stopped() {
        super.stopped();
        suspected.clear();
    }

    /** A heartbeat reached the Watch: the component is trusted, and its timer is set anew. */
    public synchronized void heard(Component component) {
        if (serving == null) return;
        watch(component);
        suspected.remove(component);
        setTimer(component, timeoutMs);
    }

    private void setTimer(Component component, double ms) {
        Clock clock = platform.clock();
        Object period = serving;
        deadline.put(component, clock.now() + ms);
        clock.timeout(ms, () -> expire(component, period));
    }

    private void expire(Component component, Object period) {
        synchronized (this) {
            if (serving != period || platform.clock().now() < deadline.get(component)) return;  // a later heartbeat moved the timer
            suspected.add(component);
        }
        // A restart may make the platform call another watchdog's began, so it is made without holding this lock.
        double startupMs = onFailure.equals("restart") ? platform.restart().restart(component) : 0;
        synchronized (this) {
            setTimer(component, startupMs + timeoutMs);
        }
    }
}
// endregion
