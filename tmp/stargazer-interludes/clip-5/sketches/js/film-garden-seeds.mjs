// The lotus exporter marks each bead's upper pole with UV (1,0).
// Far plants omit the filaments but retain the central seed cup.
import * as T from '/three/three.module.js';
import { lots } from './film-lots.mjs';
import { moteField } from './film-forms.mjs';

function releaseSites(shape){
  const {uv,color,tissue}=shape.attributes;
  const tips=[],cup=[];
  for(let i=0;i<uv.count;i++){
    if(tissue.getZ(i)<.95||uv.getX(i)<.999||uv.getY(i)>.001)continue;
    const green=color.getY(i);
    if(color.getX(i)>.98&&Math.abs(green-.562)<.01)tips.push(i);
    if(Math.abs(green-.274)<.01)cup.push(i);
  }
  return tips.length?tips:cup;
}

// Water drag quickly damps the ejection. The rising grain then follows
// the current, independent of subsequent movement of its parent stem.
function drift(point,age,phase){
  const lift=1-Math.exp(-5*age),flow=age-lift/5;
  point.x+=.021*lift*Math.cos(phase)+.065*flow+.023*(Math.sin(phase+1.6*age)-Math.sin(phase));
  point.y+=.041*lift+(.115+.043*Math.sin(3*phase))*flow;
  point.z+=.022*lift*Math.sin(phase)+.026*(Math.cos(phase+1.9*age)-Math.cos(phase));
}

/** One point batch per planted patch, including the single-plant close-ups. */
export function seedField(mesh,bend,openFlower){
  const shape=mesh.geometry,sites=releaseSites(shape);
  if(!sites.length)throw new Error('Missing seed cup on '+mesh.name);
  const close=!mesh.isInstancedMesh||mesh.count===1;
  const perPlant=sites.length*(close?2:1);
  const random=lots([...mesh.name].reduce((n,c)=>n*31+c.charCodeAt(0)|0,73)>>>0);
  const dust=moteField({parent:mesh.parent,centre:[0,0,0],extent:[0,0,0],
    count:perPlant*mesh.count,grain:close?.0036:.0042,light:()=>[2.7,1.68,.49]});
  dust.name=mesh.name+' • seeds';
  dust.frustumCulled=false;
  const {position,diameter}=dust.geometry.attributes;
  const releaseAt=Float32Array.from(diameter.array,()=>.53+.45*random());
  const radii=diameter.array.slice();
  const sample=new T.Mesh(shape,mesh.material);
  const pose=new T.Matrix4(),point=new T.Vector3();
  const rest=new T.Matrix4();
  mesh.updateMatrix();
  rest.copy(mesh.matrix);
  let active=0;

  function release(time,clock,plant){
    const {elapsed,duration,curve}=clock;
    if(elapsed<.53*duration||elapsed>duration+2.9)return;
    if(mesh.isInstancedMesh)rest.fromArray(plant.saved,16*plant.index);
    const first=mesh.isInstancedMesh?plant.index*perPlant:0;
    const phase=rest.elements[12]*7.33+rest.elements[14]*3.13;
    for(let j=0;j<perPlant;j++){
      const k=first+j,angle=phase+2.39996*j;
      const when=duration*releaseAt[k];
      const age=elapsed-when;
      if(age<0||age>=2.9)continue;
      const open=curve(when,0,duration);
      openFlower(sample.morphTargetInfluences,open);
      bend(pose.copy(rest),time-age,open);
      sample.getVertexPosition(sites[j%sites.length],point).applyMatrix4(pose);
      drift(point,age,angle);
      point.toArray(position.array,3*k);
      diameter.setX(k,radii[k]*T.MathUtils.smoothstep(age,0,.065)*(1-T.MathUtils.smoothstep(age,1.55,2.9)));
      active++;
    }
  }

  function show(){
    dust.visible=active>0;
    if(active)position.needsUpdate=diameter.needsUpdate=true;
  }
  function clear(){
    diameter.array.fill(0);
    active=0;
  }
  return {release,show,clear};
}
