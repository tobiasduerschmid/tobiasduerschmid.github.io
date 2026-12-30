// Fixed-step recording. No MediaRecorder, wall-clock sampling or adaptive
// playback. Only the encoder runs concurrently with the next frame.
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { link, rename, writeFile, unlink, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { once } from 'node:events';
import { withStage } from './studio.mjs';
import { soundtrack } from './soundtrack.mjs';
import { frameTime } from './shutter.mjs';
import { segments, workFolder, completed, readCheckpoint } from './segments.mjs';

const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const command = promisify(execFile);
const quiet = ['-nostdin','-hide_banner','-loglevel','error'];

function encoder(job,{ start,end },target,bottomUp) {
  const { width,height,fps,keys,mode } = job;
  const cuts = keys.filter(k=>k>start && k<end).map(k=>(k-start)/fps);
  // Raw RGBA frames have no color tags. Specify the frame properties after
  // scale so the H.264 headers and MOV/MP4 container both describe Rec. 709.
  const filter = [
    bottomUp && 'vflip',
    'scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int',
    'setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709',
  ].filter(Boolean).join(',');
  const codec = mode==='mov'
    ? ['-c:v','prores_ks','-profile:v','3','-pix_fmt','yuv422p10le']
    : ['-c:v','libx264','-preset','fast','-crf','14','-pix_fmt','yuv420p','-g',String(fps*2),
      ...(cuts.length ? ['-force_key_frames',cuts.join(',')] : [])];
  const child = spawn(ffmpeg,[...quiet,'-y','-f','rawvideo','-pixel_format','rgba','-video_size',width+'x'+height,
    '-framerate',String(fps),'-i','pipe:0','-an','-vf',filter,...codec,'-threads:v','4',
    '-color_primaries','bt709','-colorspace','bt709','-color_trc','bt709','-video_track_timescale',String(fps*1000),
    '-f','mov',target],{stdio:['pipe','ignore','pipe']});
  let error,log='',next=start;
  child.on('error',err=>{error=err;});
  child.stdin.on('error',err=>{error=err;});
  child.stderr.on('data',chunk=>{ log=(log+chunk.toString()).slice(-2048); });
  const closed = new Promise(resolve => child.once('close',resolve));

  async function receive(req,index) {
    if (index!==next || index>=end) {
      throw Error('Unexpected frame '+index+' at '+next);
    }
    let size = 0;
    for await (const bytes of req) {
      if (error || child.stdin.destroyed) throw error ?? Error('Encoder closed at frame '+index);
      size+=bytes.length;
      if (size>width*height*4) throw Error('Frame too large at '+index);
      if (!child.stdin.write(bytes)) await once(child.stdin,'drain');
    }
    if (size!==width*height*4) throw Error('Expected '+width*height*4+' bytes at '+index+', got '+size);
    next++;
  }

  async function finish(cancelled=false) {
    child.stdin.end();
    const code = await closed;
    if (code!==0 || error) throw Error('FFmpeg could not encode the film. '+(log || error || code));
    if (!cancelled && next!==end) throw Error('Incomplete segment at '+next);
  }
  return { receive,finish };
}

function frameSource(job,{ page,check,address }) {
  // Chromium stores Blob bodies outside the JavaScript heap. Ensure
  // they are retired before the browser's upload pool fills, even
  // when a frame is 32 MiB and the JS heap is otherwise idle.
  const batch = Math.max(1,Math.floor(512*1024**2/(job.width*job.height*4)));
  return async part => {
    for (let start=part.start;start<part.end;start+=batch) {
      const end = Math.min(start+batch,part.end);
      await page.evaluate(async options => {
        const { streamFrames } = await import('/scripts/stargazer-render/frame-stream.mjs');
        await streamFrames(stage,options);
      },{ from:job.from,fps:job.fps,start,end,address });
      check();
      await page.requestGC();
    }
  };
}

async function render(job,parts,dir) {
  let active, drawn=0;
  const began = Date.now();
  await withStage(job, async (page,check,address) => {
    const { bottomUp,trackLight } = await page.evaluate(()=>({
      bottomUp:!!stage.image.getContext('webgl2'), trackLight:!!stage.saveLight,
    }));
    const sendFrames = frameSource(job,{ page,check,address });
    let previous;
    for (const part of parts) {
      const target = join(dir,part.file);
      const ready = job.resume && await readCheckpoint(target);
      if (ready && !!ready.light===trackLight) {
        console.log('Reusing frames',part.start,'to',part.end-1);
        previous = ready;
        continue;
      }
      if (previous?.light) {
        const time = frameTime(job.from,part.start-1,job.fps);
        await page.evaluate(({time,light})=>stage.restoreLight(time,light),{time,light:previous.light});
        check();
        previous = undefined;
      }
      active = encoder(job,part,target+'.part',bottomUp);
      try {
        await sendFrames(part);
      } catch (error) {
        await active.finish(true);
        throw error;
      }
      await active.finish();
      active = undefined;
      const light = trackLight && await page.evaluate(()=>stage.saveLight());
      check();
      await rename(target+'.part',target);
      await completed(target,light);
      drawn+=part.end-part.start;
      console.log(part.end+'/'+job.frames+' frames, '+((Date.now()-began)/1000/drawn).toFixed(3)+' s per frame');
    }
  },(req,index)=>active.receive(req,index));
}

async function assemble(job,film,dir,parts,sound) {
  const list = join(dir,'parts.txt');
  const movie = join(dir,'complete.'+job.mode);
  await writeFile(list,parts.map(({file})=>'file '+file+'\n').join(''));
  await command(ffmpeg,[...quiet,'-y','-f','concat','-safe','1','-i',list,...sound.args,
    '-metadata','title='+film.title,'-movflags','+faststart','-t',String(job.duration),movie]);
  // Publish atomically without replacing an existing film. If a render is
  // interrupted or the mux fails all completed segments remain resumable.
  await link(movie,job.output);
  await unlink(movie);
  for (const part of parts) {
    await unlink(join(dir,part.file));
    await unlink(join(dir,part.file+'.sha256'));
  }
  for (const file of [join(dir,'source'),list,...sound.files]) await unlink(file);
  await rmdir(dir).catch(e=>{ if (e.code!=='ENOTEMPTY') throw e; });
}

export async function movie(job,film) {
  await command(ffmpeg,['-version']);
  const dir = await workFolder(job), parts = segments(job);
  const sound = await soundtrack(film,job,dir);
  await render(job,parts,dir);
  await assemble(job,film,dir,parts,sound);
  console.log('Saved',job.output);
}
