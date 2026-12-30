// Keep each root on its original triangle. Comb directions follow the change
// of surface normal as a cheek flexes or a jaw turns inside the head pose.
import * as T from '/three/three.module.js';

function blend(field,a,b,c,u,v,w,out){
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
    bindings.push({position,initial,stride,roots,ids,weights,normal,fibre,tangent});
  }
  function express(mesh,delta){
    if(!bindings.length)return;
    const rest=mesh.geometry.getAttribute('rest').array;
    const live=mesh.geometry.getAttribute('position').array;
    const skin=mesh.geometry.getAttribute('normal')?.array;
    const restNormals=mesh.geometry.getAttribute('bindNormal')?.array;
    inverse.copy(delta).invert();
    for(const binding of bindings){
      const {position,roots,ids,weights,normal,fibre}=binding;
      const facing=normal&&skin?direction:null;
      const follows=facing&&fibre&&restNormals;
      for(let i=0;i<roots;i++){
        const a=3*ids[i*3],b=3*ids[i*3+1],c=3*ids[i*3+2];
        const u=weights[i*2]/65535,v=weights[i*2+1]/65535,w=1-u-v;
        blend(rest,a,b,c,u,v,w,origin);
        blend(live,a,b,c,u,v,w,point).applyMatrix4(inverse);
        if(facing)blend(skin,a,b,c,u,v,w,facing).transformDirection(inverse);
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
    }
  }
  return {bind,express};
}
