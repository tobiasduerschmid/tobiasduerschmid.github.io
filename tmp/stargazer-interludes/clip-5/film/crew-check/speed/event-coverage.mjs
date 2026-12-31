// From crew-check, node speed/event-coverage.mjs <capture.json> …
// This overlays the current acting track on saved successful submission times.
// It cannot tell us when the monitor presented a submitted frame.
import {readFileSync} from 'node:fs';
import '../../../sketches/tools/sets/lounge/modules.mjs';

const {loungeActing}=await import('/js/film-lounge-acting.mjs');
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const takes=read(new URL('../../../sketches/assets/clip5/faces/dialogue.json',import.meta.url));
const pose=loungeActing('sophia',takes.filter(t=>t.speaker.toLowerCase()==='sophia'));
const round=x=>Math.round(1000*x)/1000;
const cues=[['lipsMeet',.5],['blink',.8]];

// Report the full contiguous intervals, including two contacts separated
// by a brief reopening. Boundary time uncertainty is at most one grid step.
function windows(from,to){
  const active=new Map(),events=[];
  for(let tick=Math.ceil(from*240);tick<=to*240;tick++){
    const time=tick/240,p=pose(time);
    for(const [name,threshold] of cues){
      if(!(p[name]>threshold)){
        active.delete(name);
        continue;
      }
      if(!active.has(name)){
        const item={name,threshold,from:time,to:time,at:time,peak:p[name]};
        active.set(name,item);
        events.push(item);
      }
      const item=active.get(name);
      item.to=time;
      if(p[name]>item.peak){
        item.peak=p[name];
        item.at=time;
      }
    }
  }
  return events;
}

function sample(event,draws){
  const {name,threshold,from,to,peak,at}=event;
  // Use the exact time of each draw, including boundary draws that
  // just fell between two inspection samples.
  const seen=draws.filter(d=>d.time>=from-1/240&&d.time<=to+1/240&&d.pose[name]>threshold);
  const best=seen.reduce((top,d)=>!top||d.pose[name]>top.pose[name]?d:top,null);
  return {name,from:round(from),to:round(to),at:round(at),peak:round(peak),hits:seen.length,
    movie:best?round(best.time):null,sampled:best?round(best.pose[name]):null,
    audioAheadMs:best?Math.round(1000*(best.audio-best.time)):null};
}

for(const file of process.argv.slice(2)){
  const run=read(file);
  const unique=new Map();
  for(const d of run.draws){
    if(d.success&&!unique.has(d.time))unique.set(d.time,{...d,pose:pose(d.time)});
  }
  const frames=Array.from(unique.values());
  if(run.events.length||run.errors.length||frames.length!==run.stats.frames||frames.length<2)
    throw Error('Use a complete uninterrupted sample with a working player');
  const spans=windows(frames[0].time,frames.at(-1).time);
  const recorded=spans.map(w=>sample(w,frames));
  const count=name=>{
    const all=recorded.filter(v=>v.name===name);
    return {sampled:all.filter(v=>v.hits>0).length,total:all.length};
  };
  const gaps=frames.slice(1).map((v,i)=>v.time-frames[i].time);
  const offset=frames.map(v=>v.audio-v.time).sort((a,b)=>a-b);
  console.log(JSON.stringify({file,shot:run.shot,maxMovieGapMs:Math.round(1000*Math.max(...gaps)),
    medianAudioAheadMs:Math.round(1000*offset[Math.floor(offset.length/2)]),
    lips:count('lipsMeet'),blinks:count('blink'),recorded},null,2));
}
