// The dome over the great glass carries the real sky. A rope of glass fibres brings the light of the stars down from the surface of the sea; it comes in through the rose
// in the ceiling and fans out, and every star is the end of one fibre. When the question is what was there before the stars, they go out, one region after the other.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sequence } from './sea.mjs';

const domeAt = r => 3.75 + 2.1*Math.sqrt(Math.max(0, 1 - (r/6.7)**2)) - .02;

/** Fibres from the rose to some of the stars. They leave the rope side by side and part on their way. */
function fibres(stars, own, many = 700) {
  const at = [], light = [], steps = 14;
  for (let i = 0; i < many; i++) {
    const s = i*Math.floor(stars.length/3/many), x = stars[3*s], z = stars[3*s + 2], end = Math.hypot(x, z), a = Math.atan2(x, z), rope = Math.round(a*6/Math.PI)*Math.PI/6;
    const place = t => { const r = .45 + (end - .45)*t, w = rope + (a - rope)*t*t*(1.6 - .6*t); return [r*Math.sin(w), domeAt(Math.max(r, 1.1)) - .05 - .10*Math.sin(Math.PI*t)*(1 - t), r*Math.cos(w)]; };
    for (let j = 0; j < steps; j++) for (const t of [j/steps, (j + 1)/steps]) { at.push(...place(t)); light.push(.35*(1 - .75*t), own[3*s + 1]); }
  }
  const lines = new T.BufferGeometry(); lines.setAttribute('position', new T.Float32BufferAttribute(at, 3)); lines.setAttribute('own', new T.Float32BufferAttribute(light, 2)); return lines;
}

export function planetarium(scene) {
  const random = sequence(915), at = [], own = [], many = 9000;
  // A band of faint stars crosses the dome, as the Milky Way crosses ours. It has knots and dark lanes.
  const band = (x, z) => { const across = x*.42 + z*.91 - .7 + .35*Math.sin(x*.9), along = x*.91 - z*.42; return Math.exp(-(across*across)/(.55 + .25*Math.sin(along*1.3)))*(.55 + .45*Math.sin(along*2.1 + across*3)); };
  while (at.length < many*3) {
    const r = 1.25 + 5.3*Math.sqrt(random()), a = 2*Math.PI*random(), x = r*Math.sin(a), z = r*Math.cos(a), inBand = band(x, z);
    if (random() > .16 + .84*Math.max(0, inBand)) continue;
    at.push(x, domeAt(r) - .03*random(), z);
    // Few stars are bright, and nearly all in the band are faint.
    const bright = .05 + .95*Math.pow(random(), 9 + 10*inBand), region = .5 + .5*Math.sin(x*.8 + 1.3*Math.sin(z*.6))*Math.cos(z*.7 - x*.3);
    own.push(bright, region*.72 + .28*random(), random());
  }
  const cloud = new T.BufferGeometry();
  cloud.setAttribute('position', new T.Float32BufferAttribute(at, 3)); cloud.setAttribute('own', new T.Float32BufferAttribute(own, 3));
  const ropes = fibres(at, own);
  const uniforms = { gone:{ value:0 }, strength:{ value:1 }, sizeOf:{ value:1000 } };
  const stars = new T.Points(cloud, new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`attribute vec3 own; uniform float gone,strength,sizeOf; varying vec3 light;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*eye;
        float metres=mix(.006,.021,own.x), true_=metres*sizeOf/-eye.z, drawn=max(true_,1.3); gl_PointSize=drawn*2.4;
        // Before a star goes out it gets a little redder, as a lamp does.
        float left=1.-smoothstep(own.y-.10,own.y+.02,gone*1.14-.02);
        vec3 tint=mix(vec3(1.,.70,.42),vec3(.66,.84,1.),smoothstep(.1,.75,own.z)); tint=mix(vec3(1.,.42,.14),tint,smoothstep(0.,.7,left));
        light=tint*(.22+5.5*own.x)*strength*left*min(1.,true_*true_/(drawn*drawn)*2.5);
      }`,
    fragmentShader:`varying vec3 light; void main(){ float d=length(gl_PointCoord*2.-1.); gl_FragColor=vec4(light*pow(max(1.-d,0.),1.6)*1.6,1.); }`,
  }));
  const strands = new T.LineSegments(ropes, new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`attribute vec2 own; uniform float gone,strength; varying float light;
      void main(){ vec4 eye=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*eye; light=strength*own.x*(1.-smoothstep(own.y-.10,own.y+.02,gone*1.14-.02))/(1.+.12*dot(eye.xyz,eye.xyz)); }`,
    fragmentShader:'varying float light; void main(){ gl_FragColor=vec4(vec3(.75,.88,1.)*light,1.); }',
  }));
  for (const mesh of [stars, strands]) { mesh.renderOrder = 8; mesh.frustumCulled = false; scene.add(mesh); }
  return { show(strength, gone = 0) { uniforms.strength.value = strength; uniforms.gone.value = gone; stars.visible = strands.visible = strength > 0 && gone < 1; }, fit(pixels) { uniforms.sizeOf.value = pixels; },
    /** The stars lie in the list without order, so half of them are the same sky, only thinner. */
    fineness(level) { for (const { geometry } of [stars, strands]) geometry.setDrawRange(0, 28*Math.round(geometry.attributes.position.count/28*(level ? 1 : .5))); } };
}
