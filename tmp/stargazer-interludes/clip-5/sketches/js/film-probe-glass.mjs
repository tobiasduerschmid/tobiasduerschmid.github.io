// The diaphragms and their covers sit inside the original instrument rims.
// One polished surface picks up the reflected bay. The stop is visible
// through the curved window at every angle, including in the drain pans.
import * as T from '/three/three.module.js';
import {cradle} from './film-homecoming-model.mjs';
import {form} from './film-forms.mjs';

function glazing({name,color,rough,metal}){
  const visible=name==='Sapphire coat';
  const coating=visible?370:253;
  const cover=new T.MeshPhysicalMaterial({name,
    color:new T.Color(color).multiplyScalar(.091),metalness:metal,roughness:rough,
    transparent:true,depthWrite:false,opacity:.21,ior:1.496,specularColor:color,
    iridescence:.64,iridescenceIOR:1.36,iridescenceThicknessRange:[coating,coating]});
  cover.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float cosine=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float side=1.-cosine;
      float rim=1.-smoothstep(.76,1.,cosine);
      diffuseColor.a+=.38*side*side+.15*rim;
      outgoingLight+=diffuseColor.rgb*rim*.49;
      // A long, cool luminaire across the bay and its fainter return
      // on the back of the meniscus. Both track the reflected view ray.
      vec3 reflected=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
      vec2 sky=reflected.xy/max(.34,reflected.z);
      float panel=sky.y-.166-.018*sky.x;
      float band=exp(-1.18*pow(abs(sky.x-.31)/.32,4.));
      float edges=max(.018,.67*fwidth(panel));
      float pin=exp(-pow(abs(panel)/edges,2.))*(.019/edges);
      float back=exp(-pow(abs(panel+.063)/(.026+edges),2.));
      float returnLight=exp(-39.*abs(sky.y+.288))*exp(-35.*pow(abs(sky.x-.694),2.));
      outgoingLight+=(.29+.61*diffuseColor.rgb)*vec3(.71,1.43,2.44)*band*(1.74*pin+.37*back);
      outgoingLight+=vec3(2.2,1.02,.42)*returnLight;
      #include <opaque_fragment>`);
  };
  return cover;
}

function finish(spec){
  const {name,color,rough,metal}=spec;
  if(name==='Sapphire coat'||name==='Amber coat')return glazing(spec);
  return new T.MeshStandardMaterial({name,color,metalness:metal,roughness:rough});
}

export async function objectives(){
  const {parts}=await cradle('objectives');
  const optics=parts.map(part=>({...part,material:finish(part)}));
  return group=>{
    for(const {geometry,material,name} of optics)form(group,geometry,material).name=name;
  };
}
