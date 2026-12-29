// Real tapered filaments with their roots on the changing margins of the lids.
import * as T from '/three/three.module.js';

export function eyelashes(meta,master){
  let seed=143;
  const random=()=>((seed=Math.imul(48271,seed)>>>0)/4294967296);
  const vertices=[],indices=[],strands=[];
  const segments=master?6:4;
  const female=['SophiaKo','MaraChawla'].includes(meta.name);
  for(let side=0;side<2;side++){
    const sign=side?1:-1;
    for(const upper of [true,false]){
      const loop=meta.rings[side];
      const n=upper?(master?138:90):(master?61:33);
      for(let j=0;j<n;j++){
        const t=.049+.914*(j+random())/n;
        const out=side?t:1-t;
        const k=30*(upper?2-t:t),i=Math.floor(k);
        const a=loop[i],b=loop[(i+1)%60];
        const fall=Math.pow(Math.sin(Math.PI*t),.52);
        const length=(.57+.43*random())*fall*(.4+.74*out)*(upper?(female?.0082:.0062):.0038);
        const spread=sign*(.15+.45*out+.23*(random()-.5));
        const thickness=(.89+.39*random())*(upper?.000076:.000044)*(master?1.:1.36);
        const bend=(upper?.79:-.59)*(.76+.41*random());
        strands.push({a,b,t:k-i,length,spread,thickness,bend,upper});
        const start=vertices.length/3;
        for(let q=0;q<=segments;q++){
          vertices.push(0,0,0,0,0,0,0,0,0);
          if(!q)continue;
          for(let h=0;h<3;h++){
            const row=start+3*q,j0=row+h,j1=row+(h+1)%3;
            indices.push(j0-3,j1-3,j0,j0,j1-3,j1);
          }
        }
      }
    }
  }
  const geo=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(vertices,3);
  geo.setAttribute('position',pos.setUsage(T.DynamicDrawUsage));
  geo.setIndex(indices);
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x160c0b,side:T.DoubleSide}));
  mesh.name='Cilia';
  mesh.frustumCulled=false;
  const point=new T.Vector3(),other=new T.Vector3();
  const local=new T.Vector3(),rotation=new T.Matrix3();
  function follow(face,head,blink){
    rotation.setFromMatrix4(head);
    let index=0;
    for(const {a,b,t,length,spread,bend,thickness,upper} of strands){
      point.fromBufferAttribute(face,a).lerp(other.fromBufferAttribute(face,b),t);
      for(let q=0;q<=segments;q++){
        const u=q/segments;
        const x=spread*length*u;
        const y=(upper?.00029:-.00033)+length*(bend*u*u+(upper?.078-.61*blink:-.12)*u);
        const z=.00036+length*(.94*u-.21*u*u);
        const r=thickness*(1.-.97*u);
        for(let side=0;side<3;side++){
          local.set(x+r*(side===0?1:-.5),y+r*(side-1),z+(side===1?r:-.5*r));
          local.applyMatrix3(rotation).add(point);
          pos.setXYZ(index++,local.x,local.y,local.z);
        }
      }
    }
    pos.needsUpdate=true;
  }
  return {mesh,follow};
}
