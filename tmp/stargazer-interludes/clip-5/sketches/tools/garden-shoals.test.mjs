// Exercise the real morphs, camera and clock without a GPU. The clock
// continues through each bite, the school splitting and the last fish out.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {T} from './builders-on-paper.mjs';
import {timelineOf} from '../js/clip5-script.mjs';
import {crossings} from './contacts/contacts.mjs';
import {surface,topology} from './contacts/surface.mjs';
import {windows,exposures} from './contacts/sequence.mjs';

const {furnish}=await import('/js/film-garden-set.mjs');
const {flowerLibrary}=await import('/js/film-garden-bloom.mjs');
const {years}=await import('/js/film-garden-years.mjs');
const read=path=>JSON.parse(readFileSync(new URL('..'+path,import.meta.url)));
const fps=24;
const script=read('/assets/clip5/film-ember-dialogue-v3.json');
const shots=timelineOf(script,read(script.lines)).scenes;

function sample(fish,shape,projection){
  const xyz=new Float64Array(3*fish.geometry.attributes.position.count);
  const p=new T.Vector3();
  let inView=false,top=1,bottom=0;
  fish.updateWorldMatrix(true,false);
  for(const i of shape.vertices){
    fish.getVertexPosition(i,p).applyMatrix4(fish.matrixWorld).toArray(xyz,3*i);
    p.applyMatrix4(projection);
    if(Math.abs(p.x)>1||Math.abs(p.y)>1)continue;
    inView=true;
    top=Math.min(top,(1-p.y)/2);
    bottom=Math.max(bottom,(1-p.y)/2);
  }
  return {xyz,inView,top,bottom};
}

// Check the edge that actually came away. The piece uses a subset of
// the full flower's vertices, so only indexed vertices count.
function atMouth(petal,mouths){
  const p=new T.Vector3();
  petal.updateWorldMatrix(true,false);
  for(const i of petal.geometry.index.array){
    petal.getVertexPosition(i,p).applyMatrix4(petal.matrixWorld);
    if(mouths.some(m=>m.distanceTo(p)<.001))return true;
  }
  return false;
}

function checkFish(member,projection,time){
  const {fish,shape,last}=member;
  const pose=fish.visible?sample(fish,shape,projection):null;
  if(!pose||!last)assert.ok(!pose?.inView&&!last?.inView,fish.name+' pops in or out at '+time);
  member.last=pose;
  if(!pose)return;
  // Keep fins clear of the upper crop and out of the writing on the sand.
  assert.ok(pose.top>.05,fish.name+' clipped at the top at '+time);
  assert.ok(pose.bottom<.52,fish.name+' crosses the count at '+time);
  const body=surface(shape,pose.xyz,last?.xyz);
  return {...body,label:fish.name,inView:pose.inView||last?.inView};
}

function school(root,step){
  const group=root.getObjectByName('Garden | Shoal of '+step);
  const shape=topology(group.children[0].geometry.index.array);
  return group.children.map(fish=>({fish,shape,step}));
}

// A brief crossing in projection is fine. Two heads travelling as one
// for a quarter second make the number of fish hard to read.
function projectedHead(fish,mouth,projection){
  const project=p=>{
    p.applyMatrix4(projection);
    return new T.Vector2(p.x*16/9,p.y);
  };
  // Measure from just ahead of the gill to the mouth, in picture space.
  const centre=project(new T.Vector3(.30,0,0).applyMatrix4(fish.matrixWorld));
  if(Math.abs(centre.x)>16/9||Math.abs(centre.y)>1)return;
  return {centre,radius:centre.distanceTo(project(mouth.clone())),name:fish.name};
}

function checkSeparation(heads,previous,time){
  const overlaps=new Map();
  for(const [i,a] of heads.entries())for(const b of heads.slice(0,i)){
    if(a.centre.distanceTo(b.centre)>a.radius+b.radius)continue;
    const pair=a.name+' and '+b.name;
    const frames=(previous.get(pair)??0)+1;
    assert.ok(frames<fps/4,pair+' read as one head at '+time);
    overlaps.set(pair,frames);
  }
  return overlaps;
}

function checkFrame(cast,projection,time,seen){
  const heads=[],bodies=[],mouths=new Map([[2,[]],[3,[]]]);
  for(const member of cast){
    const body=checkFish(member,projection,time);
    if(!body)continue;
    const {fish,step}=member;
    if(body.inView)seen.add(step);
    // Axial tip of the Blender fish in tools/sets/garden/shoals.py.
    const mouth=new T.Vector3(.459,0,0).applyMatrix4(fish.matrixWorld);
    mouths.get(step).push(mouth);
    const head=projectedHead(fish,mouth,projection);
    if(head)heads.push(head);
    for(const other of bodies)if(body.inView||other.inView){
      assert.ok(!crossings(body,other),body.label+' crosses '+other.label+' at '+time);
    }
    bodies.push(body);
  }
  return {mouths,heads};
}

async function follow(segment){
  const {shot}=segment,bed=await furnish(new T.Group(),36);
  const show=years(bed,await flowerLibrary());
  const camera=new T.PerspectiveCamera(40,16/9,.01,100),projection=new T.Matrix4();
  const seen=new Set(),bites=new Set(),petals=[];
  const cast=[2,3].flatMap(step=>school(bed.root,step));
  bed.root.traverse(part=>{
    const match=/ • bite ([23])$/.exec(part.name);
    if(match)petals.push({piece:part,step:Number(match[1])});
  });
  let overlaps=new Map();
  for(const time of exposures(segment,true)){
    show({...shot,time,seconds:time-shot.from},camera);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const {mouths,heads}=checkFrame(cast,projection,time,seen);
    overlaps=checkSeparation(heads,overlaps,time);
    for(const {piece,step} of petals)if(piece.visible&&piece.parent.visible){
      assert.ok(atMouth(piece,mouths.get(step)),piece.name+' detached at '+time);
      bites.add(step);
    }
  }
  assert.deepEqual(seen,new Set([2,3]));
  assert.deepEqual(bites,seen);
}

for(const {segments} of windows(shots,{shots:'36,38',fps}))for(const segment of segments){
  test(segment.shot.title+' — both schools stay distinct above the count and carry their petals',
    ()=>follow(segment));
}

// Observe the same canvas that goes on the in-focus plane. Project the
// lettering back through the lens so a wrong crop or plane offset fails too.
function readLabels(t){
  const labels=new Map();
  t.mock.method(document,'createElement',()=>{
    const canvas=new OffscreenCanvas(1,1);
    const pen=canvas.getContext('2d');
    const scale=new T.Vector2(1,1),origin=new T.Vector2();
    const transform={
      scale(x,y){scale.multiply(new T.Vector2(x,y));},
      translate(x,y){origin.add(new T.Vector2(x,y).multiply(scale));},
      clearRect(){labels.clear();},
      fillText(label,x,y){
        const pixel=new T.Vector2(x,y).multiply(scale).add(origin);
        labels.set(label,new T.Vector3(pixel.x/canvas.width-.5,.5-pixel.y/canvas.height,0));
      }
    };
    canvas.getContext=()=>new Proxy(pen,{get:(obj,key)=>transform[key]??obj[key]});
    return canvas;
  });
  return (ink,camera,label)=>{
    assert.ok(ink.visible&&labels.has(label),'missing '+label);
    const point=labels.get(label).clone();
    assert.ok(Math.abs(point.y)<.5,'cropped '+label);
    const p=ink.localToWorld(point).project(camera);
    return {x:(1+p.x)/2,y:(1-p.y)/2};
  };
}

test('Each year stays under its own stem, above both arcs and clear of subtitles',async t=>{
  const bed=await furnish(new T.Group(),36);
  const library=await flowerLibrary();
  const label=readLabels(t);
  const show=years(bed,library);
  const ink=bed.root.getObjectByName('Garden | Flower intervals');
  const camera=new T.PerspectiveCamera(40,16/9,.01,100);
  function check(n,at,roots){
    const shot=shots[n-1];
    show({...shot,time:at,seconds:at-shot.from},camera);
    camera.updateMatrixWorld(true);
    bed.root.updateMatrixWorld(true);
    const row=roots.map((name,i)=>{
      const plant=bed.root.getObjectByName('Garden | '+name);
      const p=plant.getWorldPosition(new T.Vector3()).project(camera);
      const year=label(ink,camera,String(i+1));
      assert.ok(Math.abs((1+p.x)/2-year.x)<.01,'year '+(i+1)+' drifted sideways at '+at);
      assert.ok(year.y>(1-p.y)/2+.032,'above root at '+at);
      return year;
    });
    const two=label(ink,camera,'2×'),three=label(ink,camera,'3×');
    assert.ok(two.y>Math.max(...row.map(mark=>mark.y))&&three.y>two.y);
    assert.ok(three.y<.815,'subtitle space at '+at);
    assert.ok(two.x>row[1].x&&two.x<row[3].x);
    assert.ok(three.x>row[2].x&&three.x<row[5].x);
    return row;
  }
  const seven=['Year 1','Year 2','Year 3','Year 4','Year 5','Early six','White seven'];
  const thirteen=['First year',...Array.from({length:12},(_,i)=>'Sieve '+(i+2))];
  const after=check(38,449.75,thirteen);
  check(36,431.73,seven);
  check(38,446.91,thirteen);
  check(36,432.42,seven);
  assert.deepEqual(check(38,449.75,thirteen),after);
});

test('The foreground folds echo the count without shifting a root or tinting the shared garden',async()=>{
  const bed=await furnish(new T.Group(),36);
  const sand=bed.root.getObjectByName('Garden | Sand');
  const source=sand.geometry.attributes;
  const position=source.position.array.slice(),colour=source.color.array.slice();
  const normals=source.normal.array.slice();
  const show=years(bed,await flowerLibrary());
  const camera=new T.PerspectiveCamera(40,16/9,.01,100);
  for(const n of [36,38,36]){
    const shot=shots[n-1];
    show({...shot,time:shot.from+2,seconds:2},camera);
  }
  assert.deepEqual(source.position.array,position);
  assert.deepEqual(source.color.array,colour);
  assert.deepEqual(source.normal.array,normals);
  const front=sand.geometry.attributes;
  let maxRootShift=0,lit=0,shaded=0,folds=0;
  const normal=new T.Vector3();
  for(let i=0;i<source.position.count;i++){
    const x=source.position.getX(i),z=source.position.getZ(i);
    const rise=front.position.getY(i)-source.position.getY(i);
    if(z<=2.1)maxRootShift=Math.max(maxRootShift,Math.abs(rise));
    if(Math.abs(x)>2||z<2.4||z>4.4)continue;
    lit+=source.color.getZ(i);
    shaded+=front.color.getZ(i);
    if(Math.abs(rise)>.01)folds++;
    assert.ok(Math.abs(normal.fromBufferAttribute(front.normal,i).length()-1)<.02);
  }
  assert.equal(maxRootShift,0);
  assert.ok(folds>0&&shaded>0&&shaded<lit);
});
