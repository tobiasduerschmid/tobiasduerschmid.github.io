// Decode a whole recording once, checking its media clock against the film.
// Optional report includes the measurements for every frame, including cuts.
import { execFile, spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { parseArgs, promisify } from 'node:util';
import { catalogue } from './job.mjs';
import { captions } from './soundtrack.mjs';
import { motion, bytes, width, height, review } from './motion.mjs';
import { cutTimes } from './shutter.mjs';

const string = {type:'string'};
const { values:args } = parseArgs({options:{ input:string,report:string,project:string,film:string,
  from:string,duration:string,fps:string,width:string, stereo:{type:'boolean'}, help:{type:'boolean'} }});
if (args.help || !args.input) {
  console.log(`node scripts/stargazer-render/inspect.mjs --input MOVIE [--report NEW_FILE.json]
  [--film ID] [--project PATH] [--from SECONDS] [--duration SECONDS] [--width 3840] [--fps 24]
  [--stereo] Require two audio channels when checking a stereo master.`);
  process.exit(args.help ? 0 : 1);
}
const id=args.film ?? 'last-light', films=await catalogue(args.project);
if (!Object.hasOwn(films,id)) throw Error('Unknown clip '+id);
const film=films[id], from=Number(args.from ?? 0), fps=Number(args.fps ?? 24);
const duration=Math.min(Number(args.duration ?? film.length),film.length-from);
const expected=Math.max(1,Math.ceil(duration*fps-1e-8)), wide=Number(args.width ?? 3840);
if (!(duration>0 && from>=0 && wide>0 && Number.isInteger(fps) && fps>0)) throw Error('Invalid film interval or size');
const text=captions(film,{ from,duration });
const ffmpeg=process.env.FFMPEG ?? 'ffmpeg';
const input=['-hide_banner','-nostdin','-nostats','-xerror','-threads','4','-i',args.input];
// Probe the source layout before downmixing. When both showinfo filters
// write to stderr together, audio checksums can split a video timestamp
// across two lines and make the rest of a good recording look one frame late.
const { stderr:layout }=await promisify(execFile)(ffmpeg,[
  ...input,'-map','0:a:0','-af','ashowinfo','-frames:a','1','-f','null','-',
]);
const count=layout.match(/\bchannels:(\d+)/);
const channels=count && Number(count[1]);
const child=spawn(ffmpeg,[
  ...input,
  '-map','0:v:0','-vf',`showinfo=checksum=0,scale=${width}:${height}:flags=area,format=rgb24`,
  '-fps_mode','passthrough','-f','rawvideo','pipe:1',
  '-map','0:a:0','-ac','1','-ar','48000','-f','s16le','pipe:3',
  ...text ? ['-map','0:s:0','-f','srt','pipe:4'] : [],
],{stdio:['ignore','pipe','pipe','pipe','pipe']});

const issues=[], {push,frames}=motion();
let timeBase, pictures=0, audioBytes=0, srt='', rest=Buffer.alloc(0);
const log=[];
createInterface({input:child.stderr}).on('line',line=>{
  const base=line.match(/config in time_base: (\d+)\/(\d+)/);
  if (base) timeBase=base[1]/base[2];
  const stamp=line.match(/\bn:\s*(\d+) pts:\s*(-?\d+) .*\bs:(\d+)x(\d+)/);
  if (stamp) {
    const [,index,pts,w,h]=stamp.map(Number);
    if (issues.length<12 && (index!==pictures || !(Math.abs(pictures-pts*timeBase*fps)<.01))) {
      issues.push('Unexpected video timestamp at frame '+pictures);
    }
    if (issues.length<12 && (w!==wide || h!==wide*9/16)) issues.push('Unexpected image size at frame '+pictures);
    pictures++;
  } else if (!line.includes('showinfo')) {
    log.push(line);
    if (log.length>12) log.shift();
  }
});
child.stdio[3].on('data',chunk=>{ audioBytes+=chunk.length; });
child.stdio[4].setEncoding('utf8').on('data',chunk=>{ srt+=chunk; });
child.stdout.on('data',chunk=>{
  const both = rest.length ? Buffer.concat([rest,chunk]) : chunk;
  let offset=0;
  while (both.length-offset>=bytes) {
    push(both.subarray(offset,offset+bytes));
    offset+=bytes;
  }
  rest=both.subarray(offset);
});
const status=await new Promise((done,fail)=>{
  child.on('error',fail);
  child.on('close',done);
});
if (status!==0) throw Error('Recording could not be decoded. '+log.join('\n'));
if (rest.length || pictures!==expected || frames.length!==expected) issues.push('Expected '+expected+' frames and got '+pictures);
const seconds=audioBytes/96000;
if (args.stereo && channels!==2) issues.push('Expected stereo audio and got '+(channels ?? 'unknown')+' channels');
if (Math.abs(seconds-duration)>.05) issues.push('Audio length differs by '+(seconds-duration).toFixed(3)+' s');
const normal=source=>source.trim().replace(/\s+/g,' ');
if (normal(srt)!==normal(text)) issues.push('Caption times or text differ from this edit');
const cuts=cutTimes(film).map(t=>Math.ceil((t-from)*fps-1e-8));
const findings=review(frames,{from,fps,cuts});
const summary={film:id,from,duration,fps,width:wide,pictures,audio:seconds,channels,captions:srt.match(/ --> /g)?.length ?? 0,issues};
if (args.report) await writeFile(args.report,JSON.stringify({summary,cuts,findings,frames}),{flag:'wx'});
console.log(summary);
console.log(findings.length,'moments for visual review');
for (const note of findings.slice(0,16)) console.log(note.time.toFixed(3),note.reason);
if (issues.length) process.exitCode=1;
