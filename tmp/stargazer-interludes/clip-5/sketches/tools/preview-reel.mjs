// Share an excerpt of the first fully recorded shots while the rest are drawing.
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {timelineOf} from '../js/clip5-script.mjs';
const [folder,start,end,output]=process.argv.slice(2);
const source=resolve('study/keylight',folder);
const read=file=>JSON.parse(readFileSync('sketches/assets/clip5/'+file+'.json'));
const edit=timelineOf(read('film-2'),read('draft-4e-board'));
const fps=24,first=i=>Math.ceil((edit.scenes[i-1]?.from??edit.length)*fps-1e-6);
const at=first(+start)/fps,until=first(+end+1)/fps,span=until-at;
const clock=t=>new Date(Math.round(1000*Math.min(span,Math.max(0,t-at)))).toISOString().slice(11,23).replace('.',',');
// Dialogue line holds overlap the following breath. At an extract
// boundary only retain a tail if the recording is actually audible.
const captions=edit.lines.filter(l=>l.at<until-.04&&l.until>at+.04&&(+start!==2||l.at>=at));
const subs=join(source,output+'.srt'),list=join(source,output+'.ffconcat');
writeFileSync(subs,captions.map((line,i)=>[i+1,clock(line.at)+' --> '+clock(line.until),line.speaker,line.words,''].join('\n')).join('\n'));
const files=Array.from({length:+end-start+1},(_,j)=>'file '+String(+start+j).padStart(2,'0')+'.mp4');
writeFileSync(list,['ffconcat version 1.0',...files,''].join('\n'));
// At the cut to Mara the previous word is still trailing off. Start a
// standalone extract in the breath immediately preceding her first syllable.
const leadIn=+start===2?'afade=in:st=0.207:d=0.048':'afade=in:d=0.07';
const file=join(source,output+'.mp4');
execFileSync(process.env.FFMPEG??'ffmpeg',['-loglevel','error','-y','-f','concat','-safe','1','-i',list,
  '-ss',String(at),'-t',String(span),'-i','film/film-7.wav','-i',subs,
  '-map','0:v','-map','1:a','-map','2:s','-c:v','copy','-c:a','aac','-b:a','256k',
  '-af',leadIn+',afade=out:st='+(span-.164)+':d=0.16',
  '-c:s','mov_text','-metadata:s:s:0','language=eng','-disposition:s:0','0',
  '-movflags','+faststart','-t',String(span),file],{stdio:'inherit'});
renameSync(file,'sketches/pictures/'+output+'.mp4');
console.log(output,at,until);
