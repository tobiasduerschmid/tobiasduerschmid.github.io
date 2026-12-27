// The hands of the great glass. Twelve fine heads travel on the ring round it, reach out over the glass, stand still for a moment and write a point.
// And the quiet arm at one of the racks, which takes plates of earlier nights to their places.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { ease } from './sea.mjs';
import { front } from './rotunda.mjs';

const count = 12, rest = 4.36;
/** A number from 0 to 1 that belongs to step N of head I. */
const chance = (n, i, k) => { const v = Math.sin(n*127.1 + i*311.7 + k*74.7)*43758.5453; return v - Math.floor(v); };

export function writers(scene, shapes, metal) {
  const carriages = new T.InstancedMesh(shapes['head-carriage'], metal, count), arms = new T.InstancedMesh(shapes['head-arm'], metal, count), heads = new T.InstancedMesh(shapes.head, metal, count);
  const at = new T.BufferGeometry(), places = new T.BufferAttribute(new Float32Array(3*count), 3), lights = new T.BufferAttribute(new Float32Array(count), 1);
  at.setAttribute('position', places); at.setAttribute('glow', lights);
  const uniforms = { sizeOf:{ value:1000 } };
  const sparks = new T.Points(at, new T.ShaderMaterial({ uniforms, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:'attribute float glow; uniform float sizeOf; varying float g; void main(){vec4 e=modelViewMatrix*vec4(position,1.);g=glow;gl_Position=projectionMatrix*e;gl_PointSize=max(.15*sizeOf/-e.z,2.);}',
    fragmentShader:'varying float g; void main(){float d=length(gl_PointCoord*2.-1.),s=max(1.-d,0.);gl_FragColor=vec4(vec3(.62,.90,1.)*g*(s*s*s*.5+7.*exp(-d*d*420.)),1.);}' }));
  for (const mesh of [carriages, arms, heads, sparks]) { mesh.frustumCulled = false; scene.add(mesh); }
  sparks.renderOrder = 15;
  const turn = new T.Matrix4(), place = new T.Matrix4(), size = new T.Matrix4();

  /** Where head I stands during step N: angle on the ring, and how far it reaches towards the middle. */
  const stop = (n, i) => [(chance(n, i, 1) - .5)*.40, .35 + 2.9*chance(n, i, 2)**1.4];
  return {
    /** WORK from 0 (drawn back, still) to 1. FREE says for an angle on the ring how much of the reach is allowed there, so that no arm meets a hand. */
    show(time, work, pixels, free = () => 1) {
      uniforms.sizeOf.value = pixels;
      for (let i = 0; i < count; i++) {
        const long = 2.3 + .9*chance(1, i, 5), t = time/long + chance(2, i, 6), n = Math.floor(t), f = t - n, [a0, r0] = stop(n, i), [a1, r1] = stop(n + 1, i), k = ease(0, .58, f);
        const angle = (i + .5)*Math.PI/6 + (a0 + (a1 - a0)*k)*work, reach = (r0 + (r1 - r0)*k)*work*free(angle);
        const r = rest - reach, x = r*Math.sin(angle), y = r*Math.cos(angle), z = front(x, y) + .085;
        turn.makeRotationZ(-angle);
        carriages.setMatrixAt(i, place.makeTranslation(0, 0, front(0, 4.5)).multiply(turn));
        // The arm leaves the carriage a little above the glass and follows its shallow bowl.
        const start = front(0, 4.44) + .10, drop = z - start, far = 4.44 - r;
        arms.setMatrixAt(i, place.copy(turn).multiply(size.makeBasis(new T.Vector3(1, 0, 0), new T.Vector3(0, far, -drop), new T.Vector3(0, 0, 1)).setPosition(0, 4.44, start)));
        heads.setMatrixAt(i, place.makeTranslation(x, y, z));
        places.setXYZ(i, x, y, z - .072); lights.setX(i, work*ease(.60, .72, f)*(1 - ease(.78, .98, f)));
      }
      for (const { instanceMatrix } of [carriages, arms, heads]) instanceMatrix.needsUpdate = true;
      places.needsUpdate = lights.needsUpdate = true; sparks.visible = work > 0;
    },
  };
}

const shelves = [-.62, -1.90, .66, -1.90, -3.05, -.62];
/** The arm at the rack waits at one shelf, then glides to the next. CALM holds it still. */
export function keeper(arm, plate) {
  return time => {
    const t = Math.max(0, time - 100)/7.5, n = Math.floor(t), y = shelves[n % shelves.length] + (shelves[(n + 1) % shelves.length] - shelves[n % shelves.length])*ease(.25, .95, t - n);
    for (const mesh of [arm, plate]) mesh.position.y = y + .46;
  };
}
