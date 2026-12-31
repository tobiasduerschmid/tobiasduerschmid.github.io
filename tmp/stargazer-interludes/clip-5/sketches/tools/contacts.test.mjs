// Run from sketches with node --test tools/contacts.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {surface,topology} from './contacts/surface.mjs';
import {crossings,examine,reachesBed,worldPoints} from './contacts/contacts.mjs';
import {humanParts,partition,swimmerParts} from './contacts/skin.mjs';
import {motion,exposedScenes} from './contacts/motion.mjs';
import {exposures,windows} from './contacts/sequence.mjs';
import {confirmInterval} from './contacts/interval.mjs';
import {blend} from './contacts/shape-keys.mjs';
import {identity,instances,unpack,snapshot} from './contacts/batch.mjs';

const triangle=topology([0,1,2]);
const plate=[-2,-2,0, 2,-2,0, 0,2,0];
const finger=[-.2,0,-1, .2,0,-1, .05,0,1];
function sheet(points=plate,from=null,label='photometer'){
  return {...surface(triangle,new Float64Array(points),from),label};
}
function limb(points=finger,options={}){
  return {...sheet(points),limb:true,part:'R digit 2',owner:'listener',label:'listener middle finger',...options};
}
const prop=sheet=>({key:sheet.label,extent:sheet.extent,resolve:()=>sheet});
const offset=(v,dz)=>v.map((value,k)=>k%3===2?value+dz:value);

test('contact replay distinguishes a curved path over a rail from a strike between clean frames',async()=>{
  const end=1/24,world={};
  function sample(arch){
    return (t,start,lenses)=>{
      const [[,history]]=lenses.frame(world);
      const x=arch*Math.sin(Math.PI*t/end);
      const tip=finger.map((v,i)=>i%3===2?v*.01:v);
      const raised=offset(tip,-3+6*t/end).map((v,i)=>i%3===0?v+x:v);
      const events=history.sample([limb(raised)],[prop(sheet())]);
      return {includes:hit=>history.includes(hit.keys),contacts:events.map(c=>({...c,time:start+(t-start)*c.fraction}))};
    };
  }
  const primary=exposedScenes();
  sample(0)(0,0,primary);
  const candidate=sample(0)(end,0,primary);
  assert.equal(candidate.contacts.length,1);
  assert.deepEqual(await confirmInterval(0,end,candidate,sample(5)),[]);
  const through=await confirmInterval(0,end,candidate,sample(0));
  assert.ok(through.some(c=>Math.abs(c.time-end*(3-.01)/6)<1e-6));
});

test('replay follows the two participants even as unrelated props leave the shot',async()=>{
  const suspect={checked:1,solids:2,contacts:[{time:.01,keys:['hand','rail']}]};
  const scene=keys=>()=>({checked:1,solids:keys.length-1,contacts:[],includes:hit=>hit.keys.every(k=>keys.includes(k))});
  assert.deepEqual(await confirmInterval(0,1/24,suspect,scene(['hand','rail'])),[]);
  await assert.rejects(confirmInterval(0,1/24,suspect,scene(['wing','rail','bud'])),/changed/);
  await assert.rejects(confirmInterval(0,1/24,suspect,scene(['hand','pane','bud'])),/changed/);
});

test('a fitted collar belongs to one wearer and remains solid to a second alien',()=>{
  const root={},wearer={parent:root};
  const worn=prop({...sheet(),wearer});
  const head={limb:false,fullBody:true,external:true,part:'trunk'};
  const owner=limb(finger,{...head,skin:wearer});
  const visitor=limb(finger,{...head,skin:{parent:root},owner:'guest'});
  assert.equal(examine([owner],[worn]).length,0);
  assert.equal(examine([visitor],[worn]).length,1);
  // Two characters sharing one instanced draw must not share exemptions.
  const batch={};
  const a=limb(finger,{...head,skin:batch,owner:'school#0'});
  const b=limb(plate,{...head,skin:batch,owner:'school#1'});
  assert.equal(examine([a,b],[]).length,1);
});

test('a hand pressing sand must reach the surface without sinking through it',()=>{
  const horizontal=vertices=>vertices.map((v,i)=>vertices[i%3===0?i:i%3===1?i+1:i-1]);
  const bed=sheet(horizontal(plate)),tip=distance=>limb(horizontal(offset(finger,1+distance)));
  const pad=tip(.001),original=pad.xyz.slice();
  assert.equal(reachesBed([pad],bed,.005),true);
  assert.deepEqual(pad.xyz,original);
  assert.equal(examine([pad],[prop(bed)]).length,0);
  assert.equal(reachesBed([tip(.007)],bed,.005),false);
  assert.equal(examine([tip(-.001)],[prop(bed)]).length,1);
});

test('a finger passing through a thin instrument identifies both surfaces in world space',()=>{
  const hits=examine([limb()],[prop(sheet())]);
  assert.equal(hits.length,1);
  assert.equal(hits[0].a,'listener middle finger');
  assert.equal(hits[0].b,'photometer');
  assert.ok(Math.abs(hits[0].point[2])<1e-6);
});

test('a crossing identifies the original vertex IDs on the limb and the prop',()=>{
  // The sleeve lies outside the prop. The palm, offset into the same
  // buffer, is the part the artist needs to locate in the rig.
  const pose=surface(topology([0,1,2,5,3,4]),new Float32Array([...offset(finger,4),...finger]));
  const [hit]=examine([{...pose,limb:true,label:'right hand'}],[prop(sheet())]);
  assert.equal(hit.a,'right hand');
  assert.equal(hit.b,'photometer');
  assert.deepEqual(hit.triangles.map(x=>x.slice().sort()),[[3,4,5],[0,1,2]]);
});

test('a prop streamed into the same buffer keeps its first pose until a hand reaches it',()=>{
  const channel={version:0,array:new Float32Array(offset(plate,-2))};
  const pose=()=>{
    const points=snapshot(channel);
    const extent=surface(triangle,points).box;
    return {key:'hinge',extent,resolve:()=>sheet(points,null,'hinge')};
  };
  const path=motion();
  assert.deepEqual(path.sample([limb()],[pose()]),[]);
  channel.array.set(offset(plate,2));
  channel.version++;
  const hits=path.sample([limb()],[pose()]);
  assert.equal(hits.length,1);
  assert.equal(hits[0].b,'hinge');
  assert.ok(Math.abs(hits[0].fraction-.25)<1e-6);
});

test('a change to packed data preserves the previous index and vertex ranges',()=>{
  const faces={array:new Uint16Array([0,1,2]),version:0};
  const points={data:{version:0},array:new Float32Array([2,5,9,31])};
  const first=snapshot(faces),position=snapshot(points,p=>p.array.subarray(1));
  faces.array.reverse();
  faces.version++;
  points.array.fill(3);
  points.data.version++;
  assert.deepEqual([...first],[0,1,2]);
  assert.deepEqual([...position],[5,9,31]);
  assert.deepEqual([...snapshot(faces)],[2,1,0]);
  assert.deepEqual([...snapshot(points,p=>p.array.subarray(1))],[3,3,3]);
});

test('separate lenses in one instrument batch retain their own triangles and poses',()=>{
  const positions=new Float32Array([...offset(plate,2),0,0,0,...plate]);
  const indices=new Uint16Array([0,1,2,0,0,0,4,5,6]);
  const front={vertexStart:0,vertexCount:3,indexStart:0,indexCount:3};
  const rear={vertexStart:4,vertexCount:3,indexStart:6,indexCount:3};
  function lens(range){
    const {xyz,faces}=unpack(positions,indices,range);
    return {...surface(topology(faces),xyz),label:'lens'};
  }
  assert.deepEqual(examine([limb()],[prop(lens(front))]),[]);
  assert.equal(examine([limb()],[prop(lens(rear))]).length,1);
  assert.deepEqual([...unpack(positions,null,rear).xyz],plate);
  assert.throws(()=>unpack(positions,indices,{...rear,indexStart:0}),/outside/);
});

test('a batch can hide a lens and retire a slot without losing a later visible part',()=>{
  const slots={isBatchedMesh:true,instanceCount:3,maxInstanceCount:5,getVisibleAt(i){
    if(i===1)throw Error('Invalid instanceId 1');
    return i!==2;
  }};
  assert.deepEqual([...instances(slots)],[0,3]);
  assert.deepEqual([...instances({isInstancedMesh:true,count:2})],[0,1]);
  assert.deepEqual([...instances({})],[0]);
});

test('legal touches, including a sliding pad, and occlusion from a camera do not count',()=>{
  const flat=[0,0,0,.25,.2,0,.2,-.2,0];
  for(const p of [flat,offset(flat,1),[0,0,0,.25,.2,.4,.2,-.2,.4]]){
    assert.deepEqual(examine([limb(p)],[prop(sheet())]),[]);
  }
  assert.equal(crossings(sheet(plate,offset(plate,.1)),sheet()),undefined);
});

test('an overlapping bounding box alone cannot prove penetration',()=>{
  const far=[1.7,.8,-1,1.9,.1,1,1.9,1.2,-1];
  assert.equal(crossings(limb(far),sheet()),undefined);
});

test('each owner can hit itself, another limb or another performer, including matching bone names',()=>{
  for(const [owner,part] of [['listener','trunk'],['listener','L palm'],['listener','R digit 1'],['captain','R digit 2']]){
    const body=limb(plate,{owner,part,limb:part!=='trunk'});
    assert.equal(examine([body,limb()],[]).length,1);
    assert.equal(examine([limb(),body],[]).length,1);
  }
});

test('two sides of one sleeve meeting at their sewn edge are legal',()=>{
  const vertices=new Float32Array([0,0,0, 1,0,0, 0,1,0, 0,0,-1]);
  const indexed=partition([0,1,2, 0,3,1],['arm','hand','arm','hand']);
  assert.equal(indexed.length,2);
  const skin=indexed.map(({part,shape})=>({...surface(shape,vertices),limb:true,owner:'crew',part}));
  assert.deepEqual(examine(skin,[]),[]);
});

test('a tiny crossing is preserved when the same scene is far from the origin',()=>{
  const panel=new Float32Array(plate);
  const tip=new Float32Array(finger.map(x=>x*2e-6));
  // The hand becomes small as it recedes. Rounding each world coordinate
  // to the nearest float would flatten it against the pane.
  for(const z of [0,120]){
    const matrix={elements:[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,z,1]};
    const hit=crossings(limb(worldPoints(tip,matrix)),sheet(worldPoints(panel,matrix)));
    assert.ok(hit);
    assert.ok(Math.abs(hit.point[2]-z)<1e-7);
  }
});

test('a translation and reflection of a performer affect collisions without changing the source pose',()=>{
  const local=new Float32Array(finger);
  const world=worldPoints(local,{elements:[-1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,4,1]});
  assert.equal(crossings(limb(world),sheet()),undefined);
  assert.ok(crossings(limb(world),sheet(offset(plate,4))));
  assert.deepEqual(local,new Float32Array(finger));
});

test('a moving hand tunnels through a small bevel between two clear frames',()=>{
  const a=offset(finger,-7),b=offset(finger,2);
  assert.equal(crossings(sheet(a),sheet()),undefined);
  assert.equal(crossings(sheet(b),sheet()),undefined);
  const hit=crossings(sheet(b,a),sheet());
  assert.ok(Math.abs(hit.fraction-2/3)<1e-6);
});

test('continuous checks include a moving prop and a stationary hand',()=>{
  const hit=crossings(sheet(),sheet(offset(finger,4),offset(finger,-2)));
  assert.ok(Math.abs(hit.fraction-1/6)<1e-6);
  assert.equal(crossings(sheet(offset(finger,4),offset(finger,-2)),sheet(offset(plate,8),offset(plate,2))),undefined);
});

test('a blade can pass between the sampled poses with only edge-edge witnesses',()=>{
  const a=[-4,-.2,0, 4,-.2,0, 0,.2,0],b=[-.2,-4,0, .2,-4,0, 0,4,0];
  assert.ok(Math.abs(crossings(sheet(a),sheet(offset(b,2),offset(b,-1))).fraction-1/3)<1e-6);
});

test('an oblique wing turning past a hand can cross twice between two clear poses',()=>{
  // In the first pose the wing is in z=1. In the second it is in x=1.
  // In each pose the hand is on the same side of that pose's plane.
  const before=[-7.8,-2,1, 4.2,-2,1, -1.8,2,1];
  const after=[1,-2,4.2, 1,-2,-7.8, 1,2,-1.8];
  const hand=limb([0,0,0, 0,.1,.025, .1,.06,0]);
  for(const [start,end] of [[before,after],[after,before]]){
    assert.equal(crossings(hand,sheet(start)),undefined);
    const hit=crossings(hand,sheet(end,start));
    assert.ok(hit.fraction>0&&hit.fraction<.5);
  }
});

test('the broad phase follows motion, including reversing the same path on a seek',()=>{
  const before=offset(finger,-3),after=offset(finger,7);
  for(const [start,end] of [[before,after],[after,before]]){
    const moving={...limb(),...surface(triangle,end,start)};
    assert.equal(examine([moving],[prop(sheet())]).length,1);
  }
});

test('a missing vertex or a topology change cannot silently pass the test',()=>{
  assert.throws(()=>surface(triangle,[0,0,0,1,0,0]),/nonfinite/);
  assert.throws(()=>surface(triangle,plate,[1,2,3]),/Topology/);
  assert.throws(()=>topology([0,1,2,3]),/triangles/);
});

test('human fingers, lower legs and unmoved torso are all represented in the posed surface',()=>{
  // The sparse weights omit the last three vertices. The first row
  // includes a weaker second joint, as it would near a knuckle.
  const bytes=new ArrayBuffer(128);
  new Uint16Array(bytes,0,6).set([0,1,2,3,4,5]);
  new Uint32Array(bytes,12,7).set([0,2,3,4,5,6,7]);
  new Uint8Array(bytes,40,7).set([3,1,1,1,2,2,2]);
  new Float32Array(bytes,48,7).set([.25,.75,1,1,1,1,1]);
  const mesh={index:{array:[0,1,2,3,4,5,6,7,8]},attributes:{position:{count:9}}};
  const regions=humanParts(mesh,{index:[0,6],offsets:[12,7],joints:[40,7],weights:[48,7]},
    bytes,['index_02_l','calf_twist_01_r','upperarm_l']);
  assert.deepEqual(regions.map(r=>r.part).sort(),['L digit index','R calf','trunk']);
  const skins=regions.map(({shape,part})=>({
    ...surface(shape,[...finger,...offset(finger,-5),...plate]),owner:'crew',skin:mesh,
    part,label:part,limb:part!=='trunk'
  }));
  assert.deepEqual(examine(skins,[]).map(h=>[h.a,h.b]),[['L digit index','trunk']]);
});

test('a thin pane can be crossed exactly on an output frame, or touched and released',()=>{
  const hand=[-.4,0,0,.4,0,0,0,.2,0];
  function travel(track,movingGlass=false){
    const check=motion();
    return track.flatMap(z=>check.sample(
      [limb(offset(hand,movingGlass?0:z))],
      [prop(sheet(offset(plate,movingGlass?-z:0)))]
    ));
  }
  for(const movingGlass of [false,true]){
    const hits=travel([-1,0,1],movingGlass);
    assert.equal(hits.length,1);
    assert.equal(hits[0].fraction,0);
    assert.deepEqual(travel([-1,0,-1],movingGlass),[]);
    assert.deepEqual(travel([0,1,2],movingGlass),[]);
    assert.deepEqual(travel([-1,0,0,-1],movingGlass),[]);
  }
});

test('a moving prop is compared using both frames even if neither pose overlaps',()=>{
  const check=motion();
  const blade=z=>{
    const pose=sheet(offset(finger,z));
    return {key:'blade',...prop(pose)};
  };
  const fixed=limb(plate);
  assert.deepEqual(check.sample([fixed],[blade(-2)]),[]);
  const [contact]=check.sample([fixed],[blade(4)]);
  assert.ok(Math.abs(contact.fraction-1/6)<1e-6);
  assert.deepEqual(check.sample([fixed],[blade(5)]),[]);
});

test('a pan can compact fixed arches into new slots while a load really does pass a hand',()=>{
  const check=motion();
  const mesh={userData:{fixedInstances:true},instanceMatrix:{array:new Float32Array(32)}};
  const arch=(slot,z)=>{
    mesh.instanceMatrix.array[16*slot+14]=z;
    return {...prop(sheet(offset(finger,z))),key:identity(mesh,slot)};
  };
  const open=limb(plate);
  assert.deepEqual(check.sample([open],[arch(0,-3),arch(1,4)]),[]);
  assert.deepEqual(check.sample([open],[arch(0,4)]),[]);
  mesh.userData.instanceKey=()=> 'cargo 5';
  assert.deepEqual(check.sample([open],[arch(0,4)]),[]);
  assert.equal(check.sample([open],[arch(1,-3)]).length,1);
  mesh.userData.instanceKey=()=> 'cargo 6';
  assert.deepEqual(check.sample([open],[arch(1,4)]),[]);
});

test('a hard cut, an absent performer and a different instance do not create phantom motion',()=>{
  const check=motion();
  const first=limb(offset(finger,-4)),last=limb(offset(finger,4));
  const props=[{key:'instrument',...prop(sheet())}];
  assert.deepEqual(check.sample([first],props),[]);
  check.reset();
  assert.deepEqual(check.sample([last],props),[]);
  check.sample([],props);
  assert.deepEqual(check.sample([first],props),[]);
  assert.deepEqual(check.sample([{...last,key:'understudy'}],props),[]);
  assert.throws(()=>check.sample([first,first],props),/duplicate/);
});

test('the same shape on different actors stays independent through a moving crowd',()=>{
  const check=motion();
  const passing=(owner,z)=>limb(offset(finger,z),{owner,label:owner});
  const other=limb(plate,{owner:'other',label:'other'});
  const sample=z=>check.sample([passing('a',z),passing('b',12),other],[]);
  assert.deepEqual(sample(-4),[]);
  const hits=sample(4);
  assert.equal(hits.length,1);
  assert.deepEqual([hits[0].a,hits[0].b].sort(),['a','other']);
});

const edit=[
  {number:1,from:0,duration:1,scene:'cabin'},
  {number:2,from:1,duration:1,scene:'bay',dissolve:.5},
  {number:3,from:2,duration:1,scene:'bay'}
];
test('a second lens keeps tracking an outgoing cast while another world takes over',()=>{
  const hall={isScene:true},ocean={isScene:true},lens=exposedScenes();
  const pass=(main,extra,height)=>{
    extra.forEach(lens.render);
    const results=[];
    for(const [scene,path] of lens.frame(main)){
      const item=scene===hall?offset(finger,height):offset(finger,-2);
      results.push([scene===hall?'hall':'sea',path.sample([limb(item)],[prop(sheet())]).length]);
    }
    return results.sort();
  };
  assert.deepEqual(pass(hall,[hall],-2),[['hall',0]]);
  assert.deepEqual(pass(ocean,[ocean,hall,hall],2),[['hall',1],['sea',0]]);
  assert.deepEqual(pass(ocean,[],2),[['sea',0]]);
  // No sweep through a gap after the reflection disappears.
  assert.deepEqual(pass(ocean,[hall],-2),[['hall',0],['sea',0]]);
});

test('both sides keep moving in a dissolve and each shot ends before its hard cut',()=>{
  const schedule=windows(edit,{fps:4}).flatMap(r=>r.segments.map(segment=>[...exposures(segment)]));
  assert.deepEqual(schedule,[[0,.25,.5,.75,1,1.25],[1,1.25,1.5,1.75],[2,2.25,2.5,2.75]]);
});
test('a short exact-time repro also visits every actual output frame in range',()=>{
  const segment=windows(edit,{shots:'1,3-3',from:2.1125,to:2.36,fps:8})[0].segments[0];
  assert.deepEqual([...exposures(segment)],[2.1125,2.125,2.25]);
  for(const options of [{shots:'4'},{shots:'1-3,2-1'},{from:1,to:0},{fps:0},{fps:NaN}]){
    assert.throws(()=>windows(edit,options));
  }
});

test('the sweep continues from the last frame up to a cut but never crosses into the next shot',()=>{
  const segment=windows(edit,{shots:'2',fps:4})[0].segments[0];
  const times=[...exposures(segment,true)];
  assert.ok(times.some(t=>t>1.99));
  assert.ok(times.every(t=>t>=1&&t<2));
  assert.deepEqual([...exposures({...segment,end:1.0000001},true)],[1]);
});

test('a moving object has no path against a hand which just appeared',()=>{
  const check=motion();
  const propAt=z=>({key:'rudder',...prop(sheet(offset(finger,z)))});
  check.sample([], [propAt(-3)]);
  assert.deepEqual(check.sample([limb(plate)], [propAt(3)]),[]);
  assert.equal(check.sample([limb(plate)], [propAt(-3)]).length,1);
});

test('a new prop or level of detail still checks the current pose without inventing a sweep',()=>{
  const check=motion();
  const paddle={key:'rudder',...prop(sheet())};
  check.sample([limb(offset(finger,-3))],[]);
  assert.deepEqual(check.sample([limb(offset(finger,3))],[paddle]),[]);
  const revised={...sheet(),...surface(topology([2,1,0]),plate)};
  assert.deepEqual(check.sample([limb(offset(finger,-3))],[{key:'rudder',...prop(revised)}]),[]);
  assert.equal(check.sample([limb(finger)],[paddle]).length,1);
});

test('a limb already inside a solid on the first visible frame must fail, while a hollow room is legal',()=>{
  const box=topology([0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,2,3,7,2,7,6,0,4,7,0,7,3,1,2,6,1,6,5]);
  const hull={...surface(box,[-2,-2,-2,2,-2,-2,2,2,-2,-2,2,-2,-2,-2,2,2,-2,2,2,2,2,-2,2,2]),label:'hull'};
  assert.deepEqual(examine([limb()],[prop(hull)]),[]);
  const inside=examine([limb()],[prop({...hull,filled:true})]);
  assert.equal(inside.length,1);
  assert.equal(inside[0].b,'hull');
  assert.deepEqual(examine([limb(offset(finger,4))],[prop({...hull,filled:true})]),[]);
});

test('being inside a solid’s bounding box is insufficient if the hand is outside its sloping faces',()=>{
  const tetra={...surface(topology([0,2,1,0,1,3,1,2,3,2,0,3]),
    [0,0,0,4,0,0,0,4,0,0,0,4]),label:'pyramid',filled:true};
  const high=limb([2,2,2,2.2,2,2,2,2.2,2]);
  assert.deepEqual(examine([high],[prop(tetra)]),[]);
});

test('an unfolding petal can cross a hand while the shared rest mesh stays clear',()=>{
  const influences=[0,0];
  const open=blend(influences);
  influences[1]=.5;
  const rise=blend(influences);
  influences[1]=0;
  const keys=[offset(plate,2),offset(plate,3),offset(plate,-2)];
  const move=motion();
  assert.deepEqual(move.sample([limb()],[prop(sheet(open.points(keys)))]),[]);
  assert.equal(move.sample([limb()],[prop(sheet(rise.points(keys)))]).length,1);
  assert.equal(open.points(keys)[2],2);
});

test('relative and negative morph weights include the extremum in the broad phase',()=>{
  const fin=blend([-.5,.25],true);
  const rest=[-1,0,4, 1,2,6], first=[1,1,0, 2,2,8], second=[0,0,-1, 1,1,1];
  const box=fin.box([rest,first,second]);
  assert.deepEqual(box,[-2,-1,-.25,.75,1.75,6.25]);
  const posed=fin.points([rest,first,second]);
  for(let i=0;i<posed.length;i++){
    assert.ok(posed[i]>=box[i%3]&&posed[i]<=box[i%3+3]);
  }
  assert.throws(()=>blend([NaN]));
  assert.throws(()=>fin.points([rest,first]));
  assert.throws(()=>fin.box([rest,first]));
});

test('the tail and wing can strike a neighbour or a prop without any arm bones',()=>{
  const points=new Float32Array([
    -.3,0,-.2, -.4,0,-.1, -.5,0,.2,
    .03,0,.9, 0,0,1.5, -.02,0,2.4,
    -.05,0,.05,.04,0,.1,.03,0,.03
  ]);
  const rest={getX:i=>points[i*3],getZ:i=>points[i*3+2]};
  const bones={count:9,getComponent:()=>0},held={getComponent:(_,j)=>j===0?1:0};
  const regions=swimmerParts({index:{array:[0,1,2,3,4,5,6,7,8]},attributes:{bones,held,position:rest}});
  const pose=new Float32Array([...finger,...offset(finger,4),...offset(finger,8)]);
  const skins=regions.map(({part,shape})=>({
    ...surface(shape,pose),part,owner:'one',label:part,limb:part!=='trunk'
  }));
  skins.push({...sheet(offset(plate,4),null,'neighbour'),owner:'two',part:'trunk'});
  const hits=examine(skins,[prop(sheet()),prop(sheet(offset(plate,8),null,'behind'))]);
  assert.deepEqual(hits.map(h=>[h.a,h.b]).sort(),[['L wing','photometer'],['tail','neighbour']]);
});
