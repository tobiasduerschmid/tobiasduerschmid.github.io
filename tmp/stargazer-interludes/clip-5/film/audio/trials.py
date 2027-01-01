"""One unbroken theme. Ride different sections of the orchestra for the three trial ponds.

draft/run.sh ../film/audio/trials.py --movie
The friends mix (balance.py --friends) and its approach to Paradise stay intact.
"""
import argparse
import subprocess
import imageio_ffmpeg
import numpy as np
import soundfile as sf

from balance import SOURCE, BED, level, movie
from cues import ARCHITECTS_START, RATE, ROOT, DRAFT, span, times, ease, scale, soften

INTRO = ROOT/'film/film-3.wav'
OUT = ROOT/'film/film-4.wav'
FIRST, LAST = 157, 172
PICTURE = 'draft-3j'


def orchestra():
    t = times(FIRST, LAST)

    def blend(values):
        # Flute under "hundreds", lower strings for gravity, bass for the failed
        # stars and the horn answering each new adjustment. All are in the take.
        a,b,c,d = values
        return a+(b-a)*gravity+(c-b)*dark+(d-c)*retry

    gravity = ease(t,159.06,160.38)
    dark = ease(t,162.59,163.57)
    retry = ease(t,165.82,167.27)
    # Ease off before the word "Until". The release of the horn carries through.
    exit = ease(t,170.26,171.99)
    faders = {
        'Woodwinds': (-.6, -11, -32, -12),
        'Percussion': (-2.1, -3.8, -23.5, -6.2),
        'Strings': (-5.6, 2.1, -16, -10),
        'Synth': (-1.5, -2.3, -8.0, -6),
        'Brass': (-4, -3, -12, 6.8),
        'Bass': (-3, -1.0, 1.4, -6.4),
        'Other': (-4, -6, -29, -16)
    }
    balance = np.zeros((RATE*(LAST-FIRST),2),dtype='float32')
    for section,moves in faders.items():
        path, = (ROOT/'music/architects/stems').glob(f'* {section}.wav')
        part = span(path,FIRST-ARCHITECTS_START,LAST-ARCHITECTS_START)
        if section == 'Strings':
            # Keep the bow pulse but keep the high violin line in reserve.
            part = soften(part,315,scale(blend((-7,-11,-22,-19))))
        if section == 'Woodwinds':
            # The bright scale into bar 164 belongs to the world that works.
            part *= scale(-15*ease(t,162.92,163.55)*(1-ease(t,165.5,166.65)))
        balance += scale(blend(moves))*part
    return balance*level(FIRST,LAST), ease(t,157.512,158.44)*(1-exit)


def mix(arrangement=None):
    if arrangement:
        new_music,weight = arrangement(FIRST,LAST)
        new_music *= level(FIRST,LAST)
    else:
        new_music,weight = orchestra()
    voice=span(SOURCE,FIRST,LAST)-span(BED,FIRST,LAST)
    old=span(INTRO,FIRST,LAST)
    score=old-voice
    new=old+weight*(new_music-score)
    if abs(new).max()>.97:
        raise ValueError('Check the trial levels')
    with sf.SoundFile(INTRO) as source, sf.SoundFile(OUT,'w',RATE,2,subtype='PCM_16') as dest:
        dest.write(source.read(FIRST*RATE,dtype='int16'))
        dest.write(np.rint(new*32768).astype('int16'))
        source.seek(LAST*RATE)
        for block in source.blocks(blocksize=RATE,dtype='int16'):
            dest.write(block)
    # Local work print for checking against the dialogue and the final strings.
    bed=span(OUT,152,181)-span(SOURCE,152,181)+span(BED,152,181)
    sf.write(ROOT/'study/keylight/trials.wav',bed*min(3,.92/abs(bed).max()),RATE)
    for a,b in [(157.65,159.5),(160,162.7),(163.5,166.3),(166.6,170.6),(171,172)]:
        section = slice(round((a-FIRST)*RATE),round((b-FIRST)*RATE))
        def rms(y):
            return round(float(10*np.log10(np.mean(y[section]**2))),1)
        print(a,b,'music before and after, voice',rms(score),rms(new-voice),rms(voice))


def excerpt(source,tag):
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-hide_banner','-loglevel','error','-y',
        '-ss','0' if tag=='score' else '151','-t','29' if tag=='score' else '34','-i',source,'-c:a','aac','-b:a','256k','-movflags','+faststart',
        DRAFT/f'{PICTURE}-{tag}.m4a'],check=True)


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--movie',action='store_true')
    group=parser.add_mutually_exclusive_group()
    group.add_argument('--picture',action='store_true')
    group.add_argument('--gravity',action='store_true')
    args=parser.parse_args()
    from picture_cues import picture_score
    from gravity import gravity_score
    track='film-4'
    arrangement=None
    if args.picture:
        PICTURE,track,arrangement='draft-3k','film-5',picture_score
    if args.gravity:
        PICTURE,track,arrangement='draft-3m','film-6',gravity_score
    OUT=ROOT/'film'/f'{track}.wav'
    mix(arrangement)
    excerpt(OUT,'trials')
    if arrangement:
        # Reuse the sample-aligned 2:31 reference excerpt. Frame zero is shot 15 at 151s.
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y','-ss','151',
            '-i',DRAFT/'draft-3e.mp4','-i',DRAFT/f'{PICTURE}-trials.m4a','-map','0:v:0',
            '-map','1:a:0','-t','34','-c','copy','-movflags','+faststart',
            DRAFT/f'{PICTURE}-trials.mp4'],check=True)
        excerpt(ROOT/'study/keylight/trials.wav','score')
    if args.movie and not arrangement:
        excerpt(INTRO,'before')
        excerpt(ROOT/'study/keylight/trials.wav','score')
    if args.movie:
        movie(OUT,track,PICTURE)
