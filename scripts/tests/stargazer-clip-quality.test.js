'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

// The film follows an independent soundtrack. Advance the two clocks separately to
// distinguish expensive pictures from waiting, seeking and losing the tab.
async function player(level = 2, locked = false) {
  const { frameBudget } = await import('../../js/voidbound/frame-budget.mjs');
  const quality = frameBudget(level, locked);
  let at = 0, now = 0;
  quality.note('bay', at, now);
  return {
    quality,
    run(n, ms, { advance = ms/1000, hidden = false, preparing = false, shot = 'bay' } = {}) {
      for (let i = 0; i < n; i++) {
        now += ms;
        at += advance;
        quality.note(shot, at, now, preparing ? now - 1 : -Infinity, hidden);
      }
      return quality.width(3840);
    },
  };
}

test('The bay can recover during the same take, including on an already modest screen', async () => {
  const { quality, run } = await player();
  run(7, 120);
  assert.ok(quality.width(1024) < 1024);
  run(30, 95);
  assert.equal(quality.level, 0);
  assert.ok(quality.width(3840) >= 480, 'keep a usable minimum');
  run(30, 16);
  assert.equal(quality.level, 0, 'a brief improvement should not bounce back');
  run(1500, 16, { shot:'room' });
  assert.equal(quality.level, 2);
  assert.equal(quality.width(3840), 3840);
});

test('A sustained moderate miss lowers cost before the next cut', async () => {
  const { run } = await player(1);
  const start = run(40, 33);
  assert.ok(run(18, 50) < start);
  run(700, 16);
  assert.equal(run(1, 16), start, 'respect the starting capability of the card');
});

test('Twenty-four fps, a few late frames, pauses and jumps keep their detail', async () => {
  const { run } = await player();
  for (let i = 0; i < 10; i++) {
    run(24, 1000/24);
    run(2, 130);
    run(15, 80, { advance:0 });
    run(15, 80, { advance:1 });
    run(15, 80, { advance:-.1 });
    run(15, 80, { hidden:true });
    run(4, 2000);
    assert.equal(run(10, 16), 3840);
  }
});

test('Concurrent loading yields briefly without forcing lower quality', async () => {
  const { quality, run } = await player();
  assert.equal(run(7, 90, { preparing:true }), 3840);
  assert.ok(quality.quiet);
  assert.equal(run(80, 16), 3840);
  assert.ok(!quality.quiet);
});

test('Preparation leaves clean samples and yields to both CPU work and slow presentation', async () => {
  const { quality } = await player();
  quality.note('bay',.016,16,5);
  quality.note('bay',.032,32,21);
  assert.ok(!quality.room(34),'leave the next frame clean');
  quality.note('bay',.048,48);
  assert.ok(quality.room(50));
  quality.finished(62);
  assert.ok(!quality.room(63),'the CPU is busy');
  quality.note('bay',.210,210);
  assert.ok(!quality.room(211),'a picture just ran late');
  for (let now=226; now<=402; now+=16) quality.note('bay',now/1000,now);
  assert.ok(quality.room(403));
});

test('Fixed previews and offline frames preserve the requested quality however long they take', async () => {
  for (const level of [0,1,2]) {
    const { quality, run } = await player(level, true);
    const width = run(1, 16);
    for (const shot of ['bay','window','hand']) {
      assert.equal(run(80, 150, { shot }), width);
      assert.equal(quality.level, level);
      assert.ok(!quality.quiet);
    }
  }
});

// The same duration can describe a light scene on a busy GPU or a much more
// demanding scene on a fast one. Supply a small edit with both kinds of work.
const band = (at,pixels) => [at,...[.4,.7,1].map(share => [0,0,pixels*share,0])];
async function forecastPlayer({ present = 1, upcoming = [], initial = 2 } = {}) {
  const { renderForecast } = await import('../../js/voidbound/render-forecast.mjs');
  const { frameBudget } = await import('../../js/voidbound/frame-budget.mjs');
  const shots = [{name:'sea',from:0,duration:60}];
  const forecast = renderForecast(shots,{sea:[band(0,present),...upcoming]});
  const quality = frameBudget(2,false,forecast.plan,initial);
  const width = () => quality.width(1280);
  let now = 0;
  return {
    width, quality,
    draw(time,ms,counts) {
      quality.note('sea',time,now+=1000/30,-Infinity,false,1280);
      forecast.observe({time,level:quality.level,width:width(),counts},ms);
      return width();
    },
  };
}

test('Prediction uses the active workload, the next one and measured cost together', async () => {
  const upcoming = [band(1.4,4),band(3.9,6)];
  for (const [present,ms,counts,reduce] of [
    [1,15,undefined,true],
    [3,15,undefined,false],
    [1,5,undefined,false],
    [1,15,{triangles:3000000,calls:0,points:0,lines:0},false],
  ]) {
    const {draw,width} = await forecastPlayer({present,upcoming});
    for (let i=0; i<15; i++) draw(i/30,ms,counts);
    assert.equal(width()<1280,reduce,'prepare for the nearer rise even with a bigger one later');
    if (reduce) assert.ok(width()>900,'never make a multi-step prediction all at once');
  }
});

test('An isolated stall is ignored and a seek discards the old workload estimate', async () => {
  const {draw,width} = await forecastPlayer({upcoming:[band(1.6,4),band(8,1),band(12,4)]});
  for (let i=0; i<30; i++) draw(i/30,i===8 ? 450 : 6);
  assert.equal(width(),1280);
  for (let i=0; i<30; i++) draw(10+i/30,18);
  assert.ok(width()<1280,'a persistent change is taken seriously');
  // Recalibrating in the easy part must not keep lowering detail after seeking.
  const after = width();
  for (let i=0; i<25; i++) draw(i/30,5);
  assert.ok(width()>=after);
});

test('A 30 Hz screen can regain detail when other GPU work ends', async () => {
  const {draw,quality} = await forecastPlayer({initial:0});
  const before = quality.level;
  for (let i=0; i<100; i++) draw(i/30,5);
  assert.ok(quality.level>before);
});

test('Reading a busy graphics card cannot stall playback or report an invalid timing', async () => {
  const { gpuClock } = await import('../../js/voidbound/frame-clock.mjs');
  const samples = [];
  let ready = false, disjoint = false;
  const card = {
    drawingBufferWidth:960, QUERY_RESULT_AVAILABLE:1, TIMEOUT_EXPIRED:2,
    isContextLost:() => false, getExtension:() => ({TIME_ELAPSED_EXT:3,GPU_DISJOINT_EXT:4}),
    fenceSync:() => ({}), deleteSync() {},
    clientWaitSync(fence,flags,timeout) {
      assert.equal(timeout,0,'never wait for the GPU');
      return ready ? 1 : this.TIMEOUT_EXPIRED;
    },
    createQuery:() => ({}), beginQuery() {}, endQuery() {}, deleteQuery() {},
    getParameter:() => disjoint,
    getQueryParameter(query,what) {
      if (what === this.QUERY_RESULT_AVAILABLE) return ready;
      assert.ok(ready && !disjoint,'a synchronous GPU read would block');
      return 9000000;
    },
  };
  const clock = gpuClock(card, frame => samples.push(frame.time));
  function frame(time,clean=true) {
    clock.begin(clean);
    clock.end(time,2);
  }
  try {
    frame(1);
    assert.ok(!clock.complete(),'postpone speculative work');
    frame(2);
    disjoint = true;
    frame(3,false);
    disjoint = false;
    ready = true;
    frame(4);
    assert.ok(clock.complete());
    frame(5);
    assert.deepEqual(samples,[4],'discard invalid or contaminated measurements');
  } finally {
    clock.dispose();
  }
});

test('Overlapping GPU timers preserve a smooth 4K take and still flag slow draws', async t => {
  const { gpuClock } = await import('../../js/voidbound/frame-clock.mjs');
  const { renderForecast } = await import('../../js/voidbound/render-forecast.mjs');
  const { frameBudget } = await import('../../js/voidbound/frame-budget.mjs');
  const forecast = renderForecast([{name:'dock',from:0,duration:60}],{dock:[band(0,1)]});
  const quality = frameBudget(2,false,forecast.plan);
  let now = 0;
  t.mock.method(performance,'now',() => now);
  // The driver reports 60 ms from submission to completion. Several
  // frames can be in flight together, each with the same reported time.
  let cost;
  const clock = gpuClock({
    isContextLost:() => false, getExtension:() => ({}), getParameter:() => false,
    fenceSync:() => ({}), deleteSync() {},
    createQuery:() => ({ready:now+60}), beginQuery() {}, endQuery() {}, deleteQuery() {},
    QUERY_RESULT_AVAILABLE:1, QUERY_RESULT:2,
    getQueryParameter(query,what) {
      return what === this.QUERY_RESULT_AVAILABLE ? now >= query.ready : 60e6;
    },
  },(frame,ms) => {
    cost = ms;
    forecast.observe(frame,ms);
  });
  function draw(interval) {
    const time = now/1000;
    quality.note('dock',time,now);
    clock.begin(true);
    const width = quality.width(3840);
    clock.end(time,quality.level,true,width);
    now += interval;
    return width;
  }
  try {
    for (let i=0;i<90;i++) assert.equal(draw(16),3840);
    assert.ok(cost < 24,'the queue can finish these draws comfortably');
    for (let i=0;i<40;i++) draw(60);
    assert.ok(cost > 45,'the GPU reports real overruns independently of the cadence safety net');
    assert.ok(quality.width(3840)<3840);
  } finally {
    clock.dispose();
  }
});

test('A seek may claim a queued model without waiting for the first transfer', async t => {
  const {modelStream,fetchAsset} = await import('../../js/voidbound/other-astronomers/model-stream.mjs');
  const {fileRoot} = await import('../../js/voidbound/other-astronomers/file-root.mjs');
  const files = modelStream();
  let finish;
  const slow = new Promise(resolve => { finish = resolve; });
  const transfers = [];
  t.mock.method(globalThis,'fetch',(url,{priority,signal} = {}) => {
    transfers.push({url,priority,signal});
    return url.endsWith('reef-city.bin') ? slow : Promise.resolve(new Response('fish'));
  });
  files.ahead('reef');
  await new Promise(setImmediate);
  assert.equal(transfers.length,1,'send one speculative transfer at a time');
  assert.equal(transfers[0].priority,'low');
  const life = fetchAsset(fileRoot+'models/reef-life.bin');
  await new Promise(setImmediate);
  const started = transfers.length;
  files.cancel();
  finish(new Response('city'));
  assert.equal(await (await life).text(),'fish');
  assert.equal(started,2,'the requested file was started without waiting');
  assert.ok(transfers[0].signal.aborted);
  assert.ok(!transfers[1].signal.aborted,'leave the claimed transfer alone');
  assert.equal(transfers.length,2,'use the claimed response once');
});

test('Failed speculation cannot poison an ordinary model request', async t => {
  const {modelStream,fetchAsset} = await import('../../js/voidbound/other-astronomers/model-stream.mjs');
  const {fileRoot} = await import('../../js/voidbound/other-astronomers/file-root.mjs');
  const files = modelStream();
  const attempts = [];
  t.mock.method(globalThis,'fetch',async (url,{priority} = {}) => {
    attempts.push(priority);
    if (priority === 'low') throw new Error('speculative transfer interrupted');
    return new Response('model');
  });
  files.ahead('listen');
  await new Promise(setImmediate);
  const response = await fetchAsset(fileRoot+'models/listeners-fan.bin');
  assert.equal(attempts[0],'low');
  assert.equal(attempts.length,2);
  assert.equal(await response.text(),'model');
  files.cancel();
});

test('The forecast can price every live shot, including all six standalone passages', async () => {
  const { openingReel } = await import('../../js/voidbound/opening-film.mjs');
  const { deadAirReel } = await import('../../js/voidbound/dead-air-film.mjs');
  const { passageFilms } = await import('../../js/voidbound/passage-films.mjs');
  const { timing } = await import('../../js/voidbound/edit.mjs');
  const { shots } = await import('../../js/voidbound/cold-plates-shots.mjs');
  const { length } = await import('../../js/voidbound/cold-plates-clock.mjs');
  const { otherAstronomers } = await import('../../js/voidbound/other-astronomers-film.mjs');
  const { shotWork } = await import('../../js/voidbound/other-astronomers/shot-work.mjs');
  const { reelWork, stageWork, coldPlatesWork } = await import('../../js/voidbound/film-work.mjs');
  const { renderForecast } = await import('../../js/voidbound/render-forecast.mjs');
  const reels = [openingReel,deadAirReel,...Object.values(passageFilms).map(f => f.reel)];
  const profiles = [...reels.map(reel => reelWork(reel,id => timing(id).dissolve/1000)),
    stageWork(shots,length,coldPlatesWork),{shots:otherAstronomers.scenes,work:shotWork}];
  for (const {shots,work} of profiles) {
    const forecast = renderForecast(shots,work);
    const choices = [0,1,2].map(level => ({level,width:1280}));
    for (const {name,from} of shots) {
      for (let i=0; i<8; i++) forecast.observe({time:from+i/60,...choices[2]},10);
      const next = forecast.plan(from+.125,choices);
      assert.equal(next[0]?.at,from,'the forecast starts with '+name);
      assert.ok(next.every(({costs}) => costs.every(ms => Number.isFinite(ms) && ms>0)),
        'all detail levels have a useful estimate at '+name);
    }
  }
});
