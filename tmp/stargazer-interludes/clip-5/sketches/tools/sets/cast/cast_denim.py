"""Sophia's washed overshirt. A rolled stand, folded leaves and a ribbed cotton neckline."""
import numpy as np
from scipy.interpolate import PchipInterpolator
from cast_sewing import Front,FRONT,UP,ACROSS,stagger,unit


# In millimetres above neck_01. The turned edge of each leaf rolls over
# the stand. The outboard corners retain their own set from repeated wear.
TURN = [
    (49,-66,-21),(50,-51,-10),(52,-33,7),(53,-10,20),
    (55,12,32),(47,39,36),(30,57,35),(0,66,32)]
FALL = [
    (99,-66,-35),(98,-56,-27),(96,-43,-14),(95,-26,-1),
    (97,-7,7),(91,37,9),(53,83,5),(0,93,-6)]


def line(marks,neck,side):
    curve = PchipInterpolator(np.arange(len(marks)),marks)
    p = .001*curve(np.linspace(0.,len(marks)-1,89))
    reach = (1.-np.linspace(0.,1.,len(p)))**4
    p[:,0] = side*p[:,0]-.0051*reach
    p[:,2] += neck-side*.00195*reach
    return p


def fold(dress,neck,side):
    inner,outer = (line(marks,neck,side) for marks in (TURN,FALL))
    a = np.linspace(0.,1.,25)[None,:,None]
    u = np.linspace(0.,1.,len(inner))[:,None,None]
    crown = np.sin(a*np.pi)
    weight = np.cos(u*np.pi*.5)**4
    turn = unit(inner*[1.,1.,0.])[:,None]
    # The bend is tight above the neckband, then falls away over the shoulder.
    drape = (1.-a)*inner[:,None]+a*outer[:,None]
    drape += (a*(1.-a)**3)*.035*(UP+.74*turn)
    drape += .0029*np.exp(-((a-.34-.47*u)/.105)**2)*weight*(FRONT+.56*UP)
    drape += crown*(UP*(.0011+.0012*weight)+FRONT*.0106*weight)
    drape += .0038*FRONT*weight*np.sin(a*5.1+.93*side)*np.exp(-u*19.)
    drape -= .00345*UP*weight*a**5*np.exp(-u*16.)
    drape += .0015*UP*np.sin(8.2*a+side*2.39+u*11.)*weight
    # Round both lower corners and form two compressed topstitch channels.
    drape += UP*.0026*np.exp(-u*90.)*(a**12+(1.-a)**12)
    outward = unit(np.cross(np.gradient(drape,axis=0),np.gradient(drape,axis=1)))*-side
    edge = np.minimum(u*202.,(1.-a)*43.)
    seam = .61*np.exp(-((edge-3.3)/1.38)**2)+.49*np.exp(-((edge-6.3)/1.94)**2)
    curl = .39*np.cos((u*184.+a*43.)*1.9)*np.exp(-edge*.23)
    drape += .001*(curl-seam)*outward
    under = drape-.00225*outward
    sheet = np.concatenate((drape,under[:,::-1],drape[:,:1]),axis=1)
    dress.sheet('Rolled denim leaves','Denim fold',sheet,reverse=side>0)
    lip = np.vstack((drape[0],drape[1:,-1]))
    dress.cord('Rolled denim leaves','Denim fold',lip,.00126,False)
    dress.cord('Rolled denim leaves','Denim fold',under[0],.00093,False)
    for near,far,radius in [(2,-3,.00049),(3,-4,.00033)]:
        stitch = np.vstack((drape[near,:far],drape[near:,far]))
        normals = np.vstack((outward[near,:far],outward[near:,far]))
        stagger(dress,'Collar topstitch','Thread',stitch+.00036*normals,radius,.00337)
    radial = unit(inner*[1.,1.,0.])
    # The loose end of the stand tucks into the placket, clearing the
    # outer cloth even in a close three-quarter view of the collar.
    front = np.exp(-u[:,0]*9.)
    lo = inner+(.019-.018*front)*radial-UP*(.038-.008*front)
    lo -= .006*front*FRONT
    stand = np.stack([lo,inner+(.0082-.008*front)*radial-UP*.018,
                      inner+.0015*radial-UP*.007,inner-.0009*radial,
                      inner+.0004*UP,inner+.003*radial],axis=1)
    dress.sheet('Soft undercollar','Lining',stand,reverse=side>0)
    dress.cord('Collar roll','Denim fold',inner,.00169,False)


def opening(t):
    """Shared cut for the open lapel and the concealed edge of the inner tee."""
    line = PchipInterpolator([0.,.25,.51,.73,.82,.90,.967,1.],
                             [-.0004,-.0004,.001,.005,.010,.023,.040,.046])
    return line(np.clip(t,0.,1.))


def cotton(dress,mask,neck):
    t = np.linspace(0.,1.,61)[:,None]
    side = np.linspace(-1.,1.,87)[None,:]
    z = neck-.147+.131*t+.018*side**2*t**3
    along = (z-neck+.153)/.129
    # Hide the tee return between the facing and the shell, including when
    # the wearer turns sideways and the jacket flexes with the shoulders.
    spread = opening(along)+.0108
    x = spread*side-.0044*t**7
    shirt = mask.patch(x,z,.0045)
    # Set the neck binding just above the clavicles. Its outer ends return
    # underneath the collar at the shoulder, covering the entire opening.
    where = PchipInterpolator([.0,.60,.74,.84,.915,1.],[-.122,-.088,-.080,-.069,-.060,-.049])
    depth = where(t)+.009*(x/.06)**2+.005*side**4*t**8
    meet = np.clip((t-.45)/.24,0.,1.)**1.5
    shirt[:,:,1] = (1.-meet)*shirt[:,:,1]+meet*depth
    # The outer coat continues behind this insert. Clear its chest folds
    # where the cotton returns into the V and tuck it back at the binding.
    shirt[:,:,1] -= .0042*np.exp(-((t-.658)/.162)**2)
    shirt[:,:,1] += .00105*np.sin(11.*side+4.*t)*np.sin(t*np.pi)
    shirt[:,:,1] += .00024*np.sin(32.*side-2.1*t)*t**6
    dress.sheet('Washed cotton crew neck','Shirt',shirt,reverse=True)
    rim = shirt[-1]-.00045*UP
    # Tuck the shoulder end of the binding under the outer leaf.
    rim[:,1] += .007*side[0]**6
    normal = unit(np.cross(np.gradient(rim,axis=0),UP))
    strip = np.stack([rim+normal*d-UP*u for u,d in
                      [(-.0011,-.002),(-.0018,.0015),(0.,.0037),(.002,.0039),
                       (.0068,.0044),(.0079,.0033),(.0084,.0048),(.0099,.0047),(.011,-.0015)]],axis=1)
    dress.sheet('Ribbed neckband','Jersey rib',strip,reverse=True)
    for i in (5,7):
        dress.cord('Ribbed neckband','Shirt',strip[:,i],.00077,False)
        stagger(dress,'Ribbed neckband','Thread',strip[:,i]+.00081*normal,.00037,.0028)
    # Narrow raised ribs catch the low lamp in a macro view.
    for j in range(1,len(strip)-1):
        fibre = strip[j,2:5]+.00014*normal[j]
        dress.cord('Ribbed neckband','Jersey rib',fibre,.00036,False)


def lapel(dress,mask,neck,side):
    t = np.linspace(0.,1.,76)
    z = neck-.153+.129*t-.002*side*t**5
    width = opening(t)
    a = np.linspace(0.,1.,17)
    height = t[:,None]
    # The free corner of the lapel breaks outward just under the tip of
    # the collar. The turned edge of the cotton is tucked behind this step.
    notch = np.exp(-((height-.906)/.041)**2)
    lapel = width[:,None]+(.022+.012*notch)*a
    x = lapel*side-.0051*height**6
    rise = .0031-.0041*a**1.3-.0067*a*notch
    grid = mask.patch(x,z[:,None]+rise*t[:,None]**4,.0105)
    band = np.clip((t-.62)/.22,.0,1.)[:,None]
    band = band*band*(3.-2.*band)
    shape = PchipInterpolator([.0,.63,.74,.82,.9,1.],[-.142,-.105,-.094,-.082,-.076,-.066])
    grid[:,:,1] = (1.-band)*grid[:,:,1]+band*(shape(t[:,None])+.0018*a)
    grid[:,:,1] -= np.sin(np.pi*a)[None,:]*.0035
    grid[:,:,1] -= .0108*notch*a+.0018*np.sin(np.pi*a)*height**6
    # At the button the wearer's left leaf lies just over the right.
    grid[:,:,1] -= .00156*side*np.clip((.4-t[:,None])/.27,.0,1.)
    grid[:,:,1] -= .0022*np.exp(-((t[:,None]-.672)/.135)**2)
    grid[:,:,1] -= .0018*side*np.exp(-((t[:,None]-.71)/.19)**2)
    lower = grid[:,-1].copy()
    return_line = lower+.013*side*ACROSS-FRONT*.013
    notch_line = lower-ACROSS*side*notch*.005-FRONT*.0036
    strip = np.stack([lower,lower-.0016*FRONT,notch_line,return_line],axis=1)
    dress.sheet('Turned back placket','Uniform',strip,reverse=side<0)
    dress.cord('Turned back placket','Denim fold',lower,.00116,False)
    dress.sheet('Turned back placket','Denim fold',grid,reverse=side<0)
    dress.cord('Turned back placket','Denim fold',grid[:,0],.00154,False)
    dress.cord('Turned back placket','Denim fold',grid[-1],.00141,False)
    for i in (2,-3):
        stagger(dress,'Lapel topstitch','Thread',grid[:,i]+.00042*FRONT,.00043,.0034)
    stagger(dress,'Lapel topstitch','Thread',grid[-3]+.00039*FRONT,.00039,.0031)


def overshirt(dress,coat):
    surface = Front(coat)
    neck = dress.body.at('neck_01')[2]
    waist = dress.body.at('spine_02')[2]
    cotton(dress,surface,neck)
    for side in (-1,1):
        fold(dress,neck,side)
        lapel(dress,surface,neck,side)
    near = np.linspace(waist-.062,neck-.141,82)
    foldline = surface.patch(np.linspace(-.014,.014,9),near[:,None],.007)
    dress.sheet('Button placket','Uniform',foldline,reverse=False)
    for line_id in (1,-2):
        stagger(dress,'Button placket','Thread',foldline[:,line_id]+.0004*FRONT,.00045,.0033)
    for i,height in enumerate(np.arange(neck-.141,waist-.037,-.067)):
        dress.button('Button','Night',surface.point(0.,height,.014 if not i else .0102),.007)
