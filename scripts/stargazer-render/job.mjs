import { parseArgs } from 'node:util';
import { existsSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sampleGrid } from './sampling.mjs';
import { cutTimes } from './shutter.mjs';

export const root = resolve(fileURLToPath(new URL('../../',import.meta.url)));
const string = { type:'string' }, flag = { type:'boolean' };
export const options = {
  film:string, output:string, cache:string, from:string, duration:string, width:string,
  samples:string, fps:string, shutter:string, mix:string, project:string, overrides:string, resume:flag, list:flag, photos:flag,
  'all-shots':flag, 'reduce-flicker':flag, 'no-rays':flag, help:flag,
};
export const argsOf = args => parseArgs({ args, options }).values;

export async function catalogue(project = root) {
  const module = name => import(pathToFileURL(resolve(project,'js/voidbound',name+'.mjs')));
  const { storyFilms, passageFilm } = await module('story-films');
  const { passageFilms } = await module('passage-films');
  return { ...storyFilms, ...Object.fromEntries(Object.keys(passageFilms).map(id => [id,passageFilm(id)])) };
}

export function recording(args, library) {
  const id = args.film ?? 'last-light', film = library[id];
  if (!Object.hasOwn(library,id)) throw Error('Unknown clip. Use --list for the film identifiers.');
  if (!args.output && !args.photos) throw Error('Supply --output or use --photos for the archive prints.');
  const from = Number(args.from ?? 0), width = Number(args.width ?? 3840), height = width*9/16;
  const fps = Number(args.fps ?? 24), samples = Number(args.samples ?? 4);
  sampleGrid(samples);
  const cinema = args.shutter === 'cinema';
  if (cinema && (id !== 'last-light' || fps !== 60)) {
    throw Error('The cinema shutter follows The Other Astronomers at 60 frames per second.');
  }
  const shutter = cinema ? 'cinema' : Number(args.shutter ?? 0);
  if (!cinema && !(shutter>=0 && shutter<=360) || shutter && (samples===1 || args.photos)) {
    throw Error('Use a shutter angle from 0 to 360 degrees. Motion needs multiple samples and a film frame.');
  }
  const duration = Math.min(Number(args.duration ?? film.length),film.length-from);
  if (!(from >= 0 && duration > 0) || !Number.isFinite(Number(args.duration ?? duration))) throw Error('Select an interval within the film.');
  if (!(width >= 320 && width <= 7680 && width%32 === 0)) throw Error('Width must be a multiple of 32 from 320 to 7680.');
  if (!Number.isInteger(fps) || fps < 1 || fps > 120) throw Error('Choose an integer rate between 1 and 120 frames per second.');
  const output = args.output && resolve(args.output);
  const cache = args.cache && resolve(args.cache);
  const overrides = args.overrides && resolve(args.overrides);
  const project = resolve(args.project ?? root);
  const mode = args.photos ? 'photos' : args['all-shots'] ? 'shots' : extname(output).slice(1).toLowerCase();
  if (!args.photos && !args['all-shots'] && !['png','mp4','mov'].includes(mode)) throw Error('Use .png for a frame, .mov or .mp4 for a movie, or --all-shots for a directory.');
  if (args.photos && (id !== 'last-light' || args['all-shots'])) throw Error('Archival prints belong to The Other Astronomers.');
  if (args.photos && (output || args.from || args.duration)) throw Error('--photos uses the cache directory and its own times.');
  if (mode === 'png' && args.duration) throw Error('A single PNG uses --from only.');
  if (mode === 'shots' && (args.from || args.duration)) throw Error('--all-shots uses the whole timeline.');
  if (output && existsSync(output) && mode !== 'shots') throw Error('An output file already exists at '+output);
  if (id === 'last-light' && !cache) throw Error('Choose the Blender build with --cache.');
  if (overrides && (id!=='last-light' || overrides===cache)) throw Error('Use a separate --overrides folder with the Clip 4 masters.');
  if (overrides && !existsSync(resolve(overrides,'models'))) throw Error('No edited Blender models in '+overrides);
  if (!['mov','mp4'].includes(mode) && (args.mix || args.resume || (args.fps && !shutter))) {
    throw Error('Only movies use --mix or --resume. Still frames use --fps only with --shutter.');
  }
  const mix = args.mix && resolve(args.mix);
  if (mix && !existsSync(mix)) throw Error('Missing audio mix at '+mix);
  const frames = Math.max(1,Math.ceil(duration*fps-1e-8));
  const cuts = cutTimes(film);
  return {
    id, mode, from, duration, width, height, fps, samples, shutter, frames, cache, overrides, project, output, mix,
    resume:!!args.resume, gentle:!!args['reduce-flicker'], trace:!args['no-rays'],
    keys:cuts.map(time => Math.ceil((time-from)*fps-1e-8)).filter(i => i>0 && i<frames),
  };
}
