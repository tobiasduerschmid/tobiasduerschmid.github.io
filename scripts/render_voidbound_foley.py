# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy", "imageio-ffmpeg"]
# ///
"""Run uv run scripts/render_voidbound_foley.py after editing the opening.

A deterministic stereo effects stem. All material is synthesized here, with
no sampled sounds. Master the film by summing at unity with speech and score.
"""
import json
import re
import subprocess
from hashlib import sha256
from pathlib import Path

import numpy as np
from imageio_ffmpeg import get_ffmpeg_exe
from scipy.signal import butter, sosfilt

ROOT = Path(__file__).resolve().parents[1]
RATE = 48_000
TAU = 2 * np.pi
rng = np.random.default_rng(4427)


def edit():
    source = """
      import {foleyCues, soundCaptions, stemEnd} from './js/voidbound/foley.mjs';
      import {dims, dimLength} from './js/voidbound/count.mjs';
      import {bursts} from './js/voidbound/bay-light.mjs';
      import {impeller} from './js/voidbound/air-vent.mjs';
      import {prologue} from './js/voidbound/narrative.mjs';
      import {jumpStart, collapseStart, fieldOff, hullStrike} from './js/voidbound/flight-clock.mjs';
      import {coreWakes} from './js/voidbound/core-light.mjs';
      import {ringRuns} from './js/voidbound/jump-drive.mjs';
      import {openingAudio} from './js/voidbound/opening-cues.mjs';
      // The torn cable crackles whenever it spits, as hard as one sees it.
      const sparks = bursts.map(({at, size}) => [foleyCues['air-loss'].start + at, size]);
      // The fan is as fast as the blades in the picture, sampled every 10 ms.
      const [[tripped, stopped]] = soundCaptions.charter;
      const coast = [];
      for (let t = tripped; t < stopped; t += .01) coast.push(impeller(t).speed);
      // The voice clock of each scene starts on its first line.
      const count = Object.fromEntries(prologue.filter(shot => shot.count).map(shot =>
        [shot.id, dims(shot).map(at => foleyCues[shot.id].lines[0] + at)]));
      const ends = Object.fromEntries(prologue.map(({id}) =>
        [id, foleyCues[id].lines[0] + openingAudio[id].duration]));
      console.log(JSON.stringify({...foleyCues, stemEnd, sparks, count, dim: dimLength, ends, coast,
        fansOff: foleyCues.charter.lines[0] + stopped,
        rings: ringRuns.map(run => [run.start, run.locked].map(at => foleyCues.crossing.lines[0] + at)),
        jump: foleyCues.crossing.lines[0] + jumpStart,
        collapse: foleyCues.crossing.lines[0] + collapseStart,
        fieldOff: foleyCues.crossing.lines[0] + fieldOff,
        strike: foleyCues.crossing.lines[0] + hullStrike,
        wake: {start: foleyCues.kite.lines[0] + coreWakes.start, steps: coreWakes.steps},
        breaker: foleyCues.charter.lines[0] + tripped}));
    """
    return json.loads(subprocess.check_output(['node', '--input-type=module', '-e', source], cwd=ROOT))


def time(duration):
    return np.arange(round(duration * RATE)) / RATE


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def edges(t, attack, release):
    return ease(t / attack) * ease((t[-1] - t) / release)


def air(t, low, high):
    filt = butter(3, [low, high], btype='bandpass', fs=RATE, output='sos')
    noise = sosfilt(filt, rng.standard_normal(len(t)))
    return noise / noise.std()


def oscillator(hz):
    # Integrate shaft speed, so changing pitch never resets oscillator phase.
    return np.sin(np.cumsum(hz) * TAU / RATE)


def place(mix, at, signal, level, pan=0):
    start = round(at * RATE)
    frame = mix[start:start + len(signal)]
    sample = signal * 10 ** (level / 20)
    frame[:, 0] += sample * np.sqrt(1 - pan)
    frame[:, 1] += sample * np.sqrt(1 + pan)


def impact(mix, at, body, level, pan):
    """The switch and its enclosure resonate on different time scales."""
    t = time(.36)
    sound = air(t, body * 3, body * 19) * np.exp(-t * 350)
    sound += .59 * air(t, body * .8, body * 3.7) * np.exp(-t * 79)
    for ratio, decay, strength in [(1, 62, .52), (1.68, 41, .36), (3.13, 57, .24), (6.25, 94, .14)]:
        sound += strength * np.sin(TAU * t * body * ratio) * np.exp(-decay * t)
    place(mix, at, edges(t, .0004, .07) * sound, level, pan)


def discharge(mix, at, level, pan):
    t = time(.36)
    charge = .17 * np.exp(-10 * t)
    for onset in rng.exponential(.072, 16):
        dt = np.maximum(0, t - onset)
        charge += ease(dt / .00025) * np.exp(-dt * rng.uniform(75, 800))
    crackle = np.tanh(air(t, 780, 6900) * charge)
    place(mix, at, crackle * edges(t, .002, .08), level, pan)


def radio(mix, start, stop, weak=False):
    """Key clicks, carrier flutter and brief squelch either side of a message."""
    t = time(stop - start)
    rf = air(t, 410, 3550) + .26 * air(t, 4920, 6110)
    flutter = .64 + .042 * np.sin(37 * t) + .073 * air(t, 6, 19)
    if weak:
        flutter *= 1.7 + .26 * air(t, 1, 8)
    hiss = flutter + 6 * np.exp(-19 * t) + 4 * np.exp(-45 * (t[-1] - t))
    place(mix, start, edges(t, .012, .016) * rf * hiss, -48, -.19)
    impact(mix, start, 356, -33, -.25)
    impact(mix, stop, 292, -32, -.25)
    if weak:
        discharge(mix, start + .23, -29, -.25)
        discharge(mix, stop - .34, -32, -.27)


def drive(mix, start, peak, level):
    """Shared drive signature, heard through the hull and seat rails."""
    t = time(peak - start)
    rise = (t / t[-1]) ** 2
    shaft = 37 + 62 * rise + .15 * np.sin(11 * t)
    vibration = oscillator(shaft) + .58 * oscillator(shaft * 2.04)
    vibration += .17 * oscillator(shaft * 5.22) + .09 * oscillator(shaft * 8.46)
    env = edges(t, min(2., .62 * t[-1]), .06) * (.25 + .75 * rise)
    place(mix, start, env * (vibration + .46 * air(t, 55, 167)), level)
    for side in [-.86, .86]:
        rush = air(t, 130, 760) + .29 * air(t, 990, 2750)
        place(mix, start, rush * rise * env, level - 8, side)
    t = time(1.85)
    plunge = oscillator(48 + 97 * np.exp(-13 * t))
    release = edges(t, .012, .41) * np.exp(-2.4 * t)
    place(mix, peak - .035, (plunge + .63 * air(t, 57, 215)) * release, level + 3)


def pulse(mix, at, length, pitch, level):
    """A soft, low swell under one dim of the star's light, with the same curve."""
    t = time(length + .32)
    swell = np.sin(np.pi * np.clip(t / length, 0, 1)) ** 2
    ring = np.where(t < length / 2, swell, np.maximum(swell, np.exp(-(t - length / 2) * 9)))
    glide = pitch * (1 - .06 * np.clip(t / (length + .32), 0, 1))
    tone = oscillator(glide) + .42 * oscillator(1.5 * glide) + .16 * oscillator(2 * glide)
    tone += .2 * air(t, pitch * 1.2, pitch * 4)
    place(mix, at, ring * edges(t, .004, .12) * tone, level)


def count(mix, cues):
    # Both counts share one sound. The bridge hears it through the hull, lower.
    for at in cues['count']['lost']:
        pulse(mix, at, cues['dim'], 131, -33)
    for at in cues['count']['arrival-dark']:
        pulse(mix, at, cues['dim'], 98, -31)


def first_contact(mix, cues):
    # Let us hear the scale of the hangar under the shipyard reveal.
    t = time(9.8)
    hum = oscillator(73 + .23*np.sin(.75*t)) + .56*oscillator(146 + .31*np.sin(.53*t))
    place(mix, cues['shipyard']['start'], edges(t, 1.05, 4.3)*(hum + .61*air(t, 78, 365)), -40)
    # Sophia's private call opens and closes the channel around her words.
    _, call = cues['distress']['lines']
    radio(mix, call - .94, cues['ends']['distress'] + .3, weak=True)


def crossing(mix, cues):
    _, order, _, ten, _ = cues['crossing']['lines']
    jump = cues['jump']
    # The rush falls away on “twelve”. Leave a beat of quiet before
    # the dry impact, then let the damaged structure ring into blackout.
    stop = cues['fieldOff']
    collapse = cues['collapse']
    hit = cues['strike']
    drive(mix, order + 2.34, jump, -26)
    t = time(stop - jump)
    stress = ease((t + jump - collapse) / (stop - collapse))
    shaft = 55 + .86*t + 58*stress + .32*np.sin(6.4*t)
    tremor = oscillator(shaft) + .42 * oscillator(2.04 * shaft)
    tremor += .18 * oscillator(3.12 * shaft) + .13 * oscillator(4.07 * shaft)
    env = edges(t, .25, stop - collapse) * np.interp(t+jump, [jump, ten-2, ten, collapse], [.91, 1, .46, .45])
    pressure = .75 * air(t, 38, 112) + .39 * air(t, 95, 332)
    place(mix, jump, env * (tremor + pressure), -31)
    for side in [-.87, .87]:
        swell = np.sin(t * 1.85 + side * 1.4) + .6 * np.sin(t * 3.77)
        wake = air(t, 160, 710) + (.26 + stress * .17) * air(t, 710, 2230)
        place(mix, jump, env * wake * (.8 + .25 * swell), -37, side)
    groan = cues['ends']['crossing']
    for offset, scale, pan in [(-.17, 218, -.48), (0, 71, -.15), (.085, 94, .37)]:
        impact(mix, groan + offset, scale, -23 if scale < 100 else -30, pan)
    t = time(2.18)
    steel = .64 * oscillator(52 + 45*np.exp(-13*t)) + .66 * air(t, 63, 214)
    steel += .55 * air(t, 250, 2030) * np.exp(-13*t)
    # A wake of hull resonances lingers after the motor has been cut.
    for pitch, gain in [(317, .18), (517, .09), (929, .06)]:
        steel += oscillator(pitch - 1.8*t) * gain
    place(mix, groan, edges(t, .008, .65) * np.exp(-2.5*t) * steel, -23)
    # A rock strikes the hull just before Malik shouts. First the crack of the
    # plates, with the weight of the blow in strike().
    impact(mix, hit, 58, -19, .32)
    impact(mix, hit + .04, 131, -21, -.2)
    discharge(mix, hit + .12, -27, .4)


def strike(mix, cues):
    """The blow as one hears it inside: the push of the whole hull, its plates
    that ring, and the ship running down. It is over, except for the lowest
    tones, when Malik opens his mouth. A generator of its own leaves every
    other sound as it is."""
    grain = np.random.default_rng(1961)

    def rumble(t, low, high):
        filt = butter(3, [low, high], btype='bandpass', fs=RATE, output='sos')
        noise = sosfilt(filt, grain.standard_normal(len(t)))
        return noise / noise.std()

    hit, groan = cues['strike'], cues['ends']['crossing']
    t = time(1.3)
    # The pitch drops as the hull gives way. Its overtones carry the thud on
    # small loudspeakers, which cannot play the lowest octave.
    push = oscillator(44 + 74 * np.exp(-19 * t)) * np.exp(-5.2 * t)
    push += .8 * oscillator(88 + 105 * np.exp(-24 * t)) * np.exp(-7.5 * t)
    push += .55 * rumble(t, 48, 190) * np.exp(-8.5 * t)
    push += 1.1 * rumble(t, 200, 1400) * np.exp(-15 * t)
    place(mix, hit, edges(t, .0015, .3) * np.tanh(1.5 * push), -11.5)
    crack = time(.16)
    place(mix, hit, edges(crack, .0004, .05) * np.tanh(rumble(crack, 700, 6200) * np.exp(-40 * crack)), -12.5, .2)
    # Long plates ring on, each a little out of tune with itself.
    t = time(2.6)
    for pitch, decay, gain, pan in [(147, 2.3, .5, -.4), (211, 2.9, .42, .45), (338, 3.6, .30, -.1),
                                    (523, 4.6, .20, .6), (871, 6.5, .12, -.6)]:
        ring = np.sin(TAU * pitch * t) + .8 * np.sin(TAU * (pitch * 1.009) * t + 1)
        place(mix, hit + .008, edges(t, .004, .6) * ring * gain * np.exp(-decay * t), -17, pan)
    # The frame bends and creaks back, below the voice.
    t = time(1.5)
    bend = 63 + 15 * np.sin(1.9 * t) + 2.2 * np.sin(17 * t)
    creak = oscillator(bend) + .6 * oscillator(2.03 * bend) + .3 * oscillator(3.1 * bend)
    grip = .55 + .45 * np.sin(TAU * np.cumsum(7 + 3 * np.sin(2.3 * t)) / RATE)
    place(mix, hit + .26, edges(t, .3, .7) * grip * creak, -36, -.3)
    # Pumps and generators run down until the next plates give way.
    t = time(groan + .5 - hit)
    fall = 1 - .55 * ease(t / t[-1])
    hum = oscillator(61 * fall) + .5 * oscillator(122.6 * fall) + .22 * oscillator(184 * fall) + .35 * rumble(t, 45, 140)
    place(mix, hit, edges(t, .25, .6) * (1 - .55 * ease(t / t[-1])) * hum, -39)


def awakening(mix, cues):
    """The core of the coding agent comes up: a warm chord that opens with the
    light, one voice for each step, and settles before the agent speaks."""
    begin, steps = cues['wake']['start'], cues['wake']['steps']
    until = cues['stemEnd'] - begin - .02
    for at, pitch, level, pan in zip(steps, [55, 110, 164.8, 220], [-35, -38, -41, -44], [0, -.25, .3, 0]):
        t = time(until - at)
        # Each voice glides up to its note like a machine that gathers speed.
        glide = pitch * (1 - .16 * np.exp(-3.1 * t))
        voice = oscillator(glide) + .45 * oscillator(1.003 * glide) + .24 * oscillator(2 * glide) + .07 * oscillator(3 * glide)
        swell = ease(t / .9) * (.24 + .76 * np.exp(-1.15 * np.maximum(0, t - .9)))
        place(mix, begin + at, edges(t, .3, 1.1) * swell * voice, level, pan)
    # The relay that switches it on.
    impact(mix, begin, 171, -35, .1)


def rings(mix, cues):
    """Heavy arms close around the hull under the captain's order. The run and
    the two locks stay below the voices, felt more than heard."""
    grit = np.random.default_rng(823)

    def rumble(t, low, high):
        filt = butter(3, [low, high], btype='bandpass', fs=RATE, output='sos')
        noise = sosfilt(filt, grit.standard_normal(len(t)))
        return noise / noise.std()

    for (start, locked), pan in zip(cues['rings'], [-.12, .16]):
        t = time(locked - start)
        load = ease(t / .7) * ease((t[-1] - t) / .5)
        motor = oscillator(27 + 11 * load) + .5 * oscillator(2.02 * (27 + 11 * load))
        # The teeth of the drive pass slowly.
        teeth = 1 + .35 * np.sin(TAU * np.cumsum(7 * load) / RATE)
        place(mix, start, edges(t, .3, .12) * load * (motor + .5 * teeth * rumble(t, 42, 150)), -40, pan)
        t = time(1.1)
        thud = oscillator(41 + 26 * np.exp(-24 * t)) * np.exp(-5.2 * t) + .5 * rumble(t, 48, 170) * np.exp(-13 * t)
        place(mix, locked - .02, edges(t, .009, .3) * thud, -25, pan)


def outage(mix, cues):
    # The breaker trips in the silence before Mara's call, as the caption says.
    breaker = cues['breaker']
    start = cues['arrival-dark']['start'] + 2.4
    t = time(cues['fansOff'] - start)
    speed = [*cues['coast'], 0]
    rpm = np.interp(t, breaker - start + .01 * np.arange(len(speed)), speed) * (1 + .0016*np.sin(3*t))
    blades = oscillator(147*rpm) + .47*oscillator(294*rpm) + .15*oscillator(588*rpm)
    fan = blades + .94*air(t, 102, 318) + .41*air(t, 405, 1110)
    env = edges(t, 4, .03) * (.39 + .61 * ease((t-15)/8))
    place(mix, start, fan * env * rpm, -34, .28)
    impact(mix, breaker, 126, -22, .35)
    impact(mix, breaker+.074, 342, -25, .35)
    for mark, size in cues['sparks']:
        discharge(mix, mark, -25 + 20 * np.log10(size), .53)


def render():
    cues = edit()
    mix = np.zeros((round(cues['stemEnd'] * RATE), 2), np.float32)
    count(mix, cues)
    first_contact(mix, cues)
    crossing(mix, cues)
    outage(mix, cues)
    rings(mix, cues)
    strike(mix, cues)
    awakening(mix, cues)
    # Short cross-channel returns imply the nearby bulkheads, without a
    # reverb tail obscuring the silences after the two power cuts.
    dry = mix.copy()
    for delay, gain in [(.013, .12), (.021, .09), (.035, .06), (.052, .03)]:
        n = round(delay * RATE)
        mix[n:] += dry[:-n, ::-1] * gain
    path = ROOT / 'assets/voidbound/foley.mp3'
    subprocess.run([get_ffmpeg_exe(), '-loglevel', 'error', '-f', 'f32le', '-ar', str(RATE),
                    '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', '-y', path],
                   input=mix.astype('<f4', copy=False).tobytes(), check=True)
    revision = sha256(path.read_bytes()).hexdigest()[:16]
    player = ROOT / 'js/voidbound/foley.mjs'
    player.write_text(re.sub(r"(stemRevision = '\?mix=)\w+'", rf"\g<1>{revision}'", player.read_text()))


if __name__ == '__main__':
    render()
