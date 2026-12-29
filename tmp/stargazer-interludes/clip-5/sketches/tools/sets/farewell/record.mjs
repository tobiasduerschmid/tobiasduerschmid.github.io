import {watch} from './curves.mjs';
import {company} from './cast.mjs';
import {models} from './models.mjs';

const schedule={
  '19':[19,22,209.52], '22':[22,254.18], '23':[253.13,25,261.18], '25':[25,27]
};

function store(){
  let size=0;
  const segments=[];
  function keep(data){
    const here=[size,data.byteLength];
    segments.push(data);size+=data.byteLength;
    return here;
  }
  function finish(){
    const blob=new Blob(segments),length=2**20;
    window.bundle=async i=>{
      const data=await blob.slice(i*length,(i+1)*length).arrayBuffer();
      return new Uint8Array(data).toBase64();
    };
    return {bytes:size,chunks:Math.ceil(size/length)};
  }
  return {keep,finish};
}

function frames(key,shots){
  const [a,b,cut]=schedule[key];
  const at=n=>n>100?n:shots.find(s=>s.number===n).from;
  const anchor=Math.ceil(at(19)*24)-1;
  const first=n=>Math.ceil(at(n)*24-1e-6)-anchor;
  const start=first(a),end=first(b)-1;
  const marks=shots.filter(s=>s.number>=19&&s.number<=26)
    .map(s=>({number:s.number,from:s.from,frame:first(s.number),title:s.title,cues:s.cues}));
  const steps=new Set([start,end]);
  for(let f=start;f<end;f+=4)steps.add(f);
  for(const {frame} of marks){
    if(frame>start&&frame<=end){steps.add(frame-1);steps.add(frame);}
  }
  if(cut){steps.add(first(cut)-1);steps.add(first(cut));}
  const samples=[...steps].sort((a,b)=>a-b);
  return {start,end,anchor,marks,samples};
}

function timeAt(shots,time){
  const shot=shots.findLast(s=>s.from<=time+1e-8);
  const seconds=time-shot.from;
  return {...shot,time,seconds,progress:seconds/shot.duration,fineness:2};
}

export function record(key){
  const {film,timeline:{scenes}}=window.live;
  const take=film.stage;
  const {camera,scene}=take;
  const {start,end,anchor,marks,samples}=frames(key,scenes);
  const log=watch(scene),payload=store(),cast=company(scene,key,payload.keep);
  const lenses=[];
  const extras=models(scene,key,payload.keep);
  for(const frame of samples){
    const time=(frame+anchor)/24;
    take.update(timeAt(scenes,time));
    camera.updateMatrixWorld(true);
    log.mark(frame);
    cast.mark(time,frame,frame===end);
    lenses.push([frame,camera.matrixWorld.toArray(),camera.fov,
      camera.userData.focus??6,camera.userData.aperture??0]);
  }
  return {key,start,end,anchor,marks,fps:24,lenses,extras,
    curves:log.finish(),...cast.data,...payload.finish()};
}
