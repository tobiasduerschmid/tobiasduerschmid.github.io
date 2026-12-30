"""Keep the native rig's exposed skin in the same light as its calibrated face.

Loading an archived rig must not require SciPy or the original FBX sources.
"""
from pathlib import Path
import sys

SETS = str(Path(__file__).resolve().parents[1])
if SETS not in sys.path:
    sys.path.append(SETS)
from complexion.native_pigment import albedo


def match_neutral(key,head,body):
    """Refresh the untextured placeholders when an actor is appended to a new set."""
    pigment = (*albedo(key),1.)
    for obj in (head,body):
        for material in obj.data.materials:
            if not material or material.get('crew_slot') not in ('Skin','Body','Cartilage'):
                continue
            shader = material.node_tree.nodes.get('Principled BSDF') if material.use_nodes else None
            if shader and not shader.inputs['Base Color'].is_linked:
                material.diffuse_color = pigment
                shader.inputs['Base Color'].default_value = pigment
