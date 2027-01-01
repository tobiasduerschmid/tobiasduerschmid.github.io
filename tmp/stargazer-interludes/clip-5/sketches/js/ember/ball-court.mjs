// A neutrally buoyant shell. The pass is measured in the frame of the
// water in the compartment. No preferred down, even as the camera banks.
import * as T from '/three/three.module.js';
import {facing} from '../draft-kit.mjs';
import {form,vec} from '../film-forms.mjs';
import {clamp,fade,pulse,track} from '../film-architect-camera.mjs';
import {patched} from '/js/reef-surface.mjs';

export const catchAt = 347.12;
const release = 346.48;
const radius = .166;

function pearl(room) {
  const pigment = patched(new T.MeshStandardMaterial({roughness:.215, metalness:.19}), 'pearl inlay', {
    declare:'varying vec3 pole;\n',
    vertex:{begin_vertex:'pole=normalize(position);'},
    fragment:{emissivemap_fragment:`
      float stripe = pole.y + .31*(pole.x*pole.x-pole.z*pole.z);
      float leather = smoothstep(.09,.16,abs(stripe));
      vec3 shell = mix(vec3(.012,.054,.129),vec3(.15,.89,1.),leather);
      shell = mix(shell,vec3(1.,.43,.038),1.-smoothstep(.035,.073,abs(stripe+.48)));
      diffuseColor.rgb = shell;
      totalEmissiveRadiance = shell*1.83;
    `}
  });
  const ball = form(room,new T.SphereGeometry(radius,32,24),pigment);
  ball.name = 'Game pearl';
  return ball;
}

// Stretch on the stroke, cup through possession, then let the water fold
// the hand back. The receiver yields before pulling the ball close.
const toss = track([
  [-1.5,.45,-.17,-.64],[-.46,.492,-.25,-.539],[-.16,.467,-.26,-.576],
  [0,.367,-.215,-.854],[.105,.354,-.205,-.947],[.51,.478,-.248,-.766],[1.6,.42,-.29,-.536]
]);
const gather = track([
  [-1.6,.462,-.324,-.516],[-.51,.426,-.29,-.619],[-.084,.361,-.236,-.924],
  [0,.374,-.22,-.886],[.17,.446,-.281,-.655],[.49,.371,-.304,-.53],[1.44,.321,-.334,-.594]
]);

function player(catcher,t) {
  const dt = t-(catcher ? catchAt : release);
  const push = catcher ? fade(-.04,.44,dt) : fade(-.34,.24,dt);
  const side = catcher ? 1 : -1, size = catcher ? .674 : .75;
  const sway = Math.sin(1.76*dt+.4);
  const at = [side*1.51+.25*(push-.51),side*.29+.088*sway,.61+.07*sway];
  const nose = [-side,-side*.215,-.08*side];
  const back = [-.07*side,.36+.11*sway,1.];
  const frame = facing(at,nose,back,size);
  const open = catcher ? 1-fade(.01,.245,dt) : fade(-.12,.01,dt);
  const turn = new T.Quaternion().setFromAxisAngle(vec(1,0,0),Math.PI/2);
  const fingers = [
    [.75,.377,.63,.3-.15*open,.2], [.32,.209-.16*open,.29-.25*open,.144],
    [.103,.179-.13*open,.32-.28*open,.147],[-.117,.172-.12*open,.326-.28*open,.146],
    [-.325,.2-.14*open,.273-.22*open,.159],[.74,.398,.66,.297-.14*open,.21]
  ];
  const wrist = vec(...(catcher ? gather : toss)(dt));
  const right = {wrist,turn,fingers,out:[.91,-.54,.25]};
  // The shell sits between the opposing thumbs. Follow the actual pad
  // envelope as the digits open. The two hand sizes cup the same ball.
  const pads = (catcher ? .08429 : .0814)-.00851*open;
  const centre = vec(0,-radius/size-pads,.164).applyQuaternion(turn).add(wrist).applyMatrix4(frame);
  return {frame,centre,right};
}

const start = player(false,release).centre;
const end = player(true,catchAt).centre;
const length = start.distanceTo(end);
const drag = .38; // Effective drag per metre including the entrained water.

function travel(t) {
  const u = clamp((t-release)/(catchAt-release));
  // dv/dt = -k v². Use the integral with both hand positions as boundary
  // conditions. This is independent of frame rate and prior seeks.
  return Math.log1p(Math.expm1(drag*length)*u)/(drag*length);
}

export async function ballCourt(room,make) {
  const ball = pearl(room);
  const players = await Promise.all([178,179].map(number=>make(room,number,{young:true,braced:true})));
  return t => {
    const hands = [player(false,t),player(true,t)];
    const u = travel(t);
    if (t<=release) ball.position.copy(hands[0].centre);
    else if (t>=catchAt) ball.position.copy(hands[1].centre);
    else ball.position.lerpVectors(start,end,u);
    ball.rotation.set(.24,.67,.23+u*length*2.78);
    const shared = room.localToWorld(ball.position.clone());
    players.forEach((one,i) => {
      const {frame,right} = hands[i];
      frame.decompose(one.root.position,one.root.quaternion,one.root.scale);
      const answer = pulse(346.99,347.26,347.72,348.53,t);
      const greet = pulse(346.54,346.88,347.35,348.63,t);
      one.swim(t-315+11*i,{faceSeconds:t,energy:.46,bank:.12*Math.sin(1.76*t+i),
        held:{right},left:i ? .36+.51*answer : .42+.18*greet,look:.22});
      one.face({lookAt:shared,joy:i ? .28+.52*answer : .4+.3*greet,wonder:.25+.38*greet});
    });
  };
}
