"""Instrument entrances for the three filmed trials. The unit is film seconds.
Only the existing recordings are used, with no pitch or time change.
"""
from cues import ROOT, ARCHITECTS_START, ease, scale, soften, span, times


def stem(name,start,stop,delay=0):
    path,=(ROOT/'music/architects/stems').glob(f'* {name}.wav')
    at=ARCHITECTS_START+delay
    return span(path,start-at,stop-at)


def picture_score(a,b,stop_bows=164.294):
    t=times(a,b)
    cue=lambda start,stop: ease(t,start,stop)
    gravity=cue(159.27,160.02)
    # Short enough to read as a stop on "no". A seven ms zero-ended ramp
    # removes the possible waveform discontinuity. There is no added reverb.
    no=cue(stop_bows-.007,stop_bows)
    answer=cue(166.42,167.14)
    ready=cue(170.28,171.88)
    # Flute figure falls away without a new entrance or a change in tempo.
    flute=stem('Woodwinds',a,b)*scale(-3-4.6*gravity-36*cue(162.17,163.47))
    low=stem('Strings',a,b)
    strings=soften(low,317,scale(-7.5-12*answer))
    strings*=scale(-5+3.9*gravity-1.8*cue(162.24,162.96)-5.4*answer)
    strings*=1-no+answer
    # C below the bowed C. A repeat of the whole bass note from the preceding
    # phrase. Let the overtones out so its weight carries on laptop speakers.
    pedal=stem('Bass',a,b,5.0)
    pedal=soften(pedal,47,1.96)
    pedal*=cue(159.635,159.804)*(1-cue(162.12,162.66))
    pedal*=scale(-6.4+4.4*cue(159.82,161.86))
    # A single roll goes with the collapse to one point (162.20). The sweep
    # that follows now crests with the next trial (167.19). Keep the gap black.
    percussion=stem('Percussion',a,b,2.50)
    percussion*=cue(159.77,161.24)*(1-cue(169.87,171.4))
    percussion*=scale(-3.6-7.8*cue(162.44,163.49))
    percussion*=1-no+cue(166.26,166.96)
    # Leave the lowest string of the bass instrument hanging in the unlit pond.
    # The brass takes the new attack of the phrase, with its own natural release.
    bass=stem('Bass',a,b)*scale(-3-4.8*no+2.3*answer)
    horn=stem('Brass',a,b)*scale(-24+29.35*answer-5.6*ready)
    remaining=stem('Synth',a,b)*scale(-1.7)+stem('Other',a,b)*scale(-41)
    music=flute+strings+pedal+percussion+bass+horn+remaining
    weight=cue(157.512,158.33)*(1-cue(170.85,171.995))
    return music,weight
