// One prop and one grasp on the two sides of a goodbye. Put the metacarpal
// over the hoop, then let the joints close in sequence. Angle is measured in
// hall space so the weighted foot of the lamp continues to hang down.
import * as T from '/three/three.module.js';
import {lampGrip} from './film-lamp.mjs';
import {fade,pulse,track} from './film-architect-camera.mjs';
import {facing} from './draft-kit.mjs';
import {vec} from './film-forms.mjs';

const fromTheRail=track([
  [229.25,1.23,1.49,1.44],[231.62,.53,1.08,.74],[234.39,.16,.25,.12],
  [235.64,.024,.033,.015],[236.07,0,0,0],[238,0,0,0]
]);
const intoTheGarden=track([
  [289.90,0,0,0],[290.27,0,0,0],[291.42,.04,.61,.13],[292.66,.18,.86,-.06],
  [293.88,1.01,1.1,-.83],[295.22,2.91,1.38,-.91],[297.62,11.26,2.45,-1.25],
  [299.52,17.73,2.97,-2.1]
]);
const carry=track([
  [229.25,-.59,-.63,-.32],[235.35,-.65,-.74,-.36],[237.3,-.65,-.74,-.36],
  [239.45,-.82,-.44,-.47],[241.09,-.74,-.26,.58],[242.67,-.96,-.08,.29],
  [244.59,-.54,-.12,-.83],[247,-.33,-.42,-.9],[250,-.38,-.52,-.78],[252.25,-.07,-.91,-.43]
]);
const release=track([
  [236,-.871,3.86,10.51],[238.26,-.624,4.18,10.47],[239.67,-.31,4.39,9.46],
  [241.63,-.28,4.26,8.48],[242.84,-.42,4.19,8.32],[244.64,-.78,4.12,7.71],
  [247.54,-1.63,3.93,5.96],[249.43,-2.17,3.37,4.24],[251.55,-2.74,2.14,1.91],
  [253.44,-2.96,.32,.59],[255,-2.99,-1.19,-.52]
]);
const take=track([
  [278,6.91,5.83,10.87],[280,4.66,4.88,10.04],[282.45,1.52,4.47,9.84],
  [284.9,-.56,4.14,10.74],[287.14,-.687,4.19,10.57],[289.9,-.88,3.65,10.42]
]);
const keep=track([
  [278,-.9,-.11,-.55],[282.56,-.78,-.26,-.56],[285.33,-.74,-.64,-.33],
  [289.95,-.67,-.73,-.28],[292.3,-.91,-.37,-.53],[293.71,-.41,-.24,-.83],
  [295.24,.89,-.32,-.44],[297.62,1,.02,-.17]
]);

/** The lamp leads each carry. The elbow stays bent through the transfer
 * of weight so that the wing can finish a stroke without moving the grip. */
export function bearer({lamp,cast:{figure},glow},empty) {
  const seat=lamp.position.clone(),offset=glow.position.clone().sub(seat),power=glow.intensity;
  const home=lamp.quaternion.clone(), root=figure.root;
  offset.applyQuaternion(home.clone().invert());
  const rig=new T.Matrix4(),target=vec(),rest=new T.Quaternion().setFromEuler(new T.Euler(1.22,.53,-.62,'YXZ'));
  const idleLight=lamp.children.find(o=>o.isPointLight);
  const intensity=idleLight.intensity;
  return t=>{
    const pick=empty?fade(287.21,289.05,t):1-fade(236.88,238.66,t);
    const grip=empty?fade(289.05,289.9,t):1-fade(236.12,236.88,t);
    const drift=empty?fade(290.42,292,t):1-fade(232.81,236.05,t);
    const swim=empty?1-pulse(281.73,284.94,293.07,295.4,t):fade(242.91,245.57,t);
    const clock=empty?3.5+.63*(t-285):3.79+.53*(t-240);
    const travel=empty?intoTheGarden(t):fromTheRail(t);
    const position=(empty?take:release)(t);
    const direction=(empty?keep:carry)(t);
    lamp.position.copy(seat).add(vec(...travel));
    lamp.quaternion.copy(home);
    lamp.rotateZ(drift*(.079*Math.sin(3.07*clock)-.086*swim));
    lamp.rotateX(drift*.052*Math.cos(2.06*clock));
    // Let the loop swivel in the new keeper's hand as the body banks.
    lamp.rotateY(drift*(.16*Math.sin(1.23*clock)-1.48*fade(293.37,295.42,t)));
    lamp.updateMatrixWorld();
    glow.position.copy(offset).applyQuaternion(lamp.quaternion).add(lamp.position);
    const flutter=1+.052*Math.sin(3.61*t)+.027*Math.sin(7.6*t+.31);
    glow.intensity=power*flutter;
    idleLight.intensity=intensity*flutter;
    // Turn left first. The back rolls towards the ceiling before the nose
    // points away, preserving the wing normal through the whole turn.
    const level=empty?1-pulse(279.21,283.85,289.91,292.94,t):fade(242.92,244.82,t);
    const up=[.16+.11*Math.sin(.75*clock),.36+1.54*level,1.31-1.12*level];
    facing(position,direction,up,1.26,rig).decompose(root.position,root.quaternion,root.scale);
    root.position.y+=.086*Math.sin(1.37*clock);
    root.rotateZ(.072*Math.sin(.93*clock)+.19*swim*Math.cos(clock));
    const hold=lampGrip(lamp,root,'rail',1-grip);
    const away=1-pick;
    hold.wrist=vec(.611+.109*away,-.227-.154*away,-.83+away*(.225+.34*swim));
    hold.out=[1,-1,-.14];
    hold.turn.slerp(rest,away);
    const glance=empty?pulse(291.14,292.87,293.56,294.81,t):pulse(239.41,240.66,242.31,243.81,t);
    const hesitate=empty?pulse(285.17,287.36,289.32,290.32,t):pulse(235.68,236.9,238.1,239.2,t);
    figure.swim(clock,{look:.65+.26*glance,energy:.27+.51*swim,spread:.71,right:.87,
      gaze:[.177*hesitate-.214*glance,.135*glance-.123*hesitate],
      cradle:{left:-.19*hesitate-.083*glance,right:.077*hesitate+.137*glance},
      left:.26+.204*glance,bank:.14*Math.cos(clock),held:{right:hold}});
    target.copy(hold.wrist).multiply(root.scale).applyQuaternion(root.quaternion);
    target.negate().add(hold.offset).add(lamp.position);
    root.position.lerp(target,pick);
    root.updateMatrixWorld(true);
    root.visible=empty?t>=278:t<254.36;
  };
}
