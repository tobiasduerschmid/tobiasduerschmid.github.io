"""Time-based acting directions independent of any skeleton, cut or specific actor.

A cue carries additive shifts in degrees. Positive pitch leans in, positive
lean and turn move towards the performer's own left. The last three values
raise both shoulders, raise only the left relative to the right, and round
the shoulders forward. Timing may be absolute or tied to a numbered line.
"""
from dataclasses import dataclass
from math import sin,pi
import numpy as np


def fade(x):
    x = max(0.,min(1.,x))
    return x*x*(3.-2.*x)


@dataclass(frozen=True)
class Cue:
    at: float
    rise: float
    hold: float
    release: float
    shifts: tuple

    @property
    def end(self):
        return self.at+self.rise+self.hold+self.release

    def weight(self,time):
        return fade((time-self.at)/self.rise)*fade((self.end-time)/self.release)


@dataclass(frozen=True)
class Temperament:
    rest: tuple
    period: float
    phase: float
    depth: float


@dataclass(frozen=True)
class SpeechBreath:
    """One intake, phrase and release. The air pressure is a posing control."""
    start: float
    crest: float
    end: float
    fullness: float

    def pressure(self,t,rest):
        if t<=self.start or t>=self.end+.69:
            return rest
        if t<self.crest:
            u = fade((t-self.start)/(self.crest-self.start))
            return rest+(self.fullness-rest)*u
        bottom = -.61*self.fullness
        if t>self.end:
            return bottom+(rest-bottom)*fade((t-self.end)/.69)
        u = (t-self.crest)/(self.end-self.crest)
        return self.fullness+(bottom-self.fullness)*(.54*u+.46*fade(u))


def phrasing(line):
    """Use the recorded gaps. Give a short answer on the air already in reserve."""
    start = line['start']
    words = line['timing']
    onset = words[0][1]
    room = .61
    for i,(_,_,stop) in enumerate(words):
        if i+1<len(words):
            gap = words[i+1][1]-stop
            if gap<.48 or stop-onset<1.25 or words[-1][2]-stop-gap<1.:
                continue
        duration = stop-onset
        lead = min(room-.06,.22+.055*duration,.57)
        if duration>1.9:
            fullness = min(1.09,.27+.18*duration)
            yield SpeechBreath(start+onset-lead,start+onset-.036,start+stop,fullness)
        if i+1<len(words):
            onset = words[i+1][1]
            room = gap


class Performance:
    def __init__(self,person,windows,cues,clearance=(0.,0.),breaths=(),stance=None,follow=None):
        self.person = person
        self.windows = windows
        self.cues = tuple(cues)
        self.clearance = clearance
        self.breaths = tuple(breaths)
        # The lasting attitude of the trunk: seconds -> the six shifts. It
        # holds between the windows, so nobody sits up as a shot begins.
        self.stance = stance
        # What the head draws after it: seconds -> (pitch, lean, turn), late and damped (head_follow.py).
        self.follow = follow

    def air(self,t):
        p = self.person
        phase = p.phase+2.*pi*t/p.period+.34*sin(.51*t+p.phase)+.18*sin(.23*t)
        volume = .74*(sin(phase)-.17*sin(2.*phase+.34))
        for breath in self.breaths:
            volume = breath.pressure(t,volume)
        return p.depth*volume

    def motion(self,t):
        """An unhurried exhale, unequal shoulders, then the actor's explicit choices."""
        scale = 0.
        for start,end in self.windows:
            if start<=t<=end:
                scale = fade((t-start)/.96)*fade((end-t)/.85)
                break
        held = np.zeros(6) if self.stance is None else np.asarray(self.stance(t),float)
        if scale==0.:
            return held
        moving = held+self.living(t,scale)
        if self.follow is not None:
            drawn = self.follow(t)*scale
            moving[:3] += drawn
            # The shoulder on the far side comes a little forward and up with the turn.
            moving[4] += .16*drawn[2]
        return moving

    def living(self,t,scale):
        p = self.person
        # The ribcage opens first. The shoulders settle a little later.
        chest = self.air(t)
        collar = self.air(t-.083)
        settle = sin(.76*t+p.phase+.45*sin(.24*t))
        weight = np.array(p.rest)+[-.66*chest,.24*settle,.38*sin(2.*pi*t/p.period*.48+p.phase),
                                    1.35*collar,.22*settle+.23*p.rest[4]*collar,-.69*chest]
        for cue in self.cues:
            if cue.at<t<cue.end:
                weight += cue.weight(t)*np.asarray(cue.shifts)
        return weight*scale

    def samples(self,contacts):
        """Use extra keys for fast accents. Long absences require only the two endpoints."""
        times = [contacts]
        for start,end in self.windows:
            times.append(np.linspace(start,end,int(np.ceil((5. if self.follow is None else 6.)*(end-start)))+1))
        if self.follow is not None:
            # Between two keys the player goes in a straight line: put more where the trunk speeds up.
            for start,end in self.windows:
                fine = np.arange(start,end,1./12.)
                way = np.array([self.motion(t) for t in fine])[:,:3]
                if len(fine)>4:
                    bend = np.zeros(len(fine)); bend[1:-1] = np.abs(way[2:]-2.*way[1:-1]+way[:-2]).max(1)*144.
                    times.append(fine[np.convolve(bend>9.,np.ones(3),'same')>0])
        for breath in self.breaths:
            times.append(np.linspace(breath.start,breath.crest+.083,7))
            times.append(np.linspace(breath.end,breath.end+.77,7))
        for cue in self.cues:
            for start,duration in [(cue.at,cue.rise),(cue.end-cue.release,cue.release)]:
                count = min(9,max(4,int(np.ceil(duration*9.))))
                times.append(np.linspace(start,start+duration,count+1))
        # Preserve each exact contact key. Nearby body samples are redundant
        # and can collide after conversion to the player's 32-bit clock.
        mandatory = np.unique(np.r_[contacts,np.asarray(self.windows).ravel()])
        keep = []
        for t in np.unique(np.concatenate(times)):
            if t<self.windows[0][0] or t>self.windows[-1][1]:
                continue
            if np.min(np.abs(mandatory-t))<.041 or (keep and t-keep[-1]<.045):
                continue
            keep.append(t)
        return np.unique(np.r_[mandatory,keep])
