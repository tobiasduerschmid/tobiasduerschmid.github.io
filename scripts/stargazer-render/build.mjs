// Build The Other Astronomers' offline cache from the checked-in control
// meshes. All generated files, including the editable .blend files, stay in
// a fresh directory selected by the artist. Never overwrite an earlier sculpt.
import { parseArgs } from 'node:util';
import { spawn } from 'node:child_process';
import { mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { root } from './job.mjs';
import { sampleGrid } from './sampling.mjs';

const string = { type:'string' };
const { values } = parseArgs({ options:{
  cache:string, blender:string, samples:string, rays:string, threads:string,
  'texture-size':string, help:{type:'boolean'},
} });
if (values.help) {
  console.log(`node scripts/stargazer-render/build.mjs --cache NEW_DIRECTORY
  [--blender EXECUTABLE] [--threads 3] [--rays 64] [--texture-size 4096] [--samples 9]`);
  process.exit(0);
}
if (!values.cache) throw Error('Choose a new directory with --cache.');
const directory = resolve(values.cache);
const tools = join(root,'scripts','voidbound-other-astronomers');
const mac = '/Applications/Blender.app/Contents/MacOS/Blender';
const blender = values.blender ?? process.env.BLENDER ?? (existsSync(mac) ? mac : 'blender');
const threads = Number(values.threads ?? 3), rays = Number(values.rays ?? 64);
const size = Number(values['texture-size'] ?? 4096), samples = Number(values.samples ?? 9);
sampleGrid(samples);
if (!Number.isInteger(threads) || threads<1 || threads>1024) throw Error('Choose a positive Blender thread count up to 1024.');
if (!Number.isSafeInteger(rays) || rays<1) throw Error('Choose a positive integer number of rays.');
if (![512,1024,2048,4096,8192].includes(size)) throw Error('Use a power of two from 512 to 8192 for --texture-size.');

function run(command,...args) {
  return new Promise((done,fail) => {
    const child = spawn(command,args,{stdio:'inherit'});
    child.on('error',fail);
    child.on('close',(code,signal) => {
      if (code===0) done();
      else fail(Error(command+' stopped with '+(signal ?? 'exit code '+code)));
    });
  });
}
const generate = (name,...args) => run(blender,'-b','-t',String(threads),'--factory-startup','--python-exit-code','1',
  '-P',join(tools,name+'.py'),'--',directory,...args);

await mkdir(directory,{recursive:true});
if ((await readdir(directory)).length) throw Error('The build directory must be empty. Keep existing edits in '+directory);
console.log('Building the Blender models, textures and archive prints in',directory);
await run(process.execPath,join(tools,'control-meshes.mjs'),directory);
await generate('build_masters','--rays',String(rays));
await generate('textures','--side',String(size));
await generate('web_surface');
await run(process.execPath,join(root,'scripts','stargazer-render','record.mjs'),
  '--cache',directory,'--photos','--samples',String(samples));
console.log('Offline cache ready in',directory);
