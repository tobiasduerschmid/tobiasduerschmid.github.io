# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy", "soundfile>=0.13", "pyloudnorm", "imageio-ffmpeg"]
# ///
"""Rebuild The First Word from the local clip 3 recording workshop.

uv run scripts/stargazer-render/glass-audio.py WORKSHOP OUTPUT

The approved takes, score and workshop mixer stay untouched. OUTPUT gets the
three game tracks and whole.wav for the full film. For the 30 fps insert,
glass-music.wav and glass-dialogue-effects.wav start at frame zero and add up
to glass.wav at unity gain. All three have soft ends for standalone playback.
The matching glass.en.vtt keeps captions clear of the drawings and the case.
Use --score with a balanced 48 kHz stereo WAV of the full film length to
audition another score without changing any of the picture or foley cues.
"""
import argparse
import hashlib
import json
import math
import runpy
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf
from imageio_ffmpeg import get_ffmpeg_exe

RATE = 48000
FPS = 30
ROOT = Path(__file__).resolve().parents[2]


def timeline():
    return json.loads(subprocess.check_output([
        'node', '--input-type=module', '-e', """
        import { archive, begins, onDescent, onReturn, when } from './glass-scenes.mjs';
        import { fingertips, gather, restored, reprise, riseTime } from './glass-edit.mjs';
        import { transfers } from './glass-gather.mjs';
        import { taken } from './glass-shelf.mjs';
        import { doorTimes } from './glass-door.mjs';
        import { puffs } from './glass-glide.mjs';
        import { beats } from './glass-return.mjs';
        import { farewellMoments } from './glass-farewell.mjs';
        import { length } from './first-word-times.mjs';
        import { firstWord } from './first-word-film.mjs';
        import { captions } from '../../../scripts/stargazer-render/soundtrack.mjs';
        const clip = { from:archive.from, duration:archive.to-archive.from };
        const subtitles = captions(firstWord, clip, 'vtt');
        const moments = Object.fromEntries(Object.entries({...when,...farewellMoments})
          .map(([name,after]) => [name,begins+after]));
        const plates = transfers.map(({from,to,slot,loader}) =>
          ({from:begins+from,to:begins+to,slot,loader}));
        const down = begins+onDescent.depth, helmet = begins+onReturn.inside;
        const glint = riseTime(fingertips);
        const strokes = beats.map(arm => arm.map(riseTime));
        const hands = [5.30, 5.52].map(riseTime);
        const jets = puffs.flatMap((all, who) => all.map(([start,span]) => ({ at:begins+start, span, who })));
        console.log(JSON.stringify({archive,length,gather,restored,reprise,plates,beats:strokes,hands,subtitles,first:taken.from,
          ...moments,mechanism:doorTimes(),down,helmet,glint,jets}));
        """,
    ], cwd=ROOT / 'js/voidbound/first-word'))


def sample(t):
    return round(t * RATE)


def read(path):
    wave, rate = sf.read(path, always_2d=True)
    if rate != RATE or wave.shape[1] != 2:
        raise ValueError(f'Expected 48 kHz stereo in {path}')
    return wave


def extend(wave, edit):
    cut, extra = sample(edit['gather']), sample(edit['restored'])
    return np.concatenate([wave[:cut], np.zeros((extra, 2)), wave[cut:]])


def fader(t, *knots):
    # Interpolate dB with zero velocity at each end of a move.
    times, db = np.transpose(knots)
    i = np.searchsorted(times, t).clip(1, len(times)-1)
    u = ((t-times[i-1])/(times[i]-times[i-1])).clip(0, 1)
    return db[i-1] + u*u*(3-2*u)*(db[i]-db[i-1])


def continuous_score(folder, music, edit):
    # The reprise starts in the lock. Restore the skipped bars using the
    # recording itself. At both edits there is over a second of identical PCM.
    recorded = subprocess.check_output([
        get_ffmpeg_exe(), '-v', 'error', '-i', folder / 'first-contact-9.m4a',
        '-f', 's16le', '-ar', str(RATE), '-ac', '2', '-',
    ])
    take = np.frombuffer(recorded, dtype='<i2').reshape(-1, 2) / 32768
    old = read(folder / 'extended.wav')
    start, join, stop = sample(357.90), sample(421), sample(edit['gather'])
    inserted = sample(edit['restored'])
    # Repeat a complete phrase at the matching attacks measured in
    # music/extend.py. The outgoing recording plays on under the first
    # 50 ms of its return. Only this small overlap is mixed.
    enter, leave = (sample(edit['reprise'][key]) for key in ('from', 'to'))
    size = sample(.05)
    angle = np.linspace(0, np.pi/2, size)[:, None]
    blend = (take[leave:leave+size] * np.cos(angle)
             + take[enter:enter+size] * np.sin(angle))
    source = np.concatenate([take[join-start:leave], blend,
                             take[enter+size:stop+inserted-start-(leave-enter)]])
    for original, raw in [(old[join:join+RATE], source[:RATE]), (old[stop-RATE:stop], source[-RATE:])]:
        if not np.allclose(original, raw, atol=2/32768):
            raise ValueError('The score or its start has changed. Check the reprise before exporting.')
    # Match the original gain envelope for the descent. At zero crossings
    # interpolate from the neighbouring non-silent samples.
    dry, wet = old[join:stop], music[join:stop]
    energy = np.sum(dry*dry, axis=1)
    audible = np.flatnonzero(energy > 1e-9)
    gain = np.sum(dry[audible]*wet[audible], axis=1) / energy[audible]
    level = np.interp(np.arange(len(source)), audible, gain)
    result = extend(music, edit)
    result[join:stop+inserted] = source * level[:, None]

    # Keep the hall open behind the three quick lines. Ease the centre
    # down once for the whole exchange. Let the sides carry on more softly,
    # so folding to mono still leaves the voices in the clear.
    half, wall, shelf = edit['half'], edit['answers'], edit['gather']
    a, b = sample(half), sample(shelf)
    t = np.arange(a, b)/RATE
    down = fader(t, (half+.32, 0), (half+1.60, -12.7), (half+4.4, -12.7),
                 (half+5.56, -11.1), (wall, -13.0), (wall+1.56, -13),
                 (wall+3.0, 0))
    centre = source[a-join:b-join].mean(axis=1, keepdims=True)
    sides = source[a-join:b-join] - centre
    full = level[-1]
    result[a:b] = full * (centre * 10**(down[:, None]/20) +
                          sides * 10**(.72*down[:, None]/20))

    # Quiet the centre of the first-person shot just enough to hear
    # the breath. Save the widest swell for the answering touch.
    rise, visor = edit['crosses'], edit['helmet']
    light, contact, release = edit['writes'], edit['glint'], edit['goes']
    a, b = sample(wall+3.0), sample(release+3)
    db = fader(np.arange(a, b)/RATE, (wall+3, 0), (shelf, -1.6),
               (rise-.5, -1.6), (rise+.20, 0), (edit['hands'][0], 0),
               (light-.12, -3.5), (contact-.42, -3.5),
               (contact+.48, .85), (release-.25, .85),
               (release+.9, 1.65), (release+3, 0))
    start, end = sample(visor-.44), sample(visor+7.86)
    t = np.arange(start, end)/RATE
    middle = result[start:end].mean(axis=1, keepdims=True)
    quiet = fader(t, (visor-.44, 0), (visor+.48, -3.4),
                  (visor+1.74, -3.4), (visor+3.38, -.62),
                  (visor+4.95, -2.8), (visor+6.11, -2.8), (visor+7.86, 0))
    result[start:end] += middle * (10**(quiet[:, None]/20)-1)
    result[a:b] *= 10**(db[:, None]/20)
    return result


def effects_track(folder, effects, edit):
    # Use the same recorded sounds and room responses as the rest of the scene.
    cues = json.loads((folder / 'cues.json').read_text())
    fx = runpy.run_path(str(folder / 'effects.py'))
    make = fx['sounds'](cues)
    out = extend(effects, edit)

    def put(sound, at, volume=1):
        i = sample(at)
        out[i:i+len(sound)] += volume * fx['band'](sound, 50, None, 4)

    def strike(sound, at, gain):
        peak = np.argmax(np.abs(sound).max(axis=1))
        put(sound, at-peak/RATE, gain)

    def move(name, index, destination, gain=1):
        sound, old = make[name](fx['CHOICE'][name])[index]
        # Remove the original event alone, leaving the surrounding ambience.
        put(sound, old+(edit['restored'] if old >= edit['gather'] else 0), -1)
        strike(sound, destination, gain)

    # Remove the original door sounds, including the twelve answers
    # around the rim. Recalculate their timing from the lamp and lock.
    mechanism = edit['mechanism']
    way = {**cues['way'], 'door': mechanism}
    opened = fx['sounds']({**cues, 'way': way})
    for name in ('door', 'pane'):
        take = fx['CHOICE'][name]
        for sound, old in make[name](take):
            put(sound, old, -1)
        fresh = opened[name](take)
        if name == 'pane':
            # The last impact is the pane settling on its rollers.
            fresh[-1] = (fresh[-1][0], mechanism['slides'])
        for sound, at in fresh:
            put(sound, at)

    # The first small rush is transmitted through the rim. A longer
    # hiss follows it through the opening as the music enters.
    rush, old = make['gas'](fx['CHOICE']['gas'])[0]
    put(rush, old, -1)
    put(rush, mechanism['glares']-.13, 2.93)
    leaves, _ = make['leaves'](fx['CHOICE']['leaves'])[0]
    put(leaves, edit['opensAgain']-.1, 2.6)
    move('lamp', 1, edit['lampsDown']+.16)
    move('lamp', 2, edit['lampsDown']+.34)
    for i, (click, _) in enumerate(make['lamp'](2)[1:3]):
        strike(click, edit['swims']+.18+.18*i, .68)
    strike(make['grip'](1)[0][0], edit['first']-.045, .78)
    strike(make['plates'](2)[0][0], edit['first']+.18, 1.85)
    move('slot', 0, edit['placed'], 1.42)
    move('palm', 0, edit['touches'])

    a, b = sample(edit['gather']), sample(edit['writes'])
    ramp = np.linspace(0, 1, sample(.16))[:, None]
    out[a-len(ramp):a] *= 1-ramp
    out[b:b+len(ramp)] *= ramp
    for i, plate in enumerate(edit['plates']):
        # The first one is already in her hands. Give the rims slightly
        # different contact sounds, with the catch softer than the glass.
        pan = .20 if plate['loader'] == 0 else -.16
        if i:
            glove, _ = make['grip'](i % 3+1)[0]
            put(fx['side'](glove, -pan), plate['from']-.055, .53)
        tick, _ = make['plates'](i % 4+1)[0]
        strike(fx['side'](tick, pan), plate['to'], 1.91-.092*plate['slot'])
        if i+1 == len(edit['plates']) or edit['plates'][i+1]['loader'] != plate['loader']:
            click, _ = make['lamp'](2)[0]
            put(fx['side'](click, pan), plate['to']+.35, .64)

    touch, close = make['grip'](1)[:2]
    put(touch[0], edit['hands'][0], .78)
    put(close[0], edit['hands'][1], .84)
    # Air moving past their sleeves, strongest on each outward stroke.
    beats = sorted((at, who) for who, arm in enumerate(edit['beats']) for at in arm)
    for i, (beat, who) in enumerate(beats):
        air = fx['piece']('wing', 1, .50+i*.56, 1.80+i*.56)
        swell = fx['ends'](fx['band'](air, 200, 2300), .57, .73)
        put(fx['side'](fx['level'](swell, -40), (-1)**who*.35), beat-.58)
    # Sophia's own exhalation begins as the visor mists. Use the same
    # helmet reflections as the breathing heard under the floor.
    take = fx['CHOICE']['breath']
    # One close intake before she answers. On the return, follow a
    # complete pair of breaths, the second more settled than the first.
    up = edit['helmet']
    for index, at, level in [(2, edit['down']+.03, -28.8), (0, up-1.24, -37),
                             (1, up+.26, -27.5), (2, up+3.09, -34),
                             (3, up+4.70, -29.5)]:
        part = fx['piece']('breath', take, *fx['PIECES']['breath'][take-1][index])
        air = part+.35*np.roll(part, 53, 0)-.22*np.roll(part, 91, 0)
        near = fx['band'](fx['band'](air, 260, None, 5), None, 7000)
        put(fx['level'](fx['ends'](near, .14, .31), level, 1.), at)

    # Gas valves close as soon as they have given the swimmer momentum.
    # Keep them below the movement of the cloth and well off the centre.
    for i, jet in enumerate(edit['jets']):
        start = .78+.31*(i % 7)
        air = fx['piece']('gas', fx['CHOICE']['gas'], start, start+jet['span']+.14)
        air = fx['ends'](fx['band'](air, 210, 2900-180*(i % 4)), .084, .245)
        put(fx['side'](fx['level'](air, -42.5), .28 if jet['who'] else -.28), jet['at'])
    # A very quiet recurrence of the ringing glass as their fingers meet.
    ring = make['plates'](3)[0][0]
    strike(fx['side'](ring, -.1), edit['glint'], 1.36)
    return out


def glass_tracks(out, archive, music, whole):
    # Round the length once, in frames. Work on copies so this insert's
    # fades never reach the cuts to and from the library in the game.
    samples = sample(archive['to']) - sample(archive['from'])
    per_frame = RATE // FPS
    frames = math.ceil(samples/per_frame)
    start = sample(archive['from'])
    section = slice(start, start + samples)
    scene = whole[section].copy()
    score = music[section].copy()
    if len(scene) != samples:
        raise ValueError('The recording ends before the final glass frame')
    for track in (score, scene):
        for end, seconds in [(track, .033), (track[::-1], .15)]:
            fade = np.sin(np.linspace(0, np.pi/2, sample(seconds)))**2
            end[:len(fade)] *= fade[:, None]
    # Quantise the two independent signals once. Subtracting after rounding
    # keeps the handoff sample-exact even when editors recombine the stems.
    mix, music_only = (np.rint(track * 2**23).astype(np.int32) for track in (scene, score))
    for name, pcm in [('glass', mix), ('glass-music', music_only),
                      ('glass-dialogue-effects', mix - music_only)]:
        if np.min(pcm) < -(2**23) or np.max(pcm) >= 2**23:
            raise ValueError(f'{name} would clip')
        # libsndfile reads the high 24 bits of each signed 32-bit integer.
        # The last exposure can be partial. Fill the remaining fraction of
        # a frame with silence instead of borrowing any of the next scene.
        complete = np.pad(pcm, ((0, frames*per_frame - samples), (0, 0)))
        sf.write(out / f'{name}.wav', complete << 8, RATE, subtype='PCM_24')
    return frames


def export(out, edit, stems):
    out.mkdir(parents=True, exist_ok=True)
    length = sample(edit['length'])
    if any(len(sound) != length for sound in stems.values()):
        raise ValueError('Sound and picture durations differ')
    whole = sum(stems.values())
    peak = np.max(np.abs(whole))
    if not np.isfinite(peak) or peak > .99:
        raise ValueError(f'Check the mix, peak is {peak}')
    sf.write(out / 'whole.wav', whole, RATE, subtype='PCM_24')
    frames = glass_tracks(out, edit['archive'], stems['music'], whole)
    (out / 'glass.en.vtt').write_text(edit['subtitles'], encoding='utf-8')
    for name, rate in [('voices', 96000), ('music', 192000), ('effects', 128000)]:
        sound = stems[name]
        wave, dest = out / f'{name}.wav', out / f'first-word-{name}.m4a'
        sf.write(wave, sound[:, 0] if name == 'voices' else sound, RATE, subtype='PCM_16')
        subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', str(rate), wave, dest], check=True)
        print(name, hashlib.sha256(dest.read_bytes()).hexdigest())
    print(f'{length/RATE:.3f} seconds, {frames} review frames, peak {peak:.4f}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('workshop', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--score', type=Path)
    args = parser.parse_args()
    base = args.workshop.resolve()
    edit = timeline()
    voices, music, missing = runpy.run_path(str(base / 'sounds/present-mix.py'))['stems']()
    effects = read(base / 'sounds/effects.wav')
    if missing or np.max(np.abs(voices+music+effects-read(base / 'voices/whole.wav'))) > 3/32768:
        raise ValueError('The original tracks no longer match the approved mix')
    export(args.output, edit, {
        'voices': extend(voices, edit),
        'music': read(args.score) if args.score else continuous_score(base / 'music', music, edit),
        'effects': effects_track(base / 'sounds', effects, edit),
    })


if __name__ == '__main__':
    main()
