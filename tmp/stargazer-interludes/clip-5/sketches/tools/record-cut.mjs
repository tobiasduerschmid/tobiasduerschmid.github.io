// Record at 24 fps on the audio clock. Each camera cut starts its own roll. Only
// finished rolls can be reused. The final mux adds the soundtrack once, without edits.
import {projector} from './projector.mjs';
import {timelineOf} from '../js/clip5-script.mjs';
import {readFileSync,mkdirSync,renameSync,writeFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {record} from './camera-roll.mjs';

const [script='working',name='working-cut',w='1280',samples='1',start='1',stop='76']=process.argv.slice(2);
const exe=process.env.FFMPEG??'ffmpeg';
const width=Number(w), master=Number(samples),fps=24;
const get=path=>JSON.parse(readFileSync('sketches'+path,'utf8'));
const setup=get('/assets/clip5/'+script+'.json');
const edit=timelineOf(setup,get(setup.lines));
const shutter=Number(process.env.SHUTTER??0);
if(!(shutter>=0&&shutter<=360))throw RangeError('Invalid shutter angle');
const suffix=shutter?'-'+shutter+'deg':'';
const folder=resolve(process.env.ROLLS??'study/keylight',name+'-'+width+'-'+master+suffix);
const file=n=>String(n).padStart(2,'0')+'.mp4';
const destination=resolve(process.env.PROJECTION??'sketches/pictures',name+'.mp4');
mkdirSync(folder,{recursive:true});
if(edit.problems.length||edit.scenes.length!==76||edit.sound!=='/assets/clip5/film-7.m4a')throw Error('Incomplete cut');
const end=Math.round(edit.length*fps);
const rolls=edit.scenes.map((shot,i)=>({
  id:i+1,first:Math.ceil(shot.from*fps-1e-6),
  last:i+1===edit.scenes.length?end:Math.ceil(edit.scenes[i+1].from*fps-1e-6),
  shot,final:join(folder,file(i+1))
}));
function stamp(time){
  const [hhmmss,ms]=new Date(Math.round(time*1000)).toISOString().slice(11,23).split('.');
  return hhmmss+','+ms;
}
function mux(){
  const captions=join(folder,'english.srt'),list=join(folder,'rolls.ffconcat');
  writeFileSync(captions,edit.lines.map(({at,until,speaker,words},i)=>
    [i+1,stamp(at)+' --> '+stamp(until),speaker+'\n'+words,''].join('\n')).join('\n'));
  writeFileSync(list,'ffconcat version 1.0\n'+rolls.map(r=>
    'file '+file(r.id)+'\nduration '+((r.last-r.first)/fps).toFixed(9)+'\n').join(''));
  const output=join(folder,name+'.mp4');
  execFileSync(exe,['-y','-loglevel','error','-f','concat','-safe','1','-i',list,
    '-i','sketches'+edit.sound,'-i',captions,'-map','0:v:0','-map','1:a:0','-map','2:s:0',
    '-c:v','copy','-c:a','copy','-c:s','mov_text','-metadata:s:s:0','language=eng',
    '-metadata:s:s:0','title=English','-disposition:s:0','0','-metadata','title='+edit.title,
    '-movflags','+faststart','-t',String(end/fps),output],{stdio:'inherit'});
  renameSync(output,destination);
  console.log('Ready',end,'frames',destination);
}
let lens;
const list=ids=>new Set((ids??'').split(',').map(Number));
const replace=list(process.env.REPLACE),skip=list(process.env.SKIP);
try{
  for(const roll of rolls){
    if(skip.has(roll.id)||roll.id<Number(start)||roll.id>Number(stop)||!replace.has(roll.id)&&existsSync(roll.final))continue;
    // Isolate sets with a fresh graphics context at production boundaries.
    if([7,11,17,19,27,31,35,40,46,63,69].includes(roll.id)){
      await lens?.close();
      lens=undefined;
    }
    console.log('Opening',roll.id,roll.shot.name);
    lens??=await projector({script,first:roll.first/fps,width,master,shutter,quality:width>2000?.988:.955});
    await record(roll,lens,{width,fps});
  }
}finally{await lens?.close();}
if(rolls.every(r=>existsSync(r.final)))mux();
