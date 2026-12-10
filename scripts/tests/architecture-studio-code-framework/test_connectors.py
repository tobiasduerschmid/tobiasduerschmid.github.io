"""Contract tests of the Python Studio framework.

Each connector class must keep the contract that docs/architecture-studio.md states under "Connector semantics":
the same contracts the engine's tests check for the simulator. Run with `npm run check:architecture-studio-code`.
"""
from __future__ import annotations

import asyncio
import sys
import unittest
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "js" / "architecture-studio" / "code-frameworks" / "python"))

from studio_framework import (  # noqa: E402
    AsyncCallReturn, BlockingCall, Broadcast, Buffer, CallReturn, CompetingQueue, Component, Connector,
    CorrelatedJoin, Deliver, Dispatch, Distribute, MessageQueue, Output, Pipe, PublishSubscribe, Queued, Reply, Role,
    RoundRobin, Transfer,
)


@dataclass
class Notice:
    text: str
    request_class: str | None = None
    request_id: int = 0


async def settle(seconds: float = 0.03) -> None:
    """Let every task that can run do so."""
    await asyncio.sleep(seconds)


async def until(condition, seconds: float = 5) -> None:
    """Wait until `condition()` holds, letting other tasks run in between."""
    async def check() -> None:
        while not condition():
            await asyncio.sleep(0)
    await asyncio.wait_for(check(), seconds)


class Sink(Component):
    """Records what it receives. `hold` keeps it busy with one item, so it cannot admit another, until `free`."""

    def __init__(self) -> None:
        super().__init__()
        self.received: list = []
        self._free = asyncio.Event()

    async def on_item(self, item) -> None:
        self.received.append(item)

    async def on_hold(self, _) -> None:
        await self._free.wait()

    def hold(self) -> None:
        self.admit(self.on_hold, None)

    def free(self) -> None:
        self._free.set()

    def texts(self) -> list[str]:
        return [item.text for item in self.received]


class Worker(Component):
    """Takes `work_s` seconds per item, and records what it took."""

    def __init__(self, work_s: float) -> None:
        super().__init__()
        self.work_s = work_s
        self.taken: list[str] = []

    async def on_item(self, item: Notice) -> None:
        self.taken.append(item.text)
        await asyncio.sleep(self.work_s)


class Caller(Component):
    def __init__(self) -> None:
        super().__init__()
        self.request: Output[Notice] = Output(self)
        self.replies: list[Notice] = []
        self.sent = False

    async def on_start(self, item: Notice) -> None:
        await self.request.send(item)
        self.sent = True

    async def on_reply(self, reply: Notice) -> None:
        self.replies.append(reply)


class Callee(Component):
    """Replies to each request once `go` is set, after `work_s` seconds; or never, when it does not answer."""

    def __init__(self, answers: bool = True, work_s: float = 0.01) -> None:
        super().__init__()
        self.reply: Output[Notice] = Output()
        self.answers = answers
        self.work_s = work_s
        self.go = asyncio.Event()
        self.go.set()

    async def on_request(self, request: Notice) -> None:
        await self.go.wait()
        if self.answers:
            await asyncio.sleep(self.work_s)
            await self.reply.send(Notice(f"re: {request.text}"))


class Relaying(Component):
    """A callee that hands each request to a helper and replies when the helper sends it back."""

    def __init__(self) -> None:
        super().__init__()
        self.reply: Output[Notice] = Output(self)
        self.forward: Output[Notice] = Output(self)
        self.backs = 0

    async def on_request(self, request: Notice) -> None:
        await self.forward.send(request)

    async def on_back(self, request: Notice) -> None:
        await self.reply.send(Notice(f"re: {request.text}"))
        self.backs += 1


class Echo(Component):
    """Sends back what it receives, except an item whose text is `ignored`."""

    def __init__(self, ignored: str | None = None) -> None:
        super().__init__()
        self.back: Output[Notice] = Output(self)
        self.ignored = ignored

    async def on_item(self, item: Notice) -> None:
        if item.text != self.ignored:
            await self.back.send(item)


class Later(Component):
    """A callee that sets a timer for each request and replies when it fires."""

    def __init__(self) -> None:
        super().__init__()
        self.reply: Output[Notice] = Output(self)

    async def on_request(self, request: Notice) -> None:
        self.after(5, self.on_later)

    async def on_later(self, _) -> None:
        await self.reply.send(Notice("re: later"))


def wired_call(call, callers, callee):
    for caller in callers:
        call.caller.attach(caller.request)
        call.return_.attach(caller.on_reply)
    call.callee.attach(callee.on_request)
    call.response.attach(callee.reply)


class PipeContract(unittest.IsolatedAsyncioTestCase):
    async def test_a_full_pipe_blocks_its_writer_until_its_reader_takes_an_item(self) -> None:
        pipe = Pipe(capacity=1)
        writer, reader = Output(), Sink()
        pipe.writer.attach(writer)
        pipe.reader.attach(reader.on_item)
        reader.hold()
        await writer.send(Notice("a"))
        second = asyncio.ensure_future(writer.send(Notice("b")))
        await settle()
        self.assertFalse(second.done(), "the pipe holds a until its reader takes it, so the writer of b waits")
        reader.free()
        await asyncio.wait_for(second, 5)
        await until(lambda: len(reader.received) == 2)
        self.assertEqual(reader.texts(), ["a", "b"])


    async def test_an_item_waits_for_a_reader_that_is_not_attached_yet(self) -> None:
        pipe = Pipe()
        writer, reader = Output(), Sink()
        pipe.writer.attach(writer)
        await writer.send(Notice("early"))
        await settle()
        self.assertEqual(pipe._shared.held, 1, "the pipe holds the item while it has no reader")
        pipe.reader.attach(reader.on_item)
        await until(lambda: reader.received)
        self.assertEqual(reader.texts(), ["early"])


class MessageQueueContract(unittest.IsolatedAsyncioTestCase):
    async def test_a_full_queue_that_drops_loses_the_item_offered_while_full(self) -> None:
        queue = MessageQueue(capacity=1)
        producer, consumer = Output(), Sink()
        queue.producer.attach(producer)
        queue.consumer.attach(consumer.on_item)
        consumer.hold()
        await producer.send(Notice("kept"))
        await asyncio.wait_for(producer.send(Notice("dropped")), 5)
        consumer.free()
        await until(lambda: consumer.received)
        await settle()
        self.assertEqual(consumer.texts(), ["kept"])

    async def test_a_polling_queue_asks_again_without_being_told_of_room(self) -> None:
        queue = MessageQueue()  # Deliver polls every millisecond
        producer, consumer = Output(), Sink()
        queue.producer.attach(producer)
        queue.consumer.attach(consumer.on_item)
        consumer.hold()
        await producer.send(Notice("job"))
        await settle(0.02)
        self.assertEqual(consumer.admitted, 1, "a busy consumer admits nothing")
        consumer.waiting_places = 1  # room appears, and nothing signals it
        await until(lambda: consumer.admitted == 2)


class CompetingQueueContract(unittest.IsolatedAsyncioTestCase):
    async def test_each_item_goes_to_exactly_one_consumer_and_the_consumers_share_the_work(self) -> None:
        queue = CompetingQueue(capacity=8)
        producer, consumers = Output(), [Sink(), Sink(), Sink()]
        queue.producer.attach(producer)
        for consumer in consumers:
            queue.consumer.attach(consumer.on_item)
        for index in range(6):
            await producer.send(Notice(str(index)))
        await until(lambda: sum(len(consumer.received) for consumer in consumers) == 6)
        await settle()
        received = sorted(text for consumer in consumers for text in consumer.texts())
        self.assertEqual(received, [str(index) for index in range(6)])
        self.assertTrue(all(consumer.received for consumer in consumers))

    async def test_an_item_binds_only_to_a_consumer_that_admits_it(self) -> None:
        queue = CompetingQueue()
        producer, first, second = Output(), Sink(), Sink()
        queue.producer.attach(producer)
        queue.consumer.attach(first.on_item)
        queue.consumer.attach(second.on_item)
        first.hold()
        second.hold()
        await producer.send(Notice("job"))
        await settle()
        second.free()
        await until(lambda: second.received)
        self.assertEqual(second.texts(), ["job"], "the first consumer to have room takes the item")
        self.assertEqual(first.texts(), [])

    async def test_in_a_burst_a_busy_slow_consumer_takes_no_second_item_while_a_fast_one_is_free(self) -> None:
        queue = CompetingQueue()
        producer, slow, fast = Output(), Worker(0.3), Worker(0.005)
        queue.producer.attach(producer)
        queue.consumer.attach(slow.on_item)
        queue.consumer.attach(fast.on_item)
        for text in "abcd":
            await producer.send(Notice(text))
        await until(lambda: len(slow.taken) + len(fast.taken) == 4)
        self.assertEqual(slow.taken, ["a"], "an item binds only when its consumer admits it")
        self.assertEqual(fast.taken, ["b", "c", "d"])

    async def test_a_consumer_that_cannot_admit_on_arrival_returns_the_item_and_the_next_ready_one_gets_it(self) -> None:
        queue = CompetingQueue(delay_ms=20)
        producer, first, second = Output(), Sink(), Sink()
        queue.producer.attach(producer)
        queue.consumer.attach(first.on_item)
        queue.consumer.attach(second.on_item)
        await producer.send(Notice("job"))
        await asyncio.sleep(0.005)
        first.hold()  # the first consumer was chosen, and is busy by the time the item arrives
        await until(lambda: second.received, 1)
        self.assertEqual(second.texts(), ["job"])
        self.assertEqual(first.texts(), [])


class BufferContract(unittest.IsolatedAsyncioTestCase):
    async def test_a_full_buffer_that_drops_the_oldest_keeps_the_newest_items(self) -> None:
        latest = Connector(Buffer("shared", capacity=2, when_full="drop-oldest"), Distribute("one-ready"),
                           Transfer(), Deliver("poll", retry_ms=1))
        writer, reader = Output(), Sink()
        Role(latest, "input").attach(writer)
        Role(latest, "output").attach(reader.on_item)
        reader.hold()
        for text in "abc":
            await writer.send(Notice(text))
            await settle(0.005)
        reader.free()
        await until(lambda: len(reader.received) == 2)
        await settle()
        self.assertEqual(reader.texts(), ["b", "c"])

    async def test_an_item_no_subscriber_matches_settles_at_once_and_blocks_none_behind_it(self) -> None:
        channel = Connector(Buffer("shared", capacity=4), Distribute("matching"),
                            Buffer("receiver", capacity=2), Transfer(), Deliver("wait"))
        publisher, urgent = Output(), Sink()
        Role(channel, "input").attach(publisher)
        Role(channel, "output").attach(urgent.on_item, match="urgent")
        await publisher.send(Notice("routine", request_class="daily"))
        await publisher.send(Notice("fire", request_class="urgent"))
        await until(lambda: urgent.received)
        self.assertEqual(urgent.texts(), ["fire"])
        self.assertEqual(channel._shared.held, 0, "the unmatched item left the shared buffer")

    async def test_one_ready_counts_a_receiver_buffer_with_room_as_ready(self) -> None:
        lanes = Connector(Buffer("shared", capacity=4), Distribute("one-ready"),
                          Buffer("receiver", capacity=2), Transfer(), Deliver("wait"))
        writer, first, second = Output(), Sink(), Sink()
        Role(lanes, "input").attach(writer)
        for reader in (first, second):
            Role(lanes, "output").attach(reader.on_item)
            reader.hold()
        await writer.send(Notice("job"))
        await settle()
        self.assertEqual(lanes._shared.held, 0, "a receiver buffer with room took the item")
        first.free()
        second.free()
        await until(lambda: first.received or second.received)
        await settle()
        self.assertEqual(first.texts() + second.texts(), ["job"])

    async def test_with_every_receiver_buffer_full_the_head_waits_in_the_shared_buffer(self) -> None:
        lanes = Connector(Buffer("shared", capacity=4), Distribute("one-ready"),
                          Buffer("receiver", capacity=1), Transfer(), Deliver("wait"))
        writer, reader = Output(), Sink()
        Role(lanes, "input").attach(writer)
        Role(lanes, "output").attach(reader.on_item)
        reader.hold()
        await writer.send(Notice("a"))
        await writer.send(Notice("b"))
        await settle()
        self.assertEqual(lanes._shared.held, 1, "b waits for room in the receiver buffer")
        reader.free()
        await until(lambda: len(reader.received) == 2)
        self.assertEqual(reader.texts(), ["a", "b"])


class SettingsContract(unittest.IsolatedAsyncioTestCase):
    async def test_a_setting_no_element_takes_is_ignored_as_the_engine_ignores_it(self) -> None:
        channel = PublishSubscribe(capacity=3, timeout_ms=5)
        broadcast = Broadcast(retry_ms=5)
        self.assertIsNone(channel._shared)
        self.assertIsNone(broadcast._deliver.retry_ms)
        pipe = Pipe(timeout_ms=5, capacity=2)
        self.assertEqual(pipe._shared.capacity, 2)


class PublishSubscribeContract(unittest.IsolatedAsyncioTestCase):
    async def test_matching_subscribers_and_subscribers_without_a_match_get_a_copy(self) -> None:
        channel = PublishSubscribe()
        publisher = Output()
        urgent, daily, everything = Sink(), Sink(), Sink()
        channel.publisher.attach(publisher)
        channel.subscriber.attach(urgent.on_item, match="urgent")
        channel.subscriber.attach(daily.on_item, match="daily")
        channel.subscriber.attach(everything.on_item)
        await publisher.send(Notice("fire", request_class="urgent"))
        await until(lambda: urgent.received and everything.received)
        await settle()
        self.assertEqual(urgent.texts(), ["fire"])
        self.assertEqual(daily.texts(), [])
        self.assertEqual(everything.texts(), ["fire"])


class BroadcastContract(unittest.IsolatedAsyncioTestCase):
    async def test_every_receiver_gets_a_copy_and_a_busy_one_loses_only_its_own(self) -> None:
        channel = Broadcast(delay_ms=1)
        sender, busy, receivers = Output(), Sink(), [Sink(), Sink()]
        channel.sender.attach(sender)
        for receiver in [busy, *receivers]:
            channel.receiver.attach(receiver.on_item)
        busy.hold()
        await sender.send(Notice("news"))
        await until(lambda: all(receiver.received for receiver in receivers))
        self.assertEqual([receiver.texts() for receiver in receivers], [["news"], ["news"]])
        self.assertEqual(busy.texts(), [])


class CallReturnContract(unittest.IsolatedAsyncioTestCase):
    async def test_the_reply_returns_only_to_its_caller_which_waits_for_it(self) -> None:
        call = CallReturn(timeout_ms=500)
        first, second, callee = Caller(), Caller(), Callee()
        wired_call(call, [first, second], callee)
        await first.admit(first.on_start, Notice("ping"))
        await until(lambda: first.replies)
        await settle()
        self.assertEqual([reply.text for reply in first.replies], ["re: ping"])
        self.assertEqual(second.replies, [])

    async def test_a_call_not_answered_in_time_raises(self) -> None:
        call = CallReturn(timeout_ms=20)
        caller, silent = Caller(), Callee(answers=False)
        wired_call(call, [caller], silent)
        with self.assertRaises(TimeoutError):
            await caller.request.send(Notice("ping"))

    async def test_the_timeout_counts_from_the_request_including_its_transfer(self) -> None:
        call = CallReturn(timeout_ms=30, delay_ms=25)
        caller, callee = Caller(), Callee(work_s=0.015)
        wired_call(call, [caller], callee)
        with self.assertRaises(TimeoutError):
            await caller.request.send(Notice("ping"))

    async def test_an_asynchronous_caller_continues_and_gets_the_reply_later_at_its_return_port(self) -> None:
        call = AsyncCallReturn()
        caller, callee = Caller(), Callee()
        callee.go.clear()
        wired_call(call, [caller], callee)
        caller.admit(caller.on_start, Notice("ping"))
        await until(lambda: caller.sent)
        self.assertEqual(caller.replies, [])
        callee.go.set()
        await until(lambda: caller.replies)
        self.assertEqual([reply.text for reply in caller.replies], ["re: ping"])

    async def test_a_callee_that_replies_after_a_round_trip_through_a_helper_still_answers_its_caller(self) -> None:
        call = CallReturn(timeout_ms=1000)
        caller, callee, helper = Caller(), Relaying(), Echo()
        wired_call(call, [caller], callee)
        callee.forward.connect(Queued, helper.on_item)
        helper.back.connect(Queued, callee.on_back)
        await caller.admit(caller.on_start, Notice("ping"))
        await until(lambda: caller.replies)
        self.assertEqual([reply.text for reply in caller.replies], ["re: ping"])

    async def test_a_callee_that_replies_from_a_timer_still_answers_its_caller(self) -> None:
        call = CallReturn(timeout_ms=1000)
        caller, callee = Caller(), Later()
        wired_call(call, [caller], callee)
        await caller.admit(caller.on_start, Notice("ping"))
        await until(lambda: caller.replies)
        self.assertEqual([reply.text for reply in caller.replies], ["re: later"])

    async def test_three_calls_one_after_another_through_a_helper_are_each_answered(self) -> None:
        call = CallReturn(timeout_ms=1000)
        caller, callee, helper = Caller(), Relaying(), Echo()
        wired_call(call, [caller], callee)
        callee.forward.connect(Queued, helper.on_item)
        helper.back.connect(Queued, callee.on_back)
        for text in ["ping0", "ping1", "ping2"]:
            await caller.admit(caller.on_start, Notice(text))
        await until(lambda: len(caller.replies) == 3)
        self.assertEqual([reply.text for reply in caller.replies], ["re: ping0", "re: ping1", "re: ping2"])

    async def test_a_request_reaches_several_callees_at_once(self) -> None:
        call = Connector(Distribute("all"), Transfer(150), Deliver("reject"), Reply(1000, caller_waits=False))
        asker, first, second = Output(Sink()), Sink(), Sink()
        Role(call, "input").attach(asker)
        for callee in (first, second):
            Role(call, "output").attach(callee.on_item)
        sent = asyncio.get_running_loop().time()
        await asker.send(Notice("ask"))
        continued = asyncio.get_running_loop().time() - sent
        await until(lambda: first.received and second.received)
        self.assertLess(continued, 0.25, "the two transfers of 150 ms overlap, so the caller continues after one of them")

    async def test_an_output_without_its_owner_cannot_call(self) -> None:
        Output().connect(BlockingCall, Sink().on_item)  # a blocking call settles at the sender, and needs no owner
        with self.assertRaisesRegex(TypeError, r"Output\(self\)"):
            CallReturn().caller.attach(Output())

    async def test_a_reply_whose_way_passes_through_a_pipe_still_answers_each_call(self) -> None:
        call, pipe = CallReturn(timeout_ms=1000), Pipe()
        caller, callee, helper = Caller(), Relaying(), Echo()
        wired_call(call, [caller], callee)
        pipe.writer.attach(callee.forward)
        pipe.reader.attach(helper.on_item)
        helper.back.connect(Queued, callee.on_back)
        for text in ["ping0", "ping1", "ping2"]:
            await caller.admit(caller.on_start, Notice(text))
        await until(lambda: len(caller.replies) == 3)
        self.assertEqual([reply.text for reply in caller.replies], ["re: ping0", "re: ping1", "re: ping2"])

    async def test_an_unrelated_item_on_the_way_through_a_pipe_does_not_settle_a_pending_call(self) -> None:
        call, pipe = AsyncCallReturn(timeout_ms=2000), Pipe()
        caller, callee, helper = Caller(), Relaying(), Echo(ignored="ping")  # the call stays pending
        wired_call(call, [caller], callee)
        pipe.writer.attach(callee.forward)
        pipe.reader.attach(helper.on_item)
        helper.back.connect(Queued, callee.on_back)
        caller.admit(caller.on_start, Notice("ping"))
        await until(lambda: caller.sent)
        await callee.forward.send(Notice("noise"))  # part of no call, on the way the request took
        await until(lambda: callee.backs == 1)
        await settle(0.1)
        self.assertEqual(caller.replies, [], "the callee's reply to the noise settles no call")


class CorrelatedJoinContract(unittest.IsolatedAsyncioTestCase):
    async def test_one_release_per_request_once_every_branch_arrived(self) -> None:
        join = CorrelatedJoin(timeout_ms=50)
        left, right, receiver = Output(), Output(), Sink()
        join.branch.attach(left)
        join.branch.attach(right)
        join.complete.attach(receiver.on_item)
        await left.send(Notice("left", request_id=1))
        await settle()
        self.assertEqual(receiver.received, [])
        await right.send(Notice("right", request_id=1))
        await until(lambda: receiver.received)
        # The document gives the complete role the branches' event type: the join releases one item of it, the one
        # that completed the set.
        self.assertEqual(receiver.texts(), ["right"])

        await left.send(Notice("late", request_id=2))
        await asyncio.sleep(0.08)
        await right.send(Notice("late", request_id=2))
        await settle()
        self.assertEqual(len(receiver.received), 1, "a set still incomplete at the timeout is dropped")

    async def test_branches_of_different_event_types_release_one_event_of_their_join(self) -> None:
        @dataclass(eq=False)
        class Reply:
            request_id: int = 0
            request_class: str | None = None

        class Stored(Reply):
            pass

        class Failed(Reply):
            pass

        class TimedOut(Failed):
            pass

        join = CorrelatedJoin(timeout_ms=200)
        left, right, receiver = Output(), Output(), Sink()
        join.branch.attach(left)
        join.branch.attach(right)
        join.complete.attach(receiver.on_item)
        await left.send(Stored(3, "photo"))
        await right.send(TimedOut(3, "photo"))
        await until(lambda: receiver.received)
        released = receiver.received[0]
        self.assertIs(type(released), Reply, "Stored and TimedOut are both Replies, and nothing more specific")
        self.assertEqual((released.request_id, released.request_class), (3, "photo"))

        await left.send(Failed(4))
        await right.send(TimedOut(4))
        await until(lambda: len(receiver.received) == 2)
        self.assertIs(type(receiver.received[1]), Failed, "a TimedOut is a Failed, so the join is Failed")

    async def test_branches_with_no_one_join_release_an_event_of_the_role_that_delivers(self) -> None:
        @dataclass(eq=False)
        class Large:
            request_id: int = 0
            request_class: str | None = None

        class Failed(Large):
            pass

        class LargeFailure(Failed):
            pass

        class LargeAlarm(Failed):
            pass

        class Odd(LargeFailure, LargeAlarm):
            pass

        class Even(LargeFailure, LargeAlarm):
            pass

        # Odd and Even are both a LargeFailure and a LargeAlarm, neither of which is the other: no one join.
        join = CorrelatedJoin(timeout_ms=200)
        left, right, receiver = Output(), Output(), Sink()
        join.branch.attach(left)
        join.branch.attach(right)
        join.complete.attach(receiver.on_item, event=Failed)
        await left.send(Odd(5, "photo"))
        await right.send(Even(5, "photo"))
        await until(lambda: receiver.received)
        released = receiver.received[0]
        self.assertIs(type(released), Failed, "the complete role carries Failed")
        self.assertEqual((released.request_id, released.request_class), (5, "photo"))

    async def test_a_set_is_complete_when_every_branch_arrived_not_when_enough_items_did(self) -> None:
        join = CorrelatedJoin(timeout_ms=200)
        left, right, receiver = Output(), Output(), Sink()
        join.branch.attach(left)
        join.branch.attach(right)
        join.complete.attach(receiver.on_item)
        await left.send(Notice("left", request_id=7))
        await left.send(Notice("left again", request_id=7))
        await settle()
        self.assertEqual(receiver.received, [], "one branch twice is not every branch")

    async def test_an_item_without_a_request_id_is_refused_at_a_join(self) -> None:
        join = CorrelatedJoin()
        left = Output()
        join.branch.attach(left)
        with self.assertRaises(TypeError):
            await left.send(object())

    async def test_a_request_id_used_again_starts_a_set_of_its_own_with_its_own_timeout(self) -> None:
        join = CorrelatedJoin(timeout_ms=200)
        left, right, receiver = Output(), Output(), Sink()
        join.branch.attach(left)
        join.branch.attach(right)
        join.complete.attach(receiver.on_item)
        await left.send(Notice("first", request_id=1))
        await right.send(Notice("first", request_id=1))
        await asyncio.sleep(0.15)
        await left.send(Notice("second", request_id=1))
        await asyncio.sleep(0.1)  # the first set's timer has fired by now; the second set is still open
        await right.send(Notice("second", request_id=1))
        await until(lambda: len(receiver.received) == 2)


class FailureContract(unittest.IsolatedAsyncioTestCase):
    async def test_a_handler_that_fails_is_reported_not_lost(self) -> None:
        class Faulty(Component):
            async def on_item(self, _) -> None:
                raise RuntimeError("this handler fails")

        reported: list = []
        asyncio.get_running_loop().set_exception_handler(lambda _, context: reported.append(context["exception"]))
        faulty = Faulty()
        faulty.admit(faulty.on_item, Notice("x"))
        await until(lambda: reported)
        self.assertEqual([str(failure) for failure in reported], ["this handler fails"])


class LineContract(unittest.IsolatedAsyncioTestCase):
    async def test_a_line_is_only_one_of_the_three_line_modes(self) -> None:
        with self.assertRaisesRegex(TypeError, "Pipe is no line"):
            Output().connect(Pipe, Sink().on_item)


    async def test_a_queued_connection_gives_every_receiver_its_copy_and_the_sender_continues(self) -> None:
        output, first, second = Output(), Sink(), Sink()
        output.connect(Queued, first.on_item)
        output.connect(Queued, second.on_item, delay_ms=5)
        await output.send(Notice("copy"))
        self.assertEqual(second.texts(), [], "the sender continues before the delayed copy arrives")
        await until(lambda: first.received and second.received)
        self.assertEqual([first.texts(), second.texts()], [["copy"], ["copy"]])

    async def test_a_dispatch_hands_each_item_to_one_receiver_by_its_routing_policy(self) -> None:
        output, workers = Output(routing=RoundRobin()), [Sink(), Sink()]
        for worker in workers:
            worker.waiting_places = 4  # as a host running it with queue=4
            output.connect(Dispatch, worker.on_item)
        for index in range(4):
            await output.send(Notice(str(index)))
        await until(lambda: all(len(worker.received) == 2 for worker in workers))
        self.assertEqual([worker.texts() for worker in workers], [["0", "2"], ["1", "3"]])

    async def test_a_blocking_call_waits_until_the_callee_has_handled_the_item(self) -> None:
        output, callee = Output(), Sink()
        output.connect(BlockingCall, callee.on_hold)
        call = asyncio.ensure_future(output.send(Notice("work")))
        await settle()
        self.assertFalse(call.done())
        callee.free()
        await asyncio.wait_for(call, 5)


if __name__ == "__main__":
    unittest.main()
