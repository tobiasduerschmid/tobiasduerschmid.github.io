// A voice in the table. The low and high envelopes are measured from
// the dialogue alone, so the light stays at rest while the score swells.
import * as T from '/three/three.module.js';
import {put,form} from './film-forms.mjs';
import {between} from './film-architect-camera.mjs';

export function speech(lines,t){
  const line=lines.find(l=>l.start<=t&&l.end>=t);
  if(!line)return [0,0];
  const pos=(t-line.start)*line.fps;
  const i=Math.floor(pos);
  return [line.low,line.high].map(a=>between(a[i]??0,a[i+1]??0,pos-i));
}

function emission(){
  return new T.ShaderMaterial({
    uniforms:{strength:{value:1},spin:{value:0}},
    vertexShader:`
      varying vec3 face,ray,rest;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        face=normalize(mat3(modelMatrix)*normal);
        ray=cameraPosition-p.xyz;
        rest=normalize(position);
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 face,ray,rest;
      uniform float strength,spin;
      void main(){
        float edge=1.-clamp(dot(normalize(face),normalize(ray)),0.,1.);
        float band=sin(rest.y*37.+rest.z*4.+2.1*sin(rest.x*8.-spin)+spin);
        float core=exp(-7.62*edge);
        vec3 hue=mix(vec3(.016,.27,1.),vec3(.129,.94,1.45),edge*edge);
        hue+=vec3(.41,.94,1.71)*(.7+.3*band)*exp(-121.*(edge-.71)*(edge-.71));
        gl_FragColor=vec4((.42+strength)*(hue*(.775+.125*band)+core*vec3(.6,.97,1.19)),1.);
      }`
  });
}

function filaments(parent){
  // One bank of points in three fine nested helical ribbons.
  const geo=new T.BufferGeometry();
  const xyz=new Float32Array(3*1152);
  geo.setAttribute('position',new T.BufferAttribute(xyz,3));
  const mat=new T.PointsMaterial({color:0x62e5ff,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,size:.0014,sizeAttenuation:true});
  const sound=put(parent,new T.Points(geo,mat));
  sound.frustumCulled=false;
  return (t,lo,hi)=>{
    for(let i=0;i<1152;i++){
      const phase=i%384/384*Math.PI*2,twist=Math.floor(i/384)*Math.PI/3;
      const wave=Math.sin(phase*6+t*1.83+twist);
      const r=.0162+.006*lo+.0021*wave+.0046*hi*Math.cos(phase*15+twist*4+t);
      const y=r*Math.sin(phase),z=r*.32*Math.cos(3*phase-t+twist);
      xyz[3*i]=r*Math.cos(phase);
      xyz[3*i+1]=y*Math.cos(twist)-z*Math.sin(twist);
      xyz[3*i+2]=y*Math.sin(twist)+z*Math.cos(twist);
    }
    mat.opacity=.165+.51*hi+.22*lo;
    geo.attributes.position.needsUpdate=true;
  };
}
export async function pickup(scene,at){
  const lines=await fetch('/assets/clip5/kite.json').then(r=>r.json());
  const voice=put(scene,new T.Group(),at.toArray());
  voice.name='Kite • Voice';
  const core=form(voice,new T.SphereGeometry(1,44,28),emission());
  const ripple=filaments(voice);
  const lamp=put(voice,new T.PointLight(0x46bdff,.04,.84));
  const seat=scene.getObjectByName('13 • Panel ice').children[0];
  return ({time:t})=>{
    const [lo,hi]=speech(lines,t),sound=.63*lo+.37*hi;
    const power=.166+1.45*sound;
    voice.position.y=at.y+.0151*lo+.0026*Math.sin(1.53*t);
    voice.rotation.y=.84*t;
    lamp.intensity=.0016+.027*sound;
    core.scale.setScalar(.0078+.0046*sound);
    core.scale.y+=.0022*hi;
    core.material.uniforms.strength.value=power;
    core.material.uniforms.spin.value=1.64*t;
    seat.material.emissiveIntensity=.48+1.92*lo;
    ripple(t,lo,hi);
    return lamp;
  };
}
