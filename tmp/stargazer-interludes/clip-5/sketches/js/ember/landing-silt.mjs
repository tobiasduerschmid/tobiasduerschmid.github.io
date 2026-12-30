// A swimmer pulls grains out of the concentration layer. They drift
// sideways with the internal wave, never rising into a spray. The points
// belong to the pool, so the reflection pass hides them with the interface.
import * as T from '/three/three.module.js';
import {lots} from '../draft-kit.mjs';
import {fade} from '../film-architect-camera.mjs';
import {moteField,tau} from '../film-forms.mjs';
import {surface} from '../film-pond.mjs';

const grains=1400;

function currents() {
  const random=lots(824);
  return Array.from({length:grains},(_,i)=>{
    // Concentrate the silt into short, unequal folds on the two sides of
    // the track. Leave clear water in the middle of the crossing.
    const u=random()-.5;
    const side=i%2===0?0:Math.PI;
    const angle=side+2.3*u+.23*Math.cos(i%5);
    const band=.031*(i%5)+.052*(random()+random()-1);
    const height=.056*(random()+random()-1);
    const value=(.22+.67*random()**2)*(1-4*u*u);
    return {angle,band,height,value};
  });
}

// Blender reads the entire particle catalogue. Transfer only the active
// portion so a vanished wake cannot reappear when a different swimmer dips.
function suspended(cloud) {
  if(!cloud.visible)return null;
  const shape=new T.BufferGeometry();
  const n=cloud.geometry.drawRange.count;
  for(const [key,field] of Object.entries(cloud.geometry.attributes)){
    const values=field.array.subarray(0,n*field.itemSize);
    shape.setAttribute(key,new T.BufferAttribute(values,field.itemSize));
  }
  const points=new T.Points(shape,cloud.material);
  points.name=cloud.name;
  points.matrix.copy(cloud.matrix);
  return points;
}

export function landingSilt(pool) {
  const {brineTime,crossings}=pool.material.uniforms;
  const cloud=moteField({parent:pool,centre:[0,surface,0],extent:[0,0,0],
    seed:708,count:grains*crossings.value.length/4,grain:.0066,light:()=>[0,0,0]});
  cloud.name='Suspended silt on the landing';
  cloud.userData.onStage=suspended;
  cloud.visible=false;
  cloud.frustumCulled=false;
  cloud.renderOrder=pool.renderOrder+1;
  const {position,tint,diameter}=cloud.geometry.attributes;
  // Only active currents occupy the draw range. Keep grain sizes stable
  // when an earlier current dissipates and the next one moves up a slot.
  for(let i=grains;i<diameter.count;i+=grains)diameter.array.copyWithin(i,0,grains);
  const stream=currents();
  return ()=>{
    let n=0;
    const hits=crossings.value;
    for(let i=0;i<hits.length;i+=4){
      const age=brineTime.value-hits[i+2],power=hits[i+3];
      if(!power||age<-.25||age>3.21)continue;
      const t=Math.max(0,age);
      const strength=power*fade(-.25,.45,age)*(1-fade(.48,3.21,t));
      const phase=i*tau/11;
      for(const {angle,band,height,value} of stream){
        const a=angle+phase+.092*t;
        const drift=.042*Math.sin(7*a+t)+.069*Math.cos(4*a+.53*t);
        const r=.17+band+(.43+1.21*power)*t+drift;
        const x=hits[i]+r*Math.cos(a)+.078*t;
        const z=hits[i+1]+.74*r*Math.sin(a)+.034*t;
        const y=surface+.064+height+.39*drift+strength*.39*Math.sin(3*a-t);
        const glow=value*strength;
        position.setXYZ(n,x,y,z);
        tint.setXYZ(n,.37*glow,.69*glow,.85*glow);
        n++;
      }
    }
    cloud.visible=n>0;
    if(!n)return;
    cloud.geometry.setDrawRange(0,n);
    position.needsUpdate=tint.needsUpdate=true;
  };
}
