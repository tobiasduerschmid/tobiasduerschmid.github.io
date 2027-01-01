// The same cast-space guide files drive editable Blender curves. Place the
// returned group under the posed head multiplied by its inverse rest matrix.
import * as T from '/three/three.module.js';
import {defaultLibrary} from './crew/library.mjs';
import {coatFor} from './film-facial-fibres.mjs';
import {strands} from './film-groom-strands.mjs';
import {dressingLight,keratin,windowLight} from './film-groom-light.mjs';
import {attachedToSkin} from './film-groom-binding.mjs';
import {carriedBySkin,onProcessor} from './film-groom-roots.mjs';
import {crewLights} from './film-crew-light.mjs';
import {hairDepth,hairField} from './film-groom-depth.mjs';
import {neckField,tendrilShade} from './film-groom-shade.mjs';

const cast=new Set(['sophia','mara','malik','captain']);
// Hair piled up on the head sways a little as one: the share at its outer end. A tied knot hardly does, cropped hair not at all.
const bulk={sophia:.07,mara:.22,malik:0,captain:0};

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
  const hang=new T.Vector4(0,0,0,skull.centre.y-.05);
  uniforms.hang={value:hang};
  // What loose hair and its shadow follow (crew/follow.mjs) and meet (film-groom-shade.mjs).
  const trail=new T.Matrix4(),back=new T.Matrix4();
  const strongest=new T.Vector3(),neck=neckField(hang.w);
  uniforms.skinRound={value:neck.texture};
  uniforms.neckAxis={value:neck.axis};
  uniforms.trail={value:trail};
  uniforms.bulk={value:bulk[key]};
  // Rooted hair is carried by the graphics card; the few hard things on the skin (Mara's nose stud) by the processor.
  const carrier=onProcessor()?null:carriedBySkin(uniforms);
  const hair=keratin(uniforms,key);
  const beard=keratin(uniforms,key,true);
  // Lone hairs (locks the packet marks "thin") are blended lines with the
  // same light as the mass, sharing its measured fields.
  const wisp=keratin(uniforms,key,false,true);
  for(const name of ['hairField','fieldLower','fieldPerMetre','depthSlab','depthBody','depthLower','depthPerMetre','bundleSpread'])wisp.uniforms[name]=hair.uniforms[name];
  const coats={hair,beard,wisp,whisker:keratin(uniforms,key,true,true)};
  group.userData.dim=dim;
  const materials=new Map();
  const skin=attachedToSkin();
  // Lone hairs throw their shadow away from the strongest lamp before the face.
  const key_=new T.Vector3(),ray=new T.Vector3(),turn=new T.Matrix4();
  const down=new T.Vector3();
  group.userData.follows=meta.locks.some(lock=>lock.thin&&lock.surface===undefined);
  let field,filled=false;
  group.userData.express=(mesh,delta,trailing)=>{
    if(!filled&&mesh.geometry.getAttribute('rest')){filled=true;field.fillHead(mesh,hang.w-.045);}
    if(trailing)trail.copy(delta).invert().multiply(trailing);
    else trail.identity();
    for(const i of [0,5,10,15])trail.elements[i]--;
    group.updateWorldMatrix(true,false);
    turn.copy(group.matrixWorld).invert();
    down.set(0,-1,0).transformDirection(turn);
    down.y+=1;
    down.clampLength(0,.6);
    hang.set(down.x,down.y,down.z,hang.w);
    const free={hang,centre:skull.centre,trail};
    if(group.userData.follows)neck.update(mesh,back.copy(delta).invert());
    carrier?.express(mesh,delta);
    if(!light)return skin.express(mesh,delta,null,free);
    const {fixture,flux}=crewLights(light);
    let best=0;
    fixture.forEach((lamp,i)=>{
      const power=flux[i].x+flux[i].y+flux[i].z;
      if(!(power>0))return;
      ray.set(lamp.x,lamp.y,lamp.z).applyMatrix4(turn).sub(uniforms.center.value);
      const front=ray.z/ray.length(),share=power/(ray.lengthSq()+.06)*Math.max(0,front+.35);
      if(share>best){best=share;key_.copy(ray).normalize();}
    });
    if(best)strongest.copy(key_);
    else strongest.set(0,0,0);
    skin.express(mesh,delta,best?key_:null,free);
  };
  function add(obj,record){
    (carrier&&record.m&&record.surface!==undefined?carrier:skin).bind(obj,record,bytes);
    group.add(obj);
  }
  // Without gear its parts are never built: nothing of them is drawn,
  // lit, bound to the skin or seen by the shadow atlas.
  for(const part of meta.hardware){
    if(!gear&&isGear(part))continue;
    add(fit(meta,part,bytes,materials,uniforms),part);
  }
  group.userData.gear=gear;
  const free=[];
  for(const lock of meta.locks){
    // A lock marked "on" lies as the gear presses it and is drawn only
    // with the gear, one marked "off" is its free twin (hair shape's mark).
    if(lock.gear&&lock.gear!==(gear?'on':'off'))continue;
    if(lock.name==='Contact shade'&&lock.m===2&&!lock.free)continue;     // the first form of it stayed behind on a turning neck
    // Its second form (underHair in film-groom-binding.mjs) has never been seen: the normals it writes are rounded to nothing, so its
    // lines have no width. Mending that would darken the skin under every fringe, so it is left out here until somebody decides for it.
    if(lock.free&&carrier)continue;
    const material=coatFor(lock,coats,uniforms);
    const obj=strands(meta,lock,bytes,material);
    if(material===coats.shade)obj.renderOrder=-1;   // on the skin, before the hairs over it
    add(obj,lock);
    if(material!==hair&&material!==wisp)continue;
    free.push(obj);
  }
  // Dense hair in master quality is more work than the graphics card gives to one piece of a picture: hand it over lock by lock.
  if(master)for(const obj of group.children){
    if(!obj.geometry.getAttribute('dye'))continue;
    const own=obj.onBeforeRender;
    obj.onBeforeRender=function(renderer,...rest){renderer.getContext().flush();own.call(this,renderer,...rest);};
  }
  const lone=group.children.filter(obj=>obj.geometry.getAttribute('loose'));
  skin.loosen(lone);
  const shadow=tendrilShade(lone.filter(obj=>obj.name==='Fringe'),hang.w,uniforms,strongest);
  if(shadow)group.add(shadow);
  const depth=hairDepth(free);
  hair.uniforms.depthSlab.value=depth.slab;
  hair.uniforms.depthBody.value=depth.body;
  hair.uniforms.depthLower.value.copy(depth.lower);
  hair.uniforms.depthPerMetre.value.copy(depth.perMetre);
  field=hairField(free);
  hair.uniforms.hairField.value=field.texture;
  hair.uniforms.fieldLower.value.copy(field.lower);
  hair.uniforms.fieldPerMetre.value.copy(field.perMetre);
  group.userData.disposeHairDepth=()=>{field.texture.dispose();depth.slab.dispose();depth.body.dispose();neck.texture.dispose();carrier?.dispose();};
  // The hairs a ribbon stands for lie some ten degrees apart in a combed
  // lock (more of them, and so a wider spread, in the live packets).
  hair.uniforms.bundleSpread.value=Number(new URLSearchParams(globalThis.location?.search).get('spread')??.05);
  return group;
}
