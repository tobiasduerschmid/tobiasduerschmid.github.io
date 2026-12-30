"""Sliding shutters of the last occupied port, in metres relative to its glazing."""
import numpy as np
from workshop import Workshop
from starboard import pressure_walk
from collar import mounting

OUT = (0, 0, -1)


def fitting(s, where, radius):
    profile = [(1., 0.), (.97, .08), (.94, .11), (.72, .14), (.64, .04), (0, .04)]
    s.turn('Counterbore', 'Seal', where, np.array(profile) * radius, axis=OUT, count=16)
    head = np.array([(.59,.02), (.59,.146), (.52,.23), (.29,.23), (.25,.075), (0,.075)])
    s.turn('Socket screw', 'Clear steel', where, head * radius, axis=OUT, count=12)


def scarf(s, sign, x):
    s.bar('Sliding leaf', 'Blue alloy', [sign*x, 0, -.061], [.726, 1.748, .158], radius=.038)
    s.bar('Inset seal', 'Seal', [sign*x, .035, -.137], [.594, 1.518, .023], radius=.011)
    s.bar('Lift panel', 'Night alloy', [sign*x, .035, -.148], [.557, 1.484, .022], radius=.009)
    for y in (-.762, .83):
        for dx in (-.291, 0, .291):
            fitting(s, (sign*x+dx, y, -.141), .024)
    for y in (-.631, .674):
        s.bar('Swage', 'Blue alloy', [sign*x, y, -.159], [.438,.047,.025], radius=.012)
    for i in range(6):
        y=.448-i*.057
        s.bar('Louvre return','Seal',[sign*x, y, -.159], [.359, .043,.013],radius=.005)
        s.bar('Louvre hood','Blue alloy',[sign*x,y+.016,-.17],[.368,.014,.032],radius=.006)
    x1=sign*x
    s.bar('Dog recess','Seal',[x1,-.334,-.166],[.219,.244,.032],radius=.014)
    s.turn('Dog escutcheon','Clear steel',[x1,-.332,-.175],
           [(.089,.0),(.085,.024),(.073,.028),(.062,.026),(.059,.004),(0,.004)],axis=OUT,count=48)
    s.turn('Lock','Night alloy',[x1,-.332,-.18],
           [(.058,.0),(.055,.016),(.045,.024),(0,.024)],axis=OUT,count=24)
    s.bar('Manual latch','Satin brass',[x1,-.332,-.213],[.021,.134,.032],radius=.009)


def guide(s, sign):
    y=sign*.991
    s.bar('Transfer channel','Night alloy',[0,y,-.017],[6.934,.178,.188],radius=.036)
    s.bar('Guide recess','Seal',[0,y,-.104],[6.869,.092,.022],radius=.009)
    s.bar('Hardened track','Clear steel',[0,y,-.128],[6.861,.031,.043],radius=.009)
    for i in range(-5,6):
        x=.603*i
        s.bar('Guide clip','Blue alloy',[x,y,-.136],[.114,.145,.07],radius=.017)
        for side in (-1,1):
            fitting(s,(x,y+side*.048,-.171),.016)


def surround(s, sign):
    """The long glazed strip is screened on each side of this one occupied cabin."""
    # The two pressurised skins are 960 mm apart. Restrict every attachment
    # to their intervening space, with a small lip overlapping the outer cover.
    y=sign*1.246
    s.bar('Sill shadow','Seal',[0,y,.329],[7.19,.373,.886],radius=.039)
    for i in range(-2,3):
        x=i*1.428
        s.bar('Service panel','Blue alloy',[x,y,-.106],[1.416,.322,.084],radius=.019)
        s.bar('Recess','Seal',[x,y,-.149],[1.212,.149,.019],radius=.008)
        s.bar('Lapped bronze','Satin brass',[x,y-.059*sign,-.16],[1.208,.007,.015],radius=.003)
        s.bar('Thermal shield','Night alloy',[x,y+.009*sign,-.156],
              [1.186,.107,.038],radius=.013)
        for dx in (-.659,.659):
            fitting(s,(x+dx,y,-.148),.022)
    for i in range(3):
        x=sign*(4.289+1.605*i)
        s.bar('Blind backing','Seal',[x,0,.311],[1.606,2.67,.702],radius=.04)
        s.bar('Radiation baffle','Blue alloy',[x,0,-.047],[1.588,1.71,.097],radius=.033)
        s.bar('Baffle recess','Seal',[x,0,-.093],[1.411,1.479,.027],radius=.011)
        s.bar('Baffle cover','Night alloy',[x,0,-.099],[1.363,1.436,.062],radius=.028)
        for side in (-1,1):
            s.bar('Foot','Blue alloy',[x,.974*side,-.017],[1.59,.201,.199],radius=.031)
            s.bar('Seam','Clear steel',[x,.974*side,-.117],[1.54,.016,.013],radius=.006)
            s.bar('Folded rib','Blue alloy',[x+side*.611,0,-.142],[.041,1.393,.059],radius=.016)
            s.bar('Latch','Blue alloy',[x,.584*side,-.134],[.53,.039,.033],radius=.012)
            for dx in (-.433,.433):
                fitting(s,(x+dx*sign,.586*side,-.131),.027)
    s.bar('End cap','Clear steel',[sign*3.408,0,-.092],[.081,1.747,.152],radius=.025)
    for y in (-.746,-.529,.529,.746):
        fitting(s,(sign*3.407,y,-.168),.021)


def shutters(s):
    s.group('Starboard • open shutters')
    s.material('Blue alloy',0x59687e,rough=.42,metal=.65,grain=332)
    s.material('Night alloy',0x313e53,rough=.493,metal=.71,grain=174)
    s.material('Seal',0x121722,rough=.63,metal=.25,grain=175)
    s.material('Clear steel',0x9ba9be,rough=.34,metal=.82,grain=290)
    s.material('Satin brass',0xae8557,rough=.37,metal=.79,grain=263)
    for sign in (-1,1):
        surround(s,sign)
        guide(s,sign)
        scarf(s,sign,2.183)
        s.bar('Parked leaf','Night alloy',[sign*2.94,0,-.024],[.761,1.751,.119],radius=.023)
        for offset in (-.23,0,.23):
            s.bar('Insulating rib','Blue alloy',[sign*2.94+offset,0,-.086],[.078,1.597,.048],radius=.022)
    pressure_walk(s)
    mounting(s)
    s.weld_profiles()


if __name__=='__main__':
    set_piece=Workshop()
    shutters(set_piece)
    set_piece.to_player('shutters')
