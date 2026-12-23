"""Turn the selected facial controls into a small fixed-rate player track."""

import math
from bisect import bisect_right


FPS = 30


def bilateral(name):
    return (name + "L", name + "R")


def lips(name):
    return tuple(name + part for part in ("UL", "UR", "DL", "DR"))


# Each family is a set of controls to average. Prefer native expression
# names. A rig that already exports a combined channel needs no averaging.
CONTROLS = {
    "jawOpen": ("jawOpen",),
    "mouthClose": lips("mouthLipsTogether"),
    "mouthStretch": bilateral("mouthStretch"),
    "mouthFunnel": lips("mouthFunnel"),
    "mouthPucker": lips("mouthLipsPurse"),
    "mouthPress": lips("mouthPress"),
    "mouthUpperLipRaise": bilateral("mouthUpperLipRaise"),
    "mouthLowerLipDepress": bilateral("mouthLowerLipDepress"),
    "eyeBlink": bilateral("eyeBlink"),
    "jawLeft": ("jawLeft",),
    "jawRight": ("jawRight",),
    "jawBack": ("jawBack",),
    "jawFwd": ("jawFwd",),
    "eyeWiden": bilateral("eyeWiden"),
    "eyeSquint": bilateral("eyeSquintInner"),
    "tongueTipUp": ("tongueTipUp",),
    "mouthDimple": bilateral("mouthDimple"),
    # Preserve left and right, and separate the inner brow from its tail.
    **{key: (key,) for family in ("browRaiseIn", "browRaiseOuter", "mouthCornerPull",
                                   "mouthCornerDepress") for key in bilateral(family)},
    "browDown": bilateral("browDown"),
}


def select_controls(names):
    # Keep the original Unreal Name object for get_float_keys().
    raw = {str(name).casefold().removeprefix("ctrl_expressions_"): name for name in names}
    selected = {}
    for channel, family in CONTROLS.items():
        keys = [raw[key.casefold()] for key in family if key.casefold() in raw]
        if keys:
            selected[channel] = keys
        elif channel.casefold() in raw:
            selected[channel] = [raw[channel.casefold()]]
    if "jawOpen" not in selected:
        raise ValueError(f"No jawOpen control. Check the face rig. Available curves: {sorted(raw)}")
    return selected


def sample(times, values, seconds):
    """Sample linear keys, holding the nearest endpoint outside the keyed range."""
    right = bisect_right(times, seconds)
    if right == 0:
        return values[0]
    if right == len(times):
        return values[-1]
    left = right - 1
    fraction = (seconds - times[left]) / (times[right] - times[left])
    return values[left] + fraction * (values[right] - values[left])


def validated_keys(name, keys):
    if not keys:
        raise ValueError(f"{name} has no key data")
    times, values = map(list, keys)
    if not times or len(times) != len(values):
        raise ValueError(f"{name} has missing or mismatched float keys")
    if not all(math.isfinite(x) for x in times + values) or times != sorted(times):
        raise ValueError(f"{name} has non-finite or unordered keys")
    return times, values


def pack(clip, duration, controls, read_keys):
    count = math.ceil(duration * FPS) + 1
    channels = {}
    for channel, names in controls.items():
        curves = [validated_keys(name, read_keys(name)) for name in names]
        frames = []
        for i in range(count):
            level = sum(sample(t, v, i / FPS) for t, v in curves) / len(curves)
            frames.append(round(min(1, max(0, level)), 4))
        channels[channel] = frames
    return dict(version=1, clip=clip, fps=FPS, duration=duration, channels=channels)


def pack_frames(clip, duration, frames):
    """Read dense expression maps from an offline audio solve at 30 fps."""
    # SpeechToAnimNode can pad the resampled audio to the end of the
    # SoundWave with an empty map. Hold the last real pose for this frame.
    if frames and not frames[-1]:
        frames = frames[:-1]
    if not frames or abs(len(frames) - duration * FPS) > 2:
        raise ValueError(f"{clip} returned {len(frames)} frames for {duration}s of audio")
    names = set()
    for i, frame in enumerate(frames):
        if not frame:
            raise ValueError(f"{clip} has no facial data at frame {i}")
        names.update(frame)
    controls = select_controls(names)
    times = [i / FPS for i in range(len(frames))]

    def read_keys(name):
        values = []
        for i, frame in enumerate(frames):
            if name not in frame:
                raise ValueError(f"{clip} is missing {name} at frame {i}")
            values.append(frame[name])
        return times, values

    return pack(clip, duration, controls, read_keys)


def validate(track, clip, duration):
    if (track.get("version"), track.get("clip"), track.get("fps"), track.get("duration")) != (
            1, clip, FPS, duration):
        raise ValueError(f"{clip} has incorrect version, clip ID, frame rate or audio duration")
    channels = track["channels"]
    if not isinstance(channels, dict) or "jawOpen" not in channels:
        raise ValueError(f"{clip} has no jawOpen curve")
    for channel, data in channels.items():
        if channel not in CONTROLS or not isinstance(data, list) or len(data) != math.ceil(duration * FPS) + 1:
            raise ValueError(f"{clip} has an unknown or incomplete {channel} curve")
        if not all(type(x) in (int, float) and 0 <= x <= 1 for x in data):
            raise ValueError(f"{clip} has invalid {channel} samples")
    jaw = channels["jawOpen"]
    if max(jaw) - min(jaw) < 0.001:
        raise ValueError(f"{clip} has a static jaw. Inspect the export and the face rig.")
