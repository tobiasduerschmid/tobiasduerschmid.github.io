"""Pressure cabin, chair hardware and the optical pickup on the table.

The production model uses the same metres and +Y vertical as the portrait.
The characters are placed independently, so seats, pans and foot supports
stay adjustable even in the real-time release.
"""
from pathlib import Path
import sys
from math import sin, cos, pi

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy
import numpy as np
from studio import Set, FILM, TAU, UP, FORWARD, cells, native
from handles import grouping
from lounge import finishes
from pack import pack
from film_surface import polish
from provisions import living_quarters


def palette(s):
    finishes(s)
    s.material('Quilt', 0x374e6b, rough=.78, grain=580)
    s.material('Binding', 0x998972, rough=.71, grain=370)
    s.material('Slub', 0x597281, rough=.9, grain=860)
    s.material('Night alloy', 0x283444, rough=.34, metal=.68, grain=360)
    s.material('Cold white', 0x89bfff, rough=.41, light=2.1)
    s.material('Panel ice', 0x7cf7ff, rough=.25, light=1.83)
    s.material('Cord • supply', 0x944329, rough=.62, grain=270)
    s.material('Cord • earth', 0xa68956, rough=.61, grain=170)
    s.material('Worn ivory', 0xb1b7ad, rough=.62, metal=.14, grain=260)
    s.material('Copper', 0xb66442, rough=.32, metal=.84, grain=475)
    s.material('Sapphire', 0x223157, rough=.15, metal=.34, grain=610)


def chairs(s):
    s.group('11 • Foot support')
    s.turn('Pedestal', 'Night alloy', [0,0,.063], [
        (0,0), (.221,0),(.219,.031),(.204,.042),(.123,.052),(.069,.086),
        (.068,.457),(.076,.473),(.077,.487),(.084,.489),(0,.49)], count=56)
    for h in [.035,.164,.213,.471]:
        s.hoop('Stop', 'Clear steel', [0,h,.063], .202 if h<.04 else .069, .004, count=36)
    s.bar('Heel plate', 'Blue alloy', [0,.13,.463], (.485,.045,.485), radius=.021)
    for row in range(13):
        s.bar('Non-slip', 'Rubber', [0,.154,.26+row*.034], (.434,.008,.013))
    for x in [-.144,.144]:
        s.bar('Bracket', 'Night alloy',[x,.064,.44],(.037,.126,.331),radius=.014)
    s.group('12 • Seat pan')
    s.turn('Piston', 'Clear steel', [0,0,.063], [
        (.041,-.233), (.041,-.16), (.062,-.142), (.062,-.104), (.129,-.09)],count=32)
    s.bar('Underside','Night alloy',[0,-.081,.062],(.451,.041,.426),radius=.017)
    s.bar('Cushion','Quilt',[0,-.036,.061],(.478,.072,.438),radius=.036)
    for x in [-.229,.229]:
        s.bar('Corded welt','Slub',[x,-.028,.061],(.017,.009,.41))


def table_speaker(s):
    s.group('13 • Kite')
    base = np.array([.824,.983,.12])
    s.turn('Pickup case','Night alloy',base,[
        (0,0),(.081,0),(.083,.003),(.079,.009),(.069,.015),(.061,.016),
        (.059,.014),(.039,.014),(.034,.01),(0,.01)])
    for i,r in enumerate([.081,.069,.052,.031]):
        s.hoop('Concentric pickup','Satin brass' if i==1 else 'Clear steel',
               base+[0,[.0045,.013,.014,.011][i],0],r,.0011)
    s.turn('Convex sapphire','Sapphire',base,[
        (.032,.01),(.031,.014),(.027,.016),(.023,.017),(.015,.0185),(0,.019)])
    s.hoop('Recessed diffuser','Panel ice',base+[0,.0146,0],.036,.0017)
    # Irregular highlights from milled perforations across the diaphragm.
    for j in range(3):
        n = 61+j*6
        for i in range(n):
            a=(i+.5*(j%2))*TAU/n
            r=.0415+j*.0041
            s.turn('Perforation','Rubber',base+[r*cos(a),.01402,r*sin(a)],
                   [(.00121,0),(.00091,.00018),(0,.00021)],count=7)
    for i in range(12):
        x = TAU*i/12
        s.turn('Keeper','Clear steel',base+[.064*cos(x),.016,.064*sin(x)],
               [(.00194,0),(.00148,.0003),(0,.00034)],count=10)


def shell(s):
    s.group('10 • Pressure cabin')
    s.material('Shaded diffuser',0x89bfff,rough=.41,light=.164)
    for side,wall in [(1,-1.524),(-1,2.901)]:
        s.bar('Insulation','Rubber',[wall-.087*side,1.49,.52],(.17,3.04,4.8))
        for j in range(7):
            z=-1.419+j*.677
            skin='Blue alloy' if j in (2,3,5) else 'Night alloy'
            s.bar('Pressure plate',skin,[wall,1.52,z],(.059,2.74,.644),radius=.029)
            for y in [.254,.911,2.047,2.77]:
                for at in [-.274,.274]:
                    s.turn('Flush countersink','Clear steel',[wall+side*.03,y,z+at],
                           [(.014,0),(.012,.002),(.01,.004),(.007,.003),(0,.003)],
                           axis=[side,0,0],count=12)
            for y in [.502,2.589]:
                s.bar('Access','Rubber',[wall+side*.042,y,z],(.039,.531,.505),radius=.017)
                s.bar('Door',skin,[wall+side*.051,y,z],(.046,.493,.475),radius=.016)
                for h in range(5):
                    s.bar('Vent','Rubber',[wall+side*.074,y-.07+h*.031,z],(.008,.012,.34))
        for y in [.187,.925,2.108,2.893]:
            s.bar('Stiffener','Night alloy',[wall+side*.04,y,.52],(.151,.117,4.72),radius=.034)
            s.bar('Bullnose','Clear steel',[wall+side*.118,y,.52],(.01,.017,4.69))
        for z in [-1.12,-.44,.915,2.26]:
            p = [wall+side*.18,2.15,z]
            s.bar('Sconce','Night alloy',p,(.137,.162,.54),radius=.041)
            shade='Shaded diffuser' if side<0 else 'Cold white'
            s.bar('Lamp',shade,np.array(p)+[.021*side,-.08,0],(.078,.012,.42))
        for z in [-1.12,2.26]:
            s.bar('Rib','Blue alloy',[wall+side*.046,1.48,z],(.178,2.96,.132),radius=.054)
            path=[[wall+side*x,y,z] for x,y in [(.09,1.2),(.16,1.217),(.19,1.24),(.19,1.81),(.16,1.84),(.09,1.85)]]
            s.tube('Handhold','Clear steel',path,.021,count=18)
            s.tube('Grip','Rubber',path[2:4],.024,count=18)
    for j in range(8):
        z=-1.45+.565*j
        s.bar('Ceiling','Night alloy',[.689,2.988,z],(4.48,.106,.557),radius=.033)
        s.bar('Walking deck','Blue alloy',[.689,-.042,z],(4.48,.08,.557),radius=.025)
    for x in [-.219,1.597]:
        s.bar('Roof lamp','Cold white',[x,2.908,.651],(.086,.037,2.77),radius=.013)
    s.bar('Aft wall','Blue alloy',[.689,1.49,2.948],(4.66,3.01,.16),radius=.052)
    for i in range(5):
        x=-.87+i*.774
        s.bar('Aft cover','Night alloy',[x,1.62,2.846],(.741,1.84,.087),radius=.043)
    s.light('Bench light',[2.47,1.93,.955],0x8cc5ff,6.1,.67,.235,aim=[2.82,1.36,.94])
    s.light('Service return',[-1.14,1.952,.17],0x79aff6,5.25,.69,.243,aim=[-1.5,1.49,.28])
    s.light('Cabin return',[.91,2.681,.47],0xc5d3ed,5.24,.57,.61,aim=[.69,1.16,.33])


def instruments(s):
    s.group('14 • Cable bay')
    for j in range(3):
        z = -.615+j*.536
        s.bar('Cable tray','Rubber',[-1.445,1.479,z],(.102,.984,.505),radius=.041)
        for i, y in enumerate([1.812,1.152]):
            s.bar('Connector bank','Blue alloy',[-1.356,y,z],(.132,.245,.467),radius=.026)
            for col in range(5):
                dz=z-.177+.089*col
                if not i:
                    s.bar('Indicator','Cabin amber' if (j+col)%3==0 else 'Panel ice',
                          [-1.2885,y+.066,dz],(.009,.013,.03))
                p=np.array([-1.29,y,dz])
                s.turn('Plug','Night alloy',p,[(.032,0),(.033,.018),(.03,.025),(.029,.045),(.017,.051)],
                       axis=[1,0,0],count=16)
                s.turn('Collar','Satin brass',p,[(.03,.026),(.031,.029),(.031,.035),(.029,.038)],
                       axis=[1,0,0],count=18)
        for i in range(5):
            t=np.linspace(0,1,34)
            curve=np.sin(pi*t)
            path=np.stack([-1.25+(.121+.011*(i+j))*curve**.54+.044*np.sin(4*pi*t)*curve,
                           1.812-.66*t+.059*np.cos(2*pi*t+pi*i*.28)*curve,
                           z-.177+.089*i+curve*(.054*np.cos(t*4.5+j)+.021*i)],axis=-1)
            s.tube('Power lead',['Cord • supply','Night alloy','Cord • earth','Rubber','Rubber'][i],path,.0129,count=12)
            s.tube('Ferrule','Clear steel',path[4:6],.014,count=12)
    for j in range(2):
        z=1.041+.414*j
        s.bar('Status','Night alloy',[-1.456,1.59,z],(.081,.518,.385),radius=.028)
        s.bar('Readout','Sapphire',[-1.412,1.677,z],(.016,.173,.286))
        for i in range(9):
            s.bar('Trace','Panel ice',[-1.402,1.671+.029*sin(i*1.311),z-.119+i*.03],(.005,.002+.036*abs(sin(i)),.009))
        for i in range(4):
            s.turn('Switch','Clear steel',[-1.408,1.45,z-.119+i*.08],
                [(.024,0),(.024,.019),(.019,.038),(.012,.04),(0,.04)],axis=[1,0,0],count=16)


def export_annex(s):
    bpy.context.view_layer.update()
    pivots={k:[0,0,0] for k in s.layout['groups'] if k!='01 • Sophia'}
    grouping(s,pivots)
    bpy.context.view_layer.update()
    del s.layout['groups']['01 • Sophia']
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(FILM / 'Cabin.blend'), compress=True)
    # The native file keeps individual screws. Batch by material for playback.
    meshes,groups={},{}
    deps=bpy.context.evaluated_depsgraph_get()
    for name,props in s.layout['groups'].items():
        groups[name]={}
        for mat in dict.fromkeys(props.values()):
            title=name[:2]+' • '+mat
            points,faces=[],[]
            offset=0
            for key,value in props.items():
                if mat!=value:
                    continue
                src=s.objects[key].evaluated_get(deps)
                mesh=src.to_mesh()
                mesh.transform(src.matrix_world)
                mesh.calc_loop_triangles()
                v=np.empty(len(mesh.vertices)*3,dtype=np.float32)
                mesh.vertices.foreach_get('co',v)
                i=np.empty(len(mesh.loop_triangles)*3,dtype=np.int32)
                mesh.loop_triangles.foreach_get('vertices',i)
                points.append(v.reshape(-1,3))
                faces.append(i.reshape(-1,3)+offset)
                offset+=len(mesh.vertices)
                src.to_mesh_clear()
            data=bpy.data.meshes.new(title)
            data.from_pydata(np.concatenate(points).tolist(),[],np.concatenate(faces).tolist())
            data.polygons.foreach_set('use_smooth',np.ones(len(data.polygons),bool))
            obj=bpy.data.objects.new(title,data)
            s.scene.collection.objects.link(obj)
            groups[name][title]=mat
            meshes[title]=obj
    s.layout['groups']=groups
    s.layout['origins']={title:[0,0,0] for title in meshes}
    bpy.context.view_layer.update()
    pack('film-annex',meshes,about=s.layout)
    polish('film-annex',[])


if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    stage=Set()
    palette(stage)
    chairs(stage)
    table_speaker(stage)
    shell(stage)
    instruments(stage)
    living_quarters(stage)
    export_annex(stage)
