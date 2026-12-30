// Use the same local recordings, relative levels, caption boundaries and
// character names as the game's film player. No live audio clock is involved.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { calledName } from '../../js/voidbound/film-in-words.mjs';

const stamp = (ms, point) => new Date(ms).toISOString().slice(11,23).replace('.',point);
const sampleRate = 48000;

// MP4 text uses the unpositioned SRT cues. A companion WebVTT also lets
// players move lines away from the drawings at the bottom of the frame.
export function captions(film,{from,duration},format='srt') {
  const web = format === 'vtt', point = web ? '.' : ',';
  const cues = [];
  for (const {at,until,speaker,words,above} of film.englishCaptions ?? film.lines) {
    const start = Math.round(1000*Math.max(0,at-from));
    const end = Math.round(1000*Math.min(duration,until-from));
    if (end<=start) continue;
    const name = speaker ? calledName(speaker)+': ' : '';
    const timing = stamp(start,point)+' --> '+stamp(end,point)+(web && above ? ' line:6%' : '');
    const text = web ? (name+words).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;') : name+words;
    cues.push([cues.length+1, timing, text, ''].join('\n'));
  }
  return (web ? 'WEBVTT\n\n' : '')+cues.join('\n');
}

// Evaluate the film's gain automation at 100 Hz, interpolating every audio
// sample. Replaying earlier cues keeps a partial take inside the same fade.
export function levels(control,from,duration,rate=sampleRate) {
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

// Decode through an edit before trimming. Seeking the compressed inputs
// separately can lose the first MP3 packet and shift the score against
// the dialogue. The automation track already starts at the edit.
function recordedAudio({from,duration}) {
  const start = Math.round(sampleRate*from);
  return 'aresample='+sampleRate+',atrim=start_sample='+start+
    ':end_sample='+(start+Math.ceil(duration*sampleRate))+',asetpts=N/SR/TB';
}

// Only soften edges created by cutting through a recording. Leave a full
// film's opening and closing beats as its sound editor placed them.
function cutEdges({from,duration},length) {
  const samples = Math.round(duration*sampleRate);
  const edge = seconds => Math.min(Math.floor(samples/2),Math.round(sampleRate*seconds));
  const fades = [];
  if (from>0 && edge(.045)) fades.push('afade=t=in:ns='+edge(.045)+':curve=hsin');
  if (from+duration<length-1e-8 && edge(.1)) {
    const end = samples-Math.min(Math.floor(samples/8),Math.round(.002*sampleRate));
    fades.push('afade=t=out:ss='+(end-edge(.1))+':ns='+edge(.1)+':curve=hsin');
  }
  return fades;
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
  input(mix ?? fileURLToPath(film.sound));
  const recording = recordedAudio(job), edges = cutEdges(job,film.length);
  const stems = !mix && (film.music || film.effects);
  if (stems) {
    // Match Web Audio. A mono voice goes equally to both speakers at its
    // original level. Keep existing L/R signals in their respective channels.
    // Letting amix infer its layout from the first input folds the film to mono.
    const stereo = recording+',pan=stereo|FL=FL+FC|FR=FR+FC';
    const graph = ['[1:a]'+stereo+'[speech]'], tracks = ['[speech]'];
    for (const key of ['music','effects']) {
      if (!film[key]) continue;
      const source = input(fileURLToPath(film[key]));
      const track = '['+source+':a]'+stereo;
      const gain = film[key+'Level'] ?? 1;
      if (typeof gain==='function') {
        const file = await temporary(key+'.f32',levels(gain,from,duration));
        const side = input(file,['-f','f32le','-ar',String(sampleRate),'-ac','1']);
        graph.push('['+side+':a]pan=stereo|c0=c0|c1=c0['+key+'Gain]');
        graph.push(track+'['+key+'Audio]');
        graph.push('['+key+'Audio]['+key+'Gain]amultiply['+key+']');
      } else {
        graph.push(track+',volume='+gain+'['+key+']');
      }
      tracks.push('['+key+']');
    }
    const filters = ['amix=inputs='+tracks.length+':normalize=0:duration=longest',
      'alimiter=level=0:latency=1:limit=0.85',...edges];
    graph.push(tracks.join('')+filters.join(',')+'[mix]');
    mappings.push('-filter_complex',graph.join(';'),'-map','[mix]');
  } else {
    mappings.push('-map','1:a:0');
    if (from || duration<film.length) mappings.push('-af',[recording,...edges].join(','));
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
