// The planting bed is the local origin. All camera paths use the same metre grid.
import * as T from '/three/three.module.js';
import { look } from './draft-kit.mjs';
import { vec } from './film-forms.mjs';

export const bed=[9,-22.2,62.3];
export const world=point=>point.map((n,i)=>n+bed[i]);
export const local=point=>point.map((n,i)=>n-bed[i]);
export const ease=(a,b,t)=>T.MathUtils.smootherstep(t,a,b);
export const smootherstep=T.MathUtils.smootherstep;
export const mix=(a,b,t)=>a+(b-a)*t;
export const blend=(a,b,t)=>a.map((v,j)=>mix(v,b[j],t));
const side=new URLSearchParams(location.search).get('angle')==='B';

// Interpolate metre and lens marks at their real times. The tangent vanishes at
// a reversal so a focus pull cannot swing past a tiny subject and come back.
function tangent(left,here,right){
  const a=(here.value-left.value)/(here.time-left.time);
  const b=(right.value-here.value)/(right.time-here.time);
  return a*b>0 ? 2*a*b/(a+b) : 0;
}

function lane(keys,i,u,column){
  const sample=j=>({time:keys[j][0],value:keys[j][column]});
  const a=sample(i),b=sample(i+1), span=b.time-a.time;
  const start=i===0?(b.value-a.value)*.6:span*tangent(sample(i-1),a,b);
  const end=i+2===keys.length?(b.value-a.value)*.5:span*tangent(a,b,sample(i+2));
  return mix(a.value,b.value,u*u*(3-2*u))+u*(1-u)*((1-u)*start-u*end);
}

export function interpolate(keys,t){
  const i=Math.min(keys.length-2,Math.max(0,keys.findLastIndex(row=>row[0]<=t)));
  const u=T.MathUtils.clamp((t-keys[i][0])/(keys[i+1][0]-keys[i][0]),0,1);
  return keys[0].slice(1).map((_,k)=>lane(keys,i,u,k+1));
}

/** Keys contain seconds, eye, aim, vertical field, aperture, roll, focus. */
export function travel(camera,t,keys,parallax=[-.62,.13,.14]){
  const marks=keys.map(([second,eye,aim,fov,aperture=.24,roll=0,focus])=>
    [second,...eye,...aim,fov,aperture,roll,focus??vec(...eye).distanceTo(vec(...aim))]);
  const values=interpolate(marks,t);
  const eye=values.slice(0,3), aim=values.slice(3,6);
  const [fov,aperture,roll,focus]=values.slice(6);
  const drift=side ? Math.min(1,focus*.41) : 0;
  const start=eye.map((n,j)=>n+drift*parallax[j]);
  const focused=focus+vec(...start).distanceTo(vec(...aim))-vec(...eye).distanceTo(vec(...aim));
  look(camera,world(start),world(aim),{fov,aperture,roll,focus:Math.max(.1,focused)});
}

export function steady(root){
  root.updateMatrix();
  const position=root.position.clone(), orientation=root.quaternion.clone(), scale=root.scale.clone();
  return {position,orientation,scale};
}
