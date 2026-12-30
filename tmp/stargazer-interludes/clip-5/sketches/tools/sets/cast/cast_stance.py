"""A reversible standing pose. Seated performances keep their own controls."""
import bpy
from mathutils import Matrix
import numpy as np

from body_solve import PerformanceRig, axis, bend, X, Y
from standing_cloth import drape

# Angles in degrees, anatomical left then right. The first pair lowers the
# clavicles. The second pair shapes the shoulder pads using helper bones.
SHOULDERS = {
    'sophia': ((4.37, 2.3), (27., 15.)),
    'captain': ((4.6, 3.6), (27., 25.)),
    'malik': ((3.55, 3.2), (17., 17.)),
    'mara': ((1.4, .73), (0., 0.))
}
REST = 'Standing • prior rotations'


def support_fold(basis, side, sign, drop):
    """Rotate the inner arm and back correctives to release a pinched underarm.

    Each corrective follows the clavicle release in anatomical axes. The
    rates preserve the underarm folds as both elbows settle beside the body.
    """
    fraction = np.array([drop/2.07])
    for name, nod, lean, yaw in (
        ('upperarm_in_', 2., -7.1, -1.6),
        ('upperarm_bck_', 2.1, -8.6, -2.3),
        ('upperarm_twistCor_01_', -5.5, 4.6, 1.1),
        ('spine_04_latissimus_', -2.8, 5.8, .6)
    ):
        basis[name+side] = bend(nod*fraction, lean*sign*fraction, yaw*sign*fraction)


def relax(member):
    """Follow the resting hand targets with the same two-bone solve used at the table."""
    rig = member.rig
    rest = {b.name: np.asarray(b.matrix_local, dtype=float) for b in rig.data.bones}
    # Let the elbows settle below the tabletop constraint while standing.
    pose = PerformanceRig(rest, clearance=(-.075, -.075))
    joints = rig.pose.bones
    raw = {b.name: np.asarray([b.rotation_quaternion]) for b in joints}
    basis = {}
    drops, contour = SHOULDERS[member.key]
    for side, sign, drop, ease in zip('lr', (1., -1.), drops, contour, strict=True):
        clavicle = 'clavicle_'+side
        basis[clavicle] = axis(Y, np.array([sign*drop]))
        pose.arm(side, pose.point[clavicle][None, :], basis, raw)
        basis['clavicle_out_'+side] = axis(Y, np.array([-sign*ease]))
        basis['clavicle_scap_'+side] = axis(X, np.array([.18*ease]))
        support_fold(basis, side, sign, drop)

    # Keep the exact pre-pose armature state on the rig, including when
    # the artist saves an editable scene with the pose still engaged.
    rig[REST] = {name: list(joints[name].rotation_quaternion) for name in basis}
    for name, orientation in basis.items():
        axes = pose.frame[name]
        joints[name].rotation_quaternion = Matrix(axes.T@orientation[0]@axes).to_quaternion()
    drape(member, True)
    bpy.context.view_layer.update()


def restore(member):
    """Release the standing pose before another control takes over the arms."""
    rig = member.rig
    if REST not in rig:
        return
    for name, rotation in rig[REST].items():
        rig.pose.bones[name].rotation_quaternion = rotation
    drape(member, False)
    del rig[REST]
