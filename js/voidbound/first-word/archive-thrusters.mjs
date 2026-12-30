// Small cold-gas jets bolted to the lower sides of the life-support
// pack. Coordinates are on the chest bone, in metres on the master suit.
// The valves swivel together, clearing even the extended plate carrier.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { glideAt } from './glass-glide.mjs';
import { there } from './archive-staging.mjs';

// From the dark inner seat up to the swivel. A turned metal rim, two
// compression rings, enamel insulation and a recessed dark rubber neck.
const profile = [
  [0,-40,0x11151a], [13,-42,0x202531], [18,-54,0x262b32],
  [19,-54,0xbfc2b8], [21,-53,0xc7c8be], [21,-50,0x737d88],
  [19,-49,0x515963], [16,-39,0x383f48], [19,-38,0xd0a56d],
  [19,-36,0xf0c785], [18,-35,0x222834], [18,-32,0x242630],
  [22,-32,0x7c8791], [23,-30,0xabb2b0], [23,-28,0x3b4246],
  [22,-27,0x343b46], [22,-24,0x76797e], [23,-23,0xd4d3c9],
  [25,-19,0xe2e0d7], [25,-12,0xe2e0d7], [24,-10,0x525866],
  [23,-9,0x232833], [22,1,0x151b23], [0,1,0x151b23],
];
function nozzle() {
  const axis = profile.map(([r, y]) => new T.Vector2(r/1000, y/1000));
  const bell = new T.LatheGeometry(axis, 24);
  const tint = profile.map(([, , colour]) => new T.Color(colour).toArray());
  bell.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length:25 }, () => tint).flat(2), 3));
  return bell;
}

// The camera sees a thin volume of condensate. Light travels down it
// with the gas, so the tail can clear after the valve has closed.
const vertex = `
  varying vec2 at;
  void main() {
    vec4 exit_=modelViewMatrix*vec4(0.,-.054,0.,1.);
    vec3 along=mat3(modelViewMatrix)*vec3(0.,-1.,0.);
    vec3 side=cross(normalize(exit_.xyz),along);
    float fall=uv.y*.269-.009;
    vec3 width=side/max(length(side),.015);
    at=vec2((uv.x-.5)*.151,fall);
    gl_Position=projectionMatrix*(exit_+vec4(along*fall+width*at.x,0.));
  }`;
const fragment = `
  varying vec2 at;
  uniform float age, span, side;
  void main() {
    float z=max(at.y,0.), t=age-.49*z;
    float flow=smoothstep(0.,.12,t)*(1.-smoothstep(span-.15,span,t));
    float eddy=sin(86.*z-16.*age+side)+.48*sin(179.*z-25.*age);
    float w=.009+z*(.141+.035*eddy), x=(at.x+.016*eddy*z)/w;
    float gas=flow*exp(-x*x)*smoothstep(-.006,.009,at.y)*(1.-smoothstep(.024,.248,z));
    float glint=exp(-dot(at,at)*3900.)*flow;
    vec3 frost=vec3(.43,.72,1.)*gas*(.46-.23*smoothstep(0.,.098,z));
    gl_FragColor=vec4(frost+glint*vec3(.77,1.03,1.26),1.);
  }`;

function valve(side, parts) {
  const bearing = new T.Mesh(parts.hub, parts.dark);
  bearing.rotation.z = Math.PI/2;
  bearing.position.set(side*.154, .078, .224);
  const rim = new T.Mesh(parts.ring, parts.rim);
  rim.rotation.z = Math.PI/2;
  rim.position.set(side*.193, .078, .224);
  const axis = new T.Group();
  axis.position.set(side*.178, .078, .224);
  const nozzle = new T.Mesh(parts.bell, parts.coat);
  const uniforms = { side:{ value:side }, age:{ value:0 }, span:{ value:0 } };
  const mist = new T.Mesh(parts.plane, new T.ShaderMaterial({
    vertexShader:vertex, fragmentShader:fragment, uniforms,
    side:T.DoubleSide, forceSinglePass:true, depthTest:true, depthWrite:false, transparent:true, blending:T.AdditiveBlending,
  }));
  axis.add(nozzle, mist);
  return {
    hardware:[bearing, rim, axis],
    live({ age, span, angle, open }) {
      axis.rotation.set(-angle*Math.PI/180, 0, side*.26, 'XYZ');
      mist.visible = age > 0 && age < span+.13;
      uniforms.age.value = age;
      uniforms.span.value = span;
      // A little of the blue comes back from the inside of the bell.
      parts.coat.emissive.setRGB(.012*open, .034*open, .057*open);
    },
    dispose() { mist.material.dispose(); },
  };
}

export function createThrusters() {
  const parts = {
    hub:new T.CylinderGeometry(.033, .033, .076, 20),
    ring:new T.CylinderGeometry(.024, .024, .004, 20),
    bell:nozzle(), plane:new T.PlaneGeometry(),
    dark:new T.MeshStandardMaterial({ color:0x363c47, roughness:.49, metalness:.46 }),
    rim:new T.MeshStandardMaterial({ color:0x98a1ac, roughness:.32, metalness:.61 }),
    coat:new T.MeshStandardMaterial({ vertexColors:true, side:T.DoubleSide, metalness:.37, roughness:.36 }),
  };
  const valves = [-1,1].map(side => valve(side, parts));
  const root = new T.Group().add(...valves.flatMap(one => one.hardware));
  root.matrixAutoUpdate = false;
  return {
    root,
    live(after, who, { bones }) {
      const [right, up, forward, chest] = [12,15,18,21].map(i => there(bones.slice(i, i+3)));
      root.matrix.makeBasis(right, up, forward.negate()).setPosition(chest);
      root.matrixWorldNeedsUpdate = true;
      const state = glideAt(after, who);
      for (const one of valves) one.live(state);
    },
    dispose() {
      for (const one of valves) one.dispose();
      for (const part of Object.values(parts)) part.dispose();
    },
  };
}
