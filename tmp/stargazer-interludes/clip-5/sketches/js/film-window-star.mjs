// Before the last lights meet, then from the reef an evening generation later.
// Both lenses see risingShell's live structure, including all mirror openings.
import * as T from '/three/three.module.js';
import {ease,look} from './draft-kit.mjs';
import {grownTo,risingShell} from './near-shell.mjs';
import {filmCurve} from './light-curve.mjs';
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
    grade:{shade:0,bloom:.57,grain:.53,warmth:.16,vignette:.4,lampHaze:0,exposure:1.07}});
  const shell=await risingShell({renderer});
  const alternate=new URLSearchParams(location.search).get('angle')==='B';
  scene.add(shell.sheet);
  const centre=vec();
  return {scene,camera,dispose:shell.dispose,update({seconds:t,studio}){
    const from=alternate?[215-5*t,69-4*t,156+3*t]:[163-11*t,56-3.4*t,265-6.3*t];
    look(camera,from,[-6+1.8*t,-4+.6*t,1.2],{roll:.08-.009*t,fov:45.6-.35*t});
    camera.updateProjectionMatrix();
    if(!studio)watch(shell,camera,centre,100,t,grownTo(.812+.0027*t,[-.45,-.25,-.9]));
  }};
}

// In the city the shell is seen above the rippling surface, through many
// metres of blue. Re-project from the exact eye so the tower occludes it.
function refracted(scene,shell,evening){
  const mat=new T.ShaderMaterial({
    defines:evening?{EVENING:1}:{},
    uniforms:{image:{value:shell.picture},toward:{value:vec()},extent:{value:.16},tide:{value:0}},
    depthWrite:false,side:T.BackSide,transparent:true,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec3 direction;
      varying vec4 clip;
      void main(){
        direction=position;
        clip=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      ${filmCurve}
      varying vec3 direction;
      varying vec4 clip;
      uniform sampler2D image;
      uniform vec3 toward;
      uniform float extent,tide;
      void main(){
        vec3 d=normalize(direction);
        float r=length(d-toward)/extent;
        if(r>1.7)discard;
        vec2 uv=.5+.5*clip.xy/clip.w;
        vec2 sea=d.xz/max(.1,d.y);
        vec2 drift=vec2(sin(47.*sea.x+11.*sea.y+.84*tide),cos(21.*sea.x+92.*sea.y-tide));
        uv+=.00075*drift+.00029*sin(247.*sea-.76*tide);
        vec3 source=undeveloped(pow(texture2D(image,uv).rgb,vec3(2.2)));
        vec3 warm=clamp(source,vec3(0.),vec3(8.5,5.9,3.25))*vec3(.69,.68,.75);
        #ifndef EVENING
          // In daylight only diffuse light reaches the garden through the shell.
          warm+=vec3(.19,.078,.023)*exp(-2.6*r*r);
        #endif
        gl_FragColor=vec4(warm,1.-smoothstep(1.,1.68,r));
      }`
  });
  const dome=new T.Mesh(new T.SphereGeometry(1,48,24),mat);
  dome.name='Starlight through water';
  dome.frustumCulled=false;
  dome.renderOrder=878;
  scene.add(dome);
  return (camera,from,radius,t)=>{
    const toward=mat.uniforms.toward.value.subVectors(from,camera.position);
    mat.uniforms.extent.value=radius/toward.length();
    toward.normalize();
    mat.uniforms.tide.value=t;
  };
}

function count(t){
  return [.78,1.62,3.54,4.38,5.22].reduce((n,at)=>
    n+ease(at-.19,at,t)*(1-ease(at+.16,at+.45,t)),0);
}

/** Stage the actual shell over the reef. Call update after the water clock
 * and lens. The optional fourth argument changes submerged attenuation. */
export async function observeStar(scene,tools,{at=[-25.81,24,-12],radius=12.4,evening=false}={}){
  const shell=await risingShell(tools);
  const under=refracted(scene,shell,evening),origin=vec(...at);
  const water=scene.children.find(ob=>ob.material?.uniforms?.lowSun)?.material.uniforms;
  return {origin,radius,shell,dispose:shell.dispose,update(camera,t,shut=0,attenuation=.06){
    if(water)water.sunlight.value.multiplyScalar(attenuation);
    const daylight=evening ? {} : {hideDisc:true,glows:0};
    watch(shell,camera,origin,radius,t,{shut,starGain:.25,nights:.07,...daylight});
    under(camera,origin,radius,t);
  }};
}

export async function oldStar(tools){
  const {banquet}=await import('./film-garden.mjs');
  const garden=await banquet(tools);
  const {scene,camera}=garden;
  const sun=await observeStar(scene,tools,{evening:true});
  const alternate=new URLSearchParams(location.search).get('angle')==='B';
  const shafts=scene.getObjectByName('Garden | Water shafts');
  // The pale beams pass behind us. The broad twilight is retained, while
  // the light at its centre now comes from the working Cathedral.
  if(shafts)shafts.visible=false;
  const water=scene.children.find(ob=>ob.material?.uniforms?.lowSun)?.material.uniforms;
  const moon=scene.userData.sun;
  return {scene,camera,dispose(){sun.dispose();garden.dispose?.();},update(frame){
    if(!frame.studio)garden.update(frame);
    if(water&&!frame.studio)water.lowSun.value*=.56;
    scene.userData.sun=moon;
    const t=frame.seconds;
    const from=alternate?[-1.14+.32*t,-15.1-.24*t,71-.61*t]:[20.7-.69*t,-15.2-.35*t,68.4-.42*t];
    look(camera,from,[7.44,-3.68-.874*t,36],{fov:49.9-.21*t,roll:-.032+.004*t,focus:29,aperture:.052});
    camera.updateProjectionMatrix();
    if(!frame.studio)sun.update(camera,t,.91*count(t));
    scene.userData.dimming=.91*count(t);
    Object.assign(scene.userData.look,{exposure:1.13,lampHaze:.09,bloom:.79});
  }};
}
