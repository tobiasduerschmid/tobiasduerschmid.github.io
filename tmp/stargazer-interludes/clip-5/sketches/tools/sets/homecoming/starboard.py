"""Pressure walk and heat exchanger trays underneath the last lounge window."""
from mathutils import Matrix

# In the cabin frame the plated hull falls away by 208.8 mm per metre
# towards the observer, with very slight camber across the row.
DECK = Matrix(((1, 0, 0, 0), (0, 1, 0, 0),
               (-.0039592/.9788829, -.2043835/.9788829, 1, -1.94895372/.9788829),
               (0, 0, 0, 1)))


def hatch(s, x, z, span):
    s.bar('Joint compound', 'Seal', [x,.035,z], [1.595,.012,span], radius=.005)
    s.bar('Raised cover', 'Blue alloy', [x,.051,z], [1.547,.029,span-.054], radius=.011)
    for side in (-1,1):
        u=x+side*.636
        s.bar('Lever well','Seal',[u,.066,z],[.126,.012,.217],radius=.005)
        s.bar('Cam','Night alloy',[u,.074,z],[.096,.012,.181],radius=.005)
        s.bar('Lift tab','Clear steel',[u,.084,z-.029],[.068,.011,.036],radius=.005)
    s.bar('End fold','Night alloy',[x,.065,z-.5*span+.099],[1.211,.013,.018],radius=.006)


def radiator(s,x,z,span,cells):
    s.bar('Recess','Seal',[x,.044,z],[1.632,.033,span],radius=.011)
    step=(span-.096)/cells
    for i in range(cells):
        depth=z-.5*span+.048+step*(i+.5)
        s.bar('Folded radiator','Night alloy',[x,.082,depth],
              [1.546,.054,.722*step],radius=.011)
    for dx in (-.758,.758):
        s.bar('Channel','Blue alloy',[x+dx,.087,z],[.063,.068,span+.024],radius=.011)
    for dx in (-.356,.356):
        s.bar('Tie','Blue alloy',[x+dx,.11,z],[.034,.024,span-.015],radius=.008)


def footrail(s,x):
    s.bar('Track insulation','Seal',[x,.043,-1.297],[.142,.063,3.982],radius=.011)
    s.bar('Slide','Blue alloy',[x,.09,-1.297],[.092,.074,3.936],radius=.01)
    s.bar('Rail face','Clear steel',[x,.128,-1.297],[.025,.009,3.891],radius=.004)
    for z in (-3.095,-1.338,.408):
        s.bar('Bridge','Night alloy',[x,.128,z],[.137,.048,.132],radius=.011)
        s.turn('Rail pin','Satin brass',[x,.151,z],
               [(.031,0),(.028,.009),(.019,.011),(.013,.004),(0,.004)],count=12)


def pressure_walk(s):
    s.group('Starboard • outboard service walk')
    for i in range(-4,5):
        x=i*1.79
        s.bar('Deck tray','Night alloy',[x,.013,-1.297],[1.77,.038,4.091],radius=.011)
        s.bar('Cable trough','Seal',[x,.036,.187],[1.64,.057,.78],radius=.011)
        for j in range(3):
            s.bar('Trunking','Blue alloy',[x,.064,.395-.19*j],[1.617,.08,.11],radius=.011)
        if i in (-4,-1,1,4):
            radiator(s,x,-1.118,1.651,10)
            hatch(s,x,-2.628,1.234)
        elif i in (-3,2):
            radiator(s,x,-1.751,2.919,15)
        else:
            hatch(s,x,-.915,1.215)
            hatch(s,x,-2.12,1.053)
            radiator(s,x,-2.966,.511,3)
    for i in (-4,-2,0,1,3,5):
        footrail(s,(i-.5)*1.79)
    for part in s.current.objects:
        part.data.transform(DECK)
        part.data.update()
