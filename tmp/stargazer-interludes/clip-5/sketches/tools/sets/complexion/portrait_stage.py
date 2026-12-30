"""Recover the portrait setup directly from the crew's production modules."""
import json
from math import radians, tan
from pathlib import Path
from typing import NamedTuple
import subprocess

import bpy

from coordinates import xyz
from native_action import gaze
from portrait_panel import emission_pattern


def studio(key, view):
    here = Path(__file__).resolve().parent
    modules = here.parent/'lounge'/'modules.mjs'
    query = here/'portrait.mjs'
    return json.loads(subprocess.check_output(['node', '--import', modules.as_uri(), query, key, view]))


def direct(member, centres, pose):
    for eye, centre, sign in zip(member.eyes[::-1], centres, (1., -1.), strict=True):
        yaw = pose['eyeYaw'] + sign*pose['convergence']
        gaze(member.rig, eye, centre, yaw, pose['eyeNod']+sign*pose.get('slant', 0.))


class Fixture(NamedTuple):
    label: str
    gain: float
    diameter: float = 1.
    half_angle: float | None = None


# Radiometric trim for Cycles. The centre, colour and source size continue to
# follow portraitStudio in both views. No rig or character drives any light.
KEY = Fixture('Key', 1.259, half_angle=28.)
FILL = Fixture('Fill', 1.941, half_angle=23.)
GOLD = Fixture('Warm collar', 1.733, .769, half_angle=11.2)
CYAN = Fixture('Cool collar', 2.56)
EDGE = Fixture('Temple', .417, 1.63)
RIM = Fixture('Rim', .88)
RETURN = Fixture('Bounce', .764)


def calibration(panel):
    if 'filament' in panel:
        return KEY if panel['at'][0] > 0. else FILL
    if 'angle' not in panel:
        return RETURN
    if panel['focus'][1] < 1.35:
        return GOLD if panel['at'][0] > 0. else CYAN
    return EDGE if panel['angle'] < 10. else RIM


def lighting(scene, aim, setup):
    """Install the portrait bench outside the portable crew collection."""
    scene.world = studio_world(setup['ambient'])
    for index, panel in enumerate(setup['panels'], start=1):
        fixture = calibration(panel)
        lamp = area_light(f'Studio • {index:02}', panel, fixture)
        obj = bpy.data.objects.new(lamp.name, lamp)
        scene.collection.objects.link(obj)
        obj.location = xyz(panel['at'])
        target = panel.get('focus', aim)
        # Grazing across the outside of each shoulder keeps the neck soft.
        if fixture == GOLD:
            target = (target[0], 1.319, target[2]-.053)
        elif fixture == CYAN:
            target = (target[0]*2.18, 1.245, target[2]-.075)
        elif fixture in (KEY, FILL):
            target = (target[0], target[1]+.019, target[2])
        obj.rotation_euler = (xyz(target)-obj.location).to_track_quat('-Z','Y').to_euler()
        obj.visible_camera = False


def area_light(label, panel, fixture):
    lamp = bpy.data.lights.new(label, 'AREA')
    lamp['Portrait role'] = fixture.label
    lamp.shape = 'DISK'
    lamp.size = 2.*panel['radius']*fixture.diameter
    lamp.color = panel['rgb']
    energy = 6.5*panel['power']*fixture.gain
    if 'filament' in panel:
        lamp.shape = 'RECTANGLE'
        lamp.size_y = lamp.size*.342
        lamp.size *= .782
        emission_pattern(lamp, panel['filament'])
    half_angle = fixture.half_angle or panel.get('angle')
    if half_angle:
        # Blender normalises flux when the barn doors close. Cancel this
        # gain so tightening a beam preserves the exposure at its centre.
        angle = radians(half_angle)
        lamp.spread = 2.*angle
        energy *= 1.-angle/tan(angle)
    lamp.energy = energy
    return lamp


def studio_world(ambient):
    """Dark velvet behind the subject, warm floor and cool overhead return."""
    world = bpy.data.worlds.new('Open set')
    if world.node_tree is None:
        world.use_nodes = True
    net = world.node_tree
    wall = next(n for n in net.nodes if n.type == 'BACKGROUND')
    wall.location = (40., 142.)
    next(n for n in net.nodes if n.type == 'OUTPUT_WORLD').location = (324., 142.)
    wall.inputs['Strength'].default_value = ambient
    coordinates = net.nodes.new('ShaderNodeTexCoord')
    coordinates.location = (-1170., 90.)
    split = net.nodes.new('ShaderNodeSeparateXYZ')
    split.location = (-946., 90.)
    net.links.new(coordinates.outputs['Generated'], split.inputs[0])

    def gradient(channel, limits, row):
        weight = net.nodes.new('ShaderNodeMapRange')
        weight.interpolation_type = 'SMOOTHSTEP'
        weight.location = (-745., row)
        net.links.new(split.outputs[channel], weight.inputs['Value'])
        weight.inputs['From Min'].default_value, weight.inputs['From Max'].default_value = limits
        color = net.nodes.new('ShaderNodeMixRGB')
        color.location = (-471. if channel == 'Z' else -228., row)
        net.links.new(weight.outputs[0], color.inputs[0])
        return color

    horizon = gradient('Z', (-.3, .43), -206.)
    horizon.label = 'Floor and ceiling'
    horizon.inputs[1].default_value = (.328, .347, .342, 1.)
    horizon.inputs[2].default_value = (1., 1.295, 1.655, 1.)
    rear = gradient('Y', (.23, .74), 167.)
    rear.label = 'Velvet backdrop'
    net.links.new(horizon.outputs[0], rear.inputs[1])
    rear.inputs[2].default_value = (.022, .054, .078, 1.)
    net.links.new(rear.outputs[0], wall.inputs['Color'])
    return world
