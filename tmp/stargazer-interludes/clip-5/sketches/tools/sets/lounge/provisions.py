"""The lived-in side of the galley, across the table from the service wall."""
from math import cos, sin, pi

import numpy as np
from studio import cells


def tendril(s,at,seed):
    for i in range(4):
        angle=i*2.39+seed
        r=np.linspace(0,1,13)
        k=.096+.057*sin(seed+i)
        path=np.array(at)+np.stack([k*r*cos(angle),.31*r-.18*r**2+.07*r*sin(seed*i),k*r*sin(angle)],-1)
        s.tube('Shoot','Ivy',path,.0037-.002*r,count=6)
        for j in range(3,13):
            yaw=angle+2.39*j
            t=np.linspace(0,1,10).reshape(-1,1)
            v=np.linspace(-1,1,7)
            side=np.sin(t*pi)**.68*v
            leaf=path[j]+np.stack([t*.059*cos(yaw)-.019*side*sin(yaw),
                t*.043-.036*t**2+.013*abs(side)**1.5+.042*t*cos(.42*j),
                t*.059*sin(yaw)+.019*side*cos(yaw)],-1)
            faces=cells(10,7,False)
            s.mesh('Leaf','Ivy' if j%2 else 'Leaf',leaf,np.concatenate([faces,faces[:,::-1]]))


def throw(s):
    # A single run of cloth across the seat and down the front in soft folds.
    u,v=np.meshgrid(np.linspace(0,1,61),np.linspace(0,1,43),indexing='ij')
    wave=.013*np.sin(38*v+u*2.3)+.016*np.sin(16*v-u*1.4)+.007*np.sin(70*v+u*4)
    t=np.minimum(1,u*1.39)
    d=np.maximum(0,(u-.633)*2.71)
    cloth=np.stack([2.71-.522*t+.092*d-wave*d,.67+.069*(1-t)-.501*d**1.42+wave,
        1.395+.582*v-.17*u+.017*np.sin(u*13+v*8)],-1)
    s.mesh('Woven blanket','Slub',cloth,cells(61,43,False)[:,::-1])
    for j in [2,4,36,39]:
        s.tube('Woven stripe','Binding',cloth[:,j,:],.0038,count=5)
    for j in range(43):
        p=cloth[-1,j]
        s.tube('Fringe','Slub',[p,p+[.002,-.018,.002],p+[.001*cos(j),-.047+.009*sin(j),.008*sin(j)]],
               .0016,count=5)


def keepsake(s,y,z,w,h):
    # A set of tiny lacquered seascapes, seen through luminous cabinet glass.
    s.bar('Print • frame','Satin brass',[2.737,y,z],(.031,h+.016,w+.016))
    s.bar('Print • mount','Cabin linen',[2.718,y,z],(.009,h+.005,w+.005))
    s.bar('Print • air','Dusk',[2.712,y,z],(.006,h*.91,w*.91))
    s.bar('Print • sea','Ink',[2.708,y-h*.21,z],(.004,h*.42,w*.91))
    for index in range(15):
        a=.85*index/14-.425
        crest=h*(.076+.091*sin(1.4+index*.31+z*6)+.013*sin(index))
        s.bar('Print • mountain','Ink',[2.706,y+crest*.5-.006,z+w*a],(.004,abs(crest)+.012,w*.061))
    s.globe('Print • sun','Cabin linen',[2.705,y+.258*h,z+.177*w],[.003,.054*h,.054*h],count=16)


def tool_rail(s):
    """A clipped pair of garden shears and two nutrient testers above the journals."""
    for z in (-.513,.068):
        s.bar('Rail bracket','Blue alloy',[2.811,1.682,z],(.135,.027,.023))
        s.turn('Rail knob','Satin brass',[2.755,1.682,z],
               [(.016,0),(.015,.026),(.013,.029),(0,.029)],axis=[-1,0,0],count=14)
    s.turn('Tools • rail','Copper',[2.755,1.682,-.522],
           [(0,0),(.008,0),(.008,.602),(0,.602)],axis=[0,0,1],count=16)
    def holder(z):
        s.bar('Tool retainer','Rubber',[2.729,1.676,z],(.063,.039,.029),radius=.008)
        return np.array([2.701,1.675,z])

    for z,h,material in [(-.39,.207,'Blue alloy'),(-.318,.166,'Cord • earth')]:
        p=holder(z)
        s.turn('Conductivity probe',material,p,
               [(0,-h),(.004,-h),(.004,-.117),(.013,-.094),(.015,-.083),
                (.015,-.036),(.018,-.031),(.018,.003),(.014,.012),(0,.012)],count=18)
        for y in (-.095,-.039,-.011):
            s.hoop('Probe grip','Satin brass',p+[0,y,0],.014,.0019,count=14)
    p=holder(-.102)
    for side in (-1,1):
        a=np.linspace(0,2*pi,21)
        loop=p+np.stack([a*0,.031*np.cos(a)-.021,side*(.028+.019*np.sin(a))],-1)
        s.tube('Pruning shears • loops','Cord • supply',loop,.0056,count=8)
        s.tube('Pruning shears • blades','Clear steel',
               p+np.array([[0,-.047,.019*side],[0,-.078,0],[.003,-.123,-.009*side],
                          [.004,-.147,-.011*side],[.005,-.177,-.002*side]]),
               [.0054,.007,.006,.0037,.0008],count=8)
    s.turn('Shears pivot','Satin brass',p+[.012,-.078,0],
           [(.009,0),(.009,.025),(.006,.028),(0,.029)],axis=[-1,0,0],count=12)
    # The catches in this cabin keep things secured when the ship manoeuvres.
    for i in range(3):
        z=-.345+.085*i
        h=[.109,.082,.14][i]
        p=np.array([2.710,1.184,z])
        s.turn('Sample jar','Oxide glaze',p,
               [(0,0),(.029,0),(.038,.006),(.038,h-.023),(.027,h-.013),(.027,h),(0,h)],count=24)
        s.turn('Lock cap','Copper',p+np.array([0,h,0]),
               [(.031,-.008),(.031,.002),(.028,.005),(0,.005)],count=22)
        s.hoop('Retaining loop','Cord • earth',p+[0,.046,0],.039,.004,count=18)


def journals(s):
    """Stagger the cut pages behind leather spines and thin card covers."""
    edge=.018
    # Cover, thickness, depth, height and distance forward of the back stop.
    for cover,w,d,h,f in [
        ('Ink',.059,.161,.285,.008),('Cord • supply',.032,.120,.212,.006),
        ('Blue alloy',.042,.138,.227,.026),('Slub',.039,.142,.241,.008),
        ('Binding',.059,.174,.311,.002),('Ink',.063,.151,.273,.014),
        ('Cord • earth',.031,.148,.188,.008),('Cord • supply',.077,.178,.254,.025),
        ('Slub',.049,.149,.239,.008),('Night alloy',.057,.16,.269,.016)]:
        z=edge+w*.5
        y=1.184+h*.5
        x=2.810-f-d
        s.bar('Journal • leaves','Cabin linen',[x+d*.5,y,z],(d-.011,h-.014,w-.009))
        for sign in (-1,1):
            s.bar('Journal • board',cover,[x+d*.5,y,z+sign*(w-.005)*.5],(d,h,.005))
        s.bar('Journal • spine',cover,[x,y,z],(.021,h,w),radius=.010)
        for level in (.21,.71,.747):
            height=1.184+h*level
            s.bar('Spine band','Satin brass',[x-.0105,height,z],(.004,.005,w*.81))
        if w>.054:
            stamp='Ink' if cover=='Cord • supply' else 'Oxide glaze'
            s.bar('Spine panel',stamp,[x-.0106,y+.012,z],(.004,h*.229,w*.77))
            s.bar('Index tab','Cord • supply',[x+d*.39,y+h*.5-.002,z+.004],(.012,.014,.005))
        edge+=w+.005


def grow_lamp(s,z,height,radius):
    """A focused, downward-facing shade with the diffuser hidden behind its lip."""
    origin=np.array([2.664,height,z])
    # Its mount lands on the pressure plate beneath the upper light rail.
    s.bar('Hanger • root','Blue alloy',[2.838,1.958,z],(.067,.085,.058),radius=.013)
    cable=[(2.813,1.962),(2.785,1.962),(2.695,1.96),
           (2.683,1.957),(2.671,1.948),(2.664,1.933),(2.664,height+.054)]
    s.tube('Hanger • stem','Copper',[[x,y,z]for x,y in cable],.006,count=12)
    s.turn('Swivel • collar','Satin brass',origin,
           [(.01,.05),(.016,.055),(.016,.068),(.009,.074),(.008,.086),(.006,.087)],count=24)
    # The double wall catches the pilot light on the inside and stays cool above.
    shell=[(1.,0),(.995,.007),(.971,.012),(.77,.03),(.68,.042),
           (.63,.048),(.56,.051),(.31,.053),(.26,.057),(.21,.061),(0,.061)]
    s.turn('Vented shade','Night alloy',origin,[(radius*r,y) for r,y in shell],count=42)
    s.turn('Warm reflector','Oxide glaze',origin,
           [(radius,0),(radius*.94,-.002),(radius*.78,.014),(.037,.021),(0,.021)],count=36)
    s.hoop('Rolled lip','Copper',origin,radius-.002,.0031,count=40)
    s.hoop('Vapour seal','Blue alloy',origin+[0,.043,0],radius*.655,.0029,count=30)
    s.globe('Opal • lower lens','Warm diffuser',origin+[0,.011,0],[radius*.73,.013,radius*.73],count=24)
    # Short, recessed vents break up the edge at oblique angles.
    for i in range(7):
        phase=pi*(.655+i*.115)
        a=np.linspace(phase-.051,phase+.051,5)
        slot=np.stack([np.cos(a)*radius*.58,.0506+0*a,np.sin(a)*radius*.58],axis=1)
        s.tube('Shade vents','Warm diffuser',origin+slot,.00158,count=5)


def growing_tray(s,z,seed):
    at=np.array([2.69,1.186,z])
    s.turn('Hydroponics • reservoir','Worn ivory',at,
           [(0,0),(.057,0),(.069,.021),(.075,.099),(.076,.123),
            (.069,.127),(.065,.127),(.063,.112),(0,.116)],count=36)
    for label,r,h in [('Rubber',.073,.035),('Copper',.076,.102),('Copper',.072,.124)]:
        s.hoop('Reservoir • band',label,at+[0,h,0],r,.0033,count=24)
    s.turn('Root cap','Ink',at+[0,.114,0],[(.064,0),(.064,.002),(.052,.006),(0,.007)],count=24)
    s.bar('Water gauge • housing','Night alloy',at+[-.073,.068,0],(.009,.054,.024))
    s.bar('Water gauge • liquid','Warm diffuser',at+[-.078,.064,0],(.003,.027,.005))
    tendril(s,at+[0,.119,0],seed)
    # Long upright leaves are folded either side of a raised midrib.
    t,u=np.meshgrid(np.linspace(0,1,18),np.linspace(-1,1,8),indexing='ij')
    leaf_faces=cells(18,8,False)
    for j in range(17):
        angle=j*2.39+seed
        direction=np.array([cos(angle),0,sin(angle)])
        across=np.array([-sin(angle),0,cos(angle)])
        span=.028+.061*(1.-j/17.)+.032*sin(1.64*j)
        height=.123+j*.008+.023*cos(j*1.026)
        rib=.022*np.sin(t*pi)**.85
        twist=rib*u*(.9+.4*np.sin(t*pi*1.53-angle))
        x=span*(.16+.35*t+.97*t**2)+.011*t*np.sin(3*pi*t+angle)
        y=.119+height*(t+.18*np.sin(t*pi))-.1*(1.-j/17.)*t**4+rib*.49*abs(u)**1.48
        leaf=at+x[:,:,None]*direction+twist[:,:,None]*across+y[:,:,None]*[0,1,0]
        # Distinct faces on the underside keep smooth normals from cancelling.
        along,wide=np.gradient(leaf,axis=(0,1))
        surface=np.cross(wide,along)
        normal=surface/np.maximum(1.e-10,np.linalg.norm(surface,axis=2,keepdims=True))
        blade=np.vstack((leaf,leaf-.00042*normal))
        s.mesh('Sage • blade','Leaf' if j%3 else 'Ivy',blade,
               np.vstack((leaf_faces,leaf_faces[:,::-1]+t.size)))
        if j%2:
            s.tube('Sage • vein','Vein',(leaf[:,3]+leaf[:,4])*.5,.00108,count=5)


def living_quarters(s):
    s.group('15 • Bench')
    s.material('Ink',0x1c2e46,rough=.57)
    s.material('Dusk',0xd38d60,rough=.51,light=.076)
    s.material('Ivy',0x285834,rough=.54,grain=580)
    s.material('Leaf',0x619451,rough=.51,grain=510)
    s.bar('Seat base','Night alloy',[2.513,.291,.435],(.552,.567,3.247),radius=.049)
    for i in range(4):
        z=-.747+i*.784
        s.bar('Bench seat','Quilt',[2.502,.576,z],(.561,.124,.76),radius=.053)
        s.bar('Bench back','Quilt',[2.732,.833,z],(.098,.429,.75),radius=.043)
        for j in range(6):
            s.bar('Channel','Slub',[2.688,.844,z-.315+.127*j],(.042,.32,.124),radius=.02)
        s.bar('Locker','Blue alloy',[2.234,.315,z],(.044,.317,.677),radius=.022)
        s.bar('Handle','Clear steel',[2.205,.386,z],(.02,.023,.156))
    s.bar('Shelf','Night alloy',[2.73,1.137,.574],(.315,.093,2.919),radius=.033)
    s.bar('Tray rim','Clear steel',[2.575,1.193,.574],(.017,.037,2.919))
    s.material('Oxide glaze',0x91462f,rough=.54,metal=.09,grain=206,light=.046)
    s.material('Warm diffuser',0xffc384,rough=.38,light=.19)
    s.material('Vein',0x7e9255,rough=.68,grain=470)
    journals(s)
    tool_rail(s)
    # Stagger the shades past the swept profile of the pilot in both lenses.
    for z,h,r,seed in [(1.308,1.702,.066,0),(1.51,1.779,.077,2.85)]:
        grow_lamp(s,z,h,r)
        growing_tray(s,z,seed)
    s.light('Sprout light',[2.599,1.642,1.509],0xffc78a,.881,.061,.169,aim=[2.718,1.282,1.414])
    for j in range(3):
        center=1.735+.191*j
        y=1.47+.041*cos(4.27*j)
        s.bar('Print • pivot','Blue alloy',[2.804,y,center],(.144,.047,.051),radius=.011)
        keepsake(s,y,center,.162,.146+.04*j)
    throw(s)
