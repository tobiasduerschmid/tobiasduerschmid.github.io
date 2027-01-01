"""Heighten one collapse with the drums used in the experiments.
The subsequent dropout removes only the bowed string stem. Bass and winds continue.
"""
from cues import ease, scale, soften, times
from picture_cues import stem


def gravity_score(a,b):
    t=times(a,b)
    def ramp(start,stop):
        return ease(t,start,stop)
    def phrase(on,played,release,gone):
        return ramp(on,played)*(1-ramp(release,gone))

    # Keep the pulse of the original 48 kHz recordings. Three accents during
    # the zoom and compression. The double hit then rings into the dark.
    pedal=soften(stem('Bass',a,b,5.0),47,1.96)
    pedal*=phrase(159.63,159.82,162.47,163.14)*scale(-5.1+3.7*ramp(159.94,161.70))
    first=stem('Drums',a,b,50.0)*scale(-1.4)*phrase(159.19,159.60,161.22,161.82)
    second=stem('Drums',a,b,47.50)*scale(3.0)*phrase(161.24,161.65,163.72,165.74)
    roll=stem('Percussion',a,b,2.50)*scale(1.35)*phrase(160.73,161.68,163.67,165.3)
    trial=pedal+first+second+roll
    # The last of the stars vanishes at 162.375. Only the violins stop on
    # the word "no" at 164.32 in the next shot. Keep the other sections moving.
    lean=ramp(158.99,159.99)
    answer=ramp(166.63,167.33)
    strings=soften(stem('Strings',a,b),321,scale(-5-14*answer))
    strings*=scale(-5.4+2.8*lean-9.1*answer)
    strings*=1-phrase(164.29,164.299,166.92,167.80)
    winds=stem('Woodwinds',a,b)*scale(-2.9-4.85*ramp(161.7,163.45))
    brass=stem('Brass',a,b)*scale(2.7+1.9*answer-4*ramp(170.18,171.9))
    bass=stem('Bass',a,b)*scale(-3.8)
    percussion=stem('Percussion',a,b)*scale(-6.7-1.5*ramp(162.33,163.59))
    colour=(stem('Synth',a,b)*scale(-1.7)+stem('Other',a,b)*scale(-8)
            +stem('Keyboard',a,b)*scale(-2.6))
    music=trial+strings+winds+brass+bass+percussion+colour
    return music,ramp(157.512,158.31)*(1-ramp(170.54,171.98))
