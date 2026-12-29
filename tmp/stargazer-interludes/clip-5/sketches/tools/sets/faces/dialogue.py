"""Convert each available MetaHuman performance to the film rig once.

Cameras, listening, head motion and emotional direction are evaluated from
the shared cast blocking at film time, including pauses between lines.
"""
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from direction import BOARD, DATA, OUTPUT, PHONES, direct

NEUTRAL = [[-.5,0,0,0,0,0,0,0,0],[30,0,0,0,0,0,0,0,0]]
VISUAL = ('yaw','nod','lean','body','eyeYaw','eyeNod','breath')

def assemble():
    parts=[]
    for source in sorted((DATA/'performances').glob('[0-9][0-9].json')):
        number=int(source.stem)
        if str(number) not in PHONES:
            continue  # Voice-over with no visible mouth.
        line=BOARD[number-1]
        take=direct(number,NEUTRAL,[],portrait_study=False)
        for key in VISUAL:
            del take['channels'][key]
        parts.append(dict(n=number,speaker=line['speaker'],until=line['start']+line['length']+.4,**take))
    path=OUTPUT/'dialogue.json'
    path.write_text(json.dumps(parts,allow_nan=False,separators=(',',':')))
    print(len(parts),'dialogue clips,',path.stat().st_size,'bytes')

if __name__ == '__main__':
    assemble()
