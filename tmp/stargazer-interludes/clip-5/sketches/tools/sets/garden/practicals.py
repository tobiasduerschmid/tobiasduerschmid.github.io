"""Cut narrow warm pools from three of the pearl lamps. The white sources stay overhead."""
# Station index, guest target, intensity and cone half-angle. Keep the near
# lip of each reflector in front of the nacre so it throws a clean rim.
REFLECTORS = (
    (1, (-2.75,3.55,-5.15), 556., .31),
    (3, (-.56,2.54,-3.34), 1180., .23),
    (4, (3.60,2.28,-4.81), 640., .268),
)
AMBER = (1.,.364,.067)


def rake(group,station,point):
    from stage import light
    for index,target,watts,spread in REFLECTORS:
        if index!=station:
            continue
        x,y,z = point
        light(group,f'Amber • Pearl {station+1}',(x,y+.045,z+.205),kind='SPOT',target=target,
              tint=AMBER,intensity=watts,wide=spread,edge=.72,falloff=15.7,size=.134)
        return True
    return False
