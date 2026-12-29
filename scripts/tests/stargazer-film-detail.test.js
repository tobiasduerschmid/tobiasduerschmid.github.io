'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, mkdir, readFile, writeFile, rm } = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');

const camera = () => import('../../js/voidbound/film-detail.mjs');
const desktop = { card:16384, cores:8, constrained:false };

test('small and data-saving cameras never request optional film assets', async () => {
  const { configureFilmDetail, hasFilmDetail, filmDetailLevel, fineSky } = await camera();
  const { constrainedDevice } = await import('../../js/voidbound/render-budget.mjs');
  for (const hints of [{mobile:true}, {memory:4}, {saveData:true}, {card:4096}, {cores:4}, {preview:'0'}, {preview:'1'}]) {
    const gl = {};
    configureFilmDetail(gl,{...desktop,...hints,constrained:constrainedDevice(hints)});
    const reason = JSON.stringify(hints);
    assert.equal(hasFilmDetail(gl),false,reason);
    assert.equal(fineSky(gl,2),undefined,reason);
    assert.equal(filmDetailLevel(gl,2),0,reason);
  }
});

test('an over-budget take sheds detail and recovers without affecting a simultaneous capture', async () => {
  const { configureFilmDetail, hasFilmDetail, filmDetailLevel, fineSky } = await camera();
  const { frameBudget } = await import('../../js/voidbound/frame-budget.mjs');
  const live = {}, recorder = {};
  configureFilmDetail(live,desktop);
  configureFilmDetail(recorder,{card:4096,cores:2,constrained:true,preview:'0',fixedWidth:3840});
  const budget = frameBudget(2);
  let now = 0;
  function play(count,elapsed) {
    for (let i=0;i<count;i++) {
      now += elapsed;
      budget.note('bridge',now/1000,now);
      assert.equal(filmDetailLevel(recorder,2),2);
    }
    return filmDetailLevel(live,budget.level);
  }
  assert.equal(play(48,1000/24),1);
  assert.ok(fineSky(live,budget.level));
  assert.equal(play(42,96),0);
  assert.equal(fineSky(live,budget.level),undefined);
  assert.ok(fineSky(recorder,2));
  assert.ok(hasFilmDetail(live),'the same programs can be used again');
  assert.equal(play(1200,16),1);
  assert.equal(filmDetailLevel(live),0,'an ordinary game frame has no film material pass');
  assert.equal(filmDetailLevel({},2),0,'a new context has not been configured');
});

test('recording an earlier edit keeps its own sky when it has only one edition', async context => {
  const { withFiles } = await import('../stargazer-render/local-files.mjs');
  const project = await mkdtemp(join(tmpdir(),'stargazer-sky-'));
  context.after(() => rm(project,{recursive:true,force:true}));
  const art = join(project,'assets','voidbound');
  await mkdir(join(art,'retina'),{recursive:true});
  await writeFile(join(art,'space.webp'),'earlier sky');
  const edition = async () => withFiles({project}, async origin => {
    const response = await fetch(origin+'/assets/voidbound/retina/space.webp');
    assert.equal(response.status,200);
    return response.text();
  });
  assert.equal(await edition(),'earlier sky');
  await writeFile(join(art,'retina','space.webp'),'large sky');
  assert.equal(await edition(),'large sky');
});

test('an alternate recording keeps its own camera, model worker and painters together', async t => {
  const { withFiles } = await import('../stargazer-render/local-files.mjs');
  const { root } = await import('../stargazer-render/job.mjs');
  const project = await mkdtemp(join(tmpdir(),'stargazer-camera-'));
  t.after(() => rm(project,{recursive:true,force:true}));
  const folder = join(project,'js/voidbound');
  await mkdir(folder,{recursive:true});
  const names = ['vista','model-worker','clip-pictures','cold-plates','film-stage','film-work'];
  for (const name of names) await writeFile(join(folder,name+'.mjs'),'// earlier '+name);
  const read = async (origin,name) => {
    const response = await fetch(origin+'/js/voidbound/'+name+'.mjs');
    assert.equal(response.status,200,name);
    return response.text();
  };
  const current = name => readFile(join(root,'js/voidbound',name+'.mjs'),'utf8');
  await withFiles({project},async origin => {
    for (const name of names) assert.equal(await read(origin,name),'// earlier '+name,name);
    assert.equal(await read(origin,'frame-clock'),await current('frame-clock'),'missing shared helper');
  });
  await withFiles({project:root},async origin => {
    assert.equal(await read(origin,'vista'),await current('vista'));
  });
});
