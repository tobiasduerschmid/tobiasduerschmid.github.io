// Before the last lights meet: risingShell's live structure, including all mirror openings.
// Then the reef an evening generation later, where only the waves show what the star does.
import * as T from '/three/three.module.js';
import {look} from './draft-kit.mjs';
import {grownTo,risingShell} from './near-shell.mjs';
import {stage} from './film-light.mjs';
import {vec} from './film-forms.mjs';

const heavens=new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationY(2.2)).elements;
const grade={sky:heavens,calm:.94,hems:1.12,starGain:.68,grain:1.28,vignette:0,exposure:1,
  corona:.22,halo:.24,glowing:.095,ribs:1.05,ember:.37,seams:.21,nights:.76};

function watch(rendererShell,camera,origin,radius,t,state){
  camera.updateMatrixWorld();
  const axis=[vec(),vec(),vec()];
  camera.matrixWorld.extractBasis(...axis);
  axis[2].negate();
  const eye=camera.position.clone().sub(origin).multiplyScalar(1/radius);
  rendererShell.paint(t+11,{...grade,eye:eye.toArray(),look:axis.map(a=>a.toArray()),
    focal:800*camera.projectionMatrix.elements[0],...state});
}

export async function gaps({renderer}){
  const {scene,camera}=stage({near:.1,far:4000,density:0,
    grade:{shade:0,bloom:.69,grain:.49,warmth:.28,vignette:.41,lampHaze:0,exposure:1.09}});
  const shell=await risingShell({renderer});
  const alternate=new URLSearchParams(location.search).get('angle')==='B';
  scene.add(shell.sheet);
  const centre=vec();
  return {scene,camera,dispose:shell.dispose,update({seconds:t,studio}){
    // Approach on a shallow diagonal. A single opening holds the same
    // side of the frame as the little hanging light in the next shot.
    const from=alternate?[215-5*t,69-4*t,156+3*t]:[184-15.14*t,55-3.4*t,267-7.6*t];
    look(camera,from,[2.63+2.82*t,-4+.65*t,1.27],{roll:.073-.018*t,fov:44.8-.52*t});
    camera.updateProjectionMatrix();
    if(!studio)watch(shell,camera,centre,100,t,{...grownTo(.84+.0014*t,[-.459,-.177,-.88]),
      ribs:1.19,seams:.32,ember:.45,nights:.89,halo:.314,corona:.245});
  }};
}

/** The evening city. The star itself hangs behind the waves (film-sea-light.mjs) and is counted there. Here is only the camera. */
export async function oldStar(tools){
  const {banquet}=await import('./film-garden.mjs');
  const garden=await banquet(tools);
  const {scene,camera}=garden;
  const alternate=new URLSearchParams(location.search).get('angle')==='B';
  const shafts=scene.getObjectByName('Garden | Water shafts');
  // The three pale lights of the strangers have not come yet, neither their beams nor what they throw into the water.
  if(shafts)shafts.visible=false;
  scene.traverse(part=>{if(/^Garden \| (First|Second|Third) light$/.test(part.name))part.visible=false;});
  const star=scene.userData.sun;
  function aboveRoofs(t){
    // Low over the roofs, so that the towers stand against the bright circle and the star has the middle of it.
    const from=alternate?[-1.14+.32*t,-15.1-.24*t,71-.61*t]:[17.7-.62*t,-15.9-.28*t,67.0-.40*t];
    look(camera,from,[6.1-.10*t,-.6-.55*t,38.0],{fov:51.4-.21*t,roll:-.032+.004*t,focus:29,aperture:.052});
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  return {scene,camera,dispose:garden.dispose,update(frame){
    // The reef culls towers and casts shadows while it updates. Give it
    // the taking lens before that work, including a directly sought frame.
    if(frame.studio)aboveRoofs(frame.seconds);
    else garden.update(frame,()=>aboveRoofs(frame.seconds));
    scene.userData.sun=star;
    Object.assign(scene.userData.look,{exposure:1.13,lampHaze:.09,bloom:.79});
  }};
}
