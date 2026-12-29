// Tapered castings and lighter stays share the same quadratic centreline.
// Read all the sockets from that curve. The stays then meet the castings
// exactly, including those on the far side of a leaning tower.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { landings, terrace, twist } from './gathering-towers.mjs';

export const routes=()=>({start:[],bend:[],end:[],trim:[],side:[]});

function socket([a,b,c],t,width){
  const u=1-t;
  return [0,1,2].map(i=>u*u*a[i]+2*t*u*b[i]+t*t*c[i]).concat(width);
}

export function arch(routes,[a,b,c],tint,glass=0,tip=0){
  const x=new T.Vector3().fromArray(a), y=new T.Vector3().fromArray(b), z=new T.Vector3().fromArray(c);
  const length=(2*x.distanceTo(z)+x.distanceTo(y)+y.distanceTo(z))/3;
  // A normal to the plane of the cast is perpendicular to every tangent.
  // For a straight piece, choose the less parallel of two reference axes.
  const chord=z.sub(x), normal=new T.Vector3().crossVectors(chord,y.sub(x));
  if(normal.lengthSq()<1e-8){
    const axis=Math.abs(chord.y)>.8*chord.length()?new T.Vector3(1,0,0):new T.Vector3(0,1,0);
    normal.crossVectors(chord,axis);
  }
  normal.normalize();
  routes.start.push(...a);routes.bend.push(...b);routes.end.push(...c);
  routes.trim.push(length,glass,tint,routes.start.length/4);
  routes.side.push(normal.x,normal.y,normal.z,tip);
}

// A crown has open water above it. Vaulted struts tie adjacent needles
// together lower down. Two-needle crowns carry a little saddle instead.
export function vaults(stays,ribs,{x,z,high,r,tint},upper){
  const n=ribs.length, two=n===2, gauge=.021*r;
  function tie(a,b,up,thick){
    const p=socket(a,.5,thick), q=socket(b,.5,thick);
    const curve=two?1:1+1.24*Math.sin(Math.PI/n)**2;
    const join=[x+curve*((p[0]+q[0])/2-x),(p[1]+q[1])/2+high*up,
      z+curve*((p[2]+q[2])/2-z),thick*.61];
    arch(stays,[p,join,q],tint);
  }
  for(let i=0;i<(two?1:n);i++){
    const a=ribs[i], b=ribs[(i+1)%n];
    tie(a,b,two?.28:.152,gauge);
    if(!upper) continue;
    const p=socket(a,.804,gauge*.77), q=socket(b,.804,gauge*.77);
    arch(stays,[p,[(p[0]+q[0])/2,(p[1]+q[1])/2-.122*high,(p[2]+q[2])/2,gauge*.65],q],tint);
  }
}

// The nearer terraces have pairs of exterior ribs. They straddle a
// window bay, meeting at the eave above it like the arches of the lamp.
export function buttresses(stays,ledges,site){
  const {x,z,y,bottom,lean,r,turn,tint,profile}=site;
  const bolt=(deck,bay,front)=>{
    const angle=deck.turn+bay*Math.PI/4;
    // The upper seat falls in a hollow, the lower one on a raised flute.
    const reach=deck.width*(front?1.015:.90);
    const level=deck.bottom+(deck.top-deck.bottom)*(front?.795:.276);
    return [deck.x+reach*Math.cos(angle),level,z+reach*Math.sin(angle),r*(front?.028:.022)];
  };
  const post=(h,reach,bay)=>{
    const angle=turn-twist*h+bay*Math.PI/4;
    return [x+lean*h*h+r*reach*Math.cos(angle),bottom+(y-bottom)*h,
      z+r*reach*Math.sin(angle),r*.011];
  };
  for(let i=1;i<ledges.length;i++){
    const [lo]=ledges[i-1], [hi]=ledges[i];
    if((y-bottom)*(hi-lo)<r) continue;
    const waist=profile.reduce((m,[h,width])=>h>=lo&&h<=hi?Math.max(m,width):m,0);
    const lower=terrace(site,ledges[i-1]), upper=terrace(site,ledges[i]);
    for(let j=0;j<8;j++){
      const crown=bolt(upper,j+.5,false);
      for(const hand of [-1,1]){
        const foot=bolt(lower,j+.5+hand*.5,true);
        const shoulder=post(lo+.662*(hi-lo),waist+.21,j+.5+hand*.469);
        arch(stays,[foot,shoulder,crown],tint);
      }
    }
  }
}

// The old walkways end vertically over the foundations, even on a lean.
// Keep the surveyed path and seat a short sleeve on each exposed end.
export function anchor(stays,site,[x,y,z,width]){
  const h=(y-site.bottom)/(site.y-site.bottom), centre=site.x+site.lean*h*h;
  const {profile,r,tint}=site;
  const i=profile.findIndex(([height])=>height>=h);
  if(i<1) return;
  const [lo,a]=profile[i-1], [hi,b]=profile[i];
  const reach=r*(a+(b-a)*(h-lo)/(hi-lo));
  if(Math.hypot(x-centre,z-site.z)<.85*reach+.25*width) return;
  const middle=[.66*x+.34*centre,y,.66*z+.34*site.z,1.31*width];
  arch(stays,[[x,y,z,.94*width],middle,[centre,y,site.z,.73*width]],tint);
}

export function crossing(spans,stays,way,tint,r,braced){
  arch(spans,way,tint,1);
  if(!braced) return;
  const cable=way.map(([x,y,z],i)=>[x,y+r*(i===1?1.39:.036),z,r*.022]);
  arch(stays,cable,tint);
  for(let i=1;i<=5;i++){
    const a=socket(way,i/6,.019*r), b=socket(cable,i/6,.016*r);
    const c=socket(way,(i+(i-3)*.12)/6,.012*r);
    c[1]=(a[1]+b[1])*.5;
    arch(stays,[a,c,b],tint);
  }
}

// Long lines use the existing terrace levels as stations. Bow the track
// out towards open water to clear the spires between the two terminals.
const expressLines=[
  {range:54, from:[1,1], to:[3,2], bow:1.4, cars:3, speed:2.33, passes:2.16},
  {range:54, from:[10,2],to:[12,2],bow:10.7,cars:3, speed:-2.52,passes:2.64},
  {range:72, from:[3,1], to:[6,2], bow:2.3, cars:3, speed:-2.6, passes:1.49},
  {range:94, from:[21,2],to:[26,2],bow:6.7, cars:5, speed:3.54, passes:1.93},
  {range:117,from:[4,2], to:[10,2],bow:4.3, cars:4, speed:3.93, passes:3.17},
  {range:117,from:[23,2],to:[26,2],bow:1.3, cars:3, speed:-2.79,passes:2.42},
];

function expressTrack(row,{from,to,bow}){
  const station=([index,level])=>{
    const site=row[index], deck=terrace(site,landings(site.profile)[level]);
    return [deck.x,deck.top,deck.z,.147];
  };
  const a=station(from), b=station(to);
  const bend=[(a[0]+b[0])*.5,(a[1]+b[1])*.5-.237*(b[0]-a[0]),(a[2]+b[2])*.5+bow,.078];
  return [a,bend,b];
}

/** Each train passes the middle of its span once, at a fixed shot time.
 * Its cars share the bridge's curve even when the preview omits the stays. */
export function transit(spans,stays){
  const cars={start:[],bend:[],end:[],ride:[],arc:[],arcEnd:[]};
  function dispatch([a,b,c],{cars:count,speed,passes}){
    const curve=new T.QuadraticBezierCurve3(...[a,b,c].map(p=>new T.Vector3().fromArray(p)));
    const length=curve.getLength(), pitch=1.69/length;
    const stops=Array.from({length:7},(_,i)=>curve.getUtoTmapping((i+1)/8));
    for(let i=0;i<count;i++){
      const offset=((count-1)*.5-i)*pitch*Math.sign(speed);
      cars.start.push(...a);
      cars.bend.push(...b);
      cars.end.push(...c);
      cars.ride.push(.5+offset-passes*speed/length,speed/length,pitch,i===0?1:0);
      cars.arc.push(...stops.slice(0,4));
      cars.arcEnd.push(...stops.slice(4),length);
    }
  }
  return {
    cars,
    local(range,i,way){
      if(range===54&&i===10) dispatch(way,{cars:2,speed:1.32,passes:1.52});
      if(range===72&&i===6) dispatch(way,{cars:2,speed:-1.47,passes:2.94});
    },
    express(range,row){
      for(const line of expressLines){
        if(line.range!==range) continue;
        const way=expressTrack(row,line);
        crossing(spans,stays,way,.81,1.52,true);
        dispatch(way,line);
      }
    },
  };
}
