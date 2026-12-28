// Tapered castings and lighter stays share the same quadratic centreline.
// Read all the sockets from that curve. The stays then meet the castings
// exactly, including those on the far side of a leaning tower.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { terrace, twist } from './gathering-towers.mjs';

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
