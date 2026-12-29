// One prop and one grasp on the two sides of a goodbye. Put the metacarpal
// over the hoop, then let the joints close in sequence. Angle is measured in
// hall space so the weighted foot of the lamp continues to hang down.
import * as T from '/three/three.module.js';
import {hand} from './film-swimmers.mjs';
import {reaching} from './film-leaving.mjs';
import {fade,pulse,track} from './film-architect-camera.mjs';
import {facing} from './draft-kit.mjs';
import {vec} from './film-forms.mjs';

export function grasp(fold,withdraw,turn=0) {
  const pose=reaching();
  pose.fingers=pose.fingers.map((values,digit)=>{
    const thumb=digit===0||digit===5;
    const weight=fade(.055*digit,.73+.05*digit,fold);
    if(thumb)return [.56+.47*weight,values[1],values[2],.2+.67*weight,.08+.65*weight];
    return [values[0]*(1-.59*weight),.064+.72*weight,.11+1.1*weight,.16+.85*weight];
  });
  pose.wrist.add(vec(.21*withdraw,-.32*withdraw,.65*withdraw));
  pose.turn.multiply(new T.Quaternion().setFromEuler(new T.Euler(withdraw*.52,turn-.59*withdraw,.19*withdraw)));
  return pose;
}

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

/** The centre of the handle is fixed relative to the crooked cap. */
export function bearer({lamp,cast:{figure,side},glow},empty) {
  const seat=lamp.position.clone(),offset=glow.position.clone().sub(seat),power=glow.intensity;
  const home=lamp.quaternion.clone(), root=figure.root;
  const rig=new T.Matrix4(), target=vec();
  const idleLight=lamp.children.find(o=>o.isPointLight);
  const intensity=idleLight.intensity;
  return t=>{
    const pick=empty?fade(287.41,289.66,t):1-fade(236.46,238.42,t);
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
    lamp.rotateY(drift*(.23*Math.sin(1.23*clock)+.31*swim));
    lamp.updateMatrixWorld();
    glow.position.copy(lamp.position).add(offset);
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
    const fingers=grasp(grip,(1-pick)*(.69+.29*swim));
    const glance=empty?pulse(291.14,292.87,293.56,294.81,t):pulse(239.41,240.66,242.31,243.81,t);
    figure.swim(clock,{look:.65+.26*glance,energy:.27+.51*swim,spread:.71,right:.87,
      left:.26+.27*glance,bank:.14*Math.cos(clock),held:{[side>0?'right':'left']:fingers}});
    root.updateMatrix();
    target.set(.052,.258,.011).applyMatrix4(lamp.matrixWorld);
    const delta=target.sub(hand(figure,side));
    root.position.addScaledVector(delta,pick);
    root.updateMatrixWorld(true);
    root.visible=empty?t>=278:t<254.36;
  };
}
