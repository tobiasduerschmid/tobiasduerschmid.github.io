"""Contract tests of the Python framework's watchdogs.

The Watch of each watchdog must keep what docs/architecture-studio.md states under "What a watchdog does", which is
what the engine's watchdog runtime does. Time is the platform's clock: here a clock the test advances by hand, so
that no case depends on how fast the machine runs. The monitoring connectors are checked with real components.
Run with `npm run check:architecture-studio-code`.
"""
from __future__ import annotations

import asyncio
import heapq
import itertools
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "js" / "architecture-studio" / "code-frameworks" / "python"))

from studio_framework import (  # noqa: E402
    Component, Heartbeat, HeartbeatWatchdog, Output, PingEcho, PingEchoWatchdog,
)


class ManualClock:
    """The platform's clock, advanced by the test. Actions due at the same instant run in the order they were
    scheduled, and a timeout after every other action due then."""

    def __init__(self) -> None:
        self.time = 0.0
        self._due: list = []
        self._order = itertools.count()

    def now(self) -> float:
        return self.time

    def after(self, ms, action) -> None:
        heapq.heappush(self._due, (self.time + ms, 0, next(self._order), action))

    def timeout(self, ms, action) -> None:
        heapq.heappush(self._due, (self.time + ms, 1, next(self._order), action))

    def advance_to(self, time: float) -> None:
        while self._due and self._due[0][0] <= time:
            when, _, _, action = heapq.heappop(self._due)
            self.time = when
            action()
        self.time = time


class FakePlatform:
    """Records each restart with its time, and gives each component its startup time."""

    def __init__(self, startup_ms: dict | None = None) -> None:
        self.clock = ManualClock()
        self.restarts: list[tuple[float, str]] = []
        self._startup_ms = startup_ms or {}

    def restart(self, component) -> float:
        self.restarts.append((self.clock.now(), component.name))
        return self._startup_ms.get(component.name, 0)


class Watched(Component):
    """A watched component, known by its name, with a heartbeat output."""

    def __init__(self, name: str) -> None:
        super().__init__()
        self.name = name
        self.heartbeat: Output[object] = Output(self)


class ScriptedPingEchoWatchdog(PingEchoWatchdog):
    """Its pings reach no connector: each watched component answers after the delay the test gives it, or never. The
    answer is scheduled once the ping is on its way, after the Watch has scheduled its judgment, as a real echo is."""

    def __init__(self, platform: FakePlatform, interval_ms: float, timeout_ms: float, on_failure: str = "restart") -> None:
        super().__init__(object, interval_ms, timeout_ms, on_failure)
        self.platform = platform
        self.answers_after: dict[str, float | None] = {}

    def send_ping(self, check) -> None:
        delay = self.answers_after.get(check.component.name)
        if delay is not None:
            clock = self.platform.clock
            clock.after(0, lambda: clock.after(delay, lambda: self.echoed(check)))


def heartbeat_watchdog(platform: FakePlatform, watched, interval_ms: float, timeout_ms: float, on_failure: str = "restart"):
    """A heartbeat watchdog wired to the components' heartbeat outputs through its Heartbeat connector."""
    watchdog = HeartbeatWatchdog(interval_ms, timeout_ms, on_failure)
    watchdog.platform = platform
    beat = Heartbeat()
    beat.watchdog.attach(watchdog.take_in)
    for component in watched:
        beat.monitored.attach(component.heartbeat)
    return watchdog


def beats(platform: FakePlatform, watchdog, component, times) -> None:
    """Heartbeats from `component` reach the watchdog at each of `times`."""
    for time in times:
        platform.clock.after(time - platform.clock.now(), lambda: watchdog.heard(component))


class PingEchoWatchdogTests(unittest.TestCase):
    def test_a_ping_echo_watchdog_restarts_a_component_whose_echo_is_missing_at_the_timeout(self) -> None:
        platform = FakePlatform()
        watchdog = ScriptedPingEchoWatchdog(platform, interval_ms=1000, timeout_ms=200)
        worker = Watched("worker")
        watchdog.watch(worker)
        watchdog.answers_after["worker"] = None
        watchdog.began()
        platform.clock.advance_to(199)
        self.assertEqual(platform.restarts, [])
        platform.clock.advance_to(999)
        self.assertEqual(platform.restarts, [(200, "worker")])
        self.assertIn(worker, watchdog.suspected)

    def test_a_ping_echo_watchdog_does_not_restart_a_component_that_answers_in_time(self) -> None:
        platform = FakePlatform()
        watchdog = ScriptedPingEchoWatchdog(platform, interval_ms=1000, timeout_ms=200)
        worker = Watched("worker")
        watchdog.watch(worker)
        watchdog.answers_after["worker"] = 50
        watchdog.began()
        platform.clock.advance_to(5000)
        self.assertEqual(platform.restarts, [])
        self.assertEqual(watchdog.suspected, set())

    def test_an_echo_that_arrives_exactly_at_the_timeout_is_in_time(self) -> None:
        platform = FakePlatform()
        watchdog = ScriptedPingEchoWatchdog(platform, interval_ms=1000, timeout_ms=200)
        worker = Watched("worker")
        watchdog.watch(worker)
        watchdog.answers_after["worker"] = 200
        watchdog.began()
        platform.clock.advance_to(3000)
        self.assertEqual(platform.restarts, [])

    def test_the_grace_period_of_the_startup_time_prevents_a_restart_loop(self) -> None:
        platform = FakePlatform(startup_ms={"worker": 300})
        watchdog = ScriptedPingEchoWatchdog(platform, interval_ms=100, timeout_ms=50)
        worker = Watched("worker")
        watchdog.watch(worker)
        watchdog.answers_after["worker"] = None
        watchdog.began()
        platform.clock.advance_to(500)
        # Restarted at 50; no ping until 350, the end of its startup; the round at 400 misses again at 450.
        self.assertEqual(platform.restarts, [(50, "worker"), (450, "worker")])

    def test_report_only_never_restarts_and_trusts_again_after_the_next_echo(self) -> None:
        platform = FakePlatform()
        watchdog = ScriptedPingEchoWatchdog(platform, interval_ms=100, timeout_ms=50, on_failure="report")
        worker = Watched("worker")
        watchdog.watch(worker)
        watchdog.answers_after["worker"] = None
        watchdog.began()
        platform.clock.advance_to(160)
        self.assertIn(worker, watchdog.suspected)
        watchdog.answers_after["worker"] = 10
        platform.clock.advance_to(260)
        self.assertEqual(watchdog.suspected, set())
        self.assertEqual(platform.restarts, [])

    def test_several_watched_components_are_judged_independently(self) -> None:
        platform = FakePlatform()
        watchdog = ScriptedPingEchoWatchdog(platform, interval_ms=1000, timeout_ms=200)
        answering, silent = Watched("answering"), Watched("silent")
        for component in (answering, silent):
            watchdog.watch(component)
        watchdog.answers_after.update(answering=20, silent=None)
        watchdog.began()
        platform.clock.advance_to(999)
        self.assertEqual(platform.restarts, [(200, "silent")])
        self.assertEqual(watchdog.suspected, {silent})


class HeartbeatWatchdogTests(unittest.TestCase):
    def test_a_heartbeat_watchdog_restarts_a_component_silent_for_longer_than_the_timeout(self) -> None:
        platform = FakePlatform()
        worker = Watched("worker")
        watchdog = heartbeat_watchdog(platform, [worker], interval_ms=100, timeout_ms=250)
        watchdog.began()
        beats(platform, watchdog, worker, [0, 100, 200])
        platform.clock.advance_to(449)
        self.assertEqual(platform.restarts, [])
        platform.clock.advance_to(600)
        self.assertEqual(platform.restarts, [(450, "worker")])

    def test_a_heartbeat_watchdog_restarts_a_component_it_never_heard_from_after_its_timeout_and_its_startup_time(self) -> None:
        platform = FakePlatform(startup_ms={"worker": 300})
        worker = Watched("worker")
        watchdog = heartbeat_watchdog(platform, [worker], interval_ms=100, timeout_ms=250)
        watchdog.began()
        platform.clock.advance_to(1000)
        # Its timer runs out at 250; after the restart it waits the startup time and the timeout: 250 + 300 + 250.
        self.assertEqual(platform.restarts, [(250, "worker"), (800, "worker")])

    def test_a_heartbeat_watchdog_does_not_restart_a_component_while_its_heartbeats_arrive(self) -> None:
        platform = FakePlatform()
        worker = Watched("worker")
        watchdog = heartbeat_watchdog(platform, [worker], interval_ms=100, timeout_ms=250)
        watchdog.began()
        beats(platform, watchdog, worker, range(0, 2001, 100))
        platform.clock.advance_to(2000)
        self.assertEqual(platform.restarts, [])
        self.assertEqual(watchdog.suspected, set())

    def test_report_only_never_restarts_and_trusts_again_after_the_next_heartbeat(self) -> None:
        platform = FakePlatform()
        worker = Watched("worker")
        watchdog = heartbeat_watchdog(platform, [worker], interval_ms=100, timeout_ms=250, on_failure="report")
        watchdog.began()
        beats(platform, watchdog, worker, [0, 600])
        platform.clock.advance_to(550)
        self.assertIn(worker, watchdog.suspected)
        platform.clock.advance_to(600)
        self.assertEqual(watchdog.suspected, set())
        self.assertEqual(platform.restarts, [])


class Beating(Component):
    """A watched component with a heartbeat output."""

    def __init__(self) -> None:
        super().__init__()
        self.heartbeat: Output[object] = Output(self)


class CountingHeartbeat(Heartbeat):
    """Counts the heartbeats offered to it, without carrying them."""

    def __init__(self) -> None:
        super().__init__()
        self.offered = 0

    async def offer(self, item, sender=None) -> None:
        self.offered += 1


def counting_heartbeat(component: Beating, interval_ms: float) -> CountingHeartbeat:
    """A heartbeat connector from the component's heartbeat output to a watchdog with the interval."""
    beat = CountingHeartbeat()
    beat.watchdog.attach(HeartbeatWatchdog(interval_ms=interval_ms, timeout_ms=2 * interval_ms).take_in)
    beat.monitored.attach(component.heartbeat)
    return beat


class HeartbeatRoutineTests(unittest.IsolatedAsyncioTestCase):
    async def test_a_heartbeat_routine_sends_at_once_and_every_interval_of_its_watchdog_until_it_stops(self) -> None:
        platform = FakePlatform()
        component = Beating()
        component.platform = platform
        beat = counting_heartbeat(component, 100)
        counts = []
        component.began()
        component.send_heartbeats(component.heartbeat, object)
        for time in (0, 99, 100, 250):
            platform.clock.advance_to(time)
            await asyncio.sleep(0)
            counts.append(beat.offered)
        component.stopped()
        platform.clock.advance_to(1000)
        await asyncio.sleep(0)
        counts.append(beat.offered)
        self.assertEqual(counts, [1, 1, 2, 3, 3])

    async def test_a_heartbeat_output_attached_to_two_watchdogs_beats_at_the_interval_of_each(self) -> None:
        platform = FakePlatform()
        component = Beating()
        component.platform = platform
        fast, slow = counting_heartbeat(component, 100), counting_heartbeat(component, 250)
        component.began()
        component.send_heartbeats(component.heartbeat, object)
        platform.clock.advance_to(500)
        await asyncio.sleep(0)
        self.assertEqual([fast.offered, slow.offered], [6, 3])

    async def test_a_heartbeat_output_attached_to_no_watchdog_sends_nothing(self) -> None:
        platform = FakePlatform()
        component = Beating()
        component.platform = platform
        sent: list = []

        async def record(item) -> None:
            sent.append(item)
        component.heartbeat.sinks.append(record)
        component.began()
        component.send_heartbeats(component.heartbeat, object)
        platform.clock.advance_to(1000)
        await asyncio.sleep(0)
        self.assertEqual(sent, [])


async def until(condition, seconds: float = 5) -> None:
    """Wait until `condition()` holds, letting other tasks run in between."""
    async def check() -> None:
        while not condition():
            await asyncio.sleep(0)
    await asyncio.wait_for(check(), seconds)


class Answering(Component):
    """A watched component whose ping handler answers with an echo."""

    def __init__(self) -> None:
        super().__init__()
        self.echo: Output[object] = Output(self)

    async def on_ping(self, _) -> None:
        await self.echo.send(object())


class RecordingPingEchoWatchdog(PingEchoWatchdog):
    """Keeps every check it sends, so that a test can see which were echoed."""

    def __init__(self, platform: FakePlatform) -> None:
        super().__init__(object, interval_ms=1000, timeout_ms=200)
        self.platform = platform
        self.ping: Output[object] = Output(self)
        self.checks: list = []

    def send_ping(self, check) -> None:
        self.checks.append(check)
        super().send_ping(check)


class RecordingHeartbeatWatchdog(HeartbeatWatchdog):
    def __init__(self, platform: FakePlatform) -> None:
        super().__init__(interval_ms=100, timeout_ms=250)
        self.platform = platform
        self.heard_from: list = []

    def heard(self, component) -> None:
        self.heard_from.append(component)
        super().heard(component)


class MonitoringConnectorTests(unittest.IsolatedAsyncioTestCase):
    async def test_ping_echo_carries_a_ping_to_each_watched_component_and_its_echo_back_to_the_watchdog(self) -> None:
        watchdog = RecordingPingEchoWatchdog(FakePlatform())
        first, second = Answering(), Answering()
        watch = PingEcho()
        watch.watchdog.attach(watchdog.ping)
        watch.report.attach(watchdog.take_in)
        for component in (first, second):
            watch.monitored.attach(component.on_ping)
            watch.answer.attach(component.echo)
        watchdog.began()
        self.assertEqual([check.component for check in watchdog.checks], [first, second])
        await until(lambda: all(check.echoed for check in watchdog.checks))
        watchdog.platform.clock.advance_to(200)
        self.assertEqual(watchdog.suspected, set())

    async def test_heartbeat_carries_each_heartbeat_to_the_watchdog_from_its_sender(self) -> None:
        watchdog = RecordingHeartbeatWatchdog(FakePlatform())
        first, second = Beating(), Beating()
        beat = Heartbeat()
        beat.watchdog.attach(watchdog.take_in)
        for component in (first, second):
            beat.monitored.attach(component.heartbeat)
        watchdog.began()
        await second.heartbeat.send(object())
        await first.heartbeat.send(object())
        await until(lambda: len(watchdog.heard_from) == 2)
        self.assertEqual(watchdog.heard_from, [second, first])


if __name__ == "__main__":
    unittest.main()
