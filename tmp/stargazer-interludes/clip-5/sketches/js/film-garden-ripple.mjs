// A patch of sand that a palm strokes smooth, and the silt that it stirs up.
import * as T from '/three/three.module.js';
import {fade} from './film-architect-camera.mjs';
import {moteField} from './film-forms.mjs';
import {world} from './film-garden-camera.mjs';
import {gardenBed} from './film-garden-roots.mjs';
import {pressedBed,strokeAt} from './film-garden-pressure.mjs';

// How far the palm reaches, how wide a ripple is, and what is left of it, in metres and shares.
const reach=.42, wide=.11, leftOver=.12;

/** What is left of the bed when its ripples are gone: the mean of the GRAINS round X and Z. */
function smoothed(grains,x,z){
  const mean=[0,0,0,0];
  let sum=0;
  for(const {px,pz,y,n} of grains){
    const near=Math.exp(-((px-x)**2+(pz-z)**2)/(2*wide*wide));
    sum+=near;
    [y,...n].forEach((v,i)=>{mean[i]+=near*v;});
  }
  return mean.map(v=>v/sum);
}

/** AT: [x,z] on the bed. ALONG: [x,z], the way of the strokes. STROKES: [from,until] of each, in seconds of the film. */
export function ripple(parent,{at,along,strokes}){
  // The plants settle on the sand first. After that this garden gets sand of its own.
  const bed=gardenBed(parent), sand=parent.children.find(part=>part.name==='Garden | Sand');
  sand.userData.pressureSurface=true;
  const {geometry}=sand, position=geometry.attributes.position.clone(), normal=geometry.attributes.normal.clone();
  const [x,,z]=world([at[0],0,at[1]]), cx=x-sand.position.x, cz=z-sand.position.z;
  const length=Math.hypot(...along),[ax,az]=along.map(v=>v/length);
  const round=[];
  for(let i=0;i<position.count;i++){
    const dx=position.getX(i)-cx,dz=position.getZ(i)-cz,r=Math.hypot(dx,dz)/reach;
    if(r<2.55)round.push({i,r,px:position.getX(i),pz:position.getZ(i),y:position.getY(i),n:[normal.getX(i),normal.getY(i),normal.getZ(i)],on:(dx*ax+dz*az)/reach,share:fade(1,.62,r)});
  }
  const grains=round.filter(({r})=>r<1);
  for(const one of grains)[one.flat,...one.even]=smoothed(round,one.px,one.pz);
  // The way of the palm over the smooth sand, from one end to the other.
  const steps=24, way=Array.from({length:steps+1},(_,i)=>{const on=(2*i/steps-1)*reach*.8;return smoothed(round,cx+ax*on,cz+az*on)[0];});
  const flat=on=>{const at=Math.min(steps-1e-6,Math.max(0,(on+1)/2*steps)),i=Math.floor(at);return way[i]+(way[i+1]-way[i])*(at-i);};
  const first=round[0].i,range=round.at(-1).i-first+1;
  geometry.setAttribute('position',position);
  geometry.setAttribute('normal',normal);

  // Where the hand is on its way: from -1 to 1, and back above the sand.
  const passed=([from,until],on,t)=>fade(-.20,.20,(2*fade(from,until,t)-1)*.8-on)*fade(from-.2,from,t);
  const done=(on,t)=>strokes.reduce((sum,stroke,k)=>sum+(1-sum)*[.45,.6,.8][Math.min(2,k)]*passed(stroke,on,t),0);
  const silt=moteField({parent,centre:world([at[0],0,at[1]]).map((v,i)=>i===1?bed.height(x,z)+.10:v),
    extent:[.62,.15,.62],count:420,seed:35,grain:.0021,light:()=>[.52,.50,.40]});
  const stirred=silt.material.uniforms.stirred={value:0};
  silt.material.vertexShader='uniform float stirred;\n'+silt.material.vertexShader
    .replace('gl_Position=projectionMatrix*q;','lit*=stirred; gl_Position=projectionMatrix*q;');
  silt.name='Garden | Silt under a palm';
  let shown;
  const [left,floor,front]=world([0,0,0]);
  const support=[at[0]-.42,at[1]-.42],rest=bed.height(support[0]+left,support[1]+front);
  const end=strokes.at(-1)[1];
  return {silt,surface:sand,support:[support[0],rest-floor,support[1]],
    /** Height of the palm's place ON (from -1 to 1) of the way at second T, in the space of the bed. */
    at(on,t){
      const px=x+ax*on*reach*.8,pz=z+az*on*reach*.8,rest=bed.height(px,pz);
      const y=rest+(flat(on)+sand.position.y-rest)*(1-leftOver)*done(on*.8,t)*fade(1,.62,Math.abs(on*.8));
      return [px-left,y-floor,pz-front];
    },
    smooth(t){
      const recent=strokes.reduce((most,[from,until])=>Math.max(most,fade(from,from+.4,t)*Math.exp(-.75*Math.max(0,t-until))),0);
      stirred.value=recent;
      silt.position.set(.05*Math.sin(.8*t)+.03*(t-strokes[0][0]),.012*(t-strokes[0][0]),.02*Math.cos(.6*t));
      const until=Math.min(t,end+1.6);
      if(until===shown)return;
      shown=until;
      const motion=strokeAt(strokes,t);
      const [sx,sy,sz]=this.at(motion.on,t);
      const palm={centre:[sx-at[0],sz-at[1]],level:sy+floor-sand.position.y,pressure:motion.press};
      const prop={centre:[-.42,-.42],level:rest-sand.position.y,pressure:1-fade(end+.85,end+1.6,t)};
      for(const {i,px,pz,y,n,flat:level=y,even=n,on,share} of round){
        const k=(1-leftOver)*share*done(on,t);
        const h=y+(level-y)*k;
        // The lifted lip of one impression must not lift the other hand.
        const surface=(a,b)=>pressedBed(h,a,b,palm,prop);
        const a=px-cx,b=pz-cz;
        position.setY(i,surface(a,b));
        const [nx,ny,nz]=n.map((v,j)=>v+(even[j]-v)*k);
        const dx=(surface(a+.01,b)-surface(a-.01,b))/.02;
        const dz=(surface(a,b+.01)-surface(a,b-.01))/.02;
        const length=Math.hypot(nx-dx,ny,nz-dz);
        normal.setXYZ(i,(nx-dx)/length,ny/length,(nz-dz)/length);
      }
      for(const data of [position,normal]){
        data.addUpdateRange(3*first,3*range);
        data.needsUpdate=true;
      }
    }
  };
}
