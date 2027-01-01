// Portable acting controls. Seconds, degrees and metres. A performance is a
// pure function of film time, including a reverse scrub or shutter subframe.
// It has no dependency on a camera, renderer, language or particular scene.
import {scanner} from './scan.mjs';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export function ease(a,b,t){
  const u=clamp((t-a)/(b-a));
  return u*u*(3-2*u);
}
export const hold=(a,b,c,d,t)=>ease(a,b,t)*ease(d,c,t);

export function readPose(take,time){
  const frame=Math.max(0,(time-take.start)*take.fps),p={};
  for(const [name,values] of Object.entries(take.channels)){
    const i=Math.min(values.length-1,Math.floor(frame));
    const a=values[i],b=values[i+1]??a;
    const u=clamp(frame-i);
    if(take.onset==null||!name.startsWith('voice')){
      p[name]=a+u*(b-a);
    }else{
      // Apply one basis-independent Hermite kernel. Independent clamping
      // of a single coefficient would distort an otherwise rigid tooth row.
      const m=.5*(b-(values[i-1]??a)),n=.5*((values[i+2]??b)-a);
      p[name]=a+u*(m+u*(3*(b-a)-2*m-n+u*(2*(a-b)+m+n)));
    }
  }
  return p;
}

export function speech(takes,t){
  let best,weight=0;
  for(const line of takes){
    if(t<line.start||t>line.until)continue;
    const strength=hold(line.start,line.onset,line.end,line.until,t);
    if(strength>weight){weight=strength;best=line;}
  }
  return best?readPose(best,t):{};
}

// Lids fall fast, rest shut for a moment and rise slowly: quick at first, then
// ever slower into their place (Trutoiu et al. 2011, measured at 300 pictures a
// second; the kind rated most natural lasts .3 s and closes fully).
// An event is a second, [second, depth, width], or the lids of the game's own
// planner: {at, closing, shut, opening, depth}, down at `at`.
const lids={closing:.083,shut:.032,opening:.19};
export function blinkAt(t,blinks){
  let shut=0;
  for(const event of blinks){
    const row=Array.isArray(event)?event:[event],wide=row[2]??1;
    const {at,depth=1,closing,shut:rests,opening}=event.at===undefined
      ?{at:row[0],depth:row[1],closing:lids.closing*wide,shut:lids.shut*wide,opening:lids.opening*wide}:event;
    const age=t-at;
    if(age<=-closing||age>=rests+opening)continue;
    const up=Math.max(0,(age-rests)/opening);
    shut=Math.max(shut,depth*ease(-closing,0,Math.min(0,age))*(1-ease(0,1,up+.6*up*(1-up))));
  }
  return shut;
}

// A unit may be addressed bilaterally ('lift') or on a single side
// ('liftL'). Positive bias starts the expression on the actor's left.
const paired=['lift','sink','knit','worry','question','resolve','breathe','cheek'];
function apply(p,units,gain,bias=0){
  for(const [name,value] of Object.entries(units)){
    const delta=value*gain;
    if(paired.includes(name)){
      p[name+'L']=(p[name+'L']??0)+delta*(1+bias);
      p[name+'R']=(p[name+'R']??0)+delta*(1-bias);
    }else p[name]=(p[name]??0)+delta;
  }
}

function crease(p,side){
  const get=key=>p[key+side]??0;
  const accent=(key,value)=>{p[key+side]=clamp(get(key)+value);};
  accent('folds',.59*get('lift')+.27*get('cheek')+.1*get('sink'));
  accent('crow',.55*get('cheek')+.12*get('lift')+.46*p.squint);
  accent('forehead',.39*get('worry')+.51*get('question'));
  accent('furrow',.61*get('knit')+.14*get('worry'));
}

export function restPose(fields={}){
  return {yaw:0,nod:0,lean:0,body:0,breath:0,eyeYaw:0,eyeNod:0,blink:0,
    wide:0,squint:0,...fields};
}

export function performance({takes=[],beats=[],blinks=[],blinkTrack=true,baseline={},bias=0,expression}={}){
  // Asymmetric onset and recovery. Dialogue and reactions are separate so
  // an emotion survives the end of a syllable, a cut, or a listener's silence.
  return time=>{
    const pose=restPose(speech(takes,time));
    apply(pose,baseline,1,bias);
    for(const [a,b,c,d,units,side=bias] of beats){
      if(time>a&&time<d)apply(pose,units,hold(a,b,c,d,time),side);
    }
    // Resolve emotional emphasis against articulation before deriving
    // the skin folds. Camera direction and eyelid coverage stay separate.
    expression?.(pose,time);
    pose.blink=clamp(Math.max(blinkAt(time,blinks),pose.blink,blinkTrack?(pose.solvedBlink??0):0));
    for(const side of ['L','R']){
      for(const control of paired)pose[control+side]=clamp(pose[control+side]??0);
      crease(pose,side);
    }
    return pose;
  };
}

// Small leaps of the eyes around one point, for a face without a partner.
const scans=new Map();
export function fixation(age,seed,extent=1){
  if(!scans.has(seed))scans.set(seed,scanner({seed}));
  const {x,y}=scans.get(seed)(age);
  return [x*extent,y*extent];
}

export function followLids(pose){
  const open=1-clamp(pose.blink??0);
  // Downward fixation lowers the top margin around the cornea. The lower
  // lid follows a shorter path. At complete closure only the seal is active.
  const slope=clamp((pose.eyeNod??0)/21,-.7,.8);
  pose.lidFollow=slope*open;
  // The lead edge of the upper lid shifts with the rotating globe.
  // Use each eye's own horizontal rotation, including convergence.
  const across=pose.eyeYaw??0,vergence=pose.convergence??1.32;
  const slide=degrees=>open*ease(0,17,degrees);
  pose.lidNasalR=slide(across+vergence);
  pose.lidTemporalR=slide(-across-vergence);
  pose.lidNasalL=slide(vergence-across);
  pose.lidTemporalL=slide(across-vergence);
  pose.wide=clamp(pose.wide??0,-.45,.83)*open;
  pose.squint=clamp(pose.squint??0,0,.79)*open;
  return pose;
}
