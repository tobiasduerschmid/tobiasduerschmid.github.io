// Shot 37. The same 24 fps key poses drive both the centimetre-scale Blender
// scene and the player. Fractional samples on the recorder use quaternion slerp.
import * as T from '/three/three.module.js';
import { model } from '/js/assets.mjs';
import { look } from './draft-kit.mjs';
import { form,put,vec } from './film-forms.mjs';
import { stage } from './film-light.mjs';
import { amber } from './film-garden-amber.mjs';

const alternate=new URLSearchParams(location.search).get('angle')==='B';
function sun(scene,source){
  const {name,from_,to,power,tint,shadow}=source;
  const light=put(scene,new T.DirectionalLight(new T.Color(...tint),power),from_);
  light.name=name;
  put(scene,light.target,to);
  if(shadow){
    scene.userData.sun=light;
    light.castShadow=true;
    light.shadow.mapSize.set(shadow,shadow);
    light.shadow.normalBias=.0033;
    light.shadow.bias=-.000044;
    light.shadow.radius=1.94;
    Object.assign(light.shadow.camera,{left:-6.4,right:6.4,bottom:-5.1,top:5.1,near:.07,far:22.});
    light.shadow.camera.updateProjectionMatrix();
  }
}

function play(mesh,frames){
  const aux=vec(), q=new T.Quaternion();
  return (i,u)=>{
    const a=frames[i], b=frames[i+1];
    mesh.position.fromArray(a).lerp(aux.fromArray(b),u);
    mesh.quaternion.fromArray(a,3).slerp(q.fromArray(b,3),u);
    mesh.scale.fromArray(a,7).lerp(aux.fromArray(b,7),u);
  };
}

function dress(scene,model){
  const surfaces=new Map(),motions=[];
  for(const {mesh,label,frames} of model.about.actors){
    const paint=model.about.materials[mesh];
    if(!surfaces.has(paint.name))surfaces.set(paint.name,amber(paint));
    const part=form(scene,model[mesh],surfaces.get(paint.name));
    part.name='Garden | '+label;
    if(mesh==='Leaves')part.castShadow=part.receiveShadow=false;
    if(!frames.length)continue;
    if(frames.length===1){
      part.position.fromArray(frames[0]);
      part.quaternion.fromArray(frames[0],3);
      part.scale.fromArray(frames[0],7);
    }else motions.push(play(part,frames));
  }
  return motions;
}

export async function cicadas(){
  const shapes=await model('film-garden-cicadas'), {sky,lights,camera:marks}=shapes.about;
  const {scene,camera}=stage({back:new T.Color(...sky),near:.024,far:160,density:0,
    grade:{exposure:1.16,haze:0,lampHaze:0,shade:1.15,reach:.126,bloom:.84,clarity:.93,
      warmth:.91,vibrance:.22,vignette:.77,grain:.49}});
  // The far understory recedes into shaded olive, close bark stays warm.
  scene.fog=new T.FogExp2(0x1f2d1e,.022);
  const poses=dress(scene,shapes);
  for(const lamp of lights)sun(scene,lamp);
  scene.add(new T.HemisphereLight(0xd8e3ff,0x65432d,.24));
  return {scene,camera,update(frame){
    // The cut starts on the percussion before Kite speaks. Carry both
    // the lens and the insects through the entire insert at the same rate.
    const at=T.MathUtils.clamp(frame.progress,0,1)*(marks.length-1);
    const i=Math.min(marks.length-2,Math.floor(at)),u=at-i;
    for(const pose of poses)pose(i,u);
    const lens=marks[i].map((n,j)=>n+u*(marks[i+1][j]-n));
    const eye=vec(...lens),aim=vec(...lens.slice(3));
    const distance=eye.distanceTo(aim);
    if(alternate)eye.add(vec(1.133,-.916,.264));
    const focus=lens[7]+eye.distanceTo(aim)-distance;
    look(camera,eye.toArray(),aim.toArray(),{fov:lens[6],focus,aperture:lens[8]});
  }};
}
