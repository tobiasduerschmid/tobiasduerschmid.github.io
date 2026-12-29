"""Join a continuous take to the exact production clock and optional subtitles."""
from pathlib import Path
import subprocess
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parent.parent
SAMPLES = ROOT / 'study/keylight'
FPS = 24


def finish(take,name,quality,*,start,frames,captions,tail=.12):
    path = SAMPLES/take
    destination = ROOT/'sketches/pictures'/f'{name}.mp4'
    subtitles = path/f'{name}.srt'
    subtitles.write_text(captions)
    for i in range(frames):
        source = path/f'{i:05}.jpg'
        if not source.exists() or source.stat().st_size<500:
            raise FileNotFoundError(f'Missing frame {i} of {take}')
    duration = frames / FPS
    limit = f'{duration:.9f}'
    tmp = path/(name+'.mp4')
    cmd=[imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y',
         '-framerate',str(FPS),'-i',path/'%05d.jpg','-ss',str(start),'-t',limit,'-i',ROOT/'film/film-7.wav',
         '-i',subtitles,'-map','0:v:0','-map','1:a:0','-map','2:s:0',
         '-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
         '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
         '-c:v','libx264','-preset','medium','-crf',str(quality),'-threads','3',
         '-c:a','aac','-b:a','256k','-af',f'afade=t=in:d=0.04,afade=t=out:st={duration-tail:.6f}:d={tail}',
         '-c:s','mov_text','-metadata:s:s:0','language=eng','-metadata:s:s:0','title=English',
         '-disposition:s:0','0','-movflags','+faststart','-t',limit,tmp]
    subprocess.run(cmd,check=True)
    tmp.replace(destination)
    print(destination, destination.stat().st_size)
