"""One static Cycles exposure, from either of the physical cameras in the .blend."""
import sys
import argparse
from pathlib import Path
import bpy

here=Path(__file__).resolve().parents[3]
parser=argparse.ArgumentParser()
parser.add_argument('file')
parser.add_argument('--view',default='A')
parser.add_argument('--width',type=int,default=960)
parser.add_argument('--samples',type=int,default=8)
parser.add_argument('--out')
parser.add_argument('--cpu',action='store_true')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else None)
source=Path(args.file).resolve()
bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False)
scene=bpy.context.scene
prefs=bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type='METAL'
    prefs.get_devices()
    devices=[d for d in prefs.devices if d.type=='METAL']
    for d in prefs.devices:d.use=d.type=='METAL'
    if devices and not args.cpu:scene.cycles.device='GPU'
except (TypeError,ValueError):
    pass
print('Device',scene.cycles.device,'Objects',len(scene.objects),'Meshes',len(bpy.data.meshes),flush=True)
scene.render.threads_mode='FIXED'
scene.render.threads=4
scene.cycles.use_light_tree=False
scene.cycles.volume_step_rate=3.
scene.cycles.volume_max_steps=72
scene.render.use_simplify=True
scene.cycles.texture_limit_render='2048'
scene.cycles.max_bounces=3
scene.cycles.diffuse_bounces=1
scene.cycles.transparent_max_bounces=6
for material in bpy.data.materials:material.cycles.emission_sampling='NONE'
scene.camera=next(o for o in scene.objects if o.type=='CAMERA' and o.name.startswith(args.view))
scene.render.resolution_x=args.width
scene.render.resolution_y=args.width*9//16
scene.render.resolution_percentage=100
scene.cycles.samples=args.samples
scene.cycles.use_denoising=True
scene.cycles.use_adaptive_sampling=True
scene.render.image_settings.file_format='JPEG'
scene.render.image_settings.quality=96
scene.render.image_settings.color_depth='8'
scene.render.filepath=str(Path(args.out).resolve() if args.out else here / 'study/keylight' / (source.stem+'-'+args.view+'.jpg'))
bpy.ops.render.render(write_still=True)
print('Exposure',scene.render.filepath)
