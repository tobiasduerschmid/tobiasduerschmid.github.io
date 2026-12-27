// What one sees through the clear panes at night: the black edge of the trench, slopes behind it, and a few late lights of the city far away in the water.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sequence } from './sea.mjs';

function slope(random, away, high, dark) {
  const at = [], index = [], many = 90;
  for (let i = 0; i <= many; i++) {
    const a = -Math.PI + 2*Math.PI*i/many, y = high*(.55 + .25*Math.sin(a*3 + away) + .14*Math.sin(a*7.3 + away*2) + .06*Math.sin(a*19) + .05*random()) - 24;
    for (const h of [-60, y]) at.push(away*Math.sin(a), h, away*Math.cos(a));
    if (i < many) index.push(2*i, 2*i + 1, 2*i + 2, 2*i + 2, 2*i + 1, 2*i + 3);
  }
  const shape = new T.BufferGeometry(); shape.setAttribute('position', new T.Float32BufferAttribute(at, 3)); shape.setIndex(index);
  return new T.Mesh(shape, new T.MeshBasicMaterial({ color:dark, side:T.DoubleSide, fog:false }));
}

export function outside(scene) {
  const random = sequence(41), at = [], own = [];
  for (const [away, high, dark] of [[34, 9, 0x010507], [52, 17, 0x02090c], [75, 27, 0x030e12]]) scene.add(slope(random, away, high, dark));
  // Lights stand close together where a house is, and in a row where a road is.
  for (let i = 0; i < 26; i++) {
    const a = 2*Math.PI*random(), r = 30 + 40*random(), y = -23 + 15*random()**2, many = 1 + Math.floor(5*random()**2);
    for (let j = 0; j < many; j++) { at.push(r*Math.sin(a) + j*.7, y + (j % 2)*.9, r*Math.cos(a) - j*.5); own.push(.3 + .7*random(), r); }
  }
  const lights = new T.BufferGeometry(); lights.setAttribute('position', new T.Float32BufferAttribute(at, 3)); lights.setAttribute('own', new T.Float32BufferAttribute(own, 2));
  const uniforms = { sizeOf:{ value:1000 } };
  const far = new T.Points(lights, new T.ShaderMaterial({ uniforms, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:'attribute vec2 own; uniform float sizeOf; varying float light; void main(){vec4 e=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*e;gl_PointSize=max(3.*sizeOf/-e.z,3.);light=own.x*exp(-.035*own.y);}',
    fragmentShader:'varying float light; void main(){float d=length(gl_PointCoord*2.-1.),s=max(1.-d,0.);gl_FragColor=vec4(vec3(1.,.62,.26)*light*(9.*exp(-d*d*260.)+.35*s*s*s),1.);}' }));
  far.renderOrder = 1; far.frustumCulled = false; scene.add(far);
  return pixels => { uniforms.sizeOf.value = pixels; };
}
