// The last answer. Keys, moving vertices and skin transforms all come from
// the same native rig as film/blender/cast/seated/Carry.npz.
import * as T from '/three/three.module.js';
import {serviceLoop,pivotHeight} from './film-service-loop.mjs';
import {seatRail} from './film-seat-rail.mjs';
import {season} from './film-ship-finish.mjs';

import {motion,sample,part} from './film-hand-skin.mjs';

function traveller(actor,meta,bytes,base){
  const parts=meta.parts.map(row=>part(actor.clothes,row,bytes,meta.covered));
  const frames=new Float32Array(bytes,...meta.palette);
  const palette=new Float32Array(meta.stride);
  const rig=actor.clothes.parent;
  base.add(rig);
  return {
    place(index,weight){
      sample(frames,meta.stride,index,weight,palette);
      for(const piece of parts)piece.deform(palette);
      rig.position.y=0;
    },
    reset(){
      for(const piece of parts)piece.reset();
    },
    dispose(){
      for(const piece of parts)piece.dispose();
      actor.root.add(rig);
      base.removeFromParent();
    }
  };
}

function handle(lamp){
  const hinge=new T.Group();
  hinge.name='Service loop';
  hinge.position.set(0,pivotHeight,0);
  const loops=lamp.children.filter(piece=>piece.name.startsWith('Loop •'));
  if(!loops.length)throw new Error('The lamp has no service loop');
  lamp.add(hinge);
  for(const piece of loops){
    piece.position.sub(hinge.position);
    hinge.add(piece);
  }
  return {hinge,release(){
    for(const piece of loops){
      piece.position.add(hinge.position);
      lamp.add(piece);
    }
    hinge.removeFromParent();
  }};
}

// The battery housing has a deep undercut above its foot. When the base
// clears the table the lower lip catches the same blue window as the crown.
function housing(lamp,scene){
  const foot=lamp.getObjectByName('Power cell').children[0];
  const original=foot.material,metal=original.clone();
  metal.envMap=scene.environment;
  const table=lamp.position.y;
  return {
    expose(){
      if(original.machineStock)season(metal,original.machineStock);
      const open=T.MathUtils.smoothstep(lamp.position.y-table,0,.12);
      metal.metalness=T.MathUtils.lerp(original.metalness,.53,open);
      metal.roughness=T.MathUtils.lerp(original.roughness,.37,open);
      metal.envMapIntensity=T.MathUtils.lerp(scene.environmentIntensity,2.85,open);
      foot.material=metal;
    },
    reset(){foot.material=original;},
    dispose(){foot.material=original;metal.dispose();}
  };
}

// The inside surface of the laminated pane sits 73 mm behind the frame.
// A second, mirrored view of the same meshes is only seen through the pane.
function glass(scene,lamp){
  const plane=new T.Group(),image=lamp.clone();
  const materials=[];
  plane.name='Lamp in the glass';
  plane.scale.z=-1;
  plane.position.z=-2*(1.78+.073);
  plane.add(image);
  scene.add(plane);
  plane.visible=false;
  image.getObjectByName('Lamplight')?.removeFromParent();
  image.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const material=mesh.material.clone();
    material.transparent=true;
    material.depthWrite=false;
    material.opacity*=material.emissiveIntensity>1 ? .073 : .095;
    material.roughness=Math.max(.4,material.roughness);
    materials.push([material,material.opacity]);
    mesh.material=material;
  });
  const loop=image.getObjectByName('Service loop');
  return {
    show(hinge,t,eye){
      // A virtual image belongs behind the pane only from inside the cabin.
      const incidence=T.MathUtils.smoothstep(eye.z,-1.75,-1.29);
      const intensity=(.093+.907*T.MathUtils.smoothstep(t,4.24,5.807))*incidence;
      for(const [m,level] of materials)m.opacity=level*intensity;
      plane.visible=incidence>0;
      image.position.copy(lamp.position);
      image.quaternion.copy(lamp.quaternion);
      loop.rotation.copy(hinge.rotation);
    },
    hide(){plane.visible=false;},
    dispose(){plane.removeFromParent();for(const [m] of materials)m.dispose();}
  };
}

function atmosphere(scene,lamp,star){
  const plane=new T.PlaneGeometry(1,1);
  const make=(formula,mode)=>new T.Mesh(plane,new T.ShaderMaterial({
    uniforms:{strength:{value:1}},transparent:true,depthWrite:false,blending:mode,
    vertexShader:`
      varying vec2 lens;
      void main(){
        lens=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 lens;
      uniform float strength;
      void main(){
        float d=length(lens);
        ${formula}
      }`
  }));
  const halo=make(`
    float core=exp(-29.*d)*1.71 + .138*exp(-6.2*d);
    float lobe=exp(-abs(lens.y)*74.-abs(lens.x)*5.);
    gl_FragColor=vec4(vec3(1.,.44,.098)*(core+lobe*.05),strength*(1.-smoothstep(.78,1.,d)));`,T.AdditiveBlending);
  const shade=make(`
    float contact=.54*(1.-smoothstep(.40,.524,d))+.44*exp(-4.*d*d);
    gl_FragColor=vec4(.001,.001,.003,contact*strength);`,T.NormalBlending);
  shade.name='Lamp • Foot on the ledge';
  halo.name='Star • Glare through glass';
  shade.rotation.x=-Math.PI/2;
  shade.scale.setScalar(.309);
  halo.scale.setScalar(1.24);
  scene.add(shade);
  star.add(halo);
  const hide=()=>{shade.visible=halo.visible=false;};
  hide();
  return {hide,show(camera,t,level){
    halo.visible=true;
    halo.quaternion.copy(camera.quaternion);
    halo.material.uniforms.strength.value=level;
    shade.visible=t>5.38;
    shade.position.set(lamp.position.x,1.11215,lamp.position.z);
    const air=Math.max(0,lamp.position.y-1.112);
    shade.material.uniforms.strength.value=Math.exp(-air*44.);
  },dispose(){
    shade.removeFromParent();halo.removeFromParent();
    shade.material.dispose();halo.material.dispose();plane.dispose();
  }};
}

export async function carryLamp({scene,camera,actors,lamp,light,star}){
  const [meta,bytes]=await motion('carry',actors.sophia.clothes.userData.assets);
  const loop=serviceLoop(meta,bytes,actors.sophia.root),{mark}=loop;
  const actor=traveller(actors.sophia,meta,bytes,loop.carrier);
  const seat=seatRail(actors.sophia);
  const {hinge,release}=handle(lamp);
  const reflection=glass(scene,lamp),air=atmosphere(scene,lamp,star);
  const cell=housing(lamp,scene);
  const bulb=lamp.getObjectByName('Lamplight'),size=star.scale.clone();
  let index=0,weight=0,active=false;
  function prepare(frame){
    if(frame.number!==75){reset();return;}
    ({index,weight}=loop.place(frame.seconds,lamp));
    hinge.rotation.x=mark[15];
    light.star=mark[16];
    bulb.getWorldPosition(light.lamp);
  }
  function reset(){
    if(!active)return;
    active=false;
    seat(0);
    loop.reset();
    actor.reset();
    hinge.rotation.x=0;
    star.scale.copy(size);
    cell.reset();
    reflection.hide();
    air.hide();
  }
  return {prepare,loop,
    update(frame){
      if(frame.number!==75)return;
      active=true;
      seat(frame.seconds);
      actor.place(index,weight);
      star.scale.copy(size).multiplyScalar(mark[16]);
      cell.expose();
      loop.camera(camera);
      reflection.show(hinge,frame.seconds,camera.position);
      air.show(camera,frame.seconds,mark[16]);
    },
    dispose(){reset();actor.dispose();cell.dispose();reflection.dispose();air.dispose();release();}
  };
}
