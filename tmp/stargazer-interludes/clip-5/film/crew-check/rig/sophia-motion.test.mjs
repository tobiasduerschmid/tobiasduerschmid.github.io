// node --test rig/sophia-motion.test.mjs from film/crew-check
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {heads,T,restingExpression,portraitGaze} from './tools/heads.mjs';

const {ownRig,spoken}=await import('../../../sketches/js/rig/face.mjs');
const assets=new URL('../../../sketches/assets/clip5/faces/',import.meta.url);
const json=name=>JSON.parse(readFileSync(new URL(name,assets),'utf8'));

test('Only Sophia receives a personal rig and personal dialogue by default',async()=>{
  const lines=json('dialogue.json'),controls=json('rig/speech.json');
  const source=structuredClone(lines);
  const acted=await spoken(lines);
  const speakers=new Set(source.map(line=>line.speaker.toLowerCase()));
  assert.ok(speakers.has('sophia')&&speakers.size>1);
  for(const key of speakers){
    const rig=await ownRig(key);
    if(key==='sophia')assert.equal(rig.meta.key,key);
    else assert.equal(rig,null);
  }
  assert.equal(acted.length,source.length);
  for(const [i,before] of source.entries()){
    if(before.speaker!=='Sophia'){
      assert.deepEqual(acted[i],before);
      continue;
    }
    const own=controls[before.n];
    assert.ok(own&&Object.keys(own).some(name=>name.startsWith('voice:')));
    assert.deepEqual(acted[i],{...before,channels:{...before.channels,...own}});
  }
});

const {own,shared,meta,rest}=await heads();
const front={...restingExpression('sophia','front'),...portraitGaze('sophia','front'),restLids:1};
const talk={...front,'voice:jawOpen':.18,
  controls:{mouthCornerPullL:.23,mouthCornerPullR:.22,eyeCheekRaiseL:.21,eyeCheekRaiseR:.19}};

// Distances in head space. The diagnostic lip vertices are on the wet
// margin, not the innermost point of contact. Allow their small offset.
function intervals(pose){
  const {p,frames}=own(pose);
  const skull=frames[3].clone().invert();
  const height=i=>new T.Vector3().fromArray(p,3*i).applyMatrix4(skull).y*1000;
  const [upper,lower]=meta.aperture;
  const mouth=upper.map((i,k)=>height(i)-height(lower[k]));
  const eyes=meta.rings.slice(0,2).map(ring=>{
    const i=Math.round(ring.length/4);
    // At closure the upper margin slides slightly in front of the lower one.
    return height(ring[ring.length-i])-height(ring[i]);
  });
  return {mouth,eyes};
}

test('Scrubbing back from speech and a blink restores the fitted face and both performances',()=>{
  const start=shared(front).p;
  const first=own(talk).p;
  assert.notDeepEqual(first,start);
  const blink=own({...talk,blink:1}).p;
  assert.notDeepEqual(first,blink);
  assert.deepEqual(own(front).p,start);
  assert.deepEqual(own(talk).p,first);
  assert.deepEqual(own({...talk,blink:1}).p,blink);
});

test('Both eyelids meet and reopen through speech, without interrupting the vowel',()=>{
  const shut=intervals({...talk,blink:1});
  const half=intervals({...talk,blink:.6});
  const open=intervals(talk);
  for(const i of [0,1]){
    assert.ok(Math.abs(shut.eyes[i])<.5);
    assert.ok(half.eyes[i]>shut.eyes[i]+1&&half.eyes[i]<open.eyes[i]-1);
  }
  for(const pose of [shut,half,open])assert.ok(pose.mouth.every(mm=>mm>1));
});

test('A full blink closes both eyes over a wide look during a spoken smile',()=>{
  for(const [eyeYaw,eyeNod] of [[-14,9],[16,-8]]){
    const look={...talk,eyeYaw,eyeNod,'voice:eyeWidenL':.35,'voice:eyeWidenR':.28,
      controls:{...talk.controls,eyeUpperLidUpL:.2,eyeLowerLidDownR:.15}};
    const open=intervals(look),half=intervals({...look,blink:.5}),shut=intervals({...look,blink:1});
    for(const eye of [0,1]){
      // Measure opening, not the depth of the contact. Leave room for a
      // slight overlap, but not for the two lids to pass through each other.
      const gap=shut.eyes[eye];
      assert.ok(gap<.15&&gap>-.75,`eye ${eye}, gaze ${eyeYaw}/${eyeNod}, margin gap ${gap} mm`);
      assert.ok(half.eyes[eye]>1&&half.eyes[eye]<open.eyes[eye]-1);
    }
    assert.deepEqual(intervals(look),open);
  }
});

test('A lip seal closes a speaking smile, while a rounded vowel stays open',()=>{
  const closed=intervals({...talk,lipSeal:1});
  assert.ok(closed.mouth.every(mm=>Math.abs(mm)<.5));
  const rounded=intervals({...front,'voice:jawOpen':.25,lipRound:.78,
    'voice:mouthFunnelUL':.4,'voice:mouthFunnelUR':.4});
  assert.ok(rounded.mouth[3]>1);
});

test('The cheek stays raised through a blink during a spoken smile',()=>{
  // Track an area of the cheek, 14 to 23 mm below the eye. The eyelid
  // itself has to travel, and is a poor proxy for the bulk of the cheek.
  const spots=meta.eyes.map(([x,y,z])=>{
    const samples=[];
    for(let i=0;i<meta.teeth[0];i++){
      const out=Math.sign(x)*(rest[3*i]-x),down=y-rest[3*i+1],forward=rest[3*i+2]-z;
      if(out>.004&&out<.015&&down>.014&&down<.023&&forward>.002&&forward<.020)samples.push(i);
    }
    assert.ok(samples.length);
    return samples;
  });
  function height(pose){
    const {p,frames}=own(pose);
    const skull=frames[3].clone().invert();
    const y=i=>new T.Vector3().fromArray(p,3*i).applyMatrix4(skull).y*1000;
    return spots.map(ids=>ids.reduce((sum,i)=>sum+y(i),0)/ids.length);
  }
  for(const jaw of [.06,.19,.3]){
    const vowel={...front,'voice:jawOpen':jaw,blink:0};
    const smile={...vowel,controls:{
      mouthCornerPullL:.48,mouthCornerPullR:.38,eyeCheekRaiseL:.38,eyeCheekRaiseR:.30
    }};
    const relaxed=height(vowel),lifted=height(smile);
    for(const blink of [.25,.5,.75,1]){
      const held=height({...smile,blink});
      for(const i of [0,1]){
        assert.ok(lifted[i]>relaxed[i]+1,'The smile needs a visible lift under both eyes');
        assert.ok(held[i]>lifted[i]-.5,`Cheek ${i} fell ${lifted[i]-held[i]} mm during blink ${blink}`);
      }
    }
    assert.deepEqual(height(smile),lifted);
  }
});

const surface=readFileSync(new URL('sophia.bin',assets));

// Visibility at the front of the posed face in skull space. At full
// closure the globe must not poke out between two sampled rim marks.
function visibleGlobe({p,frames},eye){
  const inverse=frames[3].clone().invert();
  const origin=new T.Vector3(...meta.eyes[eye]),pt=new T.Vector3();
  const unit=.18,cols=141,rows=99;
  const sample=new Float64Array(p.length);
  for(let k=0;k<p.length;k+=3){
    pt.fromArray(p,k).applyMatrix4(inverse).sub(origin).multiplyScalar(1000);
    sample[k]=pt.x/unit+(cols-1)*.5;
    sample[k+1]=pt.y/unit+(rows-1)*.5;
    sample[k+2]=pt.z;
  }
  function depth(slot){
    const field=new Float64Array(rows*cols).fill(-100);
    const [offset,count]=meta.components[slot];
    const indices=new Uint16Array(surface.buffer,surface.byteOffset+offset,count);
    for(let j=0;j<count;j+=3){
      const a=3*indices[j],b=3*indices[j+1],c=3*indices[j+2];
      const x0=sample[a],x1=sample[b],x2=sample[c];
      const left=Math.max(0,Math.ceil(Math.min(x0,x1,x2)));
      const right=Math.min(cols-1,Math.floor(Math.max(x0,x1,x2)));
      if(left>right)continue;
      const y0=sample[a+1],y1=sample[b+1],y2=sample[c+1];
      const from=Math.max(0,Math.ceil(Math.min(y0,y1,y2)));
      const to=Math.min(rows-1,Math.floor(Math.max(y0,y1,y2)));
      const area=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0);
      if(area<=0||from>to)continue;
      for(let y=from;y<=to;y++)for(let x=left;x<=right;x++){
        const u=((x-x0)*(y2-y0)-(y-y0)*(x2-x0))/area;
        const v=((y-y0)*(x1-x0)-(x-x0)*(y1-y0))/area;
        if(u<0||v<0||u+v>1)continue;
        const z=sample[a+2]*(1-u-v)+u*sample[b+2]+v*sample[c+2];
        const k=y*cols+x;
        field[k]=Math.max(field[k],z);
      }
    }
    return field;
  }
  const skin=depth(0),cornea=depth(eye?3:4);
  let area=0;
  for(let k=0;k<skin.length;k++)if(cornea[k]>0&&cornea[k]>skin[k]+.001)area+=unit*unit;
  return area;
}

test('Both corneas stay covered at full blink through level and downward looks',()=>{
  for(const [eyeYaw,eyeNod] of [[-14,9],[18,13],[0,0]]){
    const gaze={...talk,eyeYaw,eyeNod};
    const shut=own({...gaze,blink:1}),open=own(gaze);
    for(const i of [0,1]){
      const area=visibleGlobe(shut,i);
      assert.ok(area<.01,`eye ${i} shows ${area} square mm, gaze ${eyeYaw}/${eyeNod}`);
      assert.ok(visibleGlobe(open,i)>25,'open eye is visible again');
    }
  }
});

// The outer corner can crease, but the skin of the temple beyond it
// should not fold inside out while she closes and reopens her eyes.
test('The temples keep their outward surface through a blink',()=>{
  const [offset,count]=meta.components[0];
  const indices=new Uint16Array(surface.buffer,surface.byteOffset+offset,count);
  const open=own(talk);
  function place({p,frames}){
    const inverse=frames[3].clone().invert();
    return i=>new T.Vector3().fromArray(p,i*3).applyMatrix4(inverse);
  }
  const rest=place(open);
  const phases=[.35,.75,1,.55].map(blink=>place(own({...talk,blink})));
  const normal=(at,i,j,k)=>at(j).sub(at(i)).cross(at(k).sub(at(i)));
  for(const side of [0,1]){
    const origin=new T.Vector3(...meta.eyes[side]);
    const outside=Math.max(...meta.rings[side].map(i=>Math.abs(rest(i).x)));
    const sign=Math.sign(origin.x);
    let seen=0;
    for(let t=0;t<count;t+=3){
      const i=indices[t],j=indices[t+1],k=indices[t+2];
      const at=rest(i).add(rest(j)).add(rest(k)).multiplyScalar(1/3);
      const beyond=sign*at.x-outside;
      if(beyond<.002||beyond>.016||Math.abs(at.y-origin.y)>.012||at.z<origin.z-.009)continue;
      const before=normal(rest,i,j,k);
      if(before.length()<1e-10)continue;
      seen++;
      for(const during of phases){
        assert.ok(before.dot(normal(during,i,j,k))>0,`inverted temple triangle at ${i}, ${j}, ${k}`);
      }
    }
    assert.ok(seen>0,`no temple skin found on side ${side}`);
  }
});
