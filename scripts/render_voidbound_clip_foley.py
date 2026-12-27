# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy", "soundfile", "pyloudnorm", "imageio-ffmpeg"]
# ///
"""Run uv run scripts/render_voidbound_clip_foley.py after editing the clip that follows the first exercise.

The stereo effects of the clip, on the clock of the whole clip. Its music and its voices are tracks of their own.

One hears what the crew or the probe could hear. Inside there is air: the fan and the hologram. Outside
there is none, so of the ship only what her hull carries is heard, dull and deep, and the louder the nearer. Of the
star, which is far away, there is nothing but a breath when one looks at its plates through the telescope or they all
shut on “flies”. The torn antenna gives static. With the cut to the ship alone everything stops, and no effect sounds
until the star appears. All of it stays under the voices and the music.

The sounds lie in scripts/voidbound-effects. They were made with Stable Audio 3 Small SFX. Those of the shell are
the same as in the clip after the second exercise. The opening cabins, the tones of the scanner and the beat in the static are
synthesized, and the glass of the hologram is tuned, for they belong to the music. How loud something is says LOUD, in LUFS, as an ear hears it, at its
strongest moment.
"""
import json
import re
import subprocess
import sys
from hashlib import sha256
from pathlib import Path

import numpy as np
import pyloudnorm
import soundfile
from imageio_ffmpeg import get_ffmpeg_exe
from scipy.ndimage import gaussian_filter1d
from scipy.signal import butter, fftconvolve, sosfilt

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_voidbound_foley import RATE, ROOT, air, ease, edges, impact, oscillator, place, time  # noqa: E402

LOUD = {
    'fan': -24, 'breaker': -24, 'hull': -45, 'lamp': -42, 'holo': -38, 'static': -45,
    'plates': -42, 'shut': -31, 'opens': -36, 'deck': -46, 'lens': -45, 'servo': -40, 'latch': -30, 'arm': -36,
    'stop': -35, 'release': -32, 'wings': -31.5, 'ignition': -23, 'engine': -16.5, 'grit': -50, 'shadow': -35,
}


def edit():
    return json.loads(subprocess.check_output(['node', 'scripts/voidbound-clip-times.mjs', 'effects'], cwd=ROOT))


def sound(name):
    samples, rate = soundfile.read(ROOT / f'scripts/voidbound-effects/{name}.ogg')
    assert rate == RATE
    return samples


def heard(samples, seconds=.4):
    """How loud the loudest piece of so many seconds is, in LUFS."""
    meter, n = pyloudnorm.Meter(RATE, block_size=seconds), round(seconds * RATE)
    padded = np.pad(samples, ((n, n), (0, 0)))
    return max(meter.integrated_loudness(np.concatenate([padded[i:i + n]] * 2)) for i in range(0, len(padded) - n, n // 4))


def dull(samples, hertz, order=2):
    """What a wall or a hull lets through."""
    return sosfilt(butter(order, hertz, 'low', fs=RATE, output='sos'), samples, axis=0)


def stretched(samples, pace):
    """SAMPLES played at a PACE, a number or one for each moment."""
    at = np.cumsum(np.broadcast_to(pace, len(pace) if np.ndim(pace) else round(len(samples) / pace)))
    return np.stack([np.interp(at, np.arange(len(samples)), samples[:, side]) for side in (0, 1)], 1)


def endless(samples, count, melts=1.5, pace=None):
    """SAMPLES over and over for so many of them. Each time they go over into themselves, so nobody hears a seam."""
    over = round(melts * RATE)
    fade, once = np.linspace(0, np.pi / 2, over)[:, None], samples[:-over].copy()
    once[:over] = samples[:over] * np.sin(fade) + samples[-over:] * np.cos(fade)
    at = np.arange(count) if pace is None else np.cumsum(pace)
    whole = np.floor(at).astype(int)
    share = (at - whole)[:, None]
    return once[whole % len(once)] * (1 - share) + once[(whole + 1) % len(once)] * share


def far(samples, seconds=2.6, share=.55):
    """The same from very far away: it comes back from everywhere, and long after."""
    noise = np.random.default_rng(12).standard_normal((round(seconds * RATE), 2))
    tail = dull(noise, 700) * np.exp(-4.2 * time(seconds) / seconds)[:, None]
    tail /= np.sqrt((tail ** 2).sum(0))
    padded = np.pad(samples, ((0, len(tail)), (0, 0)))
    wet = np.stack([fftconvolve(padded[:, side], tail[:, side])[:len(padded)] for side in (0, 1)], 1)
    return padded * (1 - share) + wet * share


class Track:
    def __init__(self, seconds):
        self.mix = np.zeros((round((seconds + 1) * RATE), 2))
        self.parts = {}

    def lay(self, name, at, samples, softer=0, pan=0, gain=None, measured=None):
        """Puts SAMPLES where they begin, as loud as LOUD says and so many decibels SOFTER. GAIN is their course, and MEASURED what the loudness is taken from."""
        level = LOUD[name] - heard(samples if measured is None else measured)
        samples = samples * 10 ** ((level + softer) / 20) * np.sqrt([1 - pan, 1 + pan])
        if gain is not None:
            samples = samples * gain[:, None]
        start = max(0, round(at * RATE))
        samples = samples[max(0, -round(at * RATE)):len(self.mix) - start]
        self.mix[start:start + len(samples)] += samples


def held(values, per_second, start, stop, default=0.):
    """The course of something in the picture between two moments, for every sample."""
    values = np.array([default if value is None else value for value in values], float)
    return np.interp(np.arange(round((stop - start) * RATE)) / RATE + start, np.arange(len(values)) / per_second, values)


def still_turning(track, edit):
    """The fan is as fast as its blades. When the breaker falls it stumbles, and runs on."""
    speed = np.array(edit['speed'])
    t = time(.01 * len(speed) - .02)
    rpm = np.interp(t, .01 * np.arange(len(speed)), speed)
    fan = endless(sound('fan'), len(t), pace=.72 + .28 * rpm)
    # At half its speed a fan moves much less air.
    track.lay('fan', 0, fan, gain=edges(t, .5, .45) * rpm ** 1.6, measured=sound('fan')[:RATE])
    track.lay('breaker', edit['breaker'] - .03, sound('breaker'), pan=.25)
    # The other rail takes over: a second, softer relay behind the wall.
    track.lay('breaker', edit['breaker'] + .50, dull(stretched(sound('breaker'), 1.22), 1500), -13, .35)


def cabins_open(track, edit):
    """The camera glides along her side. Row by row the lights come on, heard through her hull. Then the cabins open, see seals."""
    start, stop = edit['cues']['cabins-open']['start'], edit['cues']['all-clear']['start']
    rumble(track, edit, start, stop, .7, .5)
    lamp = dull(sound('lamp'), 900)
    for i in range(5):
        track.lay('lamp', edit['music'] + .2 + .42 * i, stretched(lamp, 1 + .05 * (i % 3)), -1.2 * i, -.5 + .25 * i)


def seals(track, begin):
    """Each cabin lets out a breath of air, and its bolt falls back. The bulkheads nearby return the sound."""
    puffs, dry = np.random.default_rng(311), np.zeros((round(6 * RATE), 2), np.float32)
    for i in range(8):
        at, pan, further = .1 + .39 * i + puffs.uniform(-.09, .09), -.62 + .16 * i, 1.5 * abs(i - 2)
        t = time(.9)
        breath = air(t, 420, 2300) * np.exp(-5.5 * t) + .5 * air(t, 1700, 5200) * np.exp(-13 * t)
        place(dry, at, edges(t, .012, .3) * breath, -39 - further, pan)
        impact(dry, at + .11, puffs.uniform(78, 98), -31 - further, pan)
    wet = dry.copy()
    for delay, gain in [(.013, .12), (.021, .09), (.035, .06), (.052, .03)]:
        n = round(delay * RATE)
        wet[n:] += dry[:-n, ::-1] * gain
    first = round((begin - .1) * RATE)
    track.mix[first:first + len(wet)] += wet


def rumble(track, edit, start, stop, comes, goes):
    """Her engines, through her hull: twice as far away it is six decibels softer, and dull."""
    distance = held(edit['hull'], edit['perSecond'], start, stop, 1e6)
    near = np.minimum(1, 160 / np.maximum(1, gaussian_filter1d(distance, .1 * RATE)))
    bed = endless(sound('hull'), len(near))
    track.lay('hull', start, bed, gain=near * edges(time(stop - start), comes, goes), measured=bed[:4 * RATE])


def scan(track, edit):
    """The map opens like glass. Much later a small warm tone tells of the only ship that it finds."""
    begin = edit['cues']['all-clear']['start']
    track.lay('holo', begin + .05, sound('holo'), pan=-.12)
    t = time(2.6)
    for pitch, late in ((440, 0), (587.33, .12)):
        place(track.mix, edit['ours'] + late, edges(t, .03, 1.4) * np.exp(-1.7 * t) * (oscillator(np.full(len(t), pitch)) + .2 * oscillator(np.full(len(t), 2 * pitch))), -36, -.06)


def antenna(track, edit):
    """All that the torn antenna still receives. It breaks off with the cut to the ship, small in the dark."""
    start, stop = edit['cues']['far-from-home']['start'] - .2, edit['alone']
    bed = endless(sound('static'), round((stop - start) * RATE))
    track.lay('static', start, bed, gain=edges(time(stop - start), 1.4, .06), pan=-.1, measured=bed[:6 * RATE])


def plates(track, edit):
    """Millions of kilometers away nothing can be heard. But through the telescope one is there, and it feels like a breath each time they all shut."""
    distant = dull(far(sound('close')), 520)
    first, last = edit['telescope']
    for begins, _ in edit['dims']:
        if first <= begins <= last:
            track.lay('plates', begins + .04, distant)
    # On “flies” they stay shut, and nobody says a word.
    start = edit['cues']['theories']['start']
    [dark] = [begins for begins, deepest in edit['dims'] if start < begins < edit['cues']['two-cameras']['start'] and deepest > .9]
    track.lay('shut', dark + .04, dull(far(stretched(sound('close'), .78), 3.4), 950))
    track.lay('opens', dark + .62, dull(far(stretched(sound('open'), .72), 2.2, .4), 2400))


def hangar(track, edit):
    """The deck lies open to space. One feels the ship under one's feet, and each of the two cameras focuses once, between Sophia's sentences."""
    start, stop = edit['cues']['two-cameras']['start'], edit['cues']['buoy-away']['start']
    bed = dull(endless(sound('hull'), round((stop - start) * RATE)), 260)
    track.lay('deck', start, bed, gain=edges(time(stop - start), .8, .5), measured=bed[:4 * RATE])
    lines, lens = edit['cues']['two-cameras']['lines'], sound('lens')
    for at, pace, pan in ((lines[1] - .16, 1, -.2), (lines[2] - .14, .9, .2)):
        track.lay('lens', at - LENS_CLICKS / pace, stretched(lens, pace), pan=pan)


def launch(track, edit):
    begin, shut = edit['lid']
    motor = sound('servo')
    t = time(shut - begin)
    track.lay('servo', begin, endless(motor, len(t), .5, 1.12 - .30 * ease(t / t[-1])), gain=edges(t, .09, .05), pan=.05)
    track.lay('latch', shut - .02, sound('latch'), pan=.05)
    # The arm sounds as fast as it swings.
    start, stop = edit['swings']
    t = time(stop - start)
    u = t / t[-1]
    speed = 16 * (u * (1 - u)) ** 2
    track.lay('arm', start, endless(sound('arm'), len(t), .6, .55 + .5 * speed), gain=edges(t, .10, .10) * (.25 + .75 * speed), pan=-.15)
    track.lay('stop', stop - .05, dull(sound('door'), 600), pan=-.1)
    track.lay('release', edit['free'] - .02, sound('release'))
    # The wings unfold while the music holds its breath, felt through her frame: a slow gear turns, heavy hinges creak, and joint after
    # joint falls home with a soft thud. The last one locks half a second before her engine lights.
    opens = edit['unfolds'][0]
    t = time(edit['burns'] - .45 - opens)
    gear = dull(endless(motor, len(t), .5, .50 + .12 * np.sin(np.pi * t / t[-1])), 1100)
    track.lay('wings', opens, gear, -.5, gain=edges(t, .9, .5), measured=gear)
    track.lay('wings', edit['burns'] - .5 - LAST_JOINT, sound('wings'))
    # Her engine, with the hit of the music and its light. Then she is too far away.
    blast = sound('ignition')
    t = time(len(blast) / RATE)
    track.lay('ignition', edit['burns'] - .06, blast, gain=.45 * np.exp(-np.maximum(0, t - .9) / 1.1) + .55 * np.exp(-t / .7))
    # The blow of it, below the bass of the music.
    t = time(1.1)
    place(track.mix, edit['burns'], edges(t, .006, .4) * np.exp(-t / .28) * oscillator(34 + 34 * np.exp(-t / .09)), -23)


def engine(track, edit):
    """As hard as she burns, from the blow that lights it to the last picture of her, and it comes up behind that blow. Twice as far from the camera it is six decibels softer."""
    start, stop = edit['burns'], edit['cues']['before-dawn']['start']
    burns, away = (held(edit[name], edit['perSecond'], start, stop, still) for name, still in (('thrust', .8), ('away', 2000)))
    bed = endless(sound('engine'), len(burns))
    track.lay('engine', start, bed, gain=edges(time(stop - start), 1.3, .35) * np.minimum(burns, 1.3) * away[0] / away, measured=bed[:2 * RATE])


def rings(track, edit):
    """With the probe: the fine ice of the ring on her thin walls, and the dark that runs over it."""
    start, stop = edit['cues']['past-the-rings']['start'], edit['cues']['before-dawn']['start']
    t = time(stop - start)
    # She opens the lid over her eyes again.
    u = time(2.5)
    track.lay('servo', start + 1, endless(sound('servo'), len(u), .5, np.full(len(u), .8)), -6, gain=edges(u, .3, .3))
    grit = endless(sound('grit'), len(t))
    # There is none before she comes over the ring.
    track.lay('grit', start, grit, gain=ease((t - 3.4) / 3) * edges(t, .1, .3), measured=grit[:6 * RATE])
    [dark] = [begins for begins, _ in edit['dims'] if start < begins < stop]
    # One hears it come long before it is there, and it takes its time to pass. It swells as the wave runs under her.
    pace = .8
    shadow, swells, passes = stretched(sound('shadow'), pace), SHADOW_SWELLS / pace, dark + 1
    u = passes - swells + time(len(shadow) / RATE)[:len(shadow)]
    track.lay('shadow', passes - swells, shadow, gain=ease((u - dark + 2.1) / 1.8) * (1 + .9 * ease((dark + .6 - u) / 1.5)) * ease((stop + 1.1 - u) / 1.6))


def beat(track, edit):
    """In the last static a small double beat that somebody made. It comes when Sophia has spoken, and grows clear as the star begins to count."""
    start, stop = edit['cues']['past-the-rings']['lines'][1] - 1.3, edit['cues']['before-dawn']['start']
    speaks, t = edit['cues']['past-the-rings']['lines'][1], time(stop - start)
    # Between Sophia's line and her father's one hears it best.
    alone = 1 - ease((t - (speaks - start - .25)) / .6)
    bed = endless(sound('static'), len(t))
    track.lay('static', start, bed, gain=edges(t, .3, .7) * (.5 + .9 * alone), measured=bed[:6 * RATE])
    # Twice as slow as the beat of the music, and in step with it.
    at = edit['beat'] - 1.2 * np.floor((edit['beat'] - start - .3) / 1.2)
    while at < stop - .5:
        near = ease((at - start) / (edit['pulse'] - start))
        for offset, pitch, length in ((0, 587.33, .11), (.17, 783.99, .15)):
            b = time(length + .12)
            tone = oscillator(np.full(len(b), pitch)) + .22 * oscillator(np.full(len(b), 2.01 * pitch))
            place(track.mix, at + offset, edges(b, .014, .11) * tone * (1 + .2 * air(b, 500, 2600)), -47 + 9 * near + (14 if at < speaks - .1 else 4), 0)
        at += 1.2


def aside(track, edit):
    """While somebody speaks, all of it steps back a little, and stays there through the short pauses of a conversation."""
    t, down, talks = np.arange(len(track.mix)) / RATE, np.zeros(len(track.mix)), []
    for begins, ends in edit['speaks']:
        if talks and begins - talks[-1][1] < 1.2:
            talks[-1][1] = ends
        else:
            talks.append([begins, ends])
    for begins, ends in talks:
        down = np.maximum(down, ease((t - begins + .35) / .35) * ease((ends + .7 - t) / .7))
    track.mix *= 10 ** (-2.5 * down / 20)[:, None]


# Seconds into these recordings at which the lens clicks, the shadow is strongest and the last joint of the wings locks.
LENS_CLICKS, SHADOW_SWELLS, LAST_JOINT = 1., 3.71, 3.29


def render():
    cues = edit()
    track = Track(cues['clipEnd'])
    still_turning(track, cues)
    cabins_open(track, cues)
    scan(track, cues)
    antenna(track, cues)
    plates(track, cues)
    rumble(track, cues, cues['cues']['theories']['start'], cues['cues']['two-cameras']['start'], 1.2, .8)
    hangar(track, cues)
    launch(track, cues)
    engine(track, cues)
    rings(track, cues)
    beat(track, cues)
    aside(track, cues)
    # Last, for its noise comes from the same source as that of the others, which would sound different after it.
    seals(track, cues['opened'] + .7)
    mix = track.mix
    path = ROOT / 'assets/voidbound/clip-1-foley.mp3'
    subprocess.run([get_ffmpeg_exe(), '-loglevel', 'error', '-f', 'f32le', '-ar', str(RATE),
                    '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '128k', '-y', path],
                   input=mix.astype('<f4').tobytes(), check=True)
    revision = sha256(path.read_bytes()).hexdigest()[:16]
    player = ROOT / 'js/voidbound/foley.mjs'
    player.write_text(re.sub(r"(clipRevision = '\?mix=)\w+'", rf"\g<1>{revision}'", player.read_text()))
    subprocess.check_call(['node', 'scripts/voidbound-clip-times.mjs', 'effects', '--sign'], cwd=ROOT)
    peak = 20 * np.log10(np.abs(mix).max())
    print(f'{path.stat().st_size // 1024} KB, {len(mix) / RATE:.1f} s, peak {peak:.1f} dB')


if __name__ == '__main__':
    render()
