// What the Architects at the rings feel, shots 15 and 16, in seconds of the film. Ours sets one bead after the other and
// enjoys what its universe answers. Two others watch theirs fail: a sigh, a shake of the head, and then they try again.
import * as T from '/three/three.module.js';
import {fade,pulse} from './film-architect-camera.mjs';
import {touchControl} from './film-swimmers.mjs';
import {faceFocus} from './film-face-focus.mjs';
import {feltAt,shake,show} from './film-feelings.mjs';
import {put,vec} from './film-forms.mjs';

/** Who looks at what: 'bead' is the one under its finger, 'universe' its own ring, 'failed' the two rings that went wrong,
 * 'up' a place half way to the camera: there they look with what they feel, and we see the mouth, too. */
const ours=[[148,149.9,'up'],[149.9,152.45,'bead'],[152.45,153.3,'universe'],[153.3,154.9,'bead'],[154.9,155.9,'universe'],[155.9,157.9,'up'],[157.9,160.5,'failed'],
  [160.5,167.25,'failed'],[167.25,168.45,'bead'],[168.45,169.45,'universe'],[169.45,173,'up']];
const looks={
  ours,
  strong:[[148,159.79,'beads'],[159.79,161.7,'universe'],[161.7,162.6,'up'],[162.6,163.2,'beads'],[163.2,173,'universe']],
  dark:[[148,163.22,'beads'],[163.22,164.2,'universe'],[164.2,165.1,'up'],[165.1,166.2,'beads'],[166.2,173,'universe']],
  neighbour:[[148,173,'universe']]
};

const absorbed={open:-.22,smile:.2,show:.6}, dismay={sorrow:.55,posture:.5,show:1};
const feelings={
  ours:[
    // "So it worked."
    [148,149.9,{joy:.3,smile:.1,show:.85}],
    [149.9,152.45,absorbed], [152.45,153.35,{wonder:.4,joy:.25,show:.85},.35], [153.35,154.85,absorbed],
    [154.85,156,{wonder:.45,joy:.15,show:.85},.35], [156,158.6,{joy:.3,love:.15,show:.9}],
    [164,167.15,{sorrow:.5,show:.9}], [167.15,168.5,{doubt:.45,open:-.2,smile:.15,show:.8}],
    // There is an ocean on every world.
    [168.5,169.35,{wonder:.7,gape:.25,show:.9},.3], [169.35,173,{joy:.4,wonder:.35,show:.95},.35]
  ],
  strong:[
    [148,159.7,{open:-.15,smile:.25,show:.85}], [159.7,161,{wonder:.8,show:.9}], [161,161.65,{fear:.6,wonder:.3,show:1},.25],
    [161.65,163.1,dismay,.35], [163.1,173,{doubt:.5,open:-.15,smile:.1,show:.9}]
  ],
  dark:[
    [148,163.2,{wonder:.35,smile:.3,show:.85}], [163.2,164.15,{worry:.6,show:1}], [164.15,165.35,dismay], [165.35,173,{doubt:.4,open:-.15,smile:.35,show:.95}]
  ],
  neighbour:[[148,173,{open:-.15,smile:.3,show:.6}]]
};
/** The sigh: the whole body sinks, and comes up again with a stroke for the next attempt. */
const sigh={ours:[165.6,166.5,166.9,167.7],strong:[161.6,162.2,162.5,163.3],dark:[164.1,164.7,165,165.7]};
const no={ours:166.75,strong:161.95,dark:164.45};

const halfWay=(from,camera)=>from.clone().lerp(camera.position,.55);
const crossways=vec(1,0,0), turning=new T.Quaternion();

// The first operator raises gravity. The second lowers the star setting.
// Keep the pad on its glass stop through the stroke, then recoil or sag.
const wristTurn=new T.Quaternion().setFromAxisAngle(vec(0,1,0),-1.68);
function operate(one,slider,name,time,start,sinks,again){
  const strong=name==='strong',end=strong?160.254:163.69;
  const stroke=fade(end-.54,end,time);
  const free=1-pulse(end-1.32,end-.61,end+.35,end+1.04,time);
  slider.bead.y=strong?.438+.264*stroke:.728-.273*stroke;
  const touch=(1-free)*(.41+.59*Math.sin(Math.PI*stroke));
  slider.gleam.intensity=.019+.164*touch;
  slider.amber.emissiveIntensity=.47+3.9*touch;
  const pad=slider.bead.clone().add(vec(.0505+.185*free,
    (strong?-.012:.012)+.61*start-.121*sinks*free+.13*again+.05*free*Math.sin(time-end),
    .006+.18*free-.227*sinks*free-.12*start));
  return touchControl(one,1,pad,wristTurn,1-free);
}

/** The two whose universes fail. MAKERS from js/film-trials.mjs. */
export function failing(makers,sliders,camera){
  const all=Object.entries(makers).map(([name,one])=>({name,one,at:one.root.position.clone(),upright:one.root.quaternion.clone(),own:one.self.body.w}));
  // Each universe lights the face that bends over it, and what happens to it happens to this light.
  // What the dark one leaves is the shine of the rings around it.
  // Place the reflected pools of light on opposite sides of the faces so
  // the warm flash gives way to a cool edge as the lens moves left.
  const shines={
    strong:{colour:0xffc689,power:8.4,range:3.9,bounce:vec(-.46,1.74,.62)},
    dark:{colour:0xa8ccff,power:19.25,range:4.21,bounce:vec(.34,1.72,.56)}
  };
  const glow=Object.fromEntries(all.map(({name,one})=>{
    const {colour,range,bounce}=shines[name];
    const light=put(one.root.parent,new T.PointLight(colour,0,range),sliders[name].centre.clone().add(bounce));
    light.userData.size=.3;
    light.userData.noHaze=true;
    return [name,light];
  }));
  return (time,{collapse,extinguish})=>{
    glow.strong.intensity=shines.strong.power*(1+2.6*Math.sin(Math.PI*collapse)-.45*collapse);
    glow.dark.intensity=shines.dark.power*(1-.42*extinguish);
    for(const {name,one,at,upright,own} of all){
      const sinks=pulse(...sigh[name],time), again=pulse(sigh[name][2],sigh[name][2]+.35,sigh[name][3],sigh[name][3]+.6,time);
      const start=name==='strong'?pulse(160.95,161.2,161.45,162.2,time):0, beat=.7*own+.63*(time-168);
      one.root.position.copy(at).add(vec(0,.38+.05*Math.sin(.8*beat)-.04*sinks+.16*start,-.20*start-.04*sinks));
      one.root.quaternion.copy(upright).multiply(turning.setFromAxisAngle(crossways,.34*start-.16*sinks));
      one.root.updateMatrix();
      const arms=.52-.30*sinks+.30*start+.16*again;
      const {centre:universe,bead}=sliders[name];
      const right=operate(one,sliders[name],name,time,start,sinks,again);
      one.swim(beat,{held:{right},energy:.22+.45*start+.40*again,spread:.75+.2*start,left:arms+.076*sinks,look:.55-.2*sinks,
        gaze:[shake(no[name],time,.55),-.06*sinks],cradle:{left:-.18*start,right:-.18*start}});
      show(one,{looks:looks[name],feelings:feelings[name]},time,
        {universe,beads:bead,up:halfWay(universe,camera)},camera.position);
    }
  };
}

/** What our Architect's body adds to the work of its hand: how far it sinks with a sigh, and how it rises with joy. */
export function bearing(time){
  return {sinks:pulse(...sigh.ours,time),glad:(feltAt(feelings.ours,time).joy??0)/.4,no:shake(no.ours,time,.5)};
}
/** The face of our Architect. BEAD is the place under its finger. */
export const ourFace=(body,bead,time,camera)=>show(body,{looks:looks.ours,feelings:feelings.ours},time,
  {bead,universe:vec(0,.05,0),failed:vec(-3.3,.1,-1.9),up:halfWay(vec(0,.05,0),camera)},camera.position);
export const neighbourFace=(one,time,camera)=>{
  const {x,z}=one.root.position;
  show(one,{looks:looks.neighbour,feelings:feelings.neighbour},time,{universe:vec(x,0,z).add(vec(0,0,-.9).applyQuaternion(one.root.quaternion).setY(.05))},camera.position);
};

/** What is sharp: our Architect at the beads, the two whose universes fail while they act, and otherwise the universes. */
const focus=[[148,'ours'],[157.4,null],[160.6,'strong'],[162.6,null],[163.3,'dark'],[165.6,null],[166.25,'ours'],[168.7,null]];
/** Only the distance of the focus. Call it when the camera has moved and the bodies and faces are in their places. */
export function focusOnMakers({body,makers},camera,t){
  camera.userData.focus=faceFocus(camera,focus,t,{ours:body,...makers});
}
