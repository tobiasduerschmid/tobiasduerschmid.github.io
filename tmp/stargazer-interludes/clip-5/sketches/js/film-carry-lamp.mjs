// The last answer. Keys, moving vertices and skin transforms all come from
// the same native rig as film/blender/cast/seated/Carry.npz.
import * as T from '/three/three.module.js';
import {look} from './draft-kit.mjs';

import {motion,sample,part} from './film-hand-skin.mjs';

function traveller(actor,meta,bytes){
  const parts=meta.parts.map(row=>part(actor.clothes,row,bytes,meta.covered));
  const frames=new Float32Array(bytes,...meta.palette);
  const palette=new Float32Array(meta.stride);
  const rig=actor.clothes.parent,point=new T.Vector3(),turn=new T.Quaternion();
  const world=new T.Matrix4(),base=new T.Group();
  base.name='Sophia • Stand';
  base.matrixAutoUpdate=false;
  actor.root.add(base);
  base.add(rig);
  return {
    place(track,index,weight){
      sample(frames,meta.stride,index,weight,palette);
      for(const piece of parts)piece.deform(palette);
      actor.root.updateWorldMatrix(true,false);
      world.makeRotationFromQuaternion(turn.fromArray(track,4).normalize());
      world.setPosition(point.fromArray(track,1));
      base.matrix.copy(actor.root.matrixWorld).invert().multiply(world);
      base.matrixWorldNeedsUpdate=true;
      rig.position.y=0;
    },
    reset(){
      for(const piece of parts)piece.reset();
      base.matrix.identity();
      base.matrixWorldNeedsUpdate=true;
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
  hinge.position.set(0,.356,0);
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
    show(hinge,t){
      const intensity=.093+.907*T.MathUtils.smoothstep(t,4.24,5.807);
      for(const [m,level] of materials)m.opacity=level*intensity;
      plane.visible=true;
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
  const [meta,bytes]=await motion('carry');
  const actor=traveller(actors.sophia,meta,bytes);
  const {hinge,release}=handle(lamp);
  const reflection=glass(scene,lamp),air=atmosphere(scene,lamp,star);
  const bulb=lamp.getObjectByName('Lamplight'),size=star.scale.clone();
  const track=new Float32Array(bytes,...meta.track),lens=new Float32Array(bytes,...meta.lens);
  const mark=new Float32Array(17),dolly=new Float32Array(9);
  const eye=dolly.subarray(0,3),aim=dolly.subarray(3,6);
  let index=0,weight=0,active=false;
  function prepare(frame){
    if(frame.number!==75)return;
    const t=T.MathUtils.clamp(frame.seconds,0,meta.duration);
    index=Math.min(Math.floor(t*meta.fps),meta.count-2);
    while(index<meta.count-2&&track[(index+1)*17]<t)index++;
    while(index>0&&track[index*17]>t)index--;
    const a=track[index*17],b=track[(index+1)*17];
    weight=T.MathUtils.clamp((t-a)/(b-a),0,1);
    sample(track,17,index,weight,mark);
    lamp.position.fromArray(mark,8);
    lamp.quaternion.fromArray(mark,11).normalize();
    hinge.rotation.x=mark[15];
    bulb.getWorldPosition(light.lamp);
  }
  function reset(){
    if(!active)return;
    active=false;
    actor.reset();
    hinge.rotation.x=0;
    star.scale.copy(size);
    reflection.hide();
    air.hide();
  }
  return {prepare,
    update(frame){
      if(frame.number!==75){reset();return;}
      active=true;
      prepare(frame);
      actor.place(mark,index,weight);
      star.scale.copy(size).multiplyScalar(mark[16]);
      reflection.show(hinge,frame.seconds);
      sample(lens,9,index,weight,dolly);
      look(camera,eye,aim,{fov:dolly[6],aperture:dolly[7],focus:dolly[8]});
      air.show(camera,frame.seconds,mark[16]);
    },
    dispose(){reset();actor.dispose();reflection.dispose();air.dispose();release();}
  };
}
