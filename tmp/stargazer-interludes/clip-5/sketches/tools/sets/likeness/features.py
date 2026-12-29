"""Screen-space measurements. Side labels always refer to the viewer."""
from dataclasses import dataclass
import numpy as np


@dataclass(frozen=True)
class Axes:
    origin: np.ndarray
    basis: np.ndarray
    span: float

    def local(self, pixels):
        return ((pixels-self.origin) @ self.basis) * (100/self.span)

    def pixels(self, coords):
        return (coords @ self.basis.T) * (self.span/100) + self.origin


def eye_axis(points):
    left, right = [points[side+'Eye'][[0,3]].mean(0) for side in ('left','right')]
    span = np.linalg.norm(right-left)
    x,y = (right-left)/span
    return Axes((left+right)/2, np.array([[x,-y],[y,x]]), span)


def read_frame(face):
    scale = [face['width'],face['height']]
    marks = {name:np.array(region['points'])*scale for name,region in face['regions'].items()}
    if marks['leftPupil'][0,0] >= marks['rightPupil'][0,0]:
        raise ValueError('Face too far from frontal or points reversed')
    axes = eye_axis(marks)
    return axes,{k:axes.local(v) for k,v in marks.items()}


def anchors(points):
    # Used solely for the alternate alignment in the sensitivity check.
    return np.vstack([points['leftEye'][[0,3]], points['rightEye'][[0,3]],
                      points['noseCrest'][:3], points['nose'][[2,6]]])


def fit_inner(reference, target):
    """Proper similarity only. Exclude the lips, brows and outline."""
    a,b = anchors(reference), anchors(target)
    da,db = a-a.mean(0), b-b.mean(0)
    u,_,vt = np.linalg.svd(db.T@da)
    rotation = u @ np.diag([1.,np.linalg.det(u@vt)]) @ vt
    scale = np.sum((db@rotation)*da)/np.sum(db*db)
    if scale <= 0:
        raise ValueError('Degenerate similarity fit')
    return {k:scale*(v-b.mean(0))@rotation+a.mean(0) for k,v in target.items()}


def measures(p):
    """Each coordinate or span is in percent of reference eye-center distance."""
    out = {}
    def point(key, center):
        out[key+'.x'], out[key+'.y'] = center
    for side in ('left','right'):
        eye = p[side+'Eye']
        pupil = p[side+'Pupil'][0]
        point(side+'.outer_corner',eye[0])
        point(side+'.inner_corner',eye[3])
        point(side+'.pupil',pupil)
        point(side+'.gaze',pupil-eye[[0,3]].mean(0))
        point(side+'.brow',p[side+'Eyebrow'].mean(0))
        out[side+'.eye_width'] = np.linalg.norm(eye[3]-eye[0])
        # The two interior upper and two lower samples straddle the iris.
        out[side+'.lid_opening'] = eye[[4,5],1].mean()-eye[[1,2],1].mean()
        point(side+'.upper_lid',eye[[1,2]].mean(0))
        point(side+'.lower_lid',eye[[4,5]].mean(0))
    out['pupil_span'] = np.linalg.norm(p['leftPupil']-p['rightPupil'])
    out['inner_eye_gap'] = np.linalg.norm(p['rightEye'][3]-p['leftEye'][3])
    point('nose_tip',p['noseCrest'][3])
    point('nose_base',p['nose'][4])
    out['alar_width'] = np.linalg.norm(p['nose'][2]-p['nose'][6])
    lips = p['outerLips']
    point('mouth',p['innerLips'][[1,4]].mean(0))
    out['lip_height'] = lips[10,1]-lips[3,1]
    out['lip_gap'] = p['innerLips'][4,1]-p['innerLips'][1,1]
    out['mouth_width'] = np.ptp(lips[:,0])
    point('left.mouth_corner',lips[lips[:,0].argmin()])
    point('right.mouth_corner',lips[lips[:,0].argmax()])
    contour = p['faceContour']
    for i,region in ((2,'cheek'),(5,'jaw')):
        point('left.'+region,contour[-1-i])
        point('right.'+region,contour[i])
        out[region+'_width'] = contour[i,0]-contour[-1-i,0]
    point('chin',contour[8])
    return out


def residuals(a,b):
    """Median and 90th percentile point travel after alignment, by region."""
    regions = {
        'left_eye':['leftEye'], 'right_eye':['rightEye'], 'pupils':['leftPupil','rightPupil'],
        'brows':['leftEyebrow','rightEyebrow'], 'nose':['nose','noseCrest'],
        'mouth':['innerLips','outerLips'], 'jaw_and_cheeks':['faceContour']
    }
    for name,keys in regions.items():
        d = np.vstack([b[k]-a[k] for k in keys])
        length = np.linalg.norm(d,axis=1)
        yield name, np.array([np.median(length),np.percentile(length,90)])
