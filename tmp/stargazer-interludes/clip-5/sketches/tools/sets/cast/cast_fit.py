"""Ease the portrait uniforms in bind space, preserving every contact and skinning index."""
import numpy as np


def fade(value,start,end):
    fraction=np.clip((value-start)/(end-start),0.,1.)
    return fraction*fraction*(3.-2.*fraction)


def gather(distance,width):
    return np.exp(-(distance/width)**2)


def dress_uniform(label,cloth,p):
    """Tuck the stand under the facing, press the shoulder and flatten the rank board."""
    x,y,h=p.T.copy()
    a=np.abs(x)
    side=np.sign(x)
    # Slope from the neck toward the shoulder joint. Fade out before the
    # upper arm takes over so that lifting a hand cannot pull the collar.
    shoulder=fade(a,74,137)*fade(a,248,198)*fade(h,-93,-9)*fade(y,128,50)
    p[:,2]-=shoulder*(2.77+1.43*side+2.06*fade(y,33,-31))
    if label=='Panel seams':
        seat=fade(a,87.,127.)*fade(h,-137.,-30.)
        p[:,2]-=1.78*seat
        p[:,1]+=2.12*seat*fade(y,12.,-45.)
    if label in ('Shoulder board','Bars of rank','Brushed rank faces','Rank bevel'):
        # Pull the free corner in toward the neck. The trailing lip still
        # rests against the wool. All six bars follow the same curved board.
        front=fade(y,-14,-53)
        heel=fade(a,111,202)
        p[:,0]-=side*(.82+front*(7.3+1.49*heel))
        p[:,1]-=2.6+(y+35.)*.14
        p[:,2]+=front*(6.73-5.21*heel)-2.05*heel-1.64*side-1.42
    if label=='Bound buttonhole facing' and cloth=='Night':
        # Return the outside row under the stand to cover the daylight
        # between the rolled lip and the front edge of the wool.
        seam=p.reshape(-1,5,3)
        seam[:,0,0]+=np.sign(seam[:,0,0])*2.23
        seam[:,4,0]+=np.sign(seam[:,4,0])*2.86
    if label=='Collar braid' and cloth=='Brass':
        # The last strip follows the upper edge. Widen its two upstands
        # without thickening the finer welt that borders the jacket.
        # cast_collar.rank sews a 127-point arc, excluding 7 points
        # per end. The upstands add 19 rows each. edge_band uses 6 rails.
        rows=127-2*7+2*19
        strip=p[-rows*6:].reshape(rows,6,3)
        across=strip[:,0]-strip[:,5]
        w=fade(np.abs(strip[:,2,0]),47.,30.)
        strip+=w[:,None,None]*across[:,None]*np.array([.148,.148,.122,-.122,-.148,-.148])[None,:,None]
    # A slightly raised corner gives both front tips the right break.
    throat=fade(a,57.,23.)*fade(y,-42.,-73.)*fade(h,-81.,-23.)
    p[:,0]+=throat*(1.78+.58*side)
    p[:,2]-=3.5*fade(y,-45.,14.)*fade(h,0.,60.)*fade(a,122.,85.)
    return p


def overshirt(label,cloth,p):
    """Roll the collar and turn the loose placket back over the denim."""
    x,y,h=p.T.copy()
    a=np.abs(x)
    side=np.sign(x)
    if label in ('Washed cotton crew neck','Ribbed neckband'):
        shoulder=fade(h,-60.,-19.)
        p[:,2]-=shoulder*(1.51+.41*side)
        p[:,1]-=shoulder*(1.04+1.39*fade(a,42.,.0))
        if label=='Ribbed neckband':
            p[:,1]-=.45*fade(h,-16.,-25.)
        else:
            tuck=fade(a,34.,57.)*fade(h,-10.,-22.)*fade(h,-63.,-39.)
            p[:,0]-=side*tuck*9.1
            p[:,1]+=tuck*3.72
    elif label in ('Rolled denim leaves','Collar topstitch','Collar roll','Soft undercollar'):
        spread=fade(a,51.,99.)
        shoulder=fade(y,-48.,24.)
        tip=fade(y,-27.,-63.)
        p[:,2]+=shoulder*(6.84-5.1*spread)
        p[:,2]+=tip*(1.21+4.22*spread+.31*side+2.25*gather(a-73.,12.))
        p[:,1]+=tip*(2.0+4.2*spread)
        p[:,2]-=tip*(2.73-2.68*spread)
        if label=='Soft undercollar':
            p[:,1]+=fade(h,-22.,-48.)*tip*10.1
        p[:,0]+=tip*(1.7-1.8*side)+shoulder*side*1.28
        p[:,0]-=side*3.2*gather(y+20.,28.)*spread
        # Gentle set in the washed cloth, extending through the rim.
        p[:,1]-=1.17*gather(a+(.47*y)-56.,7.7)*fade(a,50.,69.)
    elif label in ('Turned back placket','Lapel topstitch'):
        # Taper monotonically across the notch to keep the turn of the
        # lapel and both lines of stitch clear of one another.
        notch=fade(h,-67.,-27.)
        width=fade(a,32.,69.)
        p[:,0]-=side*notch*(11.6*width+1.23)
        p[:,0]+=1.31*fade(h,-93.,-24.)
        p[:,2]+=notch*(1.26+width*(6.55+1.01*side))
        p[:,1]-=notch*width*4.35
        if cloth=='Shipboard twill':
            # Roll the return under the folded leaf. The tip of the
            # return used to show as a rectangular flap beside the V.
            fold=p.reshape(-1,4,3)
            turned=fade(fold[:,0,2],-113.,-47.)
            fold[:,3,0]-=turned*np.sign(fold[:,3,0])*7.2
            fold[:,3,1]+=turned*8.
            fold[:,3,2]-=turned*5.
            fold[:,2,2]=fold[:,1,2]
    elif label in ('Jacket','Felled shoulder seams'):
        # The felled yoke sits over the crown of the clavicle. Carry
        # the inset groove and its tiny thread loops around together.
        yoke=fade(a,61.,106.)*fade(a,188.,144.)
        yoke*=fade(h,-81.,-31.)*fade(y,47.,-4.)*fade(y,-68.,-35.)
        radius=np.hypot(y-22.,h+53.)+yoke*2.03
        angle=np.arctan2(y-22.,h+53.)+yoke*.415
        p[:,1]=22.+radius*np.sin(angle)
        p[:,2]=-53.+radius*np.cos(angle)
        support=fade(a,61.,98.)*fade(a,176.,141.)*fade(h,-69.,-22.)
        p[:,2]+=2.85*support*fade(y,69.,14.)*fade(y,-45.,-16.)
        facing=fade(a,12.,39.)*fade(a,91.,53.)*fade(y,-30.,-50.)*fade(h,-81.,-43.)
        p[:,0]-=17.7*side*facing
        p[:,1]-=5.8*facing
    return p


STRAPS=('Shoulder webbing','Harness lining','Shoulder welt','Harness tape','Harness stitches',
        'Latch frame','Clasp webbing','Pilot quick release','Clamping rollers',
        'Fold over strap','Strap guides','Harness bridge')


def harness(label,p,pilot):
    """Curve the straps over the shoulder and keep the fittings on the webbing."""
    x,y,h=p.T.copy()
    a=np.abs(x)
    side=np.sign(x)
    top=fade(h,-174.,-63.)
    if label=='Harness bridge':
        p[:,2]-=top*13.5
        return
    # Set the shoulder strap a little further out on the clavicle than
    # at the buckle. Tighten the webbing and buckle by the same fraction.
    above=fade(y,-96.,-7.)
    center=123. if pilot else 119.
    offset=above*(7.21 if pilot else 4.87)
    width=.142 if pilot else .129
    dx=offset-width*(a-center)
    p[:,0]+=side*top*dx
    p[:,2]-=top*dx*(.203+.178*above)
    p[:,1]-=top*dx*.112
    if pilot and label not in ('Fold over strap','Strap guides'):
        p[:,2]-=top*fade(y,-18.,21.)*fade(y,116.,51.)*3.85
    if label in ('Fold over strap','Strap guides'):
        # Pull the keeper round to the front of the shoulder and compress
        # its turned edge against the loaded strap.
        front=fade(y,54.,28.)*fade(y,-61.,17.)
        pull=(26.4 if pilot else 23.7)*front*top
        p[:,1]-=pull
        slope=.36 if pilot else .243
        p[:,2]-=pull*(slope+.29*fade(y,16.,-27.))
        if not pilot:
            p[:,2]-=top*front*fade(a,128.,96.)*3.57
    if label in ('Latch frame','Clasp webbing','Pilot quick release','Clamping rollers'):
        p[:,1]-=top*(1.12 if pilot else 1.35)
        p[:,2]+=top*(.44 if pilot else -2.53)
        if pilot:
            p[:,0]-=side*top*2.12
    if pilot and label=='Strap guides':
        # Bury the retaining plate under the coloured shoulder strap.
        p[:,2]-=top*8.93
        p[:,1]+=top*1.87


def pressure_suit(label,cloth,p,pilot):
    x,y,h=p.T.copy()
    a=np.abs(x)
    side=np.sign(x)
    if label in STRAPS:
        harness(label,p,pilot)
    if pilot:
        # The inner lip of the foam seal sits outside the ribbed undershirt.
        # Let the standing collar follow the throat as the fastener opens.
        stand=fade(a,89.,37.)*fade(a,7.,25.)*fade(y,-32.,-64.)*fade(h,-72.,-21.)
        p[:,0]+=side*stand*(3.13-4.01*fade(h,-18.,22.))
        p[:,2]-=3.54*fade(h,8.,58.)*fade(a,115.,78.)
        if label=='Seal attachments':
            # The retainers follow the sloping surface of the upholstered
            # tab. Tilt backing, face and rivets about the same cross-pin.
            mirror=np.stack((side,np.ones_like(side),np.ones_like(side)),1)
            seat=mirror*[59.69,-80.76,4.49]
            axis=mirror*[.81158,.49750,.30631]*side[:,None]
            angle=-.447
            delta=p-seat
            along=axis*(axis*delta).sum(1,keepdims=True)
            p[:]=seat+along+np.cos(angle)*(delta-along)+np.sin(angle)*np.cross(axis,delta)
            p+=mirror*[.48,-1.04,.57]
        if label=='Ivory neck patches' and cloth=='Linen':
            # Set the small underlap into the facing at the zipper.
            # Each of the two keepers ends with five three-point folds.
            for rows in p.reshape(2,-1,3):
                hem=rows[-15:].reshape(5,3,3)
                width=np.linspace(0.,1.,5)
                hem[:,1:,0]-=np.sign(hem[:,1:,0])*(.63+3.23*width[:,None])*np.array([.46,1.])
                hem[:,1:,1]-=np.array([3.88,8.36])
                hem[:,2,2]-=1.09
        if label=='Collar to shoulder':
            # Flatten the turn where the collar bridges the shoulder seam.
            half=fade(y,-39.,-74.)*fade(a,16.,35.)
            crease=np.tile(np.sin(np.linspace(0.,np.pi,11)),len(p)//11)
            p[:,1]+=half*crease*1.33
        if label in ('Ivory breast panel','Flight panel shaping'):
            p[:,2]+=fade(h,-108.,-43.)*fade(h,-17.,-40.)*(3.95+2.43*gather(a-83.,17.))
            p[:,2]+=fade(h,-94.,-41.)*fade(h,-18.,-39.)*gather(a-67.,25.)*5.12
            tuck=fade(a,58.,89.)*fade(h,-83.,-34.)*8.74
            p[:,2]-=tuck
            p[:,1]-=.49*tuck
        if label in ('Zip teeth','Zip tape'):
            tip=fade(h,-59.,-21.)
            p[:,0]+=side*tip*1.64
            p[:,2]+=tip*4.23
        if label=='Flight shoulders':
            # Seat the front corner of the return entirely under its
            # 26-row shoulder facing, flush with the welt.
            for patch in p.reshape(2,-1,3):
                turned=patch[-26*3:].reshape(26,3,3)
                take=fade(np.arange(26),6.,0.)[:,None,None]
                turned[:,1:]+=.82*take*(turned[:,:1]-turned[:,1:])
    else:
        # The gasket is higher at the nape and dipped at the throat.
        rear=fade(y,-58.,16.)
        p[:,2]-=fade(h,-4.,44.)*fade(a,122.,83.)*(1.32+2.21*rear)
        p[:,0]-=np.tanh(x/22.)*fade(h,-22.,26.)*fade(a,109.,66.)*1.67
        if label in ('Shoulder gussets','Gusset shaping'):
            line=h+.42*a
            fan=gather(line+11.,5.)+.87*gather(line+25.,7.)
            p[:,1]-=fade(a,9.,45.)*fade(a,98.,75.)*fan*1.23
    return p


def contour(key,label,cloth,points,neck):
    # Work in millimetres relative to neck_01 in the neutral bind pose.
    p=(points-np.array([0.,0.,neck]))*1000.
    if p[:,2].max()<-174.:
        return points
    start=p.copy()
    if key=='captain':
        dress_uniform(label,cloth,p)
    elif key=='sophia':
        overshirt(label,cloth,p)
    elif key in ('mara','malik'):
        pressure_suit(label,cloth,p,key=='malik')
    return points+(p-start)*.001


def refit(obj,key,label,rig):
    """Move rest cloth and its shape keys together, keeping the sewn travel unchanged."""
    mesh=obj.data
    neck=rig.data.bones['neck_01'].head_local.z
    points=np.empty(len(mesh.vertices)*3,dtype='f4')
    mesh.vertices.foreach_get('co',points)
    fitted=contour(key,label,obj.active_material['crew_slot'],points.reshape(-1,3),neck)
    shifted=np.ascontiguousarray(fitted,dtype='f4').ravel()
    if np.array_equal(points,shifted):
        return
    if not np.isfinite(shifted).all():
        raise ValueError('Invalid fit on '+obj.name)
    if mesh.shape_keys:
        delta=shifted-points
        for shape in mesh.shape_keys.key_blocks:
            value=np.empty_like(points)
            shape.data.foreach_get('co',value)
            shape.data.foreach_set('co',value+delta)
    mesh.vertices.foreach_set('co',shifted)
    mesh.attributes['Cut'].data.foreach_set('vector',shifted)
    mesh.update()
