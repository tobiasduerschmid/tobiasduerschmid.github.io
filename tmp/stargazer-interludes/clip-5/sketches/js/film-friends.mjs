import * as T from '/three/three.module.js';
import { facing, look } from './draft-kit.mjs';
import { onMarks, place, station } from './film-blocking.mjs';
import { put, moteField } from './film-forms.mjs';
import { swimmer } from './film-swimmers.mjs';
import { crookedLamp, lampGrip } from './film-lamp.mjs';
import { jewel } from './film-lensfish.mjs';

// The child's arm leads the small pendulum. The point fixed to the wrist
// is the same one used by the adult carriers, fitted to the shorter fingers.
export function childCarry(maker,lamp,t,tend,swing) {
  lamp.rotation.set(0,-.245+.041*Math.sin(.45*t),swing,'ZXY');
  const hold=lampGrip(lamp,maker.root,'child');
  hold.wrist=new T.Vector3(.423-.032*tend,-.296+.037*tend,-.873-.047*tend);
  hold.out=[1,-.33,-.04];
  maker.swim(1+.78*t,{energy:.17,left:.21+.28*tend,right:.81,held:{right:hold},
    gaze:[.176*tend,-.112*tend],cradle:{right:.094*tend},
    spread:.51+.4*tend,look:.24+.46*tend});
  maker.root.updateMatrix();
  lamp.position.copy(hold.wrist).applyMatrix4(maker.root.matrix).sub(hold.offset);
}

export const friends=tools=>onMarks('08',atTheWindow,tools);

async function atTheWindow(tools) {
  const newer=!new URLSearchParams(location.search).has('earlier');
  const {createReef}=await (newer ? import('./film-reef.mjs') : import('/js/reef.mjs'));
  const reef=await createReef(tools);
  const {scene,camera}=reef, home=put(scene,new T.Group());
  home.rotation.y=-2*Math.PI/3;
  const young=await swimmer(home,{number:3,child:.61,at:[-1.22,.29,8.44],nose:[.42,1,-.11],back:[-.32,.2,1],
    size:.765,build:[1.07,1.04,.92,1],posture:{energy:.12,left:.21,right:.81,held:{},spread:.5,look:.24}});
  const lamp=crookedLamp(home,[0,0,0],1.05);
  childCarry(young,lamp,0,0,0);
  const palm=lamp.position.clone().add(new T.Vector3(.052,.212,.01));
  const listener=await swimmer(home,{number:8,child:.81,at:[1.4,.43,8.74],nose:[.18,1,.16],back:[-.04,.1,1],
    size:.804,build:[.99,.94,1.04,1],posture:{held:{},energy:.41,right:.95,left:.18,spread:1,palm:.4,look:.45},phase:5.4});
  const skeptic=await swimmer(home,{number:14,child:1,at:[-.12,.01,8.87],nose:[-.43,1,-.28],back:[.58,.27,1],
    size:.602,build:[1.06,.73,1.05,1],posture:{held:{},energy:.31,left:.15,right:.12,bank:-.35,look:.65},phase:3.8});
  const fish=jewel(home,facing([2.80,1.36,8.89],[-1,-.28,.32],[0,1,.23],.55));
  put(home,new T.PointLight(0xffbd77,3.2,7),[-1.3,1.25,6.39]);
  const sea=put(home,new T.PointLight(0x90e9ff,47,10),[1.3,2.48,11.5]);
  const rim=put(home,new T.PointLight(0x70dffa,2,2.4),[1.96,1.92,9.31]);
  rim.userData.noHaze=true;
  moteField({parent:home,centre:[0,.5,8.9],extent:[6,4,3.5],count:1300,grain:.0026,
    light:(x,y,z)=>{const f=.33/(.18+(x-palm.x)**2+(y-palm.y)**2+(z-palm.z)**2);return [f+.026,f*.66+.052,.08+f*.32];}});
  home.updateMatrixWorld();
  const world=(x,y,z)=>new T.Vector3(x,y,z).applyMatrix4(home.matrixWorld).toArray();
  const day={hour:.854,sun:.014,light:1.05,bed:.96,lantern:.95,clear:.05,near:.04};
  // Give the operator's reflection and the shadow pass the authored view
  // before the last aperture adjustment in the common camera code.
  const {marks}=tools;
  const take=marks ? station(marks.view) : {
    eye:world(-1.85,-.05,13.2),aim:world(.045,.145,8.53),
    lens:{fov:37.5,aperture:.53,focus:4.72}
  };
  const edits=newer&&marks?.changes.length;
  // The three children and the lamp keep their poses. Only parts animated
  // by the original room can need their placements restored each draw.
  const group='s.'+scene.children.indexOf(home);
  const restore=edits&&marks.changes.some(edit=>edit.target!==group&&!edit.target.startsWith(group+'.'));
  if(edits)place(scene,marks);
  const players={home,maker:young,listener,skeptic,lamp,fish,sea};
  return {scene,camera,reef,players,dispose:reef.dispose,update(frame) {
    look(camera,take.eye,take.aim,take.lens);
    reef.update({...frame,name:'friends',time:31.5,beats:[]},{day});
    if(restore)place(scene,marks);
    Object.assign(scene.userData.look,{exposure:1.07,lampHaze:.108,haze:.1,bloom:.79,clarity:.88,vibrance:.44});
  }};
}
