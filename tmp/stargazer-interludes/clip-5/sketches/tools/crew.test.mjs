// Public performance behaviours, including the actual production takes.
// Run with node --test sketches/tools/crew.test.mjs in the Clip 5 folder.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import './sets/lounge/modules.mjs';

const T=await import('/three/three.module.js');
const {conversations,frames,blocking}=await import('./sets/lounge/blocking.mjs');
const {ensemble,library,articulate,performance,followLids,lookAtPoint,speech}=await import('../js/crew/index.mjs');
const {presence}=await import('../js/crew/presence.mjs');
const {fixation}=await import('../js/crew/acting.mjs');
const {loungeActing}=await import('../js/film-lounge-acting.mjs');
const {face}=await import('../js/crew/surface.mjs');
const {lidProfile}=await import('../js/crew/lids.mjs');
const {contour}=await import('../js/crew/subdivision.mjs');
const {markLids}=await import('../js/film-crew-margin.mjs');
const {performance:spine}=await import('../js/film-spine.mjs');
const here=path=>new URL('../assets/clip5/faces/'+path,import.meta.url);
const read=name=>JSON.parse(readFileSync(here(name+'.json'),'utf8'));
const lineByActor=Object.groupBy(read('dialogue'),take=>take.speaker.toLowerCase());
const degrees=T.MathUtils.radToDeg;
const eyes=[[-.032,0,0],[.032,0,0]];
const looks={eyes,joints:[[0,-.19,0],[0,-.15,0],[0,-.08,0],[0,-.044,0]]};
const near=(a,b,tol=1.e-6)=>assert.ok(Math.abs(a-b)<tol,`Expected ${a} within ${tol} of ${b}`);

test('A dialogue bank can move to another scene without copying clothing or hair',()=>{
  const assets=library('https://studio.invalid/project',{faces:'../recordings/scene-3'});
  assert.equal(assets.face('dialogue.json'),'https://studio.invalid/recordings/scene-3/dialogue.json');
  assert.equal(assets.costume('mara',true),'https://studio.invalid/project/costumes/seated/mara');
  assert.notEqual(assets.groom('mara',false),assets.groom('mara',true));
});

test('A spoken phrase can end while the left brow stays raised',()=>{
  const takes=lineByActor.mara.slice(0,1);
  const {start,onset,end,until}=takes[0];
  const act=performance({takes,beats:[[start-1,start,until+1,until+2,{questionL:.83}]]});
  const spoken=act((onset+end)*.5);
  const listening=act(until+.5);
  assert.ok(Object.keys(spoken).some(k=>k.startsWith('voice')&&spoken[k]!==0));
  assert.deepEqual(speech(takes,until+.5),{});
  assert.equal(listening.questionL,.83);
  assert.equal(listening.questionR,0);
  assert.ok(listening.foreheadL>listening.foreheadR);
  assert.deepEqual(act((onset+end)*.5),spoken);
});

test('A complete blink takes precedence over a smile and a downward glance',()=>{
  const act=performance({blinks:[1],baseline:{wide:.2,squint:.36,eyeNod:14,lift:.7}});
  const shut=followLids(act(1));
  assert.equal(shut.blink,1);
  for(const key of ['wide','squint','lidFollow'])near(shut[key],0);
  near(shut.liftL,.7);
  const open=followLids(act(1.3));
  assert.ok(open.lidFollow>0&&open.wide>0);
});

test('Both eyes focus at the same distance and retain vergence at the end of a wide turn',()=>{
  const target=new T.Vector3(.11,0,.8);
  const head=new T.Matrix4().makeRotationY(.074);
  const pose={};
  lookAtPoint(eyes,head,target,pose);
  const angles=eyes.map(([x])=>degrees(Math.atan2(target.x-x,target.z)));
  const actual=[pose.eyeYaw+pose.convergence,pose.eyeYaw-pose.convergence];
  actual.forEach((angle,i)=>near(angle+degrees(.074),angles[i],.05));
  lookAtPoint(eyes,head,new T.Vector3(.7,.5,.43),pose);
  assert.ok(pose.convergence>.6);
  assert.ok(Math.abs(pose.eyeYaw)+Math.abs(pose.convergence)<=22);
  assert.ok(Math.abs(pose.eyeNod)+Math.abs(pose.slant)<=16);
});

test('Small corrective glances have continuous motion, even across a scheduled fixation',()=>{
  let max=0;
  for(let i=0;i<20000;i++){
    const t=i*.001;
    const a=fixation(t,912),b=fixation(t+.0001,912);
    max=Math.max(max,Math.hypot(a[0]-b[0],a[1]-b[1]));
  }
  assert.ok(max<.02,`A 0.1 ms step jumped by ${max} degrees`);
});

test('An animated listener can follow a moving partner and return to a previous mark',()=>{
  const actor={anatomy:looks,eyeCenter:new T.Vector3(),root:new T.Group(),update(pose){this.pose=pose;}};
  const mark=new T.Vector3(-.4,0,.83);
  const watch=ensemble({listener:actor},{listener:{attention:[{at:0,target:'actor'}]}},{actor:mark});
  watch.act(1);
  const first=actor.pose;
  assert.ok(first.yaw<0);
  mark.x=.4;
  watch.act(1.5);
  assert.ok(actor.pose.yaw>0);
  mark.x=-.4;
  watch.act(1);
  assert.deepEqual(actor.pose,first);
  assert.throws(()=>ensemble({listener:actor},{listener:{attention:[{at:0,target:'missing'}]}}),/missing/i);
});

test('A new cue in the middle of a turn carries on from where the head and eyes are',()=>{
  const actor={anatomy:looks,eyeCenter:new T.Vector3(),root:new T.Group(),update(pose){this.pose=pose;}};
  const marks={left:new T.Vector3(-.7,0,.7),right:new T.Vector3(.7,0,.7),down:new T.Vector3(0,-.4,.8)};
  const attention=[{at:0,target:'left'},{at:2,target:'right'},{at:2.35,target:'down'},{at:2.6,target:'left'}];
  const watch=ensemble({actor},{actor:{attention}},marks);
  let last,fastest=0;
  for(let t=1.9;t<4.4;t+=1/960){
    watch.act(t);
    const {yaw,nod,eyeYaw,eyeNod}=actor.pose;
    if(last){
      fastest=Math.max(fastest,Math.hypot(yaw-last[0],nod-last[1])*960);
      assert.ok(Math.hypot(eyeYaw-last[2],eyeNod-last[3])<1,`The eyes jumped at ${t}s`);
    }
    last=[yaw,nod,eyeYaw,eyeNod];
  }
  // A neck in calm talk stays well under 200 degrees a second.
  assert.ok(fastest>30&&fastest<200,`The head turned at ${fastest} degrees a second`);
});

test('A listening or speaking head is never quite still, never jumps and depends on time alone',()=>{
  const takes=[{n:1,onset:10,end:14}],stress={1:{beats:[[.5,.8],[2.1,1]],phrases:[0,1.7]}};
  const move=presence({takes,stress,seed:5}),again=presence({takes,stress,seed:5});
  const size=p=>Math.hypot(p.yaw,p.nod,p.lean);
  for(let from=2;from<30;from+=.5){
    let path=0,before=move(from);
    for(let t=from+.01;t<from+1.5;t+=.01){
      const p=move(t),step=Math.hypot(p.yaw-before.yaw,p.nod-before.nod,p.lean-before.lean);
      assert.ok(step<.5,`Jumped ${step} degrees at ${t}s`);
      assert.ok(size(p)<11,`Leaves its place by ${size(p)} degrees at ${t}s`);
      path+=step;before=p;
    }
    assert.ok(path>.5,`Stands still from ${from}s on`);
  }
  const forwards=again(12.3);again(3);again(25);
  assert.deepEqual(again(12.3),forwards);
});

test('Seeking onto the first moving key after a hold gives its exact pose from either direction',()=>{
  const data=new ArrayBuffer(32);
  new Float32Array(data,0,3).set([0,1,2]);
  new Uint8Array(data,12,2).set([1,0]);
  new Float32Array(data,16,3).set([1,5,7]);
  const {read}=spine({times:[0,3],hold:[12,2],palette:[16,3],stride:1},data);
  assert.equal(read(.99)[0],1);
  assert.equal(read(1)[0],5);
  assert.equal(read(1.5)[0],6);
  assert.equal(read(1)[0],5);
  assert.equal(read(0)[0],1);
});


test('Every cast member supplies both eyes with a refracting cornea and an iris',async()=>{
  const {complexion}=await import('../js/film-complexion.mjs');
  const {portraitStudio}=await import('../js/film-cabin-light.mjs');
  for(const key of Object.keys(lineByActor)){
    const meta=read(key),data=readFileSync(here(key+'.bin'));
    const rest=new Float32Array(data.buffer,data.byteOffset+meta.position[0],meta.position[1]);
    const materials=complexion(key,meta,rest,null,null,portraitStudio());
    try{
      for(const eye of [materials[3],materials[4]]){
        const {irisRadius,curvature}=eye.uniforms;
        const apexDepth=56.55/curvature.value;
        assert.ok(Number.isFinite(apexDepth)&&apexDepth>0&&apexDepth<irisRadius.value,
          key+' lacks a clear surface in front of the iris');
      }
    }finally{
      for(const m of Object.values(materials))if(m?.isMaterial)m.dispose();
      materials.dispose?.();
    }
  }
});

function actorSurface(key){
  const meta=read(key);
  const data=readFileSync(here(key+'.bin'));
  const buffer=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
  const skin=face(meta,buffer,[]);
  const aperture=meta.aperture.flat();
  return {aperture,express(pose){
    skin.update({...pose,restLids:1},articulate(meta,pose));
    return skin.mesh.geometry.attributes.position;
  }};
}

// All the accessory bindings, lip contacts and lid controls refer to the
// same source IDs at both quality settings. Compare against an independent
// movement of the fitted face with no extra close-up geometry.
test('Detail preserves the moving attachment points around the mouth and closed eyelids',()=>{
  const key='sophia', meta=read(key);
  const data=readFileSync(here(key+'.bin'));
  const buffer=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
  const act=performance({takes:lineByActor[key]});
  const line=lineByActor[key].find(l=>l.end-l.onset>1);
  const unrefined=actorSurface(key);
  for(const master of [false,true]){
    const head=face(meta,buffer,[]);
    markLids(head.mesh.geometry,meta);
    const bind=head.mesh.geometry.attributes.rest.count;
    const update=contour(head.mesh,master,true);
    const geometry=head.mesh.geometry;
    const positions=geometry.attributes.position;
    assert.ok(positions.count>bind,'No additional curved surface in this quality setting');
    for(const [time,blink,yaw] of [[-1,0,0],[line.onset+.33,.5,-19],[line.end,1,27],[-1,0,0]]){
      const pose=followLids({...act(time),blink,yaw,nod:4,restLids:1});
      head.update(pose,articulate(meta,pose));
      update();
      const expected=unrefined.express(pose);
      assert.ok(positions.array.every(Number.isFinite));
      // One vertex can hold several accessories. Check the whole binding
      // domain, including lashes, brow and beard roots outside the mouth.
      assert.deepEqual(positions.array.subarray(0,bind*3),expected.array);
      if(blink===1){
        for(const ids of meta.rings.slice(0,2)){
          assert.ok(positions.getY(ids[ids.length*3/4])<=positions.getY(ids[ids.length/4]),
            'Open upper lid on a full blink');
        }
      }
    }
  }
});

// These are actual actors and real takes. The comparisons concern what moves,
// not the number of morph targets or the layout in which they were stored.
for(const [key,lines] of Object.entries(lineByActor))test(
  `${key} speaks with the lips, and returns to the identical performance after a seek`,()=>{
    const skin=actorSurface(key);
    const act=performance({takes:lines});
    const still=skin.express(act(-1)).array.slice();
    let travel=0;
    for(const line of lines){
      for(const ratio of [.2,.5,.8]){
        const t=line.onset+(line.end-line.onset)*ratio;
        const current=skin.express(act(t));
        for(const vertex of skin.aperture){
          const point=new T.Vector3().fromBufferAttribute(current,vertex);
          assert.ok(point.toArray().every(Number.isFinite),`Invalid mouth at ${t}`);
          travel=Math.max(travel,point.distanceTo(new T.Vector3().fromArray(still,3*vertex)));
        }
      }
    }
    assert.ok(travel>.001,'Lips must leave rest during speech');
    const time=(lines[0].onset+lines[0].end)*.5;
    const expected=skin.express(act(time)).array.slice();
    for(const t of [-1,lines.at(-1).end-.07,0])skin.express(act(t));
    assert.deepEqual(skin.express(act(time)).array,expected);
    assert.deepEqual(skin.express(act(-1)).array,still);
  });

// Build a sight line from the actual globe after torso, neck and eye
// rotations. A script target alone cannot tell us where anyone looks.
function worldHead({anatomy,pose,root}){
  root.updateWorldMatrix(true,false);
  const body=new T.Matrix4().makeRotationY(T.MathUtils.degToRad(pose.body));
  body.setPosition(0,pose.breath,0);
  const stage=root.matrixWorld.clone().multiply(body);
  return articulate(anatomy,pose).map(m=>stage.clone().multiply(m));
}

function gazeOf(actor){
  const {anatomy}=actor,frames=worldHead(actor);
  return anatomy.eyes.map((eye,i)=>{
    const globe=frames[4+i];
    return {
      origin:new T.Vector3(...eye).applyMatrix4(globe),
      direction:new T.Vector3(0,0,1).transformDirection(globe)
    };
  });
}

// Eyes stray a little on what they look at. On a person they go from eye to eye and to the mouth.
function expectAttention(actor,point,t,stray=2.3){
  for(const {origin,direction} of gazeOf(actor)){
    const error=degrees(direction.angleTo(point.clone().sub(origin)));
    assert.ok(error<stray,`Missed the person addressed at ${t}s by ${error} degrees`);
  }
}

test('The addressed viewer sees Sophia looking along the lens in her question',()=>{
  const stage=blocking(),shot=conversations().find(s=>s.number===58);
  for(const t of [581.25,582.65,584.63]){
    stage.pose(shot,t);
    expectAttention(stage.actors.sophia,stage.camera.position,t);
  }
});

test('The Captain asks Mara for the probe and holds her gaze through the request',()=>{
  const stage=blocking(),shot=conversations().find(s=>s.number===59);
  const {captain,mara}=stage.actors;
  for(const t of [590.49,591.43,592.04,593.21,593.71]){
    stage.pose(shot,t);
    const [a,b]=gazeOf(mara);
    expectAttention(captain,a.origin.lerp(b.origin,.5),t,5);
  }
});

test('Both eyes find the folded sleeve, follow the rising grip and settle on the lamp after release',()=>{
  const stage=blocking(),shots=conversations();
  const carry=shots.find(s=>s.number===75),question=shots.find(s=>s.number===58);
  const actor=stage.actors.sophia;
  const point=new T.Vector3(),hinge=new T.Vector3(1,0,0);
  for(const age of [.72,1.4,2.05,2.52,2.72,5.37,5.96,6.78,7.12,1.89]){
    const time=carry.from+age;
    stage.pose(carry,time);
    // The sleeve's top comes from lounge/lamp.py. Read the hinge from the
    // physical action, independent of the named targets in the dialogue.
    if(age<3){
      point.set(0,.071,-.0923).applyAxisAngle(hinge,stage.loop.mark[15]);
      point.y+=.356;
    }else point.set(0,.244,0);
    stage.lamp.localToWorld(point);
    expectAttention({...actor,root:stage.loop.carrier},point,time);
  }
  stage.pose(question,582.65);
  expectAttention(actor,stage.camera.position,582.65);
});

test('The listeners pick up the light as Sophia lifts it from the table',()=>{
  const stage=blocking(),carry=conversations().find(s=>s.number===75);
  for(const key of ['captain','malik','mara']){
    for(const age of [2.72,2.98,3.25]){
      stage.pose(carry,carry.from+age);
      expectAttention(stage.actors[key],stage.at,carry.from+age);
    }
  }
});

test('Sophia leads the lamp to the window with both eyes as the sill comes into reach',()=>{
  const stage=blocking(),carry=conversations().find(s=>s.number===75);
  for(const age of [4.03,4.25,4.69,4.98,4.03]){
    const time=carry.from+age;
    stage.pose(carry,time);
    expectAttention({...stage.actors.sophia,root:stage.loop.carrier},stage.targets.window,time);
  }
});

test('A passing mark stops drawing the neck and eyes beyond reach on either side',()=>{
  const actor={anatomy:looks,eyeCenter:new T.Vector3(),root:new T.Group(),update(p){this.pose=p;}};
  const lamp=new T.Vector3();
  const track={attention:[{at:0,target:'lamp'}],steadiness:()=>0};
  const stage=ensemble({actor},{actor:track},{lamp});
  function turn(angle){
    const theta=T.MathUtils.degToRad(angle);
    lamp.set(Math.sin(theta),0,Math.cos(theta));
    stage.act(1);
    return actor.pose;
  }
  for(const side of [-1,1]){
    const far=turn(side*85),behind=turn(side*120);
    assert.ok(side*far.yaw>0&&side*far.eyeYaw>0,'Looked away from the mark');
    near(far.yaw,behind.yaw);
    near(far.eyeYaw,behind.eyeYaw);
    turn(side*45);
    expectAttention(actor,lamp,1);
  }
});

// Each of these turns brings a mark back within reach of the eyes and neck.
// Check motion in world space so the moving chair or carrier cannot mask a
// snap. Unit direction differences follow the short arc across the yaw wrap.
for(const [key,start,end] of [['mara',3.4,3.65],['sophia',3.8,4.15],['captain',4.27,4.51]]){
  test(`${key} eases into tracking during the lamp carry without snapping the head or eyes`,()=>{
    const stage=blocking(),carry=conversations().find(s=>s.number===75);
    const actor=stage.actors[key],root=key==='sophia'?stage.loop.carrier:actor.root;
    const rate=480; // Twenty samples per film frame.
    const tracks=['head','left eye','right eye'].map(name=>({name,peak:0,jump:0}));
    for(let i=Math.ceil(start*rate);i<=end*rate;i++){
      const t=carry.from+i/rate;
      stage.pose(carry,t);
      const frames=worldHead({...actor,root});
      for(const [j,track] of tracks.entries()){
        const direction=new T.Vector3(0,0,1).transformDirection(frames[j+3]);
        if(track.previous){
          const velocity=direction.clone().sub(track.previous).multiplyScalar(rate);
          track.peak=Math.max(track.peak,velocity.length());
          const jump=track.velocity?.distanceTo(velocity)??0;
          if(jump>track.jump){track.jump=jump;track.time=t;}
          track.velocity=velocity;
        }
        track.previous=direction;
      }
    }
    for(const {name,peak,jump,time} of tracks){
      assert.ok(peak>0,`${key}'s ${name} did not turn`);
      // A single 2 ms sample must not drop a quarter of the entire turn speed.
      assert.ok(jump<peak/4,`${key}'s ${name} jumped ${degrees(jump)}°/s near ${time}s`);
    }
  });
}

test('Every recorded cabin pose is finite with convergent eyes and continuous motion between cuts',()=>{
  const stage=blocking();
  const before={};
  for(const {shot,time} of frames(conversations())){
    stage.pose(shot,time);
    for(const [who,{pose}] of Object.entries(stage.actors)){
      const {eyeYaw,eyeNod,yaw,nod,blink,convergence,slant}=pose;
      const prev=before[who];
      const mark=`${who} in ${shot.name} at ${time}s`;
      assert.ok([eyeYaw,eyeNod,yaw,nod,blink,convergence,slant].every(Number.isFinite),mark);
      assert.ok(blink>=0&&blink<=1,mark);
      assert.ok(convergence>=0,mark+' has diverging eyes');
      assert.ok(Math.abs(eyeYaw)+convergence<=22.001,mark+' exceeds horizontal gaze');
      assert.ok(Math.abs(eyeNod)+Math.abs(slant)<=16.001,mark+' exceeds vertical gaze');
      if(prev&&prev.shot===shot){
        const step=Math.hypot(prev.eyeYaw-eyeYaw,prev.eyeNod-eyeNod);
        // A leap of 24 degrees lasts .074 s, less than two pictures.
        assert.ok(step<24,mark+' jumped '+step+' degrees in one frame');
      }
      before[who]={shot,eyeYaw,eyeNod};
    }
  }
});


// In the phonetic sheet, a period marks the start of an explicit stop.
// A lone B or P is the burst. M covers the whole nasal interval.
function* contacts(line,score){
  const phones=score.split(/\s+/).map(value=>{
    const [,ms,name,hold]=value.match(/^(\d+)([A-Z]+)(\.)?/);
    return {time:line.onset+Number(ms)/1000,name,hold};
  });
  for(const [i,phone] of phones.entries()){
    const {time,name,hold}=phone;
    if(!['M','B','P'].includes(name))continue;
    if(phones[i-1]?.hold&&phones[i-1].name===name)continue;
    const middle=hold||name==='M'?(time+(phones[i+1]?.time??line.end))/2:time-.0235;
    yield {name,frame:Math.round((middle-.006)*24)};
  }
}

// Measure separation in the skull's frame. A turn can put a sealed lip
// above the other in camera space when the two margins differ in depth.
function lipGaps(key){
  const {express}=actorSurface(key),meta=read(key);
  const [upper,lower]=meta.aperture;
  return pose=>{
    const inverse=articulate(meta,pose)[3].clone().invert();
    const coords=express(pose);
    const height=id=>new T.Vector3().fromBufferAttribute(coords,id).applyMatrix4(inverse).y;
    return upper.map((id,i)=>1000*(height(id)-height(lower[i])));
  };
}

for(const layer of ['recording','directed performance'])test(
  `The lips meet across the mouth for M, B and P at the film frame rate in the ${layer}`,()=>{
  const sheet=read('../draft-4e-mouths');
  const exposure=102/360/24;
  for(const [key,lines] of Object.entries(lineByActor)){
    const gapsAt=lipGaps(key);
    const act=layer==='recording'?performance({takes:lines}):loungeActing(key,lines);
    const checks=[{name:'rest',frame:-24}];
    for(const line of lines)checks.push(...contacts(line,sheet[line.n][2]));
    assert.ok(checks.length>1,key+' has no speech contacts to check');
    for(const {name,frame} of checks)for(const offset of [-exposure/2,0,exposure/2]){
      const gaps=gapsAt(act(frame/24+offset));
      assert.ok(Math.max(...gaps)<=0,
        `${key} has an open ${name} at frame ${frame}, lip gap in mm ${gaps.join(', ')}`);
    }
  }
});

test('With a new clock and no cues, either side can smile through a spoken lip closure',()=>{
  const sheet=read('../draft-4e-mouths');
  for(const [key,lines] of Object.entries(lineByActor)){
    const source=lines.find(line=>!contacts(line,sheet[line.n][2]).next().done);
    const {frame}=contacts(source,sheet[source.n][2]).next().value;
    const {fps,channels}=source;
    const take={start:0,fps,channels,onset:source.onset-source.start,
      end:source.end-source.start,until:source.until-source.start};
    const time=frame/24-source.start,read=performance({takes:[take]});
    const gapsAt=lipGaps(key);
    for(const side of ['L','R']){
      const baseline={['lift'+side]:.85,['cheek'+side]:.5,resolve:.24,yaw:23,lean:-4};
      const smile=performance({takes:[take],baseline});
      for(const t of [time-.05,time,time+.05]){
        const spoken=gapsAt(read(t)),acted=gapsAt(smile(t));
        // Preserve the recorded aperture as the lips meet and release.
        // Allow 20 micrometres for the packed shapes and skinning.
        const change=Math.max(...spoken.map((gap,i)=>Math.abs(gap-acted[i])));
        assert.ok(change<.02,`${key} smile ${side} shifted the aperture by ${change} mm at ${t}s`);
      }
    }
  }
});

function marginHeight(edge,x){
  const i=edge.findIndex(p=>p.x>=x);
  assert.ok(i>0,`Lid does not span ${x} mm`);
  const a=edge[i-1],b=edge[i];
  return T.MathUtils.lerp(a.y,b.y,(x-a.x)/(b.x-a.x));
}

// A displaced upper margin can hide a reflection even if the underlying
// geometry, sight line and light are all correct. Check the central 8 mm
// at the iris, including the skin between the optical control points.
test('The eye shadow follows both moving lid edges during a turn and a blink',()=>{
  for(const [key,lines] of Object.entries(lineByActor)){
    const meta=read(key);
    const skin=actorSurface(key);
    const eyes=meta.eyes.map((center,i)=>lidProfile(meta.rings[i],center));
    const act=performance({takes:lines,baseline:{wide:.2}});
    for(const [eyeYaw,eyeNod,blink] of [[0,0,0],[16,11,.42],[-16,-11,.42],[17,10,1]]){
      const pose=followLids({...act(-1),yaw:22,nod:-5,lean:4,eyeYaw,eyeNod,blink});
      const vertices=skin.express(pose),frames=articulate(meta,pose);
      for(const [i,eye] of eyes.entries()){
        const frame=frames[4+i],inverse=frame.clone().invert();
        eye.follow(vertices,frame,frames[3]);
        const {upperEdge,lowerEdge,eyeToHead}=eye.fields;
        if(blink===1){
          assert.ok(marginHeight(upperEdge,0)<=marginHeight(lowerEdge,0),
            key+' exposes the cornea in a full blink');
          continue;
        }
        const center=new T.Vector3(...meta.eyes[i]);
        const ring=meta.rings[i];
        let measured=0;
        for(const [j,id] of ring.entries()){
          const point=new T.Vector3().fromBufferAttribute(vertices,id);
          point.applyMatrix4(inverse).sub(center).applyMatrix3(eyeToHead).multiplyScalar(1000);
          if(Math.abs(point.x)>4)continue;
          const edge=j<ring.length/2?lowerEdge:upperEdge;
          near(marginHeight(edge,point.x),point.y,.65);
          measured++;
        }
        assert.ok(measured>0,'No visible margin over the iris of '+key);
      }
    }
  }
});
