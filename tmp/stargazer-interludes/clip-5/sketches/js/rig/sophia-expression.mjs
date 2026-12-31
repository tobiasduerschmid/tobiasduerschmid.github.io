// Shape the two sides of Sophia's response separately. The planner
// supplies the feeling. Only the corresponding muscles support it here.
import {ease} from '../crew/acting.mjs';
const clip=x=>Math.max(0,Math.min(1,x));
const smile=.715;

export function expression(pose,c){
  if(!pose.controls)return;
  const feeling=pose.controls;
  const shut=clip(pose.blink??0),open=1.-ease(.05,.85,shut);
  const speech=1.-Math.max(clip(pose.lipSeal??0),clip(pose.lipRound??0),clip(pose.lipBite??0));
  const free=clip(1.-1.5*(c.jawOpen??0));
  for(const side of ['L','R']){
    const get=(k,o=c)=>o[k+side]??0;
    const put=(k,x)=>{c[k+side]=clip(x);};
    const add=(k,x)=>put(k,get(k)+x);
    // Preserve a surprise without keeping the upper eyelid raised in a smile.
    const corner=get('mouthCornerPull',feeling);
    const lift=get('eyeCheekRaise',feeling);
    const sad=get('mouthCornerDepress',feeling);
    const link=clip(.91*corner+.73*lift-.52*sad);
    const wide=get('eyeWiden');
    const compression=ease(.02,.48,link);
    const amount=open*smile;
    const roll=amount*(.55*compression+.45*link);
    put('eyeWiden',wide-roll*(.69*wide+.073));
    add('eyeLowerLidUp',roll*(.23+.115*link));
    add('eyeSquintInner',roll*.095);
    add('eyeCheekRaise',amount*(.16*compression+.19*link)*(1.-.64*lift));
    add('noseNasolabialDeepen',smile*(.13*compression+.12*link));
    add('mouthDimple',smile*speech*(.11*link+.055*compression));
    add('browRaiseIn',-.094*roll*get('browRaiseIn'));
    // The directed performance contributes only to this one response.
    // Never add a second jaw, lip seal, eye target or blink.
    const take=(key,gain)=>{
      const change=pose['answer:'+key+side];
      if(change)add(key,gain*change);
    };
    take('mouthCornerPull',.26*speech*(1.-corner));
    take('mouthDimple',.37*speech);
    take('noseNasolabialDeepen',.43);
    take('eyeCheekRaise',.61*open);
    take('eyeSquintInner',.54*open);
    // The inner brow and lower lid support the concerned look in the later conversation.
    const worry=clip(get('browRaiseIn',feeling)*get('browDown',feeling)*3.+sad*2.1-.35*corner);
    const hold=1.07*worry;
    add('eyeWiden',-open*hold*(.36*get('eyeWiden')+.045));
    add('eyeLowerLidUp',open*hold*.18);
    add('eyeSquintInner',open*hold*.095);
    add('browDown',hold*.09);
    add('mouthCornerDepress',speech*hold*.084);
    add('jawChinRaiseD',speech*free*hold*.135);
  }
}
