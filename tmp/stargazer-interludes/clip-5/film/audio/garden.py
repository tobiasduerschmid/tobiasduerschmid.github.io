"""Carry the final flute into the garden using the preceding bars of that recording.
Neither the garden flute nor the narration moves. All samples outside the join
come directly from the selected 3i master.
"""
import argparse
from pathlib import Path
import subprocess
import numpy as np
import soundfile as sf
import imageio_ffmpeg

from cues import ROOT, DRAFT, RATE, ease, scale, span
from balance import movie

SOURCE=ROOT/'film/film-3.wav'
MASTER=ROOT/'film/film-7.wav'
START,END=399,407
GARDEN_ZERO=406.100-32.5
LISTEN_ZERO=299.520-11.1
OUTPUT='draft-3n'


def phrase(rise,release,trim):
    original=span(SOURCE,START,END)
    bed=span(DRAFT/'sound-4e-music.wav',START,END)
    old=span(ROOT/'music/listeners/theme.wav',START-LISTEN_ZERO,END-LISTEN_ZERO)
    garden=span(ROOT/'music/skeptics/theme.wav',START-GARDEN_ZERO,END-GARDEN_ZERO)
    t=np.arange(len(original))[:,None]/RATE+START
    blend=ease(t,rise,release)*np.pi/2
    # Keep the unaccompanied call, hand it to the answering string chord,
    # and rejoin the original garden fader before Sophia speaks.
    fade=ease(t,405.04,406.02)
    full=scale(-1.50)
    music=full*(old*np.cos(blend)+garden*np.sin(blend)*scale(trim*(1-fade)))
    join=ease(t,rise-.12,rise)*(1-ease(t,406.16,406.42))
    return original+join*(music-bed)


def print_join(mix):
    if abs(mix).max()>.99:
        raise ValueError('Headroom is too small')
    with sf.SoundFile(SOURCE) as source, sf.SoundFile(MASTER,'w',RATE,2,subtype='PCM_16') as output:
        for step in range(START):output.write(source.read(RATE,dtype='int16'))
        output.write(np.rint(mix*32768.).astype('int16'))
        source.seek(END*RATE)
        for block in source.blocks(blocksize=RATE,dtype='int16'):output.write(block)
    movie(MASTER, 'film-7',OUTPUT)
    command=[imageio_ffmpeg.get_ffmpeg_exe(),'-hide_banner','-loglevel','error','-y']
    subprocess.run([*command,'-ss','392','-i',DRAFT/(OUTPUT+'.mp4'),'-t','28','-map','0:v:0','-map','0:a:0',
                    '-c','copy','-movflags','+faststart',DRAFT/(OUTPUT+'-garden.mp4')],check=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--movie',action='store_true')
    args=parser.parse_args()
    mix=phrase(400.57,403.57,-3.25)
    if args.movie:
        print_join(mix)
    else:
        zero=span(SOURCE,394,START)
        tail=span(SOURCE,END,414)
        sf.write(ROOT/'study/keylight/garden-join.wav',np.vstack([zero,mix,tail]),RATE)
        print('Peak in dBFS',20*np.log10(abs(mix).max()))
