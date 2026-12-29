"""A pressure cradle behind each folded solar wing, drains below, rails overhead."""
from math import sin,cos,pi
import numpy as np
from workshop import FORWARD,TAU

PITCH=3.34
DOCK=1.59
ORIGINS=[[-PITCH,DOCK,-.06],[0.,DOCK,0.],[PITCH,DOCK,-.093]]


def pigments(w):
    w.material('Hamilton blue',0x263d51,rough=.39,metal=.74,grain=78)
    w.material('Backplate',0x161e2b,rough=.49,metal=.65,grain=69)
    w.material('Rail',0x81939d,rough=.21,metal=.92,grain=320)
    w.material('Sandblasted edge',0xcad4d8,rough=.43,metal=.74,grain=1040)
    w.material('Nickel',0x80705c,rough=.32,metal=.81,grain=160)
    w.material('Recirculation',0x132430,rough=.18,metal=.54,grain=12)
    w.material('Intake',0x101519,rough=.7,metal=.37)
    w.material('Seal',0x181513,rough=.52,metal=.13,grain=110)
    w.material('Ochre',0xd48828,rough=.36,metal=.3,grain=180)
    w.material('Signal',0xfa8d45,rough=.18,metal=.04,light=6.3)
    w.material('Cold glass',0xaddefa,rough=.18,metal=.09,light=7.9)
    w.material('Wet tread',0x323a42,rough=.16,metal=.69,grain=93)
    w.material('Warm glass',0xffca92,rough=.32,metal=.11,light=5.7)
    w.material('Cord',0x883b17,rough=.49,metal=.04,grain=600)


def arch(w):
    w.group('Dock · Collar')
    # The opening is clear of the folded panels. The two cauls touch only
    # the horizontal load-bearing edge. The antenna fits in the open back.
    for radius,gauge,z,coat in [(1.363,.103,-1.19,'Hamilton blue'),(1.314,.022,-1.09,'Rail'),
                                (1.243,.038,-1.26,'Seal'),(1.499,.031,-1.39,'Nickel'),
                                (1.46,.014,-1.076,'Rail'),(1.561,.014,-1.13,'Backplate')]:
        w.hoop('Channel',coat,[0,0,z],radius,gauge,axis=FORWARD,count=104)
    for i in range(24):
        a=TAU*i/24.
        outward=np.array([sin(a),cos(a),0])
        def at(r,z):
            return outward*r+np.array([0.,0.,z])
        anchor=w.channel('Load path','Nickel' if i%3==0 else 'Hamilton blue',
                         at(1.265,-1.205),at(1.551,-1.321),.139,.098,.022)
        for r in [1.304,1.451]:
            p=at(r,-1.072)
            w.turn('Sleeve','Sandblasted edge',p,
                   [(.028,-.132),(.028,-.008),(.023,.002),(.014,.002),(.014,-.003),(.001,-.003)],axis=FORWARD,count=12)
        if i%3:continue
        w.tube('Pressure return','Rail',[at(1.417,-1.09),at(1.473,-1.03),
            at(1.543,-1.041),at(1.572,-1.146),at(1.574,-1.755)],.018)
    for low,high in [(-.52,.52),(.72,1.21),(1.97,2.37),(-1.21,-.72),(-2.37,-1.97)]:
        path=[[1.35*sin(a),1.35*cos(a),-1.079] for a in np.linspace(low,high,40)]
        w.tube('Dock lighting','Cold glass' if abs(low+high)<2. else 'Warm glass',path,.012)
    for side in [-1,1]:
        for h in [-.61,.61]:
            p=np.array([1.345*side,h,-1.2])
            q=np.array([1.347*side,h,.32])
            w.channel('Cantilever','Backplate',p,q,.121,.154,.017)
            w.channel('Protective edge','Nickel',p+[0,.079,0],q+[0,.079,0],.098,.014)
            w.channel('Air return','Rail',p+[side*.079,0,0],q+[side*.079,0,0],.037,.076)
            w.bar('Socket','Hamilton blue',q-[.056*side,0,0],[.255,.192,.235],radius=.033)
            w.bar('Caul','Seal',q-[.19*side,0,0],[.07,.112,.123],radius=.024)
            w.bar('Tell-tale','Signal',q+[0,.052,.121],[.084,.015,.017])
            w.turn('Slotted plug','Rail',q+[0,-.02,.119],[(.045,0),(.041,.013),(.032,.02),
                (.024,.02),(.022,.012),(0,.01)],axis=FORWARD,count=24)
            for dx in [-1,1]:
                w.channel('Plunger','Rail',p+[side*.07,dx*.047,0],q+[side*.07,dx*.047,0],.032,.032)
        w.bar('Lift','Backplate',[side*1.53,.43,-1.324],[.203,3.85,.242],radius=.029)
        w.bar('Sliding rail','Rail',[side*1.516,.3,-1.164],[.077,3.65,.11],radius=.018)
        w.bar('Safety line','Ochre',[side*1.544,.3,-1.106],[.022,3.65,.011])
        w.tube('Umbilical','Seal',[[side*1.44,.57,.23],[side*1.47,.49,.16],
               [side*1.53,.1,-.132],[side*1.56,-.19,-.45],[side*1.54,-.28,-.71],
               [side*1.52,-.22,-1.15]],.038)
        for row in [-1,1]:
            top=[side*(1.402+.03*row),.673,.126]
            bottom=[side*(1.41+.03*row),1.024,-1.37]
            w.tube('Service loop','Cord' if row==side else 'Seal',
                [top,[top[0],.812,.08],[side*1.45,.828,-.18],[side*(1.416+.03*row),.774,-.871],bottom],.014)


def recess(w):
    w.group('Dock · Alcove')
    w.bar('Rear wall','Backplate',[0,.36,-2.05],[3.34,4.1,.31],radius=.028)
    for i in range(5):
        x=(i-2)*.56
        w.bar('Pressure panel','Hamilton blue',[x,.29,-1.862],[.534,3.61,.082],radius=.04)
        for y in [-1.05,1.94]:
            w.bar('Panel clasp','Nickel',[x,y,-1.8],[.15,.073,.052],radius=.016)
    for side in [-1,1]:
        for level in [-.82,.996,1.65]:
            x=side*.692
            w.bar('Vent shadow','Intake',[x,level,-1.781],[.812,.374,.08],radius=.035)
            for i in range(9):
                w.bar('Louver','Rail',[x,level+.035*(i-4),-1.727],[.715,.011,.051])
        for i in range(3):
            x=side*(1.18+.091*i)
            w.tube('Feed','Nickel' if i==1 else 'Rail',[[x,-1.5,-1.66],[x,.85,-1.66],
                    [x,1.23,-1.66],[x,1.69,-1.496],[x,2.51,-1.48]],.022+.002*i)
            for y in [-1.,-.3,.4,1.1]:
                w.turn('Union','Seal',[x,y,-1.66],[(.03,-.05),(.037,-.042),(.037,.042),(.03,.05)],count=14)
        w.bar('Header','Backplate',[side*.756,1.827,-1.076],[1.47,.29,.52],radius=.026)
        w.bar('Fluorescent reflector','Rail',[side*.756,1.78,-.813],[1.187,.088,.04],radius=.019)
        w.bar('White strip','Cold glass',[side*.756,1.783,-.78],[1.159,.038,.032],radius=.013)
        for i in range(3):
            w.bar('Maintenance','Ochre',[side*(1.35+.05*i),1.79,-.796],[.024,.19,.021])
        for i in range(4):
            y=1.6+.133*i
            w.channel('Trunking','Nickel' if i%2 else 'Hamilton blue',
                      [side*1.63,y,-1.56],[side*1.63,y,3.2],.085,.077,.017)
    w.bar('Overhead','Hamilton blue',[0,2.316,.67],[3.34,.22,5.5],radius=.041)
    for i in range(6):
        w.bar('Foot of the ceiling','Rail',[0,2.18,-1.6+.835*i],[3.34,.07,.055],radius=.014)


def deck(w):
    w.group('Dock · Drains')
    w.bar('Drip pan','Recirculation',[0,-1.624,.15],[3.31,.095,3.28],radius=.04)
    for i in range(7):
        x=(i-3)*.43
        w.bar('Wet tread','Wet tread',[x,-1.581,.01],[.411,.053,2.74],radius=.021)
    for sign in [-1,1]:
        w.bar('Collector','Nickel',[sign*1.586,-1.53,.131],[.143,.114,3.15],radius=.035)
        w.bar('Light under the lip','Warm glass',[sign*1.502,-1.516,.043],[.022,.023,2.6])
        for j in range(7):
            w.bar('Lock','Hamilton blue',[sign*1.59,-1.47,-1.13+.391*j],[.093,.015,.17])
        for i in range(3):
            x=sign*(.57+.173*i)
            w.bar('Toe moulding','Rail',[x,-1.543,-1.168],[.145,.054,.21],radius=.023)
    w.bar('Lower grating','Intake',[0,-1.593,1.563],[3.28,.073,.35],radius=.024)
    for i in range(51):
        w.bar('Grate','Rail',[(i-25)*.063,-1.546,1.566],[.032,.054,.341],radius=.01)
    for line in range(4):
        z=2.124+.724*line
        w.bar('Gantry','Wet tread',[0,-1.573,z],[3.303,.074,.697],radius=.022)
        w.bar('Step','Rail',[0,-1.534,z-.325],[3.189,.014,.022])
    for i in range(13):
        top=(i-6)*.24
        w.channel('Caution marks','Ochre',[top-.047,-1.532,1.887],[top+.043,-1.532,2.032],.103,.004)


def build(export=True):
    from workshop import Workshop
    w=Workshop()
    pigments(w)
    arch(w)
    recess(w)
    deck(w)
    w.layout['origins']=ORIGINS
    if export: w.to_player('cradle')
    return w


if __name__=='__main__':
    build()
