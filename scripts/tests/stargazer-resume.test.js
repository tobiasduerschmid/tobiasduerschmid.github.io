'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdir, mkdtemp, rm, stat, truncate, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { dirname, join } = require('node:path');

async function workspace(t) {
  const folder = await mkdtemp(join(tmpdir(),'stargazer-resume-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  return folder;
}

test('An incomplete light history invalidates the segment even when its video is intact', async t => {
  const { completed, readCheckpoint } = await import('../stargazer-render/segments.mjs');
  const video = join(await workspace(t),'take.mov');
  const light = Buffer.from([0,0,1,0,0,60,0,60]).toString('base64');
  await writeFile(video,'complete pictures');
  await completed(video,light);
  assert.equal((await readCheckpoint(video)).light,light);
  const receipt = video+'.sha256';
  await truncate(receipt,(await stat(receipt)).size-1);
  assert.equal(await readCheckpoint(video),undefined);
});

test('Resuming an alternate edit detects changed visual inputs, including borrowed portrait code', async t => {
  const { signature } = await import('../stargazer-render/segments.mjs');
  const renderer = await workspace(t), project = join(renderer,'edit');
  const modules = ['js/voidbound/film.mjs','js/vendor/three/camera.js','js/face-engine/eyes.mjs',
    'js/stakeholder-interview/reverse-search.mjs','css/voidbound-film.css'];
  const files = [join(renderer,'scripts/stargazer-render/stage.mjs'),
    ...[renderer,project].flatMap(base=>modules.map(file=>join(base,file))),
    join(project,'fonts/voidbound/title.woff2'),join(project,'assets/voidbound/sky.webp')];
  for (const path of files) {
    await mkdir(dirname(path),{recursive:true});
    await writeFile(path,'first');
  }
  const job = {id:'opening',project,samples:4};
  const initial = await signature(job,renderer);
  assert.equal(await signature({...job,resume:true,mix:'new.mp4'},renderer),initial);
  assert.notEqual(await signature({...job,samples:9},renderer),initial);
  for (const path of files) {
    await writeFile(path,'later');
    assert.notEqual(await signature(job,renderer),initial,path);
    await writeFile(path,'first');
  }
});
