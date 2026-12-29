// Each finished segment begins with a key frame and an integral second on
// the edit clock. A partial segment is never accepted as a checkpoint.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, writeFile, mkdir, readdir, stat } from 'node:fs/promises';
import { join, dirname, basename, relative } from 'node:path';
import { root } from './job.mjs';

export function segments({ frames, fps }) {
  const length = 6*fps;
  const parts = [];
  for (let start=0;start<frames;start+=length) {
    parts.push({ start,end:Math.min(frames,start+length),file:String(start).padStart(8,'0')+'.mov' });
  }
  return parts;
}

async function digest(path,hash) {
  for await (const bytes of createReadStream(path)) hash.update(bytes);
}

async function sourceFiles(hash,base,folder,extension='') {
  const files = await readdir(join(base,folder),{recursive:true,withFileTypes:true});
  const paths = files.filter(f=>f.isFile() && !f.name.startsWith('.') && f.name.endsWith(extension))
    .map(f=>join(f.parentPath,f.name)).sort();
  for (const path of paths) {
    hash.update(relative(base,path)+'\0');
    await digest(path,hash);
  }
}

// Detect a different edit, animation code, master model, texture or print.
// Sound is laid back from the start on every mux so a revised mix is safe.
export async function signature(job,renderer=root) {
  const { resume,output,mix,...settings } = job;
  const hash = createHash('sha256').update(JSON.stringify(settings));
  await sourceFiles(hash,renderer,'scripts/stargazer-render','.mjs');
  // Alternate edits can borrow the recorder's JS when the project is
  // missing a module. Portraits use shared face and interview code.
  for (const base of new Set([renderer,job.project])) {
    await sourceFiles(hash,base,'js/voidbound');
    await sourceFiles(hash,base,'js/vendor/three');
    await sourceFiles(hash,base,'js/face-engine');
    await sourceFiles(hash,base,'js/stakeholder-interview','.mjs');
    await digest(join(base,'css/voidbound-film.css'),hash);
  }
  await sourceFiles(hash,job.project,'fonts/voidbound');
  await sourceFiles(hash,job.project,'assets/voidbound');
  if (job.id==='last-light') {
    for (const folder of ['models','photos','textures']) await sourceFiles(hash,job.cache,folder);
    if (job.overrides) {
      await sourceFiles(hash,job.overrides,'models');
      if (await stat(join(job.overrides,'photos')).catch(()=>false)) await sourceFiles(hash,job.overrides,'photos');
    }
  }
  return hash.digest('hex');
}

const checksum = async (file,light) => {
  const hash = createHash('sha256');
  if (light) hash.update(light+'\n');
  await digest(file,hash);
  return hash.digest('hex');
};

/** The optional second line holds the limiter's brightness map in base64.
 * Check it with the frames so an interrupted write cannot reset the light. */
export async function readCheckpoint(file) {
  try {
    const [recorded,light,extra] = (await readFile(file+'.sha256','utf8')).split('\n');
    if (extra===undefined && recorded===await checksum(file,light)) return { light };
  } catch (error) {
    if (error.code!=='ENOENT') throw error;
  }
}

export async function completed(file,light) {
  if (!(await stat(file)).size) throw Error('Empty movie segment '+file);
  const sum = await checksum(file,light);
  await writeFile(file+'.sha256',light ? sum+'\n'+light : sum);
}

export async function workFolder(job) {
  const dir = join(dirname(job.output),'.'+basename(job.output)+'.segments');
  const manifest = join(dir,'source');
  const id = await signature(job);
  try {
    await mkdir(dir);
    await writeFile(manifest,id,{ flag:'wx' });
  } catch (err) {
    if (err.code!=='EEXIST') throw err;
    if (!job.resume) throw Error('A recording was started here. Use --resume or choose a new output.');
    if (await readFile(manifest,'utf8')!==id) throw Error('The sources or settings changed. Choose a new output.');
  }
  return dir;
}
