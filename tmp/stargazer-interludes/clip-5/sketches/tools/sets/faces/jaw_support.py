"""Malar arch, jaw and compressible chin tissue. All measurements in mm."""
import numpy as np

from facial_planes import gaussian as bell
from portrait_uv import smooth


def chin_pad(skin):
    """Soft tissue over the mandible, in anatomical axes and millimetres."""
    p=skin[:24049]
    x,d,h=((p-p[16958])*[1.,-1.,1.]).T.copy()
    a=abs(x)
    pad=bell(x,14.8)*bell(h+5.,8.9)*bell(d+7.,10.6)
    cusp=bell(x,7.7)*bell(h+5.6,5.)*bell(d+7.,6.6)
    jaw=bell(a-17.,10.9)*bell(d+21.,12.1)*bell(h+6.,9.6)
    angle=bell(a-29.,11.7)*bell(d+35.,18.)*bell(h+4.,9.2)
    lateral=bell(a-10.56,5.6)*bell(h+4.1,6.54)*bell(d+7.15,6.33)
    central=bell(d+2.,6.3)*bell(h+1.,8.)*bell(x,10.38)
    pull=smooth(19.,6.,h)*smooth(-51.,-38.,d)
    # A relaxed mental pad and shallow groove below the lower lip.
    # Follow the arc of the mandibular body into the floor of the jaw.
    y=-pull*(2.45*pad-.28*cusp+.837*lateral+.872*jaw+.676*angle)
    front=bell(d+4.5,6.4)*bell(x-10.2,8.89)*bell(h+5.7,7.36)
    y-=pull*(1.13*front-.438*bell(x+11.,9.4)*bell(d+13.,9.57)*bell(h+4.,6.3))
    z=pull*(.453*pad+.659*central+.211*jaw-.176*lateral)
    side=np.tanh(x*.191)*pull*(.511*pad-.321*jaw)
    p+=np.c_[side,-z,y]


def taper_ramus(skin, ear):
    """Ease the upper masseter into the preauricular hollow on each side."""
    x, depth, height = ((skin - skin[16958]) * [1., -1., 1.]).T
    taper = smooth(53., 70., abs(x)) * smooth(-62., -85., depth) * smooth(-113., -95., depth)
    taper *= smooth(38., 47., height) * smooth(76., 62., height) * smooth(.33, -.12, ear)
    positive = -2.15 * bell(height - 55., 5.5)
    negative = .73 * bell(height - 47.5, 5.8)
    skin[:, 0] += taper * np.where(x > 0., positive, negative)


def chin_flanks(skin):
    """Continue the chin pad into both sides of the jaw, clear of the lip seam."""
    x, depth, height = ((skin - skin[16958]) * [1., -1., 1.]).T
    reach = smooth(10., 5., height) * smooth(-36., -26., depth) * smooth(3., 11., abs(x))
    flank = bell(abs(x) - 18., 7.) * bell(height + 1., 7.) * bell(depth + 12., 7.) * reach
    skin[:, 0] += .90 * np.sign(x) * flank
    skin[:, 1] -= .23 * flank
    skin[:, 2] += .31 * flank


def round_menton(skin):
    """Carry the lowest point of the chin into its neighbouring soft tissue."""
    x, depth, height = ((skin - skin[16958]) * [1., -1., 1.]).T
    pad = bell(height + 7.5, 5.5) * bell(depth + 8., 6.) * smooth(-26., -16., depth)
    pad *= smooth(.5, -6., height) * smooth(0., -6., depth) * smooth(18., 9., abs(x))
    skin[:, 2] += pad * (.225 * bell(x - 6., 3.2) - .190 * bell(x, 3.9))


def mentalis(points):
    """Chin compression about the buccal shelf. The wet seam stays still."""
    motion=np.zeros_like(points)
    p=points[:24049]*1000.
    x,d,h=((p-p[16958])*[1.,-1.,1.]).T.copy()
    pad=bell(x,17.47)*bell(d+8.,11.84)*bell(h+4.5,11.74)
    groove=bell(x,16.8)*bell(d+.11,6.73)*bell(h-13.1,5.65)
    flank=bell(abs(x)-16.,10.6)*bell(d+18.,11.45)*bell(h+2.28,7.3)
    crest=bell(x,8.4)*bell(h+6.13,4.78)*bell(d+8.,7.75)
    support=smooth(26.,16.,h)*smooth(-43.,-31.,d)
    t=pad+.31*flank
    motion[:len(p)]=np.c_[-np.tanh(x*.099)*.531*pad,
                           .18*t+.169*groove-.61*pad*bell(h-2.,6.4),
                           (3.293+.56*np.tanh(x*.113))*t+.25*crest+1.31*groove+.662*bell(x-8.,5.8)*bell(h+8.,5.6)*bell(d+8.,5.8)]*support[:,None]*.001
    return motion


def cheek_field(p):
    """Cheek and mandibular arc in mm, from the hinge to the malar pads.
    Use compact bands with bilateral support. The two posterior corners
    may differ. Keep all other paired features symmetric.
    """
    a,h,d=p.T
    symmetry=np.tanh(a*.094)
    u=abs(a)
    reach=smooth(21.,40.,u)*smooth(94.,76.,u)
    reach*=smooth(-136.,-96.,d)*smooth(-.5,-18.,d)
    reach*=smooth(-19.,3.,h)*smooth(118.,82.,h)
    near=np.array([8.,17.,25.,33.,42.,51.,60.,69.,78.,87.,96.])
    medial=bell(h[:,None]-near,8.36)*bell(d[:,None]+26.,18.)
    crest=bell(h[:,None]-near,10.4)*bell(d[:,None]+53.,17.)
    angle=bell(h[:,None]-near[:7],9.86)*bell(d[:,None]+85.,21.4)
    jaw=bell(h[:,None]-near[:6],9.43)*bell(d[:,None]+111.,19.7)
    side=np.hstack((angle,jaw))
    lobes=np.hstack((medial,crest,side,.64*side*symmetry[:,None]))
    return lobes*(reach*symmetry)[:,None]


# Depth of the zygomatic arch behind the chin, then (height, width,
# support) for the lower cheek, malar pad and temple. All units are mm.
MALAR_ARCH = {
    'sophia': (-31., (46.5, 6., .40), (80., 8.5, .48)),
    'mara': (-42., (51.5, 9., 1.70), (77., 10., 2.24), (98.5, 7.5, -1.11)),
    'malik': (-35., (68.5, 13.5, 2.20), (93., 12.5, .73), (113.5, 10., 1.92)),
    'captain': (-44.5, (73., 10.5, 2.99), (94., 13.5, 2.04), (112.5, 7., 1.84)),
}


def support_arch(key, skin):
    """Round both cheeks laterally and forward, keeping the eyelid margins fixed."""
    x, depth, height = ((skin - skin[16958]) * [1., -1., 1.]).T
    crest, *pads = MALAR_ARCH[key]
    support = sum(gain * bell(height - center, width) for center, width, gain in pads)
    support *= smooth(crest - 27., crest, depth) * smooth(-4., -28., depth)
    support *= smooth(38., 59., abs(x)) * smooth(31., 47., height) * smooth(134., 116., height)
    canthus = height[[821, 3892]].mean()
    orbit = np.hypot(np.maximum(abs(x) - 45., 0.), np.hypot(height - canthus, depth + 17.))
    support *= smooth(11., 33., orbit)
    skin[:, 0] += .8 * np.sign(x) * support
    skin[:, 1] -= .6 * support


# Shared solution at two portrait lenses. Ear contacts are constrained.
MALAR={"sophia":[0.86483,-0.98818,0.17613,0.27489,-0.98818,0.84152,0.98818,0.82121,-0.98818,0.98818,-0.98818,-0.05885,-0.13408,0.563,0.07435,-0.71022,0.31334,0.28935,-0.98818,0.26747,0.98818,0.03683,-0.17488,0.01541,0.19857,0.23829,0.36329,0.24862,-0.01506,-0.04648,-0.44296,-0.45697,0.86114,0.98818,0.92834,-0.44451,-0.21717,0.28394,-0.02963,-0.59228,-0.30543,-0.06213,-0.17913,0.28434,0.58463,-0.34457,-0.98783,-0.60756],"mara":[0.28258,-0.01719,0.24483,0.73843,0.34691,-0.72781,0.45726,0.06973,-0.98234,0.19036,-0.06376,0.93167,0.30322,-0.89044,-0.57532,-0.16543,-0.10518,0.33907,-0.26713,-0.65707,0.34692,-0.0615,-0.06296,-0.63934,-0.79649,0.3406,0.13117,-0.80323,-0.36968,-0.19424,-0.61175,-0.28043,0.83355,0.81097,0.0472,0.0421,-0.10018,0.00456,0.78346,0.47815,-0.40737,-0.27031,0.03406,0.08205,0.024,-0.00254,-0.02427,-0.10963],"malik":[0.0578,-0.98818,0.16631,-0.88571,0.38543,0.98568,0.33892,-0.98766,-0.18755,-0.98536,0.0582,-0.0379,0.53827,0.98818,0.988,0.37038,0.17984,0.19879,-0.03772,0.65494,0.421,0.42622,0.98818,0.35476,-0.85331,0.03902,-0.0392,-0.98818,-0.58058,0.22024,0.26669,-0.10778,0.24124,0.32449,-0.55536,0.90971,0.46138,-0.48841,-0.16465,0.22924,0.09905,0.19633,0.75757,0.46183,-0.64755,-0.76578,-0.0781,0.36015],"captain":[-0.05482,0.12842,0.51861,-0.1422,0.00623,0.78855,-0.021,0.15285,-0.30651,-0.21003,0.82059,-0.00258,0.12416,0.10111,-0.29311,-0.26913,0.20541,0.03886,-0.81515,-0.98787,0.33216,0.98818,0.00453,-0.09797,-0.38596,-0.52762,0.04279,0.43682,0.17402,0.01012,-0.0214,-0.11806,-0.10265,0.22277,0.30827,-0.0017,0.03207,0.08316,-0.00389,-0.24797,-0.23871,-0.08986,0.00078,0.02622,0.09356,0.10825,-0.04928,-0.11133]}
def refine(key,skin,mesh):
    from tissues import clusters
    p=skin[:24049]*1000.
    if key=="sophia":
        chin_pad(p)
    ear=clusters(mesh) @ np.array(['_Ear' in tag for tag in mesh['bones']],float)
    frame=skin[:24049,[0,2,1]]*[1000.,1000.,-1000.]
    coeff=MALAR[key]
    damping={"sophia":.978,"mara":.891,"malik":.791,"captain":.56}[key]
    p[:,0]+=damping*smooth(.28,.023,ear[:24049])*(cheek_field(frame-frame[16958])@coeff)
    if key in MALAR_ARCH:
        support_arch(key, p)
    if key == "captain":
        taper_ramus(p, ear[:len(p)])
    if key == "sophia":
        chin_flanks(p)
        round_menton(p)
    skin[:24049]=p*.001
