// A lens is held at six points, like the nacre in the walls of the
// observatory. The catches stay in the room when the models go dark.
import * as T from '/three/three.module.js';
import {form,hoop,oval,pose,put,scatter,tau,turn,vec} from '../film-forms.mjs';
import {fade} from '../film-architect-camera.mjs';

function tube(points,sections,radius) {
  const line=new T.CatmullRomCurve3(points.map(p=>vec(...p)));
  return new T.TubeGeometry(line,sections,radius,6);
}

// The camera is inside the cylindrical catalogue. One large instance
// bound would draw its entire back half on every glass and colour pass.
// Keep the complete workshop for Blender and choose copies afresh for
// each live view, including reflection cameras. All fittings of one
// lens fit inside a 1.18 m ball, with space for the curved return arms.
function visibleSockets(scene,mount,lenses) {
  const forms=mount.children.map(mesh=>{
    mesh.computeBoundingSphere(); // the full, view-independent room
    return {mesh,all:mesh.instanceMatrix.array.slice(),stride:mesh.count/lenses.length};
  });
  const bounds=lenses.map(m=>new T.Sphere(vec().setFromMatrixPosition(m),1.18));
  const order=new Uint16Array(lenses.length);
  const frustum=new T.Frustum(),view=new T.Matrix4();
  let previous=-1;
  function select(area) {
    let count=0,change=false;
    for(let i=0;i<bounds.length;i++){
      if(area&&!area.intersectsSphere(bounds[i]))continue;
      if(order[count]!==i)change=true;
      order[count++]=i;
    }
    if(!change&&count===previous)return;
    previous=count;
    for(const {mesh,all,stride} of forms){
      const size=16*stride;
      for(let i=0;i<count;i++){
        const start=size*order[i];
        mesh.instanceMatrix.array.set(all.subarray(start,start+size),size*i);
      }
      mesh.count=count*stride;
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
  const before=scene.onBeforeRender;
  scene.onBeforeRender=function(renderer,room,camera,target){
    before.call(this,renderer,room,camera,target);
    if(camera.isArrayCamera)return select();
    view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mount.matrixWorld);
    select(frustum.setFromProjectionMatrix(view,camera.coordinateSystem,camera.reversedDepth));
  };
  mount.userData.onStage=()=>{select();return mount;};
}

// In the native workshop a self-lit surface takes its radiance from the
// material. Unpack the colours only at handoff, sharing the original glass.
function nativeSpectrum(pins) {
  if(!pins.visible||!pins.instanceColor)return null;
  const row=new T.Group();
  row.name=pins.name;
  row.matrix.copy(pins.matrix);
  for(let i=0;i<pins.count;i++){
    const pin=new T.Mesh(pins.geometry,pins.material.clone());
    pins.getColorAt(i,pin.material.color);
    pins.getMatrixAt(i,pin.matrix);
    pin.matrixAutoUpdate=false;
    row.add(pin);
  }
  return row;
}

function recesses(scene,{mat,facets}) {
  const models=scene.getObjectByName('Working models');
  const glass=scene.getObjectByName('Blown glass');
  const {phase,tint}=models.geometry.attributes;
  const mount=put(scene,new T.Group());
  mount.name='Sockets in the simulation wall';
  const lenses=[],clasps=[],witnesses=[];
  const placing=new T.Matrix4();
  const lower=pose([0,-.965,-.096]);
  for(let i=0;i<glass.count;i++){
    glass.getMatrixAt(i,placing);
    const base=new T.Matrix4().extractRotation(placing).copyPosition(placing);
    lenses.push(base);
    witnesses.push(base.clone().multiply(lower));
    for(let k=0;k<6;k++)clasps.push(base.clone().multiply(new T.Matrix4().makeRotationZ(k*tau/6)));
  }
  scatter(mount,new T.TorusGeometry(.98,.028,6,60).translate(0,0,-.027),mat.dark,lenses);
  scatter(mount,new T.TorusGeometry(.937,.009,5,60).translate(0,0,-.078),mat.gold,lenses);
  // A return arm carries the glass forward of the honeycomb. The two
  // curls touch the cell on either side of its point.
  for(const side of [-1,1]){
    scatter(mount,tube([[side*.242,1.099,.216],[side*.095,1.055,.104],
      [side*.044,1.011,-.042],[0,.929,-.09]],7,.019),mat.gold,clasps);
  }
  scatter(mount,new T.SphereGeometry(1,10,6).scale(.046,.088,.042).translate(0,.95,-.087),mat.dark,clasps);
  visibleSockets(scene,mount,lenses);
  const pins=scatter(mount,new T.SphereGeometry(1,12,8).scale(.085,.021,.029).translate(0,0,-.041),
    new T.MeshBasicMaterial(),witnesses);
  pins.name='Spectrum at the foot of each lens';
  pins.userData.onStage=nativeSpectrum;
  const colour=new T.Color();
  return ()=>{
    mount.position.copy(facets[0].position);
    const off=models.material.uniforms.off.value;
    pins.visible=off<1.16;
    if(!pins.visible)return;
    for(let i=0;i<pins.count;i++){
      const ends=phase.getW(i);
      const power=(1-fade(ends,ends+.14,off))*(.31+.56*phase.getZ(i));
      pins.setColorAt(i,colour.fromBufferAttribute(tint,i).multiplyScalar(power));
    }
    pins.instanceColor.needsUpdate=true;
  };
}

// The small secondary cages grip each quartz rod. Their counterweights
// run on the same axis as the rod and settle back under water resistance.
function shutters({cage,mat}) {
  const stems=cage.children.filter(group=>group.isGroup&&group.children.some(part=>
    part.geometry?.type==='LatheGeometry'&&part.geometry.parameters.segments===6));
  const axes=[],clips=[];
  for(const rod of stems){
    rod.updateMatrix();
    axes.push(rod.matrix.clone());
    for(let i=0;i<6;i++)clips.push(rod.matrix.clone().multiply(new T.Matrix4().makeRotationY(i*tau/6)));
  }
  const mounts=put(cage,new T.Group());
  mounts.name='Quartz focus carriages';
  // Only the ends of a rail bend. The straight stretch is long enough
  // for the entire travel of a bushed collar, including its end stops.
  const rail=tube([[0,1.562,.078],[0,1.483,.119],[0,1.445,.124],[0,1.425,.124],
    [0,1.185,.124],[0,1.17,.124],[0,1.12,.053]],25,.009);
  scatter(mounts,rail,mat.gold,clips);
  scatter(mounts,new T.TorusGeometry(.053,.011,7,24).rotateX(Math.PI/2).translate(0,1.119,0),mat.dark,axes);
  const bead=tube([[-.081,.006,.14],[-.039,-.011,.144],[0,0,.148],
    [.039,.011,.144],[.081,.006,.14]],12,.011);
  const crowns=scatter(mounts,bead,mat.gold,clips);
  const sleeve=new T.LatheGeometry([[.0098,-.028],[.015,-.028],[.021,-.015],[.022,.007],
    [.017,.024],[.0098,.024],[.0098,-.028]].map(p=>new T.Vector2(...p)),12).translate(0,0,.124);
  const collars=scatter(mounts,sleeve,mat.dark,clips);
  const glass=scatter(mounts,new T.SphereGeometry(1,12,6).scale(.014,.026,.018).translate(0,0,.163),
    mat.amber,clips);
  const place=new T.Matrix4(),spring=new T.Matrix4();
  return (reach,pressure)=>{
    // The meter already incorporates the charge, firing and damped rebound.
    const at=1.294+.079*reach+.032*pressure;
    spring.makeTranslation(0,at,0);
    for(let i=0;i<clips.length;i++){
      place.multiplyMatrices(clips[i],spring);
      crowns.setMatrixAt(i,place);
      collars.setMatrixAt(i,place);
      glass.setMatrixAt(i,place);
    }
    crowns.instanceMatrix.needsUpdate=collars.instanceMatrix.needsUpdate=glass.instanceMatrix.needsUpdate=true;
  };
}

// Pressure drives the coloured sample up the glass capillaries. Preserve
// the native radius and the bulb at the bottom, and leave room below
// each top fitting as the shorter columns fill.
function sampler(tools) {
  const collector=tools.getObjectByName('Capillary sampler');
  const columns=[];
  collector.traverse(part=>{
    if(part.geometry?.type!=='LatheGeometry'||!part.material.isMeshBasicMaterial)return;
    const capillary=part.geometry.parameters.points;
    const foot=capillary[0].y,top=capillary.at(-1).y;
    const rise=Math.min(.088,-.13-top);
    columns.push({part,foot,factor:rise/(top-foot)});
  });
  return (pressure,returning)=>{
    for(const [i,{part,foot,factor}] of columns.entries()){
      const fill=.57*pressure+.43*fade(.084*i,.53+.084*i,returning);
      part.scale.y=1+factor*fill;
      part.position.y=foot*(1-part.scale.y);
    }
  };
}

// Fork the side switches' existing hidden struts onto their raised bronze
// bezels. Both branches approach from behind, clear of the hand on the lens.
function bezels(scene,mat) {
  const rims=scene.children.filter(o=>o.name==='Ignition bezel');
  const posts=scene.children.filter(o=>o.name==='Ignition support');
  for(const [i,rim] of rims.entries()){
    const post=posts[i];
    const path=post.geometry.parameters.path;
    const socket=rim.worldToLocal(post.localToWorld(path.getPointAt(1-.116/path.getLength())));
    const axis=Math.atan2(socket.y,socket.x);
    const r=rim.geometry.parameters.radius;
    for(const side of [-1,1]){
      const at=(angle,z)=>[r*Math.cos(axis+side*angle),r*Math.sin(axis+side*angle),z];
      form(rim,tube([socket.toArray(),at(.17,-.039),at(.31,-.022),at(.37,-.002)],12,.006),mat.dark);
    }
  }
}

// The meter hinge sits behind the rocking arm. A bent bracket carries the
// axle out to the pivot. Only the little cup below the glass moves with it.
function triggerSupport({meter:{lever,arm},mat}) {
  const dial=arm.parent,base=lever.position;
  dial.updateMatrix();
  const hinge=dial.children.filter(o=>o.material===mat.gold&&o.geometry?.type==='SphereGeometry')
    .map(o=>o.position.clone().applyMatrix4(dial.matrix))
    .sort((a,b)=>a.distanceToSquared(base)-b.distanceToSquared(base))[0];
  const knuckle=vec(hinge.x,base.y,base.z);
  const elbow=knuckle.clone().lerp(hinge,.64);
  elbow.y+=.014;
  const bracket=put(lever.parent,new T.Group());
  bracket.name='Trigger hinge';
  form(bracket,tube([hinge.toArray(),elbow.toArray(),knuckle.toArray()],10,.021),mat.dark);
  oval(bracket,mat.gold,knuckle.toArray(),[.027,.03,.03],20);
  const middle=knuckle.clone().lerp(base,.5);
  form(bracket,new T.CylinderGeometry(.017,.017,knuckle.distanceTo(base),18),mat.dark,
    middle.toArray()).rotation.z=Math.PI/2;
  const stem=lever.children.find(o=>o.material===mat.dark).geometry.parameters.path;
  const tip=stem.getPointAt(1);
  const cup=put(lever,new T.Group(),tip.toArray());
  cup.name='Trigger cup';
  cup.quaternion.setFromUnitVectors(vec(0,1,0),stem.getTangentAt(1));
  turn(cup,mat.dark,[[.008,-.167],[.017,-.156],[.016,-.117],[.022,-.089],
    [.037,-.076],[.035,-.067],[.025,-.061],[0,-.061]],20);
  for(const [r,y] of [[.017,-.15],[.036,-.073]]){
    hoop(cup,mat.gold,{radius:r,gauge:.003,segments:26,sides:6,at:[0,y,0]}).rotation.x=Math.PI/2;
  }
}

export function opticalBench(scene,apparatus) {
  const catalogue=recesses(scene,apparatus);
  const iris=shutters(apparatus);
  const read=sampler(apparatus.tools);
  bezels(scene,apparatus.mat);
  triggerSupport(apparatus);
  return (energy,receiver)=>{
    catalogue();
    iris(apparatus.meter.arm.rotation.z,apparatus.pressure.shock.material.opacity);
    read(energy,receiver);
  };
}
