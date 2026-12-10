"""The Studio framework for Python: the classes a design's code builds on.

It is written for reading. Each class shows its mechanism in as few lines as it allows, and leaves
out shutdown, errors outside a connector's contract, and performance. Items carry the two facts
connectors read: `request_class`, which a subscriber's match compares, and `request_id`, by which
Join groups the branches of one original request.

The Code view of Architecture Studio cuts this file into classes at the lines
`region studio:{concept} {Class}`; a `studio:uses` mark names an element a connector composes, and a
`studio:role` mark a role it offers.

It needs Python 3.11 or later, whose `asyncio.wait_for` raises the builtin `TimeoutError`.
"""
from __future__ import annotations

import asyncio
import contextlib
import contextvars
import copy
import inspect
import itertools
import math
import random
import typing
from collections import deque
from contextvars import ContextVar
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable, Generic, Protocol, TypeVar

T = TypeVar("T")
C = TypeVar("C", bound="Component")

_running: set[asyncio.Future[Any]] = set()
# Numbers the items components admit, in the order admitted.
_admissions = itertools.count()


def spawn(work: Awaitable[Any]) -> asyncio.Future[Any]:
    """Run `work` on its own, so that the caller continues. The task is kept until it ends; a failure
    nobody awaits is reported to the event loop's exception handler once the task is let go."""
    task = asyncio.ensure_future(work)
    _running.add(task)
    task.add_done_callback(_running.discard)
    return task


# region studio:input-port Input
Input = Callable[[T], Awaitable[None]]
"""An input port is a handler, `async def on_<port>(self, item)`. The wiring binds it by name."""


def component_of(port: Input[Any]) -> Component:
    """The component an input port belongs to: the object its handler is bound to."""
    return port.__self__  # type: ignore[attr-defined]
# endregion


# region studio:component Component
# The component whose handler is running, and the item it handles.
handling: ContextVar[Component | None] = ContextVar("handling", default=None)
handled: ContextVar[Any] = ContextVar("handled", default=None)


def timer_item(handler: Input[Any], item: Any) -> Any:
    """What a timer delivers to `handler`, as the engine carries a message to a timer's input: the
    item handled when the timer was set, when it is of the input's event type, else a new event of
    that type for the same request; None where no item was handled or the type cannot make one."""
    if item is None:
        return None
    try:
        first = next(iter(inspect.signature(handler).parameters))
        expected = typing.get_type_hints(handler).get(first)
    except (NameError, StopIteration, TypeError, ValueError):
        return item
    if not isinstance(expected, type) or isinstance(item, expected):
        return item
    return expected.of(item) if hasattr(expected, "of") else None


class Component:
    """A component: a handler `async def on_<port>` per input port and an `Output` per output port.

    It handles one item at a time. It admits an item while it has room: for the item it handles, and
    for the waiting places its host gives it. The host that runs it gives it its `platform`, and the
    platform says when it begins serving (`began`: once the system is built and wired, and after each
    restart) and when it stops (`stopped`).

    It fails as the engine models it: created with a mean time to failure (`mttf_ms`; none: it never
    crashes), it serves for a random time of that mean before it crashes, and once restarted it serves
    again after its startup time (`startup_ms`)."""

    def __init__(self, *, mttf_ms: float | None = None, startup_ms: float = 0) -> None:
        self.mttf_ms = mttf_ms
        self.startup_ms = startup_ms
        self.state: Any = None
        self.waiting_places = 0
        self.admitted = 0
        # The admission number of the item it handles, by which a platform may give out its host's lanes.
        self.admission_order = 0
        self._handling = False
        self.platform: Platform | None = None
        self.serving: object | None = None
        # The turn of the handler that runs, if one does, and the turns of those waiting for it.
        self._turn: asyncio.Future[None] | None = None
        self._waiting: list[tuple[asyncio.Future[None], bool, int]] = []
        self._room = asyncio.Condition()

    def began(self) -> None:
        """The platform calls this when the component begins serving: once the system is wired, and
        after each restart. A serving period begins, and what an earlier one scheduled no longer
        acts."""
        self.serving = object()

    def stopped(self) -> None:
        """The platform calls this when the component stops serving: it crashed, was restarted, or
        its host failed."""
        self.serving = None

    def send_heartbeats(self, output: Output[T], heartbeat: Callable[[], T]) -> None:
        """A Heartbeat routine, a periodic task: while the component serves, a heartbeat on `output`
        to each watchdog the output is attached to, now and then every interval of that watchdog.
        Sending takes no processing time and passes no queue. An output attached to no watchdog
        sends nothing."""
        for connector in output.heartbeats:
            watchdog = connector.listening()
            if watchdog is not None and self.platform is not None:
                self._beat(connector, output, heartbeat, watchdog.interval_ms, self.serving)

    def _beat(self, connector: Heartbeat, output: Output[T], heartbeat: Callable[[], T],
              interval_ms: float, serving: object | None) -> None:
        if self.serving is not serving:  # it stopped serving: the routine falls silent
            return
        spawn(connector.offer(heartbeat(), output))
        self.platform.clock.after(
            interval_ms, lambda: self._beat(connector, output, heartbeat, interval_ms, serving))

    def can_admit(self) -> bool:
        return self.admitted <= self.waiting_places

    @property
    def queued(self) -> int:
        """The items it admitted that wait for their turn."""
        return len(self._waiting)

    def may_send_over(self, connector: Connector, phase: str = "request") -> bool:
        """Whether an output of this component may be bound to `connector`. A plain component
        may send over any connector; a component in a style role narrows this (`SendsOnlyOver`)."""
        return True

    def admit(self, handler: Input[T], item: T, resumes: bool = False) -> asyncio.Future[Any]:
        """Take an item. Its handler runs after those of the items admitted before it, except that a
        reply that resumes a call (`resumes`) runs before the items waiting that do not; the task
        ends when it has."""
        self.admitted += 1
        order = next(_admissions)
        turn = self._line_up(resumes, order)
        job = spawn(self._handle(handler, item, turn, order))
        job.add_done_callback(lambda _: self._leave(turn))
        return job

    async def room(self) -> None:
        """Wait until the component can admit an item."""
        async with self._room:
            await self._room.wait_for(self.can_admit)

    async def work(self, ms: float) -> None:
        """Processing time: `ms` milliseconds on the platform's clock. Where the platform shares its
        host's processor slots (`slot`), the component holds one while it works."""
        slot = getattr(self.platform, "slot", None)
        async with slot(self) if slot else contextlib.nullcontext():
            done = asyncio.get_running_loop().create_future()
            self.platform.clock.after(ms, lambda: done.cancelled() or done.set_result(None))
            await done

    def pick(self, *weights: float) -> int:
        """A weighted choice among outcomes: the index of the one drawn, with a chance proportional
        to its weight. A single outcome is taken without a draw."""
        if not sum(weights) > 0:
            raise ValueError("pick needs weights whose sum is above 0.")
        if len(weights) == 1:
            return 0
        drawn = self.platform.random_for(self)() * sum(weights)
        for index, weight in enumerate(weights):
            drawn -= weight
            if drawn < 0:
                return index
        return len(weights) - 1

    def after(self, ms: float, handler: Input[Any]) -> None:
        """A timer: `handler` gets an item after `ms` milliseconds, on the platform's clock where the
        component has a platform: the item being handled, as the input's event type (`timer_item`).
        A timer set in an earlier serving period does nothing."""
        clock = getattr(self.platform, "clock", None)
        serving = self.serving
        item = timer_item(handler, handled.get())

        def fire() -> None:
            if self.serving is serving:
                self.admit(handler, item)
        if clock is None:
            asyncio.get_running_loop().call_later(ms / 1000, fire)
        else:
            clock.after(ms, fire)

    def next_admission(self) -> int | None:
        """The admission number of the item it handles next, while it handles none and one waits."""
        if self._handling:
            return None
        return next((order for turn, _, order in self._waiting if not turn.done()), None)

    def _line_up(self, resumes: bool, order: int) -> asyncio.Future[None]:
        """A handler's place in line: a future done when its turn comes, at once when no handler
        runs; else after those waiting, or, for a reply that resumes a call, after the replies
        waiting only."""
        turn = asyncio.get_running_loop().create_future()
        if self._turn is None:
            self._turn = turn
            turn.set_result(None)
        else:
            place = sum(ahead for _, ahead, _ in self._waiting) if resumes else len(self._waiting)
            self._waiting.insert(place, (turn, resumes, order))
        return turn

    def _leave(self, turn: asyncio.Future[None]) -> None:
        """A handler ended, or was stopped before its turn: the next one waiting takes the turn."""
        if self._turn is not turn:
            self._waiting = [entry for entry in self._waiting if entry[0] is not turn]
            return
        self._turn = None
        while self._waiting and self._turn is None:
            waiting, _, _ = self._waiting.pop(0)
            if not waiting.done():  # one stopped while it waited has left the line
                self._turn = waiting
                waiting.set_result(None)

    async def _handle(self, handler: Input[T], item: T, turn: asyncio.Future[None], order: int) -> None:
        try:
            await turn
            self.admission_order, self._handling = order, True
            handling.set(self)
            handled.set(item)
            await handler(item)
        finally:
            self._handling = False
            async with self._room:
                self.admitted -= 1
                self._room.notify_all()
# endregion


# region studio:output-port Output
class Output(Generic[T]):
    """An output port of its `owner`. The component sends on it and does not know who receives: the
    wiring binds receivers, over connectors the owner may send over."""

    def __init__(
        self, owner: Component | None = None, routing: RoutingPolicy | None = None
    ) -> None:
        self.owner = owner
        self.routing = routing
        self.sinks: list[Callable[[T], Awaitable[None]]] = []
        self.lines: dict[type[Connector], Connector] = {}
        # The Heartbeat connectors this output is attached to: its Heartbeat routine beats on each.
        self.heartbeats: list[Heartbeat] = []

    def bind_over(self, connector: Connector, phase: str = "request") -> None:
        """Refuse a connector the owner may not send over."""
        if self.owner is not None and not self.owner.may_send_over(connector, phase):
            owner, over = type(self.owner).__name__, type(connector).__name__
            raise TypeError(f"A {owner} may not send over {over}.")

    def connect(
        self, line: type[Connector], receiver: Input[T], delay_ms: float = 0, weight: float = 1
    ) -> None:
        """Bind a receiver over a line connector, with the connection's delay and, for a
        Dispatch, its weight. The connections of one mode share one line of this output, so
        that a Dispatch chooses among all of them by the output's routing policy."""
        if line not in (Queued, BlockingCall, Dispatch):
            raise TypeError(f"{line.__name__} is no line: connect takes Queued, BlockingCall or Dispatch.")
        if line not in self.lines:
            created = Dispatch(self.routing, self.owner) if line is Dispatch else line()
            self.bind_over(created)
            self.lines[line] = created
            self.sinks.append(created.offer)
        self.lines[line].add(receiver, delay_ms, weight)

    async def send(self, item: T) -> None:
        """Send an item. It returns when every connector bound here lets the sender continue."""
        for sink in self.sinks:
            await sink(item)
# endregion


# region studio:element:join Join
def joined_type(items: list[Any]) -> type | None:
    """The join of the event types of `items`: the one most specific class every item is an instance
    of, or None when there is none or more than one. `object` and a private base class (`_Event`) are
    no event type."""
    common = set.intersection(*(set(type(item).__mro__) for item in items))
    common = {each for each in common if each is not object and not each.__name__.startswith("_")}
    minimal = [each for each in common if not any(other is not each and issubclass(other, each) for other in common)]
    return minimal[0] if len(minimal) == 1 else None


class Join:
    """Releases one item per original request once every attached branch has arrived; the branches
    of one request share its `request_id`. The item released is the one that completed the set;
    where the branches carry different event types, it is a copy of it as an event of their join,
    the one most specific type every branch is, or, with no such type, of the event type of the role
    that delivers it (`fallback`; not given, the item as it is). A branch that arrives twice counts
    once, and a set still incomplete after `timeout_ms` is dropped."""

    slot = "join"

    def __init__(self, timeout_ms: float = 1000) -> None:
        self.timeout_ms = timeout_ms
        self.sets: dict[Any, dict[Any, Any]] = {}

    def arrive(self, branch: Any, item: Any, branches: list[Any], fallback: type | None = None) -> Any | None:
        """Add what a branch sent to the set of its request: the item that completed the set, once
        every one of `branches` has arrived, else None."""
        key = item.request_id
        if key not in self.sets:
            self.sets[key] = {}
            loop = asyncio.get_running_loop()
            loop.call_later(self.timeout_ms / 1000, self._expire, key, self.sets[key])
        parts = self.sets[key]
        parts.setdefault(branch, item)
        if len(parts) < len(branches):
            return None
        del self.sets[key]
        joined = joined_type(list(parts.values())) or fallback
        if joined is None or type(item) is joined:
            return item
        released = copy.copy(item)
        released.__class__ = joined
        return released

    def _expire(self, key: Any, parts: dict[Any, Any]) -> None:
        """Drop the set the timer was started for, not a later set of the same request id."""
        if self.sets.get(key) is parts:
            del self.sets[key]
# endregion


# region studio:element:buffer Buffer
def _future() -> asyncio.Future[None]:
    return asyncio.get_running_loop().create_future()


@dataclass
class Held:
    """An item a buffer holds. It keeps the context it was sent in (the call whose request it
    belongs to, the component that sent it), since one task hands on every item of a buffer. Its
    Transfer begins when the buffer accepts it (`crossing`), so that the transfers of the items a
    buffer holds overlap; it leaves the buffer in its turn once it has arrived."""

    item: Any
    context: contextvars.Context = field(default_factory=contextvars.copy_context)
    arrived: asyncio.Future[None] = field(default_factory=lambda: _future())
    left: asyncio.Future[None] = field(default_factory=lambda: _future())

    def crossing(self, transfer: Awaitable[Any] | None) -> None:
        """Begin its Transfer, in a task that works for its request until it leaves the buffer."""
        async def held() -> None:
            if transfer is not None:
                await transfer
            self.arrived.done() or self.arrived.set_result(None)
            await self.left
        spawn(held())

    def leave(self) -> None:
        """It was handed on, or dropped."""
        self.left.done() or self.left.set_result(None)

    def run(self, work: Awaitable[T]) -> asyncio.Future[T]:
        """Run `work` for this item, in the context it was sent in."""
        return self.context.run(spawn, work)


class Buffer:
    """Holds items first in, first out, and counts an item until it is delivered: one buffer shared
    by all receivers, or one per receiver. An item stays here until a receiver can take it. When
    full, the buffer blocks the sender, drops the new item ("drop-newest"), or drops the oldest item
    it still holds ("drop-oldest")."""

    def __init__(self, scope: str = "shared", capacity: int = 8, when_full: str = "block") -> None:
        self.slot, self.capacity, self.when_full = scope, capacity, when_full
        self.waiting: deque[Any] = deque()
        self.held = 0
        self._changed = asyncio.Condition()

    def copy(self) -> Buffer:
        return Buffer(self.slot, self.capacity, self.when_full)

    async def put(self, item: Any) -> bool:
        """Accept an item, or drop one; False when the item itself is dropped."""
        async with self._changed:
            full = self.held >= self.capacity
            if full and self.when_full == "drop-oldest" and self.waiting:
                dropped = self.waiting.popleft()
                getattr(dropped, "leave", lambda: None)()
                self.held -= 1
            elif full and self.when_full != "block":
                return False
            await self._changed.wait_for(lambda: self.held < self.capacity)
            self.waiting.append(item)
            self.held += 1
            self._changed.notify_all()
            return True

    async def oldest(self) -> Any:
        """The oldest item it holds, once it holds one. The item stays held."""
        async with self._changed:
            await self._changed.wait_for(lambda: self.waiting)
            return self.waiting[0]

    def take(self) -> Any:
        """Hand on the oldest item. It still counts until `release`."""
        return self.waiting.popleft()

    def put_back(self, item: Any) -> None:
        """An item its receiver refused returns to the head."""
        self.waiting.appendleft(item)

    def has_room(self) -> bool:
        return self.held < self.capacity

    async def room(self) -> None:
        """Wait until it has room for one more item."""
        async with self._changed:
            await self._changed.wait_for(self.has_room)

    async def release(self) -> None:
        """An item it held was delivered or lost: its place is free."""
        async with self._changed:
            self.held -= 1
            self._changed.notify_all()
# endregion


# region studio:element:distribute Distribute
class Distribute:
    """Chooses who receives an item: every receiver ("all"), every subscriber whose match is the
    item's request class or who matches nothing ("matching"), one ready receiver in turn
    ("one-ready", nobody while none is ready), or, in a Dispatch, the one its routing policy
    picks."""

    slot = "distribute"

    def __init__(self, to: str | RoutingPolicy = "all") -> None:
        self.to = to
        self.turn = 0

    def choose(self, receivers: list[Attachment], item: Any) -> list[Attachment]:
        if self.to == "all":
            return list(receivers)
        if self.to == "matching":
            request_class = getattr(item, "request_class", None)
            return [each for each in receivers if each.match in (None, request_class)]
        if self.to == "one-ready":
            return self._next_ready(receivers)
        chosen = self.to.choose([each.port for each in receivers], item)
        return [each for each in receivers if each.port == chosen][:1]

    def _next_ready(self, receivers: list[Attachment]) -> list[Attachment]:
        """The next receiver in turn that can admit an item now; nobody when none can."""
        start = self.turn % len(receivers) if receivers else 0
        for each in receivers[start:] + receivers[:start]:
            if component_of(each.port).can_admit():
                self.turn = receivers.index(each) + 1
                return [each]
        return []
# endregion


# region studio:element:transfer Transfer
class Transfer:
    """Adds latency. Transfers of different items overlap, since each item travels in its own task;
    between two hosts, the platform adds the network's time."""

    slot = "transfer"

    def __init__(self, delay_ms: float = 0) -> None:
        self.delay_ms = delay_ms

    async def carry(self, item: T) -> T:
        await asyncio.sleep(self.delay_ms / 1000)
        return item


async def cross(sender: Component | None, receiver: Component, item: Any) -> None:
    """Between the hosts of two components, the network's time for `item`, which a platform with a
    network adds (`transit`); None stands for a control frame, which carries no event."""
    transit = getattr(getattr(receiver, "platform", None), "transit", None)
    if transit is not None:
        await transit(sender, receiver, item)
# endregion


# region studio:element:deliver Deliver
class Deliver:
    """What happens when a receiver cannot admit an item: drop it ("reject"), wait until the
    receiver has room ("wait"), or ask again every `retry_ms` ("poll")."""

    slot = "deliver"

    def __init__(self, when_busy: str = "reject", retry_ms: float | None = None) -> None:
        self.when_busy = when_busy
        self.retry_ms = retry_ms

    async def __call__(self, receiver: Input[T], item: T) -> asyncio.Future[Any] | None:
        """Hand the item to the receiver: the task that handles it, or None when it is dropped."""
        component = component_of(receiver)
        while not component.can_admit():
            if self.when_busy == "reject":
                return None
            await self.until_room([receiver])
        return component.admit(receiver, item)

    async def until_room(self, receivers: list[Input[Any]]) -> None:
        """Wait before asking again: until one of the receivers has room ("wait"), or for
        `retry_ms` ("poll")."""
        if self.when_busy == "poll" or not receivers:  # with nobody to wait on, look again shortly
            await asyncio.sleep((self.retry_ms or 1) / 1000)
            return
        rooms = [spawn(component_of(each).room()) for each in receivers]
        await asyncio.wait(rooms, return_when=asyncio.FIRST_COMPLETED)
        for room in rooms:
            room.cancel()
# endregion


# region studio:element:reply Reply
# The call whose request the running handler is handling.
calling: ContextVar[Call | None] = ContextVar("calling", default=None)


class CallFailed(Exception):
    """A call the callee could not admit."""


@dataclass
class Call:
    """One request: who called, when, the reply it waits for, and who replied."""

    caller: Component | None
    opened: float = field(default_factory=lambda: asyncio.get_running_loop().time())
    reply: asyncio.Future[Any] = field(default_factory=asyncio.Future)
    replier: Component | None = None


class Reply:
    """Correlates a reply with its request and returns it only to its caller, which waits for it or
    continues at once (`caller_waits`). A call not answered within `timeout_ms` of its request
    times out."""

    slot = "reply"

    def __init__(
        self, timeout_ms: float | None = 1000, reply_delay_ms: float = 0, caller_waits: bool = True
    ) -> None:
        self.timeout_ms = timeout_ms
        self.reply_delay_ms = reply_delay_ms
        self.caller_waits = caller_waits

    def open(self) -> Call:
        """A call from the component whose handler is running. Its request carries the call along
        (`calling`)."""
        return Call(handling.get())

    def answer(self, reply: Any) -> None:
        """A reply settles the call whose request the replying handler is handling."""
        call = calling.get()
        if call is not None and not call.reply.done():
            call.replier = handling.get()
            call.reply.set_result(reply)

    async def wait(self, settled: Awaitable[T], since: float | None = None) -> T:
        """Wait for a settlement until `timeout_ms` after `since` (from now, without one); it then
        returns over `reply_delay_ms`."""
        timeout = None
        if self.timeout_ms is not None:
            waited = 0 if since is None else asyncio.get_running_loop().time() - since
            timeout = max(0, self.timeout_ms / 1000 - waited)
        result = await asyncio.wait_for(settled, timeout)
        await asyncio.sleep(self.reply_delay_ms / 1000)
        return result

    async def returned(self, call: Call, returns: list[Attachment]) -> None:
        """The reply goes to the caller's return port only, over the network from the component that
        replied, and resumes the caller ahead of the items waiting there. A waiting caller resumes
        once it has arrived; a caller that continued gets it later, or nothing after a timeout."""
        if self.caller_waits:
            await self._return(call, returns)
        else:
            spawn(self._return(call, returns))

    async def _return(self, call: Call, returns: list[Attachment]) -> None:
        try:
            reply = await self.wait(call.reply, call.opened)
        except (TimeoutError, CallFailed):
            if self.caller_waits:
                raise
            return
        await cross(call.replier, call.caller, reply)
        for attachment in returns:
            if component_of(attachment.port) is call.caller:
                call.caller.admit(attachment.port, reply, resumes=True)
# endregion


# region studio:connector-role Role
@dataclass
class Attachment:
    """An input port attached to a connector: the request class it matches, if it names one, its own
    receiver Buffer, if the connector has them, and, on a line, its connection's own Transfer."""

    port: Input[Any]
    match: str | None = None
    buffer: Buffer | None = None
    transfer: Transfer | None = None
    event: type | None = None  # the event type of the role it attaches to, where a Join needs it


class Role:
    """A role of a connector. A sender attaches an output port to an input role, a receiver an input
    port to an output role; the roles of the reply phase carry a call's replies."""

    def __init__(self, connector: Connector, direction: str, phase: str = "request") -> None:
        self.connector, self.direction, self.phase = connector, direction, phase

    def attach(self, port: Any, match: str | None = None, event: type | None = None) -> None:
        """Attach a port. A receiver of a connector with a Join may name the role's event type
        (`event`), which the Join releases where the branches' types have no one join."""
        if self.direction == "input":
            self.connector.add_sender(port, self.phase)
        elif event is None:
            self.connector.add_receiver(port, match, self.phase)
        else:
            self.connector.add_receiver(port, match, self.phase, event)
# endregion


# region studio:connector Connector
class Connector:
    """A connector: a pipeline of elements, Join, shared Buffer, Distribute, receiver Buffer,
    Transfer and Deliver, with Reply around them, and the roles that ports attach to. A setting sets
    the element parameter it names; one that no element here takes is ignored, as in the engine."""

    def __init__(self, *elements: Any, **settings: Any) -> None:
        slot = {element.slot: element for element in elements}
        self._join, self._shared = slot.get("join"), slot.get("shared")
        self._distribute, self._receiver = slot.get("distribute"), slot.get("receiver")
        self._transfer, self._deliver = slot["transfer"], slot["deliver"]
        self._reply = slot.get("reply")
        self._senders: list[Output[Any]] = []
        self._receivers: list[Attachment] = []
        self._returns: list[Attachment] = []
        self._forwarding: set[Buffer] = set()
        for name, value in settings.items():
            self._set(name, value)

    def _set(self, name: str, value: Any) -> None:
        polls = self._deliver.when_busy == "poll"
        element, parameter = {
            "delay_ms": (self._transfer, "delay_ms"),
            "capacity": (self._shared, "capacity"),
            "overflow": (self._shared, "when_full"),
            "retry_ms": (self._deliver if polls else None, "retry_ms"),
            "timeout_ms": (self._join or self._reply, "timeout_ms"),
            "reply_delay_ms": (self._reply, "reply_delay_ms"),
            "blocking": (self._reply, "caller_waits"),
        }.get(name, (None, ""))
        if element is not None:
            overflow = {"drop": "drop-newest", "block": "block"}
            setattr(element, parameter, overflow[value] if name == "overflow" else value)

    def renamed(self, **names: str) -> Connector:
        """The connector with roles under the names the design gives them, as in
        renamed(publisher="publish")."""
        for role, name in names.items():
            setattr(self, name, getattr(self, role))
        return self

    def add_sender(self, output: Output[Any], phase: str = "request") -> None:
        output.bind_over(self, phase)
        if phase == "request" and self._reply and output.owner is None:
            raise TypeError("An output that calls must know its component, Output(self), for the reply to return to.")
        if phase == "reply":
            output.sinks.append(self.settle)
            return
        self._senders.append(output)
        output.sinks.append(lambda item: self.offer(item, output))

    def add_receiver(self, port: Input[Any], match: str | None, phase: str = "request",
                     event: type | None = None) -> None:
        own_buffer = self._receiver.copy() if self._receiver else None
        receivers = self._receivers if phase == "request" else self._returns
        receivers.append(Attachment(port, match, own_buffer, event=event))

    async def offer(self, item: Any, sender: Output[Any] | None = None) -> None:
        """What a sender's `send` does. It returns when the sender may continue."""
        if self._reply:
            await self._call(item)
        elif self._join:
            if not hasattr(item, "request_id"):
                raise TypeError("An item that reaches a join carries the request_id of its request.")
            spawn(self._branch(sender, item))
        elif self._shared:
            held = Held(item)
            if await self._shared.put(held):
                held.crossing(self._front_transfer(item))
                self._keep_handing_on(self._shared, self._from_shared)
        else:
            for receiver in self._chosen(item):
                spawn(self._hand_over(receiver, item))

    def caller_waits(self) -> bool:
        """Whether a sender waits here for the reply to its call."""
        return self._reply is not None and self._reply.caller_waits

    async def settle(self, reply: Any) -> None:
        """What a callee's reply does: it settles the call it answers."""
        self._reply.answer(reply)

    def _chosen(self, item: Any) -> list[Attachment]:
        if self._distribute is None:
            return self._receivers[:1]
        return self._distribute.choose(self._receivers, item)

    async def _hand_over(self, receiver: Attachment, item: Any,
                         delayed: bool = True) -> asyncio.Future[Any] | None:
        """One item's way to one receiver: into its own Buffer, if it has one, where its Transfer
        begins, or else Transfer and Deliver (without Transfer's delay once the item has had it,
        `delayed`). It returns the task that handles the item, or None."""
        if receiver.buffer is None:
            return await self._carry(receiver, item, delayed)
        held = Held(item)
        if await receiver.buffer.put(held):
            held.crossing(self._travel(receiver, item))

            def ready(_: Any) -> list[Attachment]:
                return [receiver] if component_of(receiver.port).can_admit() else []

            def room() -> Awaitable[None] | None:
                return self._room_in([receiver])

            def hand_on() -> Awaitable[None]:
                return self._in_turn(receiver.buffer, ready, self._bind_arrived, room)
            self._keep_handing_on(receiver.buffer, hand_on)
        return None

    async def _carry(self, receiver: Attachment, item: Any,
                     delayed: bool = True) -> asyncio.Future[Any] | None:
        """Transfer, then Deliver: the task that handles the item, or None when it is dropped."""
        carried = await self._travel(receiver, item, delayed=delayed)
        return await self._deliver(receiver.port, carried)

    async def _travel(self, receiver: Attachment, item: Any, sender: Component | None = None, *,
                      delayed: bool = True) -> Any:
        """Transfer's delay to the receiver (unless the item has had it), then, between two hosts,
        the network's time. The sender is the component whose handler sent the item, unless one is
        named."""
        carried = await (receiver.transfer or self._transfer).carry(item) if delayed else item
        await cross(sender or handling.get(), component_of(receiver.port), carried)
        return carried

    def _front_transfer(self, item: Any) -> Awaitable[Any] | None:
        """The Transfer an item begins as the shared buffer accepts it: to its one receiver, network
        included; with several receivers to choose from, Transfer's delay, and the network once one
        is chosen; none when the receivers have buffers of their own, where it begins instead."""
        if self._receiver is not None:
            return None
        if len(self._receivers) == 1:
            return self._travel(self._receivers[0], item)
        return self._transfer.carry(item)

    def _keep_handing_on(self, buffer: Buffer, hand_on: Callable[[], Awaitable[None]]) -> None:
        """Keep one task that hands on the items of `buffer`. It works for no request itself: it
        hands on each item in the context the item was sent in."""
        if buffer not in self._forwarding:
            self._forwarding.add(buffer)
            contextvars.Context().run(spawn, hand_on())

    def _from_shared(self) -> Awaitable[None]:
        """One ready receiver in turn takes each item of the shared buffer: a receiver that can
        admit it, or, when receivers have buffers of their own, a receiver buffer with room. Any
        other Distribute hands each item to its whole audience at once."""
        if self._distribute.to != "one-ready":
            return self._at_once()
        if self._receiver is None:
            def room() -> Awaitable[None] | None:
                return self._room_in(self._receivers)
            bind = self._bind_arrived if len(self._receivers) == 1 else self._bind
            return self._in_turn(self._shared, self._chosen, bind, room)
        return self._in_turn(self._shared, self._next_lane, self._into_lane, self._lane_room)

    def _room_in(self, receivers: list[Attachment]) -> Awaitable[None] | None:
        """What a held item waits for: room in one of the receivers ("wait", "poll"); nothing for
        "reject", which drops it."""
        if self._deliver.when_busy == "reject":
            return None
        return self._deliver.until_room([each.port for each in receivers])

    async def _in_turn(self, buffer: Buffer, choose: Callable[[Any], list[Attachment]],
                       bind: Callable[[Attachment, Any], Awaitable[bool]],
                       wait: Callable[[], Awaitable[None] | None]) -> None:
        """Items leave the buffer one at a time, oldest first, once they have arrived. While no
        receiver is ready for the head, it stays held until `wait` ends, or is dropped when there is
        nothing to wait for (Deliver "reject"). An item binds to a receiver only when `bind` says the
        receiver took it; a refusal puts it back at the head."""
        while True:
            held = await buffer.oldest()
            await held.arrived
            chosen = choose(held.item)
            waiting = None if chosen else wait()
            if waiting is not None:
                await waiting
                continue
            buffer.take()
            if chosen and not await held.run(bind(chosen[0], held.item)):
                buffer.put_back(held)
                continue
            held.leave()
            await buffer.release()

    def _next_lane(self, _: Any) -> list[Attachment]:
        """The next receiver in turn, in Distribute's rotation, whose own buffer has room."""
        receivers = self._receivers
        start = self._distribute.turn % len(receivers) if receivers else 0
        for each in receivers[start:] + receivers[:start]:
            if each.buffer.has_room():
                self._distribute.turn = receivers.index(each) + 1
                return [each]
        return []

    async def _into_lane(self, receiver: Attachment, item: Any) -> bool:
        """A receiver buffer with room takes the item at once."""
        await self._hand_over(receiver, item)
        return True

    async def _lane_room(self) -> None:
        """Wait until one of the receiver buffers has room; with no receiver yet, look again
        shortly."""
        if not self._receivers:
            await asyncio.sleep(0.001)
            return
        rooms = [spawn(each.buffer.room()) for each in self._receivers]
        await asyncio.wait(rooms, return_when=asyncio.FIRST_COMPLETED)
        for room in rooms:
            room.cancel()

    async def _bind(self, receiver: Attachment, item: Any) -> bool:
        """Carry the item, which has had Transfer's delay, over the network to the receiver it was
        given; it binds there only if the receiver admits it on arrival (with "reject", Deliver
        drops what it cannot admit). False when the receiver refused it."""
        await cross(handling.get(), component_of(receiver.port), item)
        return await self._bind_arrived(receiver, item)

    async def _bind_arrived(self, receiver: Attachment, item: Any) -> bool:
        """Hand an item that has arrived to its receiver, if it admits it now (with "reject",
        Deliver drops what it cannot admit). False when the receiver refused it."""
        if self._deliver.when_busy != "reject" and not component_of(receiver.port).can_admit():
            return False
        await self._deliver(receiver.port, item)
        return True

    async def _at_once(self) -> None:
        """Each item leaves the shared buffer, once it has arrived, for every receiver Distribute
        chooses, over the network or into its receiver buffer; it counts until each copy is
        delivered, and an item nobody is chosen for is settled at once."""
        while True:
            held = await self._shared.oldest()
            await held.arrived
            self._shared.take()
            chosen = self._chosen(held.item)
            copies = [self._hand_over(each, held.item, delayed=False) for each in chosen]
            held.run(self._release_after(self._shared, held, copies))

    async def _release_after(self, buffer: Buffer, held: Held,
                             deliveries: list[Awaitable[Any]]) -> None:
        try:
            await asyncio.gather(*deliveries)
        finally:
            held.leave()
            await buffer.release()

    async def _branch(self, sender: Output[Any] | None, item: Any) -> None:
        """Each branch is carried to the join at the receiver, network included; once every branch
        is there, the item that completed the set goes on."""
        owner = sender.owner if sender is not None else None
        carried = await (self._travel(self._receivers[0], item, owner) if self._receivers
                         else self._transfer.carry(item))
        role_event = self._receivers[0].event if self._receivers else None
        complete = self._join.arrive(sender, carried, self._senders, role_event)
        if complete is not None:
            for receiver in self._chosen(complete):
                await self._deliver(receiver.port, complete)

    async def _call(self, request: Any) -> None:
        """The request goes out with its call. The caller then waits for the reply, or continues at
        once."""
        call = self._reply.open()
        if self._reply.caller_waits:
            await self._request(call, request)
        else:
            spawn(self._request(call, request))

    async def _request(self, call: Call, request: Any) -> None:
        """The request's way to its callees, then the reply's way back. Every task started on the
        way there, the callee's handler among them, inherits `calling`, which is how the callee's
        reply finds this call; the reply returns in the caller's own call."""
        token = calling.set(call)
        try:
            callees = self._chosen(request)
            handed = await asyncio.gather(*(self._hand_over(each, request) for each in callees))
        finally:
            calling.reset(token)
        if not any(handed):
            call.reply.set_exception(CallFailed("The callee could not admit the request."))
        await self._reply.returned(call, self._returns)
# endregion


# region studio:line:queue Queued
class Queued(Connector):
    """A queued connection: every connection on the output gets its own copy after its own delay,
    and a receiver that cannot admit it drops it. The sender continues at once."""

    def __init__(self) -> None:
        super().__init__(
            Distribute("all"),  # studio:uses element:distribute
            Transfer(),  # studio:uses element:transfer
            Deliver("reject"),  # studio:uses element:deliver
        )

    def add(self, receiver: Input[Any], delay_ms: float, weight: float = 1) -> None:
        """One link per connection, with the connection's own delay."""
        self._receivers.append(Attachment(receiver, transfer=Transfer(delay_ms)))
# endregion


# region studio:line:call BlockingCall
class BlockingCall(Connector):
    """A blocking call: the caller waits until the callee has handled the item, and the settlement
    returns over the same delay and the network. Only the output's first connection is called; a
    callee that cannot admit the call fails it."""

    def __init__(self) -> None:
        super().__init__(
            Transfer(),  # studio:uses element:transfer
            Deliver("reject"),  # studio:uses element:deliver
            Reply(timeout_ms=None),  # studio:uses element:reply
        )

    def add(self, receiver: Input[Any], delay_ms: float, weight: float = 1) -> None:
        if not self._receivers:
            self._receivers.append(Attachment(receiver))
            self._transfer.delay_ms = self._reply.reply_delay_ms = delay_ms

    async def offer(self, item: Any, sender: Output[Any] | None = None) -> None:
        callee = self._receivers[0]
        handled = await self._hand_over(callee, item)
        if handled is None:
            raise CallFailed("The callee could not admit the call.")
        await self._reply.wait(handled)
        await cross(component_of(callee.port), handling.get(), None)
# endregion


# region studio:line:dispatch Dispatch
class Dispatch(Connector):
    """A dispatch: the output's routing policy hands each item to one of the receivers, after that
    connection's delay; one that cannot admit it rejects it. The sender continues at once, and the
    policy hears, over the network, when the receiver is done or refused it. Without a policy of
    its own, the output dispatches by capacity, and decides only once its first connection's delay
    has passed."""

    def __init__(self, routing: RoutingPolicy | None = None, owner: Component | None = None) -> None:
        self.implicit = routing is None
        self.routing = routing or CapacityAware()
        self.owner = owner
        super().__init__(
            Distribute(self.routing),  # studio:uses element:distribute
            Transfer(),  # studio:uses element:transfer
            Deliver("reject"),  # studio:uses element:deliver
        )

    def add(self, receiver: Input[Any], delay_ms: float, weight: float = 1) -> None:
        """One link per connection, with its delay; the routing policy hears its weight."""
        self._receivers.append(Attachment(receiver, transfer=Transfer(delay_ms)))
        self.routing.bound(receiver, weight)

    async def offer(self, item: Any, sender: Output[Any] | None = None) -> None:
        if self.implicit and self._receivers:
            spawn(self._decide_later(item))
        else:
            await super().offer(item, sender)

    async def _decide_later(self, item: Any) -> None:
        await self._receivers[0].transfer.carry(item)
        for receiver in self._chosen(item):
            await self._hand_over(receiver, item, delayed=False)

    async def _hand_over(self, receiver: Attachment, item: Any,
                         delayed: bool = True) -> asyncio.Future[Any] | None:
        handled = await super()._hand_over(receiver, item, delayed)
        if not self.routing.hears_settled:
            return handled
        serving = getattr(self.owner, "serving", None)

        def feedback(_: Any = None) -> None:  # feedback is the platform's work, not the request's
            contextvars.Context().run(spawn, self._feedback(receiver, serving))
        if handled is None:
            feedback()
        else:
            handled.add_done_callback(feedback)
        return handled

    async def _feedback(self, receiver: Attachment, serving: object | None) -> None:
        """The policy hears that the receiver settled an item, unless its component stopped since."""
        await asyncio.sleep(self.routing.observed.feedback_ms / 1000)
        await cross(component_of(receiver.port), self.owner, None)
        if getattr(self.owner, "serving", None) is serving:
            self.routing.settled(receiver.port)
# endregion


# region studio:connector:pipe Pipe
class Pipe(Connector):
    """Carries items from one writer to one reader in order, and the writer waits while the pipe is
    full."""

    def __init__(self, **settings: object) -> None:
        super().__init__(
            Buffer("shared", capacity=8, when_full="block"),  # studio:uses element:buffer
            Distribute("one-ready"),  # studio:uses element:distribute
            Transfer(),  # studio:uses element:transfer
            Deliver("wait"),  # studio:uses element:deliver
            **settings,
        )
        self.writer = Role(self, "input")  # studio:role writer
        self.reader = Role(self, "output")  # studio:role reader
# endregion


# region studio:connector:message-queue MessageQueue
class MessageQueue(Connector):
    """Holds items from any number of producers until its one consumer is ready, and drops new items
    while full."""

    def __init__(self, **settings: object) -> None:
        super().__init__(
            Buffer("shared", capacity=8, when_full="drop-newest"),  # studio:uses element:buffer
            Distribute("one-ready"),  # studio:uses element:distribute
            Transfer(),  # studio:uses element:transfer
            Deliver("poll", retry_ms=1),  # studio:uses element:deliver
            **settings,
        )
        self.producer = Role(self, "input")  # studio:role producer
        self.consumer = Role(self, "output")  # studio:role consumer
# endregion


# region studio:connector:competing-queue CompetingQueue
class CompetingQueue(Connector):
    """Holds items from producers and hands each one to the next ready consumer, so the consumers
    share the work."""

    def __init__(self, **settings: object) -> None:
        super().__init__(
            Buffer("shared", capacity=8, when_full="drop-newest"),  # studio:uses element:buffer
            Distribute("one-ready"),  # studio:uses element:distribute
            Transfer(),  # studio:uses element:transfer
            Deliver("poll", retry_ms=1),  # studio:uses element:deliver
            **settings,
        )
        self.producer = Role(self, "input")  # studio:role producer
        self.consumer = Role(self, "output")  # studio:role consumer
# endregion


# region studio:connector:publish-subscribe PublishSubscribe
class PublishSubscribe(Connector):
    """Delivers each published event to every subscriber whose match it is, and to every subscriber
    without a match. The publisher does not wait."""

    def __init__(self, **settings: object) -> None:
        super().__init__(
            Distribute("matching"),  # studio:uses element:distribute
            Transfer(),  # studio:uses element:transfer
            Deliver("reject"),  # studio:uses element:deliver
            **settings,
        )
        self.publisher = Role(self, "input")  # studio:role publisher
        self.subscriber = Role(self, "output")  # studio:role subscriber
# endregion


# region studio:connector:broadcast Broadcast
class Broadcast(Connector):
    """Delivers each event to every receiver at once, and a receiver that cannot take it loses it.
    """

    def __init__(self, **settings: object) -> None:
        super().__init__(
            Distribute("all"),  # studio:uses element:distribute
            Transfer(),  # studio:uses element:transfer
            Deliver("reject"),  # studio:uses element:deliver
            **settings,
        )
        self.sender = Role(self, "input")  # studio:role sender
        self.receiver = Role(self, "output")  # studio:role receiver
# endregion


# region studio:connector:call-return CallReturn
class CallReturn(Connector):
    """The caller waits for the matched reply, until it arrives or the call times out."""

    def __init__(self, **settings: object) -> None:
        super().__init__(
            Distribute("all"),  # studio:uses element:distribute
            Transfer(),  # studio:uses element:transfer
            Deliver("reject"),  # studio:uses element:deliver
            Reply(timeout_ms=1000, caller_waits=True),  # studio:uses element:reply
            **settings,
        )
        self.caller = Role(self, "input")  # studio:role caller
        self.callee = Role(self, "output")  # studio:role callee
        self.response = Role(self, "input", "reply")  # studio:role response
        self.return_ = Role(self, "output", "reply")  # studio:role return
# endregion


# region studio:connector:call-return-async AsyncCallReturn
class AsyncCallReturn(Connector):
    """The caller continues at once, and each matched reply arrives later at a continuation input on
    the caller."""

    def __init__(self, **settings: object) -> None:
        super().__init__(
            Distribute("all"),  # studio:uses element:distribute
            Transfer(),  # studio:uses element:transfer
            Deliver("reject"),  # studio:uses element:deliver
            Reply(timeout_ms=1000, caller_waits=False),  # studio:uses element:reply
            **settings,
        )
        self.caller = Role(self, "input")  # studio:role caller
        self.callee = Role(self, "output")  # studio:role callee
        self.response = Role(self, "input", "reply")  # studio:role response
        self.return_ = Role(self, "output", "reply")  # studio:role return
# endregion


# region studio:connector:correlated-join CorrelatedJoin
class CorrelatedJoin(Connector):
    """Waits until every branch has delivered its part of a request, then releases one item for it.
    """

    def __init__(self, **settings: object) -> None:
        super().__init__(
            Join(timeout_ms=1000),  # studio:uses element:join
            Distribute("all"),  # studio:uses element:distribute
            Transfer(),  # studio:uses element:transfer
            Deliver("reject"),  # studio:uses element:deliver
            **settings,
        )
        self.branch = Role(self, "input")  # studio:role branch
        self.complete = Role(self, "output")  # studio:role complete
# endregion


# region studio:connector:ping-echo PingEcho
class PingEcho(Connector):
    """The connector of a ping/echo watchdog. Each ping goes to one watched component as a call of
    its own, and the watchdog continues at once; the component's echo returns to the watchdog only,
    whose Watch takes it in itself. An echo later than Reply's timeout, the watchdog's, is lost."""

    def __init__(self, **settings: object) -> None:
        super().__init__(
            Distribute("all"),  # studio:uses element:distribute
            Transfer(),  # studio:uses element:transfer
            Deliver("reject"),  # studio:uses element:deliver
            Reply(timeout_ms=200, caller_waits=False),  # studio:uses element:reply
            **settings,
        )
        self.watchdog = Role(self, "input")  # studio:role watchdog
        self.monitored = Role(self, "output")  # studio:role monitored
        self.answer = Role(self, "input", "reply")  # studio:role answer
        self.report = Role(self, "output", "reply")  # studio:role report
        self._watching: PingEchoWatchdog | None = None

    def add_sender(self, output: Output[Any], phase: str = "request") -> None:
        """The watchdog's ping output makes it this connector's watchdog: it watches every component
        attached to receive pings, and its timeout is Reply's."""
        super().add_sender(output, phase)
        if phase == "request" and isinstance(output.owner, PingEchoWatchdog):
            self._watching = output.owner
            self._watching.uses(self)
            self._reply.timeout_ms = self._watching.timeout_ms
            for receiver in self._receivers:
                self._watching.watch(component_of(receiver.port))

    def add_receiver(self, port: Input[Any], match: str | None, phase: str = "request") -> None:
        super().add_receiver(port, match, phase)
        if phase == "request" and self._watching is not None:
            self._watching.watch(component_of(port))

    def ping(self, check: Check) -> None:
        """Send one ping to one watched component; the watchdog continues at once."""
        spawn(self._ping(check))

    async def _ping(self, check: Check) -> None:
        call = Call(self._watching)
        handling.set(self._watching)  # the ping travels from the watchdog
        token = calling.set(call)  # the component's echo settles this call
        try:
            receivers = [each for each in self._chosen(check.ping) if component_of(each.port) is check.component]
            handed = [await self._hand_over(each, check.ping) for each in receivers]
        finally:
            calling.reset(token)
        if not any(handed):  # refused: nothing returns, and the Watch judges the ping at its timeout
            return
        try:
            await self._reply.wait(call.reply, call.opened)
        except TimeoutError:  # later than the timeout: the Watch has judged it already
            return
        if any(component_of(each.port) is self._watching for each in self._returns):
            self._watching.echoed(check)
# endregion


# region studio:connector:heartbeat Heartbeat
class Heartbeat(Connector):
    """The connector of a heartbeat watchdog. Each watched component sends on its own; a heartbeat
    goes to the watchdog only, whose Watch takes it in itself, without a queue, and does not
    answer."""

    def __init__(self, **settings: object) -> None:
        super().__init__(
            Distribute("all"),  # studio:uses element:distribute
            Transfer(),  # studio:uses element:transfer
            Deliver("reject"),  # studio:uses element:deliver
            **settings,
        )
        self.monitored = Role(self, "input")  # studio:role monitored
        self.watchdog = Role(self, "output")  # studio:role watchdog

    def add_sender(self, output: Output[Any], phase: str = "request") -> None:
        """A watched component's heartbeat output: its Heartbeat routine beats here, at the
        watchdog's interval, and the watchdog watches its component."""
        super().add_sender(output, phase)
        output.heartbeats.append(self)
        watchdog = self.listening()
        if watchdog is not None and output.owner is not None:
            watchdog.watch(output.owner)

    def add_receiver(self, port: Input[Any], match: str | None, phase: str = "request") -> None:
        """The watchdog's input: it watches every component attached to send heartbeats."""
        super().add_receiver(port, match, phase)
        watchdog = self.listening()
        for sender in self._senders:
            if watchdog is not None and sender.owner is not None:
                watchdog.watch(sender.owner)

    def listening(self) -> HeartbeatWatchdog | None:
        """The watchdog whose Watch takes in this connector's heartbeats, once it is attached."""
        watchdogs = [component_of(each.port) for each in self._receivers]
        return next((each for each in watchdogs if isinstance(each, HeartbeatWatchdog)), None)

    async def offer(self, item: Any, sender: Output[Any] | None = None) -> None:
        """A heartbeat travels to the watchdog, which hears it from the sender's component."""
        for receiver in self._chosen(item):
            spawn(self._beat(receiver, item, sender))

    async def _beat(self, receiver: Attachment, item: Any, sender: Output[Any] | None) -> None:
        await self._travel(receiver, item, sender.owner if sender is not None else None)
        watchdog = component_of(receiver.port)
        if isinstance(watchdog, HeartbeatWatchdog) and sender is not None and sender.owner is not None:
            watchdog.heard(sender.owner)
# endregion


# region studio:policy-interface RoutingPolicy
class Observed:
    """What a routing policy observes of its receivers, as its telemetry reports it: here, each
    receiver as it is now, every one of them eligible. A platform may observe otherwise."""

    # The time a receiver's finished item takes to reach the policy as feedback, besides the network.
    feedback_ms: float = 0

    def eligible(self, receiver: Input[Any]) -> bool:
        return True

    def admissible(self, receiver: Input[Any]) -> bool:
        return component_of(receiver).can_admit()

    def queue_length(self, receiver: Input[Any]) -> float | None:
        """The items waiting at the receiver, None when unknown."""
        return component_of(receiver).queued

    def load(self, receiver: Input[Any]) -> float | None:
        """The items the receiver handles and holds waiting, None when unknown."""
        return component_of(receiver).admitted


class RoutingPolicy:
    """How a Dispatch chooses the one receiver of an item; an inline policy of a design fills this
    in. It chooses among the receivers it observes as eligible (`observed`). A random policy draws
    a number from 0 up to 1 with `draw`, which a platform may give a seed."""

    draw: Callable[[], float] = staticmethod(random.random)
    observed: Observed = Observed()
    # Whether it asks to hear when a receiver settles an item (`settled`).
    hears_settled = False

    def choose(self, receivers: list[Input[Any]], item: Any) -> Input[Any] | None:
        raise NotImplementedError

    def bound(self, receiver: Input[Any], weight: float) -> None:
        """Hears that the wiring bound `receiver` with the weight of its connection. Only a policy
        that weighs its receivers uses it."""

    def settled(self, receiver: Input[Any]) -> None:
        """Hears that `receiver` finished an item it was given. Only a policy that asks for feedback
        uses it."""

    def reset(self) -> None:
        """Forgets what it remembered: its component stopped."""

    def eligible(self, receivers: list[Input[Any]]) -> list[Input[Any]]:
        return [each for each in receivers if self.observed.eligible(each)]
# endregion


# region studio:policy:round-robin RoundRobin
class RoundRobin(RoutingPolicy):
    """Each eligible receiver in turn, starting after the last one chosen."""

    def __init__(self) -> None:
        self.last = -1

    def choose(self, receivers: list[Input[Any]], item: Any) -> Input[Any] | None:
        turn = receivers[self.last + 1:] + receivers[:self.last + 1]
        chosen = next(iter(self.eligible(turn)), None)
        if chosen is not None:
            self.last = receivers.index(chosen)
        return chosen

    def reset(self) -> None:
        self.last = -1
# endregion


# region studio:policy:uniform-random UniformRandom
class UniformRandom(RoutingPolicy):
    """Any eligible receiver, each as likely as the others."""

    def choose(self, receivers: list[Input[Any]], item: Any) -> Input[Any] | None:
        candidates = self.eligible(receivers)
        return candidates[int(self.draw() * len(candidates))] if candidates else None
# endregion


# region studio:policy:weighted-random WeightedRandom
class WeightedRandom(RoutingPolicy):
    """Any eligible receiver with a positive weight, as likely as its share of the weights. Each
    weight is its connection's, which the wiring binds (`weight=`)."""

    def __init__(self) -> None:
        self.weights: dict[Input[Any], float] = {}

    def bound(self, receiver: Input[Any], weight: float) -> None:
        self.weights[receiver] = weight

    def choose(self, receivers: list[Input[Any]], item: Any) -> Input[Any] | None:
        weighted = [(each, self.weights.get(each, 1)) for each in self.eligible(receivers)]
        weighted = [(each, weight) for each, weight in weighted if weight > 0]
        if not weighted:
            return None
        drawn = self.draw() * sum(weight for _, weight in weighted)
        for each, weight in weighted:
            drawn -= weight
            if drawn < 0:
                return each
        return weighted[-1][0]
# endregion


# region studio:policy:least-outstanding LeastOutstanding
class LeastOutstanding(RoutingPolicy):
    """The eligible receiver with the fewest items it was given and has not finished; it hears when
    one is finished."""

    hears_settled = True

    def __init__(self) -> None:
        self.outstanding: dict[Input[Any], int] = {}

    def choose(self, receivers: list[Input[Any]], item: Any) -> Input[Any] | None:
        candidates = self.eligible(receivers)
        if not candidates:
            return None
        chosen = min(candidates, key=lambda receiver: self.outstanding.get(receiver, 0))
        self.outstanding[chosen] = self.outstanding.get(chosen, 0) + 1
        return chosen

    def settled(self, receiver: Input[Any]) -> None:
        if self.outstanding.get(receiver, 0) > 0:
            self.outstanding[receiver] -= 1

    def reset(self) -> None:
        self.outstanding.clear()
# endregion


# region studio:policy:least-reported-queue LeastReportedQueue
class LeastReportedQueue(RoutingPolicy):
    """The eligible receiver that reports the shortest queue; one that reports none counts last."""

    def choose(self, receivers: list[Input[Any]], item: Any) -> Input[Any] | None:
        def queue(receiver: Input[Any]) -> float:
            length = self.observed.queue_length(receiver)
            return math.inf if length is None else length
        return min(self.eligible(receivers), key=queue, default=None)
# endregion


# region studio:policy:capacity-aware CapacityAware
class CapacityAware(RoutingPolicy):
    """The least loaded of the receivers that can admit the item now."""

    def choose(self, receivers: list[Input[Any]], item: Any) -> Input[Any] | None:
        def load(receiver: Input[Any]) -> float:
            value = self.observed.load(receiver)
            return math.inf if value is None else value
        admissible = [receiver for receiver in receivers if self.observed.admissible(receiver)]
        return min(admissible, key=load, default=None)
# endregion


# region studio:platform Platform
class Platform(Protocol):
    """The platform a design runs on. It is named here and not written out: it gives each host by
    its name, restarts a component (`restart`), keeps the time (`clock`), and gives each component
    its own seeded random stream (`random_for`). A platform that shares a host's processor slots
    also offers `slot(component)`, held while the component works; one with a network offers
    `transit(sender, receiver, item)`, the time an item takes between their hosts."""

    restart: Restart
    clock: Clock

    def host(self, name: str) -> Host: ...

    def random_for(self, component: Component) -> Callable[[], float]: ...
# endregion


# region studio:host Host
class Host(Protocol):
    """A host of the platform: it runs a component with `queue` waiting places, and gives it the
    platform. With a mean time to failure and to repair (`mttf_ms`, `mttr_ms`; none: it never
    fails), it fails and is repaired at random times of those means. Named, not written out."""

    mttf_ms: float | None
    mttr_ms: float | None

    def run(self, component: C, queue: int = 0) -> C: ...
# endregion


# region studio:platform:remote Remote
class Remote(Protocol):
    """The end of a connector on another host, which the platform reaches over the network. Named,
    not written out."""

    async def send(self, item: Any) -> None: ...
# endregion


# region studio:platform:restart Restart
class Restart(Protocol):
    """Starting a component again: a service of the platform, named and not written out. It
    returns the component's startup time in milliseconds, after which it serves again."""

    def __call__(self, component: Component) -> float: ...
# endregion


# region studio:platform:clock Clock
class Clock(Protocol):
    """The platform's time, in milliseconds: named, not written out. `after` runs an action later;
    `timeout` runs one after everything else due at the same instant, so that what arrives exactly
    at a timeout is in time."""

    def now(self) -> float: ...

    def after(self, ms: float, action: Callable[[], None]) -> None: ...

    def timeout(self, ms: float, action: Callable[[], None]) -> None: ...
# endregion


# region studio:restriction SendsOnlyOver
class SendsOnlyOver(Component):
    """The base of every style role class: a component whose outputs may be bound only over the
    connector classes its role class lists (`sends_over`; none: it binds no output to a
    connector), and, where the role's routes say so, only where the caller waits for the reply
    (`waits`). The check is made where the wiring binds an output; an output bound to nothing
    may still be declared and sent on. Replying to a call that reached it is always allowed."""

    sends_over: tuple[type[Connector], ...] = ()
    waits: bool | None = None

    def may_send_over(self, connector: Connector, phase: str = "request") -> bool:
        if phase == "reply":
            return True
        if not isinstance(connector, self.sends_over):
            return False
        return self.waits is None or connector.caller_waits() == self.waits
# endregion


# region studio:role:pipes-and-filters/source PipesAndFiltersSource
class PipesAndFiltersSource(SendsOnlyOver):
    """The source role of Pipes and filters: binds its outputs only over Queued or Pipe."""

    sends_over = (Queued, Pipe)
# endregion


# region studio:role:pipes-and-filters/filter Filter
class Filter(SendsOnlyOver):
    """The filter role of Pipes and filters: binds its outputs only over Queued or Pipe."""

    sends_over = (Queued, Pipe)
# endregion


# region studio:role:pipes-and-filters/sink Sink
class Sink(SendsOnlyOver):
    """The sink role of Pipes and filters, Workflow and Fork and join: binds no output to a
    connector."""

    sends_over = ()
# endregion


# region studio:role:brokered-worker/producer BrokeredWorkerProducer
class BrokeredWorkerProducer(SendsOnlyOver):
    """The producer role of Brokered worker: binds its outputs only over Queued, BlockingCall,
    MessageQueue, CallReturn or AsyncCallReturn."""

    sends_over = (Queued, BlockingCall, MessageQueue, CallReturn, AsyncCallReturn)
# endregion


# region studio:role:brokered-worker/broker Broker
class Broker(SendsOnlyOver):
    """The broker role of Brokered worker: binds its outputs only over Queued, Dispatch,
    BlockingCall, MessageQueue, CompetingQueue, CallReturn or AsyncCallReturn."""

    sends_over = (
        Queued, Dispatch, BlockingCall, MessageQueue, CompetingQueue, CallReturn, AsyncCallReturn)
# endregion


# region studio:role:brokered-worker/worker Worker
class Worker(SendsOnlyOver):
    """The worker role of Brokered worker: binds no output to a connector."""

    sends_over = ()
# endregion


# region studio:role:publish-subscribe/publisher Publisher
class Publisher(SendsOnlyOver):
    """The publisher role of Publish–subscribe: binds its outputs only over Queued or
    PublishSubscribe."""

    sends_over = (Queued, PublishSubscribe)
# endregion


# region studio:role:publish-subscribe/subscriber Subscriber
class Subscriber(SendsOnlyOver):
    """The subscriber role of Publish–subscribe: binds no output to a connector."""

    sends_over = ()
# endregion


# region studio:role:batch-sequential/producer BatchSequentialProducer
class BatchSequentialProducer(SendsOnlyOver):
    """The producer role of Batch sequential: binds its outputs only over Queued, MessageQueue,
    CompetingQueue, PublishSubscribe, Broadcast, Dispatch, Pipe or CorrelatedJoin."""

    sends_over = (
        Queued, MessageQueue, CompetingQueue, PublishSubscribe, Broadcast, Dispatch, Pipe,
        CorrelatedJoin)
# endregion


# region studio:role:batch-sequential/gate Gate
class Gate(SendsOnlyOver):
    """The gate role of Batch sequential: binds its outputs only over Queued, MessageQueue,
    CompetingQueue, PublishSubscribe, Broadcast, Dispatch, Pipe or CorrelatedJoin."""

    sends_over = (
        Queued, MessageQueue, CompetingQueue, PublishSubscribe, Broadcast, Dispatch, Pipe,
        CorrelatedJoin)
# endregion


# region studio:role:batch-sequential/consumer Consumer
class Consumer(SendsOnlyOver):
    """The consumer role of Batch sequential and Asynchronous messaging: binds no output to a
    connector."""

    sends_over = ()
# endregion


# region studio:role:workflow/source WorkflowSource
class WorkflowSource(SendsOnlyOver):
    """The source role of Workflow: binds its outputs only over Queued, MessageQueue,
    CompetingQueue, PublishSubscribe, Broadcast, Dispatch, Pipe or CorrelatedJoin."""

    sends_over = (
        Queued, MessageQueue, CompetingQueue, PublishSubscribe, Broadcast, Dispatch, Pipe,
        CorrelatedJoin)
# endregion


# region studio:role:fork-join/fork Fork
class Fork(SendsOnlyOver):
    """The fork role of Fork and join: binds its outputs only over Broadcast or Queued."""

    sends_over = (Broadcast, Queued)
# endregion


# region studio:role:fork-join/branch Branch
class Branch(SendsOnlyOver):
    """The branch role of Fork and join: binds its outputs only over CorrelatedJoin."""

    sends_over = (CorrelatedJoin,)
# endregion


# region studio:role:asynchronous-messaging/producer AsynchronousMessagingProducer
class AsynchronousMessagingProducer(SendsOnlyOver):
    """The producer role of Asynchronous messaging: binds its outputs only over Queued, MessageQueue
    or CompetingQueue."""

    sends_over = (Queued, MessageQueue, CompetingQueue)
# endregion


# region studio:role:implicit-invocation/announcer Announcer
class Announcer(SendsOnlyOver):
    """The announcer role of Implicit invocation: binds its outputs only over PublishSubscribe or
    Broadcast."""

    sends_over = (PublishSubscribe, Broadcast)
# endregion


# region studio:role:implicit-invocation/handler Handler
class Handler(SendsOnlyOver):
    """The handler role of Implicit invocation: binds its outputs only over BlockingCall, CallReturn
    or AsyncCallReturn."""

    sends_over = (BlockingCall, CallReturn, AsyncCallReturn)
# endregion


# region studio:role:data-triggered/store DataTriggeredStore
class DataTriggeredStore(SendsOnlyOver):
    """The store role of Data-triggered: binds its outputs only over PublishSubscribe or
    Broadcast."""

    sends_over = (PublishSubscribe, Broadcast)
# endregion


# region studio:role:call-return/caller Caller
class Caller(SendsOnlyOver):
    """The caller role of Call–return: binds its outputs only over BlockingCall, CallReturn or
    AsyncCallReturn."""

    sends_over = (BlockingCall, CallReturn, AsyncCallReturn)
# endregion


# region studio:role:call-return/callee Callee
class Callee(SendsOnlyOver):
    """The callee role of Call–return: binds no output to a connector."""

    sends_over = ()
# endregion


# region studio:role:client-server/client Client
class Client(SendsOnlyOver):
    """The client role of Client–server, Object / abstract data type and Service-oriented: binds its
    outputs only over BlockingCall, CallReturn or AsyncCallReturn."""

    sends_over = (BlockingCall, CallReturn, AsyncCallReturn)
# endregion


# region studio:role:client-server/server Server
class Server(SendsOnlyOver):
    """The server role of Client–server: binds no output to a connector."""

    sends_over = ()
# endregion


# region studio:role:main-subroutine/main Main
class Main(SendsOnlyOver):
    """The main role of Main program and subroutines: binds its outputs only over BlockingCall or
    CallReturn, where the caller waits for the reply."""

    sends_over = (BlockingCall, CallReturn)
    waits = True
# endregion


# region studio:role:main-subroutine/subroutine Subroutine
class Subroutine(SendsOnlyOver):
    """The subroutine role of Main program and subroutines: binds its outputs only over BlockingCall
    or CallReturn, where the caller waits for the reply."""

    sends_over = (BlockingCall, CallReturn)
    waits = True
# endregion


# region studio:role:object-oriented/object ObjectOrientedObject
class ObjectOrientedObject(SendsOnlyOver):
    """The object role of Object / abstract data type: binds its outputs only over BlockingCall,
    CallReturn or AsyncCallReturn."""

    sends_over = (BlockingCall, CallReturn, AsyncCallReturn)
# endregion


# region studio:role:service-oriented/registry Registry
class Registry(SendsOnlyOver):
    """The registry role of Service-oriented: binds no output to a connector."""

    sends_over = ()
# endregion


# region studio:role:service-oriented/provider Provider
class Provider(SendsOnlyOver):
    """The provider role of Service-oriented: binds its outputs only over BlockingCall, CallReturn
    or AsyncCallReturn."""

    sends_over = (BlockingCall, CallReturn, AsyncCallReturn)
# endregion


# region studio:role:blackboard/board Board
class Board(SendsOnlyOver):
    """The board role of Blackboard: binds its outputs only over PublishSubscribe or Broadcast."""

    sends_over = (PublishSubscribe, Broadcast)
# endregion


# region studio:role:model-view-controller/model Model
class Model(SendsOnlyOver):
    """The model role of Model–View–Controller: binds its outputs only over PublishSubscribe or
    Broadcast."""

    sends_over = (PublishSubscribe, Broadcast)
# endregion


# region studio:role:microservice/store MicroserviceStore
class MicroserviceStore(SendsOnlyOver):
    """The store role of Microservices: binds no output to a connector."""

    sends_over = ()
# endregion


# region studio:role:broker/service Service
class Service(SendsOnlyOver):
    """The service role of Broker: binds no output to a connector."""

    sends_over = ()
# endregion


# region studio:role:industrial-edge/cloud Cloud
class Cloud(SendsOnlyOver):
    """The cloud role of Industrial edge: binds no output to a connector."""

    sends_over = ()
# endregion


@dataclass(eq=False)
class Check:
    """One ping a ping/echo watchdog sent to one component, in one of its serving periods."""

    component: Component
    ping: Any
    serving: object | None
    echoed: bool = False
    judged: bool = False


# region studio:watchdog:ping-echo PingEchoWatchdog
class PingEchoWatchdog(Component):
    """A ping/echo watchdog: its Watch pings each watched component every `interval_ms` over its
    PingEcho connector, and judges each ping once, `timeout_ms` after sending it. An echo that has
    arrived by then, even exactly then, passes the check; otherwise the check is missed and the
    component is suspected. With on_failure "restart" the Watch restarts it through the platform and
    sends it no ping for its startup time, its grace period, so that no restart loop follows; with
    "report" it only reports, keeps pinging every round, and trusts the component again after its
    next echo in time. The Watch sends and takes in its messages itself: its input has no handler."""

    def __init__(self, ping: Callable[[], Any], interval_ms: float, timeout_ms: float,
                 on_failure: str = "restart", **life_cycle: Any) -> None:
        super().__init__(**life_cycle)
        self.interval_ms, self.timeout_ms, self.on_failure = interval_ms, timeout_ms, on_failure
        self.suspected: set[Component] = set()
        self._ping, self._watched, self._grace = ping, [], {}
        self._connector: PingEcho | None = None

    async def take_in(self, echo: Any) -> None:
        """The Watch's input. Its connector hands it each echo with the ping it answers (`echoed`)."""

    def uses(self, connector: PingEcho) -> None:
        self._connector = connector

    def watch(self, component: Component) -> None:
        if component not in self._watched:
            self._watched.append(component)

    def began(self) -> None:
        """When it begins serving, it trusts everyone and starts a round."""
        super().began()
        self.suspected.clear()
        self._grace.clear()
        self._round(self.serving)

    def stopped(self) -> None:
        """While it does not serve, it does nothing and forgets what it knew."""
        super().stopped()
        self.suspected.clear()

    def _round(self, serving: object | None) -> None:
        if self.serving is not serving:
            return
        clock = self.platform.clock
        for component in self._watched:
            if clock.now() < self._grace.get(component, 0):  # in its grace period after a restart
                continue
            check = Check(component, self._ping(), serving)
            self.send_ping(check)
            clock.timeout(self.timeout_ms, lambda check=check: self._judge(check))
        clock.after(self.interval_ms, lambda: self._round(serving))

    def send_ping(self, check: Check) -> None:
        """One ping to one watched component, over the watchdog's PingEcho connector."""
        if self._connector is not None:
            self._connector.ping(check)

    def echoed(self, check: Check) -> None:
        """An echo reached the Watch. One for an earlier serving period, or after the judgment, is
        ignored."""
        if check.serving is self.serving and not check.judged:
            check.echoed = True

    def _judge(self, check: Check) -> None:
        if check.serving is not self.serving:
            return
        check.judged = True
        if check.echoed:
            self.suspected.discard(check.component)
            return
        self.suspected.add(check.component)
        if self.on_failure == "restart":
            startup_ms = self.platform.restart(check.component)
            self._grace[check.component] = self.platform.clock.now() + startup_ms
# endregion


# region studio:watchdog:heartbeat HeartbeatWatchdog
class HeartbeatWatchdog(Component):
    """A heartbeat watchdog: its Watch keeps one timer per watched component. Each heartbeat that
    arrives sets that component's timer to `timeout_ms` and trusts it; when the Watch begins
    serving, every timer is set to `timeout_ms`. When a timer runs out, the component is suspected.
    With on_failure "restart" the Watch restarts it through the platform and sets its timer to the
    component's startup time plus the timeout; with "report" it sets the timer to the timeout again
    and trusts the component after its next heartbeat. The interval is the one its watched
    components' Heartbeat routines send at."""

    def __init__(self, interval_ms: float, timeout_ms: float, on_failure: str = "restart", **life_cycle: Any) -> None:
        super().__init__(**life_cycle)
        self.interval_ms, self.timeout_ms, self.on_failure = interval_ms, timeout_ms, on_failure
        self.suspected: set[Component] = set()
        self._watched: list[Component] = []
        self._deadline: dict[Component, float] = {}

    async def take_in(self, heartbeat: Any) -> None:
        """The Watch's input. Its connector hands it each heartbeat with its sender (`heard`)."""

    def watch(self, component: Component) -> None:
        if component not in self._watched:
            self._watched.append(component)

    def began(self) -> None:
        """When it begins serving, it trusts everyone and sets every timer to the timeout."""
        super().began()
        self.suspected.clear()
        for component in self._watched:
            self._set_timer(component, self.timeout_ms)

    def stopped(self) -> None:
        """While it does not serve, it does nothing and forgets what it knew."""
        super().stopped()
        self.suspected.clear()

    def heard(self, component: Component) -> None:
        """A heartbeat reached the Watch: the component is trusted, and its timer is set anew."""
        if self.serving is None:
            return
        self.watch(component)
        self.suspected.discard(component)
        self._set_timer(component, self.timeout_ms)

    def _set_timer(self, component: Component, ms: float) -> None:
        clock, serving = self.platform.clock, self.serving
        self._deadline[component] = clock.now() + ms
        clock.timeout(ms, lambda: self._expire(component, serving))

    def _expire(self, component: Component, serving: object | None) -> None:
        if self.serving is not serving or self.platform.clock.now() < self._deadline[component]:
            return  # a later heartbeat moved the timer
        self.suspected.add(component)
        startup_ms = self.platform.restart(component) if self.on_failure == "restart" else 0
        self._set_timer(component, startup_ms + self.timeout_ms)
# endregion
