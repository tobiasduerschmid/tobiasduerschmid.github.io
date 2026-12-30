"""Zippers and breast panels draped over the actor's individual jacket."""
import numpy as np
from scipy.interpolate import PchipInterpolator
from cast_sewing import Front,FRONT,ACROSS,UP,plate,stud,stagger,unit,edge_band


def profile(control,count):
    curve = PchipInterpolator(np.arange(len(control)),control)
    return curve(np.linspace(0.,len(control)-1.,count))*.001


def rail(dress,surface,neck,side):
    """The Captain's fine gold inlay turns through an angle above the breast."""
    w,z = np.array([[79.,-22.],[115.,-34.],[146.,-46.],[165.,-57.],
                    [165.,-68.],[160.,-129.],[157.,-162.]]).T*.001
    pieces = []
    for j in range(len(z)-1):
        l = np.hypot(w[j]-w[j+1],z[j]-z[j+1])
        t = np.linspace(0.,1.,int(l/.0025)+3,endpoint=False)
        pieces.append(np.column_stack((w[j]+t*(w[j+1]-w[j]),z[j]+t*(z[j+1]-z[j]))))
    x,z = np.vstack(pieces).T
    strip = surface.patch(side*x,z+neck,.004,blur=1.76)
    outward = unit(np.stack((x*2.1*side,-np.ones_like(x),.61+.19*np.cos(z*10.)),1))
    taper = np.clip(.19+(x[:,None]-.079)/.036,.19,1.)
    edge_band(dress,'Breast shaping','Night',strip,outward,.0062*taper,.0012)
    edge_band(dress,'Gold inlay','Brass',strip+outward*.00094,outward,.00375*taper,.0012)
    stagger(dress,'Breast shaping','Twill braid',strip-.005*UP,.00051,.0039)


def dress_coat(dress,surface,waist,neck):
    z = np.linspace(waist-.041,neck-.024,93)
    x = np.linspace(-.024,.024,17)
    flap = surface.patch(x,z[:,None],.0059)
    near = np.clip((z-neck+.078)/.050,0.,1.)[:,None]
    target = (1.-near)*flap[:,:,1]+near*(-.111+.004*(x/.024)**2)
    flap[:,:,1] = np.minimum(flap[:,:,1]-.0017,target)
    flap[:,:,2] += .0027*near*(x/.024)**2
    dress.sheet('Double breasted seam','Uniform',flap)
    for j in (0,-1):
        dress.cord('Double breasted seam','Night',flap[:,j],.0015,False)
    for j in (1,-2):
        stagger(dress,'Double breasted seam','Twill braid',flap[:,j]+FRONT*.00061,.00041,.0031)
    dress.cord('Double breasted seam','Twill braid',flap[-1],.00144,False)
    for side in (-1,1):
        rail(dress,surface,neck,side)


def bib(dress,surface,neck,side):
    # The inset sweeps out under the harness and tapers to the natural waist.
    cut = [(27,-24),(39,-24),(39,-38),(42,-44),(53,-44),(76,-39),
           (85,-35),(90,-26),(99,-24),(107,-29),(111,-46)]
    u,z = profile(cut,63).T
    xs = np.linspace(0.,1.,len(u))**1.41
    t = np.linspace(0.,1.,52)[:,None]
    bottom = .009+.106*xs
    x = (1.-t)*u+t*bottom
    height = (1.-t)*z+t*(-.22+.012*xs)
    # A tightly fitted cotton bib follows the upper edge of the original cut.
    field = surface.patch(side*x,neck+height,.0043)
    depth = -.097+height*.51+.044*(x/.113)**1.85
    front = np.minimum(field[:,:,1],depth+.011)
    falloff = np.clip((height+.068)/.031,0.,1.)
    field[:,:,1] += (front-field[:,:,1])*falloff
    dress.sheet('Ivory breast panel','Linen',field)
    dress.cord('Ivory breast panel','Bone thread',field[0],.00104,False)
    stagger(dress,'Ivory breast panel','Overlock',field[1]+FRONT*.0005,.00038,.00288)
    for j in (1,-2):
        dress.cord('Ivory breast panel','Bone thread',field[:,j],.00114,False)
    chest = profile([(29,-84),(53,-80),(75,-78),(102,-80),(108,-73)],49)
    for y in (0.,-.0037):
        seam = surface.patch(side*chest[:,0],neck+chest[:,1]+y,.0067)
        if not y:
            dress.cord('Flight panel shaping','Bone thread',seam,.00097,False)
        else:
            stagger(dress,'Flight panel shaping','Overlock',seam,.00041,.00346)


def yoke(dress,surface,neck,side):
    """A gently ruched canvas panel runs out from under the seal to the straps."""
    shoulder = profile([(11,-96,-22),(28,-93,-20),(46,-87,-16),
                        (64,-75,-11),(78,-63,-5),(90,-46,1)],46)
    u = np.linspace(0.,1.,len(shoulder))[None,:]
    t = np.linspace(0.,1.,41)[:,None]
    x,y,z = shoulder.T
    xx = x+.011*t*u
    zz = z-.093*t+.026*t*u
    panel = surface.patch(side*xx,neck+zz,.0048,blur=1.71)
    front = np.minimum(panel[...,1],y+.64*(zz-z))
    blend = np.clip(t*2.45,0.,1.)**1.6
    width = np.clip(t*2.15,0.,1.)
    join = (1.-width)*(y+.36*(zz-z))+front*width
    panel[...,1] = join*(1.-blend)+panel[...,1]*blend
    # Compress the canvas against the seal. The folds originate near the
    # zipper and spread out under the harness as the yoke takes its weight.
    fan = (.006+.019*u)*np.sin(4.1*u+.18*side)
    rumple = np.zeros_like(xx)
    for distance,slope,height in [(.008,.013,.0021),(.021,.018,.0038),
                                  (.036,.027,.0031),(.054,.029,.0028)]:
        q = (.093*t-distance-slope*u+fan*.27)/(.0034+.0041*u)
        rumple += height*(np.exp(-q*q)-.53*np.exp(-((q+1.04)*1.27)**2))
    panel[...,1] -= (.0032+rumple+.00052*np.cos(41.*t+8.*u))*np.sin(np.pi*t)**.46
    dress.sheet('Shoulder gussets','Uniform',panel)
    dress.cord('Gusset shaping','Fire seams',panel[3],.00113,False)
    stagger(dress,'Gusset shaping','Canvas tape',panel[5]+FRONT*.0004,.00039,.00334)
    for j in (0,-1):
        dress.cord('Gusset shaping','Fire seams',panel[:,j],.00095,False)
    if side<0:
        # A small backing plate for a removable service card.
        n = unit(np.array([-.11,-1.,.6]))
        axis = unit(ACROSS+UP*.17)
        seat = surface.point(-.063,neck-.065,.016)
        plate(dress,'Tool loop','Canvas tape',seat,axis,n,.046,.022,.0029,.0013)
        plate(dress,'Tool loop','Blackened steel',seat+n*.0028,axis,n,.043,.020,.0018)
        for sign in (-1,1):
            stud(dress,'Tool loop','Skid plate',seat+n*.0048+axis*sign*.018,n,.00116)


def zip_head(dress,point,normal,pilot):
    """Metal slider, bracket, cross-pin and a separate punched rectangular pull."""
    along = unit(np.cross(normal,ACROSS))
    across = unit(np.cross(along,normal))
    out = normal
    plate(dress,'Zip slider','Blackened steel',point,across,out,.015,.019,.0036,.0042)
    anchor = point+.0035*out
    for side in (-1,1):
        plate(dress,'Zip slider','Steel',anchor+side*across*.005,across,out,.0038,.018,.002)
    plate(dress,'Zip slider','Skid plate',anchor+along*.001,across,out,.0052,.011,.006)
    pin = anchor+out*.004
    dress.cord('Zip slider','Oxide',np.array([pin-.006*across,pin+.006*across]),.00165,False)
    position = pin+.0016*out
    for side in (-1,1):
        seat = position+side*.0048*across-along*.010
        plate(dress,'Zip pull','Steel',seat,across,out,.0024,.021,.0019)
    for z,h in [(-.008,.007),(-.019,.0035)]:
        plate(dress,'Zip pull','Steel',position+along*z,across,out,.012,h,.0019)
    if pilot:
        lace = np.stack((position-.016*along,position-.030*along+.001*out,position-.042*along+.004*across))
        dress.cord('Zip pull','Welt',lace,.0015,False)


def teeth(dress,edge,side,open_length):
    # The dark lower chain and the individual polished teeth of its open ends.
    direction = np.diff(edge,axis=0)
    d = np.r_[0.,np.cumsum(np.linalg.norm(direction,axis=1))]
    samples = np.arange(.001+(.0016 if side>0 else 0.),d[-1],.00339)
    centers = np.stack([np.interp(samples,d,u) for u in edge.T],1)
    along = unit(np.gradient(centers,axis=0))
    normal = unit(np.cross(ACROSS,along))
    right = unit(np.cross(along,normal))
    theta = np.arange(7)*np.pi*2./7.
    wire = (np.cos(theta)[:,None]*along[:,None]+np.sin(theta)[:,None]*normal[:,None])
    radius = np.array([.00072,.00115,.00115,.00087])
    distance = np.array([.0017,.0015,-.00176,-.0023])*side
    bodies = centers[:,None,None]+radius[:,None,None]*wire[:,None]+distance[:,None,None]*right[:,None,None]
    ix = np.arange(bodies.size//3).reshape(-1,4,7)
    faces = np.stack((ix[:,:-1],ix[:,1:],np.roll(ix[:,1:],-1,axis=2),
                      np.roll(ix[:,:-1],-1,axis=2)),3)
    if side>0:
        faces = faces[...,::-1]
    length = len(centers)
    ends = 'Skid plate' if dress.key=='malik' else 'Steel'
    for first,last,material in [(0,length-open_length,'Oxide'),(length-open_length,length,ends)]:
        if last<=first:
            continue
        dress.collect('Zip teeth',material,bodies[first:last].reshape(-1,3),
                      faces[first:last].reshape(-1,4)-first*28)


def flight(dress,surface,waist,neck):
    pilot = dress.key=='malik'
    stop = -.116 if pilot else -.036
    high = -.022 if pilot else .005
    h = np.linspace(waist-neck-.027,high,164)
    open_part = np.clip((h-stop)/(high-stop),0.,1.)
    wide = .0029+(.0176 if pilot else .01296)*open_part**.8
    d = surface.patch(0.*h,neck+h,.0041,blur=2.2)[:,1]
    raised = np.clip((h+.083)/.04,0.,1.)
    slope = -.098+(h+.024)*.48 if pilot else -.095+(h+.024)*.52
    d = (1.-raised)*d+raised*slope
    # The black facing goes over the raw jacket opening and behind both rails.
    x = np.linspace(-1.,1.,17)
    span = wide[:,None]+.011
    z = np.broadcast_to((neck+h)[:,None],(len(h),len(x))).copy()
    z += .003*x**2*open_part[:,None]**9
    facing = np.stack([x*span,d[:,None]+.0021*x**2,z],2)
    dress.sheet('Black undershirt','Seal',facing)
    dress.cord('Black undershirt','Seal',facing[-1],.00208,False)
    for t in range(2,18,2):
        if open_part[-t]<.05:
            break
        rib = facing[-t,3:-3]+FRONT*.0006
        dress.cord('Black undershirt','Seal',rib,.00048,False)
    for side in (-1,1):
        line = np.stack([side*wide,d-.003,neck+h],1)
        dress.cord('Zip tape','Seal',line+side*ACROSS*.0025,.0035,False)
        teeth(dress,line+FRONT*.0028,side,35 if pilot else 15)
        trim = 'Bone thread' if pilot else 'Fire seams'
        tape = 'Linen' if pilot else 'Uniform'
        u = np.linspace(0.,1.,9)
        strip = line[:,None]+ACROSS*side*(.008+.012*u[:,None])
        strip[:,:,1] += -.0024*np.sin(np.pi*u)+.001*u**2
        if not pilot:
            strip[...,1] -= .0012
        dress.sheet('Zipper facing',tape,strip)
        dress.cord('Zip piping',trim,strip[:,0],.00136,False)
        dress.cord('Zip piping',trim,strip[:,-1],.0011,False)
        stagger(dress,'Zip piping','Overlock',strip[:,2]+FRONT*.00046,.00037,.0036)
        if pilot:
            bib(dress,surface,neck,side)
        else:
            yoke(dress,surface,neck,side)
    j = np.argmin(abs(h-stop))
    normal = unit(np.cross(ACROSS,np.array([0.,d[j+1]-d[j-1],h[j+1]-h[j-1]])))
    zip_head(dress,np.array([0.,d[j],neck+h[j]])+.005*normal,normal,pilot)


def front(dress,coat):
    surface = Front(coat)
    neck = dress.body.at('neck_01')[2]
    waist = dress.body.at('spine_02')[2]
    if dress.key=='captain':
        dress_coat(dress,surface,waist,neck)
    else:
        flight(dress,surface,waist,neck)
