"""A loose expanding fleet. The same four quadrants at three stages of deployment."""

import numpy as np
from mathutils import Matrix, Vector
from atelier import Surface, place, section, unit, Z
from canopy import FILM, HANG, WIDTH, basis, on_sheet, TAU


def model(amount):
    sheet, hull = Surface(), Surface()
    t = np.linspace(0., 1., 11)
    u = np.linspace(1., 0., 4)[:, None]
    for edge in range(4):
        points = on_sheet(edge, t, u)
        points[:, :, :2] *= amount
        sheet.grid(points)
        end = Z*HANG + basis(edge)[0]*WIDTH*amount
        hull.cord([Z*HANG,end], 1.52, sides=4)
    hull.bead([0., 0., 82.], 12.5, long=6.56, sides=8)
    return sheet, hull


def launch(ship, point, star, roll, size):
    travel = unit(point - star)
    azimuth = Vector(Z).rotation_difference(Vector(travel)).to_matrix().to_4x4()
    ship.matrix_world = Matrix.Translation(point) @ azimuth @ Matrix.Rotation(roll, 4, 'Z') @ Matrix.Scale(size, 4)


def at_distance(camera, x, y, distance):
    scale = .5*camera.data.sensor_width/camera.data.lens
    ray = Vector((x*scale, y*scale*9/16, -1.)).normalized()
    return np.array(camera.matrix_world @ (ray*distance))


def scatter(camera, random, star, angle):
    # Travellers just ahead of us frame the opening. The rest fan out
    # asymmetrically in the directions of the launch ports on the shell.
    close = [(-.07, .8, 29600), (.12, -.72, 58300), (.86, .82, 31400),
             (-.13, -.78, 24050), (.021, -.92, 79850), (-.14, .66, 47900)]
    pole = unit(star)
    for x,y,distance in close:
        point = at_distance(camera, x, y, distance)
        if np.dot(unit(point),pole)<np.cos(np.radians(angle+1.1)):
            yield point, random.uniform(.64,.92)
    for i in range(680):
        if i > 546:
            yield unit(random.normal(size=3))*random.uniform(128000,300000), 1.
            continue
        if i < 240:
            cx,cy = [(-.91,.72),(-.02,-.64),(.12,.53),(-.08,-1.06)][i%4]
            x,y = random.normal((cx,cy),(.162,.207))
        else:
            x,y = random.uniform(-1.61,1.61,2)
        distance = random.uniform(105000,314000)
        point = at_distance(camera,x,y,distance)
        if np.dot(unit(point),pole)<np.cos(np.radians(angle+.38)):
            yield point, random.uniform(.21,.59)


def flotilla(camera, star, angle):
    random = np.random.default_rng(888)
    collection = section('07   /   Every way')
    models = []
    for percentage in [100,66,21]:
        sheet,hull=model(percentage/100)
        canopy=sheet.finish(collection,f'Sail   {percentage}%',FILM)
        body=hull.finish(collection,f'Hull   {percentage}%','Far glints')
        models.append((canopy,body))
    used = [False]*len(models)
    for i,(point,size) in enumerate(scatter(camera,random,star,angle)):
        roll=random.uniform(0.,TAU)
        type_no=random.choice([0,1,2],p=[.79,.14,.07]) if i>=5 else 0
        for source in models[type_no]:
            ship=place(collection, source.data) if used[type_no] else source
            ship['squadron']=True
            launch(ship,point,star,roll,size)
        used[type_no]=True
    return [obj for pair in models for obj in pair]
