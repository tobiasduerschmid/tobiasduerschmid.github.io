// What a feeling does to a face, how fast, and how each of the four shows it. Values are MetaHuman's own controls
// (raw names without CTRL_expressions., 0 to 1), after the Facial Action Coding System; the study, the score and the
// reasons stand in film/crew-check/notes/performance.md. A pure function of film time: no state, any order of seconds.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const soften=x=>x*x*x*(10+x*(6*x-15));

// act: a number acts on both sides; [lead, other] acts more on the side this person leads with. head: degrees at full strength.
// in, out: seconds to the first peak and to fade. settle: the share of the peak that is held.
export const FEELINGS={
  joy:{in:.55,out:1.5,settle:.82,head:{nod:-1.5,lean:1.5},act:{mouthCornerPull:[.66,.58],mouthSharpCornerPull:.1,mouthDimple:.09,mouthUpperLipRaise:.2,mouthLowerLipDepress:.07,eyeCheekRaise:.5,eyeSquintInner:.08,
    noseNasolabialDeepen:.07,browRaiseOuter:.2,browRaiseIn:.14,eyeWiden:.24,jawOpen:.05}},
  // The recording of a chuckle already moves the mouth: this adds the eyes, the nostrils and the head.
  laugh:{in:.24,out:1.1,settle:.75,head:{nod:-4,lean:2.5},act:{mouthCornerPull:[.36,.31],mouthSharpCornerPull:.04,mouthDimple:.06,mouthUpperLipRaise:.08,mouthLowerLipDepress:.05,jawOpen:.08,eyeCheekRaise:.32,eyeSquintInner:.08,
    noseNasolabialDeepen:.06,noseNostrilDilate:.25,browRaiseOuter:.12,eyeWiden:.1}},
  amusement:{in:.4,out:1.2,settle:.8,head:{lean:3,nod:.5},act:{mouthCornerPull:[.66,.36],mouthDimple:[.34,.16],mouthLipsPress:.16,eyeCheekRaise:[.38,.3],eyeSquintInner:.12,
    browRaiseOuter:[.42,.08],noseNasolabialDeepen:.12}},
  secret:{in:.45,out:1,settle:.85,head:{nod:4.5,lean:1.5},act:{mouthCornerPull:[.55,.46],mouthDimple:.26,mouthLipsPress:.34,jawChinRaiseD:.12,jawChinRaiseU:.12,eyeCheekRaise:.34,
    browRaiseOuter:.38,browRaiseIn:.3,eyeWiden:.15}},
  tenderness:{in:.85,out:1.9,settle:.9,head:{lean:4,nod:1},act:{browRaiseIn:.34,mouthCornerPull:[.25,.2],eyeCheekRaise:.3,eyeRelax:.08}},
  wonder:{in:.5,out:1.4,settle:.85,head:{nod:-2.5},act:{browRaiseIn:.62,browRaiseOuter:.55,eyeWiden:.42,eyeUpperLidUp:.12,jawOpen:.13,mouthUpperLipRaise:.05,mouthCornerPull:.08}},
  surprise:{in:.2,out:.65,settle:.6,head:{nod:-3},act:{browRaiseIn:.78,browRaiseOuter:.74,eyeWiden:.9,eyeUpperLidUp:.2,jawOpen:.26,mouthCornerPull:.1,noseNostrilDilate:.15}},
  disbelief:{in:.25,out:.7,settle:.85,head:{nod:-3.5,yaw:3,lean:-2.5},act:{browRaiseIn:.2,browRaiseOuter:[.8,.1],browDown:[.0,.5],browLateral:[.1,.3],eyeSquintInner:[.05,.25],mouthCornerPull:[.34,.08],
    mouthUpperLipRaise:[.1,0],jawOpen:.07}},
  question:{in:.3,out:.75,settle:.85,head:{lean:4,nod:-1.5},act:{browRaiseIn:.52,browRaiseOuter:[.68,.42],eyeWiden:.3,jawOpen:.04}},
  hope:{in:.6,out:1.4,settle:.88,head:{nod:-2,lean:2},act:{browRaiseIn:.6,browRaiseOuter:.3,browLateral:.12,eyeWiden:.32,mouthCornerPull:[.3,.22],eyeCheekRaise:.14,jawOpen:.05}},
  concern:{in:.5,out:1.4,settle:.88,head:{nod:1.5,lean:2},act:{browRaiseIn:.74,browLateral:.56,browDown:.2,eyeWiden:.2,eyeSquintInner:.08,mouthStretch:.06,mouthCornerDepress:.13,jawChinCompress:.16,noseNasolabialDeepen:.12}},
  sadness:{in:.85,out:2.3,settle:.92,head:{nod:4,lean:2.5},act:{browRaiseIn:.84,browLateral:.62,browDown:.2,eyeSquintInner:.16,eyeCheekRaise:.14,mouthCornerDepress:.24,jawChinRaiseD:.2,jawChinRaiseU:.18,jawChinCompress:.4,
    noseNasolabialDeepen:.2,mouthUpperLipRaise:.05,mouthStretch:.08}},
  shock:{in:.28,out:1.5,settle:.78,head:{nod:-1.5},act:{browRaiseIn:.78,browRaiseOuter:.36,browLateral:.45,browDown:.12,eyeWiden:.78,eyeUpperLidUp:.2,jawOpen:.16,mouthStretch:.1,mouthUpperLipRaise:.08,noseNostrilDilate:.22,neckStretch:.15}},
  loss:{in:1,out:2.5,settle:.95,head:{nod:3},act:{browRaiseIn:.52,browLateral:.3,eyeRelax:.16,mouthCornerDepress:.2,jawChinCompress:.2,jawOpen:.035,noseNasolabialDeepen:.16}},
  thought:{in:.5,out:.9,settle:.88,head:{nod:2,yaw:2},act:{browDown:[.3,.38],browLateral:.32,eyeSquintInner:.2,mouthLipsPress:.16,mouthLipsPurseU:.1,mouthLipsPurseD:.12,mouthCornerDepress:.08}},
  resolve:{in:.38,out:1,settle:.88,head:{nod:1},act:{browDown:.24,browLateral:.12,eyeSquintInner:.16,mouthLipsPress:.36,mouthDimple:.14,jawChinRaiseD:.2,jawChinRaiseU:.2,jawClench:.3,noseNostrilDilate:.12}},
  pride:{in:.6,out:1.4,settle:.88,head:{nod:-4},act:{mouthCornerPull:[.44,.34],mouthDimple:.16,eyeCheekRaise:.26,eyeRelax:.22,browRaiseOuter:.22}},
  shy:{in:.4,out:1,settle:.85,head:{nod:5,lean:-3.5,yaw:-3},act:{mouthCornerPull:[.6,.42],mouthDimple:.32,mouthLipsPress:.3,mouthLowerLipRollIn:.12,eyeCheekRaise:.36,browRaiseIn:.36,browRaiseOuter:.12}},
  relief:{in:.5,out:1.4,settle:.85,head:{nod:2},act:{mouthCornerPull:.32,eyeCheekRaise:.2,eyeRelax:.3,browRaiseIn:.18,jawOpen:.07}},
  weary:{in:1.1,out:2,settle:.95,head:{nod:3,lean:-2},act:{eyeRelax:.3,browRaiseIn:.24,mouthCornerDepress:.2,jawOpen:.02}},
  listening:{in:.6,out:1,settle:.95,head:{lean:2},act:{browRaiseIn:.16,browRaiseOuter:.2,eyeWiden:.1}},
};

// Each person's own way: lead = the side that starts and shows more (1 left, -1 right) and by how much; gain per part of the face
// (sink: the corners down and the chin; knit: what draws the brows down and together; squint: the inner lids); open: extra opening of the eyes; purse, teeth: what the lips add to the recorded mouth on round and on open vowels; calm: how far the inner brows let go of a frown that the painting has and the head was fitted to; pace = how slow.
export const MANNERS={
  sophia:{lead:1,uneven:.07,pace:1,brow:1,lid:1,nose:.45,cheek:.85,mouth:.78,jaw:1,sink:1.35,knit:.9,squint:.7,open:0,head:1,flash:1,purse:.45,teeth:.42},
  mara:{lead:-1,uneven:.13,pace:.8,brow:1.1,lid:1.1,nose:.9,cheek:1,mouth:1.15,jaw:.9,sink:0.85,knit:1,squint:.8,open:0,head:1,flash:1.1,purse:.35,teeth:.1},
  malik:{lead:-1,uneven:.07,pace:1.08,brow:1,lid:.95,nose:.6,cheek:.5,mouth:1,jaw:1,sink:0.32,knit:.6,squint:.2,open:.46,head:1,flash:.9,purse:.3,teeth:.06},
  captain:{lead:1,uneven:.1,pace:1.25,brow:1.15,lid:1.1,nose:.6,cheek:.5,mouth:.9,calm:.24,jaw:.8,sink:0.8,knit:.2,squint:.15,open:.5,head:.8,flash:.65,purse:.3,teeth:.06},
};

const partOf=name=>name.startsWith('brow')?'brow':/^eye(Cheek|Lower)/.test(name)?'cheek':name.startsWith('eye')?'lid':name.startsWith('nose')?'nose':/^jaw(Open|Fwd|Left|Right|Back)/.test(name)?'jaw':'mouth';
// Seconds after the eyes at which each part follows when a feeling comes, and when it goes.
const comes={brow:0,lid:0,nose:.05,cheek:.06,mouth:.1,jaw:.09,head:.12},goes={brow:.12,lid:.08,nose:.05,cheek:.16,mouth:0,jaw:0,head:.1};
const parts=Object.keys(comes);
// The most one control ever does here, whatever adds up.
const most={browRaiseIn:.95,browRaiseOuter:.92,browDown:.6,browLateral:.65,eyeCheekRaise:.92,eyeSquintInner:.5,mouthCornerPull:.95,mouthCornerDepress:.62,mouthLipsPress:.5,jawOpen:.34,mouthStretch:.3,mouthDimple:.45,jawChinRaiseD:.45,jawChinRaiseU:.42,noseWrinkle:.25};
const limited=(x,top)=>x<=.7*top?x:top*(.7+.3*Math.tanh((x-.7*top)/(.3*top)));

function chance(i){
  const a=Math.imul(i^0x51ab7d,0x45d9f3b),b=Math.imul(a^(a>>>15),0x2c1b3c6d);
  return ((b^(b>>>16))>>>0)/2147483648-1;
}
function drift(t,period,id){
  const x=t/period,i=Math.floor(x),u=x-i;
  return chance(id+7*i)*(1-soften(u))+chance(id+7*i+7)*soften(u);
}

// The course of one feeling: every change of strength is one eased step, faster up than down; a peak settles and is then held.
function course(name,moments,pace){
  const f=FEELINGS[name],steps=[];let level=0;
  moments.forEach(([at,mix,how={}],k)=>{
    const goal=mix[name]??0,next=moments[k+1]?.[0]??1e9;
    if(goal===level)return;
    const up=goal>level,time=(up?how.in??f.in:how.out??f.out)*pace;
    steps.push({at,time,by:goal-level,up});level=goal;
    const calm=at+time+.25;
    if(up&&goal>.05&&next>calm+.5){steps.push({at:calm,time:1.5*pace,by:goal*(f.settle-1),up:false});level=goal*f.settle;}
  });
  return (t,part,late)=>{
    let v=0;
    for(const {at,time,by,up} of steps){
      const age=t-at-late-(up?comes:goes)[part]*pace;
      if(age<=0)continue;
      v+=age>=time?by:by*soften(age/time);
    }
    return v;
  };
}

/**
 * score: moments of one person in time order, [second, {feeling: strength}, {in, out}]; a moment holds until the next.
 * stress: per line number the stressed words; takes: the person's lines. speech(t) gives {round, open, seal, talk}, 0 to 1 each.
 */
export function feelings({key,score,takes=[],stress={},swallows=[],speech=()=>({round:0,open:0,seal:0,talk:0})}){
  const manner=MANNERS[key],{pace,lead,uneven}=manner,seed=1009*(1+Object.keys(MANNERS).indexOf(key));
  const names=[...new Set(score.flatMap(([,mix])=>Object.keys(mix)))];
  for(const name of names)if(!FEELINGS[name])throw Error('No such feeling: '+name+' ('+key+')');
  score.forEach(([at],k)=>{if(k&&at<=score[k-1][0])throw Error(`The score of ${key} is not in order at ${at}`);});
  const courses=names.map(name=>[name,course(name,score,pace)]);
  const words=takes.flatMap(l=>(stress[l.n]?.beats??[]).map(([at,w])=>[l.onset+at,w]));
  return (t,pose)=>{
    const c={},head={yaw:0,nod:0,lean:0};
    const add=(name,v)=>{if(v)c[name]=(c[name]??0)+v;};
    let grave=0;
    for(const [name,at] of courses){
      const f=FEELINGS[name],level={},behind={};
      for(const p of parts){level[p]=at(t,p,0);behind[p]=at(t,p,.035*pace);}
      if(!parts.some(p=>level[p]||behind[p]))continue;
      if(name==='thought'||name==='resolve'||name==='disbelief')grave+=level.brow;
      for(const [control,amount] of Object.entries(f.act)){
        const p=partOf(control),gain=/^brow(Down|Lat)/.test(control)?manner.knit:control.startsWith('eyeSquint')?manner.squint:/^(mouthCornerDepress|jawChinRaise)/.test(control)?Math.min(1,manner.mouth)*manner.sink:manner[p];
        if(p==='jaw'){add(control,amount*gain*level.jaw);continue;}
        const [first,second]=Array.isArray(amount)?amount:[amount*(1+uneven),amount*(1-uneven)];
        const a=lead>0?'L':'R',b=lead>0?'R':'L';
        add(control+a,first*gain*level[p]);
        add(control+b,second*gain*behind[p]);
      }
      for(const axis in f.head)head[axis]+=f.head[axis]*manner.head*level.head*(axis==='nod'?1:lead);
    }
    // A deep-set eye or a heavy lid needs a little more opening before a feeling can be seen in it.
    for(const side of ['L','R']){add('eyeWiden'+side,manner.open);add('browRaiseIn'+side,manner.calm??0);}
    // Nothing alive stands still: each part of the face breathes a little around its strength, each side by itself.
    for(const control in c){
      const side=control.endsWith('L')?1:control.endsWith('R')?2:0,p=parts.indexOf(partOf(control));
      c[control]*=1+.1*drift(t+.7*p,1.3+.23*p,seed+61*p+13*side);
    }
    // A stressed word lifts the brows for a moment, or draws them down while somebody thinks or insists.
    for(const [at,w] of words){
      const age=t-at;
      if(w<.55||age<-.16||age>.42)continue;
      const s=manner.flash*.17*w*(age<.03?soften((age+.16)/.19):1-soften((age-.03)/.39)),down=clamp(1.6*grave);
      for(const side of ['L','R']){
        add('browRaiseIn'+side,.75*s*(1-down));add('browRaiseOuter'+side,s*(1-down));add('browDown'+side,.9*s*down);
      }
    }
    // The breath before a line: nostrils and lips open just before the first sound.
    for(const {onset} of takes){
      const age=t-onset;
      if(age<-.55||age>.1)continue;
      const s=soften(clamp((age+.55)/.35))*(1-soften(clamp((age+.08)/.18)));
      for(const side of ['L','R'])add('noseNostrilDilate'+side,.3*s);
      add('jawOpen',.035*s*manner.jaw);
    }
    // A swallow runs through the rig's four phases in seven tenths of a second; the lips close for it and the chin firms.
    for(const at of swallows){
      const age=t-at;
      if(age<0||age>.95)continue;
      for(let k=0;k<4;k++){const u=1-Math.abs(age-.2-.17*k)/.2;if(u>0)add('neckSwallowPh'+(k+1),.7*soften(u));}
      const shut=soften(clamp(age/.2))*(1-soften(clamp((age-.5)/.4)));
      c.jawOpen=(c.jawOpen??0)*(1-shut);
      for(const side of ['L','R'])add('mouthLipsPress'+side,.16*shut);
    }
    // The voice has the first word at the mouth: rounding takes the corners in (the cheeks keep the smile), lips that must
    // meet are not held apart, and a pressing or a chin gives way while words are formed.
    const {round,open,seal,talk}=speech(t);
    for(const side of ['L','R']){
      const give=(key==='sophia'&&pose?.lipRound!==undefined?0.5:.62)*round;
      for(const n of ['mouthCornerPull','mouthSharpCornerPull','mouthStretch','mouthDimple']){
        const v=c[n+side];
        if(v){c[n+side]=v*(1-give);if(n==='mouthCornerPull')add('eyeCheekRaise'+side,.22*give*v);}
      }
      for(const n of ['mouthLipsPress','jawChinRaiseD','jawChinRaiseU','jawChinCompress','mouthLowerLipRollIn','mouthLipsPurseU','mouthLipsPurseD'])if(c[n+side])c[n+side]*=1-Math.max(.7*talk,.95*open,.8*round);
      for(const n of ['mouthUpperLipRaise','mouthLowerLipDepress'])if(c[n+side])c[n+side]*=(1-seal)*(1-.35*open);
      if(c['mouthCornerDepress'+side])c['mouthCornerDepress'+side]*=1-.4*round;
    }
    if(c.jawOpen)c.jawOpen*=(1-seal)*(1-.55*talk);
    // The recorded shapes round too little and hide the upper teeth: the lips purse on W, OO and OH, and the upper lip
    // clears the teeth on an open vowel.
    for(const side of ['L','R']){
      add('mouthLipsPurseU'+side,manner.purse*round*(1-seal));add('mouthLipsPurseD'+side,.8*manner.purse*round*(1-seal));
      // The personal take already raises Sophia's upper lip. Ease out
      // just the extra vowel lift as the recorded muscle takes over.
      // Leave the independent smile and labiodental contacts alone.
      const lifted=key==='sophia'?pose?.['voice:mouthUpperLipRaise'+side]??0:0;
      const support=1-.59*soften(clamp((lifted-0.009)/0.08))*(1-clamp(pose?.lipBite??0));
      const release=key==='sophia'&&pose?.lipSeal!==undefined
        ?(1.-0.385*soften(clamp(((pose['voice:jawOpen']??0)-.02)/.18)))*(1.-0.92*clamp(pose.lipApproach??0))
        :1;
      add('mouthUpperLipRaise'+side,manner.teeth*open*(1-round)*(1-seal)*support*release);
    }
    for(const control in c){
      const stem=control.replace(/[LR]$/,'');
      c[control]=clamp(limited(c[control],most[stem]??.9));
      if(c[control]<.002)delete c[control];
    }
    return {controls:c,head};
  };
}
