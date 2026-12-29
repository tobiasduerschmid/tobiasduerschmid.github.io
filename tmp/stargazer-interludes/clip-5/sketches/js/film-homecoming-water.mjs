// Gravity in the pressure bay. Every bead owns its birth, momentum and
// impact. The same event list drives the edit in Blender.
export const deck=-1.553;
const g=9.81;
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
      events.push({at,v,t,path,radius,stream});
      t+=stream?.016:.116+(.09*Math.max(t,0)+.31)*rand();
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
  if(age<0||age>event.path)return;
  const speed=Math.abs(event.v[1]-g*age);
  const aspect=event.stream?.0185*speed:Math.min(.043,(1+speed*1.09)*event.radius);
  const width=event.radius/Math.sqrt(1+.334*speed);
  return {center:flight(event,age),size:[width,aspect,width]};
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
