"""Motion and perspective checks for the survey rover outside Noor's window."""
from math import atan2, degrees, dist, hypot
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import render_mars_rover as rover


def wheel_position(p, axle, side):
    """Place a wheel on the rigid chassis, independently of the steering model."""
    return (p.x + rover.UNIT * (axle * p.fx + side * p.fz),
            p.z + rover.UNIT * (axle * p.fz - side * p.fx))


def wheel_velocity(p, axle, side):
    along, across = rover.wheel_motion(p, axle, side)
    return (along * p.fx + across * p.fz, along * p.fz - across * p.fx)


class SurveyRover(unittest.TestCase):
    def test_both_passes_follow_the_painted_bends(self):
        # Independent landmarks in the unaltered 1200 x 740 canyon painting.
        for direction in (1, -1):
            route = [rover.project(p.x, p.y, p.z) for p in rover.POSES if direction * p.fz > 0]
            for bend in [(884, 314), (900, 303), (868, 291), (844, 284), (851, 278), (827, 274)]:
                with self.subTest(bend=bend, direction=direction):
                    self.assertLess(min(dist(bend, point) for point in route), 2)

    def test_all_six_wheels_roll_along_their_own_arcs(self):
        # Compare the steering direction AND rolling speed with the actual
        # displacement of each tire. A rigid, unsteered axle slips on bends.
        for axle in rover.AXLES:
            for side in (-rover.TRACK, rover.TRACK):
                with self.subTest(axle=axle, side=side):
                    for a, b in zip(rover.POSES, rover.POSES[1:]):
                        start, end = (wheel_position(p, axle, side) for p in (a, b))
                        step = dist((a.x, a.z), (b.x, b.z))
                        va, vb = (wheel_velocity(p, axle, side) for p in (a, b))
                        displacement = [step * (u + v) / 2 for u, v in zip(va, vb)]
                        self.assertLess(dist(displacement, [y - x for x, y in zip(start, end)]), .01 * step)
                        # Stay on the dirt, behind the lamps at the greenhouse apron.
                        x, z = start
                        self.assertLess(rover.project(x, 0, z)[1], 339)

    def test_turns_and_loop_seam_are_smooth(self):
        poses = rover.POSES
        self.assertEqual(poses[0], poses[-1])
        speeds = []
        for i, (a, b) in enumerate(zip(poses, poses[1:])):
            seconds = rover.PERIOD * (rover.TIMES[i + 1] - rover.TIMES[i])
            turn = atan2(a.fx * b.fz - a.fz * b.fx, a.fx * b.fx + a.fz * b.fz)
            self.assertLess(abs(degrees(turn)) / seconds, 35)
            speeds.append((hypot(b.x - a.x, b.z - a.z) / seconds, seconds))
        for (v, dt), (w, du) in zip(speeds, speeds[1:] + speeds[:1]):
            # Allow at least three seconds to accelerate from rest to cruise.
            self.assertLess(abs(w - v) / ((dt + du) / 2), rover.CRUISE / 3)


if __name__ == "__main__":
    unittest.main()
