// A wrist settles, the index lifts or the hand closes. Holds cost no skinning.
import {motion,part,sample} from './film-hand-skin.mjs';
import {palm} from './film-hand-light.mjs';

async function hands(key,actor){
  const [[meta,bytes],surface]=await Promise.all([motion(key+'-hands'),motion(key+'-palms')]);
  const detail=palm(actor.clothes,...surface);
  const pieces=meta.parts.map(row=>part(actor.clothes,row,bytes));
  const times=new Float32Array(bytes,...meta.times);
  const holds=new Uint8Array(bytes,...meta.hold);
  const frames=new Float32Array(bytes,...meta.palette);
  const palette=new Float32Array(meta.stride);
  let index=0,applied=-1;
  return {
    update(frame){
      detail.hold(key==='sophia'&&frame.number===75?frame.seconds:0);
      // The travelling lamp uses the very same rest on its first frame.
      if(key==='sophia'&&frame.number===75){
        applied=-1;
        return;
      }
      const t=frame.time;
      while(index<times.length-2&&times[index+1]<t)index++;
      while(index>0&&times[index]>t)index--;
      const mix=holds[index]?0:Math.max(0,Math.min(1,(t-times[index])/(times[index+1]-times[index])));
      if(applied===index+mix)return;
      applied=index+mix;
      sample(frames,meta.stride,index,mix,palette);
      for(const piece of pieces)piece.deform(palette);
    },
    dispose(){
      for(const piece of pieces){piece.reset();piece.dispose();}
      detail.dispose();
    }
  };
}

export async function tableHands({actors}){
  const cast=await Promise.all(Object.entries(actors).map(([key,actor])=>hands(key,actor)));
  return {
    update(frame){for(const actor of cast)actor.update(frame);},
    dispose(){for(const actor of cast)actor.dispose();}
  };
}
