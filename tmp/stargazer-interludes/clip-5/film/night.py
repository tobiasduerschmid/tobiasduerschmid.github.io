"""Finish the 24 fps Paradise take with the current stereo mix and optional captions.
Run from clip-5 with draft/run.sh ../film/night.py moving-sea-fine
"""
import argparse
from review_take import finish

FRAMES = 281
START = 188.0
# These are the line 21 and 22 word marks in draft-4e-board.json, minus START.
CAPTIONS = """1
00:00:00,683 --> 00:00:02,393
Sophia
And with nights so bright

2
00:00:02,393 --> 00:00:04,873
that it never gets really dark,

3
00:00:05,213 --> 00:00:08,173
and nothing out there
that could ever hurt you.

4
00:00:08,553 --> 00:00:10,363
Malik
So paradise is real…
"""

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('take')
    p.add_argument('--name',default='night-sea')
    p.add_argument('--quality',default=15,type=int)
    a=p.parse_args()
    finish(a.take,a.name,a.quality,start=START,frames=FRAMES,captions=CAPTIONS,tail=.36)
