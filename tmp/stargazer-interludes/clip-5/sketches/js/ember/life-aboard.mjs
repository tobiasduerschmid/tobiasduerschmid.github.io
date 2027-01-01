// Bring the smaller chambers to life on the same clock as the main school.
// One metre in each room is one metre in the ship. +Z looks through its glass.
import * as T from '/three/three.module.js';
import {patched} from '/js/reef-surface.mjs';
import {shape} from '../pair-builder.mjs';
import {swimmer} from '../film-swimmers.mjs';
import {vec} from '../film-forms.mjs';
import {reflectedGlow} from './listener-hull.mjs';
import {ballCourt,catchAt} from './ball-court.mjs';
import {infirmary,nursery,harvest} from './reef-rooms.mjs';
import {glassMusic,sculpture} from './ship-arts.mjs';

const spaces = [
  ['Ball court',ballCourt,[1,.47,.127]],
  ['Healing current',infirmary,[.42,.92,.97]],
  ['Little shoal',nursery,[.28,.62,1]],
  ['Shared harvest',harvest,[1,.62,.23]],
  ['Glass strings',glassMusic,[1,.52,.28]],
  ['Light weaving',sculpture,[.62,.44,1]]
];

function chamber(parent,hull) {
  // Blender exports a pair on opposite sides of the ship. We swim in the
  // bank the camera passes. Its origin is the centre of the water volume.
  const basis = new T.Matrix4();
  if (hull.isInstancedMesh) hull.getMatrixAt(0,basis);
  else basis.copy(hull.matrix);
  const room = new T.Group();
  room.name = hull.name+' · swimmers';
  room.applyMatrix4(basis.multiply(new T.Matrix4().makeRotationX(-Math.PI/2)));
  parent.add(room);
  room.updateMatrixWorld();
  return room;
}

function lightSwimmer(material,room,tint) {
  // Back lighting scatters through thin fin tissue. The thicker trunk
  // receives the smaller, blue return from the clear outer wall.
  patched(material,'gill lamps',{
    uniforms:{bayColour:{value:vec(...tint)},bayOut:{value:vec(0,0,1).transformDirection(room.matrixWorld)}},
    fragmentDeclare:'uniform vec3 bayOut, bayColour;\n',
    fragment:{opaque_fragment:`
      vec3 toGlass = mat3(viewMatrix)*bayOut;
      float broad = abs(dot(toGlass,normal));
      float edge = pow(1.-min(1.,abs(dot(normal,normalize(vViewPosition)))),2.4);
      float thin = smoothstep(.16,.4,abs(vRest.x))*(1.-step(.634,vSkin.x))*step(vRest.z,.95);
      vec3 charge = bayColour*thin*(.12+.91*broad)*(.12+.87*sqrt(max(skin.through,vec3(.0))));
      vec3 wall = bayColour*(.042+.195*edge);
      gl_FragColor.rgb = .54*gl_FragColor.rgb+wall+charge+.27*totalEmissiveRadiance;
    `}
  });
}

export async function lifeAboard(scene,camera) {
  // An older standalone sail study has no occupied bays.
  if (!scene.getObjectByName('Ball court')) return () => {};
  const bank = new T.Group(), passengers = [];
  bank.name='Between the gills';
  scene.add(bank);
  const supporting = shape.near0.clone(), players = shape.near1.clone();
  const performances = await Promise.all(spaces.map(async ([name,action,tint])=>{
    const hull = scene.getObjectByName(name);
    const room = chamber(bank,hull);
    const make = async (parent,number,{young=false,braced=false}={}) => {
      const one = await swimmer(parent,{number,child:+young,kind:young ? undefined : 'listeners',
        level:0,at:[0,0,0],posture:braced ? {held:{}} : {},scattered:young ? 1.8 : .51});
      one.mesh.geometry = action===ballCourt ? players : supporting;
      one.mesh.castShadow = one.mesh.receiveShadow = false;
      lightSwimmer(one.mesh.material,parent,tint);
      passengers.push({builder:one});
      return one;
    };
    return action(room,make,hull.userData);
  }));
  reflectedGlow(passengers);
  return (time, catchCue = catchAt) => {
    bank.visible = camera.position.lengthSq()<4600*4600;
    if (!bank.visible) return;
    // The examination, music and game form one take. Let the edit move
    // them together without stretching a throw or breaking hand contact.
    const t = time-(catchCue-catchAt);
    for (const play of performances) play(t);
  };
}
