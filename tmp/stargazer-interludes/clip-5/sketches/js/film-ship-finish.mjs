// The same tile in millimetres on the ship, at both ends of the film.
// A single sample carries the oxide layer, finishing tooth and scored depth.
import {cradle} from './film-homecoming-model.mjs';
import {distantArm} from './film-port-sky.mjs';
import {spunGlass,casing} from './film-opal.mjs';
import * as T from '/three/three.module.js';
import {bitmap} from '/js/assets.mjs';
import {organic} from '/js/surface-detail.mjs';

let stock;
async function load(){
  const [texture,palette,lamp]=await Promise.all([
    bitmap('/assets/clip5/ship-grain.png'),fetch('/assets/clip5/ship-finishes.json'),
    bitmap('/assets/clip5/lamp-turning.png')
  ]);
  if(!palette.ok)throw Error('Ship finishes '+palette.status);
  const finishes=texture.userData.stock=new Map();
  for(const {stock,scale,polish,patina,cloth} of await palette.json()){
    const values=new T.Vector4(scale,polish,patina,cloth);
    for(const name of stock)finishes.set(name,values);
  }
  lamp.name='Stargazer • service collar';
  lamp.wrapS=T.RepeatWrapping;
  lamp.anisotropy=8;
  texture.serviceMarks=lamp;
  texture.name='Stargazer • witness marks';
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.anisotropy=8;
  return texture;
}
export function shipGrain(){
  stock??=load().catch(error=>{stock=undefined;throw error;});
  return stock;
}

// Surface gradient in view metres. Damp subpixel relief and limit slopes on
// sliver triangles. The roughness still carries the unresolved highlights.
export const relief=`
  vec3 tooling(vec3 n,vec3 p,float depth) {
    vec3 a=cross(dFdy(p),n),b=cross(n,dFdx(p));
    float area=dot(a,dFdx(p));
    vec3 slope=(a*dFdx(depth)+b*dFdy(depth))*sign(area)/max(abs(area),1e-12);
    return normalize(n-slope*inversesqrt(1.+32.*dot(slope,slope)));
  }
  float striation(float angle){
    return cos(angle)*(1.-smoothstep(.9,3.05,fwidth(angle)));
  }
`;

const point='centroid varying vec3 stockAt,stockFace;\n';
const declarations=point+organic+relief+`
  uniform sampler2D machineStock;
  uniform vec4 finishing;
  float woven(vec3 p,vec3 face){
    vec3 phase=p*vec3(3470.,4590.,3780.);
    vec3 thread=vec3(striation(phase.x),striation(phase.y),striation(phase.z));
    float warp=dot(thread,1.-abs(face));
    float twill=striation(dot(phase,vec3(.27,.392,-.32)));
    return .57*warp+.46*twill;
  }
`;

const surface=`
  vec3 here=stockAt*finishing.x;
  vec3 nearMark=grownOn(machineStock,here).rgb;
  vec3 wideMark=grownOn(machineStock,here.zxy*.237+vec3(.241,.774,.52)).rgb;
  vec3 axis=normalize(stockFace);
  float footprint=max(1e-6,length(fwidth(stockAt)));
  float bend=length(fwidth(axis))/footprint;
  float worn=finishing.y*smoothstep(46.,440.,bend)*smoothstep(.14,.69,nearMark.r);
  float tooth=nearMark.g-.5;
  float stain=(nearMark.r*.63+wideMark.r*.37-.5)*finishing.z;
  float cuts=nearMark.b*(.26+1.08*wideMark.r);
  float yarn=finishing.w*woven(stockAt,axis);
  // The top of the sill is cut across its depth. Following the vertical
  // pass over that face left centimetre-wide bands in the lamp reflection.
  float wall=striation(dot(stockAt,vec3(127.,4371.,213.))+wideMark.r*3.);
  float sill=striation(dot(stockAt,vec3(153.,207.,4371.))+wideMark.r*3.);
  float brush=mix(wall,sill,axis.y*axis.y)*metalnessFactor;
  float edgeMode=clamp(.33*worn+.44*cuts*finishing.y,0.,.39);
  diffuseColor.rgb*=1.+.61*stain+.17*tooth+.16*yarn+.055*brush;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.394,.354,.307),edgeMode*(1.-metalnessFactor));
  roughnessFactor=clamp(roughnessFactor+.27*stain+.19*tooth+.049*brush-.14*worn+
    .071*yarn+.19*cuts,.086,.978);
  float facing=clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.);
  diffuseColor.rgb+=diffuseColor.rgb*finishing.w*.78*facing*facing;
  float thickness=(.000148*tooth+.000047*brush+.00019*stain-.00019*cuts+.00016*yarn);
  normal=tooling(normal,-vViewPosition,thickness*(1.-smoothstep(.003,.013,footprint)));
`;

export function season(material,texture){
  if(material.machineStock)return;
  if(material.name==='Opal'||material.name==='Glass')return spunGlass(material,texture);
  const values=texture.userData.stock.get(material.name);
  if(!values)return;
  // Retain the material's own compilation hooks, e.g. the port's occlusion mask.
  const compile=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.machineStock=texture;
  const turned=material.userData.turned?casing:'';
  material.customProgramCacheKey=()=>key+' • ship finish'+turned;
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    shader.uniforms.machineStock={value:texture};
    shader.uniforms.finishing={value:values};
    if(turned){
      shader.uniforms.serviceMarks={value:texture.serviceMarks};
      shader.fragmentShader='uniform sampler2D serviceMarks;\n'+shader.fragmentShader;
    }
    shader.vertexShader=point+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      stockAt=position;
      stockFace=normal;`);
    shader.fragmentShader=declarations+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      ${surface}
      ${turned}`);
  };
  material.needsUpdate=true;
}

// Only the inside set sees these flush fasteners. The two scenes use
// exactly the same local frame pivot as the native 05 • Window collection.
export async function trimWindow(scene){
  const pane=scene.getObjectByName('05 • Window');
  if(!pane)return;
  const trim=await cradle('port-trim');
  for(const {name,color,rough,metal,geometry} of trim.parts){
    const part=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:rough,metalness:metal,
      name,userData:{shipFitting:true}}));
    part.name=name;
    pane.add(part);
  }
  distantArm(scene);
}

export function finishCabin(scene,texture){
  scene.traverse(object=>{
    if(object.material?.userData?.shipFitting)season(object.material,texture);
  });
}
