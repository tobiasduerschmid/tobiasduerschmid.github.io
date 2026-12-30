// Whether anybody in the whirl of the film (shot 34) comes too near to anybody else, to the hull or to the lens.
//   node tools/film-whirl-touch.mjs [least distance in metres, .06] [step in seconds, .5]
// The bodies are those of tools/whirl-touch.py: clip 4's builder without its arms, moved line by line as in the shader of
// js/builder-stroke.mjs. The places come from js/film-whirl-courses.mjs, as in the film.
import './sets/lounge/modules.mjs';
import {readFileSync} from 'node:fs';
const {ROUND,strokeTable}=await import('/js/pair-stroke.mjs');
const {lanes,whirlCourses}=await import('/js/film-whirl-courses.mjs');
const {school}=await import('/js/whirl-scene.mjs');
const {sin,cos,abs,sign,max,min,floor,hypot}=Math;

const folder=new URL('../../borrowed/clip-4/assets/models/',import.meta.url);
const about=JSON.parse(readFileSync(new URL('builder.json',folder))), file=readFileSync(new URL('builder.bin',folder));
const parts=about.meshes.find(({name})=>name==='near0').attributes;
const float=(part,i)=>file.readFloatLE(part.offset+4*i);
const seen=new Set(), body=[];
for(let i=0;i<parts.position.count;i++){
  let trunk=0;
  for(let k=0;k<4;k++)if(!file[parts.bones.offset+4*i+k])trunk+=file[parts.held.offset+4*i+k]/255;
  const p=[0,1,2].map(k=>float(parts.position,3*i+k)), key=p.map(x=>x.toFixed(3)).join();
  if(trunk>.99&&!seen.has(key)){seen.add(key);body.push(p);}
}

const {data}=strokeTable().image, rowsOfTable=data.length/4;
function beat(t,column){
  const r=((t/ROUND)%1+1)%1*rowsOfTable, low=floor(r), k=r-low;
  return data[4*(low%rowsOfTable)+column]*(1-k)+data[4*((low+1)%rowsOfTable)+column]*k;
}
const soft=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const AT=[.0694318,.3300095,.6699905,.9305682], SHARE=[.1739274,.3260726,.3260726,.1739274];

/** The points of one body in its own axes, half a wing span long 1. */
function posed({own,swim:{energy,bank,cradle}},number){
  const lot=n=>{const x=sin(number*12.9898+n*78.233)*43758.5453;return x-floor(x);};
  const about=(middle,spread,n)=>middle+spread*(2*lot(n)-1), head=1+about(0,.06,1), long=about(1,.09,2), deep=about(1,.06,3);
  const now=[0,1,2,3].map(k=>beat(own,k)), bend=bank*.3;
  return body.map(p=>{
    let [x,y,z]=p;
    const h=soft(-.42,-.62,z);
    x+=(x*head-x)*h; y+=(y*head-y)*h; z+=(-.5+(z+.5)*head-z)*h;
    z+=max(0,z-.7)*(long-1);
    z+=z*(deep-1)*soft(.12,.4,abs(x))*(1-h);
    const s=abs(x), side=sign(x), over=max(0,s-.05), turn=side*bank, holds=side<0?cradle.left:cradle.right;
    const slope=u=>holds*(.25*u+1.1*u*u)+soft(.03,.22,u)*((.16+.86*u)*beat(own-(.62*u*u+.2*u+.3*(z+.3))-.06*side,0)
      *(1-.85*soft(0,.25,abs(holds)))*energy*(1+.22*turn)+.1-.16*u+turn*.2*(1-.4*u));
    let q=[x,y,z];
    if(over){
      const end=slope(s), shoulder=soft(0,.06,over)*soft(-.69,-.53,z);
      let out=0, up=0;
      AT.forEach((at,k)=>{const a=slope(.05+over*at);out+=cos(a)*SHARE[k];up+=sin(a)*SHARE[k];});
      const wing=[side*(.05+over*out-y*sin(end)),over*up+y*cos(end),z+.06*s*s*end];
      q=q.map((v,k)=>v+(wing[k]-v)*shoulder);
    }
    const behind=max(0,z+.15), ahead=soft(-.35,-.95,z), tail=max(0,z-.55), loose=tail*tail/(tail+.55), then=beat(own-.42*behind,1);
    q[1]+=energy*(then+(.45*now[1]-then)*ahead+.1*now[3]*(z+.2)*(1-ahead)*soft(1.4,.4,z));
    q[2]-=energy*now[2];
    q[0]+=loose*(.085*sin(.71*own-1.9*tail)+.05*sin(1.13*own-3.1*tail+1.3));
    q[1]+=loose*(.055*sin(.59*own-2.2*tail+.8)+.03*sin(1.27*own-3.6*tail))-.035*loose;
    const along=z+.2, c=bend*along;
    return [q[0]*cos(c)+bend*.5*along*along*(1-c*c/12),q[1],q[2]-q[0]*sin(c)-c*c*along/6];
  });
}

/** Every body of the whirl at second T, in metres. */
export function bodies(courses,t){
  return courses.map((course,i)=>{
    const now=course(t), {place,nose,back,size}=now, side=nose.clone().cross(back);
    return posed(now,40+7*i).map(([x,y,z])=>['x','y','z'].map(k=>place[k]+size*(x*side[k]+y*back[k]-z*nose[k])));
  });
}
/** For each pair that comes nearer than LEAST: how near. */
export function gaps(all,least){
  const cells=new Map(), found=new Map(), cell=v=>v.map(x=>floor(x/least));
  all.forEach((points,i)=>points.forEach(p=>{const key=cell(p).join();if(!cells.has(key))cells.set(key,[]);cells.get(key).push([i,p]);}));
  for(const [key,points] of cells){
    const [a,b,c]=key.split(',').map(Number);
    for(let x=-1;x<2;x++)for(let y=-1;y<2;y++)for(let z=-1;z<2;z++){
      const others=cells.get([a+x,b+y,c+z].join());
      if(others)for(const [i,p] of points)for(const [j,q] of others)if(i<j){
        const d=hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
        if(d<least&&d<(found.get(i+' and '+j)??least))found.set(i+' and '+j,d);
      }
    }
  }
  return found;
}

if(process.argv[1]===new URL(import.meta.url).pathname){
  const [least=.06,step=.5]=process.argv.slice(2).map(Number), seconds=58, worst=new Map();
  const courses=whirlCourses({members:lanes(school.rows).map(row=>({row})),seconds});
  let hull=99, axis=99;
  for(let t=0;t<=seconds;t+=step){
    const all=bodies(courses,t);
    for(const [who,d] of gaps(all,least))if(d<(worst.get(who)?.d??9))worst.set(who,{d,t});
    all.forEach(points=>points.forEach(([x,y,z])=>{
      const r=hypot(x,z);
      hull=min(hull,(y<7?8.4+2*max(0,y)/7:10.4)-r);
      axis=min(axis,r);
    }));
  }
  console.log(`${worst.size} pairs nearer than ${least} m. Nearest to the hull ${hull.toFixed(2)} m, to the axis ${axis.toFixed(2)} m.`);
  for(const [who,{d,t}] of [...worst].sort((a,b)=>a[1].d-b[1].d).slice(0,30))console.log(`  ${who}: ${(100*d).toFixed(1)} cm at second ${t.toFixed(1)}`);
}
