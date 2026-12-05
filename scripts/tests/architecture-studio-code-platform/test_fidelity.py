"""Tests that the platform runs a design as the Studio's simulator does, where a difference would show in the numbers
the Studio compares: the same seeded random streams; replies that cross the network back and resume their caller ahead
of the items waiting there; transfers that overlap in a connector's buffer; the network's time on a join's branches;
sends that take their place on a network lane in the order they are made; timers of an earlier serving period that
deliver nothing; routing policies that observe their receivers and hear feedback as the simulator's do; processor lanes
given to the job admitted first; and a workload's assertions. Run with `npm run check:architecture-studio-code`.
"""
from __future__ import annotations

import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "js" / "architecture-studio" / "code-frameworks" / "python"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from studio_framework import (  # noqa: E402
    AsyncCallReturn, BlockingCall, CallReturn, CapacityAware, Component, CorrelatedJoin, Dispatch, LeastOutstanding,
    Output, Pipe, Queued, UniformRandom,
)
from studio_platform import random_stream, run_experiment  # noqa: E402
from test_platform import Sender, Worker, design, workload  # noqa: E402


class Drawer(Component):
    """Draws once from its own stream for each item and keeps the draw."""

    def __init__(self) -> None:
        super().__init__()
        self.drawn: list[float] = []
        self.done: Output[object] = Output(self)

    async def on_receive(self, item: object) -> None:
        self.drawn.append(self.platform.random_for(self)())
        await self.done.send(item)


class RandomStreams(unittest.TestCase):
    """The platform draws from the simulator's streams (random-stream.ts): xoshiro128** seeded by MurmurHash3 of the
    seed, the run and the stream's identity, so that a run with the same seed draws the same numbers."""

    def test_a_stream_draws_the_simulators_numbers(self) -> None:
        # The first draws of randomStream(17, 0, "host:Line") and randomStream(5, 2, "a" * 40 + "é😀") in the engine.
        host = random_stream(17, 0, "host:Line")
        self.assertEqual([host(), host()], [0.6427714963210747, 0.41973789932671934])
        long = random_stream(5, 2, "a" * 40 + "é😀")
        self.assertEqual([long(), long()], [0.9813092049444094, 0.29114468686748296])

    def test_a_component_draws_from_its_instance_stream(self) -> None:
        drawers: list[Drawer] = []

        def build_system(platform) -> dict:
            drawers.append(platform.host("Server").run(Drawer()))
            return {"first": drawers[-1]}
        document = design([("first", "Drawer", "Server", 0)], {"Server": 1}, [workload("first.receive", "first.done")],
                          replications=2)
        run_experiment(build_system, document, components={"first": "first"},
                       ports={"first.receive": "on_receive", "first.done": "done"})
        self.assertEqual([each.drawn for each in drawers],
                         [[random_stream(17, run, "instance:first")()] for run in (0, 1)])

    def test_a_replica_draws_from_the_stream_it_was_given(self) -> None:
        drawers: list[Drawer] = []

        def build_system(platform) -> dict:
            drawers.append(platform.host("Server").run(Drawer()))
            return {"copy": drawers[-1]}
        document = design([("copy", "Drawer", "Server", 0)], {"Server": 1}, [workload("copy.receive", "copy.done")])
        document["instances"][0]["streamId"] = "replica/original/2"
        run_experiment(build_system, document, components={"copy": "copy"},
                       ports={"copy.receive": "on_receive", "copy.done": "done"})
        self.assertEqual(drawers[0].drawn, [random_stream(17, 0, "instance:replica/original/2")()])

    def test_poisson_arrivals_draw_from_the_workload_stream(self) -> None:
        drawers: list[Drawer] = []

        def build_system(platform) -> dict:
            drawers.append(platform.host("Server").run(Drawer()))
            return {"first": drawers[-1]}
        document = design([("first", "Drawer", "Server", 8)], {"Server": 1},
                          [workload("first.receive", "first.done", "poisson", intervalMs=100)], horizon_ms=300)
        results = run_experiment(build_system, document, components={"first": "first"},
                                 ports={"first.receive": "on_receive", "first.done": "done"})
        gaps = random_stream(17, 0, "workload:first")
        arrivals, now = 0, 0.0
        while True:
            now += -math.log1p(-gaps()) * 100
            if now >= 300:
                break
            arrivals += 1
        self.assertEqual(results["workloads"]["first"]["completed"], arrivals)

    def test_a_random_routing_policy_draws_from_its_route_stream(self) -> None:
        class Spreader(Component):
            def __init__(self) -> None:
                super().__init__()
                self.out: Output[object] = Output(self, routing=UniformRandom())

            async def on_receive(self, item: object) -> None:
                await self.out.send(item)

        receivers: list[Drawer] = []

        def build_system(platform) -> dict:
            spreader = platform.host("Server").run(Spreader())
            receivers[:] = [platform.host("Server").run(Drawer()) for _ in range(4)]
            for receiver in receivers:
                spreader.out.connect(Dispatch, receiver.on_receive)
            return {"spreader": spreader, **{f"r{index}": each for index, each in enumerate(receivers)}}
        document = design([("spreader", "Spreader", "Server", 8)] + [(f"r{index}", "Drawer", "Server", 8)
                                                                    for index in range(4)], {"Server": 4},
                          [workload("spreader.receive", "r0.done", "periodic", intervalMs=10)], horizon_ms=100,
                          types=[{"id": "Spreader", "inputs": [], "outputs": [{"id": "out", "event": "Item"}]}])
        run_experiment(build_system, document, components={id: id for id in ["spreader", "r0", "r1", "r2", "r3"]},
                       ports={"spreader.receive": "on_receive", "r0.done": "done"})
        draw = random_stream(17, 0, "route:spreader.out")
        chosen = [int(draw() * 4) for _ in range(10)]
        self.assertEqual([len(each.drawn) for each in receivers], [chosen.count(index) for index in range(4)])


def typed(*types: tuple[str, list[str], list[str]], event: str = "Frame") -> list[dict]:
    """Type documents: (id, inputs, outputs), every port carrying `event`."""
    return [{"id": id, "inputs": [{"id": port, "event": event} for port in inputs],
             "outputs": [{"id": port, "event": event} for port in outputs]} for id, inputs, outputs in types]


def link(latency_ms: float, bandwidth_mbps: float | None = None, start: str = "A", end: str = "B") -> dict:
    return {"id": f"{start}-{end}", "from": start, "to": end, "latencyMs": latency_ms, "bandwidthMbps": bandwidth_mbps,
            "bidirectional": True}


class Caller(Component):
    """Calls on `ask` for each item it is offered; the reply arrives at `on_reply`, which sends on `done`."""

    def __init__(self, ms: float = 0) -> None:
        super().__init__()
        self.ms = ms
        self.ask: Output[object] = Output(self)
        self.done: Output[object] = Output(self)

    async def on_offer(self, item: object) -> None:
        await self.work(self.ms)
        await self.ask.send(item)

    async def on_reply(self, item: object) -> None:
        await self.done.send(item)


def calling(connector: type, callee_ms: float, caller_host: str = "A", callee_host: str = "B",
            caller_class: type[Caller] = Caller, **more: object):
    """A Caller calling a Worker over `connector`, and the wiring that builds it."""
    def build_system(platform) -> dict:
        caller = platform.host(caller_host).run(caller_class(), queue=8)
        callee = platform.host(callee_host).run(Worker(callee_ms), queue=8)
        call = connector()
        call.caller.attach(caller.ask)
        call.callee.attach(callee.on_receive)
        call.response.attach(callee.done)
        call.return_.attach(caller.on_reply)
        return {"caller": caller, "callee": callee}
    document = design([("caller", "Caller", caller_host, 8), ("callee", "Worker", callee_host, 8)], {"A": 1, "B": 1},
                      [workload("caller.offer", "caller.done", **more)],
                      types=typed(("Caller", ["offer", "reply"], ["ask", "done"]), ("Worker", ["receive"], ["done"])),
                      eventSizes={"Frame": 125}, networkLinks=[link(1, 1)])
    names = {"components": {"caller": "caller", "callee": "callee"},
             "ports": {"caller.offer": "on_offer", "caller.done": "done"}}
    return build_system, document, names


class Replies(unittest.TestCase):
    """A reply returns to its caller over the network, as the request went, and resumes the caller before the
    arrivals waiting at it."""

    def test_a_reply_crosses_the_network_back_to_its_caller(self) -> None:
        # 125 bytes over 1 Mbps take 1 ms, and the link 1 ms more, each way; the callee works 3 ms.
        for connector in (CallReturn, AsyncCallReturn):
            with self.subTest(connector=connector.__name__):
                build_system, document, names = calling(connector, 3)
                results = run_experiment(build_system, document, **names)
                self.assertEqual(results["workloads"]["caller"]["meanLatencyMs"], 2 + 3 + 2)

    def test_a_callee_that_calls_on_answers_its_own_caller(self) -> None:
        # The front calls the middle, which calls the back (3 ms) before it replies: each reply answers its own call.
        def build_system(platform) -> dict:
            front, middle = platform.host("A").run(Caller(), queue=8), platform.host("A").run(Caller(), queue=8)
            back = platform.host("A").run(Worker(3), queue=8)
            for caller, callee, receive, response in ((front, middle, middle.on_offer, middle.done),
                                                       (middle, back, back.on_receive, back.done)):
                call = CallReturn()
                call.caller.attach(caller.ask)
                call.callee.attach(receive)
                call.response.attach(response)
                call.return_.attach(caller.on_reply)
            return {"front": front, "middle": middle, "back": back}
        document = design([("front", "Caller", "A", 8), ("middle", "Caller", "A", 8), ("back", "Worker", "A", 8)],
                          {"A": 1}, [workload("front.offer", "front.done")],
                          types=typed(("Caller", ["offer", "reply"], ["ask", "done"]), ("Worker", ["receive"], ["done"])))
        results = run_experiment(build_system, document,
                                 components={"front": "front", "middle": "middle", "back": "back"},
                                 ports={"front.offer": "on_offer", "front.done": "done"})
        self.assertEqual((results["workloads"]["front"]["completed"], results["workloads"]["front"]["meanLatencyMs"]),
                         (1, 3))

    def test_a_caller_that_does_not_wait_goes_on_at_once(self) -> None:
        # The request takes 2 ms to cross to the callee; a caller that does not wait sends on `done` right away.
        class GoingOn(Caller):
            async def on_offer(self, item: object) -> None:
                await self.ask.send(item)
                await self.done.send(item)

            async def on_reply(self, item: object) -> None:
                pass

        build_system, document, names = calling(AsyncCallReturn, 3, caller_class=GoingOn)
        results = run_experiment(build_system, document, **names)
        self.assertEqual(results["workloads"]["caller"]["meanLatencyMs"], 0)

    def test_a_blocking_line_call_settles_over_the_network(self) -> None:
        # The call crosses a 5 ms link, the callee works 10 ms, and its settlement crosses back before the caller
        # goes on to send on `done`.
        class LineCaller(Caller):
            async def on_offer(self, item: object) -> None:
                await self.ask.send(item)
                await self.done.send(item)

        def build_system(platform) -> dict:
            caller = platform.host("A").run(LineCaller(), queue=8)
            callee = platform.host("B").run(Worker(10), queue=8)
            caller.ask.connect(BlockingCall, callee.on_receive)
            return {"caller": caller, "callee": callee}
        document = design([("caller", "Caller", "A", 8), ("callee", "Worker", "B", 8)], {"A": 1, "B": 1},
                          [workload("caller.offer", "caller.done")],
                          types=typed(("Caller", ["offer", "reply"], ["ask", "done"]), ("Worker", ["receive"], ["done"])),
                          networkLinks=[link(5)])
        results = run_experiment(build_system, document, components={"caller": "caller", "callee": "callee"},
                                 ports={"caller.offer": "on_offer", "caller.done": "done"})
        self.assertEqual(results["workloads"]["caller"]["meanLatencyMs"], 5 + 10 + 5)

    def test_a_reply_resumes_its_caller_before_the_arrivals_waiting_there(self) -> None:
        # Arrivals at 0 and 1 ms, both on host A; each call takes 20 ms at the callee. The first request's reply goes
        # ahead of the second arrival, which waits while the first one's caller is held in its call.
        build_system, document, names = calling(CallReturn, 20, callee_host="A", schedule="periodic", intervalMs=1,
                                                untilMs=2)
        document["networkLinks"] = []
        latencies = []
        original = Caller.on_reply

        async def on_reply(self, item: object) -> None:
            latencies.append(self.platform.clock.now())
            await original(self, item)
        Caller.on_reply = on_reply
        try:
            run_experiment(build_system, document, **names)
        finally:
            Caller.on_reply = original
        self.assertEqual(latencies, [20, 40])


class Timers(unittest.TestCase):
    def test_a_timer_set_before_a_restart_does_not_fire(self) -> None:
        # The timer is set at 0 ms for 100 ms; the component is restarted at 10 ms and serves again at once. As in the
        # simulator, the timer belonged to its earlier serving period and delivers nothing.
        ticks: list[float] = []

        class Ticking(Worker):
            async def on_receive(self, item: object) -> None:
                self.after(100, self.on_tick)
                self.platform.clock.after(10, lambda: self.platform.restart(self))

            async def on_tick(self, _: object) -> None:
                ticks.append(self.platform.clock.now())

        def build_system(platform) -> dict:
            return {"worker": platform.host("A").run(Ticking(0))}
        document = design([("worker", "Worker", "A", 8)], {"A": 1}, [workload("worker.receive", "worker.done")])
        run_experiment(build_system, document, components={"worker": "worker"},
                       ports={"worker.receive": "on_receive", "worker.done": "done"})
        self.assertEqual(ticks, [])


class Joins(unittest.TestCase):
    def test_each_branch_crosses_the_network_to_the_join(self) -> None:
        # One branch leaves A for the joiner on B over a 3 ms link; the other goes from A to C over 5 ms first, then
        # from C to B over 7 ms: the set completes at 12 ms.
        def build_system(platform) -> dict:
            fork = platform.host("A").run(Forker(), queue=8)
            other = platform.host("C").run(Worker(0), queue=8)
            joiner = platform.host("B").run(Worker(0), queue=8)
            fork.near.connect(Queued, other.on_receive)
            join = CorrelatedJoin()
            join.branch.attach(fork.far)
            join.branch.attach(other.done)
            join.complete.attach(joiner.on_receive)
            return {"fork": fork, "other": other, "joiner": joiner}
        document = design([("fork", "Forker", "A", 8), ("other", "Worker", "C", 8), ("joiner", "Worker", "B", 8)],
                          {"A": 1, "B": 1, "C": 1}, [workload("fork.receive", "joiner.done")],
                          types=typed(("Forker", ["receive"], ["near", "far"]), ("Worker", ["receive"], ["done"])),
                          networkLinks=[link(3), link(7, start="C", end="B"), link(5, start="A", end="C")])
        results = run_experiment(build_system, document,
                                 components={"fork": "fork", "other": "other", "joiner": "joiner"},
                                 ports={"fork.receive": "on_receive", "joiner.done": "done"})
        self.assertEqual(results["workloads"]["fork"]["meanLatencyMs"], 5 + 7)


class Forker(Component):
    def __init__(self) -> None:
        super().__init__()
        self.near: Output[object] = Output(self)
        self.far: Output[object] = Output(self)

    async def on_receive(self, item: object) -> None:
        await self.near.send(item)
        await self.far.send(item)


class Buffers(unittest.TestCase):
    def test_items_in_a_pipe_travel_at_once(self) -> None:
        # Items enter the pipe at 0, 1 and 2 ms; each takes 2 ms to cross it, and none waits for the one before.
        def build_system(platform) -> dict:
            sender = platform.host("A").run(Sender(), queue=8)
            receiver = platform.host("A").run(Worker(0), queue=8)
            pipe = Pipe(delay_ms=2, capacity=2)
            pipe.writer.attach(sender.out)
            pipe.reader.attach(receiver.on_receive)
            return {"sender": sender, "receiver": receiver}
        document = design([("sender", "Sender", "A", 8), ("receiver", "Worker", "A", 8)], {"A": 4},
                          [workload("sender.receive", "receiver.done", "periodic", intervalMs=1, untilMs=3)],
                          types=typed(("Sender", ["receive"], ["out"]), ("Worker", ["receive"], ["done"])))
        results = run_experiment(build_system, document, components={"sender": "sender", "receiver": "receiver"},
                                 ports={"sender.receive": "on_receive", "receiver.done": "done"})
        self.assertEqual((results["workloads"]["sender"]["completed"], results["workloads"]["sender"]["meanLatencyMs"]),
                         (3, 2))


class Ordering(unittest.TestCase):
    def test_items_cross_a_shared_lane_in_the_order_they_were_sent(self) -> None:
        # A sends on `near` (queued), then on `far` (a blocking call); both cross the one link to B, where 1,000 bytes
        # take 1 ms each. As in the simulator, a send takes its place on the lane when it is made, so the item sent
        # first arrives first, at 1 ms.
        def build_system(platform) -> dict:
            fork = platform.host("A").run(Forker(), queue=8)
            first = platform.host("B").run(Worker(0), queue=8)
            second = platform.host("B").run(Worker(0), queue=8)
            fork.near.connect(Queued, first.on_receive)
            fork.far.connect(BlockingCall, second.on_receive)
            return {"fork": fork, "first": first, "second": second}
        document = design([("fork", "Forker", "A", 8), ("first", "Worker", "B", 8), ("second", "Worker", "B", 8)],
                          {"A": 1, "B": 2}, [workload("fork.receive", "first.done")],
                          types=typed(("Forker", ["receive"], ["near", "far"]), ("Worker", ["receive"], ["done"])),
                          eventSizes={"Frame": 1000}, networkLinks=[link(0, 8)])
        results = run_experiment(build_system, document,
                                 components={"fork": "fork", "first": "first", "second": "second"},
                                 ports={"fork.receive": "on_receive", "first.done": "done"})
        self.assertEqual(results["workloads"]["fork"]["meanLatencyMs"], 1)


class Routing(unittest.TestCase):
    """Routing policies choose as the simulator's do."""

    def test_capacity_routing_takes_the_least_load_of_those_with_room(self) -> None:
        # The simulator's load is the items a receiver handles and holds waiting, whatever its waiting places.
        roomy, small = Worker(0), Worker(0)
        roomy.admitted, roomy.waiting_places = 3, 8
        small.admitted, small.waiting_places = 2, 2
        self.assertEqual(CapacityAware().choose([roomy.on_receive, small.on_receive], None), small.on_receive)

    def test_a_dispatch_without_a_policy_decides_once_its_delay_has_passed(self) -> None:
        # `busy` works until 25 ms without waiting places; the item for the dispatch is sent at 1 ms over a delay of
        # 30 ms. Deciding at 31 ms, the capacity policy finds `busy` free again and, as the first, chooses it.
        class Spreader(Sender):
            pass

        def build_system(platform) -> dict:
            spreader = platform.host("A").run(Spreader(), queue=8)
            busy, other = platform.host("A").run(Worker(25)), platform.host("A").run(Worker(0))
            spreader.out.connect(Dispatch, busy.on_receive, delay_ms=30)
            spreader.out.connect(Dispatch, other.on_receive, delay_ms=30)
            return {"spreader": spreader, "busy": busy, "other": other}
        document = design([("spreader", "Sender", "A", 8), ("busy", "Worker", "A", 0), ("other", "Worker", "A", 0)],
                          {"A": 4}, [workload("busy.receive", "busy.done"),
                                     workload("spreader.receive", "busy.done", startMs=1)],
                          types=typed(("Sender", ["receive"], ["out"]), ("Worker", ["receive"], ["done"])))
        document["workloads"][1]["id"] = "spread"
        results = run_experiment(build_system, document,
                                 components={"spreader": "spreader", "busy": "busy", "other": "other"},
                                 ports={"busy.receive": "on_receive", "busy.done": "done",
                                        "spreader.receive": "on_receive"})
        self.assertEqual(results["workloads"]["spread"]["completed"], 1)

    def test_a_policy_hears_when_a_receiver_refused_an_item(self) -> None:
        # The receiver works 100 ms without waiting places and refuses the items sent at 1 and 2 ms; the policy hears
        # each refusal, so that at the end nothing is outstanding.
        policies: list[LeastOutstanding] = []

        class Spreader(Sender):
            def __init__(self) -> None:
                super().__init__()
                policies.append(LeastOutstanding())
                self.out = Output(self, routing=policies[-1])

        def build_system(platform) -> dict:
            spreader, worker = platform.host("A").run(Spreader(), queue=8), platform.host("A").run(Worker(100))
            spreader.out.connect(Dispatch, worker.on_receive)
            return {"spreader": spreader, "worker": worker}
        document = design([("spreader", "Sender", "A", 8), ("worker", "Worker", "A", 0)], {"A": 2},
                          [workload("spreader.receive", "worker.done", "periodic", intervalMs=1, untilMs=3)],
                          types=typed(("Sender", ["receive"], ["out"]), ("Worker", ["receive"], ["done"])),
                          experiment={"horizonMs": 200, "replications": 1, "seed": 17})
        run_experiment(build_system, document, components={"spreader": "spreader", "worker": "worker"},
                       ports={"spreader.receive": "on_receive", "worker.done": "done"})
        self.assertEqual(sum(policies[0].outstanding.values()), 0)


class Lanes(unittest.TestCase):
    def test_a_free_processor_lane_goes_to_the_job_admitted_first(self) -> None:
        # One slot on the host. `first` works 10 ms on each item; its items arrive at 0 and 1 ms. `second`'s item
        # arrives at 5 ms. When the lane frees at 10 ms, the simulator gives it to the job admitted first: `first`'s
        # second item, admitted at 1 ms, works from 10 to 20 ms, and `second` works from 20 ms.
        def build_system(platform) -> dict:
            return {"first": platform.host("A").run(Worker(10), queue=8),
                    "second": platform.host("A").run(Worker(10), queue=8)}
        document = design([("first", "Worker", "A", 8), ("second", "Worker", "A", 8)], {"A": 1},
                          [workload("first.receive", "first.done", "periodic", intervalMs=1, untilMs=2),
                           workload("second.receive", "second.done", startMs=5)],
                          types=typed(("Worker", ["receive"], ["done"])))
        results = run_experiment(build_system, document, components={"first": "first", "second": "second"},
                                 ports={"first.receive": "on_receive", "first.done": "done",
                                        "second.receive": "on_receive", "second.done": "done"})
        self.assertEqual(results["workloads"]["first"]["meanLatencyMs"], (10 + 19) / 2)
        self.assertEqual(results["workloads"]["second"]["meanLatencyMs"], 30 - 5)


class Assertions(unittest.TestCase):
    def test_a_request_counts_in_throughput_only_when_its_assertions_hold(self) -> None:
        # Each request must reach `done` exactly twice within 10 ms; a Worker sends on it once, so none succeeds. It
        # still completes, and its latency counts.
        def build_system(platform) -> dict:
            return {"worker": platform.host("A").run(Worker(1))}
        names = {"components": {"worker": "worker"}, "ports": {"worker.receive": "on_receive", "worker.done": "done"}}
        document = design([("worker", "Worker", "A", 8)], {"A": 1},
                          [workload("worker.receive", "worker.done", "periodic", intervalMs=100)])
        document["workloads"][0]["assertions"] = [{"output": "worker.done", "count": 2, "withinMs": 10}]
        failing = run_experiment(build_system, document, **names)["workloads"]["worker"]
        self.assertEqual((failing["completed"], failing["throughputPerSecond"], failing["meanLatencyMs"]), (10, 0, 1))
        document["workloads"][0]["assertions"] = [{"output": "worker.done", "count": 1, "withinMs": 10}]
        holding = run_experiment(build_system, document, **names)["workloads"]["worker"]
        self.assertEqual((holding["completed"], holding["throughputPerSecond"]), (10, 10))


if __name__ == "__main__":
    unittest.main()
