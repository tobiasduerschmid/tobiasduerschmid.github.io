// The real camera and posed cast, in fractions of the frame rather than pixels.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {T,faceOf,bodyOf} from './builders-on-paper.mjs';
import {timelineOf} from '../js/clip5-script.mjs';

const {listening} = await import('/js/film-window-night.mjs');
const {windowStory} = await import('/js/film-window-story.mjs');
const {windows} = await import('/js/ember/window.mjs');
const {hand} = await import('/js/film-swimmers.mjs');
const {headFrame} = await import('/js/pair-face.mjs');
const read = path => JSON.parse(readFileSync(new URL('..'+path,import.meta.url)));
const script = read('/assets/clip5/film-ember-dialogue-v3.json');
const shots = timelineOf(script,read(script.lines)).scenes;

// Radius in half wing spans. Scale to the distance of each subject, so
// the test works at any output resolution and through changes of lens.
function circle(camera,one,centre,radius){
  const depth = -centre.clone().applyMatrix4(camera.matrixWorldInverse).z;
  const screen = centre.project(camera);
  const scale = camera.projectionMatrix.elements[5]*one.root.getWorldScale(new T.Vector3()).x;
  return {xy:new T.Vector2(screen.x*camera.aspect,screen.y),r:scale*radius/depth};
}

const pullback=shots.find(s=>s.name==='same everywhere');
const onScreen=(disc,camera)=>disc.r>0 && Math.abs(disc.xy.x)<camera.aspect && Math.abs(disc.xy.y)<1;

test('The court and treatment bay stay in a slow two-shot for four seconds through the catch',async()=>{
  const {glassPassage}=await import('/js/ember/glass-passage.mjs');
  const sail=shots.find(s=>s.name==='sail'), cabin=shots.find(s=>s.name==='whirl');
  const camera=new T.PerspectiveCamera(40,16/9,.08,5e5), move=glassPassage(camera);
  const catchAt=347.12, fps=24;
  // Centres of the two middle-deck windows, in ship metres.
  const windowAt=y=>new T.Vector3(8,y,1.5).project(camera);
  const previous=camera.quaternion.clone();
  for(let frame=0;frame<=4*fps;frame++){
    const time=catchAt-4+frame/fps;
    assert.ok(time>=sail.from && time<cabin.from,`outside the sail shot at ${time}`);
    move(time-cabin.from);
    const court=windowAt(78), bay=windowAt(86.5);
    for(const p of [court,bay]){
      assert.ok(Math.abs(p.x)<.8 && Math.abs(p.y)<.8 && Math.abs(p.z)<1,`lost a window at ${time}`);
    }
    assert.ok((bay.x-court.x)/2>.22,`windows too distant at ${time}`);
    if(frame)assert.ok(previous.angleTo(camera.quaternion)*fps<T.MathUtils.degToRad(20),`fast bank at ${time}`);
    previous.copy(camera.quaternion);
  }
});

async function stage(t,make){
  // Observe the same cast as the geometry checks, with no drawing.
  const cast=[], prior=globalThis.everybody;
  globalThis.everybody=cast;
  let set;
  try {
    set=await make({rest:async()=>{},fineness:2});
  } finally {
    if(prior===undefined)delete globalThis.everybody;
    else globalThis.everybody=prior;
  }
  t.after(()=>set.dispose());
  const {scene,camera}=set;
  scene.userData.look??={};
  function pose(time){
    const shot=shots.findLast(s=>s.from<=time);
    const seconds=time-shot.from;
    set.update({...shot,time,seconds,progress:seconds/shot.duration,studio:true});
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
  }
  return {scene,camera,cast,pose};
}

async function school(t){
  const {camera,cast,pose}=await stage(t,listening);
  function* frames(from,to){
    for(let k=Math.ceil(from*24);k/24<to;k++){
      const time=k/24;
      pose(time);
      const faces=cast.map(one=>{
        const centre=new T.Vector3(0,.045,-.92)
          .applyMatrix4(headFrame(one,new T.Matrix4())).applyMatrix4(one.root.matrixWorld);
        return {one,...circle(camera,one,centre,.16)};
      });
      yield {time,faces:faces.filter(head=>onScreen(head,camera))};
    }
  }
  return {frames,camera,cast};
}

test('The other Listeners leave clear water behind the upraised palm on the pullback',async t=>{
  const {frames,camera,cast}=await school(t);
  const lead=cast.find(one=>one.self.body.w===8);
  assert.ok(lead && cast.length>1);
  for(const {time,faces} of frames(pullback.from-.45,pullback.from+.83)){
    const palm=circle(camera,lead,hand(lead),.082);
    assert.ok(onScreen(palm,camera));
    for(const {one,xy,r} of faces)if(one!==lead)
      assert.ok(xy.distanceTo(palm.xy)>r+palm.r,
        one.root.name+' behind the palm at '+time.toFixed(3)+' s');
  }
});

test('Separate faces remain readable as the school looks for a direction',async t=>{
  const {frames}=await school(t);
  // During the low two-shot a more distant pair was sprouting from the
  // nearest swimmer's crest. Allow a little room for the fins above the eyes.
  for(const {time,faces} of frames(pullback.from+1.45,pullback.cues.which-.5)){
    assert.ok(faces.length>=2,'missing pair at '+time);
    for(const [i,a] of faces.entries())for(const b of faces.slice(0,i))
      assert.ok(a.xy.distanceTo(b.xy)>1.2*(a.r+b.r),
        a.one.root.name+' overlaps '+b.one.root.name+' at '+time.toFixed(3)+' s');
  }
});

// The studio selects the second camera from the page URL at set construction.
const windowSet=angle=>async tools=>{
  const prior=location.search;
  try{
    location.search='?angle='+angle;
    return windows(await windowStory(tools));
  }finally{location.search=prior;}
};

function checkFins({camera,pose},actor,times){
  assert.ok(actor);
  const screen=new T.Vector3();
  for(const time of times){
    pose(time);
    const {faceMark,place}=faceOf(actor,actor.mesh.geometry);
    const sides=new Set();
    for(let i=0;i<place.length/3;i++){
      if(faceMark[4*i]!==2)continue;
      screen.fromArray(place,i*3);
      sides.add(Math.sign(screen.x));
      screen.applyMatrix4(actor.mesh.matrixWorld).project(camera);
      assert.ok(Math.abs(screen.x)<1 && Math.abs(screen.y)<.94 && Math.abs(screen.z)<1,
        'fin clipped at '+time+' seconds');
    }
    assert.deepEqual(sides,new Set([-1,1]));
  }
}

async function pools(t){
  // The probe paints reflections onto the brass. Only its texture needs
  // a substitute for this check of the real lens, controls and moving fins.
  t.mock.method(T.PMREMGenerator.prototype,'fromScene',()=>new T.WebGLRenderTarget(1,1));
  const {selecting}=await import('/js/film-choosing.mjs');
  const {trials}=await import('/js/ember/trials.mjs');
  // The pool has its own taking lens. Run both cameras, omitting just
  // the drawing of the offscreen colour buffer.
  const renderer={getRenderTarget(){return null;},setRenderTarget(){},clear(){},render(){}};
  return stage(t,async tools=>trials(await selecting({...tools,renderer})));
}

test('The Architect stays in frame while raising each control',async t=>{
  const take=await pools(t);
  const maker=take.cast.find(one=>one.self.body.w===3);
  const {gravity,star,sea}=shots.find(s=>s.name==='choose').cues;
  // The middle thread is the highest. Check the reach and its follow-through.
  checkFins(take,maker,[gravity,star,star+3/24,sea]);
  // Both neighbours need headroom for their response to the failed wells.
  const failed=shots.find(s=>s.name==='trials').cues;
  const neighbour=id=>take.cast.find(one=>one.self.body.w===id);
  checkFins(take,neighbour(52),[failed.strong+1.16,failed.strong+1.5]);
  checkFins(take,neighbour(51),[failed.unlit+1.37]);
});

function gapToBead(one,bead){
  const {points}=bodyOf(one,one.mesh.geometry);
  const centre=bead.getWorldPosition(new T.Vector3()),point=new T.Vector3();
  bead.geometry.computeBoundingSphere();
  const radius=bead.geometry.boundingSphere.radius*bead.matrixWorld.getMaxScaleOnAxis();
  let nearest=Infinity;
  for(let i=0;i<points.length;i+=3){
    point.fromArray(points,i).applyMatrix4(one.mesh.matrixWorld);
    nearest=Math.min(nearest,point.distanceToSquared(centre));
  }
  return Math.sqrt(nearest)-radius;
}

test('Both failed trials are operated within reach and the hands release',async t=>{
  const {scene,cast,pose}=await pools(t);
  const {strong,unlit}=shots.find(s=>s.name==='trials').cues;
  for(const [id,name,start,direction] of [[52,'strong',strong-.47,1],[51,'dark',unlit-.16,-1]]){
    const one=cast.find(o=>o.self.body.w===id);
    const bead=scene.getObjectByName('Trial slider • '+name);
    let prior;
    for(const offset of [0,.27,.52]){
      pose(start+offset);
      const y=bead.getWorldPosition(new T.Vector3()).y;
      if(prior!==undefined)assert.ok((y-prior)*direction>.08,name+' slider stroke');
      assert.ok(hand(one).distanceTo(bead.position)<.52,name+' controlled by the near hand');
      assert.ok(Math.abs(gapToBead(one,bead))<.0015,name+' pad within 1.5 mm during stroke');
      prior=y;
    }
    pose(start+1.36);
    assert.ok(gapToBead(one,bead)>.04,name+' hand still on the slider');
  }
});

test('The trial spiral turns in the plane of its brass ring, centred below the surface',async t=>{
  const {scene,pose}=await pools(t);
  const rim=scene.getObjectByName('Through the trial');
  const parts=['Luminous gas','Spiral stars'].map(name=>scene.getObjectByName(name));
  const {gravity,star,sea}=shots.find(s=>s.name==='choose').cues;
  const {strong,unlit,perfect}=shots.find(s=>s.name==='trials').cues;
  const directions=[];
  for(const time of [gravity,star,sea,strong,unlit,perfect-6.7,perfect-4,star]){
    pose(time);
    for(const part of parts){
      const local=rim.matrixWorld.clone().invert().multiply(part.matrixWorld);
      const centre=new T.Vector3().setFromMatrixPosition(local);
      const normal=new T.Vector3(0,0,1).transformDirection(local);
      const label=part.name+' at '+time;
      assert.ok(Math.hypot(centre.x,centre.y)<1e-5 && centre.z<0,label+' off centre');
      assert.ok(normal.z>1-1e-6,label+' tilted out of the ring');
      if(part===parts[0])directions.push(new T.Vector3(1,0,0).transformDirection(local));
    }
  }
  assert.ok(directions.some(axis=>axis.dot(directions[0])<.95),'the spiral still turns');
  assert.ok(directions.at(-1).distanceTo(directions[1])<1e-6,'a seek restores the spiral');
});

test('The whole pool stays in view through “that was” and grows on “perfect”',async t=>{
  const {scene,camera,pose}=await pools(t);
  const {perfect}=shots.find(s=>s.name==='trials').cues;
  const pool=scene.getObjectByName('Through the trial');
  function fraction(offset){
    pose(perfect+offset);
    const rim=x=>pool.localToWorld(new T.Vector3(x,0,0)).project(camera);
    const a=rim(-1),b=rim(1);
    assert.ok(Math.abs(a.x+b.x)<.22,'the camera is aimed at the pool');
    return Math.abs(a.x-b.x)/2;
  }
  const held=fraction(-.5),opening=fraction(0);
  assert.ok(held>.38 && held<.62);
  assert.ok(Math.abs(opening-held)<.03,'avoid starting the dive too early');
  assert.ok(fraction(.5)>opening*1.14,'dive during the word');
  assert.ok(fraction(1.3)>1,'pass through the surface');
  assert.equal(fraction(0),opening,'seeking back restores the framing');
});

for(const angle of ['A','B'])test('The Skeptic at the window, angle '+angle,async t=>{
  const take=await stage(t,windowSet(angle));
  const {scene,camera,pose}=take;
  const lamp=scene.getObjectByName('Observatory windows').getObjectByName('The crooked lamp');
  const light=lamp.children.find(part=>part.isPointLight);
  const firstFrame=name=>Math.ceil(shots.find(shot=>shot.name===name).from*24);
  function centre(k){
    pose(k/24);
    const p=light.getWorldPosition(new T.Vector3()).project(camera);
    assert.ok(Math.abs(p.x)<1 && Math.abs(p.y)<1 && Math.abs(p.z)<1,'light outside the frame at '+(k/24).toFixed(3));
    return new T.Vector2(p.x*camera.aspect/2,p.y/2);
  }

  await t.test('The lamp is visible from the start of the approach',()=>{
    const start=firstFrame('lamp');
    for(let k=start;k<=start+3*24;k+=6)centre(k);
  });
  await t.test('Both fins fit in the frame during the lift',()=>{
    const room=scene.getObjectByName('The last one');
    const actor=take.cast.find(one=>room.getObjectById(one.root.id));
    // The two high points of the lift and the settle onto the hook.
    checkFins(take,actor,[459.375,460.375,461.25]);
  });
  await t.test('The flame holds its place across the cut to the city',()=>{
    const first=firstFrame('lit window');
    // Allow the glow through the thick glass to differ by one lamp radius.
    assert.ok(centre(first-1).distanceTo(centre(first))<.02,'the light jumps at the cut');
  });
});

test('The child turns from the pool to the lamp and back without a neck snap',async()=>{
  const {nearest}=await import('/js/film-farewell-nearest.mjs');
  const {parting}=await import('/js/film-farewell-lens.mjs');
  const {asSeen}=await import('/js/film-as-seen.mjs');
  const {station,markFor}=await import('/js/film-blocking.mjs');
  const seat=station((await markFor('22')).view);
  const group=await nearest(new T.Group(),asSeen(camera=>parting(camera,seat)));
  const child=group.actors.child;
  // Near the rail, in the descending hand and a little higher. The
  // angular speed should stay bounded even if the carrier changes course.
  for(const lamp of [new T.Vector3(-2.28,2.83,10.02),new T.Vector3(-2.16,3,10.1),new T.Vector3(-2.3,3.25,10)]){
    let before;
    for(let k=233*24;k<=239*24;k++){
      group.at(k/24,lamp);
      const head=new T.Quaternion().setFromRotationMatrix(headFrame(child,new T.Matrix4()));
      if(before){
        const step=T.MathUtils.radToDeg(before.angleTo(head));
        assert.ok(step<10,step.toFixed(1)+'° step at '+(k/24).toFixed(3)+' s');
      }
      before=head;
    }
    // A still head ignoring the lamp would also be smooth. Seek back
    // to the held look and check which point the eyes are following.
    group.at(235.5,lamp);
    const sight=child.skin.moving.faceGaze.value;
    const target=new T.Vector3().copy(sight).applyMatrix4(child.root.matrixWorld);
    assert.ok(sight.w>.5&&target.distanceTo(lamp)<.05,'the child lost the flame');
  }
});
