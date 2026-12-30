// The close swimmers keep the keel, fork and lens profile of the distant ones.
// Their paired fins, eyes, lip and gill covers can be seen against the sand.
import * as T from '/three/three.module.js';
import { recordingSwimmer } from '/js/reef-shoal.mjs';
import { grow, oval, put, form, skin } from './film-forms.mjs';

function shell() {
  // Interpolate the rings of clip 4's model along the length and round each flank.
  const section=recordingSwimmer().shape.getAttribute('position');
  const rings=Array.from({length:(section.count-1)/12},(_,i)=>{
    const cross=Array.from({length:12},(_,j)=>new T.Vector3().fromBufferAttribute(section,i*12+j));
    return new T.CatmullRomCurve3(cross,true,'centripetal');
  });
  const tracks=Array.from({length:56},(_,j)=>{
    const path=rings.map(r=>r.getPoint(j/56));
    path.unshift(new T.Vector3(0,0,-.46));
    return new T.CatmullRomCurve3(path,false,'centripetal');
  });
  const geom=skin(104,56,(u,v)=>tracks[Math.round(56*(1-v))%56].getPoint(u).toArray());
  // Close the narrow trailing edge. At the turn the fork is seen end-on.
  const end=j=>104*57+((56+j)%56),indices=Array.from(geom.index.array);
  for(let j=-14;j<14;j++){
    if(j>-14)indices.push(end(j),end(28-j),end(27-j));
    if(j<13)indices.push(end(j),end(27-j),end(j+1));
  }
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function scales(copper) {
  const mat=new T.MeshPhysicalMaterial({roughness:.325,metalness:.18,iridescence:.46,
    iridescenceIOR:1.55,iridescenceThicknessRange:[170,380],side:T.DoubleSide});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.copper={value:copper};
    shader.vertexShader='varying vec3 flank;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nflank=position;');
    shader.fragmentShader='varying vec3 flank; uniform float copper;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 p=flank.zy;
        float edge=smoothstep(.315,.36,p.x);
        float hue=smoothstep(-.109,.13,p.y-.016*sin(p.x*6.));
        vec3 orange=vec3(1.08,.215,.011), pearl=vec3(.90,.76,.51), blue=vec3(.009,.12,.21);
        vec3 back=mix(blue,vec3(.37,.086,.018),copper);
        vec3 shell=mix(pearl,orange*copper+blue*(1.-copper),smoothstep(.12,.76,hue));
        shell=mix(shell,back,smoothstep(.55,.91,hue));
        float arch=clamp(.72+.28*cos(7.*p.x+.45),.05,1.);
        float band=exp(-pow(abs(75.*(p.y-.045*arch+.022)),2.));
        float scale=cos(462.*p.x-2.04*cos(262.*p.y)-24.*p.y);
        float glint=smoothstep(.68,1.,scale)*(.5+.5*sin(262.*p.y));
        float line=.56+.42*sin(53.*p.x-6.*p.y);
        float ray=.73+.27*pow(.5+.5*cos(45.*atan(p.y,max(.006,p.x-.31))),3.);
        float detail=1.-smoothstep(.002,.017,length(fwidth(p)));
        vec3 skin=shell*(.87+.18*line+detail*(.67*glint-.12*scale));
        skin+=band*vec3(.78,.79,.56)*.76;
        skin=mix(skin,(orange+.029)*ray,edge);
        diffuseColor.rgb=skin;`)
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance=diffuseColor.rgb*.22+band*vec3(.54,.26,.053);`);
  };
  return mat;
}

export function jewel(parent,matrix,{copper=.93,flex=.086,flare=1}={}) {
  const fish=put(parent,new T.Group());
  matrix.decompose(fish.position,fish.quaternion,fish.scale);
  const body=shell();
  form(fish,body,scales(copper));
  const blades=[];
  const iris=new T.MeshPhysicalMaterial({color:0xffbd54,roughness:.26,metalness:.36});
  const pupil=new T.MeshPhysicalMaterial({color:0x030513,clearcoat:1,roughness:.19});
  const bright=new T.MeshBasicMaterial({color:new T.Color(1.5,1.8,2.9)});
  const seam=new T.MeshStandardMaterial({color:0x6e2b12,roughness:.41});
  const foil=new T.MeshPhysicalMaterial({color:0xff6925,side:T.DoubleSide,transparent:true,opacity:.57,roughness:.24});
  for(const s of [-1,1]){
    oval(fish,pupil,[s*.051,.021,-.349],[.017,.036,.039]);
    oval(fish,iris,[s*.063,.021,-.349],[.009,.031,.032]);
    oval(fish,pupil,[s*.069,.021,-.352],[.007,.023,.024]);
    oval(fish,bright,[s*.076,.033,-.363],[.0033,.0049,.005]);
    grow(fish,seam,[[s*.053,.083,-.271],[s*.073,.022,-.253],[s*.072,-.035,-.25],[s*.054,-.079,-.276]],
      t=>.0017+.003*Math.sin(Math.PI*t),{steps:24,sides:8});
    grow(fish,seam,[[0,-.004,-.459],[s*.021,-.01,-.446],[s*.037,-.009,-.41]],.002,{steps:16,sides:6});
    const blade=put(fish,new T.Group(),[.076*s,-.026,-.21]);
    blades.push([s,blade]);
    const wing=(u,v)=>[s*(.088*v*flare+.015*Math.sin(v*3.14)),v*(.057-.156*u)+u*.009,(.179-.071*u)*v+.021*u];
    form(blade,skin(8,12,wing),foil);
    for(let j=0;j<=6;j++)grow(blade,foil,[wing(j/6,0),wing(j/6,.57),wing(j/6,1)],
      t=>.00143-.001*t,{steps:9,sides:5});
  }
  // Bend the actual vertices, including the fork and its cast shadow.
  // The travelling wave slows as the chest fins open to brake at the hand.
  const {position,normal}=body.attributes,rest=position.array.slice(),normals=normal.array.slice();
  for(const attr of [position,normal])attr.setUsage(T.DynamicDrawUsage);
  function swim(phase,brake){
    const amplitude=flex*(1-.39*brake);
    for(let i=0;i<position.count;i++){
      const j=3*i,z=rest[j+2];
      if(z<=-.12)continue;
      const w=(z+.12)/.67,a=6.8*z-phase;
      position.setX(i,rest[j]+amplitude*w*w*Math.sin(a));
      const slope=amplitude*w*(2/.67*Math.sin(a)+6.8*w*Math.cos(a));
      normal.setZ(i,normals[j+2]-slope*normals[j]);
    }
    position.needsUpdate=normal.needsUpdate=true;
    for(const [s,blade] of blades){
      blade.rotation.set(.19*Math.sin(.64*phase+s),s*(-.42+.49*brake),s*.23*Math.cos(.61*phase+s*.8));
    }
  }
  swim(0,0);
  return {root:fish,swim};
}
