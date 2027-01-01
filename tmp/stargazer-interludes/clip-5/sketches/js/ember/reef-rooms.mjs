// The rooms share water with the nave. Small corrections of the fins hold
// station in the return current. No gravity, chairs or floor to push off.
import {patched} from '/js/reef-surface.mjs';
import {stands} from '../draft-kit.mjs';
import {vec} from '../film-forms.mjs';
import {fade,pulse} from '../film-architect-camera.mjs';

function inspection(patient) {
  // Keep the slit of diagnostic light on the folded wing, including at
  // oblique angles. vRest is the skin's own undeformed coordinate.
  const line = {value:0};
  patched(patient.mesh.material,'light across a fin',{
    uniforms:{examine:line}, fragmentDeclare:'uniform float examine;\n',
    fragment:{opaque_fragment:`
      float skinDistance = vRest.x-examine;
      float band = exp(-175.*skinDistance*skinDistance);
      gl_FragColor.rgb += vec3(.29,1.36,1.57)*band*smoothstep(.09,.38,vRest.x);
    `}
  });
  return line;
}

export async function infirmary(room,make) {
  const [patient,healer] = await Promise.all([make(room,180,{young:true}),make(room,181)]);
  const scan = inspection(patient);
  return t => {
    const stroke = Math.sin(2.51*(t-346.1));
    const pass = .5+.5*stroke;
    const safe = fade(346.28,347.37,t);
    const rest = Math.sin(2.4*t);
    const tip = room.localToWorld(vec(-.27+.494*pass,.067+.035*rest,.49));
    scan.value = .245+.675*pass;
    // The patient keeps the right fin still for the sweep and turns to
    // follow the examiner. The two finally meet each other's gaze.
    stands(patient,[-.451,.092+.031*rest,.38],[.086+.17*safe,1,.14],[.014,.05,1],.77);
    stands(healer,[1.439+.046*rest,.239-.09*pass,.86],[-1,-.21,-.31],[0,.363,1],.806);
    patient.swim(23+t*.52,{faceSeconds:t,energy:.114,bank:.032*rest,reach:.48,spread:1,look:.23});
    patient.face({lookAt:healer.root.getWorldPosition(vec()),fear:.28*(1-safe),love:.47*safe,joy:.26*safe});
    healer.swim(t-318,{faceSeconds:t,energy:.36,bank:.14*rest,left:.83-.28*pass,right:.64+.16*pass,
      palm:.56,point:.63,look:.42});
    healer.face({lookAt:patient.root.getWorldPosition(vec()),glance:{from:tip,eyes:safe,follow:safe*safe},
      love:.48+.15*safe,joy:.17+.28*safe});
  };
}

export async function nursery(room,make) {
  const [teacher,...pupils] = await Promise.all([make(room,182),
    ...[183,184,185].map(n=>make(room,n,{young:true}))]);
  return t => {
    const drift = Math.sin(1.51*t), turn = fade(345.43,346.73,t);
    stands(teacher,[1.485+.108*drift,.202-.156*turn,.812],[-1,.14-.36*turn,.14],[.1,.28,1],.694);
    teacher.swim(t-320,{faceSeconds:t,energy:.48,bank:.14*drift,left:.24+.51*turn,right:.65,palm:.36});
    const guide = teacher.root.getWorldPosition(vec());
    pupils.forEach((one,i) => {
      // The same little turn travels along the school. They answer the
      // adult in sequence, keeping their tails clear of the one behind.
      const arc = Math.sin(3*(t-345.6)-i*.79), beat = 2*t-.86*i;
      const x = .063-1.095*i+.18*drift;
      stands(one,[x, .075+.302*arc+.28*(i%2),1.025+.093*arc],
        [1,.34*Math.cos(beat),-.16],[.05,.24+.39*arc,1],.294+.035*i);
      one.swim(beat,{faceSeconds:t,energy:.76,bank:.3*arc,right:.23+.46*turn,look:.33});
      one.face({lookAt:guide,wonder:.39,joy:.52});
    });
    teacher.face({lookAt:pupils[0].root.getWorldPosition(vec()),love:.65,joy:.41});
  };
}

export async function harvest(room,make) {
  const diners = await Promise.all([186,187].map(number=>make(room,number)));
  return t => {
    const plate = room.localToWorld(vec(0,-.341,.256));
    diners.forEach((one,i) => {
      const s = 2*i-1, share = pulse(345.2+i*.46,345.92+i*.46,346.46+i*.46,347.28+i*.46,t);
      const beat = Math.sin(1.56*t+i*3.66);
      // Float just outside the high fruit cup on the port side.
      const depth = i === 0 ? 1.183 : 1.108;
      stands(one,[s*(1.12-.11*share),.478+.072*beat,depth+.053*beat],
        [-s,-.559,-.398],[0,.21,1],.615);
      one.swim(t-310+i*9,{faceSeconds:t,energy:.33,bank:.08*beat,
        left:.49+.33*share,right:.48+.29*share,look:.21,palm:.49});
      one.face({lookAt:plate,joy:.281+.38*share,love:.48});
    });
  };
}
