"""Bulk animation curves in Blender. Sample time is an absolute film frame."""
import numpy as np
import bpy


def changed(values, tolerance=2.e-8):
    """Retain the incoming and outgoing edge of a hold, including short pauses."""
    flat = values.reshape(len(values), -1)
    active = np.max(np.abs(np.diff(flat, axis=0)), axis=1) > tolerance
    return np.r_[True, active] | np.r_[active, True]


def curve_for(owner, path, index):
    state = owner.animation_data
    for layer in state.action.layers:
        for strip in layer.strips:
            bag = strip.channelbag(state.action_slot)
            if bag is not None:
                for curve in bag.fcurves:
                    if curve.data_path == path and curve.array_index == index:
                        return curve
    raise ValueError(f'Missing channel {owner.name} · {path}[{index}]')


def trace(target, path, times, samples, *, hold=False):
    """Create channels for one property. Never replace existing action keys."""
    times = np.asarray(times).ravel()
    values = np.asarray(samples)
    if len(times) != len(values) or not len(times) or np.any(np.diff(times) <= 0):
        raise ValueError('Unordered track for '+path)
    if not np.isfinite(values).all():
        raise ValueError('Invalid motion for '+path)
    if path == 'rotation_quaternion':
        # Consecutive antipodal quaternions describe identical orientations.
        # Interpolation through the origin would introduce a single-frame turn.
        dots = np.einsum('ij,ij->i', values[1:], values[:-1])
        values = values * np.r_[1., np.cumprod(np.where(dots < 0., -1., 1.))][:, None]
    select = changed(values)
    times = times[select]
    values = values[select].reshape(len(times), -1)
    owner = target.id_data
    full_path = target.path_from_id(path) if target != owner else path
    if not owner.keyframe_insert(data_path=full_path, frame=float(times[0])):
        raise ValueError('Unable to seed '+full_path)
    choices = bpy.types.Keyframe.bl_rna.properties['interpolation'].enum_items
    method = 'CONSTANT' if hold else 'LINEAR'
    modes = np.full(len(times), choices[method].value, dtype='i4')
    for i, channel in enumerate(values.T):
        curve = curve_for(owner, full_path, i)
        points = curve.keyframe_points
        if len(points) != 1:
            raise ValueError(f'Duplicate channels in {owner.name} · {full_path}')
        if len(times) > 1:
            points.add(len(times)-1)
        points.foreach_set('co', np.column_stack((times, channel)).astype('f4').ravel())
        points.foreach_set('interpolation', modes)
        curve.update()
