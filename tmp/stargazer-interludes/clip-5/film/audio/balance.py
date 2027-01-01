"""Print revisions of the opening in place against the unchanged 4e dialogue.

draft/run.sh ../film/audio/balance.py
draft/run.sh ../film/audio/balance.py --movie
"""
import argparse
import subprocess
from pathlib import Path
import numpy as np
import soundfile as sf
import imageio_ffmpeg

from cues import RATE,ROOT,DRAFT,opening_parts,span,friends,architects,ease,times,scale,window_theme

START = 0
END = 176
TRACK = 'film-2'
PICTURE = 'draft-3h'
MASTER = ROOT / 'film' / (TRACK + '.wav')
SOURCE = DRAFT / 'sound-4e.wav'
BED = DRAFT / 'sound-4e-music.wav'


def level(a,b):
    """Read the original fader curve over 10 ms windows. Include the lift at first light."""
    music = span(BED,a,b)
    source = span(DRAFT/'music/architects-whole.wav',a,b)
    def blocks(x):
        return np.sum(x.reshape(-1,2*480),axis=1,dtype=np.float64)
    power = blocks(source**2)
    good = power > 1e-4
    gains = blocks(source*music)[good]/power[good]
    knots = np.flatnonzero(good)*480+239.5
    return np.interp(np.arange(len(source)),knots,gains).astype('float32')[:,None]


def score(archive, opening=None):
    # The speakers and all later themes stay on their old sample clocks.
    base = span(BED,START,END)
    corrected = base.copy()
    join = 94
    release = 103
    t = times(START,END)
    if opening:
        corrected = window_theme(opening, START, END)
        corrected *= np.cos(np.pi/2*ease(t,96.85,101.5))
    else:
        change = slice((40-START)*RATE,(release-START)*RATE)
        corrected[change] = scale(-13.5)*span(DRAFT/'music/part-1-early-flute.wav',40,release)
        change = slice((56-START)*RATE,(release-START)*RATE)
        corrected[change] = scale(-13.5)*friends(56,release,opening_parts(archive))
        corrected *= np.cos(np.pi/2*ease(t,94.52,101.18))
    incoming = slice((join-START)*RATE,None)
    fade = np.sin(np.pi/2*ease(t[incoming],95.95,101.92))
    corrected[incoming] += fade*level(join,END)*architects(join,END)
    return corrected + (base-corrected)*ease(t,174.56,175.36)


def print_mix(archive, opening=None):
    music = score(archive, opening)
    voice = span(SOURCE,START,END) - span(BED,START,END)
    new = voice + music
    if abs(new).max()>=.99:
        raise ValueError('Clipping at the handoff')
    for a,b in [(78,110),(149,176)]:
        segment = slice((a-START)*RATE,(b-START)*RATE)
        sf.write(ROOT/f'study/keylight/audition-{a}.wav',new[segment],RATE)
        sf.write(ROOT/f'study/keylight/music-{a}.wav',music[segment]*2.4,RATE)
    with sf.SoundFile(SOURCE) as previous, sf.SoundFile(MASTER,'w',RATE,2,subtype='PCM_16') as output:
        output.write(np.rint(new*32768).astype('int16'))
        previous.seek(END*RATE)
        for block in previous.blocks(blocksize=RATE,dtype='int16'):
            output.write(block)
    print('Peak',20*np.log10(abs(new).max()),'dBFS')


def export(full):
    command=[imageio_ffmpeg.get_ffmpeg_exe(),'-hide_banner','-loglevel','error','-y']
    clips = [('friends',69,110),('opening',0,111)]
    if TRACK=='film-2':
        clips.append(('paradise',149,190))
    for tag,start,stop in clips:
        file=DRAFT/f'{PICTURE}-{tag}.m4a'
        subprocess.run([*command,'-ss',str(start),'-t',str(stop-start),'-i',MASTER,
                        '-c:a','aac','-b:a','256k','-movflags','+faststart',file],check=True)
    if full:
        movie(MASTER, TRACK, PICTURE)


def movie(master, track, picture):
    path=ROOT/'sketches/assets/clip5'/f'{track}.m4a'
    command=[imageio_ffmpeg.get_ffmpeg_exe(),'-hide_banner','-loglevel','error','-y']
    subprocess.run([*command,'-i',master,'-c:a','aac','-b:a','256k','-movflags','+faststart',path],check=True)
    subprocess.run([*command,'-i',DRAFT/'draft-3e.mp4','-i',path,'-map','0:v:0','-map','1:a:0',
                    '-c','copy','-movflags','+faststart',DRAFT/f'{picture}.mp4'],check=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--movie',action='store_true')
    parser.add_argument('--export',action='store_true')
    parser.add_argument('--archive',type=Path,default=Path.home()/'Downloads/The Architects Stems.zip')
    parser.add_argument('--friends',action='store_true')
    args=parser.parse_args()
    opening = None
    if args.friends:
        TRACK,PICTURE = 'film-3', 'draft-3i'
        MASTER = ROOT/'film'/(TRACK+'.wav')
        opening = ROOT/'music/friends/first-look-2.wav'
    if not args.export:
        print_mix(args.archive, opening)
    if args.export or args.movie:
        export(args.movie)
