import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { withFiles } from './local-files.mjs';

export async function withStage(job,work,sink) {
  return withFiles(job, async (origin,address) => {
    // Offline there is no playback deadline. Wait for shader linking before
    // retiring each set. ANGLE can otherwise poll a program after deletion
    // in a long take (observed at the observatory window on Metal).
    const args = ['--mute-audio','--enable-gpu','--disable-gl-extensions=GL_KHR_parallel_shader_compile'];
    if (process.platform === 'darwin') args.push('--use-angle=metal');
    const browser = await chromium.launch({ args });
    try {
      const page = await browser.newPage({ viewport:{ width:job.width,height:job.height },serviceWorkers:'block' });
      const failures = [];
      page.on('pageerror',err => failures.push(err.stack || err.message));
      page.on('console',message => {
        const text = message.text();
        if (message.type() === 'error' || /GL_INVALID_|GL_OUT_OF_MEMORY|context lost/i.test(text)) failures.push(text.slice(0,1600));
      });
      page.on('response',r => { if (r.status() >= 400) failures.push(r.status()+' '+r.url()); });
      await page.goto(origin+'/');
      // The crew names and the counting strip inherit the game's type
      // and gold ink. Wait for both weights before measuring a label.
      if (job.id === 'opening' || job.id === 'dead-air') {
        await page.addStyleTag({ url:origin+'/css/song-video-fonts.css' });
        await page.addStyleTag({ url:origin+'/css/voidbound.css' });
        await page.evaluate(() => Promise.all([500,700].map(weight => document.fonts.load(weight+' 16px Inter'))));
      }
      await page.addStyleTag({ url:origin+'/css/voidbound-film.css' });
      if (job.mode === 'photos') {
        const folder = join(job.overrides ?? job.cache,'photos');
        await mkdir(folder,{ recursive:true });
        await page.exposeFunction('savePhotograph',async (key,data) => {
          if (!/^[a-z0-9-]+$/.test(key)) throw Error('Invalid archive name');
          await writeFile(join(folder,key+'.jpg'),Buffer.from(data,'base64'));
          console.log('Printed',key);
        });
      }
      try {
        const { width,height,trace,samples,id,gentle,shutter,fps,from,duration,mode } = job;
        await page.evaluate(async options => {
          const { prepare } = await import('/scripts/stargazer-render/stage.mjs');
          globalThis.stage = await prepare(options);
        },{ width,height,trace,samples,id,gentle,shutter,fps,from,duration,mode });
        const check = () => {
          if (failures.length) throw Error(failures.slice(0,5).join('\n'));
        };
        check();
        const result = await work(page,check,address);
        check();
        await page.evaluate(() => stage.dispose());
        return result;
      } catch (err) {
        if (failures.length) console.error(failures.slice(0,5).join('\n'));
        throw err;
      }
    } finally {
      await browser.close();
    }
  },sink);
}
