"""Three returned survey probes. The next berth waits with its jaws open."""
import math
import bpy
from workshop import native
from assemble import group
from hardware import build, ORIGINS, PITCH, DOCK
from plates import survey
from optical_cell import build as optical_cell
from ship_finish import dress_fittings
from runoff import build as flowing_water


def build_docks():
    w=build(export=False)
    scene=w.scene
    dress_fittings(w.collections.values())
    # Keep one full editable set of modifiers and common finishes. Copies
    # of its mesh objects share data so an edit propagates to all four.
    bays=group(scene,'01 · Returned equipment')
    tools=bpy.data.collections.new('Cradle · Fittings')
    for collection in w.collections.values():
        tools.children.link(collection)
        scene.collection.children.unlink(collection)
    machines=list(survey())
    cells=optical_cell(scene)
    objectives=cells.current
    scene.collection.children.unlink(objectives)
    for i,at in enumerate([*ORIGINS,[2*PITCH,DOCK,-.09]]):
        number=i+1
        cradle=bpy.data.objects.new('Pressure lock %d'%number,None)
        cradle.instance_type='COLLECTION'
        cradle.instance_collection=tools
        cradle.location=native(at)
        bays.objects.link(cradle)
        if number>3: break
        rack=group(scene,'0%d · Probe %d'%(number+1,number))
        pivot=bpy.data.objects.new('Suspension %d'%number,None)
        rack.objects.link(pivot)
        pivot.location=native(at)
        pivot.rotation_euler.z=math.pi
        glass=bpy.data.objects.new('Objectives %d'%number,None)
        glass.instance_type='COLLECTION'
        glass.instance_collection=objectives
        glass.parent=pivot
        rack.objects.link(glass)
        for mesh in machines:
            part=bpy.data.objects.new('Survey %d · '%number+mesh.name,mesh)
            part.parent=pivot
            rack.objects.link(part)
    flowing_water(group(scene,'05 · Spray and standing water'),ORIGINS)
    return scene
