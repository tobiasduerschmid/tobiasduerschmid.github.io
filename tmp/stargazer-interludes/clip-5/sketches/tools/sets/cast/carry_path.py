"""The last lamp. Metre marks are written in player axes and solved in Blender axes."""
from dataclasses import dataclass
import math
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.spatial.transform import Rotation
from cut_pose import body

FPS = 24
START = 684.326
PICKUP = 2.8
PLACE = 5.98
END = 691.79-START
PIN = np.array([0.,0.,.244+.112])
TILT = math.atan(1.3)
REACH = (.118+.065-.112)*math.hypot(1.,1.3)
TABLE = np.array([.689,.983,.298])
SHELF = np.array([.611,1.112,-1.595])
BASE = np.array([.186,.983,.195])
CHAIR_YAW = 34.
CHAIR = np.array([TABLE[0]-.849*math.sin(math.radians(CHAIR_YAW)),0.,
                  TABLE[2]-.849*math.cos(math.radians(CHAIR_YAW))])


def native(v):
    x,y,z = v
    return np.array([x,-z,y])


def stage(v):
    x,y,z = v
    return np.array([x,z,-y])


def cubic(*keys):
    data = np.array(keys,float)
    return PchipInterpolator(data[:,0],data[:,1:])


def ease(t,lo,hi):
    u = min(1.,max(0.,(t-lo)/(hi-lo)))
    return u*u*u*(10.-u*(15.-6.*u))


def mix(a,b,s):
    return np.asarray(a)*(1.-s)+np.asarray(b)*s


def interpolate(a,b,s):
    part = Rotation.from_matrix(a.T@b).as_rotvec()
    return a@Rotation.from_rotvec(part*s).as_matrix()


# The lamp turns along with her wrist. After a half turn the two symmetric
# pins swap sides and the loop folds towards the glass again.
FLIGHT = cubic(
    (0.,*BASE,0.,0.,0.),
    (PICKUP,*BASE,0.,0.,0.),
    (3.04,.173,1.042,.181,3.,-1.85,.52),
    (3.37,.063,1.113,.112,21.,1.02,2.16),
    (3.81,-.157,1.144,-.093,56.,1.82,-1.32),
    # Round the port side of the high seat back. The base stays at least
    # one shell-radius outside the frame, including the neck bolster.
    (4.216,-.278,1.136,-.406,85.,.34,-2.13),
    (4.432,-.224,1.119,-.640,103.,-.81,-2.49),
    (4.92,.137,1.128,-1.076,140.,1.21,.486),
    (5.47,.517,1.177,-1.429,172.,-1.29,.896),
    (5.78,.602,1.142,-1.573,179.,.37,-.31),
    (PLACE,*SHELF,180.,0.,0.),
    (END,*SHELF,180.,0.,0.))

# An over-centre stop leaves a small, quiet rebound as her hand lets go.
FOLD = cubic((0.,0.),(6.36,0.),(6.56,.21),(6.827,1.),(6.926,.944),
             (7.025,1.),(7.082,.993),(7.137,1.),(END,1.))


@dataclass
class Lamp:
    point: np.ndarray
    turn: np.ndarray
    pin: np.ndarray
    axis: np.ndarray
    handle: float

    @property
    def arch(self):
        return self.pin+self.axis[:,2]*REACH

    @property
    def bulb(self):
        return self.point+self.turn[:,2]*.244


def portable(t):
    x,y,z,yaw,pitch,roll = FLIGHT(t)
    point = native((x,y,z))
    turn = body.turn(body.Z,yaw)@body.turn(-body.Y,roll)@body.turn(body.X,pitch)
    pin = point+turn@PIN
    hinge = TILT*(ease(t,2.32,2.79)+FOLD(t)[0])
    axis = turn@body.turn(body.X,math.degrees(hinge-TILT))
    return Lamp(point,turn,pin,axis,hinge)
