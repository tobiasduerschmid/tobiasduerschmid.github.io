'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

// Exercise the actual encoder. FFmpeg can negotiate a different channel
// layout for a full recording and an excerpt made from the very same inputs.
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const installed = spawnSync(ffmpeg, ['-version']).error?.code !== 'ENOENT';
const rate = 48000;

test('mono dialogue stays centred, stereo stems keep their sides, and excerpts start and stop quietly', {
  skip: installed ? false : 'This integration check needs the film encoder (FFMPEG).',
}, async t => {
  const { soundtrack } = await import('../stargazer-render/soundtrack.mjs');
  const dir = await mkdtemp(join(tmpdir(), 'film-sound-'));
  t.after(() => rm(dir, { recursive:true, force:true }));
  const run = (...args) => execFileSync(ffmpeg, ['-nostdin','-v','error',...args], { cwd:dir });
  const source = (file, filter) => {
    run('-f','lavfi','-i',filter, file);
    return pathToFileURL(join(dir,file)).href;
  };

  // Three non-overlapping noise bursts at the same level. Centre, left, right.
  function burst(file, start, end, pan = '') {
    const noise = 'anoisesrc=seed=9:amplitude=0.1:sample_rate=48000:duration=1';
    return source(file, noise+',atrim=start='+start+':end='+end+
      ',asetpts=PTS-STARTPTS,adelay='+start*1000+pan);
  }
  source('picture.mp4', 'color=size=32x32:rate=25:duration=1');
  const film = {
    sound:burst('voice.wav',0,.33),
    music:burst('left.wav',.33,.66,',pan=stereo|c0=c0|c1=0*c0'),
    effects:burst('right.wav',.66,1,',pan=stereo|c0=0*c0|c1=c0'),
    musicLevel:() => [1,0], length:1, lines:[],
  };
  for (const from of [0,.1]) {
    const duration = 1-2*from;
    const { args } = await soundtrack(film, { from,duration }, dir);
    const file = 'mix-'+from+'.mp4';
    run('-i','picture.mp4',...args,'-t',String(duration),file);
    const pcm = run('-i',file,'-map','0:a:0','-f','f32le','-');
    const samples = new Float32Array(pcm.buffer,pcm.byteOffset,pcm.length/4);
    assert.ok(Math.abs(samples.length/2/rate-duration)<.025, 'two channels for the full take');
    function rms(time, side, span=.055) {
      const start = Math.round((time-from)*rate), count = Math.round(span*rate);
      let sum = 0;
      for (let i=start;i<start+count;i++) sum+=samples[2*i+side]**2;
      return Math.sqrt(sum/count);
    }
    const voice = rms(.20,0);
    assert.ok(voice>.04 && voice<.07, 'dialogue keeps its recorded level');
    assert.ok(Math.abs(voice-rms(.20,1))<.002, 'dialogue is centred');
    for (const [time,side] of [[.47,0],[.72,1]]) {
      assert.ok(Math.abs(voice-rms(time,side))<.01, 'the stem keeps its relative level');
      assert.ok(rms(time,1-side)<.002, 'the opposite side stays quiet');
    }
    if (from) {
      assert.ok(rms(from,0,.005)<.005, 'smooth entrance into the recording');
      assert.ok(rms(from+duration-.005,1,.005)<.005, 'smooth exit before the cut');
    }
  }
});
