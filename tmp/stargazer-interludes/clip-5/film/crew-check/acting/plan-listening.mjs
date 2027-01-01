// Writes sketches/js/film-lounge-listening.mjs (or the file named): when each of the four blinks, nods to what another said, and closes
// the eyes a little longer because something was understood. The moments come from the game's own planners (planBlinks, answeringNods);
// this tool only looks for the seed whose blinks spare the cuts, the middle of the shots (stills) and the stressed words.
//   nice -n 15 node --import ./sketches/tools/sets/lounge/modules.mjs [--import ./film/crew-check/acting/with-trial4.mjs] film/crew-check/acting/plan-listening.mjs <out.mjs>
import {readFileSync,writeFileSync} from 'node:fs';
const {planBlinks}=await import('/js/face-engine/blink-plan.mjs');
const {answeringNods}=await import('/js/face-engine/body-track.mjs');
const {hash}=await import('/js/face-engine/draw.mjs');
const {stress}=await import('/js/film-lounge-stress.mjs');
const {rests}=await import('/js/film-lounge-rests.mjs');
const {conversations,frames,blocking}=await import('../../../sketches/tools/sets/lounge/blocking.mjs');
const {casting}=await import('/js/film-dialogue.mjs');
const lines=JSON.parse(readFileSync(new URL('../../../sketches/assets/clip5/faces/dialogue.json',import.meta.url),'utf8')).sort((a,b)=>a.onset-b.onset);
const shots=conversations(),keys=Object.values(casting),stage=blocking();
// The stretches in which the lounge is on screen.
const spans=[[0,12.3],[12.3,25.3],[195.7,203.2],[526.6,547],[547,563.6],[563.6,578],[578,594],[594,620],[620,645],[645,671.2],[671.2,692.2]];
// "Understood": [who, when the lids are down, degrees of the nod]. After the end of a point, where the score says that it has arrived.
const understood=[
  ['captain',9.72,1.6],     // Sophia has read the question out; he has it
  ['sophia',20.12,2.2],     // "From the beginning, Sophia."
  ['malik',534.3,2.4],      // "That's all there is."
  ['captain',551.35,1.8],   // "We just missed them."
  ['sophia',563.95,1.8],    // "I'd have gone, too."
  ['mara',593.15,1.8],     // "Mara, can we get a probe down to that city?"
  ['malik',610.0,2.4],      // "First I'd like to know how it ends."
  ['captain',645.4,1.4],    // "And they were still here."
  ['malik',667.8,1.8],     // "… thirty years deep."
  ['captain',684.6,1.4]     // "Then where are they?"
];
// Where the eyes leap to something else (more than 7 degrees within .06 s).
const leaps=Object.fromEntries(keys.map(k=>[k,[]])),past={};
for(const {shot,time} of frames(shots,100)){
  stage.pose(shot,time);
  for(const key of keys){
    const {pose}=stage.actors[key],q=(past[key]??=[]),now=[time,pose.yaw+pose.eyeYaw,pose.nod+pose.eyeNod];
    q.push(now);if(q.length>7)q.shift();
    if(now[0]-q[0][0]<.09&&Math.hypot(now[1]-q[0][1],now[2]-q[0][2])>7&&!(time-(leaps[key].at(-1)??-9)<.4))leaps[key].push(q[0][0]);
  }
}
const out={},wide=t=>shots.some(s=>s.view!=='single'&&s.view!=='table'&&t>s.from&&t<s.from+s.duration),taken=[...understood.map(u=>u[1])];
for(const [n,key] of keys.entries()){
  const mine=lines.filter(l=>l.speaker.toLowerCase()===key),others=lines.filter(l=>l.speaker.toLowerCase()!==key);
  const stresses=mine.flatMap(l=>stress[l.n].beats.filter(b=>b[1]>.6).map(([t])=>l.onset+t)).sort((a,b)=>a-b);
  const pauses=[...mine.flatMap(l=>[...rests[l.n].map(([a])=>l.onset+a+.12),l.end+.16]),...others.flatMap(l=>[l.end+.22,...rests[l.n].map(([a])=>l.onset+a+.2)])].sort((a,b)=>a-b);
  const seen=shots.filter(s=>s.view==='single'?casting[s.person]===key:s.view!=='table');
  const long=understood.filter(([who])=>who===key).map(([,at,degrees])=>({at,degrees}));
  const blinks=[];
  for(const [from,to] of spans){
    const at=planned=>planned.map(b=>({...b,depth:1,shut:Math.max(.032,b.shut)})).filter(b=>!long.some(l=>Math.abs(l.at-b.at)<1.25));
    let best;
    for(let seed=1;seed<3000;seed++){
      const plan=at(planBlinks({start:from,end:to,seed:seed+n*1000,rests:pauses.filter(t=>t>from&&t<to),looks:leaps[key].filter(t=>t>from&&t<to),stresses,
        met:key==='sophia'?[[579.6,581.4]]:[]}));
      let bad=0;
      for(const s of seen){
        if(s.from>=to||s.from+s.duration<=from)continue;
        const a=s.from,d=s.from+s.duration,mid=(a+d)/2,a_=Math.max(a,from),d_=Math.min(d,to),inside=plan.filter(b=>b.at>a&&b.at<d);
        for(const b of plan){
          const open=b.at-b.closing,done=b.at+b.shut+1.12*b.opening;
          if(open<a+.02&&done>a)bad+=5;                       // under way at the cut into the shot
          if(open<d&&done>d-.03&&open>a)bad+=1;               // cut away with shut lids
          if(mid>open-.14&&mid<done+.14)bad+=5;               // a still from the middle shows shut eyes
        }
        // Long enough in the picture to be missed.
        const marks=[a_,...inside.map(b=>b.at),...long.filter(l=>l.at>a&&l.at<d).map(l=>l.at),d_].sort((x,y)=>x-y);
        for(let i=1;i<marks.length;i++)bad+=2.5*Math.max(0,marks[i]-marks[i-1]-(i===1||i===marks.length-1?1.7:3.9));
        for(let i=1;i<inside.length;i++)bad+=2*Math.max(0,2-(inside[i].at-inside[i-1].at)); // two within two seconds read as a flutter
        const rate=(marks.length-2)/((d-a)/60);
        if(d-a>4)bad+=.25*Math.max(0,rate-34);
      }
      for(const b of plan)for(const w of stresses)if(w>b.at-b.closing+.02&&w<b.at+b.shut+b.opening-.05)bad+=4;
      // Two people in one picture do not blink together.
      for(const b of plan)if(wide(b.at)&&taken.some(t=>Math.abs(t-b.at)<.24))bad+=3;
      if(!best||bad<best.bad)best={bad,plan,seed};
    }
    console.log(key,from,'seed',best.seed,'faults',best.bad.toFixed(2),best.plan.length,'blinks',(best.plan.length/((to-from)/60)).toFixed(0)+'/min');
    blinks.push(...best.plan.filter(b=>!blinks.some(o=>Math.abs(o.at-b.at)<.85)));
  }
  taken.push(...blinks.map(b=>b.at));
  const spoken=t=>mine.some(l=>t>l.onset-.7&&t<l.end+.1);
  const ends=others.flatMap(l=>stress[l.n].phrases.slice(1).map(p=>l.onset+p-.1).concat(l.end)).sort((a,b)=>a-b)
    .filter(t=>!spoken(t+.4)&&!long.some(l=>Math.abs(l.at-t)<2)&&spans.some(([a,b])=>t>a&&t<b));
  out[key]={blinks:blinks.map(b=>[b.at,b.closing,b.shut,b.opening].map(x=>+x.toFixed(3))),
    nods:answeringNods(3.1+n*7.7,ends.filter(e=>!spoken(e+.9))).map(({at,rise,degrees,again})=>[at,rise,degrees,again].map(x=>+x.toFixed(3))),
    understood:long.map(({at,degrees})=>[at,degrees])};
}
const row=(name,list)=>`    ${name}:[${list.map(v=>JSON.stringify(v)).join(',').replace(/(.{100,150}?\],)/g,'$1\n      ')}]`;
writeFileSync(process.argv[2],`// Generated by film/crew-check/acting/plan-listening.mjs with the game's own planners (js/face-engine/blink-plan.mjs, body-track.mjs).
// blinks: [second at which the lids are down, seconds of closing, shut, opening]. nods: answers of a listener to what was said,
// [second, rise, degrees, share of a second dip]. understood: [second, degrees], a long blink with a nod at the end of a point.
export const listening={
${keys.map(key=>`  ${key}:{\n${['blinks','nods','understood'].map(n=>row(n,out[key][n])).join(',\n')}\n  }`).join(',\n')}
};
`);
