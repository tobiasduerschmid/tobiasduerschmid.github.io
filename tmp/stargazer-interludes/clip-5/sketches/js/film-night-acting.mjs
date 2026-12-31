// What the Listeners under the night sky feel and do, shots 27 to 30, in seconds of the film. They lie at the surface with
// their heads up, and long for the stars. Ours rises, reaches out and says hello. Then: which way? They look at one
// another, and every one of them turns its own way, outward from the middle of the company, and sets out.
import {fade,pulse} from './film-architect-camera.mjs';
import {crown} from './film-glances.mjs';
import {faceFocus} from './film-face-focus.mjs';
import {show} from './film-feelings.mjs';
import {vec} from './film-forms.mjs';
import {swimCourse} from './film-swim-course.mjs';

/** Where the open rosette has its middle, on the water. */
const middle=[.3,-7.6];
/** How steeply they lie: nearly flat, the way one floats. */
const afloat=.27;

/** Who turns to whom when nobody knows the way: by their numbers in the list of js/film-window-night.mjs. */
const friends=[4,3,5,7,0,2,4,3,1,4,11,10,13,12,15,14,13];

/** Who looks at what. 'sky' is each one's own piece of it, 'hand' the hand of ours, 'friend' the one next to it, 'other' a second one, 'way' where it is going,
 * 'star' one low in the sky to the right of ours: we are behind it, and would lose its face if it looked straight up. */
const looks={
  ours:[[299,303.8,'sky'],[303.8,311.7,'star'],[311.7,313.4,'hand'],[313.4,315.6,'star'],[315.6,317.2,'other'],[317.2,320.75,'sky'],[320.75,321.75,'friend'],[321.75,322.5,'other'],[322.5,326,'way']],
  others:[[299,313.2,'sky'],[313.2,315.6,'ours'],[315.6,320.8,'sky'],[320.8,321.65,'friend'],[321.65,322.35,'other'],[322.35,326,'way']]
};
const longing={wonder:.4,sorrow:.34,love:.25,show:.8};
const feelings={
  ours:[
    [299,304.2,longing], [304.2,308.6,{wonder:.6,love:.3,show:1}], [308.6,311.6,{love:.35,sorrow:.25,wonder:.45,show:1}],
    // Hello. While the hand is all that counts, the head keeps back from it a little.
    [311.6,312.6,{joy:.4,love:.35,wonder:.3,show:.9}], [312.6,315.7,{joy:.4,love:.35,wonder:.3,show:.75}],
    [315.7,316.9,{joy:.4,love:.35,wonder:.3,show:1}], [316.9,319.9,{wonder:.55,joy:.2,show:.8}],
    [319.9,322.3,{doubt:.6,wonder:.2,worry:.2,smile:-.55,open:.2,still:1,show:1}], [322.3,327,{joy:.5,excite:.2,show:.9},.4]
  ],
  others:[
    [299,313.2,longing], [313.2,316.8,{joy:.4,love:.3,show:.8}], [316.8,320,{wonder:.55,show:.75}],
    [320,322.2,{doubt:.6,wonder:.2,worry:.2,smile:-.55,open:.2,still:1,show:1}], [322.2,327,{joy:.5,excite:.2,show:.85},.4]
  ]
};

/** The side to which each one turns first, with the wing of that side pointing up. */
const sideOf=i=>i%3===1?-1:1;

/** What is sharp: the sky and the company, then our Listener's eyes, then the two who ask each other for the way. */
const focus=[[299,null],[304.4,'ours'],[317,null],[319.1,['ours','friend']],[322.5,null]];

/** Every one answers in its own moment. */
const later=i=>i?.09*(i*5%7):0;

/** SWIMMERS as film-window-night.mjs makes them, each with its place and heading in `rest`. */
export function company(swimmers){
  const cast=swimmers.map((one,i)=>{
    const {x,z,heading}=one.rest, leave=322.05+later(i);
    const straight=Math.atan2(x-middle[0],middle[1]-z);
    // Ours lies right before us: it turns past us, not straight at us.
    const out=i?straight:-2.35;
    const facing=(angle,lift)=>[Math.sin(angle),lift,-Math.cos(angle)], apart=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
    // Is it there? Or there? First each one turns to a piece of sky of its own, then to its friend, and nobody knows.
    const side=sideOf(i), begins=317.55+.13*(i*5%9), asks=319.75+later(i);
    const sky=heading+side*(.75+.2*Math.sin(4*i)), {x:fx,z:fz}=swimmers[friends[i]].rest;
    const friend=sky+Math.max(-1.25,Math.min(1.25,apart(Math.atan2(fx-x,z-fz),sky)));
    const far=1.15+.35*Math.sin(3*i), gone=(angle,share)=>[x+share*far*Math.sin(angle),0,z-share*far*Math.cos(angle)];
    // Nobody spins round on the spot: a long way round takes two strokes.
    const round=apart(out,friend), halfway=friend+round/2, long_=Math.abs(round)>1.2;
    const course=swimCourse({swimmer:one,size:one.half,stations:[
      {at:298,place:[x,0,z],nose:facing(heading,afloat)},
      {leave:begins,at:begins+1.7,place:[x,0,z],nose:facing(sky,.42),strokes:1},
      {leave:asks,at:asks+1.7,place:[x,0,z],nose:facing(friend,afloat),strokes:1},
      ...long_?[{leave,at:leave+1.7,place:gone(halfway,.3),nose:facing(halfway,.2),strokes:1}]:[],
      {leave:leave+(long_?1.1:0),at:leave+4,place:gone(out,1),nose:facing(out,.13)}
    ]});
    return {one,course,heading,out};
  });
  const other=i=>{const f=friends[friends[i]];return f===i?(i+3)%swimmers.length:f;};
  return {
    /** Where the strokes have brought each of them. */
    now:t=>cast.map(({course})=>course(t)),
    /** How far ours has come up out of the water, to be nearer to the stars. */
    risen:t=>fade(303.9,307.6,t)*(1-fade(316.4,319.2,t)),
    /** While it says hello, ours comes nearer to its own hand. MOVES: the strokes for the way there and back. */
    near:t=>pulse(311.3,312.7,315.9,317.4,t),
    moves:t=>pulse(311.2,311.6,312.1,312.8,t)+pulse(315.8,316.2,316.7,317.4,t),
    /** The last edge of dusk on the fingertips as the hand falls below the horizon. */
    greets:t=>pulse(311.4,312.9,316.35,317.94,t),
    /** From 0 to 1: the two nearest ones have only eyes for each other. */
    asking:t=>pulse(318.9,319.8,322.1,323,t),
    /** What the wings say of player I: there, perhaps? And then the shrug: both go up, are held for a moment, and drop. */
    wings(i,t){
      const begins=317.75+.13*(i*5%9), point=1.05*pulse(begins,begins+.7,begins+1.4,begins+2.2,t), asked=320.35+(i===4?.45:later(i));
      const shrug=(i===0||i===4?1.1:.55)*pulse(asked,asked+.4,asked+.75,asked+1.2,t);
      return sideOf(i)>0?{left:shrug,right:shrug+point}:{left:shrug+point,right:shrug};
    },
    /** Only the distance of the focus. Call it after faces(). */
    focus(t,camera){camera.userData.focus=faceFocus(camera,focus,t,{ours:swimmers[0],friend:swimmers[friends[0]]});},
    /** The faces, when all bodies are in their places. SIGNAL is the light that runs through all of them in the rhythm of the primes. */
    faces(t,camera,hand,signal){
      const crowns=swimmers.map(crown);
      for(const [i,{one,heading,out}] of cast.entries()){
        const at=one.root.position, towards=(angle,far,high)=>vec(Math.sin(angle)*far,high,-Math.cos(angle)*far).add(at);
        const places={sky:towards(heading+.4*Math.sin(5*i),5,7.5),way:towards(out,7,2.6),star:vec(4.6,2.4,-1.6).add(at),friend:crowns[friends[i]],other:crowns[other(i)],ours:crowns[0],hand};
        const who=i?'others':'ours';
        show(one,{looks:looks[who],feelings:feelings[who]},t-later(i),places,camera.position,{excite:.8*signal});
      }
    }
  };
}
/** How uncertain they are which way to go. */
export const unsure=t=>pulse(320.5,321.1,322,322.7,t);
