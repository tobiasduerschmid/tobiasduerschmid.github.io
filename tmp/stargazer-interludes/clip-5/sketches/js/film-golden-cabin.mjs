// The window has two eclipses. After the second the little one's glow
// travels out through the slowly turning arms of the school.
import * as T from '/three/three.module.js';
import {createWhirl} from './whirl.mjs';
import {whirlCourses} from './film-whirl-courses.mjs';
import {stand} from './pair.mjs';
import {mark,youngSkin} from './film-swimmers.mjs';
import {growEars} from './film-listener-sign.mjs';
import {crewFeels,looks} from './film-cabin-story.mjs';
import {gazeOf} from './film-glance.mjs';
import {dolly, fade, pulse} from './film-architect-camera.mjs';

/** Metres a second at which the light of the little one runs through the crew. */
export const spreads=5.7;

function flight(camera,{from,cues,duration}) {
  const pair=cues.pair-from, years=cues.years-from, little=cues.little-from;
  const first=cues.first-from, last=cues.drop-from;
  // The axis of the ship is +Y. Pass down the empty eye of the school,
  // circle behind the pair and return to see the whole crew light up.
  return dolly(camera,[
    [0,[1.86,27.15,-1.64],[-.63,.1,.36],41,-16,.08,20],
    [2.57,[.68,25.65,-1.05],[-.36,.1,.32],40,-11,.09,19],
    [6.54,[-.35,18.47,-.38],[.24,.13,.18],38.6,-5,.09,13],
    [pair+.96,[.46,10.51,-1.52],[.05,.02,.025],34.62,.8,.095,8.7],
    // Near enough to read the little one's wing before the star.
    [pair+4.54,[1.12,6.05,-1.0],[.10,.4,.13],33,-3.2,.11,5.4],
    [pair+7.4,[1.2,5.85,-.88],[.10,.45,.12],32.8,-4.2,.11,5.2],
    [years+1.4,[1.5,6.6,-.42],[.14,.5,-.05],32,-7.2,.11,5.95],
    [years+4.79,[1.34,7.3,.65],[.18,.38,-.33],30.26,-10,.115,6.61],
    [little-2.35,[.23,6.21,.32],[.44,.47,-.32],30.4,-6.3,.116,5.51],
    [little+.45,[-.45,4.71,-.81],[.71,.36,-.53],30.84,1.52,.122,4.5],
    [first+.4,[-.35,4.34,-1.14],[.64,.37,-.46],31.6,4.21,.12,4.19],
    [first+3.84,[.32,5.86,-1.55],[.25,.38,-.35],33,9.24,.11,5.44],
    [last-4.49,[1.41,15.41,-1.62],[-.27,.18,.035],37.87,12.6,.09,11.1],
    [last+.36,[.52,24.39,-.94],[-.32,.08,.39],40.38,11,.08,18.8],
    [last+2.63,[.04,24.74,-1.04],[.13,.06,.38],40.23,7.3,.085,19],
    [duration-3.81,[-.35,9.7,-1.48],[.19,.32,-.21],34.11,-2,.09,9.04],
    [duration-1.81,[.21,3.74,-1.06],[.36,.47,-.27],32.5,.7,.11,3.38],
    [duration-.46,[.53,1.87,-.67],[.351,.47,-.227],30.53,2.9,.12,1.48],
    [duration,[.59,1.63,-.54],[.34,.47,-.217],30.25,3.4,.12,1.22]
  ],[0,0,1]);
}

function breathing(t,look,close,first,drop){
  const {at,fingers,palm}=stand.hands, child=stand.little.at;
  const crest=Math.sin(t*.79), roll=Math.cos(.49*t), young=Math.sin(1.23*t+2.2);
  // Children cannot hold still: every few seconds it shifts its weight to the other side.
  // In the last picture it holds still: the grip was fitted to the body at rest, and the short arm has no reach to spare.
  const lively=1-fade(3.5,7.5,drop);
  const shifts=lively*Math.tanh(2.2*Math.sin(.83*t+.6*Math.sin(.31*t)));
  // The child flinches at the first eclipse. The adult turns and cups
  // the near wing in answer. At the second eclipse the child leads.
  const startle=pulse(.055,.34,.53,1.58,first);
  const shelter=pulse(.29,1.1,2.8,5.34,first)+pulse(-.06,.82,1.41,4.43,drop);
  const answer=fade(.42,1.98,drop);
  // One wrist is still resting on the pane. Both joined hands use the
  // same moving frame, so the small hand never slides out of the large one.
  return {
    big:{
      at:[-.62+.026*roll+.034*look,.98+.059*crest,-.02+.034*roll],
      lean:.13+.046*Math.cos(.77*t)-.081*look,forward:.05+.045*roll,
      gaze:[-.18*shelter,.095*look-.073*shelter],
      cradle:{left:-.30-.14*shelter+.05*lively*crest,right:-.12+.061*answer+.05*lively*crest},
      look:.14+.37*look+.16*shelter,energy:.24+.18*lively-.24*shelter
    },
    little:{
      at:[child[0]+.065+.013*young+.03*shifts,child[1]+.023*Math.cos(.97*t),child[2]+.018*young-.012*shifts],
      lean:-.2+.056*Math.cos(.92*t)+.07*shifts+.1*close,forward:.03+.053*young-.055*look,
      gaze:[.197*startle+.104*shelter,-.094*look+.167*startle+.084*answer],
      cradle:{left:-.08-.17*startle+.153*answer,right:-.08-.116*startle+.117*answer},
      look:.2+.49*close,energy:.31+.21*lively+.1*startle-.2*answer
    },
    hands:{
      at:[at[0]+.012*roll,at[1]+.021*crest-.016*close,at[2]+.014*young+.042*look],
      fingers:[fingers[0],fingers[1]+.072*roll,fingers[2]+.04*young],
      palm:[palm[0],palm[1]+.046*crest,palm[2]]
    }
  };
}

/** The light of the little one runs outwards through the crew. Whomever it reaches turns the head to where it came from. */
function wonder(from){
  const child=new T.Vector3(...stand.little.at), here=new T.Vector3();
  return (body,seconds)=>{
    const late=here.setFromMatrixPosition(body).distanceTo(child)/spreads;
    return {gaze:gazeOf(looks.crew,from+seconds-late,body,()=>child),feels:crewFeels(from+seconds,late)};
  };
}

export function choreography({scene,camera,crew,pair,ship,night}) {
  scene.userData.onStage=async()=>{
    const {fullCabin}=await import('./film-architect-native.mjs');
    return fullCabin({scene,camera,crew,pair,ship,night});
  };
  for(const {builder} of crew.members){mark(builder.mesh.material,'listeners',.64,1.15);growEars(builder,1);}
  mark(pair.big.mesh.material,'listeners',.82,1.08);
  growEars(pair.big,1);
  youngSkin(pair.little.mesh.material);
  // Reflected from the gold frame, and the child's scattered lamps.
  const warm=new T.PointLight(0xffaf60,1.5,5.8), blue=new T.PointLight(0x5fd4ff,.74,3.9);
  warm.position.set(-.13,1.91,.48);
  blue.position.set(1.3,1.12,-.49);
  // The gold projecting from the little window lenses reaches the webs
  // between the fingers. Body lights rake across them from the opposite side.
  const gold=new T.PointLight(0xffa643,0,1.9),ice=new T.PointLight(0x66cdff,0,1.3);
  gold.position.set(.69,.135,-.33);
  ice.position.set(.062,.79,-.06);
  for(const lamp of [warm,blue,gold,ice])lamp.userData.noHaze=true;
  const rim=new T.DirectionalLight(0x5aaeff,0), echo=new T.DirectionalLight(0xff9652,0);
  rim.position.set(4.3,-1.1,3.4);
  echo.position.set(-1.8,-5.3,-2);
  scene.add(warm,blue,gold,ice,rim,echo);
  let watch;
  return frame=>{
    if(!watch){
      watch=flight(camera,frame);
      crew.follow(whirlCourses({members:crew.members}),wonder(frame.from));
    }
    const {seconds:t,cues,time,from}=frame;
    watch(t);
    const first=time-cues.first, drop=time-cues.drop;
    const dark=.946*pulse(-.18,.24,.47,1.02,first)+.981*fade(-.56,-.035,drop);
    const light=fade(-.12,.94,drop);
    warm.intensity=(1.33+.15*Math.sin(t*1.14))*(1-.85*dark);
    blue.intensity=.32+.28*dark+1.27*light;
    gold.intensity=.06+dark*.31+.71*fade(6.1,9.79,drop);
    ice.intensity=.014+.077*dark+.45*fade(6.1,10.1,drop);
    rim.intensity=.035+.66*dark+.26*fade(-.48,.52,drop);
    echo.intensity=.024+.19*dark+.22*fade(-.46,.82,drop);
    const look=pulse(-1,1.87,5.12,10.55,time-cues.pair)+pulse(-3,.12,4,7,time-cues.little);
    const close=pulse(-.14,1.3,3.54,7.13,first)+fade(-.4,1.3,drop);
    return {dark,pair:{gesture:breathing(t,look,close,first,drop)},rippleAt:cues.drop-from+.72};
  };
}

export function goldenCabin(tools) {
  return createWhirl({...tools,choreography,try:{
    drift:true, water:{lanes:.0085},look:{bloom:.33,grain:.65,vignette:.62}
  }});
}
