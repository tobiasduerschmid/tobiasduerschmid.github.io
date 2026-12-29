"""Sophia's worn overshirt. A soft spread collar, notched front and ribbed crew neck."""
import numpy as np
from scipy.interpolate import PchipInterpolator
from cast_sewing import Front,FRONT,UP,stagger,unit


# Paired tailoring marks measured from the neutral neck bone. The folded edge
# crosses the arm seam and falls down to the breast on the two front points.
TURN = [
    (.052,-.069,-.043),(.047,-.055,-.023),(.048,-.038,-.004),
    (.052,-.018,.014),(.056,.011,.022),(.049,.042,.026),
    (.031,.061,.022),(.0,.069,.017)]
FALL = [
    (.103,-.085,-.060),(.099,-.069,-.039),(.094,-.055,-.024),
    (.090,-.036,-.011),(.089,.002,.003),(.081,.041,.010),
    (.047,.078,.005),(.0,.088,-.006)]


def fold(dress,neck,side):
    def line(marks):
        curve = PchipInterpolator(np.arange(len(marks)),marks)
        p = curve(np.linspace(0.,len(marks)-1,72))
        p[:,0] *= side
        p[:,2] += neck
        return p
    inner,outer = line(TURN),line(FALL)
    around = np.linspace(0.,np.pi*.5,len(inner))
    across = np.linspace(0.,1.,18)
    a = across[None,:,None]
    crown = np.sin(a*np.pi)
    weight = np.cos(around)[:,None,None]**4
    drape = (1.-a)*inner[:,None]+a*outer[:,None]
    drape += crown*(UP*(.003+.005*weight)+FRONT*.006*weight)
    drape[:,:,2] += .0017*np.sin(4.3*a[:,:,0]+side)*weight[:,:,0]
    drape[:,:,1] += .0011*np.cos(8.8*a[:,:,0]+1.4*side)*weight[:,:,0]
    outside = unit(np.cross(np.gradient(drape,axis=0),np.gradient(drape,axis=1)))*-side
    under = drape-.0024*outside
    edge = np.concatenate((drape,under[:,::-1],drape[:,:1]),axis=1)
    dress.sheet('Rolled denim leaves','Denim fold',edge,reverse=side>0)
    lip = np.vstack((drape[0],drape[1:,-1]))
    dress.cord('Rolled denim leaves','Denim fold',lip,.0013,False)
    stitch = np.vstack((drape[1,:-1],drape[2:,-2]))
    stitch_n = np.vstack((outside[1,:-1],outside[2:,-2]))
    stagger(dress,'Collar topstitch','Thread',stitch+.00041*stitch_n,.00043,.00325)
    stagger(dress,'Collar topstitch','Thread',drape[2:,-3]+.00034*outside[2:,-3],.00031,.0032)
    # The turn rolls away from the neck. Hide its raw edge under the fall.
    inward = unit(inner*[1.,1.,0.])
    lo = inner+.012*inward-UP*.032
    stand = np.stack([lo,inner-.004*inward-UP*.008,inner-.0027*inward,
                      inner+.0004*UP,inner+.003*inward],axis=1)
    dress.sheet('Soft undercollar','Lining',stand,reverse=side>0)
    dress.cord('Collar roll','Denim fold',inner,.00169,False)


def jersey(dress,mask,neck):
    t = np.linspace(0.,1.,43)[:,None]
    side = np.linspace(-1.,1.,39)[None,:]
    spread = .011+.055*t**1.45
    z = neck-.186+.151*t+.020*side**2*t**3
    shirt = mask.patch(spread*side,z,.0045)
    depth = -.082+.023*side**2
    meet = np.clip((t-.72)/.26,0.,1.)**1.5
    shirt[:,:,1] = (1.-meet)*shirt[:,:,1]+meet*depth
    # A faint crease breaks the taut cotton below the ribbed binding.
    shirt[:,:,1] += .00115*np.sin(11.*side+4.*t)*np.sin(t*np.pi)
    dress.sheet('Washed cotton crew neck','Shirt',shirt,reverse=True)
    rim = shirt[-1]-.0006*UP
    normal = unit(np.cross(np.gradient(rim,axis=0),UP))
    strip = np.stack([rim+normal*d-UP*u for u,d in
                      [(-.0011,-.002),(-.0018,.0015),(0.,.0035),(.002,.0037),
                       (.007,.0033),(.0095,.0028),(.0098,-.0015)]],axis=1)
    dress.sheet('Ribbed neckband','Jersey rib',strip,reverse=True)
    dress.cord('Ribbed neckband','Shirt',strip[:,4],.00074,False)
    stagger(dress,'Ribbed neckband','Thread',strip[:,4]+.0005*normal,.00032,.0024)


def lapel(dress,mask,neck,side):
    # A placket folds open just under the two collar tips. The small notch
    # separates the upper and lower layers when the viewer sees the shirt edge-on.
    t = np.linspace(0.,1.,62)
    z = neck-.192+.151*t
    width = .014+.037*np.clip((t-.19)/.81,0.,1.)**1.5
    width += .0034*np.exp(-((t-.913)/.036)**2)
    along = np.linspace(0.,1.,15)
    x = (width[:,None]+.019*along)*side
    rise = -.0011-.0102*along**1.3
    grid = mask.patch(x,z[:,None]+rise*t[:,None]**4,.0098)
    front = t>.69
    grid[front,:,1] = np.minimum(grid[front,:,1],-.084+.010*along)
    grid[:,:,1] -= np.sin(np.pi*along)[None,:]*.003
    grid[:,:,1] -= .0016*side*np.exp(-((t[:,None]-.71)/.19)**2)
    dress.sheet('Turned back placket','Denim fold',grid,reverse=side<0)
    dress.cord('Turned back placket','Denim fold',grid[:,0],.00154,False)
    dress.cord('Turned back placket','Denim fold',grid[-1],.00141,False)
    stagger(dress,'Lapel topstitch','Thread',grid[:,2]+.00035*FRONT,.00043,.0034)
    stagger(dress,'Lapel topstitch','Thread',grid[-3]+.00039*FRONT,.00039,.0031)


def overshirt(dress,coat):
    surface = Front(coat)
    neck = dress.body.at('neck_01')[2]
    waist = dress.body.at('spine_02')[2]
    jersey(dress,surface,neck)
    for side in (-1,1):
        fold(dress,neck,side)
        lapel(dress,surface,neck,side)
    near = np.linspace(waist-.062,neck-.182,68)
    foldline = surface.patch(np.linspace(-.014,.014,9),near[:,None],.007)
    dress.sheet('Button placket','Uniform',foldline,reverse=False)
    for line in (1,-2):
        stagger(dress,'Button placket','Thread',foldline[:,line]+.0004*FRONT,.00045,.0033)
    for z in np.arange(waist-.014,neck-.18,.067):
        dress.button('Button','Night',surface.point(0.,z,.0102),.007)
