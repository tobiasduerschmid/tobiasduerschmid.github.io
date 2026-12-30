'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');

const moduleFor = name => import('../stargazer-render/'+name+'.mjs');

test('The archive recorder confirms a changed view at its own time, even when the pixel buffer is reused', async () => {
  const { readbackCheck } = await moduleFor('readback-check');
  const width=320, height=180, pixels=new Uint8Array(width*height*4);
  const verify=readbackCheck(width,height);
  const picture = (left,right) => {
    for (let y=0;y<height;y++) {
      const row=y*width*4;
      pixels.fill(left,row,row+width*2);
      pixels.fill(right,row+width*2,row+width*4);
    }
    return pixels;
  };
  const initial=()=>picture(52,10);
  await verify(0,initial(),initial);
  // The change has zero mean brightness shift. A whole-image average
  // alone would miss that the two halves of the frame traded places.
  const dive=()=>picture(50,12);
  const rescued=await verify(1,picture(10,52),dive);
  assert.deepEqual([rescued[0],rescued[width*2]],[50,12]);
  const moves=await verify(2,picture(47,14),()=>assert.fail('ordinary motion should not be redrawn'));
  assert.deepEqual([moves[0],moves[width*2]],[47,14]);
  // A genuine one-frame light pulse must survive, including when only
  // the second readback was damaged.
  let tries=0;
  const pulse=await verify(3,picture(224,234),()=>++tries===1 ? picture(0,0) : picture(224,234));
  assert.deepEqual([pulse[0],pulse[width*2]],[224,234]);
  const cut=await verify(4,picture(9,14),()=>picture(9,14));
  assert.deepEqual([cut[0],cut[width*2]],[9,14]);
});

test('A checkpoint cannot accept a picture when no two captures agree', async () => {
  const { readbackCheck } = await moduleFor('readback-check');
  const verify=readbackCheck(320,180);
  const pixels=new Uint8Array(320*180*4);
  let value=40;
  await assert.rejects(verify(57,pixels.fill(value),()=>pixels.fill(value+=70)),/frame 57/);
});

test('The recorder rejects a black photograph or one blank tile anywhere in the sixteen-picture archive', async () => {
  const { checkPrint } = await import('../voidbound-other-astronomers/archive-check.mjs');
  const width = 64, height = 36;
  function sample(empty) {
    const data = new Uint8ClampedArray(width*height*4);
    for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
      const tile = Math.floor(y/9)*4+Math.floor(x/16);
      const pixel = 4*(y*width+x);
      data[pixel+3] = 255;
      if (tile!==empty) data[pixel+2] = x%16;
    }
    return {data,width,height};
  }
  const dark = sample();
  dark.data.fill(0);
  assert.throws(()=>checkPrint('listen',dark),/blank/i);
  assert.doesNotThrow(()=>checkPrint('small',sample()));
  for (let tile=0;tile<16;tile++) {
    const photo = sample(tile);
    assert.throws(()=>checkPrint('small',photo),/blank/i);
    assert.doesNotThrow(()=>checkPrint('listen',photo));
  }
});

test('The same capture clock covers full films and short passages up to their final partial frame', async () => {
  const { recording, catalogue } = await moduleFor('job');
  const library = await catalogue();
  for (const [film,{ length,scenes }] of Object.entries(library)) {
    const result = recording({ film,cache:tmpdir(),output:'capture-test.mp4' },library);
    assert.equal(result.width,3840);
    assert.equal(result.height,2160);
    assert.equal(result.frames,Math.ceil(length*24-1e-8),film);
    for (const scene of scenes) {
      if (scene.at>0 && scene.at<length-1/24) {
        assert.ok(result.keys.includes(Math.ceil(scene.at*24-1e-8)),film+' cut '+scene.at);
      }
    }
  }
});

test('Trimmed recordings clip the last frame and place the cut on the first exposure of the new shot', async () => {
  const { recording } = await moduleFor('job');
  const library = { take:{length:2.05, scenes:[{at:0},{at:1.07}] } };
  const args = {film:'take',from:'.95',fps:'20',duration:'8',output:'capture-test.mov'};
  const job = recording(args,library);
  assert.equal(job.frames,22);
  assert.deepEqual(job.keys,[3]);
  assert.equal(job.mode,'mov');
  for (const bad of [{from:'-1'}, {duration:'0'}, {from:'2.05'}, {film:'missing'},
    {fps:'0'}, {samples:'5'}, {width:'403'}, {output:'capture-test.png'}]) {
    assert.throws(()=>recording({...args,...bad},library),JSON.stringify(bad));
  }
});

test('Subpixel exposures cover both axes evenly and preserve the pixel centre', async () => {
  const { sampleGrid } = await moduleFor('sampling');
  for (const samples of [1,4,9,16,25,36,49,64]) {
    const grid=sampleGrid(samples);
    assert.equal(grid.length,samples);
    for (const axis of [0,1]) {
      const coordinates=grid.map(position=>position[axis]);
      assert.ok(coordinates.every(x=>Math.abs(x)<.5));
      assert.ok(Math.abs(coordinates.reduce((sum,x)=>sum+x,0))<1e-12);
      assert.equal(new Set(coordinates.map(x=>Math.floor((x+.5)*samples))).size,samples);
    }
  }
  for (const bad of [-1,0,3,81,Infinity]) assert.throws(()=>sampleGrid(bad),RangeError);
});

test('Resolving a layered film keeps equally bright thin features stable through every subpixel phase', async () => {
  const { reductionTaps } = await moduleFor('sampling');
  for (const side of [2,3,4,5,6,7,8]) {
    const taps = reductionTaps(side);
    // A white line one source pixel wide, on a black field, moving across
    // one output pixel. Simulate bilinear reads at input texel centres.
    for (let i=0;i<side;i++) {
      const x=i+.5-side/2;
      let energy=0, centre=0, variance=0;
      for (let pixel=-2;pixel<=2;pixel++){
        let value=0;
        for (const {offset,weight} of taps) {
          value+=weight*Math.max(0,1-Math.abs(pixel*side+offset-x));
        }
        assert.ok(value>=0);
        energy+=value;
        centre+=value*pixel;
        variance+=value*(pixel-x/side)**2;
      }
      assert.ok(Math.abs(energy-1/side)<1e-10);
      assert.ok(Math.abs(centre/energy-x/side)<1e-10);
      assert.ok(Math.abs(variance/energy-.25)<1e-10);
    }
  }
});

test('A fine line keeps its brightness, centre and width through all phases of a moving pixel', async () => {
  const { reconstruction } = await moduleFor('sampling');
  // Put a single bright sample in black surroundings and sample it through
  // the same two linear reads that reconstruct each axis of the exposure.
  for (let i=0;i<=64;i++) {
    const phase=i/64-.5;
    const { lower,upper,blend }=reconstruction(phase);
    const linear=x=>Math.max(0,1-Math.abs(x));
    let energy=0, centre=0, variance=0;
    for(let pixel=-2;pixel<=2;pixel++) {
      const light=(1-blend)*linear(pixel+lower)+blend*linear(pixel+upper);
      assert.ok(light>=0);
      energy+=light;
      centre+=light*pixel;
      variance+=light*(pixel+phase)**2;
    }
    assert.ok(Math.abs(energy-1)<1e-10);
    assert.ok(Math.abs(centre+phase)<1e-10);
    assert.ok(Math.abs(variance-.25)<1e-10);
  }
});

test('Shutter samples are centred in time and cover motion on both axes equally', async () => {
  const { sampleGrid } = await moduleFor('sampling');
  const { shutterGrid,shutterTimes } = await moduleFor('shutter');
  for (let side=1;side<=8;side++) {
    const n=side*side, points=sampleGrid(n), times=shutterGrid(points);
    assert.equal(times.length,n);
    assert.ok(times.every(t=>Math.abs(t)<.5));
    assert.ok(Math.abs(times.at(-1))<=.5/n+1e-12);
    assert.ok(Math.abs(times.reduce((a,b)=>a+b,0))<1e-12);
    assert.equal(new Set(times.map(t=>Math.floor((t+.5)*n))).size,n);
    for (const axis of [0,1]) {
      const cells=points.map((point,i)=>{
        const row=Math.floor((point[axis]+.5)*side);
        const interval=Math.floor((times[i]+.5)*side);
        return row*side+interval;
      });
      assert.equal(new Set(cells).size,n,'time coverage on axis '+axis+' at '+n+' samples');
    }
    const layers=shutterTimes(side);
    assert.equal(layers.length,side);
    for (const [i,t] of layers.entries()) assert.ok(Math.abs(t*side-(i+.5-side*.5))<1e-12);
  }
});

test('Exposure follows the animation clock and cannot cross a cut, including a camera change inside a set', async () => {
  const { shutterSpan,frameSpan,atMoment } = await moduleFor('shutter');
  const frame={ seconds:1,duration:4,from:20,time:16,progress:.25,innerCuts:[21,23],name:'test' };
  assert.equal(shutterSpan(180,24,1,1),1/48);
  assert.equal(shutterSpan(360,60,1,1),1/60);
  assert.equal(shutterSpan(360,60,0,1),0);
  assert.equal(shutterSpan(360,60,1,-.1),0);
  assert.equal(shutterSpan(0,24,1,1),0);
  assert.equal(frameSpan(180,24,frame),0);
  for (const seconds of [.005,.995,1.005,2.995,3.005,3.995]) {
    assert.ok(Math.abs(frameSpan(180,24,{...frame,seconds})-.01)<1e-12,seconds);
  }
  const later=atMoment(frame,.125);
  assert.deepEqual(later,{...frame,time:16.125,seconds:1.125,progress:1.125/4});
  assert.equal(frame.seconds,1);
  assert.deepEqual(atMoment(later,-.125),frame);
});

test('The two camera changes during construction start new keyframes and bound the exposure', async () => {
  const { catalogue,recording } = await moduleFor('job');
  const { cutTimes } = await moduleFor('shutter');
  const { timeline } = await import('../../js/voidbound/other-astronomers/times.mjs');
  const library=await catalogue(), film=library['last-light'];
  const building=film.scenes.find(scene=>scene.name==='building');
  const args={film:'last-light',cache:tmpdir(),output:'capture-test.mp4',
    fps:'60',from:String(building.at),duration:String(building.duration),shutter:'30'};
  const job=recording(args,library);
  const changes=[timeline.cues.beat2,timeline.cues.beat3];
  for (const change of changes) assert.ok(cutTimes(film).includes(change));
  assert.deepEqual(job.keys,changes.map(t=>Math.ceil(60*(t-building.at)-1e-8)));
  for (const bad of [{shutter:'-1'},{shutter:'361'},{shutter:'oops'},{samples:'1'}]) {
    assert.throws(()=>recording({...args,...bad},library),/shutter/);
  }
  const still=recording({...args,output:'capture-test.png',duration:undefined},library);
  assert.equal(still.shutter/still.fps,job.shutter/job.fps);
});

test('Cinema shutter follows the same 60 fps clock on inserts and full takes, respecting scene cuts', async () => {
  const { catalogue,recording } = await moduleFor('job');
  const { frameSpan,cutTimes } = await moduleFor('shutter');
  const { cinemaExposure } = await moduleFor('cinema');
  const library = await catalogue(), film = library['last-light'];
  const args = {cache:tmpdir(),output:'capture-test.mp4',fps:'60',shutter:'cinema',samples:'25'};
  const take = recording(args,library), insert = recording({...args,from:'200.4',duration:'.5'},library);
  assert.equal(take.shutter,'cinema');
  assert.deepEqual(cinemaExposure(insert.from+6/insert.fps),cinemaExposure(take.from+12030/take.fps));
  for (const bad of [{fps:'24'},{film:Object.keys(library).find(id=>id!=='last-light')},{samples:'1'},{photos:true}]) {
    assert.throws(()=>recording({...args,...bad},library),/shutter/);
  }
  for (const t of cutTimes(film)) {
    const { angle } = cinemaExposure(t);
    const span = frameSpan(angle,take.fps,{seconds:t,from:0,duration:film.length,innerCuts:[t]});
    assert.equal(span,0);
  }
  // The splash and rigging need more motion integration than the static sky.
  const sky = cinemaExposure(295);
  assert.equal(sky.passes,1);
  for (const t of [91,117.2,200.5]) {
    const fast = cinemaExposure(t);
    assert.ok(fast.angle>sky.angle && fast.angle<=360);
    assert.ok(fast.passes>1 && fast.passes%2===1);
  }
});

test('Extra shutter passes fill one exposure evenly and leave depth at the centre pose', async () => {
  const { shutterGrid,shutterTimes,motionSamples } = await moduleFor('shutter');
  const { sampleGrid } = await moduleFor('sampling');
  const times = shutterGrid(sampleGrid(25));
  for (const count of [1,3,5]) {
    const draws = motionSamples(times,count);
    assert.equal(draws.length,25*count);
    assert.deepEqual(draws.at(-1),{index:24,offset:0});
    const sorted = draws.map(d=>d.offset).sort((a,b)=>a-b);
    for (const [k,expected] of shutterTimes(draws.length).entries()) {
      assert.ok(Math.abs(sorted[k]-expected)<1e-12);
    }
    for (const index of times.keys()) {
      assert.equal(draws.filter(d=>d.index===index).length,count);
    }
  }
});

test('Cameras move by the requested fraction of a physical pixel, with a matching inverse, even on an aborted shot', async () => {
  const { sampleCamera } = await moduleFor('sampling');
  const T = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const point=new T.Vector3(.2,.3,-2);
  for (const eye of [new T.PerspectiveCamera(35,16/9,.1,30),new T.OrthographicCamera(-2,2,1,-1,.1,30)]) {
    eye.setViewOffset(4096,2304,10,12,3840,2160);
    const lens = eye.projectionMatrix.clone(), inverse=eye.projectionMatrixInverse.clone();
    const origin = point.clone().applyMatrix4(lens);
    const failure=new Error('deliberate interruption');
    assert.throws(()=>sampleCamera(eye,3840,2160,[[.125,.375],[-.25,-.375]],(x,y)=>{
      const ndc=point.clone().applyMatrix4(eye.projectionMatrix);
      assert.ok(Math.abs((ndc.x-origin.x)*1920-x)<1e-9);
      assert.ok(Math.abs((ndc.y-origin.y)*1080-y)<1e-9);
      assert.ok(ndc.applyMatrix4(eye.projectionMatrixInverse).distanceTo(point)<1e-10);
      if (x<0) throw failure;
    }),failure);
    assert.ok(eye.projectionMatrix.equals(lens));
    assert.ok(eye.projectionMatrixInverse.equals(inverse));
  }
});

test('Clip boundaries keep the portions of captions on screen, including the original speaker', async () => {
  const { captions } = await moduleFor('soundtrack');
  const lines = [
    {at:0,until:1,words:'Before'},
    {at:1,until:2.1,words:'Here.',speaker:{name:'Sophia Chen'}},
    {at:2.2,until:3,words:'Now.'},
    {at:3,until:4,words:'After'},
  ];
  const text=captions({lines},{from:1.5,duration:1.25});
  assert.equal(text.trim(),'1\n00:00:00,000 --> 00:00:00,600\nSophia: Here.\n\n2\n00:00:00,700 --> 00:00:01,250\nNow.');
});

test('the WebVTT companion preserves the speaker, the pause and the clear area over the case', async () => {
  const { captions } = await moduleFor('soundtrack');
  const { firstWord } = await import('../../js/voidbound/first-word/first-word-film.mjs');
  const { archive } = await import('../../js/voidbound/first-word/glass-scenes.mjs');
  const clip = {from:archive.from,duration:archive.to-archive.from};
  const web = captions(firstWord,clip,'vtt').trim().split('\n\n');
  assert.equal(web.shift(),'WEBVTT');
  const srt = captions(firstWord,clip).trim().split('\n\n');
  assert.deepEqual(web.map(cue => cue.replace(/ line:6%/g,'').replace(/(\d{2})\.(\d{3})/g,'$1,$2')),srt);
  assert.match(web.at(-2),/Captain: That was one fifty-seven, Sophia\.$/);
  assert.match(web.at(-1),/ line:6%\nCaptain: Come back\.$/);
});

test('A take in the middle of a duck or interrupted fade has the same gain as the full recording', async () => {
  const { levels } = await moduleFor('soundtrack');
  const mix = t => t<.25 ? [1,0] : t<.65 ? [0,1] : [1,.3];
  const full=levels(mix,0,1,1000);
  assert.ok(Math.abs(full[500]-.75)<1e-6);
  assert.ok(Math.abs(full[800]-.8)<1e-6);
  assert.deepEqual(levels(mix,.433,.5,1000),full.slice(433,933));
});

test('A resumable film covers each frame once and rejects an incomplete or corrupted part', async t => {
  const { segments,completed,readCheckpoint } = await moduleFor('segments');
  const dir=await mkdtemp(join(tmpdir(),'stargazer-frames-'));
  t.after(()=>rm(dir,{force:true,recursive:true}));
  const parts=segments({fps:24,frames:9306});
  let first=0;
  for (const {start,end} of parts) {
    assert.equal(start,first);
    assert.ok(end>start);
    first=end;
  }
  assert.equal(first,9306);
  const part=join(dir,parts.at(-1).file);
  await writeFile(part,'');
  await assert.rejects(completed(part),/empty/i);
  await writeFile(part,'encoded pictures');
  assert.equal(await readCheckpoint(part),undefined);
  await completed(part);
  assert.ok(await readCheckpoint(part));
  await writeFile(part,'altered pictures');
  assert.equal(await readCheckpoint(part),undefined);
});

test('The motion check distinguishes a smooth fade, a cut and an isolated flash on one side', async () => {
  const { motion,review,bytes,width } = await moduleFor('motion');
  const { push,frames } = motion();
  for (let i=0;i<25;i++) {
    const image=Buffer.alloc(bytes,20+i+(i>=16?90:0));
    if (i===8) {
      for (let y=48;y<72;y++) image.fill(250,3*(y*width+24),3*(y*width+48));
    }
    push(image);
  }
  const notes=review(frames,{from:10,fps:24,cuts:[16]});
  assert.deepEqual([...new Set(notes.map(note=>note.frame))],[8]);
  assert.ok(notes.some(note=>note.time===10+8/24 && note.tile.x<.2 && note.tile.y<.5));
  assert.throws(()=>push(Buffer.alloc(bytes-1)),/incomplete/i);
});

test('A single black patch is located even in a dim pan with a permanently dark border', async () => {
  const { motion,review,bytes,width,height } = await moduleFor('motion');
  const { push,frames } = motion();
  for (let f=0;f<25;f++) {
    const picture=Buffer.alloc(bytes,14+f);
    for (let y=0;y<height;y++) {
      const start=y*width*3;
      picture.fill(0,start,start+3*80);
      // A compression-level black over the right-hand side of the hangar.
      if (f===12 && y>=46 && y<139) picture.fill(3,start+3*219,start+3*371);
    }
    push(picture);
  }
  const notes=review(frames,{from:4,fps:60,cuts:[]});
  const hole=notes.find(note=>note.reason==='black patch');
  assert.ok(hole);
  assert.equal(hole.time,4.2);
  assert.ok(hole.tile.x>.56 && hole.tile.x<.97 && hole.tile.y>.2 && hole.tile.y<.65);
  assert.deepEqual(notes.filter(note=>note.reason==='black patch').map(note=>note.frame),[12]);
  for (const cut of [12,13]) {
    assert.ok(!review(frames,{from:4,fps:60,cuts:[cut]}).some(note=>note.reason==='black patch'));
  }
});

test('One bright flake clipped at the corner is distinct from a light travelling out of frame', async () => {
  const { motion,review,bytes,width,height } = await moduleFor('motion');
  const { push,frames } = motion();
  for (let f=0;f<25;f++) {
    const picture=Buffer.alloc(bytes,22+f);
    function disc(x,y) {
      for (let j=-3;j<=3;j++) for (let i=-3;i<=3;i++) {
        if (i*i+j*j>9 || x+i<0 || y+j>=height) continue;
        const start=3*((y+j)*width+x+i);
        picture.fill(150,start,start+3);
      }
    }
    disc(45-6*f,23);
    if (f===17) disc(8,height-2);
    push(picture);
  }
  const lights=cuts=>review(frames,{from:42,fps:60,cuts}).filter(note=>note.reason==='edge glint');
  const notes=lights([]);
  assert.deepEqual(notes.map(note=>note.frame),[17]);
  assert.ok(notes[0].tile.x<.1 && notes[0].tile.y>.85);
  for (const cut of [17,18]) assert.deepEqual(lights([cut]),[]);
});
