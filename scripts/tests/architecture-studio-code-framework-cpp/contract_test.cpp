// Contract tests of the C++ Studio framework.
//
// Each connector class must keep the contract that docs/architecture-studio.md states under "Connector semantics",
// the same contracts the Python framework's tests and the engine's tests check; each style restriction class must
// refuse the connectors its role may not send over. One translation unit, the standard library only. It prints one
// line per test and exits with 1 when any test fails.
//
// Build and run (scripts/check-architecture-studio-code-frameworks.mjs does this in a temporary folder):
//   c++ -std=c++20 -pthread -I js/architecture-studio/code-frameworks/cpp contract_test.cpp -o contract_test
//
// Tests wait on conditions, never for a fixed time: `until` asks a condition again every millisecond. A check that
// something did not happen waits a bounded time for it (`stays_false`, or a future's `wait_for`), and the one test of
// a timer that must not fire waits until a stated time has passed.
#include "studio_framework.hpp"

#include <algorithm>
#include <cstdio>
#include <functional>
#include <future>
#include <map>
#include <set>
#include <string>
#include <tuple>
#include <vector>

using namespace studio;
using namespace std::chrono_literals;

// ---------------------------------------------------------------- a small test runner

namespace {

int failed_checks = 0;

void check(bool holds, const std::string& what) {
    if (holds) return;
    ++failed_checks;
    std::printf("    failed: %s\n", what.c_str());
}

/** Wait until `condition()` holds, asking every millisecond, for at most `limit`; false if it never did. */
bool until(const std::function<bool()>& condition, std::chrono::milliseconds limit = 5000ms) {
    const auto deadline = SteadyClock::now() + limit;
    while (!condition()) {
        if (SteadyClock::now() > deadline) return false;
        std::this_thread::sleep_for(1ms);
    }
    return true;
}

/** Whether `condition()` stays false for `window`: the bound of a check that something does not happen. */
bool stays_false(const std::function<bool()>& condition, std::chrono::milliseconds window = 50ms) {
    return !until(condition, window);
}

template <class Exception, class Work>
bool throws(Work work) {
    try {
        work();
    } catch (const Exception&) {
        return true;
    }
    return false;
}

// ---------------------------------------------------------------- what the tests send and who receives it

struct Notice : Event {
    std::string text;
    explicit Notice(std::string said = "", std::string kind = "", int id = 0) : text(std::move(said)) {
        request_class = std::move(kind);
        request_id = id;
    }
};

/** A gate a handler can wait at until the test opens it. */
class Gate {
public:
    explicit Gate(bool open = false) : open_(open) {}
    void open() {
        {
            std::scoped_lock lock(mutex_);
            open_ = true;
        }
        opened_.notify_all();
    }
    void close() {
        std::scoped_lock lock(mutex_);
        open_ = false;
    }
    void pass() {
        std::unique_lock lock(mutex_);
        opened_.wait(lock, [this] { return open_; });
    }

private:
    std::mutex mutex_;
    std::condition_variable opened_;
    bool open_;
};

/** Records what it receives. `hold` keeps it busy with one item, so it cannot admit another, until `free`. */
class Probe : public Component {
public:
    ~Probe() override {
        free();
        stop();
    }
    void on_item(const Notice& item) { record(item.text); }
    void on_hold(const Notice&) { gate_.pass(); }
    void hold() { admit(port(*this, &Probe::on_hold), std::make_shared<Notice>("hold")); }
    void free() { gate_.open(); }
    std::vector<std::string> texts() const {
        std::scoped_lock lock(mutex_);
        return received_;
    }
    std::size_t count() const { return texts().size(); }

private:
    void record(const std::string& text) {
        std::scoped_lock lock(mutex_);
        received_.push_back(text);
    }
    mutable std::mutex mutex_;
    std::vector<std::string> received_;
    Gate gate_;
};

/** Takes `work_ms` per item, and records what it took. */
class Laborer : public Component {
public:
    explicit Laborer(double work) : work_ms(work) {}
    ~Laborer() override { stop(); }
    void on_item(const Notice& item) {
        {
            std::scoped_lock lock(mutex_);
            taken_.push_back(item.text);
        }
        sleep_for(millis(work_ms));
    }
    std::vector<std::string> taken() const {
        std::scoped_lock lock(mutex_);
        return taken_;
    }

private:
    double work_ms;
    mutable std::mutex mutex_;
    std::vector<std::string> taken_;
};

class Asker : public Component {
public:
    Output<Notice> request{this};
    std::atomic<bool> sent = false;

    ~Asker() override { stop(); }
    void on_start(const Notice& item) {
        request.send(item);
        sent = true;
    }
    void on_reply(const Notice& reply) {
        std::scoped_lock lock(mutex_);
        replies_.push_back(reply.text);
    }
    std::vector<std::string> replies() const {
        std::scoped_lock lock(mutex_);
        return replies_;
    }

private:
    mutable std::mutex mutex_;
    std::vector<std::string> replies_;
};

/** Replies to each request once its gate is open, after `work_ms`; or never, when it does not answer. */
class Answerer : public Component {
public:
    Output<Notice> reply{this};
    Gate go{true};

    explicit Answerer(bool answering = true, double work = 10) : answers(answering), work_ms(work) {}
    ~Answerer() override {
        go.open();
        stop();
    }
    void on_request(const Notice& request) {
        go.pass();
        if (!answers) return;
        sleep_for(millis(work_ms));
        reply.send(Notice("re: " + request.text));
    }

private:
    bool answers;
    double work_ms;
};

void wire_call(Connector& call, const std::vector<Asker*>& askers, Answerer& answerer) {
    for (Asker* asker : askers) {
        call.role("caller").attach(asker->request);
        call.role("return").attach(port(*asker, &Asker::on_reply));
    }
    call.role("callee").attach(port(answerer, &Answerer::on_request));
    call.role("response").attach(answerer.reply);
}

using Texts = std::vector<std::string>;

// ---------------------------------------------------------------- connector contracts

void wire_call(Connector& call, const std::vector<Asker*>& askers, const Input& callee, AnyOutput& reply) {
    for (Asker* asker : askers) {
        call.role("caller").attach(asker->request);
        call.role("return").attach(port(*asker, &Asker::on_reply));
    }
    call.role("callee").attach(callee);
    call.role("response").attach(reply);
}

/** A callee that hands each request on (`forward`) and replies when it comes back (`on_back`). */
class Relaying : public Component {
public:
    Output<Notice> reply{this};
    Output<Notice> forward{this};
    std::atomic<int> backs = 0;

    ~Relaying() override { stop(); }
    void on_request(const Notice& request) { forward.send(request); }
    void on_back(const Notice& item) {
        reply.send(Notice("re: " + item.text));
        ++backs;
    }
};

/** Sends back what it receives, except an item whose text is `ignored`. */
class Echo : public Component {
public:
    Output<Notice> back{this};
    std::string ignored;

    ~Echo() override { stop(); }
    void on_item(const Notice& item) {
        if (item.text != ignored) back.send(item);
    }
};

/** A callee that sets a timer for each request and replies when it fires. */
class Later : public Component {
public:
    Output<Notice> reply{this};

    ~Later() override { stop(); }
    void on_request(const Notice&) { after(5, &Later::on_later); }
    void on_later(const Notice&) { reply.send(Notice("re: later")); }
};

/** Sets its own timer again on every tick, until it has ticked `ticks` times. */
class Ticker : public Component {
public:
    std::atomic<int> ticked = 0;

    explicit Ticker(int count) : ticks(count) {}
    ~Ticker() override { stop(); }
    void on_tick(const Notice&) {
        if (++ticked < ticks) after(0, &Ticker::on_tick);
    }

private:
    int ticks;
};

struct Other : Event {};

/** A handler that throws, and one that is given an event of another type than it takes. */
class Faulty : public Component {
public:
    ~Faulty() override { stop(); }
    void on_item(const Notice&) { throw std::runtime_error("this handler fails"); }
    void on_other(const Other&) {}
};

/** Each of `calls` sent one after another from the asker's handler; how many timed out. */
int timeouts_of(Asker& asker, const Texts& calls) {
    int timeouts = 0;
    for (const std::string& text : calls) {
        if (throws<CallTimedOut>([&] { asker.admit(port(asker, &Asker::on_start), std::make_shared<Notice>(text)).get(); })) {
            ++timeouts;
        }
    }
    return timeouts;
}

void a_full_pipe_blocks_its_writer_until_its_reader_takes_an_item() {
    Probe reader;
    Output<Notice> writer;
    Pipe pipe({.capacity = 1});
    pipe.role("writer").attach(writer);
    pipe.role("reader").attach(port(reader, &Probe::on_item));
    reader.hold();
    writer.send(Notice("a"));
    auto second = std::async(std::launch::async, [&] { writer.send(Notice("b")); });
    check(second.wait_for(50ms) == std::future_status::timeout, "the pipe holds a, so the writer of b waits");
    reader.free();
    check(second.wait_for(5s) == std::future_status::ready, "the writer of b continues once the reader took a");
    check(until([&] { return reader.count() == 2; }), "the reader gets both items");
    check(reader.texts() == Texts{"a", "b"}, "in order");
}

void an_item_waits_for_a_reader_that_is_not_attached_yet() {
    Probe reader;
    Output<Notice> writer;
    Pipe pipe;
    pipe.role("writer").attach(writer);
    writer.send(Notice("early"));
    check(pipe.pipeline().shared->held() == 1, "the pipe holds the item while it has no reader");
    pipe.role("reader").attach(port(reader, &Probe::on_item));
    check(until([&] { return reader.count() == 1; }), "the reader attached later gets it");
    check(reader.texts() == Texts{"early"}, "the item it held");
}

void a_full_queue_that_drops_loses_the_item_offered_while_full() {
    Probe consumer;
    Output<Notice> producer;
    MessageQueue queue({.capacity = 1});
    queue.role("producer").attach(producer);
    queue.role("consumer").attach(port(consumer, &Probe::on_item));
    consumer.hold();
    producer.send(Notice("kept"));
    auto dropped = std::async(std::launch::async, [&] { producer.send(Notice("dropped")); });
    check(dropped.wait_for(5s) == std::future_status::ready, "a full queue that drops does not block its producer");
    consumer.free();
    check(until([&] { return consumer.count() == 1; }), "the consumer gets the item the queue kept");
    check(stays_false([&] { return consumer.count() > 1; }), "and nothing else");
    check(consumer.texts() == Texts{"kept"}, "the item offered while full is lost");
}

void each_item_goes_to_exactly_one_consumer_and_the_consumers_share_the_work() {
    Probe first, second, third;
    Output<Notice> producer;
    CompetingQueue queue({.capacity = 8});
    queue.role("producer").attach(producer);
    for (Probe* consumer : {&first, &second, &third}) queue.role("consumer").attach(port(*consumer, &Probe::on_item));
    for (int index = 0; index < 6; ++index) producer.send(Notice(std::to_string(index)));
    auto total = [&] { return first.count() + second.count() + third.count(); };
    check(until([&] { return total() == 6; }), "all six items are taken");
    check(stays_false([&] { return total() > 6; }), "each by exactly one consumer");
    Texts all;
    for (Probe* consumer : {&first, &second, &third}) for (const auto& text : consumer->texts()) all.push_back(text);
    std::sort(all.begin(), all.end());
    check(all == Texts{"0", "1", "2", "3", "4", "5"}, "every item once");
    check(first.count() && second.count() && third.count(), "every consumer takes a share");
}

void an_item_binds_only_to_a_consumer_that_admits_it() {
    Probe first, second;
    Output<Notice> producer;
    CompetingQueue queue;
    queue.role("producer").attach(producer);
    queue.role("consumer").attach(port(first, &Probe::on_item));
    queue.role("consumer").attach(port(second, &Probe::on_item));
    first.hold();
    second.hold();
    producer.send(Notice("job"));
    check(stays_false([&] { return first.count() + second.count() > 0; }), "nobody takes it while both are busy");
    second.free();
    check(until([&] { return second.count() == 1; }), "the first consumer to have room takes the item");
    check(second.texts() == Texts{"job"} && first.count() == 0, "and only that one");
}

void a_consumer_that_cannot_admit_on_arrival_returns_the_item_to_the_head() {
    Probe first, second;
    Output<Notice> producer;
    CompetingQueue queue({.delay_ms = 100});
    queue.role("producer").attach(producer);
    queue.role("consumer").attach(port(first, &Probe::on_item));
    queue.role("consumer").attach(port(second, &Probe::on_item));
    producer.send(Notice("job"));
    check(until([&] { return queue.pipeline().shared->waiting() == 0; }), "the item left for the first consumer");
    first.hold();  // which is busy when the item arrives
    check(until([&] { return second.count() == 1; }), "the item goes back and the next ready consumer takes it");
    check(second.texts() == Texts{"job"} && first.count() == 0, "it is not lost");
}

void in_a_burst_a_busy_slow_consumer_takes_no_second_item_while_a_fast_one_is_free() {
    Laborer slow(300), fast(5);
    Output<Notice> producer;
    CompetingQueue queue;
    queue.role("producer").attach(producer);
    queue.role("consumer").attach(port(slow, &Laborer::on_item));
    queue.role("consumer").attach(port(fast, &Laborer::on_item));
    for (const char* text : {"a", "b", "c", "d"}) producer.send(Notice(text));
    check(until([&] { return slow.taken().size() + fast.taken().size() == 4; }), "the four items are taken");
    check(slow.taken() == Texts{"a"}, "an item binds only when its consumer admits it");
    check(fast.taken() == Texts{"b", "c", "d"}, "the fast consumer takes the rest");
}

void a_full_buffer_that_drops_the_oldest_keeps_the_newest_items() {
    Probe reader;
    Output<Notice> writer;
    Connector latest({
        .shared = Buffer({.scope = "shared", .capacity = 2, .when_full = "drop-oldest"}),
        .distribute = Distribute({.to = "one-ready"}),
        .transfer = Transfer(),
        .deliver = Deliver({.when_busy = "poll", .retry_ms = 1}),
    });
    Role(latest, Direction::input).attach(writer);
    Role(latest, Direction::output).attach(port(reader, &Probe::on_item));
    reader.hold();
    for (const char* text : {"a", "b", "c"}) writer.send(Notice(text));
    reader.free();
    check(until([&] { return reader.count() == 2; }), "the reader gets two items");
    check(stays_false([&] { return reader.count() > 2; }), "and no third");
    check(reader.texts() == Texts{"b", "c"}, "the newest two");
}

void an_item_no_subscriber_matches_settles_at_once_and_blocks_none_behind_it() {
    Probe urgent;
    Output<Notice> publisher;
    Connector channel({
        .shared = Buffer({.scope = "shared", .capacity = 4}),
        .distribute = Distribute({.to = "matching"}),
        .receiver = Buffer({.scope = "receiver", .capacity = 2}),
        .transfer = Transfer(),
        .deliver = Deliver({.when_busy = "wait"}),
    });
    Role(channel, Direction::input).attach(publisher);
    Role(channel, Direction::output).attach(port(urgent, &Probe::on_item), "urgent");
    publisher.send(Notice("routine", "daily"));
    publisher.send(Notice("fire", "urgent"));
    check(until([&] { return urgent.count() == 1; }), "the matching item behind an unmatched one arrives");
    check(urgent.texts() == Texts{"fire"}, "only the matching item");
    check(until([&] { return channel.pipeline().shared->held() == 0; }), "the unmatched item left the shared buffer");
}

void one_ready_counts_a_receiver_buffer_with_room_as_ready() {
    Probe first, second;
    Output<Notice> writer;
    Connector lanes({
        .shared = Buffer({.scope = "shared", .capacity = 4}),
        .distribute = Distribute({.to = "one-ready"}),
        .receiver = Buffer({.scope = "receiver", .capacity = 2}),
        .transfer = Transfer(),
        .deliver = Deliver({.when_busy = "wait"}),
    });
    Role(lanes, Direction::input).attach(writer);
    for (Probe* reader : {&first, &second}) {
        Role(lanes, Direction::output).attach(port(*reader, &Probe::on_item));
        reader->hold();
    }
    writer.send(Notice("job"));
    check(until([&] { return lanes.pipeline().shared->held() == 0; }), "a receiver buffer with room took the item");
    first.free();
    second.free();
    check(until([&] { return first.count() + second.count() == 1; }), "one receiver gets it once free");
    check(stays_false([&] { return first.count() + second.count() > 1; }), "and only one");
    Texts both = first.texts();
    for (const auto& text : second.texts()) both.push_back(text);
    check(both == Texts{"job"}, "the item sent");
}

void with_every_receiver_buffer_full_the_head_waits_in_the_shared_buffer() {
    Probe reader;
    Output<Notice> writer;
    Connector lanes({
        .shared = Buffer({.scope = "shared", .capacity = 4}),
        .distribute = Distribute({.to = "one-ready"}),
        .receiver = Buffer({.scope = "receiver", .capacity = 1}),
        .transfer = Transfer(),
        .deliver = Deliver({.when_busy = "wait"}),
    });
    Role(lanes, Direction::input).attach(writer);
    Role(lanes, Direction::output).attach(port(reader, &Probe::on_item));
    reader.hold();
    writer.send(Notice("a"));
    writer.send(Notice("b"));
    check(until([&] { return lanes.pipeline().shared->held() == 1; }), "b waits in the shared buffer");
    check(stays_false([&] { return lanes.pipeline().shared->held() != 1; }), "while the receiver buffer is full");
    reader.free();
    check(until([&] { return reader.count() == 2; }), "the reader gets both once free");
    check(reader.texts() == Texts{"a", "b"}, "in order");
}

void a_setting_no_element_takes_is_ignored_as_the_engine_ignores_it() {
    PublishSubscribe channel({.capacity = 3, .timeout_ms = 5});
    Broadcast broadcast({.retry_ms = 5});
    Pipe pipe({.capacity = 2, .timeout_ms = 5});
    check(!channel.pipeline().shared, "a publish-subscribe channel gains no buffer from a capacity");
    check(!broadcast.pipeline().deliver.retry_ms, "a broadcast that rejects takes no retry interval");
    check(pipe.pipeline().shared->capacity == 2, "a pipe's capacity sets its buffer");
}

void matching_subscribers_and_subscribers_without_a_match_get_a_copy() {
    Probe urgent, daily, everything;
    Output<Notice> publisher;
    PublishSubscribe channel;
    channel.role("publisher").attach(publisher);
    channel.role("subscriber").attach(port(urgent, &Probe::on_item), "urgent");
    channel.role("subscriber").attach(port(daily, &Probe::on_item), "daily");
    channel.role("subscriber").attach(port(everything, &Probe::on_item));
    publisher.send(Notice("fire", "urgent"));
    check(until([&] { return urgent.count() == 1 && everything.count() == 1; }), "the matching subscribers get it");
    check(stays_false([&] { return daily.count() > 0; }), "a subscriber whose match differs does not");
    check(urgent.texts() == Texts{"fire"} && everything.texts() == Texts{"fire"}, "one copy each");
}

void every_receiver_gets_a_copy_and_a_busy_one_loses_only_its_own() {
    Probe busy, first, second;
    Output<Notice> sender;
    Broadcast channel({.delay_ms = 1});
    channel.role("sender").attach(sender);
    for (Probe* receiver : {&busy, &first, &second}) channel.role("receiver").attach(port(*receiver, &Probe::on_item));
    busy.hold();
    sender.send(Notice("news"));
    check(until([&] { return first.count() == 1 && second.count() == 1; }), "every free receiver gets a copy");
    busy.free();
    check(stays_false([&] { return busy.count() > 0; }), "the busy receiver lost its copy");
}

void the_reply_returns_only_to_its_caller_which_waits_for_it() {
    Asker first, second;
    Answerer answerer;
    CallReturn call({.timeout_ms = 500});
    wire_call(call, {&first, &second}, answerer);
    first.admit(port(first, &Asker::on_start), std::make_shared<Notice>("ping")).get();
    check(until([&] { return first.replies().size() == 1; }), "the caller gets the reply");
    check(first.replies() == Texts{"re: ping"}, "its own reply");
    check(stays_false([&] { return !second.replies().empty(); }), "the other caller gets nothing");
}

void a_call_not_answered_in_time_raises() {
    Asker asker;
    Answerer silent(false);
    CallReturn call({.timeout_ms = 20});
    wire_call(call, {&asker}, silent);
    check(throws<CallTimedOut>([&] { asker.request.send(Notice("ping")); }), "the call times out");
}

void the_timeout_counts_from_the_request_including_its_transfer() {
    Asker asker;
    Answerer answerer(true, 15);
    CallReturn call({.delay_ms = 25, .timeout_ms = 30});
    wire_call(call, {&asker}, answerer);
    check(throws<CallTimedOut>([&] { asker.request.send(Notice("ping")); }), "25 ms there and 15 ms work exceed 30 ms");
}

void an_asynchronous_caller_continues_and_gets_the_reply_later_at_its_return_port() {
    Asker asker;
    Answerer answerer;
    AsyncCallReturn call;
    answerer.go.close();
    wire_call(call, {&asker}, answerer);
    asker.admit(port(asker, &Asker::on_start), std::make_shared<Notice>("ping"));
    check(until([&] { return asker.sent.load(); }), "the caller continues before the reply");
    check(asker.replies().empty(), "no reply yet");
    answerer.go.open();
    check(until([&] { return asker.replies().size() == 1; }), "the reply arrives later");
    check(asker.replies() == Texts{"re: ping"}, "at the caller's return port");
}

// ---------------------------------------------------------------- event types

/** Replies of a design whose event types form a hierarchy: a TimedOut is a Reply. */
struct ReplyEvent : virtual Event {};
struct TimedOutEvent : virtual ReplyEvent {};

/** Passes every reply it takes on, as it is. */
class Forwarder : public Component {
public:
    Output<ReplyEvent> out{this};
    ~Forwarder() override { stop(); }
    void on_reply(const ReplyEvent& reply) { out.send(reply); }
};

/** Records whether each reply it takes is a TimedOut. */
class ReplyProbe : public Component {
public:
    ~ReplyProbe() override { stop(); }
    void on_reply(const ReplyEvent& reply) {
        std::scoped_lock lock(mutex_);
        timed_out_.push_back(dynamic_cast<const TimedOutEvent*>(&reply) != nullptr);
    }
    std::vector<bool> timed_out() const {
        std::scoped_lock lock(mutex_);
        return timed_out_;
    }

private:
    mutable std::mutex mutex_;
    std::vector<bool> timed_out_;
};

void a_handler_that_passes_its_item_on_sends_it_with_its_own_event_type() {
    Forwarder forwarder;
    ReplyProbe receiver;
    forwarder.out.connect<Queued>(port(receiver, &ReplyProbe::on_reply));
    forwarder.admit(port(forwarder, &Forwarder::on_reply), std::make_shared<TimedOutEvent>());
    check(until([&] { return !receiver.timed_out().empty(); }), "the reply arrives");
    check(receiver.timed_out() == std::vector<bool>{true}, "as a TimedOut, not a copy of its Reply part");
}

/** Event types of a design, declared as the design's code declares them: Stored and Failed are Replies, TimedOut is
    a Failed; Odd and Even are each a LargeFailure and a LargeAlarm, which are Larges. */
struct JoinReply : virtual Event {};
struct JoinStored : virtual JoinReply {};
struct JoinFailed : virtual JoinReply {};
struct JoinTimedOut : virtual JoinFailed {};
struct JoinLarge : virtual Event {};
struct JoinLargeFailure : virtual JoinLarge {};
struct JoinLargeAlarm : virtual JoinLarge {};
struct JoinOdd : virtual JoinLargeFailure, virtual JoinLargeAlarm {};
struct JoinEven : virtual JoinLargeFailure, virtual JoinLargeAlarm {};
inline const bool join_types_declared = declare_event<JoinReply>() && declare_event<JoinStored, JoinReply>()
    && declare_event<JoinFailed, JoinReply>() && declare_event<JoinTimedOut, JoinFailed>() && declare_event<JoinLarge>()
    && declare_event<JoinLargeFailure, JoinLarge>() && declare_event<JoinLargeAlarm, JoinLarge>()
    && declare_event<JoinOdd, JoinLargeFailure, JoinLargeAlarm>() && declare_event<JoinEven, JoinLargeFailure, JoinLargeAlarm>();

/** Records the event type of each item it takes, and its request. */
class TypeProbe : public Component {
public:
    ~TypeProbe() override { stop(); }
    void on_item(const Event& item) {
        std::scoped_lock lock(mutex_);
        taken_.emplace_back(typeid(item), item.request_id);
    }
    std::vector<std::pair<std::type_index, int>> taken() const {
        std::scoped_lock lock(mutex_);
        return taken_;
    }

private:
    mutable std::mutex mutex_;
    std::vector<std::pair<std::type_index, int>> taken_;
};

/** What a join with a branch of type A and one of type B releases for request `id`; `role` is the complete role's
    event type, if its attachment names one. */
template <class A, class B>
std::pair<std::type_index, int> joined(int id, std::optional<std::type_index> role = std::nullopt) {
    TypeProbe receiver;
    Output<A> left;
    Output<B> right;
    CorrelatedJoin join({.timeout_ms = 1000});
    join.role("branch").attach(left);
    join.role("branch").attach(right);
    if (role) join.role("complete").attach(port(receiver, &TypeProbe::on_item), *role);
    else join.role("complete").attach(port(receiver, &TypeProbe::on_item));
    A first;
    first.request_id = id;
    B second;
    second.request_id = id;
    left.send(first);
    right.send(second);
    check(until([&] { return receiver.taken().size() == 1; }), "the set is released");
    return receiver.taken().empty() ? std::pair{std::type_index(typeid(void)), 0} : receiver.taken()[0];
}

void branches_of_different_event_types_release_one_event_of_their_join() {
    check(joined<JoinStored, JoinTimedOut>(3) == std::pair{std::type_index(typeid(JoinReply)), 3},
          "Stored and TimedOut are both Replies, and nothing more specific");
    check(joined<JoinFailed, JoinTimedOut>(4) == std::pair{std::type_index(typeid(JoinFailed)), 4},
          "a TimedOut is a Failed, so the join is Failed");
}

void branches_with_no_one_join_release_an_event_of_the_role_that_delivers() {
    check(joined<JoinOdd, JoinEven>(5, typeid(JoinLarge)) == std::pair{std::type_index(typeid(JoinLarge)), 5},
          "Odd and Even are each a LargeFailure and a LargeAlarm: the complete role carries Large");
}

void one_release_per_request_once_every_branch_arrived() {
    Probe receiver;
    Output<Notice> left, right;
    CorrelatedJoin join({.timeout_ms = 50});
    join.role("branch").attach(left);
    join.role("branch").attach(right);
    join.role("complete").attach(port(receiver, &Probe::on_item));
    left.send(Notice("left", "", 1));
    check(stays_false([&] { return receiver.count() > 0; }, 20ms), "one branch alone releases nothing");
    right.send(Notice("right", "", 1));
    check(until([&] { return receiver.count() == 1; }), "the set is released once both arrived");
    // The document gives the complete role the branches' event type: the join releases the item that completed the
    // set, one per original request.
    check(receiver.texts() == Texts{"right"}, "as one item of the role's event type: the one that completed the set");

    left.send(Notice("late", "", 2));
    check(until([&] { return join.pipeline().join->dropped() == 1; }), "an incomplete set is dropped at its timeout");
    right.send(Notice("late", "", 2));
    check(until([&] { return join.pipeline().join->dropped() == 2; }), "the late branch starts a set of its own");
    check(receiver.count() == 1, "so nothing more is released");
}

void a_set_is_complete_when_every_branch_arrived_not_when_enough_items_did() {
    Probe receiver;
    Output<Notice> left, right;
    CorrelatedJoin join({.timeout_ms = 200});
    join.role("branch").attach(left);
    join.role("branch").attach(right);
    join.role("complete").attach(port(receiver, &Probe::on_item));
    left.send(Notice("left", "", 7));
    left.send(Notice("left again", "", 7));
    check(until([&] { return join.pipeline().join->dropped() == 1; }), "the set times out");
    check(receiver.count() == 0, "one branch twice is not every branch");
}

void a_request_id_used_again_starts_a_set_of_its_own_with_its_own_timeout() {
    Probe receiver;
    Output<Notice> left, right;
    CorrelatedJoin join({.timeout_ms = 200});
    join.role("branch").attach(left);
    join.role("branch").attach(right);
    join.role("complete").attach(port(receiver, &Probe::on_item));
    const auto first_arrived = SteadyClock::now();
    left.send(Notice("first", "", 1));
    right.send(Notice("first", "", 1));
    check(until([&] { return receiver.count() == 1; }), "the first set is released");
    check(until([&] { return SteadyClock::now() >= first_arrived + 120ms; }), "time passes");
    left.send(Notice("second", "", 1));
    // The first set's timer fires at 200 ms; the second set, opened at 120 ms or later, stays open until 320 ms.
    check(until([&] { return SteadyClock::now() >= first_arrived + 250ms; }), "the first set's timer has fired");
    right.send(Notice("second", "", 1));
    check(until([&] { return receiver.count() == 2; }), "the second set is released");
    check(join.pipeline().join->dropped() == 0, "no set was dropped");
}

void a_queued_connection_gives_every_receiver_its_copy_and_the_sender_continues() {
    Probe first, second;
    Output<Notice> output;
    output.connect<Queued>(port(first, &Probe::on_item));
    output.connect<Queued>(port(second, &Probe::on_item), {.delay_ms = 50});
    const auto sent = SteadyClock::now();
    output.send(Notice("copy"));
    check(second.count() == 0, "the sender continues before the delayed copy arrives");
    check(until([&] { return first.count() == 1 && second.count() == 1; }), "every receiver gets its copy");
    check(SteadyClock::now() - sent >= 50ms, "the delayed copy arrives after its delay");
}

void a_dispatch_hands_each_item_to_one_receiver_by_its_routing_policy() {
    Probe first, second;
    Output<Notice> output(nullptr, std::make_shared<RoundRobin>());
    for (Probe* worker : {&first, &second}) {
        worker->waiting_places = 4;  // as a host running it with queue 4
        output.connect<Dispatch>(port(*worker, &Probe::on_item));
    }
    for (int index = 0; index < 4; ++index) output.send(Notice(std::to_string(index)));
    check(until([&] { return first.count() == 2 && second.count() == 2; }), "each receiver gets two");
    check(first.texts() == Texts{"0", "2"} && second.texts() == Texts{"1", "3"}, "in turn, in order");
}

void a_blocking_call_waits_until_the_callee_has_handled_the_item() {
    Probe callee;
    Output<Notice> output;
    output.connect<BlockingCall>(port(callee, &Probe::on_hold));
    auto call = std::async(std::launch::async, [&] { output.send(Notice("work")); });
    check(call.wait_for(50ms) == std::future_status::timeout, "the caller waits while the callee works");
    callee.free();
    check(call.wait_for(5s) == std::future_status::ready, "and continues once it is done");
}

// ---------------------------------------------------------------- style role classes

class Stage : public Filter {
public:
    Output<Notice> done{this};
    ~Stage() override { stop(); }
    void on_take(const Notice& item) { done.send(item); }
};

class Archive : public Sink {
public:
    Output<Notice> written{this};
};

class Lookup : public Callee {
public:
    Output<Notice> found{this};
};

class Program : public Main {
public:
    Output<Notice> call{this};
};

class Plain : public Component {
public:
    Output<Notice> out{this};
    ~Plain() override { stop(); }
    void on_take(const Notice& item) {
        std::scoped_lock lock(mutex_);
        received_.push_back(item.text);
    }
    std::size_t count() const {
        std::scoped_lock lock(mutex_);
        return received_.size();
    }

private:
    mutable std::mutex mutex_;
    std::vector<std::string> received_;
};

/** A connector class of a design: the Studio checks it by its elements, a role class refuses it. */
class OwnPipe : public Connector {
public:
    OwnPipe() : Connector({.distribute = Distribute(), .transfer = Transfer(), .deliver = Deliver()}) {}
};

void a_role_class_derives_directly_from_the_shared_base() {
    check(std::is_base_of_v<SendsOnlyOver<Queued, Pipe>, Filter>, "a filter extends SendsOnlyOver<Queued, Pipe>");
    check(std::is_base_of_v<SendsOnlyOver<>, Sink>, "a sink extends SendsOnlyOver<>");
}

void a_filter_binds_its_outputs_over_a_pipe_or_a_queued_line() {
    Stage stage, next;
    Pipe pipe;
    pipe.role("writer").attach(stage.done);
    stage.done.connect<Queued>(port(next, &Stage::on_take));
    check(stage.done.bindings() == 2, "both bindings are made");
}

void a_filter_refuses_any_other_connector() {
    Stage stage, next;
    PublishSubscribe channel;
    OwnPipe own;
    check(throws<std::invalid_argument>([&] { channel.role("publisher").attach(stage.done); }), "no publish-subscribe");
    check(throws<std::invalid_argument>([&] { stage.done.connect<Dispatch>(port(next, &Stage::on_take)); }),
          "no dispatch");
    check(throws<std::invalid_argument>([&] { own.add_sender(stage.done); }), "no connector class of a design");
    check(stage.done.bindings() == 0, "nothing was bound");
}

void a_sink_binds_no_output_to_a_connector() {
    Archive archive;
    Plain plain;
    Pipe pipe;
    check(throws<std::invalid_argument>([&] { archive.written.connect<Queued>(port(plain, &Plain::on_take)); }),
          "no queued line");
    check(throws<std::invalid_argument>([&] { pipe.role("writer").attach(archive.written); }), "no pipe");
}

void a_callee_that_binds_no_output_still_replies_to_its_call() {
    Lookup lookup;
    CallReturn answering, asking;
    answering.role("response").attach(lookup.found);
    check(lookup.found.bindings() == 1, "a reply binding is allowed");
    check(throws<std::invalid_argument>([&] { asking.role("caller").attach(lookup.found); }), "a call is not");
}

void a_main_program_calls_only_where_it_waits_for_the_reply() {
    Program program;
    Plain plain;
    CallReturn waiting;
    AsyncCallReturn continuing;
    CallReturn not_blocking({.blocking = false});
    program.call.connect<BlockingCall>(port(plain, &Plain::on_take));
    waiting.role("caller").attach(program.call);
    check(throws<std::invalid_argument>([&] { continuing.role("caller").attach(program.call); }), "no async call");
    check(throws<std::invalid_argument>([&] { not_blocking.role("caller").attach(program.call); }),
          "no call whose caller continues");
}

void a_plain_component_and_an_output_without_owner_are_not_restricted() {
    Plain plain, other, third;
    Output<Notice> ownerless;
    plain.out.connect<Dispatch>(port(other, &Plain::on_take));
    ownerless.connect<Dispatch>(port(third, &Plain::on_take));
    check(plain.out.bindings() == 1 && ownerless.bindings() == 1, "both bind over a dispatch");
}

void a_weighted_dispatch_reads_each_weight_from_its_binding() {
    Plain never, always;
    never.waiting_places = always.waiting_places = 100;
    Output<Notice> sender(nullptr, std::make_shared<WeightedRandom>());
    sender.connect<Dispatch>(port(never, &Plain::on_take), {.weight = 0});
    sender.connect<Dispatch>(port(always, &Plain::on_take), {.weight = 2});
    for (int index = 0; index < 20; ++index) sender.send(Notice(std::to_string(index)));
    check(until([&] { return always.count() == 20; }), "the weighted receiver gets every item");
    check(never.count() == 0, "the receiver of weight 0 gets none");
}

void a_callee_that_replies_after_a_round_trip_through_a_helper_still_answers_its_caller() {
    Asker asker;
    Relaying callee;
    Echo helper;
    CallReturn call({.timeout_ms = 1000});
    wire_call(call, {&asker}, port(callee, &Relaying::on_request), callee.reply);
    callee.forward.connect<Queued>(port(helper, &Echo::on_item));
    helper.back.connect<Queued>(port(callee, &Relaying::on_back));
    check(timeouts_of(asker, {"ping"}) == 0, "the call is answered");
    check(until([&] { return asker.replies().size() == 1; }), "the reply arrives");
    check(asker.replies() == Texts{"re: ping"}, "at its caller");
}

void three_calls_one_after_another_through_a_helper_are_each_answered() {
    Asker asker;
    Relaying callee;
    Echo helper;
    CallReturn call({.timeout_ms = 1000});
    wire_call(call, {&asker}, port(callee, &Relaying::on_request), callee.reply);
    callee.forward.connect<Queued>(port(helper, &Echo::on_item));
    helper.back.connect<Queued>(port(callee, &Relaying::on_back));
    check(timeouts_of(asker, {"ping0", "ping1", "ping2"}) == 0, "no call times out");
    check(until([&] { return asker.replies().size() == 3; }), "three replies arrive");
    check(asker.replies() == Texts{"re: ping0", "re: ping1", "re: ping2"}, "each to its own call");
}

void a_reply_whose_way_passes_through_a_pipe_still_answers_each_call() {
    Asker asker;
    Relaying callee;
    Echo helper;
    CallReturn call({.timeout_ms = 1000});
    Pipe pipe;
    wire_call(call, {&asker}, port(callee, &Relaying::on_request), callee.reply);
    pipe.role("writer").attach(callee.forward);
    pipe.role("reader").attach(port(helper, &Echo::on_item));
    helper.back.connect<Queued>(port(callee, &Relaying::on_back));
    check(timeouts_of(asker, {"ping0", "ping1", "ping2"}) == 0, "no call times out");
    check(until([&] { return asker.replies().size() == 3; }), "three replies arrive");
    check(asker.replies() == Texts{"re: ping0", "re: ping1", "re: ping2"}, "each to its own call");
}

void a_callee_that_replies_from_a_timer_still_answers_its_caller() {
    Asker asker;
    Later callee;
    CallReturn call({.timeout_ms = 1000});
    wire_call(call, {&asker}, port(callee, &Later::on_request), callee.reply);
    check(timeouts_of(asker, {"ping"}) == 0, "the call is answered");
    check(until([&] { return asker.replies().size() == 1; }), "the reply arrives");
    check(asker.replies() == Texts{"re: later"}, "the timer's reply");
}

void an_unrelated_item_on_the_way_through_a_pipe_does_not_settle_a_pending_call() {
    Asker asker;
    Relaying callee;
    Echo helper;
    helper.ignored = "ping";  // the call stays pending
    AsyncCallReturn call({.timeout_ms = 2000});
    Pipe pipe;
    wire_call(call, {&asker}, port(callee, &Relaying::on_request), callee.reply);
    pipe.role("writer").attach(callee.forward);
    pipe.role("reader").attach(port(helper, &Echo::on_item));
    helper.back.connect<Queued>(port(callee, &Relaying::on_back));
    asker.admit(port(asker, &Asker::on_start), std::make_shared<Notice>("ping"));
    check(until([&] { return asker.sent.load(); }), "the asynchronous caller continues");
    callee.forward.send(Notice("noise"));  // part of no call, on the way the request took
    check(until([&] { return callee.backs.load() == 1; }), "the noise comes back and the callee replies to it");
    check(stays_false([&] { return !asker.replies().empty(); }, 100ms), "that reply settles no call");
}

void twenty_thousand_timer_ticks_keep_the_framework_threads_bounded() {
    const int before = threads_held();
    Ticker ticker(20000);
    ticker.admit(port(ticker, &Ticker::on_tick), std::make_shared<Notice>("tick"));
    check(until([&] { return ticker.ticked.load() == 20000; }, 60000ms), "the ticker ticks 20,000 times");
    const int held = threads_held() - before;
    check(held <= 2, "its handler thread and its timer thread, not " + std::to_string(held));
}

void twenty_thousand_dispatched_items_keep_the_framework_threads_bounded() {
    Plain first, second;
    first.waiting_places = second.waiting_places = 20000;
    Output<Notice> sender(nullptr, std::make_shared<LeastOutstanding>());  // a policy that hears each settlement
    sender.connect<Dispatch>(port(first, &Plain::on_take));
    sender.connect<Dispatch>(port(second, &Plain::on_take));
    const int before = threads_held();
    for (int index = 0; index < 20000; ++index) sender.send(Notice(std::to_string(index)));
    check(until([&] { return first.count() + second.count() == 20000; }, 60000ms), "every item is handled");
    const int held = threads_held() - before;
    check(held <= 2, "one thread per connection, not " + std::to_string(held));
}

void a_handler_that_throws_or_is_given_another_event_type_is_reported_not_lost() {
    const int before = failures();
    Faulty faulty;
    faulty.admit(port(faulty, &Faulty::on_item), std::make_shared<Notice>("x"));
    faulty.admit(port(faulty, &Faulty::on_other), std::make_shared<Notice>("not an Other"));
    check(until([&] { return failures() - before == 2; }), "both failures are counted (and written to stderr)");
}

void an_output_without_its_owner_cannot_call() {
    Probe callee;
    Output<Notice> ownerless;
    ownerless.connect<BlockingCall>(port(callee, &Probe::on_item));  // a blocking call settles at the sender
    CallReturn call;
    check(throws<std::invalid_argument>([&] { call.role("caller").attach(ownerless); }),
          "an output without its component cannot be attached as a caller");
}

void the_overflow_setting_drop_means_drop_newest_and_block_means_block() {
    MessageQueue dropping({.overflow = "drop"});
    MessageQueue blocking({.overflow = "block"});
    Pipe pipe({.overflow = "drop"});
    check(dropping.pipeline().shared->when_full == "drop-newest", "a queue that drops loses the new item");
    check(blocking.pipeline().shared->when_full == "block", "a queue that blocks makes its producer wait");
    check(pipe.pipeline().shared->when_full == "drop-newest", "on a pipe too");
}

const std::string& text_of(const Carried& carried) { return dynamic_cast<const Notice&>(*carried.item).text; }

void a_buffer_hands_on_an_item_only_while_it_is_still_the_oldest() {
    Buffer buffer({.scope = "shared", .capacity = 2, .when_full = "drop-oldest"});
    buffer.put({std::make_shared<Notice>("a"), nullptr});
    const Carried looked_at = buffer.oldest();  // a forwarder looks at a
    buffer.put({std::make_shared<Notice>("b"), nullptr});
    buffer.put({std::make_shared<Notice>("c"), nullptr});  // full: c displaces a
    check(!buffer.take(looked_at), "a was displaced, so the forwarder cannot take it");
    check(text_of(buffer.oldest()) == "b" && buffer.waiting() == 2, "b and c still wait");
    check(buffer.held() == 2, "a's place was given to c");
}

void a_polling_queue_asks_again_without_being_told_of_room() {
    Probe consumer;
    Output<Notice> producer;
    MessageQueue queue;  // Deliver polls every millisecond
    queue.role("producer").attach(producer);
    queue.role("consumer").attach(port(consumer, &Probe::on_item));
    consumer.hold();
    producer.send(Notice("job"));
    check(stays_false([&] { return consumer.admitted() > 1; }, 20ms), "a busy consumer admits nothing");
    consumer.waiting_places = 1;  // room appears, and nothing signals it
    check(until([&] { return consumer.admitted() == 2; }), "the queue asks again and the consumer admits the item");
}

void a_request_reaches_several_callees_at_once() {
    Probe first, second, owner;
    Output<Notice> asker{&owner};
    Connector call({
        .distribute = Distribute({.to = "all"}),
        .transfer = Transfer({.delay_ms = 150}),
        .deliver = Deliver({.when_busy = "reject"}),
        .reply = Reply({.timeout_ms = 1000, .caller_waits = false}),
    });
    Role(call, Direction::input).attach(asker);
    for (Probe* callee : {&first, &second}) Role(call, Direction::output).attach(port(*callee, &Probe::on_item));
    const auto sent = SteadyClock::now();
    asker.send(Notice("ask"));
    const auto continued = SteadyClock::now() - sent;
    check(until([&] { return first.count() == 1 && second.count() == 1; }), "both callees get the request");
    check(continued < 250ms, "the two transfers of 150 ms overlap, so the caller continues after one of them");
}

// ---------------------------------------------------------------- watchdogs
//
// The Watch of each watchdog keeps what docs/architecture-studio.md states under "What a watchdog does", which is what
// the engine's watchdog runtime does. Time is the platform's clock, here one the test advances by hand, so that no
// case depends on how fast the machine runs; the monitoring connectors run with real components.

/** The platform's clock, advanced by the test: same-instant actions in order, and a timeout after the others. */
class ManualClock : public studio::Clock {
public:
    double now() override {
        std::scoped_lock lock(mutex_);
        return time_;
    }
    void after(double ms, std::function<void()> action) override { schedule(ms, 0, std::move(action)); }
    void timeout(double ms, std::function<void()> action) override { schedule(ms, 1, std::move(action)); }

    void advance_to(double until) {
        while (true) {
            std::function<void()> action;
            {
                std::scoped_lock lock(mutex_);
                if (due_.empty() || std::get<0>(due_.begin()->first) > until) break;
                time_ = std::get<0>(due_.begin()->first);
                action = std::move(due_.begin()->second);
                due_.erase(due_.begin());
            }
            action();
        }
        std::scoped_lock lock(mutex_);
        time_ = until;
    }

private:
    void schedule(double ms, int phase, std::function<void()> action) {
        std::scoped_lock lock(mutex_);
        due_.emplace(std::tuple{time_ + ms, phase, order_++}, std::move(action));
    }

    std::mutex mutex_;
    double time_ = 0;
    long order_ = 0;
    std::map<std::tuple<double, int, long>, std::function<void()>> due_;
};

/** A watched component, known by its name, with a heartbeat output. */
class Watched : public Component {
public:
    explicit Watched(std::string called = "") : name(std::move(called)) {}
    ~Watched() override { stop(); }
    const std::string name;
    Output<Notice> heartbeat{this};
};

/** Records each restart with its time, and gives each component its startup time. */
class FakePlatform : public Platform, public Restart {
public:
    ManualClock manual;
    std::map<std::string, double> startup_ms;

    Host& host(const std::string&) override { throw std::logic_error("no hosts here"); }
    studio::Restart& restart() override { return *this; }
    studio::Clock& clock() override { return manual; }

    double operator()(Component& component) override {
        const std::string& name = dynamic_cast<Watched&>(component).name;
        std::scoped_lock lock(mutex_);
        restarts_.push_back(std::to_string(static_cast<long>(manual.now())) + " " + name);
        return startup_ms.count(name) ? startup_ms.at(name) : 0;
    }
    std::vector<std::string> restarts() {
        std::scoped_lock lock(mutex_);
        return restarts_;
    }

protected:
    void keep(std::shared_ptr<void>) override {}

private:
    std::mutex mutex_;
    std::vector<std::string> restarts_;
};

using Restarts = std::vector<std::string>;
using Suspected = std::set<Component*>;

/** Its pings reach no connector: each watched component answers after the delay the test gives it, or never. The
    answer is scheduled once the ping is on its way, after the Watch has scheduled its judgment, as a real echo is. */
class ScriptedPingEchoWatchdog : public PingEchoWatchdog {
public:
    ScriptedPingEchoWatchdog(FakePlatform& fake, double interval_ms, double timeout_ms, std::string on_failure = "restart")
        : PingEchoWatchdog({.ping = make_event<Notice>, .interval_ms = interval_ms, .timeout_ms = timeout_ms,
                            .on_failure = std::move(on_failure)}),
          fake_(fake) {
        platform = &fake;
    }
    ~ScriptedPingEchoWatchdog() override { stop(); }

    std::map<std::string, double> answers_after;

    void send_ping(const std::shared_ptr<Check>& check) override {
        const std::string& name = dynamic_cast<Watched&>(*check->component).name;
        if (!answers_after.count(name)) return;
        fake_.manual.after(0, [this, check, delay = answers_after.at(name)] {
            fake_.manual.after(delay, [this, check] { echoed(check); });
        });
    }

private:
    FakePlatform& fake_;
};

/** A heartbeat watchdog on the fake platform. */
class TestHeartbeatWatchdog : public HeartbeatWatchdog {
public:
    TestHeartbeatWatchdog(FakePlatform& fake, double interval_ms, double timeout_ms, std::string on_failure = "restart")
        : HeartbeatWatchdog({.interval_ms = interval_ms, .timeout_ms = timeout_ms, .on_failure = std::move(on_failure)}) {
        platform = &fake;
    }
    ~TestHeartbeatWatchdog() override { stop(); }
};

/** A heartbeat watchdog wired to the components' heartbeat outputs through its Heartbeat connector. */
class WiredHeartbeatWatchdog : public TestHeartbeatWatchdog {
public:
    WiredHeartbeatWatchdog(FakePlatform& fake, const std::vector<Watched*>& watched, double interval_ms, double timeout_ms,
                           std::string on_failure = "restart")
        : TestHeartbeatWatchdog(fake, interval_ms, timeout_ms, std::move(on_failure)) {
        beat_.role("watchdog").attach(take_in());
        for (Watched* component : watched) beat_.role("monitored").attach(component->heartbeat);
    }

private:
    Heartbeat beat_;
};

/** Heartbeats from `component` reach the watchdog at each of `times`. */
void beats(FakePlatform& platform, HeartbeatWatchdog& watchdog, Component& component, const std::vector<double>& times) {
    for (double time : times) platform.manual.after(time - platform.manual.now(), [&watchdog, &component] { watchdog.heard(component); });
}

void a_ping_echo_watchdog_restarts_a_component_whose_echo_is_missing_at_the_timeout() {
    FakePlatform platform;
    ScriptedPingEchoWatchdog watchdog(platform, 1000, 200);
    Watched worker("worker");
    watchdog.watch(worker);
    watchdog.began();
    platform.manual.advance_to(199);
    check(platform.restarts().empty(), "no restart before the timeout");
    platform.manual.advance_to(999);
    check(platform.restarts() == Restarts{"200 worker"}, "restarted at the timeout");
    check(watchdog.suspected().count(&worker) == 1, "the worker is suspected");
}

void a_ping_echo_watchdog_does_not_restart_a_component_that_answers_in_time() {
    FakePlatform platform;
    ScriptedPingEchoWatchdog watchdog(platform, 1000, 200);
    Watched worker("worker");
    watchdog.watch(worker);
    watchdog.answers_after["worker"] = 50;
    watchdog.began();
    platform.manual.advance_to(5000);
    check(platform.restarts().empty(), "no restart");
    check(watchdog.suspected().empty(), "nobody suspected");
}

void an_echo_that_arrives_exactly_at_the_timeout_is_in_time() {
    FakePlatform platform;
    ScriptedPingEchoWatchdog watchdog(platform, 1000, 200);
    Watched worker("worker");
    watchdog.watch(worker);
    watchdog.answers_after["worker"] = 200;
    watchdog.began();
    platform.manual.advance_to(3000);
    check(platform.restarts().empty(), "no restart");
}

void the_grace_period_of_the_startup_time_prevents_a_restart_loop() {
    FakePlatform platform;
    platform.startup_ms["worker"] = 300;
    ScriptedPingEchoWatchdog watchdog(platform, 100, 50);
    Watched worker("worker");
    watchdog.watch(worker);
    watchdog.began();
    platform.manual.advance_to(500);
    // Restarted at 50; no ping until 350, the end of its startup; the round at 400 misses again at 450.
    check(platform.restarts() == Restarts{"50 worker", "450 worker"}, "one restart per startup, not one per round");
}

void report_only_never_restarts_and_trusts_again_after_the_next_echo() {
    FakePlatform platform;
    ScriptedPingEchoWatchdog watchdog(platform, 100, 50, "report");
    Watched worker("worker");
    watchdog.watch(worker);
    watchdog.began();
    platform.manual.advance_to(160);
    check(watchdog.suspected().count(&worker) == 1, "suspected after a missed check");
    watchdog.answers_after["worker"] = 10;
    platform.manual.advance_to(260);
    check(watchdog.suspected().empty(), "trusted after the next echo");
    check(platform.restarts().empty(), "never restarted");
}

void several_watched_components_are_judged_independently() {
    FakePlatform platform;
    ScriptedPingEchoWatchdog watchdog(platform, 1000, 200);
    Watched answering("answering"), silent("silent");
    watchdog.watch(answering);
    watchdog.watch(silent);
    watchdog.answers_after["answering"] = 20;
    watchdog.began();
    platform.manual.advance_to(999);
    check(platform.restarts() == Restarts{"200 silent"}, "only the silent one is restarted");
    check(watchdog.suspected() == Suspected{&silent}, "only the silent one is suspected");
}

void a_heartbeat_watchdog_restarts_a_component_silent_for_longer_than_the_timeout() {
    FakePlatform platform;
    Watched worker("worker");
    WiredHeartbeatWatchdog watchdog(platform, {&worker}, 100, 250);
    watchdog.began();
    beats(platform, watchdog, worker, {0, 100, 200});
    platform.manual.advance_to(449);
    check(platform.restarts().empty(), "no restart before the timer runs out");
    platform.manual.advance_to(600);
    check(platform.restarts() == Restarts{"450 worker"}, "restarted when its timer ran out");
}

void a_heartbeat_watchdog_restarts_a_component_it_never_heard_from_after_its_timeout_and_its_startup_time() {
    FakePlatform platform;
    platform.startup_ms["worker"] = 300;
    Watched worker("worker");
    WiredHeartbeatWatchdog watchdog(platform, {&worker}, 100, 250);
    watchdog.began();
    platform.manual.advance_to(1000);
    // Its timer runs out at 250; after the restart it waits the startup time and the timeout: 250 + 300 + 250.
    check(platform.restarts() == Restarts{"250 worker", "800 worker"}, "restarted at 250 and, after its startup, at 800");
}

void a_heartbeat_watchdog_does_not_restart_a_component_while_its_heartbeats_arrive() {
    FakePlatform platform;
    Watched worker("worker");
    WiredHeartbeatWatchdog watchdog(platform, {&worker}, 100, 250);
    watchdog.began();
    std::vector<double> times;
    for (int step = 0; step <= 20; ++step) times.push_back(step * 100.0);
    beats(platform, watchdog, worker, times);
    platform.manual.advance_to(2000);
    check(platform.restarts().empty(), "no restart");
    check(watchdog.suspected().empty(), "nobody suspected");
}

void report_only_never_restarts_and_trusts_again_after_the_next_heartbeat() {
    FakePlatform platform;
    Watched worker("worker");
    WiredHeartbeatWatchdog watchdog(platform, {&worker}, 100, 250, "report");
    watchdog.began();
    beats(platform, watchdog, worker, {0, 600});
    platform.manual.advance_to(550);
    check(watchdog.suspected().count(&worker) == 1, "suspected after its timer ran out");
    platform.manual.advance_to(600);
    check(watchdog.suspected().empty(), "trusted after the next heartbeat");
    check(platform.restarts().empty(), "never restarted");
}

/** A watched component with a heartbeat output, whose sends the test counts. */
class Beating : public Component {
public:
    Beating() {
        heartbeat.add_sink([this](const Item&) { ++sent; });
    }
    ~Beating() override { stop(); }
    Output<Notice> heartbeat{this};
    std::atomic<int> sent = 0;
};

/** Counts the heartbeats offered to it, without carrying them. */
class CountingHeartbeat : public Heartbeat {
public:
    void offer(const Item&, const AnyOutput* = nullptr) override { ++offered; }
    std::atomic<int> offered = 0;
};

/** Connect the component's heartbeat output to a watchdog through the counting connector. */
void count_heartbeats(CountingHeartbeat& beat, HeartbeatWatchdog& watchdog, Beating& component) {
    beat.role("watchdog").attach(watchdog.take_in());
    beat.role("monitored").attach(component.heartbeat);
}

void a_heartbeat_routine_sends_at_once_and_every_interval_of_its_watchdog_until_it_stops() {
    FakePlatform platform;
    Beating component;
    component.platform = &platform;
    TestHeartbeatWatchdog watchdog(platform, 100, 200);
    CountingHeartbeat beat;
    count_heartbeats(beat, watchdog, component);
    std::vector<int> counts;
    component.began();
    component.send_heartbeats(component.heartbeat, [] { return Notice("beat"); });
    for (double time : {0.0, 99.0, 100.0, 250.0}) {
        platform.manual.advance_to(time);
        counts.push_back(beat.offered);
    }
    component.stopped();
    platform.manual.advance_to(1000);
    counts.push_back(beat.offered);
    check(counts == std::vector<int>{1, 1, 2, 3, 3}, "a heartbeat at 0, 100 and 200, and none after it stopped");
}

void a_heartbeat_output_attached_to_two_watchdogs_beats_at_the_interval_of_each() {
    FakePlatform platform;
    Beating component;
    component.platform = &platform;
    TestHeartbeatWatchdog fast_watchdog(platform, 100, 200), slow_watchdog(platform, 250, 500);
    CountingHeartbeat fast, slow;
    count_heartbeats(fast, fast_watchdog, component);
    count_heartbeats(slow, slow_watchdog, component);
    component.began();
    component.send_heartbeats(component.heartbeat, [] { return Notice("beat"); });
    platform.manual.advance_to(500);
    check(fast.offered == 6 && slow.offered == 3, "six heartbeats to the fast watchdog, three to the slow one");
}

void a_component_its_host_destroyed_leaves_no_clock_action_behind() {
    FakePlatform platform;
    TestHeartbeatWatchdog watchdog(platform, 100, 200);
    CountingHeartbeat beat;
    auto component = std::make_unique<Beating>();
    component->platform = &platform;
    count_heartbeats(beat, watchdog, *component);
    component->began();
    component->send_heartbeats(component->heartbeat, [] { return Notice("beat"); });
    // The host stops and destroys the component while the platform's clock still holds its next heartbeat.
    component->stop();
    component.reset();
    platform.manual.advance_to(1000);
    check(beat.offered == 1, "no heartbeat, and no access to the component, after it is gone");
}

void a_heartbeat_output_attached_to_no_watchdog_sends_nothing() {
    FakePlatform platform;
    Beating component;
    component.platform = &platform;
    component.began();
    component.send_heartbeats(component.heartbeat, [] { return Notice("beat"); });
    platform.manual.advance_to(1000);
    check(component.sent == 0, "no heartbeat");
}

/** A watched component whose ping handler answers with an echo. */
class Answering : public Component {
public:
    ~Answering() override { stop(); }
    Output<Notice> echo{this};
    void on_ping(const Notice&) { echo.send(Notice("echo")); }
};

/** Keeps every check it sends, so that a test can see which were echoed. */
class RecordingPingEchoWatchdog : public PingEchoWatchdog {
public:
    explicit RecordingPingEchoWatchdog(FakePlatform& fake)
        : PingEchoWatchdog({.ping = make_event<Notice>, .interval_ms = 1000, .timeout_ms = 200}) {
        platform = &fake;
    }
    ~RecordingPingEchoWatchdog() override { stop(); }
    Output<Notice> ping{this};

    void send_ping(const std::shared_ptr<Check>& check) override {
        {
            std::scoped_lock lock(mutex_);
            checks_.push_back(check);
        }
        PingEchoWatchdog::send_ping(check);
    }
    std::vector<std::shared_ptr<Check>> checks() {
        std::scoped_lock lock(mutex_);
        return checks_;
    }

private:
    std::mutex mutex_;
    std::vector<std::shared_ptr<Check>> checks_;
};

class RecordingHeartbeatWatchdog : public HeartbeatWatchdog {
public:
    explicit RecordingHeartbeatWatchdog(FakePlatform& fake) : HeartbeatWatchdog({.interval_ms = 100, .timeout_ms = 250}) {
        platform = &fake;
    }
    ~RecordingHeartbeatWatchdog() override { stop(); }

    void heard(Component& component) override {
        {
            std::scoped_lock lock(mutex_);
            heard_from_.push_back(&component);
        }
        HeartbeatWatchdog::heard(component);
    }
    std::vector<Component*> heard_from() {
        std::scoped_lock lock(mutex_);
        return heard_from_;
    }

private:
    std::mutex mutex_;
    std::vector<Component*> heard_from_;
};

void ping_echo_carries_a_ping_to_each_watched_component_and_its_echo_back_to_the_watchdog() {
    FakePlatform platform;
    RecordingPingEchoWatchdog watchdog(platform);
    Answering first, second;
    PingEcho watch;
    watch.role("watchdog").attach(watchdog.ping);
    watch.role("report").attach(watchdog.take_in());
    for (Answering* component : {&first, &second}) {
        watch.role("monitored").attach(port(*component, &Answering::on_ping));
        watch.role("answer").attach(component->echo);
    }
    watchdog.began();
    const auto checks = watchdog.checks();
    check(checks.size() == 2 && checks[0]->component == &first && checks[1]->component == &second, "each component pinged once");
    check(until([&] { return std::all_of(checks.begin(), checks.end(), [](const auto& each) { return each->echoed.load(); }); }),
          "each echo reaches the watchdog");
    platform.manual.advance_to(200);
    check(watchdog.suspected().empty(), "nobody suspected");
}

void heartbeat_carries_each_heartbeat_to_the_watchdog_from_its_sender() {
    FakePlatform platform;
    RecordingHeartbeatWatchdog watchdog(platform);
    Beating first, second;
    Heartbeat beat;
    beat.role("watchdog").attach(watchdog.take_in());
    for (Beating* component : {&first, &second}) beat.role("monitored").attach(component->heartbeat);
    watchdog.began();
    second.heartbeat.send(Notice("beat"));
    check(until([&] { return watchdog.heard_from().size() == 1; }), "the first heartbeat arrives");
    first.heartbeat.send(Notice("beat"));
    check(until([&] { return watchdog.heard_from().size() == 2; }), "the second heartbeat arrives");
    check(watchdog.heard_from() == std::vector<Component*>{&second, &first}, "each heard from its sender");
}

struct Test {
    const char* name;
    void (*run)();
};

const Test tests[] = {
    {"branches of different event types release one event of their join", branches_of_different_event_types_release_one_event_of_their_join},
    {"branches with no one join release an event of the role that delivers", branches_with_no_one_join_release_an_event_of_the_role_that_delivers},
    {"a handler that passes its item on sends it with its own event type", a_handler_that_passes_its_item_on_sends_it_with_its_own_event_type},
    {"a ping/echo watchdog restarts a component whose echo is missing at the timeout", a_ping_echo_watchdog_restarts_a_component_whose_echo_is_missing_at_the_timeout},
    {"a ping/echo watchdog does not restart a component that answers in time", a_ping_echo_watchdog_does_not_restart_a_component_that_answers_in_time},
    {"an echo that arrives exactly at the timeout is in time", an_echo_that_arrives_exactly_at_the_timeout_is_in_time},
    {"the grace period of the startup time prevents a restart loop", the_grace_period_of_the_startup_time_prevents_a_restart_loop},
    {"report only never restarts and trusts again after the next echo", report_only_never_restarts_and_trusts_again_after_the_next_echo},
    {"several watched components are judged independently", several_watched_components_are_judged_independently},
    {"a heartbeat watchdog restarts a component silent for longer than the timeout", a_heartbeat_watchdog_restarts_a_component_silent_for_longer_than_the_timeout},
    {"a heartbeat watchdog restarts a component it never heard from after its timeout and its startup time",
     a_heartbeat_watchdog_restarts_a_component_it_never_heard_from_after_its_timeout_and_its_startup_time},
    {"a component its host destroyed leaves no clock action behind", a_component_its_host_destroyed_leaves_no_clock_action_behind},
    {"a heartbeat output attached to two watchdogs beats at the interval of each",
     a_heartbeat_output_attached_to_two_watchdogs_beats_at_the_interval_of_each},
    {"a heartbeat watchdog does not restart a component while its heartbeats arrive", a_heartbeat_watchdog_does_not_restart_a_component_while_its_heartbeats_arrive},
    {"report only never restarts and trusts again after the next heartbeat", report_only_never_restarts_and_trusts_again_after_the_next_heartbeat},
    {"a heartbeat routine sends at once and every interval of its watchdog until it stops", a_heartbeat_routine_sends_at_once_and_every_interval_of_its_watchdog_until_it_stops},
    {"a heartbeat output attached to no watchdog sends nothing", a_heartbeat_output_attached_to_no_watchdog_sends_nothing},
    {"ping/echo carries a ping to each watched component and its echo back to the watchdog", ping_echo_carries_a_ping_to_each_watched_component_and_its_echo_back_to_the_watchdog},
    {"heartbeat carries each heartbeat to the watchdog from its sender", heartbeat_carries_each_heartbeat_to_the_watchdog_from_its_sender},
    {"a request reaches several callees at once", a_request_reaches_several_callees_at_once},
    {"an output without its owner cannot call", an_output_without_its_owner_cannot_call},
    {"the overflow setting drop means drop-newest and block means block",
     the_overflow_setting_drop_means_drop_newest_and_block_means_block},
    {"an item displaced while its forwarder looks at it is neither distributed nor released", a_buffer_hands_on_an_item_only_while_it_is_still_the_oldest},
    {"a polling queue asks again without being told of room", a_polling_queue_asks_again_without_being_told_of_room},
    {"a callee that replies after a round trip through a helper still answers its caller",
     a_callee_that_replies_after_a_round_trip_through_a_helper_still_answers_its_caller},
    {"three calls one after another through a helper are each answered",
     three_calls_one_after_another_through_a_helper_are_each_answered},
    {"a reply whose way passes through a pipe still answers each call",
     a_reply_whose_way_passes_through_a_pipe_still_answers_each_call},
    {"a callee that replies from a timer still answers its caller", a_callee_that_replies_from_a_timer_still_answers_its_caller},
    {"an unrelated item on the way through a pipe does not settle a pending call",
     an_unrelated_item_on_the_way_through_a_pipe_does_not_settle_a_pending_call},
    {"20,000 timer ticks keep the framework's threads bounded", twenty_thousand_timer_ticks_keep_the_framework_threads_bounded},
    {"20,000 dispatched items keep the framework's threads bounded",
     twenty_thousand_dispatched_items_keep_the_framework_threads_bounded},
    {"a handler that fails is reported, not lost",
     a_handler_that_throws_or_is_given_another_event_type_is_reported_not_lost},
    {"a full pipe blocks its writer until its reader takes an item",
     a_full_pipe_blocks_its_writer_until_its_reader_takes_an_item},
    {"an item waits for a reader that is not attached yet", an_item_waits_for_a_reader_that_is_not_attached_yet},
    {"a full queue that drops loses the item offered while full",
     a_full_queue_that_drops_loses_the_item_offered_while_full},
    {"each item goes to exactly one consumer and the consumers share the work",
     each_item_goes_to_exactly_one_consumer_and_the_consumers_share_the_work},
    {"an item binds only to a consumer that admits it", an_item_binds_only_to_a_consumer_that_admits_it},
    {"a consumer that cannot admit on arrival returns the item and the next ready one gets it",
     a_consumer_that_cannot_admit_on_arrival_returns_the_item_to_the_head},
    {"in a burst a busy slow consumer takes no second item while a fast one is free",
     in_a_burst_a_busy_slow_consumer_takes_no_second_item_while_a_fast_one_is_free},
    {"a full buffer that drops the oldest keeps the newest items",
     a_full_buffer_that_drops_the_oldest_keeps_the_newest_items},
    {"an item no subscriber matches settles at once and blocks none behind it",
     an_item_no_subscriber_matches_settles_at_once_and_blocks_none_behind_it},
    {"one-ready counts a receiver buffer with room as ready", one_ready_counts_a_receiver_buffer_with_room_as_ready},
    {"with every receiver buffer full the head waits in the shared buffer",
     with_every_receiver_buffer_full_the_head_waits_in_the_shared_buffer},
    {"a setting no element takes is ignored as the engine ignores it",
     a_setting_no_element_takes_is_ignored_as_the_engine_ignores_it},
    {"matching subscribers and subscribers without a match get a copy",
     matching_subscribers_and_subscribers_without_a_match_get_a_copy},
    {"every receiver gets a copy and a busy one loses only its own",
     every_receiver_gets_a_copy_and_a_busy_one_loses_only_its_own},
    {"the reply returns only to its caller, which waits for it",
     the_reply_returns_only_to_its_caller_which_waits_for_it},
    {"a call not answered in time raises", a_call_not_answered_in_time_raises},
    {"the timeout counts from the request, including its transfer",
     the_timeout_counts_from_the_request_including_its_transfer},
    {"an asynchronous caller continues and gets the reply later at its return port",
     an_asynchronous_caller_continues_and_gets_the_reply_later_at_its_return_port},
    {"one release per request once every branch arrived", one_release_per_request_once_every_branch_arrived},
    {"a set is complete when every branch arrived, not when enough items did",
     a_set_is_complete_when_every_branch_arrived_not_when_enough_items_did},
    {"a request id used again starts a set of its own with its own timeout",
     a_request_id_used_again_starts_a_set_of_its_own_with_its_own_timeout},
    {"a queued connection gives every receiver its copy and the sender continues",
     a_queued_connection_gives_every_receiver_its_copy_and_the_sender_continues},
    {"a dispatch hands each item to one receiver by its routing policy",
     a_dispatch_hands_each_item_to_one_receiver_by_its_routing_policy},
    {"a blocking call waits until the callee has handled the item",
     a_blocking_call_waits_until_the_callee_has_handled_the_item},
    {"a role class derives directly from the shared base", a_role_class_derives_directly_from_the_shared_base},
    {"a filter binds its outputs over a pipe or a queued line", a_filter_binds_its_outputs_over_a_pipe_or_a_queued_line},
    {"a filter refuses any other connector", a_filter_refuses_any_other_connector},
    {"a sink binds no output to a connector", a_sink_binds_no_output_to_a_connector},
    {"a callee that binds no output still replies to its call", a_callee_that_binds_no_output_still_replies_to_its_call},
    {"a main program calls only where it waits for the reply", a_main_program_calls_only_where_it_waits_for_the_reply},
    {"a plain component and an output without owner are not restricted",
     a_plain_component_and_an_output_without_owner_are_not_restricted},
    {"a weighted dispatch reads each weight from its binding", a_weighted_dispatch_reads_each_weight_from_its_binding},
};

}  // namespace

int main() {
    int failed_tests = 0;
    for (const Test& test : tests) {
        const int before = failed_checks;
        test.run();
        const bool passed = failed_checks == before;
        failed_tests += passed ? 0 : 1;
        std::printf("%s %s\n", passed ? "ok  " : "FAIL", test.name);
    }
    std::printf("%zu tests, %d failed\n", std::size(tests), failed_tests);
    return failed_tests ? 1 : 0;
}
