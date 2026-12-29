// Preserve the point on the living skin that each root grew from. Use the
// actual result after skinning so new expressions need no second set of curves.
import * as T from '/three/three.module.js';

function movement(root,live,rest,fromWorld,ids,weights){
  const i=3*root,a=ids[i]*3,b=ids[i+1]*3,c=ids[i+2]*3;
  const u=weights[root*2]/65535,v=weights[root*2+1]/65535,w=1-u-v;
  const x=u*live[a]+v*live[b]+w*live[c];
  const y=u*live[a+1]+v*live[b+1]+w*live[c+1];
  const z=u*live[a+2]+v*live[b+2]+w*live[c+2];
  const m=fromWorld;
  return [
    x*m[0]+y*m[4]+z*m[8]+m[12]-u*rest[a]-v*rest[b]-w*rest[c],
    x*m[1]+y*m[5]+z*m[9]+m[13]-u*rest[a+1]-v*rest[b+1]-w*rest[c+1],
    x*m[2]+y*m[6]+z*m[10]+m[14]-u*rest[a+2]-v*rest[b+2]-w*rest[c+2]
  ];
}

export function attachedToSkin(){
  const bindings=[];
  const inverse=new T.Matrix4();
  function bind(mesh,part,buffer){
    if(part.surface===undefined)return;
    const roots=part.m?Math.max(1,Math.round(part.n*part.share)):1;
    const ids=new Uint16Array(buffer,part.surface,roots*3).slice();
    const weights=new Uint16Array(buffer,part.weights,roots*2).slice();
    const position=mesh.geometry.getAttribute('position');
    position.setUsage(T.DynamicDrawUsage);
    const initial=position.array.slice();
    const stride=initial.length/roots;
    bindings.push({position,initial,stride,roots,ids,weights});
  }
  function express(mesh,delta){
    if(!bindings.length)return;
    const rest=mesh.geometry.getAttribute('rest').array;
    const live=mesh.geometry.getAttribute('position').array;
    inverse.copy(delta).invert();
    for(const {position,initial,stride,roots,ids,weights} of bindings){
      const target=position.array;
      for(let i=0;i<roots;i++){
        const [x,y,z]=movement(i,live,rest,inverse.elements,ids,weights);
        const end=(i+1)*stride;
        for(let j=i*stride;j<end;j+=3){
          target[j]=initial[j]+x;
          target[j+1]=initial[j+1]+y;
          target[j+2]=initial[j+2]+z;
        }
      }
      position.needsUpdate=true;
    }
  }
  return {bind,express};
}
