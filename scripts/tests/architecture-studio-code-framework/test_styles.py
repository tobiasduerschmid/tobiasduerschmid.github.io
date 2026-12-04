"""Contract tests of the style role classes of the Python Studio framework.

A role class derives directly from the shared base `SendsOnlyOver` and lists its own connector classes. An output knows its owner, and the place where the wiring
binds it (`Output.connect`, a connector's `add_sender`) asks the owner whether it may send over that connector: only
over the connectors its style's allow-routes rules permit the role, and, where a route says so, only where the
caller waits for the reply. Replying to a call is always allowed. Run with `npm run check:architecture-studio-code`.
"""
from __future__ import annotations

import asyncio
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "js" / "architecture-studio" / "code-frameworks" / "python"))

from studio_framework import (  # noqa: E402
    AsyncCallReturn, BlockingCall, CallReturn, Callee, Component, Connector, Deliver, Dispatch, Filter, Main, Output,
    Pipe, PublishSubscribe, Queued, Sink, SendsOnlyOver, Transfer, WeightedRandom,
)


class Stage(Filter):
    def __init__(self) -> None:
        super().__init__()
        self.done: Output[str] = Output(self)

    async def on_take(self, item: str) -> None:
        await self.done.send(item)


class Archive(Sink):
    def __init__(self) -> None:
        super().__init__()
        self.written: Output[str] = Output(self)


class Lookup(Callee):
    def __init__(self) -> None:
        super().__init__()
        self.found: Output[str] = Output(self)


class Program(Main):
    def __init__(self) -> None:
        super().__init__()
        self.call: Output[str] = Output(self)


class Plain(Component):
    def __init__(self) -> None:
        super().__init__()
        self.out: Output[str] = Output(self)
        self.received: list[str] = []

    async def on_take(self, item: str) -> None:
        self.received.append(item)


class OwnPipe(Connector):
    """A connector class of a design: the Studio checks it by its elements, a role class refuses it."""

    def __init__(self) -> None:
        super().__init__(Transfer(), Deliver("reject"))


class RestrictionTest(unittest.TestCase):
    def test_a_role_class_derives_directly_from_the_shared_base(self) -> None:
        self.assertEqual(Filter.__bases__, (SendsOnlyOver,))
        self.assertEqual(Sink.__bases__, (SendsOnlyOver,))

    def test_a_filter_binds_its_outputs_over_a_pipe_or_a_queued_line(self) -> None:
        stage = Stage()
        Pipe().writer.attach(stage.done)
        stage.done.connect(Queued, Stage().on_take)
        self.assertEqual(len(stage.done.sinks), 2)

    def test_a_filter_refuses_any_other_connector(self) -> None:
        stage = Stage()
        with self.assertRaisesRegex(TypeError, "A Stage may not send over PublishSubscribe."):
            PublishSubscribe().publisher.attach(stage.done)
        with self.assertRaises(TypeError):
            stage.done.connect(Dispatch, Stage().on_take)
        with self.assertRaises(TypeError):
            OwnPipe().add_sender(stage.done)
        self.assertEqual(stage.done.sinks, [])

    def test_a_sink_binds_no_output_to_a_connector(self) -> None:
        archive = Archive()
        with self.assertRaises(TypeError):
            archive.written.connect(Queued, Plain().on_take)
        with self.assertRaises(TypeError):
            Pipe().writer.attach(archive.written)

    def test_a_callee_that_binds_no_output_still_replies_to_its_call(self) -> None:
        lookup = Lookup()
        CallReturn().response.attach(lookup.found)
        self.assertEqual(len(lookup.found.sinks), 1)
        with self.assertRaises(TypeError):
            CallReturn().caller.attach(lookup.found)

    def test_a_main_program_calls_only_where_it_waits_for_the_reply(self) -> None:
        program = Program()
        program.call.connect(BlockingCall, Plain().on_take)
        CallReturn().caller.attach(program.call)
        with self.assertRaises(TypeError):
            AsyncCallReturn().caller.attach(program.call)
        with self.assertRaises(TypeError):
            CallReturn(blocking=False).caller.attach(program.call)

    def test_a_plain_component_and_an_output_without_owner_are_not_restricted(self) -> None:
        plain = Plain()
        plain.out.connect(Dispatch, Plain().on_take)
        Output().connect(Dispatch, Plain().on_take)
        self.assertEqual(len(plain.out.sinks), 1)


class WeightTest(unittest.IsolatedAsyncioTestCase):
    async def test_a_weighted_dispatch_reads_each_weight_from_its_binding(self) -> None:
        sender, never, always = Output(routing=WeightedRandom()), Plain(), Plain()
        never.waiting_places = always.waiting_places = 100
        sender.connect(Dispatch, never.on_take, weight=0)
        sender.connect(Dispatch, always.on_take, weight=2)
        for index in range(20):
            await sender.send(str(index))
        await asyncio.sleep(0.02)
        self.assertEqual(len(always.received), 20)
        self.assertEqual(never.received, [])


if __name__ == "__main__":
    unittest.main()
