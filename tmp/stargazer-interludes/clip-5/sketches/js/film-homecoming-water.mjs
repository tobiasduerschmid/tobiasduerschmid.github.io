// Gravity in the pressure bay. Every bead owns its birth, momentum and
// impact. The same event list drives the edit in Blender.
export const deck=-1.553;
const g=9.81,interval=.016;
const clamp=x=>Math.max(0,Math.min(1,x));

function random(seed){
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}

function sources(){
  const lips=[[-.312,-.959,.951],[.309,-.954,.945],[.092,-.958,.957],
    [-.116,-.941,.895],[.00,-.878,.55]];
  for(const sign of [-1,1]){
    for(const [x,y,z] of [[.987,-.65,.32],[1.052,-.652,.14],[1.098,-.65,-.24],
                     [.861,-.647,.213],[.178,-.779,.373],[.52,-.585,.34]]){
      lips.push([sign*x,y,z]);
    }
  }
  return lips;
}

export function runoff(index){
  const rand=random(6421+index*981),events=[];
  for(const [j,p] of sources().entries()){
    const flood=j===0||j===6||j===12||j===1;
    let t=-.58+.164*rand();
    const vx=.169*(rand()-.5),vz=.106+.081*rand();
    const head=(j===0?2.76:j===12?1.94:j===6?1.29:1.72)+.24*rand()-(index===1?0:.51);
    while(t<3.72){
      const stream=flood&&t<head;
      const radius=(stream?.013:.0041)+rand()*.0052;
      const at=[p[0]+(rand()-.5)*.013,p[1],p[2]+(rand()-.5)*.011];
      const u=stream?1.58+.117*Math.sin(26*t):.041+rand()*.28;
      const v=[vx+.026*rand(),-u,vz+.03*rand()];
      const path=(Math.sqrt(u*u+2*g*(at[1]-deck))-u)/g;
      events.push({at,v,t,path,radius,stream,source:j});
      t+=stream?interval:.116+(.09*Math.max(t,0)+.31)*rand();
    }
  }
  return events;
}

export function flight(event,age){
  const {at,v}=event;
  return [at[0]+v[0]*age,at[1]+age*(v[1]-.5*g*age),at[2]+v[2]*age];
}

export function fall(event,time){
  const age=time-event.t;
  if(event.stream||age<0||age>event.path)return;
  const speed=Math.abs(event.v[1]-g*age);
  const aspect=Math.min(.043,(1+speed*1.09)*event.radius);
  const width=event.radius/Math.sqrt(1+.334*speed);
  return {center:flight(event,age),size:[width,aspect,width]};
}

// Each jet is a single continuous skin. The same emitted parcels still own
// all the impacts, secondary drops and rings. Resolve the skin at fixed ages
// so a slow shutter and a backward seek see exactly the same shape.
function section(rows,time,age){
  const t=time-age;
  const k=Math.max(0,Math.min(rows.length-1,(t-rows[0].t)/interval));
  const i=Math.floor(k),a=rows[i],b=rows[Math.min(i+1,rows.length-1)];
  const u=k-i;
  const lerp=(x,y)=>x+u*(y-x);
  const [x,y,z]=flight(a,age),[p,q,r]=flight(b,age);
  const origin=-lerp(a.v[1],b.v[1]);
  const speed=origin+g*age;
  // As the column accelerates, area times speed stays constant.
  const radius=.76*lerp(a.radius,b.radius)*Math.sqrt(origin/speed);
  const wave=1.+.086*Math.sin(51*t+31*age)+.045*Math.sin(165*age-33*time);
  return [lerp(x,p),lerp(y,q),lerp(z,r),radius*wave];
}

function column(rows,time,count){
  const last=rows.at(-1);
  const age=Math.max(0,time-last.t);
  if(age>=last.path)return null;
  // The head has reached the pan before this shot starts. Intersect the
  // row of moving points with the deck rather than truncating to a parcel.
  let a=age,b=Math.min(.5,time-rows[0].t);
  for(let i=0;i<12;i++){
    const trial=(a+b)*.5;
    if(section(rows,time,trial)[1]>deck)a=trial;else b=trial;
  }
  const profile=[];
  for(let i=0;i<count;i++){
    const drift=(b-age)*i/(count-1);
    const ring=section(rows,time,age+drift);
    if(i===count-1)ring[1]=deck-.0005;
    const tail=clamp((time-last.t)/.035);
    ring[3]*=1.-tail*(1.-Math.sqrt(clamp(drift/.022)));
    profile.push(ring);
  }
  return profile;
}

export function streams(events,count=35){
  const lanes=new Map();
  for(const drop of events){
    if(!drop.stream)continue;
    if(!lanes.has(drop.source))lanes.set(drop.source,[]);
    lanes.get(drop.source).push(drop);
  }
  const release=[...lanes.values()];
  return time=>release.map(rows=>column(rows,time,count));
}

export function echo(event,time){
  const age=time-event.t-event.path;
  if(age<0||age>.57)return;
  const p=flight(event,event.path);
  const radius=.009+.305*Math.pow(age,.872);
  const power=Math.pow(1.-clamp(age/.57),2);
  if(event.stream&&Math.sin(72*event.t)<.57)return;
  const height=event.radius*power*.68;
  return {center:[p[0],deck+.0005,p[2]],size:[radius,height,radius]};
}

export function kick(event,time,ray){
  const age=time-event.t-event.path;
  if(age<0||age>.24)return;
  const h=(.604+event.radius*35.)*(1.+.23*Math.sin(33*event.t+ray*7));
  const y=age*(h-.5*g*age);
  if(y<0)return;
  const angle=event.t*592+ray*2.39996,p=flight(event,event.path);
  const r=.005+age*(.293+event.radius*34.);
  const w=.31*event.radius;
  return {center:[p[0]+r*Math.sin(angle),deck+y,p[2]+r*Math.cos(angle)],size:[w,1.43*w,w]};
}
