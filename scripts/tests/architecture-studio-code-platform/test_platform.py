"""Tests of the runnable platform, `studio_platform.py`, on which a design's Python code runs a whole experiment.

Time is simulated: the clock jumps to the next action, so no test waits on the wall clock. A design here is a small
Studio design document, and `build_system` the wiring a printed program would hold. Run with
`npm run check:architecture-studio-code`.
"""
from __future__ import annotations

import asyncio
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "js" / "architecture-studio" / "code-frameworks" / "python"))

from studio_framework import CapacityAware, Component, Dispatch, Output, Queued  # noqa: E402
from studio_platform import (  # noqa: E402
    EventTypes, NotWritten, SimulatedClock, SimulatedLoop, Stopped, compare, current_request, random_stream, run_experiment,
)


class Worker(Component):
    """Works `ms` on each item it receives, then sends it on `done`."""

    def __init__(self, ms: float = 0) -> None:
        super().__init__()
        self.ms = ms
        self.done: Output[object] = Output(self)

    async def on_receive(self, item: object) -> None:
        await self.work(self.ms)
        await self.done.send(item)


class Sender(Component):
    """Sends each item it receives on `out` at once."""

    def __init__(self) -> None:
        super().__init__()
        self.out: Output[object] = Output(self)

    async def on_receive(self, item: object) -> None:
        await self.out.send(item)


class Rechecker(Component):
    """Starts a timer for each item; the timer's handler sends on `done`."""

    def __init__(self) -> None:
        super().__init__()
        self.done: Output[object] = Output(self)

    async def on_receive(self, item: object) -> None:
        self.after(500, self.on_recheck)

    async def on_recheck(self, _: object) -> None:
        await self.done.send(None)


def workload(target: str, completion: str, schedule: str = "once", **overrides: object) -> dict:
    return {"id": target.split(".")[0], "target": target, "completion": completion, "schedule": schedule,
            "startMs": 0, "intervalMs": None, "untilMs": None, "deadlineMs": 1000, **overrides}


def design(instances: list[tuple[str, str, str, int]], hosts: dict[str, int], workloads: list[dict],
           horizon_ms: int = 1000, replications: int = 1, **more: object) -> dict:
    """A design document: instances as (id, type, host, queue), hosts by name with their slots."""
    return {
        "types": more.pop("types", []),
        "instances": [{"id": id, "type": type, "host": host, "queue": queue} for id, type, host, queue in instances],
        "hosts": [{"id": name, "slots": slots, "mttfMs": None, "mttrMs": None} for name, slots in hosts.items()],
        "connections": [], "networkLinks": more.pop("networkLinks", []), "eventSizes": more.pop("eventSizes", {}),
        "workloads": workloads,
        "experiment": {"horizonMs": horizon_ms, "replications": replications, "seed": 17},
        **more,
    }


def one_worker(ms: float, queue: int = 0, **workload_settings: object) -> tuple:
    """A design with one Worker on one host, and the wiring that builds it."""
    def build_system(platform) -> None:
        platform.host("Server").run(Worker(ms), queue=queue)
    return build_system, design([("worker", "Worker", "Server", queue)], {"Server": 1},
                                [workload("worker.receive", "worker.done", **workload_settings)])


class ClockContract(unittest.TestCase):
    def test_clock_jumps_and_orders_timeouts_last(self) -> None:
        loop = SimulatedLoop()
        clock = SimulatedClock(loop)
        seen: list[tuple[str, int]] = []

        async def resumed_at_100() -> None:
            await asyncio.sleep(0.1)
            await asyncio.sleep(0)  # one more turn of the loop, still at 100 ms
            seen.append(("task", clock.now()))

        def start() -> None:
            clock.timeout(100, lambda: seen.append(("timeout", clock.now())))
            clock.after(100, lambda: seen.append(("after", clock.now())))
            clock.after(60, lambda: clock.after(40, lambda: seen.append(("chained", clock.now()))))
            clock.after(10_000_000, lambda: seen.append(("far", clock.now())))
            asyncio.ensure_future(resumed_at_100())

        loop.simulate(start, until_ms=20_000_000)
        self.assertEqual(seen, [("after", 100), ("chained", 100), ("task", 100), ("timeout", 100),
                                ("far", 10_000_000)])

    def test_actions_at_or_after_the_horizon_do_not_run(self) -> None:
        loop = SimulatedLoop()
        clock = SimulatedClock(loop)
        seen: list[int] = []

        def start() -> None:
            for ms in (999, 1000, 1001):
                clock.after(ms, lambda ms=ms: seen.append(ms))

        loop.simulate(start, until_ms=1000)
        self.assertEqual(seen, [999])

    def test_time_is_whole_milliseconds(self) -> None:
        loop = SimulatedLoop()
        clock = SimulatedClock(loop)
        seen: list[int] = []
        loop.simulate(lambda: clock.after(2.4, lambda: clock.after(2.6, lambda: seen.append(clock.now()))),
                      until_ms=1000)
        self.assertEqual(seen, [5])


class HostContract(unittest.TestCase):
    def test_queue_rejects_when_full(self) -> None:
        # Arrivals at 0, 10 and 20 ms; the first works 100 ms, the second waits in the one waiting place.
        build_system, document = one_worker(100, queue=1, schedule="periodic", intervalMs=10, untilMs=30)
        results = run_experiment(build_system, document)
        self.assertEqual(results["workloads"]["worker"]["completed"], 2)
        self.assertEqual(results["workloads"]["worker"]["lost"], 1)
        self.assertEqual(results["instances"]["worker"]["admitted"], 2)

    def test_an_arrival_finds_the_room_a_job_frees_at_the_same_instant(self) -> None:
        # Arrivals every 100 ms at a component without waiting places, each working 100 ms: as in the engine, a job
        # that ends at an instant frees its room before an arrival at that instant is offered.
        build_system, document = one_worker(100, schedule="periodic", intervalMs=100, untilMs=1000)
        document["experiment"]["horizonMs"] = 1100
        results = run_experiment(build_system, document)["workloads"]["worker"]
        self.assertEqual((results["completed"], results["lost"]), (10, 0))

    def test_requests_in_flight_at_the_horizon_are_not_lost(self) -> None:
        # Arrivals every 100 ms, each working 500 ms: at the horizon one completed and nine are working or waiting.
        build_system, document = one_worker(500, queue=20, schedule="periodic", intervalMs=100)
        results = run_experiment(build_system, document)["workloads"]["worker"]
        self.assertEqual((results["completed"], results["lost"]), (1, 0))

    def test_slots_shared_by_components_on_one_host(self) -> None:
        def latencies(slots: int) -> list[float]:
            def build_system(platform) -> None:
                platform.host("Server").run(Worker(100))
                platform.host("Server").run(Worker(100))
            document = design([("first", "Worker", "Server", 0), ("second", "Worker", "Server", 0)], {"Server": slots},
                              [workload("first.receive", "first.done"), workload("second.receive", "second.done")])
            results = run_experiment(build_system, document)["workloads"]
            return sorted(results[id]["meanLatencyMs"] for id in ("first", "second"))

        self.assertEqual(latencies(1), [100, 200])
        self.assertEqual(latencies(2), [100, 100])


class WorkloadContract(unittest.TestCase):
    def test_periodic_workload_arrivals(self) -> None:
        build_system, document = one_worker(0, schedule="periodic", intervalMs=100)
        results = run_experiment(build_system, document)["workloads"]["worker"]
        self.assertEqual(results["completed"], 10)  # at 0, 100, …, 900; the one at the horizon, 1000, never arrives
        self.assertEqual(results["throughputPerSecond"], 10)

    def test_poisson_workload_mean(self) -> None:
        build_system, document = one_worker(0, schedule="poisson", intervalMs=50)
        document["experiment"].update(horizonMs=100_000, replications=20)
        arrivals = run_experiment(build_system, document)["workloads"]["worker"]["completed"]
        mean_interval = 100_000 / arrivals
        self.assertLess(abs(mean_interval - 50) / 50, 0.05, mean_interval)

    def test_same_seed_repeats_and_another_seed_differs(self) -> None:
        build_system, document = one_worker(0, schedule="poisson", intervalMs=50)
        document["experiment"]["horizonMs"] = 10_000
        first, again = (run_experiment(build_system, document)["workloads"]["worker"]["completed"] for _ in range(2))
        document["experiment"]["seed"] = 18
        other = run_experiment(build_system, document)["workloads"]["worker"]["completed"]
        self.assertEqual(first, again)
        self.assertNotEqual(first, other)

    def test_timer_runs_on_the_simulated_clock(self) -> None:
        def build_system(platform) -> None:
            platform.host("Server").run(Rechecker())
        document = design([("checker", "Rechecker", "Server", 0)], {"Server": 1},
                          [workload("checker.receive", "checker.done")])
        self.assertEqual(run_experiment(build_system, document)["workloads"]["checker"]["meanLatencyMs"], 500)


class EventTypeContract(unittest.TestCase):
    """Event types as the engine reads them: arrivals draw their type from the workload's mix on its own stream, only
    the completion type completes a request, and a transfer carries its type's resolved size."""

    def test_a_type_takes_its_own_size_else_the_one_its_parents_resolve_to(self) -> None:
        types = EventTypes([{"id": "Large", "parents": ["Upload"]}, {"id": "Failed", "parents": ["Reply"]},
                            {"id": "LargeFailure", "parents": ["Large", "Failed"]}, {"id": "Odd", "parents": ["Upload", "Reply2"]},
                            {"id": "Reply2", "parents": []}])
        sizes = types.resolved_sizes({"Upload": 2000, "Reply2": 100, "Failed": 50})
        self.assertEqual(sizes["Large"], 2000, "a subtype inherits its parent's size")
        self.assertEqual(sizes["Failed"], 50, "its own size wins")
        self.assertNotIn("LargeFailure", sizes, "parents of different sizes give none")
        self.assertNotIn("Odd", sizes, "Upload's 2,000 B and Reply2's 100 B differ")
        self.assertEqual(EventTypes([{"id": "Large", "parents": ["Upload", "Note"]}]).resolved_sizes({"Upload": 7})["Large"], 7,
                         "a parent without a size has no opinion")
        self.assertTrue(types.is_a("LargeFailure", "Reply") and not types.is_a("Large", "Failed"))

    def test_arrivals_draw_their_type_from_the_mix_and_only_the_completion_type_completes(self) -> None:
        build_system, document = one_worker(0, schedule="periodic", intervalMs=100, completionEvent="Small",
                                            mix=[{"event": "Small", "share": 0.5}, {"event": "Large", "share": 0.5}])
        document["eventTypes"] = [{"id": "Small", "parents": ["Item"]}, {"id": "Large", "parents": ["Item"]}]
        draw = random_stream(17, 0, "workload-mix:worker")
        small = sum(1 for _ in range(10) if draw() < 0.5)
        self.assertTrue(0 < small < 10, "the seed draws both types")
        results = run_experiment(build_system, document)["workloads"]["worker"]
        self.assertEqual((results["completed"], results["lost"]), (small, 10 - small))

    def test_a_one_type_mix_draws_nothing_and_every_arrival_is_of_that_type(self) -> None:
        build_system, document = one_worker(0, schedule="periodic", intervalMs=100, completionEvent="Small",
                                            mix=[{"event": "Small", "share": 1}])
        document["eventTypes"] = [{"id": "Small", "parents": ["Item"]}]
        self.assertEqual(run_experiment(build_system, document)["workloads"]["worker"]["completed"], 10)


class NamesContract(unittest.TestCase):
    """A printed program tells the run where its wiring keeps each component and what the code names each port."""

    def test_components_and_ports_named_by_the_caller(self) -> None:
        # The code names the design's ports intake and done otherwise than by default: on_take and finished.
        class Station(Component):
            def __init__(self) -> None:
                super().__init__()
                self.finished: Output[object] = Output(self)

            async def on_take(self, item: object) -> None:
                await self.work(40)
                await self.finished.send(item)

        class Bay:  # an assembly's class: it keeps its component as an attribute
            def __init__(self, host) -> None:
                self.station = host.run(Station())

        def build_system(platform) -> dict[str, object]:
            spare = platform.host("Dock").run(Worker(0))  # created first, though the design lists it last
            bay = Bay(platform.host("Dock"))
            return locals()
        document = design([("bay--station", "Station", "Dock", 0), ("spare", "Worker", "Dock", 0)], {"Dock": 1},
                          [workload("bay--station.intake", "bay--station.done", schedule="periodic", intervalMs=100)])
        results = run_experiment(build_system, document, components={"bay--station": "bay.station", "spare": "spare"},
                                 ports={"bay--station.intake": "on_take", "bay--station.done": "finished"})
        self.assertEqual(results["workloads"]["bay--station"]["meanLatencyMs"], 40)
        self.assertEqual(results["instances"]["bay--station"]["admitted"], 10)

    def test_a_component_the_wiring_does_not_keep_stops_the_run(self) -> None:
        build_system, document = one_worker(0, schedule="once")
        with self.assertRaisesRegex(LookupError, "The component worker is not at worker in what the wiring returns"):
            run_experiment(build_system, document, components={"worker": "worker"},
                           ports={"worker.receive": "on_receive", "worker.done": "done"})

    def test_hosts_declared_by_the_caller(self) -> None:
        def build_system(platform) -> None:
            platform.host("Server").run(Worker(100))
            platform.host("Server").run(Worker(100))
        document = design([("first", "Worker", "Server", 0), ("second", "Worker", "Server", 0)], {"Server": 1},
                          [workload("first.receive", "first.done"), workload("second.receive", "second.done")])
        hosts = {"Server": {"slots": 2, "mttf_ms": None, "mttr_ms": None}}
        results = run_experiment(build_system, document, hosts=hosts)["workloads"]
        self.assertEqual([results[id]["meanLatencyMs"] for id in ("first", "second")], [100, 100])

    def test_a_timer_works_for_the_request_that_set_it(self) -> None:
        seen: list[object] = []

        class Remembering(Rechecker):
            async def on_recheck(self, item: object) -> None:
                seen.append((item.request_id, current_request().request_id))
                await super().on_recheck(item)

        def build_system(platform) -> None:
            platform.host("Server").run(Remembering())
        document = design([("checker", "Remembering", "Server", 0)], {"Server": 1},
                          [workload("checker.receive", "checker.done", schedule="periodic", intervalMs=300, untilMs=600)])
        run_experiment(build_system, document)
        # The timer delivers the item handled when it was set, as the engine carries it to the timer's input.
        self.assertEqual(seen, [("checker:1", "checker:1"), ("checker:2", "checker:2")])


class NetworkContract(unittest.TestCase):
    def latency(self, receiver_host: str, **network: object) -> float:
        def build_system(platform) -> None:
            sender = platform.host("A").run(Sender())
            receiver = platform.host(receiver_host).run(Worker(0))
            sender.out.connect(Queued, receiver.on_receive)
        document = design(
            [("sender", "Sender", "A", 0), ("receiver", "Worker", receiver_host, 0)], {"A": 1, "B": 1},
            [workload("sender.receive", "receiver.done")],
            types=[{"id": "Sender", "inputs": [{"id": "receive", "event": "Frame"}], "outputs": [{"id": "out", "event": "Frame"}]},
                   {"id": "Worker", "inputs": [{"id": "receive", "event": "Frame"}], "outputs": [{"id": "done", "event": "Frame"}]}],
            eventSizes={"Frame": 50_000}, **(network or {"networkLinks": [
                {"id": "link", "from": "A", "to": "B", "latencyMs": 2, "bandwidthMbps": 100, "bidirectional": True}]}))
        if "networkLinks" not in network and network:
            del document["networkLinks"]
        return run_experiment(build_system, document)["workloads"]["sender"]["meanLatencyMs"]

    def test_network_delay_between_hosts(self) -> None:
        self.assertEqual(self.latency("B"), 2 + 4)  # 50,000 bytes over 100 Mbps take 4 ms

    def test_no_network_delay_on_one_host(self) -> None:
        self.assertEqual(self.latency("A"), 0)

    def test_without_host_links_hosts_reach_each_other_over_their_site(self) -> None:
        # A leaves its site over its own lane with the site's profile: 40 ms, and 50,000 bytes at 50 Mbps take 8 ms.
        self.assertEqual(self.latency("B", sites=[{"id": "Local", "latencyMs": 40, "bandwidthMbps": 50}]), 48)


class StopContract(unittest.TestCase):
    def test_unwritten_handler_stops_with_message(self) -> None:
        scope: dict = {"Component": Component, "Output": Output}
        stub = ("class Decoder(Component):\n"
                "    def __init__(self):\n"
                "        super().__init__()\n"
                "        self.decoded = Output(self)\n\n"
                "    async def on_decode(self, frame):\n"
                "        raise NotImplementedError('Decoder.on_decode is not written yet')\n")
        exec(compile(stub, "decoder.py", "exec"), scope)

        def build_system(platform) -> None:
            platform.host("Compute").run(scope["Decoder"]())
        document = design([("decoder", "Decoder", "Compute", 0)], {"Compute": 1},
                          [workload("decoder.decode", "decoder.decoded", schedule="periodic", intervalMs=100)])
        with self.assertRaises(NotWritten) as raised:
            run_experiment(build_system, document, steps={"Decoder": 2})
        self.assertEqual(str(raised.exception), "Decoder.on_decode is not written yet. Write it in decoder.py (step 2).")

    def test_an_interrupted_handler_is_named(self) -> None:
        # Stop in the browser raises KeyboardInterrupt inside whatever Python runs, here a handler that never returns.
        scope: dict = {"Component": Component, "Output": Output}
        looping = ("class Receiver(Component):\n"
                   "    def __init__(self):\n"
                   "        super().__init__()\n"
                   "        self.dispatch = Output(self)\n\n"
                   "    async def on_receive(self, frame):\n"
                   "        while True:\n"
                   "            raise KeyboardInterrupt\n")
        exec(compile(looping, "/tutorial/receiver.py", "exec"), scope)

        def build_system(platform) -> None:
            platform.host("Antenna").run(scope["Receiver"]())
        document = design([("receiver", "Receiver", "Antenna", 0)], {"Antenna": 1},
                          [workload("receiver.receive", "receiver.dispatch")])
        with self.assertRaises(Stopped) as raised:
            run_experiment(build_system, document, steps={"Receiver": 1})
        self.assertEqual(str(raised.exception), "Stopped while Receiver.on_receive was running (receiver.py, line 8).")
        self.assertIsInstance(raised.exception.__cause__, KeyboardInterrupt)

    def test_an_interrupt_outside_the_handlers_says_so(self) -> None:
        def build_system(platform) -> None:
            raise KeyboardInterrupt
        build, document = one_worker(0)
        with self.assertRaises(Stopped) as raised:
            run_experiment(build_system, document)
        self.assertEqual(str(raised.exception), "Stopped by the Stop button.")

    def test_unmodeled_method_stops_with_its_own_message(self) -> None:
        # A method of a class that no step names, such as an inline routing policy's, is not the student's to write.
        class Policy(Worker):
            async def on_receive(self, item: object) -> None:
                raise NotImplementedError("Policy.choose is an inline routing policy, which this run does not model")

        def build_system(platform) -> None:
            platform.host("Server").run(Policy())
        document = design([("policy", "Policy", "Server", 0)], {"Server": 1}, [workload("policy.receive", "policy.done")])
        with self.assertRaises(NotImplementedError) as raised:
            run_experiment(build_system, document, steps={"Decoder": 2})
        self.assertNotIsInstance(raised.exception, NotWritten)
        self.assertEqual(str(raised.exception), "Policy.choose is an inline routing policy, which this run does not model")

    def test_other_handler_errors_stop_the_run(self) -> None:
        class Broken(Worker):
            async def on_receive(self, item: object) -> None:
                raise ValueError("a mistake in the handler")

        def build_system(platform) -> None:
            platform.host("Server").run(Broken())
        document = design([("broken", "Broken", "Server", 0)], {"Server": 1},
                          [workload("broken.receive", "broken.done")])
        with self.assertRaisesRegex(ValueError, "a mistake in the handler"):
            run_experiment(build_system, document)

    def test_run_stops_at_event_budget(self) -> None:
        build_system, document = one_worker(0, schedule="periodic", intervalMs=1)
        document["experiment"]["horizonMs"] = 1_000_000
        results = run_experiment(build_system, document, max_events=1000)
        self.assertTrue(results["stoppedEarly"])
        self.assertTrue(0 < results["workloads"]["worker"]["completed"] < 1000, results)

    def test_runs_inside_another_running_loop(self) -> None:
        # In the browser, Pyodide's own loop runs the student's code; the run sets it aside and gives it back.
        build_system, document = one_worker(50, schedule="periodic", intervalMs=100)

        async def student_code() -> tuple[float, bool]:
            completed = run_experiment(build_system, document)["workloads"]["worker"]["completed"]
            await asyncio.sleep(0)
            return completed, asyncio.get_running_loop() is outer

        outer = asyncio.new_event_loop()
        try:
            self.assertEqual(outer.run_until_complete(student_code()), (10, True))
        finally:
            outer.close()

    def test_a_run_to_the_horizon_is_not_stopped_early(self) -> None:
        build_system, document = one_worker(0, schedule="periodic", intervalMs=100)
        self.assertFalse(run_experiment(build_system, document)["stoppedEarly"])


class Router(Component):
    """Dispatches each item it receives on `out`, choosing the receiver by its capacity."""

    def __init__(self) -> None:
        super().__init__()
        self.out: Output[object] = Output(self, routing=CapacityAware())

    async def on_receive(self, item: object) -> None:
        await self.out.send(item)


def routed_to_one_worker(route: dict) -> tuple:
    """A Router that dispatches by capacity to one idle Worker, over a route of the Router's type set to `route`."""
    def build_system(platform) -> None:
        server = platform.host("Server")
        router, worker = server.run(Router()), server.run(Worker(0))
        router.out.connect(Dispatch, worker.on_receive)
    types = [{"id": "Router", "outputs": [{"id": "out"}], "routes": [{"output": "out", **route}]},
             {"id": "Worker", "outputs": [{"id": "done"}]}]
    return build_system, design([("router", "Router", "Server", 0), ("worker", "Worker", "Server", 0)], {"Server": 2},
                                [workload("router.receive", "worker.done")], types=types)


class RoutingTelemetryContract(unittest.TestCase):
    """A routing policy observes its receivers as its route's telemetry reports them; a route that states no telemetry
    observes blind, as the simulator resolves it. Capacity-aware routing sees room only under live telemetry."""

    def completed(self, route: dict) -> float:
        build_system, document = routed_to_one_worker(route)
        return run_experiment(build_system, document)["workloads"]["router"]["completed"]

    def test_live_telemetry_sees_the_idle_worker_has_room(self) -> None:
        self.assertEqual(self.completed({"policy": "capacity-aware", "telemetry": {"kind": "live"}}), 1)

    def test_blind_telemetry_sees_no_room(self) -> None:
        self.assertEqual(self.completed({"policy": "capacity-aware", "telemetry": {"kind": "blind"}}), 0)

    def test_a_route_without_telemetry_observes_blind(self) -> None:
        self.assertEqual(self.completed({"policy": "capacity-aware"}), 0)


def expected_of(estimate: dict, not_compared: list[dict] | None = None) -> dict:
    """Expected results with one workload metric, `workloads.w.completed`, as `expectedResults` writes them."""
    return {"tolerance": {"relative": 0.1, "interval": 0.95}, "workloads": {"w": {"completed": estimate}},
            "instances": {}, "notCompared": not_compared or []}


def actual_of(completed: float | None, **others: object) -> dict:
    return {"workloads": {"w": {"completed": completed}}, "instances": {}, "runs": 1, "stoppedEarly": False, **others}


class CompareContract(unittest.TestCase):
    """A metric matches when the run's value lies within the simulator's 95 % interval or within 10 % of its mean,
    whichever is wider; a metric the run cannot be compared on is shown as not compared, with the reason."""

    def verdict(self, estimate: dict, actual: float | None) -> str:
        [row] = compare(expected_of(estimate), actual_of(actual))
        self.assertEqual((row["metric"], row["expected"], row["actual"]), ("workloads.w.completed", estimate, actual))
        return row["verdict"]

    def test_inside_the_interval_but_beyond_ten_percent_matches(self) -> None:
        for actual in (75, 125):
            with self.subTest(actual=actual):
                self.assertEqual(self.verdict({"mean": 100, "low": 70, "high": 130}, actual), "matches")

    def test_outside_the_interval_but_within_ten_percent_matches(self) -> None:
        for actual in (91, 109):
            with self.subTest(actual=actual):
                self.assertEqual(self.verdict({"mean": 100, "low": 99, "high": 101}, actual), "matches")

    def test_outside_both_differs(self) -> None:
        for estimate, actual in (({"mean": 100, "low": 99, "high": 101}, 89), ({"mean": 100, "low": 99, "high": 101}, 111),
                                 ({"mean": 100, "low": 70, "high": 130}, 69), ({"mean": 100, "low": 70, "high": 130}, 131)):
            with self.subTest(estimate=estimate, actual=actual):
                self.assertEqual(self.verdict(estimate, actual), "differs")

    def test_a_value_on_the_edge_of_the_tolerance_matches(self) -> None:
        for actual in (90, 110):
            with self.subTest(actual=actual):
                self.assertEqual(self.verdict({"mean": 100, "low": 99, "high": 101}, actual), "matches")

    def test_each_row_states_the_accepted_range_without_claiming_a_match(self) -> None:
        estimate = {"mean": 100, "low": 99, "high": 101}
        [differing] = compare(expected_of(estimate), actual_of(111))
        [matching] = compare(expected_of(estimate), actual_of(100))
        self.assertEqual((differing["verdict"], differing["reason"]), ("differs", "Accepted from 90 to 110."))
        self.assertEqual((matching["verdict"], matching["reason"]), ("matches", "Accepted from 90 to 110."))

    def test_a_mean_of_zero_without_interval_matches_only_zero(self) -> None:
        self.assertEqual(self.verdict({"mean": 0, "low": 0, "high": 0}, 0), "matches")
        self.assertEqual(self.verdict({"mean": 0, "low": 0, "high": 0}, 0.01), "differs")

    def test_a_metric_the_run_did_not_report_differs(self) -> None:
        self.assertEqual(self.verdict({"mean": 841, "low": 841, "high": 841}, None), "differs")

    def test_a_metric_not_compared_shows_the_run_and_the_reason(self) -> None:
        reason = "The simulator does not count restarts separately."
        expected = {"tolerance": {"relative": 0.1, "interval": 0.95}, "workloads": {}, "instances": {},
                    "notCompared": [{"metric": "instances.worker.restarts", "reason": reason}]}
        actual = {"workloads": {}, "instances": {"worker": {"admitted": 3, "restarts": 2}}, "runs": 1, "stoppedEarly": False}
        self.assertEqual(compare(expected, actual), [{"metric": "instances.worker.restarts", "expected": None, "actual": 2,
                                                      "verdict": "not compared", "reason": reason}])

    def test_a_run_that_stopped_early_compares_nothing(self) -> None:
        [row] = compare(expected_of({"mean": 100, "low": 100, "high": 100}), actual_of(100, stoppedEarly=True))
        self.assertEqual((row["verdict"], row["actual"]), ("not compared", 100))
        self.assertIn("stopped early", row["reason"])
        # It says what to do: a smaller experiment in the Studio, without losing the code.
        self.assertIn("Shorten the horizon or the number of runs in the Studio", row["reason"])
        self.assertIn("your code is kept", row["reason"])


if __name__ == "__main__":
    unittest.main()
