"""The checks of the handlers you write: each one runs a single handler of a component, alone, for one alternative of
its specification, and compares what it did with what the specification says.

A check builds the component on a recording platform, which records instead of running: it sets the component's state,
makes `pick` choose the alternative under test, delivers one event of the request class the guard names, and records
the processing time, the draw, the sends (in their order), the state the handler leaves, and the timers it starts.
A check that fails names what differed, such as "Sent on retry; the specification sends on decoded."

It is read-only: the Studio writes the checks from the design.
"""
from __future__ import annotations

import sys
from enum import Enum
from importlib import import_module, invalidate_caches
from importlib.util import cache_from_source
from pathlib import Path
from typing import Any

from studio_framework import Component, Output
from studio_platform import SimulatedLoop

# The modules a check imports afresh, so that it runs the code as it is now: every module in this folder but these.
_FIXED = {"studio_framework", "studio_platform", "studio_checks"}


def fresh(*names: str) -> list[Any]:
    """Import each name, given as "module.Name", from the modules as they are now on disk: the design's modules are
    imported again from their source, never from a cached compilation, so that every edit since the last check
    counts, even one that keeps the file's size and time. Bytecode writing is off only while they are imported."""
    folder = Path(__file__).resolve().parent
    for module_name, module in list(sys.modules.items()):
        file = getattr(module, "__file__", None)
        if module_name not in _FIXED and file and Path(file).resolve().parent == folder:
            del sys.modules[module_name]
    for source in folder.glob("*.py"):
        if source.stem not in _FIXED:
            Path(cache_from_source(str(source))).unlink(missing_ok=True)
    invalidate_caches()
    before = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    try:
        found = []
        for name in names:
            module_name, attribute = name.rsplit(".", 1)
            found.append(getattr(import_module(module_name), attribute))
        return found
    finally:
        sys.dont_write_bytecode = before


class RecordingPlatform:
    """Stands in for the platform while one handler runs: it records what the handler does instead of running it.
    The processing time takes no time, `pick` returns the alternative under test, a timer is noted and never fires,
    and a send goes nowhere."""

    def __init__(self, component: Component, alternative: int) -> None:
        self.alternative = alternative
        self.worked_ms = 0
        self.draws: list[tuple[float, ...]] = []
        self.timers: list[tuple[str, float]] = []
        self.sends: list[tuple[str, Any]] = []
        component.platform = self  # type: ignore[assignment]
        component.work = self._work  # type: ignore[method-assign]
        component.pick = self._pick  # type: ignore[method-assign]
        component.after = self._after  # type: ignore[method-assign]
        for name, output in vars(component).items():
            if isinstance(output, Output):
                output.sinks = [self._sink(name)]

    async def _work(self, ms: float) -> None:
        self.worked_ms += ms

    def _pick(self, *weights: float) -> int:
        self.draws.append(weights)
        return self.alternative if len(weights) > 1 else 0

    def _after(self, ms: float, handler: Any) -> None:
        self.timers.append((getattr(handler, "__name__", str(handler)), ms))

    def _sink(self, name: str) -> Any:
        async def sent(item: Any) -> None:
            self.sends.append((name, item))
        return sent


def _joined(items: list[str]) -> str:
    return items[0] if len(items) == 1 else f"{', '.join(items[:-1])} and {items[-1]}"


def _a(word: str) -> str:
    return f"{'an' if word[:1].lower() in 'aeiou' else 'a'} {word}"


def _number(value: float) -> str:
    return f"{value:g}"


def _sends(ports: list[str]) -> str:
    return f"on {_joined(ports)}" if ports else "nothing"


def _timers(timers: list[tuple[str, float]]) -> str:
    return _joined([f"timer {port} in {_number(ms)} ms" for port, ms in timers]) if timers else "no timer"


def _draw(weights: tuple[float, ...] | list[float]) -> str:
    return f"pick({', '.join(_number(weight) for weight in weights)})"


def _proportional(left: tuple[float, ...] | list[float], right: tuple[float, ...] | list[float]) -> bool:
    """Whether two lists of weights give each alternative the same chance."""
    if len(left) != len(right) or not sum(left) > 0 or not sum(right) > 0:
        return False
    return all(abs(a / sum(left) - b / sum(right)) < 1e-9 for a, b in zip(left, right))


def _state(value: Any) -> str:
    return value.name if isinstance(value, Enum) else str(value)


def _differences(recorded: RecordingPlatform, item: Any, ending: Any, starting: Any, expected: dict) -> list[str]:
    """What the handler did unlike its specification, one sentence each."""
    names = expected["ports"]
    found = []
    if recorded.worked_ms != expected["works_ms"]:
        worked, works = _number(recorded.worked_ms), _number(expected["works_ms"])
        found.append(f"Worked {worked} ms; the specification works {works} ms.")
    weights = expected.get("draws")
    if weights is not None:
        drawn = recorded.draws
        if len(drawn) != 1 or not _proportional(drawn[0], weights):
            did = " and ".join(_draw(each) for each in drawn) if drawn else "nothing"
            found.append(f"Drew {did}; the specification draws {_draw(weights)}.")
    sent = [names.get(name, name) for name, _ in recorded.sends]
    wanted = [port for _, port, _ in expected["sends"]]
    if sent != wanted:
        found.append(f"Sent {_sends(sent)}; the specification sends {_sends(wanted)}.")
    else:
        for (_, payload), (_, port, event) in zip(recorded.sends, expected["sends"]):
            if type(payload).__name__ != event:
                found.append(f"Sent {_a(type(payload).__name__)} on {port}; the specification sends {_a(event)}.")
            elif getattr(payload, "request_id", None) != item.request_id:
                found.append(f"Sent on {port} {_a(event)} of another request; the specification sends one of"
                             f" the request it handles, such as {event}.of(item).")
    if "moves_to" in expected and ending is not expected["moves_to"]:
        did = f"stayed in {_state(ending)}" if ending is starting else f"moved to {_state(ending)}"
        wants = (f"stays in {_state(starting)}" if expected["moves_to"] is starting
                 else f"moves to {_state(expected['moves_to'])}")
        found.append(f"{did[0].upper()}{did[1:]}; the specification {wants}.")
    started = [(names.get(method, method), ms) for method, ms in recorded.timers]
    wanted_timers = [(port, ms) for _, port, ms in expected["timers"]]
    if started != wanted_timers:
        found.append(f"Started {_timers(started)}; the specification starts {_timers(wanted_timers)}.")
    return found


def check_handler(cls: type[Component], method: str, *, state: Any, request_class: str | None, alternative: int,
                  expected: dict, event: type) -> None:
    """Run `cls`'s handler `method` alone, in `state` (None: the type has no states), for an item of `request_class`,
    with `pick` choosing `alternative`, and raise `AssertionError` naming each difference from `expected`:

    - `works_ms`: the processing time in all;
    - `draws`: the weights `pick` draws with, in order (None: one outcome, no draw);
    - `sends`: `[attribute, port, event class]` per send, in order;
    - `moves_to`: the state it leaves the component in (left out when the type has no states);
    - `timers`: `[method, port, ms]` per timer, in order;
    - `ports`: the design's name of each output attribute and input method, which the message uses.
    """
    component = cls()
    if state is not None:
        component.state = state
    recorded = RecordingPlatform(component, alternative)
    item = event("check:1", request_class)
    loop = SimulatedLoop()
    try:
        loop.simulate(lambda: loop.create_task(getattr(component, method)(item)), until_ms=1)
    except NotImplementedError:
        raise AssertionError(f"{cls.__name__}.{method} is not written yet.") from None
    differences = _differences(recorded, item, component.state, state, expected)
    if differences:
        raise AssertionError(" ".join(differences))
