"""Ease the garment in millimetres at the standing collar and shoulder crown."""
import numpy as np
from cast_fit import fade, gather, STRAPS

def contour(key,label,points,neck):
    p=(points-[0.,0.,neck])*1.e3
    x,y,h=p.T.copy()
    a=np.abs(x)
    side=np.sign(x)
    shift=np.zeros_like(p)
    if key in ('captain','malik') and label=='Collar to shoulder':
        # Let the first three rows underlap the jacket. Binding the two
        # edges identically would compromise how this stand compresses.
        row=p.reshape(-1,11,3)
        along=row[:,0]-row[:,3]
        along/=np.maximum(np.linalg.norm(along,axis=1,keepdims=True),.0001)
        hem=shift.reshape(-1,11,3)
        hem[:,:3]+=along[:,None,:]*np.array([2.31,1.01,.31])[None,:,None]
    if key=='captain':
        if label in ('Shoulder board','Bars of rank','Brushed rank faces','Rank bevel'):
            heel=fade(a,110.,198.)
            front=fade(y,-15.,-48.)
            travel=13.85+1.75*side+3.5*heel
            shift[:,0]+=side*(1.35+4.53*front-1.17*heel)
            shift[:,1]+=travel
            shift[:,2]+=travel*(.76-.29*fade(y,-49.,-23.))+1.86+.96*side-(2.48-.94*side)*heel
            shift[:,2]+=2.51*heel-3.84*front*(1.-heel)
            if label!='Shoulder board':
                shift[:,2]-=.38
        # Retain the stiff break over the breast and let the collar
        # edge run slightly further down under the wearer's left jaw.
        tip=fade(y,-31.,-75.)*fade(h,-21.,14.)*fade(a,101.,56.)
        shift[:,0]+=tip*(.76+1.14*side)
        shift[:,2]-=tip*(2.67+1.44*side)
    if key=='sophia':
        if label=='Felled shoulder seams':
            settle=fade(a,146.,171.)*fade(a,203.,182.)*gather(y-18.,25.)*fade(h,-55.,-24.)
            shift[:,0]-=side*.54*settle
            shift[:,2]-=.91*settle
        if label in ('Rolled denim leaves','Collar topstitch','Collar roll','Soft undercollar'):
            leaf=fade(y,18.,-51.)*fade(a,88.,52.)
            shift[:,0]+=side*(3.9-1.7*side)*leaf
            shift[:,1]+=(4.28-2.36*side)*leaf
            shift[:,2]-=2.8*gather(a-81.,9.)*fade(y,16.,-47.)
            # Draw the neckward edge of the leaf into a soft reverse
            # curve where it turns past the t-shirt binding.
            shift[:,0]-=side*3.23*gather(y+7.,17.)*fade(a,81.,52.)
            shift[:,2]-=fade(y,-37.,4.)*fade(a,52.,97.)*(2.5+2.6*side)
            shift[:,2]-=fade(y,-18.,39.)*fade(h,-21.,16.)*(6.52-1.24*side)
            shift[:,0]+=2.54*side*fade(y,-6.,30.)*fade(h,-20.,21.)
        if label in ('Washed cotton crew neck','Ribbed neckband'):
            shift[:,0]+=2.62*fade(h,-61.,-15.)
            shift[:,2]-=1.12*fade(h,-46.,-14.)
            if label=='Ribbed neckband':
                # A rolled rib at the tee opening catches the light above the knit.
                shift[:,1]-=fade(a,58.,23.)*2.55
                shift[:,2]-=fade(h,-13.,-29.)*1.89
            # Turn the binding inward under the neck.
            shift[:,0]-=side*2.5*fade(h,-53.,-8.)*fade(a,10.,39.)
            shift[:,2]-=3.8*fade(x,14.,55.)*fade(h,-55.,-21.)
            if label=='Washed cotton crew neck':
                shift[:,0]-=5.83*fade(x,-30.,-46.)*fade(h,-53.,-27.)*fade(h,-8.,-22.)
        if label in ('Turned back placket','Lapel topstitch'):
            shift[:,0]+=side*(1.54-1.73*side)*fade(h,-69.,-21.)
    if key in ('malik','mara') and label in STRAPS and label!='Harness bridge':
        # The chest straps tighten toward one another as the shoulders drop.
        # Move each buckle and both of its webbing loops as a single unit.
        taper=fade(h,-188.,-91.)
        inward=(5.1+1.1*side) if key=='malik' else (8.6+1.72*side)
        pull=inward*fade(y,-15.,-93.)*taper
        shift[:,0]-=side*pull
        shift[:,1]-=.34*pull
        shift[:,2]+=.185*pull
        if key=='malik' and label=='Fold over strap':
            shift[:,2]-=.57*fade(y,-43.,-7.)*fade(y,37.,11.)
    if key=='malik':
        if label=='Collar to shoulder':
            lap=gather(a-57.,11.)*gather(h+31.,10.)*fade(y,-41.,-69.)
            shift[:,0]+=side*.78*lap
            shift[:,1]-=.37*lap
        stand=fade(y,-29.,-69.)*fade(a,89.,40.)*fade(a,7.,31.)
        shift[:,0]+=side*stand*(fade(h,-8.,19.)*(4.03+1.24*side)-1.55*fade(h,6.,-20.)*fade(h,-64.,-26.))
        shift[:,2]-=(2.21+.79*side)*fade(h,-1.,26.)*fade(a,112.,71.)
    if key=='mara' and label in ('Flexible neck seal','Pressure gasket','Graphite pressure lip','Gasket sleeves','Gasket flange'):
        shift[:,2]-=fade(y,-8.,-72.)*fade(a,77.,34.)*2.66
    return points+shift*.001


DRAPE = 'Fabric • At ease'

def drape(member,enabled):
    """Create an additive standing correction without moving the garment bind surface."""
    neck=member.rig.data.bones['neck_01'].head_local.z
    for obj in member.wardrobe:
        keys=obj.data.shape_keys
        shape=keys.key_blocks.get(DRAPE) if keys else None
        if not shape and enabled:
            title=obj.name.split(' · ')[-1].split('.')[0]
            attr=obj.data.vertices
            points=np.empty(len(attr)*3,'f4')
            attr.foreach_get('co',points)
            p=contour(member.key,title,points.reshape(-1,3),neck)
            fitted=p.astype('f4').ravel()
            if np.array_equal(points,fitted):
                continue
            if not keys:
                obj.shape_key_add(name='Basis')
            shape=obj.shape_key_add(name=DRAPE,from_mix=False)
            shape.data.foreach_set('co',fitted)
        if shape:
            shape.value=float(enabled)
