# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy", "imageio-ffmpeg"]
# ///
"""Run uv run scripts/render_voidbound_clip_foley.py after editing the clip that follows the first exercise.

The stereo effects of the clip, on the clock of the whole clip. All material is synthesized
here with the makers of the opening's stem, no sampled sounds. Its music is a track of its own.
"""
import json
import re
import subprocess
import sys
from hashlib import sha256
from pathlib import Path

import numpy as np
from imageio_ffmpeg import get_ffmpeg_exe

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_voidbound_foley import RATE, ROOT, TAU, air, ease, edges, impact, oscillator, place, time  # noqa: E402


def edit():
    return json.loads(subprocess.check_output(['node', 'scripts/voidbound-clip-times.mjs', 'effects'], cwd=ROOT))


def fans(mix, edit):
    """All that one hears after the repair. The breaker falls, the fan stumbles and runs on."""
    speed = np.array(edit['speed'])
    t = time(.01 * len(speed) - .02)
    rpm = np.interp(t, .01 * np.arange(len(speed)), speed) * (1 + .0016 * np.sin(3 * t))
    blades = oscillator(147 * rpm) + .47 * oscillator(294 * rpm) + .15 * oscillator(588 * rpm)
    fan = blades + .94 * air(t, 102, 318) + .41 * air(t, 405, 1110)
    place(mix, 0, fan * edges(t, .5, .45) * rpm ** 1.4, -31, .22)
    impact(mix, edit['breaker'], 126, -20, .3)
    impact(mix, edit['breaker'] + .074, 342, -23, .3)


def seals(mix, edit):
    """The cabins open one after another along the ship, heard through her hull."""
    puffs = np.random.default_rng(311)
    for i in range(8):
        at = edit['opened'] + .7 + .39 * i + puffs.uniform(-.09, .09)
        pan, far = -.62 + .16 * i, 1.5 * abs(i - 2)
        t = time(.9)
        breath = air(t, 420, 2300) * np.exp(-5.5 * t) + .5 * air(t, 1700, 5200) * np.exp(-13 * t)
        place(mix, at, edges(t, .012, .3) * breath, -39 - far, pan)
        impact(mix, at + .11, puffs.uniform(78, 98), -31 - far, pan)


def hum(mix, start, stop, level):
    """The bridge at rest."""
    t = time(stop - start)
    tone = oscillator(58 + .2 * np.sin(.7 * t)) + .5 * oscillator(116.4 + .3 * np.sin(.5 * t))
    place(mix, start, edges(t, .8, .5) * (tone + .7 * air(t, 74, 330)), level)


def scanner(mix, edit):
    """The scanner on the bridge: one wave that runs out through the whole system, and much
    later a small warm tone for the only ship that it finds."""
    begin = edit['cues']['all-clear']['start'] + .2
    t = time(edit['scanned'] - begin)
    rise = 196 * 3 ** ease(t / t[-1])
    glass = oscillator(rise) + .5 * oscillator(1.503 * rise) + .18 * oscillator(3.01 * rise)
    place(mix, begin, edges(t, .5, .9) * (glass * (.5 + .5 * t / t[-1]) + .6 * air(t, 900, 4200) * (t / t[-1]) ** 2), -41, -.12)
    t = time(2.6)
    for pitch, late in ((440, 0), (659.3, .12)):
        place(mix, edit['ours'] + late, edges(t, .03, 1.4) * np.exp(-1.7 * t) * (oscillator(np.full(len(t), pitch)) + .2 * oscillator(np.full(len(t), 2 * pitch))), -36, -.06)


def silence(mix, edit):
    """The static in which nobody speaks, at the torn antenna. It is gone when one sees the
    ship alone in the dark."""
    cues = edit['cues']
    start, stop = cues['far-from-home']['start'] - .2, edit['alone'] + .6
    t = time(stop - start)
    flutter = .62 + .05 * np.sin(31 * t) + .10 * air(t, 4, 15)
    place(mix, start, edges(t, 1.4, 1.2) * air(t, 410, 3550) * flutter, -50, -.1)


def lid(mix, edit):
    begin, shut = edit['lid']
    t = time(shut - begin)
    motor = oscillator(152 - 38 * ease(t / t[-1])) + .5 * oscillator(304 - 76 * ease(t / t[-1])) + .35 * air(t, 480, 1900)
    place(mix, begin, edges(t, .09, .05) * motor, -41, .05)
    impact(mix, shut - .01, 92, -19, .04)
    impact(mix, shut + .12, 236, -26, .1)


def launch(mix, edit):
    start, stop = edit['swings']
    t = time(stop - start)
    load = ease(t / .5) * ease((t[-1] - t) / .6)
    place(mix, start, edges(t, .12, .12) * load * (oscillator(58 + 34 * load) + .45 * oscillator(3.02 * (58 + 34 * load)) + .5 * air(t, 90, 420)), -36, -.15)
    impact(mix, stop, 71, -27, -.1)
    impact(mix, edit['grip'], 188, -25, 0)
    # The spring lets her go.
    t = time(1.3)
    place(mix, edit['free'], edges(t, .004, .6) * (oscillator(44 + 60 * np.exp(-19 * t)) * np.exp(-4.1 * t) + .3 * air(t, 60, 240) * np.exp(-8 * t)), -24)
    # Her engine, felt in the arm for a moment, and then she is too far away.
    t = time(3.3)
    # It is there with the hit of the music, like her light.
    burn = ease(t / .06) * (.55 + .75 * np.exp(-t / .35)) * np.exp(-.85 * np.maximum(0, t - .8))
    place(mix, edit['burns'], edges(t, .01, .9) * burn * (air(t, 36, 150) + .4 * air(t, 160, 520) + .5 * oscillator(41 + 2 * np.sin(9 * t))), -25)
    # The blow of it, below the bass of the music.
    t = time(1.1)
    place(mix, edit['burns'], edges(t, .006, .4) * np.exp(-t / .28) * oscillator(34 + 34 * np.exp(-t / .09)), -23)


def static(mix, edit):
    """Thin static, and in it a small double beat that somebody made. It comes when Sophia
    has spoken, and grows clear as the star begins to count."""
    start, stop = edit['cues']['past-the-rings']['lines'][1] - 1.3, edit['cues']['before-dawn']['start']
    t = time(stop - start)
    flutter = .6 + .05 * np.sin(37 * t) + .11 * air(t, 3, 13)
    # Between Sophia's line and her father's one hears it best.
    speaks = edit['cues']['past-the-rings']['lines'][1]
    alone = 1 - ease((t - (speaks - start - .25)) / .6)
    place(mix, start, edges(t, .3, .7) * air(t, 480, 3300) * flutter * (1 + 2.2 * alone), -51, 0)
    # Twice as slow as the beat of the music, and in step with it.
    at = edit['beat'] - 1.2 * np.floor((edit['beat'] - start - .3) / 1.2)
    while at < stop - .5:
        near = ease((at - start) / (edit['pulse'] - start))
        for offset, pitch, length in ((0, 659, .11), (.17, 880, .15)):
            b = time(length + .12)
            tone = oscillator(np.full(len(b), pitch)) + .22 * oscillator(np.full(len(b), 2.01 * pitch))
            place(mix, at + offset, edges(b, .014, .11) * tone * (1 + .2 * air(b, 500, 2600)), -47 + 9 * near + (14 if at < speaks - .1 else 4), 0)
        at += 1.2


def render():
    cues = edit()
    mix = np.zeros((round((cues['clipEnd'] + 1) * RATE), 2), np.float32)
    fans(mix, cues)
    seals(mix, cues)
    hum(mix, cues['cues']['all-clear']['start'], cues['cues']['far-from-home']['start'], -45)
    scanner(mix, cues)
    silence(mix, cues)
    hum(mix, cues['cues']['two-cameras']['start'], cues['cues']['buoy-away']['start'], -45)
    lid(mix, cues)
    launch(mix, cues)
    static(mix, cues)
    hum(mix, cues['cues']['before-dawn']['start'], cues['clipEnd'], -47)
    # The same short returns from the bulkheads as in the opening.
    dry = mix.copy()
    for delay, gain in [(.013, .12), (.021, .09), (.035, .06), (.052, .03)]:
        n = round(delay * RATE)
        mix[n:] += dry[:-n, ::-1] * gain
    path = ROOT / 'assets/voidbound/clip-1-foley.mp3'
    subprocess.run([get_ffmpeg_exe(), '-loglevel', 'error', '-f', 'f32le', '-ar', str(RATE),
                    '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', '-y', path],
                   input=mix.astype('<f4', copy=False).tobytes(), check=True)
    revision = sha256(path.read_bytes()).hexdigest()[:16]
    player = ROOT / 'js/voidbound/foley.mjs'
    player.write_text(re.sub(r"(clipRevision = '\?mix=)\w+'", rf"\g<1>{revision}'", player.read_text()))
    subprocess.check_call(['node', 'scripts/voidbound-clip-times.mjs', 'effects', '--sign'], cwd=ROOT)
    peak = 20 * np.log10(np.abs(mix).max())
    print(f'{path.stat().st_size // 1024} KB, {len(mix) / RATE:.1f} s, peak {peak:.1f} dB')


if __name__ == '__main__':
    render()
