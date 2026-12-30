// The physical lounge, practical lamps and fully articulated MetaHuman.
import * as T from '/three/three.module.js';
import { turning } from './film-opal.mjs';
import { model } from '/js/assets.mjs';
import { onMarks, place } from './film-blocking.mjs';
import { stage, still } from './film-light.mjs';
import { part, performer, readPose } from './film-actor.mjs';

function fitting(name, { color, light, rough, metal, alpha }) {
  const props = { name, userData:{ shipFitting:true }, color, metalness:metal, roughness:rough };
  if (alpha<1) Object.assign(props, { transparent:true, opacity:alpha, depthWrite:false });
  if (light) Object.assign(props, { emissive:color, emissiveIntensity:light });
  return new T.MeshStandardMaterial(props);
}

export function dress(scene, shapes) {
  const { groups, finishes, actor={}, origins } = shapes.about;
  const materials = new Map(Object.entries(finishes).map(([name, spec]) =>
    [name, name === actor.paint ? null : fitting(name, spec)]));
  for (const [name, props] of Object.entries(groups)) {
    if (Object.values(props).includes(actor.paint)) continue;
    const group = new T.Group();
    group.name = name;
    group.position.fromArray(origins[name] ?? [0,0,0]);
    scene.add(group);
    for (const [part, finish] of Object.entries(props)) {
      const material = turning(part, materials.get(finish));
      const prop = new T.Mesh(shapes[part], material), local = new T.Group();
      local.name = part;
      local.position.fromArray(origins[part]).sub(group.position);
      prop.position.fromArray(origins[part]).negate();
      local.add(prop);
      group.add(local);
    }
  }
}

export function practicals(scene, lamps, {ambient=true}={}) {
  for (const { name, at, tint, power, radius, group } of lamps) {
    const handle = scene.getObjectByName(group);
    const socket = new T.PointLight(tint, power, 4.5);
    socket.name = name;
    socket.position.set(...at).sub(handle.position);
    socket.userData.size = radius;
    handle.add(socket);
  }
  if(ambient)scene.add(new T.HemisphereLight(0x688fc1, 0x1f1a17, .18));
}

export const portrait = async tools => {
  const params=new URLSearchParams(location.search);
  if(params.has('compare')){
    const {comparison}=await import('./film-comparison.mjs');
    return comparison(tools,params);
  }
  return onMarks('03',acting,tools);
};

async function acting({renderer,capture,marks}) {
  const query=new URLSearchParams(location.search);
  const key=query.get('actor')||'sophia';
  const light={lamp:new T.Vector3(.186,1.227,.195),power:1};
  const [shapes,actor,take]=await Promise.all([
    model('film-lounge'),performer(key,{master:!!capture,light,withHair:!query.has('bald')}),part('03.json')
  ]);
  const shot=stage({density:0,near:.015,far:85,grade:{
    exposure:1,shade:.15,reach:.09,lampHaze:0,bloom:.83,warmth:.25,
    clarity:.38,vibrance:.14,vignette:.77,grain:.56
  }});
  dress(shot.scene,shapes);
  practicals(shot.scene,shapes.about.lamps);
  place(shot.scene,marks);
  const {eye,aim,focus,fov}=shapes.about.cameras[0];
  const room=still(shot,renderer,{eye,aim,lens:{fov,focus,aperture:.33},
    probe:[.04,1.38,.21],reflections:.23,release:actor.release});
  actor.root.position.set(-.012,1.442-actor.eyeCenter.y,.074-actor.eyeCenter.z);
  shot.scene.add(actor.root);
  const lens=room.update;
  room.update=frame=>{
    const pose=readPose(take,frame.time);
    if(query.has('yaw'))pose.yaw=Number(query.get('yaw'));
    if(query.has('shut'))pose.blink=1;
    actor.update(pose);
    lens(frame);
  };
  return room;
}
