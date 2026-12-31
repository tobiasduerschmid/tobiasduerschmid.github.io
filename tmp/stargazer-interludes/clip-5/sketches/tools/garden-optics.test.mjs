// Use the packed plants on their sloping sand and the actual lamp and lens.
// These checks measure the geometry and timing independently of the colour grade.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {T} from './builders-on-paper.mjs';
import {timelineOf} from '../js/clip5-script.mjs';

const {world,heavens}=await import('/js/film-garden-camera.mjs');
const {furnish}=await import('/js/film-garden-set.mjs');
const {orchard,flowerLibrary}=await import('/js/film-garden-bloom.mjs');
const {probe}=await import('/js/film-garden-probe.mjs');
const {field}=await import('/js/ember/garden-camera.mjs');

function instances(mesh,local=new T.Vector3()){
  const matrix=new T.Matrix4();
  return Array.from({length:mesh.count},(_,i)=>{
    mesh.getMatrixAt(i,matrix);
    return local.clone().applyMatrix4(matrix);
  });
}

test('The working rows have space for the closed buds, in both lenses',async()=>{
  const library=await flowerLibrary();
  const planted=async live=>{
    const {root}=await furnish(new T.Group(),44,live);
    orchard(root,library,live);
    const points=[];
    root.traverseVisible(part=>{
      if(part.isInstancedMesh&&part.name.startsWith('Garden | First ripple '))
        for(const {x,z} of instances(part))points.push([x,z]);
    });
    return points;
  };
  const roots=await planted(false);
  assert.ok(roots.length>1);
  // Leave a bud's width between stems where the two paths converge.
  for(const [i,[x,z]] of roots.entries())for(const [u,v] of roots.slice(0,i))
    assert.ok(Math.hypot(x-u,z-v)>=.24,'overlapping buds near '+[x,z]);
  assert.deepEqual(await planted(true),roots);
});

const read=file=>JSON.parse(readFileSync(new URL('..'+file,import.meta.url),'utf8'));

test('The close flower releases focused grains briefly and repeatably',async()=>{
  const {opening}=await import('/js/film-garden-season.mjs');
  const {root}=await furnish(new T.Group(),36,false);
  const {specimen}=await flowerLibrary();
  const flower=specimen(root,36,'White seven');
  const grains=root.getObjectByName('Garden | White seven • seeds');
  const sample=elapsed=>{
    flower.pose(8+elapsed,opening(elapsed,1.98));
    const {position,diameter}=grains.geometry.attributes;
    return Array.from(diameter.array,(size,i)=>size>0?
      [position.getX(i),position.getY(i),position.getZ(i),size]:null).filter(Boolean);
  };
  assert.deepEqual(sample(0),[]);
  assert.equal(grains.visible,false);
  const release=sample(2.1);
  assert.ok(grains.visible&&release.length>1);
  assert.ok(release.flat().every(Number.isFinite));
  assert.ok(grains.material.depthWrite&&grains.material.depthTest,'the lens needs the grains’ own depth');
  assert.deepEqual(sample(6),[]);
  assert.equal(grains.visible,false);
  assert.deepEqual(sample(2.1),release);
});

test('The upward tilt leaves the flower smoothly and frames the sky for both pulses',()=>{
  const script=read('/assets/clip5/film-ember-dialogue-v3.json');
  const shot=timelineOf(script,read(script.lines)).scenes.find(s=>s.number===39);
  const camera=new T.PerspectiveCamera(40,16/9,.01,140);
  const axis=new T.Vector3();
  let elevation=-1,previous,power;
  const fps=120;
  for(let k=0;k<=Math.ceil(shot.duration*fps);k++){
    const seconds=Math.min(k/fps,shot.duration);
    heavens(camera,{...shot,seconds,time:shot.from+seconds});
    camera.getWorldDirection(axis);
    const focus=1/camera.userData.focus;
    if(previous){
      // No more than a thirtieth of the picture height per 24 fps frame.
      const speed=T.MathUtils.radToDeg(previous.angleTo(camera.quaternion))*fps;
      assert.ok(speed/camera.fov<=24/30,'tilt surges at '+seconds);
      assert.ok(Math.abs(focus-power)*fps<1.4,'focus snaps at '+seconds);
    }
    assert.ok(axis.y>=elevation-1e-6,'tilt reverses at '+seconds);
    if(shot.from+seconds>=454.06)
      assert.ok(axis.y>.42&&camera.userData.focus>20,'sky still out of focus or low at the count');
    if(k===0||seconds===shot.duration){
      const mark=k===0?[-.49,.956,3.41]:[-7.04,20.4,-15.5];
      const p=new T.Vector3(...world(mark)).project(camera);
      assert.ok(Math.hypot(p.x,p.y)<.08&&Math.abs(p.z)<1,'lost the subject at '+seconds);
    }
    previous=camera.quaternion.clone();
    elevation=axis.y;
    power=focus;
  }
});

test('The probe overshoots, then finds the open seven-year flower on the chord',async()=>{
  const script=read('/assets/clip5/film-ember-dialogue-v3.json'),board=read(script.lines);
  const shot=timelineOf(script,board).scenes.find(s=>s.number===66);
  const call=board.lines.find(line=>line.text.includes('flowers are open'));
  const flowers=call.start+call.timing.find(([word])=>word==='flowers')[1];
  const set=await furnish(new T.Group(),66),[lamp]=set.lamps;
  const search=probe(set,field);
  const camera=new T.PerspectiveCamera(40,16/9,.01,100);

  // Pick the actual crown nearest the mark, after the roots have settled.
  const anchor=new T.Vector3(...world([1.56,.5,-.85]));
  const {tip}=read('/assets/models/film-garden-bloom.json').anatomy['Portrait 0'];
  const heads=instances(set.root.getObjectByName('Garden | Portrait 0'),new T.Vector3(...tip));
  const subject=heads.sort((a,b)=>a.distanceToSquared(anchor)-b.distanceToSquared(anchor))[0];

  function sample(time){
    search({...shot,time,seconds:time-shot.from},camera);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const axis=lamp.target.position.clone().sub(lamp.position);
    const ray=subject.clone().sub(lamp.position);
    const position=subject.clone().project(camera);
    const depth=-subject.clone().applyMatrix4(camera.matrixWorldInverse).z;
    return {cone:ray.angleTo(axis)/lamp.angle,offset:Math.hypot(position.x,position.y),
      defocus:Math.abs(camera.userData.focus-depth)};
  }
  assert.ok(sample(shot.cues.back).cone>1,'the probe should have gone past it');
  const first=sample(flowers);
  assert.ok(first.cone<1&&first.offset<1&&first.defocus<.10,'focus by “flowers”');
  for(const t of [626.647,626.682,628.3]){
    const {cone,offset,defocus}=sample(t);
    assert.ok(cone<.3&&offset<.2&&defocus<.12,'hold the lit flower at '+t);
  }
});

test('At supper the child follows the hand between bites and the partners follow each other',async t=>{
  const {guests}=await import('/js/film-garden-guests.mjs');
  const {supper,whirl}=await import('/js/film-garden-places.mjs');
  const {headFrame}=await import('/js/pair-face.mjs');
  const {root}=await furnish(new T.Group(),44);
  const cast=[], prior=globalThis.everybody;
  let show;
  try {
    globalThis.everybody=cast;
    show=await guests(root,false);
  } finally {
    if(prior===undefined)delete globalThis.everybody;
    else globalThis.everybody=prior;
  }
  const [first,second]=supper.bites;
  const actor=id=>cast.find(one=>one.self.body.w===id);
  const child=actor(70);
  function play(time){
    show({number:44,time});
    root.updateMatrixWorld(true);
  }
  const turn=one=>new T.Quaternion().setFromRotationMatrix(headFrame(one,new T.Matrix4()));
  await t.test('The gaze at the empty fingers is independent of the previous frame',()=>{
    const between=(first.gone+second.takes)/2;
    play(first.offers);
    play(between);
    const gaze=child.skin.moving.faceGaze.value.clone();
    const bearing=turn(child);
    play(second.offers);
    play(between);
    assert.ok(gaze.sub(child.skin.moving.faceGaze.value).length()<1e-6);
    assert.ok(bearing.angleTo(turn(child))<1e-6);
  });
  await t.test('The lens includes each face through the offered bites and the child’s leap',async()=>{
    const {meal}=await import('/js/ember/garden-camera.mjs');
    const script=read('/assets/clip5/film-ember-dialogue-v3.json');
    const shot=timelineOf(script,read(script.lines)).scenes.find(s=>s.number===44);
    const camera=new T.PerspectiveCamera(40,16/9,.012,1000);
    function checkFace(one,time){
      // Bound the whole face in camera space so a glimpse of the very top
      // of a crest or the tip of a chin cannot pass as a reaction.
      const centre=new T.Vector3(0,.045,-.92)
        .applyMatrix4(headFrame(one,new T.Matrix4())).applyMatrix4(one.root.matrixWorld);
      const depth=-centre.clone().applyMatrix4(camera.matrixWorldInverse).z;
      const radius=.18*one.root.getWorldScale(new T.Vector3()).x*camera.projectionMatrix.elements[5]/depth;
      const q=centre.project(camera);
      assert.ok(depth>0&&Math.abs(q.x)+radius/camera.aspect<=1&&Math.abs(q.y)+radius<=1,
        'face '+one.self.body.w+' clipped at '+time.toFixed(3)+' s');
    }
    function frame(time){
      play(time);
      meal(camera,{...shot,time});
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
    for(const {offers,gone} of supper.bites){
      for(let time=offers-.2;time<gone;time+=.1){
        frame(time);
        checkFace(actor(69),time);
        checkFace(child,time);
      }
    }
    for(let time=497.15;time<498.7;time+=.1){
      frame(time);
      checkFace(child,time);
    }
  });
  function checkTurn(actors,from,to,limit){
    const last=new Map();
    for(let k=Math.floor(from*24);k<=Math.ceil(to*24);k++){
      play(k/24);
      for(const one of actors){
        const next=turn(one);
        if(last.has(one)){
          const angle=T.MathUtils.radToDeg(next.angleTo(last.get(one)));
          assert.ok(angle<limit,'head turns '+angle.toFixed(1)+'° in one frame at '+(k/24).toFixed(3)+' s');
        }
        last.set(one,next);
      }
    }
  }
  // The child watches the hand return. The dance can turn twice as
  // quickly, but the heads should follow the partners through the spin.
  await t.test('No flick at the second bite',()=>checkTurn([child],first.gone,second.offers,8));
  await t.test('No snap at the start or midpoint of a spin',()=>
    checkTurn([actor(59),actor(62)],whirl.from-.4,whirl.until+.4,15));
  await t.test('A fast bank carries the head through the turn',()=>{
    const host=actor(14);
    checkTurn([host,actor(67)],whirl.from,whirl.until,12.5);
    // Subframe samples on the way from the table to the tracking camera.
    // A change of viewpoint cannot turn a character in a single instant.
    for(const t of [499,499.6,501.5]){
      play(t-1e-5);
      const before=turn(host);
      play(t+1e-5);
      assert.ok(before.angleTo(turn(host))<.001,'sudden turn at '+t);
    }
  });
});
