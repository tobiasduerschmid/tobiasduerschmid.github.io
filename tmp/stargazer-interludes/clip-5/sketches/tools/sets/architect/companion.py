"""Link the approved gallery studies without modifying either held camera."""

from pathlib import Path
import sys

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
from assemble import fresh
from coordinates import FILES
from choreography import motion, move_camera, frame_of
from linked import Cast, save_links

masters={'12':('lab/12',113.31),'14':('14-first-light',130.84),'16':('16-trial-pools',168.5)}


def build(key):
    stem,mark=masters[key]
    scene=fresh()
    cast=Cast(scene,FILES/(stem+'.blend'))
    scene.name=key+' · Camera and action'
    scene.camera.name='Film · '+key
    track=motion(scene,key)
    move_camera(scene.camera,track)
    cast.animate(track['curves'])
    scene.frame_set(frame_of(track,mark))
    save_links(FILES/(stem+'-motion.blend'))


if __name__=='__main__':
    for key in sys.argv[1:] or masters:build(key)
