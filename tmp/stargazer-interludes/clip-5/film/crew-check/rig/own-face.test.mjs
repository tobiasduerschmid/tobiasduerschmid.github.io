// From crew-check run node --test rig/own-face.test.mjs
// Read the local assets and initialize the same Three.js modules as the player.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import './tools/heads.mjs';

const {ownRig,spoken}=await import('../../../sketches/js/rig/face.mjs');
const {portraitStudio}=await import('../../../sketches/js/film-cabin-light.mjs');
const faces=new URL('../../../sketches/assets/clip5/faces/',import.meta.url);
const packet=name=>JSON.parse(readFileSync(new URL(name,faces),'utf8'));
const lamps={ambient:.613,directors:[{name:'Side',power:.91}]};
const light='rig='+encodeURIComponent(JSON.stringify(lamps));

function address(t,search){
  const previous=globalThis.location;
  globalThis.location={search:'?'+search};
  t.after(()=>{
    if(previous===undefined)delete globalThis.location;
    else globalThis.location=previous;
  });
}

for(const choice of ['shared','own']){
  for(const order of ['face first','lights first']){
    test(`The portrait uses the requested ${choice} face and the same lamps with ${order}`,async t=>{
      const face='rig='+choice;
      address(t,order==='face first'?face+'&'+light:light+'&'+face);
      const studio=portraitStudio('front');
      assert.equal(studio.ambient,lamps.ambient);
      assert.deepEqual(studio.directors,lamps.directors);
      const rig=await ownRig('sophia');
      if(choice==='shared')assert.equal(rig,null);
      else assert.equal(rig.meta.key,'sophia');
      const before=packet('dialogue.json').find(line=>line.speaker==='Sophia');
      const [after]=await spoken([structuredClone(before)]);
      const controls=choice==='own'?packet('rig/speech.json')[before.n]:{};
      assert.deepEqual(after,{...before,channels:{...before.channels,...controls}});
    });
  }
}
