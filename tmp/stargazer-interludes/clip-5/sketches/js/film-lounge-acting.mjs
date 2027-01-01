// Performance marks in seconds of the final recording. Holds deliberately
// cross shot and sentence boundaries. Each beat is an onset, a first and
// last held instant, a release, and the turn, nod or tip of the head or the eyes.
// What the face shows comes from the score (film-lounge-score.mjs) through
// crew/feelings.mjs, which also lets the head follow each feeling a little.
import {performance,hold} from './crew/acting.mjs';
import {restingExpression,faceLimits} from './crew/portraits.mjs';
import {expressive,articulation} from './crew/expression.mjs';
import {margins} from './film-lounge-margins.mjs';
import {rests} from './film-lounge-rests.mjs';
import {feelings} from './crew/feelings.mjs';
import {score,swallows} from './film-lounge-score.mjs';
import {listening} from './film-lounge-listening.mjs';
import {pupils} from './crew/pupil.mjs';
import {stroke} from '/js/face-engine/soft-move.mjs';
import {seals,sealRate} from './film-lounge-seals.mjs';
import {coarticulate} from './crew/coarticulation.mjs';
import {stress} from './film-lounge-stress.mjs';

// How much of the recorded mouth each of them uses: 2 is all of Epic's solve
// (crew/expression.mjs). Four people talk quietly at a table, and `lines` are
// the ones the script asks to be quiet (49, 67, 72, 74, 76, 79).
// `&say=1.6` tries one level for everybody.
// Line 58 holds two recorded chuckles: with more of them the cheeks balloon.
const quiet={58:.78,49:.88,67:.9,72:.88,74:.9,76:.88,79:.85};
const tried=Number(new URLSearchParams(globalThis.location?.search??'').get('say'))||0;
const spoken=level=>({level:tried||level,lines:Object.fromEntries(Object.entries(quiet).map(([n,share])=>[n,share*(tried||level)]))});
const effort={sophia:spoken(1.15),mara:spoken(1.28),malik:spoken(1.2),captain:spoken(1.15)};

const sophia=[
  // The question has stayed with her for a long time.
  [1.1,2.1,3.54,4.55,{lean:-2.3,nod:1.8}],
  [4.45,5.42,6.8,8.1,{nod:-2.6}],
  [6.81,7.17,7.39,8.38,{yaw:2.2}],
  [8.32,8.95,10.14,11.5,{lean:1.25}],
  // Mara is waiting for an answer. Sophia lets the room in on the secret.
  [10.39,11.11,12.48,13.41,{lean:-1.8}],
  [11.77,12.4,16.21,16.81,{nod:-2.67}],
  [12.1,12.44,12.56,12.96,{nod:-1.14}],
  [12.62,13.03,13.11,13.6,{nod:1.6}],
  [13.28,13.88,14.58,15.12,{lean:1.96}],
  [14.5,14.82,15.02,15.43,{nod:-3.04}],
  [15.05,15.34,15.38,15.76,{nod:3.04}],
  [15.79,16.07,16.14,16.57,{nod:1.87}],
  [16.63,17.78,18.68,19.86,{lean:-2.53}],
  [19.1,19.85,20.61,21.9,{nod:1.42}],
  [20.6,21.23,23.14,25.17,{lean:1.71,nod:-1.97},-.23],
  [21.68,22.26,22.49,23.18,{nod:-2.36}],
  [23.32,23.68,23.93,24.41,{nod:1.85}],
  [23.6,24.03,24.51,25.08,{lean:-.83}],
  // The story stops.
  [527.09,528.52,532.79,534.35,{lean:-2.31}],
  [530.47,530.98,531.14,531.48,{yaw:-3.35}],
  [531.04,531.41,531.48,531.94,{yaw:3.28}],
  [531.77,532.39,533.11,534.2,{nod:2.47}],
  [540.83,542.17,546.54,548.9,{lean:3.25}],
  [567.62,569.88,571.57,572.64,{lean:-3.5}],
  [570.32,570.93,571.06,571.6,{nod:-1.68}],
  [571.1,571.57,572.54,573.62,{nod:-2.4}],
  [571.41,572.33,574.74,576.22,{lean:1.96}],
  [573.65,574.2,574.42,574.99,{nod:2.96}],
  // A small admission, then the turn to the empty chair. Hold the look
  // through the silence and let the smile change before she looks away.
  [577.47,578.19,578.7,579.65,{lean:2.1}],
  [578.26,578.83,579.12,579.78,{nod:2.25}],
  [579.5,580.04,580.19,580.69,{nod:-1.14}],
  [579.95,580.67,581.17,581.99,{lean:-2.36}],
  [580.37,580.66,580.78,581.28,{nod:1.61}],
  // One small shake on "doesn't". The smile carries through the pause.
  [581.81,582.31,582.4,582.95,{yaw:1.4}],
  [582.41,582.98,583.07,583.81,{yaw:-2.15}],
  [582.64,583.13,583.24,583.99,{nod:1.38}],
  [583.49,584.18,584.57,585.98,{lean:1.2,nod:-.56}],
  [584.67,585.67,586.27,587.81,{lean:1.16}],
  [586.09,586.58,586.83,587.55,{nod:2.05}],
  // The flowers. She recognises the date before she says it.
  [623.56,624.,624.47,625.19,{nod:-3.8}],
  [624.66,625.13,625.27,625.67,{nod:3.72}],
  [625.45,626.06,628.15,629.43,{lean:2.1}],
  [637.46,638.5,641.18,642.22,{lean:-2.31}],
  [638.4,639.34,639.58,640.41,{nod:1.87}],
  [640.71,641.43,642.38,643.22,{nod:-2.87}],
  [641.4,642.73,644.68,646.63,{lean:1.47}],
  [643.02,643.52,644.22,644.98,{nod:1.36}],
  // The question has no answer. Stay with it until the decision to stand.
  [672.34,674.39,680.74,682.42,{lean:1.47}],
  [681.14,681.86,683.68,685.13,{lean:-2.37}],
  [681.98,682.48,682.77,683.71,{nod:-2.06}],
  [683.51,684.22,685.19,686.2,{nod:2.41}],
];
// "Then where are they?", to the open flowers over the table.
// She counts back to that night with her eyes on the same picture.
// Slightly higher on Malik's face through two answers.
sophia.push([15.05,15.44,16.016,16.62,{sightLift:.0135}],[571.985,572.371,572.56,573.12,{sightLift:.0185}]);
sophia.push([638.1,638.6,640.8,641.1,{sightLift:.05}],[680.9,681.3,683.6,683.9,{sightLift:.06}]);


const mara=[
  [8.98,9.92,10.53,11.05,{lean:2.18}],
  [10.09,10.37,10.44,10.95,{nod:-3.25}],
  [10.52,11.03,11.57,12.66,{lean:-3.53}],
  [10.94,11.35,11.47,12.22,{nod:2.8}],
  [11.45,11.91,12.39,13.21,{nod:-2.79},.21],
  [18.51,19.37,20.72,21.81,{nod:1.95}],
  [528.59,529.63,532.17,533.93,{lean:2.4}],
  [537.77,539.29,543.01,544.22,{nod:2.12}],
  [550.88,551.56,552.23,553.7,{nod:-2.07}],
  [551.32,552.34,553.99,555.26,{lean:-2.6}],
  [552.67,553.02,553.17,553.74,{nod:3.19}],
  [554.49,555.02,556.74,557.77,{lean:2.26}],
  [555.76,556.22,556.48,557.23,{nod:2.59}],
  [575.01,575.84,577.62,578.91,{lean:3.74},.2],
  [575.51,576.16,576.48,577.47,{nod:-2.68}],
  [576.65,577.04,577.21,577.82,{nod:3.36}],
  [589.98,590.59,592.31,593.41,{nod:-2.13}],
  [593.58,594.28,595.21,596.29,{lean:1.95}],
  [594.91,595.38,595.48,596.01,{nod:2.72}],
  [595.82,596.57,598.31,599.22,{nod:-1.3,lean:-2.41}],
  [597.11,597.7,597.99,598.47,{sightLift:.1,nod:-2}],
  [599.52,600.,600.14,600.71,{nod:3.34}],
  [628.51,629.08,631.01,632.49,{nod:1.72}],
  [656.53,657.62,660.33,661.6,{nod:1.47}],
  [658.13,658.6,658.81,659.28,{nod:1.58}],
  [659.9,660.9,662.57,663.58,{lean:-1.97}],
  [661.56,662.04,662.47,663.24,{nod:1.99}],
  [663.04,664.22,665.36,666.5,{nod:-1.52}],
  [664.47,665.67,667.74,669.66,{lean:1.42}],
  [666.2,666.68,666.89,667.45,{nod:2.01}],
  [678.75,680.3,682.69,685.06,{lean:2.55,nod:1.72}],
];

const malik=[
  [10.96,11.89,14.22,15.61,{lean:-1.94}],
  [16.42,16.86,17.04,17.47,{lean:-2.11,nod:-2.13},-.21],
  [16.95,17.13,17.24,17.53,{nod:2.85,lean:.91}],
  [17.21,17.79,18.34,19.36,{lean:4.64,nod:-3.26},.25],
  [17.32,17.62,17.93,18.47,{lean:-.27}],
  [17.89,18.22,18.53,19.39,{nod:1.18}],
  [19.16,19.87,20.81,21.76,{nod:1.98}],
  [195.86,196.7,197.59,198.41,{lean:2.3}],
  [197.27,197.83,198.31,199.12,{nod:-2.83}],
  [199.45,199.96,201.17,202.72,{lean:-2.53}],
  [200.17,200.63,200.92,201.69,{yaw:2.37,nod:1.83}],
  [527.76,528.52,529.33,530.14,{lean:2.79}],
  [528.29,528.82,529.03,529.62,{nod:-2.98}],
  [529.35,529.64,529.82,530.31,{nod:3.21}],
  [539.13,540.46,541.2,542.72,{nod:1.49}],
  [547.28,548.1,548.94,549.61,{nod:-3.67,lean:2.04}],
  [549.25,549.82,550.92,552.14,{lean:-2.63}],
  [549.83,550.29,550.54,551.36,{nod:3.34}],
  [556.95,557.69,558.58,559.51,{nod:-2.59,lean:1.84}],
  [558.12,558.53,558.73,559.2,{nod:3.56}],
  [559.65,560.22,561.5,562.8,{lean:-3.12}],
  [560.37,560.83,561.01,561.46,{nod:2.33}],
  [561.92,562.62,563.27,564.64,{nod:-1.44}],
  [562.86,563.13,563.26,563.92,{nod:2.41}],
  [567.44,568.28,569.67,570.72,{lean:2.22}],
  [581.68,582.64,584.57,586.21,{lean:-2.39}],
  [600.25,601.15,602.63,603.52,{nod:-2.45,lean:1.43}],
  [603.34,603.98,604.81,606.23,{lean:-2.66},-.17],
  [604.06,604.47,604.65,605.21,{nod:2.34}],
  [611.37,612.58,614.4,615.48,{nod:1.56}],
  [624.05,624.68,625.28,626.46,{nod:-2.8}],
  [647.93,649.06,651.97,654.2,{lean:2.17}],
  [651.02,651.5,651.87,652.43,{nod:1.76}],
  [667.21,668.97,669.62,670.65,{lean:-1.85}],
  [669.11,669.59,669.83,670.32,{yaw:2.32}],
  [669.53,670.13,670.46,671.13,{yaw:-1.88,nod:2.67}],
  [677.02,678.19,680.21,681.72,{nod:1.42,lean:1.29}],
  [683.71,684.59,686.35,688.12,{lean:-1.3}],
];
// "We just missed them", inward, to the plate. See the note on the Captain.
malik.push([549.1,549.5,551.2,551.6,{sightLift:.2,nod:-3.5}]);


const captain=[
  [10.42,11.38,13.18,14.48,{lean:1.83}],
  [18.61,19.05,19.82,20.88,{lean:-1.43}],
  [19.02,19.39,19.57,20.13,{nod:3.35}],
  [19.57,20.16,20.57,21.35,{nod:-1.87}],
  [527.81,529.27,530.46,532.2,{nod:1.68}],
  [536.1,537.65,539.22,540.74,{lean:-1.43}],
  [542.1,542.78,543.67,544.71,{nod:-2.31}],
  [542.98,543.37,543.56,544.02,{nod:3.08}],
  [543.39,543.91,544.67,546.16,{lean:1.98}],
  [563.19,563.97,565.26,566.64,{lean:-2.06}],
  [564.37,564.89,565.14,565.71,{nod:2.84}],
  [565.87,566.59,567.3,568.16,{nod:-1.87}],
  [566.74,567.19,567.29,567.78,{nod:2.25}],
  [567.49,568.04,569.12,570.59,{lean:1.27}],
  [586.21,587.06,588.01,588.79,{lean:1.75}],
  [587.17,587.63,587.76,588.31,{nod:2.36}],
  [588.31,588.83,589.64,590.71,{lean:-1.49}],
  [588.78,589.12,589.28,589.73,{nod:3.02}],
  [590.12,590.55,590.8,591.53,{nod:-2.44}],
  [591.75,592.24,592.51,593.09,{nod:2.18}],
  [593.01,593.36,593.58,594.32,{nod:-1.76}],
  // A single shake, not a cycle.
  [605.14,605.39,605.43,605.78,{yaw:3.44}],
  [605.43,605.71,605.79,606.2,{yaw:-3.68}],
  [605.83,606.19,606.26,606.68,{yaw:1.28}],
  [606.37,606.98,608.15,609.21,{nod:-1.82,lean:1.67}],
  [608.17,608.82,609.53,610.22,{nod:2.44}],
  [620.83,621.25,621.49,622.17,{nod:-1.68}],
  [621.51,622.08,622.52,623.42,{nod:2.81}],
  [635.07,635.73,637.24,638.7,{lean:-1.46}],
  [652.63,653.38,654.96,655.92,{nod:2.29}],
  [671.08,671.67,672.12,672.76,{nod:2.45}],
  [672.08,672.73,673.78,674.52,{lean:-2.13}],
  [673.01,673.62,673.87,674.48,{nod:-1.34}],
  [678.58,680.34,682.25,684.41,{nod:1.59}],
  [685.23,686.24,688.55,689.66,{lean:2.34}],
];
// Lines spoken to the plate over the table, with the lens just above his
// eye level. He reads its upper edge (metres above its middle), so the
// lids stay open over the irises.
captain.push(
  [541.9,542.3,544.5,544.9,{sightLift:.14,nod:-1.5}],
  [585.9,586.3,589.6,590.0,{sightLift:.13,nod:-1.5}],
  [606.7,607.1,610.1,610.5,{sightLift:.13,nod:-1.5}],
  [620.3,620.6,622.8,623.2,{sightLift:.13,nod:-1.5}],
  [671.2,671.6,675.7,676.1,{sightLift:.13,nod:-1.5}]);


// Where a thought takes the eyes for a moment: aside, up or down in the
// head, in degrees, with the two short jumps of a glance.
const glance=(from,to,glanceYaw,glanceNod,rest={})=>[from,from+.055,to-.055,to,{glanceYaw,glanceNod,...rest}];
// Lower the gaze on the admission, then lift it under the blink that
// hands the question over. Her eyes stay with us through the punch line.
sophia.push([578.38,578.58,578.91,579.1,{glanceNod:4.6}]);
mara.push(glance(599.02,599.46,8,-4),glance(659.2,659.96,-7,-4),glance(663.3,663.98,5,6));
malik.push(glance(561.74,562.46,-5,8),[669.7,670.2,671.4,671.8,{sightLift:.17,nod:-3}]);
// "Not yet" is meant kindly.
captain.push(glance(567.5,568.62,7,-5),glance(588.12,588.7,-6,3));

// Blinks and the answers of a listener are planned (film-lounge-listening.mjs).
const direction={sophia:{beats:sophia,bias:-.06},mara:{beats:mara,bias:.085},
  malik:{beats:malik,bias:-.085},captain:{beats:captain,bias:.05}};

// Whoever has understood closes the eyes a little longer and nods. Hoemke et al.
// 2018 measured .6 s against .2 s; at 12 pictures a second a reviewer read that
// as sleep, so it is .45 s here against .3 s, and the nod says the rest.
const slowly={closing:.12,shut:.07,opening:.26,depth:1};
function answers(key){
  const {blinks,nods,understood}=listening[key];
  return {
    blinks:[...blinks.map(([at,closing,shut,opening])=>({at,closing,shut,opening:1.12*opening,depth:1})),
      ...understood.map(([at])=>({at,...slowly}))],
    nod(t){
      let chin=0;
      for(const [at,rise,degrees,again] of nods){
        if(t<at-1||t>at+4)continue;
        chin+=degrees*(stroke(t-at,rise,2.3*rise)+again*stroke(t-at-.5-2*rise,.9*rise,2*rise));
      }
      for(const [at,degrees] of understood)if(t>at-1&&t<at+4)chin+=degrees*stroke(t-at-.12,.085,.21);
      return chin;
    }
  };
}

// Millimetres of the pupil at rest in the lounge. It gets smaller with the years.
const pupilAtRest={sophia:4.1,mara:4,malik:4,captain:3.6};
// The lamp in Sophia's hands; for the others the light goes away with it.
const lampLight={sophia:[[684.9,690.2,-.9]],mara:[[687.2,692,.3]],malik:[[687.2,692,.3]],captain:[[687.2,692,.3]]};

// When the voice needs the mouth: rounding and opening (percent tracks of the solve), lips that must meet, and whether words are being formed.
function voice(takes){
  const said=articulation(takes,margins);
  const closed=takes.flatMap(l=>(seals[l.n]??[]).map(([from,...p])=>({from:l.onset+from,p})));
  return t=>{
    let seal=0,talk=0;
    for(const {from,p} of closed){
      const x=(t-from)*sealRate,i=Math.floor(x);
      if(i>=0&&i<p.length-1)seal=Math.max(seal,.01*(p[i]+(p[i+1]-p[i])*(x-i)));
    }
    for(const l of takes){
      if(t<l.onset-.15||t>l.end+.2)continue;
      let rest=0;
      for(const [a,b] of rests[l.n]??[])rest=Math.max(rest,hold(l.onset+a,l.onset+a+.12,l.onset+b-.12,l.onset+b,t));
      talk=Math.max(talk,hold(l.onset-.12,l.onset+.03,l.end-.12,l.end+.12,t)*(1-rest));
    }
    return {...said(t),seal,talk};
  };
}

export function loungeActing(key,takes,{directed=true}={}){
  const {blinks,nod}=answers(key);
  const voiceTakes=key==='sophia'?takes.map(coarticulate):takes;
  const script={...direction[key],blinks,takes:voiceTakes,baseline:restingExpression(key),blinkTrack:false};
  // Who sits there and who talks when, for the eyes.
  const company={faces:Object.keys(direction),spoken:takes.map(({onset,end})=>[onset,end])};
  const pupil=pupils({moments:score[key],light:lampLight[key],rest:pupilAtRest[key],seed:key.length+key.charCodeAt(0)});
  const speech=voice(takes),felt=directed&&feelings({key,score:score[key],takes,stress,speech,swallows:swallows[key]});
  const face=directed&&expressive({beats:script.beats,bias:script.bias,takes,margins,
    limits:faceLimits(key),baseline:script.baseline,rests,effort:effort[key]});
  const act=performance({...script,...face});
  return time=>{
    const pose=act(time);
    pose.company=company;
    pose.nod+=nod(time);
    pose.pupil=pupil(time);
    if(felt){
      const {controls,head}=felt(time,pose);
      pose.controls=controls;
      pose.lipsMeet=speech(time).seal;
      for(const axis in head)pose[axis]+=head[axis];
    }
    return pose;
  };
}
