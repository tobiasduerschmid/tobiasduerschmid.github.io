"""Recall the fine creases of the original uniforms, then sew the principal panels."""
import numpy as np
from cut_pose import workshop, cloth

wear = workshop('wear')


def arm_coordinates(body,p):
    """Locate the fabric relative to the nearer of the upper and lower arms."""
    q = p.copy()
    q[:,0] = np.abs(q[:,0])
    shoulder,elbow,hand = [body.at(joint+'_l') for joint in ('upperarm','lowerarm','hand')]
    a,b = elbow-shoulder,hand-elbow
    la,lb = np.linalg.norm(a),np.linalg.norm(b)
    a,b = a/la,b/lb
    upper = np.clip((q-shoulder)@a,-.06,la)
    lower = np.clip((q-elbow)@b,0.,lb+.05)
    d1 = np.linalg.norm(q-shoulder-upper[:,None]*a,axis=1)
    d2 = np.linalg.norm(q-elbow-lower[:,None]*b,axis=1)
    return np.where(d1<d2,upper,lower+la),np.minimum(d1,d2),la+lb


def seams(dress,coat,part):
    """Gather a little fabric at the elbows, shoulders, knees and waist."""
    body = dress.body
    p = coat.rest
    folding = wear.creases(body,part,p,arm_coordinates(body,p))
    if part!='trousers':
        width = np.abs(p[:,0])
        depth = body.at('neck_01')[2]-p[:,2]
        fade = np.clip((.235-width)/.08,0.,1.)*np.clip((width-.012)/.097,0.,1.)
        compression = np.exp(-((depth-.115+.4*width)/.063)**2)
        fold = wear.crease_height(29,(width-.44*depth)/.036,(depth+.5*width)/.111)
        folding += (.002 if dress.key=='captain' else .0049)*fade*compression*fold
    coat.v += coat.n*folding[:,None]
    coat.n = cloth.normals(coat.v,coat.f)


def panels(dress,coat):
    """Set-in sleeves, breast shaping and shoulder yokes, cut on the worn jacket itself."""
    shoulder = dress.body.at('upperarm_l')[0]
    y = dress.body.at('spine_05')[2]
    chest = dress.body.at('spine_02')[2]
    def sew(curve,zone,material='Stitch',radius=.00077):
        coat.seam(curve,zone,deep=.0011,wide=.0042,lip=.00056)
        for p,n,loop in coat.line(curve,zone):
            if np.linalg.norm(p[1:]-p[:-1],axis=1).sum()<.025:
                continue
            line = cloth.even_curve(p+n*.0011,.004,loop,1.)
            dress.cord('Panel seams',material,line,radius,loop)
    for offset in (-.011,-.005):
        sew(lambda p: np.abs(p[:,0])-np.interp(p[:,2],[y-.12,y+.12],[shoulder+.019,shoulder])+offset,
            lambda p: p[:,2]>y-.104)
    sew(lambda p: p[:,1]-.011*np.cos(p[:,0]*42),
        lambda p: (np.abs(p[:,0])<shoulder+.014)&(p[:,2]>y+.018))
    sew(lambda p: p[:,2]-(y+.101)+np.abs(p[:,0])*.27,
        lambda p: (np.abs(p[:,0])<shoulder+.01)&(p[:,1]>.018))
    if dress.key=='captain':
        sew(lambda p: p[:,2]-(y+.14)+np.abs(p[:,0])*.36,
            lambda p: (np.abs(p[:,0])>shoulder*.52)&(np.abs(p[:,0])<shoulder+.004)&(p[:,1]<-.035),
            'Brass',.0014)
    if dress.key=='sophia':
        sew(lambda p: p[:,2]-(y+.109)+np.abs(p[:,0])*.225,
            lambda p: (np.abs(p[:,0])<shoulder+.007)&(p[:,1]<-.049))
    sew(lambda p: np.abs(p[:,0])-.09-.041*np.sin((p[:,2]-chest)*6.3),
        lambda p: (p[:,2]>chest-.045)&(p[:,2]<y+.071)&(p[:,1]<-.035),'Uniform',.00125)
    coat.n = cloth.normals(coat.v,coat.f)
