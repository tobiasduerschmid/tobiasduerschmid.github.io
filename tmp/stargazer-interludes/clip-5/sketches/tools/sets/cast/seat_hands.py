"""The lounge hand poses. Each pair describes the actor's own left and right."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Rest:
    # Wrist distance from the centreline, elbow height above the table,
    # outward elbow displacement and wrist height above the table, in metres.
    reach: float
    elbow: float
    splay: float
    height: float
    # Palm direction slopes and inward roll in radians.
    pitch: float
    inward: float
    roll: float
    # Three joint angles plus spread in degrees, from index to little finger, then thumb.
    fingers: tuple

    def flexion(self):
        return dict(zip(('index','middle','ring','pinky','thumb'), self.fingers, strict=True))


# Hands start gently flexed in the source MetaHuman meshes. Negative joint
# corrections let the pads settle on the enamel without bending the wrists back.
RESTS = {
    'sophia': (
        Rest(.170,.052,.080,.0327, .088,.304,.210, (
            (-2.2,-4.5,-2.7,2),(-1.5,-3.9,-2.7,1),(-5.6,-5.7,-2,1),
            (-11.1,-7.9,-2.5,1),(-10.1,-10.8,-2,-2.6))),
        Rest(.112,.046,.038,.0343, .054,.537,-.007, (
            (-5.2,-6.5,-2.9,2),(-2.7,-4.7,-2.8,1),(-3.4,-4.1,-1.8,1),
            (-6,-4,-2,1),(-27.7,-7.8,-1.5,-5.2))),
    ),
    'mara': (
        Rest(.171,.045,.064,.0354, .080,.196,.110, (
            (-.7,-3.4,-2.6,2),(-.6,-3.4,-2.7,1),(-3.4,-4.1,-1.9,1),
            (-7.2,-4.9,-2.1,1),(-15.8,-8.1,-1.5,-4.6))),
        # The thumb opposes four fingers around the 90 mm galley mug.
        Rest(.10669,.046,.055,.0475, .1841,.35112,1.22817, (
            (-19,15.89,.6,-.35),(3.22,2.67,1.91,1.98),(8.79,-4.03,1.45,5.64),
            (2.69,5.89,1,11.22),(15.38,8.22,-.79,-47.32))),
    ),
    'malik': (
        Rest(.098,.065,.046,.0439, .031,.510,-.018, (
            (-3.7,-5.4,-2.9,2),(-2.6,-4.6,-2.8,1),(-3.4,-4.1,-1.8,1),
            (-4.4,-2.8,-1.9,1),(-27.7,-3.2,-.5,-5.7))),
        Rest(.172,.077,.072,.0388, .097,.163,.281, (
            (.7,-2.4,-2.5,2),(-1.7,-4.1,-2.7,1),(-6.7,-6.5,-2,1),
            (-12.7,-9.2,-2.6,1),(-5.6,-9.3,-1.7,-4.3))),
    ),
    'captain': (
        Rest(.126,.072,.057,.0392, .1047,.605,.218, (
            (2.2,-1.4,-2.4,2),(.1,-2.9,-2.6,1),(-4,-4.6,-1.9,1),
            (-8.8,-6.1,-2.2,1),(-11,-7.3,-1.2,2.9))),
        Rest(.116,.068,.045,.0398, .0564,.319,.158, (
            (-1.3,-3.7,-2.7,2),(-2.5,-4.6,-2.8,1),(-6,-6,-2,1),
            (-9.9,-6.9,-2.3,1),(-16.3,-5.2,-.8,-.2))),
    ),
}
