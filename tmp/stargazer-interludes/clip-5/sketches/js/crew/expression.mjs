import {hold} from './acting.mjs';
// Score one performance in film seconds. Brow, cheek and lip marks may share
// a dramatic beat without every muscle starting and releasing together.
// Offsets are artistic controls in seconds, not inferred facts about an actor.
const timing={
  //      entry, peak,  release
  question:[0,  -.047, .018],
  worry:   [.015,.051, .126],
  knit:    [.006,-.03, .07],
  breathe: [0,  -.037, .074],
  lift:    [.006,  0,  .054],
  cheek:   [.061,.103, .155],
  sink:    [.037,.066, .124],
  resolve: [.024,.013, .052]
};

function stagger(beats,bias,pace){
  const marks=[];
  for(const [a,b,c,d,units,side=bias] of beats){
    const keep={};
    for(const [name,amount] of Object.entries(units)){
      const action=name.replace(/[LR]$/,'');
      // Negative pulls compensate a recorded motion at its original time.
      if(!Object.hasOwn(timing,action)||amount<0){
        keep[name]=amount;
        continue;
      }
      const [entry,peak,release]=timing[action];
      for(const sign of [1,-1]){
        const control=action+(sign>0?'L':'R');
        if(name!==action&&name!==control)continue;
        const strength=amount*(name===action?1+sign*side:1);
        const split=sign*side<0?Math.min(.05,.015+.13*Math.abs(side)):0;
        const delay=(entry+split)*pace;
        // A larger smile builds across more of its allotted interval.
        const gather=action==='lift'?Math.min(.09,.22*strength):0;
        const rise=Math.max(.035,b-a+(peak+gather-entry)*pace);
        const apex=Math.min(c+delay,a+delay+rise);
        marks.push([a+delay,apex,c+delay,d+delay+release*pace,{[control]:strength}]);
      }
    }
    if(Object.keys(keep).length)marks.push([a,b,c,d,keep,side]);
  }
  return marks;
}

// Positive cubic B-spline weights keep interpolated percentages inside their
// measured range. Zero padding also covers the entry and exit of a fragment.
function margin(curve,x){
  const i=Math.floor(x),t=x-i,u=1-t;
  return ((curve[i-1]??0)*u*u*u+(curve[i]??0)*(4-6*t*t+3*t*t*t)
    +(curve[i+1]??0)*(4-6*u*u+3*u*u*u)+(curve[i+2]??0)*t*t*t)/600;
}

export function articulation(takes,margins){
  const windows=[];
  for(const {start,end,onset,n,speaker} of takes){
    const cue=margins[n];
    // Unlabelled takes and replaced dialogue still play their own speech.
    // A room reserved for a different line would distort the new reading.
    if(!cue||cue.actor!==speaker?.toLowerCase()||!Number.isFinite(end-onset)
      ||Math.abs(end-onset-cue.duration)>.0001)continue;
    windows.push({start,cue,stop:start+(cue.round.length+1)/cue.rate});
  }
  return time=>{
    let round=0,open=0;
    for(const {start,cue,stop} of windows){
      if(time<=start||time>=stop)continue;
      const x=(time-start)*cue.rate;
      round=Math.max(round,margin(cue.round,x));
      open=Math.max(open,margin(cue.open,x));
    }
    return {round,open};
  };
}

// A face has a range in which a muscle reads as a feeling. Past it the
// same muscle reads as strain. Marks may add up freely: the sum follows
// them up to half the ceiling and then bends smoothly towards the ceiling.
function ceiling(value,limit){
  const knee=.5*limit;
  if(!(limit>0)||Math.abs(value)<=knee)return value;
  return Math.sign(value)*(knee+knee*Math.tanh((Math.abs(value)-knee)/knee));
}

// Limits belong to one face: a ceiling for each named muscle, one shared by
// the two that crease the brow, and how far the lids may leave their rest.
export function temper(pose,limits,rest={}){
  if(!limits)return pose;
  for(const side of ['L','R']){
    for(const [name,limit] of Object.entries(limits.muscles??{})){
      if(pose[name+side]>0)pose[name+side]=ceiling(pose[name+side],limit);
    }
    // Lowered and raised inner brows share the same skin between them.
    const knit=Math.max(0,pose['knit'+side]??0),worry=Math.max(0,pose['worry'+side]??0);
    const tension=knit+worry;
    if(limits.brow>0&&tension>0){
      const gain=ceiling(tension,limits.brow)/tension;
      pose['knit'+side]=knit*gain;
      pose['worry'+side]=worry*gain;
    }
  }
  for(const [name,[below,above]] of Object.entries(limits.lids??{})){
    const home=rest[name]??0,change=(pose[name]??0)-home;
    pose[name]=home+(change<0?-ceiling(-change,below):ceiling(change,above));
  }
  return pose;
}

// The bank of recorded mouths holds .503 of what Epic's solve asks for, so a
// level of 2 is the whole of it (film/crew-check/acting/mouth.mjs measures it).
// Lips come nearly together where a phrase rests. All speech coefficients
// share one factor, so every shape keeps its proportions and a closure stays
// a closure.
function delivery(takes,rests,effort){
  const windows=[];
  for(const {onset,end,n} of takes){
    if(!Number.isFinite(end-onset))continue;
    const level=effort?.lines?.[n]??effort?.level??1;
    const pauses=(rests[n]??[]).map(([from,to,breath])=>{
      const a=onset+from+.04,d=onset+to-.03,middle=(a+d)/2;
      return [a,Math.min(a+.15,middle),Math.max(d-.13,middle),d,breath?.34:.58];
    });
    windows.push({onset,end,level,pauses});
  }
  return time=>{
    let gain;
    for(const {onset,end,level,pauses} of windows){
      if(time<onset-.4||time>end+.4)continue;
      let rest=0;
      for(const [a,b,c,d,depth] of pauses){
        if(time>a&&time<d)rest=Math.max(rest,depth*hold(a,b,c,d,time));
      }
      gain=Math.min(gain??Infinity,level*(1-rest));
    }
    return gain??1;
  };
}

export function expressive({beats=[],bias=0,takes=[],margins={},pace=1,limits,baseline,rests={},effort}={}){
  const speech=articulation(takes,margins);
  const voiced=delivery(takes,rests,effort);
  return {
    beats:stagger(beats,bias,pace),
    expression(pose,time){
      temper(pose,limits,baseline);
      const level=voiced(time);
      if(level!==1)for(const name in pose)if(name.startsWith('voice'))pose[name]*=level;
      const {round,open}=speech(time);
      // The lower lip can still move independently. A compressed chin
      // releases for an open vowel and gathers under a held smile.
      const brace=(pose.resolveL??0)+(pose.resolveR??0);
      const smile=(pose.liftL??0)+(pose.liftR??0);
      const support=(pose.chinRaise??0)+.173*brace+.086*smile;
      pose.chinRaise=Math.max(0,Math.min(1,support*(1-.68*open)));
      for(const side of ['L','R']){
        const lift=Math.max(0,pose['lift'+side]??0);
        // A smile and pursed lips compete for the corners. Transfer the
        // expression to the cheek while keeping the full recorded rounding.
        const yieldToVowel=.72*round*lift;
        pose['lift'+side]=lift-yieldToVowel;
        pose['cheek'+side]=(pose['cheek'+side]??0)+.43*yieldToVowel;
        pose['sink'+side]=(pose['sink'+side]??0)*(1-.46*round);
        pose['resolve'+side]=(pose['resolve'+side]??0)*(1-.82*Math.max(round,open));
      }
    }
  };
}
