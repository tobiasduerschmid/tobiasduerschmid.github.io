import {support} from './sophia-cheeks.mjs';
// Shape the two sides of Sophia's response separately. The planner
// supplies the feeling. Only the corresponding muscles support it here.
import {ease} from '../crew/acting.mjs';
const clip=x=>Math.max(0,Math.min(1,x));
const smile=.715;

export function expression(pose,c){
  if(!pose.controls)return;
  const feeling=pose.controls;
  // Move the jaw toward contact while the lips still have air between
  // them. Leave the original pressure solver in charge of the seal.
  const approach=clip(pose.lipApproach??0)*(1-clip(pose.lipBite??0))*
                (1.-0.78*ease(0.145,1.22,pose.lipSeal??0));
  c.jawOpen=clip((c.jawOpen??0)*(1-.52*approach));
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
    // The spoken layer already has emphasis on the eyes. Let the
    // listener see the change of thought across the brow and cheek.
    const recorded=k=>Math.max(0,pose['voice:'+k+side]??0);
    for(const name of ['browRaiseIn','browRaiseOuter','eyeWiden']){
      put(name,get(name)-.76*recorded(name));
    }
    for(const name of ['mouthLipsPurseU','mouthLipsPurseD']){
      const extra=get(name,feeling)*ease(.03,.32,recorded(name));
      put(name,get(name)-.785*extra);
    }
    // A high vowel lift competes with the next contact. The lip
    // begins to roll inward before it touches the opposing margin.
    const unload=1.-Math.min(.85,0.76*approach);
    put('mouthUpperLipRaise',get('mouthUpperLipRaise')*unload);
    put('mouthLowerLipDepress',get('mouthLowerLipDepress')*unload);
    if(approach){
      add('mouthLipsTogetherU',.56*approach);
      add('mouthLipsTogetherD',.5*approach);
    }
    const wide=.79*get('eyeWiden');
    // A raised medial brow and lifted cheek reveal concern without
    // stretching the upper rim all the way to the shelf.
    const held=ease(.21,.73,sad+get('browLateral',feeling));
    add('eyeRelax',.063*held*open);
    add('browRaiseIn',-.11*get('browRaiseIn')*(1.-held));
    const returning=ease(.65,6.6,pose.eyeNod??0);
    add('eyeRelax',.07*open*returning);
    add('eyeRelax',0.069*open);
    const compression=ease(.02,.48,link);
    const amount=open*smile;
    const roll=amount*(.55*compression+.45*link);
    put('eyeWiden',wide-roll*(.69*wide+.073));
    add('eyeLowerLidUp',roll*(.23+.115*link));
    add('eyeSquintInner',roll*.095);
    // Keep the cheek supporting the smile while the lids touch.
    add('eyeCheekRaise',smile*(.16*compression+.19*link)*(1.-.64*lift));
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
    take('eyeCheekRaise',.61);
    take('eyeSquintInner',.54*open);
    support(get,c.jawOpen??0,open,put,add);
    // Let the upper roll settle over the incisors as the corner
    // stretches. Preserve the full opening of a laugh, B/P/M and F/V.
    const jaw=c.jawOpen??0;
    const moving=speech*ease(.017,.189,jaw);
    const pull=get('mouthCornerPull');
    const out=moving*ease(.03,.56,pull+.57*get('mouthDimple'));
    add('mouthUpperLipTowardsTeeth',.155*out*(1.-ease(.285,.48,jaw)));
    add('mouthCornerRounderU',.238*out);
    add('mouthCornerRounderD',.185*out);
    add('mouthCornerNarrow',.16*out);
    // The outside edges part after the centre. They release sooner
    // when both lips are already spread by the smile.
    const peel=.195*moving*(1.-.48*ease(.12,.68,pull));
    add('mouthStickyUOUT',peel);
    add('mouthStickyDOUT',peel);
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
