"""The body under the clothes, as rounded cones in the frames of the bones: (bone, from, to, radius, radius, cloth that meets it: 1 trousers, 2 jacket, 4 nothing).
Places are to the right, up, ahead. Breadths and depths follow the 2012 US Army survey, scaled to the stature of each figure."""


def both(L,b,a,c,ra,rb,g,own=False):
    for s,k in (("R",1),("L",-1)):
        L.append((b+s if own else b,(a[0]*k,a[1],a[2]),(c[0]*k,c[1],c[2]),ra,rb,g))


def girdle(L,neck,trap,ra,rb,ta,tb):
    """Shoulder blade, collarbone and the muscle above them: from the trunk to the shoulder joint, wherever that is."""
    for s,k in (("R",1),("L",-1)):
        L.append(("chest",(neck[0]*k,neck[1],neck[2]),(-.004*k,-.004,0),ra,rb,2,"upper"+s))
        L.append(("chest",(trap[0]*k,trap[1],trap[2]),(-.012*k,.0,-.004),ta,tb,2,"upper"+s))


def bar(L,b,x,y,z,r,g):
    L.append((b,(-x,y,z),(x,y,z),r,r,g))


def woman():
    L=[]
    bar(L,"pelvis",.071,-.01,.002,.0955,1)
    bar(L,"pelvis",.052,.07,-.002,.0945,3)
    bar(L,"belly",.042,.04,-.004,.09,3)
    bar(L,"belly",.036,.125,-.006,.084,3)
    bar(L,"chest",.044,.07,.002,.0905,2)
    bar(L,"chest",.05,.13,.0,.0935,2)
    bar(L,"chest",.064,.195,-.008,.079,2)
    both(L,"pelvis",(.063,-.018,-.029),(.074,-.085,-.012),.079,.077,1)
    both(L,"chest",(.064,.112,.05),(.066,.126,.048),.058,.055,2)
    girdle(L,(.03,.255,-.024),(.026,.332,-.02),.044,.046,.033,.036)
    L.append(("neck",(0,-.03,-.012),(0,.09,.012),.052,.049,4))
    both(L,"upper",(0,-.012,0),(0,-.2664,0),.0465,.0375,2,True)
    both(L,"fore",(0,0,0),(0,-.08,0),.0385,.039,2,True)
    both(L,"fore",(0,-.08,0),(0,-.2559,0),.039,.0245,2,True)
    both(L,"thigh",(0,-.02,-.002),(0,-.3704,.002),.086,.055,1,True)
    both(L,"shin",(0,0,.003),(0,-.14,-.014),.0545,.0555,1,True)
    both(L,"shin",(0,-.14,-.014),(0,-.36,-.002),.0555,.052,1,True)
    return L


def man():
    L=[]
    bar(L,"pelvis",.068,-.005,.0,.1,1)
    bar(L,"pelvis",.056,.09,.0,.1,3)
    bar(L,"belly",.056,.085,.002,.103,3)
    bar(L,"chest",.052,.06,.004,.105,2)
    bar(L,"chest",.058,.14,.0,.111,2)
    bar(L,"chest",.08,.215,-.01,.087,2)
    both(L,"pelvis",(.062,-.018,-.03),(.077,-.09,-.012),.081,.081,1)
    both(L,"chest",(.062,.155,.034),(.066,.17,.03),.078,.074,2)
    girdle(L,(.035,.28,-.026),(.03,.345,-.024),.05,.053,.041,.043)
    L.append(("neck",(0,-.03,-.012),(0,.09,.012),.0625,.058,4))
    both(L,"upper",(0,-.012,0),(0,-.2807,0),.0545,.0435,2,True)
    both(L,"fore",(0,0,0),(0,-.085,0),.0445,.0455,2,True)
    both(L,"fore",(0,-.085,0),(0,-.268,0),.0455,.029,2,True)
    both(L,"thigh",(0,-.02,-.002),(0,-.416,.003),.09,.0585,1,True)
    both(L,"shin",(0,0,.004),(0,-.15,-.014),.0585,.059,1,True)
    both(L,"shin",(0,-.15,-.014),(0,-.38,-.002),.059,.0535,1,True)
    return L
