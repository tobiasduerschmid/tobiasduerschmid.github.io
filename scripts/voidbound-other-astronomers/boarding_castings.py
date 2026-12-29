"""Blender geometry for the starboard approach. Metres, bow up the X axis.

The flight hull, coil centres and chamber come from boarding-reference.mjs.
The crew reach the hangar through a short angled throat. Only that throat
opens to space. The much wider chamber stays behind the ship's armour.
"""
from math import cos, sin, tau
from mathutils import Vector

# Material slots in wanderer-mesh.mjs. Fractional finishes are ceramic shades.
IRON, SILVER, BRASS, GLASS, LAMP, BLUE, COPPER = 1, 2, 3, 5, 6, 7, 9
ARMOUR, RECESS, STEEL, RUBBER, WEATHERED, AMBER = 14, 15, 16, 17, 18, 19
SLATE, PEARL, SMOKE = 22.28, 22.62, 22.11


class Casting:
    """One editable part. Write real bevels around the exposed faces."""

    def __init__(self):
        self.points = []
        self.faces = []
        self.coats = []
        self.index = {}

    def vertex(self, p):
        key = tuple(p)
        if key not in self.index:
            self.index[key] = len(self.points)
            self.points.append(key)
        return self.index[key]

    def face(self, kind, *polygon):
        self.faces.append(tuple(self.vertex(p) for p in polygon))
        self.coats.append(kind)

    def strip(self, a, b, kind):
        for i in range(len(a)):
            self.face(kind, a[i-1], a[i], b[i], b[i-1])

    def cap(self, rim, kind):
        # Opposing short bevels on the end of a box leave a broad middle.
        if len(rim) == 8:
            for a, b, c, d in [(0, 1, 4, 5), (1, 2, 3, 4), (5, 6, 7, 0)]:
                self.face(kind, rim[a], rim[b], rim[c], rim[d])
        else:
            self.face(kind, *rim)

    def panel(self, kind, x, y, z, width, height, deep, bevel=.07, rake=0, cut=0, edge=STEEL):
        """Clipped rectangular blank with a milled lip. Z is the front face."""
        taper = min(.19 * height, .19 * width, deep * .72, bevel)
        turn = min(.38 * width, .38 * height, cut)

        def loop(h, inset):
            w, d = .5*width-inset, .5*height-inset
            ends = contour(w, d, turn, turn) if cut else [(-w,-d), (w,-d), (w,d), (-w,d)]
            return [(x+u+rake*v/height, y+v, h) for u, v in ends]

        start = loop(z-deep, 0)
        self.cap(start[::-1], IRON)
        rim = loop(z-taper, 0)
        self.strip(start, rim, kind if kind in (BRASS, RUBBER, IRON, RECESS) else IRON)
        front = loop(z, taper)
        if taper:
            self.strip(rim, front, edge)
        self.cap(front, kind)

    def rod(self, kind, start, stop, radius, sides=8, cap=None):
        """Shaft with end caps, optionally in a second finish."""
        a, b = Vector(start), Vector(stop)
        axis = (b-a).normalized()
        tangent = axis.cross(Vector((0, 1, 0) if abs(axis.y) < .9 else (0, 0, 1))).normalized()
        up = axis.cross(tangent)
        for i in range(sides):
            p, q = [radius*(cos(t)*tangent+sin(t)*up) for t in (i*tau/sides, (i+1)*tau/sides)]
            self.face(kind, a+p, a+q, b+q, b+p)
            self.face(cap or kind, a, a+q, a+p)
            self.face(cap or kind, b, b+p, b+q)

    def finish(self, install, name, fine=False):
        install(name, self.points, self.faces, self.coats, fine)


def contour(w, h, dx, dy):
    """Eight corresponding stations, starting along the sill."""
    return [(-w+dx, -h), (w-dx, -h), (w, -h+dy), (w, h-dy),
            (w-dx, h), (-w+dx, h), (-w, h-dy), (-w, -h+dy)]


def entry(install, door, frame):
    aft, fore = door['along']
    low, high = door['high']
    x, y, z = (aft+fore)/2, (low+high)/2, door['face']
    w, h = (fore-aft)/2, (high-low)/2

    def ring(step=0, depth=0):
        # At azimuth 142° the centre of the lane moves 1.28 m forward
        # per metre inboard. Widen the inner sill for the pilot's turn.
        shift = max(0, depth)
        return [(x+u+1.24*shift, y+v-.127*shift, z-depth)
                for u, v in contour(w+step, h+step, 4.15+.32*step, 3.35+.26*step)]

    casing = Casting()
    # A scarf joint in the old, tapering flank. The four corners of the
    # aperture land on different strakes. Sink the ends into those plates
    # instead of wrapping the broad hall in an outboard rectangular box.
    start, end = frame['along']
    floor, ceiling = frame['high']
    rake, descent = frame['rake'], frame['descent']
    def jamb(v,d):
        return (end+3.5+rake*(z-d),v,d)
    outside = [(start-2,floor-3-descent*(z-79),79),jamb(floor-3-descent*(z-70),70),
               jamb(floor+1-descent*(z-76),76),jamb(ceiling-1,87),
               jamb(ceiling+4,86),(start-2,ceiling+4,87),
               (start-7,ceiling-1,89),(start-7,floor+2-descent*(z-86),86)]
    inset = [(u+(rake*(d-53) if u>x else 0),v-(descent*(d-53) if v<y else 0),53)
             for u,v,d in outside]
    casing.strip(outside, inset, IRON)
    casing.strip(outside, ring(4.8,1.8), IRON)
    # The bright edge belongs to the roller, with a dark gasket either side.
    last = ring(4.8,1.8)
    for step, depth, kind in [(4.1,.74,IRON),(3.2,.32,SMOKE),(2.8,-.13,STEEL),
                              (2.0,-.13,RECESS),(1.83,-.52,BRASS),(1.50,-.53,BRASS),
                              (1.38,-.07,STEEL),(.64,-.07,IRON),(.46,-.31,SILVER),
                              (.24,-.31,STEEL),(0,0,RUBBER)]:
        current = ring(step,depth)
        casing.strip(last,current,kind)
        last = current
    for step, depth, kind in [(.12,.72,RUBBER),(.12,1.15,STEEL),(.62,1.64,IRON),
                              (.62,4.9,SLATE),(.35,5.15,BRASS),(.35,5.58,IRON),
                              (1.27,6.1,WEATHERED),(1.27,9.4,STEEL),(2,10.1,IRON),
                              (3.6,10.4,RECESS)]:
        current = ring(step,depth)
        casing.strip(last,current,kind)
        last = current
    # The last bend meets the gallery just inside its original lintel.
    # A closed lining hides the sliced edge of the hull from either side.
    far = [(637+u, v+.7, 58.8) for u,v in contour(27,14.6,5,3.8)]
    for a,b,kind in [(0,.35,SMOKE),(.35,.41,IRON),(.41,.77,WEATHERED),
                     (.77,.83,IRON),(.83,1,SMOKE)]:
        def station(t):
            return [Vector(p).lerp(Vector(q),t) for p,q in zip(last,far)]
        casing.strip(station(a),station(b),kind)
    casing.finish(install,'01  Pressure seal and angled entrance')

    rails = Casting()
    # Segmented door tracks disappear under the cheeks. A strip of small
    # amber lamps delineates the inner lip when the berth is in shadow.
    for side in (-1, 1):
        for i in range(9):
            at = x + (i-4)*3.15
            rails.panel(IRON,at,y+side*(h+1.00),z+.16,2.96,.53,.34)
            rails.panel(LAMP if i%3==0 else AMBER,at,y+side*(h+.97),z+.195,1.54,.162,.08,.018)
        for j in range(3):
            at = x+side*(w+1.1)
            rails.panel(BLUE if j==1 else LAMP,at,y+.41*h*(j-1),z+.12,.205,1.53,.19,.025)
        for d in (1.26, 3.44, 6.58, 8.66):
            # The inside rails follow the rake of the approach.
            span = 25 if d < 5 else 27
            row = x + 1.24*d
            at = y - .127*d + side*(h+.17+.80*(d>6))
            rails.panel(IRON,row,at,z-d+.26,span,.38,.68)
            for k in (-2,-1,0,1,2):
                rails.panel(LAMP if k%2 else AMBER,row+k*4.91,at-side*.175,z-d+.3,3.82,.147,.48,.025)
    rails.finish(install,'02  Threshold lights and landing guides')

    gear = Casting()
    for side in (-1,1):
        for i in range(16):
            at = x+(i-7.5)*1.84
            height = y+side*(h+2.43)
            gear.panel(IRON,at,height,z+.02,1.48,.54,.42)
            gear.panel(STEEL,at,height,z+.16,.97,.40,.24)
            gear.rod(BRASS,(at-.3,height,z+.23),(at+.3,height,z+.23),.106,8,SILVER)
        for i in range(4):
            height = y+(i-1.5)*1.8
            at = x+side*(w+2.5)
            gear.panel(STEEL,at,height,z+.17,.69,1.43,.52)
            gear.rod(IRON,(at,height-.45,z+.16),(at,height+.45,z+.16),.21,10,BRASS)
        for c in (-1,1):
            # Individual keepers tie the moving seals into the sill.
            for i in range(4):
                at = x+c*(w-3.42+i*1.04)
                height = y+side*(h+3.6-i*.85)
                gear.panel(IRON,at,height,z+.24,.64,.91,.86,.055,.58*-side*c)
                gear.rod(SILVER,(at,height,z+.23),(at,height,z+.38),.135,6)
    gear.finish(install,'03  Rollers, latch dogs and keepers',True)


def bulkhead(install, door):
    """Low access panels and a buried drive on either side of the seal."""
    x = sum(door['along'])/2
    y = sum(door['high'])/2
    z = door['face']
    apron, drives, seams = Casting(), Casting(), Casting()
    for side in (-1, 1):
        def at(u):
            return x+side*u

        # The tracks die into the service band of the original hull.
        for i,(a,b,front) in enumerate(((21.25,26.46,96.04),(26.62,34.5,94.64),
                                         (34.75,42.96,92.82))):
            u = at((a+b)/2)
            rise = 1.34*side
            span = b-a
            for j,(bottom,top) in enumerate(((-9+i,-2.45),(-.63,5.14),(5.32,10.8-i*.6))):
                centre = y+(bottom+top)*.5
                shade = (SMOKE,IRON,RECESS,IRON,SMOKE)[(i*2+j)%5]
                apron.panel(shade,u,centre,front,span,top-bottom,8,.26,rise,.66)
                if j == 1:
                    seams.panel(RECESS,u,centre,front+.12,span*.76,3.27,.39,.15,.55,.47)
                    for k in range(7):
                        seams.panel(STEEL,u,centre-1.19+k*.39,front+.25,span*.68,.15,.38,.06)
                else:
                    seams.panel(IRON,u,centre,front+.09,span*.75,2.81,.36,.09,.36,.39)
                    seams.panel(SMOKE,u,centre,front+.18,span*.70,2.53,.19,.06,.36,.36)
                    for v in (-1,1):
                        seams.panel(STEEL,u+v*span*.24,centre,front+.28,.19,.98,.23)
                    seams.panel(AMBER,u,centre-.83,front+.22,1.27,.17,.071,.02)
            for v in (-1.95,-1.18):
                drives.rod(BRASS if v<-1.7 else STEEL, (at(a-.24),y+v,front-.12),
                           (at(b+.45),y+v,front-.12),.274,8)
                for end in (a+.64,b-.62):
                    seams.rod(IRON,(at(end-.24),y+v,front-.12),(at(end+.24),y+v,front-.12),.396,8)
        # Abbreviated side rails and chamfered shoulders follow the cut.
        for i in range(3):
            length = 7.47
            u = at(3.89+i*7.78)
            f = z-2.28-i*.82
            for v in (-1,1):
                height = y+v*(12.72+i*.15)
                apron.panel(IRON,u,height,f,length,2.23,7.8,.28,.47*side,.57)
                apron.panel(SMOKE,u,height,f+.13,length-.38,1.54,.59,.19,.27*side,.29)
                for k in range(3):
                    a = u+(k-1)*2.46
                    seams.panel(IRON,a,height,f+.28,2.31,.83,.47)
                    seams.panel(AMBER if (i+k)%3 else STEEL,a,height,f+.36,1.48,.195,.17)
        # Swage the three supply pipes into the flanking service rails.
        trunk = 552 if side < 0 else 642
        reach = abs(x-trunk)
        for k,kind in enumerate((IRON,STEEL,COPPER)):
            h = y+16.58+.77*k
            v = 24.45-1.11+.96*k
            path = [(x,h,96.44),(at(23),h,96.44),
                    (at(29),v,94.21),(trunk,v,94.21)]
            for p,q in zip(path,path[1:]):
                drives.rod(kind,p,q,.294)
            for u in (5,14,22,31,reach-3):
                d = 96.44 if u<=23 else 94.21
                y_at = h if u<=23 else v
                seams.rod(STEEL,(at(u-.28),y_at,d),(at(u+.28),y_at,d),.427,8)
                seams.rod(BRASS,(at(u-.085),y_at,d),(at(u+.085),y_at,d),.456,8)
        for u in (14,22,reach-3):
            y_at,d = (y+17.35,96.44) if u<=23 else (24.33,94.21)
            apron.panel(IRON,at(u),y_at,d-.27,.79,3.97,10.1,.12,.47)
            seams.panel(STEEL,at(u),y_at,d+.48,.39,3.65,.98,.059,.46)
    # The forward carriage lies against the angled jamb. Cut its back
    # and the ends of the drive train parallel to the incoming shuttles.
    for casting in (apron,drives,seams):
        casting.points = [(max(u,x+20.4+1.29*(z-d)) if u>x+18 and abs(v-y)<10.5 else u,v,d)
                          for u,v,d in casting.points]
    apron.finish(install,'04  Recessed carriages and armoured saddles')
    drives.finish(install,'05  Telescoping carriage and bronze feeds')
    seams.finish(install,'06  Inspection covers, louvres and collars',True)


def struts(install, mounts):
    """Flank attachment for the open coils, with socketed braces and pistons."""
    seat, links = Casting(), Casting()
    for x,y,z in mounts:
        seat.panel(IRON,x,y+.41,z-.43,24.8,5.62,17.32,.56,0,1.79)
        seat.panel(ARMOUR,x,y+.95,z+.12,22.32,3.31,1.62,.37,0,1.26)
        seat.panel(RECESS,x,y+1.19,z+.36,19.71,1.71,.42,.16,0,.36)
        for side in (-1,1):
            # The two rams are held by a pin at each end. Nothing hangs
            # ahead of the door or outside the original coil envelope.
            foot = Vector((x+side*29,y-11,z-23))
            pin = Vector((x+side*7,y-.86,z-5.7))
            seat.panel(IRON,foot.x,foot.y,foot.z+3.7,9.4,9.9,13.7,.64,side*2,1.92)
            seat.panel(ARMOUR,foot.x,foot.y,foot.z+4.19,8.41,7.65,1.56,.51,side*2,1.42)
            for pos in (pin, foot):
                seat.rod(IRON,pos-Vector((0,0,4)),pos+Vector((0,0,4.6)),3.41,12,STEEL)
                seat.rod(BRASS,pos+Vector((0,0,4.4)),pos+Vector((0,0,4.96)),2.48,12,IRON)
                links.rod(SILVER,pos+Vector((0,0,4.77)),pos+Vector((0,0,5.16)),1.81,12,STEEL)
                links.rod(RUBBER,pos+Vector((0,0,5.11)),pos+Vector((0,0,5.24)),.97,8)
                for i in range(10):
                    d = Vector((2.95*cos(i*tau/10),2.95*sin(i*tau/10),4.61))
                    links.rod(SILVER,pos+d,pos+d+Vector((0,0,.19)),.189,6)
            seat.rod(IRON,foot,pin,1.74,10)
            seat.rod(STEEL,foot.lerp(pin,.13),foot.lerp(pin,.68),2.09,10)
            seat.rod(SILVER,foot.lerp(pin,.65),pin,1.76,10)
            for u in (.21,.26,.54,.64):
                links.rod(BRASS if u in (.26,.64) else IRON,foot.lerp(pin,u),foot.lerp(pin,u+.027),2.27,10)
            for k in range(3):
                b = Vector((0,2.1+1.1*k,-.1))
                low = foot+Vector((2*side,1.2*k,-1))
                links.rod(STEEL if k==2 else BRASS,low+b,pin+b,.34,6)
                links.rod(IRON,low+b,low-Vector((0,7,5)),.43,6)
            for i in range(5):
                u = x + side*(1.1+1.84*i)
                links.panel(AMBER if i%3 else BLUE,u,y+1.18,z+.41,1.12,.33,.18,.052)
            for j in range(19):
                u = x + side*(j+.5)*.623
                links.panel(IRON if j%4 else BRASS,u,y-1.62,z-.04,.37,.92,.91,.08)
    seat.finish(install,'07  Low coil saddles and paired rams')
    links.finish(install,'08  Coolant lines and hinge pins',True)


def walkway(install, door):
    """Inside the gallery. A lit service mezzanine gives the opening scale."""
    x = sum(door['along'])/2
    # The pods pass above this deck on an oblique approach. The long
    # rails converge with that path, close to the old chamber floor.
    floor, gantry = Casting(), Casting()
    def point(t, offset, height=0):
        return (x+12.9+31.1*t+offset*(.771+.229*t),-5.06-4.16*t+height,87.58-28.79*t)

    # The sill overlaps the first tread, enclosing its leading face.
    floor.face(STEEL,point(0,-24),point(0,24),point(0,24,-3.4),point(0,-24,-3.4))
    floor.face(IRON,point(1,24),point(1,-24),point(1,-24,-5.8),point(1,24,-5.8))
    for i in range(7):
        a, b = i/7, (i+1)/7
        floor.face(IRON if i%3 else SMOKE,
                   point(a,-24),point(a,24),point(b,24),point(b,-24))
        for offset in (-15,-12,12,15):
            floor.rod(RECESS,point(a,offset),point(b,offset),.26,6)
            floor.rod(LAMP if abs(offset)>12 else AMBER,
                      point(a+.024,offset,.21),point(b-.012,offset,.21),.11,6)
        for side in (-1,1):
            # Illuminated pilasters march down the angled pressure tube.
            low,high = point(a,side*26.25,3),point(a,side*26.25,17)
            floor.rod(IRON,low,high,.97,8)
            gantry.rod(BRASS,Vector(low).lerp(Vector(high),.12),Vector(low).lerp(Vector(high),.17),1.16,12)
            lx,ly,lz = low
            floor.rod(AMBER if i%2 else STEEL,
                      (lx-side*.9,ly+3,lz+.28),(lx-side*.9,ly+9.7,lz+.28),.145)
            for v in (2.49,7.6,10.2):
                gantry.rod(STEEL,(lx,ly+v,lz),(lx,ly+v+.24,lz),1.085,10,IRON)
    # Light falls across the edge of the watching gallery in the forward
    # wall. It stays clear of the approach and sits above the landing deck.
    for level in (6.5, 12.8):
        floor.panel(IRON,x+63,level,66,21,.85,18,.18)
        floor.panel(BRASS,x+63,level,66.14,20.4,.25,.21)
    for i in range(9):
        u = x+54+i*1.98
        floor.panel(STEEL,u,9.61,61.2,1.89,5.68,.75)
        floor.panel(GLASS,u,10.59,61.31,1.65,2.74,.18)
        gantry.panel(AMBER,u,12.08,61.74,1.38,.146,.29)
        gantry.rod(IRON,(u,6.89,65.8),(u,8.1,65.8),.052,6)
        for h in (7.4,8.1):
            gantry.rod(STEEL,(u, h,65.8),(u+1.98,h,65.8),.046,6)
        # Concealed lights under the mezzanine.
        floor.panel(LAMP,u,5.9,65.87,1.17,.28,.91)
    floor.finish(install,'09  Receiving deck and traffic gallery')
    gantry.finish(install,'10  Gallery rail and work lamps',True)


def cargo_platform(install):
    """The forward wall, seen through the pressure door on final approach."""
    dock, rig = Casting(), Casting()
    # Build against a local wall, then turn it toward the entering pod.
    # The deck is 3.2 metres deep with room for a pallet and its cart.
    for j in range(4):
        z = 17.2+10.19*j
        dock.panel(IRON,z,-7.64,6.32,10.24,.71,6.7,.105)
        dock.panel(STEEL,z,-7.51,6.44,10.08,.13,.16,.04)
        dock.panel(IRON,z,-.69,4.95,10.2,.65,4.9,.11)
        dock.panel(LAMP,z,-1.1,4.92,3.24,.19,.31,.048)
        for shift in (-4.83,4.83):
            a = z+shift
            dock.panel(SLATE,a,-4.16,5.97,.47,6.55,3.95,.1)
            rig.rod(BRASS,(a,-7.14,6.03),(a,-1.32,6.03),.089,6)
            rig.rod(STEEL,(a,-5,5.79),(a,-1.21,4.07),.155,6)
            rig.panel(AMBER,a,-1.94,6.08,.22,.67,.17)
            dock.rod(IRON,(a,-10.8,5.6),(a,-8,6.1),.242,8)
            rig.rod(STEEL,(a,-8,5.74),(a,-11.65,10.42),.127,6)
            rig.rod(BRASS,(a,-9.41,5.82),(a,-9.17,5.87),.31,8)
        if j == 2:
            for a in (z-2,z-.96):
                dock.rod(IRON,(a,-14.94,10.62),(a,-7.74,6.49),.091,6)
            for k in range(17):
                h = -14.62+.43*k
                d = 10.62-(h+14.94)*.574
                rig.rod(STEEL,(z-2.08,h,d),(z-.88,h,d),.046,6)
        for k in range(3):
            a = z-3.03+k*3.05
            if (j,k) in ((1,1),(2,1),(2,2)):
                continue
            height = 3.34 if (k+j)%3==1 else 1.62
            paint = (COPPER,ARMOUR,WEATHERED,IRON)[(k*j+j)%4]
            rig.panel(paint,a,-7.28+height*.5,5.54,2.82,height,2.84,.13,0,.21)
            for u in (-1.06,1.06):
                rig.panel(IRON,a+u,-7.26+height*.5,5.61,.16,height,.23)
            rig.panel(STEEL,a+.18,-6.2,5.58,.86,.29,.12)
        for v in (-6.74,-6.23):
            rig.rod(BRASS,(z-5.08,v,6.18),(z+5.08,v,6.18),.047,6)
        for i in range(5):
            a = z-5.05+i*2.05
            rig.rod(IRON,(a,-7.4,6.18),(a,-6.19,6.18),.072,6)
            rig.panel(AMBER,a,-7.83,6.46,.27,.087,.19,.02)
        # Retractable crane rails run just under the existing gallery.
        for v in (1.5,1.94):
            rig.rod(STEEL,(z-5.17,v,1.86),(z+5.18,v,1.86),.124,8)
        rig.panel(BRASS,z+1.65,1.74,2.34,1.47,1.04,1.2,.12,0,.23)
        rig.rod(IRON,(z+1.65,1.5,1.59),(z+1.65,-.49,3.21),.155)
    for part in (dock,rig):
        part.points = [(666.72-depth,y,u) for u,y,depth in part.points]
    dock.finish(install,'13  Cargo platform and floodlights')
    rig.finish(install,'14  Pallets, railings and lifting tackle',True)


def service_decks(install):
    """Relief under the cabin windows and beside the curved service trunk."""
    trim, machinery = Casting(), Casting()
    # The hull falls toward the bow. Follow it in short runs so details
    # stay embedded in their housings through the whole camera move.
    stations = [(380,103.5,18.42),(406,102.5,19.5),(436,101.15,20.5),
                (463,100.45,21.5),(484,99.93,22.8),(514,99.6,23.8),(537,96.97,24.5),
                (552,94.1,24.45),(642,94.1,24.45),(655,93.66,23.68),
                (674,93.12,21.56),(703,92.6,20.4),(733,91.7,20.45),(764,90.4,20.9)]
    for i,(start,end) in enumerate(zip(stations,stations[1:])):
        if start[0] == 552:
            continue
        x,depth,height = start
        length = end[0]-x
        # All the service rails use one spine so their joints stay flush.
        t, m = Casting(), Casting()
        t.panel(RECESS,length/2,0,0,length,3.86,7,.19,.61,.22)
        t.panel(IRON,length/2,2.02,.2,length,.62,6.2,.13,.14)
        t.panel(STEEL,length/2,-2.09,.12,length,.48,5.4,.096,-.14)
        for k in range(3):
            v = -1.11+k*.96
            t.rod((IRON,STEEL,COPPER)[k],(0,v,.11),(length,v,.11),.279,6)
            for j in range(3):
                a = length*(j+.58)/3
                m.rod(IRON,(a-.36,v,.11),(a+.36,v,.11),.362,8)
                m.rod(BRASS,(a-.08,v,.11),(a+.08,v,.11),.398,8)
        count = max(4,round(length/4.3))
        for j in range(count):
            a = length*(j+.5)/count
            m.panel(IRON,a,2.18,.42,length/count*.77,.62,.68)
            m.panel(AMBER if (i+j)%4 else STEEL,a,2.18,.51,1.94,.129,.11,.03)
            if j%3 == 0:
                t.panel(IRON,a,0,.81,.96,4.52,1.47,.16,.83)
                m.panel(WEATHERED,a,0,1.0,.44,4.27,.47,.11,.71)
                for off in (-1.63,1.63):
                    m.rod(SILVER,(a+off*.17,off,.98),(a+off*.17,off,1.105),.12,6)
        for part,bank in ((t,trim),(m,machinery)):
            points = [(x+u, height+v+(end[2]-height)*u/length,
                       depth+d+(end[1]-depth)*u/length) for u,v,d in part.points]
            for face,finish in zip(part.faces,part.coats):
                bank.face(finish,*(points[k] for k in face))
    trim.finish(install,'11  Flank cutaways')
    machinery.finish(install,'12  Trim pipes and inspection rails',True)


def build(reference, install):
    door = reference['shuttleDoor']
    entry(install, door, reference['doorFrame'])
    bulkhead(install, door)
    struts(install, reference['mounts'])
    walkway(install, door)
    service_decks(install)
    cargo_platform(install)
