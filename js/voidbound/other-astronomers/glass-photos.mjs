// Photographs that the builders have taken of their own world, for the archive in `library`. Each is a small scene with a light and a camera of its own. lab/glass-photos.html takes them, once, into assets/photos.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model, picture } from './assets.mjs';
import { calm } from './builder-acting.mjs';
import { worn } from './glass-metal.mjs';
import { bronze, nacre, rock, sand } from './materials.mjs';
import { sequence } from './sea.mjs';
import { view } from './set.mjs';
import { createSwimmer } from './swimmer.mjs';
import { underWater } from './water.mjs';

const tau = 2*Math.PI, up = new T.Vector3(0, 1, 0);

/** Turns somebody so that the head points AHEAD and the back BACK. */
function lies(root, at, ahead, back, size = 1.25) {
  const z = new T.Vector3(...ahead).normalize().negate(), y = new T.Vector3(...back);
  y.addScaledVector(z, -y.dot(z)).normalize();
  root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(y, z), y, z));
  root.position.set(...at);
  root.scale.setScalar(size);
}
/** Somebody in the picture. POSE is what swimmer.mjs understands, FACE what it feels and looks at (builder-face.mjs). */
function somebody(scene, { at, ahead, back = [0, 1, 0], seed, young = 0, marked = false, braced = false, size = young ? .62 : 1.25, seconds = seed*3.7, face, ...pose }) {
  const one = createSwimmer({ seed, young, marked, braced });
  lies(one.root, at, ahead, back, size);
  one.swim(seconds, { energy:.5, ...pose });
  one.face({ ...calm, still:true, ...face });
  one.mesh.castShadow = true;
  one.mesh.receiveShadow = true;
  one.mesh.frustumCulled = false;
  scene.add(one.root);
  return one;
}

/** Ground that rises a little into the haze, with ripples of sand and some boulders. */
function ground(scene, seed, stones = []) {
  const random = sequence(seed), shape = new T.PlaneGeometry(90, 90, 300, 300).rotateX(-Math.PI/2), at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) { const x = at.getX(i), z = at.getZ(i), r = Math.hypot(x, z); at.setY(i, -.10+.0035*r*r*Math.min(1, 14/r)*(1+.4*Math.sin(x*.21+seed)*Math.sin(z*.17))+.035*Math.sin((x*.9+z*.3)*4+1.5*Math.sin(z*.8))*Math.exp(-r*r/220)); }
  shape.computeVertexNormals();
  const bed = new T.Mesh(shape, sand());
  bed.receiveShadow = true;
  scene.add(bed);
  for (const [x, z, size] of stones) {
    const ball = new T.IcosahedronGeometry(1, 24), p = ball.attributes.position, v = new T.Vector3(), a = random()*9;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const q = .74+.20*Math.sin(v.x*2.3+a)*Math.cos(v.y*1.9+a*2)+.10*Math.sin(v.z*5.1+a)*Math.sin(v.x*4.3)+.035*Math.sin(v.y*13+a)*Math.sin(v.z*11); v.multiplyScalar(q); p.setXYZ(i, v.x, v.y*.8, v.z); }
    ball.computeVertexNormals();
    const stone = new T.Mesh(ball, rock());
    stone.position.set(x, -.1+size*.18, z);
    stone.scale.setScalar(size);
    stone.rotation.y = random()*6;
    stone.castShadow = stone.receiveShadow = true;
    scene.add(stone);
  }
}
async function grownThings() {
  const [things, marks] = await Promise.all([model('glass-world'), picture('glass-metal')]);
  return { things, metal:worn(marks) };
}
function solid(scene, shape, material, at = [0, 0, 0]) {
  const mesh = new T.Mesh(shape, material);
  mesh.position.set(...at);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}
function lampAt(scene, at, colour, strength, { size = .2, far = 0, shadow = false } = {}) {
  const lamp = new T.PointLight(colour, strength, far, 2);
  lamp.position.set(...at);
  lamp.userData.size = size;
  if (shadow) { lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.002; lamp.shadow.radius = 4; lamp.shadow.camera.near = .7; }
  scene.add(lamp);
  return lamp;
}
/** Small soft points of light: dust, bubbles. SPOTS hold x, y, z, size in metres and brightness. */
function glints(scene, spots, colour, ring = 0) {
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(spots.flatMap(([x, y, z]) => [x, y, z]), 3));
  shape.setAttribute('own', new T.Float32BufferAttribute(spots.flatMap(([, , , size, bright]) => [size, bright]), 2));
  const points = new T.Points(shape, new T.ShaderMaterial({ uniforms:{ colour:{ value:new T.Color(...colour) }, ring:{ value:ring } }, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:'attribute vec2 own; varying float light; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; float s=own.x*projectionMatrix[1][1]*540./-p.z*2.; gl_PointSize=max(s,1.6); light=own.y*min(1.,s*s/2.56); }',
    // A bubble is dark in its middle and bright at its rim, dust is the other way round.
    fragmentShader:'uniform vec3 colour; uniform float ring; varying float light; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=length(q), dust=1.-smoothstep(.3,1.,r), bubble=smoothstep(.55,.9,r)*(1.-smoothstep(.9,1.,r))*(.5+.5*-q.y)+.9*exp(-dot(q-vec2(-.35,-.4),q-vec2(-.35,-.4))*30.); gl_FragColor=vec4(colour*light*mix(dust,bubble,ring),1.); }' }));
  points.frustumCulled = false;
  scene.add(points);
}

// ---------------------------------------------------------------- 1. a flame
/** Air under water: its rim throws everything back, and in the middle one looks in at the flame. Salt from the sea makes that golden. */
function sphereOfAir(scene, at, radius) {
  const material = new T.ShaderMaterial({ transparent:true, depthWrite:false, premultipliedAlpha:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:'varying vec3 seen,n; void main(){ seen=(modelMatrix*vec4(position,1.)).xyz; n=normal; gl_Position=projectionMatrix*viewMatrix*vec4(seen,1.); }',
    fragmentShader:`varying vec3 seen,n; uniform vec3 middle; uniform float radius;
      float hash(vec3 p) { p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float lump(vec3 x) { vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
      vec3 fire(vec3 p) {
        p.y+=.58; float h=p.y/1.25; if (h<0.||h>1.15) return vec3(0.);
        float t=pow(max(h,0.),1.3); p.x+=t*(.30*(lump(vec3(p.x*3.,p.y*3.1+3.,p.z*3.))-.5)+.07*sin(p.y*7.)); p.z+=t*.20*(lump(vec3(p.x*3.+9.,p.y*3.1,p.z*3.))-.5);
        float wide=.235*pow(max(0.,sin(3.14159265*pow(clamp(h,0.,1.),.60))),1.1)+.002, r=length(p.xz)/wide, torn=lump(p*vec3(9.,4.,9.)+2.)*.7*t, body=(1.-smoothstep(.55,1.05,r+torn)), heart=(1.-smoothstep(.1,.95,r+torn*.8));
        vec3 gold=mix(vec3(1.,.30,.05),vec3(1.,.66,.26),heart); return mix(vec3(.08,.22,.9)*.35*(1.-smoothstep(.8,1.1,r))*smoothstep(.2,.7,r),gold*(1.2+7.*heart)*body,smoothstep(.03,.22,h))*(1.-smoothstep(.75,1.12,h+torn*.4));
      }
      vec3 around(vec3 d) { float g=max(0.,dot(d,vec3(0.,1.,0.))); return mix(vec3(.002,.008,.022),vec3(.03,.11,.26),g*g*g)+vec3(1.,.52,.18)*.10*pow(max(0.,-d.y+.3),2.); }
      void main(){
        vec3 d=normalize(seen-cameraPosition), m=normalize(n), light=vec3(0.); float c=max(0.,-dot(d,m)); vec3 in_=refract(d,m,1.333), back=reflect(d,m); float rim;
        if (dot(in_,in_)<.5) rim=1.; else { float k=dot(-in_,m), a=(1.333*c-k)/(1.333*c+k), b=(1.333*k-c)/(1.333*k+c); rim=clamp(.5*(a*a+b*b),0.,1.);
          vec3 p=seen-middle; float far=2.*radius*k, step_=far/46.; for (int i=0;i<46;i++) light+=fire(p+in_*step_*(float(i)+.5))*step_*9.;
          // The far wall mirrors the flame once more, upside down and small.
          vec3 q=p+in_*far, r=reflect(in_,normalize(q)); for (int i=0;i<16;i++) light+=.05*fire(q+r*far*(float(i)+.5)/16.)*far/16.*9.; }
        float shine=pow(max(0.,dot(back,normalize(vec3(-.25,.95,.18)))),220.);
        gl_FragColor=vec4(light*(1.-rim)+around(back)*rim+vec3(.7,.9,1.)*shine*2.,clamp(rim*.95+.03,0.,1.));
      }`, uniforms:{ middle:{ value:new T.Vector3(...at) }, radius:{ value:radius } } });
  const ball = new T.Mesh(new T.SphereGeometry(radius, 128, 96), material);
  ball.position.set(...at);
  ball.renderOrder = 20;
  scene.add(ball);
}
async function flame(scene, camera) {
  const { things, metal } = await grownThings(), random = sequence(12), sea = underWater(scene, { density:.030, snow:.35 });
  scene.userData.sun.position.set(-5, 14, -9);
  solid(scene, things.furnace, metal).rotation.y = Math.PI/6; solid(scene, things.burner, metal); solid(scene, things.combs, metal);
  sphereOfAir(scene, [0, 1.75, 0], 1.05);
  lampAt(scene, [0, 1.72, 0], new T.Color(1, .56, .22), 62, { size:.06, shadow:true });
  ground(scene, 3, [[-4.6, 2.2, .7], [4.9, 1.0, .5], [7.5, -8, 2.6], [-9, -9, 3.4], [-1.5, -13, 3]]);
  // Where each one hangs: its direction from the flame, how far, how high. In front the ring is open for us.
  const places = [[2.62, 4.3, 1.0], [2.12, 4.0, 2.7], [.96, 4.05, 2.9], [.44, 4.25, .95], [-.02, 3.6, 2.3], [-.42, 3.9, 1.1], [-.86, 3.7, 2.7], [-1.30, 4.3, 1.25], [-1.72, 3.8, 2.9], [-2.16, 4.1, 1.3], [-2.62, 3.7, 2.5], [-3.13, 4.05, 1.45]];
  places.forEach(([a, r, y], i) => {
    const at = [r*Math.cos(a), y, r*Math.sin(a)], in_ = [-at[0], 1.7-y, -at[2]], child = i === 3 || i === 7;
    // The body stands steeply in the water, so that both wings can open to the light.
    somebody(scene, { at, ahead:[in_[0]*.55, in_[1]*.5+2.3, in_[2]*.55], back:[at[0], y*.2, at[2]], seed:20+i, young:+child, marked:i === 3, look:1, reach:.06+.25*random(), glide:.85, seconds:i*5.3, face:{ lookAt:[0, 1.7, 0] } });
  });
  const bubbles = [];
  for (const [side, many] of [[-1, 900], [1, 1800]]) for (let i = 0; i < many; i++) { const h = random()**.8, x = side*.46+(random()-.5)*(.05+.07*h); bubbles.push([x*(1-.35*h**1.6), .44+.52*h, (random()-.5)*.5*(1-.35*h**1.6), .003+.008*random()**2*(1+h), .8+random()]); }
  glints(scene, bubbles, [1.3, 1.0, .62], 1);
  sea(31, { sun:.16, dusk:0 });
  camera.fov = 36;
  view(camera, [.5, 1.15, 8.6], [.05, 1.75, 0]);
  Object.assign(camera.userData, { focus:8.2, aperture:.4 });
  scene.userData.look = { exposure:1.45, bloom:1.3, shade:.6, lampHaze:.16 };
}

// ---------------------------------------------------------------- 2. a house that grows
async function house(scene, camera) {
  const { things, metal } = await grownThings(), sea = underWater(scene, { density:.042, snow:.4 });
  scene.userData.sun.position.set(9, 13, -5);
  solid(scene, things.ribs, metal);
  // The bare net glitters: the current that lets the shell grow keeps it bright.
  solid(scene, things.net, new T.MeshStandardMaterial({ color:0xffc680, metalness:1, roughness:.22, emissive:0xff9a3c, emissiveIntensity:.16 }));
  solid(scene, things.shell, nacre({ glow:.42, side:T.DoubleSide }));
  lampAt(scene, [0, 2.2, 0], new T.Color(1, .58, .24), 34, { size:.35 }); lampAt(scene, [0, 5.2, 0], new T.Color(1, .58, .24), 24, { size:.3 });
  ground(scene, 8, [[-6, 3, 1.4], [6.5, -4, 2.2], [-9, -8, 3.6], [3.8, 4.4, .6]]);
  const crew = [[[-3.4, 5.4, 1.9], [1, .1, -.5], .55, .9], [[2.7, 6.9, 2.1], [-1, .15, -.7], .8, .3], [[3.5, 3.4, 1.7], [-1, .05, -.45], .35, 1], [[-2.7, 8.4, .4], [.9, -.35, -.2], 0, .2], [[-4.8, 2.3, 3.6], [.9, .28, -.55], .3, 0]];
  crew.forEach(([at, ahead, look, reach], i) => somebody(scene, { at, ahead, back:[-ahead[0]*.35, 1, -ahead[2]*.4+.35], seed:50+i, look, reach, glide:.3, face:{ lookAt:[0, at[1] - .6, 0] } }));
  sea(12, { sun:.24, dusk:.12 });
  camera.fov = 40;
  view(camera, [-2.2, 1.7, 11.6], [.35, 4.75, 0]);
  Object.assign(camera.userData, { focus:10.6, aperture:.35 });
  scene.userData.look = { exposure:1.3, haze:1.2, lampHaze:.35 };
}

// ---------------------------------------------------------------- 3. music that one can see
/** The strings of glass between the two arches (harp in tools/models/glass_world.py), and how each of them swings. */
function strings(scene) {
  const many = 34, along = 90, points = [], swing = [], index = [];
  for (let k = 0; k < many; k++) {
    const q = .34+(Math.PI-.68)*k/(many-1), a = [1.55+.55*Math.sin(q), 3.3*Math.sin(q), 1.35*Math.cos(q)], loud = Math.exp(-(((k-19)/6)**2)), waves = 2+(k%5);
    for (let i = 0; i <= along; i++) for (const side of [-1, 1]) { const t = i/along; points.push(-a[0]+2*a[0]*t, a[1]-.05*Math.sin(Math.PI*t), a[2]); swing.push(side*(.0035+.024*loud*Math.abs(Math.sin(Math.PI*waves*t))), .55*loud+.12, t); }
    for (let i = 0; i < along; i++) { const n = k*(along+1)*2+i*2; index.push(n, n+1, n+2, n+1, n+3, n+2); }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  shape.setAttribute('swing', new T.Float32BufferAttribute(swing, 3));
  shape.setIndex(index);
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({ side:T.DoubleSide, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    // A string that swings is a veil as wide as its swing, brightest where it turns round.
    vertexShader:'attribute vec3 swing; varying vec3 v; varying float side,half_; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); half_=abs(swing.x); side=sign(swing.x); p.y+=swing.x; v=swing; gl_Position=projectionMatrix*p; }',
    fragmentShader:'varying vec3 v; varying float side,half_; void main(){ float x=abs(side), veil=.0035/max(half_,.0035), edge=.35+1.3*pow(x,6.); vec3 glass=mix(vec3(.55,.95,.90),vec3(1.,.80,.48),smoothstep(.15,.6,v.y)); gl_FragColor=vec4(glass*(veil*edge*.9+.02)*(.6+.8*v.y+1.2*exp(-pow((v.z-.36)*7.,2.))),1.); }' }));
  mesh.frustumCulled = false;
  scene.add(mesh);
}
async function music(scene, camera) {
  const { things, metal } = await grownThings(), random = sequence(77), sea = underWater(scene, { density:.050, snow:.1 });
  scene.userData.sun.position.set(-7, 14, -7);
  solid(scene, things.harp, metal);
  strings(scene);
  ground(scene, 14, [[-5.5, -3, 1.3], [5.6, -5, 2.0], [-8, -10, 3.2], [3.6, 3.0, .45]]);
  // Dust gathers where the water stands still, on curved sheets between the crests of the sound.
  const dust = [], middle = [.15, 2.3, 0];
  while (dust.length < 90000) {
    const x = (random()-.5)*7.4, y = .15+random()*4.9, z = (random()-.5)*4.2, r = Math.hypot(x-middle[0], (y-middle[1])*1.05, z-middle[2]), a = Math.atan2(y-middle[1], x-middle[0]), wave = Math.sin(r*6.8+.5*Math.cos(a*6))*Math.cos(a*6+Math.sin(r*2.)*.6), keep = Math.exp(-((wave/.10)**2));
    if (random() < keep*Math.exp(-((r/2.7)**4))*.9+.004) dust.push([x, y, z, .0045+.006*random()**3, (.30+.9*random()**3)*Math.exp(-((r/2.6)**4))]);
  }
  glints(scene, dust, [1.15, .78, .34]);
  somebody(scene, { at:[-.55, 3.72, .55], ahead:[.86, -.16, -.25], back:[-.1, .80, .55], seed:61, energy:.9, seconds:4.2, look:.15, reach:.2, speak:.8, face:{ lookAt:[1.2, 2.6, .3] } });
  for (const [x, y, z, i] of [[-3.6, 1.2, 3.0, 0], [3.7, 1.7, 2.5, 1], [-4.6, 2.9, -1.5, 2], [4.7, 3.3, -1.0, 3]]) somebody(scene, { at:[x, y, z], ahead:[-x, 3.4-y, -z*.6], back:[x*.7, 1.6, z*.7], seed:70+i, look:1, glide:.7, young:+(i === 0), speak:.7, face:{ lookAt:[0, 2.6, 0] } });
  lampAt(scene, [-1.9, .45, -1.6], new T.Color(1, .58, .24), 15, { size:.12 }); lampAt(scene, [2.1, .4, -1.3], new T.Color(1, .58, .24), 12, { size:.12 });
  sea(20, { sun:.24, dusk:.12 });
  camera.fov = 38;
  view(camera, [1.3, 1.5, 8.6], [.05, 2.35, 0]);
  Object.assign(camera.userData, { focus:8.2, aperture:.4 });
  scene.userData.look = { exposure:1.4, haze:1.3, lampHaze:.35 };
}

// ---------------------------------------------------------------- 4. children with their star
async function children(scene, camera) {
  const { metal } = await grownThings(), sea = underWater(scene, { density:.034, snow:.25 });
  scene.userData.sun.position.set(6, 14, -8);
  const star = [0, 1.55, 0], hoop = (r, tilt, turn, w = .008) => { const one = solid(scene, new T.TorusGeometry(r, w, 10, 160), bronze()); one.position.set(...star); one.rotation.set(Math.PI/2+tilt, 0, turn, 'YXZ'); return one; };
  const world = (r, a, size, colour, tilt = .10) => { const ball = solid(scene, new T.SphereGeometry(size, 48, 32), new T.MeshStandardMaterial({ color:colour, roughness:.4 }), [star[0]+r*Math.cos(a), star[1]+r*Math.sin(a)*Math.sin(tilt)*-1, star[2]+r*Math.sin(a)*Math.cos(tilt)]); return ball; };
  const sun = new T.Mesh(new T.SphereGeometry(.135, 48, 32), new T.MeshBasicMaterial({ color:new T.Color(9, 5.4, 2.1) }));
  sun.position.set(...star);
  scene.add(sun);
  lampAt(scene, star, new T.Color(1, .62, .28), 15, { size:.14, shadow:false });
  [.36, .52, .72, .98, 1.30].forEach((r, i) => hoop(r, .10, 0, .006+.001*i));
  world(.36, 2.2, .022, 0x8a7a66); world(.52, .4, .034, 0xb0622e); world(.72, 2.75, .046, 0x1f7f68); world(.98, 5.6, .040, 0x9a8f84);
  const great = world(1.30, .95, .105, 0xb58b55), rings = solid(scene, new T.RingGeometry(.145, .235, 96), new T.MeshStandardMaterial({ color:0xcdb088, side:T.DoubleSide, roughness:.5, transparent:true, opacity:.85 }));
  rings.position.copy(great.position);
  rings.rotation.set(-1.15, .25, 0);
  solid(scene, new T.CylinderGeometry(.012, .030, 1.35, 20), bronze(), [0, .72, 0]);
  ground(scene, 21, [[-4.8, -3, 1.1], [5, -4.5, 1.8], [-7, -9, 3]]);
  somebody(scene, { at:[1.15, 2.15, -1.55], ahead:[-.45, .35, .55], back:[.4, 1, -.75], seed:80, reach:.9, left:.1, right:.96, point:.6, look:.7, glide:.8, speak:.9, face:{ lookAt:great.position } });
  const plate = new T.BoxGeometry(.20, .20, .012), clear = new T.MeshStandardMaterial({ color:0x0b2a28, roughness:.08, metalness:0, transparent:true, opacity:.55, emissive:0x16443c, emissiveIntensity:.5 });
  [[-1.95, 1.35, .75, 0], [-1.0, .95, 1.75, 1], [.45, .98, 2.05, 2], [1.85, 1.30, 1.15, 3], [-2.1, 1.75, -.75, 4]].forEach(([x, y, z, i]) => {
    somebody(scene, { at:[x, y, z], ahead:[-x*.9, 1.75-y+.75, -z*.9], back:[x*.8, 1.1, z*.8], seed:90+i, young:1, size:.60, look:[1, .3, .35, 1, 1][i], reach:i%2 ? .85 : .3, glide:.75, speak:i === 3 ? .9 : 0, marked:i === 2, face:{ lookAt:star } });
    if (!(i%2)) return;
    const n = Math.hypot(x, z), held = new T.Mesh(plate, clear);
    held.position.set(x-x/n*.62, y+.34, z-z/n*.62);
    held.lookAt(x, y+.9, z);
    scene.add(held);
    // A child's drawing: a star with worlds round it, not quite round.
    const spots = [], u = new T.Vector3(1, 0, 0).applyQuaternion(held.quaternion), v = up.clone().applyQuaternion(held.quaternion), w = new T.Vector3(0, 0, .008).applyQuaternion(held.quaternion);
    for (const [r, m] of [[.012, 26], [.040, 60], [.066, 90]]) for (let k = 0; k < m; k++) { const a = k/m*tau, q = r*(1+.10*Math.sin(3*a+i)), p = held.position.clone().addScaledVector(u, q*Math.cos(a)).addScaledVector(v, q*Math.sin(a)*.8).add(w); spots.push([p.x, p.y, p.z, .0022, 1.6]); }
    glints(scene, spots, [1, .8, .45]);
  });
  sea(8, { sun:.17, dusk:0 });
  camera.fov = 34;
  view(camera, [-.35, 1.42, 6.1], [-.02, 1.52, 0]);
  Object.assign(camera.userData, { focus:5.6, aperture:.6 });
  scene.userData.look = { exposure:1.4, bloom:1.1, lampHaze:.16 };
}

// ---------------------------------------------------------------- 5. A wedding of colors
/** Both partners repeat the same two crests in their own colors. Use their actual
 * light organs so the pattern bends with the ribs and breaks around pigment. */
function vows(material) {
  const prepare = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + ' vows';
  material.onBeforeCompile = function(shader, renderer) {
    prepare.call(this, shader, renderer);
    shader.fragmentShader = `
      float weddingWave(float along, float ray) {
        float t = along + .0035*(ray-5.)*(ray-5.);
        return 1.7*exp(-80.*(t-.15)*(t-.15)) + .34 + 4.8*pow(clamp(.5+.5*cos(12.5*(t-.18)),0.,1.), 5.);
      }
      #define SKIN_WAVE(along, ray) weddingWave(along, ray)
    ` + shader.fragmentShader;
  };
}

/** From here their snouts just touch, and nothing else does. */
const coupleAt = 1.182;
function wedding(scene, camera) {
  const sea = underWater(scene, { density:.032, snow:.23 });
  scene.userData.sun.position.set(-6, 13, -7);
  // A crescent of witnesses beyond the couple.
  for (let i = -4; i <= 4; i++) {
    const a = .35*i;
    somebody(scene, { at:[5.5*Math.sin(a), 3.14+2.68*Math.cos(a), -5-2*Math.cos(a)],
      ahead:[-.65*Math.sin(a), -.38, 1], back:[0, 1, .25], seed:147+i, size:.66,
      glide:.8, speak:1, tone:1, phraseTime:.83 });
  }
  for (const side of [-1, 1]) {
    const partner = somebody(scene, { at:[side*coupleAt, 3, 0], ahead:[-side, .32, 0],
      back:[0, .62, 1], size:1.23, braced:true, face:{ love:.3, open:-.45, lift:-.52, tilt:-.35*side }, seed:63+side, seconds:1.8, energy:.25, glide:.95,
      look:.38, right:side < 0 ? .40 : .59, left:side < 0 ? .59 : .40, spread:.57, palm:.6, speak:1, tone:side < 0 ? 1 : 0 });
    vows(partner.mesh.material);
  }
  const random = sequence(235), fire = [];
  for (let i = 0; i < 1150; i++) {
    const a = tau*random(), r = 1.6+.24*(random()-.5)+.5*random()**4;
    fire.push([1.85*r*Math.cos(a), 3+r*Math.sin(a), -1.8+.4*Math.cos(2*a)+random()-.5, .002+.013*random()**3, .2+2*random()**3]);
  }
  glints(scene, fire, [1, .58, .16]);
  // The tiny flare at the instant they touch.
  glints(scene, [[.027, 3.30, .24, .026, 3.6], [.027, 3.30, .24, .113, .34],
    [.027, 3.30, .24, .34, .062]], [1, .77, .39]);
  lampAt(scene, [-1.7, 3.6, -.7], new T.Color(1, .29, .06), 10);
  lampAt(scene, [1.7, 3.7, -.7], new T.Color(.03, .7, 1), 10);
  lampAt(scene, [0, 3.44, .125], new T.Color(1, .77, .43), 1.1);
  lampAt(scene, [0, 5, 2.6], new T.Color(.53, .69, 1), 10);
  sea(13, { hour:.845, light:1.3 });
  camera.fov = 32;
  view(camera, [0, 3.02, 5.55], [0, 3.02, 0]);
  Object.assign(camera.userData, { focus:5.55, aperture:.42 });
  scene.userData.look = { exposure:1.4, bloom:1.2, lampHaze:.13, shade:.62 };
}

// ---------------------------------------------------------------- 6. The art of temporary sculpture
/** A bloom drawn in living plankton. The petal rims hold the fastest current.
 * A small fraction has already escaped, trailing away to the upper right. */
function plankton(scene) {
  const random = sequence(558), drift = () => random() + random() - 1;
  const foam = [], blue = [], violet = [], gold = [];
  for (const [count, length, turn, width, depth] of [[8, 1.92, .28, .39, 0], [7, 1.29, .04, .43, .42], [5, .64, .47, .54, .82]]) {
    for (let petal = 0; petal < count; petal++) {
      const axis = tau*petal/count + turn, extent = length*(.8+.12*random());
      for (let i = 0; i < 2500; i++) {
        const t = Math.sqrt(random()), rim = random() < .3;
        const u = rim ? (random() < .5 ? -1 : 1) : 2*random()-1;
        const a = axis + .89*t + width*u*Math.sin(Math.PI*t)**.76;
        const r = extent*(.06+.94*t), lost = random() < .11 ? random()**2*t : 0;
        const x = r*Math.cos(a) + .036*drift() + 1.8*lost;
        const y = 3.15 + r*Math.sin(a) + .035*drift() + 1.18*lost + .31*Math.sin(7*lost);
        const z = depth + .24*Math.sin(a)*r - .66*Math.sin(Math.PI*t)*(1-.72*u*u) + .14*drift();
        const points = depth > .8 || t < .22 ? gold : rim ? foam : u < -.1 ? violet : blue;
        points.push([x, y, z, .0028+.009*random()**2 + (rim ? .0018 : 0), (.13+1.12*random()**4)*(depth > .8 ? .52 : 1)*(rim ? 1.4 : 1)]);
      }
    }
  }
  // The loose ends near the sculptors trace the curl of the water displaced
  // by their hands. Each strand gradually unravels into the outer petals.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 1500; i++) {
      const t = random(), a = 8*t + i%3*tau/3, spread = .03+.17*t;
      const x = side*((side < 0 ? 1.58 : 1.24)-.62*t+spread*(Math.cos(a)+drift()));
      const y = 3.01-.21*side-side*.79*Math.sin(Math.PI*t) + spread*(Math.sin(a)+drift());
      const z = .78+.14*side + .21*Math.sin(a) + spread*drift();
      (i%3 ? foam : gold).push([x, y, z, .003+.006*random(), .36+random()]);
    }
  }
  glints(scene, foam, [.24, 1, .96]);
  glints(scene, blue, [.04, .51, 1]);
  glints(scene, violet, [.49, .16, 1]);
  glints(scene, gold, [1, .39, .048]);
}

function sculpture(scene, camera) {
  const sea = underWater(scene, { density:.035, snow:.24 });
  scene.userData.sun.position.set(5, 12, -8);
  ground(scene, 61, [[-4, -3, 1.4], [4.2, -3, 1.35], [6, -9, 2.9]]);
  for (const side of [-1, 1]) {
    somebody(scene, { at:[2.43*side+.11, 2.65+.56*side, .87-.02*side], ahead:[-side, .26-.40*side, -.16],
      back:[0, .82, 1], size:1.12, seed:93+side, glide:.6, look:.42, reach:.94, palm:.8,
      spread:.65, speak:.85, tone:1, phraseTime:.79, face:{ joy:.2, lookAt:[.75*side, 3.1 + .2*side, .8] } });
    lampAt(scene, [side*1.38, 3+.3*side, .9], new T.Color(.17, .73, 1), 9);
    lampAt(scene, [side*3, 3.4+.52*side, -.8], new T.Color(1, .42, .12), 13);
  }
  plankton(scene);
  lampAt(scene, [0, 3.12, .55], new T.Color(1, .51, .17), 4);
  sea(21, { hour:.86, light:1.3 });
  camera.fov = 34;
  view(camera, [0, 2.58, 8], [0, 3, 0]);
  Object.assign(camera.userData, { focus:7.6, aperture:.24 });
  scene.userData.look = { exposure:1.55, bloom:1.3, lampHaze:.11, shade:.66 };
}

export const photographers = {
  'glass-flame':flame, 'glass-house':house, 'glass-strings':music, 'glass-children':children,
  'glass-wedding':wedding, 'glass-sculpture':sculpture,
};

/** The scene of one photograph, ready for the lens. */
export async function sitting(name) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(35, 16/9, .05, 160);
  await photographers[name](scene, camera);
  camera.updateProjectionMatrix();
  return { scene, camera, update() {} };
}
