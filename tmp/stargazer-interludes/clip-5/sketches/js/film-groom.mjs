// The same cast-space guide files drive editable Blender curves. Place the
// returned group under the posed head multiplied by its inverse rest matrix.
import * as T from '/three/three.module.js';
import {defaultLibrary} from './crew/library.mjs';
import {coatFor} from './film-facial-fibres.mjs';
import {strands} from './film-groom-strands.mjs';
import {dressingLight,keratin,windowLight} from './film-groom-light.mjs';
import {attachedToSkin} from './film-groom-binding.mjs';
import {hairDepth} from './film-groom-depth.mjs';

const cast=new Set(['sophia','mara','malik','captain']);

// Communication gear a scene can take off: every hardware part whose name
// (the text before " • side") is listed here. Jewellery (Mara's nose stud,
// Sophia's rosettes) and the hair's undercoat are not gear and always stay.
// The only list of its kind: a packet part with `kind:'gear'` counts too,
// should the packets ever say it themselves.
const gearParts=new Set(['Headset','Cyan radio lamp','Hinge','Microphone','Communicator','Cyan earpiece lamp','Ear hook']);
export function isGear(part){
  return part.kind==='gear'||gearParts.has(part.name.split(' • ')[0]);
}

function coating(data,part,uniforms){
  const [color,roughness,metalness,power]=part.finish==='Hair'
    ? [data.keyColor,.72,.0,.0] : data.finishes[part.finish];
  const colour=new T.Color(...color);
  const mat=new T.MeshStandardMaterial({
    color:colour, roughness, metalness, emissive:colour, emissiveIntensity:power,
    side:T.DoubleSide,flatShading:!part.smooth
  });
  mat.name=part.finish;
  if(part.finish!=='Hair')mat.onBeforeCompile=shader=>windowLight(shader,uniforms);
  return mat;
}

function fit(meta,part,buffer,materials,uniforms){
  const raw=new Uint16Array(buffer,part.xyz,part.n*3);
  const p=new Float32Array(raw.length);
  const [x,y,z]=meta.origin,d=meta.step;
  for(let i=0;i<p.length;i+=3){
    p[i]=x+d*raw[i];
    p[i+1]=z+d*raw[i+2];
    p[i+2]=-y-d*raw[i+1];
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(p,3));
  geo.setIndex(new T.BufferAttribute(new Uint16Array(buffer,part.index,part.count).slice(),1));
  geo.computeVertexNormals();
  if(!materials.has(part.finish))materials.set(part.finish,coating(meta,part,uniforms));
  const obj=new T.Mesh(geo,materials.get(part.finish));
  obj.name=part.name+' • '+part.finish;
  return obj;
}

// The scalp shell as an ellipsoid along the head's axes: centre and radii
// of the least-squares fit a*x^2+b*y^2+c*z^2+d*x+e*y+f*z=1. The hair's
// light uses it for the shadow the whole head throws on its far side.
function skullOf(shape){
  const p=shape.getAttribute('position');
  const m=Array.from({length:6},()=>new Float64Array(7));
  const row=new Float64Array(6);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    row.set([x*x,y*y,z*z,x,y,z]);
    for(let a=0;a<6;a++){
      for(let b=0;b<6;b++)m[a][b]+=row[a]*row[b];
      m[a][6]+=row[a];
    }
  }
  for(let a=0;a<6;a++){
    let best=a;
    for(let b=a+1;b<6;b++)if(Math.abs(m[b][a])>Math.abs(m[best][a]))best=b;
    [m[a],m[best]]=[m[best],m[a]];
    for(let b=0;b<6;b++){
      if(b===a)continue;
      const k=m[b][a]/m[a][a];
      for(let c=a;c<7;c++)m[b][c]-=k*m[a][c];
    }
  }
  const s=m.map((r,a)=>r[6]/r[a]);
  const centre=new T.Vector3(-s[3]/(2*s[0]),-s[4]/(2*s[1]),-s[5]/(2*s[2]));
  const g=1+s[0]*centre.x**2+s[1]*centre.y**2+s[2]*centre.z**2;
  return {centre,radii:new T.Vector3(Math.sqrt(g/s[0]),Math.sqrt(g/s[1]),Math.sqrt(g/s[2]))};
}

async function read(path,mode){
  const res=await fetch(path);
  if(!res.ok)throw new Error('Cannot load groom '+path+' ('+res.status+')');
  return res[mode]();
}

export async function groom(key,{master=false,light,gear=true}={},assets=defaultLibrary){
  if(!cast.has(key))throw new Error('No groom for '+key);
  // &hair=<folder beside groom/> draws a trial set of packets before it is installed.
  const trial=new URLSearchParams(globalThis.location?.search).get('hair');
  const stem=trial?assets.groom(key,master).replace(/\/groom\/(?=[^/]*$)/,'/'+trial.replace(/[^\w-]/g,'')+'/'):assets.groom(key,master);
  const [meta,bytes]=await Promise.all([read(stem+'.json','json'),read(stem+'.bin','arrayBuffer')]);
  if(meta.key!==key||meta.live===!!master)throw new Error('Inconsistent groom for '+key);
  const group=new T.Group();
  group.name='Groom • '+key;
  group.userData.keyColor=new T.Color(...meta.keyColor);
  const {uniforms,dim}=dressingLight(light||{lamp:new T.Vector3(.46,1.51,.46),power:.8},meta.origin);
  const shell=fit(meta,meta.hardware.find(part=>part.name==='Undercoat'),bytes,new Map([['Hair',null]]),uniforms);
  const skull=skullOf(shell.geometry);
  shell.geometry.dispose();
  uniforms.skullCentre={value:skull.centre};
  uniforms.skullRadii={value:skull.radii};
  const hair=keratin(uniforms,key);
  const beard=keratin(uniforms,key,true);
  // Lone hairs (locks the packet marks "thin") are blended lines with the
  // same light as the mass, sharing its measured fields.
  const wisp=keratin(uniforms,key,false,true);
  for(const name of ['massDye','depthSlab','depthBody','depthLower','depthPerMetre','bundleSpread'])wisp.uniforms[name]=hair.uniforms[name];
  const coats={hair,beard,wisp};
  group.userData.dim=dim;
  const materials=new Map();
  const skin=attachedToSkin();
  group.userData.express=skin.express;
  function add(obj,record){
    skin.bind(obj,record,bytes);
    group.add(obj);
  }
  // Without gear its parts are never built: nothing of them is drawn,
  // lit, bound to the skin or seen by the shadow atlas.
  for(const part of meta.hardware){
    if(!gear&&isGear(part))continue;
    add(fit(meta,part,bytes,materials,uniforms),part);
  }
  group.userData.gear=gear;
  // Mean pigment of the free hair, weighted by the length drawn.
  const mass=new T.Vector3(),dye=new T.Vector3();
  let weight=0;
  const free=[];
  for(const lock of meta.locks){
    // A lock marked "on" lies as the gear presses it and is drawn only
    // with the gear, one marked "off" is its free twin (hair shape's mark).
    if(lock.gear&&lock.gear!==(gear?'on':'off'))continue;
    const material=coatFor(lock,coats,uniforms);
    const obj=strands(meta,lock,bytes,material);
    add(obj,lock);
    if(material!==hair&&material!==wisp)continue;
    free.push(obj);
    const colours=obj.geometry.getAttribute('dye');
    const step=Math.max(1,Math.floor(colours.count/4096));
    for(let i=0;i<colours.count;i+=step){
      mass.add(dye.fromBufferAttribute(colours,i));
      weight++;
    }
  }
  if(weight)hair.uniforms.massDye.value.copy(mass.divideScalar(weight));
  const depth=hairDepth(free);
  hair.uniforms.depthSlab.value=depth.slab;
  hair.uniforms.depthBody.value=depth.body;
  hair.uniforms.depthLower.value.copy(depth.lower);
  hair.uniforms.depthPerMetre.value.copy(depth.perMetre);
  group.userData.disposeHairDepth=()=>{depth.slab.dispose();depth.body.dispose();};
  // The hairs a ribbon stands for lie some ten degrees apart in a combed
  // lock (more of them, and so a wider spread, in the live packets).
  hair.uniforms.bundleSpread.value=Number(new URLSearchParams(globalThis.location?.search).get('spread')??.05);
  return group;
}
