"""The dolly keeps a hand and a flame between the two bright marks."""
import numpy as np
from carry_path import END, cubic, stage, ease, mix

# Image width follows the hand, then opens to find its reflection.
# (second, camera eye, target, fov, f-stop proxy, hand focus fraction)
DOLLY = cubic(
    (0.,  .642,1.332,1.126,   .454,1.327,.025,     37.2,.028,.15),
    (1.1, .513,1.376,.938,    .366,1.351,.061,     36.1,.030,.41),
    (1.78,.399,1.435,.696,    .239,1.373,.096,     33.6,.129,.97),
    (2.31,.358,1.469,.615,    .196,1.365,.114,     32.4,.166,1.),
    (2.79,.348,1.502,.638,    .179,1.396,.150,     33.4,.145,.98),
    (3.42,.363,1.481,.758,    .038,1.408,.068,     38.8,.105,.60),
    (4.02,.341,1.595,.462,   -.234,1.381,-.254,    39.2,.084,.53),
    (4.64,.517,1.713,-.090,  -.083,1.370,-.822,    39.0,.084,.49),
    (5.24,.945,1.643,-.568,   .388,1.406,-1.297,   38.4,.076,.48),
    (5.78,1.175,1.544,-.819,  .579,1.366,-1.540,   37.8,.066,.49),
    (6.43,1.206,1.501,-.892,  .553,1.344,-1.597,   37.3,.060,.34),
    (END,1.219,1.481,-.961,  .504,1.329,-1.691,   35.7,.054,.13))


def lens(t,lamp):
    values = DOLLY(t)
    eye,aim = values[:3],values[3:6]
    fov,aperture,hand = values[6:]
    optical = aim-eye
    optical /= np.linalg.norm(optical)
    plane = stage(mix(lamp.bulb,lamp.arch,hand))
    focus = (plane-eye)@optical
    return np.r_[eye,aim,fov,aperture,focus]


def star_size(t):
    def blink(lo,hi):
        return ease(t,lo,lo+.139)*(1.-ease(t,hi-.165,hi))
    return 1.52*(1.-.999*max(blink(.072,.612),blink(.768,1.373)))
