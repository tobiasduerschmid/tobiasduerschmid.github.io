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
const board = read(script.lines);
const shots = timelineOf(script,board).scenes;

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

const {glassPassage,passageTime}=await import('/js/ember/glass-passage.mjs');
const {cabinFlight}=await import('/js/ember/cabin.mjs');
const sail=shots.find(s=>s.name==='sail'), cabin=shots.find(s=>s.name==='whirl');
const departure=board.lines.find(l=>l.text.includes('almost as fast as light itself'));
const inside=board.lines.find(l=>l.text.startsWith('This is inside one of the ships'));

function flyby() {
  const camera=new T.PerspectiveCamera(40,16/9,.08,5e5), move=glassPassage(camera);
  camera.userData={focus:100,aperture:.1};
  return {camera,at:time=>move(passageTime(time,cabin.from))};
}

test('The whole gold sail holds for the build, then the ship fills the frame on “light itself”',()=>{
  const {camera,at}=flyby();
  const word=w=>departure.start+departure.timing.find(([text])=>text===w)[1];
  const project=(x,y,z)=>new T.Vector3(x,y,z).project(camera);
  for(let t=word('built')-1.55;t<word('built')+.45;t+=1/24) {
    at(t);
    const corners=[[2152,0],[-2152,0],[0,2152],[0,-2152]].map(([x,z])=>project(x,164,z));
    assert.ok(corners.every(p=>Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<1),'lost the sail at '+t);
    assert.ok(corners[2].y-corners[3].y>1.25,'sail too small at '+t);
  }
  for(let t=word('almost');t<word('itself.');t+=1/24) {
    at(t);
    assert.ok(project(0,0,0).x>-.94 && project(0,164,0).x<.94,'cropped ship at '+t);
  }
  at(word('light'));
  // The two ends of the ship in the director's reference, allowing camera drift.
  assert.ok(Math.abs(project(0,0,0).x+.75)<.1);
  assert.ok(Math.abs(project(0,164,0).x-.43)<.1);
});

test('The court and treatment bay stay in a slow two-shot for four seconds through the catch',()=>{
  const {camera,at}=flyby();
  const catchAt=sail.cues.catch, fps=24;
  assert.equal(shots.find(s=>s.name==='among').cues.catch,catchAt,'no jump in the game on approach');
  assert.ok(catchAt-4>departure.start+departure.length,'the close pass belongs in the musical gap');
  assert.ok(catchAt+2.5<inside.start,'leave room to turn before the next line');
  // Centres of the two middle-deck windows, in ship metres.
  const windowAt=y=>new T.Vector3(8,y,1.5).project(camera);
  const previous=camera.quaternion.clone();
  for(let frame=0;frame<=4*fps;frame++){
    const time=catchAt-4+frame/fps;
    assert.ok(time>=sail.from && time<cabin.from,`outside the sail shot at ${time}`);
    at(time);
    const court=windowAt(78), bay=windowAt(86.5);
    for(const p of [court,bay]){
      assert.ok(Math.abs(p.x)<.8 && Math.abs(p.y)<.8 && Math.abs(p.z)<1,`lost a window at ${time}`);
    }
    assert.ok((bay.x-court.x)/2>.22,`windows too distant at ${time}`);
    if(frame)assert.ok(previous.angleTo(camera.quaternion)*fps<T.MathUtils.degToRad(20),`fast bank at ${time}`);
    previous.copy(camera.quaternion);
  }
});

test('All three rows turn past at a constant distance for seven seconds in the gap in the narration',()=>{
  const {camera,at}=flyby();
  const {layout}=read('/assets/models/crossing.json');
  const centre=name=>new T.Vector3().fromArray(layout[name].poses[0],12);
  const rows=[
    ['Glass strings','Light weaving','Orchard'],
    ['Ball court','Healing current','Kelp garden'],
    ['Little shoal','Shared harvest','Gallery']
  ].map(row=>row.map(centre));
  const radii=[],fields=[],nearest=[],previous=camera.quaternion.clone();
  const fps=24, start=inside.start-7.1;
  assert.ok(start>departure.start+departure.length);
  for(let frame=0;frame<=7*fps;frame++){
    const t=start+frame/fps;
    at(t);
    if(frame)assert.ok(previous.angleTo(camera.quaternion)*fps<T.MathUtils.degToRad(10),'rushed a row at '+t);
    previous.copy(camera.quaternion);
    const {x,z}=camera.position;
    radii.push(Math.hypot(x,z));
    fields.push(camera.fov);
    const banks=rows.map(row=>row.map(p=>p.clone().project(camera)));
    for(const row of banks){
      assert.ok(row[0].x<row[1].x && row[1].x<row[2].x);
      assert.ok(row.every(p=>Math.abs(p.x)<.8 && Math.abs(p.y)<.85 && Math.abs(p.z)<1),'cropped a room at '+t);
    }
    const index=banks.findIndex(row=>row.every(p=>Math.abs(p.y)<.14));
    if(index>=0 && nearest.at(-1)!==index)nearest.push(index);
    if(Math.abs(t-sail.cues.catch)<.5/fps)assert.equal(index,1,'hold the ball game in the middle for the catch');
  }
  assert.deepEqual(nearest,[0,1,2],'each row should come to the centre in turn');
  assert.ok(Math.max(...radii)/Math.min(...radii)<1.025,'pushed into a single room');
  assert.ok(Math.max(...fields)-Math.min(...fields)<1,'zoomed during the rotation');
});

test('The camera clears the lower-right gallery on “ships” and looks down the aisle to the Listener',()=>{
  const {camera,at}=flyby();
  const onShips=inside.start+inside.timing.find(([word])=>word==='ships.')[1];
  const listener=inside.start+inside.timing.find(([word])=>word==='Listener,')[1];
  const last=camera.quaternion.clone(),fps=48;
  let crossed,downAisle;
  for(let k=0;k<=(listener-332.25)*fps;k++) {
    const t=332.25+k/fps;
    at(t);
    const speed=T.MathUtils.radToDeg(last.angleTo(camera.quaternion))*fps;
    const limit=t<sail.cues.catch ? 36 : 40;
    if(k)assert.ok(speed<limit,'whip at '+t);
    last.copy(camera.quaternion);
    const {x,y,z}=camera.position;
    if(x>=6 && x<=10 && t>sail.cues.catch) {
      // The lower passage slopes down towards the glass.
      assert.ok(Math.abs(y-95.5)<2 && Math.abs(z+.338*x)<.8,'clipped frame at '+t);
      crossed??=t;
    }
    if(crossed && y<75)downAisle??=t;
  }
  assert.ok(crossed>inside.start && crossed<=onShips,'cross the glass during the sentence about the ship');
  assert.ok(downAisle-crossed>2,'give the doors and the long turn time to read');
  const rose=new T.Vector3(0,0,0).project(camera);
  assert.ok(Math.hypot(rose.x,rose.y)<.12 && Math.abs(rose.z)<1);
  for (const shot of [shots.find(s=>s.name==='among'),sail]) {
    assert.equal(shot.cues.swim,cabin.cues.swim,'the swimmers must share a clock from approach through the dissolve');
  }
});

test('Banking past the decks and turning through the gallery never snaps the camera around',()=>{
  const {camera,at}=flyby(), fps=24;
  let previous,turn;
  for(let frame=Math.ceil(sail.from*fps);frame<cabin.cues.pair*fps;frame++){
    at(frame/fps);
    const orientation=camera.quaternion.clone();
    if(previous){
      // Compare full rotations. A sudden reversal can preserve speed.
      const delta=orientation.clone().multiply(previous.invert());
      if(turn){
        const change=T.MathUtils.radToDeg(turn.angleTo(delta))*fps;
        assert.ok(change<1.5,'turn rate jumped by '+change+' degrees/s on frame '+frame);
      }
      turn=delta;
    }
    previous=orientation;
  }
});

test('The two pullbacks and the return to the child ease in and out before the hard cut',()=>{
  const camera=new T.PerspectiveCamera(40,16/9,.08,500);
  const move=cabinFlight(camera,cabin.from+cabin.duration,cabin.cues);
  // Use apparent size at the pair, so a lens change and a physical move
  // count together. Log scale compares fractional growth at any distance.
  const sizes=[], fps=24, first=Math.ceil(cabin.cues.years*fps);
  for(let k=first;k<cabin.cues.cutToPair*fps;k++){
    move(k/fps);
    const depth=-new T.Vector3(0,.7,0).applyMatrix4(camera.matrixWorldInverse).z;
    sizes.push(Math.log(camera.projectionMatrix.elements[5]/depth));
  }
  const changes=values=>values.slice(1).map((v,i)=>v-values[i]);
  const acceleration=changes(changes(sizes));
  // At a 1,000 px radius, avoid an abrupt half-pixel change in acceleration.
  changes(acceleration).forEach((jerk,i)=>{
    assert.ok(Math.abs(jerk)<.0005,'abrupt zoom near frame '+(first+i+2));
  });
});

test('The first pullback holds through “four years” and returns only when Sophia speaks of the child',()=>{
  const camera=new T.PerspectiveCamera(40,16/9,.08,500);
  const move=cabinFlight(camera,cabin.from+cabin.duration,cabin.cues);
  const visibleHeight=t=>{
    move(t);
    return 2*camera.position.y*Math.tan(T.MathUtils.degToRad(camera.fov/2));
  };
  assert.ok(visibleHeight(cabin.cues.years)<5,'hold the first close view');
  for(const offset of [4.2,5,5.8]){
    assert.ok(visibleHeight(cabin.cues.years+offset)>22,'both sides of the hull should fit');
    assert.ok(camera.fov>60,'the ribs should converge in a wide perspective');
    const star=new T.Vector3().project(camera);
    assert.ok(Math.hypot(star.x,star.y)<.08,'keep the pair framed against the window');
  }
  const line=board.lines.find(l=>l.text.includes('that little one is still little'));
  const call=line.start+line.timing[0][1];
  let wide=visibleHeight(cabin.cues.years+5);
  for(let t=cabin.cues.years+5;t<=call;t+=1/48){
    const span=visibleHeight(t);
    assert.ok(span>=wide-.01,'closed in before the line at '+t);
    wide=Math.max(wide,span);
  }
  assert.ok(visibleHeight(call)>=wide-.01,'keep the preceding pause wide');
  assert.ok(visibleHeight(call+.6)<wide*.9,'start moving on the new line');
  assert.ok(visibleHeight(cabin.cues.first)<3.5,'close enough for the first eclipse');
});

test('The school stays wide through the flute, then the pair hold one close frame on the answering chord',()=>{
  const fps=24;
  // The strings settle into the new chord here in the v3 soundtrack.
  const cut=Math.round(402.79*fps);
  const camera=new T.PerspectiveCamera(40,16/9,.08,500);
  const move=cabinFlight(camera,cabin.from+cabin.duration,cabin.cues);
  // Measure a metre at the window, as a fraction of the image height.
  const span=t=>{
    move(t);
    const top=new T.Vector3(0,0,.5).project(camera);
    const bottom=new T.Vector3(0,0,-.5).project(camera);
    return Math.hypot((top.x-bottom.x)*camera.aspect,top.y-bottom.y)/2;
  };
  const wide=span(cabin.cues.drop);
  assert.ok(wide<.04,'fit the outer swimmers');
  for(let k=Math.ceil(cabin.cues.drop*fps);k<cut;k++){
    assert.ok(Math.abs(span(k/fps)/wide-1)<.01,'zoom before the cut at frame '+k);
  }
  // Even the outer samples of a motion-blurred frame stay on one side of the cut.
  const halfExposure=cabin.shutterDegrees/720;
  assert.ok(span((cut-1+halfExposure)/fps)<.04);
  for(const offset of [-halfExposure,0,halfExposure]){
    const size=span((cut+offset)/fps);
    assert.ok(size>.44 && size<.53,'cut to the closer portrait');
  }
  // The swimmers are moving. Fixed points on the window and at hand
  // depth reveal any drift, roll, or compensating zoom past the cut.
  const landmarks=[[0,0,0],[.7,0,.5],[-.5,0,-.4],[.2,1,.15]];
  const view=t=>{
    move(t);
    return landmarks.map(p=>new T.Vector3(...p).project(camera));
  };
  const portrait=view(cut/fps);
  const {focus,aperture}=camera.userData;
  for(let k=cut;k/fps<cabin.from+cabin.duration;k+=.5){
    const points=view(k/fps);
    assert.ok(points.every((p,i)=>p.distanceTo(portrait[i])<1e-7),'camera drift at '+k/fps);
    assert.equal(camera.userData.focus,focus);
    assert.equal(camera.userData.aperture,aperture);
  }
  assert.equal(span(cabin.cues.drop),wide,'seeking back restores the wide view');
  assert.deepEqual(view(cabin.from+cabin.duration-.01),portrait);
});

test('Earlier edits can still take the same passage without a backwards glide',()=>{
  for(const arrival of [cabin.cues.swim,cabin.from]){
    assert.equal(passageTime(arrival,arrival),cabin.from);
    let previous=-Infinity;
    for(let k=338*24;k<366*24;k++){
      const t=passageTime(k/24,arrival);
      assert.ok(t>previous,'reversed at '+k/24);
      previous=t;
    }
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
