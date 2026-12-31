// One contiguous camera take. Only promote a file after every picture has
// made it through the encoder. This also lets a failed take resume independently.
import {renameSync} from 'node:fs';
import {dirname,join,basename} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';

// The view, its cues and both ends of the exposure range identify a take.
// A trim changes the shots on either side. A dissolve also sees the previous
// shot. Keep the original numbered reels for the old working cut.
export function planRolls(edit,{folder,fps=24}) {
  const end=Math.round(edit.length*fps);
  // Compare in the same units as sceneAt. Even a cut just after an exact
  // frame belongs to the next exposure, just as in the live player.
  const firstOnScreen=shot=>{
    const frame=Math.floor(shot.from*fps);
    return frame/fps < shot.from ? frame+1 : frame;
  };
  const rolls=edit.scenes.map((shot,i,shots)=>{
    const first=firstOnScreen(shot),last=shots[i+1]?firstOnScreen(shots[i+1]):end;
    if(last<=first)throw Error('No frames for '+shot.name);
    const id=i+1,stem=String(id).padStart(2,'0');
    const startsWith=shot.dissolve?shots[i-1]:null;
    const key=JSON.stringify([shot,startsWith,edit.fade,edit.sound,fps,first,last]);
    const version=edit.sound==='/assets/clip5/film-7.m4a'
      ? '' : '-'+createHash('sha256').update(key).digest('hex').slice(0,16);
    return {id,first,last,shot,final:join(folder,stem+version+'.mp4')};
  });
  return {end,rolls};
}

export async function record(roll,lens,{width,fps=24}){
  const exe=process.env.FFMPEG??'ffmpeg';
  const codec=width>2000?
    ['-c:v','libx264','-preset','fast','-crf','15','-maxrate','34M','-bufsize','51M']:
    ['-c:v','libx264','-preset','veryfast','-crf',width>=1920?'15':'16','-maxrate',width>=1920?'18M':'10M','-bufsize',width>=1920?'27M':'14M'];
  const {id,first,last,final}=roll;
  const spool=join(dirname(final),'in-progress-'+basename(final));
  const encoder=spawn(exe,['-y','-hide_banner','-loglevel','error','-threads','2',
    '-f','image2pipe','-vcodec','mjpeg','-framerate',String(fps),'-i','pipe:0',
    '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
    ...codec,'-threads','3','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
    '-g','48','-video_track_timescale','24000',spool],{stdio:['pipe','ignore','inherit']});
  const finished=once(encoder,'close');
  const began=Date.now();
  let problem;
  encoder.stdin.on('error',e=>{problem=e;});
  try{
    for(let k=first;k<last;k++){
      const picture=await lens.frame(k/fps);
      if(problem)throw problem;
      if(!encoder.stdin.write(picture))await once(encoder.stdin,'drain');
      if((k-first)%480===479)console.log('Shot',id,k-first+1,'of',last-first);
    }
  }catch(error){
    problem=error;
    throw error;
  }finally{
    encoder.stdin.end();
    const [status]=await finished;
    if(status!==0&&!problem)throw Error('Encoder stopped on '+id+' ('+status+')');
  }
  if(problem)throw problem;
  renameSync(spool,final);
  console.log(id,roll.shot.name,first,'..',last-1,'in',Math.round((Date.now()-began)/100)/10,'s');
}
