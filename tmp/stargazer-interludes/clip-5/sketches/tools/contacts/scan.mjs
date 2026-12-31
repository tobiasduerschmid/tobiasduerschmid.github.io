import * as T from '/three/three.module.js';
import {scenes} from '/js/clip5-scenes.mjs';
import {film,fineness} from '/js/light-fineness.mjs';
import {inspect} from './inspect.mjs';
import {exposedScenes} from './motion.mjs';
import {exposures} from './sequence.mjs';
import {confirmInterval} from './interval.mjs';

// This is a geometry test. Keep scene selection, rigs and production
// cues live, but do not draw, record media or start an audio context.
export async function scan(run,{palettes,aliens,individual,actor,sampleOnly,live}){
  const renderer=new T.WebGLRenderer();
  renderer.setSize(256,144);
  renderer.render=()=>{};
  // Some sky and reflection passes bypass Three and issue raw draws,
  // even during scene construction. Skip rasterization on the display
  // context only. The swimmer feedback programs have their own context.
  const display=renderer.getContext();
  for(const method of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','drawRangeElements']){
    display[method]=()=>{};
  }
  const capture=live?undefined:{ultra:true,width:1920,fps:24,beforeSample:()=>true};
  const quality=fineness(renderer,capture);
  // The projector normally sets this on its lens pass. Some rigs follow
  // the shared level instead of taking it from the shot's frame.
  film.fineness=quality.best;
  const select=(ob,name)=>(!aliens||!ob.userData.seating)&&
    (!individual||!ob.isInstancedMesh)&&(!actor||name.includes(actor));
  const options={renderer,fineness:quality.best,rest:async()=>{},capture};
  const set=await scenes[run.scene](options);
  set.scene.userData.look??={};
  try {
    for(const segment of run.segments){
      const {shot}=segment;
      const lenses=exposedScenes(!sampleOnly);
      let poses=0,count=0,crossings=0,previous;
      async function sample(time,from,views){
        renderer.render=views.render;
        const seconds=time-shot.from;
        const frame={...shot,seconds,time,progress:seconds/shot.duration,fineness:quality.best,studio:false,beats:[]};
        set.select?.(frame);
        set.update(frame);
        let checked=0,solids=0;
        const contacts=[],histories=new Map();
        for(const [world,history] of views.frame(set.scene)){
          if(history)histories.set(world.id,history);
          const result=await inspect(world,frame,select,palettes,history,{external:aliens});
          checked+=result.checked;
          solids+=result.solids;
          for(const {a,b,point,span,fraction,triangles,keys} of result.hits){
            contacts.push({a,b,point,span,triangles,keys,layer:world.id,world:world.name||world.id,
              time:fraction===1?time:from+fraction*(time-from)});
          }
        }
        return {checked,solids,contacts,includes:hit=>histories.get(hit.layer)?.includes(hit.keys)};
      }
      for(const time of exposures(segment,!sampleOnly)){
        const from=sampleOnly?time:(previous??time);
        const result=await sample(time,from,lenses);
        const {checked,solids}=result;
        const hits=sampleOnly?result.contacts:await confirmInterval(previous,time,result,sample);
        crossings+=hits.length;
        for(const world of new Set(hits.map(c=>c.world))){
          await window.reportContacts({shot:shot.number,from,to:time,world,contacts:hits.filter(c=>c.world===world)});
        }
        poses++;
        count+=checked;
        previous=time;
        if(poses===1||poses%120===0)console.info('Shot',shot.number,'at',time.toFixed(3),'s,',checked,'performers,',solids,'solids');
      }
      await window.reportContacts({shot:shot.number,poses,count,crossings});
    }
  }finally{
    set.dispose?.();
    quality.dispose();
    renderer.dispose();
  }
}
