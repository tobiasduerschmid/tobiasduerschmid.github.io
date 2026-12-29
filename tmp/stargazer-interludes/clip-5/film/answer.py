"""Make a synchronized review copy of Sophia answering Mara, on three lenses."""
import argparse
from review_take import finish

# First whole 24 fps frame after the cut to Sophia. Last usable frame is 394.
FIRST,COUNT = 295,100
TEXT = """1
00:00:00,285 --> 00:00:02,395
Sophia
Kite and I read the last plates tonight.

2
00:00:02,855 --> 00:00:04,136
Yes, they could.
"""

if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('take')
    parser.add_argument('--name',default='sophia')
    args = parser.parse_args()
    finish(args.take,args.name,14,start=FIRST/24,frames=COUNT,captions=TEXT,tail=.065)
