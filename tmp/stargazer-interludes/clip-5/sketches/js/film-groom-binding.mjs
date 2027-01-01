// Keep each root on its original triangle. Comb directions follow the change
// of surface normal as a cheek flexes or a jaw turns inside the head pose.
import * as T from '/three/three.module.js';
import {followsAt} from './crew/follow.mjs';

export function blend(field,a,b,c,u,v,w,out){
  return out.set(
    u*field[a]+v*field[b]+w*field[c],
    u*field[a+1]+v*field[b+1]+w*field[c+1],
    u*field[a+2]+v*field[b+2]+w*field[c+2]
  );
}

function shifted(binding,i,move,normal){
  const {position,initial,stride}=binding;
  const end=(i+1)*stride;
  for(let j=i*stride;j<end;j+=3){
    position.array[j]=initial[j]+move.x;
    position.array[j+1]=initial[j+1]+move.y;
    position.array[j+2]=initial[j+2]+move.z;
    if(normal)normal.toArray(binding.normal.array,j);
  }
}

// Minimal rotation between normals avoids introducing a twist around narrow
// or stretching triangles. Rotate the buried root offset about its real point
// on the skin, exactly as we rotate the rest of that strand and its tangent.
function carried(binding,i,move,normal,turn){
  const {position,initial,stride,fibre,tangent}=binding;
  const p=position.array,flow=fibre.array;
  const e=turn.elements,end=(i+1)*stride;
  for(let j=i*stride;j<end;j+=3){
    const x=initial[j],y=initial[j+1],z=initial[j+2];
    p[j]=e[0]*x+e[4]*y+e[8]*z+move.x;
    p[j+1]=e[1]*x+e[5]*y+e[9]*z+move.y;
    p[j+2]=e[2]*x+e[6]*y+e[10]*z+move.z;
    const u=tangent[j],v=tangent[j+1],w=tangent[j+2];
    flow[j]=e[0]*u+e[4]*v+e[8]*w;
    flow[j+1]=e[1]*u+e[5]*v+e[9]*w;
    flow[j+2]=e[2]*u+e[6]*v+e[10]*w;
    normal.toArray(binding.normal.array,j);
  }
}

// Where the point of a hanging hair is when the head is held like this (hangs() in film-groom-light.mjs).
const swung=new T.Vector3();
function hangsAt(x,y,z,free,loose=0){
  swung.set(x,y,z);
  if(!free)return;
  if(loose&&free.trail)followsAt(swung,x,y,z,free.trail,loose,free.centre);
  const {hang,centre}=free,below=Math.max(0,hang.w-y);
  if(!below)return;
  const far=below*below/(below+.02);
  let mx=hang.x*far,mz=hang.z*far,ox=x-centre.x,oz=z-centre.z;
  const size=Math.max(.001,Math.hypot(ox,oz));
  ox/=size;oz/=size;
  const inward=Math.min(0,mx*ox+mz*oz)*.8;
  swung.x+=mx-ox*inward;swung.y+=hang.y*far;swung.z+=mz-oz*inward;
}

// The shadow of a hair that hangs from the head over a neck that turns: the
// hair's place is fixed in the head, the skin below it is where the anchor
// triangle is now. Throw the hair onto that plane, away from the strongest lamp
// (`key`, a direction in the head). Farther off it is wider and fainter, and none
// is left where the hair has gone into or far from the skin.
function underHair(binding,i,point,normal,key,free){
  const {position,initial,stride,shade}=binding,p=position.array;
  const count=stride/3,hairs=shade.hairs[i];
  // Tendrils below the ear have a shadow of their own that finds the skin as it is now (film-groom-shade.mjs).
  if(free&&initial[i*stride+1]<free.hang.w)return void shade.radius.array.fill(0,i*count,(i+1)*count);
  for(let v=0;v<count;v++){
    const j=i*stride+3*v;
    hangsAt(initial[j],initial[j+1],initial[j+2],free,shade.loose?.[i*count+v]);
    const {x,y,z}=swung;
    const h=(x-point.x)*normal.x+(y-point.y)*normal.y+(z-point.z)*normal.z;
    const slide=Math.hypot(x-h*normal.x-point.x,y-h*normal.y-point.y,z-h*normal.z-point.z);
    const high=Math.max(0,h);
    // Sideways from the foot of the hair by as much as the lamp stands sideways, at most a hair's height and a half;
    // the skin bends away under a long throw, so lift it by what a neck six centimetres in radius falls off.
    let sx=0,sy=0,sz=0,lift=.00015;
    if(key){
      const up=Math.max(.45,key.x*normal.x+key.y*normal.y+key.z*normal.z),q=Math.min(high,.012)/up;
      const along=key.x*normal.x+key.y*normal.y+key.z*normal.z;
      sx=-(key.x-along*normal.x)*q;sy=-(key.y-along*normal.y)*q;sz=-(key.z-along*normal.z)*q;
      lift-=(sx*sx+sz*sz)/.12;
    }
    p[j]=x-(h-lift)*normal.x+sx;
    p[j+1]=y-(h-lift)*normal.y+sy;
    p[j+2]=z-(h-lift)*normal.z+sz;
    const wide=.0006+.00004*hairs+.34*high;
    const left=Math.max(0,1-Math.max(0,high-.006)/.020)*Math.max(0,1-Math.max(0,slide-.012)/.014)*Math.max(0,Math.min(1,1+h/.0015));
    const dark=Math.min(.32,1.6*hairs*.0001/(2*wide))*left;
    shade.radius.array[i*count+v]=(shade.radius.array[i*count+v]<0?-1:1)*wide;
    shade.dye.array[j]=65535*dark;
    normal.toArray(binding.normal.array,j);
    binding.normal.array[j]*=32767;binding.normal.array[j+1]*=32767;binding.normal.array[j+2]*=32767;
  }
}

// The rest shape these hairs were grown on: the head's shape as it is, or as it was before one of the later corrections
// (crew/form.mjs). Their roots tell which: they lie on it. Hair grown before then goes along with the correction.
const earlier=new WeakMap();
export function grownOn(mesh,binding){
  const now=mesh.geometry.getAttribute('rest').array,moves=[mesh.userData.sinceStrands,mesh.userData.sinceHair].filter(Boolean);
  if(!moves.length)return now;
  if(binding.grownOn)return binding.grownOn;
  if(!earlier.has(now)){
    earlier.set(now,moves.map(since=>{
      const before=now.slice();
      for(let i=0;i<since.length;i++)before[i]-=since[i];
      return before;
    }));
  }
  const root=new T.Vector3(),place=new T.Vector3(),{initial,stride,roots,ids,weights}=binding;
  const away=rest=>{
    let sum=0;
    for(let i=0;i<roots;i++){
      const u=weights[i*2]/65535,v=weights[i*2+1]/65535;
      blend(rest,3*ids[i*3],3*ids[i*3+1],3*ids[i*3+2],u,v,1-u-v,place);
      sum+=root.fromArray(initial,i*stride).distanceTo(place);
    }
    return sum;
  };
  return binding.grownOn=[...earlier.get(now),now].map(rest=>[away(rest),rest]).reduce((a,b)=>b[0]<a[0]?b:a)[1];
}

export function attachedToSkin(){
  const bindings=[];
  const inverse=new T.Matrix4(),turn=new T.Matrix4();
  const rotation=new T.Quaternion();
  const origin=new T.Vector3(),point=new T.Vector3();
  const direction=new T.Vector3(),axis=new T.Vector3();
  function bind(mesh,part,buffer){
    if(part.surface===undefined)return;
    const roots=part.m?Math.max(1,Math.round(part.n*part.share)):1;
    const ids=new Uint16Array(buffer,part.surface,roots*3).slice();
    const weights=new Uint16Array(buffer,part.weights,roots*2).slice();
    const dynamic=name=>mesh.geometry.getAttribute(name)?.setUsage(T.DynamicDrawUsage);
    const position=dynamic('position');
    const initial=position.array.slice();
    const stride=initial.length/roots;
    const normal=part.m?dynamic('normal'):null;
    const fibre=part.m?dynamic('fibre'):null;
    const tangent=fibre?.array.slice();
    const shade=part.free?{radius:dynamic('signedRadius'),dye:dynamic('dye')}:null;
    if(shade)shade.hairs=Float32Array.from({length:roots},(_,i)=>14*2**((new Uint8Array(buffer,part.tone+i*part.m,1)[0]-128)/32));
    bindings.push({position,initial,stride,roots,ids,weights,normal,fibre,tangent,shade});
  }
  function express(mesh,delta,key,free){
    if(!bindings.length)return;
    const live=mesh.geometry.getAttribute('position').array;
    const skin=mesh.geometry.getAttribute('normal')?.array;
    const restNormals=mesh.geometry.getAttribute('bindNormal')?.array;
    inverse.copy(delta).invert();
    for(const binding of bindings){
      const {position,roots,ids,weights,normal,fibre}=binding,rest=grownOn(mesh,binding);
      const facing=normal&&skin?direction:null;
      const follows=facing&&fibre&&restNormals;
      for(let i=0;i<roots;i++){
        const a=3*ids[i*3],b=3*ids[i*3+1],c=3*ids[i*3+2];
        const u=weights[i*2]/65535,v=weights[i*2+1]/65535,w=1-u-v;
        blend(rest,a,b,c,u,v,w,origin);
        blend(live,a,b,c,u,v,w,point).applyMatrix4(inverse);
        if(facing)blend(skin,a,b,c,u,v,w,facing).transformDirection(inverse);
        if(binding.shade){
          underHair(binding,i,point,facing.normalize(),key,free);
          continue;
        }
        if(follows){
          blend(restNormals,a,b,c,u,v,w,axis).normalize();
          // A compressed lip can temporarily fold over a single triangle.
          // The embedded follicle follows the broader cheek, so fade the
          // turn smoothly if the two normals cease to share a hemisphere.
          const cosine=axis.dot(facing);
          if(cosine<.71)facing.lerp(axis,1.-T.MathUtils.smoothstep(cosine,0.,.71)).normalize();
          rotation.setFromUnitVectors(axis,facing);
          turn.makeRotationFromQuaternion(rotation);
          point.sub(origin.applyMatrix4(turn));
          carried(binding,i,point,facing.multiplyScalar(32767),turn);
        }else{
          shifted(binding,i,point.sub(origin),facing?.multiplyScalar(32767));
        }
      }
      position.needsUpdate=true;
      if(facing)normal.needsUpdate=true;
      if(follows)fibre.needsUpdate=true;
      if(binding.shade)binding.shade.radius.needsUpdate=binding.shade.dye.needsUpdate=true;
    }
  }
  // The shadows under loose hair go along with it: each of their ends takes the looseness of the nearest point of HAIRS.
  function loosen(hairs){
    const cell=.004,near=new Map(),key=(x,y,z)=>x*1e6+y*1e3+z,at=v=>Math.floor(v/cell)+500;
    for(const {geometry:{attributes:{position,loose}}} of hairs){
      for(let v=0;v<position.count;v+=2)if(loose.array[v]>2){
        const k=key(at(position.getX(v)),at(position.getY(v)),at(position.getZ(v)));
        if(!near.has(k))near.set(k,[]);
        near.get(k).push(position,v,loose.array[v]/255);
      }
    }
    for(const {shade,initial} of bindings)if(shade){
      shade.loose=new Float32Array(initial.length/3);
      for(let v=0;v<shade.loose.length;v++){
        const x=initial[3*v],y=initial[3*v+1],z=initial[3*v+2];
        let best=cell*cell;
        for(let c=0;c<27;c++){
          const found=near.get(key(at(x)+c%3-1,at(y)+(c/3|0)%3-1,at(z)+(c/9|0)-1));
          for(let i=0;i<(found?.length??0);i+=3){
            const p=found[i],q=found[i+1],d=(p.getX(q)-x)**2+(p.getY(q)-y)**2+(p.getZ(q)-z)**2;
            if(d<best){best=d;shade.loose[v]=found[i+2];}
          }
        }
      }
    }
  }
  return {bind,express,loosen};
}
