"""Contract tests of the Python framework's handler vocabulary and failure parameters.

A handler written by a student spends processing time with `work`, chooses among weighted outcomes with `pick`, and
its component is created with the failure parameters of the engine (`mttf_ms`, `startup_ms`). Only the Python
framework has them, since only Python runs a design. Time is the platform's clock, here one the test advances by
hand, and randomness is the platform's seeded stream for each component. Run with
`npm run check:architecture-studio-code`.
"""
from __future__ import annotations

import asyncio
import random
import sys
import unittest
from contextlib import asynccontextmanager
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "js" / "architecture-studio" / "code-frameworks" / "python"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from studio_framework import Component, HeartbeatWatchdog, PingEchoWatchdog  # noqa: E402
from test_watchdogs import ManualClock  # noqa: E402


class CountedRandom:
    """A seeded random stream that counts its draws."""

    def __init__(self, seed: int) -> None:
        self._random = random.Random(seed)
        self.draws = 0

    def __call__(self) -> float:
        self.draws += 1
        return self._random.random()


class FakePlatform:
    """A manual clock and one seeded random stream per component."""

    def __init__(self) -> None:
        self.clock = ManualClock()
        self.streams: dict[Component, CountedRandom] = {}

    def random_for(self, component: Component) -> CountedRandom:
        return self.streams.setdefault(component, CountedRandom(seed=7))


class SlottedPlatform(FakePlatform):
    """A platform whose host shares processor slots: it records when a component takes one and lets it go."""

    def __init__(self) -> None:
        super().__init__()
        self.slot_events: list[tuple[str, float]] = []

    @asynccontextmanager
    async def slot(self, component: Component):
        self.slot_events.append(("taken", self.clock.now()))
        try:
            yield
        finally:
            self.slot_events.append(("released", self.clock.now()))


class Worker(Component):
    pass


def worker_on(platform: FakePlatform) -> Worker:
    worker = Worker()
    worker.platform = platform
    return worker


async def started(work) -> asyncio.Task:
    """Start `work` and let it run until it waits."""
    task = asyncio.ensure_future(work)
    await asyncio.sleep(0)
    return task


class WorkContract(unittest.IsolatedAsyncioTestCase):
    async def test_work_advances_simulated_time(self) -> None:
        platform = FakePlatform()
        task = await started(worker_on(platform).work(820))
        platform.clock.advance_to(819)
        await asyncio.sleep(0)
        self.assertFalse(task.done())
        platform.clock.advance_to(820)
        await asyncio.wait_for(task, 1)
        self.assertEqual(platform.clock.now(), 820)

    async def test_work_holds_the_host_slot_while_it_waits(self) -> None:
        platform = SlottedPlatform()
        task = await started(worker_on(platform).work(300))
        self.assertEqual(platform.slot_events, [("taken", 0)])
        platform.clock.advance_to(300)
        await asyncio.wait_for(task, 1)
        self.assertEqual(platform.slot_events, [("taken", 0), ("released", 300)])


class PickContract(unittest.TestCase):
    def test_pick_with_one_weight_draws_nothing(self) -> None:
        platform = FakePlatform()
        worker = worker_on(platform)
        self.assertEqual(worker.pick(1.0), 0)
        self.assertEqual(platform.random_for(worker).draws, 0)

    def test_pick_follows_weights(self) -> None:
        worker = worker_on(FakePlatform())
        picks = [worker.pick(0.7, 0.3) for _ in range(10_000)]
        self.assertEqual(set(picks), {0, 1})
        self.assertTrue(0.68 <= picks.count(0) / len(picks) <= 0.72, picks.count(0))

    def test_pick_without_positive_weights_raises(self) -> None:
        worker = worker_on(FakePlatform())
        for weights in [(), (0, 0)]:
            with self.subTest(weights=weights), self.assertRaises(ValueError):
                worker.pick(*weights)


class TimerContract(unittest.IsolatedAsyncioTestCase):
    async def test_after_runs_on_the_platform_clock(self) -> None:
        platform = FakePlatform()
        received: list[float] = []

        class Rechecker(Component):
            async def on_recheck(self, _) -> None:
                received.append(platform.clock.now())

        checker = Rechecker()
        checker.platform = platform
        checker.after(500, checker.on_recheck)
        platform.clock.advance_to(499)
        await asyncio.sleep(0)
        self.assertEqual(received, [])
        platform.clock.advance_to(500)
        for _ in range(3):  # the timer's item is admitted, then handled
            await asyncio.sleep(0)
        self.assertEqual(received, [500])


class FailureParameterContract(unittest.TestCase):
    def test_component_takes_failure_parameters(self) -> None:
        worker = Worker(mttf_ms=20_000, startup_ms=1_000)
        self.assertEqual((worker.mttf_ms, worker.startup_ms), (20_000, 1_000))
        plain = Worker()
        self.assertEqual((plain.mttf_ms, plain.startup_ms), (None, 0))

    def test_watchdogs_take_failure_parameters(self) -> None:
        pinging = PingEchoWatchdog(object, interval_ms=1000, timeout_ms=200, mttf_ms=9_000, startup_ms=300)
        listening = HeartbeatWatchdog(interval_ms=1000, timeout_ms=200, mttf_ms=8_000, startup_ms=400)
        self.assertEqual([(each.mttf_ms, each.startup_ms) for each in (pinging, listening)], [(9_000, 300), (8_000, 400)])


if __name__ == "__main__":
    unittest.main()
