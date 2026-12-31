import {exposedScenes} from './motion.mjs';

// An arm and a handle rotating together can cross on the straight chord
// between frames, even if they stay apart along the actual arc. Re-pose the
// production scene inside suspect intervals, keeping the fine sweeps too.
// Retain exact frame and boundary contacts, which can depend on the velocity
// into the previous frame. Never join two shots or two different lenses.
export async function confirmInterval(start,end,current,sample){
  if(start==null||!current.contacts.some(c=>start<c.time&&c.time<end))return current.contacts;
  const steps=Math.max(4,Math.ceil((end-start)*120-1e-8));
  const lenses=exposedScenes(), witnesses=current.contacts.filter(c=>c.time<=start||c.time>=end);
  let previous=start;
  for(let i=0;i<=steps;i++){
    const time=i===steps?end:start+(end-start)*i/steps;
    const posed=await sample(time,previous,lenses);
    // A flower can be culled at the edge of the lens during the seek.
    // Require the actual two participants in their original lens instead
    // of treating an unrelated change in draw count as a failed contact.
    if(i===0||i===steps){
      for(const hit of current.contacts){
        if(!(start<hit.time&&hit.time<end))continue;
        if(!posed.includes(hit))throw Error('Scene changed during contact replay at '+time+' for '+hit.a+' and '+hit.b);
      }
    }
    if(i)for(const hit of posed.contacts){
      if(hit.time>start&&hit.time<end)witnesses.push(hit);
    }
    previous=time;
  }
  return witnesses;
}
