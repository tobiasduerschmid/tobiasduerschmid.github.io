// Begin inside the original optical system. As the lens backs out, the
// still-live recording is revealed to be playing in the ship's reading glass.
import * as T from '/three/three.module.js';
import {lastPage} from './film-lantern.mjs';
import {glassFrame,handTime,pullback} from './film-lounge-camera.mjs';
import {fade,between} from './film-architect-camera.mjs';
import {form} from './film-forms.mjs';

const [height,wide]=glassFrame;
export async function question(tools,scene,camera,pane){
  const {renderer,capture}=tools;
  const play=await lastPage(tools);
  const view=new T.WebGLRenderTarget(16,9,{type:T.HalfFloatType,
    minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true});
  const material=new T.MeshBasicMaterial({map:view.texture,transparent:true,depthWrite:false});
  const field=form(pane,new T.PlaneGeometry(wide,height),material,[0,0,.0047]);
  field.renderOrder=3;
  const viewSize=new T.Vector2();
  const front=pane.position.clone();
  const lookRoom={...scene.userData.look};
  const original={...lookRoom,...play.scene.userData.look,warmth:1,vignette:1,vibrance:0,grain:1};
  let last=-1;
  function animate(time,full){
    const before=renderer.getRenderTarget();
    renderer.getDrawingBufferSize(viewSize);
    const width=full?Math.max(640,Math.round(viewSize.x)):(capture?912:544);
    if(last===time&&width===view.width)return;
    last=time;
    view.setSize(width,Math.round(width*9/16));
    const phase=handTime(time);
    play.update({name:'question',seconds:phase*14,progress:phase,duration:14,
      time:372+time,fineness:tools.fineness??2});
    try{
      renderer.setRenderTarget(view);
      renderer.render(play.scene,play.camera);
    }finally{renderer.setRenderTarget(before);}
  }
  return {inner:play.inner,update(frame){
    const {time:t,cues,number,view}=frame;
    field.visible=view!=='single';
    const back=number===1?fade(cues.back,9.98,t):1;
    for(const key of Object.keys(lookRoom)){
      scene.userData.look[key]=between(original[key],lookRoom[key],fade(.02,.57,back));
    }
    if(!field.visible)return;
    animate(t,back<.48);
    material.opacity=1-.36*fade(.05,.7,back);
    material.color.setScalar(1+.153*back);
    if(number===1)pullback(camera,front,back);
  },dispose(){play.dispose();view.dispose();}};
}
