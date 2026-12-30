// Portable acting controls. Seconds, degrees and metres. A performance is a
// pure function of film time, including a reverse scrub or shutter subframe.
// It has no dependency on a camera, renderer, language or particular scene.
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

export function blinkAt(t,blinks){
  let shut=0;
  for(const event of blinks){
    const [time,depth=1,width=1]=Array.isArray(event)?event:[event];
    const age=(t-time)/width;
    if(age>-.092&&age<.173)shut=Math.max(shut,depth*hold(-.092,-.006,.022,.173,age));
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

// Deterministic irregular holds, with a short saccade between them. There is
// no accumulated noise, feedback integrator, or frame-dependent random jitter.
function noise(i){
  const a=Math.imul(i^0x2a36a3,0x45d9f3b);
  const b=Math.imul(a^(a>>>16),0x45d9f3b);
  return ((b^(b>>>16))>>>0)/4294967296-.5;
}
export function fixation(age,seed,extent=1){
  // Select the nearest time slot. Each event (including the end of the
  // saccade) lies inside that slot, leaving the same settled value on
  // either side of the boundary whichever direction time is sampled.
  const next=Math.round(age/.56);
  const id=seed*2347;
  function event(k){return (k+.54*noise(k+id))*.56;}
  const u=ease(-.022,.035,age-event(next));
  const axis=offset=>{
    const n=id+offset+next*3;
    return noise(n-3)*(1-u)+noise(n)*u;
  };
  return [axis(115)*1.62*extent,axis(717)*1.08*extent];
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
