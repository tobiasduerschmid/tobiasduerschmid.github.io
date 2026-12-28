import { mkdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { argsOf, catalogue, recording, root } from './job.mjs';
import { withStage } from './studio.mjs';

const args = argsOf(process.argv.slice(2));
if (args.help) {
  console.log(`node scripts/stargazer-render/record.mjs [--list] [--film ID] [--project PATH]
  [--cache PATH] (--output FILE.png|FILE.mp4|FILE.mov | --photos | --all-shots --output DIRECTORY)
  [--from SECONDS] [--duration SECONDS] [--width 3840] [--samples 4] [--fps 24] [--shutter DEGREES|cinema]
  [--resume] [--reduce-flicker] [--no-rays] [--mix AUDIO_FILE] [--overrides SCULPTS]
  Use --shutter cinema with --film last-light --fps 60 for shot-specific motion sampling.`);
  process.exit(0);
}
const films = await catalogue(args.project ?? root);
if (args.list) {
  for (const [id,film] of Object.entries(films)) console.log(id,film.title,'·',film.scenes.length,'scenes ·',film.length.toFixed(2)+' s');
  process.exit(0);
}

const job = recording(args,films);
const film = films[job.id];
console.log(film.title,job.mode,job.width+'×'+job.height,job.samples,'samples per pixel');
if (job.output) await mkdir(job.mode === 'shots' ? job.output : dirname(job.output),{recursive:true});

if (job.mode === 'png' || job.mode === 'shots') {
  const shots = job.mode === 'shots' ? film.scenes.map((scene,i) => ({
    time:scene.held ?? scene.at,
    file:join(job.output,String(i+1).padStart(2,'0')+'-'+(scene.name ?? scene.title.replace(/[^a-z0-9]+/gi,'-').toLowerCase())+'.png'),
  })) : [{time:job.from,file:job.output}];
  await withStage(job, async (page,check) => {
    for (const { time,file } of shots) {
      const start = Date.now();
      const { data,...report } = await page.evaluate(t => stage.still(t),time);
      check();
      if (!data) throw Error('Empty image at '+time);
      await writeFile(file,Buffer.from(data,'base64'),{ flag:'wx' });
      console.log(time.toFixed(3),file,JSON.stringify(report),(Date.now()-start)+' ms');
    }
  });
} else if (job.mode === 'photos') {
  await withStage(job,page => page.evaluate(() => stage.prints()));
} else {
  const { movie } = await import('./movie.mjs');
  await movie(job,film);
}
