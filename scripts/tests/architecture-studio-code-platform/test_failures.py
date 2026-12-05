"""Tests of failures and repairs on the runnable platform, `studio_platform.py`.

A component with a mean time to failure crashes after an exponential serving time of that mean, drawn each time it
begins serving, and waits for a restart; a host with a mean time to failure and to repair goes down and up at
exponential times of those means. Times are random but seeded, so the statistical bounds below hold for these seeds
and never flake. Time is simulated: no test waits on the wall clock. Run with `npm run check:architecture-studio-code`.
"""
from __future__ import annotations

import statistics
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "js" / "architecture-studio" / "code-frameworks" / "python"))

from studio_framework import Component, Output, PingEcho, PingEchoWatchdog  # noqa: E402
from studio_platform import run_experiment  # noqa: E402


class Recorder(Component):
    """Records each serving period, from when it began serving to when it stopped; it may restart itself through the
    platform `restart_after_ms` after it stops, as a watchdog would."""

    def __init__(self, restart_after_ms: float | None = None, **failure: float) -> None:
        super().__init__(**failure)
        self.restart_after_ms = restart_after_ms
        self.began_at: list[float] = []
        self.stopped_at: list[float] = []

    def began(self) -> None:
        super().began()
        self.began_at.append(self.platform.clock.now())

    def stopped(self) -> None:
        super().stopped()
        self.stopped_at.append(self.platform.clock.now())
        if self.restart_after_ms is not None:
            self.platform.clock.after(self.restart_after_ms, lambda: self.platform.restart(self))

    def serving_times(self) -> list[float]:
        return [stop - start for start, stop in zip(self.began_at, self.stopped_at)]


class Worker(Recorder):
    """Works `ms` on each item it receives, then sends it on `done`; records when each job began and ended."""

    def __init__(self, ms: float, **settings: float) -> None:
        super().__init__(**settings)
        self.ms = ms
        self.done: Output[object] = Output(self)
        self.jobs: list[tuple[float, float | None]] = []

    async def on_receive(self, item: object) -> None:
        self.jobs.append((self.platform.clock.now(), None))
        number = len(self.jobs) - 1
        await self.work(self.ms)
        self.jobs[number] = (self.jobs[number][0], self.platform.clock.now())
        await self.done.send(item)

    async def on_ping(self, _: object) -> None:
        await self.echo.send(object())


# The Worker type as the design declares it: what each handler may send decides whether a request can complete.
WORKER_TYPE = {
    "id": "Worker",
    "inputs": [{"id": "receive", "event": "Job"}, {"id": "ping", "event": "Ping"}],
    "outputs": [{"id": "done", "event": "Job"}, {"id": "echo", "event": "Echo"}],
    "handlers": [{"input": "receive", "outcomes": [{"probability": 1, "emit": ["done"]}]},
                 {"input": "ping", "outcomes": [{"probability": 1, "emit": ["echo"]}]}],
}


def design(instances: list[tuple[str, str]], hosts: dict[str, dict], workloads: list[dict], horizon_ms: int,
           replications: int = 1, queue: int = 0, **more: object) -> dict:
    """A design document: instances as (id, host) with `queue` waiting places, hosts by name with their settings."""
    return {
        "types": more.pop("types", [WORKER_TYPE]),
        "instances": [{"id": id, "type": "Worker", "host": host, "queue": queue} for id, host in instances],
        "hosts": [{"id": name, "slots": 1, "mttfMs": None, "mttrMs": None, **settings} for name, settings in hosts.items()],
        "connections": [], "networkLinks": more.pop("networkLinks", []), "eventSizes": {},
        "workloads": workloads,
        "experiment": {"horizonMs": horizon_ms, "replications": replications, "seed": 17},
        **more,
    }


def jobs_workload(interval_ms: float | None = None) -> dict:
    """Jobs for `worker.receive`, completed at `worker.done`: one at time 0, or one every `interval_ms`."""
    schedule = "once" if interval_ms is None else "periodic"
    return {"id": "jobs", "target": "worker.receive", "completion": "worker.done", "schedule": schedule,
            "startMs": 0, "intervalMs": interval_ms, "untilMs": None, "deadlineMs": 1000}


class ComponentFailureContract(unittest.TestCase):
    def test_component_serving_time_mean(self) -> None:
        # Restarted at once after each crash, it draws a new serving time each time it begins serving.
        recorders: list[Recorder] = []

        def build_system(platform) -> None:
            recorders.append(platform.host("Server").run(Recorder(restart_after_ms=0, mttf_ms=1000)))

        results = run_experiment(build_system, design([("worker", "Server")], {"Server": {}}, [], horizon_ms=5_000_000))
        serving = recorders[0].serving_times()
        self.assertGreater(len(serving), 4500)
        self.assertAlmostEqual(statistics.mean(serving), 1000, delta=50)
        measured = results["instances"]["worker"]
        self.assertEqual(measured["crashes"], len(recorders[0].stopped_at))
        self.assertEqual(measured["restarts"], len(recorders[0].stopped_at))
        self.assertEqual(measured["availability"], 1)  # a restart without startup time serves at once

    def test_crashed_component_waits_for_restart(self) -> None:
        # Always busy, it crashes during a job, serves nothing until the restart 500 ms later, and serves again after
        # its startup time of 300 ms.
        workers: list[Worker] = []

        def build_system(platform) -> None:
            workers.append(platform.host("Server").run(Worker(10, restart_after_ms=500, mttf_ms=5000, startup_ms=300)))

        results = run_experiment(build_system, design([("worker", "Server")], {"Server": {}}, [jobs_workload(10)],
                                                      horizon_ms=20_000))
        worker = workers[0]
        crash = worker.stopped_at[0]
        serves_again = crash + 500 + 300
        self.assertEqual(worker.began_at[1], serves_again)
        self.assertEqual([start for start, _ in worker.jobs if crash <= start < serves_again], [])
        self.assertTrue(any(serves_again <= start < serves_again + 10 for start, _ in worker.jobs), worker.jobs)
        last_before_crash = [job for job in worker.jobs if job[0] < crash][-1]
        self.assertEqual(last_before_crash[1], None)  # the job it was serving never ended
        # Lost: the stopped job, and each arrival rejected while it was down (every 10 ms for 800 ms).
        self.assertGreaterEqual(results["workloads"]["jobs"]["lost"], 1 + 80)
        self.assertLess(results["instances"]["worker"]["availability"], 1)

    def test_component_without_mttf_never_crashes(self) -> None:
        workers: list[Worker] = []

        def build_system(platform) -> None:
            workers.append(platform.host("Server").run(Worker(5)))

        results = run_experiment(build_system, design([("worker", "Server")], {"Server": {}}, [jobs_workload(10)],
                                                      horizon_ms=100_000))
        self.assertEqual(workers[0].stopped_at, [])
        self.assertEqual(results["instances"]["worker"], {"admitted": 10_000, "availability": 1, "crashes": 0,
                                                          "restarts": 0})
        self.assertEqual(results["workloads"]["jobs"]["availability"], 1)


class HostFailureContract(unittest.TestCase):
    def test_host_up_down_means(self) -> None:
        recorders: list[Recorder] = []

        def build_system(platform) -> None:
            recorders.append(platform.host("Server").run(Recorder()))

        results = run_experiment(build_system, design([("worker", "Server")], {"Server": {"mttfMs": 2000, "mttrMs": 500}},
                                                      [], horizon_ms=10_000_000))
        recorder = recorders[0]
        up = recorder.serving_times()
        down = [start - stop for stop, start in zip(recorder.stopped_at, recorder.began_at[1:])]
        self.assertGreater(len(down), 3500)
        self.assertAlmostEqual(statistics.mean(up), 2000, delta=100)
        self.assertAlmostEqual(statistics.mean(down), 500, delta=25)
        self.assertAlmostEqual(results["instances"]["worker"]["availability"], 0.8, delta=0.02)

    def test_failed_host_stops_and_restarts_components(self) -> None:
        # A long job is stopped when the host fails; on each repair one component serves at once, the other after its
        # startup time.
        built: list[Recorder] = []

        def build_system(platform) -> None:
            built.append(platform.host("Server").run(Worker(1_000_000)))
            built.append(platform.host("Server").run(Recorder(startup_ms=200)))

        results = run_experiment(build_system, design([("worker", "Server"), ("other", "Server")],
                                                      {"Server": {"mttfMs": 1000, "mttrMs": 1000}}, [jobs_workload()],
                                                      horizon_ms=100_000))
        worker, other = built
        self.assertGreater(len(worker.stopped_at), 10)
        self.assertEqual(worker.stopped_at, other.stopped_at)
        repairs = worker.began_at[1:]
        self.assertGreater(len(other.began_at), 10)
        self.assertTrue(all(began - 200 in repairs for began in other.began_at[1:]), (repairs, other.began_at))
        self.assertEqual(worker.jobs[0][1], None)
        self.assertEqual((results["workloads"]["jobs"]["completed"], results["workloads"]["jobs"]["lost"]), (0, 1))
        self.assertLess(results["workloads"]["jobs"]["availability"], 1)
        self.assertEqual(results["instances"]["worker"]["crashes"], len(worker.stopped_at))


class Monitor(PingEchoWatchdog):
    """The watched-worker example's watchdog: a ping every second, an echo expected within 200 ms."""

    def __init__(self) -> None:
        super().__init__(object, interval_ms=1000, timeout_ms=200)
        self.ping: Output[object] = Output(self)


class WatchdogContract(unittest.TestCase):
    def test_watchdog_restarts_through_platform(self) -> None:
        # The watched-worker example: a worker that crashes about every 20 s and takes 1 s to start, restarted by a
        # ping/echo watchdog on another host. Without the watchdog it would stay down after its first crash.
        def build_system(platform) -> None:
            worker = Worker(20, mttf_ms=20_000, startup_ms=1000)
            worker.echo = Output(worker)
            platform.host("Server").run(worker, queue=8)
            monitor = platform.host("Supervisor").run(Monitor(), queue=8)
            watch = PingEcho()
            watch.watchdog.attach(monitor.ping)
            watch.report.attach(monitor.take_in)
            watch.monitored.attach(worker.on_ping)
            watch.answer.attach(worker.echo)

        document = design([("worker", "Server"), ("monitor", "Supervisor")], {"Server": {"slots": 2}, "Supervisor": {}},
                          [jobs_workload(100)], horizon_ms=120_000, replications=8, queue=8,
                          networkLinks=[{"id": "lan", "from": "Supervisor", "to": "Server", "latencyMs": 1,
                                         "bandwidthMbps": 100, "bidirectional": True}])
        worker = run_experiment(build_system, document)["instances"]["worker"]
        self.assertGreater(worker["crashes"], 3)
        self.assertGreaterEqual(worker["restarts"], worker["crashes"] - 1)  # an outage may still be open at the horizon
        self.assertGreater(worker["availability"], 0.85)
        self.assertLess(worker["availability"], 0.97)


if __name__ == "__main__":
    unittest.main()
