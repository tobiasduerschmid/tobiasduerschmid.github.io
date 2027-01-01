// What a head on its own MetaHuman rig owes the film. Epic's numbers themselves are held by tools/sets/rig/prove.mjs.
import {test} from 'node:test';
import assert from 'node:assert/strict';
const {heads,T}=await import('../../film/crew-check/rig/tools/heads.mjs');
const people={};
const of=async key=>people[key]??=await heads(key);
const far=(a,b,n)=>{let m=0;for(let i=0;i<3*n;i+=3)m=Math.max(m,Math.hypot(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2]));return 1000*m;};
for(const key of ['sophia','mara','malik','captain']){
  test(key+' at rest has exactly the shape of the film',async()=>{
    const h=await of(key);
    assert.ok(far(h.own({convergence:0}).p,h.rest,28295)<.01);
  });
  test(key+' looks where the film tells the eyes to look, also with a turned head',async()=>{
    const h=await of(key);
    for(const pose of [{eyeYaw:14,eyeNod:-6},{eyeYaw:-9,eyeNod:11,slant:1,yaw:25,nod:8,lean:-4}]){
      const a=h.shared(pose),b=h.own(pose);
      for(const k of [4,5]){
        const [u,v]=[a,b].map(x=>new T.Vector3(0,0,1).transformDirection(x.frames[k]));
        assert.ok(u.angleTo(v)*180/Math.PI<.05);
      }
    }
  });
  test(key+' shuts both eyes on a full blink',async()=>{
    const h=await of(key),{p}=h.own({blink:1,wide:.5});
    for(const ring of h.meta.rings.slice(0,2)){
      const half=ring.length/2;
      for(let k=6;k<=half-6;k+=3){
        const low=ring[k],up=ring[ring.length-k];
        assert.ok(1000*(p[3*up+1]-p[3*low+1])<1,`gap at ${k}: ${1000*(p[3*up+1]-p[3*low+1])} mm`);
      }
    }
  });
}
test('A feeling given as controls adds to the marks and stays within the reach of one control',async()=>{
  const h=await of('sophia'),both={mouthCornerPullL:1,mouthCornerPullR:1};
  const full=h.own({controls:both}).p,over=h.own({controls:both,'voice:mouthCornerPullL':.6}).p;
  assert.ok(far(full,over,24049)<1e-6);
  assert.ok(far(full,h.rest,24049)>5);
});
test('A control this rig does not have is refused by name',async()=>{
  const h=await of('sophia');
  assert.throws(()=>h.own({controls:{browHappy:1}}),/browHappy/);
});
