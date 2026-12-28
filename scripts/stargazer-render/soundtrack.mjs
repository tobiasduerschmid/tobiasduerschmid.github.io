// Use the same local recordings, relative levels, caption boundaries and
// character names as the game's film player. No live audio clock is involved.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { calledName } from '../../js/voidbound/film-in-words.mjs';

const stamp = ms => new Date(ms).toISOString().slice(11,23).replace('.',',');

export function captions(film,{from,duration}) {
  const cues = [];
  for (const {at,until,speaker,words} of film.englishCaptions ?? film.lines) {
    const start = Math.round(1000*Math.max(0,at-from));
    const end = Math.round(1000*Math.min(duration,until-from));
    if (end<=start) continue;
    const name = speaker ? calledName(speaker)+': ' : '';
    cues.push([cues.length+1, stamp(start)+' --> '+stamp(end), name+words, ''].join('\n'));
  }
  return cues.join('\n');
}

// Evaluate the film's gain automation at 100 Hz, interpolating every audio
// sample. Replaying earlier cues keeps a partial take inside the same fade.
export function levels(control,from,duration,rate=48000) {
  const first = Math.round(rate*from);
  const data = new Float32Array(Math.ceil(rate*duration));
  let target, start = 0, initial = 0, span = 0;
  function read(i) {
    return span && i<start+span ? initial+(target-initial)*(i-start)/span : target;
  }
  const step = Math.max(1,Math.round(rate/100));
  for (let i=0;i<first+data.length;i+=step) {
    const [value,seconds] = control(i/rate);
    if (value!==target) {
      initial = read(i) ?? value;
      start = i;
      span = seconds*rate;
      target = value;
    }
    for (let s=Math.max(i,first);s<Math.min(i+step,first+data.length);s++) data[s-first]=read(s);
  }
  return data;
}

/** FFmpeg input zero is the assembled picture. The following tracks are
 * local audio and a selectable, time-aligned English subtitle stream. */
export async function soundtrack(film,job,dir) {
  const { mix,from,duration } = job;
  const inputs = [], mappings = ['-map','0:v:0','-c:v','copy'], files = [];
  async function temporary(name, data) {
    const file = join(dir,name);
    await writeFile(file,data);
    files.push(file);
    return file;
  }
  let count = 0;
  function input(file,options=[]) {
    inputs.push(...options,'-i',file);
    return ++count;
  }
  const seek = from ? ['-ss',String(from)] : [];
  input(mix ?? fileURLToPath(film.sound),seek);
  const stems = !mix && (film.music || film.effects);
  if (stems) {
    const graph = [], tracks = ['[1:a]'];
    for (const key of ['music','effects']) {
      if (!film[key]) continue;
      const source = input(fileURLToPath(film[key]),seek);
      const gain = film[key+'Level'] ?? 1;
      if (typeof gain==='function') {
        const file = await temporary(key+'.f32',levels(gain,from,duration));
        const side = input(file,['-f','f32le','-ar','48000','-ac','1']);
        graph.push('['+side+':a]pan=stereo|c0=c0|c1=c0[envelope]');
        graph.push('['+source+':a]aresample=48000,aformat=channel_layouts=stereo[song]');
        graph.push('[song][envelope]amultiply['+key+']');
      } else {
        graph.push('['+source+':a]volume='+gain+'['+key+']');
      }
      tracks.push('['+key+']');
    }
    graph.push(tracks.join('')+'amix=inputs='+tracks.length+':normalize=0:duration=longest,alimiter=level=0:latency=1:limit=0.968[mix]');
    mappings.push('-filter_complex',graph.join(';'),'-map','[mix]');
  } else {
    mappings.push('-map','1:a:0');
  }
  const preserve = !stems && from===0 && duration===film.length && /\.(m4a|mp4)(\?|$)/i.test(mix ?? film.sound);
  mappings.push(...(preserve ? ['-c:a','copy'] : ['-c:a','aac','-b:a','256k']));
  const text = captions(film,job);
  if (text) {
    const file = await temporary('captions.srt',text);
    mappings.push('-map',input(file)+':s:0','-c:s','mov_text','-metadata:s:s:0','language=eng',
      '-metadata:s:s:0','handler_name=English captions','-disposition:s:0','0');
  }
  return { args:[...inputs,...mappings], files };
}
