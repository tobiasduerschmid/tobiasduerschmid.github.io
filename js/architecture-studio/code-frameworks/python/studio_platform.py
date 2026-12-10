"""The Studio platform for Python: what the framework only names, written out so that a design runs.

`studio_framework.py` names a `Platform`, its `Host`s, its `Clock` and `Restart`. This file writes them out on a
simulated clock: processing time, timers, network transfers and the clock's actions advance simulated time, never wall
time, so a whole experiment runs in seconds and repeats for the same seed. Time is counted in whole microseconds, fine
enough for the network's sub-millisecond transfers to order events as in the simulator.

Components and hosts fail and are repaired as the Studio's simulator models it: a component with a mean time to
failure crashes after a random serving time and waits for a restart; a host with a mean time to failure and to repair
goes down and comes back up at random times, and its components with it.

`run_experiment` runs a design's experiment the way the Studio's simulator does: its runs to the horizon, its
workloads' arrivals, and the measurements the Studio compares, per workload and per component.

It needs Python 3.12 or later, whose tasks start at once (`eager_start`): what a send does before it first waits, such
as taking its place on a network lane, then happens when the send is made, in the order of the sends, as in the
simulator.
"""
from __future__ import annotations

import asyncio
import contextlib
import contextvars
import itertools
import keyword
import math
import re
import struct
import sys
from asyncio import events
from contextvars import ContextVar
from dataclasses import dataclass, field
from heapq import heappop, heappush
from pathlib import Path
from typing import Any, Callable

import studio_framework
from studio_framework import CallFailed, Component, Output


# The clock

# What runs once everything else due at an instant has run, in this order, as in the engine: a workload's arrival,
# then a timeout.
ARRIVAL, TIMEOUT = 0, 1

# The loop counts time in ticks of one microsecond.
TICKS_PER_MS = 1000


def ticks(ms: float) -> int:
    """Milliseconds as whole ticks."""
    return round(ms * TICKS_PER_MS)


class _Jump:
    """The loop's selector. There is no input or output to wait for: when nothing is ready, time jumps to the next
    scheduled action. Before it moves on, the arrivals and then the timeouts due at this instant run; it stops at the
    horizon, and when nothing will ever happen again."""

    def __init__(self, loop: SimulatedLoop) -> None:
        self._loop = loop

    def select(self, timeout: float | None) -> list[Any]:
        loop = self._loop
        if timeout == 0:  # something is ready to run at this instant
            return []
        due = loop._last.pop((loop.now_ticks, ARRIVAL), None) or loop._last.pop((loop.now_ticks, TIMEOUT), None)
        if due:
            for action in due:
                loop.call_soon(action)
        elif timeout is None:  # nothing ready and nothing scheduled
            loop.stop()
        else:
            next_ticks = loop._scheduled[0]._ticks
            if loop.until_ticks is not None and next_ticks >= loop.until_ticks:
                loop.stop()
            else:
                loop.now_ticks = next_ticks
        return []

    def close(self) -> None:
        pass


class _Timer(events.TimerHandle):
    """A scheduled action. Actions due at the same instant run in the order they were scheduled."""

    __slots__ = ("_ticks", "_order")

    def __init__(self, at: int, callback: Callable[..., Any], args: tuple, loop: SimulatedLoop, context: Any,
                 order: int) -> None:
        super().__init__(at / (1000 * TICKS_PER_MS), callback, args, loop, context)
        self._ticks, self._order = at, order

    def __lt__(self, other: _Timer) -> bool:
        return (self._ticks, self._order) < (other._ticks, other._order)


class SimulatedLoop(asyncio.BaseEventLoop):
    """An asyncio event loop on simulated time, in whole ticks of a microsecond.

    `simulate` runs it from a start action until the horizon, until nothing more can happen, or until it has run its
    budget of events. A task that fails, or an action that raises, stops the run, and `simulate` raises the error. A
    call that failed or timed out (`CallFailed`, `TimeoutError`) only ends its caller's handler, as in the engine."""

    def __init__(self) -> None:
        super().__init__()
        self.now_ticks = 0
        self.until_ticks: int | None = None
        self.handled = 0
        self.on_task: Callable[[asyncio.Task[Any]], None] | None = None
        self._selector = _Jump(self)
        self._clock_resolution = 0.1 / (1000 * TICKS_PER_MS)  # a tenth of a tick: due now, not one tick later
        self._last: dict[tuple[int, int], list[Callable[[], None]]] = {}
        self._order = itertools.count()
        self._budget = math.inf
        self._stopped_early = False
        self._failure: BaseException | None = None
        self._draining = False
        self.set_task_factory(self._new_task)
        self.set_exception_handler(self._raised)

    @property
    def now_ms(self) -> float:
        return self.now_ticks / TICKS_PER_MS

    def time(self) -> float:
        return self.now_ticks / (1000 * TICKS_PER_MS)

    def _process_events(self, event_list: list[Any]) -> None:
        pass  # no input or output to process

    def _write_to_self(self) -> None:
        pass  # nothing to wake: the loop never waits on the wall clock

    def call_at(self, when: float, callback: Callable[..., Any], *args: Any, context: Any = None) -> asyncio.TimerHandle:
        """Every action is due at a whole tick, and those due at one instant run in the order scheduled."""
        self._check_closed()
        timer = _Timer(round(when * 1000 * TICKS_PER_MS), callback, args, self, context, next(self._order))
        heappush(self._scheduled, timer)
        timer._scheduled = True
        return timer

    def call_last(self, at_ms: float, action: Callable[[], None], rank: int = TIMEOUT) -> None:
        """Run `action` at the time `at_ms`, once every other action due at that instant has run: an `ARRIVAL`
        before a `TIMEOUT`."""
        instant = ticks(at_ms)
        self._last.setdefault((instant, rank), []).append(action)
        self.call_at(instant / (1000 * TICKS_PER_MS), lambda: None)  # time stops at that instant

    def simulate(self, start: Callable[[], None], *, until_ms: float, max_events: float = math.inf) -> bool:
        """Run `start`, then everything it sets in motion, before `until_ms`. True when the run stopped early, at its
        budget of `max_events` loop events. It runs even while another loop runs, such as Pyodide's in the browser:
        that loop is set aside for the run."""
        self.until_ticks, self._budget = ticks(until_ms), max_events
        self.call_soon(start)
        outer = events._get_running_loop()
        events._set_running_loop(None)
        try:
            self.run_forever()
            self._drain()
        finally:
            events._set_running_loop(outer)
            self.close()
        if self._failure is not None:
            raise self._failure
        return self._stopped_early

    def _run_once(self) -> None:
        self.handled += len(self._ready) + 1  # the ready handles, and the timers due now counted as one
        if self.handled > self._budget:
            self._stopped_early = True
            self.stop()
        super()._run_once()

    @property
    def draining(self) -> bool:
        """Whether the run has ended and its leftover tasks are being cancelled."""
        return self._draining

    def _drain(self) -> None:
        """Cancel the tasks left at the end of a run, without moving time, so that none outlives it."""
        self._draining = True
        self.until_ticks, self._budget = self.now_ticks, math.inf
        left = asyncio.all_tasks(self)
        for task in left:
            task.cancel()
        if left:
            with contextlib.suppress(RuntimeError):  # a task still waiting on time is dropped with the loop
                self.run_until_complete(asyncio.gather(*left, return_exceptions=True))

    def _new_task(self, loop: asyncio.AbstractEventLoop, coro: Any, **settings: Any) -> asyncio.Task[Any]:
        """A task that runs at once until it first waits, as the simulator handles an event when it happens."""
        task = asyncio.Task(coro, loop=loop, eager_start=True, **settings)
        task.add_done_callback(self._ended)
        if self.on_task is not None:
            self.on_task(task)
        return task

    def _ended(self, task: asyncio.Task[Any]) -> None:
        if task.cancelled():
            return
        error = task.exception()
        if error is not None and not isinstance(error, (CallFailed, TimeoutError)):
            self._fail(error)

    def _raised(self, loop: asyncio.AbstractEventLoop, context: dict[str, Any]) -> None:
        if "exception" in context:
            self._fail(context["exception"])

    def _fail(self, error: BaseException) -> None:
        if self._failure is None and not self._draining:
            self._failure = error
            self.stop()


class SimulatedClock:
    """The platform's `Clock` on a simulated loop, in milliseconds. A duration is rounded to whole ticks."""

    def __init__(self, loop: SimulatedLoop) -> None:
        self._loop = loop

    def now(self) -> float:
        return self._loop.now_ms

    def after(self, ms: float, action: Callable[[], None]) -> asyncio.TimerHandle:
        return self._loop.call_at((self._loop.now_ticks + ticks(ms)) / (1000 * TICKS_PER_MS), action)

    def timeout(self, ms: float, action: Callable[[], None]) -> None:
        self._loop.call_last(self._loop.now_ms + ms, action)


# The network

def serialization_ms(size: int, bandwidth_mbps: float | None) -> float:
    """Milliseconds a lane is busy sending `size` bytes; none for a lane without a bandwidth."""
    return 0 if bandwidth_mbps is None else size * 8 / (1000 * bandwidth_mbps)


@dataclass
class Lane:
    """One direction of a network link: items cross it one after another (serialization at its bandwidth), then
    travel its latency. The host that sends over it (`device`) must be up for an item to start crossing, and both
    it and the host it reaches (`receiver`), where these are hosts, for a request's path to count as open."""

    latency_ms: float
    bandwidth_mbps: float | None
    device: str | None = None
    receiver: str | None = None
    free_at: float = 0

    @property
    def hosts(self) -> list[str]:
        return [host for host in (self.device, self.receiver) if host is not None]

    def cost(self, size: int) -> float:
        return self.latency_ms + serialization_ms(size, self.bandwidth_mbps)

    def cross(self, now: float, size: int) -> float:
        """Send an item now; the milliseconds until it reaches the far end."""
        begins = max(now, self.free_at)
        self.free_at = begins + serialization_ms(size, self.bandwidth_mbps)
        return self.free_at + self.latency_ms - now


class Network:
    """The design's network: lanes between hosts, and the size of each event type. An item takes the route with the
    fewest milliseconds for its size."""

    default_size = 1024  # bytes of an event type without a declared size, as in the engine

    def __init__(self, links: list[dict], event_sizes: dict[str, int]) -> None:
        self._sizes = event_sizes
        self._outgoing: dict[str, list[tuple[str, Lane]]] = {}
        self._routes: dict[tuple[str, str, int], list[Lane]] = {}
        for link in links:
            ends = [(link["from"], link["to"])] + ([(link["to"], link["from"])] if link.get("bidirectional") else [])
            for start, end in ends:
                device = None if start.startswith(SITE) else start
                receiver = None if start.startswith(SITE) or end.startswith(SITE) else end
                lane = Lane(link["latencyMs"], link["bandwidthMbps"], device, receiver)
                self._outgoing.setdefault(start, []).append((end, lane))

    def size(self, event: str) -> int:
        return self._sizes.get(event, self.default_size)

    def route(self, start: str, end: str, size: int) -> list[Lane]:
        if (start, end, size) not in self._routes:
            self._routes[start, end, size] = self._shortest(start, end, size)
        return self._routes[start, end, size]

    def _shortest(self, start: str, end: str, size: int) -> list[Lane]:
        best: dict[str, tuple[float, list[Lane]]] = {start: (0, [])}
        pending, done = [(0.0, start)], set()
        while pending:
            cost, node = heappop(pending)
            if node == end:
                return best[node][1]
            if node in done:
                continue
            done.add(node)
            for neighbour, lane in self._outgoing.get(node, []):
                reached = cost + lane.cost(size)
                if neighbour not in best or reached < best[neighbour][0]:
                    best[neighbour] = (reached, best[node][1] + [lane])
                    heappush(pending, (reached, neighbour))
        raise RuntimeError(f"No network link joins the hosts {start} and {end}.")


SITE = "site:"  # the prefix of a site's node in the network, beside the hosts' nodes


class EventTypes:
    """The design's event type hierarchy (`eventTypes`), as the engine reads it (event-types.ts): a type is a
    `general` type when it is that type or one of its parents is. Without declarations every type is only itself."""

    def __init__(self, declarations: list[dict] | None) -> None:
        self._parents = {each["id"]: list(each.get("parents", [])) for each in declarations or []}

    def is_a(self, event: str, general: str) -> bool:
        return event == general or any(self.is_a(parent, general) for parent in self._parents.get(event, []))

    def resolved_sizes(self, sizes: dict[str, int]) -> dict[str, int]:
        """Each type's payload size: its own, else the one size its parents resolve to; a parent without a size has
        no opinion, and parents of different sizes give none (validation asks for an own size then)."""
        resolved: dict[str, int | None] = {}

        def size(event: str) -> int | None:
            if event not in resolved:
                resolved[event] = None  # a cycle, which validation refuses, ends here
                inherited = {size(parent) for parent in self._parents.get(event, [])} - {None}
                resolved[event] = sizes[event] if event in sizes else inherited.pop() if len(inherited) == 1 else None
            return resolved[event]
        for event in [*sizes, *self._parents]:
            size(event)
        return {event: bytes for event, bytes in resolved.items() if bytes is not None}


def network_links(design: dict) -> list[dict]:
    """The design's links between hosts. Without host-to-host links (`networkLinks`), every host reaches its site
    over its own lane with the site's profile, and sites reach each other over site links, as in the engine."""
    if "networkLinks" in design:
        return design["networkLinks"]
    sites = {"Local": {"latencyMs": 0.2, "bandwidthMbps": 1000}, **{site["id"]: site for site in design.get("sites", [])}}
    links = []
    for host in design["hosts"]:
        site = sites[host.get("site", "Local")]
        node = f"{SITE}{host.get('site', 'Local')}"
        links.append({"from": host["id"], "to": node, "latencyMs": site["latencyMs"], "bandwidthMbps": site["bandwidthMbps"]})
        links.append({"from": node, "to": host["id"], "latencyMs": 0, "bandwidthMbps": None})
    for link in design.get("siteLinks", []):
        links.append({"from": f"{SITE}{link['from']}", "to": f"{SITE}{link['to']}", "latencyMs": link["latencyMs"],
                      "bandwidthMbps": link["bandwidthMbps"], "bidirectional": True})
    return links


# Random streams

_WORD = 0xFFFFFFFF
_C1, _C2, _C3, _C4 = 0x239B961B, 0xAB0E9789, 0x38B34AE5, 0xA1E38B93


def _rotl(value: int, bits: int) -> int:
    return ((value << bits) | (value >> (32 - bits))) & _WORD


def _final_mix(h: int) -> int:
    h = ((h ^ (h >> 16)) * 0x85EBCA6B) & _WORD
    h = ((h ^ (h >> 13)) * 0xC2B2AE35) & _WORD
    return h ^ (h >> 16)


def _murmur128(data: bytes) -> list[int]:
    """MurmurHash3_x86_128 of `data` with seed 0, as four 32-bit words."""
    h1 = h2 = h3 = h4 = 0
    blocks = len(data) // 16
    for block in range(blocks):
        k1, k2, k3, k4 = struct.unpack_from("<4I", data, 16 * block)
        h1 ^= (_rotl((k1 * _C1) & _WORD, 15) * _C2) & _WORD
        h1 = (((_rotl(h1, 19) + h2) & _WORD) * 5 + 0x561CCD1B) & _WORD
        h2 ^= (_rotl((k2 * _C2) & _WORD, 16) * _C3) & _WORD
        h2 = (((_rotl(h2, 17) + h3) & _WORD) * 5 + 0x0BCAA747) & _WORD
        h3 ^= (_rotl((k3 * _C3) & _WORD, 17) * _C4) & _WORD
        h3 = (((_rotl(h3, 15) + h4) & _WORD) * 5 + 0x96CD1C35) & _WORD
        h4 ^= (_rotl((k4 * _C4) & _WORD, 18) * _C1) & _WORD
        h4 = (((_rotl(h4, 13) + h1) & _WORD) * 5 + 0x32AC3B17) & _WORD
    tail = data[16 * blocks:]
    k = [int.from_bytes(tail[start:start + 4], "little") for start in (0, 4, 8, 12)]
    if len(tail) > 12:
        h4 ^= (_rotl((k[3] * _C4) & _WORD, 18) * _C1) & _WORD
    if len(tail) > 8:
        h3 ^= (_rotl((k[2] * _C3) & _WORD, 17) * _C4) & _WORD
    if len(tail) > 4:
        h2 ^= (_rotl((k[1] * _C2) & _WORD, 16) * _C3) & _WORD
    if len(tail) > 0:
        h1 ^= (_rotl((k[0] * _C1) & _WORD, 15) * _C2) & _WORD
    h1, h2, h3, h4 = (h ^ len(data) for h in (h1, h2, h3, h4))
    h1 = (h1 + h2 + h3 + h4) & _WORD
    h2, h3, h4 = (h2 + h1) & _WORD, (h3 + h1) & _WORD, (h4 + h1) & _WORD
    h1, h2, h3, h4 = (_final_mix(h) for h in (h1, h2, h3, h4))
    h1 = (h1 + h2 + h3 + h4) & _WORD
    return [h1, (h2 + h1) & _WORD, (h3 + h1) & _WORD, (h4 + h1) & _WORD]


def random_stream(seed: int, run: int, identity: str) -> Callable[[], float]:
    """The simulator's random stream of `identity` in one run (random-stream.ts): a xoshiro128** generator whose state
    is the MurmurHash3 of the seed, the run and the identity, so that the platform draws the numbers the simulator
    draws. Each draw lies in (0, 1)."""
    state = _murmur128(struct.pack("<qq", int(seed), int(run)) + identity.encode("utf-16-le"))
    if not any(state):
        state[0] = 1

    def draw() -> float:
        s0, s1, s2, s3 = state
        word = (_rotl((s1 * 5) & _WORD, 7) * 9) & _WORD
        shifted = (s1 << 9) & _WORD
        s2 ^= s0
        s3 ^= s1
        s1 ^= s2
        s0 ^= s3
        s2 ^= shifted
        state[:] = [s0, s1, s2, _rotl(s3, 11)]
        return (word + 0.5) / 0x100000000
    return draw


# Failures and repairs

def exponential(mean_ms: float, draw: Callable[[], float]) -> float:
    """A random time of mean `mean_ms`, exponentially distributed, in whole ticks, as the engine draws the times to a
    failure and to a repair."""
    return ticks(-math.log1p(-draw()) * mean_ms) / TICKS_PER_MS


# A component's phases, as in the engine: it serves; it has failed (it crashed, or its host is down) and waits for a
# restart or a repair; or it is starting, and serves once its startup time has passed.
SERVING, FAILED, STARTING = "serving", "failed", "starting"


class Life:
    """One component's life on the platform. It admits and handles items only while it serves and its host is up.

    With a mean time to failure (`mttf_ms`), each time it begins serving it draws a serving time of that mean from its
    own seeded stream; when that time ends it crashes: it stops the jobs it was serving and waiting to serve, forgets
    its state, and stays down until it is restarted. A restart starts a failed component, and stops and starts a
    serving one; it does nothing to one already starting or on a host that is down. A started component serves after
    its startup time (`startup_ms`). Each phase change begins a new epoch, so that a crash or the end of a startup
    scheduled in an earlier phase no longer acts.

    It also measures, as the engine does, the time it served inside the observation window, its outages that began
    there (`crashes`: a crash, or its host failing while it was up or starting after an unnecessary restart), and the
    restarts there that did something."""

    def __init__(self, component: Component, platform: SimulatedPlatform, window: Window) -> None:
        self.component, self.platform, self.window = component, platform, window
        self.phase, self.epoch, self.host_up = SERVING, 0, True
        self.crashes = self.restarts = 0
        self.served_ms = 0  # inside the window
        self._initial_state = component.state
        self._jobs: set[asyncio.Future[Any]] = set()
        self._in_outage = False
        self._shown_serving, self._shown_since = True, platform.clock.now()
        self._draw = platform.random_stream(f"crash:{platform.origin_of(component)}")
        self._admit, self._can_admit = component.admit, component.can_admit
        component.admit = self._admit_while_serving  # type: ignore[method-assign]
        component.can_admit = lambda: self.serving and self._can_admit()  # type: ignore[method-assign]

    @property
    def serving(self) -> bool:
        return self.host_up and self.phase == SERVING

    def begin_serving(self) -> None:
        """It serves: tell the component, wake whoever waits for its room, and schedule its crash."""
        self.component.began()
        contextvars.Context().run(studio_framework.spawn, self._wake_waiting())
        if self.component.mttf_ms is not None:
            epoch = self.epoch
            self.platform.later(exponential(self.component.mttf_ms, self._draw),
                                lambda: self.epoch == epoch and self.crash())

    def crash(self) -> None:
        self._account()
        self._begin_outage()
        self._enter(FAILED)
        self._stop()

    def host_failed(self) -> None:
        self._account()
        if not self._in_outage:  # one already down stays in its outage
            self._begin_outage()
        self.host_up = False
        self._enter(FAILED)
        self._stop()

    def host_repaired(self) -> None:
        self._account()
        self.host_up = True
        self._enter(SERVING if self.component.startup_ms == 0 else STARTING)
        self._start()

    def restart(self) -> None:
        if not self.host_up or self.phase == STARTING:
            return
        was_serving = self.phase == SERVING
        self._account()
        if self.window.contains(self.platform.clock.now()):
            self.restarts += 1
        self._enter(SERVING if self.component.startup_ms == 0 else STARTING)
        if was_serving:  # an unnecessary restart stops what it was doing
            self._stop()
        self._start()

    def availability(self, end_ms: int) -> float:
        """The share of the observation window, cut at `end_ms` (the end of the run), in which it served."""
        self._account(end_ms)
        length = min(self.window.end_ms, end_ms) - self.window.start_ms
        return self.served_ms / length if length > 0 else 0

    def _start(self) -> None:
        """Serve now, without a startup time; otherwise once the startup time has passed."""
        if self.phase == SERVING:
            self.begin_serving()
            return
        epoch = self.epoch

        def started() -> None:
            if self.epoch == epoch:
                self._account()
                self._enter(SERVING)
                self.begin_serving()
        self.platform.later(self.component.startup_ms, started)

    def _stop(self) -> None:
        """Stop serving: the component is told, its jobs end unfinished, its state is the initial one again, and its
        routing policies forget what they remembered."""
        self.component.stopped()
        self.component.state = self._initial_state
        for output in vars(self.component).values():
            policy = routing_of(output) if isinstance(output, Output) else None
            if policy is not None:
                policy.reset()
        for job in list(self._jobs):
            job.cancel()

    def _admit_while_serving(self, handler: Any, item: Any, resumes: bool = False) -> asyncio.Future[Any]:
        """Admit an item while serving; one that reaches it while it does not serve, such as a timer's, is dropped."""
        if not self.serving:
            dropped = self.platform.loop.create_future()
            dropped.set_result(None)
            return dropped
        job = self._admit(handler, item, resumes)
        self._jobs.add(job)
        job.add_done_callback(self._jobs.discard)
        host = self.platform.host_of(self.component)
        if host is not None:
            job.add_done_callback(lambda _: host.lanes.ended(self.component))
        return job

    async def _wake_waiting(self) -> None:
        """Whoever waits for room at the component looks again, now that it serves."""
        room = self.component._room
        async with room:
            room.notify_all()

    def _enter(self, phase: str) -> None:
        self.phase = phase
        self.epoch += 1
        self._shown_serving = self.serving
        if self.serving:
            self._in_outage = False
        self.platform.serving_changed()

    def _begin_outage(self) -> None:
        self._in_outage = True
        if self.window.contains(self.platform.clock.now()):
            self.crashes += 1

    def _account(self, now: int | None = None) -> None:
        """Add the serving time inside the window since the last change, until now."""
        now = self.platform.clock.now() if now is None else now
        if self._shown_serving:
            self.served_ms += max(0, min(now, self.window.end_ms) - max(self._shown_since, self.window.start_ms))
        self._shown_since = now


# Hosts and the platform

class Lanes:
    """A host's processor lanes: at most `slots` jobs work at once. As in the simulator, a job that arrives at a free
    lane takes it at once; a lane that frees goes, once the job that held it has gone on as far as it can, to the
    waiting item admitted first: one whose job waits for a lane, or the next item of a component that handles none."""

    def __init__(self, slots: int, components: list[Component]) -> None:
        self.free = slots
        self.components = components
        self._waiting: list[tuple[int, int, asyncio.Future[None]]] = []
        self._kept: dict[Component, int] = {}  # a lane kept for a component's next item, by its admission number
        self._sequence = itertools.count()
        self._deciding = False

    @contextlib.asynccontextmanager
    async def held_by(self, component: Component) -> Any:
        """A lane, held while the component works on its item."""
        await self._acquire(component)
        try:
            yield
        finally:
            self._release()

    async def _acquire(self, component: Component) -> None:
        if self._kept.get(component) == component.admission_order:
            del self._kept[component]
            return
        if self.free > 0 and not self._waiting and not self._deciding:
            self.free -= 1
            return
        granted = asyncio.get_running_loop().create_future()
        heappush(self._waiting, (component.admission_order, next(self._sequence), granted))
        try:
            await granted
        except asyncio.CancelledError:
            if granted.done() and not granted.cancelled():  # the lane came as the job was stopped: pass it on
                self._release()
            raise

    def _release(self) -> None:
        self.free += 1
        if not self._deciding:
            self._deciding = True
            asyncio.get_running_loop().call_soon(self._decide)

    def _decide(self) -> None:
        self._deciding = False
        while self.free > 0:
            while self._waiting and self._waiting[0][2].done():  # one stopped while it waited has left
                heappop(self._waiting)
            heads = [(order, component) for component in self.components if component not in self._kept
                     for order in [component.next_admission()] if order is not None]
            head = min(heads, default=None, key=lambda each: each[0])
            if head is not None and (not self._waiting or head[0] < self._waiting[0][0]):
                self._kept[head[1]] = head[0]
            elif self._waiting:
                heappop(self._waiting)[2].set_result(None)
            else:
                return
            self.free -= 1

    def ended(self, component: Component) -> None:
        """A job of the component ended, or the component stopped: a lane kept for an item it will not work on is
        free again."""
        kept = self._kept.get(component)
        if kept is not None and (kept <= component.admission_order or component.next_admission() != kept):
            del self._kept[component]
            self._release()


class SimulatedHost:
    """A host: it runs components with `queue` waiting places each, and its `slots` processor lanes are shared by all
    of them, so that at most `slots` of their jobs work at once."""

    def __init__(self, name: str, *, slots: int = 1, mttf_ms: float | None = None, mttr_ms: float | None = None) -> None:
        self.name, self.slots, self.mttf_ms, self.mttr_ms = name, slots, mttf_ms, mttr_ms
        self.platform: SimulatedPlatform | None = None
        self.components: list[Component] = []
        self.lanes = Lanes(slots, self.components)
        self.up = True
        self._repaired: list[asyncio.Future[None]] = []

    async def until_up(self) -> None:
        """Wait until the host is up, in the order of those waiting."""
        if not self.up:
            repaired = asyncio.get_running_loop().create_future()
            self._repaired.append(repaired)
            await repaired

    def repaired(self) -> None:
        waiting, self._repaired = self._repaired, []
        for each in waiting:
            each.done() or each.set_result(None)

    def run(self, component: Component, queue: int = 0) -> Component:
        component.waiting_places = queue
        component.platform = self.platform
        self.components.append(component)
        return component


class SimulatedPlatform:
    """The platform one run of a design runs on: its hosts by name, the clock, restarts, the network between hosts,
    and one seeded random stream per component (from the experiment's seed, the run and the component's name)."""

    def __init__(self, hosts: dict[str, dict], *, seed: int, run: int, network: list[dict] | None = None,
                 event_sizes: dict[str, int] | None = None) -> None:
        self.loop = SimulatedLoop()
        self.clock = SimulatedClock(self.loop)
        self.hosts = {name: SimulatedHost(name, **settings) for name, settings in hosts.items()}
        for host in self.hosts.values():
            host.platform = self
        self.network = Network(network or [], event_sizes or {})
        self.seed, self.run = seed, run
        self.lives: dict[Component, Life] = {}
        self.on_serving_changed: Callable[[], None] | None = None
        self.names: dict[Component, str] = {}
        self.origins: dict[str, str] = {}
        self._streams: dict[Component, Callable[[], float]] = {}
        self._host_streams: dict[str, Callable[[], float]] = {}
        self._hosts_of: dict[Component, SimulatedHost | None] = {}

    def host(self, name: str) -> SimulatedHost:
        return self.hosts[name]

    def host_of(self, component: Component) -> SimulatedHost | None:
        if component not in self._hosts_of:
            self._hosts_of.update({each: host for host in self.hosts.values() for each in host.components})
            self._hosts_of.setdefault(component, None)  # a component no host runs
        return self._hosts_of[component]

    def name_of(self, component: Component) -> str:
        """The component's occurrence name in the design, or else its host and place there."""
        if component in self.names:
            return self.names[component]
        host = self.host_of(component)
        return f"{host.name}/{host.components.index(component)}" if host else type(component).__name__

    def origin_of(self, component: Component) -> str:
        """The name the component's random streams are seeded by: as the simulator's, its occurrence name, or the
        stream a replica was given (`streamId`)."""
        name = self.name_of(component)
        return self.origins.get(name, name)

    def begin(self, window: Window) -> None:
        """Every component on a host begins serving, and every host that can fail begins its first up time."""
        for host in self.hosts.values():
            for component in host.components:
                self.lives[component] = Life(component, self, window)
        for life in self.lives.values():
            life.begin_serving()
        for host in self.hosts.values():
            self._schedule_host_change(host)

    def serves(self, component: Component) -> bool:
        """Whether the component serves: its host is up and it has neither failed nor is starting."""
        return self.lives[component].serving

    def restart(self, component: Component) -> float:
        """Start the component again: a failed one serves after its startup time, which this returns. A serving one
        stops what it is doing and starts too; one starting, or on a host that is down, is left as it is."""
        self.lives[component].restart()
        return component.startup_ms

    def later(self, ms: float, action: Callable[[], None]) -> None:
        """Run one of the platform's own actions in `ms` milliseconds. It works for no request."""
        self.clock.after(ms, lambda: contextvars.Context().run(action))

    def serving_changed(self) -> None:
        if self.on_serving_changed is not None:
            self.on_serving_changed()

    def _schedule_host_change(self, host: SimulatedHost) -> None:
        """The host's next failure while it is up, or its next repair while it is down, if it has that mean time."""
        mean = host.mttf_ms if host.up else host.mttr_ms
        if mean is not None:
            draw = self.random_for_host(host)
            self.later(exponential(mean, draw), lambda: self._change_host(host))

    def _change_host(self, host: SimulatedHost) -> None:
        """The host fails or is repaired: its components stop with it, and start again, each after its startup time."""
        host.up = not host.up
        for component in host.components:
            if host.up:
                self.lives[component].host_repaired()
            else:
                self.lives[component].host_failed()
        if host.up:
            host.repaired()
        self.serving_changed()  # a request's path may cross the host
        self._schedule_host_change(host)

    def random_for_host(self, host: SimulatedHost) -> Callable[[], float]:
        if host.name not in self._host_streams:
            self._host_streams[host.name] = self.random_stream(f"host:{host.name}")
        return self._host_streams[host.name]

    def random_for(self, component: Component) -> Callable[[], float]:
        if component not in self._streams:
            self._streams[component] = self.random_stream(f"instance:{self.origin_of(component)}")
        return self._streams[component]

    def random_stream(self, identity: str) -> Callable[[], float]:
        """This run's stream of `identity`, the simulator's: such as "instance:decoder", which draws a component's
        outcomes, "crash:decoder", "host:Rack", "workload:frames" or "route:receiver.dispatch"."""
        return random_stream(self.seed, self.run, identity)

    def slot(self, component: Component) -> Any:
        """One of the component's host's processor lanes, held while the component works."""
        host = self.host_of(component)
        return host.lanes.held_by(component) if host else contextlib.nullcontext()

    async def transit(self, sender: Component | None, receiver: Component, item: Any) -> None:
        """The network's time for an item between the hosts of its sender and receiver; none on one host. None
        stands for a control frame, such as a call's settlement, which has no size."""
        start, end = self.host_of(sender) if sender else None, self.host_of(receiver)
        if start is None or end is None or start is end:
            return
        size = 0 if item is None else self.network.size(getattr(item, "event", None) or type(item).__name__)
        for lane in self.network.route(start.name, end.name, size):
            if lane.device is not None:
                await self.hosts[lane.device].until_up()  # an item waits on a lane whose sending host is down
            await asyncio.sleep(lane.cross(self.clock.now(), size) / 1000)

    def simulate(self, start: Callable[[], None], *, until_ms: int, max_events: float = math.inf) -> bool:
        return self.loop.simulate(start, until_ms=until_ms, max_events=max_events)


class NotWritten(Exception):
    """A handler the student has not written yet: it raised `NotImplementedError`."""

    @classmethod
    def of(cls, error: NotImplementedError, steps: dict[str, int]) -> NotWritten:
        """Name the method that raised `error`, its class, its file and, if known, the tutorial step."""
        trace = error.__traceback__
        while trace.tb_next is not None:
            trace = trace.tb_next
        frame = trace.tb_frame
        owner = type(frame.f_locals.get("self")).__name__
        file = Path(frame.f_code.co_filename).name
        step = f" (step {steps[owner]})" if owner in steps else ""
        written = cls(f"{owner}.{frame.f_code.co_name} is not written yet. Write it in {file}{step}.")
        written.owner = owner
        return written


class Stopped(Exception):
    """The run was stopped from outside, by the tutorial's Stop button, which raises KeyboardInterrupt in whatever
    Python runs: the message names the handler that was running, so a handler that never returns is found."""

    @classmethod
    def of(cls, interrupt: KeyboardInterrupt) -> Stopped:
        """Name the innermost method of a design's component in `interrupt`'s traceback, with its file and line."""
        running = None
        trace = interrupt.__traceback__
        while trace is not None:
            owner = trace.tb_frame.f_locals.get("self")
            if isinstance(owner, studio_framework.Component) and Path(trace.tb_frame.f_code.co_filename).stem not in _FIXED:
                running = trace
            trace = trace.tb_next
        if running is None:
            return cls("Stopped by the Stop button.")
        frame = running.tb_frame
        return cls(f"Stopped while {type(frame.f_locals['self']).__name__}.{frame.f_code.co_name} was running "
                   f"({Path(frame.f_code.co_filename).name}, line {running.tb_lineno}).")


# The modules of the framework and the platform, which hold no design's code.
_FIXED = {"studio_framework", "studio_platform", "studio_checks"}


# Workloads and measurements

@dataclass(eq=False)
class Request:
    """The item a workload's arrival hands its target: it carries the request's id and class, and its event type,
    whose size the network uses."""

    request_id: str
    request_class: str | None
    event: str | None


def event_of(item: Any) -> str:
    """The event type of an item: the one its class declares (`event`), else its class's name."""
    return getattr(item, "event", None) or type(item).__name__


# The request whose work is running: tasks started from an arrival's work inherit it.
_working_for: ContextVar[Request | None] = ContextVar("working_for", default=None)


def current_request() -> Request | None:
    """The request whose work is running, if any: an arrival's, which every task and timer started from its work
    inherits. A new event for an item a timer delivers (which carries no request) belongs to it."""
    return _working_for.get()


@dataclass
class Arrival:
    """What a run knows of one request: when it arrived, whether inside the observation window (its cohort), when it
    completed, how many tasks still work for it, and whether it was lost: its last work ended before it completed."""

    workload: str
    arrived_ms: float
    cohort: bool
    completed_ms: float | None = None
    working: int = 0
    lost: bool = False
    asserted: list[int] = field(default_factory=list)  # per assertion of its workload, the outputs it counted

    def work_ended(self) -> None:
        """One task working for it ended; with none left and no completion, it is lost, as in the engine."""
        self.working -= 1
        if self.working == 0 and self.completed_ms is None:
            self.lost = True


@dataclass
class Window:
    """The observation window: requests that arrive inside it are measured."""

    start_ms: int
    end_ms: int

    def contains(self, ms: int) -> bool:
        return self.start_ms <= ms < self.end_ms


def _owner(port: str) -> str:
    return port.split(".")[0]


def _phase(role: dict) -> str:
    return role.get("phase", "request")


class Paths:
    """Whether a request can get from a workload's target to its completion: a path of ports, each on a component that
    serves, as the engine's structural readiness (reachability.ts). A path follows each handler's possible outcomes to
    their outputs and timers, each connection, and each connector's legs; a call's way back opens once its callee can
    reach its response, and a join's output once every branch is reached. A step between two hosts is open only while
    every host its network route passes through is up (`via`, the hosts between two ports)."""

    def __init__(self, design: dict, via: Callable[[str, str], list[str] | None] = lambda start, end: []) -> None:
        self.via = via
        self.edges: dict[str, list[tuple[str, str | None, list[str]]]] = {}
        self.joins: dict[str, list[tuple[list[str], str, list[str]]]] = {}
        self.calls: list[tuple[str, str, list[tuple[str, str, list[str]]]]] = []
        types = {type["id"]: type for type in design.get("types", [])}
        for instance in design["instances"]:
            for handler in types.get(instance["type"], {}).get("handlers", []):
                for outcome in handler.get("outcomes", []):
                    if outcome.get("probability", 1) > 0:
                        ends = outcome.get("emit", []) + [timer["input"] for timer in outcome.get("timers", [])]
                        for end in ends:
                            self._join(f"{instance['id']}.{handler['input']}", f"{instance['id']}.{end}", hops=False)
        for link in design.get("connections", []):
            self._join(link["from"], link["to"])
        connector_types = {type["id"]: type for type in design.get("connectorTypes", [])}
        for connector in design.get("connectorInstances", []):
            self._add_connector(connector, connector_types[connector["type"]])

    def _join(self, start: str, end: str, topic: str | None = None, hops: bool = True) -> None:
        """A step from `start` to `end`; none where no network route joins their hosts."""
        hosts = self.via(start, end) if hops else []
        if hosts is not None:
            self.edges.setdefault(start, []).append((end, topic, hosts))

    def _add_connector(self, connector: dict, type: dict) -> None:
        roles = {role["id"]: role for role in type["roles"]}
        ends = [(each["endpoint"], roles[each["role"]], each.get("match")) for each in connector["attachments"]]
        senders = [(end, role) for end, role, _ in ends if role["direction"] == "input"]
        receivers = [(end, role, match) for end, role, match in ends if role["direction"] == "output"]
        if type["kind"] == "correlated-join" or any(each.get("element") == "join" for each in type.get("elements", [])):
            if len(senders) >= 2 and receivers:
                branches, after = [end for end, _ in senders], receivers[0][0]
                routes = [self.via(branch, after) for branch in branches]
                if any(route is None for route in routes):
                    return
                gate = (branches, after, [host for route in routes for host in route])
                for branch in gate[0]:
                    self.joins.setdefault(branch, []).append(gate)
        elif any(role.get("phase") == "reply" for _, role, _ in ends):
            callee = next((end for end, role, _ in receivers if _phase(role) == "request"), None)
            response = next((end for end, role in senders if _phase(role) == "reply" and callee
                             and _owner(end) == _owner(callee)), None)
            returns = {_owner(end): end for end, role, _ in receivers if _phase(role) == "reply"}
            callers = [(end, returns[_owner(end)]) for end, role in senders
                       if _phase(role) == "request" and _owner(end) in returns]
            if callee and response:
                routes = [(request, returning, self.via(request, callee), self.via(response, returning))
                          for request, returning in callers]
                carried = [(request, returning, there + back) for request, returning, there, back in routes
                           if there is not None and back is not None]
                self.calls.append((callee, response, carried))
                for request, _ in callers:
                    self._join(request, callee)
        else:
            for start, _ in senders:
                for end, _, match in receivers:
                    self._join(start, end, match)

    def reaches(self, target: str, completion: str, serves: Callable[[str], bool], topic: str | None,
                up: Callable[[str], bool] = lambda host: True) -> bool:
        """Whether a path joins `target` to `completion` through components that serve (`serves`, by instance id)
        and over hosts that are up (`up`, by host)."""
        replies: dict[str, list[tuple[str, str | None, list[str]]]] = {}

        def path(start: str, finish: str) -> bool:
            seen, pending = {start}, [start]
            while pending:
                port = pending.pop()
                if not serves(_owner(port)):
                    continue
                if port == finish:
                    return True
                for branches, after, hosts in self.joins.get(port, []):
                    if after not in seen and all(map(up, hosts)) and all(
                            each in seen and serves(_owner(each)) for each in branches):
                        seen.add(after)
                        pending.append(after)
                for after, subscription, hosts in self.edges.get(port, []) + replies.get(port, []):
                    if after not in seen and (subscription is None or subscription == topic) and all(map(up, hosts)):
                        seen.add(after)
                        pending.append(after)
            return False

        waiting = list(self.calls)
        changed = True
        while changed:  # a callee may need a nested call's reply before it can reply itself
            changed = False
            for call in list(waiting):
                callee, response, callers = call
                if path(callee, response):
                    waiting.remove(call)
                    changed = True
                    for request, returning, hosts in callers:
                        if all(map(up, hosts)):
                            replies.setdefault(request, []).append((returning, None, []))
        return path(target, completion)


@dataclass
class Readiness:
    """Whether a workload's requests can complete, over time: the share of the run in which they could is the
    workload's availability, as in the engine."""

    ready: bool
    up_ms: int = 0
    since_ms: int = 0

    def change(self, ready: bool, now: int) -> None:
        if ready != self.ready:
            if self.ready:
                self.up_ms += now - self.since_ms
            self.ready, self.since_ms = ready, now

    def availability(self, end_ms: int) -> float:
        up = self.up_ms + (end_ms - self.since_ms if self.ready else 0)
        return up / end_ms if end_ms > 0 else 0


_WORDS = re.compile(r"[A-Z]+(?![a-z])\d*|[A-Z]?[a-z]+\d*|\d+")


def member_name(port_id: str) -> str:
    """The Python name of a port, as the Code view names it: snake case, with `_` after a keyword."""
    name = "_".join(word.lower() for word in _WORDS.findall(port_id))
    return f"{name}_" if keyword.iskeyword(name) else name


def routing_of(output: Output) -> Any:
    """The routing policy an output dispatches by, if it dispatches: its own, or the capacity policy of a
    dispatch without one."""
    line = output.lines.get(studio_framework.Dispatch)
    return line.routing if line is not None else output.routing


class Live(studio_framework.Observed):
    """Live telemetry, as the simulator observes a receiver at the moment of choosing: eligible while it
    serves, with room when it can admit an item, its waiting items and its load as they are."""

    def __init__(self, platform: SimulatedPlatform, feedback_ms: float = 0) -> None:
        self.platform, self.feedback_ms = platform, feedback_ms

    def eligible(self, receiver: Any) -> bool:
        return self.platform.serves(studio_framework.component_of(receiver))


class Blind(studio_framework.Observed):
    """Blind telemetry: every receiver counts as eligible, and nothing is known of its room, queue or load."""

    def __init__(self, platform: SimulatedPlatform, feedback_ms: float = 0) -> None:
        self.feedback_ms = feedback_ms

    def admissible(self, receiver: Any) -> bool:
        return False

    def queue_length(self, receiver: Any) -> None:
        return None

    def load(self, receiver: Any) -> None:
        return None


class Run:
    """One run of an experiment: it drives the workloads' arrivals and measures what the Studio compares."""

    def __init__(self, platform: SimulatedPlatform, design: dict, window: Window,
                 components: dict[str, str] | None = None, ports: dict[str, str] | None = None) -> None:
        self.platform, self.design, self.window = platform, design, window
        self.components, self.ports = components, ports
        self.arrivals: dict[str, Arrival] = {}
        self.admitted = {instance["id"]: 0 for instance in design["instances"]}
        self.occurrences: dict[str, Component] = {}
        self.paths = Paths(design, self._via)
        self.readiness: dict[str, Readiness] = {}
        self.ended_ms = design["experiment"]["horizonMs"]
        self._gaps: dict[str, Callable[[], float]] = {}
        self._mixes: dict[str, Callable[[], float]] = {}
        self._event_classes: dict[str | None, type | None] = {}
        self.event_types = EventTypes(design.get("eventTypes"))
        platform.loop.on_task = self._started

    def start(self, build_system: Callable[[SimulatedPlatform], Any]) -> None:
        """Build the system, let every component begin serving, and start the workloads' arrivals."""
        studio_framework._running.clear()
        system = build_system(self.platform)
        self.occurrences = occurrences = self._occurrences(system)
        self.platform.names = {component: id for id, component in occurrences.items()}
        self.platform.origins = {each["id"]: each.get("streamId", each["id"]) for each in self.design["instances"]}
        for id, component in occurrences.items():
            self._count_admissions(id, component)
            self._seed_routing(id, component)
        for workload in self.design["workloads"]:
            self._watch_completion(workload, occurrences)
            self._watch_assertions(workload, occurrences)
        self.platform.begin(self.window)
        self.readiness = {workload["id"]: Readiness(self._ready(workload)) for workload in self.design["workloads"]}
        self.platform.on_serving_changed = self._update_readiness
        for workload in self.design["workloads"]:
            self._schedule_arrival(workload, occurrences, 0)

    def _occurrences(self, system: Any) -> dict[str, Component]:
        """The design's instances by id. With `components`, each is where that map says the wiring keeps it: a path
        of attributes, such as "outer.inner.work", from the occurrences the wiring returns by name. Without it, a
        host's components in the order the wiring ran them, which is the order the design lists that host's
        instances."""
        if self.components is not None:
            return {id: self._kept(system, id, path) for id, path in self.components.items()}
        found = {}
        for host in self.platform.hosts.values():
            declared = [instance["id"] for instance in self.design["instances"] if instance["host"] == host.name]
            found.update(zip(declared, host.components))
        return found

    def _seed_routing(self, id: str, component: Component) -> None:
        """Each routing policy of the component draws from its route's stream, "route:{origin}.{output}", and
        observes its receivers as the route's telemetry reports them: live, as they are now, or blind (every one
        eligible, none known to have room, no queue or load known). A route that states no telemetry observes blind,
        as the simulator resolves it; a dispatch without a route observes live."""
        type_id = next(each["type"] for each in self.design["instances"] if each["id"] == id)
        type = next((each for each in self.design.get("types", []) if each["id"] == type_id), {})
        ports = {member_name(port["id"]): port["id"] for port in type.get("outputs", [])}
        for name, output in vars(component).items():
            policy = routing_of(output) if isinstance(output, Output) else None
            if policy is None:
                continue
            port = ports.get(name, name)
            route = next((each for each in type.get("routes", []) if each["output"] == port), None)
            telemetry = route.get("telemetry", {"kind": "blind"}) if route else {"kind": "live"}
            policy.draw = self.platform.random_stream(f"route:{self.platform.origins.get(id, id)}.{port}")
            policy.observed = (Blind if telemetry["kind"] == "blind" else Live)(self.platform,
                                                                                telemetry.get("terminalDelayMs", 0))

    @staticmethod
    def _kept(system: Any, id: str, path: str) -> Component:
        first, *rest = path.split(".")
        found = system.get(first) if isinstance(system, dict) else None
        for name in rest:
            found = getattr(found, name, None)
        if not isinstance(found, Component):
            raise LookupError(f"The component {id} is not at {path} in what the wiring returns.")
        return found

    def _count_admissions(self, id: str, component: Component) -> None:
        """Count each item the component admits for a request of the observation window."""
        admit = component.admit

        def counted(handler: Any, item: Any, resumes: bool = False) -> Any:
            arrival = self._arrival_of(item)
            if arrival is not None and arrival.cohort:
                self.admitted[id] += 1
            return admit(handler, item, resumes)
        component.admit = counted  # type: ignore[method-assign]

    def _watch_completion(self, workload: dict, occurrences: dict[str, Component]) -> None:
        """A request completes the first time an item of it is sent on the workload's completion output; with a
        completion type (`completionEvent`), only an item of that type or a subtype of it completes it."""
        output = self._port(occurrences, workload["completion"], self._named(workload["completion"], member_name))
        completes = workload.get("completionEvent")

        async def reached(item: Any) -> None:
            arrival = self._arrival_of(item)
            if completes is not None and not self.event_types.is_a(event_of(item), completes):
                return
            if arrival is not None and arrival.workload == workload["id"] and arrival.completed_ms is None:
                arrival.completed_ms = self.platform.clock.now()
        output.sinks.insert(0, reached)

    def _watch_assertions(self, workload: dict, occurrences: dict[str, Component]) -> None:
        """Count, for each assertion of the workload, the items of each of its requests sent on the assertion's
        output, within its time if it has one."""
        for index, assertion in enumerate(workload.get("assertions", [])):
            address = assertion["output"]
            output = self._port(occurrences, address, self._named(address, member_name))

            async def counted(item: Any, index: int = index, within: float | None = assertion.get("withinMs")) -> None:
                arrival = self._arrival_of(item)
                now = self.platform.clock.now()
                if arrival is not None and arrival.workload == workload["id"] and (
                        within is None or now <= arrival.arrived_ms + within):
                    arrival.asserted[index] += 1
            output.sinks.insert(0, counted)

    def _successful(self, arrival: Arrival, workload: dict) -> bool:
        """Whether a request's workload assertions hold, as the engine judges them at the end of a run: each output
        it names was sent on exactly its count of times, within its time, which must end by the horizon."""
        horizon = self.design["experiment"]["horizonMs"]
        return all((assertion.get("withinMs") is None or arrival.arrived_ms + assertion["withinMs"] <= horizon)
                   and count == assertion["count"]
                   for assertion, count in zip(workload.get("assertions", []), arrival.asserted))

    def _schedule_arrival(self, workload: dict, occurrences: dict[str, Component], count: int,
                          last: float = 0) -> None:
        """The workload's next arrival, as the engine schedules it: once at its start, periodically from its start,
        or with exponential gaps of mean `intervalMs` (poisson) from the last arrival's exact time, `last`; none at
        or after `untilMs`. It arrives at the whole tick nearest that time."""
        schedule, start, until = workload["schedule"], workload["startMs"], workload.get("untilMs")
        if schedule == "once" and count > 0:
            return
        time = start
        if schedule == "periodic":
            time = start + count * workload["intervalMs"]
        if schedule == "poisson":
            gap = -math.log1p(-self._random_of(workload)()) * workload["intervalMs"]
            time = (last if count else start) + gap
        if until is not None and until <= time:
            return

        def arrive() -> None:
            self._arrive(workload, occurrences, count + 1)
            self._schedule_arrival(workload, occurrences, count + 1, time)
        self.platform.loop.call_last(time, arrive, ARRIVAL)

    def _ready(self, workload: dict) -> bool:
        serves = lambda id: id in self.occurrences and self.platform.serves(self.occurrences[id])  # noqa: E731
        return self.paths.reaches(workload["target"], workload["completion"], serves, workload.get("requestClass"),
                                  lambda host: self.platform.hosts[host].up)

    def _via(self, start: str, end: str) -> list[str] | None:
        """The hosts the network route from the port `start` to the port `end` passes through, for the size of the
        start port's event; none on one host, and None when no route joins the two hosts."""
        hosts = {each["id"]: each["host"] for each in self.design["instances"]}
        first, last = hosts.get(_owner(start)), hosts.get(_owner(end))
        if first is None or last is None or first == last:
            return []
        event = self._event_of(*start.split("."), outputs=True)
        size = self.platform.network.size(event) if event else Network.default_size
        try:
            lanes = self.platform.network.route(first, last, size)
        except RuntimeError:  # no route: nothing ever crosses
            return None
        return [host for lane in lanes for host in lane.hosts]

    def _update_readiness(self) -> None:
        """A component began or stopped serving: whether each workload's requests can complete may have changed."""
        for workload in self.design["workloads"]:
            self.readiness[workload["id"]].change(self._ready(workload), self.platform.clock.now())

    def _arriving_event(self, workload: dict) -> str | None:
        """The event type of an arriving request, as the engine draws it: with two or more types in the workload's
        arrival mix, one draw on its own stream, "workload-mix:{id}", against the shares in mix order; one type is
        that type; with no mix, the target port's type."""
        mix = workload.get("mix") or []
        if not mix:
            return self._event_of(*workload["target"].split("."))
        if len(mix) == 1:
            return mix[0]["event"]
        if workload["id"] not in self._mixes:
            self._mixes[workload["id"]] = self.platform.random_stream(f"workload-mix:{workload['id']}")
        threshold = self._mixes[workload["id"]]()
        for entry in mix:
            threshold -= entry["share"]
            if threshold < 0:
                return entry["event"]
        return mix[-1]["event"]

    def _arriving_item(self, request: Request) -> Any:
        """What an arrival hands its target: an event of the program's class for the request's type (events.py), so
        that a guard's `isinstance` and a send that passes it on see its type; the request itself where the program
        has no such class."""
        if request.event not in self._event_classes:
            module = sys.modules.get("events")
            classes = [each for each in vars(module).values() if isinstance(each, type)
                       and getattr(each, "event", None) == request.event] if module is not None else []
            self._event_classes[request.event] = classes[0] if classes else None
        made = self._event_classes[request.event]
        return request if made is None else made(request.request_id, request.request_class)

    def _random_of(self, workload: dict) -> Callable[[], float]:
        """The workload's own seeded stream, from which its exponential gaps are drawn."""
        if workload["id"] not in self._gaps:
            self._gaps[workload["id"]] = self.platform.random_stream(f"workload:{workload['id']}")
        return self._gaps[workload["id"]]

    def _arrive(self, workload: dict, occurrences: dict[str, Component], number: int) -> None:
        """Hand a new request to the workload's target, which rejects it when it has no room."""
        handler = self._port(occurrences, workload["target"],
                             self._named(workload["target"], lambda port: f"on_{member_name(port)}"))
        id, port = workload["target"].split(".")
        component = occurrences[id]
        now = self.platform.clock.now()
        request = Request(f"{workload['id']}:{number}", workload.get("requestClass"), self._arriving_event(workload))
        self.arrivals[request.request_id] = Arrival(workload["id"], now, self.window.contains(now),
                                                    asserted=[0] * len(workload.get("assertions", [])))
        working = _working_for.set(request)
        try:
            if component.can_admit():
                component.admit(handler, self._arriving_item(request))
            else:  # rejected: no work ever began for it
                self.arrivals[request.request_id].lost = True
        finally:
            _working_for.reset(working)

    def _named(self, address: str, default: Callable[[str], str]) -> Callable[[str], str]:
        """How the code names the port at `address`: as `ports` says, or else by the Code view's default naming."""
        return (lambda port: self.ports[address]) if self.ports is not None and address in self.ports else default

    @staticmethod
    def _port(occurrences: dict[str, Component], address: str, named: Callable[[str], str]) -> Any:
        """The port at `address`, "instance.port": the member of the instance's component that `named` names."""
        id, port = address.split(".")
        member = getattr(occurrences.get(id), named(port), None)
        if member is None:
            raise LookupError(f"The workload's port {address} is not {named(port)} of a component the wiring ran.")
        return member

    def _event_of(self, instance_id: str, port: str, outputs: bool = False) -> str | None:
        """The event type of an instance's input port, or of its input or output port with `outputs`."""
        type_id = next(instance["type"] for instance in self.design["instances"] if instance["id"] == instance_id)
        for type in self.design.get("types", []):
            if type["id"] == type_id:
                ports = type.get("inputs", []) + (type.get("outputs", []) if outputs else [])
                return next((each["event"] for each in ports if each["id"] == port), None)
        return None

    def _arrival_of(self, item: Any) -> Arrival | None:
        """The request an item belongs to: by its request id, or else by the work it was sent from."""
        request = item if isinstance(item, Request) else _working_for.get()
        key = getattr(item, "request_id", None) or (request.request_id if request else None)
        return self.arrivals.get(key)

    def _started(self, task: asyncio.Task[Any]) -> None:
        """A task started from a request's work works for that request until it ends, also when it is stopped (a
        crash). A task cancelled when the run ends at the horizon does not end its work: the request is still in
        flight there, not lost."""
        request = _working_for.get()
        arrival = self.arrivals.get(request.request_id) if request else None
        if arrival is not None:
            arrival.working += 1
            loop = self.platform.loop
            task.add_done_callback(lambda ended: None if ended.cancelled() and loop.draining else arrival.work_ended())

    def measured(self) -> dict:
        """This run's measurements: per workload, its requests of the window that completed, its completions in the
        window per second (of requests whose workload assertions hold), their mean latency, its requests lost (their last work ended before they completed;
        those still in flight at the horizon are not lost), and its availability (the share of the run in which its
        requests could complete); per instance, the items it admitted for requests of the window, its availability (the
        share of the window in which it served), and its crashes and restarts in the window."""
        window_s = (min(self.window.end_ms, self.ended_ms) - self.window.start_ms) / 1000
        workloads = {}
        for workload in self.design["workloads"]:
            mine = [each for each in self.arrivals.values() if each.workload == workload["id"]]
            cohort = [each for each in mine if each.cohort]
            done = [each for each in cohort if each.completed_ms is not None]
            in_window = [each for each in mine if each.completed_ms is not None and self.window.contains(each.completed_ms)
                         and self._successful(each, workload)]
            latencies = [each.completed_ms - each.arrived_ms for each in done]
            workloads[workload["id"]] = {
                "completed": len(done),
                "throughputPerSecond": len(in_window) / window_s if window_s > 0 else 0,
                "meanLatencyMs": sum(latencies) / len(latencies) if latencies else None,
                "lost": sum(1 for each in cohort if each.lost and each.completed_ms is None),
                "availability": self.readiness[workload["id"]].availability(self.ended_ms),
            }
        instances = {}
        for id, count in self.admitted.items():
            life = self.platform.lives[self.occurrences[id]]
            instances[id] = {"admitted": count, "availability": life.availability(self.ended_ms),
                             "crashes": life.crashes, "restarts": life.restarts}
        return {"workloads": workloads, "instances": instances}


def _mean(values: list[float | None]) -> float | None:
    present = [value for value in values if value is not None]
    return sum(present) / len(present) if present else None


def _averaged(runs: list[dict]) -> dict:
    """Each measurement's mean over the runs; a mean latency over the runs that completed a request."""
    return {kind: {id: {metric: _mean([run[kind][id][metric] for run in runs]) for metric in runs[0][kind][id]}
                   for id in runs[0][kind]} for kind in ("workloads", "instances")}


def _hosts(design: dict) -> dict[str, dict]:
    return {host["id"]: {"slots": host.get("slots", 1), "mttf_ms": host.get("mttfMs"), "mttr_ms": host.get("mttrMs")}
            for host in design["hosts"]}


def run_experiment(build_system: Callable[[SimulatedPlatform], Any], design: dict, *, max_events: int = 2_000_000,
                   steps: dict[str, int] | None = None, hosts: dict[str, dict] | None = None,
                   components: dict[str, str] | None = None, ports: dict[str, str] | None = None) -> dict:
    """Run the design's experiment: its runs (`replications`) to the horizon, each on a platform of its own, built by
    `build_system`. The runs share a budget of `max_events` loop events; a run that reaches it stops early, and no
    further run starts. Returns the mean of each measurement over the runs, how many ran, and whether they stopped
    early. A handler that is not written yet stops the run with `NotWritten`, naming its tutorial step from `steps`
    (by class name); with `steps`, a method of a class it does not name that raises `NotImplementedError` stops the
    run with its own message, as any other error does. `hosts` declares the hosts (slots, mttf_ms, mttr_ms; else
    the design's). `components` maps each instance id to where the wiring keeps it, a path of attributes from the
    occurrences `build_system` returns by name; `ports` maps each workload's target and completion, "instance.port",
    to the member the code names it. Without them, the run finds both by the Code view's default names."""
    experiment = design["experiment"]
    horizon = experiment["horizonMs"]
    start, end = experiment.get("observationStartMs"), experiment.get("observationEndMs")
    window = Window(0 if start is None else start, horizon if end is None else end)
    runs, stopped_early, budget = [], False, max_events
    for number in range(experiment["replications"]):
        sizes = EventTypes(design.get("eventTypes")).resolved_sizes(design.get("eventSizes") or {})
        platform = SimulatedPlatform(_hosts(design) if hosts is None else hosts, seed=experiment["seed"], run=number,
                                     network=network_links(design), event_sizes=sizes)
        run = Run(platform, design, window, components, ports)
        try:
            stopped_early = platform.simulate(lambda: run.start(build_system), until_ms=horizon, max_events=budget)
        except KeyboardInterrupt as interrupt:
            # A plain error, so that the run fails as any other: a KeyboardInterrupt would escape Pyodide's loop.
            raise Stopped.of(interrupt) from interrupt
        except NotImplementedError as error:
            written = NotWritten.of(error, steps or {})
            if steps is not None and written.owner not in steps:
                raise
            raise written from error
        finally:
            studio_framework._running.clear()
        if stopped_early:
            run.ended_ms = platform.clock.now()
        runs.append(run.measured())
        budget -= platform.loop.handled
        if stopped_early:
            break
    return {**_averaged(runs), "runs": len(runs), "stoppedEarly": stopped_early}


# The comparison

STOPPED_EARLY = ("The run stopped early at its event budget, so it does not cover the whole experiment. "
                 "Shorten the horizon or the number of runs in the Studio; your code is kept.")
NOT_REPORTED = "The run did not report it."


def _reported(actual: dict, metric: str) -> float | None:
    """The run's value of a metric named `kind.subject.name`, or None when the run has none."""
    kind, rest = metric.split(".", 1)
    subject, name = rest.rsplit(".", 1)
    return actual.get(kind, {}).get(subject, {}).get(name)


def _judged(metric: str, estimate: dict, value: float | None, relative: float) -> dict:
    """Matches when `value` lies within the simulator's interval or within `relative` of its mean, whichever is wider."""
    row = {"metric": metric, "expected": estimate, "actual": value}
    if value is None:
        return {**row, "verdict": "differs", "reason": NOT_REPORTED}
    mean = estimate["mean"]
    slack = abs(mean) * relative
    low, high = min(estimate["low"], mean - slack), max(estimate["high"], mean + slack)
    verdict = "matches" if low <= value <= high else "differs"
    return {**row, "verdict": verdict, "reason": f"Accepted from {low:.4g} to {high:.4g}."}


def compare(expected: dict, actual: dict) -> list[dict]:
    """The run's metrics (`actual`, from `run_experiment`) judged against the simulator's (`expected`, written by the
    Studio): one row per metric with both values and a verdict, "matches", "differs" or "not compared", and its reason.
    A metric the simulator states but the run did not report differs; a metric the run cannot be compared on (listed
    under `notCompared`) shows the run's value and the reason; a run that stopped early compares nothing."""
    relative = expected["tolerance"]["relative"]
    rows = []
    for kind in ("workloads", "instances"):
        for subject, metrics in expected[kind].items():
            for name, estimate in metrics.items():
                metric = f"{kind}.{subject}.{name}"
                value = _reported(actual, metric)
                if actual.get("stoppedEarly"):
                    rows.append({"metric": metric, "expected": estimate, "actual": value, "verdict": "not compared",
                                 "reason": STOPPED_EARLY})
                else:
                    rows.append(_judged(metric, estimate, value, relative))
    for entry in expected["notCompared"]:
        rows.append({"metric": entry["metric"], "expected": None, "actual": _reported(actual, entry["metric"]),
                     "verdict": "not compared", "reason": entry["reason"]})
    return rows
