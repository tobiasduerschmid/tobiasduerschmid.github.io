// The lotus exporter marks each bead's upper pole with UV (1,0).
// Far plants omit the filaments but retain the central seed cup.
import * as T from '/three/three.module.js';
import { lots } from './film-lots.mjs';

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

// The lens needs the real distance to a grain. A transparent mote
// inherits the depth of the buildings behind it and turns into a blur.
function grains(parent,count,grain){
  const random=lots(280);
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.BufferAttribute(new Float32Array(3*count),3));
  shape.setAttribute('diameter',new T.BufferAttribute(new Float32Array(count),1));
  shape.setAttribute('amber',new T.BufferAttribute(Float32Array.from({length:count},random),1));
  const material=new T.ShaderMaterial({
    uniforms:{high:{value:1080}},
    vertexShader:`attribute float diameter,amber;
      uniform float high;
      varying vec3 colour;
      void main(){
        if(diameter<=0.){gl_Position=vec4(0.,0.,2.,1.);gl_PointSize=1.;return;}
        vec4 q=modelViewMatrix*vec4(position,1.);
        float w=diameter*projectionMatrix[1][1]*high/max(.3,-q.z);
        gl_PointSize=clamp(w,1.6,max(1.6,high*.006));
        float cover=min(1.,w/gl_PointSize);
        vec3 honey=mix(vec3(1.72,.46,.24),vec3(1.89,1.32,.4),smoothstep(.0,.65,amber));
        vec3 tint=mix(honey,vec3(.79,1.36,.73),smoothstep(.78,1.,amber));
        colour=tint*cover*cover*smoothstep(.16,1.15,-q.z);
        gl_Position=projectionMatrix*q;
      }`,
    fragmentShader:`varying vec3 colour;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        p.x=p.x*1.13-.32*p.y;
        float r=dot(p,p);
        if(r>1.||colour.r<.04)discard;
        vec3 n=vec3(p,sqrt(1.-r));
        float key=max(0.,dot(n,vec3(.48,-.72,.5)));
        gl_FragColor=vec4(colour*(.42+.48*key+.68*pow(key,16.)),1.);
      }`
  });
  const seeds=new T.Points(shape,material),viewport=new T.Vector4();
  seeds.onBeforeRender=renderer=>{material.uniforms.high.value=renderer.getCurrentViewport(viewport).w;};
  parent.add(seeds);
  const radii=Float32Array.from({length:count},()=>grain*(.58+1.44*random()**3));
  return {seeds,radii};
}

/** One point batch per planted patch, including the single-plant close-ups. */
export function seedField(mesh,bend,openFlower){
  const shape=mesh.geometry,sites=releaseSites(shape);
  if(!sites.length)throw new Error('Missing seed cup on '+mesh.name);
  const close=!mesh.isInstancedMesh||mesh.count===1;
  const perPlant=sites.length*(close?2:1);
  const random=lots([...mesh.name].reduce((n,c)=>n*31+c.charCodeAt(0)|0,73)>>>0);
  const {seeds,radii}=grains(mesh.parent,perPlant*mesh.count,close?.0036:.0042);
  seeds.name=mesh.name+' • seeds';
  seeds.frustumCulled=false;
  const {position,diameter}=seeds.geometry.attributes;
  const releaseAt=Float32Array.from(diameter.array,()=>.53+.45*random());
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
    seeds.visible=active>0;
    if(active)position.needsUpdate=diameter.needsUpdate=true;
  }
  function clear(){
    diameter.array.fill(0);
    active=0;
  }
  return {release,show,clear};
}
