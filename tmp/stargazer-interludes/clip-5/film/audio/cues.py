"""Music balances at the end of the story of the children and at the trial worlds.
All times are seconds of film. Material is always read on its original clock.
"""
from pathlib import Path
import io
from zipfile import ZipFile

import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfiltfilt

ROOT = Path(__file__).resolve().parents[2]
DRAFT = ROOT / 'draft'
RATE = 48_000
FIRST_CUE = ('Bass','Drums','Percussion','Strings','Synth','Woodwinds','Other')
SECOND_CUE = ('Bass','Drums','Percussion','Strings','Synth','Woodwinds','Other','Brass','Keyboard')
ARCHITECTS_START = 44


def span(path, a, b):
    x, rate = sf.read(path, start=round(a*RATE), stop=round(b*RATE), dtype='float32')
    if rate != RATE or x.shape != (round(b*RATE) - round(a*RATE), 2):
        raise ValueError(f'Check rate, length or stereo field in {path}')
    return x


def scale(db):
    return 10**(db/20)


def times(a, b):
    return (np.arange(round(a*RATE), round(b*RATE))/RATE)[:,None].astype(np.float32)


def ease(t, a, b):
    return np.sin(np.clip((t-a)/(b-a), 0, 1)*np.float32(np.pi/2))**2


def soften(music, rate, above):
    """Leave the lower accompaniment of the string section in its original phase."""
    low = sosfiltfilt(butter(4,rate,fs=RATE,output='sos'), music, axis=0).astype('float32')
    return low + (music-low)*above


def opening_parts(archive):
    """Read only the overlapping passage from the earlier recording of The Architects."""
    folder = ROOT/'study/keylight/old-cue'
    folder.mkdir(parents=True, exist_ok=True)
    with ZipFile(archive) as group:
        for member in group.namelist():
            part = Path(member).stem.partition(' ')[-1]
            if part not in FIRST_CUE:
                continue
            file = folder/f'{part}.wav'
            if not file.exists():
                sf.write(file, span(io.BytesIO(group.read(member)), 50, 112), RATE)
    return folder


def friends(a,b,folder):
    t = times(a,b)
    original = span(DRAFT/'music/part-1-early-flute.wav',a,b)
    # As the low solo enters, let the three friends keep the quick plucked figure.
    turns = ease(t,78,83)
    lift = ease(t,74,81.8)
    levels = {
        'Synth': 2.7 + lift*5.5,
        'Strings': -4.0 - turns*12.5,
        'Bass': -5.5 - turns*6.2,
        'Drums': -6.5 - turns*6.5,
        'Percussion': -7.5 - turns*7.,
        'Woodwinds': .1 - turns*1.8,
        'Other': -4.
    }
    new = np.zeros_like(original)
    for name,gain in levels.items():
        x = span(folder/f'{name}.wav',a-50,b-50)
        if name == 'Strings':
            # A little more bow noise than the dark sustained cello note.
            top = 1+1.25*turns
            x = soften(x,330,top)
        new += scale(gain)*x
    return original + (new-original)*ease(t,57.5,63.1)


def window_theme(source, start, until, offset=.56):
    """Place the new three-friends take as one uncut performance on the dialogue."""
    out = np.zeros((round((until-start)*RATE),2), dtype=np.float32)
    duration = min(sf.info(source).duration,until-offset)
    first = round(offset*RATE)
    notes = span(source,0,duration)
    t = times(0,duration) + offset
    # Keep the ship quiet. Let the music come forward as we meet the children.
    # The lamp and the grown friends each have a big orchestral swell.
    # Ride the peaks so the intimate lines of the story stay intelligible.
    def phrase(a,b,c,d):
        return ease(t,a,b)*(1-ease(t,c,d))
    gain = (-16.8 + 3.1*ease(t,17.5,25.4) + 2.8*phrase(24,25.7,27,29)
            - 3.4*phrase(42,44.3,47.7,49.9) - 1.9*phrase(53,55,58,60.5)
            + 1.65*phrase(61,63,66.4,68.6) - 1.8*phrase(76,79.6,87,90)
            + 1.35*phrase(89.6,91.3,94.6,95.4))
    # Reduce the lowest note as the laboratory appears, leave the piano tail above it.
    notes = soften(notes,158,1 + .68*ease(t,94,95.6))
    gain -= 4.9*ease(t,94.7,95.65)
    printed = notes * scale(gain) * ease(t,offset,offset+.29)
    out[first:first+len(printed)] = printed
    return out


def architects(a,b):
    t = times(a,b)
    theme = ROOT/'music/architects'
    aligned = span(theme/'theme.wav',a-ARCHITECTS_START,b-ARCHITECTS_START)
    suspense = ease(t,156,163.5)
    arrive = ease(t,172.35,174.51)
    # The pickup in the woodwinds shares the rhythm of the plucked ostinato.
    # The full violin phrase enters on Sophia's word "perfect".
    quieter = {
        'Strings': -4.5 - 4.5*suspense - 5.0*(1-ease(t,98,104)),
        'Woodwinds': -2.8 - 14.5*suspense,
        'Percussion': -2.7 - 5*suspense - 11*(1-ease(t,99,103)),
        'Drums': -3.3,
        'Bass': -1.8 - 3*(1-ease(t,99,104)),
        'Synth': -1, 'Keyboard': -3, 'Other': -3, 'Brass': -2.7 - 3.5*suspense
    }
    balance = np.zeros_like(aligned)
    for name,level in quieter.items():
        path, = (theme/'stems').glob(f'* {name}.wav')
        part = span(path,a-ARCHITECTS_START,b-ARCHITECTS_START)
        if name == 'Strings':
            part = soften(part,300,scale(-3.2 - 16*suspense))
        balance += part * scale(level)
    # Use the original recording around the burst and reflection so their attacks
    # remain locked. No internal splices or change of speed.
    original = ease(t,102.3,105.1)*(1-ease(t,136.2,138.9))*.72 + arrive
    return balance+(aligned-balance)*original
