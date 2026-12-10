// The Studio framework for C++: the classes a design's code builds on.
//
// It is written for reading. Each class shows its mechanism in as few lines as it allows, and leaves out errors
// outside a connector's contract and performance. Every event type of a design derives from `Event`, which carries
// the two facts connectors read: `request_class`, which a subscriber's match compares, and `request_id`, by which
// Join groups the branches of one original request.
//
// Threads: a component handles its items one at a time on a thread of its own, and a connector carries items on
// threads it starts. Every wait in the framework also ends when its thread is asked to stop, so an object that owns
// threads stops and joins them when it is destroyed.
//
// The Code view of Architecture Studio cuts this file into classes at the lines `region studio:{concept} {Class}`;
// a `studio:uses` mark names an element a connector composes, and a `studio:role` mark a role it offers.
//
// Header-only, the standard library only, C++20 (std::jthread, std::stop_token, designated initializers):
//   c++ -std=c++20 -pthread
#pragma once

#include <algorithm>
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdio>
#include <cstdint>
#include <deque>
#include <exception>
#include <functional>
#include <future>
#include <list>
#include <map>
#include <memory>
#include <mutex>
#include <optional>
#include <random>
#include <set>
#include <stdexcept>
#include <stop_token>
#include <string>
#include <thread>
#include <type_traits>
#include <typeindex>
#include <utility>
#include <vector>

namespace studio {

class Component;
class Connector;
class BlockingCall;
class Dispatch;
class Heartbeat;
class HeartbeatWatchdog;
class Host;
class Queued;
class RoutingPolicy;
struct Call;
template <class E>
class Output;

/** An event a design sends. Each event type of a design derives from it. */
struct Event {
    std::string request_class;  // what a subscriber's match compares
    int request_id = 0;         // what Join groups the branches of one request by
    virtual ~Event() = default;
};

/** An event on its way. It is shared, since a connector may hand one item to several receivers. */
using Item = std::shared_ptr<const Event>;

/** An event type of a design's hierarchy, as the design's code declares it (`declare_event`): its direct parents,
    whether an event is one, and how to make one for the request another event belongs to. C++ cannot read a
    struct's bases at run time, so the declaration states them. */
struct EventType {
    std::vector<std::type_index> parents;
    std::function<bool(const Event&)> holds;
    std::function<Item(const Event&)> make;
};

/** Every event type the design's code declared, by type. */
inline std::map<std::type_index, EventType>& event_types() {
    static std::map<std::type_index, EventType> declared;
    return declared;
}

/** Declares the event type T with its parents, for a Join to find the type every branch is. */
template <class T, class... Parents>
bool declare_event() {
    event_types().insert_or_assign(std::type_index(typeid(T)), EventType{
        {std::type_index(typeid(Parents))...},
        [](const Event& event) { return dynamic_cast<const T*>(&event) != nullptr; },
        [](const Event& facts) {
            auto made = std::make_shared<T>();
            made->request_class = facts.request_class;
            made->request_id = facts.request_id;
            return Item(std::move(made));
        }});
    return true;
}

/** An item with the call its request is part of, if any. Buffers and the items on their way keep the two together,
    so that whoever hands the item on later acts for that call, and a reply still finds its caller. */
struct Carried {
    Item item;
    std::shared_ptr<Call> calling;
};

using SteadyClock = std::chrono::steady_clock;

/** A duration a design states in milliseconds. */
inline SteadyClock::duration millis(double milliseconds) {
    return std::chrono::duration_cast<SteadyClock::duration>(std::chrono::duration<double, std::milli>(milliseconds));
}

/** Whether a port takes part in a call's request or in its reply. */
enum class Phase { request, reply };

// Waiting. A thread the framework starts is asked to stop when its owner is destroyed; every wait below then
// throws `Stopped`, and the thread ends.

struct Stopped {};

/** The running thread's stop request. */
inline thread_local std::stop_token stopping;

/** What the running thread works for: the component whose handler runs, and the call whose request it handles. */
struct Context {
    Component* handling = nullptr;
    std::shared_ptr<Call> calling;
};
inline thread_local Context context;

/** Wait on `changed` until `ready()` holds, or until `deadline`: false when the deadline came first. */
template <class Ready>
bool wait_until(std::condition_variable_any& changed, std::unique_lock<std::mutex>& lock, Ready ready,
                std::optional<SteadyClock::time_point> deadline = std::nullopt) {
    const bool done = deadline ? changed.wait_until(lock, stopping, *deadline, ready)
                               : changed.wait(lock, stopping, ready);
    if (stopping.stop_requested()) throw Stopped{};
    return done;
}

inline void sleep_until(SteadyClock::time_point time) {
    std::mutex mutex;
    std::condition_variable_any never;
    std::unique_lock lock(mutex);
    wait_until(never, lock, [] { return false; }, time);
}

inline void sleep_for(SteadyClock::duration duration) { sleep_until(SteadyClock::now() + duration); }

/** Whether `future` is ready by `deadline`; without one, wait as long as it takes. A future cannot be interrupted,
    so the wait asks every millisecond whether the thread must stop. */
template <class T>
bool ready_by(const std::shared_future<T>& future, std::optional<SteadyClock::time_point> deadline) {
    while (future.wait_for(std::chrono::milliseconds(1)) != std::future_status::ready) {
        if (stopping.stop_requested()) throw Stopped{};
        if (deadline && SteadyClock::now() >= *deadline) return false;
    }
    return true;
}

// Room. Whenever a component or a buffer frees a place, or a connector gains a receiver, `room_changed` is
// signalled, so that a sender can wait for room in any of several receivers at once.

inline std::mutex room_mutex;
inline std::condition_variable_any room_changed;

inline void room_freed() {
    { std::scoped_lock lock(room_mutex); }
    room_changed.notify_all();
}

inline void wait_for_room(const std::function<bool()>& has_room) {
    std::unique_lock lock(room_mutex);
    wait_until(room_changed, lock, has_room);
}

// Nothing fails silently: an exception that no one waits for is written to stderr and counted.

inline std::atomic<int> failures_reported = 0;

inline int failures() { return failures_reported; }

inline void report(std::exception_ptr failure) {
    ++failures_reported;
    try {
        std::rethrow_exception(failure);
    } catch (const std::exception& error) {
        std::fprintf(stderr, "studio: %s\n", error.what());
    } catch (...) {
        std::fprintf(stderr, "studio: a failure that is no std::exception\n");
    }
}

/** How many threads the framework has started and not yet joined, so that a test can check that a running design
    keeps them bounded: one per component, per owner's timers, per buffer and per receiver a connector hands on to. */
inline std::atomic<int> held_threads = 0;

inline int threads_held() { return held_threads; }

/** Long-lived threads an owner starts, each with the context of the thread that started it. The owner stops them
    all and waits until each has ended when it is destroyed, or earlier with `stop`. */
class Tasks {
public:
    Tasks() = default;
    Tasks(const Tasks&) = delete;
    Tasks& operator=(const Tasks&) = delete;
    ~Tasks() { stop(); }

    void spawn(std::function<void()> work) {
        std::scoped_lock lock(mutex_);
        if (stopped_) return;
        ++held_threads;
        threads_.emplace_back([work = std::move(work), started = context](std::stop_token stop) {
            stopping = stop;
            context = started;
            try {
                work();
            } catch (const Stopped&) {
                // asked to stop: the work ends here
            } catch (...) {
                report(std::current_exception());
            }
        });
    }

    void stop() {
        std::list<std::jthread> threads;
        {
            std::scoped_lock lock(mutex_);
            stopped_ = true;
            threads.swap(threads_);
        }
        for (std::jthread& thread : threads) thread.request_stop();
        for (std::jthread& thread : threads) thread.join();
        held_threads -= static_cast<int>(threads.size());
    }

private:
    std::mutex mutex_;
    bool stopped_ = false;
    std::list<std::jthread> threads_;
};

/** Work an owner schedules for later. One thread of the owner's runs it in time order, each piece with the call of
    the thread that scheduled it; the owner stops the thread when it is destroyed. */
class Timers {
public:
    Timers() = default;
    Timers(const Timers&) = delete;
    Timers& operator=(const Timers&) = delete;
    ~Timers() { stop(); }

    void at(SteadyClock::time_point when, std::function<void()> work) {
        {
            std::scoped_lock lock(mutex_);
            if (stopped_) return;
            due_.emplace(when, Due{std::move(work), context.calling});
            if (!thread_.joinable()) {
                ++held_threads;
                thread_ = std::jthread([this](std::stop_token stop) { run(stop); });
            }
        }
        changed_.notify_all();
    }

    void stop() {
        {
            std::scoped_lock lock(mutex_);
            stopped_ = true;
        }
        if (!thread_.joinable()) return;
        thread_.request_stop();
        thread_.join();
        --held_threads;
    }

private:
    struct Due {
        std::function<void()> work;
        std::shared_ptr<Call> calling;
    };

    /** Sleep until the earliest piece of work is due, or until a sooner one is scheduled; then run it. */
    void run(std::stop_token stop) {
        stopping = stop;
        try {
            while (true) {
                std::unique_lock lock(mutex_);
                wait_until(changed_, lock, [this] { return !due_.empty(); });
                const SteadyClock::time_point next = due_.begin()->first;
                if (SteadyClock::now() < next) {
                    wait_until(changed_, lock, [this, next] { return due_.begin()->first < next; }, next);
                    continue;
                }
                Due due = std::move(due_.begin()->second);
                due_.erase(due_.begin());
                lock.unlock();
                context.calling = due.calling;
                try {
                    due.work();
                } catch (const Stopped&) {
                    throw;
                } catch (...) {
                    report(std::current_exception());
                }
            }
        } catch (const Stopped&) {
            // asked to stop
        }
    }

    std::mutex mutex_;
    std::condition_variable_any changed_;
    std::multimap<SteadyClock::time_point, Due> due_;
    bool stopped_ = false;
    std::jthread thread_;  // last: it stops before the rest is destroyed
};

// region studio:input-port Input
/** An input port: a handler of a component, `void on_<port>(const E& item)`. The wiring binds it as
    `port(component, &Type::on_<port>)`. */
struct Input {
    Component* component = nullptr;
    std::function<void(const Item&)> handle;
};

/** The item the handler running on this thread takes, if any: a send of it passes it on as it is. */
inline thread_local const Item* handled_item = nullptr;

/** Marks `item` as the one handled while it lives, restoring the outer one after. */
class Handling {
public:
    explicit Handling(const Item& item) : outer_(handled_item) { handled_item = &item; }
    ~Handling() { handled_item = outer_; }
    Handling(const Handling&) = delete;
    Handling& operator=(const Handling&) = delete;

private:
    const Item* outer_;
};

template <class C, class Owner, class E>
Input port(C& component, void (Owner::*handler)(const E&)) {
    C* self = &component;
    return {self, [self, handler](const Item& item) {
        Handling handling(item);
        (self->*handler)(dynamic_cast<const E&>(*item));
    }};
}
// endregion

// region studio:platform:restart Restart
/** Starting a component again: a service of the platform, named and not written out. It returns the component's
    startup time in milliseconds, after which it serves again. */
class Restart {
public:
    virtual ~Restart() = default;
    virtual double operator()(Component& component) = 0;
};
// endregion

// region studio:platform:clock Clock
/** The platform's time, in milliseconds: named, not written out. `after` runs an action later; `timeout` runs one
    after everything else due at the same instant, so that what arrives exactly at a timeout is in time. */
class Clock {
public:
    virtual ~Clock() = default;
    virtual double now() = 0;
    virtual void after(double ms, std::function<void()> action) = 0;
    virtual void timeout(double ms, std::function<void()> action) = 0;
};
// endregion

// region studio:platform Platform
/** The platform a design runs on. It is named here and not written out: it gives each host by its name, restarts a
    component (`restart`), keeps the time (`clock`), and keeps the connectors and assemblies the system makes while
    the system runs. */
class Platform {
public:
    virtual ~Platform() = default;

    virtual Host& host(const std::string& name) = 0;
    virtual Restart& restart() = 0;
    virtual Clock& clock() = 0;

    template <class T, class... Arguments>
    T& make(Arguments&&... arguments) {
        auto made = std::make_shared<T>(std::forward<Arguments>(arguments)...);
        keep(made);
        return *made;
    }

protected:
    virtual void keep(std::shared_ptr<void> made) = 0;
};
// endregion

// region studio:component Component
/** One item a component admitted: its port, its call, what runs when it was handled, and that it was. It lives
    outside the class, so that it hides no name of a design's class that derives from Component. */
struct Job {
    Input port;
    Item item;
    std::shared_ptr<Call> calling;
    std::function<void()> done;
    std::promise<void> handled;
};

/** A component: a handler `void on_<port>(const E& item)` per input port and an `Output<E>` per output port.

    It handles one item at a time, in the order it admitted them, on a thread of its own. It admits an item while it
    has room: for the item it handles, and for the waiting places its host gives it. The host that runs it gives it
    its `platform`, and the platform says when it begins serving (`began`: once the system is built and wired, and
    after each restart) and when it stops (`stopped`). */
class Component {
public:
    std::atomic<int> waiting_places = 0;
    Platform* platform = nullptr;
    /** The current serving period, or 0 while the component does not serve. */
    std::atomic<std::uint64_t> serving = 0;

    Component() { ++held_threads; }
    Component(const Component&) = delete;
    Component& operator=(const Component&) = delete;
    virtual ~Component() { stop(); }

    bool can_admit() const {
        std::scoped_lock lock(mutex_);
        return admitted_ <= waiting_places;
    }

    int admitted() const {
        std::scoped_lock lock(mutex_);
        return admitted_;
    }

    /** Whether an output of this component may be bound to `connector`. A plain component may send over any
        connector; a component in a style role narrows this (`SendsOnlyOver`). */
    virtual bool may_send_over(const Connector&, Phase) const { return true; }

    /** Take an item whatever the room. Its handler runs after those admitted before it, as part of the call of the
        thread that admits it; then `done` runs. The future is ready once the handler has run, and holds what it threw.
        */
    std::shared_future<void> admit(const Input& port, Item item, std::function<void()> done = {}) {
        std::unique_lock lock(mutex_);
        return enqueue(lock, port, std::move(item), std::move(done));
    }

    /** Take an item if there is room: the future of its handling, or nothing. */
    std::optional<std::shared_future<void>> try_admit(const Input& port, Item item, std::function<void()> done = {}) {
        std::unique_lock lock(mutex_);
        if (admitted_ > waiting_places) return std::nullopt;
        return enqueue(lock, port, std::move(item), std::move(done));
    }

    /** The platform calls this when the component begins serving: once the system is wired, and after each restart.
        A serving period begins, and what an earlier one scheduled no longer acts. */
    virtual void began() { serving = ++periods_; }

    /** The platform calls this when the component stops serving: it crashed, was restarted, or its host failed. */
    virtual void stopped() { serving = 0; }

    /** A Heartbeat routine, a periodic task: while the component serves, a heartbeat on `output` to each watchdog the
        output is attached to, now and then every interval of that watchdog. Sending takes no processing time and
        passes no queue. An output attached to no watchdog sends nothing. */
    template <class E, class Make>
    void send_heartbeats(Output<E>& output, Make heartbeat) {
        for (auto* connector : output.heartbeats) {
            const auto* watchdog = connector->listening();
            if (watchdog && platform) beat(*connector, output, std::function<E()>(heartbeat), watchdog->interval_ms, serving);
        }
    }

    /** A timer: `handler` gets a new event after `delay_ms` milliseconds, as part of the running handler's call. */
    template <class C, class E>
    void after(double delay_ms, void (C::*handler)(const E&)) {
        const Input timer = port(static_cast<C&>(*this), handler);
        timers_.at(SteadyClock::now() + millis(delay_ms), [this, timer] { admit(timer, std::make_shared<const E>()); });
    }

    /** Stop handling: once it returns, no timer fires and no handler runs. A class whose handlers use its own
        members calls it in its destructor; a host calls it before it destroys a component. */
    void stop() {
        *alive_ = false;
        timers_.stop();
        if (!worker_.joinable()) return;
        worker_.request_stop();
        worker_.join();
        --held_threads;
    }

protected:
    /** An action this component gives the platform's clock, which outlives it: once the component is stopped, the
        action does nothing, so the clock never acts on a component its host has destroyed. */
    std::function<void()> while_alive(std::function<void()> action) const {
        return [alive = alive_, action = std::move(action)] {
            if (*alive) action();
        };
    }

private:
    template <class Beats, class E>
    void beat(Beats& connector, Output<E>& output, std::function<E()> heartbeat, double interval_ms,
              std::uint64_t period) {
        if (serving != period) return;  // it stopped serving: the routine falls silent
        connector.offer(std::make_shared<const E>(heartbeat()), &output);
        platform->clock().after(interval_ms, while_alive([this, &connector, &output, heartbeat, interval_ms, period] {
            beat(connector, output, heartbeat, interval_ms, period);
        }));
    }

    std::shared_future<void> enqueue(std::unique_lock<std::mutex>& lock, const Input& port, Item item,
                                     std::function<void()> done) {
        Job job{port, std::move(item), context.calling, std::move(done), {}};
        std::shared_future<void> handled = job.handled.get_future().share();
        ++admitted_;
        jobs_.push_back(std::move(job));
        lock.unlock();
        changed_.notify_all();
        return handled;
    }

    /** The component's thread: each job in turn, as part of its call. A handler's failure is reported. */
    void work(std::stop_token stop) {
        stopping = stop;
        context.handling = this;
        while (true) {
            std::unique_lock lock(mutex_);
            if (!changed_.wait(lock, stop, [this] { return !jobs_.empty(); })) return;
            Job job = std::move(jobs_.front());
            jobs_.pop_front();
            lock.unlock();
            context.calling = job.calling;
            try {
                job.port.handle(job.item);
                job.handled.set_value();
            } catch (const Stopped&) {
                job.handled.set_exception(std::current_exception());
            } catch (...) {
                report(std::current_exception());
                job.handled.set_exception(std::current_exception());
            }
            if (job.done) job.done();
            lock.lock();
            --admitted_;
            lock.unlock();
            room_freed();
        }
    }

    mutable std::mutex mutex_;
    std::condition_variable_any changed_;
    std::deque<Job> jobs_;
    int admitted_ = 0;
    std::atomic<std::uint64_t> periods_ = 0;
    std::shared_ptr<std::atomic<bool>> alive_ = std::make_shared<std::atomic<bool>>(true);
    Timers timers_;
    std::jthread worker_{[this](std::stop_token stop) { work(stop); }};  // last: it starts once the rest exists
};
// endregion

// region studio:policy-interface RoutingPolicy
/** How a Dispatch chooses the one receiver of an item; an inline policy of a design fills this in. Every receiver
    counts as eligible here: failures are what the simulator assumes. */
class RoutingPolicy {
public:
    /** Held by the connector while it asks the policy, so that a policy's own state needs no lock of its own. */
    std::mutex asked;

    virtual ~RoutingPolicy() = default;

    virtual const Input* choose(const std::vector<const Input*>& receivers, const Event& item) = 0;

    /** Hears that the wiring bound `receiver` with the weight of its connection. Only a policy that weighs its
        receivers uses it. */
    virtual void bound(const Input* /*receiver*/, double /*weight*/) {}

    /** Hears that `receiver` finished an item it was given. Only a policy that asks for feedback uses it. */
    virtual void settled(const Input* /*receiver*/) {}
};
// endregion

// region studio:output-port Output
/** How one line connection of an output is set: its delay and, for a Dispatch, its weight. */
struct Connection {
    double delay_ms = 0;
    double weight = 1;
};

/** An output port of its `owner`, whatever it sends. The component sends on it and does not know who receives: the
    wiring binds receivers, over connectors the owner may send over. */
class AnyOutput {
public:
    explicit AnyOutput(Component* owner = nullptr, std::shared_ptr<RoutingPolicy> routing = nullptr)
        : owner_(owner), routing_(std::move(routing)) {}
    AnyOutput(const AnyOutput&) = delete;
    AnyOutput& operator=(const AnyOutput&) = delete;
    virtual ~AnyOutput() = default;

    /** The component the output belongs to, if the wiring made it with one. */
    Component* owner() const { return owner_; }

    /** The Heartbeat connectors this output is attached to: its Heartbeat routine beats on each. */
    std::vector<Heartbeat*> heartbeats;

    /** Refuse a connector the owner may not send over. */
    void bind_over(const Connector& connector, Phase phase = Phase::request) const {
        if (owner_ && !owner_->may_send_over(connector, phase))
            throw std::invalid_argument("The output's component may not send over this connector.");
    }

    /** What `send` hands each item to, in the order the wiring bound them. */
    void add_sink(std::function<void(const Item&)> sink) {
        std::scoped_lock lock(mutex_);
        sinks_.push_back(std::move(sink));
    }

    std::size_t bindings() const {
        std::scoped_lock lock(mutex_);
        return sinks_.size();
    }

    /** Bind a receiver over a line connector, with the connection's delay and, for a Dispatch, its weight. The
        connections of one mode share one line of this output, so that a Dispatch chooses among all of them by the
        output's routing policy. */
    template <class Line>
    void connect(const Input& receiver, Connection connection = {}) {
        static_assert(std::is_same_v<Line, Queued> || std::is_same_v<Line, BlockingCall> || std::is_same_v<Line, Dispatch>,
                      "connect takes a line: Queued, BlockingCall or Dispatch");
        std::unique_lock lock(mutex_);
        std::shared_ptr<Connector>& line = lines_[std::type_index(typeid(Line))];
        if (!line) {
            std::shared_ptr<Line> created;
            if constexpr (std::is_same_v<Line, Dispatch>) created = std::make_shared<Line>(routing_);
            else created = std::make_shared<Line>();
            bind_over(*created);
            line = created;
            sinks_.push_back([created](const Item& item) { created->offer(item); });
        }
        std::static_pointer_cast<Line>(line)->add(receiver, connection);
    }

protected:
    /** Send an item. It returns when every connector bound here lets the sender continue. */
    void send_item(const Item& item) {
        std::vector<std::function<void(const Item&)>> sinks;
        {
            std::scoped_lock lock(mutex_);
            sinks = sinks_;
        }
        for (const auto& sink : sinks) sink(item);
    }

private:
    Component* owner_;
    std::shared_ptr<RoutingPolicy> routing_;
    mutable std::mutex mutex_;
    std::vector<std::function<void(const Item&)>> sinks_;
    std::map<std::type_index, std::shared_ptr<Connector>> lines_;
};

/** An output port that sends events of type E. */
template <class E>
class Output : public AnyOutput {
public:
    using AnyOutput::AnyOutput;

    /** Send an event: the item being handled passes on as it is, of its own event type, which may be a subtype of E;
        any other event is sent as a copy. */
    void send(const E& item) {
        const bool handled = handled_item && dynamic_cast<const void*>(handled_item->get()) == dynamic_cast<const void*>(&item);
        send_item(handled ? *handled_item : std::make_shared<const E>(item));
    }
};
// endregion

// region studio:element:join Join
/** Releases one item per original request once every attached branch has arrived: the item that completed the set.
    Where the branches carry different event types of the declared hierarchy (`declare_event`), it is a new event of
    their join, the one most specific type every branch is, for the same request; with no such type, of the type of
    the role that delivers it (`fallback`), else the item as it is. The branches of one request share its
    `request_id`. A branch that arrives twice counts once, and a set still incomplete after `timeout_ms` is dropped. */
class Join {
public:
    struct Parameters {
        double timeout_ms = 1000;
    };
    double timeout_ms;

    Join() : Join(Parameters{}) {}
    explicit Join(Parameters parameters) : timeout_ms(parameters.timeout_ms) {}
    /** A copy is a new, empty join with the same timeout. */
    Join(const Join& other) : Join(Parameters{other.timeout_ms}) {}

    /** Count `branch` in the set of its request: the item to release once every one of `branches` has arrived, else
        nothing. `timers` drops a set it opens if it is still incomplete after `timeout_ms`. */
    Item arrive(const void* branch, const Item& item, const std::vector<const void*>& branches, Timers& timers,
                std::optional<std::type_index> fallback = std::nullopt) {
        std::scoped_lock lock(mutex_);
        std::shared_ptr<Set>& set = sets_[item->request_id];
        if (!set) {
            set = std::make_shared<Set>();
            timers.at(SteadyClock::now() + millis(timeout_ms),
                      [this, key = item->request_id, opened = std::weak_ptr<Set>(set)] { expire(key, opened); });
        }
        if (set->arrived.insert(branch).second) set->items.push_back(item);
        if (set->arrived.size() < branches.size()) return nullptr;
        const std::vector<Item> items = std::move(set->items);
        sets_.erase(item->request_id);
        const std::optional<std::type_index> joined = joined_type(items);
        const std::optional<std::type_index> released = joined ? joined : fallback;
        const auto declared = released ? event_types().find(*released) : event_types().end();
        const Event& last = *item;
        if (declared == event_types().end() || std::type_index(typeid(last)) == *released) return item;
        return declared->second.make(last);
    }

    /** How many sets were dropped at their timeout. */
    int dropped() const {
        std::scoped_lock lock(mutex_);
        return dropped_;
    }

private:
    struct Set {
        std::set<const void*> arrived;
        std::vector<Item> items;
    };

    /** Whether the declared type `type` is `general` or one of its subtypes. */
    static bool is_subtype(std::type_index type, std::type_index general) {
        if (type == general) return true;
        const auto found = event_types().find(type);
        if (found == event_types().end()) return false;
        return std::any_of(found->second.parents.begin(), found->second.parents.end(),
                           [&](std::type_index parent) { return is_subtype(parent, general); });
    }

    /** The one most specific declared type every item is, if there is exactly one. */
    static std::optional<std::type_index> joined_type(const std::vector<Item>& items) {
        std::vector<std::type_index> common;
        for (const auto& [type, declared] : event_types()) {
            if (std::all_of(items.begin(), items.end(), [&](const Item& each) { return declared.holds(*each); })) {
                common.push_back(type);
            }
        }
        std::vector<std::type_index> minimal;
        for (std::type_index type : common) {
            if (std::none_of(common.begin(), common.end(),
                             [&](std::type_index other) { return other != type && is_subtype(other, type); })) {
                minimal.push_back(type);
            }
        }
        return minimal.size() == 1 ? std::optional(minimal.front()) : std::nullopt;
    }

    /** Drop the set the timer was started for, not a later set of the same request id. */
    void expire(int key, const std::weak_ptr<Set>& opened) {
        std::scoped_lock lock(mutex_);
        auto found = sets_.find(key);
        if (found == sets_.end() || found->second != opened.lock()) return;
        sets_.erase(found);
        ++dropped_;
    }

    mutable std::mutex mutex_;
    std::map<int, std::shared_ptr<Set>> sets_;
    int dropped_ = 0;
};
// endregion

// region studio:element:buffer Buffer
/** Holds items first in, first out, and counts an item until it is delivered: one buffer shared by all receivers,
    or one per receiver. An item stays here until a receiver can take it. When full, the buffer blocks the sender,
    drops the new item ("drop-newest"), or drops the oldest item it still holds ("drop-oldest"). */
class Buffer {
public:
    struct Parameters {
        std::string scope = "shared";
        int capacity = 8;
        std::string when_full = "block";
    };
    std::string scope;
    int capacity;
    std::string when_full;

    Buffer() : Buffer(Parameters{}) {}
    explicit Buffer(Parameters parameters)
        : scope(parameters.scope), capacity(parameters.capacity), when_full(parameters.when_full) {}
    /** A copy is a new, empty buffer with the same parameters: each receiver gets its own. */
    Buffer(const Buffer& other) : Buffer(Parameters{other.scope, other.capacity, other.when_full}) {}

    /** Accept an item, or drop one: false when the item itself is dropped. */
    bool put(Carried item) {
        std::unique_lock lock(mutex_);
        const bool full = held_ >= capacity;
        if (full && when_full == "drop-oldest" && !waiting_.empty()) {
            waiting_.pop_front();
            --held_;
        } else if (full && when_full != "block") {
            return false;
        }
        wait_until(changed_, lock, [this] { return held_ < capacity; });
        waiting_.push_back(std::move(item));
        ++held_;
        lock.unlock();
        changed_.notify_all();
        return true;
    }

    /** The oldest item it holds, once it holds one. The item stays held. */
    Carried oldest() {
        std::unique_lock lock(mutex_);
        wait_until(changed_, lock, [this] { return !waiting_.empty(); });
        return waiting_.front();
    }

    /** Hand on `item` if it is still the oldest; a drop-oldest may have displaced it meanwhile. It still counts
        until `release`. */
    bool take(const Carried& item) {
        std::scoped_lock lock(mutex_);
        if (waiting_.empty() || waiting_.front().item != item.item) return false;
        waiting_.pop_front();
        return true;
    }

    /** An item its receiver refused returns to the head. */
    void put_back(Carried item) {
        {
            std::scoped_lock lock(mutex_);
            waiting_.push_front(std::move(item));
        }
        changed_.notify_all();
    }

    bool has_room() const {
        std::scoped_lock lock(mutex_);
        return held_ < capacity;
    }

    /** The items it counts: those waiting here and those on their way to a receiver. */
    int held() const {
        std::scoped_lock lock(mutex_);
        return held_;
    }

    /** The items waiting here to be handed on. */
    std::size_t waiting() const {
        std::scoped_lock lock(mutex_);
        return waiting_.size();
    }

    /** An item it held was delivered or lost: its place is free. */
    void release() {
        {
            std::scoped_lock lock(mutex_);
            --held_;
        }
        changed_.notify_all();
        room_freed();
    }

private:
    mutable std::mutex mutex_;
    std::condition_variable_any changed_;
    std::deque<Carried> waiting_;
    int held_ = 0;
};
// endregion

// region studio:element:transfer Transfer
/** Adds latency. Items in transfer overlap, and the items to one receiver arrive in the order they were sent;
    between two hosts, the platform adds the network's time. */
class Transfer {
public:
    struct Parameters {
        double delay_ms = 0;
    };
    double delay_ms;

    Transfer() : Transfer(Parameters{}) {}
    explicit Transfer(Parameters parameters) : delay_ms(parameters.delay_ms) {}

    /** When an item sent now arrives. */
    SteadyClock::time_point arrival() const { return SteadyClock::now() + millis(delay_ms); }

    /** Carry an item on the running thread: it returns once the item has arrived. */
    Item carry(Item item) const {
        sleep_until(arrival());
        return item;
    }
};
// endregion

// region studio:connector-role Role
enum class Direction { input, output };

/** One item on its way, with its call, and what happens when it arrives. */
struct InTransit {
    SteadyClock::time_point arrives;
    Carried carried;
    std::function<void(const Item&)> arrive;
};

/** An input port attached to a connector: the request class it matches, if it names one, its own receiver Buffer,
    if the connector has them, on a line its connection's own Transfer, and the items on their way to it. */
struct Attachment {
    Input port;
    std::optional<std::string> match;
    std::optional<Buffer> buffer;
    std::optional<Transfer> transfer;
    std::deque<InTransit> in_transit;
    std::optional<std::type_index> event = std::nullopt;  // the role's event type, where a Join needs it
};

/** A role of a connector. A sender attaches an output to an input role, a receiver an input port to an output
    role; the roles of the reply phase carry a call's replies. */
class Role {
public:
    Role(Connector& connector, Direction direction, Phase phase = Phase::request)
        : connector_(connector), direction_(direction), phase_(phase) {}

    void attach(AnyOutput& sender);
    void attach(const Input& receiver, std::optional<std::string> match = std::nullopt);
    /** A receiver of a connector with a Join names the role's event type (`event`), which the Join releases where
        the branches' types have no one join. */
    void attach(const Input& receiver, std::type_index event);
    void attach(const Input& receiver, std::optional<std::string> match, std::type_index event);

private:
    Connector& connector_;
    Direction direction_;
    Phase phase_;
};
// endregion

// region studio:element:distribute Distribute
/** Chooses who receives an item: every receiver ("all"), every subscriber whose match is the item's request class
    or who matches nothing ("matching"), one ready receiver in turn ("one-ready", nobody while none is ready), or,
    in a Dispatch, the one its routing policy picks. */
class Distribute {
public:
    struct Parameters {
        std::string to = "all";
    };
    std::string to;
    std::shared_ptr<RoutingPolicy> routing;  // in a Dispatch: the output's routing policy
    std::size_t turn = 0;                     // for one-ready: where the next turn starts

    Distribute() : Distribute(Parameters{}) {}
    explicit Distribute(Parameters parameters) : to(parameters.to) {}
    explicit Distribute(std::shared_ptr<RoutingPolicy> policy) : to("routing"), routing(std::move(policy)) {}

    std::vector<Attachment*> choose(std::deque<Attachment>& receivers, const Event& item) {
        std::vector<Attachment*> chosen;
        if (to == "one-ready") return next_ready(receivers);
        if (to == "routing") return picked(receivers, item);
        for (Attachment& each : receivers) {
            if (to == "all" || !each.match || *each.match == item.request_class) chosen.push_back(&each);
        }
        return chosen;
    }

private:
    /** The next receiver in turn that can admit an item now; nobody when none can. */
    std::vector<Attachment*> next_ready(std::deque<Attachment>& receivers) {
        for (std::size_t step = 0; step < receivers.size(); ++step) {
            const std::size_t index = (turn + step) % receivers.size();
            if (receivers[index].port.component->can_admit()) {
                turn = index + 1;
                return {&receivers[index]};
            }
        }
        return {};
    }

    std::vector<Attachment*> picked(std::deque<Attachment>& receivers, const Event& item) {
        std::vector<const Input*> ports;
        for (const Attachment& each : receivers) ports.push_back(&each.port);
        const Input* chosen = nullptr;
        {
            std::scoped_lock lock(routing->asked);
            chosen = routing->choose(ports, item);
        }
        for (Attachment& each : receivers) {
            if (&each.port == chosen) return {&each};
        }
        return {};
    }
};
// endregion

// region studio:element:deliver Deliver
/** What happens when a receiver cannot admit an item: drop it ("reject"), wait until the receiver has room
    ("wait"), or ask again every `retry_ms` ("poll"). */
class Deliver {
public:
    struct Parameters {
        std::string when_busy = "reject";
        std::optional<double> retry_ms;
    };
    std::string when_busy;
    std::optional<double> retry_ms;

    Deliver() : Deliver(Parameters{}) {}
    explicit Deliver(Parameters parameters) : when_busy(parameters.when_busy), retry_ms(parameters.retry_ms) {}

    /** Hand the item to the receiver: the future of its handling, or nothing when it is dropped. `done` runs once
        the receiver has handled it. */
    std::optional<std::shared_future<void>> operator()(const Input& receiver, const Item& item,
                                                       const std::function<void()>& done = {}) const {
        while (true) {
            if (auto handled = receiver.component->try_admit(receiver, item, done)) return handled;
            if (when_busy == "reject") return std::nullopt;
            until_room([&receiver] { return receiver.component->can_admit(); });
        }
    }

    /** Wait before asking again: until `has_room()` ("wait"), or for `retry_ms` ("poll"). */
    void until_room(const std::function<bool()>& has_room) const {
        if (when_busy == "poll") sleep_for(millis(retry_ms.value_or(1)));
        else wait_for_room(has_room);
    }
};
// endregion

// region studio:element:reply Reply
/** A call the callee could not admit. */
struct CallFailed : std::runtime_error {
    using std::runtime_error::runtime_error;
};

/** A call not answered in time. */
struct CallTimedOut : std::runtime_error {
    using std::runtime_error::runtime_error;
};

/** One request: who called, when, and the reply it waits for. It settles once: a later reply, or one after its
    timeout, changes nothing. */
struct Call {
    Component* caller = nullptr;
    SteadyClock::time_point opened = SteadyClock::now();
    std::promise<Item> reply;
    std::shared_future<Item> settled = reply.get_future().share();
    std::function<void(const Item&)> then;  // for a caller that continued: what its reply does when it comes
    std::once_flag settling;

    void answer(const Item& item) {
        std::call_once(settling, [&] {
            reply.set_value(item);
            if (then) then(item);
        });
    }
    void fail(std::exception_ptr why) {
        std::call_once(settling, [&] { reply.set_exception(why); });
    }
};

/** Correlates a reply with its request and returns it only to its caller, which waits for it or continues at once
    (`caller_waits`). A call not answered within `timeout_ms` of its request times out. */
class Reply {
public:
    struct Parameters {
        std::optional<double> timeout_ms = 1000;
        double reply_delay_ms = 0;
        bool caller_waits = true;
    };
    std::optional<double> timeout_ms;
    double reply_delay_ms;
    bool caller_waits;

    Reply() : Reply(Parameters{}) {}
    explicit Reply(Parameters parameters)
        : timeout_ms(parameters.timeout_ms),
          reply_delay_ms(parameters.reply_delay_ms),
          caller_waits(parameters.caller_waits) {}

    /** A call from the component whose handler is running; its request carries it along. A caller that continues
        gets the reply later at its return port among `returns`, after `reply_delay_ms`, or nothing after a timeout:
        `timers` runs both. */
    std::shared_ptr<Call> open(const std::vector<Input>& returns, Timers& timers) const {
        auto call = std::make_shared<Call>();
        call->caller = context.handling;
        if (caller_waits) return call;
        call->then = [&timers, delay = reply_delay_ms, caller = call->caller, returns](const Item& reply) {
            timers.at(SteadyClock::now() + millis(delay), [caller, returns, reply] { give_back(caller, returns, reply); });
        };
        if (timeout_ms) {
            timers.at(call->opened + millis(*timeout_ms), [call] {
                call->fail(std::make_exception_ptr(CallTimedOut("The call was not answered in time.")));
            });
        }
        return call;
    }

    /** A reply settles the call whose request the replying handler is handling. */
    void answer(const Item& reply) const {
        if (context.calling) context.calling->answer(reply);
    }

    /** Wait until `settled` is ready, at most `timeout_ms` from `since`; the settlement then returns over
        `reply_delay_ms`. It throws CallTimedOut, or what settled the call as a failure. */
    template <class T>
    void wait(const std::shared_future<T>& settled, SteadyClock::time_point since = SteadyClock::now()) const {
        std::optional<SteadyClock::time_point> deadline;
        if (timeout_ms) deadline = since + millis(*timeout_ms);
        if (!ready_by(settled, deadline)) throw CallTimedOut("The call was not answered in time.");
        settled.get();
        sleep_for(millis(reply_delay_ms));
    }

    /** A waiting caller resumes once its reply has arrived, and the reply goes to its return port. */
    void returned(const std::shared_ptr<Call>& call, const std::vector<Input>& returns) const {
        wait(call->settled, call->opened);
        give_back(call->caller, returns, call->settled.get());
    }

private:
    /** The reply goes to the caller's return port only. */
    static void give_back(Component* caller, const std::vector<Input>& returns, const Item& reply) {
        for (const Input& each : returns) {
            if (each.component == caller) caller->admit(each, reply);
        }
    }
};
// endregion

// region studio:connector Connector
/** The values a design gives a connector. Each sets the element parameter it names, and one that no element of the
    connector takes is ignored, as in the engine. `roles` gives roles the design's names for them. */
struct Settings {
    std::optional<double> delay_ms;
    std::optional<int> capacity;
    std::optional<std::string> overflow;  // "drop" or "block"
    std::optional<double> retry_ms;
    std::optional<double> timeout_ms;
    std::optional<double> reply_delay_ms;
    std::optional<bool> blocking;
    std::map<std::string, std::string> roles;  // the framework's role name -> the design's
};

/** A connector's elements in pipeline order: Join, shared Buffer, Distribute, receiver Buffer, Transfer and
    Deliver, with Reply around them. */
struct Pipeline {
    std::optional<Join> join;
    std::optional<Buffer> shared;
    std::optional<Distribute> distribute;
    std::optional<Buffer> receiver;
    Transfer transfer;
    Deliver deliver;
    std::optional<Reply> reply;
};

/** A connector: a pipeline of elements and the roles that ports attach to.

    Its threads: one per buffer, which hands on the items the buffer holds, and one per receiver (and one for a join's
    branches), which hands on the items on their way there at their arrival times, in the order they were sent. Each
    item travels with its call, and the thread that hands it on acts for that call. */
class Connector {
public:
    explicit Connector(Pipeline pipeline, const Settings& settings = {})
        : pipeline_(std::move(pipeline)), names_(settings.roles) {
        set(settings);
    }
    Connector(const Connector&) = delete;
    Connector& operator=(const Connector&) = delete;
    virtual ~Connector() {
        tasks_.stop();
        timers_.stop();
    }

    const Pipeline& pipeline() const { return pipeline_; }

    /** Offer a role, under the framework's name for it. */
    void offers(const std::string& name, Direction direction, Phase phase = Phase::request) {
        roles_.try_emplace(name, *this, direction, phase);
    }

    /** The role a design names `name`. */
    Role& role(const std::string& name) {
        for (const auto& [framework, own] : names_) {
            if (own == name) return roles_.at(framework);
        }
        auto found = roles_.find(name);
        if (found == roles_.end()) throw std::out_of_range("The connector has no role named " + name + ".");
        return found->second;
    }

    virtual void add_sender(AnyOutput& output, Phase phase = Phase::request) {
        output.bind_over(*this, phase);
        if (phase == Phase::request && pipeline_.reply && !output.owner())
            throw std::invalid_argument("An output that calls must know its component, Output<E>{this}, for the reply to return to.");
        if (phase == Phase::reply) {
            output.add_sink([this](const Item& reply) { answer(reply); });
            return;
        }
        {
            std::scoped_lock lock(mutex_);
            senders_.push_back(&output);
        }
        output.add_sink([this, sender = &output](const Item& item) { offer(item, sender); });
    }

    /** The event type of the role that the receiver attached last attaches to: a Join releases it where no one join
        exists. */
    void name_event(std::type_index event) {
        std::scoped_lock lock(mutex_);
        if (!receivers_.empty()) receivers_.back().event = event;
    }

    virtual void add_receiver(const Input& port, std::optional<std::string> match, Phase phase = Phase::request) {
        {
            std::scoped_lock lock(mutex_);
            std::deque<Attachment>& receivers = phase == Phase::request ? receivers_ : returns_;
            receivers.push_back(Attachment{port, std::move(match), pipeline_.receiver, std::nullopt, {}});
        }
        room_freed();  // a new receiver is room too
    }

    /** What a sender's `send` does, as part of the sender's call. It returns when the sender may continue. */
    virtual void offer(const Item& item, const AnyOutput* sender = nullptr) {
        if (pipeline_.reply) {
            send_call(item);
        } else if (pipeline_.join) {
            put_on_its_way(branches_in_transit_, pipeline_.transfer.arrival(), item,
                           [this, sender](const Item& arrived) { join_branch(sender, arrived); });
        } else if (pipeline_.shared) {
            if (pipeline_.shared->put({item, context.calling})) {
                keep_handing_on(&*pipeline_.shared, [this] { from_shared(); });
            }
        } else {
            for (Attachment* receiver : chosen(*item)) send_to(*receiver, item);
        }
    }

    /** Whether a sender waits here for the reply to its call. */
    bool caller_waits() const { return pipeline_.reply && pipeline_.reply->caller_waits; }

    /** What a callee's reply does: it settles the call it answers. */
    void answer(const Item& reply) const {
        if (pipeline_.reply) pipeline_.reply->answer(reply);
    }

protected:
    std::vector<Attachment*> chosen(const Event& item) {
        std::scoped_lock lock(mutex_);
        if (!pipeline_.distribute) return receivers_.empty() ? std::vector<Attachment*>{} : std::vector{&receivers_[0]};
        return pipeline_.distribute->choose(receivers_, item);
    }

    const Transfer& transfer_to(const Attachment& receiver) const {
        return receiver.transfer ? *receiver.transfer : pipeline_.transfer;
    }

    /** Put an item on its way to one receiver; the sender continues at once. It arrives after the transfer's delay.
        A receiver with a buffer of its own takes the item into it at once, and the transfer is paid when it leaves.
        `after` runs once the item was handed on. */
    void send_to(Attachment& receiver, const Item& item, std::function<void()> after = {}) {
        const SteadyClock::time_point arrives = receiver.buffer ? SteadyClock::now() : transfer_to(receiver).arrival();
        put_on_its_way(receiver.in_transit, arrives, item, [this, &receiver, after](const Item& arrived) {
            hand_over(receiver, arrived);
            if (after) after();
        });
    }

    /** One item handed to one receiver, with no further transfer: into its own Buffer, if it has one, or to Deliver.
        The future of its handling, or nothing. A routing policy that chose the receiver hears when it is done. */
    std::optional<std::shared_future<void>> hand_over(Attachment& receiver, const Item& item) {
        if (!receiver.buffer) return pipeline_.deliver(receiver.port, item, settled_by(receiver));
        if (receiver.buffer->put({item, context.calling})) {
            keep_handing_on(&*receiver.buffer, [this, &receiver] { hand_on_to(receiver); });
        }
        return std::nullopt;
    }

    /** Transfer on the running thread, then hand over. */
    std::optional<std::shared_future<void>> carry(Attachment& receiver, const Item& item) {
        return hand_over(receiver, transfer_to(receiver).carry(item));
    }

    /** Put an item on its way: `arrive` runs at `arrives`, after the items put on `way` before it, as part of its
        call. */
    void put_on_its_way(std::deque<InTransit>& way, SteadyClock::time_point arrives, const Item& item,
                        std::function<void(const Item&)> arrive) {
        {
            std::scoped_lock lock(mutex_);
            way.push_back({arrives, {item, context.calling}, std::move(arrive)});
        }
        changed_.notify_all();
        keep_handing_on(&way, [this, &way] { arrivals(way); });
    }

    std::vector<Input> return_ports() {
        std::scoped_lock lock(mutex_);
        std::vector<Input> ports;
        for (const Attachment& each : returns_) ports.push_back(each.port);
        return ports;
    }

    std::deque<Attachment> receivers_;
    std::mutex mutex_;  // guards the attachments, the items on their way and Distribute's turn
    Pipeline pipeline_;

private:
    void set(const Settings& settings) {
        Pipeline& with = pipeline_;
        if (settings.delay_ms) with.transfer.delay_ms = *settings.delay_ms;
        if (with.shared && settings.capacity) with.shared->capacity = *settings.capacity;
        if (with.shared && settings.overflow) {
            with.shared->when_full = *settings.overflow == "drop" ? "drop-newest" : "block";
        }
        if (settings.retry_ms && with.deliver.when_busy == "poll") with.deliver.retry_ms = settings.retry_ms;
        if (settings.timeout_ms && with.join) with.join->timeout_ms = *settings.timeout_ms;
        if (settings.timeout_ms && with.reply) with.reply->timeout_ms = settings.timeout_ms;
        if (settings.reply_delay_ms && with.reply) with.reply->reply_delay_ms = *settings.reply_delay_ms;
        if (settings.blocking && with.reply) with.reply->caller_waits = *settings.blocking;
    }

    /** Keep one thread that hands on what waits in `place`: a buffer, or the items on their way somewhere. */
    void keep_handing_on(const void* place, std::function<void()> hand_on) {
        std::scoped_lock lock(mutex_);
        if (forwarding_.insert(place).second) tasks_.spawn(std::move(hand_on));
    }

    /** Each item on `way`, at its arrival time, in the order they were sent, as part of its own call. */
    void arrivals(std::deque<InTransit>& way) {
        while (true) {
            std::unique_lock lock(mutex_);
            wait_until(changed_, lock, [&way] { return !way.empty(); });
            const SteadyClock::time_point arrives = way.front().arrives;
            lock.unlock();
            sleep_until(arrives);
            lock.lock();
            InTransit arrived = std::move(way.front());
            way.pop_front();
            lock.unlock();
            context.calling = arrived.carried.calling;
            arrived.arrive(arrived.carried.item);
        }
    }

    /** What a routing policy that chose `receiver` hears once the receiver is done; nothing without one. */
    std::function<void()> settled_by(const Attachment& receiver) const {
        if (!pipeline_.distribute || !pipeline_.distribute->routing) return {};
        return [policy = pipeline_.distribute->routing, settled = &receiver.port] {
            std::scoped_lock lock(policy->asked);
            policy->settled(settled);
        };
    }

    // Four ways the items of a buffer are handed on. Each reads the oldest item, acts for its call, and takes it
    // out only when it goes; a drop-oldest put may displace it meanwhile, and then it looks again.

    void from_shared() {
        Buffer& shared = *pipeline_.shared;
        if (pipeline_.distribute->to != "one-ready") hand_on_at_once(shared);
        else if (pipeline_.receiver) hand_on_into_receiver_buffers(shared);
        else hand_on_in_turn(shared);
    }

    /** One-ready: each item goes to the next receiver in turn that can admit it. While none can, it stays held until
        one has room, or is dropped with "reject". A receiver that cannot admit it on arrival sends it back. */
    void hand_on_in_turn(Buffer& shared) {
        while (true) {
            const Carried next = shared.oldest();
            context.calling = next.calling;
            const std::vector<Attachment*> ready = chosen(*next.item);
            if (ready.empty() && wait_for_room_in([this] { return any_receiver(can_admit); })) continue;
            if (!shared.take(next)) continue;
            if (!ready.empty() && !bind(*ready.front(), next.item)) {
                shared.put_back(next);
                continue;
            }
            shared.release();
        }
    }

    /** One-ready in front of receiver buffers: each item goes to the next receiver in turn whose buffer has room,
        and waits here while none has. */
    void hand_on_into_receiver_buffers(Buffer& shared) {
        while (true) {
            const Carried next = shared.oldest();
            context.calling = next.calling;
            Attachment* receiver = next_with_room();
            if (!receiver) {
                wait_for_room([this] { return any_receiver(buffer_has_room); });
                continue;
            }
            if (!shared.take(next)) continue;
            hand_over(*receiver, next.item);
            shared.release();
        }
    }

    /** Any other Distribute: each item leaves for every receiver chosen, and counts until each copy is handed on; an
        item nobody is chosen for is settled at once. */
    void hand_on_at_once(Buffer& shared) {
        while (true) {
            const Carried next = shared.oldest();
            context.calling = next.calling;
            if (!shared.take(next)) continue;
            const std::vector<Attachment*> audience = chosen(*next.item);
            if (audience.empty()) shared.release();
            auto left = std::make_shared<std::atomic<std::size_t>>(audience.size());
            for (Attachment* receiver : audience) {
                send_to(*receiver, next.item, [left, &shared] {
                    if (--*left == 0) shared.release();
                });
            }
        }
    }

    /** A receiver's own buffer: its items go to that receiver, one at a time. */
    void hand_on_to(Attachment& receiver) {
        Buffer& own = *receiver.buffer;
        while (true) {
            const Carried next = own.oldest();
            context.calling = next.calling;
            const bool ready = can_admit(receiver);
            if (!ready && wait_for_room_in([&receiver] { return can_admit(receiver); })) continue;
            if (!own.take(next)) continue;
            if (ready && !bind(receiver, next.item)) {
                own.put_back(next);
                continue;
            }
            own.release();
        }
    }

    /** What a held item waits for: room in a receiver ("wait", "poll"). False for "reject", which drops it. */
    bool wait_for_room_in(const std::function<bool()>& has_room) const {
        if (pipeline_.deliver.when_busy == "reject") return false;
        pipeline_.deliver.until_room(has_room);
        return true;
    }

    /** Carry the item to the receiver; it binds there only if the receiver admits it on arrival (with "reject",
        Deliver drops what it cannot admit). False when the receiver refused it. */
    bool bind(Attachment& receiver, const Item& item) {
        const Item carried = transfer_to(receiver).carry(item);
        if (receiver.port.component->try_admit(receiver.port, carried)) return true;
        return pipeline_.deliver.when_busy == "reject";
    }

    static bool can_admit(const Attachment& receiver) { return receiver.port.component->can_admit(); }
    static bool buffer_has_room(const Attachment& receiver) { return receiver.buffer->has_room(); }

    bool any_receiver(bool (*test)(const Attachment&)) {
        std::scoped_lock lock(mutex_);
        return std::any_of(receivers_.begin(), receivers_.end(), test);
    }

    /** The next receiver in turn, in Distribute's rotation, whose own buffer has room. */
    Attachment* next_with_room() {
        std::scoped_lock lock(mutex_);
        std::size_t& turn = pipeline_.distribute->turn;
        for (std::size_t step = 0; step < receivers_.size(); ++step) {
            const std::size_t index = (turn + step) % receivers_.size();
            if (receivers_[index].buffer->has_room()) {
                turn = index + 1;
                return &receivers_[index];
            }
        }
        return nullptr;
    }

    /** A branch arrived at the join at the receiver; once every branch is there, the join releases one item. */
    void join_branch(const AnyOutput* sender, const Item& item) {
        std::vector<const void*> branches;
        {
            std::scoped_lock lock(mutex_);
            branches.assign(senders_.begin(), senders_.end());
        }
        std::optional<std::type_index> role_event;
        {
            std::scoped_lock lock(mutex_);
            if (!receivers_.empty()) role_event = receivers_.front().event;
        }
        const Item complete = pipeline_.join->arrive(sender, item, branches, timers_, role_event);
        if (!complete) return;
        for (Attachment* receiver : chosen(*complete)) pipeline_.deliver(receiver->port, complete);
    }

    /** The request goes out with its call, which the callee's handler acts for: that is how its reply finds this
        call. The caller then waits for the reply, or continues and gets it later. */
    void send_call(const Item& request) {
        const Reply& reply = *pipeline_.reply;
        const std::shared_ptr<Call> call = reply.open(return_ports(), timers_);
        if (!reach_callees(request, call)) {
            call->fail(std::make_exception_ptr(CallFailed("The callee could not admit the request.")));
        }
        if (reply.caller_waits) reply.returned(call, return_ports());
    }

    /** The request reaches every callee at once, each over its own transfer, as part of `call`: whether any callee
        admitted it. */
    bool reach_callees(const Item& request, const std::shared_ptr<Call>& call) {
        std::vector<std::future<bool>> reached;
        for (Attachment* callee : chosen(*request)) {
            reached.push_back(std::async(std::launch::async, [this, callee, request, call, stop = stopping] {
                stopping = stop;
                context.calling = call;
                return carry(*callee, request).has_value();
            }));
        }
        bool admitted = false;
        for (std::future<bool>& each : reached) admitted = each.get() || admitted;
        return admitted;
    }

    std::map<std::string, std::string> names_;
    std::condition_variable_any changed_;  // items were put on their way
    std::map<std::string, Role> roles_;
    std::vector<const AnyOutput*> senders_;
    std::deque<Attachment> returns_;
    std::deque<InTransit> branches_in_transit_;
    std::set<const void*> forwarding_;

protected:
    // Last, so that their threads stop before anything they use is destroyed. They make no virtual call: a derived
    // class's destructor has run before this class's.
    Timers timers_;
    Tasks tasks_;
};

inline void Role::attach(AnyOutput& sender) {
    if (direction_ != Direction::input) throw std::logic_error("An output attaches to an input role.");
    connector_.add_sender(sender, phase_);
}

inline void Role::attach(const Input& receiver, std::optional<std::string> match) {
    if (direction_ != Direction::output) throw std::logic_error("An input port attaches to an output role.");
    connector_.add_receiver(receiver, std::move(match), phase_);
}

inline void Role::attach(const Input& receiver, std::type_index event) {
    attach(receiver, std::nullopt, event);
}

inline void Role::attach(const Input& receiver, std::optional<std::string> match, std::type_index event) {
    attach(receiver, std::move(match));
    connector_.name_event(event);
}
// endregion

// region studio:policy:round-robin RoundRobin
/** Each receiver in turn, starting after the last one chosen. */
class RoundRobin : public RoutingPolicy {
public:
    const Input* choose(const std::vector<const Input*>& receivers, const Event&) override {
        if (receivers.empty()) return nullptr;
        last_ = (last_ + 1) % receivers.size();
        return receivers[last_];
    }

private:
    std::size_t last_ = static_cast<std::size_t>(-1);
};
// endregion

// region studio:policy:uniform-random UniformRandom
/** Any receiver, each as likely as the others. */
class UniformRandom : public RoutingPolicy {
public:
    const Input* choose(const std::vector<const Input*>& receivers, const Event&) override {
        if (receivers.empty()) return nullptr;
        return receivers[std::uniform_int_distribution<std::size_t>(0, receivers.size() - 1)(random_)];
    }

private:
    std::mt19937 random_{std::random_device{}()};
};
// endregion

// region studio:policy:weighted-random WeightedRandom
/** Any receiver with a positive weight, as likely as its share of the weights. Each weight is its connection's,
    which the wiring binds (`{.weight = …}`). */
class WeightedRandom : public RoutingPolicy {
public:
    void bound(const Input* receiver, double weight) override { weights_[receiver] = weight; }

    const Input* choose(const std::vector<const Input*>& receivers, const Event&) override {
        std::vector<double> weights;
        for (const Input* each : receivers) weights.push_back(weights_.contains(each) ? weights_[each] : 1);
        if (std::none_of(weights.begin(), weights.end(), [](double weight) { return weight > 0; })) return nullptr;
        return receivers[std::discrete_distribution<std::size_t>(weights.begin(), weights.end())(random_)];
    }

private:
    std::map<const Input*, double> weights_;
    std::mt19937 random_{std::random_device{}()};
};
// endregion

// region studio:policy:least-outstanding LeastOutstanding
/** The receiver with the fewest items it was given and has not finished; it hears when one is finished. */
class LeastOutstanding : public RoutingPolicy {
public:
    const Input* choose(const std::vector<const Input*>& receivers, const Event&) override {
        if (receivers.empty()) return nullptr;
        auto fewer = [this](const Input* a, const Input* b) { return outstanding_[a] < outstanding_[b]; };
        const Input* chosen = *std::min_element(receivers.begin(), receivers.end(), fewer);
        ++outstanding_[chosen];
        return chosen;
    }

    void settled(const Input* receiver) override { --outstanding_[receiver]; }

private:
    std::map<const Input*, int> outstanding_;
};
// endregion

// region studio:policy:least-reported-queue LeastReportedQueue
/** The receiver that reports the shortest queue. */
class LeastReportedQueue : public RoutingPolicy {
public:
    const Input* choose(const std::vector<const Input*>& receivers, const Event&) override {
        if (receivers.empty()) return nullptr;
        return *std::min_element(receivers.begin(), receivers.end(), [](const Input* a, const Input* b) {
            return a->component->admitted() < b->component->admitted();
        });
    }
};
// endregion

// region studio:policy:capacity-aware CapacityAware
/** The least loaded of the receivers that can admit the item now. */
class CapacityAware : public RoutingPolicy {
public:
    const Input* choose(const std::vector<const Input*>& receivers, const Event&) override {
        const Input* chosen = nullptr;
        for (const Input* each : receivers) {
            if (each->component->can_admit() && (!chosen || load(each) < load(chosen))) chosen = each;
        }
        return chosen;
    }

private:
    static double load(const Input* receiver) {
        return receiver->component->admitted() / (1.0 + receiver->component->waiting_places);
    }
};
// endregion

// region studio:line:queue Queued
/** A queued connection: every connection on the output gets its own copy after its own delay, and a receiver that
    cannot admit it drops it. The sender continues at once. */
class Queued : public Connector {
public:
    Queued()
        : Connector({
              .distribute = Distribute({.to = "all"}),  // studio:uses element:distribute
              .transfer = Transfer(),  // studio:uses element:transfer
              .deliver = Deliver({.when_busy = "reject"}),  // studio:uses element:deliver
          }) {}

    /** One link per connection, with the connection's own delay. */
    void add(const Input& receiver, Connection connection) {
        std::scoped_lock lock(mutex_);
        receivers_.push_back(Attachment{receiver, {}, {}, Transfer({.delay_ms = connection.delay_ms}), {}});
    }
};
// endregion

// region studio:line:call BlockingCall
/** A blocking call: the caller waits until the callee has handled the item, and the settlement returns over the
    same delay. Only the output's first connection is called; a callee that cannot admit the call fails it. */
class BlockingCall : public Connector {
public:
    BlockingCall()
        : Connector({
              .transfer = Transfer(),  // studio:uses element:transfer
              .deliver = Deliver({.when_busy = "reject"}),  // studio:uses element:deliver
              .reply = Reply({.timeout_ms = std::nullopt}),  // studio:uses element:reply
          }) {}

    /** The first connection only, with its delay. */
    void add(const Input& receiver, Connection connection) {
        std::scoped_lock lock(mutex_);
        if (receivers_.empty()) {
            receivers_.push_back(Attachment{receiver, {}, {}, Transfer({.delay_ms = connection.delay_ms}), {}});
        }
    }

    void offer(const Item& item, const AnyOutput* = nullptr) override {
        const std::vector<Attachment*> callee = chosen(*item);
        const auto handled = callee.empty() ? std::nullopt : carry(*callee.front(), item);
        if (!handled) throw CallFailed("The callee could not admit the call.");
        pipeline_.reply->wait(*handled);
        sleep_for(millis(transfer_to(*callee.front()).delay_ms));  // the settlement returns over the same delay
    }
};
// endregion

// region studio:line:dispatch Dispatch
/** A dispatch: the output's routing policy hands each item to one of the receivers, after that connection's delay;
    one that cannot admit it rejects it. The sender continues at once, and the policy hears when the receiver is
    done. */
class Dispatch : public Connector {
public:
    explicit Dispatch(std::shared_ptr<RoutingPolicy> routing = nullptr)
        : Connector({
              .distribute = Distribute(routing ? routing : std::make_shared<CapacityAware>()),  // studio:uses element:distribute
              .transfer = Transfer(),  // studio:uses element:transfer
              .deliver = Deliver({.when_busy = "reject"}),  // studio:uses element:deliver
          }) {}

    /** One link per connection, with its delay; the routing policy hears its weight. */
    void add(const Input& receiver, Connection connection) {
        std::scoped_lock lock(mutex_);
        receivers_.push_back(Attachment{receiver, {}, {}, Transfer({.delay_ms = connection.delay_ms}), {}});
        std::scoped_lock asking(routing().asked);
        routing().bound(&receivers_.back().port, connection.weight);
    }


private:
    RoutingPolicy& routing() { return *pipeline_.distribute->routing; }
};
// endregion

// region studio:connector:pipe Pipe
/** Carries items from one writer to one reader in order, and the writer waits while the pipe is full. */
class Pipe : public Connector {
public:
    explicit Pipe(const Settings& settings = {})
        : Connector({
              .shared = Buffer({.scope = "shared", .capacity = 8, .when_full = "block"}),  // studio:uses element:buffer
              .distribute = Distribute({.to = "one-ready"}),  // studio:uses element:distribute
              .transfer = Transfer(),  // studio:uses element:transfer
              .deliver = Deliver({.when_busy = "wait"}),  // studio:uses element:deliver
          }, settings) {
        offers("writer", Direction::input);  // studio:role writer
        offers("reader", Direction::output);  // studio:role reader
    }
};
// endregion

// region studio:connector:message-queue MessageQueue
/** Holds items from any number of producers until its one consumer is ready, and drops new items while full. */
class MessageQueue : public Connector {
public:
    explicit MessageQueue(const Settings& settings = {})
        : Connector({
              .shared = Buffer({.scope = "shared", .capacity = 8, .when_full = "drop-newest"}),  // studio:uses element:buffer
              .distribute = Distribute({.to = "one-ready"}),  // studio:uses element:distribute
              .transfer = Transfer(),  // studio:uses element:transfer
              .deliver = Deliver({.when_busy = "poll", .retry_ms = 1}),  // studio:uses element:deliver
          }, settings) {
        offers("producer", Direction::input);  // studio:role producer
        offers("consumer", Direction::output);  // studio:role consumer
    }
};
// endregion

// region studio:connector:competing-queue CompetingQueue
/** Holds items from producers and hands each one to the next ready consumer, so the consumers share the work. */
class CompetingQueue : public Connector {
public:
    explicit CompetingQueue(const Settings& settings = {})
        : Connector({
              .shared = Buffer({.scope = "shared", .capacity = 8, .when_full = "drop-newest"}),  // studio:uses element:buffer
              .distribute = Distribute({.to = "one-ready"}),  // studio:uses element:distribute
              .transfer = Transfer(),  // studio:uses element:transfer
              .deliver = Deliver({.when_busy = "poll", .retry_ms = 1}),  // studio:uses element:deliver
          }, settings) {
        offers("producer", Direction::input);  // studio:role producer
        offers("consumer", Direction::output);  // studio:role consumer
    }
};
// endregion

// region studio:connector:publish-subscribe PublishSubscribe
/** Delivers each published event to every subscriber whose match it is, and to every subscriber without a match.
    The publisher does not wait. */
class PublishSubscribe : public Connector {
public:
    explicit PublishSubscribe(const Settings& settings = {})
        : Connector({
              .distribute = Distribute({.to = "matching"}),  // studio:uses element:distribute
              .transfer = Transfer(),  // studio:uses element:transfer
              .deliver = Deliver({.when_busy = "reject"}),  // studio:uses element:deliver
          }, settings) {
        offers("publisher", Direction::input);  // studio:role publisher
        offers("subscriber", Direction::output);  // studio:role subscriber
    }
};
// endregion

// region studio:connector:broadcast Broadcast
/** Delivers each event to every receiver at once, and a receiver that cannot take it loses it. */
class Broadcast : public Connector {
public:
    explicit Broadcast(const Settings& settings = {})
        : Connector({
              .distribute = Distribute({.to = "all"}),  // studio:uses element:distribute
              .transfer = Transfer(),  // studio:uses element:transfer
              .deliver = Deliver({.when_busy = "reject"}),  // studio:uses element:deliver
          }, settings) {
        offers("sender", Direction::input);  // studio:role sender
        offers("receiver", Direction::output);  // studio:role receiver
    }
};
// endregion

// region studio:connector:call-return CallReturn
/** The caller waits for the matched reply, until it arrives or the call times out. */
class CallReturn : public Connector {
public:
    explicit CallReturn(const Settings& settings = {})
        : Connector({
              .distribute = Distribute({.to = "all"}),  // studio:uses element:distribute
              .transfer = Transfer(),  // studio:uses element:transfer
              .deliver = Deliver({.when_busy = "reject"}),  // studio:uses element:deliver
              .reply = Reply({.timeout_ms = 1000, .caller_waits = true}),  // studio:uses element:reply
          }, settings) {
        offers("caller", Direction::input);  // studio:role caller
        offers("callee", Direction::output);  // studio:role callee
        offers("response", Direction::input, Phase::reply);  // studio:role response
        offers("return", Direction::output, Phase::reply);  // studio:role return
    }
};
// endregion

// region studio:connector:call-return-async AsyncCallReturn
/** The caller continues at once, and each matched reply arrives later at a continuation input on the caller. */
class AsyncCallReturn : public Connector {
public:
    explicit AsyncCallReturn(const Settings& settings = {})
        : Connector({
              .distribute = Distribute({.to = "all"}),  // studio:uses element:distribute
              .transfer = Transfer(),  // studio:uses element:transfer
              .deliver = Deliver({.when_busy = "reject"}),  // studio:uses element:deliver
              .reply = Reply({.timeout_ms = 1000, .caller_waits = false}),  // studio:uses element:reply
          }, settings) {
        offers("caller", Direction::input);  // studio:role caller
        offers("callee", Direction::output);  // studio:role callee
        offers("response", Direction::input, Phase::reply);  // studio:role response
        offers("return", Direction::output, Phase::reply);  // studio:role return
    }
};
// endregion

// region studio:connector:correlated-join CorrelatedJoin
/** Waits until every branch has delivered its part of a request, then releases one item for it. */
class CorrelatedJoin : public Connector {
public:
    explicit CorrelatedJoin(const Settings& settings = {})
        : Connector({
              .join = Join({.timeout_ms = 1000}),  // studio:uses element:join
              .distribute = Distribute({.to = "all"}),  // studio:uses element:distribute
              .transfer = Transfer(),  // studio:uses element:transfer
              .deliver = Deliver({.when_busy = "reject"}),  // studio:uses element:deliver
          }, settings) {
        offers("branch", Direction::input);  // studio:role branch
        offers("complete", Direction::output);  // studio:role complete
    }
};
// endregion

// region studio:host Host
/** A host of the platform: it runs a component with `queue` waiting places. Named, not written out: the platform
    keeps the component while the system runs, and stops it before it destroys it. */
class Host {
public:
    virtual ~Host() = default;

    template <class C>
    C& run(int queue = 0) {
        auto component = std::make_unique<C>();
        component->waiting_places = queue;
        C& running = *component;
        start(std::move(component));
        return running;
    }

protected:
    virtual void start(std::unique_ptr<Component> component) = 0;
};
// endregion


// region studio:platform:remote Remote
/** The end of a connector on another host, which the platform reaches over the network. Named, not written out. */
class Remote {
public:
    virtual ~Remote() = default;
    virtual void send(const Item& item) = 0;
};
// endregion


// region studio:restriction SendsOnlyOver
/** The base of every style role class: a component whose outputs may be bound only over the connector classes
    `Allowed` its role class lists (none: it binds no output to a connector), and, where the role's routes say so,
    only where the caller waits for the reply (`waits`). The check is made where the wiring binds an output; an output
    bound to nothing may still be declared and sent on. Replying to a call that reached it is always allowed. */
template <class... Allowed>
class SendsOnlyOver : public Component {
public:
    std::optional<bool> waits;

    bool may_send_over(const Connector& connector, Phase phase) const override {
        if (phase == Phase::reply) return true;
        const bool allowed = (dynamic_cast<const Allowed*>(&connector) || ...);  // one of the Allowed classes
        return allowed && (!waits || connector.caller_waits() == *waits);
    }
};
// endregion

// region studio:role:pipes-and-filters/source PipesAndFiltersSource
/** The source role of Pipes and filters: binds its outputs only over Queued or Pipe. */
class PipesAndFiltersSource : public SendsOnlyOver<Queued, Pipe> {
};
// endregion

// region studio:role:pipes-and-filters/filter Filter
/** The filter role of Pipes and filters: binds its outputs only over Queued or Pipe. */
class Filter : public SendsOnlyOver<Queued, Pipe> {
};
// endregion

// region studio:role:pipes-and-filters/sink Sink
/** The sink role of Pipes and filters, Workflow and Fork and join: binds no output to a connector. */
class Sink : public SendsOnlyOver<> {
};
// endregion

// region studio:role:brokered-worker/producer BrokeredWorkerProducer
/** The producer role of Brokered worker: binds its outputs only over Queued, BlockingCall, MessageQueue, CallReturn or
 * AsyncCallReturn. */
class BrokeredWorkerProducer : public SendsOnlyOver<Queued, BlockingCall, MessageQueue, CallReturn, AsyncCallReturn> {
};
// endregion

// region studio:role:brokered-worker/broker Broker
/** The broker role of Brokered worker: binds its outputs only over Queued, Dispatch, BlockingCall, MessageQueue,
 * CompetingQueue, CallReturn or AsyncCallReturn. */
class Broker : public SendsOnlyOver<
                       Queued, Dispatch, BlockingCall, MessageQueue, CompetingQueue, CallReturn, AsyncCallReturn> {
};
// endregion

// region studio:role:brokered-worker/worker Worker
/** The worker role of Brokered worker: binds no output to a connector. */
class Worker : public SendsOnlyOver<> {
};
// endregion

// region studio:role:publish-subscribe/publisher Publisher
/** The publisher role of Publish–subscribe: binds its outputs only over Queued or PublishSubscribe. */
class Publisher : public SendsOnlyOver<Queued, PublishSubscribe> {
};
// endregion

// region studio:role:publish-subscribe/subscriber Subscriber
/** The subscriber role of Publish–subscribe: binds no output to a connector. */
class Subscriber : public SendsOnlyOver<> {
};
// endregion

// region studio:role:batch-sequential/producer BatchSequentialProducer
/** The producer role of Batch sequential: binds its outputs only over Queued, MessageQueue, CompetingQueue,
 * PublishSubscribe, Broadcast, Dispatch, Pipe or CorrelatedJoin. */
class BatchSequentialProducer : public SendsOnlyOver<
                       Queued, MessageQueue, CompetingQueue, PublishSubscribe, Broadcast, Dispatch, Pipe, CorrelatedJoin> {
};
// endregion

// region studio:role:batch-sequential/gate Gate
/** The gate role of Batch sequential: binds its outputs only over Queued, MessageQueue, CompetingQueue,
 * PublishSubscribe, Broadcast, Dispatch, Pipe or CorrelatedJoin. */
class Gate : public SendsOnlyOver<
                       Queued, MessageQueue, CompetingQueue, PublishSubscribe, Broadcast, Dispatch, Pipe, CorrelatedJoin> {
};
// endregion

// region studio:role:batch-sequential/consumer Consumer
/** The consumer role of Batch sequential and Asynchronous messaging: binds no output to a connector. */
class Consumer : public SendsOnlyOver<> {
};
// endregion

// region studio:role:workflow/source WorkflowSource
/** The source role of Workflow: binds its outputs only over Queued, MessageQueue, CompetingQueue, PublishSubscribe,
 * Broadcast, Dispatch, Pipe or CorrelatedJoin. */
class WorkflowSource : public SendsOnlyOver<
                       Queued, MessageQueue, CompetingQueue, PublishSubscribe, Broadcast, Dispatch, Pipe, CorrelatedJoin> {
};
// endregion

// region studio:role:fork-join/fork Fork
/** The fork role of Fork and join: binds its outputs only over Broadcast or Queued. */
class Fork : public SendsOnlyOver<Broadcast, Queued> {
};
// endregion

// region studio:role:fork-join/branch Branch
/** The branch role of Fork and join: binds its outputs only over CorrelatedJoin. */
class Branch : public SendsOnlyOver<CorrelatedJoin> {
};
// endregion

// region studio:role:asynchronous-messaging/producer AsynchronousMessagingProducer
/** The producer role of Asynchronous messaging: binds its outputs only over Queued, MessageQueue or CompetingQueue. */
class AsynchronousMessagingProducer : public SendsOnlyOver<Queued, MessageQueue, CompetingQueue> {
};
// endregion

// region studio:role:implicit-invocation/announcer Announcer
/** The announcer role of Implicit invocation: binds its outputs only over PublishSubscribe or Broadcast. */
class Announcer : public SendsOnlyOver<PublishSubscribe, Broadcast> {
};
// endregion

// region studio:role:implicit-invocation/handler Handler
/** The handler role of Implicit invocation: binds its outputs only over BlockingCall, CallReturn or AsyncCallReturn. */
class Handler : public SendsOnlyOver<BlockingCall, CallReturn, AsyncCallReturn> {
};
// endregion

// region studio:role:data-triggered/store DataTriggeredStore
/** The store role of Data-triggered: binds its outputs only over PublishSubscribe or Broadcast. */
class DataTriggeredStore : public SendsOnlyOver<PublishSubscribe, Broadcast> {
};
// endregion

// region studio:role:call-return/caller Caller
/** The caller role of Call–return: binds its outputs only over BlockingCall, CallReturn or AsyncCallReturn. */
class Caller : public SendsOnlyOver<BlockingCall, CallReturn, AsyncCallReturn> {
};
// endregion

// region studio:role:call-return/callee Callee
/** The callee role of Call–return: binds no output to a connector. */
class Callee : public SendsOnlyOver<> {
};
// endregion

// region studio:role:client-server/client Client
/** The client role of Client–server, Object / abstract data type and Service-oriented: binds its outputs only over
 * BlockingCall, CallReturn or AsyncCallReturn. */
class Client : public SendsOnlyOver<BlockingCall, CallReturn, AsyncCallReturn> {
};
// endregion

// region studio:role:client-server/server Server
/** The server role of Client–server: binds no output to a connector. */
class Server : public SendsOnlyOver<> {
};
// endregion

// region studio:role:main-subroutine/main Main
/** The main role of Main program and subroutines: binds its outputs only over BlockingCall or CallReturn, where the
 * caller waits for the reply. */
class Main : public SendsOnlyOver<BlockingCall, CallReturn> {
public:
    Main() { waits = true; }
};
// endregion

// region studio:role:main-subroutine/subroutine Subroutine
/** The subroutine role of Main program and subroutines: binds its outputs only over BlockingCall or CallReturn, where
 * the caller waits for the reply. */
class Subroutine : public SendsOnlyOver<BlockingCall, CallReturn> {
public:
    Subroutine() { waits = true; }
};
// endregion

// region studio:role:object-oriented/object ObjectOrientedObject
/** The object role of Object / abstract data type: binds its outputs only over BlockingCall, CallReturn or
 * AsyncCallReturn. */
class ObjectOrientedObject : public SendsOnlyOver<BlockingCall, CallReturn, AsyncCallReturn> {
};
// endregion

// region studio:role:service-oriented/registry Registry
/** The registry role of Service-oriented: binds no output to a connector. */
class Registry : public SendsOnlyOver<> {
};
// endregion

// region studio:role:service-oriented/provider Provider
/** The provider role of Service-oriented: binds its outputs only over BlockingCall, CallReturn or AsyncCallReturn. */
class Provider : public SendsOnlyOver<BlockingCall, CallReturn, AsyncCallReturn> {
};
// endregion

// region studio:role:blackboard/board Board
/** The board role of Blackboard: binds its outputs only over PublishSubscribe or Broadcast. */
class Board : public SendsOnlyOver<PublishSubscribe, Broadcast> {
};
// endregion

// region studio:role:model-view-controller/model Model
/** The model role of Model–View–Controller: binds its outputs only over PublishSubscribe or Broadcast. */
class Model : public SendsOnlyOver<PublishSubscribe, Broadcast> {
};
// endregion

// region studio:role:microservice/store MicroserviceStore
/** The store role of Microservices: binds no output to a connector. */
class MicroserviceStore : public SendsOnlyOver<> {
};
// endregion

// region studio:role:broker/service Service
/** The service role of Broker: binds no output to a connector. */
class Service : public SendsOnlyOver<> {
};
// endregion

// region studio:role:industrial-edge/cloud Cloud
/** The cloud role of Industrial edge: binds no output to a connector. */
class Cloud : public SendsOnlyOver<> {
};
// endregion

/** What a watchdog's Watch is given: how it pings, if it pings (an event of the design's ping type), its interval
    and timeout in milliseconds, and what it does on a missed check, "restart" or "report". */
struct Watch {
    std::function<Item()> ping;
    double interval_ms = 1000;
    double timeout_ms = 200;
    std::string on_failure = "restart";
};

/** A new event of type E, for a Watch to send as a ping. */
template <class E>
Item make_event() {
    return std::make_shared<const E>();
}

/** One ping a ping/echo watchdog sent to one component, in one of its serving periods. */
struct Check {
    Component* component;
    Item ping;
    std::uint64_t serving;
    std::atomic<bool> echoed = false;
    bool judged = false;
};

// region studio:watchdog:ping-echo PingEchoWatchdog
/** A ping/echo watchdog: its Watch pings each watched component every `interval_ms` over its PingEcho connector, and
    judges each ping once, `timeout_ms` after sending it. An echo that has arrived by then, even exactly then, passes
    the check; otherwise the check is missed and the component is suspected. With on_failure "restart" the Watch
    restarts it through the platform and sends it no ping for its startup time, its grace period, so that no restart
    loop follows; with "report" it only reports, keeps pinging every round, and trusts the component again after its
    next echo in time. The Watch sends and takes in its messages itself: its input has no handler. */
class PingEchoWatchdog : public Component {
public:
    const double interval_ms;
    const double timeout_ms;
    const std::string on_failure;

    explicit PingEchoWatchdog(Watch watch)
        : interval_ms(watch.interval_ms), timeout_ms(watch.timeout_ms), on_failure(watch.on_failure),
          ping_(std::move(watch.ping)) {}

    /** The Watch's input. Its connector hands it each echo with the ping it answers (`echoed`). */
    Input take_in() { return {this, [](const Item&) {}}; }

    /** How the Watch's PingEcho connector sends one ping to one watched component. */
    void uses(std::function<void(const std::shared_ptr<Check>&)> connector_ping) {
        std::scoped_lock lock(mutex_);
        connector_ping_ = std::move(connector_ping);
    }

    void watch(Component& component) {
        std::scoped_lock lock(mutex_);
        if (std::find(watched_.begin(), watched_.end(), &component) == watched_.end()) watched_.push_back(&component);
    }

    std::set<Component*> suspected() {
        std::scoped_lock lock(mutex_);
        return suspected_;
    }

    /** When it begins serving, it trusts everyone and starts a round. */
    void began() override {
        std::scoped_lock lock(mutex_);
        Component::began();
        suspected_.clear();
        grace_.clear();
        round(serving);
    }

    /** While it does not serve, it does nothing and forgets what it knew. */
    void stopped() override {
        std::scoped_lock lock(mutex_);
        Component::stopped();
        suspected_.clear();
    }

    /** One ping to one watched component, over the watchdog's PingEcho connector. */
    virtual void send_ping(const std::shared_ptr<Check>& check) {
        if (connector_ping_) connector_ping_(check);
    }

    /** An echo reached the Watch. One for an earlier serving period, or after the judgment, is ignored. */
    void echoed(const std::shared_ptr<Check>& check) {
        std::scoped_lock lock(mutex_);
        if (check->serving == serving && !check->judged) check->echoed = true;
    }

private:
    void round(std::uint64_t period) {  // with the lock held
        if (serving != period) return;
        Clock& clock = platform->clock();
        for (Component* component : watched_) {
            if (clock.now() < grace_[component]) continue;  // in its grace period after a restart
            std::shared_ptr<Check> check(new Check{component, ping_ ? ping_() : nullptr, period});
            send_ping(check);
            clock.timeout(timeout_ms, while_alive([this, check] { judge(check); }));
        }
        clock.after(interval_ms, while_alive([this, period] {
            std::scoped_lock lock(mutex_);
            round(period);
        }));
    }

    void judge(const std::shared_ptr<Check>& check) {
        {
            std::scoped_lock lock(mutex_);
            if (check->serving != serving) return;
            check->judged = true;
            if (check->echoed) {
                suspected_.erase(check->component);
                return;
            }
            suspected_.insert(check->component);
            if (on_failure != "restart") return;
        }
        // A restart may make the platform call another watchdog's began, so it is made without holding this lock.
        const double startup_ms = platform->restart()(*check->component);
        std::scoped_lock lock(mutex_);
        grace_[check->component] = platform->clock().now() + startup_ms;
    }

    std::function<Item()> ping_;
    std::mutex mutex_;
    std::function<void(const std::shared_ptr<Check>&)> connector_ping_;
    std::vector<Component*> watched_;
    std::set<Component*> suspected_;
    std::map<Component*, double> grace_;
};
// endregion

// region studio:watchdog:heartbeat HeartbeatWatchdog
/** A heartbeat watchdog: its Watch keeps one timer per watched component. Each heartbeat that arrives sets that
    component's timer to `timeout_ms` and trusts it; when the Watch begins serving, every timer is set to `timeout_ms`.
    When a timer runs out, the component is suspected. With on_failure "restart" the Watch restarts it through the
    platform and sets its timer to the component's startup time plus the timeout; with "report" it sets the timer to
    the timeout again and trusts the component after its next heartbeat. The interval is the one its watched
    components' Heartbeat routines send at. */
class HeartbeatWatchdog : public Component {
public:
    const double interval_ms;
    const double timeout_ms;
    const std::string on_failure;

    explicit HeartbeatWatchdog(Watch watch)
        : interval_ms(watch.interval_ms), timeout_ms(watch.timeout_ms), on_failure(watch.on_failure) {}

    /** The Watch's input. Its connector hands it each heartbeat with its sender (`heard`). */
    Input take_in() { return {this, [](const Item&) {}}; }

    void watch(Component& component) {
        std::scoped_lock lock(mutex_);
        if (std::find(watched_.begin(), watched_.end(), &component) == watched_.end()) watched_.push_back(&component);
    }

    std::set<Component*> suspected() {
        std::scoped_lock lock(mutex_);
        return suspected_;
    }

    /** When it begins serving, it trusts everyone and sets every timer to the timeout. */
    void began() override {
        std::scoped_lock lock(mutex_);
        Component::began();
        suspected_.clear();
        for (Component* component : watched_) set_timer(component, timeout_ms);
    }

    /** While it does not serve, it does nothing and forgets what it knew. */
    void stopped() override {
        std::scoped_lock lock(mutex_);
        Component::stopped();
        suspected_.clear();
    }

    /** A heartbeat reached the Watch: the component is trusted, and its timer is set anew. */
    virtual void heard(Component& component) {
        std::scoped_lock lock(mutex_);
        if (!serving) return;
        if (std::find(watched_.begin(), watched_.end(), &component) == watched_.end()) watched_.push_back(&component);
        suspected_.erase(&component);
        set_timer(&component, timeout_ms);
    }

private:
    void set_timer(Component* component, double ms) {  // with the lock held
        Clock& clock = platform->clock();
        deadline_[component] = clock.now() + ms;
        clock.timeout(ms, while_alive([this, component, period = serving.load()] { expire(component, period); }));
    }

    void expire(Component* component, std::uint64_t period) {
        {
            std::scoped_lock lock(mutex_);
            if (serving != period || platform->clock().now() < deadline_[component]) return;  // a later heartbeat moved the timer
            suspected_.insert(component);
        }
        // A restart may make the platform call another watchdog's began, so it is made without holding this lock.
        const double startup_ms = on_failure == "restart" ? platform->restart()(*component) : 0;
        std::scoped_lock lock(mutex_);
        set_timer(component, startup_ms + timeout_ms);
    }

    std::mutex mutex_;
    std::vector<Component*> watched_;
    std::set<Component*> suspected_;
    std::map<Component*, double> deadline_;
};
// endregion

// region studio:connector:ping-echo PingEcho
/** The connector of a ping/echo watchdog. Each ping goes to one watched component as a call of its own, and the
    watchdog continues at once; the component's echo returns to the watchdog only, whose Watch takes it in itself.
    An echo later than Reply's timeout, the watchdog's, is lost. */
class PingEcho : public Connector {
public:
    explicit PingEcho(const Settings& settings = {})
        : Connector({
              .distribute = Distribute({.to = "all"}),  // studio:uses element:distribute
              .transfer = Transfer(),  // studio:uses element:transfer
              .deliver = Deliver({.when_busy = "reject"}),  // studio:uses element:deliver
              .reply = Reply({.timeout_ms = 200, .caller_waits = false}),  // studio:uses element:reply
          }, settings) {
        offers("watchdog", Direction::input);  // studio:role watchdog
        offers("monitored", Direction::output);  // studio:role monitored
        offers("answer", Direction::input, Phase::reply);  // studio:role answer
        offers("report", Direction::output, Phase::reply);  // studio:role report
    }

    /** The watchdog's ping output makes it this connector's watchdog: it watches every component attached to receive
        pings, and its timeout is Reply's. */
    void add_sender(AnyOutput& output, Phase phase = Phase::request) override {
        Connector::add_sender(output, phase);
        auto* watchdog = dynamic_cast<PingEchoWatchdog*>(output.owner());
        if (phase != Phase::request || !watchdog) return;
        watching_ = watchdog;
        watchdog->uses([this](const std::shared_ptr<Check>& check) { ping(check); });
        pipeline_.reply->timeout_ms = watchdog->timeout_ms;
        std::vector<Component*> callees;
        {
            std::scoped_lock lock(mutex_);
            for (Attachment& receiver : receivers_) callees.push_back(receiver.port.component);
        }
        // The watchdog's lock is taken after the connector's is released, never inside it.
        for (Component* callee : callees) watchdog->watch(*callee);
    }

    void add_receiver(const Input& port, std::optional<std::string> match, Phase phase = Phase::request) override {
        Connector::add_receiver(port, std::move(match), phase);
        if (phase == Phase::request && watching_) watching_->watch(*port.component);
    }

    /** Send one ping to one watched component; the watchdog continues at once. */
    void ping(const std::shared_ptr<Check>& check) {
        auto call = std::make_shared<Call>();
        call->caller = watching_;
        call->then = [this, check, delay = pipeline_.reply->reply_delay_ms](const Item&) {
            timers_.at(SteadyClock::now() + millis(delay), [this, check] {
                if (returns_to(watching_)) watching_->echoed(check);
            });
        };
        // Later than the timeout, an echo settles nothing: the Watch has judged the ping already.
        timers_.at(call->opened + millis(*pipeline_.reply->timeout_ms), [call] {
            call->fail(std::make_exception_ptr(CallTimedOut("The ping was not answered in time.")));
        });
        const std::shared_ptr<Call> outer = context.calling;
        context.calling = call;  // the component's echo settles this call
        for (Attachment* receiver : chosen(*check->ping)) {
            if (receiver->port.component == check->component) send_to(*receiver, check->ping);
        }
        context.calling = outer;
    }

private:
    bool returns_to(const Component* watchdog) {
        const std::vector<Input> ports = return_ports();
        return std::any_of(ports.begin(), ports.end(), [watchdog](const Input& each) { return each.component == watchdog; });
    }

    PingEchoWatchdog* watching_ = nullptr;
};
// endregion

// region studio:connector:heartbeat Heartbeat
/** The connector of a heartbeat watchdog. Each watched component sends on its own; a heartbeat goes to the watchdog
    only, whose Watch takes it in itself, without a queue, and does not answer. */
class Heartbeat : public Connector {
public:
    explicit Heartbeat(const Settings& settings = {})
        : Connector({
              .distribute = Distribute({.to = "all"}),  // studio:uses element:distribute
              .transfer = Transfer(),  // studio:uses element:transfer
              .deliver = Deliver({.when_busy = "reject"}),  // studio:uses element:deliver
          }, settings) {
        offers("monitored", Direction::input);  // studio:role monitored
        offers("watchdog", Direction::output);  // studio:role watchdog
    }

    /** A watched component's heartbeat output: its Heartbeat routine beats here, at the watchdog's interval, and the
        watchdog watches its component. */
    void add_sender(AnyOutput& output, Phase phase = Phase::request) override {
        Connector::add_sender(output, phase);
        output.heartbeats.push_back(this);
        {
            std::scoped_lock lock(mutex_);
            beating_.push_back(&output);
        }
        if (auto* watchdog = listening(); watchdog && output.owner()) watchdog->watch(*output.owner());
    }

    /** The watchdog's input: it watches every component attached to send heartbeats. */
    void add_receiver(const Input& port, std::optional<std::string> match, Phase phase = Phase::request) override {
        Connector::add_receiver(port, std::move(match), phase);
        std::vector<AnyOutput*> senders;
        {
            std::scoped_lock lock(mutex_);
            senders = beating_;
        }
        auto* watchdog = listening();
        for (AnyOutput* sender : senders) {
            if (watchdog && sender->owner()) watchdog->watch(*sender->owner());
        }
    }

    /** The watchdog whose Watch takes in this connector's heartbeats, once it is attached. */
    HeartbeatWatchdog* listening() {
        std::scoped_lock lock(mutex_);
        for (Attachment& receiver : receivers_) {
            if (auto* watchdog = watchdog_at(receiver.port)) return watchdog;
        }
        return nullptr;
    }

    /** A heartbeat travels to the watchdog, which hears it from the sender's component. */
    void offer(const Item& item, const AnyOutput* sender = nullptr) override {
        Component* from = sender ? sender->owner() : nullptr;
        for (Attachment* receiver : chosen(*item)) {
            put_on_its_way(receiver->in_transit, transfer_to(*receiver).arrival(), item,
                           [watchdog = watchdog_at(receiver->port), from](const Item&) {
                               if (watchdog && from) watchdog->heard(*from);
                           });
        }
    }

private:
    static HeartbeatWatchdog* watchdog_at(const Input& port) { return dynamic_cast<HeartbeatWatchdog*>(port.component); }

    std::vector<AnyOutput*> beating_;
};
// endregion

}  // namespace studio
